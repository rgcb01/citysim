import {nativeRoadReserve} from './road-cross-section.mjs';
import {cubicMotionPoint,makeMotionCurve} from './road-motion.mjs';
// Derived roadbeds are reversible. All sections share one grade plane;
// the original heightfield remains untouched until the road is removed.
export const SURFACE_MAX_GRADE=.18;
export const SURFACE_MAX_EARTHWORK=.45;
const EPS=1e-8;
const cross=(a,b,c)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
function overlap(a,b){
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],nx=p.y-q.y,ny=q.x-p.x;
  const A=a.map(v=>v.x*nx+v.y*ny),B=b.map(v=>v.x*nx+v.y*ny);
  if(Math.min(Math.max(...A),Math.max(...B))-Math.max(Math.min(...A),Math.min(...B))<=EPS)return false;
 }
 return true;
}
export const validBedPlane=v=>!!v&&typeof v==='object'&&Number.isFinite(v.gradeX)&&Number.isFinite(v.gradeY)&&Math.hypot(v.gradeX,v.gradeY)<=.25;
export function nativeSurfaceRoadbed(link){
 const p=link?.points;if(link?.profile||!Array.isArray(p)||p.length!==4||p.some(v=>!v||![v.x,v.y,v.z].every(Number.isFinite)))return null;
 const a=p[0],b=p[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
 if(L<.25||L>12)return null;
 const ux=dx/L,uy=dy/L,g=(b.z-a.z)/L,limit=link.section==='highway'?.12:SURFACE_MAX_GRADE;
 // A piece split from a curved graded road keeps its parent's grade plane
 // (bedPlane), so a junction never tilts the existing road surface.
 const kept=validBedPlane(link.bedPlane)?link.bedPlane:null,gradeX=kept?kept.gradeX:g*ux,gradeY=kept?kept.gradeY:g*uy;
 const variable=p.some(v=>Math.abs(v.z-a.z-gradeX*(v.x-a.x)-gradeY*(v.y-a.y))>1e-7);
 const straight=p.every(v=>Math.abs((v.x-a.x)*uy-(v.y-a.y)*ux)<1e-7);
 if(Math.hypot(gradeX,gradeY)>limit+EPS||variable&&(!straight||kept))return null;
 const r=nativeRoadReserve(link),plane={gradeX,gradeY,level:a.z-gradeX*a.x-gradeY*a.y,roadbed:true};
 if(variable){
  // Bound the actual vertical derivative by subdividing its quadratic
  // control hull. Positive forward derivatives make the ratio bounded.
  const v=p.slice(1).map((q,i)=>({u:(q.x-p[i].x)*ux+(q.y-p[i].y)*uy,z:q.z-p[i].z}));
  const avg=(a,b)=>({u:(a.u+b.u)/2,z:(a.z+b.z)/2});
  function valid(q,depth=0){
   if(q.every(d=>d.u>EPS&&Math.abs(d.z)<=limit*d.u+EPS))return true;
   if([q[0],q[2]].some(d=>d.u<=EPS||Math.abs(d.z)>limit*d.u+EPS)||depth>=12)return false;
   const x=avg(q[0],q[1]),y=avg(q[1],q[2]),m=avg(x,y);
   return valid([q[0],x,m],depth+1)&&valid([m,y,q[2]],depth+1);
  }
  if(!valid(v))return null;
  const count=Math.max(24,Math.ceil(L*8)),sections=[];
  const sample=t=>{const q=1-t,w=[q*q*q,3*q*q*t,3*q*t*t,t*t*t];return {x:p.reduce((n,v,i)=>n+v.x*w[i],0),y:p.reduce((n,v,i)=>n+v.y*w[i],0),z:p.reduce((n,v,i)=>n+v.z*w[i],0)};};
  for(let i=0;i<count;i++){
   const a=sample(i/count),b=sample((i+1)/count),d=Math.hypot(b.x-a.x,b.y-a.y),grade=(b.z-a.z)/d;
   const polygon=[{x:a.x+uy*r,y:a.y-ux*r},{x:b.x+uy*r,y:b.y-ux*r},{x:b.x-uy*r,y:b.y+ux*r},{x:a.x-uy*r,y:a.y+ux*r}];
   const gradeX=grade*ux,gradeY=grade*uy,skipWalls=[];
   if(i>0)skipWalls.push(3);if(i<count-1)skipWalls.push(1);
   sections.push({id:link.id+':bed:'+i,polygon,gradeX,gradeY,level:a.z-gradeX*a.x-gradeY*a.y,roadbed:true,skipWalls});
  }
  return {variable:true,sections};
 }
 if(straight){
  const polygon=[[0,-r],[L,-r],[L,r],[0,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
  return {...plane,polygon,sections:[{...plane,id:link.id+':bed',polygon}]};
 }
 // Sample the same continuous alignment as the rendered road. Use a
 // shared pair of offset vertices at each cross section to avoid cracks.
 const count=Math.max(16,Math.ceil(makeMotionCurve(p).length*4)),sides=[];
 for(let i=0;i<=count;i++){
  const v=cubicMotionPoint(p,i/count),l=Math.hypot(v.dx,v.dy);
  if(l<EPS||v.dx*ux+v.dy*uy<=EPS)return null;
  const nx=-v.dy/l,ny=v.dx/l;
  sides.push([{x:v.x-r*nx,y:v.y-r*ny},{x:v.x+r*nx,y:v.y+r*ny}]);
 }
 const sections=[];
 for(let i=0;i<count;i++){
  const polygon=[sides[i][0],sides[i+1][0],sides[i+1][1],sides[i][1]];
  // Reject folded inner offsets: no overlapping earthwork or terrain
  // on the wrong side of a tight curve.
  if(polygon.some((v,j)=>cross(v,polygon[(j+1)%4],polygon[(j+2)%4])<=EPS))return null;
  if(sections.some(s=>overlap(s.polygon,polygon)))return null;
  const skipWalls=[];if(i>0)skipWalls.push(3);if(i<count-1)skipWalls.push(1);
  sections.push({...plane,id:link.id+':bed:'+i,polygon,skipWalls});
 }
 return {...plane,sections};
}
// A junction plane matches the longitudinal slopes of its incident arms.
// Solve a two-dimensional least-squares fit; reject incompatible grades
// rather than silently moving an existing road or its endpoint.
export function nativeGradedJunctions(links){
 const groups=new Map(),result=new Map();
 for(const e of links||[])if(!e.profile)for(const atStart of [true,false]){
  const id=atStart?e.from:e.to,p=atStart?e.points:e.points.slice().reverse(),dx=p[1].x-p[0].x,dy=p[1].y-p[0].y,l=Math.hypot(dx,dy);
  if(l<EPS)continue;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push({e,p:p[0],x:dx/l,y:dy/l,g:(p[1].z-p[0].z)/l});
 }
 for(const [id,arms] of groups){
  if(arms.length<2||!arms.some(a=>a.e.earthwork))continue;
  let xx=0,xy=0,yy=0,xg=0,yg=0;
  for(const a of arms){xx+=a.x*a.x;xy+=a.x*a.y;yy+=a.y*a.y;xg+=a.x*a.g;yg+=a.y*a.g;}
  const det=xx*yy-xy*xy;if(det<1e-7)continue;
  const gradeX=(yy*xg-xy*yg)/det,gradeY=(xx*yg-xy*xg)/det;
  if(Math.hypot(gradeX,gradeY)>.22||arms.some(a=>Math.abs(a.x*gradeX+a.y*gradeY-a.g)>.015)){result.set(id,{error:'Connected grades cannot share a junction plane'});continue;}
  const center=arms[0].p,radius=Math.max(...arms.map(a=>nativeRoadReserve(a.e)));
  const polygon=Array.from({length:32},(_,i)=>{const t=i*Math.PI/16;return {x:center.x+radius*Math.cos(t),y:center.y+radius*Math.sin(t)};});
  result.set(id,{id:id+':junction-bed',center,radius,polygon,gradeX,gradeY,level:center.z-gradeX*center.x-gradeY*center.y,roadbed:true,junction:true});
 }
 return result;
}
export function roadSurfaceBeds(state){
 const links=state.roadTopology?.nativeLinks||[],beds=links.filter(e=>e.earthwork===true).flatMap(e=>nativeSurfaceRoadbed(e)?.sections||[]);
 return [...beds,...[...nativeGradedJunctions(links).values()].filter(b=>!b.error)];
}
