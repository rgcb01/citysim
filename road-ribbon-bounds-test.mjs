import assert from 'node:assert/strict';
import {sampledRibbon} from './road-geometry.mjs';
// Floating-point rounding must never push a ribbon sample past its range:
// curve samplers reject parameters outside [0,1].
for(const [from,to] of [[.17250000000000013,1],[0,.6549999999999961],[.1,.7],[1/3,1]]){
 const seen=[];sampledRibbon(t=>{seen.push(t);if(t<0||t>1)throw Error('t out of range '+t);return {left:[0,0,0],right:[0,0,0]};},from,to,0,24);
 assert.equal(seen[0],from);assert.equal(seen.at(-1),to);assert.ok(seen.every(t=>t>=Math.min(from,to)&&t<=Math.max(from,to)));
}
console.log('Ribbon sampling stays inside its parameter range');
