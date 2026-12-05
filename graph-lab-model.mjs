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

// A separate, repeatable stress fixture; existing minimal fixture stays available.
export function makeStructureFixture(){
 const g=createRoadGraph(),p=(x,y,z=0)=>({x,y,z}),n=(x,y,z=0)=>g.addNode(p(x,y,z)),e=(a,b,width=.54)=>g.addEdge(a,b,{width});
 const west=n(3.5,8),cross=n(10,8),tee=n(20,8),east=n(25,8);
 e(west,cross,.8);e(cross,tee,.8);e(tee,east,.8);e(n(10,3.5),cross);e(cross,n(10,13));
 e(tee,n(20,3.5));
 const y=n(6,14.5);e(n(3,17),y);e(y,n(3,12));e(y,n(9,17));
 for(const [x,z] of [[14,1],[17,-1]]){
  const a=n(x,1),b=n(x,5,z),c=n(x,11,z),d=n(x,15);
  e(a,b,.65);e(b,c,.65);e(c,d,.65);
 }
 return g;
}
export const MAX_LAB_GRADE=.25;
export function drawLabStructure(graph,start,end,{structure='ramp',level=1,...options}={}){
 if(!valid(start)||!valid(end)||!['ramp','bridge','tunnel'].includes(structure))throw Error('Invalid structure');
 if(structure==='ramp'){
  const a=snapLabPoint(graph,start,options).point,b=snapLabPoint(graph,end,options).point;
  const length=Math.hypot(b.x-a.x,b.y-a.y),rise=Math.abs(b.z-a.z);
  if(rise<.01||rise>length*MAX_LAB_GRADE+1e-8)throw Error('Ramp needs different heights and a longer run (max 25% grade)');
  return drawLabRoad(graph,start,end,options);
 }
 if(!Number.isFinite(level)||Math.abs(level)<1||Math.abs(level)>2)throw Error('Choose a structure height of 1 or 2');
 const z=(structure==='bridge'?1:-1)*Math.abs(level);
 const a=snapLabPoint(graph,{...start,z:0},options).point,b=snapLabPoint(graph,{...end,z:0},options).point;
 const length=Math.hypot(b.x-a.x,b.y-a.y),ramp=Math.abs(z)/MAX_LAB_GRADE;
 if(length<2*ramp+1)throw Error('Extend the structure to fit both ramps and a level deck');
 const p={...mix(a,b,ramp/length),z},q={...mix(a,b,1-ramp/length),z};
 // All three operations happen on temporary graphs. Failure discards them all.
 const first=drawLabRoad(graph,a,p,options);
 const middle=drawLabRoad(first.graph,p,q,{...options,snap:true,radius:.0001});
 const last=drawLabRoad(middle.graph,q,b,{...options,snap:true,radius:.0001});
 return {graph:last.graph,from:first.from,to:last.to,edge:last.edge};
}
