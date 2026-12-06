import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {syncCityRoadGraph,graphNodeRoute} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
{
 const e=createEngine(24),s=e.fresh('native-elevated');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const ground=e.buildNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0});assert.equal(ground.error,null);
 const opts={profile:'elevated'},a={x:8,y:4,z:1},b={x:8,y:12,z:1.5};
 const p=e.buildNativeConnection(s,a,b,opts);assert.equal(p.error,null,p.error);
 assert.equal(s.roadTopology.nativeLinks.length,2);
 assert.ok(p.points.every(v=>Number.isFinite(v.z)));
 const deck=s.roadTopology.nativeLinks.find(v=>v.id===p.id);assert.equal(deck.profile,'elevated');assert.deepEqual(deck.points,p.points);
 const g=syncCityRoadGraph(s,{rebuild:true});assert.ok(graphNodeRoute(g,p.from,p.to));assert.equal(graphNodeRoute(g,ground.from,p.to),null);
 assert.ok(![...roadRuntime(s).ports.values()].some(v=>v.z>0));
 const before=JSON.stringify(s);assert.ok(e.buildNativeConnection(s,{x:5,y:5,z:.2},{x:10,y:5,z:.2},opts).error);assert.equal(JSON.stringify(s),before);
 assert.ok(e.buildNativeConnection(s,{x:5,y:6,z:1},{x:12,y:6,z:1},opts).error);
 const loaded=e.migrate(JSON.parse(before));assert.ok(loaded);syncCityRoadGraph(loaded,{rebuild:true});assert.deepEqual(loaded.roadTopology.nativeLinks.find(v=>v.id===p.id),deck);
 assert.equal(e.removeNativeConnection(loaded,p.id),true);assert.ok(!loaded.roadTopology.nativeLinks.some(v=>v.id===p.id));
}
console.log('Native elevated decks: construction, grade-separated crossing, clearance, no false ground access and persistence passed');
