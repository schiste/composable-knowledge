use crate::package::{Pack, Target, starter_draft, validate};
use serde::Deserialize;
use serde_json::{Value, json};

pub const SCHEMA_URI: &str = "knowledge://schemas/creation-package/v0.1";
pub const GUIDE_URI: &str = "knowledge://recipes/historical-event/v0.1";
pub const CATALOGUE_URI: &str = "knowledge://catalogue/v1";
pub const DESIGN_GUIDE_ID: &str = "experience-design";
pub const DESIGN_GUIDE_URI: &str = "knowledge://guides/experience-design/v1";
pub const DESIGN_GUIDE: &str = include_str!("../docs/experience-design.md");
pub const MAP_EXAMPLES_ID: &str = "map-generator-examples";
pub const MAP_EXAMPLES_URI: &str = "knowledge://examples/map-generators/v1";
pub const MAP_EXAMPLES: &str = include_str!("../examples/catalogue/map-generators.json");
pub const COMPOSE_SKILL_ID: &str = "compose-sourced-experience";
pub const COMPOSE_SKILL_URI: &str = "knowledge://skills/compose-sourced-experience/v1";
pub const COMPOSE_SKILL: &str =
    include_str!("../examples/skills/compose-sourced-experience/SKILL.md");
pub const MAP_GUIDE_ID: &str = "interactive-map-guide";
pub const MAP_GUIDE_URI: &str = "knowledge://guides/interactive-map/v1";
pub const MAP_GUIDE: &str =
    include_str!("../examples/skills/compose-sourced-experience/references/maps.md");
pub const GUIDE: &str = include_str!("../docs/recipe.md");

pub struct CreationExample {
    pub id: &'static str,
    pub uri: &'static str,
    pub title: &'static str,
    topic_uri: &'static str,
    goal: &'static str,
    event_id: &'static str,
    expected: &'static str,
    readable: &'static str,
}

pub const CREATION_EXAMPLES: [CreationExample; 2] = [
    CreationExample {
        id: "apollo-descent-example",
        uri: "knowledge://examples/apollo-descent/v1",
        title: "Apollo 11 descent scene",
        topic_uri: "knowledge://apollo11/core/v3",
        goal: "Why did Eagle keep going through the computer alarms during Apollo 11's descent?",
        event_id: "landing",
        expected: "Selecting Landing focuses the descent scene. Raising detail reveals guidance overload alarms with the original source locator while progress stays at that checkpoint.",
        readable: "Read the descent answer, measurement and evidence in the sourced fallback.",
    },
    CreationExample {
        id: "paris-peak-example",
        uri: "knowledge://examples/paris-flood-peak/v1",
        title: "Paris 1910 gauge scene",
        topic_uri: "knowledge://paris1910/core/v1",
        goal: "Explore what happened before the Seine reached its peak in the January 1910 Paris flood.",
        event_id: "peak",
        expected: "Selecting the peak focuses the Austerlitz reading. The context photograph keeps its actual date and credit. Selecting another event updates the documented places and explanation.",
        readable: "Read the 8.62 metre gauge reading and its source without the map.",
    },
];

#[derive(Clone, Debug)]
pub struct Catalogue {
    pub packs: Vec<Pack>,
    pub directory: Value,
}

#[derive(Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Search {
    pub query: String,
    pub kind: Option<String>,
    pub capabilities: Vec<String>,
    pub input_format: Option<String>,
    pub output_format: Option<String>,
    pub target: Option<Target>,
    pub offline: Option<bool>,
    pub cursor: usize,
    pub limit: Option<usize>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Prepare {
    pub goal: String,
    #[serde(default)]
    pub audience: Option<String>,
    #[serde(default)]
    pub language: Option<String>,
    #[serde(default)]
    pub output_preference: Option<Target>,
    #[serde(default)]
    pub topic_id: Option<String>,
    #[serde(default)]
    pub host_capabilities: HostCapabilities,
}

#[derive(Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct HostCapabilities {
    pub mcp_apps: Option<bool>,
}

impl Catalogue {
    pub fn load() -> Result<Self, serde_json::Error> {
        let packs = [
            include_str!("../data/packs/paris1910/v1.json"),
            include_str!("../data/packs/apollo11/v3.json"),
            include_str!("../data/packs/apollo11/v2.json"),
            include_str!("../data/packs/apollo11/v1.json"),
        ]
        .into_iter()
        .map(serde_json::from_str)
        .collect::<Result<Vec<Pack>, _>>()?;
        let mut directory: Value = serde_json::from_str(include_str!("../data/catalogue.json"))?;
        let entries = directory["entries"].as_array_mut().ok_or_else(|| {
            <serde_json::Error as serde::de::Error>::custom("catalogue entries must be an array")
        })?;
        let map_examples: Value = serde_json::from_str(MAP_EXAMPLES)?;
        entries.extend(values(&map_examples["entries"]).iter().cloned());
        entries.extend(CREATION_EXAMPLES.iter().map(|example| json!({
            "id": example.id, "title": example.title, "version": "1", "kind": "example",
            "capabilities": ["experience.compose_scene"], "summary": example.goal,
            "uri": example.uri, "access": {"mode": "local_resource", "status": "available"},
            "input": {"formats": ["creation_package"]},
            "output": {"formats": ["creation_package"], "delivery_targets": [Target::McpApp,Target::SiteExport], "offline": true}
        })));
        entries.extend([
            json!({"id":"historical-event","title":"Historical event recipe","version":"0.1","kind":"recipe","capabilities":["experience.historical_event"],"summary":"Explain a documented event across time and place.","uri":GUIDE_URI,"access":{"status":"available"}}),
            json!({
                "id": DESIGN_GUIDE_ID, "title": "Experience design guide",
                "version": "1", "kind": "guide", "capabilities": ["experience.design"],
                "summary": "Choose a useful interaction, stage evidence and adapt the view to the reader.",
                "uri": DESIGN_GUIDE_URI, "access": {"status": "available"}
            }),
            json!({
                "id": COMPOSE_SKILL_ID, "title": "Compose a sourced experience", "version": "1",
                "kind": "skill", "capabilities": ["experience.compose_scene"],
                "summary": "Optional skill wrapping the standard MCP creation workflow.",
                "uri": COMPOSE_SKILL_URI, "access": {"mode": "local_resource", "status": "available"}
            }),
            json!({
                "id": "historical-scene", "title": "Linked historical scene", "version": "0.1",
                "kind": "component", "capabilities": ["experience.compose_scene"],
                "summary": "Link a readable question and answer, archival evidence and a checked readout to one selected event.",
                "uri": SCHEMA_URI, "access": {"mode": "registered_component", "status": "available"},
                "input": {"formats": ["creation_package"], "field": "scenes"},
                "output": {"formats": ["linked_scene"], "interactive": true, "offline": true,
                    "delivery_targets": [Target::McpApp,Target::SiteExport]},
                "fallback": "Sourced answer with the recorded readout and evidence locators.",
                "examples": CREATION_EXAMPLES.iter().map(|example| example.uri).collect::<Vec<_>>()
            }),
            json!({
                "id": MAP_GUIDE_ID, "title": "Interactive map design guide", "version": "1",
                "kind": "guide", "capabilities": ["map.design"],
                "summary": "Plan a sourced, animated or interactive map with accessible controls and an offline fallback.",
                "uri": MAP_GUIDE_URI, "access": {"mode": "local_resource", "status": "available"}
            }),
            json!({
                "id": "point-map", "title": "Documented point map", "version": "0.1",
                "kind": "component", "capabilities": ["map.generate", "map.select_place"],
                "summary": "Plot checked locations from a pinned creation package and select records by place ID.",
                "uri": GUIDE_URI, "access": {"mode": "registered_component", "status": "available"},
                "input": {"formats": ["creation_package"], "geometry_types": ["Point"],
                    "coordinate_reference": {"id": "OGC:CRS84", "axis_order": ["longitude", "latitude"]}},
                "output": {"formats": ["interactive_features"], "interactive": true, "offline": true,
                    "delivery_targets": [Target::McpApp,Target::SiteExport],
                    "attribution": {"preserves": ["source_ids", "precision", "coordinate_role"], "location": "place details"}},
                "dependencies": ["map@0.1 renderer"], "external_data_sent": [],
                "source_policy": {"required": "Use geometry from the pinned pack with its coordinate role and source."},
                "failure_modes": [{"code": "NO_CHECKED_COORDINATES", "repair": "Use place-list@0.1."}],
                "examples": [{"status": "validated_package", "uri": CREATION_EXAMPLES[1].uri}]
            }),
        ]);
        entries.extend([
            component(
                "timeline",
                "Documented timeline",
                "time.select_event",
                "Dated events and intervals, with event and date-range selection.",
            ),
            component(
                "media",
                "Historical media viewer",
                "media.inspect",
                "Attributed images and catalogue references linked by date or place.",
            ),
            component(
                "explanation",
                "Sourced explanation",
                "text.explain",
                "Narrative blocks with claim-level evidence and a focused event account.",
            ),
            component(
                "sources",
                "Source inspector",
                "source.inspect",
                "Inspect a source and its evidence locator from the point of use.",
            ),
        ]);
        Ok(Self { packs, directory })
    }

    pub fn pack(&self, id: &str) -> Option<&Pack> {
        self.packs
            .iter()
            .find(|pack| pack.id == id || pack.uri == id)
    }

    pub fn pack_for_draft(&self, draft: &crate::package::Draft) -> Option<&Pack> {
        let topic = &draft.intent.scope.topic_id;
        draft
            .resources
            .first()
            .and_then(|resource| self.pack(&resource.uri))
            .filter(|pack| &pack.id == topic)
            .or_else(|| self.pack(topic))
    }

    pub fn entry(&self, id: &str) -> Option<&Value> {
        values(&self.directory["entries"])
            .iter()
            .find(|entry| entry["id"] == id)
    }

    pub fn creation_example(&self, id: &str) -> Option<Value> {
        let example = CREATION_EXAMPLES
            .iter()
            .find(|example| id == example.id || id == example.uri)?;
        let pack = self.pack(example.topic_uri)?;
        let target = Target::McpApp;
        let draft = starter_draft(pack, target, example.goal, "en");
        let validation = validate(&draft, pack, target);
        if !validation.valid {
            return None;
        }
        Some(json!({
            "uri": example.uri,
            "example": {
                "version": "1", "title": example.title, "draft": draft, "target": target,
                "validation_digest": validation.digest,
                "expected_interactions": [
                    {"action": "select_event", "event_id": example.event_id, "result": example.expected},
                    {"action": "reset", "result": "Restore the experience overview."}
                ],
                "readable_equivalent": example.readable
            }
        }))
    }

    pub fn prepare(&self, request: Prepare) -> Value {
        let goal = request.goal.trim();
        let lower = goal.to_lowercase();
        let topic = request
            .topic_id
            .as_deref()
            .or_else(|| resolve_topic(&lower));
        let Some(pack) = topic.and_then(|id| self.pack(id)) else {
            return json!({
                "status":"insufficient_evidence",
                "message":"No checked topic pack matched this scope. Ask for the intended topic if ambiguous, or answer from separately verified sources.",
                "available_topics":self.packs.iter().map(|pack| &pack.title).collect::<std::collections::BTreeSet<_>>(),
            });
        };
        let concise = [
            "one sentence",
            "in a sentence",
            "brief answer",
            "text only",
            "en une phrase",
            "8.62",
            "8,62",
        ]
        .iter()
        .any(|token| lower.contains(token));
        let preferred = request.output_preference.unwrap_or(if concise {
            Target::Text
        } else {
            Target::McpApp
        });
        let target = match (preferred, request.host_capabilities.mcp_apps) {
            (Target::McpApp, Some(false)) => Target::Text,
            _ => preferred,
        };
        let language = request.language.as_deref().unwrap_or("en");
        let mut draft = starter_draft(pack, target, goal, language);
        let gauge_question = ["8.62", "8,62"].iter().any(|token| lower.contains(token));
        if pack.id == "paris1910" && target == Target::Text && gauge_question {
            draft
                .narrative
                .retain(|block| block.claim_ids.iter().any(|claim| claim == "gauge-peak"));
        }
        if let Some(audience) = request.audience {
            draft.intent.audience = audience;
        }
        let gaps = [
            (!pack.places.iter().any(|place| place.geometry.is_some()))
                .then_some("No verified point coordinates. Use the documented place list."),
            (!pack
                .media
                .iter()
                .any(|media| media.rights.embed && media.asset_path.is_some()))
            .then_some("No bundled preview. Use attributed media record links."),
        ]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
        json!({
            "status":"ready",
            "topic": {"id":pack.id,"title":pack.title,"scope":pack.scope,"uri":pack.uri,"version":pack.version},
            "target":target,
            "assumption":format!("Interpreting the question as {}.", pack.title),
            "recipe_uri":GUIDE_URI,
            "design_guide_uri":DESIGN_GUIDE_URI,
            "map_guide_uri":(target != Target::Text && pack.places.iter().any(|place| place.geometry.is_some())).then_some(MAP_GUIDE_URI),
            "creation_example_uri":CREATION_EXAMPLES.iter().find(|example| example.topic_uri == pack.uri).map(|example| example.uri),
            "package_schema_uri":SCHEMA_URI,
            "evidence_gaps":gaps,
            "draft":draft,
            "next":"Read the pinned pack with get_resource and consult the design guide and creation example for an interactive view. Adapt the narrative to the user's goal and audience while keeping claim IDs. Validate the draft; render it when a view or export is useful."
        })
    }

    pub fn search(&self, query: &Search) -> Value {
        let text = query.query.trim().to_lowercase();
        let aliases = &self.directory["capability_aliases"];
        let alias = aliases
            .get(&text)
            .and_then(Value::as_str)
            .or(match text.as_str() {
                "map generator" | "make a map" | "plot these places" => Some("map.generate"),
                _ => None,
            });
        let target = query.target.map(|target| json!(target));
        let mut matches: Vec<_> = values(&self.directory["entries"])
            .iter()
            .filter_map(|entry| {
                let capabilities = &entry["capabilities"];
                if query
                    .kind
                    .as_ref()
                    .is_some_and(|kind| entry["kind"] != *kind)
                    || query
                        .capabilities
                        .iter()
                        .any(|capability| !contains(capabilities, capability))
                    || query
                        .input_format
                        .as_ref()
                        .is_some_and(|format| !contains(&entry["input"]["formats"], format))
                    || query
                        .output_format
                        .as_ref()
                        .is_some_and(|format| !contains(&entry["output"]["formats"], format))
                    || target.as_ref().is_some_and(|target| {
                        !values(&entry["output"]["delivery_targets"]).contains(target)
                    })
                    || query
                        .offline
                        .is_some_and(|offline| entry["output"]["offline"] != offline)
                {
                    return None;
                }
                let haystack = format!(
                    "{} {} {} {} {}",
                    entry["id"],
                    entry["title"],
                    entry["summary"],
                    capabilities,
                    entry["description"]
                )
                .to_lowercase();
                let score = if text.is_empty() {
                    1
                } else if alias.is_some_and(|v| contains(capabilities, v)) {
                    8
                } else if haystack.contains(&text) {
                    4
                } else if text.split_whitespace().all(|word| haystack.contains(word)) {
                    2
                } else {
                    return None;
                };
                let usable = entry["access"]["status"] == "available";
                Some((score, usable, entry))
            })
            .collect();
        matches.sort_by(|left, right| {
            (right.0, right.1)
                .cmp(&(left.0, left.1))
                .then_with(|| left.2["id"].as_str().cmp(&right.2["id"].as_str()))
        });
        let limit = query.limit.unwrap_or(8).clamp(1, 25);
        let entries: Vec<_> = matches
            .iter()
            .skip(query.cursor)
            .take(limit)
            .map(|(_, _, entry)| *entry)
            .collect();
        let next = query.cursor.saturating_add(entries.len());
        json!({"entries": entries, "matched_capability":alias, "next_cursor":(next < matches.len()).then_some(next)})
    }
}

fn component(id: &str, title: &str, capability: &str, summary: &str) -> Value {
    json!({
        "id": id, "title": title, "version": "0.1", "kind": "component",
        "capabilities": [capability], "summary": summary, "uri": GUIDE_URI,
        "input": {"formats": ["creation_package"]},
        "output": {"formats": ["component_config"], "offline": true, "delivery_targets": ["mcp_app", "site_export"]},
        "access": {"status": "available"}
    })
}

fn resolve_topic(goal: &str) -> Option<&'static str> {
    let named_years = goal
        .split(|c: char| !c.is_ascii_digit())
        .filter_map(|word| {
            (word.len() == 4)
                .then(|| word.parse::<u16>().ok())
                .flatten()
        })
        .filter(|year| (1800..=2100).contains(year));
    let paris = ["paris", "seine", "austerlitz"]
        .iter()
        .any(|token| goal.contains(token))
        && ["flood", "crue", "inondation", "1910", "8.62", "8,62"]
            .iter()
            .any(|token| goal.contains(token))
        && !["november", "novembre"]
            .iter()
            .any(|token| goal.contains(token))
        && named_years.clone().all(|year| year == 1910);
    let apollo = (goal.contains("apollo")
        && goal
            .split(|c: char| !c.is_ascii_digit())
            .any(|token| token == "11")
        || goal.contains("first moon landing")
        || goal.contains("premier alunissage"))
        && named_years.clone().all(|year| year == 1969);
    match (paris, apollo) {
        (true, false) => Some("paris1910"),
        (false, true) => Some("apollo11"),
        _ => None,
    }
}

fn values(value: &Value) -> &[Value] {
    value.as_array().map(Vec::as_slice).unwrap_or_default()
}

fn contains(list: &Value, value: &str) -> bool {
    values(list).iter().any(|entry| entry == value)
}
