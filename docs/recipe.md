# Historical event recipe 0.1

Give the main answer first. State the interpreted topic when it resolves a real ambiguity. Use a short factual block for each idea and link every factual block to the pinned claim IDs that support it. Use guidance blocks for directions such as how to explore.

Choose components that help answer the question. Use concise sourced text when the user asks for a narrow fact. For time and place exploration, use documented dates and places. A date shows records from that period. An event shows only records associated with that event. A place can focus the explanation. Keep reset, sources and readable equivalents available.

Preserve the meaning of measurements, geographic roles, uncertain dates, publication dates and asset terms. Use a place list when coordinates are missing and an attributed catalogue link when a preview is unavailable. Shared dates do not establish an event relationship. Explain what the available records cover.

Adapt phrasing, language and depth for the intended audience. To revise within the same scope, keep the source version and evidence IDs. Generated wording requires its own accuracy review for release evaluation.

For a supported animated replay, start playback automatically when motion preferences allow it. Show the current step and how far the sequence has advanced in the animation. Keep motion visible throughout playback, including between major steps, and show when playback is paused or complete. Give the diagram priority over the controls while keeping pause, replay and direct step selection easy to reach. Start paused when the viewer prefers reduced motion.

If an experience offers an adjustable level of detail, change the views as well as the prose. Reveal relationships and supported measurements independently as the reader asks for more detail. Keep the current selection and time position, retain access to evidence, and label derived values and schematic visuals.

## Component contracts

The package schema is available at `knowledge://schemas/creation-package/v0.1`. Start from the checked draft returned by `prepare_creation`. The linked components consume record IDs from its pinned pack. Use the `historical-event-selection@0.1` interaction profile. Only the registered versions and data bindings can render.

| Component | Input | Interaction and equivalent |
| --- | --- | --- |
| `explanation@0.1` | Narrative blocks with factual claim IDs | An overview and a readable focused account of relevant records |
| `timeline@0.1` | Dated events or intervals | Select an event or filter an inclusive date range using native controls. The event list names each date and links to evidence. |
| `map@0.1` | Places with checked point coordinates and a coordinate role | Select a point to focus its records. The companion place list supports the same selection and also includes places without precise geometry. |
| `place-list@0.1` | Selected documented places | Select a place and read its coordinate provenance or geometry limitation. |
| `media@0.1` | Dated media with place and event relationships, captions and rights | The collection follows selection. Approved previews have alternative text and credit. Other items remain attributed source links. |
| `source-inspector@0.1` | Sources and claim or asset locators | Open sources at the point of use by keyboard or pointer. The readable fallback lists the relevant references. |

Use the map only for documented points. Surface the coordinate role and precision. A flood extent layer needs a separate reviewed dataset and contract. Keep initial controls clear for a new experience. A focused revision can set an initial event, date range or place. Reset restores the overview.
