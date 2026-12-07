import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {nativeLanes,nativeTrafficTransition} from './road-runtime.mjs';
import {nativeLaneMotionPlan} from './road-native-lane-motion.mjs';
import {dailyRoutine,carPosition,spaceTraffic,commuterPool} from './traffic.mjs';
import {sampleMotionCurve} from './road-motion.mjs';
const p=(x,y,z=0)=>({x,y,z});
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
function world(){
 const e=createEngine(24),s=e.fresh('lane-motion');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);return {e,s};
}
{
 const {e,s}=world(),a=e.id(4,8),mid=e.id(9,8),b=e.id(14,8);
 const road=e.buildNativeConnection(s,p(4.5,8.5),p(14.5,8.5),{section:'avenue'});assert.equal(road.error,null,road.error);
 const citizen=id=>({id,home:1,job:2,route:[a,mid,b]});
 const c0=citizen(0),c1=citizen(1),t0=dailyRoutine(c0,s),t1=dailyRoutine(c1,s);
 const first=t0[0],second=t1[0];
 assert.equal(first.segments[0].lane,0);assert.equal(second.segments[0].lane,1);
 assert.equal(first.segments[0].nativeLaneIds[0],first.segments[1].nativeLaneIds[0]);
 const get=(c,t)=>carPosition(c,t[0].start+(t[0].end-t[0].start)*.3,24,t);
 near(get(c0,t0).y,8.86);near(get(c1,t1).y,8.62);
 const boundary=first.segmentEnds[0],before=carPosition(c0,boundary-1e-6,24,t0),after=carPosition(c0,boundary,24,t0);
 near(before.x,after.x,1e-5);near(before.y,after.y);
 const back=t0[1],returnCar=carPosition(c0,(back.start+back.end)/2,24,t0);near(returnCar.y,8.14);
 assert.ok(returnCar.dx<-.99);
 const cars=spaceTraffic([get(c0,t0),{...get(c0,t0),id:2}]);assert.equal(cars.length,2);cars.forEach(c=>near(c.y,8.86));
 s.citizens=[c0,c1];const pool=commuterPool(s);assert.ok(pool.routines.every(r=>r.trips[0].segments[0].nativeLaneIds));
}
{
 const {e,s}=world(),a=e.id(4,8),j=e.id(10,8),b=e.id(10,14);
 const x=e.buildNativeConnection(s,p(4.5,8.5),p(10.5,8.5),{section:'avenue'});assert.equal(x.error,null,x.error);
 const y=e.buildNativeConnection(s,x.to,p(10.5,14.5),{section:'avenue'});assert.equal(y.error,null,y.error);
 const network=nativeLanes(s),ts=[nativeTrafficTransition(s,a,j),nativeTrafficTransition(s,j,b)],plan=nativeLaneMotionPlan(network,ts,1);
 assert.ok(plan);assert.deepEqual(plan.ranks,[0,0]);
 const end=sampleMotionCurve(plan.motions[0],1),start=sampleMotionCurve(plan.motions[1],0);
 near(end.x,start.x);near(end.y,start.y);
 const connector=network.connections.find(c=>c.from===plan.laneIds[0][0]&&c.to===plan.laneIds[1][0]);
 assert.equal(connector.turn,'right');
 assert.ok(end.x<10.5&&end.y>8.5);
 const reverse=nativeLaneMotionPlan(network,[nativeTrafficTransition(s,b,j),nativeTrafficTransition(s,j,a)],0);
 assert.ok(reverse);assert.deepEqual(reverse.ranks,[1,1]);
 assert.equal(nativeLaneMotionPlan(network,[ts[0],null],0),null);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s))),reloaded=nativeLaneMotionPlan(nativeLanes(loaded),[nativeTrafficTransition(loaded,a,j),nativeTrafficTransition(loaded,j,b)],1);
 assert.ok(reloaded);assert.deepEqual(reloaded.ranks,plan.ranks);
}
console.log('Native lane traffic: lane assignment, continuous ports, curved turns, reverse traffic and reload passed');
