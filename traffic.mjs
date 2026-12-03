// Daily routines are deterministic from the citizen identity and current assigned roads.
export const MAX_VISIBLE_CARS=96;
export const DAY_SECONDS=32;
const palette=['#e8d6a7','#b8d5e1','#dc9f88','#e5e6db','#93a9b4','#c8b6d6'];
const travelMinutes=path=>Math.min(90,Math.max(8,(path.length-1)*14));
function offset(id,salt,range){return (Math.imul(id+salt,2654435761)>>>0)%range;}
export function dailyRoutine(c){
 const work=Number.isInteger(c.job)&&c.route?.length>0,shop=Number.isInteger(c.shop)&&c.shoppingRoute?.length>0&&(c.id%3===0||!work);
 const trips=[];
 const add=(purpose,path,departure,reverse=false)=>{const duration=travelMinutes(path);trips.push({purpose,path:reverse?[...path].reverse():path,start:departure,end:departure+duration});return departure+duration;};
 if(work){const depart=390+offset(c.id,13,90),arrive=add('work',c.route,depart);add('home',c.route,Math.max(arrive+480,960+offset(c.id,91,90)),true);}
 if(shop){const depart=work?1170+offset(c.id,7,35):600+offset(c.id,7,120);const arrive=add('shopping',c.shoppingRoute,depart);add('home',c.shoppingRoute,arrive+45,true);}
 return trips.sort((a,b)=>a.start-b.start);
}
export function routineAt(c,minute,trips=dailyRoutine(c)){
 const m=((minute%1440)+1440)%1440;let activity=m<360||m>=1380?'resting':'home',location=c.home;
 for(const trip of trips){
  if(m<trip.start)break;
  if(m<trip.end)return {activity:'travel',purpose:trip.purpose,trip,progress:(m-trip.start)/(trip.end-trip.start),location:null};
  activity=trip.purpose==='work'?'working':trip.purpose==='shopping'?'shopping':m>=1380?'resting':'home';
  location=trip.purpose==='work'?c.job:trip.purpose==='shopping'?c.shop:c.home;
 }
 return {activity,location,trip:null};
}
export function commuterPool(state,limit=MAX_VISIBLE_CARS){
 const routines=(state.citizens||[]).map(c=>({citizen:c,trips:dailyRoutine(c)}));
 return {total:routines.filter(r=>r.trips.some(t=>t.path.length>1)).length,routines,limit:Math.max(0,Math.floor(limit))};
}
export function carPosition(c,minute,N=24,trips=dailyRoutine(c)){
 const status=routineAt(c,minute,trips),trip=status.trip;
 if(!trip||trip.path.length<2)return null;
 const path=trip.path,steps=path.length-1,t=status.progress*steps,i=Math.min(steps-1,Math.floor(t)),alpha=t-i;
 const a=path[i],b=path[i+1],ax=a%N+.5,ay=Math.floor(a/N)+.5,bx=b%N+.5,by=Math.floor(b/N)+.5,dx=bx-ax,dy=by-ay;
 if(Math.abs(dx)+Math.abs(dy)!==1)return null;
 return {id:c.id,from:a,to:b,alpha,x:ax+dx*alpha-dy*.15,y:ay+dy*alpha+dx*.15,dx,dy,cell:alpha<.5?a:b,purpose:trip.purpose,outbound:trip.purpose!=='home',color:palette[c.id%palette.length]};
}
export function trafficFrame(pool,minute,N=24){
 const cars=[];for(const r of pool.routines){const p=carPosition(r.citizen,minute,N,r.trips);if(p)cars.push(p);}
 if(cars.length<=pool.limit)return cars;
 return Array.from({length:pool.limit},(_,i)=>cars[Math.floor(i*cars.length/pool.limit)]);
}
export function routineSummary(pool,minute){
 const result={resting:0,home:0,working:0,shopping:0,travel:0,roadTrips:0};
 for(const r of pool.routines){const a=routineAt(r.citizen,minute,r.trips);result[a.activity]++;if(a.trip?.path.length>1)result.roadTrips++;}
 return result;
}
export function clockLabel(minute){
 const m=Math.floor(((minute%1440)+1440)%1440);
 return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
}
