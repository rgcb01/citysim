import {nativeSection,nativeOneWay} from './road-cross-section.mjs';
import {nativeJunctionGeometry} from './road-native-junctions.mjs';
import {graphRoadSampler} from './road-geometry.mjs';
// Derived surface-lane network. World y increases south: +normal is
// the right side in the direction of travel. Lane 0 is the outer lane.
// No save schema changes and no changes to the commuter router yet.
const cache=new WeakMap(),EPS=1e-8;
function directionAt(lane,t){
 const p=lane.sample(t),sign=lane.reverse?-1:1;
 return {x:p.ny*sign,y:-p.nx*sign};
}
export function sampleNativeLane(lane,fraction){
 const t=lane.start+(lane.end-lane.start)*Math.max(0,Math.min(1,fraction)),p=lane.sample(t);
 return {x:p.x+p.nx*lane.offset,y:p.y+p.ny*lane.offset,z:p.z};
}
function classify(a,b){
 const cross=a.x*b.y-a.y*b.x,dot=a.x*b.x+a.y*b.y;
 const angle=Math.atan2(cross,dot);
 if(Math.abs(angle)>Math.PI*5/6)return null;
 return Math.abs(angle)<=Math.PI/6?'straight':angle>0?'right':'left';
}
function connector(a,b,node,turn,taper){
 const p=sampleNativeLane(a,1),q=sampleNativeLane(b,0),u=directionAt(a,a.end),v=directionAt(b,b.start);
 const h=taper?Math.abs((q.x-p.x)*u.x+(q.y-p.y)*u.y)/3:Math.hypot(q.x-p.x,q.y-p.y)/3;
 return {id:a.id+'>'+b.id,node,from:a.id,to:b.id,turn,points:[p,{x:p.x+u.x*h,y:p.y+u.y*h,z:p.z},{x:q.x-v.x*h,y:q.y-v.y*h,z:q.z},q]};
}
function nearestRank(index,fromCount,toCount){
 if(toCount===1||fromCount===1)return 0;
 return Math.round(index*(toCount-1)/(fromCount-1));
}
export function nativeLaneNetwork(links){
 if(cache.has(links))return cache.get(links);
 const geometry=nativeJunctionGeometry(links),taperNodes=new Set(geometry.hubs.filter(h=>h.taper).map(h=>h.id)),lanes=new Map(),nodes=new Map(),connections=[],outgoing=new Map();
 function endpoint(id){if(!nodes.has(id))nodes.set(id,{incoming:new Map(),outgoing:new Map()});return nodes.get(id);}
 for(const e of links){
  if(e.profile)continue;
  const section=nativeSection(e),oneWay=nativeOneWay(e),count=oneWay?section.lanes:section.lanes/2;
  const trim=geometry.trims.get(e.id),lo=Math.min(.45,trim?.start??0),hi=Math.max(.55,trim?.end??1);
  const horizontal=graphRoadSampler(e.points,0,0,e.points[0].z,e.points[3].z);
  const planar=t=>{const p=horizontal(t),q=1-t,z=q*q*q*e.points[0].z+3*q*q*t*e.points[1].z+3*q*t*t*e.points[2].z+t*t*t*e.points[3].z;return {...p,z};};
  for(const reverse of oneWay?[false]:[false,true]){
   const from=reverse?e.to:e.from,to=reverse?e.from:e.to,group=e.id+(reverse?':r':':f'),list=[];
   for(let rank=0;rank<count;rank++){
    const offset=(section.halfWidth-(rank+.5)*section.laneWidth)*(reverse?-1:1);
    const lane={id:group+':'+rank,edge:e.id,from,to,rank,count,reverse,offset,start:reverse?hi:lo,end:reverse?lo:hi,sample:planar,tapers:geometry.tapers.get(e.id)||[]};
    lanes.set(lane.id,lane);outgoing.set(lane.id,[]);list.push(lane);
   }
   endpoint(from).outgoing.set(group,list);endpoint(to).incoming.set(group,list);
  }
 }
 function add(a,b,node,turn){
  if(outgoing.get(a.id).some(c=>c.to===b.id))return;
  const c=connector(a,b,node,turn,taperNodes.has(node));connections.push(c);outgoing.get(a.id).push(c);
 }
 const turnLanes=new Map(),byId=new Map(links.map(e=>[e.id,e]));
 for(const [node,groups] of nodes){
  for(const incoming of groups.incoming.values()){
   const a=incoming[0],road=byId.get(a.edge);
   if(road?.section!=='arterial'||incoming.length<3||Math.hypot(road.points[3].x-road.points[0].x,road.points[3].y-road.points[0].y)<3)continue;
   const exits=[...groups.outgoing.values()].filter(list=>list[0].edge!==a.edge),directions=new Set(exits.map(list=>classify(directionAt(a,a.reverse?0:1),directionAt(list[0],list[0].reverse?1:0))).filter(Boolean));
   if(exits.some(list=>byId.get(list[0].edge)?.section==='highway')||!directions.has('straight')||directions.size<2)continue;
   if(directions.has('right'))turnLanes.set(incoming[0].id,'right');
   if(directions.has('left'))turnLanes.set(incoming.at(-1).id,'left');
   for(const lane of incoming)if(!turnLanes.has(lane.id))turnLanes.set(lane.id,'straight');
  }
  for(const incoming of groups.incoming.values())for(const exit of groups.outgoing.values()){
   const a=incoming[0],b=exit[0];
   if(a.edge===b.edge)continue; // no automatic U-turn on same alignment
   const turn=classify(directionAt(a,a.reverse?0:1),directionAt(b,b.reverse?1:0));
   if(!turn)continue;
   if(turn==='right'){add(a,b,node,turn);continue;}
   if(turn==='left'){add(incoming.at(-1),exit.at(-1),node,turn);continue;}
   // Lane-count changes are explicit merges/splits. Match curb-to-center
   // ranks, preserving every lane on both sides of a straight movement.
   const through=incoming.filter(lane=>!turnLanes.has(lane.id)||turnLanes.get(lane.id)==='straight');
   for(const [i,lane] of through.entries())add(lane,exit[nearestRank(i,through.length,exit.length)],node,turn);
   for(const lane of exit)add(through[nearestRank(lane.rank,exit.length,through.length)],lane,node,turn);
  }
 }
 const result={lanes,connections,outgoing,turnLanes,junctions:geometry.hubs};cache.set(links,result);return result;
}
export function nativeLaneRoute(network,from,to){
 if(!network.lanes.has(from)||!network.lanes.has(to))return null;
 const prev=new Map([[from,null]]),queue=[from];
 for(let i=0;i<queue.length;i++){
  const id=queue[i];
  if(id===to){const path=[];for(let k=id;k!==null;k=prev.get(k))path.push(k);return path.reverse();}
  for(const c of network.outgoing.get(id)||[])if(!prev.has(c.to)){prev.set(c.to,id);queue.push(c.to);}
 }
 return null;
}
