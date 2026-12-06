// Bounded faces of the planar, level native road graph. Road centerlines
// define the topology; sampled curves are diagnostic boundaries, not land
// reservations. Bridges in graph theory (including cul-de-sacs) cannot
// enclose a face and are removed from the half-edge traversal.
import {splitCubic} from './road-graph.mjs';
import {cubicMotionPoint} from './road-motion.mjs';
const EPS=1e-8;
const area=p=>p.reduce((sum,v,i)=>{const q=p[(i+1)%p.length];return sum+v.x*q.y-q.x*v.y;},0)/2;
function flatten(points){
 const out=[{...points[0]}],stack=[{p:points,depth:0}];
 while(stack.length){
  const {p,depth}=stack.pop(),a=p[0],b=p[3],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  const error=Math.max(...p.slice(1,3).map(q=>len?Math.abs(dx*(q.y-a.y)-dy*(q.x-a.x))/len:Math.hypot(q.x-a.x,q.y-a.y)));
  if(depth<12&&(error>.01||len>.4)){const {left,right}=splitCubic(p,.5);stack.push({p:right,depth:depth+1},{p:left,depth:depth+1});}
  else out.push({...b});
 }
 return out;
}
function findBridges(edges){
 const adj=new Map(),tin=new Map(),low=new Map(),bridges=new Set();let tick=0;
 for(const e of edges)for(const [a,b] of [[e.from,e.to],[e.to,e.from]]){if(!adj.has(a))adj.set(a,[]);adj.get(a).push({node:b,id:e.id});}
 // Iterative DFS avoids recursion limits on long road networks.
 for(const root of adj.keys()){
  if(tin.has(root))continue;
  tin.set(root,++tick);low.set(root,tick);
  const stack=[{node:root,parent:null,edge:null,i:0}];
  while(stack.length){
   const f=stack.at(-1),next=adj.get(f.node)[f.i++];
   if(next){
    if(next.id===f.edge)continue;
    if(tin.has(next.node)){low.set(f.node,Math.min(low.get(f.node),tin.get(next.node)));continue;}
    tin.set(next.node,++tick);low.set(next.node,tick);stack.push({node:next.node,parent:f.node,edge:next.id,i:0});
   }else{
    stack.pop();if(f.parent===null)continue;
    if(low.get(f.node)>tin.get(f.parent))bridges.add(f.edge);
    low.set(f.parent,Math.min(low.get(f.parent),low.get(f.node)));
   }
  }
 }
 return bridges;
}
function canonical(keys){
 let start=0;for(let i=1;i<keys.length;i++)if(keys[i]<keys[start])start=i;
 return [...keys.slice(start),...keys.slice(0,start)].join('|');
}
function inside(p,polygon){
 let hit=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[j],b=polygon[i];
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
 }
 return hit;
}
export function detectNativeBlocks(state){
 const layers=new Map(),blocks=[];
 for(const e of state.roadTopology?.nativeLinks||[]){
  const z=e.points?.[0]?.z;
  if(!Number.isFinite(z)||e.points.length!==4||!e.points.every(p=>Math.abs(p.z-z)<EPS))continue;
  if(!layers.has(z))layers.set(z,[]);layers.get(z).push(e);
 }
 for(const [z,edges] of layers){
  const bridges=findBridges(edges),out=new Map(),halves=[];
  for(const e of edges){
   if(bridges.has(e.id))continue;
   const pair=[false,true].map(reverse=>{
    const points=reverse?[...e.points].reverse():e.points,t=cubicMotionPoint(points,0);
    return {key:e.id+(reverse?'-':'+'),id:e.id,from:reverse?e.to:e.from,to:reverse?e.from:e.to,angle:Math.atan2(t.dy,t.dx),points};
   });
   pair[0].twin=pair[1];pair[1].twin=pair[0];
   for(const h of pair){halves.push(h);if(!out.has(h.from))out.set(h.from,[]);out.get(h.from).push(h);}
  }
  for(const list of out.values())list.sort((a,b)=>a.angle-b.angle||a.key.localeCompare(b.key));
  const seen=new Set(),faces=[];
  for(const start of halves){
   if(seen.has(start.key))continue;
   const cycle=[];let h=start;
   while(h&&!seen.has(h.key)){
    seen.add(h.key);cycle.push(h);
    const list=out.get(h.to),i=list.indexOf(h.twin);
    h=list[(i+list.length-1)%list.length];
   }
   if(h!==start||cycle.length<2)continue;
   // Exclude non-simple boundary walks; the exterior can repeat vertices.
   if(new Set(cycle.map(v=>v.from)).size!==cycle.length)continue;
   const polygon=cycle.flatMap(v=>flatten(v.points).slice(0,-1).map(({x,y})=>({x,y}))),size=area(polygon);
   if(size<=EPS)continue;
   faces.push({id:'block:'+z+':'+canonical(cycle.map(v=>v.key)),elevation:z,roadIds:cycle.map(v=>v.id),polygon,area:size,holes:[],interiorRoadIds:[]});
  }
  // Nested disconnected rings are marked as holes rather than claiming
  // the full outer polygon is buildable. Interior spur roads are recorded.
  for(const f of faces){
   const parent=faces.filter(g=>g!==f&&g.area>f.area&&f.polygon.every(p=>inside(p,g.polygon))).sort((a,b)=>a.area-b.area)[0];
   if(parent)parent.holes.push(f.id);
  }
  for(const f of faces){
   f.interiorRoadIds=edges.filter(e=>bridges.has(e.id)&&flatten(e.points).slice(1,-1).some(p=>inside(p,f.polygon))).map(e=>e.id).sort();
   f.holes.sort();blocks.push(f);
  }
 }
 return blocks.sort((a,b)=>a.id.localeCompare(b.id));
}
