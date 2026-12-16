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

 // A dry access is an open inclined cut up to the terminal bore cap.
 // Derive it from the two owning links; map expansion and demolition do
 // not require separate mutable cut records.
export function tunnelAccessCut(access,tunnel){
 if(access?.profile!=='tunnel-access'||tunnel?.profile!=='tunnel'||access.to!==tunnel.from&&access.to!==tunnel.to||!tunnelVolume(tunnel.points))return null;
 const p=access.points;if(!Array.isArray(p)||p.length!==4||p.some(v=>!v||![v.x,v.y,v.z].every(Number.isFinite)))return null;
 const a=p[0],b=p[3],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),drop=a.z-b.z;
 const r=roadHalfWidth.citystreet+.18,end=L-r;
 if(L<.25||L>12||drop<.8-EPS||drop/L>.12+EPS||end<=0||p.some((v,i)=>Math.hypot(v.x-a.x-dx*i/3,v.y-a.y-dy*i/3,v.z-a.z+drop*i/3)>EPS))return null;
 const other=tunnel.from===access.to?tunnel.points[3]:tunnel.points[0],node=tunnel.from===access.to?tunnel.points[0]:tunnel.points[3],ux=dx/L,uy=dy/L;
 if(Math.hypot(b.x-node.x,b.y-node.y,b.z-node.z)>EPS||(other.x-b.x)*ux+(other.y-b.y)*uy<Math.hypot(other.x-b.x,other.y-b.y)-EPS)return null;
 const gradeX=-drop/L*ux,gradeY=-drop/L*uy;
 const polygon=[[0,-r],[end,-r],[end,r],[0,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
 return {id:access.id+':cut',polygon,level:a.z-gradeX*a.x-gradeY*a.y,gradeX,gradeY,top:a.z,portalEdge:1,portalRoof:b.z+.45,endT:end/L,...(access.sealed===true?{sealed:true}:{})};
}
export function roadAccessCuts(state){
 const links=state.roadTopology?.nativeLinks||[],byId=new Map(links.map(e=>[e.id,e]));
 return links.filter(e=>e.profile==='tunnel-access').flatMap(e=>{const cut=tunnelAccessCut(e,byId.get(e.tunnelId));return cut?[cut]:[];});
}
