import {nativeHighwayAuxiliary,nativeEffectiveRoadReserve,auxiliaryWidths} from './road-highway-auxiliary.mjs';
import {nativeRoadObstacles} from './construction-space.mjs';
import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {nativeSection} from './road-cross-section.mjs';
const e=createEngine(24),p=(x,y,z=0)=>({x,y,z});
function world(){const s=e.fresh('native-highway');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}s.money=1000000;initializeWorldTerrain(s);return s;}
{
 const s=world(),a=e.buildNativeConnection(s,p(4,10),p(10,10),{section:'highway'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(18,10),{section:'highway'});assert.equal(b.error,null,b.error);
 const branch=e.buildNativeConnection(s,a.to,p(14,14));assert.equal(branch.error,null,branch.error);assert.equal(branch.access,'exit');
 const links=s.roadTopology.nativeLinks;assert.equal(links.find(x=>x.id===branch.id).direction,'forward');
 assert.equal(nativeSection(links[0]).lanes,3);assert.equal(links[0].direction,'forward');
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(loaded.roadTopology.nativeLinks,links);
 const before=JSON.stringify(s);assert.ok(e.buildNativeConnection(s,p(7,7),p(7,13)).error);assert.equal(JSON.stringify(s),before);
}
{
 const s=world(),a=e.buildNativeConnection(s,p(4,10),p(10,10),{section:'highway'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(18,10),{section:'highway'});assert.equal(b.error,null,b.error);
 const c=e.buildNativeConnection(s,p(6,6),a.to);assert.equal(c.error,null,c.error);assert.equal(c.access,'entrance');
 const before=JSON.stringify(s);assert.ok(e.buildNativeConnection(s,a.to,p(6,14)).error);assert.equal(JSON.stringify(s),before);
}
console.log('Native highways: three-lane carriageway, automatic entrance/exit, grade separation guard and persistence passed');

{
 const s=world(),a=e.buildNativeConnection(s,p(4,10),p(10,10),{section:'highway'});assert.equal(a.error,null,a.error);
 const b=e.buildNativeConnection(s,a.to,p(18,10),{section:'highway'});assert.equal(b.error,null,b.error);
 const exit=e.buildNativeConnection(s,a.to,p(14,14));assert.equal(exit.error,null,exit.error);
 const entry=e.buildNativeConnection(s,p(6,14),a.to);assert.equal(entry.error,null,entry.error);
 const links=s.roadTopology.nativeLinks,aux=nativeHighwayAuxiliary(links);
 assert.equal(aux.get(a.id)[0].type,'exit');assert.equal(aux.get(b.id)[0].type,'entrance');
 assert.equal(aux.get(a.id)[0].side,1);assert.equal(aux.get(b.id)[0].side,1);
 assert.ok(Math.abs(auxiliaryWidths(aux.get(a.id),1,6).left-.28)<1e-8);
 assert.equal(auxiliaryWidths(aux.get(a.id),0,6).left,0);
 assert.ok(Math.abs(auxiliaryWidths(aux.get(b.id),0,8).left-.28)<1e-8);
 assert.equal(auxiliaryWidths(aux.get(b.id),1,8).left,0);
 assert.ok(Math.abs(nativeEffectiveRoadReserve(links.find(v=>v.id===a.id),aux)-.83)<1e-8);
 const poly=[p(8,10.65),p(8.3,10.65),p(8.3,10.8),p(8,10.8)];
 assert.ok(nativeRoadObstacles(s,poly).includes(a.id));
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual([...nativeHighwayAuxiliary(saved.roadTopology.nativeLinks)], [...aux]);
 assert.ok(e.removeNativeConnection(saved,exit.id));
 assert.equal(nativeHighwayAuxiliary(saved.roadTopology.nativeLinks).has(a.id),false);
 assert.ok(!nativeRoadObstacles(saved,poly).includes(a.id));
}
console.log('Highway auxiliary lanes: automatic entry and exit widths, occupancy, persistence and removal passed');
