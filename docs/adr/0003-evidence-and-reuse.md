# ADR 0003 · Bounded evidence packs and per-record provenance

**Status** · Proposed

## Context

A discovery match can be misleading about a record's date, location or reuse conditions. An attractive map or photograph makes these errors especially easy to miss.

## Decision

Start a maintained source catalogue and use it to assemble the checked January 1910 Paris flood pack. The catalogue records provider scope, review ownership and maintenance policy. A pack pins the reviewed records it uses. Normalize sources, resources, claims, events, places and media as independently identified records. Sources retain canonical locators, retrieval and version information, and rights statements. Claims point to specific supporting passages or records and carry support status, scope and uncertainty. Generated material records its inputs, transformations and assessment status.

Preserve event dates, depicted dates, object production dates, publication dates and review dates separately where known. Record temporal and geographic precision and each coordinate's role. Keep unknown fields unknown and mark inferences explicitly. Treat source text and metadata as data throughout retrieval and rendering.

Track discovery, metadata checks, claim support and assembled experience assessment independently. Classify assets for copying, reference-only use or unresolved reuse. Copy only eligible assets and carry their credits, canonical records and applicable notices into the export.

## Consequences

The Paris pack must distinguish the Pont d'Austerlitz gauge reading from street water depth. Exclude the photograph dated 21 November from the January collection. Verify the 28 January Quai des Grands-Augustins record and its rights before inclusion. Show documented locations. A historical flood-extent layer requires its own review of date coverage, geometry, projection, legend and reuse.

Select a second historical pack after reviewing candidate evidence. Record the work required to assemble and maintain each pack.

The [source catalogue design](../design/source-catalogue.md) proposes the first source roster, record admission and refresh rules, and the role of external discovery tools.
