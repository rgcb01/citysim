// A first native tunnel is a straight, horizontal, sealed bore. Its
// excavation is derived from the persistent road, never duplicated in a
// separate mutable cavity list. End caps conservatively cover road reserve.
import {roadHalfWidth} from './road-geometry.mjs';
export const TUNNEL_COVER=.35;
const EPS=1e-8;
export function tunnelVolume(points){
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite)))return null;
 const a=points[0],b=points[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
 if(L<.25||L>12||points.some((p,i)=>Math.hypot(p.x-a.x-dx*i/3,p.y-a.y-dy*i/3,p.z-a.z)>EPS))return null;
 const r=roadHalfWidth.citystreet+.18,ux=dx/L,uy=dy/L;
 const polygon=[[-r,-r],[L+r,-r],[L+r,r],[-r,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
 return {polygon,zMin:a.z-.15,zMax:a.z+.45,kind:'tunnel',minCover:TUNNEL_COVER};
}
export function roadTunnelVolumes(state){
 return (state.roadTopology?.nativeLinks||[]).filter(e=>e.profile==='tunnel').flatMap(e=>{const volume=tunnelVolume(e.points);return volume?[{...volume,id:e.id+':bore'}]:[];});
}

// A straight descending approach owns one open cut and one inclined
// covered gallery. They meet the sealed tunnel's existing end cap.
export function tunnelApproachGeometry(points){
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite)))return null;
 const a=points[0],b=points[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),drop=a.z-b.z;
 if(L<.25||L>12||drop/L>.12+EPS||drop<=0||points.some((p,i)=>Math.hypot(p.x-a.x-dx*i/3,p.y-a.y-dy*i/3,p.z-a.z+drop*i/3)>EPS))return null;
 const r=roadHalfWidth.citystreet+.18,ux=dx/L,uy=dy/L,grade=drop/L,end=L-r,portalDistance=(TUNNEL_COVER+.45)/grade;
 if(portalDistance>=end-EPS)return null;
 const strip=(lo,hi)=>[[lo,-r],[hi,-r],[hi,r],[lo,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
 const floor={level:a.z-.15+grade*(ux*a.x+uy*a.y),gradeX:-grade*ux,gradeY:-grade*uy};
 return {open:{polygon:strip(0,portalDistance),...floor,top:a.z,portalEdge:1,portalHeight:.6},gallery:{polygon:strip(portalDistance,end),...floor,height:.6,zMin:b.z-.15,zMax:a.z-portalDistance*grade+.45,kind:'tunnel-gallery'},portalT:portalDistance/L,portal:{x:a.x+portalDistance*ux,y:a.y+portalDistance*uy,z:a.z-portalDistance*grade}};
}
export function roadApproachGeometries(state){
 return (state.roadTopology?.nativeLinks||[]).filter(e=>e.profile==='tunnel-approach').flatMap(e=>{const g=tunnelApproachGeometry(e.points);return g?[{...g,id:e.id}]:[];});
}
export function roadOpenCuts(state){return roadApproachGeometries(state).map(g=>({...g.open,id:g.id+':cut'}));}
export function roadGalleryVolumes(state){return roadApproachGeometries(state).map(g=>({...g.gallery,id:g.id+':gallery'}));}
