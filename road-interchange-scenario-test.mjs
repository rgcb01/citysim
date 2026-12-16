import assert from 'node:assert/strict';
import {createEngine,migrate} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {commitNativeHighwayPair,planNativeConnection} from './road-native.mjs';
import {nativeSection} from './road-cross-section.mjs';
import {nativeLaneNetwork} from './road-native-lanes.mjs';
import {buildInterchangeScenario,nativeDriveRoute} from './road-interchange-scenario.mjs';
const P=(x,y,z=0)=>({x,y,z});
const world=()=>{const e=createEngine(128),s=e.fresh('interchange');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e8;initializeWorldTerrain(s);return {e,s};};
// 2-lane highway variant: narrower, cheaper, keeps its lane count when extended.
{
 const {s}=world(),pair=commitNativeHighwayPair(s,P(10,20),P(22,20),1.6,2);assert.equal(pair.error,null);
 const hw=s.roadTopology.nativeLinks.filter(e=>e.section==='highway');
 assert.equal(hw.length,2);assert.ok(hw.every(e=>e.lanes===2&&nativeSection(e).lanes===2&&nativeSection(e).halfWidth<.42));
 assert.equal(commitNativeHighwayPair(s,P(22,20),P(34,20)).error,null);
 assert.ok(s.roadTopology.nativeLinks.filter(e=>e.section==='highway').every(e=>e.lanes===2),'extension inherits 2 lanes');
 const lanes=[...nativeLaneNetwork(s.roadTopology.nativeLinks).lanes.values()].filter(l=>l.edge===hw[0].id);
 assert.equal(lanes.length,2);
 assert.match(planNativeConnection(s,P(5,5),P(9,5),{section:'avenue',lanes:2}).error,/Only highways/);
 const saved=migrate(JSON.parse(JSON.stringify(s)));assert.ok(saved.roadTopology.nativeLinks.filter(e=>e.section==='highway').every(e=>e.lanes===2),'lanes persist');
}
// Full scenario: every piece passes the player's validation.
const {e,s}=world(),log=buildInterchangeScenario(e,s),links=s.roadTopology.nativeLinks;
assert.match(log.at(-1),/blocks 8 · parcels \d+ · buildings \d+/);
assert.ok(links.some(l=>l.profile==='elevated')&&links.filter(l=>l.profile==='ramp').length===2,'overpass with landings');
const pts={WBin:P(122,63.2),WBout:P(2,63.2),EBin:P(2,64.8),EBout:P(122,64.8),N:P(64,16),S:P(64,112),city:P(88,28),cityEast:P(112,16)};
const route=(a,b)=>nativeDriveRoute(links,pts[a],pts[b]);
// The interchange serves all four directions, and through traffic.
for(const [a,b] of [['WBin','N'],['WBin','S'],['EBin','N'],['EBin','S'],['N','WBout'],['N','EBout'],['S','WBout'],['S','EBout'],['WBin','WBout'],['EBin','EBout'],['N','S'],['S','N']])assert.ok(route(a,b),a+' → '+b);
// The city reaches the highway both ways; westbound uses its own ramps.
for(const [a,b] of [['WBin','city'],['EBin','city'],['city','WBout'],['city','EBout'],['cityEast','WBout']])assert.ok(route(a,b),a+' → '+b);
assert.ok(route('WBin','city').length<route('EBin','city').length,'dedicated exit is the short way in');
// Ramps are one-way: no wrong-way entry onto a carriageway.
assert.equal(links.filter(l=>l.section!=='highway'&&l.direction==='forward').length,24,'16 diamond + 8 city ramp pieces');
// Survives save/load.
assert.equal(migrate(JSON.parse(JSON.stringify(s)))?.roadTopology.nativeLinks.length,links.length);
console.log('Interchange scenario: 2+2 highway, diamond for 4 directions, city with own ramps ('+links.length+' links)');
