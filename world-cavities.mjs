// Persistent sealed excavations. Heightfield remains the upper boundary;
// nonoverlapping convex prisms remove solid volume beneath it. This is not
// a tunnel mesh, portal, groundwater model, or playable road yet.
import {validConvex,createWorldVolumeIndex,nativeWorldVolumes} from './world-volumes.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {planWorldExcavation} from './world-foundation.mjs';
const MAX_CAVITIES=256,MIN_COVER=.25,EPS=1e-8;
export function validWorldCavities(state){
 const records=state.worldCavities;
 if(records===undefined)return state.nextWorldCavityId===undefined;
 if(!Array.isArray(records)||records.length>MAX_CAVITIES||!state.worldTerrain||!Number.isSafeInteger(state.nextWorldCavityId)||state.nextWorldCavityId<1)return false;
 const index=createWorldVolumeIndex(),ids=new Set(),raw={...state,worldCavities:[]};
 for(const c of records){
  if(!c||typeof c.id!=='string'||!/^wc:[1-9][0-9]*$/.test(c.id)||ids.has(c.id)||!Number.isSafeInteger(Number(c.id.slice(3)))||Number(c.id.slice(3))>=state.nextWorldCavityId||!validConvex(c.polygon)||!Number.isFinite(c.zMin)||!Number.isFinite(c.zMax)||c.zMin< -32||c.zMax-c.zMin<.1||!Number.isFinite(c.minCover)||c.minCover<MIN_COVER)return false;
  const p=inspectTerrainVolume(raw,c);
  if(p.error||p.minCover<c.minCover-EPS||p.solidVolume<p.volume-EPS||index.queryPrism(c).length)return false;
  ids.add(c.id);index.setPrism(c.id,c);
 }
 // Do not accept cavities that intersect the physical volumes of already
 // saved native structures. A surface structure at another Z is permitted.
 const occupied=nativeWorldVolumes(raw);
 return records.every(c=>!occupied.queryPrism(c).length);
}
export function planWorldCavity(state,{polygon,zMin,zMax,minCover=MIN_COVER}={}){
 const fail=error=>({error,cost:0});
 if(!state.worldTerrain)return fail('Initialize native world terrain first');
 if((state.worldCavities?.length||0)>=MAX_CAVITIES)return fail('Cavity capacity reached');
 if(!Number.isFinite(zMin)||!Number.isFinite(zMax)||zMin< -32||zMax-zMin<.1||!Number.isFinite(minCover)||minCover<MIN_COVER)return fail('Invalid sealed excavation dimensions');
 const next=state.nextWorldCavityId??1;
 if(!Number.isSafeInteger(next)||next<1||next>=Number.MAX_SAFE_INTEGER)return fail('Cavity identifier capacity reached');
 const p=planWorldExcavation(state,{polygon,zMin,zMax,minCover,mode:'buried'});
 if(p.error)return p;
 if(p.volume.cavityVolume>EPS||p.volume.solidVolume<p.volume.volume-EPS)return {...p,error:'Excavation requires previously solid terrain'};
 return {...p,cavity:{id:'wc:'+next,polygon:polygon.map(v=>({x:v.x,y:v.y})),zMin,zMax,minCover}};
}
export function excavateWorldCavity(state,options){
 const p=planWorldCavity(state,options);
 if(p.error)return p;
 state.worldCavities=[...(state.worldCavities||[]),p.cavity];
 state.nextWorldCavityId=(state.nextWorldCavityId??1)+1;
 state.money-=p.cost;
 return p;
}
