# Worked exchange for the January 1910 Paris flood

**Status** · Proposed v0.1 design

This is an illustrative exchange, with locally scoped example IDs, rather than a wire schema. The linked records support the historical examples. Coordinates, image delivery and export reuse need the pack audit. Accordingly, the successful draft below uses a place list and a link to the photograph's catalogue record. The [interaction rules](selection-and-interaction.md) also specify what happens when checked map and media inputs are available.

## 1. Interpret the ordinary question and prepare

User · “I want to know more about the Paris flood of the early twentieth century.”

The host passes the question, English as the conversation language, and the delivery capability reported by this host configuration. It supplies no output preference. `prepare_creation` returns the January 1910 scope with an assumption to surface, the `historical-event@0.1` recipe, and a plan to use dates, documented places, a photograph reference and sourced narrative. It returns an evidence gap for coordinates and embeddable images. The host can begin its answer with “I’m taking this to mean the January 1910 flood of the Seine in Paris.”

The example assumes observed MCP App support so that a linked timeline and place list are feasible. The same records support a sourced text answer if interactive capabilities are unavailable or unknown. [Preparation rules](selection-and-interaction.md#preparation-decisions)

The following arguments and result fields show what crosses the tool boundary. Step 3 contains the full draft input for the successful path.

| Call and arguments | Result fields used by the host |
| --- | --- |
| `prepare_creation` with `goal`, `language: "en"` and `capabilities: { "mcp_app": "observed" }` | `status: "ready"`, plan ID, assumed January scope, recipe and component versions, the pinned core reference, and evidence gaps |
| `get_resource` with `uri: "knowledge://paris1910/core/v1"` | Normalized records, source locators, version, rights and review metadata |
| `validate_creation` with `draft` and `target: "mcp_app"` | Canonical package digest, target assessment coverage and issues with severity, path and repair |
| `render_creation` with `draft`, `target: "mcp_app"` and `idempotency_key: "example-paris-first"` | Package ID, revision, delivery status, structured app data and sourced fallback |

## 2. Retrieve bounded, versioned data

`get_resource` reads `knowledge://paris1910/core/v1` using the preparation result's reference. An explicit `v1` identifies an immutable example catalogue snapshot. The following tables summarize its record types and links. Source locators identify passages within the linked records, while the pack version identifies the normalized data the assistant used.

| Source ID | Canonical record | What the pack uses |
| --- | --- | --- |
| `archives` | [Archives de Paris chronology](https://archives.paris.fr/_depot_ad75/_depot_arko/articles/643/crue-1910_doc.pdf#page=1) | Cite dated entries on page 1. Link to the document. |
| `drieat` | [DRIEAT account of the conditions of the flood](https://www.drieat.ile-de-france.developpement-durable.gouv.fr/conditions-de-declenchement-de-la-crue-de-1910-a227.html) | Cite the paragraph describing the peak at the Austerlitz gauge. |
| `bnf-rol-8160` | [BnF catalogue, Agence Rol photograph](https://catalogue.bnf.fr/ark:/12148/cb40479361t) | Use the title for depicted date and place. Link to the catalogue with Agence Rol and BnF credit. |
| `november-record` | [Commons Port de la Gare record](https://commons.wikimedia.org/w/index.php?title=File:Paris_1910_Inondation_port_de_la_Gare.jpg&oldid=1276373105) | Use the date field in the rejection fixture. Keep it outside the January result. |

| Claim ID | Statement | Source locator |
| --- | --- | --- |
| `navigation-stopped` | Navigation on the Seine stopped in Paris on 20 January. | `archives`, page 1, 20 January entry |
| `station-flooded` | Saint-Lazare station flooded on 26 January, interrupting suburban train services. | `archives`, page 1, 26 January entry |
| `gauge-peak` | The river gauge at Pont d’Austerlitz read 8.62 m at the flood peak on 28 January. The measurement record carries `quantity: river_gauge_stage`, `value: 8.62` and `unit: m`. | `archives`, page 1, 28 January entry and `drieat`, paragraph on the peak |

| Record ID | Type | Date or role | Links |
| --- | --- | --- | --- |
| `navigation` | Event | 20 January, day precision | `navigation-stopped`. Citywide scope described in text. |
| `station` | Event | 26 January, day precision | `saint-lazare`, `station-flooded` |
| `peak` | Event | 28 January, day precision | `austerlitz`, `gauge-peak` |
| `saint-lazare` | Place | Event site | `archives`. No coordinate in this example. |
| `austerlitz` | Place | Measurement site | `archives`, `drieat`. No coordinate in this example. |
| `grands-augustins` | Place | Depicted place | `bnf-rol-8160`. No coordinate in this example. |
| `quai-photo` | Media | 28 January, day precision | Depicts `grands-augustins`. Source `bnf-rol-8160`. No direct event link. |
| `november-photo` | Media, rejection fixture | 21 November, day precision | `november-record`. Available only through the rejection fixture. |

The full catalogue contract should also carry retrieval, version, rights, reuse and assessment fields. The example uses catalogue links and includes no borrowed asset bytes. The rights audit determines whether an embedded preview or bundled image can replace the link.

## 3. Compose and validate

The host submits an authored draft. Its prose points to pinned claims. The component configuration uses IDs and structured data, including the gauge quantity, rather than supplying a free-text measurement label. This is the repaired draft, after the example errors below have been resolved.

```json
{
  "schema_version": "0.1",
  "intent": {
    "goal": "I want to know more about the Paris flood of the early twentieth century.",
    "scope": {
      "topic_id": "paris1910",
      "from": "1910-01-01",
      "through": "1910-01-31",
      "resolution": "assumed_from_request"
    },
    "audience": "general",
    "language": "en"
  },
  "recipe": { "id": "historical-event", "version": "0.1" },
  "resources": [
    { "id": "core", "uri": "knowledge://paris1910/core/v1", "version": "v1" }
  ],
  "selection": {
    "event_ids": ["navigation", "station", "peak"],
    "place_ids": ["saint-lazare", "austerlitz", "grands-augustins"],
    "media_ids": ["quai-photo"]
  },
  "narrative": [
    {
      "id": "river-traffic",
      "kind": "factual",
      "text": "Navigation on the Seine stopped in Paris on 20 January.",
      "claim_ids": ["navigation-stopped"]
    },
    {
      "id": "rail-traffic",
      "kind": "factual",
      "text": "On 26 January, flooding at Saint-Lazare station interrupted suburban trains.",
      "claim_ids": ["station-flooded"]
    },
    {
      "id": "peak-explanation",
      "kind": "factual",
      "text": "On 28 January the Seine reached a reading of 8.62 m on the river gauge at Pont d’Austerlitz. The reading measures the river level at that gauge.",
      "claim_ids": ["gauge-peak"]
    }
  ],
  "components": [
    { "id": "timeline", "type": "timeline@0.1", "data": "selection.event_ids" },
    { "id": "places", "type": "place-list@0.1", "data": "selection.place_ids" },
    { "id": "media", "type": "media@0.1", "data": "selection.media_ids", "mode": "catalogue_link" },
    { "id": "explanation", "type": "explanation@0.1", "data": "narrative" },
    { "id": "sources", "type": "source-inspector@0.1", "data": "core" }
  ],
  "interaction": {
    "profile": "historical-event-selection@0.1",
    "initial_state": { "date_range": null, "event_id": null, "place_id": null }
  }
}
```

Record IDs in this example resolve in the `core` pack. The source inspector resolves the sources reachable from the selected records and cited claims. The named interaction profile declares the event bindings defined in the [interaction rules](selection-and-interaction.md#linked-selection). The package schema should validate IDs, required fields and supported versions before any records reach the renderer.

| Example draft problem | Issue and severity | Repair |
| --- | --- | --- |
| A sandbox test extends `core` with the November rejection fixture and adds `november-photo` as the second selected media item. | `DATE_SCOPE_MISMATCH`, blocking, `/selection/media_ids/1` | Remove the photograph. Its depicted date falls outside January. The ordinary catalogue rejects an unresolved ID before checking its date. |
| A draft binds a map to the places in this example. | `MAP_GEOMETRY_UNAVAILABLE`, blocking for the map configuration, `/components/1/data` | Use the place-list component with the same records. |
| A draft sets a structured measurement display role to street depth for `gauge-peak`. | `MEASUREMENT_ROLE_MISMATCH`, blocking at the supplied display-role field | Remove the override. Use the gauge-stage role from the pinned claim record. |
| Prose says “the streets were under 8.62 m of water” and cites `gauge-peak`. | Source-support review fails for `/narrative/2/text`. The reference integrity check alone passes. | Correct the prose and review the revised block. |
| A substantive factual paragraph lacks a claim reference. | `MISSING_CLAIM_REFERENCE`, blocking at that block's `claim_ids` | Link a supporting claim or remove the assertion. |

The author declares factual narrative blocks and controls their claim references. The validator checks those declarations mechanically. A prose review also checks for substantive assertions hidden in unreferenced guidance or unsupported by the listed claims. Keep the two assessments visible in the validation result.

## 4. Render and explore

The host revalidates the repaired draft for `mcp_app`, then calls `render_creation` with that draft, target and an idempotency key. The service revalidates the exact input or resolves an exact matching validation result. It returns a retained package reference such as `package-paris` revision `1`, the target result, assessment summary, and sourced text with readable event, place and media equivalents. The viewer starts at the overview.

The date filter for 28 January shows the gauge event, the two documented places associated with records from that day and the BnF photo reference. Selecting the gauge event instead shows its measurement site and leaves the photo out of that event's results. The source inspector opens the record behind either item. [Expected interaction results](selection-and-interaction.md#expected-results)

A text fallback can present the same evidence in chronological order.

- **20 January.** Navigation on the Seine stopped in Paris. [Archives de Paris, 20 January entry](https://archives.paris.fr/_depot_ad75/_depot_arko/articles/643/crue-1910_doc.pdf#page=1)
- **26 January.** Saint-Lazare station flooded and suburban trains were interrupted. [Archives de Paris, 26 January entry](https://archives.paris.fr/_depot_ad75/_depot_arko/articles/643/crue-1910_doc.pdf#page=1)
- **28 January.** The Seine reached a reading of 8.62 m on the river gauge at Pont d’Austerlitz. A separate photograph from the same day depicts Quai des Grands-Augustins. [Archives de Paris, 28 January entry](https://archives.paris.fr/_depot_ad75/_depot_arko/articles/643/crue-1910_doc.pdf#page=1) · [DRIEAT, flood peak](https://www.drieat.ile-de-france.developpement-durable.gouv.fr/conditions-de-declenchement-de-la-crue-de-1910-a227.html) · [Agence Rol photograph, BnF](https://catalogue.bnf.fr/ark:/12148/cb40479361t)

## 5. Revise for a nine-year-old

User · “Make this suitable for my nine-year-old.”

The host reads the committed revision through `get_resource` with `package_id: "package-paris"` and `revision: 1`. The service authorizes that read. The host updates the audience, guidance and narrative. One possible replacement for `peak-explanation` is “On 28 January, the river gauge at Pont d’Austerlitz showed 8.62 metres. That number tells us how high the river was at that measuring spot.”

The host keeps `gauge-peak` and the other unchanged evidence references. The service records the revision as a simplification derived from revision 1. Reworded blocks receive a fresh assessment status. Any previous assessment still applies to revision 1. The host sends the checked draft with `package_id: "package-paris"`, `base_revision: 1` and a new idempotency key. It receives revision 2 if the base is current. The result can now be explored or exported with the same source links. [Retained revision behavior](delivery-and-release.md#retained-revisions)
