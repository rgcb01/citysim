import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {detectNativeBlocks} from './native-blocks.mjs';
import {insetPolygon} from './native-block-lots.mjs';
import {nativeRoadObstacles} from './construction-space.mjs';
const p=(x,y,z=0)=>({x,y,z});
const area=q=>q.reduce((s,v,i)=>{const w=q[(i+1)%q.length];return s+v.x*w.y-w.x*v.y;},0)/2;
{
 // Short segments near corners must not invert the inset outline.
 const square=[p(0,0),p(.2,0),p(10,0),p(10,8),p(0,8),p(0,.3)],inset=insetPolygon(square,square.map(()=>.5));
 assert.ok(inset.every(v=>v.x>=.5-1e-9&&v.x<=9.5+1e-9&&v.y>=.5-1e-9&&v.y<=7.5+1e-9));
 assert.ok(Math.abs(area(inset)-9*7)<1e-6);
}
const e=createEngine(128),s=e.fresh('block-lots');
for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
s.money=1e7;initializeWorldTerrain(s);
const B=(a,b,o)=>{const r=e.buildNativeConnection(s,a,b,o);assert.equal(r.error,null,r.error);return r;};
const node=(x,y)=>s.roadTopology.freeNodes.find(n=>Math.hypot(n.x-x,n.y-y)<1e-6).id;
const r1=B(p(10,10),p(20,10)),r2=B(r1.to,p(20,18)),r3=B(r2.to,p(10,18));B(r3.to,r1.from);
B(p(15,10),p(15,18));
B(node(20,10),p(28,14),{control:p(26,9)});B(node(28,14),node(20,18),{control:p(26,19)});
B(p(30,10),p(42,10),{section:'avenue'});B(node(42,10),p(42,22));B(node(42,22),p(30,22));B(node(30,22),node(30,10));
const blocks=detectNativeBlocks(s);
assert.equal(blocks.length,4);
for(const b of blocks)assert.equal(b.owners.length,b.polygon.length);
const big=blocks.find(b=>Math.abs(b.area-144)<1e-6),curved=blocks.find(b=>b.roadIds.length===3&&b.area>45);
{
 const plan=e.planNativeBlockLots(s,big.id,{zone:'commercial'});
 assert.equal(plan.error,null);assert.equal(plan.lots.filter(l=>l.corner).length,4,'one corner lot per right-angle corner');
 assert.ok(plan.lots.length>=16);
 for(const lot of plan.lots){
  assert.equal(lot.polygon.length,4);
  assert.deepEqual(nativeRoadObstacles(s,lot.polygon),[],'lots stay clear of every road footprint');
 }
 // The wider avenue side keeps a larger setback than the street sides.
 const avenueLots=plan.lots.filter(l=>!l.corner&&s.roadTopology.nativeLinks.find(v=>v.id===l.roadId)?.section==='avenue');
 assert.ok(avenueLots.length>0&&avenueLots.every(l=>Math.min(l.polygon[0].y,l.polygon[1].y)>10+.48+.13));
 const east=plan.lots.filter(l=>!l.corner&&Math.max(...l.polygon.map(v=>v.x))>40);
 assert.ok(east.length>0&&east.every(l=>Math.abs(Math.max(...l.polygon.map(v=>v.x))-(42-.27-.13-.15))<1e-6),'street sides keep the street setback');
}
{
 const plan=e.planNativeBlockLots(s,curved.id,{zone:'residential'});
 assert.equal(plan.error,null);assert.ok(plan.lots.length>=5,'curved frontage receives fanned lots');
}
{
 const first=e.buildNativeBlockLots(s,big.id,{zone:'commercial'});assert.equal(first.error,null);
 const count=s.nativeParcels.length;
 const built=e.buildParcelBuilding(s,first.parcels[0].id);assert.equal(built.error,null);
 // Rezoning replaces vacant lots, keeps the built one and never overlaps it.
 const again=e.buildNativeBlockLots(s,big.id,{zone:'residential'});assert.equal(again.error,null);
 assert.equal(again.replaced.length,count-1);
 assert.ok(s.nativeParcels.some(v=>v.id===first.parcels[0].id&&v.zone==='commercial'));
 const reloaded=e.migrate(JSON.parse(JSON.stringify(s)));
 assert.equal(reloaded.nativeParcels.length,s.nativeParcels.length);assert.equal(reloaded.nativeBuildings.length,1);
}
console.log('Block lots: inset cleanup, corner kites, mixed road setbacks, curved frontage, rezoning and persistence passed');
