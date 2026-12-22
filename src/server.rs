use std::sync::Arc;

use axum::{Router, response::Html, routing::get};
use rmcp::transport::streamable_http_server::{
    StreamableHttpServerConfig, StreamableHttpService, session::local::LocalSessionManager,
};
use rmcp::{ErrorData, RoleServer, ServerHandler, model::*, service::RequestContext};
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::{Value, json};

use crate::{
    catalogue::{
        CATALOGUE_URI, COMPOSE_SKILL, COMPOSE_SKILL_ID, COMPOSE_SKILL_URI, CREATION_EXAMPLES,
        Catalogue, DESIGN_GUIDE, DESIGN_GUIDE_ID, DESIGN_GUIDE_URI, GUIDE, GUIDE_URI, MAP_EXAMPLES,
        MAP_EXAMPLES_ID, MAP_EXAMPLES_URI, MAP_GUIDE, MAP_GUIDE_ID, MAP_GUIDE_URI, Prepare,
        SCHEMA_URI, Search,
    },
    maps::{PlaceSearch, search_places},
    package::{Draft, Pack, Target, build_view, evidence_unchanged, readable_fallback, validate},
    render::{UI_MIME, UI_URI, app_html, export_html},
};

const SERVICE_HOME: &str = r#"<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Composable Knowledge</title>
<main>
<h1>Composable Knowledge</h1>
<p>An open-source MCP service for exploring sourced Wikimedia and archival records in existing assistants.</p>
<p>Connect your assistant to the <code>/mcp</code> endpoint.</p>
<p><a href="https://github.com/schiste/composable-knowledge">Source and setup</a></p>
<p><a href="https://wikitech.wikimedia.org/wiki/Cloud_Services_End_User_Terms_of_use">Wikimedia Cloud Services End User Terms of Use</a></p>
</main>
</html>"#;

/// Operator-supplied settings for the public HTTP service. Local clients omit these.
#[derive(Default)]
pub struct PublicApp {
    origin: Option<String>,
    challenge: Option<String>,
}

impl PublicApp {
    pub fn new(origin: Option<String>, challenge: Option<String>) -> Result<Self, &'static str> {
        let origin = origin
            .map(|raw| {
                let origin = raw.strip_suffix('/').unwrap_or(&raw);
                let host = origin
                    .strip_prefix("https://")
                    .ok_or("CK_PUBLIC_ORIGIN must be an HTTPS origin")?;
                let authority = host.parse::<axum::http::uri::Authority>().map_err(
                    |_| "CK_PUBLIC_ORIGIN must contain only an HTTPS scheme and authority",
                )?;
                if host.contains(['@', '/', '?', '#'])
                    || authority.host().is_empty()
                    || (host != authority.host() && authority.port_u16().is_none())
                {
                    return Err("CK_PUBLIC_ORIGIN must contain only an HTTPS scheme and authority");
                }
                Ok(origin.to_owned())
            })
            .transpose()?;
        if challenge.as_ref().is_some_and(|token| {
            token.is_empty() || token.trim() != token || token.chars().any(char::is_control)
        }) {
            return Err("CK_OPENAI_APPS_CHALLENGE must be the exact single-line portal token");
        }
        Ok(Self { origin, challenge })
    }
}

#[derive(Clone)]
struct KnowledgeServer {
    catalogue: Arc<Catalogue>,
    app: Arc<str>,
    public_origin: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ResourceRequest {
    id: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreationRequest {
    draft: Draft,
    target: Target,
    #[serde(default)]
    base: Option<BaseRevision>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct BaseRevision {
    draft: Draft,
    target: Target,
    digest: String,
}

impl KnowledgeServer {
    fn new(catalogue: Catalogue, public_origin: Option<String>) -> Result<Self, serde_json::Error> {
        let app = app_html(&catalogue.packs)?.into();
        Ok(Self {
            catalogue: Arc::new(catalogue),
            app,
            public_origin,
        })
    }
}

/// Serve exactly the same catalogue, schema, tools and UI resource to a local MCP host.
pub async fn serve_stdio(catalogue: Catalogue) -> Result<(), Box<dyn std::error::Error>> {
    use rmcp::ServiceExt;
    KnowledgeServer::new(catalogue, None)?
        .serve(rmcp::transport::stdio())
        .await?
        .waiting()
        .await?;
    Ok(())
}

pub fn router(
    catalogue: Catalogue,
    hosts: Vec<String>,
    origins: Vec<String>,
) -> Result<Router, serde_json::Error> {
    public_router(catalogue, hosts, origins, PublicApp::default())
}

pub fn public_router(
    catalogue: Catalogue,
    hosts: Vec<String>,
    origins: Vec<String>,
    public_app: PublicApp,
) -> Result<Router, serde_json::Error> {
    let knowledge = KnowledgeServer::new(catalogue, public_app.origin)?;
    let config = StreamableHttpServerConfig::default()
        .with_allowed_hosts(hosts)
        .with_allowed_origins(origins)
        .enforce_origin_validation()
        .with_max_request_body_bytes(256 * 1024)
        .with_json_response(true);
    let service = StreamableHttpService::new(
        move || Ok(knowledge.clone()),
        Arc::new(LocalSessionManager::default()),
        config,
    );
    let mut routes = Router::new()
        .route_service("/mcp", service)
        .route("/healthz", get(|| async { "ok\n" }))
        .route("/", get(|| async { Html(SERVICE_HOME) }));
    if let Some(token) = public_app.challenge {
        routes = routes.route(
            "/.well-known/openai-apps-challenge",
            get(move || {
                let token = token.clone();
                async move { token }
            }),
        );
    }
    Ok(routes)
}

impl ServerHandler for KnowledgeServer {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().enable_resources().build())
            .with_server_info(Implementation::new("composable-knowledge", env!("CARGO_PKG_VERSION")))
            .with_instructions("For learning questions about subjects listed by prepare_creation, call prepare_creation with the user's goal. Follow the returned recipe and pin its evidence. Return a short sourced answer for concise requests. Render the interactive view when exploring recorded dates and places helps. Use search_catalogue to discover sources or tools by capability. Send only the learning goal and relevant presentation preferences.")
    }

    async fn list_tools(
        &self,
        _: Option<PaginatedRequestParams>,
        _: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, ErrorData> {
        Ok(ListToolsResult::with_all_items(tools(&self.catalogue)))
    }

    async fn list_resources(
        &self,
        _: Option<PaginatedRequestParams>,
        _: RequestContext<RoleServer>,
    ) -> Result<ListResourcesResult, ErrorData> {
        let mut resources = vec![
            Resource::new(UI_URI, "knowledge-experience")
                .with_title("Knowledge experience")
                .with_mime_type(UI_MIME),
            Resource::new(GUIDE_URI, "historical-event-recipe").with_mime_type("text/markdown"),
            Resource::new(DESIGN_GUIDE_URI, DESIGN_GUIDE_ID).with_mime_type("text/markdown"),
            Resource::new(MAP_GUIDE_URI, MAP_GUIDE_ID).with_mime_type("text/markdown"),
            Resource::new(COMPOSE_SKILL_URI, COMPOSE_SKILL_ID).with_mime_type("text/markdown"),
            Resource::new(CATALOGUE_URI, "knowledge-catalogue").with_mime_type("application/json"),
            Resource::new(SCHEMA_URI, "creation-package-schema")
                .with_mime_type("application/schema+json"),
        ];
        resources.push(
            Resource::new(MAP_EXAMPLES_URI, MAP_EXAMPLES_ID)
                .with_title("Map generator contract examples")
                .with_mime_type("application/json"),
        );
        resources.extend(CREATION_EXAMPLES.iter().map(|example| {
            Resource::new(example.uri, example.id)
                .with_title(example.title)
                .with_mime_type("application/json")
        }));
        resources.extend(self.catalogue.packs.iter().map(|pack| {
            Resource::new(pack.uri.clone(), format!("{}-{}", pack.id, pack.version))
                .with_title(pack.title.clone())
                .with_mime_type("application/json")
        }));
        Ok(ListResourcesResult::with_all_items(resources))
    }

    async fn read_resource(
        &self,
        request: ReadResourceRequestParams,
        _: RequestContext<RoleServer>,
    ) -> Result<ReadResourceResponse, ErrorData> {
        let uri = request.uri;
        let record = match uri.as_str() {
            UI_URI => {
                let mut ui =
                    json!({"csp":{"connectDomains":[],"resourceDomains":[]},"prefersBorder":true});
                if let Some(origin) = &self.public_origin {
                    ui["domain"] = json!(origin);
                }
                ResourceContents::text(self.app.to_string(), &uri)
                    .with_mime_type(UI_MIME)
                    .with_meta(MetaObject(object(json!({"ui":ui}))))
            }
            GUIDE_URI => ResourceContents::text(GUIDE, &uri).with_mime_type("text/markdown"),
            DESIGN_GUIDE_URI => {
                ResourceContents::text(DESIGN_GUIDE, &uri).with_mime_type("text/markdown")
            }
            COMPOSE_SKILL_URI => {
                ResourceContents::text(COMPOSE_SKILL, &uri).with_mime_type("text/markdown")
            }
            MAP_GUIDE_URI => {
                ResourceContents::text(MAP_GUIDE, &uri).with_mime_type("text/markdown")
            }
            MAP_EXAMPLES_URI => {
                ResourceContents::text(MAP_EXAMPLES, &uri).with_mime_type("application/json")
            }
            SCHEMA_URI => ResourceContents::text(
                serde_json::to_string(&schemars::schema_for!(Draft)).map_err(internal_error)?,
                &uri,
            )
            .with_mime_type("application/schema+json"),
            CATALOGUE_URI => ResourceContents::text(self.catalogue.directory.to_string(), &uri)
                .with_mime_type("application/json"),
            _ if CREATION_EXAMPLES.iter().any(|example| example.uri == uri) => {
                let example = self.catalogue.creation_example(&uri).ok_or_else(|| {
                    ErrorData::internal_error("The creation example did not pass validation.", None)
                })?;
                ResourceContents::text(example.to_string(), &uri).with_mime_type("application/json")
            }
            _ => {
                let pack = self
                    .catalogue
                    .packs
                    .iter()
                    .find(|pack| pack.uri == uri)
                    .ok_or_else(|| ErrorData::resource_not_found("Unknown catalogue URI", None))?;
                let data = serde_json::to_string(pack).map_err(internal_error)?;
                ResourceContents::text(data, &uri).with_mime_type("application/json")
            }
        };
        Ok(ReadResourceResult::new(vec![record]).into())
    }

    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        _: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        let args = Value::Object(request.arguments.unwrap_or_default());
        let result = match request.name.as_ref() {
            "prepare_creation" => parse(args, |input: Prepare| {
                if input.goal.trim().is_empty() || input.goal.len() > 2_000 {
                    return repair(
                        "INVALID_GOAL",
                        "/goal",
                        "Supply a goal between 1 and 2,000 bytes.",
                    );
                }
                CallToolResult::structured(self.catalogue.prepare(input))
            }),
            "search_places" => parse(args, |input: PlaceSearch| {
                if input.query.trim().is_empty() || input.query.len() > 120 {
                    return repair(
                        "INVALID_PLACE_QUERY",
                        "/query",
                        "Supply a city name or prefix of up to 120 bytes.",
                    );
                }
                if input.country_code.as_ref().is_some_and(|code| {
                    code.len() != 2 || !code.bytes().all(|c| c.is_ascii_alphabetic())
                }) {
                    return repair(
                        "INVALID_COUNTRY_CODE",
                        "/country_code",
                        "Use a two-letter ISO country code.",
                    );
                }
                if input.limit.is_some_and(|limit| !(1..=25).contains(&limit)) {
                    return repair(
                        "INVALID_RESULT_LIMIT",
                        "/limit",
                        "Request between 1 and 25 cities.",
                    );
                }
                CallToolResult::structured(search_places(input))
            }),
            "search_catalogue" => parse(args, |input: Search| {
                CallToolResult::structured(self.catalogue.search(&input))
            }),
            "get_resource" => parse(args, |input: ResourceRequest| self.get_resource(&input.id)),
            "validate_creation" => {
                parse(args, |input: CreationRequest| self.creation(input, false))
            }
            "render_creation" => parse(args, |input: CreationRequest| self.creation(input, true)),
            _ => return Err(ErrorData::invalid_params("Unknown tool", None)),
        };
        Ok(result.into())
    }
}

impl KnowledgeServer {
    fn get_resource(&self, id: &str) -> CallToolResult {
        let catalogue = &self.catalogue;
        let result = match id {
            GUIDE_URI | "historical-event" => json!({"uri":GUIDE_URI,"recipe":GUIDE}),
            DESIGN_GUIDE_URI | DESIGN_GUIDE_ID => {
                json!({"uri":DESIGN_GUIDE_URI,"guide":DESIGN_GUIDE})
            }
            COMPOSE_SKILL_URI | COMPOSE_SKILL_ID => {
                json!({"uri":COMPOSE_SKILL_URI,"skill":COMPOSE_SKILL})
            }
            MAP_GUIDE_URI | MAP_GUIDE_ID => json!({"uri":MAP_GUIDE_URI,"guide":MAP_GUIDE}),
            MAP_EXAMPLES_URI | MAP_EXAMPLES_ID => {
                json!({"uri":MAP_EXAMPLES_URI,"contracts":serde_json::from_str::<Value>(MAP_EXAMPLES).expect("map contracts are loaded at startup")})
            }
            SCHEMA_URI => json!({"uri":SCHEMA_URI,"schema":schemars::schema_for!(Draft)}),
            _ => {
                if let Some(pack) = catalogue.pack(id) {
                    json!({"uri":pack.uri,"pack":pack})
                } else if CREATION_EXAMPLES
                    .iter()
                    .any(|example| example.id == id || example.uri == id)
                {
                    let Some(example) = catalogue.creation_example(id) else {
                        return repair(
                            "INVALID_CREATION_EXAMPLE",
                            "/id",
                            "The creation example did not pass validation. Use the validated starter draft from prepare_creation.",
                        );
                    };
                    example
                } else if let Some(entry) = catalogue.entry(id) {
                    json!({"entry":entry})
                } else {
                    return repair(
                        "UNKNOWN_RESOURCE",
                        "/id",
                        "Use a known ID or exact URI returned by preparation or search.",
                    );
                }
            }
        };
        CallToolResult::structured(result)
    }

    fn creation(&self, request: CreationRequest, render: bool) -> CallToolResult {
        let CreationRequest {
            draft,
            target,
            base,
        } = request;
        let Some(pack) = self.catalogue.pack_for_draft(&draft) else {
            return repair(
                "UNKNOWN_TOPIC",
                "/draft/intent/scope/topic_id",
                "Run prepare_creation for a checked topic.",
            );
        };
        if let Some(base) = &base {
            let check = validate(&base.draft, pack, base.target);
            if !check.valid || check.digest != base.digest {
                return repair(
                    "STALE_REVISION",
                    "/base/digest",
                    "Provide the preceding validated draft and exact digest for its target.",
                );
            }
            if !evidence_unchanged(&base.draft, &draft) {
                return repair(
                    "EVIDENCE_CHANGED",
                    "/draft",
                    "Keep the pinned evidence, selected records and referenced claim IDs for this revision. Start a new creation for a different scope.",
                );
            }
        }
        let check = validate(&draft, pack, target);
        if !check.valid {
            let fallback = readable_fallback(&draft, pack);
            let mut result = CallToolResult::structured_error(
                json!({"status":"needs_repair","validation":check,"fallback":fallback}),
            );
            if let Some(text) = fallback {
                result.content.push(ContentBlock::text(text));
            }
            return result;
        }
        let view = build_view(&draft, pack);
        let fallback = view.fallback.clone();
        let mut result = if render && target != Target::Text {
            let export = if target == Target::SiteExport {
                match export_html(view.clone(), pack) {
                    Ok(html) => Some(html),
                    Err(_) => {
                        return repair(
                            "EXPORT_FAILED",
                            "/draft",
                            "Retry the export or use the sourced text.",
                        );
                    }
                }
            } else {
                None
            };
            let mut result = CallToolResult::structured(json!({
                "status":"rendered", "target":target, "validation":check, "draft":draft,
                "base_digest":base.as_ref().map(|base| &base.digest), "view":view,
                "delivery":{"export_available":export.is_some(),"offline":export.is_some(),"html_result_path":export.as_ref().map(|_| "/_meta/export_html")}
            }));
            if let Some(html) = export {
                result = result.with_meta(Some(MetaObject(object(json!({"export_html":html})))));
            }
            result
        } else {
            CallToolResult::structured(
                json!({"status":"validated","validation":check,"fallback":fallback}),
            )
        };
        result.content = vec![ContentBlock::text(fallback)];
        result
    }
}

fn parse<T: DeserializeOwned>(
    args: Value,
    call: impl FnOnce(T) -> CallToolResult,
) -> CallToolResult {
    match serde_json::from_value(args) {
        Ok(value) => call(value),
        Err(error) => repair(
            "INVALID_ARGUMENTS",
            "",
            &format!("Match the tool's input contract. {error}"),
        ),
    }
}

fn repair(code: &str, path: &str, repair: &str) -> CallToolResult {
    CallToolResult::structured_error(json!({"status":"needs_repair","issues":[{
        "code":code,"path":path,"severity":"blocking","repair":repair
    }]}))
}

fn internal_error(_: serde_json::Error) -> ErrorData {
    ErrorData::internal_error("Could not serialize the catalogue record", None)
}

fn object(value: Value) -> JsonObject {
    value
        .as_object()
        .expect("schema and metadata must be objects")
        .clone()
}

fn tool(
    name: &'static str,
    title: &'static str,
    description: impl Into<std::borrow::Cow<'static, str>>,
    schema: Value,
) -> Tool {
    Tool::new(name, description, object(schema))
        .with_title(title)
        .with_annotations(
            ToolAnnotations::with_title(title)
                .read_only(true)
                .destructive(false)
                .idempotent(true)
                .open_world(false),
        )
}

fn tools(catalogue: &Catalogue) -> Vec<Tool> {
    let targets = json!({"type":"string","enum":["text","mcp_app","site_export"]});
    let creation = json!({"type":"object","additionalProperties":false,"required":["draft","target"],"properties":{
        "draft":{"type":"object","description":"The complete draft returned by prepare_creation, with narrative adapted and evidence references intact."},
        "target":targets,
        "base":{"type":"object","additionalProperties":false,"required":["draft","target","digest"],"description":"Use for a follow-up that preserves the previous result's evidence.","properties":{"draft":{"type":"object"},"target":targets,"digest":{"type":"string"}}}
    }});
    vec![
        tool("prepare_creation", "Plan a sourced knowledge experience", format!("Plan a sourced answer or interactive experience for ordinary learning questions about {}. Returns a pinned draft, evidence gaps and design guidance. Prefer text for brief questions. Report unmatched or ambiguous subjects.", catalogue.topic_titles()),
            json!({"type":"object","additionalProperties":false,"required":["goal"],"properties":{"goal":{"type":"string","minLength":1,"maxLength":2000},"audience":{"type":"string"},"language":{"type":"string","description":"Language tag, e.g. en or fr"},"output_preference":targets,"host_capabilities":{"type":"object","additionalProperties":false,"properties":{"mcp_apps":{"type":"boolean","description":"Set only when the host can report MCP App support"}}},"topic_id":{"type":"string","description":"An already resolved topic ID for follow-up requests"}}})),
        tool("search_places", "Find city reference points", "Find modern city and capital points in pinned Natural Earth data. Match a name or prefix and optionally disambiguate by ISO alpha-2 country code. Returns bounded GeoJSON. Copy a feature’s properties.orientation_ref into draft.orientation_places to add a cited modern city reference. Historical event locations require independent evidence.",
            json!({"type":"object","additionalProperties":false,"required":["query"],"properties":{"query":{"type":"string","minLength":1,"maxLength":120},"country_code":{"type":"string","pattern":"^[A-Za-z]{2}$"},"limit":{"type":"integer","minimum":1,"maximum":25}}})),
        tool("search_catalogue", "Find knowledge sources and tools", "Search providers, reviewed topic packs, guides, creation examples and tools by capability, such as a map generator accepting GeoJSON. Results describe review, availability and reuse limitations. Call only configured tools in the host, according to their own contracts.",
            json!({"type":"object","additionalProperties":false,"properties":{"query":{"type":"string"},"kind":{"type":"string"},"access_status":{"type":"string","description":"Use available to find integrated resources; candidate, example and unknown preserve discovery distinctions."},"access_mode":{"type":"string","description":"For example, registered_tool or local_resource."},"capabilities":{"type":"array","items":{"type":"string"}},"input_format":{"type":"string"},"output_format":{"type":"string"},"target":targets,"offline":{"type":"boolean"},"cursor":{"type":"integer","minimum":0},"limit":{"type":"integer","minimum":1,"maximum":25}}})),
        tool("get_resource", "Read a catalogue record", "Retrieve one bounded pinned topic pack, provider, tool entry, recipe, design guide or validated creation example by its returned ID or URI. Use the source and claim records when adapting an explanation.",
            json!({"type":"object","additionalProperties":false,"required":["id"],"properties":{"id":{"type":"string"}}})),
        tool("validate_creation", "Check a sourced draft", "Validate the package and get actionable checks plus a readable sourced fallback on success. Use target text for a sourced response without a widget. A schema pass does not verify authored prose.", creation.clone()),
        tool("render_creation", "Show the sourced experience", "Display a validated historical experience with linked events, places, images and sources, or offer downloadable standalone HTML for site_export. For site_export, save the HTML from the top-level result _meta.export_html. Use after adapting and validating the prepared draft. Provide the same draft and target and keep the result's validated digest for follow-ups.", creation)
            .with_meta(MetaObject(object(json!({"ui":{"resourceUri":UI_URI}})))),
    ]
}

pub fn export_draft(draft: &Draft, pack: &Pack) -> Result<String, String> {
    let report = validate(draft, pack, Target::SiteExport);
    if report.valid {
        export_html(build_view(draft, pack), pack).map_err(|error| error.to_string())
    } else {
        Err(serde_json::to_string_pretty(&report).expect("validation report serializes"))
    }
}
