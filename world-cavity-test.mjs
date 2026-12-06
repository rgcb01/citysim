import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {applyWorldBrush} from './world-terrain-edit.mjs';
{
 const e=createEngine(24),s=e.fresh('sealed-excavation');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const polygon=[{x:7,y:7},{x:9,y:7},{x:9,y:9},{x:7,y:9}],opts={polygon,zMin:-2,zMax:-1};
 const original=JSON.stringify(s),terrain=JSON.stringify(s.worldTerrain);
 const p=e.planWorldCavity(s,opts);assert.equal(p.error,null);assert.equal(p.volume.solidVolume,4);assert.equal(JSON.stringify(s),original);
 const result=e.buildWorldCavity(s,opts);assert.equal(result.error,null);assert.equal(result.cavity.id,'wc:1');assert.equal(s.money,100000-result.cost);assert.equal(s.pendingCapital.earthworks,result.cost);
 assert.equal(JSON.stringify(s.worldTerrain),terrain);
 assert.equal(s.nextWorldCavityId,2);
 const q=inspectTerrainVolume(s,{polygon,zMin:-3,zMax:1});assert.equal(q.cavityVolume,4);assert.equal(q.solidVolume,8);assert.equal(q.airVolume,8);
 const half=polygon.map(v=>({...v,x:v.x+1}));assert.equal(inspectTerrainVolume(s,{polygon:half,zMin:-1.5,zMax:-.5}).cavityVolume,1);
 assert.equal(nativeWorldVolumes(s).queryPrism(opts)[0].kind,'cavity');
 const committed=JSON.stringify(s);
 assert.ok(e.buildWorldCavity(s,opts).error);assert.ok(e.buildWorldCavity(s,{...opts,zMax:-.1}).error);
 assert.ok(applyWorldBrush(s,{x:8,y:8,radius:2,mode:'lower'}).error);
 assert.equal(JSON.stringify(s),committed);
 assert.equal(e.buildNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0}).error,null);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.deepEqual(loaded.worldCavities,s.worldCavities);
 const bad=JSON.parse(JSON.stringify(s));bad.worldCavities[0].zMax=1;assert.equal(e.migrate(bad),null);
 const duplicate=JSON.parse(JSON.stringify(s));duplicate.worldCavities.push({...duplicate.worldCavities[0],id:'wc:2'});duplicate.nextWorldCavityId=3;assert.equal(e.migrate(duplicate),null);
 const expanded=createEngine(128).migrate(JSON.parse(committed));assert.ok(expanded);assert.deepEqual(expanded.worldCavities[0].polygon,polygon.map(p=>({x:p.x+52,y:p.y+52})));
 assert.equal(inspectTerrainVolume(expanded,{...opts,polygon:expanded.worldCavities[0].polygon}).solidVolume,0);
}
console.log('World cavities: persistent sealed excavation, exact partial volume subtraction, protected cover, surface coexistence and migration passed');
