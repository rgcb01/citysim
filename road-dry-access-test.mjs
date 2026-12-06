import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {roadAccessCuts} from './road-tunnel-geometry.mjs';
import {syncCityRoadGraph,graphNodeRoute} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('dry-access');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=6;}
 s.money=100000;initializeWorldTerrain(s);
 const street=e.buildNativeConnection(s,{x:2,y:8,z:2},{x:4,y:8,z:2});assert.equal(street.error,null);
 const tunnel=e.buildNativeConnection(s,{x:14,y:8,z:1},{x:20,y:8,z:1},{profile:'tunnel'});assert.equal(tunnel.error,null,tunnel.error);
 const before=JSON.stringify(s),opts={profile:'tunnel-approach'};
 const p=e.planNativeConnection(s,street.to,tunnel.from,opts);assert.equal(p.error,null,p.error);assert.equal(p.previewOnly,false);
 assert.equal(JSON.stringify(s),before);
 const access=e.buildNativeConnection(s,street.to,tunnel.from,opts);assert.equal(access.error,null,access.error);
 assert.equal(s.roadTopology.nativeLinks.find(v=>v.id===access.id).profile,'tunnel-access');
 assert.equal(roadAccessCuts(s).length,1);
 assert.ok(Math.abs(createWorldSurface(s).sample(9,8).z-1.5)<1e-8);
 assert.ok(graphNodeRoute(syncCityRoadGraph(s,{rebuild:true}),street.from,tunnel.to));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);
 assert.ok(graphNodeRoute(syncCityRoadGraph(loaded,{rebuild:true}),street.from,tunnel.to));
 assert.equal(roadAccessCuts(loaded).length,1);
 assert.ok(e.removeNativeConnection(loaded,tunnel.id));
 assert.equal(roadAccessCuts(loaded).length,0);assert.equal(createWorldSurface(loaded).sample(9,8).z,2);
}
console.log('Dry tunnel access: construction, inclined floor, graph connectivity, reload and cascading removal passed');
