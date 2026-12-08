import assert from 'node:assert/strict';
import {nativeJunctionGeometry,nativeTaperSection} from './road-native-junctions.mjs';
import {nativeSection,nativeRoadReserve} from './road-cross-section.mjs';
import {nativeLaneNetwork} from './road-native-lanes.mjs';
import {nativeLaneMotionPlan} from './road-native-lane-motion.mjs';
import {makeMotionCurve,sampleMotionCurve} from './road-motion.mjs';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
const p=(x,y,z=0)=>({x,y,z});
const edge=(id,from,to,a,b,section,direction)=>({id,from,to,section,direction,points:[a,p((2*a.x+b.x)/3,(2*a.y+b.y)/3),p((a.x+2*b.x)/3,(a.y+2*b.y)/3),b]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const wide=edge('w','a','j',p(4,8),p(10,8),'arterial'),narrow=edge('n','j','b',p(10,8),p(16,8),'street');
{
 const links=[wide,narrow],g=nativeJunctionGeometry(links),t=g.tapers.get('w')[0],s=nativeSection(wide);
 assert.equal(g.hubs[0].taper,t);assert.ok(!g.tapers.has('n'));
 near(t.distance,2.16);near(g.trims.get('w').end,t.t);
 near(nativeTaperSection(s,[t],p(10,8)).halfWidth,.27);
 near(nativeTaperSection(s,[t],p(10-t.distance/2,8)).halfWidth,.54);
 near(nativeTaperSection(s,[t],p(10-t.distance/2,8)).median,.09);
 near(nativeTaperSection(s,[t],p(4,8)).halfWidth,.81);
 const network=nativeLaneNetwork(links);
 assert.equal(network.connections.length,6);
 for(const connector of network.connections){
  const curve=makeMotionCurve(connector.points);
  for(let i=0;i<=100;i++){
   const v=sampleMotionCurve(curve,i/100),section=nativeTaperSection(s,[t],v.x<=10?p(v.x,8):p(10,8));
   assert.ok(Math.abs(v.y-8)+.075<=section.halfWidth+1e-6);
   assert.ok(section.halfWidth+.13<=nativeRoadReserve(wide)+1e-6);
   assert.ok(Math.abs(v.y-8)-.075>=section.median/2-1e-6);
  }
 }
 const transition=(edge,reverse,t0,t1,length)=>({lanePieces:[{edge,reverse,t0,t1,length}]});
 const full=nativeLaneMotionPlan(network,[transition('w',false,0,1,6),transition('n',false,0,1,6)],0);
 assert.ok(full);const a=sampleMotionCurve(full.motions[0],1),b=sampleMotionCurve(full.motions[1],0);near(a.x,b.x);near(a.y,b.y);
 assert.equal(nativeLaneMotionPlan(network,[transition('w',false,.95,1,.3)],0),null);
}
{
 const reversed=edge('r','j','a',p(10,8),p(4,8),'arterial'),g=nativeJunctionGeometry([reversed,narrow]);
 assert.ok(g.tapers.get('r')[0].atStart);near(g.trims.get('r').start,.36);
 const curve={...wide,points:[wide.points[0],p(6,9),wide.points[2],wide.points[3]]};
 assert.equal(nativeJunctionGeometry([curve,narrow]).tapers.size,0);
 const incompatible={...narrow,direction:'forward'};assert.equal(nativeJunctionGeometry([wide,incompatible]).tapers.size,0);
 const third=edge('third','j','c',p(10,8),p(10,14),'street');
 assert.equal(nativeJunctionGeometry([wide,narrow,third]).tapers.size,0);
}
{
 const e=createEngine(24),s=e.fresh('native-taper');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const a=e.buildNativeConnection(s,p(4,8),p(10,8),{section:'arterial'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(16,8),{section:'street'});assert.equal(b.error,null,b.error);
 const check=state=>{const g=nativeJunctionGeometry(state.roadTopology.nativeLinks);assert.equal(g.tapers.size,1);near(g.tapers.get(a.id)[0].targetWidth,.27);};
 check(s);const loaded=e.migrate(JSON.parse(JSON.stringify(s)));check(loaded);
 assert.ok(e.removeNativeConnection(loaded,b.id));assert.equal(nativeJunctionGeometry(loaded.roadTopology.nativeLinks).tapers.size,0);
}
console.log('Native width tapers: geometry, lane envelope, reverse alignment, persistence and removal passed');
