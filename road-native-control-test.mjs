import assert from 'node:assert/strict';
import {nativeLaneNetwork} from './road-native-lanes.mjs';
import {nativeTrafficControls,nativeSignalState,nativeNextGreen,NATIVE_STOP_DWELL,NATIVE_SIGNAL_GREEN,NATIVE_SIGNAL_CLEARANCE} from './road-native-controls.mjs';
import {nativeMovementConflicts,reserveNativeMovements} from './road-native-reservations.mjs';
const p=(x,y,z=0)=>({x,y,z});
const edge=(id,from,to,a,b,section='street',direction)=>({id,from,to,section,direction,points:[a,p((2*a.x+b.x)/3,(2*a.y+b.y)/3),p((a.x+2*b.x)/3,(a.y+2*b.y)/3),b]});
const c=p(10,10);
function cross(section='street',three=false){
 const edges=[edge('west','w','c',p(5,10),c,section),edge('east','c','e',c,p(15,10),section),edge('south','c','s',c,p(10,15))];
 if(!three)edges.push(edge('north','c','n',c,p(10,5)));
 return nativeLaneNetwork(edges);
}
const trip=(movement,arrival,id)=>({citizen:{id},trips:[{purpose:'work',start:arrival,end:arrival+2,segmentEnds:[arrival+2],segmentMotion:[2],nativeEvents:[{id:movement.id,node:movement.node,start:{segment:0,fraction:0},end:{segment:0,fraction:.5}}]}]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
{
 const n=cross(),plan=nativeTrafficControls(n),ctrl=plan.junctions.get('c');
 assert.equal(ctrl.kind,'all-stop');assert.equal(ctrl.approaches.size,4);assert.equal(nativeTrafficControls(n),plan);
 assert.ok([...ctrl.approaches.values()].every(a=>a.kind==='stop'));
 const movement=n.connections[0],r=reserveNativeMovements([trip(movement,10,1)],n);
 near(r.reservations[0].wait,NATIVE_STOP_DWELL);assert.equal(r.reservations[0].control,'stop');
}
{
 const n=cross('street',true),plan=nativeTrafficControls(n),ctrl=plan.junctions.get('c');
 assert.equal(ctrl.kind,'priority');assert.equal(ctrl.approaches.get('south').kind,'yield');
 assert.equal(ctrl.approaches.get('west').kind,'priority');assert.equal(ctrl.approaches.get('east').kind,'priority');
 const conflicts=nativeMovementConflicts(n),minor=n.connections.filter(c=>plan.movements.get(c.id)?.approach.kind==='yield'),major=n.connections.filter(c=>plan.movements.get(c.id)?.approach.kind==='priority');
 const a=minor.find(c=>major.some(m=>conflicts.get(c.id).has(m.id))),b=major.find(m=>conflicts.get(a.id).has(m.id));
 const r=reserveNativeMovements([trip(a,10,1),trip(b,10,2)],n);
 assert.equal(r.reservations[0].id,b.id);assert.ok(r.reservations[1].start>=r.reservations[0].end);assert.equal(r.reservations[1].control,'yield');
}
{
 const n=cross('avenue'),plan=nativeTrafficControls(n),ctrl=plan.junctions.get('c'),approaches=[...ctrl.approaches.values()];
 assert.equal(ctrl.kind,'signal');assert.equal(ctrl.cycle,4*(NATIVE_SIGNAL_GREEN+NATIVE_SIGNAL_CLEARANCE));
 for(let i=0;i<ctrl.cycle;i++){
  const green=approaches.filter(a=>nativeSignalState(ctrl,a,i)==='green');
  assert.ok(green.length<=1);if(i%(NATIVE_SIGNAL_GREEN+NATIVE_SIGNAL_CLEARANCE)>=NATIVE_SIGNAL_GREEN)assert.equal(green.length,0);
 }
 const first=n.connections.find(c=>plan.movements.get(c.id)?.approach.phase===0),second=n.connections.find(c=>plan.movements.get(c.id)?.approach.phase===1);
 near(nativeNextGreen(ctrl,approaches[1],0),14);near(nativeNextGreen(ctrl,approaches[0],12),56);
 const r=reserveNativeMovements([trip(second,0,1),trip(first,1,2)],n);
 assert.equal(r.reservations[0].id,first.id);near(r.reservations[0].start,1);near(r.reservations[1].start,14);
 for(const x of r.reservations){const m=plan.movements.get(x.id);assert.equal(nativeSignalState(m.control,m.approach,x.start),'green');}
}
{
 const n=nativeLaneNetwork([edge('a','w','c',p(5,10),c),edge('b','c','e',c,p(15,10)),edge('exit','c','s',c,p(10,15),'street','forward')]);
 const ctrl=nativeTrafficControls(n).junctions.get('c');assert.ok(ctrl);assert.ok(!ctrl.approaches.has('exit'));
 const corner=nativeLaneNetwork([edge('a','w','c',p(5,10),c),edge('b','c','s',c,p(10,15))]);
 assert.equal(nativeTrafficControls(corner).junctions.size,0);
}
console.log('Native traffic controls: stop dwell, priority, signal phases, red-light requeue and one-way approaches passed');
