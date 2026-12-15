import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {detectNativeBlocks} from './native-blocks.mjs';
import {lotBuildingShape,validBuildingShape,nativeBuildingFootprint,nativeBuildingAppearance,nativeBuildingTop,rectangleCorners} from './native-building-shape.mjs';
import {nativeRoadObstacles} from './construction-space.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
const p=(x,y,z=0)=>({x,y,z});
const area=q=>q.reduce((s,v,i)=>{const w=q[(i+1)%q.length];return s+v.x*w.y-w.x*v.y;},0)/2;
const inside=(pt,q)=>q.every((v,i)=>{const w=q[(i+1)%q.length];return (w.x-v.x)*(pt.y-v.y)-(w.y-v.y)*(pt.x-v.x)>=-1e-9;});
{
 // A lot shape shrinks with setbacks, stays inside the lot and grows with density.
 const lot={zone:'residential',corner:false,polygon:[p(0,0),p(2,0),p(2,3),p(0,3)],frontEdges:[0]};
 const low=lotBuildingShape(lot,1),high=lotBuildingShape(lot,3);
 assert.ok(validBuildingShape(low)&&validBuildingShape(high));
 for(const v of [...low,...high])assert.ok(inside(v,lot.polygon));
 assert.ok(area(high)>area(low),'denser buildings use more of the lot');
 // Clockwise lots are normalized.
 assert.ok(validBuildingShape(lotBuildingShape({...lot,polygon:[...lot.polygon].reverse()},2)));
 assert.equal(validBuildingShape([p(0,0),p(1,0),p(0,1)]),false);
 assert.equal(nativeBuildingFootprint({x:1,y:1,width:1,depth:1,angle:0}).length,4);
 assert.deepEqual(nativeBuildingFootprint({x:1,y:1,width:1,depth:1,shape:low}),low);
 assert.equal(rectangleCorners({x:0,y:0,width:2,depth:2}).length,4);
}
{
 const legacy=nativeBuildingAppearance({kind:'home'}),tall=nativeBuildingAppearance({id:'nb:9',kind:'shop',density:3});
 assert.equal(legacy.legacy,true);assert.ok(tall.height>nativeBuildingAppearance({id:'nb:9',kind:'shop',density:1}).height);
 assert.ok(nativeBuildingTop({id:'nb:9',kind:'shop',density:3})>nativeBuildingTop({kind:'shop'}));
}
const e=createEngine(128),s=e.fresh('building-shape');
for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
s.money=1e7;initializeWorldTerrain(s);
const B=(a,b,o)=>{const r=e.buildNativeConnection(s,a,b,o);assert.equal(r.error,null,r.error);return r;};
const r1=B(p(10,10),p(22,10)),r2=B(r1.to,p(22,22)),r3=B(r2.to,p(10,22));B(r3.to,r1.from);
const block=detectNativeBlocks(s)[0];
const zoned=e.buildNativeBlockLots(s,block.id,{zone:'commercial'});assert.equal(zoned.error,null);
const costs=[];
for(const [i,lot] of zoned.parcels.entries()){
 const density=i%3+1,money=s.money,r=e.buildParcelBuilding(s,lot.id,{density});
 assert.equal(r.error,null,r.error);
 const b=s.nativeBuildings.at(-1);
 assert.equal(b.density,density);assert.ok(validBuildingShape(b.shape),'lot-fitted shape stored');
 for(const v of b.shape)assert.ok(inside(v,lot.polygon.length&&area(lot.polygon)<0?[...lot.polygon].reverse():lot.polygon));
 assert.deepEqual(nativeRoadObstacles(s,b.shape),[]);
 costs.push({density,unit:(money-s.money)/area(b.shape)});
}
assert.ok(s.nativeBuildings.length>=16);
const unit=d=>costs.find(c=>c.density===d).unit;
assert.ok(unit(3)>unit(2)&&unit(2)>unit(1),'cost per area scales with density');
const volumes=s.nativeBuildings.filter(b=>{const hit=nativeWorldVolumes(s).queryPrism({polygon:b.shape,zMin:b.elevation/3+.2,zMax:b.elevation/3+.3}).find(v=>v.id===b.id);return hit&&hit.zMax>=b.elevation/3+nativeBuildingTop(b);});
assert.equal(volumes.length,s.nativeBuildings.length,'world volumes follow the lot shape and full height');
const reloaded=e.migrate(JSON.parse(JSON.stringify(s)));
assert.equal(reloaded.nativeBuildings.length,s.nativeBuildings.length);
assert.ok(reloaded.nativeBuildings.every(b=>validBuildingShape(b.shape)&&b.density>=1&&b.density<=3));
console.log(`Lot buildings: setbacks, density, cost, ${volumes.length} volumes and persistence passed`);
