import assert from 'node:assert/strict';
import {createEngine,migrate} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {commitNativeHighwayPair} from './road-native.mjs';
import {deckLandingSteps,runDeckLandingSteps} from './road-deck-landing.mjs';
import {planCloverLoop,runCloverLoop,LOOP} from './road-clover-loop.mjs';
import {buildHighwayInterchangeScenario,nativeDriveRoute,HIGHWAY_CROSS} from './road-interchange-scenario.mjs';
const P=(x,y,z=0)=>({x,y,z});
const world=()=>{const e=createEngine(128),s=e.fresh('loops');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e9;initializeWorldTerrain(s);return {e,s};};
const {y:Y,spacing,x:X,deckHeight:h}=HIGHWAY_CROSS,sb=X,nb=X+spacing,wb=Y-spacing/2,eb=Y+spacing/2;
const {e,s}=world();buildHighwayInterchangeScenario(e,s,{connectors:false});
const links=()=>s.roadTopology.nativeLinks;
// Picks that cannot make a left-turn loop explain why.
assert.match(planCloverLoop(links(),P(40,wb),P(nb,40,h)).error,/right turn/,'westbound → northbound is a right turn');
assert.match(planCloverLoop(links(),P(40,wb),P(40,eb)).error,/right angle/,'parallel carriageways');
assert.match(planCloverLoop(links(),P(20,20),P(sb,40,h)).error,/pick the highway/,'nothing picked');
// All four loops of a cloverleaf from the bare crossing, picked as a
// player does: the carriageway traffic leaves, then the one it joins.
const loops=[['westbound → southbound',P(40,wb),P(sb,40,h),true],['southbound → eastbound',P(sb,90,h),P(40,eb),false],
 ['eastbound → northbound',P(90,eb),P(nb,90,h),true],['northbound → westbound',P(nb,40,h),P(90,wb),false]];
for(const [name,from,to,climbing] of loops){
 const plan=planCloverLoop(links(),from,to);assert.equal(plan.error,null,name+': '+plan.error);
 assert.equal(plan.climbing,climbing,name+' direction');assert.equal(plan.radius,LOOP.radius,name+' radius');assert.equal(plan.steps.length,5);
 const r=runCloverLoop(s,plan,e.buildNativeConnection);assert.equal(r.error,null,name+': '+r.error);
}
const kinds=id=>{const l=links().find(v=>v.id===id.split(':').slice(0,2).join(':'));return l.section==='highway'?'H':l.profile?l.profile[0]:'s';};
for(const [name,a,b] of [['westbound → southbound',P(122,wb),P(sb,124)],['southbound → eastbound',P(sb,4),P(122,eb)],['eastbound → northbound',P(2,eb),P(nb,4)],['northbound → westbound',P(nb,124),P(2,wb)]]){
 const route=nativeDriveRoute(links(),a,b);assert.ok(route,name);
 assert.match(route.map(kinds).join(''),/^H+[se]{1}[ers]{3}[se]H+$/,name+' runs through one loop');
}
// Through traffic is unaffected, and the loop pieces stay within 12%.
for(const [a,b] of [[P(sb,4),P(sb,124)],[P(122,wb),P(2,wb)]])assert.ok(nativeDriveRoute(links(),a,b));
for(const l of links().filter(l=>l.section!=='highway')){const [a,,,b]=l.points;assert.ok(Math.abs(b.z-a.z)/Math.hypot(b.x-a.x,b.y-a.y)<=.12+1e-9,'grade of '+l.id);}
// A second loop for the same turn has no room: the plan says why.
const again=planCloverLoop(links(),P(40,wb),P(sb,40,h));assert.ok(again.error||runCloverLoop(JSON.parse(JSON.stringify(s)),again,e.buildNativeConnection).error,'duplicate loop refused');
// Higher decks get a wider loop that keeps the grade.
{
 const {e,s}=world();
 for(let x=2;x<122;x+=12)assert.equal(commitNativeHighwayPair(s,P(x,Y),P(x+12,Y),spacing,2).error,null);
 const pa=P(X,4,3),pb=P(X,124,3),plan=deckLandingSteps(pa,pb,pa,pb,3);
 assert.equal(runDeckLandingSteps(s,plan.steps,e.buildNativeConnection,{section:'highway',lanes:2}).error,null);
 const loop=planCloverLoop(s.roadTopology.nativeLinks,P(40,wb),P(sb,40,3));assert.equal(loop.error,null,loop.error);assert.ok(loop.radius>LOOP.radius,'wider loop for +3');
 assert.equal(runCloverLoop(s,loop,e.buildNativeConnection).error,null);
 assert.ok(nativeDriveRoute(s.roadTopology.nativeLinks,P(122,wb),P(sb,124)),'left turn onto the +3 viaduct');
}
// A highway access may leave across a joint of the carriageway's
// segments (the gore rule replaces the clearance test there).
{
 const {e,s}=world();
 for(const x of [2,14])assert.equal(commitNativeHighwayPair(s,P(x,Y),P(x+12,Y),spacing,2).error,null);
 const a=P(14.9,wb),b=P(14.9-5*Math.cos(Math.PI/6),wb-5*Math.sin(Math.PI/6)),r=e.buildNativeConnection(s,a,b,{section:'street'});
 assert.equal(r.error,null,r.error);assert.equal(r.access,'exit');
}
// Saved and loaded with the loops.
const saved=migrate(JSON.parse(JSON.stringify(s))).roadTopology.nativeLinks;
assert.equal(saved.length,links().length);assert.equal(saved.filter(l=>l.profile==='ramp'&&l.section!=='highway').length,4);
console.log('Cloverleaf loops: four loops from two clicks each, left turns through the loops, grade-keeping radius for higher decks, exits across carriageway joints, persistence ('+links().length+' links)');
