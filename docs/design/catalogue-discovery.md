# Catalogue discovery for assistants

**Status** · Proposed v0.1 design

An assistant should be able to ask where to find historical photographs, which tool can generate a map, or which component can link a map to a timeline. Use one catalogue with distinct entry kinds for providers and collections, datasets and media, topic packs, tools, components, and recipes. An entry carries a short description and enough structured metadata for an assistant to choose a usable option. Detailed schemas, access instructions and examples are retrieved on demand.

## Search by task and capability

Give entries stable IDs and versions, with capabilities drawn from a small controlled vocabulary. Accept common phrases as search aliases. For example, “map generator,” “make a map,” and “plot these places” can resolve to `map.generate`. Maintain aliases independently of providers so different tools can be compared on the same capability.

| Assistant needs | Discovery tags | What to check |
| --- | --- | --- |
| Find historical photographs | `media.find` | Geography, period, eligible collections, rights and original record |
| Find geometry for a known place | `place.geometry.lookup` | Place identity, geometry role, precision, coverage and source |
| Generate a map from known geometry | `map.generate` | Input formats, geometry types, output format, delivery target and dependencies |
| Select a place on an interactive map | `map.select_place` | Supported component contract, place-ID bindings and text equivalent |
| Compose a history experience | `experience.historical_event` | Required evidence, eligible components and fallback |

Discovery can combine entries. A collection supplies photographs. A dataset supplies geometry. A tool can create a map configuration from those inputs. The package references the source records and the versioned component that renders the result. A map generator's output carries forward the provenance of the coordinates it received.

## Minimum catalogue metadata

| Applies to | Fields that help an assistant choose |
| --- | --- |
| All entries | ID, version, kind, title, concise summary, capabilities, when to use, limitations, provider, review status, and a reference to the full record |
| Sources and data | Topic, language, geographic and temporal coverage, data types, evidence role, provenance and permitted uses where applicable |
| Tools | Input and output contracts, delivery compatibility, availability and access mode, documented invocation reference, external data sent, limits, and a known-good example |
| Components and recipes | Supported versions, required data and capabilities, expected interactions, accessibility equivalent and fallback |

Use capability IDs and contract fields for matching. Use free-text descriptions and aliases to help interpret the request. Track separately whether an entry is reviewed and whether the current host or deployment can access it. A useful directory entry can have an access mode of documented link, host connector or service adapter. Describe availability as unknown when it has not been reported or verified.

## Proposed MCP lookup

Add a read-only `search_catalogue` tool for focused discovery. It accepts a query, optional filters such as kind, capabilities, input and output formats, delivery target, offline support, and geographic or language coverage, plus a bounded result limit and pagination cursor. `prepare_creation` uses the same lookup internally and can return a short list of matches and gaps alongside its plan. `get_resource` retrieves the exact entry version and any contract or example the assistant needs.

Apply explicit constraints before ranking the results. Prefer entries that can be used in the current context and explain why each result matched. When a relevant tool fits the requested capability but is unavailable, return that fact as a gap if it helps the agent choose a fallback. Search reports what can be used and how to find it. Tool invocation uses its documented connector or adapter. Outputs still pass the creation package checks, and interactive maps use registered components.

## Map generator example

The [map generator cards](../../examples/catalogue/map-generators.json) show the discovery fields for two illustrative tools. Full entries for real tools will also need provider, review and invocation details.

For a request to generate a linked map from documented point geometry in an MCP App, the assistant can search using:

```json
{
  "query": "map generator",
  "kind": "tool",
  "capabilities": ["map.generate", "map.select_place"],
  "input_format": "geojson",
  "target": "mcp_app",
  "limit": 5
}
```

With the sample cards, only the linked point-map card matches those functional constraints. Its example status means the assistant can inspect the contract but has no callable result. For a printable offline map, the assistant would instead filter for `svg` and an offline site export. The static card matches. If checked coordinates are missing, the preparation result should offer a place list and report the geometry gap.

Use these cases as initial discovery checks. Matching by alias must resolve the same capability as matching by ID. Explicit constraints must distinguish the two generators. Example or unavailable entries must never be reported as callable. A source lookup should find an eligible geometry provider independently of the generator.
