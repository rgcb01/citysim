import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {makeNativeSandbox} from './visual-lab.mjs';
import {planNativeRoundabout,commitNativeRoundabout} from './road-native.mjs';
import {createSandboxHistory} from './sandbox-history.mjs';
const e=createEngine(128),p=(x,y,z=0)=>({x,y,z}),world=()=>makeNativeSandbox(e.fresh);
{
 let s=world(),center=p(64,64),before=JSON.stringify(s),plan=planNativeRoundabout(s,center,2);
 assert.equal(plan.error,null,plan.error);assert.equal(plan.links.length,8);assert.equal(JSON.stringify(s),before);
 const h=createSandboxHistory();h.record(before);
 const ring=commitNativeRoundabout(s,center,2);assert.equal(ring.error,null,ring.error);assert.equal(s.roadTopology.nativeLinks.length,8);
 for(let i=0;i<8;i++){const a=ring.links[i],b=ring.links[(i+1)%8];assert.equal(a.to,b.from);assert.equal(a.direction,'forward');assert.deepEqual(a.points[3],b.points[0]);}
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 const unchanged=JSON.stringify(s);assert.ok(commitNativeRoundabout(s,center,2).error);assert.equal(JSON.stringify(s),unchanged);
 s=h.undo(s);assert.equal(s.roadTopology?.nativeLinks?.length||0,0);s=h.redo(s);assert.equal(s.roadTopology.nativeLinks.length,8);
 const approach=e.buildNativeConnection(s,ring.freeNodes[0].id,p(67.5,64));assert.equal(approach.error,null,approach.error);assert.equal(s.roadTopology.nativeLinks.length,9);
}
{
 const s=world(),before=JSON.stringify(s);assert.ok(commitNativeRoundabout(s,p(64,64),1).error);assert.ok(commitNativeRoundabout(s,p(64,64),2,'boulevard').error);assert.equal(JSON.stringify(s),before);
 const a=e.buildNativeConnection(s,p(61,64),p(67,64));assert.equal(a.error,null,a.error);const prior=JSON.stringify(s);
 assert.ok(commitNativeRoundabout(s,p(64,64),2).error);assert.equal(JSON.stringify(s),prior);
}
console.log('Native roundabout: atomic directed ring, approach connection, persistence, history and collision rejection passed');
