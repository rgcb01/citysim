// Automatic bridge landings, like city builders' elevated roads: a deck
// drawn at +h from a free ground point comes down to that point through a
// ramp (ground to +1) and, for higher decks, a rising elevated approach.
// Pure planning: returns ordered build steps; the deck is built first
// because a ramp must end on an existing deck node.
export const LANDING_GRADE=.11,RAMP_RISE=1,MAX_PIECE=12;
const lerp=(a,b,u,z)=>({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z});
export function landingRun(h){return h/LANDING_GRADE;}
// a,b: endpoint refs (node id strings or points at deck height);
// pa,pb: their resolved points; landA/landB: whether that end lands.
export function deckLandingSteps(a,b,pa,pb,h,{landA=true,landB=true}={}){
 const D=Math.hypot(pb.x-pa.x,pb.y-pa.y);if(D<1e-6)return {error:'Bridge needs two distinct ends'};
 // A level deck at +h over the higher landing; each approach climbs from
 // its own ground. A deck end on an existing node keeps that node's level.
 const gA=pa.z-h,gB=pb.z-h,H=!landA?pa.z:!landB?pb.z:Math.max(pa.z,pb.z);
 const runA=landA?landingRun(H-gA):0,runB=landB?landingRun(H-gB):0,need=runA+runB+1;
 if(D<need)return {error:'Bridge too short for its ramps at +'+h+': draw at least '+need.toFixed(1)+' u from ground to ground, or start on an existing deck'};
 if(landA&&H-gA<RAMP_RISE-1e-9||landB&&H-gB<RAMP_RISE-1e-9)return {error:'Deck too low for automatic ramps'};
 const steps=[],at=(d,z)=>lerp(pa,pb,d/D,z);
 const startD=runA,endD=D-runB;
 // Deck, split into equal straight pieces (sloped only between two
 // existing deck nodes of different level, which the engine checks).
 const deckN=Math.max(1,Math.ceil((endD-startD)/MAX_PIECE-1e-9)),zA=landA?H:pa.z,zB=landB?H:pb.z;
 for(let i=0;i<deckN;i++){
  const u=(i+1)/deckN,from=i?{step:steps.length-1,end:'to'}:landA?at(startD,H):a;
  const to=i===deckN-1&&!landB?b:at(startD+(endD-startD)*u,zA+(zB-zA)*u);
  steps.push({from,to,profile:'elevated',role:'deck'});
 }
 const deckFirst=0,deckLast=steps.length-1;
 const approach=(atStart,g)=>{
  // Distances measured from this end toward the deck.
  const rise=H-g,dist=d=>atStart?d:D-d,rampRun=RAMP_RISE/LANDING_GRADE,riseRun=landingRun(rise)-rampRun,riseN=riseRun>1e-6?Math.max(1,Math.ceil(riseRun/MAX_PIECE-1e-9)):0;
  let high={step:atStart?deckFirst:deckLast,end:atStart?'from':'to'};
  for(let i=riseN;i>=1;i--){
   const d=rampRun+riseRun*(i-1)/riseN,z=g+RAMP_RISE+(rise-RAMP_RISE)*(i-1)/riseN,low=at(dist(d),z);
   steps.push(atStart?{from:low,to:high,profile:'elevated',role:'approach'}:{from:high,to:low,profile:'elevated',role:'approach'});
   high={step:steps.length-1,end:atStart?'from':'to'};
  }
  const ground=atStart?(typeof a==='string'?a:{...pa,z:g}):(typeof b==='string'?b:{...pb,z:g});
  steps.push(atStart?{from:ground,to:high,profile:'ramp',role:'ramp'}:{from:high,to:ground,profile:'ramp',role:'ramp'});
 };
 if(landA)approach(true,gA);
 if(landB)approach(false,gB);
 return {steps,run:Math.max(runA,runB)};
}
// Executes steps with any build function (engine or validation clone).
// base: the road's own options (section, direction, lanes) for every piece.
export function runDeckLandingSteps(target,steps,build,base={}){
 const results=[];let cost=0;
 for(const s of steps){
  const ref=v=>v&&typeof v==='object'&&'step' in v?results[v.step][v.end]:v;
  const r=build(target,ref(s.from),ref(s.to),{...base,profile:s.profile});
  if(r.error)return {error:(s.role==='ramp'?'Ramp: ':s.role==='approach'?'Bridge approach: ':'Bridge deck: ')+r.error,cost:0};
  results.push(r);cost+=r.cost||0;
 }
 return {...results[0],error:null,cost,pieces:steps.length,results};
}
