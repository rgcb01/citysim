import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {pierVolume} from './bridge-support-geometry.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {syncCityRoadGraph} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('bridge-piers');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const road=e.buildNativeConnection(s,{x:4,y:8,z:0},{x:16,y:8,z:0});assert.equal(road.error,null);
 const deck=e.buildNativeConnection(s,{x:10,y:3,z:1.5},{x:10,y:13,z:1.5},{profile:'elevated'});assert.equal(deck.error,null,deck.error);
 const link=s.roadTopology.nativeLinks.find(v=>v.id===deck.id);assert.ok(link.piers.length>=3);
 assert.ok(link.piers.every(p=>p.t>0&&p.t<1));
 for(const p of link.piers){
  const v=pierVolume(link.points,p);assert.ok(v.zMin<0);assert.ok(v.zMax>1);
  assert.ok(nativeWorldVolumes(s).queryPrism({...v,kinds:['pier']}).length);
  assert.ok(!nativeWorldVolumes(s).queryPrism({...v,kinds:['road'],ignore:[deck.id]}).length);
 }
 const v=pierVolume(link.points,link.piers[0]);
 const before=JSON.stringify(s),cross=e.buildNativeConnection(s,{x:v.x-2,y:v.y,z:0},{x:v.x+2,y:v.y,z:0});
 assert.ok(cross.error);assert.equal(JSON.stringify(s),before);
 const loaded=e.migrate(JSON.parse(before));assert.ok(loaded);syncCityRoadGraph(loaded,{rebuild:true});
 assert.deepEqual(loaded.roadTopology.nativeLinks.find(v=>v.id===deck.id).piers,link.piers);
 assert.ok(e.removeNativeConnection(loaded,deck.id));assert.equal(nativeWorldVolumes(loaded).queryPrism({...v,kinds:['pier']}).length,0);
}
console.log('Bridge supports: stable pier placement, ground contact, reciprocal road collision, persistence and removal passed');
