import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {nativeSurfaceRoadbed,nativeGradedJunctions} from './road-surface-bed.mjs';
const e=createEngine(24),p=(x,y,z)=>({x,y,z});
function world(){
 const s=e.fresh('graded-crossing');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e7;
 const terrain=initializeWorldTerrain(s),step=s.size+1;
 for(let y=0;y<=s.size;y++)for(let x=0;x<=s.size;x++)terrain.heights[y*step+x]=.02*x+.004*x*x+.02*y;
 return s;
}
const at=(s,x,y)=>createWorldSurface(s).sample(x,y),P=(s,x,y)=>{const g=at(s,x,y);return p(x,y,g.z);};
const onRoad=(s,link,t)=>{const q=link.points,u=1-t,w=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];return p(q.reduce((n,v,i)=>n+v.x*w[i],0),q.reduce((n,v,i)=>n+v.y*w[i],0),q.reduce((n,v,i)=>n+v.z*w[i],0));};
{
 // A T junction onto the middle of a variable-grade straight road.
 const s=world(),first=e.buildNativeConnection(s,P(s,3,6),P(s,9,6));assert.equal(first.error,null,first.error);
 const second=e.buildNativeConnection(s,first.to,P(s,15,6));assert.equal(second.error,null,second.error);
 const v=s.roadTopology.nativeLinks.find(l=>l.id===second.id);
 assert.ok(nativeSurfaceRoadbed(v)?.variable,'continuation produces a variable-grade road');
 const mid=onRoad(s,v,.5),t=e.buildNativeConnection(s,mid,P(s,mid.x,mid.y+5));
 assert.equal(t.error,null,t.error);
 assert.ok(s.roadTopology.nativeLinks.every(l=>!l.earthwork||nativeSurfaceRoadbed(l)),'every piece keeps a valid roadbed');
 assert.ok([...nativeGradedJunctions(s.roadTopology.nativeLinks).values()].every(b=>!b.error));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
}
{
 // A T junction onto the middle of a curved graded road keeps its plane.
 const s=world(),a=P(s,3,4),b=P(s,13,8),c=P(s,10,2);
 const curve=e.buildNativeConnection(s,a,b,{control:c});assert.equal(curve.error,null,curve.error);
 const link=s.roadTopology.nativeLinks[0],before=nativeSurfaceRoadbed(link),mid=onRoad(s,link,.5);
 const t=e.buildNativeConnection(s,mid,P(s,mid.x-1.5,mid.y+5));assert.equal(t.error,null,t.error);
 const pieces=s.roadTopology.nativeLinks.filter(l=>l.id!==t.id&&l.from!==t.to&&l.to!==t.to||l.id===link.id);
 for(const piece of s.roadTopology.nativeLinks.filter(l=>l.bedPlane)){
  const bed=nativeSurfaceRoadbed(piece);assert.ok(bed&&!bed.variable);
  assert.ok(Math.abs(bed.gradeX-before.gradeX)<1e-9&&Math.abs(bed.gradeY-before.gradeY)<1e-9,'split pieces keep the parent grade plane');
 }
 assert.ok(s.roadTopology.nativeLinks.some(l=>l.bedPlane));assert.ok(pieces.length>0);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
}
{
 // A full crossing in two pieces: the second continues the first's grade
 // through the junction, so all four arms share one junction plane.
 const s=world(),first=e.buildNativeConnection(s,P(s,3,10),P(s,9,10));assert.equal(first.error,null,first.error);
 const second=e.buildNativeConnection(s,first.to,P(s,15,10));assert.equal(second.error,null,second.error);
 const road=s.roadTopology.nativeLinks.find(l=>l.id===second.id),mid=onRoad(s,road,.45);
 const a=e.buildNativeConnection(s,P(s,mid.x+.4,mid.y-5),mid);assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,P(s,mid.x-.4,mid.y+5));assert.equal(b.error,null,b.error);
 const beds=nativeGradedJunctions(s.roadTopology.nativeLinks),hub=beds.get(a.to);
 assert.ok(hub&&!hub.error,'crossing shares one junction plane');
 assert.equal(s.roadTopology.nativeLinks.filter(l=>l.from===a.to||l.to===a.to).length,4);
}
console.log('Graded crossings: X crossing in two pieces, T junctions onto variable-grade and curved graded roads, planes and persistence passed');
