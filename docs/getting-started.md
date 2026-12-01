# Run Composable Knowledge

The Rust service provides a versioned historical-event recipe, a sourced-text path and one MCP Apps view for the Paris flood and Apollo 11. The shared runtime also runs in a standalone HTML export.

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

The Apollo 11 export starts the flight replay automatically with 12 checkpoints. The solid trail shows the distance travelled along the schematic route. Pause or replay the flight, choose half, normal or double speed, scrub the route, or jump to a checkpoint. With a reduced-motion preference, the replay starts paused and checkpoints can be explored manually. The View detail slider ranges from Story to Engineering and keeps your place as you adjust it. The scene fades from archival imagery into a schematic with instrument readouts. Recorded measurements and technical explanations appear progressively. At greater depth, figures move into the flight view and engineering leads the brief. Every stop includes a sourced field note, archival records and measurements. The [checkpoint readings](../data/packs/apollo11/reading-v1.json) are pinned to the Apollo 11 v2 evidence pack. The path and spacecraft sizes are schematic. Checkpoint times are ground elapsed times from the NASA chronology. The same view is available from the `render_creation` MCP tool for Apollo 11 packages that include the flight timeline.

To export a composition from the service, save the `draft` returned by `render_creation` as JSON and run `cargo run --locked -- export-draft draft.json experience.html`. The same validation and attribution rules apply. The MCP App can request a download through hosts that support the download method.

## Connect ChatGPT and Claude

Deploy the service on [Wikimedia Toolforge](toolforge.md) and verify `https://TOOL_NAME.toolforge.org/mcp` from outside Toolforge. The public pilot serves the checked catalogue and processes submitted drafts in memory.

1. In ChatGPT, enable developer mode in the relevant workspace and create a custom app. Enter the HTTPS `/mcp` URL and choose the authentication setting for a public endpoint. Select the app in a new chat. [OpenAI app deployment guide](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt)
2. In Claude, add a custom connector with the same HTTPS `/mcp` URL. Enable it in the conversation. Account and organizational settings determine whether the connector can be added. [Claude remote connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp), [Claude interactive connectors](https://support.claude.com/en/articles/13454812-use-interactive-connectors-in-claude)
3. Run **“I want to know more about the Paris flood of the early twentieth century.”** The resulting experience should explain the January 1910 interpretation and offer the overview and linked records. Ask **“Make it suitable for my nine-year-old.”** Verify the wording changes and the evidence IDs stay the same.
4. Check the [host acceptance matrix](host-acceptance.md) before advertising the integration as supported.

## Tool workflow

| Tool | Purpose |
| --- | --- |
| `prepare_creation` | Resolve the intended topic from a plain request and retrieve a recipe, pinned starter draft and evidence gaps. Use `host_capabilities.mcp_apps: false` when the host reports that it cannot render apps. |
| `search_catalogue` | Find sources, record packs, recipes, components and tools by capability, input or output. For example, search for `map generator` with `input_format: geojson` and `offline: true`. |
| `get_resource` | Read a pack, entry or recipe by its returned identifier. Use the pack's claims and source locators to guide writing. |
| `validate_creation` | Check a draft and get a readable, sourced fallback. For concise results select `text` and compose the answer around the relevant claims. |
| `render_creation` | Revalidate a draft and produce a linked view or site export. It returns the portable draft and validation digest. |

For revisions, pass `base` with the preceding `draft`, `target` and `digest`, and submit a new `draft` with the same pinned evidence. Focus changes may set the initial selection. Audience or language changes may edit narrative blocks. The English catalogue labels remain available in their original wording. A scope change starts a new creation. The service validates portable revisions in the conversation. Retained package IDs, account authorization and publishing are future capabilities.

The service exposes its recipe and catalogue through standard MCP resources and tool results. The catalogue can describe a tool on another MCP server. The host can use that entry to choose a tool it already has access to. The service itself executes only its registered tools and packaged components. The core workflow uses no host-specific Skills over MCP feature.

## Catalogue upkeep

Check the provider's canonical record and the intended use before adding an entry. Record its primary role, capability IDs, terms, evidence limitations and available interfaces. Use an exact version or digest where available. Keep live provider availability distinct from the review of any curated record. When a pack changes, add a new version and retain the prior version if existing packages need it. Keep example tool cards marked `example` until their invocation and outputs are verified. See the [catalogue design](design/catalogue-discovery.md), [provider catalogue](design/source-catalogue.md) and [asset notices](../data/ASSET-NOTICES.md).
