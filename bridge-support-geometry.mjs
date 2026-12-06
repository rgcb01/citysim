// Pier geometry is derived from a stable parameter on its owning road.
// Standalone helpers avoid a dependency from graph reconciliation back
// into the construction planners.
export const PIER_HALF=.13;
export function pierVolume(points,pier){
 const t=pier.t,q=1-t,w=[q*q*q,3*q*q*t,3*q*t*t,t*t*t],p={x:0,y:0,z:0};
 for(let i=0;i<4;i++)for(const axis of ['x','y','z'])p[axis]+=points[i][axis]*w[i];
 const r=PIER_HALF,polygon=[{x:p.x-r,y:p.y-r},{x:p.x+r,y:p.y-r},{x:p.x+r,y:p.y+r},{x:p.x-r,y:p.y+r}];
 return {polygon,zMin:pier.zMin,zMax:p.z-.04,kind:'pier',x:p.x,y:p.y};
}
export function validRoadPiers(points,piers){
 return Array.isArray(piers)&&piers.length>0&&piers.length<=16&&piers.every((p,i)=>{
  if(!p||!Number.isFinite(p.t)||p.t<=0||p.t>=1||!Number.isFinite(p.zMin)||i&&p.t<=piers[i-1].t)return false;
  const v=pierVolume(points,p);return v.zMax-v.zMin>=.1&&v.zMax-v.zMin<=8;
 });
}
