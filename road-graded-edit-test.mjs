import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {nativeSurfaceRoadbed,nativeGradedJunctions} from './road-surface-bed.mjs';
import {commitNativeRoadSection,commitNativeRoadCurve,commitNativeNodeMove,planNativeNodeMove} from './road-native.mjs';
// Editing graded roads: change section, reshape and move nodes on slopes.
const e=createEngine(24),p=(x,y,z)=>({x,y,z});
function world(){
 const s=e.fresh('graded-edit');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e7;
 const terrain=initializeWorldTerrain(s),step=s.size+1;
 for(let y=0;y<=s.size;y++)for(let x=0;x<=s.size;x++)terrain.heights[y*step+x]=.02*x+.004*x*x+.02*y;
 return s;
}
const P=(s,x,y)=>p(x,y,createWorldSurface(s).sample(x,y).z);
const valid=s=>s.roadTopology.nativeLinks.every(l=>!l.earthwork||nativeSurfaceRoadbed(l))&&[...nativeGradedJunctions(s.roadTopology.nativeLinks).values()].every(b=>!b.error);
const persists=s=>{const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);};
{
 // Upgrade a graded street to an avenue: same alignment, wider roadbed.
 const s=world(),r=e.buildNativeConnection(s,P(s,3,6),P(s,11,6));assert.equal(r.error,null,r.error);
 const link=s.roadTopology.nativeLinks[0];assert.ok(link.earthwork);const rev=s.worldTerrain.revision;
 const up=commitNativeRoadSection(s,link.id,'avenue');assert.equal(up.error,null,up.error);
 const now=s.roadTopology.nativeLinks[0];assert.equal(now.section,'avenue');assert.ok(now.earthwork);assert.deepEqual(now.points,link.points);
 assert.ok(s.worldTerrain.revision>rev,'terrain is re-derived');assert.ok(valid(s));persists(s);
}
{
 // Reshape a graded road into a curve: endpoints and their heights stay.
 const s=world(),a=P(s,3,6),b=P(s,11,8),r=e.buildNativeConnection(s,a,b);assert.equal(r.error,null,r.error);
 const id=s.roadTopology.nativeLinks[0].id,c=commitNativeRoadCurve(s,id,{x:8,y:5});assert.equal(c.error,null,c.error);
 const now=s.roadTopology.nativeLinks[0];assert.ok(now.earthwork);
 for(const [q,v] of [[now.points[0],a],[now.points[3],b]])assert.ok(Math.hypot(q.x-v.x,q.y-v.y,q.z-v.z)<1e-9);
 assert.ok(nativeSurfaceRoadbed(now)&&!nativeSurfaceRoadbed(now).variable);assert.ok(valid(s));persists(s);
}
{
 // Move the shared node of two graded roads (a bend) to new ground.
 const s=world(),a=e.buildNativeConnection(s,P(s,3,5),P(s,9,6));assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,P(s,13,11));assert.equal(b.error,null,b.error);
 const target=P(s,9.5,7),m=commitNativeNodeMove(s,a.to,target);assert.equal(m.error,null,m.error);
 const node=s.roadTopology.freeNodes.find(n=>n.id===a.to);assert.ok(Math.abs(node.z-target.z)<1e-12&&node.x===9.5);
 for(const l of s.roadTopology.nativeLinks){const end=l.from===a.to?l.points[0]:l.points[3];assert.ok(Math.hypot(end.x-9.5,end.y-7,end.z-target.z)<1e-9);}
 assert.ok(valid(s));persists(s);
 // Too steep for a street: a clear grade error, nothing changes.
 const before=JSON.stringify(s.roadTopology),steep=planNativeNodeMove(s,a.to,{x:9.5,y:7,z:target.z+2});
 assert.ok(steep.error);assert.equal(JSON.stringify(s.roadTopology),before);
}
{
 // A level road reshaped over a slope becomes graded automatically.
 const s=world(),r=e.buildNativeConnection(s,P(s,3,3),P(s,5,3));assert.equal(r.error,null,r.error);
 const link=s.roadTopology.nativeLinks[0],c=commitNativeRoadCurve(s,link.id,{x:4,y:2.2});
 assert.equal(c.error,null,c.error);assert.ok(valid(s));
}
console.log('Graded roads: section change, reshape and node move keep valid roadbeds');
