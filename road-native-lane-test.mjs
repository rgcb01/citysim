import assert from 'node:assert/strict';
import {nativeLaneNetwork,nativeLaneRoute,sampleNativeLane} from './road-native-lanes.mjs';
import {nativeLanes} from './road-runtime.mjs';
import {syncCityRoadGraph} from './road-graph.mjs';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
const p=(x,y,z=0)=>({x,y,z});
function edge(id,from,to,a,b,section,extra={}){
 return {id,from,to,section,points:[a,p((2*a.x+b.x)/3,(2*a.y+b.y)/3,a.z),p((a.x+2*b.x)/3,(a.y+2*b.y)/3,b.z),b],...extra};
}
const c=p(10,10),west=edge('west','w','c',p(5,10),c,'arterial'),east=edge('east','c','e',c,p(15,10),'street'),north=edge('north','c','n',c,p(10,5),'avenue'),south=edge('south','c','s',c,p(10,15),'avenue',{direction:'forward'});
{
 const links=[west,east,north,south],network=nativeLaneNetwork(links),{lanes,connections,outgoing}=network;
 assert.equal(lanes.size,16);
 assert.equal(nativeLaneNetwork(links),network);
 assert.ok(!lanes.has('south:r:0'));
 assert.ok(Math.abs(lanes.get('west:f:0').offset-.69)<1e-8);
 assert.ok(Math.abs(lanes.get('west:f:2').offset-.21)<1e-8);
 const forward=lanes.get('west:f:0'),backward=lanes.get('west:r:0');
 assert.ok(sampleNativeLane(forward,0).y>10);
 assert.ok(sampleNativeLane(backward,0).y<10);
 assert.ok(sampleNativeLane(backward,0).x>sampleNativeLane(backward,1).x);
 assert.equal(network.turnLanes.get('west:f:0'),'right');assert.equal(network.turnLanes.get('west:f:1'),'straight');assert.equal(network.turnLanes.get('west:f:2'),'left');
 assert.ok(outgoing.get('west:f:1').some(c=>c.to==='east:f:0'&&c.turn==='straight'));
 assert.ok(!outgoing.get('west:f:0').some(c=>c.turn==='straight'));assert.ok(!outgoing.get('west:f:2').some(c=>c.turn==='straight'));
 assert.ok(outgoing.get('west:f:0').some(c=>c.to==='south:f:0'&&c.turn==='right'));
 assert.ok(outgoing.get('west:f:2').some(c=>c.to==='north:f:1'&&c.turn==='left'));
 assert.ok(!outgoing.get('west:f:1').some(c=>c.turn!=='straight'));
 assert.ok(!connections.some(c=>lanes.get(c.from).edge===lanes.get(c.to).edge));
 assert.ok(connections.every(c=>c.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z))));
 assert.deepEqual(nativeLaneRoute(network,'west:f:0','south:f:0'),['west:f:0','south:f:0']);
 assert.equal(nativeLaneRoute(network,'south:f:0','west:f:0'),null);
}
{
 const ramp=edge('ramp','c','r',c,p(10,15,1),'street',{profile:'ramp'});
 const network=nativeLaneNetwork([west,east,ramp]);assert.ok(!network.lanes.has('ramp:f:0'));
 const smooth=edge('smooth','c','e',c,p(15,10),'arterial');
 const split=nativeLaneNetwork([west,smooth]);
 assert.equal(split.connections.length,6);assert.equal(split.turnLanes.size,0);
 for(let i=0;i<3;i++){const a=sampleNativeLane(split.lanes.get('west:f:'+i),1),b=sampleNativeLane(split.lanes.get('smooth:f:'+i),0);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-8);}
}
{
 const e=createEngine(24),s=e.fresh('lane-network');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const a=e.buildNativeConnection(s,p(4,8),p(14,8),{section:'arterial'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,p(9,3),p(9,13),{section:'street',direction:'forward'});assert.equal(b.error,null,b.error);
 const check=state=>{syncCityRoadGraph(state,{enable:true,rebuild:true});const n=nativeLanes(state);assert.equal(n.lanes.size,16);assert.ok(n.connections.some(c=>c.turn==='left'));assert.ok(n.connections.some(c=>c.turn==='right'));assert.ok(n.connections.some(c=>c.turn==='straight'));};
 check(s);check(e.migrate(JSON.parse(JSON.stringify(s))));
}
console.log('Native lanes: directed offsets, turns, merges, splits and runtime persistence passed');

{
 const links=[west,east,north],n=nativeLaneNetwork(links);
 assert.equal(n.turnLanes.get('west:f:2'),'left');assert.equal(n.turnLanes.get('west:f:0'),'straight');
 assert.ok(n.outgoing.get('west:f:0').every(c=>c.turn==='straight'));
 assert.ok(n.outgoing.get('west:f:2').every(c=>c.turn==='left'));
 const removed=nativeLaneNetwork([west,east]);assert.equal(removed.turnLanes.size,0);
 assert.ok(removed.outgoing.get('west:f:2').some(c=>c.turn==='straight'));
}
console.log('Dedicated arterial turn lanes: turn-only connectors, through access and reversion after removing a branch passed');
