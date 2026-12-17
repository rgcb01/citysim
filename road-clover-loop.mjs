// Cloverleaf loop planner: the left turn between a surface highway and a
// highway deck that crosses it, as a 270° loop that keeps turning right.
// The player picks the two carriageways (where traffic leaves and where
// it goes); the loop's quadrant follows from their directions: it leaves
// the source past the crossing and joins the target before it. Pure
// planning: returns ordered build steps for the ordinary engine calls, so
// every piece passes the same validation as one drawn by hand.
import {cubicMotionPoint} from './road-motion.mjs';
const DEG=Math.PI/180;
export const LOOP={radius:6.5,maxRadius:9,diverge:[5,5.5,4.5,6,4],merge:[4.5,5,4,5.5],grade:.118,rampRise:.76};
const P=(x,y,z=0)=>({x,y,z});
// Local frame: the source carriageway runs along v=0 heading −u and the
// target along u=0 heading +v, crossing at the origin. Heading φ is measured
// from −u turning right (through −v), so the loop centre stays on the right.
const head=f=>({x:-Math.cos(f*DEG),y:-Math.sin(f*DEG)});
function meet(p,d,q,e){const den=d.x*e.y-d.y*e.x,u=((q.x-p.x)*e.y-(q.y-p.y)*e.x)/den;return P(p.x+d.x*u,p.y+d.y*u);}
const join=(p,f,q,g)=>meet(p,head(f),q,head(g));
/** Arc pieces [from,to,control] of a circle around c from heading a to b. */
export function cloverArcs(c,r,a,b,parts){
 const at=f=>P(c.x-r*Math.sin(f*DEG),c.y+r*Math.cos(f*DEG)),step=(b-a)/parts,k=r/Math.cos(step/2*DEG);
 return Array.from({length:parts},(_,i)=>{const f=a+i*step,m=f+step/2;return [at(f),at(f+step),P(c.x-k*Math.sin(m*DEG),c.y+k*Math.cos(m*DEG))];});
}
// The climbing loop in the local frame: a 30° diverge into the loop at
// 45°, three 60° arcs, and a merge leaving at 225° that meets the target
// at 15°. rise is the height gained from the loop's ground entry.
export function localCloverLoop(r,rise,dl=LOOP.diverge[0],ml=LOOP.merge[0]){
 const g=v=>({x:Math.cos(v*DEG),y:Math.sin(v*DEG)});
 const c=P(-ml*g(60).x-r*Math.sin(45*DEG),-dl*g(37.5).y-r*Math.cos(45*DEG));
 const arcs=cloverArcs(c,r,45,225,3),entry=arcs[0][0],exit=arcs[2][1];
 const a=P(entry.x+dl*g(37.5).x,0),d=P(0,exit.y+ml*g(60).y);
 // Ramp to rampRise at least, then an even grade to the deck.
 const chord=r,z1=Math.max(LOOP.rampRise,rise*chord/(3*chord+ml)),rest=(rise-z1)/(2*chord+ml),z=[0,z1,z1+rest*chord,z1+2*rest*chord,rise];
 const grade=Math.max(z1/chord,rest);
 return {grade,center:c,pieces:[
  {from:a,to:entry,control:join(a,30,entry,45),z:[0,0],kind:'surface'},
  ...arcs.map(([f,t,k],i)=>({from:f,to:t,control:k,z:[z[i],z[i+1]],kind:i?'loop':'ramp'})),
  {from:exit,to:d,control:join(exit,225,d,255),z:[z[3],z[4]],kind:'deck'}]};
}
function nearestOnCubic(points,p){
 let best={t:0,d:Infinity};
 for(let i=0;i<=64;i++){const t=i/64,q=cubicMotionPoint(points,t),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<best.d)best={t,d};}
 let lo=Math.max(0,best.t-1/64),hi=Math.min(1,best.t+1/64);
 for(let k=0;k<40;k++){const m1=lo+(hi-lo)/3,m2=hi-(hi-lo)/3,a=cubicMotionPoint(points,m1),b=cubicMotionPoint(points,m2);if(Math.hypot(a.x-p.x,a.y-p.y)<Math.hypot(b.x-p.x,b.y-p.y))hi=m2;else lo=m1;}
 const t=(lo+hi)/2,q=cubicMotionPoint(points,t);return {t,d:Math.hypot(q.x-p.x,q.y-p.y),point:P(q.x,q.y,q.z),tangent:{x:q.dx,y:q.dy}};
}
const carriageways=links=>links.filter(e=>e.section==='highway'&&(!e.profile||e.profile==='elevated'));
/** The highway carriageway under a picked point (surface or deck), or null. */
export function pickCarriageway(links,p,maxDistance=1.2){
 let best=null;
 for(const e of carriageways(links)){
  const hit=nearestOnCubic(e.points,p);
  if(hit.d>maxDistance||Number.isFinite(p.z)&&Math.abs(hit.point.z-p.z)>.35)continue;
  if(!best||hit.d<best.d)best={...hit,link:e};
 }
 return best;
}
// The point of a carriageway with the given heading nearest to p, if the
// carriageway actually passes there.
function onCarriageway(links,p,heading,z){
 for(const e of carriageways(links)){
  if(Math.abs((e.points[0].z+e.points[3].z)/2-z)>.35)continue;
  const hit=nearestOnCubic(e.points,p),l=Math.hypot(hit.tangent.x,hit.tangent.y);
  const clear=[e.points[0],e.points[3]].every(q=>Math.hypot(q.x-hit.point.x,q.y-hit.point.y)>=.6);
  if(hit.d<.02&&clear&&l&&(hit.tangent.x*heading.x+hit.tangent.y*heading.y)/l>.999)return hit.point;
 }
 return null;
}
/**
 * Plan a loop from the carriageway at `from` to the one at `to` (picked
 * points). groundAt(x,y) gives the terrain height. Returns {error} or
 * {steps:[{from,to,options}], ...} in build order (deck end first).
 */
export function planCloverLoop(links,from,to,{groundAt=()=>0,section='street'}={}){
 const fail=error=>({error,cost:0});
 const src=pickCarriageway(links,from),dst=pickCarriageway(links,to);
 if(!src||!dst)return fail('Loop: pick the highway carriageway traffic leaves, then the one it joins');
 if(src.link.id===dst.link.id)return fail('Loop: pick two different highways');
 const unit=v=>{const l=Math.hypot(v.x,v.y);return {x:v.x/l,y:v.y/l};},hs=unit(src.tangent),ht=unit(dst.tangent);
 const cross=hs.x*ht.y-hs.y*ht.x,dot=hs.x*ht.x+hs.y*ht.y;
 if(Math.abs(dot)>Math.sin(3*DEG))return fail('Loop: the highways must cross at a right angle');
 if(cross>0)return fail('Loop: that is a right turn; draw a direct connector from the deck instead');
 const surface=e=>!e.profile,climbing=surface(src.link)&&!surface(dst.link),descending=!surface(src.link)&&surface(dst.link);
 if(!climbing&&!descending)return fail('Loop: join a surface highway with a highway deck crossing over it');
 const low=climbing?src:dst,high=climbing?dst:src,rise=high.point.z-low.point.z;
 if(rise<LOOP.rampRise+.05)return fail('Loop: the deck must stand at least +0.8 above the highway');
 // Crossing of the two carriageway lines, and the local frame there.
 const O=meet(src.point,hs,dst.point,ht),e1=climbing?{x:-hs.x,y:-hs.y}:ht,e2=climbing?ht:{x:-hs.x,y:-hs.y};
 const world=(q,z)=>P(O.x+q.x*e1.x+q.y*e2.x,O.y+q.x*e1.y+q.y*e2.y,z);
 // Smallest radius that keeps the grade; the diverge and merge lengths
 // flex so the loop ends stay clear of carriageway joints.
 const base=low.point.z;let found=null,steep=true;
 search:for(let r=LOOP.radius;r<=LOOP.maxRadius+1e-9;r+=.5)for(const dl of LOOP.diverge)for(const ml of LOOP.merge){
  const shape=localCloverLoop(r,rise,dl,ml);if(shape.grade>LOOP.grade)continue;steep=false;
  // Heights: the low carriageway's level at the diverge, the ground at
  // the ramp foot, then a rise to the deck.
  const steps=shape.pieces.map(piece=>{
   const a=world(piece.from,base+piece.z[0]),b=world(piece.to,base+piece.z[1]);
   if(piece.kind==='surface'){a.z=base;b.z=groundAt(b.x,b.y);}
   if(piece.kind==='ramp')a.z=groundAt(a.x,a.y);
   return {a,b,control:world(piece.control,0),kind:piece.kind};
  });
  // Ends exactly on their carriageways.
  const start=onCarriageway(links,steps[0].a,climbing?hs:ht,low.point.z),end=onCarriageway(links,steps.at(-1).b,climbing?ht:hs,high.point.z);
  if(start&&end){steps[0].a=start;steps.at(-1).b=end;found={r,steps};break search;}
 }
 if(steep)return fail('Loop: the deck is too high for a loop of radius '+LOOP.maxRadius+'; lower it');
 if(!found)return fail('Loop: both highways must continue about 12 u past the crossing, with no joint at the loop ends');
 const {r,steps}=found;
 // Ramps end at a deck node: build from the deck end outward. Descending
 // loops are the same shape driven the other way.
 const driven=steps.map(s=>climbing?s:{...s,a:s.b,b:s.a}),ordered=climbing?driven:driven.slice().reverse();
 const build=climbing?ordered.slice().reverse():ordered;
 const options=s=>({section,direction:'forward',control:s.control,...(s.kind==='ramp'?{profile:'ramp'}:s.kind==='surface'?{}:{profile:'elevated'})});
 return {error:null,radius:r,climbing,crossing:O,steps:build.map(s=>({from:s.a,to:s.b,options:options(s),kind:s.kind})),driven:ordered.map(s=>[s.a,s.b,s.control])};
}
/** Build the planned steps with any build function; stops at the first error. */
export function runCloverLoop(target,plan,build){
 const results=[];let cost=0;
 for(const [i,s] of plan.steps.entries()){
  const r=build(target,s.from,s.to,s.options);
  if(r.error)return {error:'Loop '+s.kind+' ('+(i+1)+'/'+plan.steps.length+'): '+r.error,cost:0};
  results.push(r);cost+=r.cost||0;
 }
 return {error:null,cost,pieces:results.length,results};
}
