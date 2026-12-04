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

 // Smooth special-case road geometry, without modifying the saved graph.
 export const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 export function circleSection(center,radius,angle,width,z,extra=0){
  const nx=Math.cos(angle),ny=Math.sin(angle),x=center.x+radius*nx,y=center.y+radius*ny,w=width+extra;
  return {x,y,z,nx,ny,w,left:[x+nx*w,y+ny*w,z],right:[x-nx*w,y-ny*w,z]};
 }
 export function sampledRibbon(sample,from=0,to=1,extra=0,steps=24){
  const left=[],right=[];for(let i=0;i<=steps;i++){const s=sample(from+(to-from)*i/steps,extra);left.push(s.left);right.push(s.right);}
  return [...right,...left.reverse()];
 }
 const unit=(x,y)=>{const d=Math.hypot(x,y)||1;return {x:x/d,y:y/d};};
 export function cubicSection(a,b,c,d,t,w0,w1,z0,z1,extra=0){
  const q=1-t,x=q*q*q*a.x+3*q*q*t*b.x+3*q*t*t*c.x+t*t*t*d.x,y=q*q*q*a.y+3*q*q*t*b.y+3*q*t*t*c.y+t*t*t*d.y;
  const u=unit(3*(q*q*(b.x-a.x)+2*q*t*(c.x-b.x)+t*t*(d.x-c.x)),3*(q*q*(b.y-a.y)+2*q*t*(c.y-b.y)+t*t*(d.y-c.y)));
  const nx=-u.y,ny=u.x,z=z0+(z1-z0)*t,w=w0+(w1-w0)*t+extra;
  return {x,y,z,nx,ny,w,left:[x+nx*w,y+ny*w,z],right:[x-nx*w,y-ny*w,z]};
 }
 export function roundaboutApproach(center,radius,node,outer,width,z,zOuter){
  const radial=unit(node.x-center.x,node.y-center.y),angle=Math.atan2(radial.y,radial.x);
  const d=Math.hypot(outer.x-node.x,outer.y-node.y);
  // Approach follows its original edge at the outer end and opens into
  // the ring with a modest tangential deflection, not a separate lane.
  const bend=angle+.09,inner={x:center.x+radius*Math.cos(bend),y:center.y+radius*Math.sin(bend)};
  const out=unit(outer.x-node.x,outer.y-node.y),inward=unit(node.x-outer.x,node.y-outer.y);
  const control1={x:inner.x+radial.x*.16-radial.y*.20,y:inner.y+radial.y*.16+radial.x*.20};
  const control2={x:outer.x+inward.x*Math.min(.35,d*.35),y:outer.y+inward.y*Math.min(.35,d*.35)};
  return (t,extra=0)=>cubicSection(inner,control1,control2,outer,t,width*1.12,width,z,zOuter,extra);
 }
 export function highwayAccessGeometry(h,s,direction,zh,zs){
  const dir=unit(direction.x,direction.y),out=unit(s.x-h.x,s.y-h.y);
  const side=(dir.x*out.y-dir.y*out.x)>=0?1:-1,normal={x:-dir.y*side,y:dir.x*side};
  const length=Math.hypot(s.x-h.x,s.y-h.y),lead=Math.min(.46,length*.40);
  const start={x:h.x-dir.x*lead+normal.x*.21,y:h.y-dir.y*lead+normal.y*.21};
  const c1={x:start.x+dir.x*Math.min(.62,length*.65),y:start.y+dir.y*Math.min(.62,length*.65)};
  const c2={x:s.x-out.x*Math.min(.32,length*.3),y:s.y-out.y*Math.min(.32,length*.3)};
  return (t,extra=0)=>cubicSection(start,c1,c2,s,t,.15,.22,zh,zs,extra);
 }
