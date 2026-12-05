// Initial graph-native construction: a straight ordinary street between
// two existing persistent nodes. Shared by gameplay and the integrated lab.
import {createRoadGraph,syncCityRoadGraph,reconcileRoadTopology} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
import {roadConflicts,curveFootprintMask} from './road-clearance.mjs';
import {roadHalfWidth} from './road-geometry.mjs';
import {roadTypes} from './traffic.mjs';
const WIDTH=roadHalfWidth.citystreet,RESERVE=WIDTH+.13;
export function nativeLinkMask(state,x,y){
 let mask=0;for(const e of state.roadTopology?.nativeLinks||[])mask|=curveFootprintMask(e.points,x,y,RESERVE);
 return mask;
}
export function planNativeConnection(state,from,to){
 const fail=error=>({error,cost:0});
 const N=state.size||Math.sqrt(state.tiles.length),runtime=roadRuntime(state)||reconcileRoadTopology({...state}),g=runtime.graph,data=g.serialize(),nodes=new Map(data.nodes.map(n=>[n.id,n]));
 const a=nodes.get(from),b=nodes.get(to);
 if(!a||!b||from===to)return fail('Choose two distinct existing road nodes');
 const length=Math.hypot(a.x-b.x,a.y-b.y);
 if(length<.25||length>12||Math.abs(a.z-b.z)>1e-8)return fail('Use a level connection of 0.25–12 parcels');
 if(data.edges.some(e=>e.from===from&&e.to===to||e.from===to&&e.to===from))return fail('Nodes are already connected');
 const points=Array.from({length:4},(_,i)=>({x:a.x+(b.x-a.x)*i/3,y:a.y+(b.y-a.y)*i/3,z:a.z}));
 const candidate=createRoadGraph(data),id=candidate.addEdge(from,to,{kind:'citystreet',width:2*RESERVE-.16,controls:points.slice(1,3)});
 if(roadConflicts(candidate,id).length)return fail('Connection overlaps another road · use a shared endpoint');
 const cells=[];
 for(let y=Math.floor(Math.min(a.y,b.y)-RESERVE);y<=Math.floor(Math.max(a.y,b.y)+RESERVE);y++)for(let x=Math.floor(Math.min(a.x,b.x)-RESERVE);x<=Math.floor(Math.max(a.x,b.x)+RESERVE);x++){
  const mask=curveFootprintMask(points,x,y,RESERVE);if(!mask)continue;
  if(x<0||y<0||x>=N||y>=N)return fail('Connection leaves the map');
  const k=y*N+x,t=state.tiles[k];
  if(t.terrain==='water'||(t.elevation||0)/3!==a.z||t.urbanOwner!==undefined||t.zone||t.kind&&t.kind!=='road')return fail('Connection needs clear level land');
  cells.push({k,mask});
 }
 const cost=Math.ceil(length*roadTypes.citystreet.cost);
 if(state.money<cost)return fail('Not enough funds');
 return {error:null,from,to,points,cost,cells};
}
export function commitNativeConnection(state,from,to){
 const p=planNativeConnection(state,from,to);if(p.error)return p;
 syncCityRoadGraph(state,{enable:true});
 const topology=state.roadTopology,id='re:'+topology.nextId;
 state.roadTopology={...topology,nextId:topology.nextId+1,nativeLinks:[...(topology.nativeLinks||[]),{id,from,to,kind:'citystreet',points:p.points}]};
 syncCityRoadGraph(state,{rebuild:true});return {...p,id};
}
export function removeNativeConnection(state,id){
 if(!state.roadTopology?.nativeLinks?.some(e=>e.id===id))return false;
 state.roadTopology={...state.roadTopology,nativeLinks:state.roadTopology.nativeLinks.filter(e=>e.id!==id)};
 syncCityRoadGraph(state,{enable:true,rebuild:true});return true;
}
