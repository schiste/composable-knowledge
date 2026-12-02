# Compose an interactive map

Start with the geographic question. Choose a point map for documented places, a route for movement with a supported order, or a thematic layer for comparable measurements. Use a place list when location evidence is too sparse.

1. Retrieve the pinned pack. Separate basemap context from evidence layers. Record each layer’s source, version, rights, coordinate reference system, precision and time coverage. Pick the extent from the full learning task and keep it stable during filtering.
2. Search the catalogue using `map.generate` with the actual input format and delivery target. The registered `point-map` component uses a creation package. The GeoJSON generator cards are illustrative examples. A tool with a separately configured interface may be used according to its contract.
3. Give the map a visual hierarchy. Make water, boundaries and terrain quiet enough for the subject layer to stand out. Use labels for important features, with attribution and an explanation of what symbols mean. Keep the same symbols in the map and accompanying list. Check the narrowest host viewport.
4. Bind map selection to place IDs and timeline selection to event IDs. Focus the relevant explanation and evidence. Keep the extent fixed while filtering and expose selection and reset through keyboard controls and a readable list.
5. Animate only a change the reader can interpret. For a route replay, make the moving marker and completed trail show progress. Keep observed checkpoints distinct from interpolation. For dated records, animate the transition in visibility and label the time coverage. An extent animation requires separately checked geometry for the intervals it depicts. Offer pause, direct seeking, a clear completed state and an equivalent for reduced motion.
6. Validate the package and test the interaction at overview, selection, empty state and reset. Verify visible focus and source links. For offline export, bundle only permitted assets and retain the same attribution and explanation.

## Renderer contract to implement next

A portable map specification should declare a basemap, layer sources, feature IDs, extent, presentation roles and allowed interactions. Use bounded GeoJSON for evidence geometry and preserve explicit source links and uncertainty on every feature. Keep data normalization and validation in Rust. Let registered browser renderers handle projection, labels and interaction. Start with SVG for bounded offline point and route maps. Add a tiled renderer when a tested experience needs a larger geographic area or multiple zoom levels. Keep both renderers on the same feature and selection contract.

Use the Paris flood as the first fixture. Date selection should update documented events and places against the same basemap. Its modern geography is orientation. A gauge reading belongs to the gauge, and a photograph with an unknown viewpoint belongs in the source list and associated scene. A future extent layer needs its own validated geometry and temporal coverage.

## City and boundary sources

Use `search_places` to resolve major cities before choosing a frame. Pass a country code when names may be ambiguous. Its GeoJSON includes modern reference points from the pinned Natural Earth index. For a modern orientation marker, append the returned `properties.orientation_ref` verbatim to `draft.orientation_places` before validation. Keep the event’s `place_ids` bound to independently documented historical places. Inspect both roles in the export and its readable equivalent. GeoNames is a catalogue lead for smaller settlements.

Use [Map Generator](https://github.com/schiste/map-generator/blob/main/docs/api.md) for a country or subdivision basemap through a configured external interface. Its Rust engine already supports deterministic projection, thematic region IDs and labelled SVG. Retrieve map metadata alongside the asset to keep credit, licence and source release. Maphue demonstrates joining by stable codes and checking boundary-year mismatches. Reuse those contracts in a future thematic map renderer. Keep detailed city street and water layers independent of administrative boundary generation.
