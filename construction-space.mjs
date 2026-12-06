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
