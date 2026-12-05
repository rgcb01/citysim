# F3 — Continuous road network (experimental foundation)

The existing parcel-based simulator remains authoritative. The new `road-graph.mjs` module is deliberately independent of rendering and placement, and is not yet used for production construction or saving.

- Nodes have stable IDs and continuous x/y/z coordinates, independent of the tile grid. Crossing edges do not connect unless they share a node ID.
- Edges carry width, road type, direction and cubic Bézier control points. Straight edges use collinear controls.
- `splitEdge(id,t)` inserts a junction while preserving the exact cubic shape and directional properties through de Casteljau subdivision.
- `nearest(position, options)` provides a numerical 3D nearest-edge approximation with optional distance and height thresholds. It scans all edges; a spatial index and robust global projection are subsequent tasks.
- The graph supports versioned JSON snapshots and a read-only legacy adapter that preserves legal directed adjacency. Legacy width and vertical scale are approximate; lane-specific routing, intersection geometry and roundabout shape are not migrated.
- Existing saves are neither overwritten nor converted automatically.

## Next integration sequence

1. Add a chunk/bounding-box spatial index and robust projection, with tests for curves and stacked levels.
2. Prototype a graph drawing and junction-splitting sandbox in the laboratory.
3. Add clearance and occupancy reservations from road ribbons, retaining terrain/building checks.
4. Render the graph independently and map traffic paths to edge IDs.
5. Adopt versioned save migration only after compatibility and visual regression checks.

Run `node road-graph-test.mjs` for focused tests; the existing `node test.mjs` suite imports them.
