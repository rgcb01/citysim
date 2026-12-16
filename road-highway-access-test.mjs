import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {assistHighwayAccess} from './road-highway-access.mjs';
const p=(x,y,z=0)=>({x,y,z});
const e=createEngine(128),s=e.fresh('highway-access');
for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
s.money=1e7;initializeWorldTerrain(s);
const B=(a,b,o)=>e.buildNativeConnection(s,a,b,o);
const hw=B(p(10,20),p(22,20),{section:'highway'});assert.equal(hw.error,null);
const links=()=>s.roadTopology.nativeLinks,nodeAt=id=>s.roadTopology.freeNodes.find(n=>n.id===id);
const pointOf=r=>typeof r==='string'?nodeAt(r):r,street={section:'street'};
// A perpendicular street from the highway is rejected by the engine...
assert.match(B(p(16,20),p(16,24),street).error,/20–60/);
// ...so the assist slides the attach point upstream for a 35° exit.
const exit=assistHighwayAccess(links(),p(17,20),p(17,23),street,pointOf);
assert.match(exit.note,/exit · ramp set at 35°/);
assert.ok(Math.abs(exit.start.x-(17-3/Math.tan(35*Math.PI/180)))<1e-3&&Math.abs(exit.start.y-20)<1e-6);
const built=B(exit.start,exit.target,street);assert.equal(built.error,null,built.error);assert.equal(built.access,'exit');
// Entrances slide downstream.
const entrance=assistHighwayAccess(links(),p(16,17),p(16,20),street,pointOf);
assert.match(entrance.note,/entrance/);assert.ok(Math.abs(entrance.target.x-(16+3/Math.tan(35*Math.PI/180)))<1e-3);
assert.equal(B(entrance.start,entrance.target,street).access,'entrance');
// A road that already meets the highway at a valid angle is left alone.
assert.equal(assistHighwayAccess(links(),p(12,20),p(14,23),street,pointOf),null);
// No room upstream: clear advice instead of an engine error.
assert.match(assistHighwayAccess(links(),p(10.5,20),p(10.5,26),street,pointOf).error,/not enough free highway/);
// Highways themselves, and ordinary streets, are untouched.
assert.equal(assistHighwayAccess(links(),p(16,20),p(16,24),{section:'highway'},pointOf),null);
assert.equal(assistHighwayAccess(links(),p(30,30),p(34,30),street,pointOf),null);
// Crossing at grade explains the alternatives.
assert.match(B(p(14,16),p(14,24),street).error,/bridge or tunnel/);
console.log('Highway access: off-angle ramps snap to 35° along the traffic direction');
