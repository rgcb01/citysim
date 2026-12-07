import {nativeTrafficControls,nativeNextGreen,nativeApproachDwell,nativeApproachRank} from './road-native-controls.mjs';
import {makeMotionCurve,sampleMotionCurve} from './road-motion.mjs';
// A bounded, deterministic daily reservation model, independent of rendering.
// Connector proximity is a conservative sampled centerline test, not rigid
// body physics. Distinct movements that are sufficiently far apart can overlap.
const cache=new WeakMap(),EPS=1e-8,HEADWAY=.65;
function samples(c){
 const curve=makeMotionCurve(c.points),n=Math.max(1,Math.ceil(curve.length/.045));
 return Array.from({length:n+1},(_,i)=>sampleMotionCurve(curve,i/n));
}
export function nativeMovementConflicts(network){
 if(!network)return new Map();
 if(cache.has(network))return cache.get(network);
 const groups=new Map(),conflicts=new Map();
 for(const c of network.connections){
  if(!groups.has(c.node))groups.set(c.node,[]);groups.get(c.node).push({c,points:samples(c)});
  conflicts.set(c.id,new Set([c.id]));
 }
 for(const list of groups.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const {c:a,points:p}=list[i],{c:b,points:q}=list[j];
  if(a.from!==b.from&&a.to!==b.to&&!p.some(v=>q.some(w=>Math.hypot(v.x-w.x,v.y-w.y)<.21)))continue;
  conflicts.get(a.id).add(b.id);conflicts.get(b.id).add(a.id);
 }
 cache.set(network,conflicts);return conflicts;
}
function eventOffset(trip,point){
 const i=point.segment,begin=i?trip.segmentEnds[i-1]:trip.start;
 const motion=trip.segmentMotion?.[i]??trip.segmentEnds[i]-begin,wait=trip.segmentWait?.[i]||0;
 return begin-trip.start+motion*point.fraction+(point.fraction>.8?wait:0);
}
// Convert actual clock time to the original retimed trajectory clock.
export function nativeReservationClock(trip,minute){
 let elapsed=0;
 for(const hold of trip.nativeHolds||[]){
  if(minute<hold.start)break;
  if(minute<hold.end)return {minute:hold.start-elapsed,queued:true};
  elapsed+=hold.end-hold.start;
 }
 return {minute:minute-elapsed,queued:false};
}
export function reserveNativeMovements(routines,network){
 if(!network||!routines.some(r=>r.trips.some(t=>t.nativeEvents?.length)))return {routines,reservations:[],delay:0};
 const controls=nativeTrafficControls(network),conflicts=nativeMovementConflicts(network),until=new Map(),reservations=[],result=routines.map(r=>({...r,trips:[]})),heap=[];
 let delay=0;
 const less=(a,b)=>a.ready<b.ready||a.ready===b.ready&&(a.rank<b.rank||a.rank===b.rank&&(a.id<b.id||a.id===b.id&&a.index<b.index));
 function schedule(x){const e=x.events[x.eventIndex],movement=controls.movements.get(e.id);x.arrival=x.trip.start+e.at+x.wait;x.ready=x.arrival+nativeApproachDwell(movement);x.rank=nativeApproachRank(movement);push(x);}
 function push(x){let i=heap.length;heap.push(x);while(i){const p=(i-1)>>1;if(!less(x,heap[p]))break;heap[i]=heap[p];i=p;}heap[i]=x;}
 function pop(){const root=heap[0],x=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],x))break;heap[i]=heap[j];i=j;}heap[i]=x;}return root;}
 function nextTrip(index,tripIndex,previousEnd){
  const r=routines[index],target=result[index];
  for(let i=tripIndex;i<r.trips.length;i++){
   const t=r.trips[i],dwell=t.purpose==='home'&&r.trips[i-1]?.purpose==='shopping'?45:0,start=Math.max(t.start,previousEnd+dwell),shift=start-t.start;
   const trip={...t,start,end:t.end+shift,...(t.segmentEnds?{segmentEnds:t.segmentEnds.map(x=>x+shift)}:{})};
   const events=(trip.nativeEvents||[]).map(e=>({...e,at:eventOffset(trip,e.start),leave:eventOffset(trip,e.end)})).filter(e=>conflicts.has(e.id)&&e.leave>e.at+EPS).sort((a,b)=>a.at-b.at);
   if(events.length){schedule({index,id:r.citizen?.id??index,tripIndex:i,trip,events,eventIndex:0,wait:0,holds:[]});return;}
   target.trips.push(trip);previousEnd=trip.end;
  }
 }
 for(let i=0;i<routines.length;i++)nextTrip(i,0,0);
 while(heap.length){
  const x=pop(),e=x.events[x.eventIndex];let release=x.ready;
  for(const id of conflicts.get(e.id))release=Math.max(release,until.get(id)??-Infinity);
  const movement=controls.movements.get(e.id);
  if(movement)release=nativeNextGreen(movement.control,movement.approach,release);
  // Do not claim a future slot while another eligible approach could use it.
  if(release>x.ready+EPS){x.ready=release;push(x);continue;}
  const wait=release-x.arrival,exit=release+e.leave-e.at;
  until.set(e.id,exit+HEADWAY);
  reservations.push({id:e.id,node:e.node,citizen:x.id,arrival:x.arrival,start:release,end:exit,wait,control:movement?.approach.kind??'uncontrolled'});
  if(wait>EPS){x.holds.push({start:x.arrival,end:release,id:e.id});x.wait+=wait;delay+=wait;}
  x.eventIndex++;
  if(x.eventIndex<x.events.length){schedule(x);continue;}
  const t={...x.trip,end:x.trip.end+x.wait,delay:(x.trip.delay||0)+x.wait,nativeHolds:x.holds,nativeDelay:x.wait};
  result[x.index].trips.push(t);nextTrip(x.index,x.tripIndex+1,t.end);
 }
 return {routines:result,reservations,delay};
}
