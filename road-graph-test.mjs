import assert from 'node:assert/strict';
import {createRoadGraph,cubicRoadPoint,graphFromLegacy} from './road-graph.mjs';
import {createEngine} from './simulation.mjs';
import {drivingNeighbors,detectRoundabouts,roadDeck} from './traffic.mjs';
const point=(x,y,z=0)=>({x,y,z});
const close=(a,b)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-7);
{
 const g=createRoadGraph(),a=g.addNode(point(0,0)),b=g.addNode(point(8,0));
 const c=g.addNode(point(4,-4,1)),d=g.addNode(point(4,4,1));
 const h=g.addEdge(a,b,{width:.8,kind:'avenue',backward:false}),v=g.addEdge(c,d);
 assert.equal(g.nearest(point(4,0,.03),{maxDistance:1,maxHeightDifference:.2}).edge,h);
 assert.equal(g.nearest(point(4,0,1),{maxDistance:1,maxHeightDifference:.2}).edge,v);
 assert.equal(g.nearest(point(4,0,3),{maxDistance:1,maxHeightDifference:.2}),null);
 assert.deepEqual(g.neighbors(b),[]);assert.equal(g.neighbors(a)[0].node,b);
 assert.equal(g.neighbors(c)[0].node,d);
 const original=g.edgePoints(h),split=g.splitEdge(h,.45);
 assert.equal(g.serialize().nodes.length,5);assert.equal(g.serialize().edges.length,3);
 close(g.serialize().nodes.find(n=>n.id===split.node),point(3.6,0));
 close(cubicRoadPoint(original,.225),cubicRoadPoint(g.edgePoints(split.edges[0]),.5));
 close(cubicRoadPoint(original,.725),cubicRoadPoint(g.edgePoints(split.edges[1]),.5));
 assert.equal(g.neighbors(split.node)[0].node,b);assert.equal(g.neighbors(split.node).length,1);
 assert.equal(g.neighbors(c)[0].node,d);assert.ok(g.serialize().edges.filter(e=>split.edges.includes(e.id)).every(e=>e.width===.8&&e.kind==='avenue'&&!e.backward));
 const snapshot=g.serialize(),restored=createRoadGraph(JSON.parse(JSON.stringify(snapshot)));assert.deepEqual(restored.serialize(),snapshot);
 assert.throws(()=>restored.addEdge('missing',b));assert.deepEqual(restored.serialize(),snapshot);
 assert.deepEqual(restored.splitEdge(split.edges[0],0),{node:a,edges:[split.edges[0]]});
}
{
 const g=createRoadGraph(),a=g.addNode(point(1,1)),b=g.addNode(point(8,3,2));
 const e=g.addEdge(a,b,{controls:[point(1,5,.2),point(5,6,1.2)]}),original=g.edgePoints(e),q=g.splitEdge(e,.3);
 for(const t of [0,.2,.5,1]){close(cubicRoadPoint(original,t*.3),cubicRoadPoint(g.edgePoints(q.edges[0]),t));close(cubicRoadPoint(original,.3+t*.7),cubicRoadPoint(g.edgePoints(q.edges[1]),t));}
 const p=cubicRoadPoint(g.edgePoints(q.edges[1]),.4),snap=g.nearest(p,{maxDistance:.0001});assert.ok(snap);assert.ok(snap.distance<.0001);
}
{
 const e=createEngine(24),s=e.fresh('graph-migration');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.tiles[e.id(12,12)].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:4,y:9},{x:16,y:9},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:10,y:3},{x:10,y:15},'citystreet','grid',1,{bridge:true}).error,null);
 const before=JSON.stringify(s),g=graphFromLegacy(s,24),snapshot=g.serialize(),rings=detectRoundabouts(s,24);
 assert.equal(JSON.stringify(s),before);assert.equal(snapshot.nodes.length,s.tiles.filter(t=>t.kind==='road').length);
 for(const n of snapshot.nodes){const k=Number(n.id.slice(5));assert.equal(n.z,roadDeck(s.tiles[k])/3);assert.deepEqual(g.neighbors(n.id).map(v=>Number(v.node.slice(5))).sort((a,b)=>a-b),drivingNeighbors(s,k,24,rings).sort((a,b)=>a-b));}
 const above=snapshot.edges.find(v=>Math.abs(Number(v.from.slice(5))-Number(v.to.slice(5)))===48);
 assert.ok(above,'legacy bridge has a span over the occupied parcel');
}
console.log('F3 road graph: cubic splitting, grade separation, snapping, direction, serialization and legacy topology passed');
