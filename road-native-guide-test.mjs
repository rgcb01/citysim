import assert from 'node:assert/strict';
import {nativeDraftGuides,nativeCurveGuides,nativeBlockClosure} from './road-native-guides.mjs';
const p=(x,y,z=0)=>({x,y,z}),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const e={id:'road',points:[p(0,0),p(2,0),p(4,0),p(6,0)]};
{
 const g=nativeDraftGuides([],p(5,.14),p(0,0));near(g.point.y,0);assert.equal(g.kind,'angle');assert.ok(g.guides.some(v=>v.active));
 const d=nativeDraftGuides([],p(3,3.1),p(0,0));near(d.point.x,d.point.y);assert.equal(d.kind,'diagonal');
 const free=nativeDraftGuides([],p(5,1.3),p(0,0));assert.equal(free.kind,null);
 const off=nativeDraftGuides([e],p(6.1,4.1),p(0,0),{disabled:true});near(off.point.y,4.1);assert.equal(off.guides.length,0);
}
{
 const b=nativeDraftGuides([e],p(3.4,4.1));near(b.point.y,4);assert.equal(b.kind,'block');
 const a=nativeDraftGuides([e],p(6.1,2));near(a.point.x,6);assert.equal(a.kind,'alignment');
 const joint=nativeDraftGuides([e],p(6.1,4.1),p(6,0));near(joint.point.x,6);near(joint.point.y,4);assert.equal(joint.kind,'block');
 const bridge={...e,profile:'elevated'};assert.equal(nativeDraftGuides([bridge],p(3.4,4.1)).kind,null);
 const high={...e,points:e.points.map(q=>({...q,z:1}))};assert.equal(nativeDraftGuides([high],p(3.4,4.1)).kind,null);
}
console.log('Native drafting: angles, free placement, block guides, alignment and elevation isolation passed');

{
 const a=p(6,0),b=p(10,2),g=nativeCurveGuides([e],p(8,.12),a,b);
 assert.equal(g.kind,'tangent');near(g.point.y,0);assert.ok(g.guides.some(v=>v.active));
 const end={id:'end',points:[p(10,2),p(11,3),p(12,4),p(13,5)]};
 const both=nativeCurveGuides([e,end],p(8.1,.08),a,b);
 assert.equal(both.kind,'double-tangent');near(both.point.x,8);near(both.point.y,0);
 assert.equal(nativeCurveGuides([e,end],p(8.1,.08),a,b,{disabled:true}).kind,null);
 assert.equal(nativeCurveGuides([e],p(5,0),a,b).kind,null);
 assert.equal(nativeCurveGuides([e],p(8,0),a,p(10,2,1)).kind,null);
}
console.log('Native curve control: exact single and double tangents, validity and bypass passed');

import {createEngine} from './simulation.mjs';
import {makeNativeSandbox} from './visual-lab.mjs';
{
 const other={id:'parallel',points:[p(0,4),p(2,4),p(4,4),p(6,4)]};
 const g=nativeBlockClosure([e,other],p(2.12,4.07),p(2,0));
 assert.equal(g.kind,'closure');near(g.point.x,2);near(g.point.y,4);assert.equal(g.guides.length,2);
 assert.equal(nativeBlockClosure([e,other],p(7,4.01),p(7,0)).kind,null);
 assert.equal(nativeBlockClosure([e,{...other,profile:'elevated'}],p(2.12,4.07),p(2,0)).kind,null);
 assert.equal(nativeBlockClosure([e,other],p(2.12,4.07),p(2,0),{disabled:true}).kind,null);
}
{
 const engine=createEngine(128),s=makeNativeSandbox(engine.fresh),c=64;
 const a=p(c-3,c-2),b=p(c+3,c-2),d=p(c-3,c+2),e=p(c+3,c+2);
 const first=engine.buildNativeConnection(s,a,b);assert.equal(first.error,null,first.error);
 const second=engine.buildNativeConnection(s,first.from,d);assert.equal(second.error,null,second.error);
 const third=engine.buildNativeConnection(s,second.to,e);assert.equal(third.error,null,third.error);
 assert.equal(engine.detectNativeBlocks(s).length,0);
 const start=p(c+2,c-2),raw=p(c+2.13,c+2.07),g=nativeBlockClosure(s.roadTopology.nativeLinks,raw,start);
 assert.equal(g.kind,'closure');near(g.point.x,c+2);near(g.point.y,c+2);
 const result=engine.buildNativeConnection(s,start,g.point);assert.equal(result.error,null,result.error);
 const blocks=engine.detectNativeBlocks(s);assert.equal(blocks.length,1);near(blocks[0].area,20);
}
console.log('Native block closing: exact intersection, finite segment, layer isolation and a real enclosed block passed');
