import assert from 'node:assert/strict';
import {nativeJunctionGeometry,nativeJunctionDisk} from './road-native-junctions.mjs';
import {nativeRoadReserve} from './road-cross-section.mjs';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
const p=(x,y,z=0)=>({x,y,z});
function edge(id,from,to,a,b,section,extra={}){
 return {id,from,to,section,points:[a,p((2*a.x+b.x)/3,(2*a.y+b.y)/3,a.z),p((a.x+2*b.x)/3,(a.y+2*b.y)/3,b.z),b],...extra};
}
const center=p(10,10),west=edge('west','w','c',p(5,10),center,'arterial'),east=edge('east','c','e',center,p(15,10),'arterial'),north=edge('north','c','n',center,p(10,5),'street'),south=edge('south','s','c',p(10,15),center,'avenue');
assert.equal(nativeJunctionGeometry([west,east]).hubs.length,0);
{
 const links=[west,east,north,south],g=nativeJunctionGeometry(links),hub=g.hubs[0];
 assert.equal(g.hubs.length,1);assert.equal(hub.kind,'intersection');assert.equal(hub.radius,.81);
 assert.equal(g.trims.size,4);assert.ok(g.trims.get('west').end<.85);assert.ok(g.trims.get('north').start>.15);
 assert.ok(nativeJunctionDisk(hub,.13).every(v=>Math.hypot(v.x-10,v.y-10)<=nativeRoadReserve(west)+1e-8));
 assert.equal(nativeJunctionGeometry(links),g);
}
{
 const narrow=edge('narrow','c','e',center,p(15,10),'street');
 const g=nativeJunctionGeometry([west,narrow]);assert.equal(g.hubs[0].kind,'transition');assert.equal(g.hubs[0].radius,.81);
 const over=edge('deck','c','z',center,p(10,15,1),'street',{profile:'ramp'});
 assert.equal(nativeJunctionGeometry([west,east,over]).hubs.length,0);
}
{
 const short=edge('short','c','d',center,p(10,10.55),'street'),exit=edge('exit','d','x',p(10,10.55),p(15,10.55),'street');
 const g=nativeJunctionGeometry([west,east,short,exit]);const t=g.trims.get('short');
 assert.ok(t.start>=t.end,'short links have no misleading junction markings');
}
{
 const e=createEngine(24),s=e.fresh('junction-geometry');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const a=e.buildNativeConnection(s,p(4,8),p(14,8),{section:'arterial'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,p(9,3),p(9,13));assert.equal(b.error,null,b.error);
 const check=state=>{const g=nativeJunctionGeometry(state.roadTopology.nativeLinks);assert.equal(g.hubs.length,1);assert.equal(g.hubs[0].arms.length,4);assert.equal(g.hubs[0].radius,.81);};
 check(s);check(e.migrate(JSON.parse(JSON.stringify(s))));
}
console.log('Adaptive native junctions: mixed widths, transitions, short approaches and persistence passed');
