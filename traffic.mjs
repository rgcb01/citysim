// Rendering-only commute playback. Authoritative paths come from simulation.mjs.
export const MAX_VISIBLE_CARS=96;
const TILE_SECONDS=.65, DWELL_SECONDS=2.5;
const palette=['#e8d6a7','#b8d5e1','#dc9f88','#e5e6db','#93a9b4','#c8b6d6'];
export function commuterPool(state,limit=MAX_VISIBLE_CARS){
 const commuters=(state.citizens||[]).filter(c=>c.job!==null&&Array.isArray(c.route)&&c.route.length>1);
 const count=Math.min(commuters.length,Math.max(0,Math.floor(limit)));
 const selected=Array.from({length:count},(_,i)=>commuters[Math.floor(i*commuters.length/count)]);
 return {total:commuters.length,selected};
}
export function carPosition(c,seconds,N=24){
 const path=c.route;if(!path||path.length<2)return null;
 const steps=path.length-1,travel=steps*TILE_SECONDS,cycle=2*(travel+DWELL_SECONDS);
 const offset=((Math.imul(c.id,2654435761)>>>0)/4294967296)*cycle;
 const phase=((seconds+offset)%cycle+cycle)%cycle;
 let outbound=true,t;
 if(phase<travel)t=phase/TILE_SECONDS;
 else if(phase<travel+DWELL_SECONDS)return null;
 else if(phase<2*travel+DWELL_SECONDS){outbound=false;t=(phase-travel-DWELL_SECONDS)/TILE_SECONDS;}
 else return null;
 const i=Math.min(steps-1,Math.floor(t)),alpha=Math.min(1,t-i);
 const a=outbound?path[i]:path[steps-i],b=outbound?path[i+1]:path[steps-i-1];
 const ax=a%N+.5,ay=Math.floor(a/N)+.5,bx=b%N+.5,by=Math.floor(b/N)+.5,dx=bx-ax,dy=by-ay;
 if(Math.abs(dx)+Math.abs(dy)!==1)return null;
 // Right-hand lane: travel direction determines lateral offset.
 return {id:c.id,from:a,to:b,alpha,x:ax+dx*alpha-dy*.15,y:ay+dy*alpha+dx*.15,dx,dy,cell:alpha<.5?a:b,outbound,color:palette[c.id%palette.length]};
}
export function trafficFrame(pool,seconds,N=24){
 return pool.selected.map(c=>carPosition(c,seconds,N)).filter(Boolean);
}
