import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {planNativeHighwayPair,commitNativeHighwayPair} from './road-native.mjs';
import {createSandboxHistory} from './sandbox-history.mjs';
const e=createEngine(24),p=(x,y,z=0)=>({x,y,z});
function world(){const s=e.fresh('native-pair');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1000000;initializeWorldTerrain(s);return s;}
{
 let s=world();const before=JSON.stringify(s),plan=planNativeHighwayPair(s,p(4,10),p(14,10));
 assert.equal(plan.error,null,plan.error);assert.equal(JSON.stringify(s),before);assert.equal(plan.links.length,2);
 const h=createSandboxHistory();h.record(before);const built=commitNativeHighwayPair(s,p(4,10),p(14,10));
 assert.equal(built.error,null,built.error);assert.equal(s.roadTopology.nativeLinks.length,2);assert.equal(s.roadTopology.freeNodes.length,4);
 const [a,b]=s.roadTopology.nativeLinks;assert.ok(a.points[0].x<a.points[3].x);assert.ok(b.points[0].x>b.points[3].x);
 assert.ok(Math.abs(a.points[0].y-b.points[0].y-1.6)<1e-8);assert.ok([a,b].every(r=>r.direction==='forward'&&r.section==='highway'));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 const after=JSON.stringify(s);assert.ok(commitNativeHighwayPair(s,p(4,10),p(14,10)).error);assert.equal(JSON.stringify(s),after);
 s=h.undo(s);assert.equal(s.roadTopology?.nativeLinks?.length||0,0);s=h.redo(s);assert.deepEqual(s.roadTopology.nativeLinks,loaded.roadTopology.nativeLinks);
}
{
 const s=world(),block=e.buildNativeConnection(s,p(5,9.2),p(13,9.2));assert.equal(block.error,null,block.error);
 const before=JSON.stringify(s);assert.ok(commitNativeHighwayPair(s,p(4,10),p(14,10)).error);assert.equal(JSON.stringify(s),before);
}
console.log('Native highway pair: opposite carriageways, spacing, atomic rejection, persistence and undo passed');
