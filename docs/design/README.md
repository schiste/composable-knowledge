# Composable Knowledge first-build design

These proposals make the v0.1 architecture decisions concrete enough to implement and test. The worked example uses a small candidate evidence set. The production Paris pack still needs a source, geography and asset audit.

| Design | What it settles |
| --- | --- |
| [v0.1 implementation plan](implementation-plan.md) | Cross-host milestones, shared creation rules and release checks |
| [Curated sources and discovery tools](source-catalogue.md) | Provider scope, imports, record review, refresh and external discovery |
| [Catalogue discovery for assistants](catalogue-discovery.md) | Search by capability, compare tools and retrieve compatible inputs and contracts |
| [Worked Paris exchange](paris-worked-exchange.md) | Tool calls, package shape, validation repair, rendering and an audience revision |
| [Selection and interaction rules](selection-and-interaction.md) | Scope and recipe decisions, shared state and expected results |
| [Experience design and quality](experience-quality.md) | Visual and editorial references, the next Apollo pass and shared authoring tools |
| [Map renderer contract](map-renderer.md) | A proposed feature and layer contract for the next map renderer |
| [Delivery and release checks](delivery-and-release.md) | Private revisions, retries, site export and what counts as a successful pilot |

Start the host spike with a fixed result and a minimal app in the first available intended host configuration. Run the fixed-result check in the second host as well. In parallel with the integration work, set up the initial provider registry and audit the candidate pack. Then use the worked exchange for the first composed journey with the data available. The interaction table defines the behavior to exercise with verified map points and media when those are ready.

The [ADR index](../adr/README.md) records the architectural decisions behind these designs.
