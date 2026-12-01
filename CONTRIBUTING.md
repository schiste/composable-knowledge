# Contributing to Composable Knowledge

Start with the [architecture decisions](docs/adr/README.md) and [first-build design](docs/design/README.md). Include the user goal and the behavior the change should demonstrate. Update the relevant ADR when proposing a change to an architectural decision.

For catalogue entries, record the provider, intended role, canonical locator, version when available, and review and reuse status. For a tool, document its capability IDs, accepted inputs, returned outputs, access requirements and delivery limits. Mark illustrative entries as examples. When contributing source material, include the original attribution and the terms that allow the intended use.

Keep examples small and reproducible. Run `python3 scripts/check_repository.py` with Python 3.11 or later to check local documentation links, parse JSON examples, and verify SPDX annotations. For executable changes, run `cargo test --locked`, `node --test web/view.test.cjs` and the [protocol smoke test](docs/getting-started.md#run-locally). Report which host capabilities were exercised.

Submit material you have the right to contribute under the terms in [LICENSING.md](LICENSING.md). Preserve distinct notices for third-party material.

## Aethyme

The repository includes Aethyme policy for agent sessions. Read [AGENTS.md](AGENTS.md) before using it. Update project-specific agent guidance in `.aethyme/overrides/agents.json` and regenerate the generated policy through Aethyme. Run `aethyme deploy verify --repo .` from an enrolled checkout after policy changes.
