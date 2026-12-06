import assert from 'node:assert/strict';
import {createWorldIndex,worldBoundsOverlap,worldPolygonBounds,createWorldSurface,initializeWorldTerrain,validWorldTerrain,syncLegacyTerrainChanges,pickWorldTriangle,clipWorldWater,worldCellIsLevel,WORLD_CHUNK_SIZE} from './world-space.mjs';
{
 const index=createWorldIndex(),entries=new Map();
 // Deterministic arbitrary, negative, boundary-crossing and stacked bounds.
 let seed=17;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<500;i++){
  const x=rnd()*160-80,y=rnd()*160-80,z=rnd()*10-5;
  const b={xMin:x,xMax:x+rnd()*20,yMin:y,yMax:y+rnd()*20,...(i%3?{zMin:z,zMax:z+1}: {})};
  entries.set('obj:'+i,b);index.set('obj:'+i,b);
 }
 for(let i=0;i<200;i++){
  const x=rnd()*180-90,y=rnd()*180-90,z=rnd()*10-5,b={xMin:x,xMax:x+12,yMin:y,yMax:y+12,...(i%2?{zMin:z,zMax:z+2}:{})};
  assert.deepEqual(index.query(b),[...entries].filter(([,v])=>worldBoundsOverlap(v,b)).map(([k])=>k).sort());
 }
 const b={xMin:8,xMax:8,yMin:0,yMax:8,zMin:0,zMax:1};
 index.set('edge',b);assert.ok(index.query({xMin:7,xMax:8,yMin:4,yMax:5}).includes('edge'));
 assert.ok(!index.query({...b,zMin:2,zMax:3}).includes('edge'));
 index.set('edge',{...b,xMin:50,xMax:51});assert.ok(!index.query(b).includes('edge'));
 assert.equal(index.remove('edge'),true);assert.equal(index.remove('edge'),false);
 index.set('huge',{xMin:-1e6,xMax:1e6,yMin:-1e6,yMax:1e6});assert.ok(index.query(b).includes('huge'));
 assert.ok(index.query({xMin:-1e6,xMax:1e6,yMin:-1e6,yMax:1e6}).includes('huge'));
 assert.deepEqual(worldPolygonBounds([{x:1.4,y:-2},{x:2.2,y:5}]),{xMin:1.4,xMax:2.2,yMin:-2,yMax:5});
}
{
 const n=24,state={size:n,tiles:Array.from({length:n*n},(_,k)=>({elevation:k%n+2*Math.floor(k/n)}))};
 const surface=createWorldSurface(state),p=surface.sample(10.4,11.7);
 // A linear field remains linear away from the outermost border.
 assert.ok(Math.abs(p.z-(10.4-.5+2*(11.7-.5))/3)<1e-12);
 assert.ok(Math.abs(p.slope-Math.sqrt(5)/3)<1e-12);
 assert.ok(Math.abs(Math.hypot(p.normal.x,p.normal.y,p.normal.z)-1)<1e-12);
 assert.ok(Math.abs(surface.sample(8-1e-8,7.4).z-surface.sample(8+1e-8,7.4).z)<1e-6);
 assert.equal(surface.sample(-.01,0),null);assert.equal(surface.chunk(-1,0),null);
 const a=surface.chunk(0,0),b=surface.chunk(1,0),s=WORLD_CHUNK_SIZE;
 assert.deepEqual(a.vertices.filter(v=>v.x===s),b.vertices.filter(v=>v.x===s));
 for(const v of [...a.vertices,...b.vertices])assert.ok(Math.abs(surface.sample(v.x,v.y).z-v.z)<1e-12);
 assert.equal(a.triangles.length,2*s*s);
 assert.ok(a.triangles.every(t=>t.every(i=>i>=0&&i<a.vertices.length)));
 const flat=createWorldSurface({size:1,tiles:[{elevation:3}]});assert.equal(flat.sample(.2,.8).z,1);assert.equal(flat.sample(.2,.8).slope,0);
}
console.log('World foundation: chunk queries, continuous height and slopes, shared triangle mesh and seamless boundaries passed');

import {createEngine} from './simulation.mjs';
{
 const e=createEngine(24),s=e.fresh('world-save');
 for(const t of s.tiles){t.elevation=0;t.terrain='grass';t.kind=null;t.zone=null;}
 const snapshot=initializeWorldTerrain(s);
 assert.ok(validWorldTerrain(snapshot,24));
 // A saved native vertex must not be reconstructed from simulation tiles.
 snapshot.heights[8*25+8]=.375;snapshot.waterLevel=.25;
 snapshot.materials[8*24+8]='sand';
 const surface=createWorldSurface(s);
 assert.equal(surface.sample(8,8).z,.375);assert.equal(surface.sample(8.2,8.2).material,'sand');
 assert.equal(surface.sample(8,8).waterLevel,.25);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);
 assert.deepEqual(loaded.worldTerrain,snapshot);
 assert.equal(createWorldSurface(loaded).sample(8,8).z,.375);
 const bad=JSON.parse(JSON.stringify(s));bad.worldTerrain.heights.pop();assert.equal(e.migrate(bad),null);
 const badMaterial=JSON.parse(JSON.stringify(s));badMaterial.worldTerrain.materials[0]='unknown';assert.equal(e.migrate(badMaterial),null);
 s.tiles[4*24+4].elevation=3;s.tiles[4*24+4].terrain='forest';
 syncLegacyTerrainChanges(s,[4*24+4]);
 assert.equal(s.worldTerrain.revision,1);assert.equal(s.worldTerrain.heights[8*25+8],.375);
 assert.equal(createWorldSurface(s).sample(4,4).z,.25);
 assert.equal(createWorldSurface(s).sample(4.1,4.1).material,'forest');
 const expanded=createEngine(128).migrate(JSON.parse(JSON.stringify(s)));assert.ok(expanded);
 assert.equal(createWorldSurface(expanded).sample(60,60).z,.375);
 assert.equal(createWorldSurface(expanded).sample(60.1,60.1).material,'sand');
 assert.equal(expanded.worldTerrain.waterLevel,.25);
}
console.log('World terrain persistence: authoritative saved vertices, material field, water level, validation, local compatibility edits and map expansion passed');

{
 const n=8,s={size:n,tiles:Array.from({length:n*n},(_,i)=>({elevation:(i%n)+Math.floor(i/n)*.5,terrain:'grass'}))};
 const surface=createWorldSurface(s),cell=surface.cellTriangles(3,4);
 assert.equal(cell.triangles.length,2);assert.equal(cell.material,'grass');
 for(const rotation of [0,1,2,3]){
  const project=({x,y,z})=>{const a=[x,n-y,n-x,y][rotation],b=[y,x,n-y,n-x][rotation];return [(a-b)*24,(a+b)*12-z*27];};
  for(const world of cell.triangles){
   const point={x:0,y:0,z:0};
   for(let i=0;i<3;i++)for(const axis of ['x','y','z'])point[axis]+=world[i][axis]*[.2,.3,.5][i];
   const p=project(point),hit=pickWorldTriangle(world,world.map(project),...p);
   assert.ok(hit);
   for(const axis of ['x','y','z'])assert.ok(Math.abs(hit[axis]-point[axis])<1e-10);
   assert.ok(Math.abs(hit.z-surface.sample(hit.x,hit.y).z)<1e-10);
   assert.equal(pickWorldTriangle(world,world.map(project),p[0]+500,p[1]),null);
  }
 }
 assert.equal(surface.cellTriangles(-1,0),null);
}
console.log('World terrain rendering: shared triangle geometry and exact screen-to-world picking at four rotations passed');

import {planWorldBrush,applyWorldBrush} from './world-terrain-edit.mjs';
{
 const e=createEngine(24),s=e.fresh('world-brush');
 for(const t of s.tiles){t.elevation=0;t.terrain='grass';t.kind=null;t.zone=null;}
 s.money=100000;initializeWorldTerrain(s);
 const opts={x:8.25,y:8.25,radius:3,strength:.5,mode:'raise'},before=JSON.stringify(s);
 const p=planWorldBrush(s,opts);assert.equal(p.error,null);assert.ok(p.changes.length>5&&p.chunks.length===4);assert.equal(JSON.stringify(s),before);
 const result=applyWorldBrush(s,opts);assert.equal(result.error,null);assert.equal(s.money,100000-result.cost);assert.equal(s.worldTerrain.revision,1);
 const surface=createWorldSurface(s);assert.ok(surface.sample(8,8).z>0);assert.equal(surface.sample(2,2).z,0);
 assert.deepEqual(surface.chunk(0,0).vertices.filter(v=>v.x===8),surface.chunk(1,0).vertices.filter(v=>v.x===8));
 assert.ok(e.planNativeBuilding(s,{x:8,y:8,width:.2,depth:.2,angle:0,kind:'park'}).error);
 assert.ok(e.planNativeConnection(s,{x:6,y:8,z:0},{x:10,y:8,z:0}).error);
 assert.equal(applyWorldBrush(s,{...opts,mode:'smooth'}).error,null);
 assert.equal(applyWorldBrush(s,{...opts,mode:'level',target:0}).error,null);
 assert.equal(applyWorldBrush(s,{...opts,mode:'lower'}).error,null);
 const road=e.buildNativeConnection(s,{x:14,y:16,z:0},{x:20,y:16,z:0});assert.equal(road.error,null);
 const protectedSave=JSON.stringify(s);assert.ok(applyWorldBrush(s,{x:16,y:16,radius:2,mode:'raise'}).error);assert.equal(JSON.stringify(s),protectedSave);
 const loaded=e.migrate(JSON.parse(protectedSave));assert.ok(loaded);assert.deepEqual(loaded.worldTerrain,s.worldTerrain);
 const poor={...s,money:0};const snapshot=JSON.stringify(poor);assert.ok(applyWorldBrush(poor,{x:3,y:3,radius:2}).error);assert.equal(JSON.stringify(poor),snapshot);
}
console.log('World terrain brushes: radial edits, shared seams, persistence, atomic protection and level-only construction guards passed');

{
 const t=[{x:0,y:0,z:-1},{x:1,y:0,z:1},{x:0,y:1,z:1}],p=clipWorldWater(t,0);
 assert.equal(p.length,3);assert.ok(p.every(v=>v.z===0));
 const a=Math.abs(p.reduce((s,v,i)=>{const q=p[(i+1)%p.length];return s+v.x*q.y-v.y*q.x;},0))/2;
 assert.ok(Math.abs(a-.125)<1e-12);
 assert.deepEqual(clipWorldWater(t,-2),[]);
 assert.equal(clipWorldWater(t,2).length,3);
 const flat=t.map(v=>({...v,z:0}));assert.deepEqual(clipWorldWater(flat,0),[]);assert.equal(clipWorldWater(flat,0,true).length,3);
 const quad=clipWorldWater(t.map((v,i)=>({...v,z:i===2?1:-1})),0);assert.equal(quad.length,4);
}
{
 const e=createEngine(24),s=e.fresh('world-water');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const opt={x:8,y:8,radius:3,strength:1};
 assert.equal(applyWorldBrush(s,{...opt,mode:'lower'}).error,null);
 let surface=createWorldSurface(s);assert.equal(surface.sample(8,8).waterDepth,1);assert.equal(surface.sample(8,8).submerged,true);
 assert.equal(surface.sample(2,2).submerged,false);assert.ok(surface.cellTriangles(8,8).water.length);
 assert.equal(worldCellIsLevel(s,8,8,0),false);
 assert.ok(e.planNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0}).error);
 assert.ok(e.planNativeBuilding(s,{x:8,y:8,width:.2,depth:.2,angle:0,kind:'park'}).error);
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(loaded);assert.equal(createWorldSurface(loaded).sample(8,8).waterDepth,1);
 assert.equal(applyWorldBrush(s,{...opt,mode:'raise'}).error,null);
 surface=createWorldSurface(s);assert.equal(surface.sample(8,8).waterDepth,0);assert.equal(surface.sample(8,8).submerged,false);
 assert.deepEqual(surface.cellTriangles(8,8).water,[]);assert.equal(worldCellIsLevel(s,8,8,0),true);
 // A horizontal surface below water must be rejected even if flat.
 s.worldTerrain={...s.worldTerrain,waterLevel:.5};assert.equal(worldCellIsLevel(s,2,2,0),false);
}
console.log('World water: exact clipped shorelines, depth queries, dry/wet construction guards, excavation and reclamation passed');

import {createWorldVolumeIndex,nativeWorldVolumes,nativeBuildingHeight} from './world-volumes.mjs';
{
 const index=createWorldVolumeIndex(),poly=(x,y)=>[{x,y},{x:x+2,y},{x:x+2,y:y+2},{x,y:y+2}];
 const p=poly(7,7);
 index.setPrism('surface',{polygon:p,zMin:0,zMax:1});
 index.setPrism('tunnel',{polygon:p,zMin:-3,zMax:-2});
 index.setPrism('elevated',{polygon:p,zMin:3,zMax:4});
 const q=(zMin,zMax,extra={})=>index.queryPrism({polygon:p,zMin,zMax,...extra}).map(v=>v.id);
 assert.deepEqual(q(0,.5),['surface']);
 assert.deepEqual(q(-2.8,-2.2),['tunnel']);
 assert.deepEqual(q(3.1,3.5),['elevated']);
 assert.deepEqual(q(1,2),[]);
 assert.deepEqual(q(1,2,{clearance:.1}),['surface']);
 assert.deepEqual(q(-4,5),['elevated','surface','tunnel']);
 assert.deepEqual(q(0,.5,{ignore:['surface']}),[]);
 assert.equal(index.queryPrism({polygon:poly(9,7),zMin:0,zMax:1}).length,0);
 assert.throws(()=>index.setPrism('invalid',{polygon:p,zMin:1,zMax:1}));
 assert.throws(()=>index.setPrism('invalid',{polygon:[p[0],p[2],p[1],p[3]],zMin:0,zMax:1}));
 index.setPrism('surface',{polygon:p,zMin:5,zMax:6});assert.deepEqual(q(0,.5),[]);
 assert.equal(index.remove('surface'),true);assert.deepEqual(q(5,6),[]);
 const road=[{x:3,y:8,z:0},{x:6,y:8,z:0},{x:10,y:8,z:0},{x:13,y:8,z:0}];
 index.setRoad('road',{points:road});
 assert.deepEqual(q(-.04,.1),['road']);assert.deepEqual(q(.4,.9),[]);
 assert.equal(index.queryPrism({polygon:poly(7,10),zMin:-.04,zMax:.1}).length,0);
}
{
 const e=createEngine(24),s=e.fresh('world-volumes');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const road=e.buildNativeConnection(s,{x:4,y:4,z:0},{x:12,y:4,z:0});assert.equal(road.error,null);
 const building=e.buildNativeBuilding(s,{x:8,y:8,width:1,depth:1,angle:.3,kind:'home'});assert.equal(building.error,null);
 const before=JSON.stringify(s),index=nativeWorldVolumes(s);
 const poly=[{x:7.8,y:7.8},{x:8.2,y:7.8},{x:8.2,y:8.2},{x:7.8,y:8.2}];
 assert.equal(index.queryPrism({polygon:poly,zMin:.1,zMax:.2})[0].kind,'building');
 assert.equal(index.queryPrism({polygon:poly,zMin:1,zMax:2}).length,0);
 assert.equal(index.queryPrism({polygon:poly,zMin:-2,zMax:-1}).length,0);
 assert.equal(JSON.stringify(s),before);assert.ok(nativeBuildingHeight('factory')>nativeBuildingHeight('home'));
}
console.log('World volumes: layered occupancy, vertical clearance, exact convex/swept footprints and native snapshot passed');
