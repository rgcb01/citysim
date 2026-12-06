import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {createWorldVolumeIndex} from './world-volumes.mjs';
import {inspectWorldCorridor} from './world-corridors.mjs';
const line=(a,b)=>[a,...[1/3,2/3].map(t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t})),b];
const square=(x,y)=>[{x:x-.1,y:y-.1},{x:x+.1,y:y-.1},{x:x+.1,y:y+.1},{x:x-.1,y:y+.1}];
{
 const i=createWorldVolumeIndex(),points=line({x:3,y:8,z:0},{x:13,y:8,z:4});
 i.setRoad('slope',{points,radius:.25});
 assert.deepEqual(i.queryPrism({polygon:square(4,8),zMin:3,zMax:4}),[]);
 assert.equal(i.queryPrism({polygon:square(4,8),zMin:.3,zMax:.5})[0].id,'slope');
 assert.deepEqual(i.queryPrism({polygon:square(12,8),zMin:0,zMax:1}),[]);
 assert.equal(i.queryPrism({polygon:square(12,8),zMin:3.5,zMax:4})[0].id,'slope');
}
{
 const e=createEngine(24),s=e.fresh('corridor');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const road=e.buildNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0});assert.equal(road.error,null);
 const q=z=>inspectWorldCorridor(s,{points:line({x:8,y:4,z},{x:8,y:12,z})});
 const before=JSON.stringify(s);
 const at=q(0);assert.equal(at.error,null);assert.ok(at.blockers.some(v=>v.kind==='road'));assert.ok(at.sections.every(v=>v.environment==='mixed'));
 const bridge=q(2);assert.equal(bridge.error,null);assert.ok(bridge.sections.length>1);assert.equal(bridge.blockers.length,0);assert.ok(bridge.sections.every(v=>v.environment==='air'));assert.ok(bridge.minGroundClearance>1.9);
 const tunnel=q(-2);assert.equal(tunnel.error,null);assert.equal(tunnel.blockers.length,0);assert.ok(tunnel.sections.every(v=>v.environment==='solid'));assert.ok(tunnel.minCover>1.8);
 const ramp=inspectWorldCorridor(s,{points:line({x:8,y:4,z:0},{x:8,y:12,z:2})});assert.equal(ramp.error,null);assert.ok(Math.abs(ramp.maxChordGrade-.25)<1e-9);assert.ok(Math.abs(ramp.length-Math.hypot(8,2))<1e-9);assert.ok(ramp.sections.some(v=>v.environment==='mixed'));assert.ok(ramp.sections.some(v=>v.environment==='air'));
 assert.ok(inspectWorldCorridor(s,{points:line({x:0,y:4,z:0},{x:0,y:12,z:0})}).error);
 assert.equal(JSON.stringify(s),before);
}
console.log('World corridors: local height bounds, stacked crossings, slopes, terrain environments and read-only analysis passed');
