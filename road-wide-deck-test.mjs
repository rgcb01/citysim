import assert from 'node:assert/strict';
import {createEngine,migrate} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {commitNativeHighwayPair,planNativeConnection} from './road-native.mjs';
import {deckLandingSteps,runDeckLandingSteps} from './road-deck-landing.mjs';
import {nativeSection} from './road-cross-section.mjs';
import {nativeLaneNetwork} from './road-native-lanes.mjs';
const P=(x,y,z=0)=>({x,y,z});
const e=createEngine(128),s=e.fresh('wide-decks');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e9;initializeWorldTerrain(s);
for(let x=10;x<106;x+=12)assert.equal(commitNativeHighwayPair(s,P(x,64),P(x+12,64),1.6,2).error,null);
const land=(a,b,h,base)=>{const pa={...a,z:h},pb={...b,z:h},st=deckLandingSteps(pa,pb,pa,pb,h);return st.error?st:runDeckLandingSteps(s,st.steps,e.buildNativeConnection,base);};
const piecesOf=r=>r.results.map(v=>s.roadTopology.nativeLinks.find(l=>l.id===v.id));
// Bridges keep the chosen cross section, ramps included.
for(const [x,section] of [[40,'avenue'],[56,'arterial'],[30,'boulevard']]){
 const r=land(P(x,46),P(x,82),1.5,{section});assert.equal(r.error,null,section+': '+r.error);
 assert.ok(piecesOf(r).every(l=>l.section===section&&l.profile),section);
}
// Wider is dearer: the same bridge as a street costs less than an arterial.
const cost=section=>{const c=JSON.parse(JSON.stringify(s)),pa=P(70,46,1.5),pb=P(70,82,1.5),st=deckLandingSteps(pa,pb,pa,pb,1.5);return runDeckLandingSteps(c,st.steps,e.buildNativeConnection,{section}).cost;};
assert.ok(cost('arterial')>cost('street')*1.5);
// One-way flyover (diagonal), for ramps that cross a carriageway.
const fly=land(P(70,46),P(80,82),1.5,{section:'street',direction:'forward'});assert.equal(fly.error,null,fly.error);
assert.ok(piecesOf(fly).every(l=>l.direction==='forward'));
// Highway over highway: a 2+2 viaduct with its own ramps.
for(const [a,b] of [[P(90,40),P(90,88)],[P(91.6,88),P(91.6,40)]]){const r=land(a,b,2,{section:'highway',lanes:2});assert.equal(r.error,null,r.error);assert.ok(piecesOf(r).every(l=>l.section==='highway'&&l.lanes===2&&l.direction==='forward'));}
// Lanes run over decks and ramps, at deck height.
const net=nativeLaneNetwork(s.roadTopology.nativeLinks),deck=s.roadTopology.nativeLinks.find(l=>l.profile==='elevated'&&l.section==='highway');
const lanes=[...net.lanes.values()].filter(l=>l.edge===deck.id);assert.equal(lanes.length,nativeSection(deck).lanes);assert.ok(lanes.every(l=>l.sample(.5).z>=2-1e-9));
// Save and load keep sections, direction and lanes of every deck piece.
const before=s.roadTopology.nativeLinks.filter(l=>l.profile),after=migrate(JSON.parse(JSON.stringify(s))).roadTopology.nativeLinks.filter(l=>l.profile);
assert.deepEqual(after.map(l=>[l.id,l.section,l.direction,l.lanes]),before.map(l=>[l.id,l.section,l.direction,l.lanes]));
// Bored tunnels still use Street only.
assert.match(planNativeConnection(s,P(5,5,-2),P(9,5,-2),{profile:'tunnel',section:'avenue'}).error,/tunnels currently use Street/);
console.log('Wide decks: avenue/arterial/boulevard bridges, one-way flyovers, highway viaduct, lanes at height, persistence');
