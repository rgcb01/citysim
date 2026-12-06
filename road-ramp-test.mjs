import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {syncCityRoadGraph,graphNodeRoute} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
{
 const e=createEngine(24),s=e.fresh('native-ramp');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const street=e.buildNativeConnection(s,{x:2,y:6,z:0},{x:4,y:6,z:0});assert.equal(street.error,null);
 const deck=e.buildNativeConnection(s,{x:14,y:6,z:1},{x:20,y:6,z:1},{profile:'elevated'});assert.equal(deck.error,null);
 const opts={profile:'ramp'},before=JSON.stringify(s);
 assert.ok(e.buildNativeConnection(s,{x:11,y:6,z:0},deck.from,opts).error);
 assert.ok(e.buildNativeConnection(s,street.to,{x:14,y:6,z:1.1},opts).error);
 assert.equal(JSON.stringify(s),before);
 const ramp=e.buildNativeConnection(s,street.to,deck.from,opts);assert.equal(ramp.error,null,ramp.error);
 assert.equal(s.roadTopology.nativeLinks.find(v=>v.id===ramp.id).profile,'ramp');
 const graph=syncCityRoadGraph(s,{rebuild:true});
 assert.ok(graphNodeRoute(graph,street.from,deck.to));
 assert.equal(s.roadTopology.nativeLinks.length,3);
 assert.ok(![...roadRuntime(s).ports.values()].some(v=>v.z>0));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);
 assert.ok(graphNodeRoute(syncCityRoadGraph(loaded,{rebuild:true}),street.from,deck.to));
 assert.deepEqual(loaded.roadTopology.nativeLinks.find(v=>v.id===ramp.id).points,ramp.points);
 assert.ok(e.removeNativeConnection(loaded,ramp.id));assert.equal(graphNodeRoute(syncCityRoadGraph(loaded,{rebuild:true}),street.from,deck.to),null);
}
console.log('Native ramps: ground-to-deck connectivity, rejected steep/free-ended approaches, persistence and removal passed');
