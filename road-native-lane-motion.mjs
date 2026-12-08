import {makeMotionChain,makeMotionCurve} from './road-motion.mjs';
// Plan only complete native surface routes. Unsupported mixed/vertical
// routes retain their existing motion instead of jumping between models.
const EPS=1e-7,cache=new WeakMap();
const groupKey=p=>p.edge+(p.reverse?':r':':f');
function sampledMotion(points){
 const parts=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],d=Math.hypot(b.x-a.x,b.y-a.y);
  if(d<EPS)continue;
  const mix=t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
  parts.push({points:[a,mix(1/3),mix(2/3),b],distances:[0,d],length:d});
 }
 return makeMotionChain(parts);
}
function lanePoint(lane,t){
 const p=lane.sample(t);
 return {x:p.x+p.nx*lane.offset,y:p.y+p.ny*lane.offset,z:p.z};
}
function slice(curve,lo,hi){
 // The sampler uses the original arc-length coordinates; adjacent windows
 // share exactly the same position, including at intermediate road ports.
 return {window:curve,lo,hi,length:(hi-lo)*curve.length};
}
function plan(network,transitions,seed){
 if(!network||!transitions.length||transitions.some(t=>!t?.lanePieces?.length))return null;
 const groups=[];
 for(const [segment,t] of transitions.entries())for(const piece of t.lanePieces){
  const key=groupKey(piece),last=groups.at(-1);
  if(last?.key===key&&Math.abs(last.t1-piece.t0)<EPS){
   last.t1=piece.t1;last.parts.push({...piece,segment});last.length+=piece.length;
  }else groups.push({key,t0:piece.t0,t1:piece.t1,length:piece.length,parts:[{...piece,segment}]});
 }
 const options=new Map();
 for(const lane of network.lanes.values()){
  const key=lane.edge+(lane.reverse?':r':':f');
  if(!options.has(key))options.set(key,[]);options.get(key).push(lane);
 }
 // Work backwards so each selected lane can legally reach the next road.
 const possible=Array(groups.length),next=Array(groups.length);
 for(let i=groups.length-1;i>=0;i--){
  const candidates=options.get(groups[i].key)||[],choices=new Map();
  if(i===groups.length-1)possible[i]=candidates;
  else{
   const exits=new Set(possible[i+1].map(l=>l.id));
   possible[i]=candidates.filter(l=>{
    const links=(network.outgoing.get(l.id)||[]).filter(c=>exits.has(c.to));
    if(links.length)choices.set(l.id,links);return links.length>0;
   });
  }
  next[i]=choices;if(!possible[i].length)return null;
 }
 const chosen=[],turns=[],turnLinks=[];let lane=possible[0][seed%possible[0].length];
 for(let i=0;i<groups.length;i++){
  chosen.push(lane);
  if(i<groups.length-1){
   const choices=next[i].get(lane.id),c=choices[seed%choices.length];
   turns.push(makeMotionCurve(c.points));turnLinks.push(c);lane=network.lanes.get(c.to);
  }
 }
 const bySegment=transitions.map(()=>[]),ranks=transitions.map(()=>null),laneIds=transitions.map(()=>[]),events=new Map(),segmentLengths=transitions.map(()=>0);
 for(let i=0;i<groups.length;i++){
  const g=groups[i],lane=chosen[i],start=i?lane.start:g.t0,end=i<groups.length-1?lane.end:g.t1;
  const sign=lane.reverse?-1:1;
  // A trip beginning or ending inside a merge envelope cannot safely
  // select an unmerged lane. Keep the previous centerline-access motion.
  if(lane.tapers?.some(t=>t.atStart?Math.min(start,end)<t.t-EPS:Math.max(start,end)>t.t+EPS))return null;
  if((end-start)*sign<-EPS||(start-g.t0)*sign<-EPS||(g.t1-end)*sign<-EPS)return null;
  const pieces=[];
  if(i&&turns[i-1].length>EPS)pieces.push(slice(turns[i-1],.5,1));
  const pts=Array.from({length:Math.max(2,Math.ceil(Math.abs(end-start)*64)+1)},(_,j)=>j);
  const road=sampledMotion(pts.map(j=>lanePoint(lane,start+(end-start)*j/(pts.length-1))));
  if(road.length>EPS)pieces.push(road);
  if(i<turns.length&&turns[i].length>EPS)pieces.push(slice(turns[i],0,.5));
  if(!pieces.length||g.length<EPS)return null;
  const motion=makeMotionChain(pieces);let position=0;
  const windows=[];
  if(i&&turns[i-1].length>EPS)windows.push({index:i-1,lo:0,hi:turns[i-1].length/2});
  if(i<turns.length&&turns[i].length>EPS)windows.push({index:i,lo:motion.length-turns[i].length/2,hi:motion.length});
  for(const part of g.parts){
   const lo=position/g.length;position+=part.length;
   const hi=Math.min(1,position/g.length);
   const piece=slice(motion,lo,hi),segment=part.segment,base=segmentLengths[segment];
   for(const w of windows){
    const left=Math.max(lo*motion.length,w.lo),right=Math.min(hi*motion.length,w.hi);
    if(right-left<=EPS)continue;
    const start={segment,distance:base+left-lo*motion.length},end={segment,distance:base+right-lo*motion.length};
    const c=turnLinks[w.index],old=events.get(w.index);
    if(old)old.end=end;else events.set(w.index,{id:c.id,node:c.node,start,end});
   }
   bySegment[segment].push(piece);segmentLengths[segment]+=piece.length;
   if(ranks[part.segment]===null)ranks[part.segment]=lane.rank;
   if(!laneIds[part.segment].includes(lane.id))laneIds[part.segment].push(lane.id);
  }
 }
 const fraction=point=>({segment:point.segment,fraction:Math.max(0,Math.min(1,point.distance/(segmentLengths[point.segment]||1)))});
 return {motions:bySegment.map(parts=>makeMotionChain(parts)),ranks,laneIds,events:[...events.values()].map(e=>({...e,start:fraction(e.start),end:fraction(e.end)}))};
}
export function nativeLaneMotionPlan(network,transitions,seed=0){
 if(!network||!transitions.length||transitions.some(t=>!t?.lanePieces?.length))return null;
 let plans=cache.get(network);if(!plans){plans=new Map();cache.set(network,plans);}
 // All current cross sections have at most four lanes per direction;
 // 12 is a common multiple and bounds the number of cached variants.
 seed=(seed>>>0)%12;
 const key=seed+':'+JSON.stringify(transitions.map(t=>t.lanePieces.map(p=>[p.edge,p.reverse,p.t0,p.t1])));
 if(plans.has(key))return plans.get(key);
 const result=plan(network,transitions,seed);
 if(plans.size<512)plans.set(key,result);
 return result;
}
