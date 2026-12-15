// Bounded faces of the planar, level native road graph. Road centerlines
// define the topology; sampled curves are diagnostic boundaries, not land
// reservations. Bridges in graph theory (including cul-de-sacs) cannot
// enclose a face and are removed from the half-edge traversal.
import {splitCubic} from './road-graph.mjs';
import {cubicMotionPoint} from './road-motion.mjs';
import {NATIVE_ROAD_RESERVE,nativeRoadObstacles} from './construction-space.mjs';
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
   // owners[i] is the road that bounds polygon segment i → i+1.
   const owners=cycle.flatMap(v=>flatten(v.points).slice(0,-1).map(()=>v.id));
   faces.push({id:'block:'+z+':'+canonical(cycle.map(v=>v.key)),elevation:z,roadIds:cycle.map(v=>v.id),polygon,owners,area:size,holes:[],interiorRoadIds:[]});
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

// Conservative convex interior: clip against every inward offset edge.
// For concave blocks this is only a kernel, never the complete land polygon.
// Holes and interior roads require polygon subtraction in a later stage.
function clipInward(poly,a,b,offset){
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
 if(len<EPS)return poly;
 const dist=p=>(dx*(p.y-a.y)-dy*(p.x-a.x))/len-offset;
 const result=[];
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],u=dist(p),v=dist(q);
  if(u>=-EPS)result.push(p);
  if((u>EPS&&v< -EPS)||(u< -EPS&&v>EPS)){const t=u/(u-v);result.push({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)});}
 }
 return result.filter((p,i)=>i===0||Math.hypot(p.x-result[i-1].x,p.y-result[i-1].y)>EPS);
}
export function planNativeBlockInterior(state,blockId,{setback=.1}={}){
 const fail=(error,block=null)=>({error,block,polygon:[],area:0,coverage:0});
 if(!Number.isFinite(setback)||setback<0||setback>3)return fail('Invalid block setback');
 const block=detectNativeBlocks(state).find(b=>b.id===blockId);
 if(!block)return fail('Choose a native block');
 if(block.holes.length||block.interiorRoadIds.length)return fail('Block requires interior road or hole subtraction',block);
 const boundary=block.polygon;
 const xs=boundary.map(p=>p.x),ys=boundary.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const convex=boundary.every((p,i)=>{const q=boundary[(i+1)%boundary.length],r=boundary[(i+2)%boundary.length];return (q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x)>=-EPS;});
 // The 0.02 margin exceeds the flattening tolerance. Independently
 // verify clearance against the actual swept cubic roads before returning.
 const offset=NATIVE_ROAD_RESERVE+setback+.02;
 let polygon=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
 for(let i=0;i<boundary.length&&polygon.length>=3;i++)polygon=clipInward(polygon,boundary[i],boundary[(i+1)%boundary.length],offset);
 const size=polygon.length>=3?area(polygon):0;
 if(size<=EPS)return fail('No conservative interior remains',block);
 if(nativeRoadObstacles(state,polygon).length)return fail('Interior overlaps a road footprint',block);
 return {error:null,block,polygon,area:size,coverage:size/block.area,offset,conservative:!convex};
}
