// Pure world-space geometry. Both halves of an edge use identical
// cross sections at t=.5, regardless of which tile is rendered first.
export const roadHalfWidth={road:.18,street:.23,avenue:.31,citystreet:.22,highway:.36};
export function section(a,b,c,t,w0,w1,z0,z1,extra=0){
 const q=1-t;
 const x=c?q*q*a.x+2*q*t*c.x+t*t*b.x:q*a.x+t*b.x;
 const y=c?q*q*a.y+2*q*t*c.y+t*t*b.y:q*a.y+t*b.y;
 let dx=c?2*(q*(c.x-a.x)+t*(b.x-c.x)):b.x-a.x,dy=c?2*(q*(c.y-a.y)+t*(b.y-c.y)):b.y-a.y;
 if(Math.hypot(dx,dy)<1e-8){dx=b.x-a.x;dy=b.y-a.y;}
 const d=Math.hypot(dx,dy)||1,nx=-dy/d,ny=dx/d,w=w0*q+w1*t+extra,z=z0*q+z1*t;
 return {x,y,z,nx,ny,w,left:[x+nx*w,y+ny*w,z],right:[x-nx*w,y-ny*w,z]};
}
export function ribbonHalf(a,b,c,w0,w1,z0,z1,extra=0,from=0,to=.5){
 const n=c?8:1,left=[],right=[];
 for(let i=0;i<=n;i++){
  const s=section(a,b,c,from+(to-from)*i/n,w0,w1,z0,z1,extra);left.push(s.left);right.push(s.right);
 }
 return [...right,...left.reverse()];
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
export function hull(points){
 const p=[...new Map(points.map(v=>[v[0]+','+v[1],v])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 if(p.length<3)return [];
 const half=q=>{const out=[];for(const v of q){while(out.length>1&&cross(out.at(-2),out.at(-1),v)<=1e-10)out.pop();out.push(v);}return out;};
 return [...half(p).slice(0,-1),...half([...p].reverse()).slice(0,-1)];
}
export function junctionSurface(a,arms,width,z,extra=0){
 const w=width+extra;
 if(!arms.length)return [[a.x-w,a.y-w,z],[a.x+w,a.y-w,z],[a.x+w,a.y+w,z],[a.x-w,a.y+w,z]];
 const pts=arms.flatMap(v=>{const s=section(a,v.b,v.c,0,width,v.width,z,v.z,extra);return [s.left,s.right];});
 if(arms.length===1){
  const s=section(a,arms[0].b,arms[0].c,0,width,arms[0].width,z,arms[0].z,extra);
  const cap=Math.min(.18,w*.8);
  pts.push([s.left[0]-s.ny*cap,s.left[1]+s.nx*cap,z],[s.right[0]-s.ny*cap,s.right[1]+s.nx*cap,z]);
 }
 return hull(pts);
}

 // Trim the two arms near their common node and insert a tangent-continuous
 // quadratic fillet. The remaining edge still meets its neighbor at .5.
 export function roadCorner(anchor,arms,width,z){
  if(arms.length!==2||arms.some(v=>v.c||Math.abs(v.width-width)>1e-8))return null;
  const [u,v]=arms,dx=u.b.x-anchor.x,dy=u.b.y-anchor.y,ex=v.b.x-anchor.x,ey=v.b.y-anchor.y;
  const du=Math.hypot(dx,dy),dv=Math.hypot(ex,ey);if(du<.3||dv<.3)return null;
  const dot=(dx*ex+dy*ey)/(du*dv);if(dot<-.985||dot>.92)return null;
  const radius=Math.min(.43,du*.44,dv*.44),from=[radius/du,radius/dv];
  const p=section(anchor,u.b,null,from[0],width,width,z,u.z),q=section(anchor,v.b,null,from[1],width,width,z,v.z);
  return {a:{x:p.x,y:p.y},b:{x:q.x,y:q.y},c:anchor,z0:p.z,z1:q.z,zc:z,width,from};
 }
 export function cornerSection(c,t,extra=0){
  const s=section(c.a,c.b,c.c,t,c.width,c.width,c.z0,c.z1,extra),q=1-t;
  s.z=q*q*c.z0+2*q*t*c.zc+t*t*c.z1;s.left[2]=s.z;s.right[2]=s.z;
  return s;
 }
 export function cornerRibbon(c,extra=0){
  const left=[],right=[];for(let i=0;i<=16;i++){const s=cornerSection(c,i/16,extra);left.push(s.left);right.push(s.right);}
  return [...right,...left.reverse()];
 }
