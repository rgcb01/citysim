// Infrastructure corridors follow a 3D cubic centreline. Adaptive
// conservative horizontal and vertical envelopes reuse road-clearance's
// bounded curve pieces, rather than assigning the whole curve one height.
import {prepareRoadFootprint} from './road-clearance.mjs';
import {createWorldSurface} from './world-space.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
const EPS=1e-8;
// The oriented rectangle covers the chord capsule including flattening
// error. Conservative at ends and bends; overlapping sections are NOT
// disjoint volumes, so never sum their earthwork estimates.
function sectionPolygon(part,radius){
 const {a,b}=part,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),ux=length>EPS?dx/length:1,uy=length>EPS?dy/length:0,r=radius+part.error;
 return [[-r,-r],[length+r,-r],[length+r,r],[-r,r]].map(([u,v])=>({x:a.x+ux*u-uy*v,y:a.y+uy*u+ux*v}));
}
export function inspectWorldCorridor(state,{points,radius=.35,below=.08,above=.15,clearance=.05,ignore=[]}={}){
 const fail=error=>({error,sections:[],blockers:[]});
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite)||Math.abs(p.z)>32)||![radius,below,above,clearance].every(Number.isFinite)||radius<=0||radius>8||below<0||above<0||below+above<=EPS||clearance<0||!Array.isArray(ignore))return fail('Invalid corridor dimensions');
 const total=points.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
 if(total<.1||total>64)return fail('Invalid corridor length');
 const surface=createWorldSurface(state),index=nativeWorldVolumes(state),shape=prepareRoadFootprint(points,radius),sections=[],blockers=new Map();
 let length=0,maxChordGrade=0,minGroundClearance=Infinity,minCover=Infinity;
 for(const part of shape.parts){
  const chord=Math.hypot(part.b.x-part.a.x,part.b.y-part.a.y);
  const grade=chord>EPS?Math.abs(part.b.z-part.a.z)/chord:Math.abs(part.b.z-part.a.z)>EPS?Infinity:0;
  length+=Math.hypot(chord,part.b.z-part.a.z);maxChordGrade=Math.max(maxChordGrade,grade);
  const polygon=sectionPolygon(part,radius),zMin=part.zMin-below,zMax=part.zMax+above;
  const terrain=inspectTerrainVolume(state,{polygon,zMin,zMax},surface);
  if(terrain.error)return fail(terrain.error);
  const hits=index.queryPrism({polygon,zMin,zMax,clearance,ignore});
  for(const hit of hits)blockers.set(hit.id,hit);
  minGroundClearance=Math.min(minGroundClearance,terrain.minGroundClearance);
  minCover=Math.min(minCover,terrain.minCover);
  const environment=terrain.solidVolume>EPS?(terrain.solidVolume>=terrain.volume-EPS?'solid':'mixed'):terrain.waterVolume>EPS?'water':'air';
  sections.push({polygon,zMin,zMax,from:{...part.a},to:{...part.b},terrain,environment,blockers:hits,grade});
 }
 return {error:null,sections,blockers:[...blockers.values()].sort((a,b)=>a.id.localeCompare(b.id)),length,maxChordGrade,minGroundClearance,minCover};
}
