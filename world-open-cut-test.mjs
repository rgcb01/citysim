import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface,worldCellIsLevel} from './world-space.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {applyWorldBrush} from './world-terrain-edit.mjs';
{
 const e=createEngine(24),s=e.fresh('open-cuts');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=6;}
 s.money=100000;initializeWorldTerrain(s);
 const polygon=[{x:7.25,y:7.5},{x:9.25,y:7.5},{x:9.25,y:8.5},{x:7.25,y:8.5}],opts={polygon,level:1.725,gradeX:-.1};
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
 const before=JSON.stringify(s),p=e.planWorldOpenCut(s,opts);
 assert.equal(p.error,null,p.error);near(p.work.cut,2.2);assert.equal(JSON.stringify(s),before);
 assert.ok(e.buildWorldOpenCut(s,{...opts,level:0}).error);assert.equal(JSON.stringify(s),before);
 const built=e.buildWorldOpenCut(s,opts);assert.equal(built.error,null,built.error);assert.equal(s.money,100000-built.cost);assert.equal(s.pendingCapital.earthworks,built.cost);
 const surface=createWorldSurface(s);near(surface.sample(8.25,8).z,.9);near(surface.sample(7.1,8).z,2);
 const mesh=surface.cellTriangles(8,8),area=t=>Math.abs((t[1].x-t[0].x)*(t[2].y-t[0].y)-(t[1].y-t[0].y)*(t[2].x-t[0].x))/2;
 near(mesh.triangles.reduce((sum,t)=>sum+area(t),0),1);assert.ok(mesh.walls.length);
 assert.equal(mesh.water.length,0);
 for(const t of mesh.triangles){const center=t.reduce((a,v)=>({x:a.x+v.x/3,y:a.y+v.y/3,z:a.z+v.z/3}),{x:0,y:0,z:0});near(center.z,surface.sample(center.x,center.y).z);}
 assert.ok(surface.chunk(0,0).walls.length);assert.ok(surface.chunk(1,1).walls.length);
 near(inspectTerrainVolume(s,{polygon,zMin:.8,zMax:2}).solidVolume,.2);
 assert.equal(worldCellIsLevel(s,8,8,2),false);assert.equal(worldCellIsLevel(s,2,2,2),true);
 const committed=JSON.stringify(s);assert.ok(e.buildWorldOpenCut(s,opts).error);assert.ok(applyWorldBrush(s,{x:8,y:8,radius:2,mode:'lower'}).error);assert.equal(JSON.stringify(s),committed);
 const loaded=e.migrate(JSON.parse(committed));assert.ok(loaded);near(createWorldSurface(loaded).sample(8.25,8).z,.9);
 const expanded=createEngine(128).migrate(JSON.parse(committed));assert.ok(expanded);near(createWorldSurface(expanded).sample(60.25,60).z,.9);
 const bad=JSON.parse(committed);bad.worldCuts[0].level=9;assert.equal(e.migrate(bad),null);
}
console.log('World open cuts: exact boundaries, inclined floors, walls, shared mesh/volume queries, budget, protection and migration passed');
