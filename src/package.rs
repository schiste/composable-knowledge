//! Versioned creation packages, deterministic validation, and delivery data.

pub use crate::learning::{
    BenchState, CheckOption, GuessTarget, Lab, LabDataset, LabGuess, LabLesson, LabStep,
    SceneCheck, SceneGuess, SceneTerm, ViewCheck, ViewGuess, ViewTerm,
};
use crate::learning::{check_problems, guess_problems, term_problems};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;
use std::sync::LazyLock;

use crate::maps::{
    CITY_INDEX, CITY_PRECISION, CITY_ROLE, CITY_SOURCE_CREDIT, CITY_SOURCE_ID, CITY_SOURCE_TERMS,
    CITY_SOURCE_URL, CITY_SOURCE_VERSION, resolve_city,
};

pub const VERSION: &str = "0.1";
pub const INTERACTION_PROFILE: &str = "historical-event-selection@0.1";
pub const SCENE_VERSION: &str = "0.1";
const MAX_ORIENTATION_PLACES: usize = 25;

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct DateRange {
    pub from: String,
    pub through: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct RecordDate {
    pub from: String,
    pub through: String,
    pub precision: String,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Pack {
    pub id: String,
    pub uri: String,
    pub version: String,
    pub title: String,
    pub summary: String,
    pub scope: DateRange,
    pub languages: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub presentation: Option<Presentation>,
    pub sources: Vec<Source>,
    pub claims: Vec<Claim>,
    pub events: Vec<Event>,
    pub places: Vec<Place>,
    pub media: Vec<Media>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lab: Option<Lab>,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub enum Presentation {
    #[serde(rename = "apollo11-flight@0.1")]
    Apollo11Flight,
    #[serde(rename = "checkpoint-journey@0.1")]
    CheckpointJourney,
    #[serde(rename = "resampling-lab@0.1")]
    ResamplingLab,
}

/// A host may select a different registered layout while retaining the evidence.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
pub enum Layout {
    #[serde(rename = "linked-records@0.1")]
    LinkedRecords,
    #[serde(rename = "checkpoint-journey@0.1")]
    CheckpointJourney,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Source {
    pub id: String,
    pub title: String,
    pub url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credit: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Eq, Ord, PartialEq, PartialOrd, Serialize)]
pub struct Citation {
    pub source_id: String,
    pub locator: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Claim {
    pub id: String,
    pub statement: String,
    pub evidence: Vec<Citation>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub measurement: Option<Measurement>,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Measurement {
    pub quantity: String,
    pub value: f64,
    pub unit: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct FlightCheckpoint {
    pub elapsed_seconds: u32,
    pub approximate: bool,
    pub phase: FlightPhase,
    pub stage: String,
    pub evidence: Vec<Citation>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transmission: Option<Transmission>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FlightPhase {
    Launch,
    EarthOrbit,
    MoonBurn,
    Outbound,
    LunarOrbit,
    LunarDescent,
    Landing,
    Moonwalk,
    LunarAscent,
    EarthBurn,
    Reentry,
    Splashdown,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Transmission {
    pub speaker: String,
    pub text: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub elapsed_seconds: Option<u32>,
    pub evidence: Citation,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Event {
    pub id: String,
    pub title: String,
    pub date: Option<RecordDate>,
    #[serde(default)]
    pub description: Option<String>,
    pub claim_ids: Vec<String>,
    pub place_ids: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flight_checkpoint: Option<FlightCheckpoint>,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Place {
    pub id: String,
    pub title: String,
    pub role: String,
    pub geometry: Option<Geometry>,
    #[serde(default)]
    pub geometry_note: Option<String>,
    pub evidence: Vec<Citation>,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Geometry {
    #[serde(rename = "type")]
    pub kind: String,
    pub coordinates: [f64; 2],
    pub role: String,
    pub precision: String,
    pub source_id: String,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Media {
    pub id: String,
    pub title: String,
    pub date: Option<RecordDate>,
    pub place_ids: Vec<String>,
    pub event_ids: Vec<String>,
    pub source_id: String,
    pub attribution: String,
    #[serde(default)]
    pub alt: Option<String>,
    pub rights: MediaRights,
    #[serde(default)]
    pub asset_path: Option<String>,
    #[serde(default)]
    pub evidence: Vec<Citation>,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct MediaRights {
    pub link: bool,
    pub embed: bool,
    pub copy: bool,
    #[serde(flatten)]
    pub metadata: BTreeMap<String, serde_json::Value>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum Target {
    Text,
    McpApp,
    SiteExport,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Draft {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layout: Option<Layout>,
    pub schema_version: String,
    pub intent: Intent,
    pub recipe: Recipe,
    pub resources: Vec<Resource>,
    pub selection: Selection,
    /// Modern places for geographic orientation, resolved from the city lookup index.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[schemars(length(max = MAX_ORIENTATION_PLACES))]
    pub orientation_places: Vec<OrientationPlaceRef>,
    pub narrative: Vec<Block>,
    pub components: Vec<Component>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub scenes: Vec<Scene>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub interaction: Option<Interaction>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Scene {
    pub id: String,
    pub version: String,
    pub event_id: String,
    pub title: String,
    pub question: String,
    pub answer: SceneAnswer,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media: Option<SceneMedia>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub readout: Option<SceneReadout>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub terms: Vec<SceneTerm>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub guess: Option<SceneGuess>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub check: Option<SceneCheck>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SceneAnswer {
    pub text: String,
    pub claim_ids: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SceneMedia {
    pub media_id: String,
    pub role: SceneMediaRole,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum SceneMediaRole {
    EventEvidence,
    ArchivalContext,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(tag = "source", rename_all = "snake_case", deny_unknown_fields)]
pub enum SceneReadout {
    ClaimMeasurement { claim_id: String },
    MissionReading,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Intent {
    pub goal: String,
    pub scope: Scope,
    pub audience: String,
    pub language: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Scope {
    pub topic_id: String,
    pub from: String,
    pub through: String,
    pub resolution: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Recipe {
    pub id: String,
    pub version: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Resource {
    pub id: String,
    pub uri: String,
    pub version: String,
}

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Selection {
    pub event_ids: Vec<String>,
    pub place_ids: Vec<String>,
    pub media_ids: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct OrientationPlaceRef {
    pub city_id: u64,
    pub source_id: String,
    pub source_version: String,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum BlockKind {
    Factual,
    Guidance,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Block {
    pub id: String,
    pub kind: BlockKind,
    pub text: String,
    #[serde(default)]
    pub claim_ids: Vec<String>,
}

impl From<&Claim> for Block {
    fn from(claim: &Claim) -> Self {
        Self {
            id: claim.id.clone(),
            kind: BlockKind::Factual,
            text: claim.statement.clone(),
            claim_ids: vec![claim.id.clone()],
        }
    }
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Component {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub data: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mode: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub measurement_role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub display_role: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Interaction {
    pub profile: String,
    pub initial_state: SelectionState,
}

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SelectionState {
    pub date_range: Option<DateRange>,
    pub event_id: Option<String>,
    pub place_id: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct Issue {
    pub code: String,
    pub severity: String,
    pub path: String,
    pub repair: String,
}

impl Issue {
    pub fn blocking(code: &str, path: impl Into<String>, repair: &str) -> Self {
        Self {
            code: code.into(),
            severity: "blocking".into(),
            path: path.into(),
            repair: repair.into(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct Validation {
    pub valid: bool,
    pub digest: String,
    pub issues: Vec<Issue>,
    pub assessment: Assessment,
}

#[derive(Clone, Debug, Serialize)]
pub struct Assessment {
    pub deterministic: &'static str,
    pub source_support: &'static str,
    pub target: Target,
    pub recipe_version: &'static str,
    pub renderer_version: &'static str,
    pub evidence_uri: String,
}

fn calendar_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 10
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || [&bytes[..4], &bytes[5..7], &bytes[8..]]
            .iter()
            .any(|part| !part.iter().all(u8::is_ascii_digit))
    {
        return false;
    }
    let year = value[..4].parse::<u16>().unwrap_or_default();
    let month = value[5..7].parse::<u8>().unwrap_or_default();
    let day = value[8..10].parse::<u8>().unwrap_or_default();
    let days = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if year % 400 == 0 || (year % 4 == 0 && year % 100 != 0) => 29,
        2 => 28,
        _ => 0,
    };
    year > 0 && (1..=days).contains(&day)
}

fn date_range(from: &str, through: &str) -> bool {
    calendar_date(from) && calendar_date(through) && from <= through
}

fn scoped(date: &Option<RecordDate>, scope: &Scope) -> bool {
    date.as_ref().is_none_or(|date| {
        date_range(&date.from, &date.through)
            && scope.from <= date.through
            && date.from <= scope.through
    })
}

fn matches_range(date: Option<&RecordDate>, range: &DateRange) -> bool {
    date.is_some_and(|date| date.from <= range.through && range.from <= date.through)
}

fn visible_place(
    place_id: &str,
    state: &SelectionState,
    selection: &Selection,
    pack: &Pack,
) -> bool {
    if !selection.place_ids.iter().any(|id| id == place_id) {
        return false;
    }
    if state.date_range.is_none() && state.event_id.is_none() {
        return true;
    }
    let matches_event = pack.events.iter().any(|event| {
        selection.event_ids.contains(&event.id)
            && event.place_ids.iter().any(|id| id == place_id)
            && (state.event_id.as_ref() == Some(&event.id)
                || state
                    .date_range
                    .as_ref()
                    .is_some_and(|range| matches_range(event.date.as_ref(), range)))
    });
    let matches_media = pack.media.iter().any(|medium| {
        selection.media_ids.contains(&medium.id)
            && medium.place_ids.iter().any(|id| id == place_id)
            && (state
                .event_id
                .as_ref()
                .is_some_and(|id| medium.event_ids.contains(id))
                || state
                    .date_range
                    .as_ref()
                    .is_some_and(|range| matches_range(medium.date.as_ref(), range)))
    });
    matches_event || matches_media
}

fn identifier(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 100
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

pub fn supports_narrative_language(language: &str) -> bool {
    let (base, region) = language.split_once('-').unwrap_or((language, ""));
    matches!(base, "en" | "fr")
        && (region.is_empty()
            || (region.len() == 2 && region.bytes().all(|byte| byte.is_ascii_alphabetic())))
        && !language.ends_with('-')
}

fn safe_link(url: &str) -> bool {
    // Source links are user-initiated. Allow only public HTTPS address syntax.
    url.strip_prefix("https://").is_some_and(|tail| {
        let authority = tail.split(['/', '?', '#']).next().unwrap_or_default();
        !authority.is_empty()
            && !authority.contains('@')
            && !tail.contains('\\')
            && !tail.chars().any(|c| c.is_control() || c.is_whitespace())
    })
}

fn linkable(source: &Source) -> bool {
    safe_link(&source.url)
        && source
            .metadata
            .get("review")
            .and_then(|review| review["status"].as_str())
            == Some("reviewed")
        && source
            .metadata
            .get("rights")
            .and_then(|rights| rights["link"].as_bool())
            == Some(true)
}

fn can_preview(medium: &Media, target: Target) -> bool {
    medium.asset_path.is_some()
        && match target {
            Target::McpApp => medium.rights.embed,
            Target::SiteExport => medium.rights.copy,
            Target::Text => false,
        }
}

fn coordinates(place: &Place) -> Option<Coordinates> {
    let point = place.geometry.as_ref()?;
    let [longitude, latitude] = point.coordinates;
    (point.kind == "Point"
        && !point.role.trim().is_empty()
        && !point.precision.trim().is_empty()
        && place
            .evidence
            .iter()
            .any(|citation| citation.source_id == point.source_id)
        && (-180.0..=180.0).contains(&longitude)
        && (-90.0..=90.0).contains(&latitude))
    .then_some(Coordinates {
        latitude,
        longitude,
        role: point.role.clone(),
        precision: point.precision.clone(),
        source_id: point.source_id.clone(),
    })
}

fn eligible_sources(pack: &Pack, citations: &[Citation]) -> bool {
    !citations.is_empty()
        && citations.iter().all(|citation| {
            !citation.locator.trim().is_empty()
                && pack
                    .sources
                    .iter()
                    .any(|source| source.id == citation.source_id && linkable(source))
        })
}

fn reviewed_claim<'a>(pack: &'a Pack, id: &str) -> Option<&'a Claim> {
    pack.claims.iter().find(|claim| {
        claim.id == id
            && claim
                .metadata
                .get("review")
                .and_then(|review| review["status"].as_str())
                == Some("reviewed")
            && eligible_sources(pack, &claim.evidence)
    })
}

fn claim_in_scope(pack: &Pack, scope: &Scope, id: &str) -> bool {
    let mut events = pack
        .events
        .iter()
        .filter(|event| event.claim_ids.iter().any(|claim| claim == id))
        .peekable();
    events.peek().is_none() || events.any(|event| scoped(&event.date, scope))
}

fn validate_scenes(draft: &Draft, pack: &Pack) -> Vec<Issue> {
    let mut issues = Vec::new();
    if draft.scenes.is_empty() {
        return issues;
    }
    let mut check = |condition: bool, code: &str, path: String, repair: &str| {
        if !condition {
            issues.push(Issue::blocking(code, path, repair));
        }
    };
    check(
        draft.recipe.id == "historical-event",
        "SCENE_REQUIRES_LINKED_RECIPE",
        "/scenes".into(),
        "Use the historical-event recipe for scenes, or put the readable answer in sourced narrative.",
    );
    check(
        draft.scenes.len() <= 12,
        "TOO_MANY_SCENES",
        "/scenes".into(),
        "Choose up to 12 checkpoints to guide the reader through.",
    );
    let mut scene_ids = BTreeSet::new();
    let mut scene_events = BTreeSet::new();
    for (index, scene) in draft.scenes.iter().enumerate() {
        let path = format!("/scenes/{index}");
        check(
            identifier(&scene.id) && scene_ids.insert(&scene.id),
            "INVALID_SCENE_ID",
            format!("{path}/id"),
            "Give each scene a unique, simple ID.",
        );
        check(
            scene.version == SCENE_VERSION,
            "UNSUPPORTED_SCENE_VERSION",
            format!("{path}/version"),
            "Use scene version 0.1.",
        );
        check(
            scene_events.insert(&scene.event_id),
            "DUPLICATE_SCENE_EVENT",
            format!("{path}/event_id"),
            "Use one scene for this checkpoint.",
        );
        let event = pack.events.iter().find(|event| {
            event.id == scene.event_id && draft.selection.event_ids.contains(&event.id)
        });
        check(
            event.is_some(),
            "UNRESOLVED_SCENE_EVENT",
            format!("{path}/event_id"),
            "Bind the scene to an event in the package selection.",
        );
        check(
            !scene.title.trim().is_empty() && scene.title.len() <= 160,
            "INVALID_SCENE_TITLE",
            format!("{path}/title"),
            "Give the scene a short title of at most 160 bytes.",
        );
        check(
            !scene.question.trim().is_empty() && scene.question.len() <= 300,
            "INVALID_SCENE_QUESTION",
            format!("{path}/question"),
            "Ask one focused question of at most 300 bytes.",
        );
        check(
            !scene.answer.text.trim().is_empty() && scene.answer.text.len() <= 4000,
            "MISSING_READABLE_SCENE_ANSWER",
            format!("{path}/answer/text"),
            "Provide a readable answer of 1–4000 bytes that works without the interactive scene.",
        );
        check(
            !scene.answer.claim_ids.is_empty(),
            "MISSING_SCENE_CLAIMS",
            format!("{path}/answer/claim_ids"),
            "Cite at least one pinned claim that answers the question.",
        );
        if let Some(event) = event {
            check(
                scene
                    .answer
                    .claim_ids
                    .iter()
                    .any(|id| event.claim_ids.contains(id)),
                "SCENE_ANSWER_EVENT_MISMATCH",
                format!("{path}/answer/claim_ids"),
                "Cite a claim associated with the scene's event alongside any supporting context.",
            );
        }
        let mut answer_claims = BTreeSet::new();
        for (claim_index, id) in scene.answer.claim_ids.iter().enumerate() {
            let claim_path = format!("{path}/answer/claim_ids/{claim_index}");
            check(
                answer_claims.insert(id),
                "DUPLICATE_CLAIM_REFERENCE",
                claim_path.clone(),
                "Cite each claim at most once in the scene answer.",
            );
            check(
                reviewed_claim(pack, id).is_some(),
                "UNRESOLVED_SCENE_CLAIM",
                claim_path.clone(),
                "Use a reviewed claim with pinned locators from the selected pack.",
            );
            check(
                claim_in_scope(pack, &draft.intent.scope, id),
                "DATE_SCOPE_MISMATCH",
                claim_path,
                "Cite a claim in the package's date scope.",
            );
        }
        let reader = term_problems(&scene.terms, &scene.answer)
            .into_iter()
            .chain(
                scene
                    .check
                    .iter()
                    .flat_map(|question| check_problems(question, &scene.answer)),
            )
            .chain(scene.guess.iter().flat_map(|guess| {
                let recorded = recorded_measurement(pack, &guess.claim_id);
                guess_problems(guess, scene, recorded.map(|(_, measurement)| measurement))
            }));
        for (code, at, repair) in reader {
            check(false, code, format!("{path}{at}"), repair);
        }
        if let Some(media) = &scene.media {
            let medium = pack.media.iter().find(|medium| {
                medium.id == media.media_id && draft.selection.media_ids.contains(&medium.id)
            });
            check(
                medium.is_some(),
                "UNRESOLVED_SCENE_MEDIA",
                format!("{path}/media/media_id"),
                "Use an eligible medium from the package selection, or omit the media binding.",
            );
            if let Some(medium) = medium {
                check(
                    media.role != SceneMediaRole::EventEvidence
                        || medium.event_ids.contains(&scene.event_id),
                    "SCENE_MEDIA_EVENT_MISMATCH",
                    format!("{path}/media/role"),
                    "Choose a record explicitly linked to this event, or use archival_context for a separate record.",
                );
            }
        }
        if let (Some(readout), Some(event)) = (&scene.readout, event) {
            check(
                resolve_scene_readout(readout, pack, event).is_some(),
                "SCENE_READOUT_UNAVAILABLE",
                format!("{path}/readout"),
                "Choose a checked measurement or engineering reading attached to this event, or omit the readout.",
            );
        }
    }
    issues
}

fn validate_orientation_places(places: &[OrientationPlaceRef]) -> Vec<Issue> {
    if places.len() > MAX_ORIENTATION_PLACES {
        return vec![Issue::blocking(
            "ORIENTATION_LIMIT_EXCEEDED",
            "/orientation_places",
            "Use at most 25 modern city references.",
        )];
    }
    let mut seen = BTreeSet::new();
    places
        .iter()
        .enumerate()
        .filter_map(|(index, reference)| {
            let (code, repair) = if resolve_city(reference).is_none() {
                (
                    "INVALID_ORIENTATION_REFERENCE",
                    "Copy the exact orientation_ref from a search_places result.",
                )
            } else if !seen.insert(reference.city_id) {
                (
                    "DUPLICATE_ORIENTATION_REFERENCE",
                    "Include each modern city reference once.",
                )
            } else {
                return None;
            };
            Some(Issue::blocking(
                code,
                format!("/orientation_places/{index}"),
                repair,
            ))
        })
        .collect()
}

pub fn validate(draft: &Draft, pack: &Pack, target: Target) -> Validation {
    let mut issues = Vec::new();
    let mut warnings = Vec::new();
    let mut check = |condition: bool, code: &str, path: String, repair: &str| {
        if !condition {
            issues.push(Issue::blocking(code, path, repair));
        }
    };
    check(
        draft.schema_version == VERSION,
        "UNSUPPORTED_SCHEMA",
        "/schema_version".into(),
        "Use package schema 0.1.",
    );
    let linked = draft.recipe.id == "historical-event";
    if draft.layout == Some(Layout::CheckpointJourney) && target != Target::Text {
        let dated_count = pack
            .events
            .iter()
            .filter(|event| event.date.is_some() && draft.selection.event_ids.contains(&event.id))
            .count();
        check(
            linked && dated_count >= 2 && draft.components.iter().any(|c| c.kind == "timeline@0.1"),
            "JOURNEY_NEEDS_CHECKPOINTS",
            "/layout".into(),
            "Choose at least two documented dated events with timeline@0.1, or use linked-records@0.1.",
        );
    }
    check(
        draft.recipe.version == VERSION && (linked || draft.recipe.id == "sourced-text"),
        "UNSUPPORTED_RECIPE",
        "/recipe".into(),
        "Use historical-event@0.1 or sourced-text@0.1.",
    );
    let scope = &draft.intent.scope;
    check(
        scope.topic_id == pack.id
            && date_range(&scope.from, &scope.through)
            && scope.from >= pack.scope.from
            && scope.through <= pack.scope.through,
        "SCOPE_OUTSIDE_PACK",
        "/intent/scope".into(),
        "Use a valid inclusive calendar range inside the pinned topic scope.",
    );
    check(
        matches!(
            scope.resolution.as_str(),
            "assumed_from_request" | "explicit" | "clarified"
        ),
        "INVALID_SCOPE_RESOLUTION",
        "/intent/scope/resolution".into(),
        "Use assumed_from_request, explicit, or clarified.",
    );
    let language_supported = supports_narrative_language(&draft.intent.language);
    check(
        language_supported,
        "UNSUPPORTED_LANGUAGE",
        "/intent/language".into(),
        "Set the authored narrative language to en or fr, optionally with a region.",
    );
    let base_language = draft.intent.language.split('-').next().unwrap_or_default();
    if language_supported
        && !pack
            .languages
            .iter()
            .any(|language| language == base_language)
    {
        warnings.push(Issue {
            code: "ORIGINAL_LABELS_PRESERVED".into(),
            severity: "warning".into(),
            path: "/intent/language".into(),
            repair: "Narrative can be translated. Catalogue labels, locators, and original records keep their published wording.".into(),
        });
    }
    check(
        !draft.intent.goal.trim().is_empty() && draft.intent.goal.len() <= 4000,
        "INVALID_GOAL",
        "/intent/goal".into(),
        "Provide a goal of 1–4000 bytes.",
    );
    check(
        !draft.intent.audience.trim().is_empty() && draft.intent.audience.len() <= 200,
        "INVALID_AUDIENCE",
        "/intent/audience".into(),
        "Provide an audience of 1–200 bytes.",
    );
    check(
        matches!(draft.resources.as_slice(), [resource] if resource.id == "core" && resource.uri == pack.uri && resource.version == pack.version),
        "UNPINNED_RESOURCE",
        "/resources".into(),
        "Pin the plan's exact core resource URI and version.",
    );

    let events = &draft.selection.event_ids;
    let places = &draft.selection.place_ids;
    let media = &draft.selection.media_ids;
    let sources = |citations: &[Citation]| eligible_sources(pack, citations);
    let claims =
        |ids: &[String]| !ids.is_empty() && ids.iter().all(|id| reviewed_claim(pack, id).is_some());
    for (ids, key) in [
        (events, "event_ids"),
        (places, "place_ids"),
        (media, "media_ids"),
    ] {
        let mut seen = BTreeSet::new();
        for (index, id) in ids.iter().enumerate() {
            check(
                identifier(id) && seen.insert(id),
                "INVALID_SELECTION_ID",
                format!("/selection/{key}/{index}"),
                "Use a unique record ID from the pinned pack.",
            );
        }
    }
    for (index, id) in events.iter().enumerate() {
        let path = format!("/selection/event_ids/{index}");
        match pack.events.iter().find(|event| event.id == *id) {
            Some(event) => {
                check(
                    scoped(&event.date, scope),
                    "DATE_SCOPE_MISMATCH",
                    path.clone(),
                    "Remove the event or choose a supported scope overlapping its documented date.",
                );
                check(
                    claims(&event.claim_ids),
                    "UNRESOLVED_EVIDENCE",
                    path.clone(),
                    "Choose an event with pinned claims and source locators.",
                );
                if let Some(checkpoint) = &event.flight_checkpoint {
                    check(
                        sources(&checkpoint.evidence)
                            && checkpoint.transmission.as_ref().is_none_or(|transmission| {
                                sources(std::slice::from_ref(&transmission.evidence))
                            }),
                        "UNRESOLVED_FLIGHT_EVIDENCE",
                        path.clone(),
                        "Choose checkpoints with sourced mission timing and transcripts.",
                    );
                }
                check(
                    event.place_ids.iter().all(|id| places.contains(id)),
                    "MISSING_RELATED_PLACE",
                    path,
                    "Include the event's related place IDs in the selection.",
                );
            }
            None => check(
                false,
                "UNKNOWN_EVENT",
                path,
                "Use an event ID from the pinned pack.",
            ),
        }
    }
    for (index, id) in places.iter().enumerate() {
        let path = format!("/selection/place_ids/{index}");
        let place = pack.places.iter().find(|place| place.id == *id);
        check(
            place.is_some(),
            "UNKNOWN_PLACE",
            path.clone(),
            "Use a place ID from the pinned pack.",
        );
        if let Some(place) = place {
            check(
                sources(&place.evidence),
                "UNRESOLVED_EVIDENCE",
                path,
                "Choose a place with pinned sources and locators.",
            );
        }
    }
    for (index, id) in media.iter().enumerate() {
        let path = format!("/selection/media_ids/{index}");
        match pack.media.iter().find(|medium| medium.id == *id) {
            Some(medium) => {
                check(
                    scoped(&medium.date, scope),
                    "DATE_SCOPE_MISMATCH",
                    path.clone(),
                    "Remove the media item or choose a supported scope overlapping its depicted date.",
                );
                check(
                    medium.place_ids.iter().all(|id| places.contains(id)),
                    "MISSING_RELATED_PLACE",
                    path.clone(),
                    "Include the media item's depicted places in the selection.",
                );
                check(
                    medium
                        .event_ids
                        .iter()
                        .all(|id| pack.events.iter().any(|event| event.id == *id)),
                    "UNRESOLVED_MEDIA_EVENT",
                    path.clone(),
                    "Choose media whose explicit event relationships resolve in the pinned pack.",
                );
                check(
                    medium.rights.link
                        && !medium.attribution.trim().is_empty()
                        && medium
                            .metadata
                            .get("review")
                            .and_then(|review| review["status"].as_str())
                            == Some("reviewed")
                        && pack
                            .sources
                            .iter()
                            .any(|source| source.id == medium.source_id && linkable(source))
                        && medium
                            .evidence
                            .iter()
                            .any(|citation| citation.source_id == medium.source_id)
                        && sources(&medium.evidence),
                    "UNRESOLVED_MEDIA_SOURCE",
                    path,
                    "Choose media with an allowed catalogue link, locator and credit.",
                );
            }
            None => check(
                false,
                "UNKNOWN_MEDIA",
                path,
                "Use a media ID from the pinned pack.",
            ),
        }
    }

    check(
        draft
            .narrative
            .iter()
            .any(|block| block.kind == BlockKind::Factual)
            && draft.narrative.len() <= 32,
        "INVALID_NARRATIVE",
        "/narrative".into(),
        "Provide 1–32 blocks, with at least one sourced factual block.",
    );
    let mut ids = BTreeSet::new();
    for (index, block) in draft.narrative.iter().enumerate() {
        let path = format!("/narrative/{index}");
        check(
            identifier(&block.id) && ids.insert(&block.id),
            "INVALID_BLOCK_ID",
            format!("{path}/id"),
            "Use a unique, simple block ID of at most 100 characters.",
        );
        check(
            !block.text.trim().is_empty() && block.text.len() <= 8000,
            "INVALID_BLOCK_TEXT",
            format!("{path}/text"),
            "Provide a block of 1–8000 bytes.",
        );
        check(
            block.kind != BlockKind::Factual || !block.claim_ids.is_empty(),
            "MISSING_CLAIM_REFERENCE",
            format!("{path}/claim_ids"),
            "Link a supporting claim from the pinned pack or remove the factual block.",
        );
        let mut references = BTreeSet::new();
        for (claim_index, id) in block.claim_ids.iter().enumerate() {
            let path = format!("{path}/claim_ids/{claim_index}");
            check(
                references.insert(id),
                "DUPLICATE_CLAIM_REFERENCE",
                path.clone(),
                "Cite each claim at most once in a block.",
            );
            check(
                claims(std::slice::from_ref(id)),
                "UNRESOLVED_CLAIM",
                path.clone(),
                "Use a claim ID with pinned source locators from the core pack.",
            );
            check(
                claim_in_scope(pack, scope, id),
                "DATE_SCOPE_MISMATCH",
                path,
                "Use a claim associated with an event in the selected scope.",
            );
        }
    }

    let mut component_ids = BTreeSet::new();
    let mut component_kinds = BTreeSet::new();
    for (index, component) in draft.components.iter().enumerate() {
        let path = format!("/components/{index}");
        check(
            identifier(&component.id) && component_ids.insert(&component.id),
            "INVALID_COMPONENT_ID",
            format!("{path}/id"),
            "Use a unique, simple component ID of at most 100 characters.",
        );
        check(
            component_kinds.insert(component.kind.as_str()),
            "DUPLICATE_COMPONENT",
            format!("{path}/type"),
            "Use each registered component type once.",
        );
        let binding = match component.kind.as_str() {
            "timeline@0.1" => Some("selection.event_ids"),
            "map@0.1" | "place-list@0.1" => Some("selection.place_ids"),
            "media@0.1" => Some("selection.media_ids"),
            "explanation@0.1" => Some("narrative"),
            "source-inspector@0.1" => Some("core"),
            _ => None,
        };
        check(
            binding.is_some(),
            "UNKNOWN_COMPONENT",
            format!("{path}/type"),
            "Use a versioned component from the recipe registry.",
        );
        if let Some(binding) = binding {
            check(
                component.data == binding,
                "INVALID_COMPONENT_BINDING",
                format!("{path}/data"),
                "Use the registered data binding for this component.",
            );
        }
        if component.kind == "map@0.1" {
            check(
                pack.places
                    .iter()
                    .any(|place| places.contains(&place.id) && coordinates(place).is_some()),
                "MAP_GEOMETRY_UNAVAILABLE",
                format!("{path}/data"),
                "Use the place list, or select a place with checked coordinates and a documented role.",
            );
        }
        if component.kind == "media@0.1" {
            check(
                !media.is_empty(),
                "COMPONENT_DATA_UNAVAILABLE",
                format!("{path}/data"),
                "Select an eligible media record or omit the media component.",
            );
            if component.mode.as_deref() == Some("preview") && target != Target::Text {
                let selected_media = || {
                    pack.media
                        .iter()
                        .filter(|medium| media.contains(&medium.id))
                };
                let eligible = selected_media().any(|medium| can_preview(medium, target));
                if target == Target::SiteExport {
                    let loses_preview = selected_media().any(|medium| {
                        can_preview(medium, Target::McpApp)
                            && !can_preview(medium, Target::SiteExport)
                    });
                    if !eligible || loses_preview {
                        warnings.push(Issue {
                            code: "MEDIA_PREVIEW_DEGRADED".into(),
                            severity: "warning".into(),
                            path: format!("{path}/mode"),
                            repair: "The export uses credited record links for previews without offline copying rights or bundled assets.".into(),
                        });
                    }
                } else {
                    check(
                        eligible,
                        "MEDIA_PREVIEW_UNAVAILABLE",
                        format!("{path}/mode"),
                        "Use catalogue_link mode, or choose cleared previews available for this target.",
                    );
                }
            }
            check(
                matches!(
                    component.mode.as_deref(),
                    Some("catalogue_link" | "preview")
                ),
                "INVALID_COMPONENT_MODE",
                format!("{path}/mode"),
                "Choose catalogue_link or preview for media delivery.",
            );
        } else {
            check(
                component.mode.is_none(),
                "INVALID_COMPONENT_MODE",
                format!("{path}/mode"),
                "Remove the mode from this component.",
            );
        }
        for (field, role) in [
            ("measurement_role", &component.measurement_role),
            ("display_role", &component.display_role),
        ] {
            if role.is_some() {
                check(
                    false,
                    "MEASUREMENT_ROLE_MISMATCH",
                    format!("{path}/{field}"),
                    "Remove the override and use the quantity from the pinned measured claim.",
                );
            }
        }
    }
    if linked {
        check(
            !events.is_empty() && component_kinds.contains("timeline@0.1"),
            "TIMELINE_REQUIRED",
            "/components".into(),
            "Select documented events and add the timeline component.",
        );
        check(
            places.is_empty() || component_kinds.contains("place-list@0.1"),
            "PLACE_LIST_REQUIRED",
            "/components".into(),
            "Provide the accessible place list for the selected places.",
        );
        check(
            media.is_empty() || component_kinds.contains("media@0.1"),
            "MEDIA_COMPONENT_REQUIRED",
            "/components".into(),
            "Add a media component or clear the media selection.",
        );
        check(
            component_kinds.contains("explanation@0.1")
                && component_kinds.contains("source-inspector@0.1"),
            "MISSING_REQUIRED_COMPONENT",
            "/components".into(),
            "Include the explanation and source inspector.",
        );
        check(
            draft
                .interaction
                .as_ref()
                .is_some_and(|interaction| interaction.profile == INTERACTION_PROFILE),
            "UNSUPPORTED_INTERACTION",
            "/interaction/profile".into(),
            "Use historical-event-selection@0.1.",
        );
        if let Some(interaction) = &draft.interaction {
            let state = &interaction.initial_state;
            check(
                state.date_range.is_none() || state.event_id.is_none(),
                "INVALID_INITIAL_STATE",
                "/interaction/initial_state".into(),
                "Choose either a date range or an event for initial focus.",
            );
            check(
                state.date_range.as_ref().is_none_or(|range| {
                    date_range(&range.from, &range.through)
                        && range.from >= scope.from
                        && range.through <= scope.through
                }),
                "INVALID_INITIAL_DATE_RANGE",
                "/interaction/initial_state/date_range".into(),
                "Use a valid inclusive date range inside the package scope, or clear the date filter.",
            );
            check(
                state.event_id.as_ref().is_none_or(|id| events.contains(id)),
                "UNKNOWN_INITIAL_EVENT",
                "/interaction/initial_state/event_id".into(),
                "Choose a selected event or clear the event focus.",
            );
            check(
                state
                    .place_id
                    .as_ref()
                    .is_none_or(|id| visible_place(id, state, &draft.selection, pack)),
                "INITIAL_PLACE_NOT_VISIBLE",
                "/interaction/initial_state/place_id".into(),
                "Choose a place visible in the initial date or event view, or clear the place focus.",
            );
        }
    } else {
        check(
            draft.selection == Selection::default(),
            "INVALID_TEXT_SELECTION",
            "/selection".into(),
            "Use narrative claim references for sourced text.",
        );
        check(
            draft.components.is_empty(),
            "INVALID_TEXT_COMPONENTS",
            "/components".into(),
            "Use sourced text without components.",
        );
        check(
            draft.interaction.is_none(),
            "INVALID_TEXT_INTERACTION",
            "/interaction".into(),
            "Omit interaction for sourced text.",
        );
        check(
            target != Target::McpApp,
            "TARGET_REQUIRES_LINKED_RECIPE",
            "/recipe".into(),
            "Deliver sourced text to the text target or choose the linked recipe.",
        );
    }
    issues.extend(validate_scenes(draft, pack));
    issues.extend(validate_orientation_places(&draft.orientation_places));
    let valid = issues.is_empty();
    issues.extend(warnings);
    let pins_mission_reading = draft
        .scenes
        .iter()
        .any(|scene| matches!(scene.readout, Some(SceneReadout::MissionReading)));
    let bytes = if pins_mission_reading && let Some(fixture) = mission_fixture(pack) {
        serde_json::to_vec(&(VERSION, target, draft, pack, fixture.json))
    } else {
        serde_json::to_vec(&(VERSION, target, draft, pack))
    }
    .expect("package wire types serialize to JSON");
    let mut digest = Sha256::new();
    digest.update(bytes);
    if !draft.orientation_places.is_empty() {
        digest.update(CITY_INDEX);
    }
    Validation {
        valid,
        digest: format!("sha256:{:x}", digest.finalize()),
        issues,
        assessment: Assessment {
            deterministic: if valid { "passed" } else { "failed" },
            source_support: "unreviewed",
            target,
            recipe_version: VERSION,
            renderer_version: VERSION,
            evidence_uri: pack.uri.clone(),
        },
    }
}

pub fn evidence_unchanged(base: &Draft, revision: &Draft) -> bool {
    fn claim_ids(draft: &Draft) -> BTreeSet<&str> {
        draft
            .narrative
            .iter()
            .flat_map(|block| block.claim_ids.iter().map(String::as_str))
            .collect()
    }
    base.intent.scope.topic_id == revision.intent.scope.topic_id
        && base.intent.scope.from == revision.intent.scope.from
        && base.intent.scope.through == revision.intent.scope.through
        && base.resources == revision.resources
        && base.selection == revision.selection
        && base.orientation_places == revision.orientation_places
        && claim_ids(base) == claim_ids(revision)
        && base.scenes.len() == revision.scenes.len()
        && base.scenes.iter().all(|scene| {
            revision.scenes.iter().any(|revised| {
                scene.id == revised.id
                    && scene.event_id == revised.event_id
                    && scene.answer.claim_ids.iter().collect::<BTreeSet<_>>()
                        == revised.answer.claim_ids.iter().collect::<BTreeSet<_>>()
                    && scene.media == revised.media
                    && scene.readout == revised.readout
            })
        })
}

/// A readable fallback is eligible when its authored narrative passes its own checks.
pub fn readable_fallback(draft: &Draft, pack: &Pack) -> Option<String> {
    let mut text = draft.clone();
    if !validate_orientation_places(&text.orientation_places).is_empty() {
        text.orientation_places.clear();
    }
    if !text.scenes.is_empty() {
        text.components
            .retain(|component| component.kind != "map@0.1");
        if validate(&text, pack, Target::Text).valid {
            return Some(build_view(&text, pack).fallback);
        }
    }
    text.recipe = Recipe {
        id: "sourced-text".into(),
        version: VERSION.into(),
    };
    text.selection = Selection::default();
    text.components.clear();
    text.scenes.clear();
    text.interaction = None;
    validate(&text, pack, Target::Text)
        .valid
        .then(|| build_view(&text, pack).fallback)
}

#[derive(Deserialize)]
struct SceneFixture {
    topic_pack_uri: String,
    language: String,
    scenes: Vec<Scene>,
}

static SCENE_FIXTURES: LazyLock<Vec<SceneFixture>> = LazyLock::new(|| {
    crate::embedded::SCENES
        .iter()
        .map(|fixture| {
            serde_json::from_str(fixture)
                .expect("bundled scene fixture must follow the scene format")
        })
        .collect()
});

fn starter_scenes(pack: &Pack, language: &str) -> Vec<Scene> {
    let language = language.split('-').next().unwrap_or_default();
    SCENE_FIXTURES
        .iter()
        .find(|fixture| fixture.topic_pack_uri == pack.uri && fixture.language == language)
        .map_or_else(Vec::new, |fixture| fixture.scenes.clone())
}

pub fn starter_draft(pack: &Pack, target: Target, goal: &str, language: &str) -> Draft {
    let linked = target != Target::Text && !pack.events.is_empty();
    let selection = if linked {
        Selection {
            event_ids: pack.events.iter().map(|event| event.id.clone()).collect(),
            place_ids: pack.places.iter().map(|place| place.id.clone()).collect(),
            media_ids: pack
                .media
                .iter()
                .filter(|medium| medium.rights.link)
                .map(|medium| medium.id.clone())
                .collect(),
        }
    } else {
        Selection::default()
    };
    let mut components = Vec::new();
    if linked {
        let mut add = |id: &str, kind: &str, data: &str, mode: Option<&str>| {
            components.push(Component {
                id: id.into(),
                kind: kind.into(),
                data: data.into(),
                mode: mode.map(str::to_owned),
                measurement_role: None,
                display_role: None,
            })
        };
        add("timeline", "timeline@0.1", "selection.event_ids", None);
        if pack.places.iter().any(|place| coordinates(place).is_some()) {
            add("map", "map@0.1", "selection.place_ids", None);
        }
        if !selection.place_ids.is_empty() {
            add("places", "place-list@0.1", "selection.place_ids", None);
        }
        if !selection.media_ids.is_empty() {
            let preview = pack
                .media
                .iter()
                .filter(|medium| selection.media_ids.contains(&medium.id))
                .any(|medium| can_preview(medium, target));
            add(
                "media",
                "media@0.1",
                "selection.media_ids",
                Some(if preview { "preview" } else { "catalogue_link" }),
            );
        }
        add("explanation", "explanation@0.1", "narrative", None);
        add("sources", "source-inspector@0.1", "core", None);
    }
    Draft {
        layout: None,
        schema_version: VERSION.into(),
        intent: Intent {
            goal: goal.into(),
            scope: Scope {
                topic_id: pack.id.clone(),
                from: pack.scope.from.clone(),
                through: pack.scope.through.clone(),
                resolution: "assumed_from_request".into(),
            },
            audience: "general".into(),
            language: language.into(),
        },
        recipe: Recipe {
            id: if linked {
                "historical-event"
            } else {
                "sourced-text"
            }
            .into(),
            version: VERSION.into(),
        },
        resources: vec![Resource {
            id: "core".into(),
            uri: pack.uri.clone(),
            version: pack.version.clone(),
        }],
        narrative: pack
            .claims
            .iter()
            .filter(|claim| {
                claim
                    .metadata
                    .get("supporting_detail")
                    .and_then(serde_json::Value::as_bool)
                    != Some(true)
            })
            .map(Block::from)
            .collect(),
        selection,
        orientation_places: Vec::new(),
        components,
        scenes: if linked {
            starter_scenes(pack, language)
        } else {
            Vec::new()
        },
        interaction: linked.then(|| Interaction {
            profile: INTERACTION_PROFILE.into(),
            initial_state: SelectionState::default(),
        }),
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct View {
    pub topic_id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub presentation: Option<Presentation>,
    pub scope_note: Option<String>,
    pub language: String,
    pub labels_language: String,
    pub narrative: Vec<ViewBlock>,
    pub events: Vec<ViewEvent>,
    pub places: Vec<ViewPlace>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub orientation_places: Vec<ViewPlace>,
    pub media: Vec<ViewMedia>,
    pub sources: Vec<ViewSource>,
    pub components: Vec<Component>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub scenes: Vec<ViewScene>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lab: Option<ViewLab>,
    pub initial_state: SelectionState,
    pub fallback: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewLab {
    pub datasets: Vec<LabDataset>,
    pub lessons: Vec<LabLesson>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewScene {
    pub id: String,
    pub version: String,
    pub event_id: String,
    pub title: String,
    pub question: String,
    pub answer: ViewSceneAnswer,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub media: Option<SceneMedia>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub readout: Option<ViewSceneReadout>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub terms: Vec<ViewTerm>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub guess: Option<ViewGuess>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub check: Option<ViewCheck>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewSceneAnswer {
    #[serde(flatten)]
    pub answer: SceneAnswer,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewSceneReadout {
    pub source: &'static str,
    pub label: String,
    pub value: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quantity: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub claim_id: Option<String>,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewBlock {
    #[serde(flatten)]
    pub block: Block,
    pub lineage: NarrativeLineage,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum NarrativeLineage {
    ReusedClaim,
    AdaptedFromClaims,
    Guidance,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct MissionNote {
    pub title: String,
    pub text: String,
    pub evidence: Vec<Citation>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct MissionReadout {
    pub label: String,
    pub value: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct MissionReading {
    pub story: MissionNote,
    pub flight: MissionNote,
    pub engineering: MissionNote,
    pub insight: MissionNote,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub engineering_readout: Option<MissionReadout>,
}

impl MissionReading {
    fn notes(&self) -> [&MissionNote; 4] {
        [&self.story, &self.flight, &self.engineering, &self.insight]
    }
}

#[derive(Deserialize)]
struct MissionGuide {
    topic_pack_uri: String,
    checkpoints: BTreeMap<String, MissionReading>,
}

struct MissionGuideFixture {
    guide: MissionGuide,
    json: &'static str,
}

static APOLLO_READINGS: LazyLock<[MissionGuideFixture; 2]> = LazyLock::new(|| {
    [
        include_str!("../data/packs/apollo11/reading-v1.json"),
        include_str!("../data/packs/apollo11/reading-v2.json"),
    ]
    .map(|json| MissionGuideFixture {
        guide: serde_json::from_str(json)
            .expect("bundled Apollo reading guide must follow the mission guide format"),
        json,
    })
});

fn mission_fixture(pack: &Pack) -> Option<&'static MissionGuideFixture> {
    APOLLO_READINGS
        .iter()
        .find(|fixture| fixture.guide.topic_pack_uri == pack.uri)
}

fn mission_reading(pack: &Pack, event: &Event) -> Option<MissionReading> {
    event.flight_checkpoint.as_ref()?;
    let reading = mission_fixture(pack)?.guide.checkpoints.get(&event.id)?;
    reading
        .notes()
        .iter()
        .all(|note| eligible_sources(pack, &note.evidence))
        .then(|| reading.clone())
}

/// A reviewed claim's measurement, when it is complete enough to show to a reader.
fn recorded_measurement<'a>(
    pack: &'a Pack,
    claim_id: &str,
) -> Option<(&'a Claim, &'a Measurement)> {
    let claim = reviewed_claim(pack, claim_id)?;
    let measurement = claim.measurement.as_ref()?;
    (!measurement.quantity.trim().is_empty()
        && !measurement.unit.trim().is_empty()
        && measurement.value.is_finite())
    .then_some((claim, measurement))
}

fn resolve_scene_readout(
    readout: &SceneReadout,
    pack: &Pack,
    event: &Event,
) -> Option<ViewSceneReadout> {
    match readout {
        SceneReadout::ClaimMeasurement { claim_id } => {
            if !event.claim_ids.contains(claim_id) {
                return None;
            }
            let (claim, measurement) = recorded_measurement(pack, claim_id)?;
            Some(ViewSceneReadout {
                source: "claim_measurement",
                label: measurement.quantity.replace('_', " "),
                value: measurement.value.to_string(),
                quantity: Some(measurement.quantity.clone()),
                unit: Some(measurement.unit.clone()),
                claim_id: Some(claim_id.clone()),
                references: References::new(claim.evidence.clone()),
            })
        }
        SceneReadout::MissionReading => {
            let reading = mission_reading(pack, event)?;
            let readout = reading.engineering_readout?;
            if readout.value.trim().is_empty() || readout.label.trim().is_empty() {
                return None;
            }
            Some(ViewSceneReadout {
                source: "mission_reading",
                label: readout.label,
                value: readout.value,
                quantity: None,
                unit: None,
                claim_id: None,
                references: References::new(reading.engineering.evidence),
            })
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewEvent {
    pub id: String,
    pub label: String,
    pub date: Option<RecordDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub place_ids: Vec<String>,
    pub claim_ids: Vec<String>,
    pub measurements: Vec<Measurement>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub flight_checkpoint: Option<FlightCheckpoint>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mission_reading: Option<MissionReading>,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewPlace {
    pub id: String,
    pub label: String,
    pub role: String,
    pub coordinates: Option<Coordinates>,
    pub geometry_note: Option<String>,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Debug, Serialize)]
pub struct Coordinates {
    pub latitude: f64,
    pub longitude: f64,
    pub role: String,
    pub precision: String,
    pub source_id: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewMedia {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preview_key: Option<String>,
    pub caption: String,
    pub alt: Option<String>,
    pub date: Option<RecordDate>,
    pub place_ids: Vec<String>,
    pub event_ids: Vec<String>,
    pub credit: String,
    pub url: String,
    pub preview_url: Option<String>,
    pub terms_url: Option<String>,
    pub rights_note: Option<String>,
    pub rights_status: Option<String>,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewSource {
    pub id: String,
    pub title: String,
    pub url: String,
    pub credit: Option<String>,
    pub version: Option<String>,
    pub retrieved_on: Option<String>,
    pub terms_url: Option<String>,
    pub rights_note: Option<String>,
    pub rights_status: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct References {
    pub source_ids: Vec<String>,
    pub evidence: Vec<Citation>,
}

impl References {
    fn new(evidence: impl IntoIterator<Item = Citation>) -> Self {
        let evidence: BTreeSet<_> = evidence.into_iter().collect();
        let source_ids: BTreeSet<_> = evidence
            .iter()
            .map(|citation| citation.source_id.clone())
            .collect();
        Self {
            source_ids: source_ids.into_iter().collect(),
            evidence: evidence.into_iter().collect(),
        }
    }
}

fn selected_claims<'a>(pack: &'a Pack, ids: &'a [String]) -> impl Iterator<Item = &'a Claim> {
    pack.claims
        .iter()
        .filter(move |claim| ids.contains(&claim.id))
}

fn metadata_text(metadata: Option<&serde_json::Value>) -> Option<String> {
    metadata?.as_str().map(str::to_owned)
}

fn metadata_link(metadata: Option<&serde_json::Value>) -> Option<String> {
    metadata_text(metadata).filter(|url| safe_link(url))
}

fn orientation_view(reference: &OrientationPlaceRef, french: bool) -> Option<ViewPlace> {
    let city = resolve_city(reference)?;
    let [longitude, latitude] = city.coordinates;
    Some(ViewPlace {
        id: format!("orientation-city-{}", city.id),
        label: format!("{}, {}", city.name, city.country),
        role: CITY_ROLE.into(),
        coordinates: Some(Coordinates {
            latitude,
            longitude,
            role: CITY_ROLE.into(),
            precision: CITY_PRECISION.into(),
            source_id: CITY_SOURCE_ID.into(),
        }),
        geometry_note: Some(
            if french {
                "Point de repère approximatif pour situer la ville actuelle."
            } else {
                "Generalized modern city point for geographic orientation."
            }
            .into(),
        ),
        references: References::new([Citation {
            source_id: CITY_SOURCE_ID.into(),
            locator: format!("v{CITY_SOURCE_VERSION}, NE_ID {}", city.id),
        }]),
    })
}

/// Construct user-facing delivery data from a validated draft and its pinned pack.
fn lab_view(draft: &Draft, pack: &Pack) -> Option<ViewLab> {
    let lab = pack.lab.as_ref()?;
    if draft.layout.is_some() || pack.presentation != Some(Presentation::ResamplingLab) {
        return None;
    }
    let lessons: Vec<_> = lab
        .lessons
        .iter()
        .filter(|lesson| draft.scenes.iter().any(|scene| scene.id == lesson.scene_id))
        .cloned()
        .collect();
    (!lessons.is_empty()).then(|| ViewLab {
        datasets: lab.datasets.clone(),
        lessons,
    })
}

pub fn build_view(draft: &Draft, pack: &Pack) -> View {
    let french = draft.intent.language.split('-').next() == Some("fr");
    let references = |ids: &[String]| {
        References::new(selected_claims(pack, ids).flat_map(|claim| claim.evidence.iter().cloned()))
    };
    let narrative: Vec<_> = draft
        .narrative
        .iter()
        .map(|block| {
            let lineage = if block.kind == BlockKind::Guidance {
                NarrativeLineage::Guidance
            } else if block.claim_ids.len() == 1
                && selected_claims(pack, &block.claim_ids)
                    .any(|claim| claim.statement == block.text)
            {
                NarrativeLineage::ReusedClaim
            } else {
                NarrativeLineage::AdaptedFromClaims
            };
            ViewBlock {
                block: block.clone(),
                lineage,
                references: references(&block.claim_ids),
            }
        })
        .collect();
    let events: Vec<_> = draft
        .selection
        .event_ids
        .iter()
        .filter_map(|id| {
            let event = pack.events.iter().find(|event| event.id == *id)?;
            let evidence = selected_claims(pack, &event.claim_ids)
                .flat_map(|claim| claim.evidence.iter().cloned())
                .chain(event.flight_checkpoint.iter().flat_map(|checkpoint| {
                    checkpoint.evidence.iter().cloned().chain(
                        checkpoint
                            .transmission
                            .iter()
                            .map(|record| record.evidence.clone()),
                    )
                }));
            Some(ViewEvent {
                id: event.id.clone(),
                label: event.title.clone(),
                date: event.date.clone(),
                description: event.description.clone().or_else(|| {
                    let statements = selected_claims(pack, &event.claim_ids)
                        .map(|claim| claim.statement.as_str())
                        .collect::<Vec<_>>();
                    (!statements.is_empty()).then(|| statements.join(" "))
                }),
                place_ids: event.place_ids.clone(),
                claim_ids: event.claim_ids.clone(),
                measurements: selected_claims(pack, &event.claim_ids)
                    .filter_map(|claim| claim.measurement.clone())
                    .collect(),
                flight_checkpoint: event.flight_checkpoint.clone(),
                mission_reading: mission_reading(pack, event),
                references: References::new(evidence),
            })
        })
        .collect();
    let places: Vec<_> = draft
        .selection
        .place_ids
        .iter()
        .filter_map(|id| {
            let place = pack.places.iter().find(|place| place.id == *id)?;
            Some(ViewPlace {
                id: place.id.clone(),
                label: place.title.clone(),
                role: place.role.clone(),
                coordinates: coordinates(place),
                geometry_note: place.geometry_note.clone(),
                references: References::new(place.evidence.clone()),
            })
        })
        .collect();
    let orientation_places: Vec<_> = draft
        .orientation_places
        .iter()
        .filter_map(|reference| orientation_view(reference, french))
        .collect();
    let media: Vec<_> = draft
        .selection
        .media_ids
        .iter()
        .filter_map(|id| {
            let medium = pack.media.iter().find(|medium| medium.id == *id)?;
            let source = pack
                .sources
                .iter()
                .find(|source| source.id == medium.source_id)?;
            Some(ViewMedia {
                preview_key: medium.preview_key(),
                id: medium.id.clone(),
                caption: medium.title.clone(),
                alt: medium.alt.clone(),
                date: medium.date.clone(),
                place_ids: medium.place_ids.clone(),
                event_ids: medium
                    .event_ids
                    .iter()
                    .filter(|id| draft.selection.event_ids.contains(id))
                    .cloned()
                    .collect(),
                credit: medium.attribution.clone(),
                url: source.url.clone(),
                preview_url: None,
                terms_url: metadata_link(medium.rights.metadata.get("terms_url")),
                rights_note: metadata_text(medium.rights.metadata.get("note")),
                rights_status: metadata_text(medium.rights.metadata.get("status")),
                references: References::new(medium.evidence.clone()),
            })
        })
        .collect();
    let scenes: Vec<_> = draft
        .scenes
        .iter()
        .filter_map(|scene| {
            let event = pack
                .events
                .iter()
                .find(|event| event.id == scene.event_id)?;
            Some(ViewScene {
                id: scene.id.clone(),
                version: scene.version.clone(),
                event_id: scene.event_id.clone(),
                title: scene.title.clone(),
                question: scene.question.clone(),
                answer: ViewSceneAnswer {
                    answer: scene.answer.clone(),
                    references: references(&scene.answer.claim_ids),
                },
                media: scene.media.clone(),
                readout: scene
                    .readout
                    .as_ref()
                    .and_then(|readout| resolve_scene_readout(readout, pack, event)),
                terms: scene
                    .terms
                    .iter()
                    .map(|term| ViewTerm {
                        term: term.clone(),
                        references: references(&term.claim_ids),
                    })
                    .collect(),
                guess: scene.guess.as_ref().and_then(|guess| {
                    let (claim, measurement) = recorded_measurement(pack, &guess.claim_id)?;
                    Some(ViewGuess {
                        guess: guess.clone(),
                        value: measurement.value,
                        unit: measurement.unit.clone(),
                        references: References::new(claim.evidence.clone()),
                    })
                }),
                check: scene.check.as_ref().map(|check| ViewCheck {
                    check: check.clone(),
                    references: references(&check.claim_ids),
                }),
            })
        })
        .collect();
    let lab = lab_view(draft, pack);
    let used: BTreeSet<_> = narrative
        .iter()
        .map(|record| &record.references)
        .chain(events.iter().map(|record| &record.references))
        .chain(places.iter().map(|record| &record.references))
        .chain(media.iter().map(|record| &record.references))
        .chain(scenes.iter().flat_map(|scene| {
            std::iter::once(&scene.answer.references)
                .chain(scene.readout.iter().map(|readout| &readout.references))
        }))
        .flat_map(|references| references.source_ids.iter())
        .chain(lab.iter().flat_map(|lab| {
            lab.datasets
                .iter()
                .flat_map(|dataset| dataset.evidence.iter().map(|citation| &citation.source_id))
        }))
        .chain(
            events
                .iter()
                .filter_map(|event| event.mission_reading.as_ref())
                .flat_map(MissionReading::notes)
                .flat_map(|note| note.evidence.iter().map(|citation| &citation.source_id)),
        )
        .collect();
    let mut sources: Vec<_> = pack
        .sources
        .iter()
        .filter(|source| used.contains(&source.id))
        .map(|source| {
            let rights = |field: &str| source.metadata.get("rights")?.get(field);
            ViewSource {
                id: source.id.clone(),
                title: source.title.clone(),
                url: source.url.clone(),
                credit: source
                    .credit
                    .clone()
                    .or_else(|| metadata_text(rights("attribution"))),
                version: source.version.clone(),
                retrieved_on: metadata_text(source.metadata.get("retrieved_on")),
                terms_url: metadata_link(rights("terms_url")),
                rights_note: metadata_text(rights("note")),
                rights_status: metadata_text(rights("status")),
            }
        })
        .collect();
    if !orientation_places.is_empty() {
        sources.push(ViewSource {
            id: CITY_SOURCE_ID.into(),
            title: "Natural Earth populated places".into(),
            url: CITY_SOURCE_URL.into(),
            credit: Some(CITY_SOURCE_CREDIT.into()),
            version: Some(CITY_SOURCE_VERSION.into()),
            retrieved_on: None,
            terms_url: Some(CITY_SOURCE_TERMS.into()),
            rights_note: None,
            rights_status: Some("public_domain".into()),
        });
    }
    let scope = &draft.intent.scope;
    let scope_note = (scope.resolution == "assumed_from_request").then(|| {
        if french {
            format!(
                "Cette réponse porte sur « {} » (du {} au {}).",
                pack.title, scope.from, scope.through
            )
        } else {
            format!(
                "This answer interprets the request as {} ({} to {}).",
                pack.title, scope.from, scope.through
            )
        }
    });
    let mut view = View {
        topic_id: pack.id.clone(),
        title: pack.title.clone(),
        presentation: match draft.layout {
            Some(Layout::LinkedRecords) => None,
            Some(Layout::CheckpointJourney) => Some(Presentation::CheckpointJourney),
            None => pack.presentation,
        },
        scope_note,
        language: draft.intent.language.clone(),
        labels_language: pack
            .languages
            .first()
            .cloned()
            .unwrap_or_else(|| "en".into()),
        narrative,
        events,
        places,
        orientation_places,
        media,
        sources,
        components: draft.components.clone(),
        scenes,
        lab,
        initial_state: draft
            .interaction
            .as_ref()
            .map(|interaction| interaction.initial_state.clone())
            .unwrap_or_default(),
        fallback: String::new(),
    };
    view.fallback = fallback(&view);
    view
}

fn display_date(date: Option<&RecordDate>, french: bool) -> String {
    match date {
        Some(date) if date.precision == "day" && date.from == date.through => date.from.clone(),
        Some(date) if date.from == date.through => format!("{} ({})", date.from, date.precision),
        Some(date) if french => format!("{} au {} ({})", date.from, date.through, date.precision),
        Some(date) => format!("{} to {} ({})", date.from, date.through, date.precision),
        None => if french {
            "date inconnue"
        } else {
            "date unknown"
        }
        .into(),
    }
}

fn fallback(view: &View) -> String {
    let french = view.language.split('-').next() == Some("fr");
    let state = &view.initial_state;
    let in_range = |date| {
        state
            .date_range
            .as_ref()
            .is_none_or(|range| matches_range(date, range))
    };
    let at_place = |ids: &[String]| state.place_id.as_ref().is_none_or(|id| ids.contains(id));
    let events: Vec<_> = view
        .events
        .iter()
        .filter(|event| {
            state.event_id.as_ref().is_none_or(|id| *id == event.id)
                && in_range(event.date.as_ref())
                && at_place(&event.place_ids)
        })
        .collect();
    let media: Vec<_> = view
        .media
        .iter()
        .filter(|medium| {
            state
                .event_id
                .as_ref()
                .is_none_or(|id| medium.event_ids.contains(id))
                && in_range(medium.date.as_ref())
                && at_place(&medium.place_ids)
        })
        .collect();
    let in_time = state.date_range.is_some() || state.event_id.is_some();
    let places: Vec<_> = view
        .places
        .iter()
        .filter(|place| {
            state.place_id.as_ref().map_or_else(
                || {
                    !in_time
                        || events
                            .iter()
                            .any(|event| event.place_ids.contains(&place.id))
                        || media
                            .iter()
                            .any(|medium| medium.place_ids.contains(&place.id))
                },
                |id| *id == place.id,
            )
        })
        .collect();
    let focused = in_time || state.place_id.is_some();
    let claims: BTreeSet<_> = events.iter().flat_map(|event| &event.claim_ids).collect();
    let narrative: Vec<_> = view
        .narrative
        .iter()
        .filter(|block| {
            !focused
                || (!block.block.claim_ids.is_empty()
                    && block.block.claim_ids.iter().all(|id| claims.contains(id)))
        })
        .collect();

    let mut text = view.title.clone();
    let sources: BTreeMap<_, _> = view
        .sources
        .iter()
        .map(|source| (&source.id, &source.title))
        .collect();
    let mut used_sources = BTreeSet::new();
    let mut cite = |text: &mut String, references: &References| {
        if references.evidence.is_empty() {
            return;
        }
        text.push_str(" [");
        for (index, citation) in references.evidence.iter().enumerate() {
            if index != 0 {
                text.push_str(" | ");
            }
            if let Some(title) = sources.get(&citation.source_id) {
                let _ = write!(text, "{title}, {}", citation.locator);
                used_sources.insert(citation.source_id.clone());
            }
        }
        text.push(']');
    };
    if let Some(scope_note) = &view.scope_note {
        let _ = write!(text, "\n\n{scope_note}");
    }
    if let Some(range) = &state.date_range {
        if french {
            let _ = write!(
                text,
                "\n\nDates sélectionnées du {} au {}.",
                range.from, range.through
            );
        } else {
            let _ = write!(
                text,
                "\n\nDates selected from {} to {}.",
                range.from, range.through
            );
        }
    }
    if focused && events.is_empty() && media.is_empty() && places.is_empty() {
        text.push_str(if french {
            "\n\nAucun élément de cette collection ne correspond à la sélection."
        } else {
            "\n\nNo records in this collection match the selection."
        });
    }
    for block in &narrative {
        let _ = write!(text, "\n\n{}", block.block.text);
        cite(&mut text, &block.references);
    }
    for scene in view
        .scenes
        .iter()
        .filter(|scene| events.iter().any(|event| event.id == scene.event_id))
    {
        let _ = write!(
            text,
            "\n\n{}\n{}\n{}",
            scene.title, scene.question, scene.answer.answer.text
        );
        cite(&mut text, &scene.answer.references);
        if let Some(readout) = &scene.readout {
            let _ = write!(text, "\n- {} · {}", readout.label, readout.value);
            if let Some(unit) = &readout.unit {
                let _ = write!(text, " {unit}");
            }
            cite(&mut text, &readout.references);
        }
        if let Some(guess) = &scene.guess {
            let label = if french { "Estimation" } else { "Guess first" };
            let _ = write!(
                text,
                "\n{label}: {}\n{} {}. {}",
                guess.guess.prompt, guess.value, guess.unit, guess.guess.explanation
            );
            cite(&mut text, &guess.references);
        }
        if let Some(ViewCheck { check, references }) = &scene.check
            && let Some(right) = check.options.get(check.answer)
        {
            let label = if french { "Question" } else { "Check yourself" };
            let _ = write!(
                text,
                "\n{label}: {}\n{}. {}",
                check.question,
                right.text.trim_end_matches('.'),
                right.feedback
            );
            cite(&mut text, references);
        }
        if let Some(binding) = &scene.media
            && let Some(medium) = view
                .media
                .iter()
                .find(|medium| medium.id == binding.media_id)
        {
            let role = match (binding.role, french) {
                (SceneMediaRole::EventEvidence, false) => "Related archival record",
                (SceneMediaRole::ArchivalContext, false) => "Archival context",
                (SceneMediaRole::EventEvidence, true) => "Document lié à l’événement",
                (SceneMediaRole::ArchivalContext, true) => "Contexte d’archive",
            };
            let _ = write!(
                text,
                "\n- {role} · {} · {} · {} · {}",
                display_date(medium.date.as_ref(), french),
                medium.caption,
                medium.credit,
                medium.url
            );
            cite(&mut text, &medium.references);
        }
    }
    if !events.is_empty() {
        text.push_str(if french {
            "\n\nChronologie"
        } else {
            "\n\nTimeline"
        });
        for event in events {
            let _ = write!(
                text,
                "\n- {} · {}",
                display_date(event.date.as_ref(), french),
                event.label
            );
            if let Some(checkpoint) = &event.flight_checkpoint {
                let elapsed = checkpoint.elapsed_seconds;
                let approximate = if checkpoint.approximate { "≈" } else { "" };
                let _ = write!(
                    text,
                    " · {approximate}{:03}:{:02}:{:02} GET · {}",
                    elapsed / 3600,
                    elapsed / 60 % 60,
                    elapsed % 60,
                    checkpoint.stage
                );
                for measurement in &event.measurements {
                    let _ = write!(
                        text,
                        " · {}: {} {}",
                        measurement.quantity, measurement.value, measurement.unit
                    );
                }
                if let Some(transmission) = &checkpoint.transmission {
                    let _ = write!(
                        text,
                        " · {} · “{}”",
                        transmission.speaker, transmission.text
                    );
                    if let Some(elapsed) = transmission.elapsed_seconds {
                        let _ = write!(
                            text,
                            " · {:03}:{:02}:{:02} GET",
                            elapsed / 3600,
                            elapsed / 60 % 60,
                            elapsed % 60
                        );
                    }
                }
            }
            if (event.flight_checkpoint.is_some()
                || focused
                    && !narrative.iter().any(|block| {
                        block
                            .block
                            .claim_ids
                            .iter()
                            .any(|id| event.claim_ids.contains(id))
                    }))
                && let Some(description) = &event.description
            {
                let _ = write!(text, " · {description}");
            }
            cite(&mut text, &event.references);
        }
    }
    if !places.is_empty() {
        text.push_str(if french { "\n\nLieux" } else { "\n\nPlaces" });
        for place in places {
            let _ = write!(
                text,
                "\n- {} ({})",
                place.label,
                place.role.replace('_', " ")
            );
            if focused {
                if let Some(coordinates) = &place.coordinates {
                    let _ = write!(
                        text,
                        " · {}, {} ({}, {})",
                        coordinates.latitude,
                        coordinates.longitude,
                        coordinates.role.replace('_', " "),
                        coordinates.precision
                    );
                }
                if let Some(note) = &place.geometry_note {
                    let _ = write!(text, " · {note}");
                }
            }
            cite(&mut text, &place.references);
        }
    }
    if !view.orientation_places.is_empty() {
        text.push_str(if french {
            "\n\nRepères géographiques actuels"
        } else {
            "\n\nModern city reference points"
        });
        for place in &view.orientation_places {
            let _ = write!(text, "\n- {}", place.label);
            if let Some(point) = &place.coordinates {
                let _ = write!(text, " · {}, {}", point.latitude, point.longitude);
            }
            if let Some(note) = &place.geometry_note {
                let _ = write!(text, " · {note}");
            }
            cite(&mut text, &place.references);
        }
    }
    if !media.is_empty() {
        text.push_str(if french { "\n\nMédias" } else { "\n\nMedia" });
        for medium in media {
            let _ = write!(
                text,
                "\n- {} · {} · {} · {}",
                display_date(medium.date.as_ref(), french),
                medium.caption,
                medium.credit,
                medium.url
            );
            cite(&mut text, &medium.references);
            if let Some(terms) = &medium.terms_url {
                let _ = write!(text, " · {terms}");
            }
        }
    }
    if !used_sources.is_empty() {
        text.push_str("\n\nSources");
        for source in view
            .sources
            .iter()
            .filter(|source| used_sources.contains(&source.id))
        {
            let _ = write!(text, "\n- {} · {}", source.title, source.url);
        }
    }
    text
}

impl Media {
    pub(crate) fn preview_key(&self) -> Option<String> {
        if !self.rights.embed {
            return None;
        }
        let sha = self.metadata.get("asset")?.get("sha256")?.as_str()?;
        Some(format!("{}:{}", self.id, sha))
    }
}
