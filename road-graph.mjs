// F3 experimental continuous 3D road topology. The legacy engine is not
// mutated by this module: geometry and connectivity are independent of tiles.
import {roadPoint,roadDeck,roadClass,roadNeighbors,detectRoundabouts,drivingNeighbors} from './traffic.mjs';
import {roadHalfWidth} from './road-geometry.mjs';
const EPS=1e-8;
const finitePoint=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const copy=p=>({x:p.x,y:p.y,z:p.z});
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const parameter=t=>{if(!Number.isFinite(t)||t<0||t>1)throw Error('Invalid curve parameter');return t;};
function validId(id){return typeof id==='string'&&id.length>0;}
export function splitCubic(points,t){
 parameter(t);
 if(!Array.isArray(points)||points.length!==4||!points.every(finitePoint))throw Error('Invalid cubic');
 const [a,b,c,d]=points,p=mix(a,b,t),q=mix(b,c,t),r=mix(c,d,t),u=mix(p,q,t),v=mix(q,r,t),m=mix(u,v,t);
 return {left:[copy(a),p,u,m],right:[copy(m),v,r,copy(d)]};
}
export function cubicRoadPoint(points,t){return splitCubic(points,t).left[3];}
export function createRoadGraph(snapshot=null){
 const nodes=new Map(),edges=new Map(),adjacency=new Map();let serial=0;
 function allocate(prefix){let id;do{id=prefix+(++serial);}while(nodes.has(id)||edges.has(id));return id;}
 function addNode(position,id=allocate('n')){
  if(!validId(id)||nodes.has(id)||!finitePoint(position))throw Error('Invalid road node');
  nodes.set(id,{id,...copy(position)});adjacency.set(id,new Set());return id;
 }
 function addEdge(from,to,options={}){
  const a=nodes.get(from),b=nodes.get(to),id=options.id??allocate('e');
  if(!a||!b||from===to||!validId(id)||edges.has(id)||distance(a,b)<EPS)throw Error('Invalid road endpoints');
  const controls=options.controls??[mix(a,b,1/3),mix(a,b,2/3)];
  const width=options.width??.54,kind=options.kind??'citystreet',forward=options.forward??true,backward=options.backward??true;
  if(!Array.isArray(controls)||controls.length!==2||!controls.every(finitePoint)||!Number.isFinite(width)||width<=0||!validId(kind)||typeof forward!=='boolean'||typeof backward!=='boolean'||!forward&&!backward)throw Error('Invalid road edge');
  const e={id,from,to,controls:controls.map(copy),width,kind,forward,backward};
  edges.set(id,e);adjacency.get(from).add(id);adjacency.get(to).add(id);return id;
 }
 function edgePoints(id){const e=edges.get(id);if(!e)throw Error('Unknown road edge');return [nodes.get(e.from),...e.controls,nodes.get(e.to)].map(copy);}
 function removeEdge(id){const e=edges.get(id);if(!e)return false;adjacency.get(e.from).delete(id);adjacency.get(e.to).delete(id);edges.delete(id);return true;}
 function splitEdge(id,t){
  parameter(t);const e=edges.get(id);if(!e)throw Error('Unknown road edge');
  if(t<=EPS)return {node:e.from,edges:[id]};
  if(t>=1-EPS)return {node:e.to,edges:[id]};
  const {left,right}=splitCubic(edgePoints(id),t);
  if(distance(left[0],left[3])<EPS||distance(right[0],right[3])<EPS)throw Error('Degenerate split');
  const node=addNode(left[3]),{width,kind,forward,backward}=e,props={width,kind,forward,backward};
  const a=addEdge(e.from,node,{...props,controls:left.slice(1,3)}),b=addEdge(node,e.to,{...props,controls:right.slice(1,3)});removeEdge(id);
  return {node,edges:[a,b]};
 }
 function neighbors(id){
  if(!nodes.has(id))return [];
  const out=[];for(const k of adjacency.get(id)){const e=edges.get(k);
   if(e.from===id&&e.forward)out.push({node:e.to,edge:k});
   if(e.to===id&&e.backward)out.push({node:e.from,edge:k});
  }return out;
 }
 // Coarse-to-fine nearest search in 3D. This is a numerical approximation,
 // not a guaranteed global optimum for arbitrary self-intersecting cubics.
 function nearest(position,{maxDistance=Infinity,maxHeightDifference=Infinity}={}){
  if(!finitePoint(position)||!(maxDistance>=0)||!(maxHeightDifference>=0))throw Error('Invalid snap query');
  let best=null;
  for(const e of edges.values()){
   const points=edgePoints(e.id),score=t=>{const p=cubicRoadPoint(points,t);return Math.abs(p.z-position.z)<=maxHeightDifference?distance(p,position):Infinity;};
   const samples=64;let localT=0,local=Infinity;
   for(let i=0;i<=samples;i++){const t=i/samples,d=score(t);if(d<local){local=d;localT=t;}}
   if(!Number.isFinite(local))continue;
   let lo=Math.max(0,localT-1/samples),hi=Math.min(1,localT+1/samples);
   for(let i=0;i<24;i++){const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3,da=score(a),db=score(b);if(da<local){local=da;localT=a;}if(db<local){local=db;localT=b;}if(da<=db)hi=b;else lo=a;}
   if(local<=maxDistance&&(!best||local<best.distance))best={edge:e.id,t:localT,point:cubicRoadPoint(points,localT),distance:local};
  }
  return best;
 }
 function serialize(){return {version:1,nodes:[...nodes.values()].map(n=>({...n})),edges:[...edges.values()].map(e=>({...e,controls:e.controls.map(copy)}))};}
 if(snapshot!==null){
  if(snapshot?.version!==1||!Array.isArray(snapshot.nodes)||!Array.isArray(snapshot.edges))throw Error('Invalid road graph snapshot');
  for(const n of snapshot.nodes)addNode(n,n.id);for(const e of snapshot.edges)addEdge(e.from,e.to,e);
 }
 return {addNode,addEdge,removeEdge,splitEdge,neighbors,edgePoints,nearest,serialize};
}
// Read-only migration study: one graph node per existing road parcel and one
// edge per connected pair. Deck elevation is scaled so +3 legacy units = 1
// graph vertical unit. Missing crossing geometry and lane-level controls are
// NOT invented. Directed connectivity is preserved at the node level.
export function graphFromLegacy(state,N=state.size||Math.sqrt(state.tiles.length)){
 const graph=createRoadGraph(),rings=detectRoundabouts(state,N),directed=new Map();
 for(let k=0;k<state.tiles.length;k++)if(state.tiles[k].kind==='road'){
  graph.addNode({...roadPoint(state,k,N),z:roadDeck(state.tiles[k])/3},'tile:'+k);
  directed.set(k,new Set(drivingNeighbors(state,k,N,rings)));
 }
 for(const [k,allowed] of directed)for(const j of roadNeighbors(state,k,N))if(j>k&&directed.has(j)){
  const forward=allowed.has(j),backward=directed.get(j).has(k);if(!forward&&!backward)continue;
  const kind=roadClass(state.tiles[k]),other=roadClass(state.tiles[j]),width=2*Math.max(roadHalfWidth[kind]??.27,roadHalfWidth[other]??.27);
  graph.addEdge('tile:'+k,'tile:'+j,{id:'legacy:'+k+'-'+j,kind,width,forward,backward});
 }
 return graph;
}
