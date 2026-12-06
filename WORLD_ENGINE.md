# World engine — foundation W0

The world is the common substrate, not the road network and not the zoning system.

## Coordinate contract

- Continuous horizontal world coordinates x/y; z uses the native road graph's existing elevation scale (legacy elevation divided by three).
- Existing units remain unchanged during migration. Rendering pixels and simulation tile coordinates are adapters, not physical geometry.
- Chunks (initially 8 × 8 world units) are spatial indexing and mesh paging boundaries only. Curves and polygon footprints may cross any number of chunks and use arbitrary angles.
- Terrain is a shared piecewise-planar heightfield. The world surface module currently derives a vertex lattice from the existing tile save; point height, slope, normal and mesh queries use the same triangles. It is not yet authoritative or editable.
- Buildings, lots, roads and future utility corridors are separate spatial entities. Exact geometry is tested after chunk broad-phase candidate selection. Optional z bounds support future vertical filtering; existing construction remains conservative in plan view until its 3D collision rules are migrated.

## Migration order

W0: common coordinate and bounds functions, reusable chunk index, continuous terrain query and mesh adapter, regression coverage. Use the index in the actual native construction collision path.

W1: persistent terrain vertices and material/water fields; terrain snapshot versioning and save migration; one authoritative surface. Preserve historical saves through explicit migration.

W2: replace stepped terrain rendering, screen-to-ground picking and terrain editing with mesh-consistent operations. Add continuous slope and footprint/terrain intersection queries, terrain deformation and chunk invalidation.

W3: use shared 3D world occupancy for structures, road ribbons, foundation volumes and utilities; explicitly define ground contact, vertical clearance, excavations and overlapping projected footprints. No parallel construction grids.

W4: native road cross-sections, vertical profiles, ramps, bridges, tunnels, junctions. Construction remains a client of the world, not its storage format.

W5: buildings, parcels and urban infrastructure consume the same world APIs. Resume zoning and block work once the foundation is reliable.

Existing simulation tiles and old road geometry stay readable during migration. Do not remove their compatibility adapters before terrain, roads, buildings and saves have an equivalent native representation. Do not claim a terrain-rendering migration based solely on the W0 sampling adapter.
