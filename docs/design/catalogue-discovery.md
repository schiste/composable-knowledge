# Catalogue discovery for assistants

**Status** · v0.1 discovery contract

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

## MCP lookup

The read-only `search_catalogue` tool filters by kind, capability, input and output formats, delivery target and offline support. It also accepts a bounded result limit and pagination cursor. Use `get_resource` to retrieve a matching entry or linked example. Preparation returns relevant guides and the pinned example for a selected topic.

Explicit constraints apply before ranking. Access status indicates whether the entry describes a service capability, an illustrative example or a candidate external tool. Use a configured tool through its documented interface. Validate external results before incorporating them into a creation.

## Map generator example

The [map generator cards](../../examples/catalogue/map-generators.json) show the discovery fields for two illustrative tools. The cards include synthetic input and output sketches, coordinate order, attribution, dependencies and repair guidance. The service’s registered point map uses a checked creation package and is discoverable with capability `map.generate` and input format `creation_package`.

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
