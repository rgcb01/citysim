import {enableGraphRouting,graphRoutingEnabled,roadRuntime,setRoadRuntime,invalidateGraphRouting} from './road-runtime.mjs';
// F3 experimental continuous 3D road topology. The legacy engine is not
// mutated by this module: geometry and connectivity are independent of tiles.
import {roadPoint,roadDeck,roadClass,roadNeighbors,detectRoundabouts,legacyDrivingNeighbors} from './traffic.mjs';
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
const bounds=points=>{
 const box={};for(const axis of ['x','y','z']){box[axis+'Min']=Math.min(...points.map(p=>p[axis]));box[axis+'Max']=Math.max(...points.map(p=>p[axis]));}return box;
};
const axisGap=(v,lo,hi)=>Math.max(lo-v,0,v-hi);
const boxDistance=(p,b)=>Math.hypot(axisGap(p.x,b.xMin,b.xMax),axisGap(p.y,b.yMin,b.yMax),axisGap(p.z,b.zMin,b.zMax));
const CHUNK=8,MAX_CHUNKS=4096;
function chunkKeys(box){
 const x0=Math.floor(box.xMin/CHUNK),x1=Math.floor(box.xMax/CHUNK),y0=Math.floor(box.yMin/CHUNK),y1=Math.floor(box.yMax/CHUNK);
 if(![x0,x1,y0,y1].every(Number.isSafeInteger)||(x1-x0+1)*(y1-y0+1)>MAX_CHUNKS)return null;
 const keys=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)keys.push(x+','+y);return keys;
}
// Determine feasible parameter intervals using monotonic pieces of the height
// polynomial. This also finds a height crossing narrower than a sample step.
function heightIntervals(points,z,limit){
 if(limit===Infinity)return [[0,1]];
 const [p,q,r,s]=points.map(v=>v.z),a=-p+3*q-3*r+s,b=3*p-6*q+3*r,c=3*(q-p);
 const cuts=[0,1],A=3*a,B=2*b,C=c;
 if(Math.abs(A)<1e-14){if(Math.abs(B)>1e-14){const t=-C/B;if(t>0&&t<1)cuts.push(t);}}
 else{const d=B*B-4*A*C;if(d>=0)for(const t of [(-B-Math.sqrt(d))/(2*A),(-B+Math.sqrt(d))/(2*A)])if(t>0&&t<1)cuts.push(t);}
 cuts.sort((a,b)=>a-b);
 const height=t=>((a*t+b)*t+c)*t+p,lo=z-limit,hi=z+limit,out=[];
 for(let i=1;i<cuts.length;i++){
  const u=cuts[i-1],v=cuts[i],zu=height(u),zv=height(v),low=Math.min(zu,zv),high=Math.max(zu,zv);
  if(high<lo-1e-12||low>hi+1e-12)continue;
  if(Math.abs(zv-zu)<1e-14){if(zu>=lo-1e-12&&zu<=hi+1e-12)out.push([u,v]);continue;}
  const root=value=>{let l=u,h=v;for(let n=0;n<54;n++){const m=(l+h)/2;if((height(m)<value)===(zu<zv))l=m;else h=m;}return (l+h)/2;};
  const first=zu<zv?Math.max(lo,zu):Math.min(hi,zu),last=zu<zv?Math.min(hi,zv):Math.max(lo,zv);
  out.push([first===zu?u:root(first),last===zv?v:root(last)]);
 }return out;
}
function subcurve(points,lo,hi){
 if(hi<=lo)return Array.from({length:4},()=>cubicRoadPoint(points,lo));
 const left=hi===1?points:splitCubic(points,hi).left;
 return lo===0?left:splitCubic(left,lo/hi).right;
}
function nearestCubic(points,position,maxHeightDifference,maxDistance){
 let best=null,limit=maxDistance,visits=0;
 const consider=t=>{const p=cubicRoadPoint(points,t),d=distance(p,position);
  if(Math.abs(p.z-position.z)<=maxHeightDifference+1e-10&&d<=limit&&(!best||d<best.distance)){best={t,point:p,distance:d};limit=d;}
 };
 const stack=heightIntervals(points,position.z,maxHeightDifference).map(([lo,hi])=>({lo,hi,points:subcurve(points,lo,hi),depth:0}));
 while(stack.length&&visits++<16384){
  const item=stack.pop(),{lo,hi,depth}=item,lower=boxDistance(position,bounds(item.points));
  if(lower>limit||best&&lower>=limit-1e-7)continue;
  consider(lo);consider(hi);consider((lo+hi)/2);
  if(depth>=26||hi-lo<1e-9||best&&lower>=limit-1e-7)continue;
  const mid=(lo+hi)/2,{left,right}=splitCubic(item.points,.5);
  const a={lo,hi:mid,points:left,depth:depth+1},b={lo:mid,hi,points:right,depth:depth+1};
  if(boxDistance(position,bounds(left))<=boxDistance(position,bounds(right)))stack.push(b,a);else stack.push(a,b);
 }return best;
}
export function createRoadGraph(snapshot=null){
 const nodes=new Map(),edges=new Map(),adjacency=new Map(),chunks=new Map(),edgeBounds=new Map(),overflow=new Set();let serial=0;
 function indexEdge(id){const box=bounds(edgePoints(id)),keys=chunkKeys(box);edgeBounds.set(id,{box,keys});if(!keys){overflow.add(id);return;}for(const key of keys){if(!chunks.has(key))chunks.set(key,new Set());chunks.get(key).add(id);}}
 function unindexEdge(id){const entry=edgeBounds.get(id);for(const key of entry?.keys||[]){const set=chunks.get(key);set.delete(id);if(!set.size)chunks.delete(key);}overflow.delete(id);edgeBounds.delete(id);}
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
  edges.set(id,e);adjacency.get(from).add(id);adjacency.get(to).add(id);indexEdge(id);return id;
 }
 function edgePoints(id){const e=edges.get(id);if(!e)throw Error('Unknown road edge');return [nodes.get(e.from),...e.controls,nodes.get(e.to)].map(copy);}
 function removeEdge(id){const e=edges.get(id);if(!e)return false;adjacency.get(e.from).delete(id);adjacency.get(e.to).delete(id);unindexEdge(id);edges.delete(id);return true;}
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
 // Conservative chunk candidates and 3D bounding boxes; no edge can be
 // omitted just because its control points lie outside the query circle.
 function nearbyEdges(position,{maxDistance=Infinity,maxHeightDifference=Infinity}={}){
  if(!finitePoint(position)||!(maxDistance>=0)||!(maxHeightDifference>=0))throw Error('Invalid snap query');
  const keys=Number.isFinite(maxDistance)?chunkKeys({xMin:position.x-maxDistance,xMax:position.x+maxDistance,yMin:position.y-maxDistance,yMax:position.y+maxDistance}):null;
  const ids=keys?new Set([...overflow,...keys.flatMap(key=>[...(chunks.get(key)||[])])]):new Set(edges.keys());
  return [...ids].filter(id=>{const {box}=edgeBounds.get(id);return axisGap(position.z,box.zMin,box.zMax)<=maxHeightDifference&&boxDistance(position,box)<=maxDistance;}).sort();
 }
 function nearest(position,options={}){
  const {maxDistance=Infinity,maxHeightDifference=Infinity}=options;let best=null;
  for(const id of nearbyEdges(position,options)){
   const limit=best?Math.min(maxDistance,best.distance):maxDistance;
   if(boxDistance(position,edgeBounds.get(id).box)>limit)continue;
   const hit=nearestCubic(edgePoints(id),position,maxHeightDifference,limit);
   if(hit&&(!best||hit.distance<best.distance))best={edge:id,...hit};
  }return best;
 }
 function serialize(){return {version:1,nodes:[...nodes.values()].map(n=>({...n})),edges:[...edges.values()].map(e=>({...e,controls:e.controls.map(copy)}))};}
 if(snapshot!==null){
  if(snapshot?.version!==1||!Array.isArray(snapshot.nodes)||!Array.isArray(snapshot.edges))throw Error('Invalid road graph snapshot');
  for(const n of snapshot.nodes)addNode(n,n.id);for(const e of snapshot.edges)addEdge(e.from,e.to,e);
 }
 return {addNode,addEdge,removeEdge,splitEdge,neighbors,edgePoints,nearbyEdges,nearest,serialize};
}
// Read-only migration study: one graph node per existing road parcel and one
// edge per connected pair. Deck elevation is scaled so +3 legacy units = 1
// graph vertical unit. Missing crossing geometry and lane-level controls are
// NOT invented. Directed connectivity is preserved at the node level.
export function graphFromLegacy(state,N=state.size||Math.sqrt(state.tiles.length)){
 const graph=createRoadGraph(),rings=detectRoundabouts(state,N),directed=new Map();
 for(let k=0;k<state.tiles.length;k++)if(state.tiles[k].kind==='road'){
  graph.addNode({...roadPoint(state,k,N),z:roadDeck(state.tiles[k])/3},'tile:'+k);
  directed.set(k,new Set(legacyDrivingNeighbors(state,k,N,rings)));
 }
 for(const [k,allowed] of directed)for(const j of roadNeighbors(state,k,N))if(j>k&&directed.has(j)){
  const forward=allowed.has(j),backward=directed.get(j).has(k);if(!forward&&!backward)continue;
  const kind=roadClass(state.tiles[k]),other=roadClass(state.tiles[j]),width=2*Math.max(roadHalfWidth[kind]??.27,roadHalfWidth[other]??.27);
  graph.addEdge('tile:'+k,'tile:'+j,{id:'legacy:'+k+'-'+j,kind,width,forward,backward});
 }
 return graph;
}

// Runtime graph is the source of permitted vehicle transitions for enabled
// cities. Geometry is still imported from the parcel construction engine.
export function syncCityRoadGraph(state,{enable=false,rebuild=false}={}){
 if(enable)enableGraphRouting(state);
 if(!graphRoutingEnabled(state))return null;
 if(!rebuild&&roadRuntime(state))return roadRuntime(state).graph;
 const g=graphFromLegacy(state),N=state.size||Math.sqrt(state.tiles.length),directed=new Map();
 for(const n of g.serialize().nodes){
  const k=Number(n.id.slice(5)),allowed=new Set(g.neighbors(n.id).map(v=>Number(v.node.slice(5))));
  // Preserve existing deterministic route tie order without permitting any
  // transitions not present in the new graph.
  directed.set(k,roadNeighbors(state,k,N).filter(j=>allowed.has(j)));
 }
 setRoadRuntime(state,{graph:g,directed});return g;
}
export function beginRoadMutation(state){if(graphRoutingEnabled(state))invalidateGraphRouting(state);}
