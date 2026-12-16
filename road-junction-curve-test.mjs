import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {commitNativeRoundabout} from './road-native.mjs';
import {nativeJunctionGeometry,nativeJunctionOutline} from './road-native-junctions.mjs';
// Roundabout entries: the hub outline follows the curved ring curbs, so
// there is no notch on the outer curb and no bulge into the island.
const e=createEngine(128),s=e.fresh('junction-curve');
for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
s.money=1e7;initializeWorldTerrain(s);
const c={x:40,y:40,z:0},R=2.2,w=.27;
assert.equal(commitNativeRoundabout(s,c,R,'street').error??null,null);
const r=e.buildNativeConnection(s,{x:46,y:40,z:0},{x:c.x+R,y:40,z:0},{section:'street'});assert.equal(r.error,null,r.error);
const links=s.roadTopology.nativeLinks,{hubs}=nativeJunctionGeometry(links);
const hub=hubs.find(h=>Math.hypot(h.center.x-c.x-R,h.center.y-c.y)<1e-6);assert.ok(hub,'entry hub');
assert.ok(hub.arms.some(a=>!a.straight),'ring arms are curved');
for(const extra of [0,.13]){
 const outline=nativeJunctionOutline(hub,extra),polar=outline.map(p=>({d:Math.hypot(p.x-c.x,p.y-c.y),a:Math.atan2(p.y-c.y,p.x-c.x)}));
 for(const {d} of polar)assert.ok(d>=R-w-extra-.006,'no bulge into the island ('+d.toFixed(3)+')');
 // The mouth points, furthest round the ring on each side, sit on the
 // ring curbs, so the hub meets the ring ribbon without a step.
 for(const side of [-1,1]){
  const far=Math.max(...polar.map(p=>p.a*side));
  for(const p of polar.filter(p=>p.a*side>=far-.01))assert.ok(Math.min(Math.abs(p.d-(R+w+extra)),Math.abs(p.d-(R-w-extra)))<.006,'mouth meets the ring curb (d='+p.d.toFixed(3)+')');
 }
}
console.log('Junction outline follows curved arms: roundabout entries without curb notches');
