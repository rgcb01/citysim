# F3 — Continuous road network (experimental foundation)

The existing parcel-based simulator remains authoritative. The new `road-graph.mjs` module is deliberately independent of rendering and placement, and is not yet used for production construction or saving.

- Nodes have stable IDs and continuous x/y/z coordinates, independent of the tile grid. Crossing edges do not connect unless they share a node ID.
- Edges carry width, road type, direction and cubic Bézier control points. Straight edges use collinear controls.
- `splitEdge(id,t)` inserts a junction while preserving the exact cubic shape and directional properties through de Casteljau subdivision.
- `nearest(position, options)` provides a numerical 3D nearest-edge approximation with optional distance and height thresholds. Finite-radius queries use an eight-unit horizontal chunk index, conservative cubic control bounds, and height-aware subdivision. Large or unbounded queries fall back to a scan; projection is numerical and bounded, not an exact algebraic solution.
- The graph supports versioned JSON snapshots and a read-only legacy adapter that preserves legal directed adjacency. Legacy width and vertical scale are approximate; lane-specific routing, intersection geometry and roundabout shape are not migrated.
- Existing saves are neither overwritten nor converted automatically.

## Next integration sequence

1. Implemented: chunk/bounding-box spatial index and bounded height-aware projection, with tests for curves and stacked levels.
2. Prototype a graph drawing and junction-splitting sandbox in the laboratory.
3. Add clearance and occupancy reservations from road ribbons, retaining terrain/building checks.
4. Render the graph independently and map traffic paths to edge IDs.
5. Adopt versioned save migration only after compatibility and visual regression checks.

Run `node road-graph-test.mjs` for focused tests; the existing `node test.mjs` suite imports them.

F3.2 uses a synthetic 4096-edge regression to verify local candidate pruning, not a frame-time benchmark. The graph remains experimental and no game save or renderer changes are made.

## F3.3 interactive laboratory
Open `graph-lab.html` (from the same static server as CitySim). It is an independent top-down sandbox with a deterministic two-level fixture, straight and quadratic curves, continuous coordinates, width, one-way metadata, height selection, endpoint snapping and undo/reset. The endpoint transaction clones the graph and splits the targeted segments, preserving shape. No normal save access. A crossing without a shared endpoint remains disconnected, even at the same height; automatic intersection generation, clearance, routing visualization, ramps and production rendering are pending. The grid is only a visual guide. CI runs model tests and a real-browser regression. Pages publishes the laboratory files.

## F3.4 conservative physical clearance
The experimental laboratory now validates the new swept road footprint before committing. Adaptive Bézier subdivision bounds the horizontal approximation error and vertical control-hull intervals. Width includes a shoulder allowance of .08 world units per side; independent roads require .65 units vertical clearance, and obstacle boxes require .12 vertical space. Connected endpoint approaches have a bounded local junction exemption, not a full junction mesher. Overlap without shared endpoints is rejected rather than auto-connected. Two sample building footprints are drawn; valid previews are yellow, conflicts red with an explanatory label. Failed transactions preserve the original graph. This is conservative and may reject some valid sloped/tight designs; self-intersections, terrain-specific clearance, real building placement, microcell rasterization, automatic crossings and performance optimization remain pending. No changes to ordinary city saves or construction.

## Structures and stress fixture (F3.5 initial)
The graph sandbox adds a selectable deterministic structure scenario with X/T/Y nodes and independent elevated and underground corridors, each with two ramps. The new ramp tool uses start/end heights; bridge/tunnel tools create three connected straight edges from two ground endpoints with a maximum 25% slope and a level center. Transactions are isolated and use the clearance module. Elevation colors, ramp markings and labels distinguish structures in the top-down view. The slope and clearance are game-design values, not engineering standards. No automatic interior-crossing junctions yet; the fixture's junctions are explicit shared graph nodes. Production geometry and terrain integration are still pending.

## Unification P0.1 (0.13.40)
The public graph-lab URL redirects to the real CitySim canvas with the playable structures fixture. That fixture calls the same production buildArea API as normal gameplay; camera, traffic, construction, rendering, costs and save isolation are shared. Graph diagnostics are available in both normal and lab sessions, generated read-only from legacy state on refresh. The experimental graph is NOT yet the authoritative road network: this is an explicit transitional projection, not full migration. Standalone sandbox model remains covered by unit tests, not a separate public editor. Next: shared authoritative graph transactions and graph-aware rendering/routing, then retire parcel road topology.

## P0.2 shared runtime vehicle graph (0.13.41)
Normal play and the integrated laboratory enable the same per-city runtime graph. Vehicle transition queries (including fastestRoadTree and commuter route legality) use graph-derived directed adjacency; deterministic legacy neighbor ordering is retained for route ties. Graphs are refreshed by production mutations and citizen synchronization and are not written into saves. Legacy parcel placement remains authoritative for geometry, physical neighbors, services, and simple parcel routing; this is a transitional bridge, not free graph construction or full traffic migration. The diagnostic uses exactly the same graph instance as directed routing. Unenabled headless legacy states retain their prior behavior. New regression tests cover rebuild, demolition, rejected construction, direction, and reload.

## P0.3 continuous alignment construction (0.13.42)
The shared production Free Curve tool now creates a cubic graph alignment before projecting its reservation onto the current parcel grid. Exact Bézier subcurves are stored as optional roadGeometry records keyed by compatible road endpoints. The runtime graph restores those controls; the same plan is used for preview and construction in normal play and Road Lab. Old saves still load without records. Records are validated against current positions, types and physical links and pruned when invalidated or demolished. Only matching flat non-highway free-curve pieces persist; the compatibility planner still rejects repeated parcels, and other road tools retain the old geometry. The production asphalt renderer, car animation, physical adjacency, terrain clearance and multiple nodes per parcel are not yet graph-native. This is a first shared construction migration, not a full replacement.

## P0.4 production ribbon rendering (0.13.43)
The existing isometric drawRoad pipeline now samples persistent cubic graph controls for ordinary free-curve arms. Asphalt, curbs, sidewalks, lane stripes, material grain and road picking use the curved ribbon instead of straight chords. Both halves meet at the shared midpoint with interpolated widths. Junction caps use the true tangent and circular corner shortcuts are disabled on native curves. Existing roundabout, access, slope and legacy render paths are retained. Unit tests validate reversed half-edge seams and the browser regression captures a real built curve. Remaining: graph-native junction meshing, geometric clearance and occupancy, vehicle interpolation on the same curve, independent multiple nodes per parcel and graph-authoritative placement. No alternate lab renderer is introduced.

## P0.5 graph vehicle motion (0.13.44)
Directed persistent free-curve edges now cache a 32-interval centerline arc-length lookup in the common runtime graph. Travel time uses the sampled curve length, and both car positioning and queue spacing use arc-length fractions with the true cubic tangent and existing lane offsets. Ordinary curved streets receive per-edge travel durations; the congestion forecast retains those timings. The game and integrated lab share this implementation. Arc length and spacing are numerical approximations along the centerline, not exact lane-level physics. Roundabout, access and legacy straight motion remain on their existing paths. Full native graph topology and clearance remain pending.

## P0.6 production curved occupancy (0.13.45)
The same adaptive conservative curve subdivision used by the clearance experiment now rasterizes native free-curve ribbons into the real city's 4x4 microcell masks. Full rendered asphalt half-width plus curb/sidewalk allowance is included; legacy straight masks are unchanged. The preview commits candidate geometry to a cloned state before checking existing buildings and water, so validation and committed occupancy agree. Building placement and zoning consult the same masks. This is a conservative raster approximation and still uses one road node per parcel. Road-to-road geometric conflicts, continuous intersections, grade clearance for the production graph, and arbitrary multiple roads per parcel remain pending.
