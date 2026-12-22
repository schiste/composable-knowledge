# Run Composable Knowledge

The Rust service provides a versioned historical-event recipe, a sourced-text path and one MCP Apps view for the Paris flood, Apollo 11, Darwin’s Beagle voyage and bootstrapping in statistics. The shared runtime also runs in a standalone HTML export.

## Run locally

Install Rust 1.89 or later. Run these commands from the repository root.

```sh
cargo run --locked -- serve
```

The default MCP endpoint is `http://127.0.0.1:8787/mcp`. Use `http://127.0.0.1:8787/healthz` for a readiness check. In another terminal, run the protocol smoke test.

```sh
python3 scripts/smoke_mcp.py http://127.0.0.1:8787/mcp
```

Export either checked example and open the HTML file in a browser. The file contains its runtime, data and eligible images. Source links open the original records when a connection is available.

```sh
cargo run --locked -- export paris1910 paris-flood.html
cargo run --locked -- export apollo11 apollo-11.html
```

Apollo 11 opens on a moving mission schematic. The route and four acts give an overview, and the checkpoint list reaches all 12 recorded steps. Pause, replay, change speed or scrub the route. Reduced-motion mode starts paused. Use View detail to shift from archival imagery and story to diagrams, measured values and evidence while keeping the current checkpoint. The schematic uses a separate scale from the recorded measurements. The [checkpoint readings](../data/packs/apollo11/reading-v2.json) are pinned to Apollo 11 v3.

In the Paris export, select the peak event to inspect the Austerlitz gauge reading and its source. Its archive photograph is dated 29 January and appears as context for the flood. Choose other events in the timeline to see their documented places.

To export a composition from the service, save the `draft` returned by `render_creation` as JSON and run `cargo run --locked -- export-draft draft.json experience.html`. The same validation and attribution rules apply. The MCP App can request a download through hosts that support the download method. For a tool-only client requesting `site_export`, check `structuredContent.delivery.export_available` and save UTF-8 HTML from the tool result’s top-level `_meta.export_html`.

## Connect a local tool client

Configure an MCP stdio client to launch the built `composable-knowledge` executable with the single argument `stdio`. The process exchanges newline-delimited JSON-RPC on standard input and output and serves the same catalogue and renderer as the HTTP service. Use the [Beagle rehearsal](demo.md) to verify it without creating a host account.

## Connect ChatGPT and Claude

Deploy the service on [Wikimedia Toolforge](toolforge.md) and verify `https://TOOL_NAME.toolforge.org/mcp` from outside Toolforge. The public pilot serves the checked catalogue and processes submitted drafts in memory.

1. In ChatGPT, enable developer mode in the relevant workspace and create a custom app. Enter the HTTPS `/mcp` URL and choose the authentication setting for a public endpoint. Select the app in a new chat. [OpenAI app deployment guide](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt)
2. In Claude, add a custom connector with the same HTTPS `/mcp` URL. Enable it in the conversation. Account and organizational settings determine whether the connector can be added. [Claude remote connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [Claude interactive connectors](https://support.claude.com/en/articles/13454812-use-interactive-connectors-in-claude)
3. Run **“I want to know more about the Paris flood of the early twentieth century.”** The resulting experience should explain the January 1910 interpretation and offer the overview and linked records. Ask **“Make it suitable for my nine-year-old.”** Verify the wording changes and the evidence IDs stay the same.
4. Check the [host acceptance matrix](host-acceptance.md) before advertising the integration as supported.

## Tool workflow

| Tool | Purpose |
| --- | --- |
| `prepare_creation` | Resolve the intended topic from a plain request and retrieve a recipe, pinned starter draft, design guide, matching example and evidence gaps. Use `host_capabilities.mcp_apps: false` when the host reports that it cannot render apps. |
| `search_catalogue` | Find sources, record packs, recipes, components and tools by capability, input or output. For example, search for `map generator` with `input_format: geojson` and `offline: true`. |
| `get_resource` | Read a pack, entry, recipe, skill or validated example by its returned identifier. Use the pack's claims and source locators to guide writing. |
| `validate_creation` | Check a draft and get a readable, sourced fallback. For concise results select `text` and compose the answer around the relevant claims. |
| `render_creation` | Revalidate a draft and produce a linked view or site export. It returns the portable draft and validation digest. |

For revisions, pass `base` with the preceding `draft`, `target` and `digest`, and submit a new `draft` with the same pinned evidence. Focus changes may set the initial selection. Audience or language changes may edit narrative blocks. The English catalogue labels remain available in their original wording. A scope change starts a new creation. The service validates portable revisions in the conversation. Retained package IDs, account authorization and publishing are future capabilities.

The standard MCP workflow is available through tools and resources. The optional [compose-sourced-experience skill](../examples/skills/compose-sourced-experience/SKILL.md) wraps those tools for clients that load skills. A client can also retrieve it via `get_resource` with ID `compose-sourced-experience`. The catalogue can describe a tool on another MCP server or a local CLI. The host can choose a separately configured tool. Composable Knowledge executes its own registered tools and packaged components.

Use `search_catalogue` with kind `example` and capability `experience.compose_scene` to discover the Apollo descent and Paris gauge examples. Each example contains a validated draft, target and expected interactions. Use its draft as an example of the scene contract or pass it directly to the validation and rendering tools.

## Catalogue upkeep

Check the provider's canonical record and the intended use before adding an entry. Record its primary role, capability IDs, terms, evidence limitations and available interfaces. Use an exact version or digest where available. Keep live provider availability distinct from the review of any curated record. When a pack changes, add a new version and retain the prior version if existing packages need it. Keep example tool cards marked `example` until their invocation and outputs are verified. See the [catalogue design](design/catalogue-discovery.md), [provider catalogue](design/source-catalogue.md) and [asset notices](../data/ASSET-NOTICES.md).
