import {roadOpenCuts,roadGalleryVolumes,roadTunnelVolumes} from './road-tunnel-geometry.mjs';
// Native terrain edits act on the saved heightfield, not simulation tiles.
// Every edited vertex affects all adjacent triangles. Reserve those cells
// conservatively until full terrain/structure volume collision is available.
import {deriveWorldTerrain,validWorldTerrain,WORLD_CHUNK_SIZE,createWorldSurface} from './world-space.mjs';
import {parcelPolygon,nativeRoadObstacles,nativeBuildingObstacles,nativeParcelObstacles,convexFootprintsOverlap} from './construction-space.mjs';
const MODES=['raise','lower','smooth','level'];
export function planWorldBrush(state,{x,y,radius=3,strength=.25,mode='raise',target}={}){
 const fail=error=>({error,changes:[],cells:[],chunks:[],cost:0});
 const n=state.size,old=state.worldTerrain??deriveWorldTerrain(state);
 if(!validWorldTerrain(old,n)||![x,y,radius,strength].every(Number.isFinite)||x<0||y<0||x>n||y>n||radius<1||radius>12||strength<=0||strength>1||!MODES.includes(mode))return fail('Invalid terrain brush');
 const step=n+1,changes=[],cells=new Set(),chunks=new Set(),h=old.heights;
 const level=target??createWorldSurface({...state,worldTerrain:old}).sample(x,y).z;
 if(mode==='level'&&(!Number.isFinite(level)||level< -4||level>12))return fail('Invalid level height');
 for(let j=Math.max(0,Math.ceil(y-radius));j<=Math.min(n,Math.floor(y+radius));j++)for(let i=Math.max(0,Math.ceil(x-radius));i<=Math.min(n,Math.floor(x+radius));i++){
  const d=Math.hypot(i-x,j-y)/radius;if(d>=1)continue;
  const k=j*step+i,a=h[k],weight=(1-d*d)**2;let b=a;
  if(mode==='raise'||mode==='lower')b=a+(mode==='raise'?1:-1)*strength*weight;
  else if(mode==='level')b=a+(level-a)*strength*weight;
  else{
   const neighbors=[[i-1,j],[i+1,j],[i,j-1],[i,j+1]].filter(([u,v])=>u>=0&&v>=0&&u<=n&&v<=n);
   const average=neighbors.reduce((sum,[u,v])=>sum+h[v*step+u],0)/neighbors.length;
   b=a+(average-a)*strength*weight;
  }
  b=Math.max(-4,Math.min(12,b));if(Math.abs(b-a)<1e-9)continue;
  changes.push({k,x:i,y:j,before:a,after:b});
  for(const v of [j-1,j])for(const u of [i-1,i])if(u>=0&&v>=0&&u<n&&v<n){cells.add(v*n+u);chunks.add(Math.floor(u/WORLD_CHUNK_SIZE)+':'+Math.floor(v/WORLD_CHUNK_SIZE));}
 }
 const blockers=[];
 for(const k of cells){
  const t=state.tiles[k],poly=parcelPolygon(k%n,Math.floor(k/n));
  if(!t||t.kind||t.zone||t.urbanOwner!==undefined||t.wallEast||t.wallSouth||t.overpass||t.roadDeck||t.terrain==='water'||old.materials[k]==='water'||nativeRoadObstacles(state,poly).length||nativeBuildingObstacles(state,poly).length||nativeParcelObstacles(state,poly).length||[...(state.worldCavities||[]),...(state.worldCuts||[]),...roadOpenCuts(state),...roadGalleryVolumes(state),...roadTunnelVolumes(state)].some(c=>convexFootprintsOverlap(poly,c.polygon)))blockers.push(k);
 }
 const volume=changes.reduce((s,c)=>s+Math.abs(c.after-c.before),0),cost=Math.ceil(volume*30);
 const error=blockers.length?'Terrain brush intersects protected land':!changes.length?'No terrain changes':!Number.isFinite(state.money)||state.money<cost?'Not enough funds':null;
 return {error,changes,cells:[...cells],chunks:[...chunks].sort(),blockers,cost,volume};
}
export function applyWorldBrush(state,options){
 const p=planWorldBrush(state,options);if(p.error)return p;
 const old=state.worldTerrain??deriveWorldTerrain(state),heights=old.heights.slice();
 for(const c of p.changes)heights[c.k]=c.after;
 state.worldTerrain={...old,revision:old.revision+1,heights};state.money-=p.cost;
 return p;
}
