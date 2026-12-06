import assert from 'node:assert/strict';
import {createWorldIndex,worldBoundsOverlap,worldPolygonBounds,createWorldSurface,WORLD_CHUNK_SIZE} from './world-space.mjs';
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
