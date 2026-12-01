# ADR 0006 · Shared MCP Apps runtime and site export

**Status** · Proposed

## Context

Host configurations support different delivery surfaces. A creation should keep its evidence and attribution when rendered in a conversation or exported as a site.

## Decision

Render through a shared runtime consuming the validated package and registered components. Register the HTML UI resource under a `ui://` URI and link it from the render tool's `_meta.ui.resourceUri`. Use small host adapters for observed capabilities and declared permissions. Escape source and generated text, validate component configuration and restrict external resource access to declared origins. Keep nested external iframes out of the first demonstration.

Provide readable sourced text and data equivalents in the tool results. The site exporter uses the same package and component contracts and preserves source links, per-asset notices and accessible behavior. Declare external dependencies and verify exported behavior in a browser. Public deployment and host-native artifact generation are separate delivery decisions.

## Consequences

One package can support multiple views. Host behavior must be verified in actual accounts and clients. Export portability depends on the assets and runtime dependencies included in the bundle. Leave map runtime, basemap and offline asset policy open until the spike tests feasibility and rights.
