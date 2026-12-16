import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {inspectTerrainEarthwork} from './world-terrain-volume.mjs';
import {planNativeTunnelApproach} from './road-tunnel-approach.mjs';
{
 const e=createEngine(24),s=e.fresh('inclined-earthworks');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const polygon=[{x:3,y:3},{x:7,y:3},{x:7,y:5},{x:3,y:5}];
 const p=inspectTerrainEarthwork(s,{polygon,level:.5,gradeX:-.1});
 assert.equal(p.error,null);assert.ok(Math.abs(p.cut-.4)<1e-8);assert.ok(Math.abs(p.fill-.4)<1e-8);
 assert.ok(Math.abs(p.meanHeight)<1e-8);
 const street=e.buildNativeConnection(s,{x:2,y:8,z:0},{x:4,y:8,z:0});assert.equal(street.error,null);
 const tunnel=e.buildNativeConnection(s,{x:14,y:8,z:-1},{x:20,y:8,z:-1},{profile:'tunnel'});assert.equal(tunnel.error,null,tunnel.error);
 const opts={profile:'tunnel-approach'},before=JSON.stringify(s);
 // Geometry of the approach design (read-only planner).
 const plan=planNativeTunnelApproach(s,street.to,tunnel.from);assert.equal(plan.error,null,plan.error);assert.equal(plan.previewOnly,true);
 assert.equal(plan.openPolygon.length,4);assert.equal(plan.coveredPolygon.length,4);
 assert.ok(Math.abs(plan.grade-.1)<1e-8);assert.ok(Math.abs(plan.portal.x-12)<1e-8);assert.ok(Math.abs(plan.portal.z+.8)<1e-8);
 assert.ok(plan.cut>0&&plan.coveredVolume>0&&plan.cost>0);assert.equal(plan.requiresDrainage,true);
 assert.ok(e.planNativeConnection(s,{x:10,y:8,z:0},tunnel.from,opts).error);
 assert.ok(e.planNativeConnection(s,{x:4,y:9,z:0},tunnel.from,opts).error);
 assert.equal(JSON.stringify(s),before);
 // Below the water table the engine builds it as a sealed, drained trough.
 const engine=e.planNativeConnection(s,street.to,tunnel.from,opts);assert.equal(engine.error,null,engine.error);
 assert.equal(engine.previewOnly,false);assert.equal(engine.sealed,true);
 const built=e.buildNativeConnection(s,street.to,tunnel.from,opts);assert.equal(built.error,null,built.error);
 assert.equal(s.roadTopology.nativeLinks.find(l=>l.profile==='tunnel-access').sealed,true);
}
console.log('Tunnel approaches: inclined cut/fill integrals, portal position, grade, sealed drained trough and alignment passed');
