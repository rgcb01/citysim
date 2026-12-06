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

{
 const g=createRoadGraph();
 // Dense synthetic network: a bounded cursor query must prune remote edges.
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const a=g.addNode(point(x*3,y*3)),b=g.addNode(point(x*3+1,y*3));g.addEdge(a,b);
 }
 const p=point(31.4,30,.1),near=g.nearbyEdges(p,{maxDistance:2,maxHeightDifference:.2});
 assert.ok(near.length>0&&near.length<10);const hit=g.nearest(p,{maxDistance:2,maxHeightDifference:.2});assert.ok(hit&&near.includes(hit.edge));
 // Bounds span negative chunks and are updated on both split and removal.
 const a=g.addNode(point(-20,-5)),b=g.addNode(point(-1,-5));const edge=g.addEdge(a,b);
 assert.equal(g.nearest(point(-8,-5),{maxDistance:.1}).edge,edge);
 const split=g.splitEdge(edge,.5);assert.ok(!g.nearbyEdges(point(-8,-5),{maxDistance:.1}).includes(edge));
 assert.equal(g.nearest(point(-8,-5),{maxDistance:.1}).edge,split.edges[1]);
 g.removeEdge(split.edges[1]);assert.equal(g.nearest(point(-8,-5),{maxDistance:.1}),null);
 const restored=createRoadGraph(g.serialize());assert.deepEqual(restored.nearbyEdges(p,{maxDistance:2}),g.nearbyEdges(p,{maxDistance:2}));
}
{
 const g=createRoadGraph(),a=g.addNode(point(0,0,0)),b=g.addNode(point(10,0,1)),e=g.addEdge(a,b);
 // A zero-width height slice between old uniform samples must remain selectable.
 const t=.371234,p=cubicRoadPoint(g.edgePoints(e),t),hit=g.nearest(p,{maxDistance:1e-5,maxHeightDifference:0});
 assert.ok(hit);assert.equal(hit.edge,e);assert.ok(hit.distance<1e-7);
 const c=g.addNode(point(2,2,2)),d=g.addNode(point(9,2,2)),curve=g.addEdge(c,d,{controls:[point(2,12,4),point(9,-8,0)]});
 for(const t of [.13,.39,.77]){
  const p=cubicRoadPoint(g.edgePoints(curve),t),h=g.nearest(p,{maxDistance:1e-5,maxHeightDifference:1e-7});assert.ok(h&&h.edge===curve&&h.distance<1e-6);
 }
}
console.log('F3.2: chunk pruning across 4096 edges, split/removal, snapshot rebuild and narrow height snapping passed');

import {makeGraphFixture,drawLabRoad,snapLabPoint} from './graph-lab-model.mjs';
{
 const g=makeGraphFixture(),before=g.serialize(),ground=before.edges[0],p=cubicRoadPoint(g.edgePoints(ground.id),.47);
 const r=drawLabRoad(g,p,point(6,14),{width:.54,oneWay:true});
 assert.deepEqual(g.serialize(),before);assert.equal(r.graph.serialize().edges.length,4);assert.equal(r.graph.serialize().nodes.length,6);
 assert.equal(r.graph.neighbors(r.from).length,3);assert.equal(r.graph.neighbors(r.to).length,0);
 const elevated=snapLabPoint(g,point(14,8,1));assert.equal(elevated.hit.edge,before.edges[1].id);
 assert.equal(snapLabPoint(g,point(14,8,2)).hit,null);
 const a=cubicRoadPoint(g.edgePoints(ground.id),.2),b=cubicRoadPoint(g.edgePoints(ground.id),.8);
 const pair=drawLabRoad(g,a,b,{control:point(15,22)});assert.equal(pair.graph.serialize().edges.length,5);
 assert.equal(pair.graph.neighbors(pair.from).length,3);assert.equal(pair.graph.neighbors(pair.to).length,3);
 assert.throws(()=>drawLabRoad(g,p,p));assert.deepEqual(g.serialize(),before);
}
console.log('F3.3 sandbox: atomic segment connections, dual splits, elevation filtering and cancellation passed');

import {roadConflicts} from './road-clearance.mjs';
{
 const g=createRoadGraph(),a=g.addNode(point(0,0)),b=g.addNode(point(10,0)),edge=g.addEdge(a,b,{width:.8});
 const add=(x,y,X,Y,z=0,width=.54)=>g.addEdge(g.addNode(point(x,y,z)),g.addNode(point(X,Y,z)),{width});
 const crossing=add(5,-2,5,2);assert.deepEqual(roadConflicts(g,crossing),[{type:'road',id:edge}]);g.removeEdge(crossing);
 const over=add(5,-2,5,2,1);assert.deepEqual(roadConflicts(g,over),[]);
 const under=add(5,-2,5,2,-1);assert.deepEqual(roadConflicts(g,under),[]);
 const tight=add(0,.6,10,.6);assert.ok(roadConflicts(g,tight).some(c=>c.id===edge));g.removeEdge(tight);
 const clear=add(0,1,10,1);assert.deepEqual(roadConflicts(g,clear),[]);
 const low=add(7,-2,7,2,.3);assert.ok(roadConflicts(g,low).some(c=>c.id===edge));g.removeEdge(low);
 const obstacle={id:'house',xMin:4,xMax:6,yMin:.35,yMax:.7,zMin:0,zMax:.5};
 assert.ok(roadConflicts(g,edge,{obstacles:[obstacle]}).some(c=>c.id==='house'));
 assert.ok(!roadConflicts(g,over,{obstacles:[obstacle]}).some(c=>c.id==='house'));
}
{
 const g=createRoadGraph(),a=g.addNode(point(0,0)),b=g.addNode(point(10,0)),e=g.addEdge(a,b);
 const snapshot=g.serialize();
 assert.throws(()=>drawLabRoad(g,point(5,-2),point(5,2),{snap:false}),/footprint conflicts/);assert.deepEqual(g.serialize(),snapshot);
 const junction=drawLabRoad(g,point(5,0),point(5,3));assert.equal(junction.graph.serialize().edges.length,3);
 const elevated=drawLabRoad(g,point(5,-2,1),point(5,2,1));assert.equal(elevated.graph.serialize().edges.length,2);
 assert.throws(()=>drawLabRoad(g,point(2,3),point(8,3),{obstacles:[{id:'house',xMin:4,xMax:5,yMin:3.2,yMax:4,zMin:0,zMax:1}]}),/building/);
 assert.deepEqual(g.serialize(),snapshot);
}
console.log('F3.4 clearance: road widths, same-level rejection, bridges/tunnels, buildings and atomic junction construction passed');

import {makeStructureFixture,drawLabStructure} from './graph-lab-model.mjs';
{
 const g=makeStructureFixture(),s=g.serialize(),degree=n=>s.edges.filter(e=>e.from===n.id||e.to===n.id).length;
 assert.equal(s.nodes.filter(n=>degree(n)===4).length,1);assert.equal(s.nodes.filter(n=>degree(n)===3).length,2);
 assert.equal(s.edges.filter(e=>{const p=g.edgePoints(e.id);return p[0].z!==p[3].z;}).length,4);
 assert.ok(s.edges.some(e=>g.edgePoints(e.id).every(p=>p.z===1)));assert.ok(s.edges.some(e=>g.edgePoints(e.id).every(p=>p.z===-1)));
}
{
 const g=createRoadGraph(),a=g.addNode(point(0,7)),b=g.addNode(point(20,7));g.addEdge(a,b);
 const original=g.serialize();
 for(const structure of ['bridge','tunnel']){
  const r=drawLabStructure(g,point(10,0),point(10,14),{structure,level:1});
  assert.equal(r.graph.serialize().edges.length,4);assert.equal(r.graph.serialize().nodes.length,6);
  assert.deepEqual(g.serialize(),original);
  assert.equal(r.graph.neighbors(r.from).length,1);
 }
 assert.throws(()=>drawLabStructure(g,point(3,0),point(3,6),{structure:'bridge'}),/both ramps/);
 assert.throws(()=>drawLabStructure(g,point(3,0),point(3,1,1),{structure:'ramp'}),/25%/);
 const ramp=drawLabStructure(g,point(2,0),point(6,0,1),{structure:'ramp'});assert.equal(ramp.graph.serialize().edges.length,2);
}
console.log('Structure lab: fixed X/T/Y, bridges, tunnels, ramps and atomic grade checks passed');

import {syncCityRoadGraph} from './road-graph.mjs';
import {legacyDrivingNeighbors} from './traffic.mjs';
import {roadRuntime} from './road-runtime.mjs';
{
 const e=createEngine(24),s=e.fresh('shared-graph');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.tiles[e.id(12,12)].kind='road';s.money=100000;
 syncCityRoadGraph(s,{enable:true});const original=roadRuntime(s).graph;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:17,y:12},'citystreet','grid',0,{roadProfile:'street-oneway'}).error,null);
 const k=e.id(15,12);assert.notEqual(roadRuntime(s).graph,original);
 assert.ok(drivingNeighbors(s,k,24).includes(e.id(16,12)));assert.ok(!drivingNeighbors(s,k,24).includes(e.id(14,12)));
 for(let i=0;i<s.tiles.length;i++)assert.deepEqual(drivingNeighbors(s,i,24),legacyDrivingNeighbors(s,i,24,new Map()));
 const before=JSON.stringify(s);assert.ok(e.buildArea(s,{x:-1,y:0},{x:2,y:0},'citystreet').error);assert.equal(JSON.stringify(s),before);
 assert.equal(e.place(s,17,12,'bulldoze'),null);assert.ok(!drivingNeighbors(s,e.id(16,12),24).includes(e.id(17,12)));
 assert.equal(roadRuntime(s).anchors[e.id(17,12)],undefined);
 const restored=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(roadRuntime(restored),null);syncCityRoadGraph(restored,{enable:true});
 assert.deepEqual(roadRuntime(restored).graph.serialize(),roadRuntime(s).graph.serialize());
}
console.log('Shared game graph: real directed routing, mutation invalidation, demolition and reload passed');

import {planFreeAlignment,storedRoadGeometry} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('native-alignment');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 const a={x:3,y:5,subX:1.5,subY:1.5},b={x:13,y:5,subX:1.5,subY:1.5},options={curveControl:{x:8.5,y:13.5}};
 const before=JSON.stringify(s),p=e.plan(s,a,b,'citystreet','freecurve',0,options);
 assert.equal(p.error,null);assert.ok(p.geometry.length>1);assert.equal(JSON.stringify(s),before);
 const original=planFreeAlignment({x:3.5,y:5.5,z:0},{x:13.5,y:5.5,z:0},{x:8.5,y:13.5,z:0},24);
 assert.deepEqual(p.geometry,original.pieces);
 syncCityRoadGraph(s,{enable:true});assert.equal(e.buildArea(s,a,b,'citystreet','freecurve',0,options).error,null);
 assert.equal(Object.keys(s.roadGeometry).length,p.geometry.length);
 for(const edge of p.geometry){const exact=storedRoadGeometry(s,edge.a,edge.b,24);assert.deepEqual(exact,edge.points);const id=roadRuntime(s).links[Math.min(edge.a,edge.b)+':'+Math.max(edge.a,edge.b)];const actual=roadRuntime(s).graph.edgePoints(id),expected=edge.a<edge.b?exact:exact.slice().reverse();actual.forEach((v,i)=>assert.ok(Math.hypot(v.x-expected[i].x,v.y-expected[i].y,v.z-expected[i].z)<1e-6));}
 const reloaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(reloaded.roadGeometry,s.roadGeometry);
 const first=p.geometry[0],k=first.a;assert.equal(e.place(reloaded,k%24,Math.floor(k/24),'bulldoze'),null);assert.equal(storedRoadGeometry(reloaded,first.a,first.b,24),null);assert.ok(!Object.hasOwn(reloaded.roadGeometry||{},Math.min(first.a,first.b)+':'+Math.max(first.a,first.b)));
 const corrupted=JSON.parse(JSON.stringify(s));corrupted.roadGeometry['-1:99999']=[{x:0,y:0,z:0}];assert.ok(!Object.hasOwn(e.migrate(corrupted).roadGeometry,'-1:99999'));
}
console.log('Graph-first free alignments, exact subdivision, persisted controls, demolition and safe load passed');

import {makeMotionCurve,sampleMotionCurve} from './road-motion.mjs';
import {graphMotionCurve} from './road-runtime.mjs';
import {dailyRoutine,carPosition,spaceTraffic,roadEdgeMinutes,commuterPool} from './traffic.mjs';
{
 const points=[{x:0,y:0},{x:.05,y:1},{x:.2,y:1},{x:1,y:1}],curve=makeMotionCurve(points),reverse=makeMotionCurve(points.slice().reverse());
 assert.ok(curve.length>Math.SQRT2);assert.ok(Math.abs(curve.length-reverse.length)<1e-9);
 for(const t of [0,.1,.25,.5,.75,1]){const a=sampleMotionCurve(curve,t),b=sampleMotionCurve(reverse,1-t);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-9);assert.ok(Math.hypot(a.dx+b.dx,a.dy+b.dy)<1e-9);}
 const e=createEngine(24),s=e.fresh('native-motion');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 const p=e.buildArea(s,{x:3,y:5,subX:1.5,subY:1.5},{x:13,y:5,subX:1.5,subY:1.5},'citystreet','freecurve',0,{curveControl:{x:8.5,y:13.5}});assert.equal(p.error,null);
 syncCityRoadGraph(s,{enable:true});const edge=p.geometry[Math.floor(p.geometry.length/2)],a=edge.a,b=edge.b,motion=graphMotionCurve(s,a,b);
 assert.ok(motion);assert.ok(roadEdgeMinutes(s,a,b)>=10*Math.hypot(edge.points[3].x-edge.points[0].x,edge.points[3].y-edge.points[0].y)-1e-8);
 const citizen={id:1,home:1,job:2,route:[a,b]},trips=dailyRoutine(citizen,s),trip=trips[0];
 assert.equal(trip.native[0],motion);const car=carPosition(citizen,trip.start+.8*(trip.end-trip.start),24,trips),center=sampleMotionCurve(motion,.8);
 assert.ok(car&&car.geometry.native);assert.ok(Math.abs(Math.hypot(car.x-center.x,car.y-center.y)-.12)<1e-8);
 assert.ok(Math.abs(car.dx*center.dy-car.dy*center.dx)<1e-8);
 for(const q of spaceTraffic([car,{...car,id:2}])){const c=sampleMotionCurve(motion,q.alpha);assert.ok(Math.abs(Math.hypot(q.x-c.x,q.y-c.y)-.12)<1e-8);}
 const back=trips[1];assert.equal(back.native[0],graphMotionCurve(s,b,a));const r=carPosition(citizen,back.start+.5*(back.end-back.start),24,trips);assert.ok(r);
 s.citizens=[citizen];const pool=commuterPool(s);assert.ok(pool.routines[0].trips[0].native[0]);
}
console.log('Native graph traffic: arc length, reverse direction, lane offset, spacing and forecast retention passed');

import {curveFootprintMask} from './road-clearance.mjs';
{
 const curve=[point(.2,.2),point(.2,2.5),point(1.8,2.5),point(1.8,.2)];
 const chord=[point(.2,.2),point(.73,.2),point(1.27,.2),point(1.8,.2)];
 assert.ok(curveFootprintMask(curve,0,1,.2));assert.equal(curveFootprintMask(chord,0,1,.2),0);
 assert.equal(curveFootprintMask(curve,0,1,.2),curveFootprintMask(curve.slice().reverse(),0,1,.2));
 assert.equal(curveFootprintMask(curve,7,7,.4),0);
 const narrow=curveFootprintMask(curve,0,1,.1),wide=curveFootprintMask(curve,0,1,.4);assert.equal(narrow&wide,narrow);
 const e=createEngine(24),s=e.fresh('curve-occupancy');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.tiles[e.id(12,12)].kind='road';s.money=100000;
 const a={x:3,y:5,subX:1.5,subY:1.5},b={x:13,y:5,subX:1.5,subY:1.5},o={curveControl:{x:8.5,y:13.5}};
 const before=JSON.stringify(s),p=e.plan(s,a,b,'citystreet','freecurve',0,o);assert.equal(p.error,null);assert.equal(JSON.stringify(s),before);
 const path=new Set(p.cells.map(c=>e.id(c.x,c.y))),spill=p.micro.find(m=>!path.has(m.k)&&!s.tiles[m.k].kind);assert.ok(spill);
 s.tiles[spill.k].kind='park';const blocked=JSON.stringify(s);assert.ok(e.buildArea(s,a,b,'citystreet','freecurve',0,o).error);assert.equal(JSON.stringify(s),blocked);s.tiles[spill.k].kind=null;
 assert.equal(e.buildArea(s,a,b,'citystreet','freecurve',0,o).error,null);
 assert.ok(e.roadMicroMask(s,spill.k));assert.ok(e.place(s,spill.k%24,Math.floor(spill.k/24),'park'));assert.ok(e.plan(s,{x:spill.k%24,y:Math.floor(spill.k/24)},{x:spill.k%24,y:Math.floor(spill.k/24)},'residential').error);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(e.roadMicroMask(loaded,spill.k),e.roadMicroMask(s,spill.k));
}
console.log('Graph footprint: curved swept width, monotonic reservations, atomic building rejection and reload passed');

import {cubicCrossings,connectGraphCrossings,inspectAlignmentCrossings} from './road-intersections.mjs';
{
 const straight=(a,b)=>[a,point(a.x+(b.x-a.x)/3,a.y+(b.y-a.y)/3,a.z+(b.z-a.z)/3),point(a.x+2*(b.x-a.x)/3,a.y+2*(b.y-a.y)/3,a.z+2*(b.z-a.z)/3),b];
 const a=straight(point(0,2),point(10,2)),b=straight(point(5,0),point(5,4));
 const h=cubicCrossings(a,b);assert.equal(h.length,1);assert.equal(h[0].type,'junction');close(h[0].point,point(5,2));
 assert.equal(cubicCrossings(a,b.map(p=>({...p,z:1})))[0].type,'separated');
 assert.equal(cubicCrossings(a,b.map(p=>({...p,z:.3})))[0].type,'clearance');
 assert.equal(cubicCrossings(a,straight(point(0,3),point(10,3))).length,0);
 const bend=[point(0,0),point(0,6),point(10,6),point(10,0)];
 const hits=cubicCrossings(bend,a);assert.equal(hits.length,2);for(const hit of hits)assert.ok(Math.abs(hit.point.y-2)<1e-7);
 const g=createRoadGraph(),add=(points,opts={})=>g.addEdge(g.addNode(points[0]),g.addNode(points[3]),{controls:points.slice(1,3),...opts});
 const curved=add(bend,{kind:'avenue',width:.7,backward:false}),crossing=add(a),over=add(straight(point(5,0,1),point(5,6,1)));
 const before=g.serialize(),r=connectGraphCrossings(g,curved);assert.deepEqual(g.serialize(),before);assert.equal(r.junctions.length,2);assert.equal(r.graph.serialize().edges.length,7);
 for(const j of r.junctions){assert.equal(r.graph.serialize().edges.filter(e=>e.from===j||e.to===j).length,4);assert.equal(r.graph.neighbors(j).length,3);}
 assert.ok(r.graph.serialize().edges.some(e=>e.id===over));assert.ok(r.graph.serialize().edges.filter(e=>e.kind==='avenue').every(e=>e.width===.7&&!e.backward));
 const low=add(straight(point(5,0,.3),point(5,6,.3)));const snapshot=g.serialize();assert.throws(()=>connectGraphCrossings(g,curved),/clearance/);assert.deepEqual(g.serialize(),snapshot);
}
{
 const e=createEngine(24),s=e.fresh('crossing-compat');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:8,y:3},{x:8,y:8},'citystreet').error,null);
 const from={x:3,y:5,subX:1.5,subY:2.7},to={x:13,y:5,subX:1.5,subY:2.7},o={curveControl:{x:8.5,y:5.8}};
 const snapshot=JSON.stringify(s),p=e.plan(s,from,to,'citystreet','freecurve',0,o);
 assert.match(p.error,/explicit junction/);assert.ok(p.crossings.some(c=>c.type==='junction'));assert.equal(JSON.stringify(s),snapshot);
 assert.match(e.buildArea(s,from,to,'citystreet','freecurve',0,o).error,/explicit junction/);assert.equal(JSON.stringify(s),snapshot);
 const a=planFreeAlignment(point(3.5,5.8,1),point(13.5,5.8,1),point(8.5,5.8,1),24);
 assert.ok(inspectAlignmentCrossings(s,a.pieces,24).every(c=>c.type==='separated'));assert.ok(inspectAlignmentCrossings(s,a.pieces,24).length);
}
console.log('Graph intersections: transverse cubic crossings, shared split nodes, preserved direction, grade separation and production atomic rejection passed');

import {graphNodeRoute} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('stable-node-identity');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 s.tiles[e.id(12,12)].kind='road';syncCityRoadGraph(s,{enable:true});
 const k=e.id(12,12),j=e.id(13,12),l=e.id(14,12),root=s.roadTopology.anchors[k];
 assert.match(root,/^rn:\d+$/);assert.equal(e.buildArea(s,{x:12,y:12},{x:14,y:12},'citystreet').error,null);
 const runtime=roadRuntime(s),a=runtime.anchors[j],b=runtime.anchors[l],edge=runtime.links[k+':'+j];
 assert.equal(runtime.anchors[k],root);assert.match(edge,/^re:\d+$/);
 assert.deepEqual(graphNodeRoute(runtime.graph,root,b),[root,a,b]);
 const save=JSON.stringify(s),restored=e.migrate(JSON.parse(save));syncCityRoadGraph(restored,{enable:true});
 assert.deepEqual(restored.roadTopology,s.roadTopology);assert.deepEqual(roadRuntime(restored).graph.serialize(),runtime.graph.serialize());
 assert.equal(e.place(s,14,12,'bulldoze'),null);assert.equal(s.roadTopology.anchors[l],undefined);assert.equal(s.roadTopology.anchors[j],a);assert.equal(s.roadTopology.links[k+':'+j],edge);
 assert.equal(e.buildArea(s,{x:13,y:12},{x:14,y:12},'citystreet').error,null);assert.notEqual(s.roadTopology.anchors[l],b);
 assert.equal(s.roadTopology.anchors[k],root);assert.equal(s.roadTopology.links[k+':'+j],edge);
 const bad=JSON.parse(JSON.stringify(s));bad.roadTopology.anchors[j]=bad.roadTopology.anchors[k];const fixed=e.migrate(bad);syncCityRoadGraph(fixed,{enable:true});
 assert.notEqual(fixed.roadTopology.anchors[j],fixed.roadTopology.anchors[k]);assert.equal(new Set(fixed.roadTopology.graph.nodes.map(n=>n.id)).size,fixed.roadTopology.graph.nodes.length);
}
{
 const g=createRoadGraph(),a=g.addNode(point(2.1,2.1)),b=g.addNode(point(2.8,2.8)),c=g.addNode(point(2.1,2.8)),d=g.addNode(point(2.8,2.1));
 const one=g.addEdge(a,b,{backward:false}),two=g.addEdge(c,d);
 assert.deepEqual(graphNodeRoute(g,a,b),[a,b]);assert.equal(graphNodeRoute(g,b,a),null);assert.equal(graphNodeRoute(g,a,c),null);
 const split=connectGraphCrossings(g,one),j=split.junctions[0],loaded=createRoadGraph(JSON.parse(JSON.stringify(split.graph.serialize())));
 assert.equal(split.junctions.length,1);assert.deepEqual(graphNodeRoute(loaded,a,d),[a,j,d]);assert.equal(graphNodeRoute(loaded,b,c),null);
}
console.log('Stable road identities: mutation, reload, non-reuse, corrupt binding repair and independent node routes passed');

import {splitCityRoad} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('persistent-subdivisions');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;s.tiles[e.id(12,12)].kind='road';
 syncCityRoadGraph(s,{enable:true});assert.equal(e.buildArea(s,{x:12,y:12},{x:16,y:12},'citystreet').error,null);
 const a=e.id(13,12),b=e.id(14,12),id=roadRuntime(s).links[a+':'+b],from=s.roadTopology.anchors[a],to=s.roadTopology.anchors[b],money=s.money;
 const original=roadRuntime(s).graph.edgePoints(id),first=splitCityRoad(s,id,.5);assert.equal(first.error,null);assert.equal(s.money,money);close(first.point,cubicRoadPoint(original,.5));
 const second=splitCityRoad(s,s.roadTopology.splits[id].cuts[0].edge,.5);assert.equal(second.error,null);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,from,to),[from,first.node,second.node,to]);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,to,from),[to,second.node,first.node,from]);
 assert.ok(drivingNeighbors(s,a,24).includes(b));assert.ok(drivingNeighbors(s,b,24).includes(a));
 const saved=JSON.stringify(s),loaded=e.migrate(JSON.parse(saved));syncCityRoadGraph(loaded,{enable:true});assert.deepEqual(loaded.roadTopology,s.roadTopology);
 assert.deepEqual(graphNodeRoute(roadRuntime(loaded).graph,from,to),[from,first.node,second.node,to]);
 assert.equal(e.buildArea(loaded,{x:16,y:12},{x:18,y:12},'citystreet').error,null);assert.equal(loaded.roadTopology.splits[id].cuts[0].node,first.node);
 assert.equal(e.place(loaded,14,12,'bulldoze'),null);assert.ok(!loaded.roadTopology.splits?.[id]);assert.ok(!loaded.roadTopology.graph.nodes.some(n=>n.id===first.node||n.id===second.node));
 assert.equal(graphNodeRoute(roadRuntime(loaded).graph,from,to),null);
}
{
 const e=createEngine(24),s=e.fresh('split-oneway');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:3,y:5},{x:9,y:5},'citystreet','grid',0,{roadProfile:'street-oneway'}).error,null);
 syncCityRoadGraph(s,{enable:true});const a=e.id(5,5),b=e.id(6,5),id=roadRuntime(s).links[a+':'+b],r=splitCityRoad(s,id,.42);assert.equal(r.error,null);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,s.roadTopology.anchors[a],s.roadTopology.anchors[b]),[s.roadTopology.anchors[a],r.node,s.roadTopology.anchors[b]]);
 assert.equal(graphNodeRoute(roadRuntime(s).graph,s.roadTopology.anchors[b],s.roadTopology.anchors[a]),null);assert.ok(!drivingNeighbors(s,b,24).includes(a));
 const snapshot=JSON.stringify(s);assert.ok(splitCityRoad(s,id,0).error);assert.equal(JSON.stringify(s),snapshot);
}
console.log('Persistent native subdivisions: real city edit, one-way routes, reload, unrelated construction and demolition passed');

{
 const e=createEngine(24),s=e.fresh('native-connector');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:4,y:5},{x:4,y:9},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:10,y:5},{x:10,y:9},'citystreet').error,null);
 syncCityRoadGraph(s,{enable:true});const a=e.id(4,7),b=e.id(10,7),from=s.roadTopology.anchors[a],to=s.roadTopology.anchors[b],k=e.id(7,7),money=s.money;
 const before=JSON.stringify(s);assert.equal(graphNodeRoute(roadRuntime(s).graph,from,to),null);
 const preview=e.planNativeConnection(s,from,to);assert.equal(preview.error,null);assert.equal(JSON.stringify(s),before);
 s.tiles[k].kind='park';const blocked=JSON.stringify(s);assert.ok(e.buildNativeConnection(s,from,to).error);assert.equal(JSON.stringify(s),blocked);s.tiles[k].kind=null;
 const result=e.buildNativeConnection(s,from,to);assert.equal(result.error,null);assert.equal(s.money,money-result.cost);assert.equal(s.roadTopology.nativeLinks[0].id,result.id);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,from,to),[from,to]);assert.ok(e.roadMicroMask(s,k));assert.ok(e.place(s,7,7,'park'));assert.ok(e.buildArea(s,{x:7,y:7},{x:7,y:7},'citystreet').error);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));syncCityRoadGraph(loaded,{enable:true});assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 assert.deepEqual(graphNodeRoute(roadRuntime(loaded).graph,from,to),[from,to]);assert.ok(e.removeNativeConnection(loaded,result.id));assert.equal(graphNodeRoute(roadRuntime(loaded).graph,from,to),null);assert.equal(e.roadMicroMask(loaded,k),0);
 assert.equal(e.place(s,4,7,'bulldoze'),null);assert.ok(!s.roadTopology.nativeLinks?.length);
}
console.log('Native city connector: shared graph route, reservation, cost, atomic rejection, reload and removal passed');

{
 const e=createEngine(24),s=e.fresh('split-native-connector');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:4,y:5},{x:4,y:9},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:10,y:5},{x:10,y:9},'citystreet').error,null);
 syncCityRoadGraph(s,{enable:true});const r=roadRuntime(s),a=e.id(4,6),b=e.id(4,7),c=e.id(10,6),d=e.id(10,7);
 const from=splitCityRoad(s,r.links[a+':'+b],.5).node,to=splitCityRoad(s,r.links[c+':'+d],.5).node;
 assert.ok(from&&to);const p=e.buildNativeConnection(s,from,to);assert.equal(p.error,null);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,from,to),[from,to]);
 const restored=e.migrate(JSON.parse(JSON.stringify(s)));syncCityRoadGraph(restored,{enable:true});
 assert.deepEqual(graphNodeRoute(roadRuntime(restored).graph,from,to),[from,to]);assert.equal(restored.roadTopology.nativeLinks[0].id,p.id);
}
console.log('Native street connects two arbitrary persistent split nodes');

import {nativeTrafficTransition} from './road-runtime.mjs';
import {fastestRoadTree,fastestRoadPath} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('native-traffic');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 for(const [a,b] of [[{x:4,y:5},{x:4,y:12}],[{x:4,y:12},{x:12,y:12}],[{x:12,y:5},{x:12,y:12}]])assert.equal(e.buildArea(s,a,b,'citystreet').error,null);
 syncCityRoadGraph(s,{enable:true});const a=e.id(4,6),b=e.id(4,7),c=e.id(12,6),d=e.id(12,7),runtime=roadRuntime(s);
 const from=splitCityRoad(s,runtime.links[a+':'+b],.5).node,to=splitCityRoad(s,runtime.links[c+':'+d],.5).node;
 const before=fastestRoadTree(s,[a]).distance[c];const result=e.buildNativeConnection(s,from,to);assert.equal(result.error,null);
 const shortcut=nativeTrafficTransition(s,a,c);assert.ok(shortcut);assert.equal(shortcut.motion.parts.length,3);assert.ok(Math.abs(shortcut.motion.length-9)<1e-6);
 assert.ok(drivingNeighbors(s,a,24).includes(c));const tree=fastestRoadTree(s,[a]);assert.ok(tree.distance[c]<before);assert.deepEqual(fastestRoadPath(tree,[c]),[a,c]);
 const citizen={id:3,home:1,job:2,route:[a,c]},trips=dailyRoutine(citizen,s),trip=trips[0],car=carPosition(citizen,(trip.start+trip.end)/2,24,trips);
 assert.equal(car.nativeConnector,result.id);assert.ok(Math.abs(car.x-8.5)<.01);assert.ok(Math.abs(car.y-7.12)<.01);assert.ok(car.dx>.99);
 const back=trips[1],returnCar=carPosition(citizen,(back.start+back.end)/2,24,trips);assert.ok(returnCar.dx<-.99);assert.ok(Math.abs(returnCar.y-6.88)<.01);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(nativeTrafficTransition(loaded,a,c));assert.ok(e.removeNativeConnection(loaded,result.id));assert.equal(nativeTrafficTransition(loaded,a,c),null);assert.equal(fastestRoadTree(loaded,[a]).distance[c],before);
}
console.log('Native connector traffic: shortcut routing, split approaches, bidirectional motion, reload and removal passed');

{
 const e=createEngine(24),s=e.fresh('free-native-endpoints');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 syncCityRoadGraph(s,{enable:true});const a=point(3.18,4.23),b=point(9.72,6.44),c=point(11.15,9.32),before=JSON.stringify(s);
 const p=e.planNativeConnection(s,a,b);assert.equal(p.error,null);assert.equal(JSON.stringify(s),before);assert.equal(p.freeNodes.length,2);
 const built=e.buildNativeConnection(s,a,b);assert.equal(built.error,null);assert.equal(s.roadTopology.freeNodes.length,2);assert.equal(s.tiles[e.id(5,5)].kind,null);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,built.from,built.to),[built.from,built.to]);assert.ok(e.roadMicroMask(s,e.id(5,5)));
 const ext=e.buildNativeConnection(s,built.to,c);assert.equal(ext.error,null);assert.equal(s.roadTopology.freeNodes.length,3);
 assert.deepEqual(graphNodeRoute(roadRuntime(s).graph,built.from,ext.to),[built.from,built.to,ext.to]);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));syncCityRoadGraph(saved,{enable:true});assert.deepEqual(saved.roadTopology,s.roadTopology);
 s.tiles[e.id(6,8)].kind='park';const money=s.money,snapshot=JSON.stringify(s);assert.ok(e.buildNativeConnection(s,point(6,2),point(6,10)).error);assert.equal(s.money,money);assert.equal(JSON.stringify(s),snapshot);
 assert.ok(e.removeNativeConnection(saved,built.id));assert.equal(saved.roadTopology.freeNodes.length,2);assert.ok(e.removeNativeConnection(saved,ext.id));assert.ok(!saved.roadTopology.freeNodes);
}
console.log('Free native road endpoints: preview, arbitrary coordinates, extension, crossings, persistence and orphan pruning passed');

{
 const e=createEngine(24),s=e.fresh('native-network-routing');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 for(const [a,b] of [[{x:4,y:5},{x:4,y:12}],[{x:4,y:12},{x:12,y:12}],[{x:12,y:5},{x:12,y:12}]])assert.equal(e.buildArea(s,a,b,'citystreet').error,null);
 syncCityRoadGraph(s,{enable:true});const a=e.id(4,6),b=e.id(12,6),from=s.roadTopology.anchors[a],to=s.roadTopology.anchors[b],before=fastestRoadTree(s,[a]).distance[b];
 const first=e.buildNativeConnection(s,from,point(7.5,6.5));assert.equal(first.error,null);
 const second=e.buildNativeConnection(s,first.to,point(9.5,6.5));assert.equal(second.error,null);
 assert.equal(nativeTrafficTransition(s,a,b),null);
 const third=e.buildNativeConnection(s,second.to,to);assert.equal(third.error,null);
 const v=nativeTrafficTransition(s,a,b);assert.ok(v);assert.deepEqual(v.edgeIds,[first.id,second.id,third.id]);assert.equal(v.motion.parts.length,3);assert.ok(Math.abs(v.motion.length-8)<1e-8);
 assert.deepEqual(nativeTrafficTransition(s,b,a).edgeIds,[third.id,second.id,first.id]);
 const tree=fastestRoadTree(s,[a]);assert.ok(tree.distance[b]<before);assert.deepEqual(fastestRoadPath(tree,[b]),[a,b]);
 const c={id:3,home:1,job:2,route:[a,b]},trips=dailyRoutine(c,s),trip=trips[0],car=carPosition(c,(trip.start+trip.end)/2,24,trips);
 assert.ok(car.nativeConnector);assert.ok(Math.abs(car.x-8.5)<.01);assert.ok(Math.abs(car.y-6.62)<.01);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(nativeTrafficTransition(loaded,a,b).edgeIds,v.edgeIds);
 assert.ok(e.removeNativeConnection(loaded,second.id));assert.equal(nativeTrafficTransition(loaded,a,b),null);assert.equal(fastestRoadTree(loaded,[a]).distance[b],before);
}
console.log('Native network traffic: multi-edge free-node routing, exact motion, reverse paths, persistence and rerouting passed');

import {nativePhysicalRoads} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('native-district-access');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;s.tiles[e.id(12,12)].kind='road';
 assert.equal(e.buildArea(s,{x:12,y:10},{x:12,y:14},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:20,y:10},{x:20,y:14},'citystreet').error,null);
 const a=e.id(12,12),b=e.id(20,12),p=e.id(11,12),w=e.id(11,13),h=e.id(21,12);
 s.tiles[p].kind='power';s.tiles[w].kind='water';s.tiles[h].kind='home';
 syncCityRoadGraph(s,{enable:true});e.syncCitizens(s);
 assert.ok(!e.reachable(s).has(b));assert.ok(!e.active(s,h,e.reachable(s)));
 const from=s.roadTopology.anchors[a],to=s.roadTopology.anchors[b];
 const first=e.buildNativeConnection(s,from,point(16.5,12.5));assert.equal(first.error,null);assert.ok(!e.reachable(s).has(b));
 const second=e.buildNativeConnection(s,first.to,to);assert.equal(second.error,null);
 assert.ok(e.reachable(s).has(b));assert.ok(e.active(s,h,e.reachable(s)));assert.deepEqual(e.accessRoads(s,h),[b]);
 assert.ok(Math.abs(nativePhysicalRoads(s).get(a).get(b)-8)<1e-8);
 assert.ok(Math.abs(nativePhysicalRoads(s).get(b).get(a)-8)<1e-8);
 assert.deepEqual(e.roadRoute(s,p,h),[a,b]);
 const service=e.utilityNetwork(s).cells.get(h);assert.equal(service.connected,true);assert.ok(Math.abs(service.power.distance-8)<1e-8);assert.ok(service.power.supplied>0);assert.equal(service.water.distance,null);assert.equal(service.water.supplied,0);
 const snapshot=JSON.stringify(s),shadow={...s,tiles:s.tiles.slice()};shadow.tiles[b]={...shadow.tiles[b],kind:null};
 assert.ok(!e.reachable(shadow).has(e.id(20,13)));assert.equal(JSON.stringify(s),snapshot);
 const loaded=e.migrate(JSON.parse(snapshot));assert.ok(e.reachable(loaded).has(b));assert.ok(Math.abs(e.utilityNetwork(loaded).cells.get(h).power.distance-8)<1e-8);
 assert.ok(e.removeNativeConnection(loaded,first.id));assert.ok(!e.reachable(loaded).has(b));assert.ok(!e.active(loaded,h,e.reachable(loaded)));assert.equal(e.utilityNetwork(loaded).cells.get(h).power.supplied,0);
}
console.log('Native district access: isolated district activation, weighted utility ranges, pure preview, reload and disconnection passed');

import {nativePort} from './road-runtime.mjs';
{
 const e=createEngine(24),s=e.fresh('native-frontage');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;const a=e.id(12,12),b=e.id(17,12),home=e.id(17,11),zone=e.id(17,13),power=e.id(11,12),water=e.id(12,11);
 s.tiles[a].kind='road';s.tiles[power].kind='power';s.tiles[water].kind='water';
 syncCityRoadGraph(s,{enable:true});const r=e.buildNativeConnection(s,s.roadTopology.anchors[a],point(17.5,12.5));assert.equal(r.error,null);
 assert.equal(s.tiles[b].kind,null);assert.equal(nativePort(s,b).id,r.to);assert.ok(e.reachable(s).has(b));assert.deepEqual(e.accessRoads(s,home),[b]);
 assert.equal(e.buildArea(s,{x:17,y:13},{x:17,y:13},'residential','grid',0,{frontage:true,density:1}).error,null);assert.equal(s.tiles[zone].zone,'residential');
 assert.equal(e.place(s,17,11,'home'),null);assert.ok(e.active(s,home,e.reachable(s)));assert.deepEqual(e.roadRoute(s,power,home),[a,b]);
 const service=e.utilityNetwork(s).cells.get(home);assert.equal(service.connected,true);assert.ok(Math.abs(service.power.distance-5)<1e-8);assert.ok(service.power.supplied>0);assert.ok(service.water.supplied>0);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(nativePort(loaded,b).id,r.to);assert.deepEqual(e.accessRoads(loaded,home),[b]);assert.equal(loaded.tiles[b].kind,null);
 assert.ok(e.removeNativeConnection(loaded,r.id));assert.equal(nativePort(loaded,b),null);assert.ok(!e.active(loaded,home,e.reachable(loaded)));assert.equal(loaded.tiles[zone].zone,'residential');
}
console.log('Native frontage: actual free endpoint, zoning, building access, services, persistence and disconnection passed');

{
 const e=createEngine(24),s=e.fresh('native-segment-frontage');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;const a=e.id(12,12),mid=e.id(16,12),end=e.id(21,12),power=e.id(11,12),home=e.id(16,11),shop=e.id(19,13);
 s.tiles[a].kind='road';s.tiles[power].kind='power';syncCityRoadGraph(s,{enable:true});
 const r=e.buildNativeConnection(s,s.roadTopology.anchors[a],point(21.5,12.5));assert.equal(r.error,null);
 const savedNodes=s.roadTopology.graph.nodes.length,port=nativePort(s,mid);
 assert.ok(port);assert.equal(port.edge,r.id);assert.ok(Math.abs(port.x-16.5)<1e-8);assert.ok(Math.abs(port.y-12.5)<1e-8);
 assert.equal(s.tiles[mid].kind,null);assert.ok(e.reachable(s).has(mid));assert.ok(e.reachable(s).has(end));
 assert.deepEqual(e.accessRoads(s,home),[mid]);assert.deepEqual(e.accessRoads(s,shop),[e.id(19,12)]);
 assert.equal(e.buildArea(s,{x:14,y:11},{x:20,y:11},'residential','grid',0,{frontage:true,density:1}).error,null);
 for(let x=14;x<=20;x++)assert.equal(s.tiles[e.id(x,11)].zone,'residential');
 assert.equal(e.place(s,16,11,'home'),null);assert.equal(e.place(s,19,13,'shop'),null);
 assert.ok(e.active(s,home,e.reachable(s)));assert.ok(e.active(s,shop,e.reachable(s)));
 assert.ok(Math.abs(e.utilityNetwork(s).cells.get(home).power.distance-4)<1e-8);
 const route=e.roadRoute(s,home,shop);assert.equal(route[0],mid);assert.equal(route.at(-1),e.id(19,12));
 assert.ok(Math.abs(fastestRoadTree(s,[mid]).distance[e.id(19,12)]-30)<1e-7);
 const citizen={id:3,home,job:shop,route},trips=dailyRoutine(citizen,s),trip=trips[0],car=carPosition(citizen,(trip.start+trip.end)/2,24,trips);assert.ok(car?.nativeConnector);assert.ok(Math.abs(car.y-12.62)<1e-7);
 assert.equal(s.roadTopology.graph.nodes.length,savedNodes);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(nativePort(loaded,mid),port);assert.deepEqual(e.accessRoads(loaded,home),[mid]);
 assert.ok(e.removeNativeConnection(loaded,r.id));assert.equal(nativePort(loaded,mid),null);assert.ok(!e.active(loaded,home,e.reachable(loaded)));assert.equal(loaded.tiles[e.id(18,11)].zone,'residential');
}
console.log('Native segment frontage: continuous zoning, intermediate service and traffic access, stable saved nodes and removal passed');

import {urbanFacadeFrame} from './road-geometry.mjs';
{
 const bounds={x:4,y:7,width:2,height:1};
 for(const [side,target] of Object.entries({south:[5,8],north:[5,7],east:[6,7.5],west:[4,7.5]})){
  const f=urbanFacadeFrame(bounds,side);assert.deepEqual(f.world(f.x+f.w/2,f.y+f.h),target);
  const corners=[[0,0],[f.w,0],[f.w,f.h],[0,f.h]].map(([u,v])=>f.world(f.x+u,f.y+v).join(','));
  assert.deepEqual(corners.sort(),['4,7','4,8','6,7','6,8']);
 }
 const e=createEngine(24),s=e.fresh('native-frontage-orientation');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;const a=e.id(12,12);s.tiles[a].kind='road';syncCityRoadGraph(s,{enable:true});
 const r=e.buildNativeConnection(s,s.roadTopology.anchors[a],point(20.5,12.5));assert.equal(r.error,null);
 assert.equal(e.place(s,16,11,'home'),null);assert.equal(e.place(s,16,13,'shop'),null);
 const h=e.id(16,11),shop=e.id(16,13),before=JSON.stringify(s);
 assert.equal(e.urbanFront(s,h).side,'south');assert.equal(e.urbanFront(s,shop).side,'north');assert.equal(e.urbanFront(s,h).road,e.id(16,12));assert.equal(JSON.stringify(s),before);
 const loaded=e.migrate(JSON.parse(before));assert.deepEqual(e.urbanFront(loaded,h),e.urbanFront(s,h));
 assert.ok(e.removeNativeConnection(loaded,r.id));assert.equal(e.urbanFront(loaded,h).road,null);
}
console.log('Urban facade: four bounded rotations, native frontage, opposite sides and reload passed');

import {nativeAlignment} from './road-graph.mjs';
{
 const e=createEngine(24),s=e.fresh('native-curve');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;const a=e.id(12,12);s.tiles[a].kind='road';syncCityRoadGraph(s,{enable:true});
 const from=s.roadTopology.anchors[a],end=point(20.5,12.5),control=point(16.5,17.6),o={control};
 const before=JSON.stringify(s),p=e.planNativeConnection(s,from,end,o);assert.equal(p.error,null);assert.equal(JSON.stringify(s),before);
 assert.ok(p.cost>e.planNativeConnection(s,from,end).cost);
 const r=e.buildNativeConnection(s,from,end,o);assert.equal(r.error,null);
 const middle=cubicRoadPoint(r.points,.5);assert.ok(middle.y>14.5);assert.ok(e.roadMicroMask(s,e.id(Math.floor(middle.x),Math.floor(middle.y))));
 const k=e.id(Math.floor(middle.x),Math.floor(middle.y)),port=nativePort(s,k);assert.ok(port);assert.ok(port.y>14);
 assert.ok(e.reachable(s).has(k));assert.ok(nativeTrafficTransition(s,a,k));
 assert.deepEqual(e.migrate(JSON.parse(JSON.stringify(s))).roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 assert.equal(nativeAlignment(point(0,0),point(8,0),point(-1,5)),null);
 assert.ok(e.removeNativeConnection(s,r.id));assert.equal(nativePort(s,k),null);
}
console.log('Native curve: exact controls, cost, footprint, access and persistence passed');

import {roadLandFootprint,nativeOccupancyMask,nativeRoadObstacles,rectangleFootprint,parcelPolygon,NATIVE_ROAD_RESERVE} from './construction-space.mjs';
{
 const e=createEngine(24),s=e.fresh('shared-construction-space');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 syncCityRoadGraph(s,{enable:true});
 const a=point(4.5,6.5),b=point(12.5,6.5),c=point(8.5,10.5),o={control:c},p=e.planNativeConnection(s,a,b,o);assert.equal(p.error,null);
 const hit=p.cells.find(v=>v.k%24===8&&Math.floor(v.k/24)===8);assert.ok(hit);
 const k=hit.k,x=k%24,y=Math.floor(k/24);s.tiles[k].kind='park';const before=JSON.stringify(s);
 assert.ok(e.buildNativeConnection(s,a,b,o).error);assert.equal(JSON.stringify(s),before);s.tiles[k].kind=null;
 const r=e.buildNativeConnection(s,a,b,o);assert.equal(r.error,null);assert.deepEqual(nativeRoadObstacles(s,parcelPolygon(x,y)),[r.id]);
 assert.ok(e.place(s,x,y,'park'));assert.ok(e.buildArea(s,{x,y},{x,y},'residential').error);
 for(const v of roadLandFootprint(r.points).cells){assert.ok(nativeOccupancyMask(s,v.x,v.y)&v.mask);assert.ok(nativeRoadObstacles(s,parcelPolygon(v.x,v.y)).includes(r.id));}
 // Arbitrary rotated building footprints are queryable without snapping.
 const m=cubicRoadPoint(r.points,.5);
 assert.deepEqual(nativeRoadObstacles(s,rectangleFootprint({x:m.x,y:m.y,width:.3,depth:.4,angle:.57})),[r.id]);
 assert.deepEqual(nativeRoadObstacles(s,rectangleFootprint({x:8,y:4,width:.7,depth:.5,angle:.57})),[]);
 assert.ok(e.removeNativeConnection(s,r.id));assert.deepEqual(nativeRoadObstacles(s,parcelPolygon(x,y)),[]);assert.equal(nativeOccupancyMask(s,x,y),0);assert.equal(e.place(s,x,y,'park'),null);
}
{
 const e=createEngine(24),s=e.fresh('symmetric-road-shoulders');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;
 syncCityRoadGraph(s,{enable:true});
 const r=e.buildNativeConnection(s,point(4,5),point(10,5));assert.equal(r.error,null);
 const gap=2*NATIVE_ROAD_RESERVE-.025;
 const before=JSON.stringify(s);assert.ok(e.buildNativeConnection(s,point(4,5+gap),point(10,5+gap)).error);assert.equal(JSON.stringify(s),before);
 assert.equal(e.buildNativeConnection(s,point(4,5+2*NATIVE_ROAD_RESERVE+.15),point(10,5+2*NATIVE_ROAD_RESERVE+.15)).error,null);
}
console.log('Shared construction space: reciprocal road/building collision, rotated footprint query, equal curb widths and release passed');

{
 const e=createEngine(24),s=e.fresh('native-auto-junctions');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;syncCityRoadGraph(s,{enable:true});
 const a=e.buildNativeConnection(s,point(4,8),point(16,8));assert.equal(a.error,null);
 const b=e.buildNativeConnection(s,point(4,12),point(16,12));assert.equal(b.error,null);
 const before=JSON.stringify(s),p=e.planNativeConnection(s,point(10,4),point(10,16));assert.equal(p.error,null);assert.equal(p.junctions.length,2);assert.equal(JSON.stringify(s),before);
 const money=s.money,r=e.buildNativeConnection(s,point(10,4),point(10,16));assert.equal(r.error,null);assert.equal(s.money,money-r.cost);
 assert.equal(s.roadTopology.nativeLinks.length,7);assert.ok(s.roadTopology.nativeLinks.some(v=>v.id===a.id));assert.ok(s.roadTopology.nativeLinks.some(v=>v.id===b.id));
 const graph=roadRuntime(s).graph;for(const j of r.junctions)assert.equal(graph.neighbors(j.id).length,4);
 assert.ok(graphNodeRoute(graph,a.from,b.to));assert.ok(graphNodeRoute(graph,r.from,b.to));
 const t=e.buildNativeConnection(s,point(6,5),point(6,8));assert.equal(t.error,null);assert.equal(roadRuntime(s).graph.neighbors(t.to).length,3);
 const snapshot=JSON.stringify(s),loaded=e.migrate(JSON.parse(snapshot));assert.deepEqual(loaded.roadTopology,s.roadTopology);
 assert.ok(e.buildNativeConnection(s,point(10.2,5),point(10.2,11)).error);assert.equal(JSON.stringify(s),snapshot);
 const beforeDelete=loaded.roadTopology.nativeLinks.length;assert.ok(e.removeNativeConnection(loaded,r.newIds[1]));assert.equal(loaded.roadTopology.nativeLinks.length,beforeDelete-1);
}
{
 const e=createEngine(24),s=e.fresh('native-curve-crossing');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=100000;syncCityRoadGraph(s,{enable:true});
 const a=e.buildNativeConnection(s,point(4,6),point(14,6),{control:point(9,10)});assert.equal(a.error,null);
 const r=e.buildNativeConnection(s,point(9,4),point(9,12));assert.equal(r.error,null);assert.equal(r.junctions.length,1);close(r.junctions[0],point(9,8));
 const old=s.roadTopology.nativeLinks.filter(v=>!r.newIds.includes(v.id));assert.equal(old.length,2);
 for(const [i,edge] of old.entries())for(const t of [0,.25,.5,1])close(cubicRoadPoint(edge.points,t),cubicRoadPoint(a.points,(i+t)/2));
 assert.deepEqual(e.migrate(JSON.parse(JSON.stringify(s))).roadTopology,s.roadTopology);
}
console.log('Native junctions: atomic multi-crossing, T junctions, curved subdivision, spacing, persistence and removal passed');

import {makeNativeConstructionLab,NATIVE_STRESS_CASES} from './visual-lab.mjs';
{
 const e=createEngine(128),s=makeNativeConstructionLab(e.fresh,e.buildNativeConnection,e.place);
 assert.equal(s.constructionLab,true);assert.equal(s.minute,720);assert.equal(s.pop,0);assert.equal(s.citizens.length,0);
 assert.equal(s.tiles.filter(t=>t.kind==='road').length,0);assert.ok(s.roadTopology.nativeLinks.length>30);
 assert.equal(NATIVE_STRESS_CASES.length,10);assert.equal(s.tiles.filter(t=>t.kind==='park').length,4);
 const g=roadRuntime(s).graph;assert.ok(g.serialize().nodes.filter(n=>g.neighbors(n.id).length===4).length>=12);
 const snap=JSON.stringify(s.roadTopology),again=makeNativeConstructionLab(e.fresh,e.buildNativeConnection,e.place);assert.equal(JSON.stringify(again.roadTopology),snap);
}
console.log('Native stress fixture: production API only, deterministic, no parcel roads or citizens passed');

{
 const e=createEngine(24),s=e.fresh('free-building-preview');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const box=(x,y,width=.2,depth=.2,angle=0)=>({x,y,width,depth,angle});
 const a={id:'future-a',...box(4.25,4.25,.3,.3)};
 // Two disjoint buildings can occupy the same acceleration cell.
 const sameCell=e.planFreeBuildingFootprint(s,box(4.75,4.75,.3,.3,Math.PI/4),[a]);
 assert.equal(sameCell.error,null);assert.deepEqual(sameCell.cells,[e.id(4,4)]);
 assert.equal(e.planFreeBuildingFootprint(s,box(4.25,4.25,.2,.2,Math.PI/4),[a]).blockers[0].type,'free-building');
 // Edge-only contact between rectangles is not an intersection.
 assert.equal(e.planFreeBuildingFootprint(s,box(4.5,4.25,.2,.2),[a]).error,null);
 assert.ok(e.planFreeBuildingFootprint(s,box(.1,.1,1,1,Math.PI/4)).error);
 assert.ok(e.planFreeBuildingFootprint(s,box(4,4,0,1)).error);
 s.tiles[e.id(5,5)].zone='residential';
 assert.equal(e.planFreeBuildingFootprint(s,box(5.5,5.5)).blockers[0].type,'zone');
 s.tiles[e.id(5,5)].zone=null;s.tiles[e.id(5,5)].terrain='water';
 assert.equal(e.planFreeBuildingFootprint(s,box(5.5,5.5)).blockers[0].type,'water');
 s.tiles[e.id(5,5)].terrain='grass';s.tiles[e.id(5,5)].elevation=3;
 assert.ok(e.planFreeBuildingFootprint(s,box(5,5.5,.5,.5)).blockers.some(v=>v.type==='grade'));
 s.tiles[e.id(5,5)].elevation=0;
 const road=e.buildNativeConnection(s,point(4,6),point(12,6));assert.equal(road.error,null);
 const before=JSON.stringify(s);
 const hit=e.planFreeBuildingFootprint(s,box(8,6.1,.25,.25,Math.PI/4));
 assert.ok(hit.blockers.some(v=>v.type==='native-road'&&v.id===road.id));
 assert.equal(e.planFreeBuildingFootprint(s,box(8,7.5,.5,.5,Math.PI/4)).error,null);
 assert.equal(JSON.stringify(s),before);
 assert.ok(e.removeNativeConnection(s,road.id));
 assert.equal(e.planFreeBuildingFootprint(s,box(8,6.1,.25,.25,Math.PI/4)).error,null);
}
console.log('Free building preview: same-cell independent shapes, rotation, contact, grade, native road collision and pure inspection passed');

{
 const e=createEngine(24),s=e.fresh('persistent-native-buildings');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const box=(x,y,width=.2,depth=.2,angle=0)=>({kind:'park',x,y,width,depth,angle});
 const a=e.buildNativeBuilding(s,box(4.25,4.25,.3,.3));assert.equal(a.error,null);assert.equal(a.building.id,'nb:1');assert.equal(s.money,99991);
 const b=e.buildNativeBuilding(s,box(4.75,4.75,.3,.3,Math.PI/4));assert.equal(b.error,null);assert.equal(b.building.id,'nb:2');
 assert.equal(s.tiles[e.id(4,4)].kind,null);
 const before=JSON.stringify(s);
 assert.ok(e.buildNativeBuilding(s,box(4.25,4.25)).error);
 assert.equal(JSON.stringify(s),before);
 assert.ok(e.place(s,4,4,'park'));
 const c=e.buildNativeBuilding(s,box(8,6,.4,.4,Math.PI/4));assert.equal(c.error,null);
 const snapshot=JSON.stringify(s);
 assert.ok(e.buildNativeConnection(s,point(4,6),point(12,6)).error);
 assert.equal(JSON.stringify(s),snapshot);
 // Road and building may share an index cell if their polygons do not intersect.
 const d=e.buildNativeBuilding(s,box(8.5,7.9,.2,.2));assert.equal(d.error,null);
 assert.ok(e.removeNativeBuilding(s,c.building.id));
 const road=e.buildNativeConnection(s,point(4,6),point(12,6));assert.equal(road.error,null);
 assert.ok(e.buildNativeBuilding(s,box(8,6)).error);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);
 assert.deepEqual(loaded.nativeBuildings,s.nativeBuildings);assert.equal(loaded.nextNativeBuildingId,s.nextNativeBuildingId);
 const bad=JSON.parse(JSON.stringify(s));bad.nativeBuildings.push({...bad.nativeBuildings[0]});assert.equal(e.migrate(bad),null);
 assert.ok(e.removeNativeBuilding(loaded,a.building.id));assert.equal(e.removeNativeBuilding(loaded,a.building.id),false);
 const next=e.buildNativeBuilding(loaded,box(4.25,4.25,.3,.3));assert.equal(next.error,null);assert.equal(next.building.id,'nb:5');
 const money=loaded.money;loaded.money=0;const poor=JSON.stringify(loaded);
 assert.ok(e.buildNativeBuilding(loaded,box(10,10)).error);assert.equal(JSON.stringify(loaded),poor);loaded.money=money;
}
console.log('Native building entities: atomic placement, shared road clearance, stable IDs, demolition, save integrity and legacy protection passed');

{
 const e=createEngine(24),s=e.fresh('native-building-alignment');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const box=(x,y)=>({kind:'park',x,y,width:.8,depth:.6,angle:0});
 const a=e.buildNativeConnection(s,point(3,5),point(11,5));assert.equal(a.error,null);
 const before=JSON.stringify(s);
 const north=e.alignNativeBuilding(s,box(7,3.8)),south=e.alignNativeBuilding(s,box(7,6.2));
 assert.ok(north&&south);assert.equal(north.roadId,a.id);assert.equal(south.roadId,a.id);
 assert.equal(north.plan.error,null);assert.equal(south.plan.error,null);
 assert.ok(north.spec.y<5&&south.spec.y>5);
 assert.ok(Math.abs(Math.abs(north.spec.angle-south.spec.angle)-Math.PI)<1e-7);
 assert.equal(JSON.stringify(s),before);
 assert.equal(e.alignNativeBuilding(s,box(20,20)),null);
 assert.equal(e.buildNativeBuilding(s,south.spec).error,null);
 assert.ok(e.alignNativeBuilding(s,box(7,6.2)).plan.error);
 const diagonal=e.buildNativeConnection(s,point(3,11),point(9,17));assert.equal(diagonal.error,null);
 const d=e.alignNativeBuilding(s,box(5,15));assert.equal(d.roadId,diagonal.id);assert.equal(d.plan.error,null);
 assert.ok(Math.abs(Math.abs(Math.cos(d.spec.angle))-Math.SQRT1_2)<1e-6);
 const curve=e.buildNativeConnection(s,point(13,10),point(21,10),{control:point(17,14)});assert.equal(curve.error,null);
 const f=e.alignNativeBuilding(s,box(15,13));assert.equal(f.roadId,curve.id);assert.equal(f.plan.error,null);
 assert.ok(Math.abs(Math.sin(f.spec.angle))>.05);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);
 assert.deepEqual(e.alignNativeBuilding(loaded,box(15,13))?.spec,f.spec);
 assert.ok(e.removeNativeConnection(s,curve.id));assert.equal(e.alignNativeBuilding(s,box(17,12)),null);
}
console.log('Native building alignment: road sides, tangent, curved clearance, pure preview, blocked sites and reload passed');

{
 const e=createEngine(24),s=e.fresh('adaptive-native-parcels');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const line=e.buildNativeConnection(s,point(3,6),point(13,6));assert.equal(line.error,null);
 const snapshot=JSON.stringify(s);
 const p=e.planNativeParcels(s,line.id,{width:1.4,depth:1.2});
 assert.equal(p.error,null);assert.ok(p.parcels.length>=8);assert.equal(p.rejected.length,0);
 assert.ok(p.parcels.some(v=>v.side==='left')&&p.parcels.some(v=>v.side==='right'));
 assert.ok(p.parcels.every(v=>v.polygon.length===4&&v.zone==='residential'));
 assert.deepEqual(e.planNativeParcels(s,line.id,{width:1.4,depth:1.2}),p);
 assert.equal(JSON.stringify(s),snapshot);
 const first=p.parcels[0],center=first.polygon.reduce((v,q)=>({x:v.x+q.x/4,y:v.y+q.y/4}),{x:0,y:0});
 assert.equal(e.buildNativeBuilding(s,{...center,kind:'park',width:.2,depth:.2,angle:0}).error,null);
 const blocked=e.planNativeParcels(s,line.id,{width:1.4,depth:1.2});
 assert.ok(blocked.rejected.some(v=>v.id===first.id&&v.blockers.some(b=>b.type==='free-building')));
 const curve=e.buildNativeConnection(s,point(3,14),point(13,14),{control:point(8,17)});assert.equal(curve.error,null);
 const q=e.planNativeParcels(s,curve.id,{width:1.2,depth:.8,zone:'commercial'});
 assert.ok(q.parcels.length>=4);assert.ok(q.parcels.every(v=>v.zone==='commercial'));
 assert.ok(q.parcels.some(v=>Math.abs(v.frontage[0].y-v.frontage[1].y)>.05));
 assert.ok(e.planNativeParcels(s,curve.id,{width:0}).error);
 assert.ok(e.planNativeParcels(s,curve.id,{zone:'unknown'}).error);
 assert.ok(e.removeNativeConnection(s,curve.id));assert.ok(e.planNativeParcels(s,curve.id).error);
}
console.log('Adaptive native frontage: deterministic arc-length lots, both sides, curved geometry, existing building blockers and pure preview passed');

{
 const e=createEngine(24),s=e.fresh('persistent-native-parcels');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const road=e.buildNativeConnection(s,point(3,6),point(13,6));assert.equal(road.error,null);
 const opts={width:1.4,depth:2,side:'right',zone:'industrial'};
 const preview=e.planNativeParcels(s,road.id,opts);assert.ok(preview.parcels.length>=4);
 const result=e.buildNativeParcels(s,road.id,opts);assert.equal(result.error,null);
 assert.equal(result.parcels.length,preview.parcels.length);
 const first=result.parcels[0];assert.equal(first.id,'np:1');assert.equal(first.zone,'industrial');
 assert.equal(first.sourceRoadId,road.id);assert.deepEqual(first.polygon,preview.parcels[0].polygon);
 const saved=JSON.stringify(s);
 assert.ok(e.buildNativeParcels(s,road.id,opts).error);assert.equal(JSON.stringify(s),saved);
 const center=first.polygon.reduce((v,q)=>({x:v.x+q.x/4,y:v.y+q.y/4}),{x:0,y:0});
 const box={...center,kind:'park',width:.2,depth:.2,angle:0};
 assert.ok(e.planNativeBuilding(s,box).blockers.some(b=>b.type==='parcel'&&b.id===first.id));
 const crossing=e.buildNativeConnection(s,point(center.x-.3,center.y),point(center.x+.3,center.y));
 assert.ok(crossing.error);assert.equal(JSON.stringify(s),saved);
 const loaded=e.migrate(JSON.parse(saved));assert.ok(loaded);assert.deepEqual(loaded.nativeParcels,s.nativeParcels);
 const invalid=JSON.parse(saved);invalid.nativeParcels.push({...first});assert.equal(e.migrate(invalid),null);
 assert.ok(e.removeNativeConnection(loaded,road.id));assert.deepEqual(loaded.nativeParcels,s.nativeParcels);
 assert.ok(e.migrate(JSON.parse(JSON.stringify(loaded))));
 assert.ok(e.removeNativeParcel(loaded,first.id));assert.equal(e.removeNativeParcel(loaded,first.id),false);
 assert.equal(e.buildNativeBuilding(loaded,box).error,null);
}
console.log('Persistent native parcels: stable geometry, no duplicate reservations, reciprocal road/building clearance, save integrity and demolition passed');

{
 const e=createEngine(24),s=e.fresh('native-parcel-buildings');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const road=e.buildNativeConnection(s,point(3,6),point(13,6));assert.equal(road.error,null);
 const lots=e.buildNativeParcels(s,road.id,{width:1.5,depth:2,side:'both',zone:'residential'});
 assert.equal(lots.error,null);
 const lot=lots.parcels[0],other=lots.parcels[1],snapshot=JSON.stringify(s);
 const plan=e.planParcelBuilding(s,lot.id);assert.equal(plan.error,null);assert.equal(plan.building.kind,'home');assert.equal(plan.building.parcelId,lot.id);
 assert.equal(JSON.stringify(s),snapshot);
 assert.ok(e.planParcelBuilding(s,lot.id,{kind:'factory'}).error);
 assert.ok(e.planParcelBuilding(s,lot.id,{width:10,depth:10,shrink:false}).error);
 assert.ok(e.planNativeBuilding(s,{...plan.building,x:plan.building.x+10}).error);
 assert.ok(e.planNativeBuilding(s,{...plan.building,parcelId:other.id}).error);
 const built=e.buildParcelBuilding(s,lot.id);assert.equal(built.error,null);assert.equal(built.building.parcelId,lot.id);
 const occupied=JSON.stringify(s);
 assert.ok(e.buildParcelBuilding(s,lot.id).error);assert.equal(e.removeNativeParcel(s,lot.id),false);assert.equal(JSON.stringify(s),occupied);
 const loaded=e.migrate(JSON.parse(occupied));assert.ok(loaded);assert.deepEqual(loaded.nativeBuildings,s.nativeBuildings);
 const bad=JSON.parse(occupied);bad.nativeBuildings[0].parcelId=other.id;assert.equal(e.migrate(bad),null);
 assert.ok(e.removeNativeBuilding(loaded,built.building.id));assert.ok(e.removeNativeParcel(loaded,lot.id));
}
console.log('Native parcel buildings: automatic fitting, zone compatibility, ownership, containment, rollback and persistence passed');

{
 const e=createEngine(24),s=e.fresh('native-blocks');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const road=(a,b,options=null)=>{const r=e.buildNativeConnection(s,a,b,options);assert.equal(r.error,null);return r;};
 const a=road(point(4,4),point(12,4));
 const b=road(a.to,point(12,12));
 const c=road(b.to,point(4,12));
 assert.equal(e.detectNativeBlocks(s).length,0);
 const d=road(c.to,a.from);
 let blocks=e.detectNativeBlocks(s);
 assert.equal(blocks.length,1);assert.ok(Math.abs(blocks[0].area-64)<1e-7);
 assert.equal(blocks[0].roadIds.length,4);
 const interior=e.planNativeBlockInterior(s,blocks[0].id);
 assert.equal(interior.error,null);assert.ok(interior.area>0&&interior.area<64);
 assert.ok(Math.abs(interior.area-(8-2*interior.offset)**2)<1e-6);
 assert.equal(interior.conservative,false);
 const wider=e.planNativeBlockInterior(s,blocks[0].id,{setback:.8});assert.equal(wider.error,null);assert.ok(wider.area<interior.area);
 assert.ok(e.planNativeBlockInterior(s,blocks[0].id,{setback:-1}).error);
 const initial=JSON.stringify(s);
 assert.deepEqual(e.detectNativeBlocks(s),blocks);assert.equal(JSON.stringify(s),initial);
 const spur=road(point(8,4),point(8,7));
 blocks=e.detectNativeBlocks(s);assert.equal(blocks.length,1);assert.ok(Math.abs(blocks[0].area-64)<1e-7);
 assert.ok(blocks[0].interiorRoadIds.includes(spur.id));
 assert.ok(e.planNativeBlockInterior(s,blocks[0].id).error);
 assert.ok(e.removeNativeConnection(s,spur.id));
 const split=road(spur.from,point(8,12));
 blocks=e.detectNativeBlocks(s);assert.equal(blocks.length,2);assert.ok(blocks.every(f=>Math.abs(f.area-32)<1e-7));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.deepEqual(e.detectNativeBlocks(loaded),blocks);
 assert.ok(e.removeNativeConnection(s,split.id));assert.equal(e.detectNativeBlocks(s).length,1);
 assert.ok(e.removeNativeConnection(s,b.id));assert.equal(e.detectNativeBlocks(s).length,0);
}
{
 const e=createEngine(24),s=e.fresh('curved-native-block');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const a=e.buildNativeConnection(s,point(5,6),point(13,6),{control:point(9,3)});assert.equal(a.error,null);
 const b=e.buildNativeConnection(s,a.to,point(13,14));assert.equal(b.error,null);
 const c=e.buildNativeConnection(s,b.to,point(5,14));assert.equal(c.error,null);
 const d=e.buildNativeConnection(s,c.to,a.from);assert.equal(d.error,null);
 const blocks=e.detectNativeBlocks(s);assert.equal(blocks.length,1);assert.ok(blocks[0].area>64);assert.ok(blocks[0].polygon.some(p=>p.y<5.9));
 const interior=e.planNativeBlockInterior(s,blocks[0].id);assert.equal(interior.error,null);assert.ok(interior.area>0&&interior.area<blocks[0].area);
}
console.log('Native blocks: open chains, closed faces, interior spurs, subdivision, removal, curved boundaries and reload passed');

{
 const e=createEngine(24),s=e.fresh('native-block-parcels');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const a=e.buildNativeConnection(s,point(4,4),point(12,4));assert.equal(a.error,null);
 const b=e.buildNativeConnection(s,a.to,point(12,12));assert.equal(b.error,null);
 const c=e.buildNativeConnection(s,b.to,point(4,12));assert.equal(c.error,null);
 assert.equal(e.buildNativeConnection(s,c.to,a.from).error,null);
 const block=e.detectNativeBlocks(s)[0],before=JSON.stringify(s);
 const opts={width:1.4,depth:2,zone:'residential'};
 const preview=e.planNativeBlockParcels(s,block.id,opts);assert.equal(preview.error,null);
 assert.ok(preview.parcels.length>=8);assert.ok(preview.coverage>0&&preview.coverage<=1);
 assert.ok(preview.parcels.every(p=>block.roadIds.includes(p.roadId)));
 assert.deepEqual(e.planNativeBlockParcels(s,block.id,opts),preview);
 assert.equal(JSON.stringify(s),before);
 const built=e.buildNativeBlockParcels(s,block.id,opts);assert.equal(built.error,null);
 assert.equal(built.parcels.length,preview.parcels.length);
 assert.deepEqual(built.parcels.map(p=>p.polygon),preview.parcels.map(p=>p.polygon));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.deepEqual(loaded.nativeParcels,s.nativeParcels);
 const plan=e.planParcelBuilding(s,built.parcels[0].id);assert.equal(plan.error,null);
 assert.equal(e.buildParcelBuilding(s,built.parcels[0].id).error,null);
 assert.ok(e.planNativeBlockParcels(s,'missing').error);
 const repeat=JSON.stringify(s);assert.ok(e.buildNativeBlockParcels(s,block.id,opts).error);assert.equal(JSON.stringify(s),repeat);
}
console.log('Native block subdivision: inward frontage, adaptive lots, deterministic preview, persistence and building placement passed');
