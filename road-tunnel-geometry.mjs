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

// Open trench derived solely from its owning straight approach link.
// Ends at the near edge of the existing tunnel's conservative end cap.
// The portal wall retains terrain above the bore roof, leaving its opening.
export function tunnelAccessCut(points){
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!p||![p.x,p.y,p.z].every(Number.isFinite)))return null;
 const a=points[0],b=points[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),drop=a.z-b.z;
 const r=roadHalfWidth.citystreet+.18;
 if(L<.25||L>12||drop<TUNNEL_COVER+.45-EPS||drop/L>.12+EPS||L<=r||points.some((p,i)=>Math.hypot(p.x-a.x-dx*i/3,p.y-a.y-dy*i/3,p.z-a.z+drop*i/3)>EPS))return null;
 const ux=dx/L,uy=dy/L,grade=drop/L,end=L-r;
 if(drop-grade*r<TUNNEL_COVER+.45-EPS)return null;
 const gradeX=-grade*ux,gradeY=-grade*uy;
 const polygon=[[0,-r],[end,-r],[end,r],[0,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
 return {polygon,level:a.z-.15-gradeX*a.x-gradeY*a.y,gradeX,gradeY,top:a.z,portalEdge:1,portalRoof:b.z+.45,portalT:end/L};
}
export function roadAccessCuts(state){
 return (state.roadTopology?.nativeLinks||[]).filter(e=>e.profile==='tunnel-access').flatMap(e=>{const cut=tunnelAccessCut(e.points);return cut?[{...cut,id:e.id+':cut'}]:[];});
}
