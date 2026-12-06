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
