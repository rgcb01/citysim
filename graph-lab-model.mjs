// Sandbox transactions never modify a city save or the supplied graph.
import {createRoadGraph} from './road-graph.mjs';
import {roadConflicts} from './road-clearance.mjs';
export const LAB_OBSTACLES=Object.freeze([{id:'building-a',xMin:1,xMax:3,yMin:1,yMax:3,zMin:0,zMax:.55},{id:'building-b',xMin:24,xMax:26,yMin:14,yMax:16,zMin:0,zMax:.55}].map(Object.freeze));
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
export function makeGraphFixture(){
 const g=createRoadGraph();
 const a=g.addNode({x:3,y:8,z:0}),b=g.addNode({x:25,y:8,z:0});
 g.addEdge(a,b,{width:.8,kind:'avenue',controls:[{x:9,y:3,z:0},{x:19,y:13,z:0}]});
 const c=g.addNode({x:14,y:2,z:1}),d=g.addNode({x:14,y:15,z:1});
 g.addEdge(c,d,{width:.65,kind:'highway'});
 return g;
}
export function snapLabPoint(graph,p,{snap=true,radius=.55}={}){
 if(!valid(p))throw Error('Invalid point');
 if(!snap)return {point:{...p},hit:null};
 const hit=graph.nearest(p,{maxDistance:radius,maxHeightDifference:.00001});
 return {point:hit?{...hit.point}:{...p},hit};
}
export function drawLabRoad(graph,start,end,{control=null,snap=true,radius=.55,width=.54,oneWay=false,obstacles=[]}={}){
 if(!valid(start)||!valid(end)||control!==null&&!valid(control)||!Number.isFinite(width)||width<=0)throw Error('Invalid road geometry');
 const a=snapLabPoint(graph,start,{snap,radius}),b=snapLabPoint(graph,end,{snap,radius});
 if(distance(a.point,b.point)<.15)throw Error('Road endpoints are too close');
 const next=createRoadGraph(graph.serialize());
 function resolve(target){
  if(!target.hit)return next.addNode(target.point);
  // Requery the cloned graph after any preceding split so both endpoints
  // can snap to different positions on the same original segment.
  const hit=next.nearest(target.point,{maxDistance:.0001,maxHeightDifference:.00001});
  if(!hit)throw Error('Cannot resolve snapped segment');
  if(hit.t<.00001)return next.splitEdge(hit.edge,0).node;
  if(hit.t>1-.00001)return next.splitEdge(hit.edge,1).node;
  return next.splitEdge(hit.edge,hit.t).node;
 }
 const from=resolve(a),to=resolve(b);
 if(from===to)throw Error('Road endpoints share a node');
 const nodes=new Map(next.serialize().nodes.map(n=>[n.id,n])),p=nodes.get(from),q=nodes.get(to);
 const controls=control?[mix(p,control,2/3),mix(q,control,2/3)]:undefined;
 const edge=next.addEdge(from,to,{width,backward:!oneWay,controls});
 const conflicts=roadConflicts(next,edge,{obstacles});
 if(conflicts.length)throw Error(conflicts[0].type==='obstacle'?'Road footprint overlaps a building':'Road footprint conflicts · connect at an endpoint or change height');
 return {graph:next,edge,from,to};
}
