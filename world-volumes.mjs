import {nativeHighwayAuxiliary,nativeEffectiveRoadReserve} from './road-highway-auxiliary.mjs';
import {nativeRoadReserve} from './road-cross-section.mjs';
import {cutHeight} from './world-cut-geometry.mjs';
import {roadTunnelVolumes,roadAccessCuts} from './road-tunnel-geometry.mjs';
import {pierVolume} from './bridge-support-geometry.mjs';
// Shared XYZ occupancy. Horizontal chunks select candidates; exact
// convex footprint / swept-road tests and vertical intervals decide overlap.
// The global Z envelope is broad phase only; individual adaptive curve
// pieces provide conservative local vertical bounds in the narrow phase.
import {createWorldIndex,worldPolygonBounds} from './world-space.mjs';
import {convexFootprintsOverlap,rectangleFootprint,NATIVE_ROAD_RESERVE} from './construction-space.mjs';
import {prepareRoadFootprint,roadIntersectsPolygon} from './road-clearance.mjs';
const EPS=1e-9;
export function validConvex(p){
 if(!Array.isArray(p)||p.length<3||p.length>64||p.some(v=>!v||![v.x,v.y].every(Number.isFinite)))return false;
 let sign=0;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],c=p[(i+2)%p.length],dx=b.x-a.x,dy=b.y-a.y;
  const t=dx*(c.y-b.y)-dy*(c.x-b.x);
  if(Math.abs(t)<EPS||sign&&Math.sign(t)!==sign)return false;
  sign=Math.sign(t);
 }
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];
  if(p.some(q=>sign*((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))< -EPS))return false;
 }
 return true;
}
function validInterval(zMin,zMax){return Number.isFinite(zMin)&&Number.isFinite(zMax)&&zMax-zMin>EPS;}
function intervalOverlap(a,b,clearance){
 return a.zMin<b.zMax+clearance-EPS&&b.zMin<a.zMax+clearance-EPS;
}
export function createWorldVolumeIndex(chunkSize){
 const index=createWorldIndex(chunkSize),records=new Map();
 function insert(id,record){
  if(typeof id!=='string'||!id||!validInterval(record.zMin,record.zMax))throw Error('Invalid world volume');
  const b={...record.bounds,zMin:record.zMin,zMax:record.zMax};
  index.set(id,b);records.set(id,{...record,bounds:b});return id;
 }
 function setPrism(id,{polygon,zMin,zMax,kind='structure'}={}){
  if(!validConvex(polygon))throw Error('Invalid convex volume footprint');
  const p=polygon.map(v=>({x:v.x,y:v.y}));
  return insert(id,{kind,polygon:p,zMin,zMax,bounds:worldPolygonBounds(p)});
 }
 function setRoad(id,{points,radius=NATIVE_ROAD_RESERVE,below=.08,above=.15,kind='road'}={}){
  if(!Array.isArray(points)||points.length!==4||points.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite))||![radius,below,above].every(Number.isFinite)||radius<=0||below<0||above<0||below+above<=EPS)throw Error('Invalid swept road volume');
  const p=points.map(v=>({...v})),shape=prepareRoadFootprint(p,radius);
  return insert(id,{kind,shape,below,above,zMin:Math.min(...p.map(v=>v.z))-below,zMax:Math.max(...p.map(v=>v.z))+above,bounds:shape.box});
 }
 function queryPrism({polygon,zMin,zMax,clearance=0,ignore=[],kinds=null}={}){
  if(!validConvex(polygon)||!validInterval(zMin,zMax)||!Number.isFinite(clearance)||clearance<0)throw Error('Invalid volume query');
  const q={zMin,zMax},bounds={...worldPolygonBounds(polygon),zMin:zMin-clearance,zMax:zMax+clearance},excluded=new Set(ignore);
  return index.query(bounds).filter(id=>{
   const r=records.get(id);
   if(excluded.has(id)||kinds&&!kinds.includes(r.kind)||!intervalOverlap(q,r,clearance))return false;
   return r.shape?r.shape.parts.some(part=>intervalOverlap(q,{zMin:part.zMin-r.below,zMax:part.zMax+r.above},clearance)&&roadIntersectsPolygon({box:part.box,radius:r.shape.radius,parts:[part]},polygon)):convexFootprintsOverlap(r.polygon,polygon);
  }).map(id=>{const {kind,zMin,zMax}=records.get(id);return {id,kind,zMin,zMax};});
 }
 function remove(id){records.delete(id);return index.remove(id);}
 return {setPrism,setRoad,queryPrism,remove};
}
// Match the existing native renderer's provisional building heights. The
// shared z unit corresponds to 27 isometric projection pixels, not meters.
export function nativeBuildingHeight(kind){return (kind==='park'?1:kind==='factory'?22:kind==='shop'?18:14)/27;}
// Read-only snapshot adapter. Lots reserve land near ground, not the entire
// air column. Legacy tile structures are intentionally not migrated yet.
export function nativeWorldVolumes(state){
 const volumes=createWorldVolumeIndex();
 for(const c of [...(state.worldCuts||[]),...roadAccessCuts(state)])volumes.setPrism(c.id,{polygon:c.polygon,zMin:Math.min(...c.polygon.map(p=>cutHeight(c,p.x,p.y)))-.05,zMax:c.top+.01,kind:'open-cut'});
 for(const v of roadTunnelVolumes(state))volumes.setPrism(v.id,v);
 for(const c of state.worldCavities||[])volumes.setPrism(c.id,{polygon:c.polygon,zMin:c.zMin,zMax:c.zMax,kind:'cavity'});
 const links=state.roadTopology?.nativeLinks||[],aux=nativeHighwayAuxiliary(links);
 for(const r of links){volumes.setRoad(r.id,{points:r.points,radius:nativeEffectiveRoadReserve(r,aux)});for(const [i,p] of (r.piers||[]).entries())volumes.setPrism(r.id+':pier:'+i,pierVolume(r.points,p));}
 for(const b of state.nativeBuildings||[]){
  const z=b.elevation/3;
  volumes.setPrism(b.id,{polygon:rectangleFootprint(b),zMin:z-.05,zMax:z+1/27+nativeBuildingHeight(b.kind),kind:'building'});
 }
 for(const p of state.nativeParcels||[]){
  const z=p.elevation/3;
  volumes.setPrism(p.id,{polygon:p.polygon,zMin:z-.05,zMax:z+.05,kind:'land'});
 }
 return volumes;
}
