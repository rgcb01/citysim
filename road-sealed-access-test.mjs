import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {syncCityRoadGraph} from './road-graph.mjs';
// Flat lowland sits at the water table, so a tunnel access cut there is
// below the water level: it becomes a sealed, drained concrete trough.
const e=createEngine(128),s=e.fresh('sealed-access');
for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
s.money=1e7;initializeWorldTerrain(s);
assert.equal(s.worldTerrain.waterLevel,0);
const tunnel=e.buildNativeConnection(s,{x:40,y:30,z:-1},{x:50,y:30,z:-1},{profile:'tunnel'});assert.equal(tunnel.error,null,tunnel.error);
const before=s.money,access=e.buildNativeConnection(s,{x:30,y:30,z:0},tunnel.from,{profile:'tunnel-approach'});
assert.equal(access.error,null,access.error);assert.equal(access.sealed,true);
const link=s.roadTopology.nativeLinks.find(l=>l.profile==='tunnel-access');assert.equal(link.sealed,true);
// The trough is dry: samples inside it are below the water level but not
// submerged, and no water polygon is drawn over it.
const surface=createWorldSurface(s),inside=surface.sample(36,30);
assert.ok(inside.z<-.3&&!inside.submerged&&inside.waterDepth===0&&inside.sealed);
const cell=surface.cellTriangles(36,30);assert.equal(cell.water.length,0);assert.ok(cell.walls.length===0||cell.walls.every(w=>w.sealed));
assert.ok([29,30,31].some(y=>Array.from({length:12},(_,i)=>surface.cellTriangles(29+i,y)).some(c=>c.walls.some(w=>w.sealed))),'concrete trough walls');
// The drainage costs extra over a dry access of the same length.
assert.ok(before-s.money>access.cost-1&&access.cost>1500,'sealed trough cost '+access.cost);
// Persistence keeps the sealed flag.
const loaded=JSON.parse(JSON.stringify(s));loaded.roadTopology={...loaded.roadTopology};syncCityRoadGraph(loaded,{enable:true});
assert.equal(loaded.roadTopology.nativeLinks.find(l=>l.profile==='tunnel-access')?.sealed,true);
// A street continues from the surface end of the access.
assert.equal(e.buildNativeConnection(s,{x:24,y:30,z:0},link.from,{section:'street'}).error,null);
console.log('Tunnel access below the water table: sealed, drained trough');
// A side street at the trough lip gets a clear explanation.
assert.match(e.buildNativeConnection(s,link.from,{x:30,y:35,z:0},{section:'street'}).error,/tunnel access trough/);
console.log('Side streets at the trough lip explain the conflict');
