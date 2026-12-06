// Conservative swept road footprint: adaptive cubic pieces with bounded
// horizontal error and vertical control-hull bounds. All units are world units.
import {splitCubic} from './road-graph.mjs';
export const ROAD_CLEARANCE=.65, SHOULDER=.08;
const EPS=1e-9, TOL=.0125, MAX_STEP=.2;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function pointSegment(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;
 return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
function segmentDistance(a,b,c,d){
 const dx=b.x-a.x,dy=b.y-a.y,ex=d.x-c.x,ey=d.y-c.y,det=dx*ey-dy*ex;
 if(Math.abs(det)>EPS){
  const x=c.x-a.x,y=c.y-a.y,t=(x*ey-y*ex)/det,u=(x*dy-y*dx)/det;
  if(t>=0&&t<=1&&u>=0&&u<=1)return 0;
 }
 return Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b));
}
function intervalGap(a,b,c,d){return Math.max(0,c-b,a-d);}
function pieces(points){
 const out=[],stack=[{points,depth:0}];
 while(stack.length){
  const {points:p,depth}=stack.pop(),a=p[0],b=p[3],error=Math.max(pointSegment(p[1],a,b),pointSegment(p[2],a,b));
  const length=dist(p[0],p[1])+dist(p[1],p[2])+dist(p[2],p[3]);
  if(depth<18&&(error>TOL||length>MAX_STEP)){
   const {left,right}=splitCubic(p,.5);stack.push({points:right,depth:depth+1},{points:left,depth:depth+1});continue;
  }
  out.push({a,b,error,length,zMin:Math.min(...p.map(v=>v.z)),zMax:Math.max(...p.map(v=>v.z))});
 }
 // Upper bounds on path distance to either end, not radial distance:
 // a curve that comes back to its junction cannot hide in the exemption.
 let prefix=0;for(const v of out){prefix+=v.length;v.from=prefix;}
 let suffix=0;for(let i=out.length-1;i>=0;i--){suffix+=out[i].length;out[i].to=suffix;}
 return out;
}
const radius=e=>e.width/2+SHOULDER;
function bounds(p,r){
 return {xMin:Math.min(...p.map(v=>v.x))-r,xMax:Math.max(...p.map(v=>v.x))+r,yMin:Math.min(...p.map(v=>v.y))-r,yMax:Math.max(...p.map(v=>v.y))+r,zMin:Math.min(...p.map(v=>v.z)),zMax:Math.max(...p.map(v=>v.z))};
}
function overlap(a,b){return a.xMin<=b.xMax&&a.xMax>=b.xMin&&a.yMin<=b.yMax&&a.yMax>=b.yMin;}
function pieceBounds(p,r){return bounds([p.a,p.b],r+p.error);}
function nearJunction(a,b,p,q,limit){
 return (a.from===b.from&&p.from<=limit&&q.from<=limit)||(a.from===b.to&&p.from<=limit&&q.to<=limit)||(a.to===b.from&&p.to<=limit&&q.from<=limit)||(a.to===b.to&&p.to<=limit&&q.to<=limit);
}
function rectangleDistance(p,b){
 const inside=q=>q.x>=b.xMin&&q.x<=b.xMax&&q.y>=b.yMin&&q.y<=b.yMax;
 if(inside(p.a)||inside(p.b))return 0;
 const corners=[{x:b.xMin,y:b.yMin},{x:b.xMax,y:b.yMin},{x:b.xMax,y:b.yMax},{x:b.xMin,y:b.yMax}];
 return Math.min(...corners.map((a,i)=>segmentDistance(p.a,p.b,a,corners[(i+1)%4])));
}
export function roadConflicts(graph,edgeId,{obstacles=[],clearance=ROAD_CLEARANCE,junctionDistances=null,radiusForEdge=radius}={}){
 const data=graph.serialize(),edge=data.edges.find(e=>e.id===edgeId);
 if(!edge||!Number.isFinite(clearance)||clearance<0)throw Error('Invalid clearance query');
 const points=graph.edgePoints(edgeId),r=radiusForEdge(edge),box=bounds(points,r),parts=pieces(points),conflicts=[];
 for(const other of data.edges){
  if(other.id===edgeId)continue;
  const otherPoints=graph.edgePoints(other.id),s=radiusForEdge(other),otherBox=bounds(otherPoints,s);
  if(!overlap(box,otherBox)||intervalGap(box.zMin,box.zMax,otherBox.zMin,otherBox.zMax)>=clearance-EPS)continue;
  // Equal endpoints alone do not imply a duplicate: a curved bypass may
  // legitimately join the same two junctions. Reject identical geometry.
  const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<EPS;
  if(points.every((p,i)=>same(p,otherPoints[i]))||points.every((p,i)=>same(p,otherPoints[3-i]))){conflicts.push({type:'road',id:other.id});continue;}
  const segments=pieces(otherPoints),junctionLimit=2.5*(r+s);
  // Optional bounded distances through the existing graph allow a native
  // connector to meet a subdivided road. Distances are upper bounds on
  // actual path length, not Euclidean distance or unrelated road proximity.
  const connectedNear=(p,q)=>{
   if(!junctionDistances)return false;
   const limit=r+s+.25;
   for(const [node,path] of [[edge.from,p.from],[edge.to,p.to]]){
    if(path>limit)continue;
    const map=junctionDistances.get(node);if(!map)continue;
    if(q.from+(map.get(other.from)??Infinity)<=limit||q.to+(map.get(other.to)??Infinity)<=limit)return true;
   }
   return false;
  };
  const pb=parts.map(p=>pieceBounds(p,r)),qb=segments.map(q=>pieceBounds(q,s));
  let hit=null;
  outer:for(const [i,p] of parts.entries())for(const [j,q] of segments.entries()){
   if(intervalGap(p.zMin,p.zMax,q.zMin,q.zMax)>=clearance-EPS||nearJunction(edge,other,p,q,junctionLimit)||connectedNear(p,q))continue;
   if(!overlap(pb[i],qb[j]))continue;
   if(segmentDistance(p.a,p.b,q.a,q.b)<r+s+p.error+q.error-EPS){hit={type:'road',id:other.id};break outer;}
  }
  if(hit)conflicts.push(hit);
 }
 for(const b of obstacles){
  if(![b.xMin,b.xMax,b.yMin,b.yMax,b.zMin,b.zMax].every(Number.isFinite)||b.xMin>b.xMax||b.yMin>b.yMax||b.zMin>b.zMax)throw Error('Invalid obstacle');
  if(!overlap(box,b))continue;
  if(parts.some(p=>intervalGap(p.zMin,p.zMax,b.zMin,b.zMax)<.12&&rectangleDistance(p,b)<r+p.error-EPS))conflicts.push({type:'obstacle',id:b.id});
 }
 return conflicts;
}

// Conservative rasterization of a cubic's swept footprint. Control-hull
// bounds reject remote cells; subdivision bounds the chord approximation.
// A cell is occupied when any part of its area touches the swept ribbon.
export function curveFootprintMask(points,x,y,radius,divisions=4){
 if(!Array.isArray(points)||points.length!==4||!points.every(p=>[p.x,p.y,p.z].every(Number.isFinite))||![x,y,radius].every(Number.isFinite)||radius<0||divisions!==4)throw Error('Invalid curve footprint');
 const box=bounds(points,radius),cell={xMin:x,xMax:x+1,yMin:y,yMax:y+1};
 if(!overlap(box,cell))return 0;
 const segments=pieces(points).filter(p=>overlap(pieceBounds(p,radius),cell));let mask=0;
 for(let sy=0;sy<4;sy++)for(let sx=0;sx<4;sx++){
  const b={xMin:x+sx/4,xMax:x+(sx+1)/4,yMin:y+sy/4,yMax:y+(sy+1)/4};
  if(segments.some(p=>rectangleDistance(p,b)<=radius+p.error+EPS))mask|=1<<(sy*4+sx);
 }
 return mask;
}

// Continuous convex footprints: the grid is only a search accelerator.
// A road is a conservative union of swept cubic pieces, including curbs.
function insideConvex(p,polygon){
 let sign=0;for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length],v=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);if(Math.abs(v)<=EPS)continue;const next=Math.sign(v);if(sign&&sign!==next)return false;sign=next;}return true;
}
export function prepareRoadFootprint(points,r){
 if(!Array.isArray(points)||points.length!==4||!points.every(p=>[p.x,p.y,p.z].every(Number.isFinite))||!Number.isFinite(r)||r<0)throw Error('Invalid road footprint');
 return {box:bounds(points,r),radius:r,parts:pieces(points).map(p=>({...p,box:pieceBounds(p,r)}))};
}
export function roadIntersectsPolygon(road,polygon){
 if(!Array.isArray(polygon)||polygon.length<3||polygon.some(p=>!p||![p.x,p.y].every(Number.isFinite)))throw Error('Invalid footprint polygon');
 const box=bounds(polygon.map(p=>({...p,z:0})),0);if(!overlap(road.box,box))return false;
 for(const p of road.parts){
  if(!overlap(p.box,box))continue;
  if(insideConvex(p.a,polygon)||insideConvex(p.b,polygon))return true;
  for(let i=0;i<polygon.length;i++)if(segmentDistance(p.a,p.b,polygon[i],polygon[(i+1)%polygon.length])<=road.radius+p.error+EPS)return true;
 }
 return false;
}
export function preparedRoadMask(road,x,y){
 const cell={xMin:x,xMax:x+1,yMin:y,yMax:y+1};if(!overlap(road.box,cell))return 0;
 const parts=road.parts.filter(p=>overlap(p.box,cell));let mask=0;
 for(let sy=0;sy<4;sy++)for(let sx=0;sx<4;sx++){
  const b={xMin:x+sx/4,xMax:x+(sx+1)/4,yMin:y+sy/4,yMax:y+(sy+1)/4};
  if(parts.some(p=>rectangleDistance(p,b)<=road.radius+p.error+EPS))mask|=1<<(sy*4+sx);
 }
 return mask;
}
