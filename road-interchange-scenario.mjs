// Test scenario: a 2+2 highway with a diamond interchange serving all
// four directions, and a small city in the north-east quadrant with its
// own diamond (exits and entrances for both directions). Built only
// through the public engine calls a player uses, so every piece passes the
// same validation as the mouse.
import {deckLandingSteps,runDeckLandingSteps} from './road-deck-landing.mjs';
import {commitNativeHighwayPair} from './road-native.mjs';
import {planCloverLoop} from './road-clover-loop.mjs';
const P=(x,y,z=0)=>({x,y,z});
export const INTERCHANGE={highwayY:64,spacing:1.6,crossX:52,deckHeight:1.5};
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
export function buildInterchangeScenario(engine,state,{city=true}={}){
 const log=[],fail=(what,r)=>{throw new Error(what+': '+r.error);};
 const step=(what,r)=>{if(r.error)fail(what,r);log.push(what);return r;};
 const B=(what,a,b,o={})=>step(what,engine.buildNativeConnection(state,a,b,{section:'street',...o}));
 const {highwayY:Y,spacing,crossX:X,deckHeight:h}=INTERCHANGE,north=Y-spacing/2;
 // 1. Highway pair, 2 lanes each way, west to east in 12 u segments.
 for(let x=2;x<122;x+=12)step('highway '+x,commitNativeHighwayPair(state,P(x,Y),P(x+12,Y),spacing,2));
 // 2–3. A diamond interchange per crossing: an avenue overpass with
 // automatic landings, ramp terminals 4 u beyond them, and four one-way
 // ramps (exit and entrance for each carriageway).
 const mirror=(p,cx,mx,my)=>p&&P(mx?2*cx-p.x:p.x,my?2*Y-p.y:p.y);
 function diamond(name,cx,tailN,tailS){
  const a=P(cx,Y-16,h),b=P(cx,Y+16,h),plan=deckLandingSteps(a,b,a,b,h);
  if(plan.error)fail(name+' overpass',plan);
  step(name+' overpass',runDeckLandingSteps(state,plan.steps,engine.buildNativeConnection,{section:'avenue'}));
  for(const [sy,tail] of [[-1,tailN],[1,tailS]]){
   const ys=[16,20,...tail].map(v=>Y+sy*v);
   for(let i=0;i+1<ys.length;i++)B(name+' cross '+(sy<0?'N':'S')+i,P(cx,ys[i]),P(cx,ys[i+1]),{section:'avenue'});
  }
  const pieces=rampPieces(cx+20,north,P(cx,Y-20),60,5);
  for(const [ramp,mx,my] of [['westbound exit',0,0],['westbound entrance',1,0],['eastbound entrance',0,1],['eastbound exit',1,1]]){
   const exit=mx===my,list=pieces.map(([f,t,c])=>[mirror(f,cx,mx,my),mirror(t,cx,mx,my),mirror(c,cx,mx,my)]);
   const ordered=exit?list:list.map(([f,t,c])=>[t,f,c]).reverse();
   ordered.forEach(([f,t,c],i)=>B(name+' '+ramp+' '+i,f,t,{direction:'forward',...(c?{control:c}:{})}));
  }
 }
 diamond('interchange',X,[24,36,48],[24,36,48]);
 if(!city)return log;
 // 4. City grid in the north-east quadrant: rows y=16/28/40 from the
 // crossing avenue to x=112, columns every 12 u.
 const rows=[Y-48,Y-36,Y-24],cols=[X+12,X+24,X+36,X+48,X+60];
 for(const y of rows)for(let x=X;x<X+60;x+=12)B('city row '+y+'/'+x,P(x,y),P(x+12,y),y===Y-36?{section:'avenue'}:{});
 for(const x of cols)for(let i=0;i+1<rows.length;i++)B('city column '+x+'/'+i,P(x,rows[i]),P(x,rows[i+1]));
 // 5. The city's own interchange on column x=100: exits and entrances
 // for both directions. Its ramps (x 80–120) stay clear of the main ones
 // (x 32–72): no ramps cross, and 8 u separate each merge from the next
 // diverge.
 diamond('city',X+48,[24],[24,32]);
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
// Highway-to-highway test: a surface 2+2 highway (west–east, y=64) and a
// 2+2 viaduct (north–south, x=64/65.6) crossing over it, joined as a full
// cloverleaf: in each quadrant an outer directional connector for the
// right turn and an inner 270° loop for the left turn. Connectors leave a
// deck (or carriageway) at 20–60°, change level through elevated pieces
// and a ramp, and merge into the other highway. The north-west quadrant
// is the template: reflected about the surface highway and driven the
// other way it gives the south-west quadrant, and both turned 180° about
// the crossing give the south-east and north-east ones.
export const HIGHWAY_CROSS={y:64,spacing:1.6,x:64,deckHeight:2};
export function cloverTemplate(){
 const {y:Y,spacing,x:X,deckHeight:h}=HIGHWAY_CROSS,north=Y-spacing/2;
 // Right turn (southbound → westbound): leave the deck, descend, merge.
 return [[P(X,26,h),P(X-5,34.66,1),{profile:'elevated'}],[P(X-5,34.66,1),P(X-10,43.3,0),{profile:'ramp'}],
  [P(X-10,43.3),P(X-17,52.5),{control:P(X-12.5,47.63)}],[P(X-17,52.5),P(X-22,57.5),{}],[P(X-22,57.5),P(X-29,north),{}]];
}
export function buildHighwayInterchangeScenario(engine,state,{connectors=true}={}){
 const log=[],step=(what,r)=>{if(r.error)throw new Error(what+': '+r.error);log.push(what);return r;};
 const {y:Y,spacing,x:X,deckHeight:h}=HIGHWAY_CROSS,cx=X+spacing/2,north=Y-spacing/2,south=Y+spacing/2;
 for(let x=2;x<122;x+=12)step('highway '+x,commitNativeHighwayPair(state,P(x,Y),P(x+12,Y),spacing,2));
 for(const [name,a,b] of [['southbound viaduct',P(X,4),P(X,124)],['northbound viaduct',P(X+spacing,124),P(X+spacing,4)]]){
  const pa={...a,z:h},pb={...b,z:h},plan=deckLandingSteps(pa,pb,pa,pb,h);if(plan.error)throw new Error(name+': '+plan.error);
  step(name,runDeckLandingSteps(state,plan.steps,engine.buildNativeConnection,{section:'highway',lanes:2}));
 }
 if(!connectors)return log;
 const map=(chain,f,reverse)=>{const m=chain.map(([a,b,o])=>[f(a),f(b),{...o,...(o.control?{control:f(o.control)}:{})}]);return reverse?m.reverse().map(([a,b,o])=>[b,a,o]):m;};
 const reflect=p=>P(p.x,2*Y-p.y,p.z),turn=p=>P(2*cx-p.x,2*Y-p.y,p.z),same=p=>p,outer=cloverTemplate();
 // Each quadrant: its right-turn connector, then its left-turn loop
 // (picked as the player would: the carriageway left, the one joined).
 const quadrants=[['north-west',same,false,P(40,north),P(X,40,h)],['south-west',reflect,true,P(X,90,h),P(40,south)],
  ['south-east',turn,false,P(90,south),P(X+spacing,90,h)],['north-east',p=>turn(reflect(p)),true,P(X+spacing,40,h),P(90,north)]];
 for(const [label,f,reverse,from,to] of quadrants){
  const pieces=map(outer,f,reverse),order=pieces[0][0].z===h?pieces:pieces.slice().reverse();
  for(const [a,b,o] of order)step(label+' right turn '+pieces.indexOf(order.find(v=>v[0]===a)),engine.buildNativeConnection(state,a,b,{section:'street',direction:'forward',...o}));
  const loop=planCloverLoop(state.roadTopology.nativeLinks,from,to);if(loop.error)throw new Error(label+' left loop: '+loop.error);
  for(const s of loop.steps)step(label+' left loop '+s.kind,engine.buildNativeConnection(state,s.from,s.to,s.options));
 }
 return log;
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
