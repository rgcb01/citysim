import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {roadAccessCuts} from './road-tunnel-geometry.mjs';
import {syncCityRoadGraph,graphNodeRoute} from './road-graph.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
{
 const e=createEngine(24),s=e.fresh('dry-portal');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=6;}
 s.money=100000;initializeWorldTerrain(s);
 const street=e.buildNativeConnection(s,{x:2,y:8,z:2},{x:4,y:8,z:2});assert.equal(street.error,null);
 const tunnel=e.buildNativeConnection(s,{x:14,y:8,z:1},{x:20,y:8,z:1},{profile:'tunnel'});assert.equal(tunnel.error,null,tunnel.error);
 const opts={profile:'tunnel-access'},before=JSON.stringify(s),oldMoney=s.money,revision=s.worldTerrain.revision;
 const p=e.planNativeConnection(s,street.to,tunnel.from,opts);assert.equal(p.error,null,p.error);assert.equal(JSON.stringify(s),before);
 const built=e.buildNativeConnection(s,street.to,tunnel.from,opts);assert.equal(built.error,null,built.error);assert.equal(s.money,oldMoney-built.cost);assert.equal(s.worldTerrain.revision,revision+1);
 const cuts=roadAccessCuts(s);assert.equal(cuts.length,1);
 assert.ok(Math.abs(createWorldSurface(s).sample(9,8).z-1.35)<1e-8);
 assert.equal(createWorldSurface(s).sample(9,9).z,2);
 assert.ok(graphNodeRoute(syncCityRoadGraph(s,{rebuild:true}),street.from,tunnel.to));
 assert.ok(nativeWorldVolumes(s).queryPrism({polygon:cuts[0].polygon,zMin:1,zMax:2,kinds:['open-cut']}).length);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);syncCityRoadGraph(loaded,{rebuild:true});assert.deepEqual(roadAccessCuts(loaded),cuts);
 assert.ok(e.removeNativeConnection(loaded,tunnel.id));assert.equal(roadAccessCuts(loaded).length,0);assert.equal(createWorldSurface(loaded).sample(9,8).z,2);
}
console.log('Dry portals: atomic road and terrain cut, graph route, persistence and restoration passed');
