import {roadNeighbors,roadPoint,roadDeck,roadTransition,detectRoundabouts,MAX_GRADE_SPAN} from './traffic.mjs';
import {storedRoadGeometry} from './road-graph.mjs';
// Transverse centerline crossings of cubic road edges. Bounding boxes prune
// subdivision; chord intersections seed Newton refinement on exact cubics.
import {createRoadGraph,splitCubic,cubicRoadPoint} from './road-graph.mjs';
import {cubicMotionPoint} from './road-motion.mjs';
const EPS=1e-7, HEIGHT_EPS=1e-6;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const box=p=>({x0:Math.min(...p.map(v=>v.x)),x1:Math.max(...p.map(v=>v.x)),y0:Math.min(...p.map(v=>v.y)),y1:Math.max(...p.map(v=>v.y))});
const overlap=(a,b)=>a.x0<=b.x1+EPS&&b.x0<=a.x1+EPS&&a.y0<=b.y1+EPS&&b.y0<=a.y1+EPS;
const extent=b=>Math.max(b.x1-b.x0,b.y1-b.y0);
function flatness(p){
 const d=minus(p[3],p[0]),l=Math.hypot(d.x,d.y);
 return l>EPS?Math.max(Math.abs(cross(d,minus(p[1],p[0]))),Math.abs(cross(d,minus(p[2],p[0]))))/l:extent(box(p));
}
function chordHit(a,b){
 const v=minus(a[3],a[0]),w=minus(b[3],b[0]),d=cross(v,w);
 if(Math.abs(d)<1e-14)return null;
 const p=minus(b[0],a[0]),t=cross(p,w)/d,u=cross(p,v)/d;
 return t>=-EPS&&t<=1+EPS&&u>=-EPS&&u<=1+EPS?[Math.max(0,Math.min(1,t)),Math.max(0,Math.min(1,u))]:null;
}
function refine(a,b,t,u){
 for(let i=0;i<12;i++){
  const p=cubicMotionPoint(a,t),q=cubicMotionPoint(b,u),delta=minus(q,p),v={x:p.dx,y:p.dy},w={x:q.dx,y:q.dy},d=cross(v,w);
  if(Math.abs(d)<1e-12)return null;
  if(Math.hypot(delta.x,delta.y)<1e-9)break;
  t+=cross(delta,w)/d;u+=cross(delta,v)/d;
  if(t< -EPS||t>1+EPS||u< -EPS||u>1+EPS)return null;
  t=Math.max(0,Math.min(1,t));u=Math.max(0,Math.min(1,u));
 }
 const p=cubicRoadPoint(a,t),q=cubicRoadPoint(b,u),v=cubicMotionPoint(a,t),w=cubicMotionPoint(b,u);
 if(Math.hypot(p.x-q.x,p.y-q.y)>EPS||Math.abs(v.dx*w.dy-v.dy*w.dx)<1e-8*Math.hypot(v.dx,v.dy)*Math.hypot(w.dx,w.dy))return null;
 return {t,u,point:p,otherPoint:q,gap:Math.abs(p.z-q.z)};
}
export function cubicCrossings(a,b,{clearance=.65}={}){
 if(![a,b].every(p=>Array.isArray(p)&&p.length===4&&p.every(v=>v&&[v.x,v.y,v.z].every(Number.isFinite)))||!Number.isFinite(clearance)||clearance<0)throw Error('Invalid crossing query');
 const out=[],stack=[{a,b,t0:0,t1:1,u0:0,u1:1,depth:0}];let visits=0;
 while(stack.length){
  if(++visits>65536)throw Error('Crossing search limit exceeded');
  const v=stack.pop(),ba=box(v.a),bb=box(v.b);if(!overlap(ba,bb))continue;
  const fa=flatness(v.a),fb=flatness(v.b);
  if(v.depth>=28||fa<.0001&&fb<.0001){
   const hit=chordHit(v.a,v.b);if(!hit)continue;
   const r=refine(a,b,v.t0+(v.t1-v.t0)*hit[0],v.u0+(v.u1-v.u0)*hit[1]);if(!r||out.some(p=>Math.abs(p.t-r.t)<1e-6&&Math.abs(p.u-r.u)<1e-6))continue;
   out.push({...r,type:r.gap<=HEIGHT_EPS?'junction':r.gap+EPS>=clearance?'separated':'clearance'});continue;
  }
  if(fa>=fb){const {left,right}=splitCubic(v.a,.5),mid=(v.t0+v.t1)/2;stack.push({...v,a:right,t0:mid,depth:v.depth+1},{...v,a:left,t1:mid,depth:v.depth+1});}
  else{const {left,right}=splitCubic(v.b,.5),mid=(v.u0+v.u1)/2;stack.push({...v,b:right,u0:mid,depth:v.depth+1},{...v,b:left,u1:mid,depth:v.depth+1});}
 }
 return out.sort((p,q)=>p.t-q.t||p.u-q.u);
}
const interior=t=>t>1e-6&&t<1-1e-6;
// Atomic native graph transaction: split both intersecting interior edges at
// shared junction nodes. Endpoint snapping is a separate operation.
export function connectGraphCrossings(graph,edgeId,{clearance=.65}={}){
 const data=graph.serialize(),edge=data.edges.find(e=>e.id===edgeId);if(!edge)throw Error('Unknown road edge');
 const a=graph.edgePoints(edgeId),hits=[];
 for(const e of data.edges){
  if(e.id===edgeId)continue;
  for(const hit of cubicCrossings(a,graph.edgePoints(e.id),{clearance})){
   if(!interior(hit.t)||!interior(hit.u))continue;
   if(hit.type==='clearance')throw Error('Insufficient vertical clearance');
   if(hit.type==='junction')hits.push({...hit,edge:e.id});
  }
 }
 const next=createRoadGraph(data),cuts=new Map(),junctions=[];
 function add(id,t,node){if(!cuts.has(id))cuts.set(id,[]);cuts.get(id).push({t,node});}
 for(const hit of hits){
  let j=junctions.find(v=>Math.abs(v.t-hit.t)<1e-6);
  if(!j){j={t:hit.t,node:next.addNode(hit.point)};junctions.push(j);add(edgeId,hit.t,j.node);}
  add(hit.edge,hit.u,j.node);
 }
 for(const [id,list] of cuts){
  const e=data.edges.find(v=>v.id===id),p=graph.edgePoints(id);next.removeEdge(id);
  let from=e.from,previous=0,remaining=p;
  for(const cut of list.sort((a,b)=>a.t-b.t)){
   if(cut.t-previous<1e-7)continue;
   const {left,right}=splitCubic(remaining,(cut.t-previous)/(1-previous));
   next.addEdge(from,cut.node,{width:e.width,kind:e.kind,forward:e.forward,backward:e.backward,controls:left.slice(1,3)});
   from=cut.node;previous=cut.t;remaining=right;
  }
  next.addEdge(from,e.to,{width:e.width,kind:e.kind,forward:e.forward,backward:e.backward,controls:remaining.slice(1,3)});
 }
 return {graph:next,junctions:junctions.map(v=>v.node)};
}

// Read-only compatibility adapter for the real construction planner.
// Existing parcel edges may span multiple parcels (bridges and tunnels).
// Scan a bounded local region; roundabout and highway access curves are
// excluded until their actual geometry is migrated into the graph.
export function inspectAlignmentCrossings(state,pieces,N=state.size){
 if(!pieces?.length)return [];
 const existing=new Map(),visited=new Set(),rings=detectRoundabouts(state,N);
 for(const piece of pieces){
  const b=box(piece.points);
  for(let y=Math.max(0,Math.floor(b.y0)-MAX_GRADE_SPAN);y<=Math.min(N-1,Math.floor(b.y1)+MAX_GRADE_SPAN);y++)
   for(let x=Math.max(0,Math.floor(b.x0)-MAX_GRADE_SPAN);x<=Math.min(N-1,Math.floor(b.x1)+MAX_GRADE_SPAN);x++){
    const k=y*N+x;if(visited.has(k))continue;visited.add(k);
    if(state.tiles[k]?.kind!=='road'||rings.has(k))continue;
    for(const j of roadNeighbors(state,k,N)){
     const a=Math.min(k,j),b=Math.max(k,j),key=a+':'+b;
     if(existing.has(key)||rings.has(j)||roadTransition(state.tiles[a],state.tiles[b])!=='through')continue;
     const p={...roadPoint(state,a,N),z:roadDeck(state.tiles[a])/3},q={...roadPoint(state,b,N),z:roadDeck(state.tiles[b])/3};
     const mix=t=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});
     existing.set(key,{a,b,points:storedRoadGeometry(state,a,b,N)||[p,mix(1/3),mix(2/3),q]});
    }
   }
 }
 const out=[];
 for(const p of pieces)for(const e of existing.values()){
  if((p.a===e.a&&p.b===e.b)||(p.a===e.b&&p.b===e.a)||!overlap(box(p.points),box(e.points)))continue;
  for(const h of cubicCrossings(p.points,e.points)){
   const a=interior(h.t)?null:h.t<.5?p.a:p.b,b=interior(h.u)?null:h.u<.5?e.a:e.b;
   const compatible=a!==null&&a===b;
   if(compatible)continue;
   if(out.some(v=>v.type===h.type&&Math.hypot(v.point.x-h.point.x,v.point.y-h.point.y)<1e-6))continue;
   out.push({...h,compatible:false,existing:[e.a,e.b]});
  }
 }
 return out;
}
