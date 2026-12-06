import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
import {nativeSection,nativeRoadReserve,laneSeparators} from './road-cross-section.mjs';
import {nativeRoadObstacles} from './construction-space.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {syncCityRoadGraph} from './road-graph.mjs';
{
 assert.equal(nativeSection({section:'boulevard'}).halfWidth,.57);
 assert.equal(nativeSection({section:'arterial'}).lanes,6);
 assert.equal(laneSeparators({section:'arterial'}).length,4);
 const e=createEngine(24),s=e.fresh('cross-sections');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.money=100000;initializeWorldTerrain(s);
 const a={x:4,y:8,z:0},b={x:14,y:8,z:0};
 const narrow=e.planNativeConnection(s,a,b),wide=e.planNativeConnection(s,a,b,{section:'arterial'});
 assert.equal(narrow.error,null);assert.equal(wide.error,null);assert.ok(wide.cost>narrow.cost);
 const p=e.buildNativeConnection(s,a,b,{section:'arterial'});assert.equal(p.error,null,p.error);
 const q=[{x:8,y:8.65},{x:9,y:8.65},{x:9,y:8.85},{x:8,y:8.85}];
 assert.ok(nativeRoadObstacles(s,q).includes(p.id));assert.ok(nativeWorldVolumes(s).queryPrism({polygon:q,zMin:0,zMax:.1}).some(v=>v.id===p.id));
 const before=JSON.stringify(s);
 assert.ok(e.buildNativeConnection(s,{x:4,y:9,z:0},{x:14,y:9,z:0}).error);
 assert.ok(e.buildNativeConnection(s,{x:4,y:12,z:0},{x:14,y:12,z:0},{section:'invalid'}).error);
 assert.equal(JSON.stringify(s),before);
 const loaded=e.migrate(JSON.parse(before));assert.ok(loaded);
 const g=syncCityRoadGraph(loaded,{rebuild:true});assert.equal(g.serialize().edges.find(v=>v.id===p.id).width,2*nativeSection({section:'arterial'}).halfWidth);
 assert.equal(loaded.roadTopology.nativeLinks.find(v=>v.id===p.id).section,'arterial');
 const cross=e.buildNativeConnection(s,{x:9,y:3,z:0},{x:9,y:13,z:0});assert.equal(cross.error,null,cross.error);
 assert.equal(s.roadTopology.nativeLinks.filter(v=>v.section==='arterial').length,2);
 assert.ok(s.roadTopology.nativeLinks.filter(v=>v.section==='arterial').every(v=>nativeRoadReserve(v)>.9));
}
console.log('Native road cross sections: widths, costs, occupancy, collision rejection, persistence and splitting passed');
