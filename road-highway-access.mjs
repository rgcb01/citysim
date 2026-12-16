import {cubicRoadPoint} from './road-graph.mjs?v=0.13.103';
// Assisted highway access, like city builders' ramps: when one end of a
// street is clicked on a highway at an angle the engine would reject,
// slide that attach point along the highway so the ramp meets it at 35°
// in the direction of travel (exits upstream, entrances downstream).
export function highwayPointNear(links,p,tolerance=.03){
 let best=null;
 for(const e of links){
  if(e.section!=='highway'||e.profile)continue;
  const at=t=>cubicRoadPoint(e.points,t);let bt=0,bd=Infinity;
  for(let i=0;i<=64;i++){const q=at(i/64),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<bd){bd=d;bt=i/64;}}
  for(let step=1/128;step>1e-7;step/=2)for(const c of [bt-step,bt+step]){if(c<0||c>1)continue;const q=at(c),d=Math.hypot(q.x-p.x,q.y-p.y);if(d<bd){bd=d;bt=c;}}
  if(bd<=tolerance&&(!best||bd<best.d)){const q=at(bt),q2=at(Math.min(1,bt+1e-4)),q1=at(Math.max(0,bt-1e-4)),l=Math.hypot(q2.x-q1.x,q2.y-q1.y)||1;best={e,t:bt,d:bd,point:{x:q.x,y:q.y,z:q.z},T:{x:(q2.x-q1.x)/l,y:(q2.y-q1.y)/l}};}
 }
 return best;
}
export function assistHighwayAccess(links,start,target,options,pointOf){
 if(!options||options.section==='highway'||options.profile||options.control)return null;
 const a=pointOf(start),b=pointOf(target);if(!a||!b)return null;
 // A clicked node counts when it is an interior highway node (only two
 // highway links meet there), so the ramp may slide off it.
 const onHighway=(ref,p)=>{if(typeof ref!=='string')return highwayPointNear(links,p);const at=links.filter(e=>e.from===ref||e.to===ref);return at.length===2&&at.every(e=>e.section==='highway'&&!e.profile)?highwayPointNear(links,p,1e-3):null;};
 const ha=onHighway(start,a),hb=onHighway(target,b);
 if(!!ha===!!hb)return null;
 const h=ha||hb,other=ha?b:a,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<1e-6)return null;
 const angle=Math.atan2(Math.abs(h.T.x*dy-h.T.y*dx),h.T.x*dx+h.T.y*dy);
 if(angle>=Math.PI/9+.01&&angle<=Math.PI/3-.01)return null;
 const vx=other.x-h.point.x,vy=other.y-h.point.y,along=vx*h.T.x+vy*h.T.y,perp=Math.abs(vx*h.T.y-vy*h.T.x);
 if(perp<.9)return {error:'Highway access: start the ramp further from the highway'};
 // Prefer 35°, then steeper or shallower ramps that still fit between the
 // highway's existing nodes with room for the junction taper.
 for(const deg of [35,45,28,55,22]){
  const cot=1/Math.tan(deg*Math.PI/180),k=ha?along-perp*cot:along+perp*cot,goal={x:h.point.x+h.T.x*k,y:h.point.y+h.T.y*k};
  const moved=highwayPointNear(links,goal,.35);if(!moved)continue;
  const ends=[moved.e.points[0],moved.e.points[3]];
  if(ends.some(q=>Math.hypot(q.x-moved.point.x,q.y-moved.point.y)<1))continue;
  return {start:ha?moved.point:start,target:hb?moved.point:target,note:'Highway '+(ha?'exit':'entrance')+' · ramp set at '+deg+'°'};
 }
 return {error:'Highway access: not enough free highway '+(ha?'before':'after')+' this point for '+(ha?'an exit':'an entrance')+' ramp; move the street end further '+(ha?'downstream':'upstream')};
}
