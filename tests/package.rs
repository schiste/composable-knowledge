use composable_knowledge::package::{
    BenchState, CheckOption, Draft, Media, NarrativeLineage, OrientationPlaceRef, Pack, Scene,
    SceneCheck, SceneTerm, Source, Target, build_view, evidence_unchanged, readable_fallback,
    starter_draft, validate,
};
use composable_knowledge::server::export_draft;
use serde::Deserialize;

fn paris() -> Pack {
    serde_json::from_str(include_str!("../data/packs/paris1910/v1.json")).unwrap()
}

fn paris_draft(pack: &Pack) -> Draft {
    starter_draft(pack, Target::McpApp, "Explain the Paris flood", "en")
}

fn paris_city_reference() -> OrientationPlaceRef {
    OrientationPlaceRef {
        city_id: 1159151613,
        source_id: "natural-earth-places".into(),
        source_version: "5.1.2".into(),
    }
}

#[test]
fn pinned_city_references_are_independent_of_the_historical_selection() {
    let pack = paris();
    let mut draft = paris_draft(&pack);
    draft.interaction.as_mut().unwrap().initial_state.event_id = Some("peak".into());
    let base = validate(&draft, &pack, Target::McpApp);
    draft.orientation_places.push(paris_city_reference());
    let report = validate(&draft, &pack, Target::McpApp);
    assert!(report.valid, "{:?}", report.issues);
    assert_ne!(base.digest, report.digest);

    let view = build_view(&draft, &pack);
    let [orientation] = view.orientation_places.as_slice() else {
        panic!("expected one orientation point")
    };
    let point = orientation.coordinates.as_ref().unwrap();
    assert_eq!((point.longitude, point.latitude), (2.352992, 48.858092));
    assert_eq!(point.role, "city_reference_point");
    assert_eq!(point.precision, "generalized_reference");
    assert!(view.places.iter().all(|place| place.id != orientation.id));
    assert!(
        view.events
            .iter()
            .all(|event| !event.place_ids.contains(&orientation.id))
    );
    assert!(
        view.media
            .iter()
            .all(|medium| !medium.place_ids.contains(&orientation.id))
    );
    let source = view
        .sources
        .iter()
        .find(|source| source.id == point.source_id)
        .unwrap();
    assert_eq!(source.version.as_deref(), Some("5.1.2"));
    assert_eq!(source.credit.as_deref(), Some("Natural Earth"));
    assert_eq!(source.rights_status.as_deref(), Some("public_domain"));
    assert!(
        view.fallback
            .contains("Modern city reference points\n- Paris, France")
    );
    assert!(view.fallback.contains(&source.url));

    let html = export_draft(&draft, &pack).unwrap();
    assert!(html.contains("\"orientation_places\":[{\"id\":\"orientation-city-1159151613\""));

    let mut text = starter_draft(&pack, Target::Text, "Place the flood in context", "fr");
    text.orientation_places = draft.orientation_places.clone();
    assert!(validate(&text, &pack, Target::Text).valid);
    let view = build_view(&text, &pack);
    assert!(view.places.is_empty());
    assert!(
        view.fallback
            .contains("Repères géographiques actuels\n- Paris, France")
    );
    assert!(view.fallback.contains(&source.url));
}

#[test]
fn city_references_require_exact_unique_pins_and_cannot_select_an_event_place() {
    let pack = paris();
    let base = paris_draft(&pack);
    let reference = paris_city_reference();
    let mut draft = base.clone();
    draft.orientation_places = vec![reference.clone()];
    assert!(!evidence_unchanged(&base, &draft));

    draft.interaction.as_mut().unwrap().initial_state.place_id =
        Some("orientation-city-1159151613".into());
    assert!(
        validate(&draft, &pack, Target::McpApp)
            .issues
            .iter()
            .any(|issue| { issue.code == "INITIAL_PLACE_NOT_VISIBLE" })
    );
    draft.interaction.as_mut().unwrap().initial_state.place_id = None;

    for (references, code) in [
        (
            vec![reference.clone(), reference.clone()],
            "DUPLICATE_ORIENTATION_REFERENCE",
        ),
        (vec![reference.clone(); 26], "ORIENTATION_LIMIT_EXCEEDED"),
        (
            vec![OrientationPlaceRef {
                source_version: "5.1.1".into(),
                ..reference.clone()
            }],
            "INVALID_ORIENTATION_REFERENCE",
        ),
        (
            vec![OrientationPlaceRef {
                source_id: "unreviewed-data".into(),
                ..reference.clone()
            }],
            "INVALID_ORIENTATION_REFERENCE",
        ),
        (
            vec![OrientationPlaceRef {
                city_id: 0,
                ..reference
            }],
            "INVALID_ORIENTATION_REFERENCE",
        ),
    ] {
        draft.orientation_places = references;
        let report = validate(&draft, &pack, Target::McpApp);
        assert!(!report.valid);
        assert!(report.issues.iter().any(|issue| issue.code == code));
        let fallback = readable_fallback(&draft, &pack).unwrap();
        assert!(!fallback.contains("Modern city reference points"));
    }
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

#[test]
fn paris_scene_uses_checked_gauge_measurement_and_keeps_context_distinct() {
    use composable_knowledge::package::SceneMediaRole;

    let pack = paris();
    let mut draft = paris_draft(&pack);
    for target in [Target::McpApp, Target::SiteExport, Target::Text] {
        let result = validate(&draft, &pack, target);
        assert!(result.valid, "{:?}", result.issues);
    }
    let view = build_view(&draft, &pack);
    let scene = &view.scenes[0];
    assert_eq!(scene.event_id, "peak");
    let context = scene.media.as_ref().unwrap();
    assert_eq!(context.role, SceneMediaRole::ArchivalContext);
    let medium = view
        .media
        .iter()
        .find(|medium| medium.id == context.media_id)
        .unwrap();
    assert!(!medium.event_ids.contains(&scene.event_id));
    let readout = scene.readout.as_ref().unwrap();
    assert_eq!(readout.quantity.as_deref(), Some("river_gauge_stage"));
    assert_eq!(readout.value, "8.62");
    assert_eq!(readout.unit.as_deref(), Some("m"));
    assert_eq!(
        readout.references.evidence,
        scene.answer.references.evidence
    );
    assert!(view.fallback.contains(&scene.question));
    assert!(view.fallback.contains(&scene.answer.answer.text));
    assert!(
        scene
            .answer
            .references
            .evidence
            .iter()
            .all(|citation| view.fallback.contains(&citation.locator))
    );

    draft.scenes[0].media.as_mut().unwrap().role = SceneMediaRole::EventEvidence;
    draft.scenes[0].answer.text.clear();
    let result = validate(&draft, &pack, Target::McpApp);
    assert!(!result.valid);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "SCENE_MEDIA_EVENT_MISMATCH"
                && issue.path == "/scenes/0/media/role")
    );
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "MISSING_READABLE_SCENE_ANSWER"
                && issue.path == "/scenes/0/answer/text")
    );
}

#[test]
fn scenes_cannot_bind_an_unselected_event_or_author_a_measurement() {
    use composable_knowledge::package::SceneReadout;

    let pack = paris();
    let mut draft = paris_draft(&pack);
    draft.scenes[0].readout = Some(SceneReadout::ClaimMeasurement {
        claim_id: "station-flooded".into(),
    });
    draft.scenes[0].answer.claim_ids = vec!["station-flooded".into()];
    let result = validate(&draft, &pack, Target::McpApp);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "SCENE_READOUT_UNAVAILABLE")
    );
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "SCENE_ANSWER_EVENT_MISMATCH")
    );
    draft.selection.event_ids.retain(|id| id != "peak");
    let result = validate(&draft, &pack, Target::McpApp);
    assert!(
        result
            .issues
            .iter()
            .any(|issue| issue.code == "UNRESOLVED_SCENE_EVENT")
    );

    assert!(
        serde_json::from_value::<SceneReadout>(
            serde_json::json!({"source":"claim_measurement","claim_id":"gauge-peak","value":42})
        )
        .is_err()
    );
}

#[test]
fn apollo_scenes_use_the_matching_mission_reading_and_keep_old_packages_compatible() {
    let v2: Pack = serde_json::from_str(include_str!("../data/packs/apollo11/v2.json")).unwrap();
    let v3: Pack = serde_json::from_str(include_str!("../data/packs/apollo11/v3.json")).unwrap();
    let previous = starter_draft(&v2, Target::McpApp, "Explain Apollo 11", "en");
    assert!(previous.scenes.is_empty());
    let payload = serde_json::to_value(&previous).unwrap();
    assert!(payload.get("scenes").is_none());
    assert!(
        validate(
            &serde_json::from_value(payload).unwrap(),
            &v2,
            Target::McpApp
        )
        .valid
    );
    assert!(
        build_view(&previous, &v2)
            .events
            .iter()
            .any(|event| event.mission_reading.is_some())
    );

    let current = starter_draft(&v3, Target::McpApp, "Explain Apollo 11", "en");
    let result = validate(&current, &v3, Target::McpApp);
    assert!(result.valid, "{:?}", result.issues);
    let view = build_view(&current, &v3);
    assert_eq!(view.scenes.len(), 4);
    let landing = view
        .scenes
        .iter()
        .find(|scene| scene.event_id == "landing")
        .unwrap();
    let readout = landing.readout.as_ref().unwrap();
    assert_eq!(readout.source, "claim_measurement");
    assert_eq!(readout.claim_id.as_deref(), Some("landing-guidance-alarms"));
    assert_eq!(readout.value, "5");
    assert_eq!(readout.unit.as_deref(), Some("alarms"));
    assert!(
        readout
            .references
            .evidence
            .iter()
            .all(|citation| view.fallback.contains(&citation.locator))
    );
    assert!(
        starter_draft(&v3, Target::McpApp, "Expliquez Apollo 11", "fr")
            .scenes
            .is_empty()
    );
    assert!(
        view.scenes
            .iter()
            .filter_map(|scene| scene.readout.as_ref())
            .any(|readout| readout.source == "mission_reading")
    );
    let transmission = view
        .events
        .iter()
        .find(|event| event.id == "landing")
        .unwrap()
        .flight_checkpoint
        .as_ref()
        .unwrap()
        .transmission
        .as_ref()
        .unwrap();
    assert_eq!(transmission.elapsed_seconds, Some(369959));
    assert!(view.fallback.contains("102:45:59 GET"));
}

#[test]
fn scene_prose_can_be_revised_without_rebinding_evidence() {
    let pack = paris();
    let base = paris_draft(&pack);
    let mut revision = base.clone();
    revision.scenes[0].title = "How high was the river?".into();
    revision.scenes[0].answer.text =
        "The river gauge measured how high the Seine was at the bridge.".into();
    assert!(evidence_unchanged(&base, &revision));
    revision.scenes[0]
        .answer
        .claim_ids
        .push("station-flooded".into());
    assert!(!evidence_unchanged(&base, &revision));
}

#[test]
fn same_evidence_can_be_presented_as_a_journey_or_linked_records() {
    use composable_knowledge::package::Layout;
    let pack = paris();
    let mut draft = starter_draft(&pack, Target::SiteExport, "Follow the dated records", "en");
    let original = draft.clone();
    draft.layout = Some(Layout::CheckpointJourney);
    assert!(validate(&draft, &pack, Target::SiteExport).valid);
    assert!(evidence_unchanged(&original, &draft));
    let view = serde_json::to_value(build_view(&draft, &pack)).unwrap();
    assert_eq!(view["presentation"], "checkpoint-journey@0.1");
    draft.selection.event_ids.truncate(1);
    let issues = validate(&draft, &pack, Target::SiteExport).issues;
    assert!(
        issues
            .iter()
            .any(|issue| issue.code == "JOURNEY_NEEDS_CHECKPOINTS")
    );
    draft.layout = Some(Layout::LinkedRecords);
    assert!(build_view(&draft, &pack).presentation.is_none());
}

fn bootstrapping() -> Pack {
    serde_json::from_str(include_str!("../data/packs/bootstrapping/v1.json")).unwrap()
}

fn bootstrapping_scenes() -> Vec<Scene> {
    let presets: serde_json::Value =
        serde_json::from_str(include_str!("../data/packs/bootstrapping/scenes-v1.json")).unwrap();
    serde_json::from_value(presets["scenes"].clone()).unwrap()
}

#[test]
fn every_lab_lesson_is_answerable_and_sourced() {
    let pack = bootstrapping();
    let scenes = bootstrapping_scenes();
    let lab = pack.lab.as_ref().unwrap();
    assert_eq!(
        lab.lessons
            .iter()
            .map(|lesson| &lesson.scene_id)
            .collect::<Vec<_>>(),
        scenes.iter().map(|scene| &scene.id).collect::<Vec<_>>()
    );
    assert!(scenes.iter().all(|scene| scene.check.is_some()));
    for lesson in &lab.lessons {
        let guess = &lesson.guess;
        assert!(guess.low < guess.high && guess.step > 0.0);
        assert!(!lesson.steps.is_empty(), "{}", lesson.scene_id);
        for goal in lesson
            .steps
            .iter()
            .map(|step| &step.goal)
            .chain([&guess.settled_by])
        {
            assert_ne!(*goal, BenchState::default(), "{}", lesson.scene_id);
            if let Some(id) = goal.dataset.as_deref().filter(|id| *id != "own") {
                assert!(lab.datasets.iter().any(|dataset| dataset.id == id), "{id}");
            }
        }
    }
    for dataset in &lab.datasets {
        assert!(dataset.values.len() > 1, "{}", dataset.id);
        assert!(
            !dataset.evidence.is_empty() || dataset.note.starts_with("Invented"),
            "{} needs a source or a note that it is invented",
            dataset.id
        );
        for citation in &dataset.evidence {
            assert!(
                pack.sources
                    .iter()
                    .any(|source| source.id == citation.source_id)
            );
        }
    }
}

#[test]
fn the_lab_follows_the_selected_scenes() {
    let pack = bootstrapping();
    let mut draft = starter_draft(&pack, Target::McpApp, "Teach me bootstrapping", "en");
    draft.scenes.clear();
    assert!(build_view(&draft, &pack).lab.is_none());

    draft.scenes = bootstrapping_scenes();
    let report = validate(&draft, &pack, Target::McpApp);
    assert!(report.valid, "{:?}", report.issues);
    let view = build_view(&draft, &pack);
    let lab = view.lab.as_ref().unwrap();
    assert_eq!(lab.lessons.len(), 5);
    assert!(
        view.sources
            .iter()
            .any(|source| source.id == "newcomb-data")
    );

    draft.scenes.truncate(2);
    assert_eq!(build_view(&draft, &pack).lab.unwrap().lessons.len(), 2);
}

#[test]
fn the_skill_names_only_repairs_the_service_can_ask_for() {
    let skill = include_str!("../examples/skills/compose-sourced-experience/SKILL.md");
    let service = [
        include_str!("../src/learning.rs"),
        include_str!("../src/package.rs"),
        include_str!("../src/server.rs"),
    ]
    .concat();
    let codes: Vec<_> = skill
        .lines()
        .filter_map(|line| line.strip_prefix("| `")?.split_once('`'))
        .map(|(code, _)| code)
        .filter(|code| code.chars().all(|c| c.is_ascii_uppercase() || c == '_'))
        .collect();
    assert!(codes.len() >= 5);
    for code in codes {
        assert!(service.contains(&format!("\"{code}\"")), "{code}");
    }
}

#[test]
fn any_scene_can_ask_a_question_and_define_a_term() {
    let pack = paris();
    let mut draft = paris_draft(&pack);
    let original = draft.clone();
    let claim_ids = draft.scenes[0].answer.claim_ids[..1].to_vec();
    let word = draft.scenes[0].answer.text.split(' ').next().unwrap();
    draft.scenes[0].terms = vec![SceneTerm {
        term: word.to_owned(),
        meaning: "A meaning for a newcomer.".into(),
        claim_ids: claim_ids.clone(),
    }];
    let option = |text: &str| CheckOption {
        text: text.into(),
        feedback: format!("Why {text}."),
    };
    draft.scenes[0].check = Some(SceneCheck {
        question: "Which day was the peak?".into(),
        options: vec![option("the first"), option("the last")],
        answer: 1,
        claim_ids,
    });
    let report = validate(&draft, &pack, Target::SiteExport);
    assert!(report.valid, "{:?}", report.issues);
    // Questions reuse evidence the answer already cites.
    assert!(evidence_unchanged(&original, &draft));

    let view = build_view(&draft, &pack);
    let check = view.scenes[0].check.as_ref().unwrap();
    assert!(!check.references.source_ids.is_empty());
    assert!(!view.scenes[0].terms[0].references.source_ids.is_empty());
    assert!(view.fallback.contains("Which day was the peak?"));
    assert!(view.fallback.contains("the last. Why the last."));
}

#[test]
fn unusable_questions_and_terms_name_their_repair() {
    let pack = bootstrapping();
    let draft = starter_draft(&pack, Target::McpApp, "Teach me bootstrapping", "en");
    type Change = fn(&mut Scene);
    let codes = |change: Change| {
        let mut draft = draft.clone();
        change(&mut draft.scenes[0]);
        validate(&draft, &pack, Target::McpApp)
            .issues
            .into_iter()
            .map(|issue| issue.code)
            .collect::<Vec<_>>()
    };
    let cases: [(&str, Change); 7] = [
        ("INVALID_CHECK_QUESTION", |scene| {
            scene.check.as_mut().unwrap().question.clear()
        }),
        ("INVALID_CHECK_OPTIONS", |scene| {
            scene.check.as_mut().unwrap().options.truncate(1)
        }),
        ("MISSING_CHECK_FEEDBACK", |scene| {
            scene.check.as_mut().unwrap().options[0].feedback.clear()
        }),
        ("INVALID_CHECK_ANSWER", |scene| {
            scene.check.as_mut().unwrap().answer = 9
        }),
        ("CHECK_NOT_SUPPORTED_BY_ANSWER", |scene| {
            scene.check.as_mut().unwrap().claim_ids = vec!["infinite-variance".into()]
        }),
        ("TERM_NOT_IN_ANSWER", |scene| {
            scene.terms[0].term = "jackknife".into()
        }),
        ("TERM_NOT_SUPPORTED_BY_ANSWER", |scene| {
            scene.terms[0].claim_ids.clear()
        }),
    ];
    assert!(codes(|_| {}).is_empty());
    for (code, change) in cases {
        assert!(codes(change).iter().any(|found| found == code), "{code}");
    }
}

fn apollo_starter() -> (Pack, Draft) {
    let catalogue = composable_knowledge::catalogue::Catalogue::load().unwrap();
    let pack = catalogue
        .packs
        .into_iter()
        .find(|pack| pack.uri == "knowledge://apollo11/core/v3")
        .unwrap();
    let draft = starter_draft(&pack, Target::SiteExport, "Explain Apollo 11", "en");
    (pack, draft)
}

#[test]
fn a_recorded_measurement_settles_a_guess() {
    let (pack, mut draft) = apollo_starter();
    let original = draft.clone();
    let index = draft
        .scenes
        .iter()
        .position(|scene| scene.event_id == "moonwalk")
        .unwrap();
    let guess = draft.scenes[index].guess.as_mut().unwrap();
    guess.prompt = "How heavy were the samples?".into();
    let report = validate(&draft, &pack, Target::SiteExport);
    assert!(report.valid, "{:?}", report.issues);
    assert!(evidence_unchanged(&original, &draft));

    let view = build_view(&draft, &pack);
    let guess = view.scenes[index].guess.as_ref().unwrap();
    assert_eq!((guess.value, guess.unit.as_str()), (21.55, "kg"));
    assert!(!guess.references.evidence.is_empty());
    assert!(
        view.fallback
            .contains("Guess first: How heavy were the samples?\n21.55 kg.")
    );
}

#[test]
fn unusable_guesses_name_their_repair() {
    let (pack, draft) = apollo_starter();
    let index = draft
        .scenes
        .iter()
        .position(|scene| scene.event_id == "moonwalk")
        .unwrap();
    type Change = fn(&mut Scene);
    let codes = |change: Change| {
        let mut draft = draft.clone();
        change(&mut draft.scenes[index]);
        validate(&draft, &pack, Target::SiteExport)
            .issues
            .into_iter()
            .map(|issue| issue.code)
            .collect::<Vec<_>>()
    };
    let cases: [(&str, Change); 8] = [
        ("INVALID_GUESS_TEXT", |scene| {
            scene.guess.as_mut().unwrap().explanation.clear()
        }),
        ("GUESS_NOT_SUPPORTED_BY_ANSWER", |scene| {
            scene.guess.as_mut().unwrap().claim_id = "moonwalk-walked".into()
        }),
        ("GUESS_WITHOUT_MEASUREMENT", |scene| {
            scene.guess.as_mut().unwrap().claim_id = "first-step".into()
        }),
        ("INVALID_GUESS_RANGE", |scene| {
            scene.guess.as_mut().unwrap().high = 20.0
        }),
        ("INVALID_GUESS_RANGE", |scene| {
            scene.guess.as_mut().unwrap().start = 21.55
        }),
        ("INVALID_GUESS_RANGE", |scene| {
            scene.guess.as_mut().unwrap().step = 0.0
        }),
        ("GUESS_GIVES_AWAY_RESULT", |scene| {
            scene.guess.as_mut().unwrap().prompt = "Was it 21.55 kg?".into()
        }),
        ("GUESS_GIVES_AWAY_RESULT", |scene| {
            scene.title = "21,55 kg of Moon".into()
        }),
    ];
    assert!(codes(|_| {}).is_empty());
    for (code, change) in cases {
        assert!(codes(change).iter().any(|found| found == code), "{code}");
    }
}

#[test]
fn every_prepared_scene_asks_its_reader_something() {
    let catalogue = composable_knowledge::catalogue::Catalogue::load().unwrap();
    for pack in &catalogue.packs {
        let draft = starter_draft(pack, Target::SiteExport, &pack.title, "en");
        for scene in &draft.scenes {
            assert!(scene.check.is_some(), "{} {}", pack.uri, scene.id);
        }
    }
}
