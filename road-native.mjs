import {makeMotionCurve} from './road-motion.mjs';
// Initial graph-native construction: a straight ordinary street between
// two existing persistent nodes. Shared by gameplay and the integrated lab.
import {createRoadGraph,syncCityRoadGraph,reconcileRoadTopology,nativeAlignment} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
import {roadConflicts,curveFootprintMask} from './road-clearance.mjs';
import {roadHalfWidth} from './road-geometry.mjs';
import {roadTypes} from './traffic.mjs';
import {cubicCrossings} from './road-intersections.mjs';
const WIDTH=roadHalfWidth.citystreet,RESERVE=WIDTH+.13;
export function nativeLinkMask(state,x,y){
 let mask=0;for(const e of state.roadTopology?.nativeLinks||[])mask|=curveFootprintMask(e.points,x,y,RESERVE);
 return mask;
}
function nearbyPathDistances(graph,data,starts){
 const adj=new Map();
 for(const e of data.edges){
  const p=graph.edgePoints(e.id),length=p.slice(1).reduce((n,v,i)=>n+Math.hypot(v.x-p[i].x,v.y-p[i].y,v.z-p[i].z),0);
  for(const [a,b] of [[e.from,e.to],[e.to,e.from]]){if(!adj.has(a))adj.set(a,[]);adj.get(a).push({b,length});}
 }
 return new Map(starts.map(start=>{
  const best=new Map([[start,0]]),queue=[start];
  for(let i=0;i<queue.length;i++){const a=queue[i],d=best.get(a);for(const {b,length} of adj.get(a)||[]){const next=d+length;if(next<=1.5&&next<(best.get(b)??Infinity)-1e-9){best.set(b,next);queue.push(b);}}}
  return [start,best];
 }));
}
export function planNativeConnection(state,from,to,options=null){
 const fail=error=>({error,cost:0});
 const N=state.size||Math.sqrt(state.tiles.length),shadow={...state},runtime=roadRuntime(state)||reconcileRoadTopology(shadow),g=runtime.graph,data=g.serialize(),nodes=new Map(data.nodes.map(n=>[n.id,n]));
 let nextId=(roadRuntime(state)?state:shadow).roadTopology.nextId;const freeNodes=[];
 function resolve(value){
  if(typeof value==='string')return nodes.get(value);
  if(!value||![value.x,value.y,value.z].every(Number.isFinite)||value.x<0||value.y<0||value.x>=N||value.y>=N)return null;
  const t=state.tiles[Math.floor(value.y)*N+Math.floor(value.x)];
  if(!t||t.terrain==='water'||(t.elevation||0)/3!==value.z)return null;
  // Coincident nodes should be selected explicitly instead of duplicating them.
  if([...nodes.values()].some(n=>Math.hypot(n.x-value.x,n.y-value.y,n.z-value.z)<.025))return null;
  const p={id:'rn:'+nextId++,x:value.x,y:value.y,z:value.z};nodes.set(p.id,p);freeNodes.push(p);return p;
 }
 const a=resolve(from),b=resolve(to);
 if(!a||!b||a.id===b.id)return fail('Choose distinct nodes or free points on level land');
 from=a.id;to=b.id;
 const points=nativeAlignment(a,b,options?.control??null);
 if(!points)return fail('Use a level road of 0.25–12 parcels with a gentle forward curve');
 const length=makeMotionCurve(points).length;
 if(data.edges.some(e=>e.from===from&&e.to===to||e.from===to&&e.to===from))return fail('Nodes are already connected');
 const candidate=createRoadGraph(data);for(const p of freeNodes)candidate.addNode(p,p.id);const id=candidate.addEdge(from,to,{kind:'citystreet',width:2*RESERVE-.16,controls:points.slice(1,3)});
 try{
  for(const edge of data.edges)for(const h of cubicCrossings(points,g.edgePoints(edge.id))){
   if(h.type==='separated')continue;
   const first=h.t<1e-6?from:h.t>1-1e-6?to:null,second=h.u<1e-6?edge.from:h.u>1-1e-6?edge.to:null;
   if(!first||first!==second)return fail('Crossing needs a shared node or greater vertical clearance');
  }
  if(roadConflicts(candidate,id,{junctionDistances:nearbyPathDistances(g,data,[from,to])}).length)return fail('Connection overlaps another road · use a shared endpoint');
 }catch(err){return fail('Cannot validate connection: '+err.message);}
 const cells=[];
 for(let y=Math.floor(Math.min(...points.map(p=>p.y))-RESERVE);y<=Math.floor(Math.max(...points.map(p=>p.y))+RESERVE);y++)for(let x=Math.floor(Math.min(...points.map(p=>p.x))-RESERVE);x<=Math.floor(Math.max(...points.map(p=>p.x))+RESERVE);x++){
  const mask=curveFootprintMask(points,x,y,RESERVE);if(!mask)continue;
  if(x<0||y<0||x>=N||y>=N)return fail('Connection leaves the map');
  const k=y*N+x,t=state.tiles[k];
  if(t.terrain==='water'||(t.elevation||0)/3!==a.z||t.urbanOwner!==undefined||t.zone||t.kind&&t.kind!=='road')return fail('Connection needs clear level land');
  cells.push({k,mask});
 }
 const cost=Math.ceil(length*roadTypes.citystreet.cost);
 if(state.money<cost)return fail('Not enough funds');
 return {error:null,from,to,points,cost,cells,freeNodes,nextId};
}
export function commitNativeConnection(state,from,to,options=null){
 const p=planNativeConnection(state,from,to,options);if(p.error)return p;
 syncCityRoadGraph(state,{enable:true});
 const topology=state.roadTopology,id='re:'+p.nextId;
 state.roadTopology={...topology,nextId:p.nextId+1,freeNodes:[...(topology.freeNodes||[]),...p.freeNodes],nativeLinks:[...(topology.nativeLinks||[]),{id,from:p.from,to:p.to,kind:'citystreet',points:p.points}]};
 syncCityRoadGraph(state,{rebuild:true});return {...p,id};
}
export function removeNativeConnection(state,id){
 if(!state.roadTopology?.nativeLinks?.some(e=>e.id===id))return false;
 state.roadTopology={...state.roadTopology,nativeLinks:state.roadTopology.nativeLinks.filter(e=>e.id!==id)};
 syncCityRoadGraph(state,{enable:true,rebuild:true});return true;
}
