import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {deckLandingSteps,runDeckLandingSteps,landingRun} from './road-deck-landing.mjs';
const fresh=()=>{const e=createEngine(128),s=e.fresh('deck-landing');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e7;initializeWorldTerrain(s);return {e,s};};
for(const h of [1,1.5,2,3]){
 const {e,s}=fresh(),a={x:10,y:30,z:h},b={x:10+2*landingRun(h)+6,y:30,z:h};
 const plan=deckLandingSteps(a,b,a,b,h);assert.equal(plan.error,undefined,plan.error);
 const r=runDeckLandingSteps(s,plan.steps,(st,f,t,o)=>e.buildNativeConnection(st,f,t,o));
 assert.equal(r.error,null,'h='+h+': '+r.error);
 const links=s.roadTopology.nativeLinks,nodes=new Map(s.roadTopology.freeNodes.map(n=>[n.id,n]));
 assert.equal(links.filter(l=>l.profile==='ramp').length,2,'one ramp per end');
 // Both ground ends sit on the clicked ground points; the deck is at +h.
 const zs=links.flatMap(l=>[l.points[0].z,l.points[3].z]);
 assert.ok(Math.abs(Math.min(...zs))<1e-9&&Math.abs(Math.max(...zs)-h)<1e-9);
 for(const end of [a,b])assert.ok([...nodes.values()].some(n=>Math.hypot(n.x-end.x,n.y-end.y)<1e-9&&Math.abs(n.z)<1e-9),'lands on the ground point');
 // One connected path: every interior node joins exactly two links.
 const degree=new Map();for(const l of links)for(const n of [l.from,l.to])degree.set(n,(degree.get(n)||0)+1);
 assert.equal([...degree.values()].filter(d=>d===1).length,2);
 // A ground street continues from the landing.
 const ground=[...nodes.values()].find(n=>Math.hypot(n.x-a.x,n.y-a.y)<1e-9);
 assert.equal(e.buildNativeConnection(s,{x:4,y:30,z:0},ground.id,{section:'street'}).error,null);
}
// Too short: a clear message with the required length.
assert.match(deckLandingSteps({x:0,y:0,z:1.5},{x:10,y:0,z:1.5},{x:0,y:0,z:1.5},{x:10,y:0,z:1.5},1.5).error,/at least 28\.3 u/);
// Ending on an existing deck lands only the free end.
{
 const {e,s}=fresh(),deck=e.buildNativeConnection(s,{x:40,y:30,z:1.5},{x:48,y:30,z:1.5},{profile:'elevated'});
 const a={x:20,y:30,z:1.5},pb=s.roadTopology.freeNodes.find(n=>n.id===deck.from);
 const plan=deckLandingSteps(a,deck.from,a,pb,1.5,{landA:true,landB:false});
 const r=runDeckLandingSteps(s,plan.steps,(st,f,t,o)=>e.buildNativeConnection(st,f,t,o));
 assert.equal(r.error,null,r.error);assert.equal(s.roadTopology.nativeLinks.filter(l=>l.profile==='ramp').length,1);
}
console.log('Bridge landings: decks drawn from the ground get ramps and rising approaches automatically');
// Uneven ground: the deck stays level over the higher landing.
{
 const a={x:10,y:30,z:1.5},b={x:50,y:30,z:2.5},plan=deckLandingSteps(a,b,a,b,1.5);
 const deck=plan.steps.filter(s=>s.role==='deck');assert.ok(deck.every(s=>(s.to.z??2.5)===2.5));
 assert.ok(plan.steps.filter(s=>s.role==='approach').length>=1);
}
console.log('Bridge landings: uneven ground keeps a level deck');
