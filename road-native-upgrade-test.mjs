import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {makeNativeSandbox} from './visual-lab.mjs';
import {planNativeRoadSection,commitNativeRoadSection} from './road-native.mjs';
import {nativeRoadReserve} from './road-cross-section.mjs';
const e=createEngine(128),p=(x,y)=>({x,y,z:0});
function world(){return makeNativeSandbox(e.fresh);}
{
 const s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64));assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(67,67));assert.equal(b.error,null,b.error);
 const original=JSON.parse(JSON.stringify(s.roadTopology.nativeLinks));
 const plan=planNativeRoadSection(s,a.id,'avenue');assert.equal(plan.error,null,plan.error);assert.deepEqual(s.roadTopology.nativeLinks,original);
 const edit=commitNativeRoadSection(s,a.id,'avenue');assert.equal(edit.error,null,edit.error);
 const current=s.roadTopology.nativeLinks.find(v=>v.id===a.id);assert.equal(current.section,'avenue');assert.deepEqual(current.points,original[0].points);assert.equal(current.from,original[0].from);assert.equal(current.to,original[0].to);assert.ok(nativeRoadReserve(current)>nativeRoadReserve(original[0]));
 assert.deepEqual(s.roadTopology.nativeLinks.find(v=>v.id===b.id),original[1]);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.equal(loaded.roadTopology.nativeLinks.find(v=>v.id===a.id).section,'avenue');
 assert.equal(commitNativeRoadSection(s,a.id,'street').error,null);assert.deepEqual(s.roadTopology.nativeLinks,original);
}
{
 const s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64)),b=e.buildNativeConnection(s,p(61,65),p(67,65));
 assert.equal(a.error,null,a.error);assert.equal(b.error,null,b.error);
 const before=JSON.stringify(s);
 assert.match(commitNativeRoadSection(s,a.id,'arterial').error,/overlap/);assert.equal(JSON.stringify(s),before);
}
{
 const s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64),{direction:'forward'});
 assert.equal(a.error,null,a.error);assert.match(commitNativeRoadSection(s,a.id,'boulevard').error,/two-way/);
}
console.log('Native section conversion: persistent geometry, junctions, save, narrowing, blocked widening and one-way compatibility passed');
