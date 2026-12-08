import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {makeNativeSandbox} from './visual-lab.mjs';
import {planNativeRoadCurve,commitNativeRoadCurve} from './road-native.mjs';
const e=createEngine(128),p=(x,y)=>({x,y,z:0}),world=()=>makeNativeSandbox(e.fresh);
{
 const s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64),{section:'avenue'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(67,67));assert.equal(b.error,null,b.error);
 const old=JSON.parse(JSON.stringify(s.roadTopology.nativeLinks)),control=p(64,65);
 const plan=planNativeRoadCurve(s,a.id,control);assert.equal(plan.error,null,plan.error);assert.deepEqual(s.roadTopology.nativeLinks,old);
 const edit=commitNativeRoadCurve(s,a.id,control);assert.equal(edit.error,null,edit.error);
 const changed=s.roadTopology.nativeLinks.find(v=>v.id===a.id);assert.deepEqual(changed.points[0],old[0].points[0]);assert.deepEqual(changed.points[3],old[0].points[3]);assert.notDeepEqual(changed.points,old[0].points);
 assert.equal(changed.from,old[0].from);assert.equal(changed.to,old[0].to);assert.equal(changed.section,'avenue');assert.deepEqual(s.roadTopology.nativeLinks.find(v=>v.id===b.id),old[1]);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 const straight=commitNativeRoadCurve(s,a.id,p(64,64));assert.equal(straight.error,null,straight.error);assert.deepEqual(s.roadTopology.nativeLinks,old);
}
{
 const s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64)),b=e.buildNativeConnection(s,p(61,65.2),p(67,65.2));
 assert.equal(a.error,null,a.error);assert.equal(b.error,null,b.error);
 const before=JSON.stringify(s);assert.ok(commitNativeRoadCurve(s,a.id,p(64,66.8)).error);assert.equal(JSON.stringify(s),before);
 assert.ok(commitNativeRoadCurve(s,a.id,p(61,66)).error);assert.equal(JSON.stringify(s),before);
}
console.log('Native road reshape: fixed endpoints and section, connected neighbor, persistence, straightening and atomic rejection passed');
