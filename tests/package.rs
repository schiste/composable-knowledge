use composable_knowledge::package::{
    Draft, Media, NarrativeLineage, Pack, Source, Target, build_view, evidence_unchanged,
    readable_fallback, starter_draft, validate,
};
use serde::Deserialize;

fn paris() -> Pack {
    serde_json::from_str(include_str!("../data/packs/paris1910/v1.json")).unwrap()
}

fn paris_draft(pack: &Pack) -> Draft {
    starter_draft(pack, Target::McpApp, "Explain the Paris flood", "en")
}

#[test]
fn reviewed_packs_supply_linked_and_text_examples() {
    let apollo = serde_json::from_str(include_str!("../data/packs/apollo11/v1.json")).unwrap();
    for pack in [paris(), apollo] {
        let draft = starter_draft(&pack, Target::McpApp, "Help me understand the event", "en");
        let linked = validate(&draft, &pack, Target::McpApp);
        assert!(linked.valid, "{:?}", linked.issues);
        let text = validate(&draft, &pack, Target::Text);
        assert!(text.valid, "{:?}", text.issues);
        assert_ne!(linked.digest, text.digest);
        let draft = starter_draft(&pack, Target::Text, "Give me a sourced overview", "en");
        assert!(validate(&draft, &pack, Target::Text).valid);
        let view = build_view(&draft, &pack);
        assert!(view.events.is_empty());
        assert!(view.fallback.contains(&pack.claims[0].statement));
        assert!(view.fallback.contains(&view.sources[0].url));
        assert!(!view.fallback.contains(&draft.intent.goal));
    }
}

#[test]
fn paris_media_has_a_date_without_inventing_a_gauge_event_link() {
    let pack = paris();
    let draft = paris_draft(&pack);
    let view = build_view(&draft, &pack);
    let peak = view.events.iter().find(|event| event.id == "peak").unwrap();
    let photo = view
        .media
        .iter()
        .find(|medium| medium.id == "quai-photo")
        .unwrap();
    assert_eq!(peak.date.as_ref().unwrap().from, "1910-01-28");
    assert_eq!(photo.date.as_ref().unwrap().from, "1910-01-28");
    assert!(!photo.event_ids.contains(&peak.id));
    assert_eq!(peak.measurements[0].quantity, "river_gauge_stage");
    assert_eq!(peak.measurements[0].value, 8.62);
    assert!(
        peak.references
            .evidence
            .iter()
            .all(|citation| !citation.locator.is_empty())
    );
}

#[test]
fn rejects_november_in_a_january_selection() {
    #[derive(Deserialize)]
    struct RejectionFixture {
        media: Media,
        source: Source,
    }
    let mut pack = paris();
    let mut draft = paris_draft(&pack);
    let fixture: RejectionFixture = serde_json::from_str(include_str!(
        "../data/fixtures/paris1910-november-media.json"
    ))
    .unwrap();
    let path = format!("/selection/media_ids/{}", draft.selection.media_ids.len());
    draft.selection.media_ids.push(fixture.media.id.clone());
    let unresolved = validate(&draft, &pack, Target::McpApp);
    assert!(
        unresolved
            .issues
            .iter()
            .any(|issue| issue.code == "UNKNOWN_MEDIA")
    );
    pack.media.push(fixture.media);
    pack.sources.push(fixture.source);
    let result = validate(&draft, &pack, Target::McpApp);
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| { issue.code == "DATE_SCOPE_MISMATCH" && issue.path == path })
    );
}

#[test]
fn rejects_unchecked_geometry_and_measurement_role_overrides() {
    let mut pack = paris();
    let mut draft = paris_draft(&pack);
    for place in &mut pack.places {
        place.geometry = None;
    }
    let map = draft
        .components
        .iter()
        .position(|component| component.kind == "map@0.1");
    let index = map.unwrap_or_else(|| {
        let mut component = draft
            .components
            .iter()
            .find(|item| item.kind == "place-list@0.1")
            .unwrap()
            .clone();
        component.id = "map".into();
        component.kind = "map@0.1".into();
        draft.components.push(component);
        draft.components.len() - 1
    });
    draft.components[index].measurement_role = Some("street_depth".into());
    let result = validate(&draft, &pack, Target::McpApp);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "MAP_GEOMETRY_UNAVAILABLE")
    );
    assert!(result.issues.iter().any(|issue| {
        issue.code == "MEASUREMENT_ROLE_MISMATCH" && issue.path.ends_with("/measurement_role")
    }));
    assert!(readable_fallback(&draft, &pack).is_some_and(|text| text.contains("8.62 m")));
    draft.components.remove(index);
    assert!(validate(&draft, &pack, Target::McpApp).valid);
}

#[test]
fn a_simplification_keeps_evidence_and_needs_its_own_prose_review() {
    let pack = paris();
    let base = paris_draft(&pack);
    let mut revision = base.clone();
    revision.intent.audience = "nine-year-old".into();
    let peak = revision
        .narrative
        .iter_mut()
        .find(|block| block.claim_ids.iter().any(|id| id == "gauge-peak"))
        .unwrap();
    peak.text = "The Seine rose very high. On 28 January, a river gauge by Pont d’Austerlitz measured 8.62 metres.".into();
    let result = validate(&revision, &pack, Target::McpApp);
    assert!(result.valid);
    assert!(evidence_unchanged(&base, &revision));
    assert_eq!(result.assessment.source_support, "unreviewed");
    let view = build_view(&revision, &pack);
    assert!(
        view.narrative
            .iter()
            .any(|block| block.lineage == NarrativeLineage::ReusedClaim)
    );
    let adapted = view
        .narrative
        .iter()
        .find(|block| block.block.claim_ids.iter().any(|id| id == "gauge-peak"))
        .unwrap();
    assert_eq!(adapted.lineage, NarrativeLineage::AdaptedFromClaims);
    assert_ne!(result.digest, validate(&base, &pack, Target::McpApp).digest);
    revision.narrative.pop();
    assert!(!evidence_unchanged(&base, &revision));
    revision = base;
    revision.narrative[0].claim_ids.clear();
    assert!(
        validate(&revision, &pack, Target::McpApp)
            .issues
            .iter()
            .any(|issue| {
                issue.code == "MISSING_CLAIM_REFERENCE" && issue.path == "/narrative/0/claim_ids"
            })
    );
}

#[test]
fn initial_place_focus_respects_date_and_event_relation() {
    use composable_knowledge::package::DateRange;

    let pack = paris();
    let mut draft = paris_draft(&pack);
    let state = &mut draft.interaction.as_mut().unwrap().initial_state;
    state.date_range = Some(DateRange {
        from: "1910-01-28".into(),
        through: "1910-01-28".into(),
    });
    state.place_id = Some("grands-augustins".into());
    assert!(validate(&draft, &pack, Target::McpApp).valid);
    assert_eq!(
        build_view(&draft, &pack).initial_state.place_id.as_deref(),
        Some("grands-augustins")
    );
    let view = build_view(&draft, &pack);
    assert!(view.fallback.contains("Quai des Grands-Augustins"));
    assert!(!view.fallback.contains("8.62"));
    let state = &mut draft.interaction.as_mut().unwrap().initial_state;
    state.date_range = None;
    state.event_id = Some("peak".into());
    let result = validate(&draft, &pack, Target::McpApp);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "INITIAL_PLACE_NOT_VISIBLE")
    );
    draft.interaction.as_mut().unwrap().initial_state.place_id = Some("austerlitz".into());
    assert!(validate(&draft, &pack, Target::McpApp).valid);
}

#[test]
fn export_preserves_links_when_embed_rights_exclude_copying() {
    let mut pack: Pack =
        serde_json::from_str(include_str!("../data/packs/apollo11/v1.json")).unwrap();
    let mut link_only = pack.media[0].clone();
    link_only.id = "link-only-record".into();
    link_only.asset_path = None;
    link_only.rights.embed = false;
    link_only.rights.copy = false;
    pack.media.push(link_only);
    let draft = starter_draft(&pack, Target::McpApp, "Explain Apollo 11", "en");
    let view = build_view(&draft, &pack);
    assert!(view.media.iter().any(|medium| {
        medium
            .terms_url
            .as_deref()
            .is_some_and(|url| url.contains("nasa.gov"))
    }));
    assert!(
        view.sources
            .iter()
            .all(|source| source.retrieved_on.is_some())
    );
    assert!(
        draft
            .components
            .iter()
            .any(|component| component.mode.as_deref() == Some("preview"))
    );
    let supported = validate(&draft, &pack, Target::SiteExport);
    assert!(supported.valid, "{:?}", supported.issues);
    assert!(supported.issues.is_empty());
    pack.media[0].rights.copy = false;
    assert!(validate(&draft, &pack, Target::McpApp).valid);
    let result = validate(&draft, &pack, Target::SiteExport);
    assert!(result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "MEDIA_PREVIEW_DEGRADED" && issue.severity == "warning")
    );
}

#[test]
fn translation_preserves_original_catalogue_labels_and_source_references() {
    let pack = paris();
    let base = paris_draft(&pack);
    let mut revision = base.clone();
    revision.intent.language = "fr-FR".into();
    let claim = revision
        .narrative
        .iter_mut()
        .find(|block| block.claim_ids.iter().any(|id| id == "gauge-peak"))
        .unwrap();
    claim.text =
        "Le 28 janvier 1910, la Seine a atteint 8,62 m à la station du pont d’Austerlitz.".into();
    let result = validate(&revision, &pack, Target::McpApp);
    assert!(result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "ORIGINAL_LABELS_PRESERVED")
    );
    assert!(evidence_unchanged(&base, &revision));
    let view = build_view(&revision, &pack);
    assert_eq!(view.labels_language, "en");
    assert!(view.fallback.contains("Chronologie"));
    assert!(view.fallback.contains("8,62 m"));
}
