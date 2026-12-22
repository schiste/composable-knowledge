# Map renderer contract

This contract is a proposal for the next map renderer. The current service draws points and schematic links.

A portable map specification should declare a basemap, layer sources, feature IDs, extent, presentation roles and allowed interactions. Use bounded GeoJSON for evidence geometry and preserve explicit source links and uncertainty on every feature. Keep data normalization and validation in Rust. Let registered browser renderers handle projection, labels and interaction. Start with SVG for bounded offline point and route maps. Add a tiled renderer when a tested experience needs a larger geographic area or multiple zoom levels. Keep both renderers on the same feature and selection contract.

Use the Paris flood as the first fixture. Date selection should update documented events and places against the same basemap. Its modern geography is orientation. A gauge reading belongs to the gauge, and a photograph with an unknown viewpoint belongs in the source list and associated scene. A future extent layer needs its own validated geometry and temporal coverage.
