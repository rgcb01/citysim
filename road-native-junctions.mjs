import {nativeSection,nativeOneWay} from './road-cross-section.mjs';
import {graphRoadSampler} from './road-geometry.mjs';
// Derived visual geometry only. Every hub disk is inside the reserved
// endpoint capsule of the widest arm; no extra land can be consumed.
const cache=new WeakMap(),EPS=1e-8;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
function arm(e,atStart){
 const p=atStart?e.points:e.points.slice().reverse(),d={x:p[1].x-p[0].x,y:p[1].y-p[0].y};
 let len=Math.hypot(d.x,d.y);
 if(len<EPS){d.x=p[3].x-p[0].x;d.y=p[3].y-p[0].y;len=Math.hypot(d.x,d.y);}
 if(len<EPS)return null;
 const dx=p[3].x-p[0].x,dy=p[3].y-p[0].y,length=Math.hypot(dx,dy),ux=dx/(length||1),uy=dy/(length||1);
 const straight=length>EPS&&p.every(v=>Math.abs((v.x-p[0].x)*uy-(v.y-p[0].y)*ux)<EPS&&Math.abs(v.z-p[0].z)<EPS)&&p.slice(1).every((v,i)=>(v.x-p[i].x)*ux+(v.y-p[i].y)*uy>=-EPS);
 const section=nativeSection(e);
 return {id:e.id,atStart,point:p[0],x:d.x/len,y:d.y/len,width:section.halfWidth,median:section.median,section:section.id,oneWay:nativeOneWay(e),straight,length,points:p};
}
// Curved arms: the hub outline is laid out on the arm's tangent line, then
// each point is carried onto the real curve (same arc length along, same
// offset across), so curb returns meet the ribbon curb without a notch.
const curveFrames=new WeakMap();
function bez(p,t){const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return {x:a*p[0].x+b*p[1].x+c*p[2].x+d*p[3].x,y:a*p[0].y+b*p[1].y+c*p[2].y+d*p[3].y};}
function frames(a){
 if(curveFrames.has(a))return curveFrames.get(a);
 const list=[];let s=0,prev=bez(a.points,0);
 for(let i=0;i<=64;i++){const t=i/64,q=bez(a.points,t);if(i)s+=Math.hypot(q.x-prev.x,q.y-prev.y);prev=q;const q1=bez(a.points,Math.max(0,t-1e-4)),q2=bez(a.points,Math.min(1,t+1e-4)),l=Math.hypot(q2.x-q1.x,q2.y-q1.y)||1;list.push({s,x:q.x,y:q.y,tx:(q2.x-q1.x)/l,ty:(q2.y-q1.y)/l});}
 curveFrames.set(a,list);return list;
}
function bend(a,c,q){
 if(a.straight)return q;
 const vx=q.x-c.x,vy=q.y-c.y,along=vx*a.x+vy*a.y,side=-vx*a.y+vy*a.x;
 if(along<=0)return q;
 const f=frames(a);let i=1;while(i<f.length-1&&f[i].s<along)i++;
 const p=f[i-1],n=f[i],k=Math.min(1,(along-p.s)/((n.s-p.s)||1)),x=p.x+(n.x-p.x)*k,y=p.y+(n.y-p.y)*k,tx=p.tx+(n.tx-p.tx)*k,ty=p.ty+(n.ty-p.ty)*k,l=Math.hypot(tx,ty)||1;
 const over=Math.max(0,along-f[f.length-1].s);
 return {x:x+tx/l*over-ty/l*side,y:y+ty/l*over+tx/l*side,z:q.z};
}
function bendBetween(A,B,c,q,u){
 if(A.straight&&B.straight)return q;
 const a=bend(A,c,q),b=bend(B,c,q);
 return {x:q.x+(a.x-q.x)*(1-u)+(b.x-q.x)*u,y:q.y+(a.y-q.y)*(1-u)+(b.y-q.y)*u,z:q.z};
}
// Arc-length lookup keeps a marking setback consistent on curved links.
function arcTable(e){
 const sample=graphRoadSampler(e.points,0,0,0,0),table=[0];let prev=sample(0);
 for(let i=1;i<=48;i++){const p=sample(i/48);table.push(table[i-1]+Math.hypot(p.x-prev.x,p.y-prev.y));prev=p;}
 return table;
}
function parameter(table,d){
 if(d<=0)return 0;if(d>=table[48])return 1;
 let i=1;while(table[i]<d)i++;
 return (i-1+(d-table[i-1])/(table[i]-table[i-1]))/48;
}
export function nativeJunctionGeometry(links){
 if(cache.has(links))return cache.get(links);
 const nodes=new Map(),setbacks=new Map(),hubs=[],tapers=new Map(),byId=new Map(links.map(e=>[e.id,e]));
 for(const e of links){
  if(e.profile)continue;
  for(const atStart of [true,false]){
   const a=arm(e,atStart);if(!a)continue;
   const id=atStart?e.from:e.to;
   if(!nodes.has(id))nodes.set(id,[]);nodes.get(id).push(a);
  }
 }
 for(const [id,arms] of nodes){
  if(arms.length<2)continue;
  const [a,b]=arms;
  // A split on a smooth same-section alignment is not an intersection.
  if(arms.length===2&&dot(a,b)<-.999&&a.section===b.section&&a.oneWay===b.oneWay&&(!a.oneWay||a.atStart!==b.atStart))continue;
  const radius=Math.max(...arms.map(a=>a.width));
  const kind=arms.length>2?'intersection':dot(a,b)<-.98?'transition':'corner';
  const hub={id,center:a.point,radius,kind,arms};hubs.push(hub);
  // Only exactly straight, compatible, opposite arms qualify for a taper.
  // Narrow the wide road inside its existing reserved corridor; never
  // widen the narrow road or silently claim additional land.
  if(kind==='transition'&&dot(a,b)<-1+EPS&&a.straight&&b.straight&&Math.abs(a.width-b.width)>EPS&&a.oneWay===b.oneWay&&(!a.oneWay||a.atStart!==b.atStart)){
   const wide=a.width>b.width?a:b,narrow=wide===a?b:a,e=byId.get(wide.id);
   const distance=Math.min(wide.length*.42,Math.max(.6,4*(wide.width-narrow.width)));
   const sample=graphRoadSampler(e.points,0,0,0,0);
   const along=t=>{const p=sample(t);return Math.hypot(p.x-wide.point.x,p.y-wide.point.y);};
   let lo=0,hi=1;
   for(let n=0;n<40;n++){const mid=(lo+hi)/2;if((along(mid)<distance)===wide.atStart)lo=mid;else hi=mid;}
   const t=(lo+hi)/2;
   // Keep the taper clear of the opposite endpoint even on nonuniform cubics.
   if(distance>=.25&&(wide.atStart?t<=.45:t>=.55)){
    const taper={edge:wide.id,node:id,atStart:wide.atStart,t,distance:along(t),point:wide.point,halfWidth:wide.width,targetWidth:narrow.width,median:wide.median,targetMedian:narrow.median};
    if(!tapers.has(wide.id))tapers.set(wide.id,[]);tapers.get(wide.id).push(taper);
    hub.taper=taper;continue;
   }
  }
  for(const a of arms){
   let d=radius+.12;
   for(const b of arms){
    if(a===b)continue;
    const cos=Math.max(-1,Math.min(1,dot(a,b))),sin=Math.sqrt(Math.max(0,1-cos*cos));
    // Opposing arms do not cross beyond the shared endpoint disk.
    if(cos>-.05&&sin>.05)d=Math.max(d,(b.width+a.width*Math.max(0,cos))/sin+.12);
   }
   const pair=setbacks.get(a.id)||[0,0];pair[a.atStart?0:1]=d;setbacks.set(a.id,pair);
  }
 }
 const trims=new Map();
 for(const e of links){
  const d=setbacks.get(e.id);if(!d)continue;
  const table=arcTable(e),total=table[48],start=parameter(table,d[0]),end=parameter(table,total-d[1]);
  trims.set(e.id,{start,end,length:total});
 }
 for(const [id,list] of tapers){const e=byId.get(id),old=trims.get(id)??{start:0,end:1,length:arcTable(e)[48]};for(const taper of list){if(taper.atStart)old.start=Math.max(old.start,taper.t);else old.end=Math.min(old.end,taper.t);}trims.set(id,old);}
 const result={hubs,trims,tapers};cache.set(links,result);return result;
}
export function nativeJunctionDisk(hub,extra=0){
 const r=hub.radius+extra,p=hub.center;
 return Array.from({length:32},(_,i)=>{const t=i*Math.PI/16;return {x:p.x+Math.cos(t)*r,y:p.y+Math.sin(t)*r,z:p.z};});
}

// Same smoothstep envelope as the cubic merge connectors. The conservative
// collision/occupancy reservation stays at the original maximum section.
export function nativeTaperSection(section,tapers,point){
 let halfWidth=section.halfWidth,median=section.median;
 for(const taper of tapers||[]){const d=Math.hypot(point.x-taper.point.x,point.y-taper.point.y),u=Math.min(1,d/taper.distance),v=u*u*(3-2*u);halfWidth=Math.min(halfWidth,taper.targetWidth+(taper.halfWidth-taper.targetWidth)*v);median=Math.min(median,taper.targetMedian+(taper.median-taper.targetMedian)*v);}
 return {halfWidth,median};
}

// Curb-return outline of a junction hub (visual only). Adjacent arms are
// joined by a circular fillet tangent to both curb lines, so street
// corners read as rounded kerbs instead of square overlaps. Reflex gaps
// (the outside of a bend, or the straight side of a T) use a round join
// around the node. The extra offset produces the concentric sidewalk
// outline: fillet centers are shared, so the sidewalk band keeps a
// constant width around every corner.
const outlineCache=new WeakMap();
export function nativeJunctionCurbRadius(a,b){return Math.max(.28,Math.min(.62,Math.min(a.width,b.width)*.9+.16));}
function cornerPlan(hub){
 if(outlineCache.has(hub))return outlineCache.get(hub);
 const c=hub.center,arms=hub.arms.slice().sort((a,b)=>Math.atan2(a.y,a.x)-Math.atan2(b.y,b.x)),n=arms.length,corners=[];
 if(n<2){outlineCache.set(hub,null);return null;}
 for(let i=0;i<n;i++){
  const A=arms[i],B=arms[(i+1)%n];
  let phi=Math.atan2(B.y,B.x)-Math.atan2(A.y,A.x);
  if(n===2&&i===1||phi<=EPS)phi+=Math.PI*2;
  if(phi>=Math.PI-.05){corners.push({A,B,round:true,phi});continue;}
  // Curb lines: A left (offset +normal), B right (offset -normal).
  const nA={x:-A.y,y:A.x},nB={x:-B.y,y:B.x};
  const pa={x:c.x+nA.x*A.width,y:c.y+nA.y*A.width},pb={x:c.x-nB.x*B.width,y:c.y-nB.y*B.width};
  const den=A.x*B.y-A.y*B.x;if(Math.abs(den)<EPS){corners.push({A,B,round:true,phi});continue;}
  const t=((pb.x-pa.x)*B.y-(pb.y-pa.y)*B.x)/den,X={x:pa.x+A.x*t,y:pa.y+A.y*t};
  const half=phi/2,xa=(X.x-c.x)*A.x+(X.y-c.y)*A.y,xb=(X.x-c.x)*B.x+(X.y-c.y)*B.y;
  let r=nativeJunctionCurbRadius(A,B);
  if(!A.straight||!B.straight)r*=.6;
  let tau=r/Math.tan(half);
  const limit=Math.max(0,Math.min(1.4,.42*A.length-xa,.42*B.length-xb));
  if(tau>limit){tau=limit;r=tau*Math.tan(half);}
  const bx=A.x+B.x,by=A.y+B.y,bl=Math.hypot(bx,by)||1,k=r/Math.sin(half);
  corners.push({A,B,round:false,phi,X,r,tau,center:{x:X.x+bx/bl*k,y:X.y+by/bl*k},alongA:xa+tau,alongB:xb+tau});
 }
 const mouth=new Map(arms.map(a=>[a,a.width]));
 for(const k of corners)if(!k.round){mouth.set(k.A,Math.max(mouth.get(k.A),k.alongA));mouth.set(k.B,Math.max(mouth.get(k.B),k.alongB));}
 const plan={arms,corners,mouth};outlineCache.set(hub,plan);return plan;
}
export function nativeJunctionOutline(hub,extra=0,steps=7){
 const plan=cornerPlan(hub);if(!plan)return nativeJunctionDisk(hub,extra);
 const c=hub.center,out=[],at=(a,along,side)=>{const w=(a.width+extra)*side;return bend(a,c,{x:c.x+a.x*along-a.y*w,y:c.y+a.y*along+a.x*w,z:c.z});};
 for(const k of plan.corners){
  const {A,B}=k,mA=plan.mouth.get(A),mB=plan.mouth.get(B);
  out.push(at(A,mA,-1),at(A,mA,1));
  // Along a curved arm the curb between the mouth and the corner is a
  // curve too: add bent intermediate points on both arms.
  const startA=k.round?0:k.r-extra<=.02?(k.X.x-c.x)*A.x+(k.X.y-c.y)*A.y:k.alongA,startB=k.round?0:k.r-extra<=.02?(k.X.x-c.x)*B.x+(k.X.y-c.y)*B.y:k.alongB;
  if(!A.straight)for(let j=1;j<4;j++)out.push(at(A,mA+(startA-mA)*j/4,1));
  if(k.round){
   const a0=Math.atan2(A.x,-A.y),sweep=k.phi-Math.PI;
   for(let s=0;s<=steps;s++){const u=s/steps,ang=a0+sweep*u,rad=(A.width+(B.width-A.width)*u)+extra;out.push(bendBetween(A,B,c,{x:c.x+Math.cos(ang)*rad,y:c.y+Math.sin(ang)*rad,z:c.z},u));}
  }else{
   const r=k.r-extra;
   if(r<=.02){
    const s=Math.sin(k.phi);out.push(bendBetween(A,B,c,{x:k.X.x+(A.x+B.x)*extra/s,y:k.X.y+(A.y+B.y)*extra/s,z:c.z},.5));
   }else{
    const tA={x:k.X.x+A.x*k.tau,y:k.X.y+A.y*k.tau},tB={x:k.X.x+B.x*k.tau,y:k.X.y+B.y*k.tau};
    let a0=Math.atan2(tA.y-k.center.y,tA.x-k.center.x),a1=Math.atan2(tB.y-k.center.y,tB.x-k.center.x),d=a1-a0;
    while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;
    for(let s=0;s<=steps;s++){const ang=a0+d*s/steps;out.push(bendBetween(A,B,c,{x:k.center.x+Math.cos(ang)*r,y:k.center.y+Math.sin(ang)*r,z:c.z},s/steps));}
   }
  }
  if(!B.straight)for(let j=1;j<4;j++)out.push(at(B,startB+(mB-startB)*j/4,-1));
  out.push(at(B,mB,-1));
 }
 return out;
}
// Rounded end of an isolated road endpoint, inside its reserved capsule.
export function nativeRoadEndCap(link,atStart,extra=0,steps=12){
 const a=arm(link,atStart);if(!a)return null;
 const w=a.width+extra,c=a.point,base=Math.atan2(a.x,-a.y);
 return Array.from({length:steps+1},(_,i)=>{const ang=base+Math.PI*i/steps;return {x:c.x+Math.cos(ang)*w,y:c.y+Math.sin(ang)*w,z:c.z};});
}
