// Quadratic curve a–c–b (curve-mode drafts) and its exact subdivision.
export const quadAt=(a,c,b,t)=>{const q=1-t;return {x:q*q*a.x+2*q*t*c.x+t*t*b.x,y:q*q*a.y+2*q*t*c.y+t*t*b.y};};
export const quadTangent=(a,c,b,t)=>({x:2*(1-t)*(c.x-a.x)+2*t*(b.x-c.x),y:2*(1-t)*(c.y-a.y)+2*t*(b.y-c.y)});
export function quadLength(a,c,b,steps=32){let len=0,prev=a;for(let i=1;i<=steps;i++){const p=quadAt(a,c,b,i/steps);len+=Math.hypot(p.x-prev.x,p.y-prev.y);prev=p;}return len;}
/** Consecutive quadratic pieces no longer than `piece` that trace the same
 *  curve (de Casteljau), so joints share position and tangent. */
export function splitQuadratic(a,c,b,piece){
 const count=Math.ceil(quadLength(a,c,b)/piece),out=[];
 for(let i=1;i<=count;i++){
  const t0=(i-1)/count,t1=i/count,s=quadAt(a,c,b,t0),d=quadTangent(a,c,b,t0);
  out.push({start:s,end:quadAt(a,c,b,t1),control:{x:s.x+d.x*(t1-t0)/2,y:s.y+d.y*(t1-t0)/2}});
 }
 return out;
}
