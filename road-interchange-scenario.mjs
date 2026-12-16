// Test scenario: a 2+2 highway with a diamond interchange serving all
// four directions, and a small city in the north-east quadrant with its
// own exit and entrance. Built only through the public engine calls a
// player uses, so every piece passes the same validation as the mouse.
import {deckLandingSteps,runDeckLandingSteps} from './road-deck-landing.mjs';
import {commitNativeHighwayPair} from './road-native.mjs';
const P=(x,y,z=0)=>({x,y,z});
export const INTERCHANGE={highwayY:64,spacing:1.6,crossX:64,deckHeight:1.5};
const DEG=Math.PI/180,dir=a=>({x:-Math.cos(a*DEG),y:-Math.sin(a*DEG)}); // heading a° north of west
const along=(p,d,t)=>P(p.x+d.x*t,p.y+d.y*t,p.z??0);
// Intersection of the lines p+u·d and q+v·e.
function meet(p,d,q,e){const den=d.x*e.y-d.y*e.x,u=((q.x-p.x)*e.y-(q.y-p.y)*e.x)/den;return along(p,d,u);}
// A ramp drawn the way a player would: a straight 35° diverge from the
// carriageway, a tangent curve to the approach heading, then straight on
// to the terminal. Returns [from,to,control] pieces in driving order for
// a westbound exit on the north carriageway; the other three quadrants
// are mirror images (mirroring flips exit ↔ entrance as needed).
function rampPieces(hx,hy,terminal,approach,radius){
 const d=dir(35),e=dir(approach),w1=along(P(hx,hy),d,6),c=meet(w1,d,terminal,{x:-e.x,y:-e.y});
 const q1=along(c,{x:-d.x,y:-d.y},radius),q2=along(c,e,radius);
 return [[P(hx,hy),w1],[w1,q1],[q1,q2,c],[q2,terminal]];
}
function cityExitPieces(hx,hy,column,cityY){
 const d=dir(35),w1=along(P(hx,hy),d,6),c=P(column,w1.y+(w1.x-column)*Math.tan(35*DEG)*-1),r=Math.hypot(c.x-w1.x,c.y-w1.y),w2=P(column,c.y-r),mid=P(column,(w2.y+cityY)/2);
 return [[P(hx,hy),w1],[w1,w2,c],[w2,mid],[mid,P(column,cityY)]];
}
export function buildInterchangeScenario(engine,state,{city=true}={}){
 const log=[],fail=(what,r)=>{throw new Error(what+': '+r.error);};
 const step=(what,r)=>{if(r.error)fail(what,r);log.push(what);return r;};
 const B=(what,a,b,o={})=>step(what,engine.buildNativeConnection(state,a,b,{section:'street',...o}));
 const {highwayY:Y,spacing,crossX:X,deckHeight:h}=INTERCHANGE,north=Y-spacing/2;
 // 1. Highway pair, 2 lanes each way, west to east in 12 u segments.
 for(let x=2;x<122;x+=12)step('highway '+x,commitNativeHighwayPair(state,P(x,Y),P(x+12,Y),spacing,2));
 // 2. Crossing street over the highway: deck with automatic landings.
 const a=P(X,Y-16,h),b=P(X,Y+16,h),plan=deckLandingSteps(a,b,a,b,h);
 if(plan.error)fail('bridge',plan);
 step('bridge',runDeckLandingSteps(state,plan.steps,(s,f,t,o)=>engine.buildNativeConnection(s,f,t,{section:'street',...o})));
 // Crossing street at grade; ramp terminals 4 u beyond the landings.
 for(const sy of [-1,1]){
  const ys=[16,20,24,36,48].map(v=>Y+sy*v);
  for(let i=0;i+1<ys.length;i++)B('cross '+(sy<0?'N':'S')+i,P(X,ys[i]),P(X,ys[i+1]));
 }
 // 3. Diamond ramps, one per quadrant, all one-way.
 const pieces=rampPieces(X+20,north,P(X,Y-20),60,5);
 const mirror=(p,mx,my)=>p&&P(mx?2*X-p.x:p.x,my?2*Y-p.y:p.y);
 for(const [name,mx,my] of [['westbound exit',0,0],['westbound entrance',1,0],['eastbound entrance',0,1],['eastbound exit',1,1]]){
  const exit=mx===my,list=pieces.map(([f,t,c])=>[mirror(f,mx,my),mirror(t,mx,my),mirror(c,mx,my)]);
  const ordered=exit?list:list.map(([f,t,c])=>[t,f,c]).reverse();
  ordered.forEach(([f,t,c],i)=>B(name+' '+i,f,t,{direction:'forward',...(c?{control:c}:{})}));
 }
 if(!city)return log;
 // 4. City grid in the north-east quadrant: rows y=16/28/40 from the
 // crossing street to x=112, columns every 12 u.
 const rows=[Y-48,Y-36,Y-24],cols=[X+12,X+24,X+36,X+48];
 for(const y of rows)for(let x=X;x<X+48;x+=12)B('city row '+y+'/'+x,P(x,y),P(x+12,y),y===Y-36?{section:'avenue'}:{});
 for(const x of cols)for(let i=0;i+1<rows.length;i++)B('city column '+x+'/'+i,P(x,rows[i]),P(x,rows[i+1]));
 // 5. The city's own ramps on the westbound carriageway: an exit at the
 // east end into column x=112, an entrance from column x=100 merging 8 u
 // upstream of the interchange exit (room to weave).
 cityExitPieces(X+56,north,X+48,Y-24).forEach(([f,t,c],i)=>B('city exit '+i,f,t,{direction:'forward',...(c?{control:c}:{})}));
 cityEntrancePieces(X+28,north,X+36,Y-24).forEach(([f,t,c],i)=>B('city entrance '+i,f,t,{direction:'forward',...(c?{control:c}:{})}));
 // 6. Zoning and buildings: shops along the avenue, homes elsewhere.
 const blocks=engine.detectNativeBlocks(state).filter(b=>b.polygon.every(p=>p.x>=X-.5&&p.y<=Y-23));
 let parcels=0,buildings=0;
 for(const block of blocks){
  const cy=block.polygon.reduce((v,p)=>v+p.y/block.polygon.length,0),zone=Math.abs(cy-(Y-36))<7&&block.polygon.some(p=>p.x>X+30)?'commercial':'residential';
  const r=engine.buildNativeBlockLots(state,block.id,{zone});if(r.error)continue;
  for(const lot of r.parcels){parcels++;if(!engine.buildParcelBuilding(state,lot.id,{density:2}).error)buildings++;}
 }
 log.push('blocks '+blocks.length+' · parcels '+parcels+' · buildings '+buildings);
 return log;
}
// Mirror of cityExitPieces: from the city column down to a 35° merge.
function cityEntrancePieces(hx,hy,column,cityY){
 const d={x:-Math.cos(35*DEG),y:Math.sin(35*DEG)},back={x:-d.x,y:-d.y},v2=along(P(hx,hy),back,6);
 const c=P(column,v2.y-(column-v2.x)*Math.tan(35*DEG)),r=Math.hypot(c.x-v2.x,c.y-v2.y),v1=P(column,c.y-r),mid=P(column,(v1.y+cityY)/2);
 return [[P(column,cityY),mid],[mid,v1],[v1,v2,c],[v2,P(hx,hy)]];
}
// Directed link-level router: a move from one link to the next at a node
// is legal when the derived lane network connects them (surface links),
// or, where a bridge piece is involved, when it does not reverse.
import {nativeLaneNetwork} from './road-native-lanes.mjs';
import {nativeOneWay} from './road-cross-section.mjs';
import {cubicMotionPoint} from './road-motion.mjs';
export function nativeDriveRoute(links,fromPoint,toPoint){
 const net=nativeLaneNetwork(links),near=(p,e,end)=>Math.hypot(e.points[end].x-p.x,e.points[end].y-p.y)<.05;
 const moves=[];
 for(const e of links){moves.push({e,from:e.from,to:e.to,rev:false});if(!nativeOneWay(e))moves.push({e,from:e.to,to:e.from,rev:true});}
 const key=m=>m.e.id+(m.rev?':r':':f'),heading=(m,atEnd)=>{const v=cubicMotionPoint(m.e.points,m.rev?(atEnd?0:1):(atEnd?1:0)),s=m.rev?-1:1,l=Math.hypot(v.dx,v.dy);return {x:s*v.dx/l,y:s*v.dy/l};};
 const legal=(a,b)=>{
  if(a.e.id===b.e.id)return false;
  if(!a.e.profile&&!b.e.profile)return [...net.lanes.values()].some(l=>l.id.startsWith(key(a)+':')&&net.outgoing.get(l.id).some(c=>c.to.startsWith(key(b)+':')));
  const u=heading(a,true),v=heading(b,false);return u.x*v.x+u.y*v.y>-.5;
 };
 const starts=moves.filter(m=>near(fromPoint,m.e,m.rev?3:0)),goals=new Set(moves.filter(m=>near(toPoint,m.e,m.rev?0:3)).map(key));
 const prev=new Map(starts.map(m=>[key(m),null])),queue=[...starts];
 for(let i=0;i<queue.length;i++){
  const m=queue[i];if(goals.has(key(m))){const path=[];for(let k=key(m);k!==null;k=prev.get(k))path.push(k);return path.reverse();}
  for(const n of moves)if(n.from===m.to&&!prev.has(key(n))&&legal(m,n)){prev.set(key(n),key(m));queue.push(n);}
 }
 return null;
}
