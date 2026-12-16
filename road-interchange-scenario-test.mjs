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
assert.match(log.at(-1),/blocks 10 · parcels \d+ · buildings \d+/);
const decks=links.filter(l=>l.profile==='elevated'),ramps=links.filter(l=>l.profile==='ramp');
assert.ok(decks.length>=4&&ramps.length===4&&[...decks,...ramps].every(l=>l.section==='avenue'),'two avenue overpasses with landings');
const pts={WBin:P(122,63.2),WBout:P(2,63.2),EBin:P(2,64.8),EBout:P(122,64.8),N:P(52,16),S:P(52,112),city:P(88,28),cityEast:P(112,16),
 EBpastMain:P(74,64.8),WBpastCity:P(74,63.2),citySouth:P(100,96)};
const route=(a,b)=>nativeDriveRoute(links,pts[a],pts[b]);
// The interchange serves all four directions, and through traffic.
for(const [a,b] of [['WBin','N'],['WBin','S'],['EBin','N'],['EBin','S'],['N','WBout'],['N','EBout'],['S','WBout'],['S','EBout'],['WBin','WBout'],['EBin','EBout'],['N','S'],['S','N']])assert.ok(route(a,b),a+' → '+b);
// The city has its own exits and entrances for both directions: traffic
// already past the main interchange still gets in, and leaves either way.
for(const [a,b] of [['WBin','city'],['EBin','city'],['EBpastMain','city'],['city','WBout'],['city','EBout'],['cityEast','WBout'],['cityEast','EBout'],['citySouth','city']])assert.ok(route(a,b),a+' → '+b);
assert.ok(!route('WBpastCity','city')||route('WBpastCity','city').length>route('WBin','city').length,'westbound past both exits has to turn back');
// Every ramp piece is one-way: 2 diamonds × 16.
assert.equal(links.filter(l=>l.section!=='highway'&&l.direction==='forward').length,32);
// Simulated traffic: a commuter trip from the city to the south side
// follows lanes over the overpass, at deck height.
import {syncCityRoadGraph} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
import {fastestRoadTree,fastestRoadPath,dailyRoutine,carPosition} from './traffic.mjs';
syncCityRoadGraph(s,{enable:true,rebuild:true});
const ports=[...roadRuntime(s).ports.values()],portNear=(x,y)=>ports.reduce((b,p)=>!b||Math.hypot(p.x-x,p.y-y)<Math.hypot(b.x-x,b.y-y)?p:b,null);
const keyOf=p=>[...roadRuntime(s).ports].find(([,v])=>v===p)[0],from=keyOf(portNear(88,28)),to=keyOf(portNear(100,94));
const path=fastestRoadPath(fastestRoadTree(s,[from]),[to]);assert.ok(path&&path.at(-1)===to,'city → south side');
const citizen={id:7,home:1,job:2,route:path},trip=dailyRoutine(citizen,s)[0];
assert.ok(trip.segments.every(g=>g.nativeLaneIds?.length),'lane plan covers the whole trip, bridge included');
let top=0;for(let i=0;i<=400;i++){const c=carPosition(citizen,trip.start+(trip.end-trip.start)*i/400,128,[trip]);if(c?.z>top)top=c.z;}
assert.ok(top>1.4,'the car climbs onto the deck ('+top.toFixed(2)+')');
// Survives save/load.
assert.equal(migrate(JSON.parse(JSON.stringify(s)))?.roadTopology.nativeLinks.length,links.length);
console.log('Interchange scenario: 2+2 highway, avenue overpasses, main diamond for 4 directions, city diamond for both directions, traffic over the deck ('+links.length+' links)');
