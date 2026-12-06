import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {nativeAlignment,cubicRoadPoint} from './road-graph.mjs';
import {makeNativeVerticalProfile,planNativeVerticalAlignment} from './road-vertical.mjs';
{
 const a={x:4,y:4,z:0},b={x:12,y:4,z:0},control={x:8,y:5,z:0};
 const flat=makeNativeVerticalProfile(a,b,{control});assert.equal(flat.error,null);assert.deepEqual(flat.points,nativeAlignment(a,b,control));
 const slope=makeNativeVerticalProfile(a,{...b,z:.8});assert.equal(slope.error,null);assert.ok(slope.upperGrade<=.12);assert.ok(slope.upperGrade>=.1-1e-9);
 for(let i=0;i<=20;i++)assert.ok(Math.abs(cubicRoadPoint(slope.points,i/20).z-.8*i/20)<1e-9);
 const eased=makeNativeVerticalProfile(a,{...b,z:.5},{startGrade:0,endGrade:0});assert.equal(eased.error,null);assert.equal(eased.points[1].z,0);assert.equal(eased.points[2].z,.5);
 assert.ok(makeNativeVerticalProfile(a,{...b,z:2}).error);
 assert.ok(makeNativeVerticalProfile(a,{...b,z:.8},{startGrade:0,endGrade:0}).error);
 assert.ok(makeNativeVerticalProfile(a,b,{maxGrade:.5}).error);
}
{
 const e=createEngine(24),s=e.fresh('vertical-road-profile');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 assert.equal(e.buildNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0}).error,null);
 const before=JSON.stringify(s);
 const bridge=planNativeVerticalAlignment(s,{x:8,y:4,z:1},{x:8,y:12,z:1.5});assert.equal(bridge.error,null);assert.equal(bridge.corridor.blockers.length,0);
 assert.ok(planNativeVerticalAlignment(s,{x:8,y:4,z:0},{x:8,y:12,z:0}).error);
 assert.equal(JSON.stringify(s),before);
 assert.ok(e.buildNativeConnection(s,{x:8,y:4,z:1},{x:8,y:12,z:1.5}).error);
}
console.log('Native road profiles: flat compatibility, slope bounds, eased transitions and grade-separated previews passed');
