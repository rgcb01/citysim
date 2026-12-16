// Pure graph edge motion, using a bounded 32-step arc-length lookup.
const STEPS=32;
export function cubicMotionPoint(points,t){
 const [a,b,c,d]=points,q=1-t;
 let dx=3*(q*q*(b.x-a.x)+2*q*t*(c.x-b.x)+t*t*(d.x-c.x)),dy=3*(q*q*(b.y-a.y)+2*q*t*(c.y-b.y)+t*t*(d.y-c.y));
 if(Math.hypot(dx,dy)<1e-10){dx=d.x-a.x;dy=d.y-a.y;}
 // Height rides along when the curve has one (bridges, ramps, graded roads).
 const z=Number.isFinite(a.z)&&Number.isFinite(b.z)&&Number.isFinite(c.z)&&Number.isFinite(d.z)?{z:q*q*q*a.z+3*q*q*t*b.z+3*q*t*t*c.z+t*t*t*d.z}:null;
 return {x:q*q*q*a.x+3*q*q*t*b.x+3*q*t*t*c.x+t*t*t*d.x,y:q*q*q*a.y+3*q*q*t*b.y+3*q*t*t*c.y+t*t*t*d.y,dx,dy,...z};
}
export function makeMotionCurve(points){
 const distances=[0];let prev=cubicMotionPoint(points,0);
 for(let i=1;i<=STEPS;i++){const p=cubicMotionPoint(points,i/STEPS);distances.push(distances.at(-1)+Math.hypot(p.x-prev.x,p.y-prev.y));prev=p;}
 return {points,distances,length:distances.at(-1)};
}
export function sampleMotionCurve(curve,fraction){
 if(curve.window)return sampleMotionCurve(curve.window,curve.lo+(curve.hi-curve.lo)*Math.max(0,Math.min(1,fraction)));
 if(curve.parts){let target=Math.max(0,Math.min(1,fraction))*curve.length;for(const [i,p] of curve.parts.entries()){if(target<=p.length||i===curve.parts.length-1)return sampleMotionCurve(p,target/(p.length||1));target-=p.length;}}
 const {points,distances,length}=curve,target=Math.max(0,Math.min(1,fraction))*length;
 let lo=0,hi=distances.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(distances[mid]<target)lo=mid;else hi=mid;}
 const t=(lo+(target-distances[lo])/(distances[hi]-distances[lo]||1))/(distances.length-1);
 return cubicMotionPoint(points,t);
}

export function makeMotionChain(parts){return {parts,length:parts.reduce((n,p)=>n+p.length,0)};}
