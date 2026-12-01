# Composable Knowledge architecture decisions

Version 0.1 · 1 December 2026

These ADRs translate the project specification into proposed implementation decisions. The specification establishes the product direction. Each ADR identifies evidence that could change the implementation.

The first release should help an existing assistant turn an ordinary knowledge question into a useful, sourced experience with less design work from the user. The January 1910 Paris flood is the first end-to-end demonstration. A second topic will test whether the same contracts transfer.

| ADR | Decision |
| --- | --- |
| [0001](0001-host-led-creation.md) | Keep composition in the host assistant and deliver through MCP |
| [0002](0002-versioned-creation-packages.md) | Use versioned, reproducible creation packages |
| [0003](0003-evidence-and-reuse.md) | Curate bounded evidence packs and preserve per-record provenance |
| [0004](0004-recipes-and-components.md) | Select recipes by intent and evidence and use registered components |
| [0005](0005-validation-and-review.md) | Gate delivery with deterministic validation and track editorial review independently |
| [0006](0006-delivery-and-export.md) | Share a renderer across MCP Apps and site export |
| [0007](0007-evaluation.md) | Evaluate ordinary requests from invocation through learning value |

## First decisions to resolve in implementation

1. Choose the first ChatGPT or Claude account and client configuration for the remote integration spike, then test the other host. Record invocation, rendering and fallback behavior.
2. Assign ownership of the Paris topic pack. Verify candidate dates, coordinate roles and media rights before admitting records. Select the second topic after checking evidence availability.
3. Choose initial storage, renderer and mapping dependencies after testing those contracts. Keep hosting and map choices reversible.
4. Before a public pilot, settle access and retention, quotas, cache refresh, export dependency policy, code and authored-content licences, and measured latency and cost budgets.

## First-build design

The [design notes](../design/README.md) work through the Paris tool exchange, recipe and interaction rules, retained revisions, export, and pilot checks.
