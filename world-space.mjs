import {roadSurfaceBeds} from './road-surface-bed.mjs';
import {roadAccessCuts} from './road-tunnel-geometry.mjs';
import {cutHeight,cutContains,cutTerrainTriangles,cutWallFaces} from './world-cut-geometry.mjs';
// Shared world-coordinate primitives. Chunk boundaries never constrain
// geometry. An AABB index is only a broad phase: callers perform their
// exact curve/polygon/volume collision tests on the returned candidates.
export const WORLD_CHUNK_SIZE=8;
export const WORLD_ELEVATION_SCALE=1/3; // same z units as the native road graph
const MAX_BUCKETS=4096;
const validBox=b=>!!b&&[b.xMin,b.xMax,b.yMin,b.yMax].every(Number.isFinite)&&b.xMin<=b.xMax&&b.yMin<=b.yMax&&((b.zMin===undefined&&b.zMax===undefined)||(Number.isFinite(b.zMin)&&Number.isFinite(b.zMax)&&b.zMin<=b.zMax));
export function worldBoundsOverlap(a,b){
 return a.xMin<=b.xMax&&a.xMax>=b.xMin&&a.yMin<=b.yMax&&a.yMax>=b.yMin&&
 (a.zMin===undefined||b.zMin===undefined||a.zMin<=b.zMax&&a.zMax>=b.zMin);
}
export function worldPolygonBounds(p){
 if(!Array.isArray(p)||!p.length||p.some(v=>!v||!Number.isFinite(v.x)||!Number.isFinite(v.y)))throw Error('Invalid world polygon');
 let xMin=Infinity,xMax=-Infinity,yMin=Infinity,yMax=-Infinity;
 for(const v of p){xMin=Math.min(xMin,v.x);xMax=Math.max(xMax,v.x);yMin=Math.min(yMin,v.y);yMax=Math.max(yMax,v.y);}
 return {xMin,xMax,yMin,yMax};
}
export function createWorldIndex(chunkSize=WORLD_CHUNK_SIZE){
 if(!Number.isFinite(chunkSize)||chunkSize<=0)throw Error('Invalid world chunk size');
 const entries=new Map(),buckets=new Map(),overflow=new Set();
 function keys(b){
  const x0=Math.floor(b.xMin/chunkSize),x1=Math.floor(b.xMax/chunkSize),y0=Math.floor(b.yMin/chunkSize),y1=Math.floor(b.yMax/chunkSize);
  if(![x0,x1,y0,y1].every(Number.isSafeInteger)||(x1-x0+1)*(y1-y0+1)>MAX_BUCKETS)return null;
  const out=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)out.push(x+':'+y);return out;
 }
 function remove(id){
  const e=entries.get(id);if(!e)return false;
  if(e.keys)for(const k of e.keys){const b=buckets.get(k);b.delete(id);if(!b.size)buckets.delete(k);}
  else overflow.delete(id);
  entries.delete(id);return true;
 }
 function set(id,bounds){
  if(typeof id!=='string'||!id||!validBox(bounds))throw Error('Invalid world index entry');
  remove(id);const b={...bounds},ks=keys(b);entries.set(id,{bounds:b,keys:ks});
  if(!ks)overflow.add(id);else for(const k of ks){if(!buckets.has(k))buckets.set(k,new Set());buckets.get(k).add(id);}
 }
 function query(bounds){
  if(!validBox(bounds))throw Error('Invalid world bounds');
  const ks=keys(bounds),ids=ks?new Set(overflow):new Set(entries.keys());
  if(ks)for(const k of ks)for(const id of buckets.get(k)||[])ids.add(id);
  return [...ids].filter(id=>worldBoundsOverlap(entries.get(id).bounds,bounds)).sort();
 }
 return {set,remove,query,chunkSize};
}

// Versioned native terrain snapshot. Heights are shared vertices; surface
// cover is a sampled material field, independent of construction geometry.
export const WORLD_TERRAIN_VERSION=1;
const MATERIALS=['grass','sand','forest','water'];
const validSize=n=>Number.isSafeInteger(n)&&n>=1&&n<=1024;
const validHeight=h=>Number.isFinite(h)&&Math.abs(h)<=10000;
export function validWorldTerrain(snapshot,size){
 return !!snapshot&&snapshot.version===WORLD_TERRAIN_VERSION&&validSize(size)&&snapshot.size===size&&Number.isSafeInteger(snapshot.revision)&&snapshot.revision>=0&&validHeight(snapshot.waterLevel)&&Array.isArray(snapshot.heights)&&snapshot.heights.length===(size+1)**2&&snapshot.heights.every(validHeight)&&Array.isArray(snapshot.materials)&&snapshot.materials.length===size*size&&snapshot.materials.every(v=>MATERIALS.includes(v));
}
function vertexHeight(state,x,y){
 const n=state.size;let sum=0,count=0;
 for(let j=y-1;j<=y;j++)for(let i=x-1;i<=x;i++)if(i>=0&&j>=0&&i<n&&j<n){
  const elevation=state.tiles[j*n+i]?.elevation??0;if(!Number.isFinite(elevation))throw Error('Invalid terrain elevation');
  sum+=elevation;count++;
 }
 return sum/count*WORLD_ELEVATION_SCALE;
}
export function deriveWorldTerrain(state){
 const n=state?.size;
 if(!validSize(n)||!Array.isArray(state.tiles)||state.tiles.length!==n*n)throw Error('Invalid world terrain');
 const heights=[],materials=state.tiles.map(t=>MATERIALS.includes(t.terrain)?t.terrain:'grass');
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)heights.push(vertexHeight(state,x,y));
 const snapshot={version:WORLD_TERRAIN_VERSION,size:n,revision:0,waterLevel:0,heights,materials};
 if(!validWorldTerrain(snapshot,n))throw Error('Invalid terrain snapshot');
 return snapshot;
}
export function initializeWorldTerrain(state){
 if(state.worldTerrain===undefined)state.worldTerrain=deriveWorldTerrain(state);
 else if(!validWorldTerrain(state.worldTerrain,state.size))throw Error('Invalid saved world terrain');
 return state.worldTerrain;
}
// Compatibility bridge: update only legacy-edited cells and their shared
// vertices. Untouched authoritative samples survive the operation.
export function syncLegacyTerrainChanges(state,cells){
 if(state.worldTerrain===undefined||!cells.length)return;
 const old=initializeWorldTerrain(state),n=state.size,step=n+1,heights=old.heights.slice(),materials=old.materials.slice(),vertices=new Set();
 for(const k of cells){
  if(!Number.isInteger(k)||k<0||k>=n*n)throw Error('Invalid terrain change');
  const x=k%n,y=Math.floor(k/n);materials[k]=MATERIALS.includes(state.tiles[k].terrain)?state.tiles[k].terrain:'grass';
  for(const j of [y,y+1])for(const i of [x,x+1])vertices.add(j*step+i);
 }
 for(const k of vertices)heights[k]=vertexHeight(state,k%step,Math.floor(k/step));
 state.worldTerrain={...old,revision:old.revision+1,heights,materials};
}
// Preserve the saved region when expanding an old 24×24 map. Outer land
// uses the deterministic legacy generator; seam vertices belong to the save.
export function expandWorldTerrain(oldState,newState,offset){
 const old=oldState.worldTerrain,n=oldState.size,N=newState.size;
 if(!validWorldTerrain(old,n)||!Number.isInteger(offset)||offset<0||offset+n>N)throw Error('Invalid world terrain expansion');
 const next=deriveWorldTerrain(newState);
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)next.heights[(y+offset)*(N+1)+x+offset]=old.heights[y*(n+1)+x];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)next.materials[(y+offset)*N+x+offset]=old.materials[y*n+x];
 return {...next,revision:old.revision+1,waterLevel:old.waterLevel};
}
// Clip a terrain triangle against the horizontal water plane. Land exactly
// at sea level is dry unless it carries a migrated water material.
export function clipWorldWater(triangle,level,explicitWater=false){
 if(!Number.isFinite(level)||!triangle.some(p=>p.z<level-1e-9||explicitWater&&p.z<=level+1e-9))return [];
 const out=[];
 for(let i=0;i<triangle.length;i++){
  const a=triangle[i],b=triangle[(i+1)%triangle.length],inside=a.z<=level,next=b.z<=level;
  if(inside)out.push({x:a.x,y:a.y,z:level});
  if(inside!==next){const t=(level-a.z)/(b.z-a.z);out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:level});}
 }
 const clean=out.filter((p,i)=>i===0||Math.hypot(p.x-out[i-1].x,p.y-out[i-1].y)>1e-9);
 if(clean.length>1&&Math.hypot(clean[0].x-clean.at(-1).x,clean[0].y-clean.at(-1).y)<1e-9)clean.pop();
 const area=Math.abs(clean.reduce((s,p,i)=>{const q=clean[(i+1)%clean.length];return s+p.x*q.y-p.y*q.x;},0))/2;
 return area>1e-9?clean:[];
}
export function createWorldSurface(state,{includeRoadbeds=true}={}){
 const n=state?.size,snapshot=state?.worldTerrain??deriveWorldTerrain(state);
 if(!validWorldTerrain(snapshot,n))throw Error('Invalid world terrain snapshot');
 const step=n+1,heights=snapshot.heights;
 const cutCells=new Map();
 for(const cut of [...(state.worldCuts||[]),...roadAccessCuts(state),...(includeRoadbeds?roadSurfaceBeds(state):[])]){
  const b=worldPolygonBounds(cut.polygon);
  for(let y=Math.max(0,Math.floor(b.yMin));y<Math.min(n,Math.ceil(b.yMax));y++)for(let x=Math.max(0,Math.floor(b.xMin));x<Math.min(n,Math.ceil(b.xMax));x++){
   const k=y*n+x,list=cutCells.get(k)||[];list.push(cut);cutCells.set(k,list);
  }
 }
 const z=(x,y)=>heights[y*step+x];
 function sample(x,y){
  if(![x,y].every(Number.isFinite)||x<0||y<0||x>n||y>n)return null;
  const i=Math.min(n-1,Math.floor(x)),j=Math.min(n-1,Math.floor(y)),u=x-i,v=y-j;
  const a=z(i,j),b=z(i+1,j),c=z(i,j+1),d=z(i+1,j+1);
  let dx=u+v<=1?b-a:d-c,dy=u+v<=1?c-a:d-b;
  let height=u+v<=1?a+dx*u+dy*v:d+dx*(u-1)+dy*(v-1);
  // Include both adjacent cells at exact integer boundaries.
  const cuts=[...(cutCells.get(j*n+i)||[])];
  if(u===0&&i>0)cuts.push(...(cutCells.get(j*n+i-1)||[]));
  if(v===0&&j>0)cuts.push(...(cutCells.get((j-1)*n+i)||[]));
  if(u===0&&v===0&&i>0&&j>0)cuts.push(...(cutCells.get((j-1)*n+i-1)||[]));
  const cut=cuts.slice().reverse().find(c=>cutContains(c,x,y));
  if(cut){height=cutHeight(cut,x,y);dx=cut.gradeX;dy=cut.gradeY;}
  const length=Math.hypot(dx,dy,1);
  // A sealed, drained trough keeps groundwater out below the water level.
  const material=snapshot.materials[j*n+i],sealed=cut?.sealed===true,waterDepth=sealed?0:Math.max(0,snapshot.waterLevel-height);
  return {x,y,z:height,material,waterLevel:snapshot.waterLevel,waterDepth,...(sealed?{sealed:true}:{}),submerged:!sealed&&(height<snapshot.waterLevel-1e-9||material==='water'&&height<=snapshot.waterLevel+1e-9),normal:{x:-dx/length,y:-dy/length,z:1/length},slope:Math.hypot(dx,dy)};
 }
 function cellTriangles(x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=n||y>=n)return null;
  const a={x,y,z:z(x,y)},b={x:x+1,y,z:z(x+1,y)},c={x,y:y+1,z:z(x,y+1)},d={x:x+1,y:y+1,z:z(x+1,y+1)};
  const raw=[[a,b,c],[b,d,c]],material=snapshot.materials[y*n+x],cuts=cutCells.get(y*n+x)||[];
  const triangles=cuts.length?cutTerrainTriangles(raw,cuts):raw,walls=cuts.flatMap(c=>raw.flatMap(t=>cutWallFaces(t,c).map(w=>c.sealed?Object.assign(w,{sealed:true}):w)));
  const sealed=cuts.filter(c=>c.sealed),dry=t=>sealed.length&&sealed.some(c=>cutContains(c,(t[0].x+t[1].x+t[2].x)/3,(t[0].y+t[1].y+t[2].y)/3));
  return {triangles,material,walls,water:triangles.map(t=>dry(t)?[]:clipWorldWater(t,snapshot.waterLevel,material==='water')).filter(p=>p.length)};
 }
 function chunk(cx,cy){
  if(!Number.isSafeInteger(cx)||!Number.isSafeInteger(cy)||cx<0||cy<0)return null;
  const x0=cx*WORLD_CHUNK_SIZE,y0=cy*WORLD_CHUNK_SIZE;
  if(x0>=n||y0>=n)return null;
  const x1=Math.min(n,x0+WORLD_CHUNK_SIZE),y1=Math.min(n,y0+WORLD_CHUNK_SIZE),width=x1-x0+1;
  const vertices=[],triangles=[];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)vertices.push({x,y,z:z(x,y)});
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const a=(y-y0)*width+x-x0,b=a+1,c=a+width,d=c+1;triangles.push([a,b,c],[b,d,c]);}
  const materials=[];for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)materials.push(snapshot.materials[y*n+x]);
  if(cutCells.size){
   const affected=Array.from({length:y1-y0},(_,j)=>Array.from({length:x1-x0},(_,i)=>cutCells.has((y0+j)*n+x0+i)).some(Boolean)).some(Boolean);
   if(affected){
    vertices.length=0;triangles.length=0;const walls=[];
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
     const cell=cellTriangles(x,y);for(const t of cell.triangles){const k=vertices.length;vertices.push(...t);triangles.push([k,k+1,k+2]);}
     walls.push(...cell.walls);
    }
    return {cx,cy,vertices,triangles,materials,walls,waterLevel:snapshot.waterLevel};
   }
  }
  return {cx,cy,vertices,triangles,materials,waterLevel:snapshot.waterLevel};
 }
 return {size:n,revision:snapshot.revision,chunkSize:WORLD_CHUNK_SIZE,sample,cellTriangles,chunk};
}

// Invert an orthographic projected triangle with barycentric coordinates.
// Faces are evaluated in the renderer's front-to-back pick order.
export function pickWorldTriangle(world,screen,x,y){
 const [a,b,c]=screen,[p,q,r]=world;
 const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
 if(Math.abs(det)<1e-9)return null;
 const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/det;
 const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/det,w=1-u-v;
 if(Math.min(u,v,w)<-1e-8)return null;
 return {x:u*p.x+v*q.x+w*r.x,y:u*p.y+v*q.y+w*r.y,z:u*p.z+v*q.z+w*r.z};
}

// Level-only construction remains conservative until native grade profiles.
// Check the four actual terrain vertices rather than trusting a legacy cell.
export function worldCellIsLevel(state,x,y,z){
 const terrain=state.worldTerrain;if(!terrain)return true;
 const n=state.size,step=n+1;
 if(x<0||y<0||x>=n||y>=n||terrain.materials[y*n+x]==='water'||z<terrain.waterLevel-1e-9)return false;
 if([...(state.worldCuts||[]),...roadAccessCuts(state)].some(c=>{const b=worldPolygonBounds(c.polygon);return b.xMin<x+1&&b.xMax>x&&b.yMin<y+1&&b.yMax>y;}))return false;
 const k=y*step+x;
 return [k,k+1,k+step,k+step+1].every(i=>Math.abs(terrain.heights[i]-z)<1e-7);
}
