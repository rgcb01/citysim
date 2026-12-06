// Common world-space occupancy for construction. Parcel coordinates are
// a compatibility projection and an acceleration index, not road geometry.
import {prepareRoadFootprint,roadIntersectsPolygon,preparedRoadMask} from './road-clearance.mjs';
import {roadHalfWidth} from './road-geometry.mjs';
export const NATIVE_ROAD_RESERVE=roadHalfWidth.citystreet+.13;
const cache=new WeakMap(),EMPTY=[];
const cellKey=(x,y)=>x+':'+y;
export function parcelPolygon(x,y){return [{x,y},{x:x+1,y},{x:x+1,y:y+1},{x,y:y+1}];}
export function rectangleFootprint({x,y,width,depth,angle=0}){
 if(![x,y,width,depth,angle].every(Number.isFinite)||width<=0||depth<=0)throw Error('Invalid construction rectangle');
 const c=Math.cos(angle),s=Math.sin(angle);
 return [[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]].map(([u,v])=>({x:x+c*u-s*v,y:y+s*u+c*v}));
}
function polygonBounds(p){return {xMin:Math.min(...p.map(v=>v.x)),xMax:Math.max(...p.map(v=>v.x)),yMin:Math.min(...p.map(v=>v.y)),yMax:Math.max(...p.map(v=>v.y))};}
function eachCell(b,visit){
 for(let y=Math.floor(b.yMin-1e-9);y<=Math.floor(b.yMax+1e-9);y++)for(let x=Math.floor(b.xMin-1e-9);x<=Math.floor(b.xMax+1e-9);x++)visit(x,y);
}
export function roadLandFootprint(points,r=NATIVE_ROAD_RESERVE){
 const shape=prepareRoadFootprint(points,r),cells=[];
 eachCell(shape.box,(x,y)=>{const mask=preparedRoadMask(shape,x,y);if(mask)cells.push({x,y,mask});});
 return {shape,cells};
}
function spatialIndex(state){
 const links=state.roadTopology?.nativeLinks||EMPTY;
 if(cache.has(links))return cache.get(links);
 const byCell=new Map(),roads=new Map(),masks=new Map();
 for(const e of links){
  const {shape,cells}=roadLandFootprint(e.points);roads.set(e.id,shape);
  for(const {x,y,mask} of cells){const key=cellKey(x,y);if(!byCell.has(key))byCell.set(key,[]);byCell.get(key).push(e.id);masks.set(key,(masks.get(key)||0)|mask);}
 }
 const index={byCell,roads,masks};cache.set(links,index);return index;
}
export function nativeOccupancyMask(state,x,y){return spatialIndex(state).masks.get(cellKey(x,y))||0;}
export function nativeRoadObstacles(state,polygon){
 const index=spatialIndex(state),candidates=new Set();
 eachCell(polygonBounds(polygon),(x,y)=>{for(const id of index.byCell.get(cellKey(x,y))||[])candidates.add(id);});
 return [...candidates].filter(id=>roadIntersectsPolygon(index.roads.get(id),polygon)).sort();
}
// Existing buildings and lots still own complete parcels. Both road and
// building planners query the same world-space footprint for reciprocity.
export function landCellConflict(tile,{road=false,z=null}={}){
 if(!tile)return 'outside';
 if(tile.terrain==='water')return 'water';
 if(z!==null&&(tile.elevation||0)/3!==z)return 'grade';
 if(tile.urbanOwner!==undefined)return 'building';
 if(tile.kind&&(!road||tile.kind!=='road'))return 'building';
 if(road&&tile.zone)return 'zone';
 return null;
}

// Positive-area SAT for convex footprints. Contact along an edge or a corner
// is allowed; the spatial cell is never itself an obstacle.
export function convexFootprintsOverlap(a,b){
 const eps=1e-9;
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy);
  if(len<=eps)continue;
  const nx=-dy/len,ny=dx/len,pa=a.map(v=>v.x*nx+v.y*ny),pb=b.map(v=>v.x*nx+v.y*ny);
  if(Math.min(Math.max(...pa),Math.max(...pb))-Math.max(Math.min(...pa),Math.min(...pb))<=eps)return false;
 }
 return true;
}
// Read-only placement query for free-angle buildings. Legacy parcel assets
// remain whole-cell blockers during migration, not the new footprint's shape.
export function inspectBuildingFootprint(state,rectangle,{legacyRoadBlocked=()=>false,otherFootprints=[],ownerParcel=null}={}){
 const fail=error=>({error,polygon:[],cells:[],blockers:[],elevation:null});
 let polygon;try{polygon=rectangleFootprint(rectangle);}catch{return fail('Invalid building footprint');}
 return inspectLandPolygon(state,polygon,{legacyRoadBlocked,otherFootprints,ownerParcel});
}
// Convex world-space lots use exactly the same land constraints as buildings.
export function inspectLandPolygon(state,polygon,{legacyRoadBlocked=()=>false,otherFootprints=[],otherPolygons=[],ownerParcel=null}={}){
 const fail=error=>({error,polygon:[],cells:[],blockers:[],elevation:null});
 if(!Array.isArray(polygon)||polygon.length<3||polygon.length>16||polygon.some(p=>!p||![p.x,p.y].every(Number.isFinite)))return fail('Invalid land polygon');
 let sign=0;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],c=polygon[(i+2)%polygon.length];
  const turn=(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
  if(Math.abs(turn)<1e-9)return fail('Degenerate land polygon');
  if(sign&&Math.sign(turn)!==sign)return fail('Non-convex land polygon');
  sign=Math.sign(turn);
 }
 for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length];for(const q of polygon)if(sign*((b.x-a.x)*(q.y-a.y)-(b.y-a.y)*(q.x-a.x))< -1e-9)return fail('Non-convex land polygon');}
 const N=state.size,bounds=polygonBounds(polygon);
 if(!Number.isInteger(N)||bounds.xMin< -1e-9||bounds.yMin< -1e-9||bounds.xMax>N+1e-9||bounds.yMax>N+1e-9)return fail('Building leaves the map');
 const cells=[],blockers=[],levels=new Set();
 eachCell(bounds,(x,y)=>{
  if(x<0||y<0||x>=N||y>=N||!convexFootprintsOverlap(polygon,parcelPolygon(x,y)))return;
  const k=y*N+x,t=state.tiles[k];cells.push(k);
  if(!t){blockers.push({type:'outside',id:k});return;}
  levels.add(t.elevation||0);
  if(t.terrain==='water')blockers.push({type:'water',id:k});
  if(t.kind==='road'||legacyRoadBlocked(k))blockers.push({type:'legacy-road',id:k});
  else if(t.kind||t.urbanOwner!==undefined)blockers.push({type:'building',id:k});
  else if(t.zone)blockers.push({type:'zone',id:k});
 });
 if(!cells.length)return fail('Invalid building footprint');
 if(levels.size>1)blockers.push({type:'grade',id:null});
 for(const id of nativeRoadObstacles(state,polygon))blockers.push({type:'native-road',id});
 for(const id of nativeBuildingObstacles(state,polygon))blockers.push({type:'free-building',id});
 for(const id of nativeParcelObstacles(state,polygon))if(id!==ownerParcel)blockers.push({type:'parcel',id});
 if(ownerParcel!==null){const lot=(state.nativeParcels||[]).find(p=>p.id===ownerParcel);if(!lot||!convexContainsFootprint(lot.polygon,polygon,.05))blockers.push({type:'parcel-boundary',id:ownerParcel});}
 for(const footprint of otherFootprints){
  if(convexFootprintsOverlap(polygon,rectangleFootprint(footprint)))blockers.push({type:'free-building',id:footprint.id});
 }
 for(const other of otherPolygons)if(convexFootprintsOverlap(polygon,other.polygon))blockers.push({type:'parcel',id:other.id});
 return {error:blockers.length?'Building footprint is obstructed':null,polygon,cells,blockers,elevation:levels.size===1?[...levels][0]:null};
}

// Native buildings are immutable records. A shared spatial hash only narrows
// candidates; exact polygons decide all native-to-native conflicts.
const buildingCache=new WeakMap();
const parcelCache=new WeakMap();
function buildingIndex(state){return polygonIndex(state.nativeBuildings||EMPTY,buildingCache,rectangleFootprint);}
function parcelIndex(state){return polygonIndex(state.nativeParcels||EMPTY,parcelCache,b=>b.polygon);}
function polygonIndex(records,cache,geometry){
 if(cache.has(records))return cache.get(records);
 const byCell=new Map(),polygons=new Map();
 for(const record of records){
  const polygon=geometry(record);polygons.set(record.id,polygon);
  eachCell(polygonBounds(polygon),(x,y)=>{
   if(!convexFootprintsOverlap(polygon,parcelPolygon(x,y)))return;
   const key=cellKey(x,y);if(!byCell.has(key))byCell.set(key,[]);byCell.get(key).push(record.id);
  });
 }
 const index={byCell,polygons};cache.set(records,index);return index;
}
export function nativeBuildingCellOccupied(state,x,y){
 return !!buildingIndex(state).byCell.get(cellKey(x,y))?.length;
}
export function nativeBuildingObstacles(state,polygon){return polygonObstacles(buildingIndex(state),polygon);}
export function nativeParcelObstacles(state,polygon){return polygonObstacles(parcelIndex(state),polygon);}
export function nativeParcelCellOccupied(state,x,y){return !!parcelIndex(state).byCell.get(cellKey(x,y))?.length;}
function polygonObstacles(index,polygon){
 const ids=new Set();
 eachCell(polygonBounds(polygon),(x,y)=>{for(const id of index.byCell.get(cellKey(x,y))||[])ids.add(id);});
 return [...ids].filter(id=>convexFootprintsOverlap(polygon,index.polygons.get(id))).sort();
}
export function nativeBuildingRoadObstacles(state,footprint){return polygonRoadObstacles(buildingIndex(state),footprint);}
export function nativeParcelRoadObstacles(state,footprint){return polygonRoadObstacles(parcelIndex(state),footprint);}
function polygonRoadObstacles(index,footprint){
 const ids=new Set();
 // Include touching neighboring cells because the swept road collision
 // policy includes contact, unlike the building-building policy.
 eachCell(footprint.box,(x,y)=>{for(const id of index.byCell.get(cellKey(x,y))||[])ids.add(id);});
 return [...ids].filter(id=>roadIntersectsPolygon(footprint,index.polygons.get(id))).sort();
}
export function validNativeBuildingGeometry(b){
 return !!b&&[b.x,b.y,b.width,b.depth,b.angle].every(Number.isFinite)&&b.width>=.1&&b.depth>=.1&&b.width<=32&&b.depth<=32;
}

// A convex lot contains a footprint iff each vertex satisfies every inward
// half-plane, including a fixed minimum edge clearance in world units.
export function convexContainsFootprint(lot,footprint,margin=0){
 if(!Array.isArray(lot)||lot.length<3||!Array.isArray(footprint)||!footprint.length||!Number.isFinite(margin)||margin<0)return false;
 const area=lot.reduce((a,p,i)=>{const q=lot[(i+1)%lot.length];return a+p.x*q.y-p.y*q.x;},0),sign=Math.sign(area);
 if(!sign)return false;
 for(let i=0;i<lot.length;i++){
  const a=lot[i],b=lot[(i+1)%lot.length],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  if(len<1e-9||footprint.some(p=>sign*(dx*(p.y-a.y)-dy*(p.x-a.x))/len<margin-1e-9))return false;
 }
 return true;
}
