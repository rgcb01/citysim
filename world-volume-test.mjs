import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';

import {createWorldVolumeIndex,nativeWorldVolumes,nativeBuildingHeight} from './world-volumes.mjs';
{
 const index=createWorldVolumeIndex(),poly=(x,y)=>[{x,y},{x:x+2,y},{x:x+2,y:y+2},{x,y:y+2}];
 const p=poly(7,7);
 index.setPrism('surface',{polygon:p,zMin:0,zMax:1});
 index.setPrism('tunnel',{polygon:p,zMin:-3,zMax:-2});
 index.setPrism('elevated',{polygon:p,zMin:3,zMax:4});
 const q=(zMin,zMax,extra={})=>index.queryPrism({polygon:p,zMin,zMax,...extra}).map(v=>v.id);
 assert.deepEqual(q(0,.5),['surface']);
 assert.deepEqual(q(-2.8,-2.2),['tunnel']);
 assert.deepEqual(q(3.1,3.5),['elevated']);
 assert.deepEqual(q(1,2),[]);
 assert.deepEqual(q(1,2,{clearance:.1}),['surface']);
 assert.deepEqual(q(-4,5),['elevated','surface','tunnel']);
 assert.deepEqual(q(0,.5,{ignore:['surface']}),[]);
 assert.equal(index.queryPrism({polygon:poly(9,7),zMin:0,zMax:1}).length,0);
 assert.throws(()=>index.setPrism('invalid',{polygon:p,zMin:1,zMax:1}));
 assert.throws(()=>index.setPrism('invalid',{polygon:[p[0],p[2],p[1],p[3]],zMin:0,zMax:1}));
 index.setPrism('surface',{polygon:p,zMin:5,zMax:6});assert.deepEqual(q(0,.5),[]);
 assert.equal(index.remove('surface'),true);assert.deepEqual(q(5,6),[]);
 const road=[{x:3,y:8,z:0},{x:6,y:8,z:0},{x:10,y:8,z:0},{x:13,y:8,z:0}];
 index.setRoad('road',{points:road});
 assert.deepEqual(q(-.04,.1),['road']);assert.deepEqual(q(.4,.9),[]);
 assert.equal(index.queryPrism({polygon:poly(7,10),zMin:-.04,zMax:.1}).length,0);
}
{
 const e=createEngine(24),s=e.fresh('world-volumes');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const road=e.buildNativeConnection(s,{x:4,y:4,z:0},{x:12,y:4,z:0});assert.equal(road.error,null);
 const building=e.buildNativeBuilding(s,{x:8,y:8,width:1,depth:1,angle:.3,kind:'home'});assert.equal(building.error,null);
 const before=JSON.stringify(s),index=nativeWorldVolumes(s);
 const poly=[{x:7.8,y:7.8},{x:8.2,y:7.8},{x:8.2,y:8.2},{x:7.8,y:8.2}];
 assert.equal(index.queryPrism({polygon:poly,zMin:.1,zMax:.2})[0].kind,'building');
 assert.equal(index.queryPrism({polygon:poly,zMin:1,zMax:2}).length,0);
 assert.equal(index.queryPrism({polygon:poly,zMin:-2,zMax:-1}).length,0);
 assert.equal(JSON.stringify(s),before);assert.ok(nativeBuildingHeight('factory')>nativeBuildingHeight('home'));
}
console.log('World volumes: layered occupancy, vertical clearance, exact convex/swept footprints and native snapshot passed');

import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
{
 const n=16,s={size:n,tiles:Array.from({length:n*n},()=>({elevation:0,terrain:'grass'}))};
 initializeWorldTerrain(s);
 const polygon=[{x:7.25,y:7.5},{x:8.75,y:7.5},{x:8.75,y:8.5},{x:7.25,y:8.5}];
 const q=(zMin,zMax,p=polygon)=>inspectTerrainVolume(s,{polygon:p,zMin,zMax});
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
 let p=q(-1,1);assert.equal(p.error,null);assert.equal(p.relation,'intersecting');near(p.footprintArea,1.5);near(p.solidVolume,1.5);near(p.airVolume,1.5);
 assert.equal(q(0,1).relation,'contact');assert.equal(q(1,2).relation,'above');assert.equal(q(-2,-1).relation,'buried');assert.equal(q(-1,0).relation,'buried-contact');
 s.worldTerrain.waterLevel=.5;p=q(-1,1);near(p.waterVolume,.75);near(p.airVolume,.75);
 // Analytic tilted plane z=x-8, crossing a chunk boundary. Over
 // x=[7,9], y=[7,9], z=[0,1], solid volume is the triangular wedge.
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)s.worldTerrain.heights[y*(n+1)+x]=x-8;
 s.worldTerrain.waterLevel=0;
 const square=[{x:7,y:7},{x:9,y:7},{x:9,y:9},{x:7,y:9}];
 p=q(0,1,square);near(p.minHeight,-1);near(p.maxHeight,1);near(p.solidVolume,1);near(p.airVolume,3);
 p=q(-1,1,square);near(p.volume,8);near(p.solidVolume,4);near(p.waterVolume,1);near(p.airVolume,3);
 const reversed=q(-1,1,[...square].reverse());near(reversed.solidVolume,p.solidVolume);near(reversed.waterVolume,p.waterVolume);
 const diamond=[{x:8,y:7},{x:9,y:8},{x:8,y:9},{x:7,y:8}];
 p=q(-1,1,diamond);near(p.footprintArea,2);near(p.solidVolume,2);near(p.waterVolume,1/3);near(p.airVolume,5/3);
 assert.ok(q(0,1,square.map(v=>({...v,x:v.x-10}))).error);
 assert.ok(q(1,1).error);
}
console.log('Terrain volume: exact clipped triangle extrema, solid/water/air partition, slopes, rotations and chunk seams passed');
