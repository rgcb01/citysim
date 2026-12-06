import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {planWorldFoundation,planWorldExcavation} from './world-foundation.mjs';
{
 const e=createEngine(24),s=e.fresh('world-foundations'),n=s.size;
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const polygon=[{x:7,y:7},{x:9,y:7},{x:9,y:9},{x:7,y:9}];
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)s.worldTerrain.heights[y*(n+1)+x]=x-6;
 const before=JSON.stringify(s),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
 const p=planWorldFoundation(s,{polygon});assert.equal(p.error,null);near(p.level,2);near(p.work.cut,1);near(p.work.fill,1);near(p.cutDepth,1);near(p.fillDepth,1);
 const raised=planWorldFoundation(s,{polygon,mode:'raised'});assert.equal(raised.error,null);near(raised.level,3);near(raised.work.cut,0);near(raised.work.fill,4);
 assert.ok(planWorldFoundation(s,{polygon,maxCut:.5}).error);
 const fixed=planWorldFoundation(s,{polygon,mode:'fixed',level:2.5});assert.equal(fixed.error,null);near(fixed.work.cut,.25);near(fixed.work.fill,2.25);
 const open=planWorldExcavation(s,{polygon,zMin:.5,zMax:3,mode:'open'});assert.equal(open.error,null);near(open.volume.solidVolume,6);
 const buried=planWorldExcavation(s,{polygon,zMin:0,zMax:.5,mode:'buried'});assert.equal(buried.error,null);near(buried.volume.solidVolume,2);near(buried.volume.minCover,.5);
 assert.ok(planWorldExcavation(s,{polygon,zMin:0,zMax:1,mode:'buried'}).error);
 assert.ok(planWorldExcavation(s,{polygon,zMin:.5,zMax:2,mode:'open'}).error);
 assert.equal(JSON.stringify(s),before);
 s.worldTerrain={...s.worldTerrain,waterLevel:1.5};assert.ok(planWorldFoundation(s,{polygon}).error);assert.ok(planWorldExcavation(s,{polygon,zMin:.5,zMax:3}).error);
}
{
 const e=createEngine(24),s=e.fresh('foundation-blockers');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const road=e.buildNativeConnection(s,{x:4,y:8,z:0},{x:12,y:8,z:0});assert.equal(road.error,null);
 const polygon=[{x:7,y:7},{x:9,y:7},{x:9,y:9},{x:7,y:9}];
 const blocked=planWorldFoundation(s,{polygon});assert.ok(blocked.error);assert.ok(blocked.blockers.some(v=>v.kind==='road'));
 const tunnel=planWorldExcavation(s,{polygon,zMin:-2,zMax:-1,mode:'buried'});assert.equal(tunnel.error,null);
 s.tiles[8*24+8].kind='park';assert.ok(planWorldExcavation(s,{polygon,zMin:-2,zMax:-1,mode:'buried'}).error);
 const elsewhere=polygon.map(v=>({...v,y:v.y+8}));assert.equal(planWorldFoundation(s,{polygon:elsewhere}).error,null);
 s.money=0;assert.equal(planWorldFoundation(s,{polygon:elsewhere}).error,'Not enough funds');
 assert.equal(planWorldExcavation(s,{polygon:elsewhere,zMin:-2,zMax:-1,mode:'buried'}).error,'Not enough funds');
}
console.log('World foundations: exact cut/fill, support envelopes, excavation cover, water, existing occupancy, budget and pure previews passed');
