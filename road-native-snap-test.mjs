import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
const p=(x,y,z=0)=>({x,y,z});
const e=createEngine(128),s=e.fresh('native-snap');
for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
s.money=1e7;initializeWorldTerrain(s);
const B=(a,b,o)=>{const r=e.buildNativeConnection(s,a,b,o);assert.equal(r.error,null,r.error);return r;};
// A coordinate on an existing node, end or junction, reuses that node.
const first=B(p(10,10),p(20,10)),nodes=s.roadTopology.freeNodes.length;
const tail=B(p(20,10),p(20,16));assert.equal(tail.from,first.to);
B(p(15,4),p(15,16));
const before=s.roadTopology.freeNodes.length,fifth=B(p(15,10),p(19,6));
const hub=s.roadTopology.freeNodes.find(n=>Math.hypot(n.x-15,n.y-10)<1e-9);
assert.equal(fifth.from,hub.id,'a road started on a junction joins it');
assert.equal(s.roadTopology.freeNodes.length,before+1);
assert.equal(s.roadTopology.freeNodes.filter(n=>Math.hypot(n.x-15,n.y-10)<.025).length,1,'no duplicate node');
assert.ok(nodes>0);
console.log('Native snapping: coordinates on existing nodes and junctions reuse the node');
