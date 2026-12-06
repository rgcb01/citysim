import {validConvex,nativeWorldVolumes} from './world-volumes.mjs';
import {inspectTerrainEarthwork} from './world-terrain-volume.mjs';
import {cutHeight} from './world-cut-geometry.mjs';
import {convexFootprintsOverlap,parcelPolygon,nativeRoadObstacles,nativeBuildingObstacles,nativeParcelObstacles} from './construction-space.mjs';
import {worldPolygonBounds} from './world-space.mjs';
const EPS=1e-8,MAX_CUTS=128;
function normalized(polygon){
 if(!validConvex(polygon))return null;
 const p=polygon.map(v=>({x:v.x,y:v.y})),sign=p.reduce((s,v,i)=>{const q=p[(i+1)%p.length];return s+v.x*q.y-v.y*q.x;},0);
 return sign<0?p.reverse():p;
}
export function cutReservation(c){
 return {polygon:c.polygon,zMin:Math.min(...c.polygon.map(p=>cutHeight(c,p.x,p.y)))-.05,zMax:c.top+.01,kind:'open-cut'};
}
function inspect(state,{polygon,level,gradeX=0,gradeY=0}={}){
 const fail=error=>({error,cost:0});
 const p=normalized(polygon);
 if(!p||![level,gradeX,gradeY].every(Number.isFinite)||Math.hypot(gradeX,gradeY)>.35||!state.worldTerrain)return fail('Invalid open cut geometry');
 const b=worldPolygonBounds(p),N=state.size;
 if(b.xMin<0||b.yMin<0||b.xMax>N||b.yMax>N||b.xMax-b.xMin>32||b.yMax-b.yMin>32)return fail('Cut leaves world or exceeds size limit');
 if((state.worldCuts||[]).some(c=>convexFootprintsOverlap(c.polygon,p)))return fail('Cut overlaps existing excavation');
 const work=inspectTerrainEarthwork(state,{polygon:p,level,gradeX,gradeY});
 if(work.error)return fail(work.error);
 if(work.minDelta< -EPS||work.cut<=EPS||work.maxDelta>8)return fail('Cut must remove terrain without fill');
 const cut={polygon:p,level,gradeX,gradeY,top:work.maxHeight};
 if(Math.min(...p.map(v=>cutHeight(cut,v.x,v.y)))<work.waterLevel-EPS||work.wetArea>EPS)return fail('Cut requires drainage; only dry cuts supported');
 const reserve=cutReservation(cut);
 if(nativeWorldVolumes(state).queryPrism(reserve).length||nativeRoadObstacles(state,p).length||nativeBuildingObstacles(state,p).length||nativeParcelObstacles(state,p).length)return fail('Cut intersects occupied construction');
 for(let y=Math.floor(b.yMin);y<Math.ceil(b.yMax);y++)for(let x=Math.floor(b.xMin);x<Math.ceil(b.xMax);x++){
  const t=state.tiles[y*N+x];
  if(t&&(t.kind||t.zone||t.urbanOwner!==undefined||t.overpass||t.roadDeck||t.wallEast||t.wallSouth||t.terrain==='water')&&convexFootprintsOverlap(p,parcelPolygon(x,y)))return fail('Cut intersects protected land');
 }
 return {error:null,cut,work,cost:Math.ceil(work.cut*30)};
}
export function planWorldOpenCut(state,options){
 const p=inspect(state,options);if(p.error)return p;
 const next=state.nextWorldCutId??1;
 if((state.worldCuts?.length||0)>=MAX_CUTS||!Number.isSafeInteger(next)||next<1||next>=Number.MAX_SAFE_INTEGER)return {error:'Open cut capacity reached',cost:0};
 if(!Number.isFinite(state.money)||state.money<p.cost)return {...p,error:'Not enough funds'};
 return {...p,cut:{...p.cut,id:'cut:'+next}};
}
export function applyWorldOpenCut(state,options){
 const p=planWorldOpenCut(state,options);if(p.error)return p;
 state.worldCuts=[...(state.worldCuts||[]),p.cut];
 state.nextWorldCutId=(state.nextWorldCutId??1)+1;
 state.worldTerrain={...state.worldTerrain,revision:state.worldTerrain.revision+1};
 state.money-=p.cost;return p;
}
export function validWorldCuts(state){
 if(state.worldCuts===undefined)return state.nextWorldCutId===undefined;
 if(!state.worldTerrain||!Array.isArray(state.worldCuts)||state.worldCuts.length>MAX_CUTS||!Number.isSafeInteger(state.nextWorldCutId)||state.nextWorldCutId<1)return false;
 const raw={...state,worldCuts:[]},ids=new Set();
 for(const c of state.worldCuts){
  if(!c||typeof c.id!=='string'||!/^cut:[1-9][0-9]*$/.test(c.id)||!Number.isSafeInteger(Number(c.id.slice(4)))||Number(c.id.slice(4))>=state.nextWorldCutId||ids.has(c.id))return false;
  const p=inspect(raw,c);
  if(p.error||!Number.isFinite(c.top)||Math.abs(c.top-p.cut.top)>EPS||c.polygon.some((v,i)=>v.x!==p.cut.polygon[i].x||v.y!==p.cut.polygon[i].y))return false;
  ids.add(c.id);raw.worldCuts.push(c);
 }
 return true;
}
