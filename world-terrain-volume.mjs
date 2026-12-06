import {roadGalleryVolumes} from './road-tunnel-geometry.mjs';
import {roadTunnelVolumes} from './road-tunnel-geometry.mjs';
// Exact intersection of a convex vertical prism with the piecewise-planar
// heightfield. Clip triangles in XY first, then integrate linear heights
// over the clipped polygons. Terrain is solid below the surface; the static
// water plane fills only the space above terrain and below water level.
import {createWorldSurface,worldPolygonBounds} from './world-space.mjs';
import {validConvex} from './world-volumes.mjs';
const EPS=1e-9;
function area(p){
 return Math.abs(p.reduce((s,v,i)=>{const q=p[(i+1)%p.length];return s+v.x*q.y-v.y*q.x;},0))/2;
}
function clip(poly,distance){
 const out=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),inside=da>=0,next=db>=0;
  if(inside)out.push(a);
  if(inside!==next){const t=da/(da-db);out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});}
 }
 return out;
}
function clipFootprint(triangle,polygon,sign){
 let p=triangle;
 for(let i=0;i<polygon.length&&p.length>=3;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length];
  p=clip(p,q=>sign*((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x)));
 }
 return p;
}
// Integral of max(height-level,0) over a linear terrain polygon.
function positiveHeightIntegral(poly,level){
 const p=clip(poly,v=>v.z-level);
 let volume=0;
 for(let i=1;i+1<p.length;i++){
  const t=[p[0],p[i],p[i+1]];
  volume+=area(t)*t.reduce((s,v)=>s+Math.max(0,v.z-level),0)/3;
 }
 return volume;
}
function solidBetween(p,lo,hi){
 return hi>lo?Math.max(0,positiveHeightIntegral(p,lo)-positiveHeightIntegral(p,hi)):0;
}
// Exact proposed cut and fill to a horizontal plane. This is a planning
// integral; a separate terrain operation must implement the cut/fill.
export function inspectTerrainEarthwork(state,{polygon,level,gradeX=0,gradeY=0}={}){
 const plane=p=>level+gradeX*p.x+gradeY*p.y;
 if(!validConvex(polygon)||![level,gradeX,gradeY].every(Number.isFinite))return {error:'Invalid earthwork footprint'};
 const bounds=worldPolygonBounds(polygon),n=state.size;
 if(bounds.xMin<0||bounds.yMin<0||bounds.xMax>n||bounds.yMax>n)return {error:'Footprint leaves the world'};
 const surface=createWorldSurface(state),sign=Math.sign(polygon.reduce((s,v,i)=>{const q=polygon[(i+1)%polygon.length];return s+v.x*q.y-v.y*q.x;},0));
 let footprintArea=0,cut=0,fill=0,minHeight=Infinity,maxHeight=-Infinity,wetArea=0,minDelta=Infinity,maxDelta=-Infinity,terrainIntegral=0;
 const waterLevel=surface.sample(0,0).waterLevel;
 for(let y=Math.floor(bounds.yMin);y<Math.ceil(bounds.yMax);y++)for(let x=Math.floor(bounds.xMin);x<Math.ceil(bounds.xMax);x++){
  const cell=surface.cellTriangles(x,y);
  for(const triangle of cell.triangles){
   const p=clipFootprint(triangle,polygon,sign),a=area(p);
   if(a<=EPS)continue;
   footprintArea+=a;
   for(const v of p){minHeight=Math.min(minHeight,v.z);maxHeight=Math.max(maxHeight,v.z);}
   const relative=p.map(v=>({...v,z:v.z-plane(v)}));
   for(const v of relative){minDelta=Math.min(minDelta,v.z);maxDelta=Math.max(maxDelta,v.z);}
   cut+=positiveHeightIntegral(relative,0);
   fill+=positiveHeightIntegral(relative.map(v=>({...v,z:-v.z})),0);
   terrainIntegral+=positiveHeightIntegral(p,0)-positiveHeightIntegral(p.map(v=>({...v,z:-v.z})),0);
   if(cell.material==='water')wetArea+=area(clip(p,v=>waterLevel-v.z));
   else if(p.some(v=>v.z<waterLevel-EPS))wetArea+=area(clip(p,v=>waterLevel-v.z));
  }
 }
 if(footprintArea<=EPS)return {error:'Degenerate earthwork footprint'};
 return {error:null,footprintArea,cut,fill,minHeight,maxHeight,meanHeight:terrainIntegral/footprintArea,minDelta,maxDelta,wetArea,waterLevel};
}
export function inspectTerrainVolume(state,{polygon,zMin,zMax}={},surfaceOverride=null){
 const fail=error=>({error});
 if(!validConvex(polygon)||!Number.isFinite(zMin)||!Number.isFinite(zMax)||zMax-zMin<=EPS)return fail('Invalid terrain volume');
 const bounds=worldPolygonBounds(polygon),n=state.size;
 if(bounds.xMin<0||bounds.yMin<0||bounds.xMax>n||bounds.yMax>n)return fail('Volume leaves the world');
 const surface=surfaceOverride??createWorldSurface(state),sign=Math.sign(polygon.reduce((s,v,i)=>{const q=polygon[(i+1)%polygon.length];return s+v.x*q.y-v.y*q.x;},0));
 const waterLevel=surface.sample(0,0).waterLevel;
 let footprintArea=0,solidVolume=0,waterVolume=0,minHeight=Infinity,maxHeight=-Infinity;
 for(let y=Math.floor(bounds.yMin);y<Math.ceil(bounds.yMax);y++)for(let x=Math.floor(bounds.xMin);x<Math.ceil(bounds.xMax);x++){
  for(const triangle of surface.cellTriangles(x,y).triangles){
   const p=clipFootprint(triangle,polygon,sign),a=area(p);
   if(a<=EPS)continue;
   footprintArea+=a;
   for(const v of p){minHeight=Math.min(minHeight,v.z);maxHeight=Math.max(maxHeight,v.z);}
   solidVolume+=solidBetween(p,zMin,zMax);
   const wetTop=Math.min(zMax,waterLevel);
   if(wetTop>zMin)waterVolume+=Math.max(0,a*(wetTop-zMin)-solidBetween(p,zMin,wetTop));
  }
 }
 if(footprintArea<=EPS)return fail('Degenerate terrain volume');
 // The three volume classes partition the entire clipped prism.
 const volume=footprintArea*(zMax-zMin);
 solidVolume=Math.min(volume,Math.max(0,solidVolume));
 waterVolume=Math.min(volume-solidVolume,Math.max(0,waterVolume));
 // Buried excavations are disjoint, fully covered convex prisms. Their
 // intersection with the query removes solid material without changing
 // the ground surface or introducing water into a sealed cavity.
 let cavityVolume=0;
 for(const cavity of [...(state.worldCavities||[]),...roadTunnelVolumes(state)]){
  const height=Math.min(zMax,cavity.zMax)-Math.max(zMin,cavity.zMin);
  if(height<=EPS)continue;
  const sign=Math.sign(cavity.polygon.reduce((sum,v,i)=>{const q=cavity.polygon[(i+1)%cavity.polygon.length];return sum+v.x*q.y-v.y*q.x;},0));
  cavityVolume+=area(clipFootprint(polygon.map(v=>({...v,z:0})),cavity.polygon,sign))*height;
 }
 for(const g of roadGalleryVolumes(state)){
  if(g.zMax<=zMin||g.zMin>=zMax)continue;
  const p=clipFootprint(polygon.map(v=>({...v,z:0})),g.polygon,1);
  const floor=p.map(v=>({...v,z:g.level+g.gradeX*v.x+g.gradeY*v.y}));
  const roof=floor.map(v=>({...v,z:v.z+g.height}));
  cavityVolume+=Math.max(0,solidBetween(roof,zMin,zMax)-solidBetween(floor,zMin,zMax));
 }
 cavityVolume=Math.min(solidVolume,Math.max(0,cavityVolume));solidVolume-=cavityVolume;
 const airVolume=Math.max(0,volume-solidVolume-waterVolume);
 const relation=maxHeight<=zMin+EPS?(Math.abs(maxHeight-zMin)<=EPS?'contact':'above'):minHeight>=zMax-EPS?(Math.abs(minHeight-zMax)<=EPS?'buried-contact':'buried'):'intersecting';
 return {error:null,relation,footprintArea,volume,solidVolume,waterVolume,airVolume,cavityVolume,minHeight,maxHeight,minGroundClearance:zMin-maxHeight,minCover:minHeight-zMax};
}
