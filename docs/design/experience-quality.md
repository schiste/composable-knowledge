# Designing experiences that assistants can reproduce

Apollo 11 already has an animated schematic, mission checkpoints, archival media, sourced narration and an adjustable reading level. Paris links dates, documented places and photographs. The next design test is whether a reader can explain a relationship after exploring either result. The next engineering test is whether an assistant can compose a useful third result using the same contracts.

## Patterns from Andrew Lih and Luis Villa

| Work | Pattern to adopt |
| --- | --- |
| Andrew Lih’s [CommonsVibe](https://github.com/fuzheado/commons-vibe) | Give records visual priority. Its size options change image density. An Apollo archive view can promote one meaningful image at a checkpoint and let the reader open the catalogue record. Use categories for discovery and verify the image’s specific date and subject before inclusion. |
| Lih’s [Wikipedia to Tapestries](https://github.com/fuzheado/wikipedia-to-tapestries) | Compose tour stops around a few strong objects. The converters bundle selectable media, captions and source links and support a guided path through the same explorable material. In Composable Knowledge, a stop should bind an event, question, explanation and evidence IDs. |
| Lih’s [WikiBento](https://github.com/fuzheado/wikibento) and [Wikipedia AI Skills](https://github.com/fuzheado/Wikipedia-AI-Skills) | Define input and output types, report provider limits and ship known-good examples. WikiBento can pass a translation’s language to speech. For our catalogue, give agents enough information to tell whether a tool result fits the next component. Put longer procedures and examples in resources that can load on demand. |
| [WikiBento’s design and provider ledger](https://github.com/fuzheado/wikibento/blob/main/docs/WHY-WIKIBENTO.md) | Share layout, type, spacing and interaction tokens across scenes. Pair known-good examples with viewport checks and dated observations of how actual providers fail. A slow or unavailable archive needs a different visible state from an empty collection. |
| Lih’s [Met and Wikidata case study](https://www.metmuseum.org/perspectives/wikipedia-art-and-ai) | Make a review decision small enough to perform. A reviewer can assess whether a specific image depicts the claimed event or whether a source supports one assertion. Record that verdict separately from a model suggestion. |
| Luis Villa’s [News, Fixed](https://github.com/tieguy/News-Fixed) | A two-page newspaper for young readers treats selection, hierarchy, format and available space as editorial decisions. A story view should change the relative weight of images, prose and technical records as well as the reading level. |
| Villa’s [wikidata-SIFT](https://github.com/tieguy/wikidata-SIFT) and [Wiki/LLM sensemaking timeline](https://github.com/tieguy/wiki-llm-sensemaking) | Preserve the rationale and record behind a claim check. Make a collection’s coverage and selection visible. A model verdict can help surface review work. A conflicting or unavailable source needs an explicit state in the result. |
| Villa’s [Wikiactive](https://github.com/tieguy/wikiactive) | Review changed content against a source excerpt. Borrow the visual comparison and block-level evidence attachment for audience revisions. The creation workflow keeps its existing read-only relationship to the source collections. |
| Villa’s [wm-fetch](https://github.com/tieguy/wm-fetch/blob/master/README.md) | Evaluate this Rust CLI as a developer-side Wikimedia retrieval candidate. Its documentation describes operator identification, pacing and backoff. Before adopting it, verify pinned versions, allowed URLs, response bounds and how it interprets API and robots rules. A successful fetch supplies a candidate record that still needs scope, support and rights checks. |

## Apollo’s visual and editorial structure

Group the current checkpoints into four acts with distinct questions. Keep direct access to every checkpoint. Open on one large mission scene with Earth, Moon, path and vehicle arranged to communicate progress. Let replay run when motion preferences allow it. Show the act and current step near the moving craft, and use a thin route strip and secondary playback controls. Treat the drawing as a schematic, with the caption and distance values describing their actual reference frames. Put one archival record beside the scene when an eligible record answers the current question. Stack the scene, explanation, and evidence in that order on narrow screens.

| Act | Question and what the reader can do |
| --- | --- |
| Earth to Moon | “How did they leave Earth orbit?” Trace the parking orbit and injection burn. Show the vehicle configuration where it helps the reader distinguish changes in trajectory from changes in the rocket stack. |
| Lunar orbit and descent | “Why did they continue through the guidance alarms?” Follow the spacecraft as they separate, then highlight the descent. Pair the explanation with the checked alarm count and the relevant mission-report passage. The touchdown scene includes a short timed excerpt from the original air-to-ground transcript. |
| On the surface | “What did they bring back, and what did they leave?” Give priority to a sourced photograph or inventory and make its provenance available in the same scene. Add the question when the records cover it. |
| Return | “Which spacecraft took them home?” Follow the ascent, rendezvous and return. Use a vehicle key or sectional diagram so the reader can trace the answer without relying on colour. |

Let the continuous depth control progressively change the scene. The story end gives the active image or route and a single narrative beat. Increasing depth brings in annotations, vehicle relationships and selective transcript context where available. At the engineering end, give a larger share of the layout to the measurement, reference frame, units and source passage. Use a few independent reveal points for the data, with continuous changes in layout emphasis between them. Preserve time, selected checkpoint and access to evidence. Keep historical values attached to the records that establish them. Use a gap or an unavailable state if a scene would otherwise imply a continuous series of measured data.

The descent scene combines motion, a technical decision, a measurement and inspection of the original record. The Paris peak uses the same scene contract with a dated event and a checked gauge measurement. A reader should be able to explain what 8.62 metres measured, and use the dated records to see what happened at Saint-Lazare before the peak.

## Put design knowledge on the creation path

The server exposes the [experience design guide](../experience-design.md) at `knowledge://guides/experience-design/v1`. A successful `prepare_creation` names it via `design_guide_uri`. A tool-only client can fetch it by URI or the ID `experience-design` with `get_resource`. It is also available through ordinary MCP resources and catalogue discovery. This gives agents a shared starting point for selecting a useful interaction and staging evidence. The existing recipe, package and renderer contracts establish the supported behavior.

### Scene contract 0.1

A package can include up to 12 scenes, with one scene per selected event. A scene has an ID, version, selected event ID, title, question and a readable answer with reviewed claim IDs. Use one or more claims that belong to its event. An optional selected media record has the role `event_evidence` when it explicitly depicts the event, or `archival_context` when it supplies separately dated context. An optional readout uses a checked claim measurement or the event’s pinned mission reading. The renderer resolves units, source IDs and locators from those records. The package schema exposed by MCP describes the complete JSON shape.

For example, the Paris peak scene binds the selected `peak` event, uses `gauge-peak` as its answer evidence and readout, and treats the Carnavalet image as archival context. The same contract binds the Apollo descent to its own pinned mission records. Both fixtures ([Apollo](../../data/packs/apollo11/scenes-v1.json) and [Paris](../../data/packs/paris1910/scenes-v1.json)) render through the existing timeline and source components. Legacy packages can omit scenes.

Find checked examples at `knowledge://examples/apollo-descent/v1` and `knowledge://examples/paris-flood-peak/v1`. Each includes a renderable draft, exact digest and expected interactions. Validate after editing a draft. The validator reports missing bindings, unsupported versions, scene-specific eligibility errors and repairs. Editorial review still evaluates whether generated phrasing correctly represents the evidence.

### Capability descriptions and optional skill

Tool cards describe available inputs and outputs, dependencies, source policy, attribution and failure modes. A map search can distinguish the registered offline point-map component from illustrative GeoJSON generator contracts. The catalogue also includes Villa’s pinned `wm-fetch` documentation as a candidate for developer-side retrieval. It exposes no invocation through this service.

The [optional skill](../../examples/skills/compose-sourced-experience/SKILL.md) packages the same workflow. Clients can retrieve the skill as a standard MCP resource or load the file in a compatible skill environment.

## What to measure

Use ordinary prompts in ChatGPT and Claude with comparable settings. Compare source-only access with the full framework. Track invocation, completed output and usefulness independently. Check the same prompt after an audience change and try a held-out topic before claiming the pattern transfers.

- Ask the reader to answer one question by exploring each experience. Record whether they answer correctly and which transition or record helped them.
- Ask the reader to open the evidence supporting a claim and find the credit for an image. Check that selection, depth changes and export preserve those links.
- Record how often the user had to request a specific control, explain a data relationship or correct an unsupported assertion.
- Exercise autoplay, pause, direct navigation, reduced motion, narrow layouts, empty records and text delivery. Check layout at several points across the depth control and keep a separate visual review of hierarchy and legibility.

The [evaluation prompts](../../examples/evaluation/creation-prompts.json) provide direct, indirect, concise, held-out and negative cases. Follow the [host acceptance matrix](../host-acceptance.md) for live client comparisons.
