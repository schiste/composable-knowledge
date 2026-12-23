# Designing a sourced knowledge experience

Use this guide with the selected recipe, the pinned evidence pack and the creation package schema. Read those contracts for supported components and data bindings.

## Start with a question the experience can answer

Write one sentence that answers the reader’s question. Pick a second question that exploration could answer. Choose the smallest supported view that makes the answer visible.

| Reader’s task | View and evidence | Simpler path |
| --- | --- | --- |
| Understand what happened in what order | A sequence of dated records. Each stop explains what changed and why it mattered where the evidence supports an explanation. | A short sourced chronology |
| See how events connect across places | A date selection linked to documented places and relevant media. A historic photograph needs its own date and depicted-place evidence. | An event list with documented places and links |
| Understand how something worked | A focused explanation with an annotated record, or a supported replay that connects a mechanism to an observed change. Explain what any measurement refers to. | An explanation with the same record links |
| Find a specific fact | A sourced answer at the requested level of detail | The answer itself |

## Compose around the evidence

- Each stop should answer one question. Lead with the strongest eligible visual or record. Connect it to a concise explanation and the relevant source locator. Keep the credit and rights notice with the asset.
- Use transitions to show an actual change in state, place or relationship. Give selection an observable consequence, such as a new checkpoint, an associated photograph or a focused explanation.
- Make the overview, current selection and progress clear. Offer keyboard access, direct navigation, a readable equivalent, and an explanation when evidence is unavailable. Follow motion preferences.
- An adjustable depth should change the information on screen. Start with what happened. Then reveal how it worked using an annotated relationship. Add measurements, definitions and evidence as the reader asks for more depth. Preserve the selected event and progress. Provide descriptive labels for accessible navigation through the range.
- Keep observations, estimates and illustrations distinguishable. Use a transcript excerpt only when its speaker, timestamp and source can be checked. Attach measured values to their units and reference frames. Apply the evidence pack’s limits to both visuals and prose.

## Use a scene when a checked event can anchor it

Bind a scene to a selected event, one question and a readable answer with claim IDs. Take optional media and readouts from eligible records in the pinned pack. Use the matched creation example to see how to distinguish an event photograph from separately dated context and how to bind a measurement to its source. The draft schema describes `scenes`. An event list or a sourced answer works when a scene adds little.

## Let the reader work it out

Any scene can carry three optional parts, in every layout:

- `guess` asks for a number that a pinned claim records. The answer stays covered until the reader locks in a guess or skips it, and playback waits there. The value and unit come from the claim, so a draft can't change them. Set `low` and `high` past the recorded value on both sides, start the slider away from it, and keep the number out of the scene's title and question.
- `check` asks one question with two to five options. Give every option its own `feedback`. For a wrong option, name the idea that makes it tempting. A [meta-analysis of 40 studies](https://doi.org/10.3102/0034654314564881) of computer-based learning found larger gains from feedback that explains than from feedback that only marks an answer right or wrong.
- `terms` defines up to four words, written exactly as they appear in the answer. The reader opens a meaning in place.

All three cite claims that the scene's answer already cites, so the reader has met the evidence before being asked about it. Write the question to test the main idea, not a detail of the wording. The text version includes the guess and the question with their answers.

The page remembers guesses and answers while it stays open. In a journey or a flight, the last stop compares each guess with the record and offers the questions that needed another try.

A lab settles guesses by measuring its own bench instead. The reader also follows steps that tick themselves off, opens any single result to see what produced it, and compares guesses with results at the end. Choose a guess where most people will be surprised, and let the reader skip it.

## Check the result before delivery

Name the learning task each major interaction serves. Check that the selected record, narrative, visual and evidence still agree after using it, changing detail and resetting. Open evidence at the point of use. Try the readable path with no media and at a narrow viewport. Run package validation and review factual support separately. Use the supported simpler path when the data or renderer cannot deliver the desired effect.

## Choose a portable layout

Use the layout options in `prepare_creation`. Keep the topic's suggested presentation by omitting `draft.layout`. Set it to `checkpoint-journey@0.1` when the sequence helps answer the question. Select at least two dated events and keep the timeline component. Set it to `linked-records@0.1` when comparing dates, places or records matters more. A new layout can use the same validated evidence and revision base.

To contribute another subject, add `data/packs/<id>/v1.json` with its scope, retrieval and review records, claims and cited places. The build discovers numbered pack versions and keeps old URIs resolvable. Provide precise aliases or a sibling `discovery.json` with a topic ID, groups of alternative phrases and optional exclusions. A goal must match one phrase from every group and its named years must fit the pack scope. Bind any prepared scenes in a sibling `scenes-v1.json` to an exact pack URI and language. Add a directory entry for capability search and a fixture with the reader's question and learning task. The public pack resource, topic preparation and generic layouts then work through MCP.
