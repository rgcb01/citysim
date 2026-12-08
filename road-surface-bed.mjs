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
export function nativeSurfaceRoadbed(link){
 const p=link?.points;if(link?.profile||!Array.isArray(p)||p.length!==4||p.some(v=>!v||![v.x,v.y,v.z].every(Number.isFinite)))return null;
 const a=p[0],b=p[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
 if(L<.25||L>12)return null;
 const ux=dx/L,uy=dy/L,g=(b.z-a.z)/L,limit=link.section==='highway'?.12:SURFACE_MAX_GRADE;
 if(Math.abs(g)>limit+EPS||p.some(v=>Math.abs(v.z-a.z-g*((v.x-a.x)*ux+(v.y-a.y)*uy))>1e-7))return null;
 const r=nativeRoadReserve(link),gradeX=g*ux,gradeY=g*uy,plane={gradeX,gradeY,level:a.z-gradeX*a.x-gradeY*a.y,roadbed:true};
 const straight=p.every(v=>Math.abs((v.x-a.x)*uy-(v.y-a.y)*ux)<1e-7);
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
export function roadSurfaceBeds(state){
 return (state.roadTopology?.nativeLinks||[]).filter(e=>e.earthwork===true).flatMap(e=>nativeSurfaceRoadbed(e)?.sections||[]);
}
