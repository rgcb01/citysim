import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {planNativeConnection} from './road-native.mjs';
import {roadSurfaceBeds,nativeGradedJunctions,nativeSurfaceRoadbed} from './road-surface-bed.mjs';
const e=createEngine(24),p=(x,y,z)=>({x,y,z});
function world(){
 const s=e.fresh('surface-slope');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1000000;
 const terrain=initializeWorldTerrain(s),step=s.size+1;
 for(let y=0;y<=s.size;y++)for(let x=0;x<=s.size;x++)terrain.heights[y*step+x]=.08*x+.02*y;
 return s;
}
{
 const s=world(),surface=createWorldSurface(s),a=surface.sample(4,10),b=surface.sample(12,10);
 const before=JSON.stringify(s),plan=planNativeConnection(s,p(a.x,a.y,a.z),p(b.x,b.y,b.z));
 assert.equal(plan.error,null,plan.error);assert.ok(plan.earthwork);assert.equal(JSON.stringify(s),before);
 const built=e.buildNativeConnection(s,p(a.x,a.y,a.z),p(b.x,b.y,b.z));assert.equal(built.error,null,built.error);
 assert.equal(s.roadTopology.nativeLinks[0].earthwork,true);assert.equal(roadSurfaceBeds(s).length,1);
 const ground=createWorldSurface(s);assert.ok(Math.abs(ground.sample(8,10.2).z-((a.z+b.z)/2))<1e-7);
 const base=createWorldSurface(s,{includeRoadbeds:false});assert.ok(Math.abs(base.sample(8,10.2).z-ground.sample(8,10.2).z)>.001);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 assert.ok(e.removeNativeConnection(loaded,built.id));assert.equal(roadSurfaceBeds(loaded).length,0);
 assert.ok(Math.abs(createWorldSurface(loaded).sample(8,10.2).z-base.sample(8,10.2).z)<1e-7);
}
{
 const s=world(),surface=createWorldSurface(s),a=surface.sample(4,10),b=surface.sample(12,10);
 const first=e.buildNativeConnection(s,p(a.x,a.y,a.z),p(b.x,b.y,b.z));assert.equal(first.error,null,first.error);
 const c=createWorldSurface(s).sample(18,10),second=e.buildNativeConnection(s,first.to,p(c.x,c.y,c.z));assert.equal(second.error,null,second.error);
 assert.equal(s.roadTopology.nativeLinks.length,2);assert.equal(s.roadTopology.nativeLinks[0].to,s.roadTopology.nativeLinks[1].from);
}
{
 const s=world(),step=s.size+1;
 for(let y=0;y<=s.size;y++)for(let x=0;x<=s.size;x++)s.worldTerrain.heights[y*step+x]=.3*x;
 const surface=createWorldSurface(s),a=surface.sample(4,10),b=surface.sample(12,10),before=JSON.stringify(s);
 assert.ok(planNativeConnection(s,p(a.x,a.y,a.z),p(b.x,b.y,b.z)).error);assert.equal(JSON.stringify(s),before);
}
console.log('Graded surface roads: world-height endpoints, reversible cut/fill, persistence, continuity and excessive grade rejection passed');

{
 const s=world(),surface=createWorldSurface(s),a=surface.sample(4,10),b=surface.sample(12,10),control=p(8,12,.08*8+.02*12);
 const before=JSON.stringify(s),plan=planNativeConnection(s,p(a.x,a.y,a.z),p(b.x,b.y,b.z),{control,section:'avenue'});
 assert.equal(plan.error,null,plan.error);assert.ok(plan.earthwork);assert.equal(JSON.stringify(s),before);
 const built=e.buildNativeConnection(s,p(a.x,a.y,a.z),p(b.x,b.y,b.z),{control,section:'avenue'});
 assert.equal(built.error,null,built.error);
 const beds=roadSurfaceBeds(s);assert.ok(beds.length>=16);assert.ok(beds.every(b=>b.gradeX===beds[0].gradeX&&b.gradeY===beds[0].gradeY&&b.level===beds[0].level));
 const ground=createWorldSurface(s),base=createWorldSurface(s,{includeRoadbeds:false});
 assert.ok(Math.abs(ground.sample(8,11).z-(a.z+b.z)/2)<1e-7);
 assert.ok(Math.abs(base.sample(8,11).z-ground.sample(8,11).z)>.01);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 assert.ok(e.removeNativeConnection(loaded,built.id));assert.equal(roadSurfaceBeds(loaded).length,0);
 assert.ok(Math.abs(createWorldSurface(loaded).sample(8,11).z-base.sample(8,11).z)<1e-7);
}
console.log('Graded curved avenue: segmented roadbed, continuous height, persistence and demolition passed');

{
 const s=world(),ground=createWorldSurface(s),pt=(x,y)=>p(x,y,ground.sample(x,y).z);
 const a=e.buildNativeConnection(s,pt(4,10),pt(12,10));assert.equal(a.error,null,a.error);
 const before=JSON.stringify(s),plan=planNativeConnection(s,pt(8,6),pt(8,14));
 assert.equal(plan.error,null,plan.error);assert.equal(plan.junctions.length,1);assert.equal(JSON.stringify(s),before);
 const b=e.buildNativeConnection(s,pt(8,6),pt(8,14));assert.equal(b.error,null,b.error);
 assert.equal(s.roadTopology.nativeLinks.length,4);
 const id=b.junctions[0].id,arms=s.roadTopology.nativeLinks.filter(r=>r.from===id||r.to===id);
 assert.equal(arms.length,4);assert.ok(arms.every(r=>r.earthwork));
 const bed=nativeGradedJunctions(s.roadTopology.nativeLinks).get(id);
 assert.ok(bed&&!bed.error);assert.ok(Math.abs(bed.gradeX-.08)<1e-7);assert.ok(Math.abs(bed.gradeY-.02)<1e-7);
 assert.ok(Math.abs(createWorldSurface(s).sample(8.1,10.1).z-(ground.sample(8,10).z+.01))<1e-7);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 const c=e.buildNativeConnection(loaded,pt(6,6),pt(6,10));assert.equal(c.error,null,c.error);
 assert.equal(c.junctions.length,1);assert.equal(loaded.roadTopology.nativeLinks.length,6);
}
console.log('Graded junctions: persistent four-arm crossing, shared grade plane and T junction passed');

{
 const s=world(),step=s.size+1;
 for(let y=0;y<=s.size;y++)for(let x=0;x<=s.size;x++)s.worldTerrain.heights[y*step+x]=Math.max(0,x-8)*.08;
 const flat=e.buildNativeConnection(s,p(4,10,0),p(8,10,0));assert.equal(flat.error,null,flat.error);
 const before=JSON.stringify(s),plan=planNativeConnection(s,flat.to,p(16,10,.64));
 assert.equal(plan.error,null,plan.error);assert.equal(JSON.stringify(s),before);
 assert.ok(Math.abs(plan.points[1].z-plan.points[0].z)<1e-8);
 const up=e.buildNativeConnection(s,flat.to,p(16,10,.64));assert.equal(up.error,null,up.error);
 const link=s.roadTopology.nativeLinks.find(v=>v.id===up.id),bed=nativeSurfaceRoadbed(link);assert.ok(bed?.variable);
 assert.ok(bed.sections.length>=24);
 assert.ok(Math.abs(createWorldSurface(s).sample(12,10).z-.24)<1e-7);
 assert.ok(Math.abs(createWorldSurface(s,{includeRoadbeds:false}).sample(12,10).z-.32)<1e-7);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,s.roadTopology.nativeLinks);
 const onward=e.buildNativeConnection(loaded,up.to,p(20,10,.96));assert.equal(onward.error,null,onward.error);
 assert.ok(Math.abs((onward.points[1].z-onward.points[0].z)/(onward.points[1].x-onward.points[0].x)-.08)<1e-7);
}
console.log('Smooth grade transition: matched endpoint tangent, cubic elevation, derived cut/fill and persistence passed');
