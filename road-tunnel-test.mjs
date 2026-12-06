import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {tunnelVolume} from './road-tunnel-geometry.mjs';
import {syncCityRoadGraph,graphNodeRoute} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
import {applyWorldBrush} from './world-terrain-edit.mjs';
{
 const e=createEngine(24),s=e.fresh('native-tunnel');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const surface=e.buildNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0});assert.equal(surface.error,null);
 const a={x:8,y:4,z:-1.5},b={x:8,y:12,z:-1.5},options={profile:'tunnel'},before=JSON.stringify(s),terrain=JSON.stringify(s.worldTerrain);
 assert.ok(e.buildNativeConnection(s,{...a,z:-.4},{...b,z:-.4},options).error);
 assert.ok(e.buildNativeConnection(s,a,{...b,z:-2},options).error);
 assert.equal(JSON.stringify(s),before);
 const t=e.buildNativeConnection(s,a,b,options);assert.equal(t.error,null,t.error);
 const bore=tunnelVolume(t.points),volume=inspectTerrainVolume(s,bore);
 assert.equal(bore.kind,'tunnel');
 assert.ok(volume.cavityVolume>0);assert.ok(volume.solidVolume<1e-8);assert.ok(volume.waterVolume<1e-8);
 assert.equal(JSON.stringify(s.worldTerrain),terrain);
 assert.ok(nativeWorldVolumes(s).queryPrism({...bore,kinds:['tunnel']}).length);
 const graph=syncCityRoadGraph(s,{rebuild:true});assert.ok(graphNodeRoute(graph,t.from,t.to));assert.equal(graphNodeRoute(graph,surface.from,t.to),null);
 assert.ok(![...roadRuntime(s).ports.values()].some(p=>p.z<0));
 const saved=JSON.stringify(s);
 assert.ok(e.buildNativeConnection(s,{x:5,y:6,z:-1.5},{x:11,y:6,z:-1.5},options).error);
 assert.ok(applyWorldBrush(s,{x:8,y:6,radius:2,mode:'lower'}).error);
 assert.equal(JSON.stringify(s),saved);
 const loaded=e.migrate(JSON.parse(saved));assert.ok(loaded);syncCityRoadGraph(loaded,{rebuild:true});
 assert.deepEqual(loaded.roadTopology.nativeLinks.find(v=>v.id===t.id).points,t.points);
 assert.ok(inspectTerrainVolume(loaded,bore).solidVolume<1e-8);
 assert.ok(e.removeNativeConnection(loaded,t.id));
 const filled=inspectTerrainVolume(loaded,bore);assert.ok(Math.abs(filled.solidVolume-filled.volume)<1e-8);
 assert.equal(nativeWorldVolumes(loaded).queryPrism({...bore,kinds:['tunnel']}).length,0);
}
console.log('Native tunnels: cover, separated crossings, actual bore volume, protected terrain, save and removal passed');
