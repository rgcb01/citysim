// Block subdivision: roads → block → buildable inset → frontage lots.
// Pure geometry proposal. Each lot is a convex quad whose first edge
// (polygon[0] → polygon[1]) faces a street; land validation is injected
// so the same planner serves previews, construction and tests.
import {nativeRoadReserve} from './road-cross-section.mjs';
const EPS=1e-9,TAU=Math.PI*2;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),add=(a,b,k=1)=>({x:a.x+b.x*k,y:a.y+b.y*k});
const len=v=>Math.hypot(v.x,v.y),unit=v=>{const l=len(v)||1;return {x:v.x/l,y:v.y/l};};
const cross=(a,b)=>a.x*b.y-a.y*b.x,dot=(a,b)=>a.x*b.x+a.y*b.y,left=u=>({x:-u.y,y:u.x});
const signedArea=p=>p.reduce((s,v,i)=>{const q=p[(i+1)%p.length];return s+v.x*q.y-q.x*v.y;},0)/2;
export const BLOCK_LOT_DEFAULTS=Object.freeze({width:1.5,depth:2,setback:.15,gap:.06,minWidth:.8,minDepth:.6,cornerAngle:35});

// Inward offset of a closed CCW polyline with a per-segment distance.
// Each segment becomes an offset line; vertices are mitered intersections
// of consecutive lines. Segments shorter than the offset invert near
// corners; such lines are removed and their neighbours re-mitered.
export function insetPolygon(points,distances,owners=null){
 const n=points.length;
 let lines=[];
 for(let i=0;i<n;i++){const u=unit(sub(points[(i+1)%n],points[i]));lines.push({p:add(points[i],left(u),distances[i]),u,d:distances[i],owner:owners?.[i],base:points[i]});}
 const meet=(A,B)=>{const c=cross(A.u,B.u);if(Math.abs(c)<1e-6)return add(B.base,unit(add(left(A.u),left(B.u))),(A.d+B.d)/2);const t=cross(sub(B.p,A.p),B.u)/c;return add(A.p,A.u,t);};
 for(let guard=0;guard<n&&lines.length>=3;guard++){
  const m=lines.length,verts=lines.map((L,i)=>meet(lines[(i+m-1)%m],L));
  let worst=-1,score=0;
  for(let i=0;i<m;i++){const v=sub(verts[(i+1)%m],verts[i]),k=dot(v,lines[i].u);if(k<score-1e-9){score=k;worst=i;}}
  if(worst<0)break;
  lines.splice(worst,1);
 }
 const m=lines.length,verts=lines.map((L,i)=>meet(lines[(i+m-1)%m],L));
 const out=verts.map((v,i)=>({x:v.x,y:v.y}));
 out.owners=lines.map(L=>L.owner);
 return out;
}
// Distance along +direction from p to the polygon boundary.
function rayDistance(p,dir,polygon){
 let best=Infinity;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],e=sub(b,a),den=cross(dir,e);
  if(Math.abs(den)<EPS)continue;
  const w=sub(a,p),t=cross(w,e)/den,u=cross(w,dir)/den;
  if(t>1e-4&&u>=-1e-9&&u<=1+1e-9)best=Math.min(best,t);
 }
 return best;
}
function convexQuad(q){
 let sign=0;
 for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4],t=cross(sub(b,a),sub(c,b));if(Math.abs(t)<1e-7)return false;if(sign&&Math.sign(t)!==sign)return false;sign=Math.sign(t);}
 return sign>0;
}
// Polyline helper with arc-length positions and smoothed vertex normals.
function sideCurve(points){
 const cum=[0];for(let i=1;i<points.length;i++)cum.push(cum[i-1]+len(sub(points[i],points[i-1])));
 const segNormal=i=>left(unit(sub(points[i+1],points[i])));
 const vertexNormal=i=>i===0?segNormal(0):i===points.length-1?segNormal(i-1):unit(add(segNormal(i-1),segNormal(i)));
 const locate=s=>{let i=0;while(i<points.length-2&&cum[i+1]<s)i++;const L=cum[i+1]-cum[i]||1;return {i,u:Math.max(0,Math.min(1,(s-cum[i])/L))};};
 return {length:cum.at(-1),
  point(s){const {i,u}=locate(s);return add(points[i],sub(points[i+1],points[i]),u);},
  normal(s){const {i,u}=locate(s),a=vertexNormal(i),b=vertexNormal(i+1);return unit({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});},
  };
}
/**
 * Plan lots for one detected block.
 * @param block   detectNativeBlocks() entry (with owners)
 * @param links   native links (for per-road reserves)
 * @param inspect (polygon, accepted) => {error, elevation}
 */
export function planBlockLots(block,links,inspect,options={}){
 const o={...BLOCK_LOT_DEFAULTS,...options},fail=error=>({error,lots:[],rejected:[],inset:[]});
 if(!block)return fail('Choose a native block');
 if(![o.width,o.depth,o.setback,o.gap].every(Number.isFinite)||o.width<.5||o.width>6||o.depth<.5||o.depth>8||o.setback<.05||o.setback>3)return fail('Invalid lot parameters');
 const byId=new Map(links.map(e=>[e.id,e]));
 // Drop duplicate vertices; keep the owner of the outgoing segment.
 const pts=[],own=[];
 block.polygon.forEach((p,i)=>{const q=block.polygon[(i+1)%block.polygon.length];if(len(sub(q,p))>1e-6){pts.push(p);own.push(block.owners?.[i]??block.roadIds[0]);}});
 if(pts.length<3)return fail('Block is too small');
 const inset=insetPolygon(pts,own.map(id=>nativeRoadReserve(byId.get(id))+o.setback),own);
 own.length=0;own.push(...inset.owners);
 const area=signedArea(inset);
 if(!(area>.5))return fail('Block is too small for lots');
 const n=inset.length,turn=[];
 for(let i=0;i<n;i++){const a=unit(sub(inset[i],inset[(i+n-1)%n])),b=unit(sub(inset[(i+1)%n],inset[i]));turn.push(Math.atan2(cross(a,b),dot(a,b)));}
 let corners=[];for(let i=0;i<n;i++)if(Math.abs(turn[i])>o.cornerAngle*Math.PI/180)corners.push(i);
 if(!corners.length){let k=0;for(let i=1;i<n;i++)if(Math.abs(turn[i])>Math.abs(turn[k]))k=i;corners=[k];}
 // Depth available from a boundary point: half the distance across.
 const depthAt=(p,dir)=>Math.min(o.depth,rayDistance(add(p,dir,1e-3),dir,inset)/2-o.gap/2);
 const lots=[],rejected=[],trims=new Map();
 const tryLot=(polygon,meta)=>{
  if(!convexQuad(polygon)){rejected.push({...meta,polygon,error:'Irregular lot'});return false;}
  const r=inspect(polygon,lots);
  if(r.error){rejected.push({...meta,polygon,error:r.error,blockers:r.blockers});return false;}
  lots.push({...meta,polygon,elevation:r.elevation});return true;
 };
 // Corner lots first: a kite fronting both streets of a convex corner.
 for(const c of corners){
  const theta=Math.PI-turn[c],V=inset[c],a=unit(sub(inset[(c+n-1)%n],V)),b=unit(sub(inset[(c+1)%n],V));
  let trim;
  if(turn[c]>0){
   const bis=unit(add(a,b)),half=theta/2,d=Math.min(o.depth,rayDistance(add(V,bis,1e-3),bis,inset)/2*Math.sin(half)),t=d/Math.tan(half);
   trim=Math.min(t,3);
   if(theta>=55*Math.PI/180&&theta<=125*Math.PI/180&&d>=o.minDepth&&t<=1.8*o.width){
    const kite=[add(V,a,t),V,add(V,b,t),add(V,bis,d/Math.sin(half))];
    if(tryLot(kite,{corner:true,roadId:own[(c+n-1)%n],secondRoadId:own[c]}))trim=t+o.gap;
   }
  }else trim=Math.min(3,o.depth*Math.tan(Math.min(-turn[c],1.4)/2));
  trims.set(c,trim);
 }
 // Then frontage lots along every side between consecutive corners.
 for(let k=0;k<corners.length;k++){
  const c0=corners[k],c1=corners[(k+1)%corners.length],side=[];
  for(let i=c0;;i=(i+1)%n){side.push(inset[i]);if(i===c1&&side.length>1)break;}
  const curve=sideCurve(side),start=trims.get(c0)??0,end=curve.length-(trims.get(c1)??0),usable=end-start;
  if(usable<o.minWidth)continue;
  let count=Math.floor((usable+o.gap)/(o.width+o.gap));if(count<1)count=1;
  const w=(usable-(count-1)*o.gap)/count;
  for(let i=0;i<count;i++){
   const s0=start+i*(w+o.gap),s1=s0+w,A=curve.point(s0),B=curve.point(s1),nA=curve.normal(s0),nB=curve.normal(s1);
   const mid=curve.point((s0+s1)/2);
   // Owner: road bounding the inset segment under the lot midpoint.
   let seg=c0,acc=0;for(let j=0;j<side.length-1;j++){const L=len(sub(side[j+1],side[j]));if(acc+L>=(s0+s1)/2){seg=(c0+j)%n;break;}acc+=L;}
   let d=depthAt(mid,curve.normal((s0+s1)/2)),ok=false;
   for(let attempt=0;attempt<4&&d>=o.minDepth&&!ok;attempt++){
    const quad=[A,B,add(B,nB,d),add(A,nA,d)];
    if(convexQuad(quad)){const r=inspect(quad,lots);if(!r.error){lots.push({corner:false,roadId:own[seg],polygon:quad,elevation:r.elevation});ok=true;break;}if(attempt===3)rejected.push({roadId:own[seg],polygon:quad,error:r.error,blockers:r.blockers});}
    d*=.8;
   }
  }
 }
 return {error:lots.length?null:'No clear lots in this block',lots,rejected,inset};
}
