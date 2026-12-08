import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {makeNativeSandbox} from './visual-lab.mjs';
import {planNativeNodeMove,commitNativeNodeMove} from './road-native.mjs';
import {createSandboxHistory} from './sandbox-history.mjs';
const e=createEngine(128),p=(x,y,z=0)=>({x,y,z}),world=()=>makeNativeSandbox(e.fresh);
{
 let s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64),{section:'avenue'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,p(64,61),p(64,67));assert.equal(b.error,null,b.error);
 const node=b.junctions[0].id,old=JSON.parse(JSON.stringify(s.roadTopology.nativeLinks)),before=JSON.stringify(s),target=p(64.2,64.2);
 const plan=planNativeNodeMove(s,node,target);assert.equal(plan.error,null,plan.error);assert.equal(plan.replacements.length,4);assert.equal(JSON.stringify(s),before);
 const history=createSandboxHistory();history.record(before);
 const edit=commitNativeNodeMove(s,node,target);assert.equal(edit.error,null,edit.error);
 assert.deepEqual(s.roadTopology.freeNodes.find(n=>n.id===node),{id:node,...target});
 for(const link of s.roadTopology.nativeLinks){const prior=old.find(v=>v.id===link.id);assert.equal(link.from,prior.from);assert.equal(link.to,prior.to);assert.equal(link.section,prior.section);assert.deepEqual(link.points[link.from===node?0:3],target);}
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(saved.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 s=history.undo(s);assert.deepEqual(s.roadTopology.nativeLinks,old);s=history.redo(s);assert.deepEqual(s.roadTopology.nativeLinks,saved.roadTopology.nativeLinks);
 const unchanged=JSON.stringify(s);assert.ok(commitNativeNodeMove(s,node,p(64,61)).error);assert.ok(commitNativeNodeMove(s,node,p(64,64,1)).error);assert.equal(JSON.stringify(s),unchanged);
}
{
 const s=world(),a=e.buildNativeConnection(s,p(61,64),p(67,64),{control:p(64,65),direction:'forward'});assert.equal(a.error,null,a.error);
 const result=commitNativeNodeMove(s,a.to,p(67,64.4));assert.equal(result.error,null,result.error);
 const r=s.roadTopology.nativeLinks[0];assert.equal(r.direction,'forward');assert.deepEqual(r.points[0],p(61,64));assert.deepEqual(r.points[3],p(67,64.4));
}
console.log('Native node relocation: atomic four-arm movement, IDs, persistence, history and invalid target rejection passed');
