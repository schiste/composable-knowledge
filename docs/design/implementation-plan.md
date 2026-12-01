# v0.1 implementation plan

**Status** · Proposed · 1 December 2026

A person asks an ordinary knowledge question in ChatGPT or Claude. The connected assistant creates a sourced answer and, where useful, a linked experience the person can explore and revise. Both hosts follow the same evidence, structure and interaction rules. The writing can adapt to the person and their goal.

## A shared shape for knowledge experiences

Start with one versioned recipe for understanding an event across time and place. Serve its instructions and package schema through the same MCP interface in both hosts. Keep composition in the host assistant. The service validates drafts and renders the selected components from the checked package.

| Part | Contract |
| --- | --- |
| Opening | State the interpreted scope when it matters. Give a short answer that stands on its own and explain how to explore when interaction is useful. |
| Evidence | Bind factual blocks to pinned claims and specific source locators. Preserve uncertainty, dates, places, measurement meanings and asset attribution. Show evidence where it is used. |
| Format | Match the question and available evidence. A narrow question can get sourced text. Use each visual or interaction to help answer a question. |
| Interaction | Follow the shared [selection profile](selection-and-interaction.md) for date filtering, event focus, place focus, source inspection and reset. Provide readable and keyboard-accessible equivalents. |
| Revision | Change the requested dimension, such as reading level. Keep the existing evidence unless the user changes scope or a source requires correction. |
| Delivery | Derive the text fallback and interactive data from the same package. Use the same registered components in both hosts and the export. |

Use consistent labels and interaction behavior for each recipe and language. Let the host choose wording, examples and depth. Deterministic validation checks contracts and evidence links. Reviewers assess whether the delivered prose accurately represents its sources.

## Rust-first implementation

Start with one Cargo package with a library for the portable creation logic and a server binary for HTTP and MCP. Use the official Rust MCP SDK (`rmcp`) with Tokio and Axum for Streamable HTTP. Keep the catalogue, importers, schemas and data types, validation, source and rights checks, recipe selection, revisions and export in Rust. Keep these functions usable in Cargo tests and from the service.

Bundle a small HTML, CSS and JavaScript view. JavaScript handles the MCP Apps bridge, DOM events, keyboard interactions and local selection over the validated data. It shares a view model and behavior fixtures with the offline export. Use Rust to build that view model and generate the export. If the browser later needs substantial logic shared with the service, evaluate Rust compiled to WebAssembly using the same fixtures.

Use the version-matched [Rust SDK examples](https://github.com/modelcontextprotocol/rust-sdk) for the transport and the [MCP Apps quickstart](https://apps.extensions.modelcontextprotocol.io/api/documents/quickstart.html) for the wire contract. The first spike must verify that the pinned SDK advertises `_meta.ui.resourceUri`, serves the UI resource with the expected MIME type, and returns both structured content and readable text. Record the negotiated protocol versions and what both hosts can do before choosing compatibility settings.

## Build sequence

| Milestone | Build | Exit condition |
| --- | --- | --- |
| 1. Cross-host spike | Use a small Rust MCP server and a minimal browser view. Serve one fixed public example from a remote HTTPS `/mcp` endpoint using Streamable HTTP. Register its UI resource with `_meta.ui.resourceUri` and return readable text alongside the structured result. Use the shared MCP Apps bridge. | In ChatGPT's custom app setup and Claude's custom connector setup, connect the same endpoint, find and invoke the tool, load the embedded UI, select a date and open a source. Confirm the result is useful as text when the UI is unavailable. Record account and client configuration, test date and restrictions. |
| 2. Reviewed evidence and catalogue | Create the provider registry and prepare Paris and a second topic pack. Verify dates, measured quantities, coordinate roles and media permissions. Seed capability lookup with the Wikimedia roster and a few reviewed records or tools that the packs actually use. Start this work alongside the spike. | Each pack resolves its exact source versions. Negative fixtures reject the November photograph and the incorrect gauge measurement role. The Paris pack supports the linked map, timeline and media path. |
| 3. Compose and validate | Implement `prepare_creation`, `search_catalogue`, `get_resource`, `validate_creation` and `render_creation`. Publish a compact recipe with the result shape, evidence requirements and fallbacks. Keep preparation and retrieval separate from rendering. Implement one shared component registry and one interaction runtime. | Both hosts produce the same content and selection behavior from a fixed draft. Ordinary prompts from fresh chats can produce valid packages. Missing geometry produces the place list and unavailable UI produces the text equivalent. |
| 4. Revise and export | Verify authenticated user identity and package authorization in both hosts before enabling private retention. Add revision checks, idempotent delivery and offline site export. | The nine-year-old follow-up produces a revision with the same evidence in both hosts. Cross-user package access fails. Stale revision and retry fixtures pass. The exported site opens offline with attribution, interaction and source links. |
| 5. Pilot | Test the same prompt set on both hosts. Include the second topic, creation, reuse and remix, focused questions that need only text and requests outside available evidence. Compare with the framework disabled and with the same curated sources alone. | Both hosts meet the scenarios below. All blocking fixtures pass. Reviewers can trace factual claims and explain what the interaction helped them learn. Record the baseline before setting numerical invocation, latency or cost thresholds. |

## Verify both hosts and the consistency of their output

Test the web client first on each host with an account that can install a custom integration. Verify any other client before adding it to the support matrix. Keep one shared endpoint and package schema. Introduce a targeted host adapter only after reproducing a difference with a fixed package. [OpenAI MCP server and UI quickstart](https://developers.openai.com/plugins/build/app-quickstart) · [Claude custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) · [Claude interactive connectors](https://support.claude.com/en/articles/13454812-use-interactive-connectors-in-claude)

1. **Fixed-package parity.** Feed the same validated package to both hosts. Check the overview, event and date results, source opening, reset, keyboard path, unavailable media and text fallback. On 28 January, the date view shows the photograph and the gauge event. Selecting the gauge event shows only records associated with that event. Save expected IDs for each step.
2. **Assistant composition.** Ask the same ordinary prompts in fresh chats. Record whether the integration was invoked, which recipe it selected, whether it completed and whether the result met the shared rules. Compare substantive claims, citations, explanation structure and interaction outcomes.

| Prompt or scenario | Required behavior |
| --- | --- |
| “I want to know more about the Paris flood of the early twentieth century.” | Resolve January 1910 with an explicit assumption. Give a useful sourced overview and deliver the linked view without component instructions. |
| “In one sentence, what did 8.62 m measure?” | Give the sourced gauge reading in concise text. |
| “Make it suitable for my nine-year-old.” | Simplify prose and guidance while preserving factual meaning and inspectable evidence. |
| A question about the second topic | Use the same recipe when the evidence fits and adapt the presentation to the goal. |
| Insufficient evidence or unavailable UI | Explain the gap and provide the supported text, place list or source links. |

Track explicit invocation separately from ordinary-prompt invocation. An explicit call is sufficient to move past the integration spike. Successful ordinary-prompt creation and an embedded view in **each** target host are required before claiming that v0.1 works across both. Test optional skills later if the baseline reveals a specific invocation or workflow gap.

## First implementation ticket

**Deliverable:** One documented, remote MCP endpoint and one minimal app running the same fixed public fixture in ChatGPT and Claude.

Pin compatible Rust MCP SDK dependencies in Cargo and implement the MCP Apps wire contract. Include local run instructions, a versioned UI resource and a protocol smoke test. Use only a fixed public fixture in the spike and retain no user packages. Connect both web clients to the same test endpoint and record the results in a two-row host matrix. Use the [Toolforge pilot deployment](../toolforge.md) and verify the shared OAuth flow before introducing private package storage. Begin the [catalogue](source-catalogue.md) and evidence audit alongside the spike.
