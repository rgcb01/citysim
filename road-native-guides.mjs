import {nativeAlignment} from './road-graph.mjs';
// Native world-space drafting aids. Nothing is persisted: the road builder
// receives the same snapped point for preview and commit.
const EPS=1e-8;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const unit=(x,y)=>{const d=Math.hypot(x,y);return d>EPS?{x:x/d,y:y/d}:null;};
const at=(p,v,t)=>({x:p.x+v.x*t,y:p.y+v.y*t,z:p.z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function cubic(points,t){
 const u=1-t,w=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];
 return {x:points.reduce((n,p,i)=>n+p.x*w[i],0),y:points.reduce((n,p,i)=>n+p.y*w[i],0),z:points.reduce((n,p,i)=>n+p.z*w[i],0)};
}
const angle=(a,b)=>Math.abs(dot(a,b));
function intersection(a,b){
 const det=a.v.x*b.v.y-a.v.y*b.v.x;if(Math.abs(det)<.1)return null;
 const d=sub(b.p,a.p),t=(d.x*b.v.y-d.y*b.v.x)/det;return at(a.p,a.v,t);
}
function nearbyReferences(links,p,limit=4){
 const refs=[];
 for(const e of links){
  if(e.profile||Math.abs(e.points[0].z-p.z)>.05||Math.abs(e.points[3].z-p.z)>.05)continue;
  // Skip distant control hulls before sampling.
  if(p.x<Math.min(...e.points.map(q=>q.x))-9||p.x>Math.max(...e.points.map(q=>q.x))+9||p.y<Math.min(...e.points.map(q=>q.y))-9||p.y>Math.max(...e.points.map(q=>q.y))+9)continue;
  let best=null;
  for(let i=0;i<16;i++){
   const a=cubic(e.points,i/16),b=cubic(e.points,(i+1)/16),v=unit(b.x-a.x,b.y-a.y);if(!v)continue;
   const q=at(a,v,Math.max(0,Math.min(distance(a,b),dot(sub(p,a),v)))),d=distance(p,q);
   if(!best||d<best.d)best={e,p:q,v,d};
  }
  if(best)refs.push(best);
 }
 return refs.sort((a,b)=>a.d-b.d||String(a.e.id).localeCompare(String(b.e.id))).slice(0,limit);
}
export function nativeDraftGuides(links,raw,start=null,{tolerance=.22,disabled=false}={}){
 if(disabled||!raw)return {point:raw,guides:[],kind:null};
 const origin=start||raw,ref=nearbyReferences(links,origin,1)[0],refs=nearbyReferences(links,raw),near=refs[0];
 const axis=ref&&ref.d<.65?ref.v:near&&near.d<8?near.v:{x:1,y:0};
 const baseAngle=Math.atan2(axis.y,axis.x),lines=[],primary=[],secondary=[];
 function add(p,v,kind,set){const l={p,v,kind};set.push(l);lines.push(l);}
 if(start){
  for(let i=0;i<4;i++){const t=baseAngle+i*Math.PI/4;add(start,{x:Math.cos(t),y:Math.sin(t)},i===0||i===2?'angle':'diagonal',primary);}
 }
 for(const near of refs){
  if(near.d>=9)continue;
  const e=near.e,v=near.v,n={x:-v.y,y:v.x};
  const chord=unit(e.points[3].x-e.points[0].x,e.points[3].y-e.points[0].y);
  const straight=chord&&e.points.every(p=>Math.abs(dot(sub(p,e.points[0]),{x:-chord.y,y:chord.x}))<.02);
  // Endpoint and midpoint alignment are local, not a global grid.
  for(const p of [e.points[0],cubic(e.points,.5),e.points[3]])if(distance(raw,p)<12){
   add(p,n,'alignment',secondary);add(p,v,'alignment',secondary);
  }
  // Suggested block depths; no imposed grid, and no extra construction.
  if(straight)for(const d of [4,6,8])for(const sign of [-1,1])add(at(near.p,n,d*sign),v,'block',secondary);
 }
 let best=null;
 const consider=(p,kind,selected,bonus=0)=>{
  p={...p,z:raw.z};const d=distance(raw,p);
  if(d>tolerance+EPS||start&&distance(start,p)<.12)return;
  const score=d/tolerance+bonus;
  if(!best||score<best.score-EPS)best={p,kind,selected,score};
 };
 for(const l of primary)consider(at(l.p,l.v,dot(sub(raw,l.p),l.v)),l.kind,[l],.08);
 for(const l of secondary){
  if(start){for(const q of primary){if(angle(l.v,q.v)>.97)continue;const p=intersection(l,q);if(p)consider(p,l.kind,[q,l],-.2);}}
  else consider(at(l.p,l.v,dot(sub(raw,l.p),l.v)),l.kind,[l],.12);
 }
 // Only show nearby guides, not a screen full of dotted lines.
 const visible=lines.filter(l=>Math.abs(l.v.x*(raw.y-l.p.y)-l.v.y*(raw.x-l.p.x))<Math.max(tolerance*2,.35));
 const selected=best?.selected||[];
 const guides=[...new Set([...selected,...visible])].slice(0,5).map(l=>{
  const t=dot(sub(raw,l.p),l.v);
  return {a:at(l.p,l.v,Math.min(0,t)-1.5),b:at(l.p,l.v,Math.max(0,t)+1.5),kind:l.kind,active:selected.includes(l)};
 });
 return {point:best?.p||raw,guides,kind:best?.kind||null};
}

// Curve-control guides are based on exact endpoint derivatives, not the
// polygonal nearest-road approximation used for straight drafting.
// A quadratic has one control point: two tangencies are possible only
// when their tangent rays meet at a valid forward control.
function endpointRays(links,point){
 const rays=[];
 for(const e of links){
  if(e.profile)continue;
  for(const end of [0,3]){
   const p=e.points[end],q=e.points[end===0?1:2];
   if(distance(p,point)>.035||Math.abs(p.z-point.z)>1e-6)continue;
   const v=unit(p.x-q.x,p.y-q.y);
   if(v)rays.push({p:point,v,kind:'tangent'});
  }
 }
 return rays;
}
export function nativeCurveGuides(links,raw,start,end,{tolerance=.22,disabled=false}={}){
 const free={point:raw,guides:[],kind:null};
 if(disabled||!raw||!start||!end||Math.abs(start.z-end.z)>1e-8)return free;
 const a=endpointRays(links,start),b=endpointRays(links,end),lines=[...a,...b],candidates=[];
 const consider=(point,selected,kind,bonus=0)=>{
  if(!point)return;
  point={...point,z:start.z};
  if(selected.some(l=>dot(sub(point,l.p),l.v)<=EPS))return;
  const d=distance(raw,point);if(d>tolerance||!nativeAlignment(start,end,point))return;
  candidates.push({point,selected,kind,score:d/tolerance+bonus});
 };
 for(const l of lines)consider(at(l.p,l.v,dot(sub(raw,l.p),l.v)),[l],'tangent');
 for(const l of a)for(const r of b)consider(intersection(l,r),[l,r],'double-tangent',-.2);
 candidates.sort((a,b)=>(a.kind==='double-tangent'?0:1)-(b.kind==='double-tangent'?0:1)||a.score-b.score);
 const best=candidates[0],selected=best?.selected||[];
 const visible=lines.filter(l=>{const t=dot(sub(raw,l.p),l.v);return t>0&&distance(raw,at(l.p,l.v,t))<tolerance*2;});
 const guides=[...new Set([...selected,...visible])].slice(0,4).map(l=>({a:l.p,b:at(l.p,l.v,Math.max(1,dot(sub(raw,l.p),l.v)+1)),kind:l.kind,active:selected.includes(l)}));
 return {point:best?.point||raw,guides,kind:best?.kind||null};
}

// Finish on the true centerline of a nearby straight road, not merely
// the closest cursor projection. The intersection must be inside the
// existing segment, so the native builder can atomically split that edge.
// A finite road never becomes a fictitious extended connection.
export function nativeBlockClosure(links,raw,start,{tolerance=.22,disabled=false}={}){
 const free={point:raw,guides:[],kind:null};
 if(disabled||!raw||!start||Math.abs(raw.z-start.z)>1e-6)return free;
 const refs=nearbyReferences(links,start,1),axis=refs[0]?.d<.65?refs[0].v:{x:1,y:0};
 const directions=Array.from({length:4},(_,i)=>{const t=Math.atan2(axis.y,axis.x)+i*Math.PI/4;return {x:Math.cos(t),y:Math.sin(t)};});
 let best=null;
 for(const {e,d} of nearbyReferences(links,raw,6)){
  if(d>tolerance+EPS)continue;
  const a=e.points[0],b=e.points[3],v=unit(b.x-a.x,b.y-a.y),length=distance(a,b);
  if(!v||e.points.some(p=>Math.abs(v.x*(p.y-a.y)-v.y*(p.x-a.x))>1e-6||Math.abs(p.z-start.z)>1e-6))continue;
  for(const u of directions){
   const point=intersection({p:start,v:u},{p:a,v});if(!point)continue;
   const t=dot(sub(point,a),v),gap=distance(point,raw),span=distance(point,start);
   if(t<-EPS||t>length+EPS||gap>tolerance+EPS||span<.25||span>12)continue;
   if(!best||gap<best.gap)best={point,gap,a,b};
  }
 }
 if(!best)return free;
 return {point:best.point,kind:'closure',guides:[{a:start,b:best.point,kind:'angle',active:true},{a:best.a,b:best.b,kind:'closure',active:true}]};
}
