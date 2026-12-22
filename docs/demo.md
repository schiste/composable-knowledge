# Demonstrate Composable Knowledge

Start with the question **“What did Darwin see on his Beagle voyage, especially in the Galápagos?”** Use a fresh connected ChatGPT or Claude conversation, or open the standalone Beagle export for the walkthrough.

1. Let the stops advance, then select 17 September 1835. Read the shore observation and open the diary locator. Explain what the geographic precision tells the reader about the map.
2. Select Sydney. Increase detail and compare the documented Sydney Cove arrival with the modern city reference in the rehearsed export. The city point comes from a second source with its own role and credit.
3. In a connected conversation, ask **“Focus on Sydney and explain it for my nine-year-old.”** Inspect the revised answer and its retained sources. The offline artifact supports local exploration. Conversational revisions go through the assistant.

## Rehearse locally

With the service running, the public-tool rehearsal discovers the topic, retrieves its evidence, looks up Sydney, validates and exports the composed draft, then checks the audience revision.

```sh
cargo run --locked -- serve
```

In a second terminal run the following command and open the generated HTML in Chrome.

```sh
python3 scripts/rehearse_demo.py --endpoint http://127.0.0.1:8787/mcp ./beagle-voyage.html
```

For the complete MCP rehearsal over local pipes, build with `cargo build --locked` and run `python3 scripts/rehearse_demo.py --stdio ./target/debug/composable-knowledge ./beagle-voyage.html`. This path needs no network listener or host account. Add `--revision-output sydney-revision.html` to save the younger reader’s checkpoint for an offline comparison.

For a fully offline build of the curated journey without the additional city lookup, use `cargo run --locked -- export darwin-beagle beagle-voyage.html`. The same command accepts `apollo11` and `paris1910`. Exploration and the bundled map work offline. Opening an original source needs network access.

See the [host setup](getting-started.md), [comparative pilot](pilot.md) and [host acceptance matrix](host-acceptance.md) for the account-level tests.
