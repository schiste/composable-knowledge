---
name: compose-sourced-experience
description: Compose a sourced learning experience with the Composable Knowledge MCP tools when a reader wants to understand a documented event or explore how its records connect.
---

# Compose a sourced experience

1. Call `prepare_creation` with the reader’s question. Pass audience, language and output preferences when known. Set `mcp_apps` only from observed host capabilities. If no checked pack matches, use independently verified sources or ask about a material scope ambiguity.
2. Read the pinned pack with `get_resource`. For an interactive result, retrieve `design_guide_uri` and the matching `creation_example_uri` when present. Follow the selected recipe and use the registered component contracts. Catalogue entries provide discovery metadata. Search with `access_status: available` when you need an integrated capability. Inspect its access mode, accepted inputs, evidence role and reuse conditions before using its output.
3. Answer the main question first. Give each scene a question the records can answer. Bind selected events and the claims that support the readable answer. Use an eligible image or checked measurement only when it advances that answer. Use `event_evidence` when the pack explicitly links the image to that event. Use `archival_context` for a separately dated record that helps explain the scene. Retain the recorded dates, rights and source locators. Use text when it serves the question.
4. Call `validate_creation` with the draft and target. Apply blocking repairs and check factual support against the pack. Use the sourced fallback for text. For an app or export, pass the same draft and target to `render_creation`.
5. For a follow-up within scope, pass the previous draft, target and digest as `base`. Adapt wording or initial focus while retaining the evidence. Keep the newly validated draft and digest for the next turn.

When geography helps answer the question, load the [interactive map guide](references/maps.md). Through MCP, retrieve the returned `map_guide_uri` or call `get_resource` with ID `interactive-map-guide`.
