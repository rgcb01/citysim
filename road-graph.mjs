import {createWorldSurface} from './world-space.mjs';
import {nativeSurfaceRoadbed,validBedPlane,SURFACE_MAX_GRADE,SURFACE_MAX_EARTHWORK} from './road-surface-bed.mjs';
import {nativeLaneNetwork} from './road-native-lanes.mjs';
import {nativeSection,validNativeSection,validNativeDirection,nativeOneWay,nativeDirectionAllowed} from './road-cross-section.mjs';
import {tunnelVolume,tunnelAccessCut} from './road-tunnel-geometry.mjs';
import {validRoadPiers} from './bridge-support-geometry.mjs';
import {makeMotionCurve,makeMotionChain} from './road-motion.mjs';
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
// Native curves are quadratic alignments stored as exact cubic controls.
/** Why a horizontal alignment is rejected, in player terms (null if valid). */
export function nativeAlignmentProblem(a,b,control=null){
 if(!finitePoint(a)||!finitePoint(b))return 'Invalid road endpoints';
 const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
 if(L<.25)return 'Road too short: endpoints must be at least 0.25 apart';
 if(L>12)return 'Road segment longer than 12: draw it in two parts';
 const c=control??mix(a,b,.5);
 const along=((c.x-a.x)*dx+(c.y-a.y)*dy)/(L*L),across=Math.abs((c.x-a.x)*dy-(c.y-a.y)*dx)/L;
 if(along<.15||along>.85)return 'Curve control too close to one end: move it toward the middle';
 if(across>L*.65)return 'Curve too sharp: bring the control closer to the line';
 if(makeMotionCurve([copy(a),mix(a,c,2/3),mix(b,c,2/3),copy(b)]).length>12+EPS)return 'Curve longer than 12: split it or flatten it';
 const minSpeed=2*L*Math.min(along,1-along),accel=4*L*across;
 if(accel>0&&minSpeed**3/accel<.65)return 'Curve radius too tight for vehicles';
 return null;
}
export function nativeAlignment(a,b,control=null){
 if(!finitePoint(a)||!finitePoint(b))return null;
 const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
 if(L<.25||L>12||Math.abs(a.z-b.z)>EPS)return null;
 const c=control??mix(a,b,.5);
 if(!finitePoint(c)||Math.abs(c.z-a.z)>EPS)return null;
 const along=((c.x-a.x)*dx+(c.y-a.y)*dy)/(L*L),across=Math.abs((c.x-a.x)*dy-(c.y-a.y)*dx)/L;
 if(along<.15||along>.85||across>L*.65)return null;
 const points=[copy(a),mix(a,c,2/3),mix(b,c,2/3),copy(b)];
 if(makeMotionCurve(points).length>12+EPS)return null;
 // Conservative curvature bound for a quadratic with monotonic forward motion.
 const minSpeed=2*L*Math.min(along,1-along),accel=4*L*across;
 if(accel>0&&minSpeed**3/accel<.65)return null;
 return points;
}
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
 function removeNode(id){if(!nodes.has(id)||adjacency.get(id).size)return false;nodes.delete(id);adjacency.delete(id);return true;}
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
   if(options.edgeFilter&&!options.edgeFilter(id))continue;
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
 return {addNode,addEdge,removeEdge,removeNode,splitEdge,neighbors,edgePoints,nearbyEdges,nearest,serialize};
}
// Graph-first alignment for a free curve. Its continuous geometry is created
// before parcel reservations. Parcel groups are a compatibility projection.
export function planFreeAlignment(a,b,control,size){
 const points=[copy(a),mix(a,control,2/3),mix(b,control,2/3),copy(b)];
 if(![a,b,control].every(finitePoint)||!Number.isInteger(size)||size<1)throw Error('Invalid alignment');
 const graph=createRoadGraph(),from=graph.addNode(a),to=graph.addNode(b),edge=graph.addEdge(from,to,{controls:points.slice(1,3)});
 const curve=graph.edgePoints(edge),steps=Math.max(1,Math.ceil(12*(distance(a,control)+distance(control,b)))),groups=[];
 for(let i=0;i<=steps;i++){
  const t=i/steps,p=cubicRoadPoint(curve,t),x=Math.max(0,Math.min(size-1,Math.floor(p.x))),y=Math.max(0,Math.min(size-1,Math.floor(p.y))),g=groups.at(-1);
  if(g&&g.x===x&&g.y===y)g.last=t;else groups.push({x,y,first:t,last:t});
 }
 const samples=groups.map((g,i)=>{
  const t=i===0?g.first:i===groups.length-1?g.last:(g.first+g.last)/2,p=cubicRoadPoint(curve,t);
  return {x:g.x,y:g.y,t,anchor:[Math.max(-.5,Math.min(3.5,(p.x-g.x)*4-.5)),Math.max(-.5,Math.min(3.5,(p.y-g.y)*4-.5))]};
 });
 const pieces=samples.slice(1).map((v,i)=>{
  const a=samples[i],k=a.y*size+a.x,j=v.y*size+v.x,p=subcurve(curve,a.t,v.t);
  return {a:k,b:j,points:p};
 });
 return {cells:samples.map(({x,y,anchor})=>({x,y,anchor})),pieces};
}
const geometryKey=(a,b)=>Math.min(a,b)+':'+Math.max(a,b);
const equalPoint=(a,b)=>finitePoint(a)&&finitePoint(b)&&distance(a,b)<1e-6;
// A persisted curve is usable only if the live compatibility endpoints
// and physical topology still match it. Imported malformed data is ignored.
export function storedRoadGeometry(state,a,b,N=state.size||Math.sqrt(state.tiles.length)){
 const record=state.roadGeometry?.[geometryKey(a,b)];
 if(!Array.isArray(record)||record.length!==4||!record.every(finitePoint)||a===b||state.tiles[a]?.kind!=='road'||state.tiles[b]?.kind!=='road'||roadClass(state.tiles[a])==='highway'||roadClass(state.tiles[b])==='highway')return null;
 const points=a<b?record:record.slice().reverse();
 const p={...roadPoint(state,a,N),z:roadDeck(state.tiles[a])/3},q={...roadPoint(state,b,N),z:roadDeck(state.tiles[b])/3};
 if(!equalPoint(p,points[0])||!equalPoint(q,points[3])||Math.abs(p.z-q.z)>1e-6||points.some(v=>Math.abs(v.z-p.z)>1e-6||distance(v,p)>3||distance(v,q)>3)||!roadNeighbors(state,a,N).includes(b))return null;
 return points.map(copy);
}
export function commitRoadGeometry(state,pieces){
 if(!pieces?.length)return;
 const data=state.roadGeometry&&typeof state.roadGeometry==='object'&&!Array.isArray(state.roadGeometry)?state.roadGeometry:{};
 state.roadGeometry=data;
 for(const {a,b,points} of pieces){
  const key=geometryKey(a,b);data[key]=(a<b?points:points.slice().reverse()).map(copy);
  if(!storedRoadGeometry(state,a,b))delete data[key];
 }
 pruneRoadGeometry(state);
}
export function pruneRoadGeometry(state){
 if(state.roadGeometry===undefined)return;
 if(!state.roadGeometry||typeof state.roadGeometry!=='object'||Array.isArray(state.roadGeometry)){delete state.roadGeometry;return;}
 for(const key of Object.keys(state.roadGeometry)){
  const [a,b]=key.split(':').map(Number);
  if(!Number.isInteger(a)||!Number.isInteger(b)||key!==geometryKey(a,b)||!storedRoadGeometry(state,a,b))delete state.roadGeometry[key];
 }
 if(!Object.keys(state.roadGeometry).length)delete state.roadGeometry;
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
  const geometry=storedRoadGeometry(state,k,j,N);
  graph.addEdge('tile:'+k,'tile:'+j,{id:'legacy:'+k+'-'+j,kind,width,forward,backward,...(geometry?{controls:geometry.slice(1,3)}:{})});
 }
 return graph;
}

// Persistent graph identity is independent of the compatibility parcel key.
// The current importer still supplies physical connectivity; bindings are
// an explicit adapter, never encoded into the node or segment identity.
export function reconcileRoadTopology(state,legacy=graphFromLegacy(state)){
 const size=state.size||Math.sqrt(state.tiles.length),old=state.roadTopology;
 const prior=old?.version===1&&old.size===size&&Number.isSafeInteger(old.nextId)&&old.nextId>0&&old.nextId<Number.MAX_SAFE_INTEGER-1000000?old:null;
 let nextId=prior?.nextId??1;
 const graph=createRoadGraph(),anchors={},links={},splits={},parents=new Map(),segments=new Map(),used=new Set(),data=legacy.serialize();
 const valid=(value,prefix)=>typeof value==='string'&&new RegExp('^'+prefix+':[1-9][0-9]*$').test(value)&&Number.isSafeInteger(Number(value.slice(3)))&&Number(value.slice(3))<nextId;
 const priorNodes=new Set(Array.isArray(prior?.graph?.nodes)?prior.graph.nodes.map(n=>n?.id):[]);
 const priorEdges=new Map(Array.isArray(prior?.graph?.edges)?prior.graph.edges.filter(e=>e&&typeof e.id==='string').map(e=>[e.id,e]):[]);
 const allocate=(prefix,candidate)=>{
  if(valid(candidate,prefix)&&!used.has(candidate)){used.add(candidate);return candidate;}
  let id;do{id=prefix+':'+nextId++;}while(used.has(id));used.add(id);return id;
 };
 const nodeBinding=new Map(),tileBinding=new Map();
 for(const n of data.nodes){
  const k=Number(n.id.slice(5)),candidate=prior?.anchors?.[k],id=allocate('rn',priorNodes.has(candidate)?candidate:null);
  anchors[k]=id;nodeBinding.set(n.id,id);tileBinding.set(id,k);graph.addNode(n,id);
 }
 for(const e of data.edges){
  const a=Number(e.from.slice(5)),b=Number(e.to.slice(5)),key=geometryKey(a,b),from=nodeBinding.get(e.from),to=nodeBinding.get(e.to);
  const candidate=prior?.links?.[key],previous=prior?.splits?.[candidate]??priorEdges.get(candidate);
  const id=allocate('re',previous&&previous.from===from&&previous.to===to?candidate:null);
  links[key]=id;
  const points=legacy.edgePoints(e.id),cuts=[],chain=[from],chainEdges=[];
  const saved=previous&&id===candidate&&Array.isArray(previous.cuts)?previous.cuts.slice(0,32).filter(c=>c&&Number.isFinite(c.t)&&c.t>.001&&c.t<.999).sort((a,b)=>a.t-b.t):[];
  let start=0,node=from,segment=id;
  for(const c of saved){
   if(c.t-start<.001)continue;
   const p=cubicRoadPoint(points,c.t),nextNode=allocate('rn',priorNodes.has(c.node)?c.node:null),nextEdge=allocate('re',priorEdges.has(c.edge)?c.edge:null);
   graph.addNode(p,nextNode);
   graph.addEdge(node,nextNode,{...e,id:segment,controls:subcurve(points,start,c.t).slice(1,3)});
   segments.set(segment,{parent:id,lo:start,hi:c.t});chain.push(nextNode);chainEdges.push(segment);
   cuts.push({t:c.t,node:nextNode,edge:nextEdge});start=c.t;node=nextNode;segment=nextEdge;
  }
  graph.addEdge(node,to,{...e,id:segment,controls:subcurve(points,start,1).slice(1,3)});
  segments.set(segment,{parent:id,lo:start,hi:1});chain.push(to);chainEdges.push(segment);
  if(cuts.length)splits[id]={from,to,cuts};
  parents.set(id,{a,b,from,to,points,chain,chainEdges});
 }
 // Native connectors are independent edges between surviving graph nodes.
 // Their endpoints must remain at the saved positions after reconciliation.
 const nativeLinks=[],nodes=new Map(graph.serialize().nodes.map(n=>[n.id,n])),freeNodes=[];
 const bedNodes=new Set((Array.isArray(prior?.nativeLinks)?prior.nativeLinks:[]).filter(e=>e?.earthwork===true&&nativeSurfaceRoadbed(e)).flatMap(e=>[e.from,e.to]));
 const surface=state.worldTerrain?createWorldSurface(state,{includeRoadbeds:false}):null;
 const elevatedNodes=new Set((Array.isArray(prior?.nativeLinks)?prior.nativeLinks:[]).filter(e=>['elevated','ramp','tunnel','tunnel-access'].includes(e?.profile)).flatMap(e=>[e.from,e.to]));
 for(const n of Array.isArray(prior?.freeNodes)?prior.freeNodes.slice(0,4096):[]){
  if(!finitePoint(n)||!valid(n.id,'rn')||used.has(n.id)||n.x<0||n.y<0||n.x>=size||n.y>=size)continue;
  const t=state.tiles[Math.floor(n.y)*size+Math.floor(n.x)];
  const ground=surface?.sample(n.x,n.y),groundValid=ground&&!ground.submerged&&Math.abs(n.z-ground.z)<=(bedNodes.has(n.id)?SURFACE_MAX_EARTHWORK+1e-7:1e-7);
  if(!t||(!elevatedNodes.has(n.id)&&(t.terrain==='water'||!groundValid&&(t.elevation||0)/3!==n.z))||Math.abs(n.z)>32)continue;
  graph.addNode(n,n.id);used.add(n.id);const p={id:n.id,...copy(n)};freeNodes.push(p);nodes.set(n.id,p);
 }
 for(const e of Array.isArray(prior?.nativeLinks)?prior.nativeLinks.slice(0,2048):[]){
  if(!e||!valid(e.id,'re')||used.has(e.id)||e.kind!=='citystreet'||!Array.isArray(e.points)||e.points.length!==4||!e.points.every(finitePoint))continue;
  const a=nodes.get(e.from),b=nodes.get(e.to);
  if(!a||!b||!equalPoint(a,e.points[0])||!equalPoint(b,e.points[3])||Math.hypot(a.x-b.x,a.y-b.y)<.25||Math.hypot(a.x-b.x,a.y-b.y)>12||nativeLinks.some(v=>v.from===e.from&&v.to===e.to||v.from===e.to&&v.to===e.from))continue;
  const c={x:(3*e.points[1].x-a.x)/2,y:(3*e.points[1].y-a.y)/2,z:a.z};
  const elevated=['elevated','ramp','tunnel','tunnel-access'].includes(e.profile);
  if(e.profile==='tunnel'&&!tunnelVolume(e.points))continue;
  if(e.profile==='tunnel-access'&&!tunnelAccessCut(e,nativeLinks.find(v=>v.id===e.tunnelId)))continue;
  let validated=nativeAlignment(a,b,c);
  if(e.earthwork===true&&!nativeSurfaceRoadbed(e))continue;
  if(elevated||e.earthwork===true){
   const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),grade=(b.z-a.z)/L;
   const horizontal=nativeAlignment({...a,z:0},{...b,z:0},{...c,z:0});
   if(Math.abs(grade)>(e.earthwork&&e.section!=='highway'?SURFACE_MAX_GRADE:.12)+EPS||!horizontal)continue;
   const plane=e.earthwork===true&&validBedPlane(e.bedPlane)?e.bedPlane:null;
   validated=e.earthwork===true&&nativeSurfaceRoadbed(e)?.variable?horizontal.map((p,i)=>({...p,z:e.points[i].z})):plane?horizontal.map(p=>({...p,z:a.z+plane.gradeX*(p.x-a.x)+plane.gradeY*(p.y-a.y)})):horizontal.map(p=>({...p,z:a.z+grade*((p.x-a.x)*dx+(p.y-a.y)*dy)/L}));
  }
  if(!validated||validated.some((p,i)=>!equalPoint(p,e.points[i])))continue;
  if(e.section==='highway'&&!nativeOneWay(e)||!validNativeDirection(e.direction)||nativeOneWay(e)&&(e.profile==='tunnel'||e.profile==='tunnel-access'||nativeSection(e).median>0)||!validNativeSection(e.section)||(e.profile==='tunnel'||e.profile==='tunnel-access')&&e.section!==undefined&&e.section!=='street')continue;
  const points=e.points.map(copy);
  if(e.piers!==undefined&&(e.profile!=='elevated'||!validRoadPiers(points,e.piers)))continue;
  graph.addEdge(e.from,e.to,{id:e.id,kind:'citystreet',width:2*nativeSection(e).halfWidth,backward:!nativeOneWay(e),controls:points.slice(1,3)});
  used.add(e.id);nativeLinks.push({id:e.id,from:e.from,to:e.to,kind:'citystreet',points,...(nativeOneWay(e)?{direction:'forward'}:{}),...(e.section&&e.section!=='street'?{section:e.section}:{}),...(e.section==='highway'&&e.lanes===2?{lanes:2}:{}),...(elevated?{profile:e.profile}:{}),...(e.earthwork===true?{earthwork:true}:{}),...(e.earthwork===true&&validBedPlane(e.bedPlane)?{bedPlane:{gradeX:e.bedPlane.gradeX,gradeY:e.bedPlane.gradeY}}:{}),...(e.profile==='tunnel-access'?{tunnelId:e.tunnelId,...(e.sealed===true?{sealed:true}:{})}:{}),...(e.piers?{piers:e.piers.map(p=>({t:p.t,zMin:p.zMin}))}:{})});
 }
 const attached=new Set(nativeLinks.flatMap(e=>[e.from,e.to])),retainedFreeNodes=freeNodes.filter(n=>attached.has(n.id));
 for(const n of freeNodes)if(!attached.has(n.id))graph.removeNode(n.id);
 state.roadTopology={version:1,size,nextId,anchors,links,graph:graph.serialize(),...(Object.keys(splits).length?{splits}:{}),...(nativeLinks.length?{nativeLinks}:{}),...(retainedFreeNodes.length?{freeNodes:retainedFreeNodes}:{})};
 return {graph,tileBinding,anchors,links,parents,segments,nativeLinks};
}
// Node-ID route primitive also supports multiple independent nodes within
// one parcel; callers need no knowledge of tile indexes.
export function graphNodeRoute(graph,from,to){
 const nodes=new Set(graph.serialize().nodes.map(n=>n.id));if(!nodes.has(from)||!nodes.has(to))return null;
 const prev=new Map([[from,null]]),queue=[from];
 for(let i=0;i<queue.length;i++){
  const k=queue[i];if(k===to){const path=[];for(let j=k;j!==null;j=prev.get(j))path.push(j);return path.reverse();}
  for(const v of graph.neighbors(k))if(!prev.has(v.node)){prev.set(v.node,k);queue.push(v.node);}
 }
 return null;
}

// Physical access is distinct from legal driving direction: utilities and
// connectivity follow a corridor even when its traffic is one-way.
// Derived compatibility ports at native free endpoints. A port occupies
// no building tile and does not mutate the saved parcel map.
export function deriveNativePorts(state,{graph,tileBinding,nativeLinks}){
 const ports=new Map(),binding=new Map(),cuts=new Map(),N=state.size||Math.sqrt(state.tiles.length),attached=new Set(nativeLinks.filter(e=>e.profile!=='elevated'&&e.profile!=='tunnel').flatMap(e=>[e.from,e.to]));
 for(const n of graph.serialize().nodes){
  if(tileBinding.has(n.id)||!attached.has(n.id))continue;
  // Split nodes retain their parent approaches; only truly free nodes
  // acquire a compatibility port (never alias a legacy road parcel).
  if(!state.roadTopology?.freeNodes?.some(p=>p.id===n.id))continue;
  const k=Math.floor(n.y)*N+Math.floor(n.x),t=state.tiles[k];
  if(!t||t.kind||t.zone||t.urbanOwner!==undefined||t.terrain==='water'||(t.elevation||0)/3!==n.z||ports.has(k))continue;
  ports.set(k,{id:n.id,x:n.x,y:n.y,z:n.z});binding.set(n.id,k);
 }
 // Generate one derived access point per traversed empty parcel. The
 // midpoint of the exact in-cell parameter interval avoids aliasing
 // across parcel boundaries; it does not create a saved junction.
 for(const e of nativeLinks){
  if(e.profile==='elevated'||e.profile==='ramp'||e.profile==='tunnel'||e.profile==='tunnel-access')continue;
  const a=e.points[0],b=e.points[3],c={x:(3*e.points[1].x-a.x)/2,y:(3*e.points[1].y-a.y)/2},intervals=[0,1];
  for(const axis of ['x','y']){
   const A=a[axis]-2*c[axis]+b[axis],B=2*(c[axis]-a[axis]);
   for(let i=Math.floor(Math.min(a[axis],b[axis],c[axis]))+1;i<=Math.floor(Math.max(a[axis],b[axis],c[axis]));i++){
    const C=a[axis]-i,disc=B*B-4*A*C,roots=Math.abs(A)<EPS?(Math.abs(B)<EPS?[]:[-C/B]):disc<0?[]:[(-B-Math.sqrt(disc))/(2*A),(-B+Math.sqrt(disc))/(2*A)];
    for(const t of roots)if(t>EPS&&t<1-EPS)intervals.push(t);
   }
  }
  intervals.sort((a,b)=>a-b);const list=[];
  for(let i=1;i<intervals.length;i++){
   const lo=intervals[i-1],hi=intervals[i];if(hi-lo<EPS)continue;
   const t=(lo+hi)/2,p=cubicRoadPoint(e.points,t),k=Math.floor(p.y)*N+Math.floor(p.x),tile=state.tiles[k];
   if(!tile||tile.kind||tile.zone||tile.urbanOwner!==undefined||tile.terrain==='water'||(tile.elevation||0)/3!==p.z||ports.has(k))continue;
   // Leave endpoint parcels to actual endpoint bindings (including
   // legacy split nodes) and do not alias unrelated roads.
   if([a,b].some(v=>Math.floor(v.y)*N+Math.floor(v.x)===k))continue;
   const id='access:'+e.id+':'+k;
   ports.set(k,{id,...p,edge:e.id,t});binding.set(id,k);list.push({node:id,t});
  }
  if(list.length)cuts.set(e.id,list);
 }
 return {ports,binding,cuts};
}
// Keep the original through edge as well as its access subdivisions.
// The direct edge preserves existing route geometry and avoids unnecessary
// stops; the subdivided chain makes every access point routable.
// With local=true a cut link is only traversed through its access points:
// searches then stop at the first boundary in each direction and longer
// trips chain those local hops (same shortest distances, linear size
// instead of all boundary pairs).
function nativeAccessEdges(nativeLinks,cuts=new Map(),local=false){
 const edges=[];
 for(const e of nativeLinks){
  const list=cuts.get(e.id);
  if(!local||!list?.length)edges.push(e);
  if(!list?.length)continue;
  const stops=[{node:e.from,t:0},...list,{node:e.to,t:1}];
  for(let i=1;i<stops.length;i++){
   const a=stops[i-1],b=stops[i];
   edges.push({...e,from:a.node,to:b.node,points:subcurve(e.points,a.t,b.t),accessLo:a.t,accessHi:b.t});
  }
 }
 return edges;
}
export function projectNativePhysicalRoads({graph,parents,tileBinding,nativeLinks,portBinding=new Map(),cuts=new Map()}){
 const projection=new Map();if(!nativeLinks.length)return projection;
 const adj=new Map(),attached=new Set(nativeLinks.flatMap(e=>[e.from,e.to]));
 function connect(a,b,length){
  if(!adj.has(a))adj.set(a,[]);
  if(!adj.has(b))adj.set(b,[]);
  adj.get(a).push({node:b,length});adj.get(b).push({node:a,length});
 }
 for(const e of nativeAccessEdges(nativeLinks,cuts,true))connect(e.from,e.to,makeMotionCurve(e.points).length);
 // Only include partial parent chains that actually meet a native street.
 for(const p of parents.values())if(p.chain.slice(1,-1).some(n=>attached.has(n)))
  for(let i=0;i<p.chainEdges.length;i++)connect(p.chain[i],p.chain[i+1],makeMotionCurve(graph.edgePoints(p.chainEdges[i])).length);
 const boundaryKeys=new Map([...tileBinding,...portBinding]),boundaries=[...adj.keys()].filter(n=>boundaryKeys.has(n));
 for(const start of boundaries){
  const distances=new Map([[start,0]]),queue=[start],result=new Map();
  // Small positive-weight graph; relax until no distance can improve.
  const pending=new Set(queue);
  for(let i=0;i<queue.length;i++){
   const n=queue[i];pending.delete(n);const d=distances.get(n);
   if(n!==start&&boundaryKeys.has(n)){result.set(boundaryKeys.get(n),d);continue;}
   for(const e of adj.get(n)||[]){
    const next=d+e.length;if(next>=(distances.get(e.node)??Infinity)-1e-9)continue;
    distances.set(e.node,next);if(!pending.has(e.node)){queue.push(e.node);pending.add(e.node);}
   }
  }
  if(result.size)projection.set(boundaryKeys.get(start),result);
 }
 return projection;
}
export function nativePhysicalRoads(state){
 if(!state.roadTopology?.nativeLinks?.length)return new Map();
 // A preview may contain changed tiles and no runtime entry. Reconcile a
 // shallow state copy rather than changing the preview or the actual save.
 const runtime=roadRuntime(state);if(runtime)return runtime.physicalRoads;
 const shadow={...state},topology=reconcileRoadTopology(shadow),{binding:portBinding,cuts}=deriveNativePorts(shadow,topology);
 return projectNativePhysicalRoads({...topology,portBinding,cuts});
}

// The persistent identities and current graph are shared by the real game
// and lab. Physical construction still reconciles from compatibility tiles.
export function syncCityRoadGraph(state,{enable=false,rebuild=false}={}){
 if(rebuild||!roadRuntime(state))pruneRoadGeometry(state);
 if(enable||state.roadTopology?.nativeLinks?.length)enableGraphRouting(state);
 if(!graphRoutingEnabled(state)){
  if(state.roadTopology!==undefined)reconcileRoadTopology(state);
  return null;
 }
 if(!rebuild&&roadRuntime(state))return roadRuntime(state).graph;
 const {graph:g,tileBinding,anchors,links,parents,segments,nativeLinks}=reconcileRoadTopology(state),N=state.size||Math.sqrt(state.tiles.length),directed=new Map();
 const {ports,binding:portBinding,cuts}=deriveNativePorts(state,{graph:g,tileBinding,nativeLinks});
 const allowed=new Map([...Object.keys(anchors).map(Number),...ports.keys()].map(k=>[k,new Set()]));
 const curves=new Map(),rings=detectRoundabouts(state,N);
 // A compatibility trip traverses the complete directed chain, even when
 // there are extra graph nodes inside a parcel. No new turn is invented.
 for(const p of parents.values()){
  const {a,b,chain,chainEdges,points}=p;
  const traverses=(reverse=false)=>chainEdges.every((id,i)=>g.neighbors(chain[reverse?i+1:i]).some(v=>v.edge===id&&v.node===chain[reverse?i:i+1]));
  const forward=traverses(),backward=traverses(true);
  if(forward)allowed.get(a).add(b);if(backward)allowed.get(b).add(a);
  if(rings.has(a)||rings.has(b)||!storedRoadGeometry(state,a,b,N))continue;
  if(forward)curves.set(a+':'+b,makeMotionCurve(points));if(backward)curves.set(b+':'+a,makeMotionCurve(points.slice().reverse()));
 }
 for(const [k,neighbors] of allowed)directed.set(k,roadNeighbors(state,k,N).filter(j=>neighbors.has(j)));
 // Compress native connectors plus the directed partial parent approaches
 // into anchor-to-anchor transitions for the existing commuter simulator.
 // All constituent segments are real edges of this same graph.
 const nativeTransitions=new Map(),incident=new Map();
 for(const p of parents.values())for(let i=1;i<p.chain.length-1;i++)incident.set(p.chain[i],{p,i});
 function approach(node,inbound){
  if(tileBinding.has(node))return [{k:tileBinding.get(node),parts:[]}];
  if(portBinding.has(node))return [{k:portBinding.get(node),parts:[]}];
  const hit=incident.get(node);if(!hit)return [];
  const {p,i}=hit,out=[];
  for(const end of [0,p.chain.length-1]){
   const start=inbound?end:i,finish=inbound?i:end,step=start<finish?1:-1,parts=[];let legal=true;
   for(let j=start;j!==finish;j+=step){
    const id=p.chainEdges[Math.min(j,j+step)];
    if(!g.neighbors(p.chain[j]).some(v=>v.edge===id&&v.node===p.chain[j+step])){legal=false;break;}
    const pts=g.edgePoints(id);parts.push(makeMotionCurve(step>0?pts:pts.slice().reverse()));
   }
   if(legal)out.push({k:tileBinding.get(p.chain[end]),parts});
  }
  return out;
 }
 const ordinary=k=>Number.isInteger(k)&&!rings.has(k)&&roadClass(state.tiles[k])!=='highway';
 // Native-only adjacency, including arbitrary free nodes. Search from
 // each boundary where the compatibility simulator can enter the graph.
 // Boundaries that are parcel anchors can be visited by the outer pathfinder
 // instead of expanding redundant shortcuts through those anchors.
 const adjacency=new Map();
 for(const link of nativeAccessEdges(nativeLinks,cuts,true))for(const reverse of [false,true]){
  const from=reverse?link.to:link.from,to=reverse?link.from:link.to;
  // Access subdivisions inherit the owning alignment's legal direction.
  if(!nativeDirectionAllowed(link,reverse))continue;
   const motion=makeMotionCurve(reverse?link.points.slice().reverse():link.points);
  if(!adjacency.has(from))adjacency.set(from,[]);
  adjacency.get(from).push({to,id:link.id,motion,profile:link.profile,reverse,t0:reverse?(link.accessHi??1):(link.accessLo??0),t1:reverse?(link.accessLo??0):(link.accessHi??1)});
   if(!adjacency.has(to))adjacency.set(to,[]);
 }
 const departures=new Map(),arrivals=new Map();
 for(const node of adjacency.keys()){
  const enter=approach(node,true).filter(v=>ordinary(v.k)),exit=approach(node,false).filter(v=>ordinary(v.k));
  if(enter.length)departures.set(node,enter);if(exit.length)arrivals.set(node,exit);
 }
 for(const [source,entries] of departures){
  const best=new Map([[source,0]]),previous=new Map(),heap=[];
  const less=(a,b)=>a.d<b.d||a.d===b.d&&a.node<b.node;
  function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(!less(v,heap[p]))break;heap[i]=heap[p];i=p;}heap[i]=v;}
  function pop(){const root=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],v))break;heap[i]=heap[j];i=j;}heap[i]=v;}return root;}
  push({node:source,d:0});
  while(heap.length){
   const {node,d}=pop();if(d!==best.get(node))continue;
   if(node!==source&&arrivals.has(node)){
    const middle=[];for(let k=node;k!==source;){const v=previous.get(k);middle.push(v.edge);k=v.from;}middle.reverse();
    for(const a of entries)for(const b of arrivals.get(node)){
     if(a.k===b.k||allowed.get(a.k).has(b.k))continue;
     const key=a.k+':'+b.k,length=a.parts.reduce((n,p)=>n+p.length,0)+d+b.parts.reduce((n,p)=>n+p.length,0),minutes=length*10,old=nativeTransitions.get(key);
     if(old&&old.minutes<=minutes)continue;
     const motion=makeMotionChain([...a.parts,...middle.map(e=>e.motion),...b.parts]);
     nativeTransitions.set(key,{motion,minutes,id:middle[0].id,edgeIds:middle.map(e=>e.id),...(!a.parts.length&&!b.parts.length?{lanePieces:middle.map(e=>({edge:e.id,reverse:e.reverse,t0:e.t0,t1:e.t1,length:e.motion.length}))}:{})});
    }
   }
   if(node!==source&&arrivals.has(node)&&(tileBinding.has(node)||portBinding.has(node)))continue;
   for(const edge of adjacency.get(node)||[]){
    const next=d+edge.motion.length;if(next>=(best.get(edge.to)??Infinity)-1e-9)continue;
    best.set(edge.to,next);previous.set(edge.to,{from:node,edge});push({node:edge.to,d:next});
   }
  }
 }
 for(const [key,v] of nativeTransitions){const [a,b]=key.split(':').map(Number);directed.get(a).push(b);curves.set(key,v.motion);}
 const physicalRoads=projectNativePhysicalRoads({graph:g,parents,tileBinding,nativeLinks,portBinding,cuts});
 setRoadRuntime(state,{graph:g,directed,curves,tileBinding,anchors,links,parents,segments,nativeLinks,nativeTransitions,physicalRoads,ports,laneNetwork:nativeLaneNetwork(nativeLinks)});return g;
}
export function beginRoadMutation(state){if(graphRoutingEnabled(state))invalidateGraphRouting(state);}

// A real city edit, shared by normal play and lab. Splitting does not alter
// the physical alignment, cost, road type, or permitted travel directions.
export function splitCityRoad(state,edgeId,t){
 if(!Number.isFinite(t)||t<=.02||t>=.98)return {error:'Choose a point inside the road segment'};
 syncCityRoadGraph(state,{enable:true});
 const runtime=roadRuntime(state),segment=runtime.segments.get(edgeId),parent=segment&&runtime.parents.get(segment.parent);
 if(!parent)return {error:'Road segment no longer exists'};
 const {a,b,from,to}=parent,N=state.size||Math.sqrt(state.tiles.length),rings=detectRoundabouts(state,N);
 if(rings.has(a)||rings.has(b)||roadClass(state.tiles[a])==='highway'||roadClass(state.tiles[b])==='highway'||Math.abs(parent.points[0].z-parent.points[3].z)>1e-8)return {error:'Split currently supports level ordinary road segments'};
 const at=segment.lo+(segment.hi-segment.lo)*t,old=state.roadTopology.splits?.[segment.parent],cuts=old?.cuts??[];
 if(cuts.length>=32||[0,1,...cuts.map(c=>c.t)].some(v=>Math.abs(v-at)<.001))return {error:'Node spacing or split limit reached'};
 state.roadTopology={...state.roadTopology,splits:{...state.roadTopology.splits,[segment.parent]:{from,to,cuts:[...cuts,{t:at}]}}};
 syncCityRoadGraph(state,{rebuild:true});
 const result=state.roadTopology.splits[segment.parent].cuts.find(c=>Math.abs(c.t-at)<1e-9);
 return {error:null,node:result.node,point:cubicRoadPoint(parent.points,at)};
}

export function nativeAccessPorts(state){
 if(!state.roadTopology?.nativeLinks?.length)return new Map();
 const runtime=roadRuntime(state);if(runtime)return runtime.ports;
 const shadow={...state};return deriveNativePorts(shadow,reconcileRoadTopology(shadow)).ports;
}
