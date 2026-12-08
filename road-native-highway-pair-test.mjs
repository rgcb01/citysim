import {cubicMotionPoint} from './road-motion.mjs';
import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {planNativeHighwayPair,commitNativeHighwayPair,nativeHighwayPairEnds,nearestNativeHighwayPairEnd} from './road-native.mjs';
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

{
 const s=world(),a=commitNativeHighwayPair(s,p(3,10),p(7,10));assert.equal(a.error,null,a.error);
 assert.equal(nativeHighwayPairEnds(s).length,2);
 const end=nearestNativeHighwayPairEnd(s,p(7.1,10.1),.2);assert.ok(end);assert.equal(end.x,7);
 const before=JSON.stringify(s),invalid=commitNativeHighwayPair(s,p(7,10),p(10,12));assert.ok(invalid.error);assert.equal(JSON.stringify(s),before);
 const b=commitNativeHighwayPair(s,p(7,10),p(11,10));assert.equal(b.error,null,b.error);assert.equal(b.joinedStart,true);
 assert.equal(s.roadTopology.freeNodes.length,6);assert.equal(s.roadTopology.nativeLinks.length,4);
 assert.equal(b.links[0].from,a.links[0].to);assert.equal(b.links[1].to,a.links[1].from);
 const c=commitNativeHighwayPair(s,p(15,10),p(19,10));assert.equal(c.error,null,c.error);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(nativeHighwayPairEnds(loaded).length,4);
 const d=commitNativeHighwayPair(loaded,p(11,10),p(15,10));assert.equal(d.error,null,d.error);assert.ok(d.joinedStart&&d.joinedEnd);
 assert.equal(loaded.roadTopology.freeNodes.length,10);assert.equal(loaded.roadTopology.nativeLinks.length,8);
 assert.equal(d.links[0].from,b.links[0].to);assert.equal(d.links[0].to,c.links[0].from);
 assert.equal(d.links[1].from,c.links[1].to);assert.equal(d.links[1].to,b.links[1].from);
 assert.equal(nativeHighwayPairEnds(loaded).length,2);
}
{
 const s=world(),a=commitNativeHighwayPair(s,p(7,10),p(12,10),2);assert.equal(a.error,null,a.error);
 const b=commitNativeHighwayPair(s,p(7,10),p(3,10));assert.equal(b.error,null,b.error);assert.equal(b.spacing,2);
 assert.equal(b.links[0].from,a.links[1].to);assert.equal(b.links[1].to,a.links[0].from);
}
console.log('Highway continuity: reuse paired endpoints, join two existing pairs, preserve spacing and recover anchors after reload passed');

{
 const s=world(),a=commitNativeHighwayPair(s,p(3,10),p(7,10));assert.equal(a.error,null,a.error);
 const before=JSON.stringify(s),plan=planNativeHighwayPair(s,p(7,10),p(13,12));assert.equal(plan.error,null,plan.error);assert.equal(plan.curved,true);assert.equal(JSON.stringify(s),before);
 const b=commitNativeHighwayPair(s,p(7,10),p(13,12));assert.equal(b.error,null,b.error);
 assert.equal(b.links[0].from,a.links[0].to);assert.equal(b.links[1].to,a.links[1].from);
 const [forward,reverse]=b.links;
 for(let i=0;i<=32;i++){const u=cubicMotionPoint(forward.points,i/32),v=cubicMotionPoint(reverse.points,1-i/32);assert.ok(Math.abs(Math.hypot(u.x-v.x,u.y-v.y)-1.6)<=.1280001);}
 assert.equal(s.roadTopology.freeNodes.length,6);assert.equal(s.roadTopology.nativeLinks.length,4);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 const end=nearestNativeHighwayPairEnd(loaded,p(13,12));assert.ok(end);assert.ok(end.dy>.5);
 const c=commitNativeHighwayPair(loaded,end,p(end.x+4*end.dx,end.y+4*end.dy));assert.equal(c.error,null,c.error);assert.equal(c.curved,false);
 assert.equal(c.links[0].from,forward.to);assert.equal(c.links[1].to,reverse.from);
}
console.log('Curved divided highways: tangent joins, median spacing, persistence and straight continuation passed');
