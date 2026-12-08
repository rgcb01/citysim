import {nativeRoadReserve} from './road-cross-section.mjs';
// Derived roadbeds are reversible. No permanent vertex edits or parallel
// save records; demolition restores the original heightfield.
export const SURFACE_MAX_GRADE=.18;
export const SURFACE_MAX_EARTHWORK=.45;
export function nativeSurfaceRoadbed(link){
 const p=link?.points;if(link?.profile||!Array.isArray(p)||p.length!==4)return null;
 const a=p[0],b=p[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
 if(L<.25||L>12)return null;
 const ux=dx/L,uy=dy/L,g=(b.z-a.z)/L;
 if(Math.abs(g)>(link.section==='highway'?.12:SURFACE_MAX_GRADE)+1e-8||p.some(v=>Math.abs((v.x-a.x)*uy-(v.y-a.y)*ux)>1e-7||Math.abs(v.z-a.z-g*((v.x-a.x)*ux+(v.y-a.y)*uy))>1e-7))return null;
 const r=nativeRoadReserve(link),gradeX=g*ux,gradeY=g*uy;
 const polygon=[[0,-r],[L,-r],[L,r],[0,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
 return {id:link.id+':bed',polygon,gradeX,gradeY,level:a.z-gradeX*a.x-gradeY*a.y,roadbed:true};
}
export function roadSurfaceBeds(state){
 return (state.roadTopology?.nativeLinks||[]).filter(e=>e.earthwork===true).map(nativeSurfaceRoadbed).filter(Boolean);
}
