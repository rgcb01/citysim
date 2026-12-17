import {pierVolume,PIER_HALF} from './bridge-support-geometry.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {inspectTerrainEarthwork} from './world-terrain-volume.mjs';
import {convexFootprintsOverlap,parcelPolygon} from './construction-space.mjs';
import {worldPolygonBounds} from './world-space.mjs';
// Conservative maximum span from control polygon speed, not a physical
// stress simulation. Stable candidates shift around obstacles.
// ignore: road volumes a pier may touch (the deck it carries, when a
// connector re-plans piers under an existing deck).
export function planBridgePiers(state,points,{ignore=[]}={}){
 const lengthBound=3*Math.max(...points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y,p.z-points[i].z)));
 const count=Math.max(1,Math.ceil(lengthBound/3)),piers=[],index=nativeWorldVolumes(state);
 if(count>16)return {error:'Bridge requires too many supports'};
 for(let i=0;i<count;i++){
  let found=null;
  for(const offset of [0,-.15,.15,-.3,.3,-.4,.4]){
   const t=(i+.5+offset)/count,v=pierVolume(points,{t,zMin:0}),earth=inspectTerrainEarthwork(state,{polygon:v.polygon,level:0});
   if(earth.error)continue;
   const pier={t,zMin:earth.minHeight-.15},volume=pierVolume(points,pier);
   if(volume.zMax-volume.zMin<.1||volume.zMax-volume.zMin>8||index.queryPrism({...volume,clearance:.04,ignore}).length)continue;
   const b=worldPolygonBounds(volume.polygon),N=state.size;let blocked=false;
   for(let y=Math.floor(b.yMin);y<Math.ceil(b.yMax);y++)for(let x=Math.floor(b.xMin);x<Math.ceil(b.xMax);x++){
    const tile=state.tiles[y*N+x];
    if(!tile||((tile.kind||tile.zone||tile.urbanOwner!==undefined||tile.overpass||tile.wallEast||tile.wallSouth)&&convexFootprintsOverlap(volume.polygon,parcelPolygon(x,y))))blocked=true;
   }
   if(blocked)continue;
   found=pier;index.setPrism('candidate-pier:'+i,volume);break;
  }
  if(!found)return {error:'No unobstructed bridge support position'};
  piers.push(found);
 }
 // Jitter must not create excessive unsupported spans.
 const t=[0,...piers.map(p=>p.t),1];
 if(t.slice(1).some((p,i)=>(p-t[i])*lengthBound>5.4+1e-8))return {error:'Bridge support span exceeds limit'};
 const cost=Math.ceil(piers.reduce((sum,p)=>{const v=pierVolume(points,p);return sum+20+(v.zMax-v.zMin)*35;},0));
 return {error:null,piers,cost};
}
