import {createWorldSurface} from './world-space.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {tunnelApproachGeometry} from './road-tunnel-geometry.mjs';
import {syncCityRoadGraph,graphNodeRoute} from './road-graph.mjs';
import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {inspectTerrainEarthwork} from './world-terrain-volume.mjs';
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
 const plan=e.planNativeConnection(s,street.to,tunnel.from,opts);assert.equal(plan.error,null,plan.error);assert.equal(plan.previewOnly,true);
 assert.equal(plan.openPolygon.length,4);assert.equal(plan.coveredPolygon.length,4);
 assert.ok(Math.abs(plan.grade-.1)<1e-8);assert.ok(Math.abs(plan.portal.x-12)<1e-8);assert.ok(Math.abs(plan.portal.z+.8)<1e-8);
 assert.ok(plan.cut>0&&plan.coveredVolume>0&&plan.cost>0);assert.equal(plan.requiresDrainage,true);
 assert.ok(e.planNativeConnection(s,{x:10,y:8,z:0},tunnel.from,opts).error);
 assert.ok(e.planNativeConnection(s,{x:4,y:9,z:0},tunnel.from,opts).error);
 assert.ok(e.buildNativeConnection(s,street.to,tunnel.from,opts).error);
 assert.equal(JSON.stringify(s),before);
}
console.log('Tunnel approaches: inclined cut/fill integrals, portal position, grade, drainage, alignment and read-only preview passed');

{
 const e=createEngine(32),s=e.fresh('dry-portal');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=6;}
 s.money=100000;initializeWorldTerrain(s);
 const street=e.buildNativeConnection(s,{x:2,y:8,z:2},{x:4,y:8,z:2});assert.equal(street.error,null,street.error);
 const tunnel=e.buildNativeConnection(s,{x:14,y:8,z:1},{x:20,y:8,z:1},{profile:'tunnel'});assert.equal(tunnel.error,null,tunnel.error);
 const opts={profile:'tunnel-approach'},before=JSON.stringify(s),money=s.money;
 const p=e.planNativeConnection(s,street.to,tunnel.from,opts);assert.equal(p.error,null,p.error);assert.equal(p.previewOnly,false);assert.equal(JSON.stringify(s),before);
 const built=e.buildNativeConnection(s,street.to,tunnel.from,opts);assert.equal(built.error,null,built.error);assert.equal(s.money,money-built.cost);
 const g=tunnelApproachGeometry(built.points),surface=createWorldSurface(s);
 assert.ok(Math.abs(surface.sample(8,8).z-1.45)<1e-8);assert.equal(surface.sample(8,9).z,2);
 assert.ok(surface.cellTriangles(8,8).walls.length);
 const volume=inspectTerrainVolume(s,{polygon:g.gallery.polygon,zMin:g.gallery.zMin,zMax:g.gallery.zMax});
 assert.ok(Math.abs(volume.cavityVolume-((g.gallery.polygon[1].x-g.gallery.polygon[0].x)*(g.gallery.polygon[3].y-g.gallery.polygon[0].y)*.6))<1e-8);
 assert.ok(graphNodeRoute(syncCityRoadGraph(s,{rebuild:true}),street.from,tunnel.to));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);
 assert.ok(graphNodeRoute(syncCityRoadGraph(loaded,{rebuild:true}),street.from,tunnel.to));
 assert.ok(Math.abs(createWorldSurface(loaded).sample(8,8).z-1.45)<1e-8);
 assert.ok(e.removeNativeConnection(loaded,tunnel.id));assert.ok(!loaded.roadTopology.nativeLinks.some(v=>v.id===built.id));assert.equal(createWorldSurface(loaded).sample(8,8).z,2);
}
console.log('Dry tunnel portal: transactional construction, connected graph, actual sloping excavation, persistence and removal passed');
