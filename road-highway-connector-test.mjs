import assert from 'node:assert/strict';
import {createEngine,migrate} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {planNativeConnection} from './road-native.mjs';
import {nativeLaneNetwork} from './road-native-lanes.mjs';
import {validRoadPiers} from './bridge-support-geometry.mjs';
import {buildHighwayInterchangeScenario,nativeDriveRoute,HIGHWAY_CROSS} from './road-interchange-scenario.mjs';
const P=(x,y,z=0)=>({x,y,z});
const world=()=>{const e=createEngine(128),s=e.fresh('highways');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e9;initializeWorldTerrain(s);return {e,s};},{e,s}=world();
const log=buildHighwayInterchangeScenario(e,s),links=s.roadTopology.nativeLinks;
assert.equal(log.length,52);
// Connectors split the viaduct decks at their junctions; every half is
// still a one-way 2-lane highway deck standing on its own piers.
const decks=links.filter(l=>l.section==='highway'&&l.profile==='elevated');
assert.ok(decks.every(l=>l.direction==='forward'&&l.lanes===2&&validRoadPiers(l.points,l.piers)),'deck halves keep section, direction and piers');
const nodeDegree=id=>links.filter(l=>l.from===id||l.to===id).length;
assert.equal(decks.flatMap(l=>[l.from,l.to]).filter((id,i,a)=>a.indexOf(id)===i&&nodeDegree(id)===3).length,8,'eight deck junctions');
// Connectors are one-way streets; the ones at the decks report their role.
const connectors=links.filter(l=>l.section!=='highway');
assert.ok(connectors.every(l=>l.direction==='forward'),'connectors are one-way');
// All eight turns between the highways (right turns direct, left turns
// around the loops), and through traffic both ways.
const {y:Y,spacing,x:X}=HIGHWAY_CROSS,sb=X,nb=X+spacing,wb=Y-spacing/2,eb=Y+spacing/2;
const route=(a,b)=>nativeDriveRoute(links,a,b);
for(const [name,a,b] of [['southbound → westbound',P(sb,4),P(2,wb)],['westbound → northbound',P(122,wb),P(nb,4)],['northbound → eastbound',P(nb,124),P(122,eb)],['eastbound → southbound',P(2,eb),P(sb,124)],
 ['southbound → eastbound',P(sb,4),P(122,eb)],['westbound → southbound',P(122,wb),P(sb,124)],['northbound → westbound',P(nb,124),P(2,wb)],['eastbound → northbound',P(2,eb),P(nb,4)],
 ['southbound through',P(sb,4),P(sb,124)],['northbound through',P(nb,124),P(nb,4)],['westbound through',P(122,wb),P(2,wb)],['eastbound through',P(2,eb),P(122,eb)]])assert.ok(route(a,b),name);
// Lane level: lanes on the deck before a diverge feed both the deck and the
// connector; the connector's lanes feed the deck after a merge.
const net=nativeLaneNetwork(links),lanesOf=id=>[...net.lanes.values()].filter(l=>l.edge===id);
const reach=(fromLink,toLink)=>{const seen=new Set(lanesOf(fromLink.id).map(l=>l.id)),queue=[...seen];for(let i=0;i<queue.length;i++)for(const c of net.outgoing.get(queue[i])||[])if(!seen.has(c.to)){seen.add(c.to);queue.push(c.to);}return lanesOf(toLink.id).some(l=>seen.has(l.id));};
for(const id of decks.flatMap(l=>[l.from,l.to]).filter((id,i,a)=>a.indexOf(id)===i&&nodeDegree(id)===3)){
 const into=links.filter(l=>l.to===id),out=links.filter(l=>l.from===id);
 if(into.length===1)for(const o of out)assert.ok(lanesOf(into[0].id).some(l=>(net.outgoing.get(l.id)||[]).some(c=>net.lanes.get(c.to)?.edge===o.id)),'diverge feeds '+o.id);
 else for(const i of into)assert.ok(lanesOf(i.id).some(l=>(net.outgoing.get(l.id)||[]).some(c=>net.lanes.get(c.to)?.edge===out[0].id)),'merge from '+i.id);
}
const at=(x,y)=>links.find(l=>Math.hypot(l.points[0].x-x,l.points[0].y-y)<.05),last=(x,y)=>links.find(l=>Math.hypot(l.points[3].x-x,l.points[3].y-y)<.05);
assert.ok(reach(at(sb,4),last(2,wb)),'southbound lanes reach westbound lanes');
// Connector rules at a deck: 20–60° downstream, no medians, not across.
// (on the bare crossing, before any connector, as a player meets it).
const {s:bare}=world();buildHighwayInterchangeScenario(e,bare,{connectors:false});
const deck=bare.roadTopology.nativeLinks.find(l=>l.profile==='elevated'&&l.section==='highway'&&l.points[0].x===sb&&l.points[0].y<40&&l.points[3].y>40),mid={x:sb,y:(deck.points[0].y+deck.points[3].y)/2,z:deck.points[0].z};
assert.match(planNativeConnection(bare,mid,P(sb-9,mid.y+1,mid.z-.5),{profile:'elevated'}).error,/20–60 degrees/,'too sharp');
assert.match(planNativeConnection(bare,mid,P(sb-5,mid.y-8.6,mid.z-.5),{profile:'elevated'}).error,/20–60 degrees/,'against the traffic');
assert.match(planNativeConnection(bare,mid,P(sb-5,mid.y+8.6,mid.z-.5),{profile:'elevated',section:'boulevard'}).error,/street or avenue/);
const ok=planNativeConnection(bare,mid,P(sb-5,mid.y+8.6,mid.z-.5),{profile:'elevated',section:'avenue'});assert.equal(ok.error,null,ok.error);assert.equal(ok.access,'exit');
// Survives save and load, piers included.
const saved=migrate(JSON.parse(JSON.stringify(s))).roadTopology.nativeLinks;
assert.equal(saved.length,links.length);assert.deepEqual(saved.filter(l=>l.piers).map(l=>l.piers.length),links.filter(l=>l.piers).map(l=>l.piers.length));
console.log('Highway-to-highway connectors: full cloverleaf, deck diverges and merges with split piers, eight turns, lane continuity, angle rules, persistence ('+links.length+' links)');
