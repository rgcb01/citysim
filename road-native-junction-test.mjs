import assert from 'node:assert/strict';
import {nativeJunctionGeometry,nativeJunctionDisk,nativeJunctionOutline,nativeRoadEndCap} from './road-native-junctions.mjs';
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
{
 // Curb returns: a perpendicular street X has four tangent fillets whose
 // asphalt stays inside the union of the arm sidewalk corridors.
 const c=p(10,10),arm=(id,b)=>edge(id,id,'c',b,c,'street');
 const links=[arm('a',p(5,10)),arm('b',p(15,10)),arm('n',p(10,5)),arm('s',p(10,15))],hub=nativeJunctionGeometry(links).hubs[0];
 const curb=nativeJunctionOutline(hub),walk=nativeJunctionOutline(hub,.13),w=.27;
 assert.ok(curb.length>=4*8&&curb.every(v=>[v.x,v.y,v.z].every(Number.isFinite)));
 const inside=(v,half)=>Math.min(Math.abs(v.x-10),Math.abs(v.y-10))<=half+1e-6;
 assert.ok(curb.every(v=>inside(v,w+.13)),'asphalt fillet within the sidewalk corridors');
 // Every fillet point lies exactly on its corner circle.
 for(const [sx,sy] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
  const k={x:10+sx*(w+.403),y:10+sy*(w+.403)},pts=curb.filter(v=>Math.sign(v.x-10)===sx&&Math.sign(v.y-10)===sy&&Math.abs(v.x-10)>w+1e-6&&Math.abs(v.y-10)>w+1e-6);
  assert.ok(pts.length>=5);for(const v of pts)assert.ok(Math.abs(Math.hypot(v.x-k.x,v.y-k.y)-.403)<1e-6);
 }
 assert.ok(walk.length===curb.length&&walk.some(v=>Math.abs(v.x-10)>w+.1&&Math.abs(v.y-10)>w+.1),'sidewalk wraps the corner');
 // T junction: the straight side is a plain curb, no fillet bulge.
 const t=nativeJunctionGeometry(links.slice(0,3)).hubs[0],side=nativeJunctionOutline(t).filter(v=>v.y>10+1e-6);
 assert.ok(side.every(v=>v.y<=10+w+1e-6));
 // Dead-end cap: a half disk behind the endpoint, inside the capsule.
 const cap=nativeRoadEndCap(arm('a',p(5,10)),true);
 assert.equal(cap.length,13);assert.ok(cap.every(v=>v.x<=5+1e-9&&Math.abs(Math.hypot(v.x-5,v.y-10)-w)<1e-9));
}
console.log('Adaptive native junctions: mixed widths, transitions, short approaches, curb returns, end caps and persistence passed');
