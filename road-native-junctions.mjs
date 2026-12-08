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
 return {id:e.id,atStart,point:p[0],x:d.x/len,y:d.y/len,width:section.halfWidth,median:section.median,section:section.id,oneWay:nativeOneWay(e),straight,length};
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
