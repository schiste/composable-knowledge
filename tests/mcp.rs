use std::time::Duration;

use axum::{
    Router,
    body::{Body, to_bytes},
    http::{HeaderMap, Request, StatusCode},
};
use composable_knowledge::{catalogue::Catalogue, server::router};
use serde_json::{Value, json};
use tower::ServiceExt;

struct Client {
    service: Router,
    next_id: u64,
    session: Option<String>,
    protocol: Option<String>,
}

impl Client {
    fn new() -> Self {
        let hosts = vec!["localhost".into(), "example.toolforge.org".into()];
        Self {
            service: router(Catalogue::load().unwrap(), hosts, Vec::new()).unwrap(),
            next_id: 0,
            session: None,
            protocol: None,
        }
    }

    async fn exchange(
        &self,
        message: Value,
        host: &str,
        origin: Option<&str>,
    ) -> (StatusCode, HeaderMap, String) {
        let mut request = Request::post("/mcp")
            .header("host", host)
            .header("content-type", "application/json")
            .header("accept", "application/json, text/event-stream");
        if let Some(origin) = origin {
            request = request.header("origin", origin);
        }
        if let Some(session) = &self.session {
            request = request.header("mcp-session-id", session);
        }
        if let Some(protocol) = &self.protocol {
            request = request.header("mcp-protocol-version", protocol);
        }
        let response = self
            .service
            .clone()
            .oneshot(request.body(Body::from(message.to_string())).unwrap())
            .await
            .unwrap();
        let (parts, body) = response.into_parts();
        let bytes = tokio::time::timeout(Duration::from_secs(5), to_bytes(body, 3 * 1024 * 1024))
            .await
            .unwrap()
            .unwrap();
        (
            parts.status,
            parts.headers,
            String::from_utf8(bytes.to_vec()).unwrap(),
        )
    }

    async fn request(&mut self, method: &str, params: Value) -> Value {
        self.next_id += 1;
        let message = json!({"jsonrpc":"2.0","id":self.next_id,"method":method,"params":params});
        let (status, headers, body) = self.exchange(message, "example.toolforge.org", None).await;
        assert_eq!(status, StatusCode::OK, "{body}");
        if let Some(session) = headers.get("mcp-session-id") {
            self.session = Some(session.to_str().unwrap().into());
        }
        let reply = if headers
            .get("content-type")
            .is_some_and(|value| value.as_bytes().starts_with(b"text/event-stream"))
        {
            body.lines()
                .filter_map(|line| line.strip_prefix("data:"))
                .filter_map(|data| serde_json::from_str::<Value>(data.trim_start()).ok())
                .find(|reply| reply["id"] == self.next_id)
                .unwrap_or_else(|| panic!("No MCP reply for {method}."))
        } else {
            serde_json::from_str::<Value>(&body)
                .unwrap_or_else(|error| panic!("Invalid MCP reply for {method}: {error}"))
        };
        assert_eq!(reply["id"], self.next_id);
        assert!(reply.get("error").is_none(), "{reply}");
        reply["result"].clone()
    }

    async fn tool(&mut self, name: &str, arguments: Value) -> Value {
        self.request("tools/call", json!({"name":name,"arguments":arguments}))
            .await
    }

    async fn initialize(&mut self) {
        let result = self.request("initialize", json!({
            "protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"acceptance-test","version":"0.1"}
        })).await;
        assert!(result["capabilities"]["tools"].is_object());
        self.protocol = result["protocolVersion"].as_str().map(str::to_owned);
        let message = json!({"jsonrpc":"2.0","method":"notifications/initialized"});
        let (status, _, body) = self.exchange(message, "example.toolforge.org", None).await;
        assert_eq!(status, StatusCode::ACCEPTED, "{body}");
    }
}

#[tokio::test]
async fn scenes_and_tool_contracts_are_discoverable_and_examples_render() {
    let mut mcp = Client::new();
    mcp.initialize().await;
    let paris = mcp
        .tool(
            "search_places",
            json!({"query":"Paris","country_code":"fr"}),
        )
        .await;
    let cities = &paris["structuredContent"];
    assert_eq!(cities["type"], "FeatureCollection");
    assert_eq!(cities["source"]["version"], "5.1.2");
    assert_eq!(cities["features"][0]["id"], 1159151613_u64);
    assert_eq!(
        cities["features"][0]["geometry"]["coordinates"],
        json!([2.352992, 48.858092])
    );
    assert_eq!(
        cities["features"][0]["properties"]["coordinate_role"],
        "city_reference_point"
    );
    let other = mcp
        .tool(
            "search_places",
            json!({"query":"Paris","country_code":"JP"}),
        )
        .await;
    assert_eq!(other["structuredContent"]["features"], json!([]));
    let guides = mcp
        .tool(
            "search_catalogue",
            json!({"query":"creation example","kind":"example"}),
        )
        .await;
    let examples = guides["structuredContent"]["entries"].as_array().unwrap();
    assert_eq!(examples.len(), 2);

    for spec in examples {
        let fetched = mcp.tool("get_resource", json!({"id":spec["id"]})).await;
        let fetched = &fetched["structuredContent"];
        let uri = &spec["uri"];
        let resource = mcp.request("resources/read", json!({"uri":uri})).await;
        assert_eq!(
            serde_json::from_str::<Value>(resource["contents"][0]["text"].as_str().unwrap())
                .unwrap(),
            *fetched
        );

        let example = &fetched["example"];
        let draft = &example["draft"];
        let rendered = mcp
            .tool(
                "render_creation",
                json!({"draft":draft,"target":example["target"]}),
            )
            .await;
        assert_eq!(rendered["isError"], false, "{rendered}");
        let rendered = &rendered["structuredContent"];
        assert_eq!(
            rendered["validation"]["digest"],
            example["validation_digest"]
        );

        let focus = &example["expected_interactions"][0]["event_id"];
        let scene = rendered["view"]["scenes"]
            .as_array()
            .unwrap()
            .iter()
            .find(|scene| &scene["event_id"] == focus)
            .unwrap();
        assert!(
            scene["readout"]["evidence"]
                .as_array()
                .is_some_and(|evidence| !evidence.is_empty())
        );
    }

    let maps = mcp
        .tool(
            "search_catalogue",
            json!({
                "query":"map generator", "input_format":"creation_package", "kind":"component"
            }),
        )
        .await;
    let point_map = &maps["structuredContent"]["entries"][0];
    assert_eq!(point_map["id"], "point-map");
    assert_eq!(point_map["access"]["status"], "available");
    assert_eq!(
        point_map["input"]["coordinate_reference"]["axis_order"],
        json!(["longitude", "latitude"])
    );
    assert_eq!(
        point_map["output"]["formats"],
        json!(["interactive_features"])
    );

    let fetcher = mcp
        .tool(
            "search_catalogue",
            json!({
                "query":"fetch wikimedia", "kind":"tool"
            }),
        )
        .await;
    assert_eq!(fetcher["structuredContent"]["entries"][0]["id"], "wm-fetch");
    assert_eq!(
        fetcher["structuredContent"]["entries"][0]["access"]["status"],
        "candidate"
    );

    let quiz = mcp.tool("search_catalogue", json!({"query":"quiz"})).await;
    assert_eq!(quiz["structuredContent"]["entries"][0]["id"], "scene-check");

    let skill = mcp
        .tool("get_resource", json!({"id":"compose-sourced-experience"}))
        .await;
    assert!(
        skill["structuredContent"]["skill"]
            .as_str()
            .unwrap()
            .contains("`validate_creation`")
    );
}

#[tokio::test]
async fn evaluation_prompts_exercise_the_prepare_tool_without_a_listener() {
    let prompts: Value =
        serde_json::from_str(include_str!("../examples/evaluation/creation-prompts.json")).unwrap();
    let mut mcp = Client::new();
    mcp.initialize().await;

    for case in prompts["cases"].as_array().unwrap() {
        let response = mcp
            .tool("prepare_creation", json!({"goal":case["prompt"]}))
            .await;
        let result = &response["structuredContent"];
        let actual = json!({
            "status": result["status"],
            "topic_id": result["topic"]["id"],
            "target": result["target"]
        });
        for (field, expected) in case["expected"].as_object().unwrap() {
            assert_eq!(
                &actual[field], expected,
                "case {} field {field}",
                case["id"]
            );
        }
    }
}

#[tokio::test]
async fn streamable_http_tools_keep_evidence_through_render_revision_and_export() {
    let mut mcp = Client::new();
    mcp.initialize().await;
    let list = mcp.request("tools/list", json!({})).await;
    let tools = list["tools"].as_array().unwrap();
    let render = tools
        .iter()
        .find(|item| item["name"] == "render_creation")
        .unwrap();
    let uri = &render["_meta"]["ui"]["resourceUri"];
    let app = mcp.request("resources/read", json!({"uri":uri})).await;
    let html = app["contents"][0]["text"].as_str().unwrap();
    assert_eq!(app["contents"][0]["mimeType"], "text/html;profile=mcp-app");
    assert!(html.contains("ui/initialize") && html.contains("quai-photo-carnavalet"));

    let discovery = mcp
        .tool(
            "search_catalogue",
            json!({"query":"map generator","input_format":"geojson","offline":true}),
        )
        .await;
    let discovery = &discovery["structuredContent"];
    assert_eq!(discovery["matched_capability"], "map.generate");
    assert_eq!(discovery["entries"].as_array().unwrap().len(), 2);
    assert!(
        discovery["entries"]
            .as_array()
            .unwrap()
            .iter()
            .all(|entry| entry["access"]["status"] == "example")
    );

    let prepared = mcp.tool("prepare_creation", json!({"goal":"I want to know more about the Paris flood of the early twentieth century."})).await;
    let plan = &prepared["structuredContent"];
    assert_eq!(plan["topic"]["id"], "paris1910");
    let map_guide = mcp
        .tool("get_resource", json!({"id":plan["map_guide_uri"]}))
        .await;
    assert_eq!(
        map_guide["structuredContent"]["uri"],
        "knowledge://guides/interactive-map/v1"
    );
    assert!(
        map_guide["structuredContent"]["guide"]
            .as_str()
            .unwrap()
            .contains("reduced motion")
    );
    let guide_uri = &plan["design_guide_uri"];
    assert_eq!(guide_uri, "knowledge://guides/experience-design/v1");
    let resources = mcp.request("resources/list", json!({})).await;
    assert!(
        resources["resources"]
            .as_array()
            .unwrap()
            .iter()
            .any(|resource| resource["uri"] == *guide_uri)
    );
    let design = mcp
        .request("resources/read", json!({"uri":guide_uri}))
        .await;
    assert_eq!(design["contents"][0]["mimeType"], "text/markdown");
    let guides = mcp
        .tool(
            "search_catalogue",
            json!({"capabilities":["experience.design"]}),
        )
        .await;
    let guide = &guides["structuredContent"]["entries"][0];
    assert_eq!(&guide["uri"], guide_uri);
    assert_eq!(guide["access"]["status"], "available");
    assert!(
        design["contents"][0]["text"]
            .as_str()
            .unwrap()
            .starts_with("# Designing a sourced knowledge experience")
    );
    for id in [guide_uri, &guide["id"]] {
        let fetched = mcp.tool("get_resource", json!({"id":id})).await;
        assert_eq!(&fetched["structuredContent"]["uri"], guide_uri);
        assert_eq!(
            fetched["structuredContent"]["guide"],
            design["contents"][0]["text"]
        );
    }

    let schema = mcp
        .request("resources/read", json!({"uri":plan["package_schema_uri"]}))
        .await;
    assert_eq!(schema["contents"][0]["mimeType"], "application/schema+json");
    let pack = mcp
        .tool("get_resource", json!({"id":plan["topic"]["uri"]}))
        .await;
    assert_eq!(pack["structuredContent"]["pack"]["id"], "paris1910");

    let args = json!({"draft":plan["draft"],"target":plan["target"]});
    let checked = mcp.tool("validate_creation", args.clone()).await;
    let digest = &checked["structuredContent"]["validation"]["digest"];
    assert_eq!(checked["isError"], false, "{checked}");
    let rendered = mcp.tool("render_creation", args.clone()).await;
    let result = &rendered["structuredContent"];
    assert_eq!(&result["validation"]["digest"], digest);
    assert_eq!(result["view"]["media"].as_array().unwrap().len(), 2);
    assert!(
        rendered["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("8.62")
    );

    let mut revised = plan["draft"].clone();
    revised["intent"]["audience"] = json!("nine-year-old");
    revised["interaction"]["initial_state"]["place_id"] = json!("grands-augustins");
    let revision = mcp.tool("render_creation", json!({
        "draft":revised, "target":"mcp_app", "base":{"draft":plan["draft"],"target":"mcp_app","digest":digest}
    })).await;
    let result = &revision["structuredContent"];
    assert_eq!(&result["base_digest"], digest);
    assert_ne!(&result["validation"]["digest"], digest);
    assert_eq!(result["draft"]["selection"], plan["draft"]["selection"]);
    assert_eq!(
        result["view"]["initial_state"]["place_id"],
        "grands-augustins"
    );

    revised["selection"]["media_ids"]
        .as_array_mut()
        .unwrap()
        .push(json!("wrong-media"));
    let invalid = mcp
        .tool(
            "render_creation",
            json!({"draft":revised,"target":"mcp_app"}),
        )
        .await;
    assert_eq!(invalid["isError"], true);
    assert!(
        invalid["structuredContent"]["validation"]["issues"]
            .as_array()
            .unwrap()
            .iter()
            .any(|issue| issue["code"] == "UNKNOWN_MEDIA")
    );

    let concise = mcp
        .tool(
            "prepare_creation",
            json!({"goal":"In one sentence, what did 8.62 metres mean at Austerlitz?"}),
        )
        .await;
    let concise = &concise["structuredContent"];
    assert_eq!(concise["target"], "text");
    let fallback = mcp
        .tool(
            "validate_creation",
            json!({"draft":concise["draft"],"target":"text"}),
        )
        .await;
    let fallback = fallback["structuredContent"]["fallback"].as_str().unwrap();
    assert!(fallback.contains("8.62") && !fallback.contains("Saint-Lazare"));
    let gap = mcp
        .tool(
            "prepare_creation",
            json!({"goal":"What happened during the 2016 Paris flood?"}),
        )
        .await;
    assert_eq!(gap["structuredContent"]["status"], "insufficient_evidence");

    let apollo = mcp
        .tool(
            "prepare_creation",
            json!({"goal":"Explore the first Moon landing","output_preference":"site_export"}),
        )
        .await;
    let draft = &apollo["structuredContent"]["draft"];
    assert_eq!(draft["resources"][0]["version"], "v3");
    let embedded = mcp
        .tool(
            "render_creation",
            json!({"draft": draft, "target": "mcp_app"}),
        )
        .await;
    assert_eq!(
        embedded["isError"], false,
        "{}",
        embedded["structuredContent"]
    );
    let view = &embedded["structuredContent"]["view"];
    assert_eq!(view["presentation"], "apollo11-flight@0.1");
    let checkpoints = view["events"].as_array().unwrap();
    assert_eq!(checkpoints.len(), 12);
    assert_eq!(
        checkpoints[11]["flight_checkpoint"]["elapsed_seconds"],
        703_115
    );
    assert_eq!(
        checkpoints[6]["flight_checkpoint"]["transmission"]["evidence"]["source_id"],
        "nasa-air-to-ground"
    );
    let sources = view["sources"].as_array().unwrap();
    for checkpoint in checkpoints {
        let reading = &checkpoint["mission_reading"];
        assert_ne!(reading["story"]["text"], reading["engineering"]["text"]);
        let readout = &reading["engineering_readout"];
        assert!(!readout["label"].as_str().unwrap().trim().is_empty());
        assert!(!readout["value"].as_str().unwrap().trim().is_empty());
        for level in ["story", "flight", "engineering", "insight"] {
            let note = &reading[level];
            assert!(!note["text"].as_str().unwrap().is_empty());
            let evidence = note["evidence"].as_array().unwrap();
            assert!(!evidence.is_empty());
            for citation in evidence {
                assert!(!citation["locator"].as_str().unwrap().is_empty());
                assert!(
                    sources
                        .iter()
                        .any(|source| source["id"] == citation["source_id"])
                );
            }
        }
    }
    assert_eq!(view["media"].as_array().unwrap().len(), 12);
    assert!(
        view["fallback"]
            .as_str()
            .unwrap()
            .contains("Altitude at burn start")
    );

    let older = mcp
        .tool("get_resource", json!({"id":"knowledge://apollo11/core/v1"}))
        .await;
    assert_eq!(older["structuredContent"]["pack"]["version"], "v1");
    let previous = mcp
        .tool(
            "prepare_creation",
            json!({"goal":"Explore the first Moon landing","topic_id":"knowledge://apollo11/core/v1"}),
        )
        .await;
    let legacy = mcp
        .tool(
            "validate_creation",
            json!({"draft":previous["structuredContent"]["draft"],"target":"mcp_app"}),
        )
        .await;
    assert_eq!(legacy["isError"], false, "{}", legacy["structuredContent"]);

    let export = mcp
        .tool(
            "render_creation",
            json!({"draft":draft,"target":"site_export"}),
        )
        .await;
    assert_eq!(export["isError"], false, "{}", export["structuredContent"]);
    let html = export["_meta"]["export_html"].as_str().unwrap();
    assert!(html.contains("data:image/jpeg;base64,") && html.contains("Neil Armstrong / NASA"));
    assert!(html.contains("nasa-brand-center/images-and-media"));
}

#[tokio::test]
async fn rejects_an_unlisted_host_or_origin() {
    let mcp = Client::new();
    let message = json!({"jsonrpc":"2.0","id":1,"method":"ping"});
    let (host_status, _, _) = mcp
        .exchange(message.clone(), "unlisted.example", None)
        .await;
    let (origin_status, _, _) = mcp
        .exchange(
            message,
            "example.toolforge.org",
            Some("https://unlisted.example"),
        )
        .await;
    assert!(host_status.is_client_error());
    assert_eq!(origin_status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn unfamiliar_topic_composes_a_lookup_via_public_tools() {
    let mut mcp = Client::new();
    mcp.initialize().await;
    let goal = "What did Darwin see on his voyage aboard the Beagle?";
    let plan = mcp.tool("prepare_creation", json!({"goal":goal})).await;
    let plan = &plan["structuredContent"];
    assert_eq!(plan["topic"]["id"], "darwin-beagle");
    let matches = mcp.tool("search_catalogue", json!({"capabilities":["city.search"],"access_status":"available","access_mode":"registered_tool"})).await;
    let lookup = matches["structuredContent"]["entries"][0]["invocation"]["tool"]
        .as_str()
        .unwrap();
    let result = mcp
        .tool(lookup, json!({"query":"Sydney","country_code":"AU"}))
        .await;
    let reference = &result["structuredContent"]["features"][0]["properties"]["orientation_ref"];
    let mut draft = plan["draft"].clone();
    draft["orientation_places"] = json!([reference]);
    let args = json!({"draft":draft,"target":"mcp_app"});
    let check = mcp.tool("validate_creation", args.clone()).await;
    assert_eq!(
        check["structuredContent"]["validation"]["valid"], true,
        "{check}"
    );
    let rendered = mcp.tool("render_creation", args).await;
    let view = &rendered["structuredContent"]["view"];
    assert_eq!(view["presentation"], "checkpoint-journey@0.1");
    assert_eq!(view["scenes"].as_array().unwrap().len(), 5);
    assert_eq!(view["orientation_places"].as_array().unwrap().len(), 1);
    let sydney = view["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["id"] == "sydney")
        .unwrap();
    assert_eq!(sydney["place_ids"], json!(["sydney-cove"]));
    assert_ne!(view["orientation_places"][0]["id"], "sydney-cove");
    for question in [
        "Tell me about Darwin’s theory of evolution",
        "How did Darwin’s voyage compare with the first Moon landing?",
        "Tell me about Darwin’s Beagle voyages in 1810",
    ] {
        let response = mcp.tool("prepare_creation", json!({"goal":question})).await;
        assert_eq!(
            response["structuredContent"]["status"], "insufficient_evidence",
            "{question}"
        );
    }
}

#[tokio::test]
async fn public_service_declares_its_configured_origin_and_verifies_ownership() {
    use composable_knowledge::{
        render::UI_URI,
        server::{PublicApp, public_router},
    };
    let challenge_path = "/.well-known/openai-apps-challenge";
    let mut client = Client::new();
    let get_challenge = || {
        Request::builder()
            .uri(challenge_path)
            .body(Body::empty())
            .unwrap()
    };
    assert_eq!(
        client
            .service
            .clone()
            .oneshot(get_challenge())
            .await
            .unwrap()
            .status(),
        StatusCode::NOT_FOUND
    );
    for invalid in [
        "http://example.org",
        "https://example.org/path",
        "https://user@example.org",
        "https://example.org#fragment",
        "https://example.org:invalid",
    ] {
        assert!(PublicApp::new(Some(invalid.into()), None).is_err());
    }
    assert!(PublicApp::new(None, Some("token\n".into())).is_err());
    let app = PublicApp::new(
        Some("https://example.toolforge.org/".into()),
        Some("portal-token-123".into()),
    )
    .unwrap();
    client.service = public_router(
        Catalogue::load().unwrap(),
        vec!["example.toolforge.org".into()],
        vec![],
        app,
    )
    .unwrap();
    let response = client
        .service
        .clone()
        .oneshot(get_challenge())
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert!(
        response.headers()["content-type"]
            .to_str()
            .unwrap()
            .starts_with("text/plain")
    );
    assert_eq!(
        &to_bytes(response.into_body(), 100).await.unwrap()[..],
        b"portal-token-123"
    );
    client.initialize().await;
    let res = client
        .request("resources/read", json!({"uri":UI_URI}))
        .await;
    let meta = &res["contents"][0]["_meta"]["ui"];
    assert_eq!(meta["domain"], "https://example.toolforge.org");
    assert_eq!(meta["csp"]["connectDomains"], json!([]));
}
