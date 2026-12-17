import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain,createWorldSurface} from './world-space.mjs';
import {deckLandingSteps,runDeckLandingSteps} from './road-deck-landing.mjs';
// A valley across y=64; bridges span it and land their ramps on the sloping banks.
const world=(G,cross=0,bump=()=>0)=>{const e=createEngine(128),s=e.fresh('slope');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1e9;initializeWorldTerrain(s);
 const step=s.size+1;for(let y=0;y<=s.size;y++)for(let x=0;x<=s.size;x++)s.worldTerrain.heights[y*step+x]=G*Math.abs(y-64)+cross*x+bump(y);s.worldTerrain.revision=(s.worldTerrain.revision||0)+1;
 return {e,s,surf:createWorldSurface(s)};};
const span=({e,s,surf},x,base={},h=1.5)=>{const gz=(x,y)=>surf.sample(x,y).z,a={x,y:44,z:gz(x,44)+h},b={x,y:84,z:gz(x,84)+h},st=deckLandingSteps(a,b,a,b,h);return st.error?st:runDeckLandingSteps(s,st.steps,e.buildNativeConnection,base);};
for(const [G,cross] of [[.03,0],[.06,0],[.06,.05],[.12,0],[.2,0]]){
 const w=world(G,cross),r=span(w,40);assert.equal(r.error,null,`G ${G} cross ${cross}: ${r.error}`);
 const links=w.s.roadTopology.nativeLinks,ramps=links.filter(l=>l.profile==='ramp');assert.ok(ramps.length>=2,'ramps on both banks');
 // Every ramp foot sits on the terrain, not on an artificial level plate.
 for(const l of ramps){const low=[l.points[0],l.points[3]].sort((p,q)=>p.z-q.z)[0];assert.ok(Math.abs(low.z-w.surf.sample(low.x,low.y).z)<1e-6,'foot on ground');}
}
// Wider sections land on slopes too.
for(const section of ['avenue']){const w=world(.06),r=span(w,40,{section});assert.equal(r.error,null,section+': '+r.error);}
{const w=world(.06),r=span(w,40,{section:'highway',lanes:2,direction:'forward'});assert.equal(r.error,null,'highway: '+r.error);}
// A small hump under the ramp is a shallow cut; a ridge rising into it is refused with a reason.
{const r=span(world(.06,0,y=>y>=46&&y<=49?.25:0),40);assert.equal(r.error,null,'shallow cut: '+r.error);}
{const r=span(world(.06,0,y=>y>=46&&y<=49?1.2:0),40);assert.match(r.error||'',/cut into the slope/);}
// Ground falling away too fast would need retaining walls over RAMP_MAX_WALL.
{const r=span(world(.06,0,y=>y>=47&&y<=52?-3:0),40);assert.match(r.error||'',/too tall/);}
// A graded street continues from the ramp foot down the slope.
{const w=world(.06),r=span(w,40);assert.equal(r.error,null);const gz=(x,y)=>w.surf.sample(x,y).z,low=w.s.roadTopology.nativeLinks.filter(l=>l.profile==='ramp').flatMap(l=>[l.points[0],l.points[3]]).sort((p,q)=>p.y-q.y)[0];
 const g=w.e.buildNativeConnection(w.s,{...low},{x:low.x,y:low.y-10,z:gz(low.x,low.y-10)},{section:'street'});assert.equal(g.error,null,'graded continuation: '+g.error);}
console.log('Bridge ramps land on sloped banks with retaining walls; steep banks refuse with a reason; graded streets continue from ramp feet');
