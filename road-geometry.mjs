// Pure world-space geometry. Both halves of an edge use identical
// cross sections at t=.5, regardless of which tile is rendered first.
export const roadHalfWidth={road:.22,street:.27,avenue:.35,citystreet:.27,highway:.42};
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
 const n=c?16:1,left=[],right=[];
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
 const sample=v=>v.sample?v.sample(0,extra):section(a,v.b,v.c,0,width,v.width,z,v.z,extra);
 const pts=arms.flatMap(v=>{const s=sample(v);return [s.left,s.right];});
 if(arms.length===1){
  const s=sample(arms[0]);
  const cap=Math.min(.23,w*.85);
  pts.push([s.left[0]-s.ny*cap,s.left[1]+s.nx*cap,z],[s.right[0]-s.ny*cap,s.right[1]+s.nx*cap,z]);
 }
 // Fill the inner corners between adjacent arms with bounded tangent
 // fillets. Keep dead ends and two-arm bends on their original path.
 if(arms.length<3||arms.some(v=>v.c||v.sample||Math.abs(v.z-z)>1e-8))return hull(pts);
 const dirs=arms.map(v=>{
  const dx=v.b.x-a.x,dy=v.b.y-a.y,len=Math.hypot(dx,dy);
  return {x:dx/(len||1),y:dy/(len||1),len,angle:Math.atan2(dy,dx)};
 }).sort((u,v)=>u.angle-v.angle);
 if(dirs.some(v=>v.len<.25))return hull(pts);
 const rim=[];
 for(let i=0;i<dirs.length;i++){
  const u=dirs[i],v=dirs[(i+1)%dirs.length],det=u.x*v.y-u.y*v.x;
  const p=[a.x-u.y*w,a.y+u.x*w,z],q=[a.x+v.y*w,a.y-v.x*w,z];
  if(det<=1e-6){rim.push(p,q);continue;}
  const dx=q[0]-p[0],dy=q[1]-p[1];
  const s=(dx*v.y-dy*v.x)/det,t=(dx*u.y-dy*u.x)/det;
  const cap=Math.min(.17,.49*u.len-s,.49*v.len-t);
  // Tight or short approaches cannot fit a fillet without invading
  // the adjacent tile; retain their original bevel instead.
  if(s<0||t<0||cap<=.005){rim.push(p,q);continue;}
  const c=[p[0]+s*u.x,p[1]+s*u.y,z];
  for(let j=0;j<=8;j++){
   const f=j/8,b=1-f;
   rim.push([c[0]+cap*(b*b*u.x+f*f*v.x),c[1]+cap*(b*b*u.y+f*f*v.y),z]);
  }
 }
 return rim;
}

 // Trim the two arms near their common node and insert a tangent-continuous
 // quadratic fillet. The remaining edge still meets its neighbor at .5.
 export function roadCorner(anchor,arms,width,z,edgeExtra=.06){
  if(arms.length!==2||arms.some(v=>v.c||v.sample||Math.abs(v.width-width)>1e-8))return null;
  const [u,v]=arms,dx=u.b.x-anchor.x,dy=u.b.y-anchor.y,ex=v.b.x-anchor.x,ey=v.b.y-anchor.y;
  const du=Math.hypot(dx,dy),dv=Math.hypot(ex,ey);if(du<.3||dv<.3)return null;
  const dot=(dx*ex+dy*ey)/(du*dv);if(dot<-.985||dot>.92)return null;
  // A circular fillet has constant curvature, unlike a quadratic
  // shortcut whose inside edge pinches sharply at the midpoint.
  const trim=Math.min(.49,du*.49,dv*.49),from=[trim/du,trim/dv];
  const radius=trim*Math.sqrt((1-dot)/(1+dot));
  if(radius<=width+edgeExtra+.008)return null;
  const p=section(anchor,u.b,null,from[0],width,width,z,u.z),q=section(anchor,v.b,null,from[1],width,width,z,v.z);
  const center={x:anchor.x+trim*(dx/du+ex/dv)/(1+dot),y:anchor.y+trim*(dy/du+ey/dv)/(1+dot)};
  const start=Math.atan2(p.y-center.y,p.x-center.x),end=Math.atan2(q.y-center.y,q.x-center.x),sweep=angleDelta(start,end);
  return {a:{x:p.x,y:p.y},b:{x:q.x,y:q.y},c:anchor,center,radius,start,sweep,z0:p.z,z1:q.z,zc:z,width,from};
 }
 export function cornerSection(c,t,extra=0){
  const angle=c.start+c.sweep*t,q=1-t,rx=Math.cos(angle),ry=Math.sin(angle),sign=c.sweep>0?-1:1;
  const nx=rx*sign,ny=ry*sign,x=c.center.x+c.radius*rx,y=c.center.y+c.radius*ry,w=c.width+extra;
  const z=q*q*c.z0+2*q*t*c.zc+t*t*c.z1;
  return {x,y,z,nx,ny,w,left:[x+nx*w,y+ny*w,z],right:[x-nx*w,y-ny*w,z]};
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
  const left=[],right=[];for(let i=0;i<=steps;i++){const s=sample(i===steps?to:Math.min(Math.max(from,to),from+(to-from)*i/steps),extra);left.push(s.left);right.push(s.right);}
  return [...right,...left.reverse()];
 }
 const unit=(x,y)=>{const d=Math.hypot(x,y)||1;return {x:x/d,y:y/d};};
 export function cubicSection(a,b,c,d,t,w0,w1,z0,z1,extra=0){
  const q=1-t,x=q*q*q*a.x+3*q*q*t*b.x+3*q*t*t*c.x+t*t*t*d.x,y=q*q*q*a.y+3*q*q*t*b.y+3*q*t*t*c.y+t*t*t*d.y;
  const u=unit(3*(q*q*(b.x-a.x)+2*q*t*(c.x-b.x)+t*t*(d.x-c.x)),3*(q*q*(b.y-a.y)+2*q*t*(c.y-b.y)+t*t*(d.y-c.y)));
  const nx=-u.y,ny=u.x,z=z0+(z1-z0)*t,w=w0+(w1-w0)*t+extra;
  return {x,y,z,nx,ny,w,left:[x+nx*w,y+ny*w,z],right:[x-nx*w,y-ny*w,z]};
 }
 // The stored graph edge is oriented from the drawing node to its neighbor.
 // Both halves use the same curve and match at t=.5 even with differing widths.
 export function graphRoadSampler(points,w0,w1,z0,z1){
  if(!Array.isArray(points)||points.length!==4||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw Error('Invalid graph road controls');
  return (t,extra=0)=>cubicSection(...points,t,w0,w1,z0,z1,extra);
 }
 export function roundaboutApproach(center,radius,node,outer,width,z,zOuter){
  const radial=unit(node.x-center.x,node.y-center.y),angle=Math.atan2(radial.y,radial.x);
  const d=Math.hypot(outer.x-node.x,outer.y-node.y);
  // Approach follows its original edge at the outer end and opens into
  // the ring with a modest tangential deflection, not a separate lane.
  const bend=angle+Math.min(.4,.35/radius),inner={x:center.x+radius*Math.cos(bend),y:center.y+radius*Math.sin(bend)};
  const inward=unit(node.x-outer.x,node.y-outer.y),lead=Math.min(.72,d*.58);
  // Exact tangent to the ring at the shared centerline point.
  const control1={x:inner.x+Math.sin(bend)*lead,y:inner.y-Math.cos(bend)*lead};
  const control2={x:outer.x+inward.x*Math.min(.40,d*.27),y:outer.y+inward.y*Math.min(.40,d*.27)};
  const tangent=(t,extra=0)=>cubicSection(inner,control1,control2,outer,t,width*1.12,width,z,zOuter,extra);
  // The nominal radial fixture can sustain a tangent join. Odd or short
  // approaches may not: use a conservative deflected radial ribbon then.
  if(simpleRibbon(sampledRibbon(tangent,0,.52,.065))&&simpleRibbon(sampledRibbon(tangent,.49,1,.065)))return tangent;
  const p={x:center.x+radius*radial.x,y:center.y+radius*radial.y};
  return (t,extra=0)=>section(p,outer,null,t,width*1.12,width,z,zOuter,extra);
 }
 export function highwayAccessGeometry(h,s,direction,zh,zs,streetWidth=.22){
  const dir=unit(direction.x,direction.y),out=unit(s.x-h.x,s.y-h.y);
  const side=(dir.x*out.y-dir.y*out.x)>=0?1:-1,normal={x:-dir.y*side,y:dir.x*side};
  const length=Math.hypot(s.x-h.x,s.y-h.y),lead=Math.min(.49,length*.48);
  const start={x:h.x-dir.x*lead+normal.x*.24,y:h.y-dir.y*lead+normal.y*.24};
  const c1={x:start.x+dir.x*Math.min(.62,length*.65),y:start.y+dir.y*Math.min(.62,length*.65)};
  const c2={x:s.x-out.x*Math.min(.32,length*.3),y:s.y-out.y*Math.min(.32,length*.3)};
  return (t,extra=0)=>cubicSection(start,c1,c2,s,t,.17,streetWidth,zh,zs,extra);
 }

 // A visual auxiliary shoulder at a highway connection. It does not add
 // graph edges or traffic capacity. The taper stays within the local node.
 export function accessTaper(anchor,sample,half,extra=0){
  const s=sample(0),dx=s.ny,dy=-s.nx,side=(s.x-anchor.x)*s.nx+(s.y-anchor.y)*s.ny>=0?1:-1;
  const at=(u,offset)=>[anchor.x+dx*u+s.nx*side*offset,anchor.y+dy*u+s.ny*side*offset,s.z];
  const inner=half-.035+extra;
  const outer=(u,w)=>at(u,half+w+extra);
  const points=[at(-.46,inner),at(.46,inner),outer(.46,0),outer(.22,.09),outer(-.09,.15),outer(-.30,.08),outer(-.46,0)];
  return {points,mark:(u)=>at(u,half-.025)};
 }
 // Crosswalk rectangles follow the actual road section and are clipped to
 // the available asphalt. Return world-space polygons, not pixel stripes.
 export function zebraCrossing(sample,distance,from=.39){
  if(distance<.85||from<=0||from>=.5)return [];
  const lo=Math.max(0,from-.045/distance),hi=Math.min(.5,from+.045/distance),p=sample(lo),q=sample(hi);
  const w=Math.min(p.w,q.w)-.035;if(w<=0)return [];
  const n=Math.max(3,Math.floor(2*w/.065)),step=2*w/n;
  const point=(s,d)=>[s.x+s.nx*d,s.y+s.ny*d,s.z+.22];
  return Array.from({length:n},(_,i)=>{const l=-w+i*step,r=l+step*.56;return [point(p,l),point(p,r),point(q,r),point(q,l)];});
 }

 // Stop bars belong to the incoming carriageway, behind the crossing.
 // The sample is oriented away from the junction; incoming is negative normal.
 export function approachStopLine(sample,distance,from=.48){
  if(distance<.85||from<=.05||from>.5)return [];
  const p=sample(from-.015/distance),q=sample(Math.min(.5,from+.015/distance)),w=Math.min(p.w,q.w)-.035;
  if(w<=.05)return [];
  const at=(s,d)=>[s.x+s.nx*d,s.y+s.ny*d,s.z+.24];
  return [at(p,-w),at(p,-.018),at(q,-.018),at(q,-w)];
 }
 // Street furniture and raised medians are restricted to straight through
 // nodes, keeping junctions, tight bends and merge areas unobstructed.
 export function straightThrough(anchor,arms){
  if(arms.length!==2||arms.some(v=>v.c||v.sample||v.access||v.ring))return false;
  const [p,q]=arms.map(v=>({x:v.b.x-anchor.x,y:v.b.y-anchor.y}));
  const d=Math.hypot(p.x,p.y)*Math.hypot(q.x,q.y);
  return d>.5&&(p.x*q.x+p.y*q.y)/d<-.985;
 }
 export function medianHalf(sample,width,taper=false){
  const left=[],right=[];
  for(let i=0;i<=8;i++){
   const t=i/16,s=sample(t),w=width*(taper?Math.min(1,(.5-t)/.22):1);
   left.push([s.x+s.nx*w,s.y+s.ny*w,s.z+.25]);
   right.push([s.x-s.nx*w,s.y-s.ny*w,s.z+.25]);
  }
  return [...right,...left.reverse()];
 }

 // World-space material details. The seed belongs to the road parcel,
 // rather than the camera or animation clock.
 export function roadGrain(sample,from,to,seed,count=14){
  const rand=i=>(Math.imul((seed+1)^Math.imul(i+1,0x9e3779b1),0x85ebca6b)>>>0)/4294967296;
  return Array.from({length:count},(_,i)=>{
   const t=from+(to-from)*(.06+.88*rand(i*3)),s=sample(t),d=(rand(i*3+1)*2-1)*Math.max(0,s.w-.035);
   return {x:s.x+s.nx*d,y:s.y+s.ny*d,z:s.z+.12,light:rand(i*3+2)>.52};
  });
 }
 // The low side of a ground-level ramp needs a shoulder supporting the
 // inclined road until the adjacent terrain step. Avoid duplicate walls.
 export function slopeSkirts(sample,ground,from=0,to=.5,extra=.085){
  const out=[];
  for(const sign of [-1,1]){
   const p=sample(from),q=sample(to);
   if(q.z<=p.z+1e-8||q.z-ground<1)return out;
   const at=(s,z)=>[s.x+s.nx*(s.w+extra)*sign,s.y+s.ny*(s.w+extra)*sign,z];
   out.push([at(p,ground),at(q,ground),at(q,q.z),at(p,p.z)]);
  }
  return out;
 }
 // Ray casting works for concave road ribbons and rounded junctions.
 // Include the boundary, but reject collapsed (zero-area) faces.
 export function containsRoadPoint(points,x,y){
  if(points.length<3)return false;
  let area=0,inside=false,boundary=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
   const [ax,ay]=points[j],[bx,by]=points[i],dx=bx-ax,dy=by-ay;
   area+=ax*by-bx*ay;
   const cross=dx*(y-ay)-dy*(x-ax);
   if(Math.abs(cross)<.001&&x>=Math.min(ax,bx)-.001&&x<=Math.max(ax,bx)+.001&&y>=Math.min(ay,by)-.001&&y<=Math.max(ay,by)+.001)boundary=true;
   if((ay>y)!==(by>y)&&x<ax+(y-ay)*dx/dy)inside=!inside;
  }
  return Math.abs(area)>.01&&(boundary||inside);
 }

 export function simpleRibbon(poly){
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  for(let i=0;i<poly.length;i++)for(let j=i+2;j<poly.length;j++){
   if(i===0&&j===poly.length-1)continue;
   const a=poly[i],b=poly[(i+1)%poly.length],c=poly[j],d=poly[(j+1)%poly.length];
   if(cross(a,b,c)*cross(a,b,d)<-1e-14&&cross(c,d,a)*cross(c,d,b)<-1e-14)return false;
  }
  return true;
 }

// Rotate the world about its center, preserving heights and tile identity.
export function cameraPoint(x,y,size,rotation=0){
 switch((rotation%4+4)%4){case 1:return {x:size-y,y:x};case 2:return {x:size-x,y:size-y};case 3:return {x:y,y:size-x};default:return {x,y};}
}
export function cameraCell(x,y,size,rotation=0){
 return cameraPoint(x,y,size-1,rotation);
}
export function cameraDepth(x,y,size,rotation=0){
 const p=cameraPoint(x,y,size,rotation);return p.x+p.y;
}
export function cameraFrontSides(rotation=0){
 const p=cameraPoint(1,0,0,-rotation),q=cameraPoint(0,1,0,-rotation);
 return [[p.x,p.y],[q.x,q.y]];
}

// Drawing assistance uses world positions rather than occupancy cells.
export function roadGuideSpacing(density,halfWidth=.27){
 const depth=[1,2,3][Math.max(0,Math.min(2,Math.round(Number(density)||1)-1))];
 return Math.ceil(2*depth+2*Math.max(0,halfWidth));
}
export function snapRoadDirection(start,target,{axisLock=false,angleSnap=true,tolerance=6}={}){
 const dx=target.x-start.x,dy=target.y-start.y;
 if(!dx&&!dy)return {...target};
 if(axisLock)return Math.abs(dx)>=Math.abs(dy)?{x:target.x,y:start.y}:{x:start.x,y:target.y};
 if(!angleSnap)return {...target};
 const angle=Math.atan2(dy,dx),step=Math.PI/4,nearest=Math.round(angle/step)*step;
 if(Math.abs(angle-nearest)>tolerance*Math.PI/180)return {...target};
 const c=Math.cos(nearest),s=Math.sin(nearest),distance=dx*c+dy*s;
 return {x:start.x+distance*c,y:start.y+distance*s};
}
export function closestRoadNode(cursor,candidates,radius=12){
 let best=null,limit=radius*radius;
 for(const v of candidates){const d=(cursor.x-v.px)**2+(cursor.y-v.py)**2;if(d<limit||d===limit&&(!best||v.k<best.k)){best=v;limit=d;}}
 return best;
}

// Lot-local front is +Y. Quarter turns preserve rectangular world bounds.
export function urbanFacadeFrame(bounds,side='south'){
 const turn={south:0,west:1,north:2,east:3}[side]??0,x=bounds.x,y=bounds.y,w=turn%2?bounds.height:bounds.width,h=turn%2?bounds.width:bounds.height;
 const world=(u,v)=>{u-=x;v-=y;return turn===0?[x+u,y+v]:turn===1?[x+h-v,y+u]:turn===2?[x+w-u,y+h-v]:[x+v,y+w-u];};
 return {turn,x,y,w,h,world};
}
