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
