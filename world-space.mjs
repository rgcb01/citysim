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

// Continuous terrain adapter for the current save format. Shared lattice
// vertices use adjacent cell samples; two triangles per cell interpolate
// elevations. Mesh and point queries use exactly the same triangles.
// This is derived data until terrain rendering and editing migrate.
export function createWorldSurface(state){
 const n=state?.size;
 if(!Number.isSafeInteger(n)||n<1||n>1024||!Array.isArray(state.tiles)||state.tiles.length!==n*n)throw Error('Invalid world terrain');
 const step=n+1,heights=new Float64Array(step*step);
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
  let sum=0,count=0;
  for(let j=y-1;j<=y;j++)for(let i=x-1;i<=x;i++)if(i>=0&&j>=0&&i<n&&j<n){
   const elevation=state.tiles[j*n+i]?.elevation??0;if(!Number.isFinite(elevation))throw Error('Invalid terrain elevation');
   sum+=elevation;count++;
  }
  heights[y*step+x]=sum/count*WORLD_ELEVATION_SCALE;
 }
 const z=(x,y)=>heights[y*step+x];
 function sample(x,y){
  if(![x,y].every(Number.isFinite)||x<0||y<0||x>n||y>n)return null;
  const i=Math.min(n-1,Math.floor(x)),j=Math.min(n-1,Math.floor(y)),u=x-i,v=y-j;
  const a=z(i,j),b=z(i+1,j),c=z(i,j+1),d=z(i+1,j+1);
  const dx=u+v<=1?b-a:d-c,dy=u+v<=1?c-a:d-b;
  const height=u+v<=1?a+dx*u+dy*v:d+dx*(u-1)+dy*(v-1);
  const length=Math.hypot(dx,dy,1);
  return {x,y,z:height,normal:{x:-dx/length,y:-dy/length,z:1/length},slope:Math.hypot(dx,dy)};
 }
 function chunk(cx,cy){
  if(!Number.isSafeInteger(cx)||!Number.isSafeInteger(cy)||cx<0||cy<0)return null;
  const x0=cx*WORLD_CHUNK_SIZE,y0=cy*WORLD_CHUNK_SIZE;
  if(x0>=n||y0>=n)return null;
  const x1=Math.min(n,x0+WORLD_CHUNK_SIZE),y1=Math.min(n,y0+WORLD_CHUNK_SIZE),width=x1-x0+1;
  const vertices=[],triangles=[];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)vertices.push({x,y,z:z(x,y)});
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const a=(y-y0)*width+x-x0,b=a+1,c=a+width,d=c+1;triangles.push([a,b,c],[b,d,c]);}
  return {cx,cy,vertices,triangles};
 }
 return {size:n,chunkSize:WORLD_CHUNK_SIZE,sample,chunk};
}
