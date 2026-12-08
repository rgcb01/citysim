import {nativeSection,nativeRoadReserve,nativeOneWay} from './road-cross-section.mjs';
import {cubicMotionPoint,makeMotionCurve} from './road-motion.mjs';
const cache=new WeakMap(),EPS=1e-8;
// Only derive auxiliary lanes where a directed access meets a through
// motorway. The widened corridor is reserved conservatively on both
// sides for collision tests; asphalt itself widens on the access side.
export function nativeHighwayAuxiliary(links){
 if(cache.has(links))return cache.get(links);
 const nodes=new Map(),result=new Map();
 for(const e of links)if(!e.profile)for(const atStart of [true,false]){
  const id=atStart?e.from:e.to;
  if(!nodes.has(id))nodes.set(id,[]);
  nodes.get(id).push({e,atStart});
 }
 for(const [node,arms] of nodes){
  const highway=arms.filter(a=>a.e.section==='highway');
  if(!highway.some(a=>a.atStart)||!highway.some(a=>!a.atStart))continue;
  for(const access of arms.filter(a=>a.e.section!=='highway'&&nativeOneWay(a.e)&&!a.e.earthwork)){
   const type=access.atStart?'exit':'entrance';
   const branch=cubicMotionPoint(access.e.points,access.atStart?0:1);
   const bx=branch.dx*(access.atStart?1:-1),by=branch.dy*(access.atStart?1:-1);
   for(const {e,atStart} of highway.filter(a=>a.atStart!==access.atStart)){
    if(e.earthwork||e.points.some(p=>Math.abs(p.z-e.points[0].z)>EPS))continue;
    const length=makeMotionCurve(e.points).length;
    if(length<3)continue;
    const v=cubicMotionPoint(e.points,atStart?0:1),dot=v.dx*branch.dx+v.dy*branch.dy,cross=v.dx*by-v.dy*bx;
    if(dot<=0||Math.abs(cross)<EPS)continue;
    const side=Math.sign(cross),span=Math.min(3.2,length*.85),lane={node,access:access.e.id,type,atStart,side,span,length,width:nativeSection(e).laneWidth};
    if(!result.has(e.id))result.set(e.id,[]);
    const list=result.get(e.id);if(!list.some(a=>a.atStart===atStart&&a.side===side))list.push(lane);
   }
  }
 }
 cache.set(links,result);return result;
}
export function nativeEffectiveRoadReserve(link,auxiliary){
 return nativeRoadReserve(link)+(auxiliary?.get(link.id)?.length?nativeSection(link).laneWidth:0);
}
export function auxiliaryWidths(lanes,t,length){
 let left=0,right=0;
 for(const a of lanes||[]){
  const distance=(a.atStart?t:1-t)*length,u=Math.max(0,Math.min(1,(a.span-distance)/(a.span*.55))),w=a.width*u*u*(3-2*u);
  if(a.side>0)left=Math.max(left,w);else right=Math.max(right,w);
 }
 return {left,right};
}
