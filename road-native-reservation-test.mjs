import assert from 'node:assert/strict';
import {nativeMovementConflicts,reserveNativeMovements,nativeReservationClock} from './road-native-reservations.mjs';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {nativeLanes} from './road-runtime.mjs';
import {dailyRoutine,carPosition,commuterPool} from './traffic.mjs';
const p=(x,y,z=0)=>({x,y,z});
const line=(id,from,to,a,b,node='n')=>({id,from,to,node,points:[a,p((2*a.x+b.x)/3,(2*a.y+b.y)/3),p((a.x+2*b.x)/3,(a.y+2*b.y)/3),b]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
{
 const a=line('a','w','e',p(-1,0),p(1,0)),b=line('b','s','n',p(0,-1),p(0,1)),c=line('c','u','v',p(-1,1.5),p(1,1.5)),d=line('d','x','y',p(-1,0),p(1,0),'other');
 const network={connections:[a,b,c,d]},conflicts=nativeMovementConflicts(network);
 assert.ok(conflicts.get('a').has('b'));assert.ok(conflicts.get('b').has('a'));
 assert.ok(!conflicts.get('a').has('c'));assert.ok(!conflicts.get('a').has('d'));
 const trip=id=>({purpose:'work',start:10,end:20,segmentEnds:[20],segmentMotion:[10],nativeEvents:[{id,node:id==='d'?'other':'n',start:{segment:0,fraction:.2},end:{segment:0,fraction:.6}}]});
 const routines=['a','b','c','d'].map((id,i)=>({citizen:{id:i},trips:[trip(id),{purpose:'home',start:21,end:26,segmentEnds:[26]}]}));
 const result=reserveNativeMovements(routines,network),[ra,rb,rc,rd]=['a','b','c','d'].map(id=>result.reservations.find(r=>r.id===id));
 near(ra.start,12);near(rb.start,16.65);near(rc.start,12);near(rd.start,12);
 near(result.delay,4.65);near(result.routines[1].trips[0].end,24.65);near(result.routines[1].trips[1].start,24.65);
 const held=result.routines[1].trips[0],clock=nativeReservationClock(held,14);assert.ok(clock.queued);near(clock.minute,12);
 near(nativeReservationClock(held,18).minute,13.35);assert.equal(routines[1].trips[0].end,20);
}
{
 const e=createEngine(24),s=e.fresh('native-reservation-test');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const a=e.buildNativeConnection(s,p(4.5,8.5),p(10.5,8.5),{section:'avenue'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(10.5,14.5),{section:'avenue'});assert.equal(b.error,null,b.error);
 const start=e.id(4,8),j=e.id(10,8),end=e.id(10,14),citizen={id:1,home:1,job:2,route:[start,j,end]};
 const trips=dailyRoutine(citizen,s),trip=trips[0];
 assert.ok(trip.nativeEvents?.length);assert.ok(trip.nativeEvents[0].start.segment<=trip.nativeEvents[0].end.segment);
 const pair=[1,2].map(id=>({citizen:{...citizen,id},trips:[trip]}));
 const result=reserveNativeMovements(pair,nativeLanes(s)),held=result.routines[1].trips[0];
 assert.equal(result.reservations.length,2);assert.ok(result.reservations[1].start>=result.reservations[0].end);
 assert.ok(held.nativeHolds.length);const hold=held.nativeHolds[0],clock=(hold.start+hold.end)/2;
 const car=carPosition(pair[1].citizen,clock,24,[held]),before=carPosition(pair[1].citizen,hold.start,24,[held]);
 assert.ok(car.queued);near(car.x,before.x);near(car.y,before.y);
 s.citizens=[citizen];const pool=commuterPool(s);assert.ok(pool.forecast.nativeReservations.length);assert.ok(pool.forecast.nativeJunctionDelay>=0);
}
console.log('Native junction reservations: crossing conflicts, independent movements, retiming and vehicle holds passed');
