import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {createPlayableCity} from './playable-city.mjs';
const e=createEngine(128),c=64;
const s=createPlayableCity(e.fresh,e.buildNativeConnection,'playable-starter');
assert.equal(s.nativeRoadOnly,true);
assert.equal(s.roadTopology.nativeLinks.length,1);
assert.ok(e.reachable(s).has(e.id(c+3,c)));
assert.equal(s.tiles.filter(t=>t.kind==='road').length,1,'only the original entrance marker is a legacy tile');
for(const [x,y,k] of [[c+1,c-1,'power'],[c+3,c-1,'water']])assert.equal(e.place(s,x,y,k),null);
for(const [x,y,k] of [[c+1,c+1,'residential'],[c+2,c+1,'commercial'],[c+3,c+1,'industrial']]){
 const a={x,y};assert.equal(e.buildArea(s,a,a,k,'grid',0,{density:1,frontage:true}).error,null);
 assert.ok(e.accessRoads(s,e.id(x,y)).length);
}
e.advanceTime(s,720);
assert.ok(s.tiles.some(t=>t.zone==='residential'&&t.kind),'residential development');
assert.ok(s.tiles.some(t=>t.zone==='commercial'&&t.kind),'commercial development');
assert.ok(s.pop>0,'city population grows');
const a=e.stats(s);assert.ok(a.utilities.power.supplied>0);assert.ok(a.utilities.water.supplied>0);
const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(saved);assert.equal(saved.roadTopology.nativeLinks.length,1);assert.ok(saved.pop>0);
console.log('Playable native city: starter road, zoning, utilities, growth and save reload passed');
