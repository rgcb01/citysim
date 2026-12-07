// Automatic controls derived from actual native junction geometry.
// Durations use simulation minutes, not real-world signal timing.
const cache=new WeakMap(),EPS=1e-7;
export const NATIVE_SIGNAL_GREEN=12,NATIVE_SIGNAL_CLEARANCE=2,NATIVE_STOP_DWELL=.75;
export function nativeTrafficControls(network){
 if(!network?.junctions)return {junctions:new Map(),movements:new Map()};
 if(cache.has(network))return cache.get(network);
 const junctions=new Map(),movements=new Map(),incoming=new Map();
 for(const lane of network.lanes.values()){
  if(!incoming.has(lane.to))incoming.set(lane.to,new Map());
  const arms=incoming.get(lane.to);
  if(!arms.has(lane.edge))arms.set(lane.edge,[]);arms.get(lane.edge).push(lane.id);
 }
 for(const hub of network.junctions){
  if(hub.kind!=='intersection')continue;
  const arms=hub.arms.filter(a=>incoming.get(hub.id)?.has(a.id)).sort((a,b)=>a.id.localeCompare(b.id));
  if(arms.length<2)continue;
  const widest=Math.max(...hub.arms.map(a=>a.width)),major=new Set();
  const signal=(hub.arms.length>=4&&widest>=.48-EPS)||(hub.arms.length>=3&&widest>=.81-EPS);
  if(!signal){
   const wide=hub.arms.filter(a=>a.width>=widest-EPS);
   if(wide.length<hub.arms.length)wide.forEach(a=>major.add(a.id));
   else if(hub.arms.length===3){
    let best=-.85,pair=null;
    for(let i=0;i<hub.arms.length;i++)for(let j=i+1;j<hub.arms.length;j++){
     const a=hub.arms[i],b=hub.arms[j],dot=a.x*b.x+a.y*b.y;
     if(dot<best){best=dot;pair=[a.id,b.id];}
    }
    pair?.forEach(id=>major.add(id));
   }
  }
  const kind=signal?'signal':major.size?'priority':'all-stop';
  const approaches=new Map();
  arms.forEach((a,phase)=>approaches.set(a.id,{node:hub.id,edge:a.id,kind:signal?'signal':major.size?(major.has(a.id)?'priority':'yield'):'stop',phase,lanes:incoming.get(hub.id).get(a.id)}));
  const control={id:hub.id,kind,approaches,phases:arms.length,cycle:arms.length*(NATIVE_SIGNAL_GREEN+NATIVE_SIGNAL_CLEARANCE)};
  junctions.set(hub.id,control);
 }
 for(const c of network.connections){
  const control=junctions.get(c.node),lane=network.lanes.get(c.from),approach=control?.approaches.get(lane?.edge);
  if(approach)movements.set(c.id,{control,approach});
 }
 const result={junctions,movements};cache.set(network,result);return result;
}
export function nativeSignalState(control,approach,minute){
 if(approach.kind!=='signal')return null;
 const t=((minute%control.cycle)+control.cycle)%control.cycle,begin=approach.phase*(NATIVE_SIGNAL_GREEN+NATIVE_SIGNAL_CLEARANCE);
 return t>=begin-EPS&&t<begin+NATIVE_SIGNAL_GREEN-EPS?'green':'red';
}
export function nativeNextGreen(control,approach,minute){
 if(approach.kind!=='signal'||nativeSignalState(control,approach,minute)==='green')return minute;
 const t=((minute%control.cycle)+control.cycle)%control.cycle,begin=approach.phase*(NATIVE_SIGNAL_GREEN+NATIVE_SIGNAL_CLEARANCE);
 return minute+(begin-t+control.cycle)%control.cycle;
}
export const nativeApproachDwell=movement=>movement?.approach.kind==='stop'?NATIVE_STOP_DWELL:0;
export const nativeApproachRank=movement=>movement?.approach.kind==='yield'?1:0;
