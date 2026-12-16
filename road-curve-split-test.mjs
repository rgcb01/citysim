import assert from 'node:assert/strict';
import {splitQuadratic,quadAt,quadLength} from './road-curve-split.mjs';
const a={x:0,y:16},c={x:16,y:16},b={x:16,y:0},pieces=splitQuadratic(a,c,b,11.5);
assert.equal(pieces.length,Math.ceil(quadLength(a,c,b)/11.5));
for(const [i,p] of pieces.entries()){
 assert.ok(quadLength(p.start,p.control,p.end)<=11.5+1e-6,'every piece fits the link length limit');
 // Each piece lies on the original curve.
 for(const u of [.25,.5,.75]){const q=quadAt(p.start,p.control,p.end,u),t=(i+u)/pieces.length,o=quadAt(a,c,b,t);assert.ok(Math.hypot(q.x-o.x,q.y-o.y)<1e-9);}
 if(i){const prev=pieces[i-1],t1={x:prev.end.x-prev.control.x,y:prev.end.y-prev.control.y},t2={x:p.control.x-p.start.x,y:p.control.y-p.start.y};
  assert.ok(Math.abs(t1.x*t2.y-t1.y*t2.x)<1e-9&&t1.x*t2.x+t1.y*t2.y>0,'joints keep the tangent');}
}
assert.deepEqual(pieces.at(-1).end,b);
console.log('Curve split: long curves become tangent-continuous pieces on the same arc');
