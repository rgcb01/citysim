// Convex, nonoverlapping open cuts use exact polygon boundaries and
// an inclined planar floor. Base heightfield is preserved for restoration.
const EPS=1e-9;
export const cutHeight=(c,x,y)=>c.level+c.gradeX*x+c.gradeY*y;
export function cutContains(c,x,y){
 return c.polygon.every((a,i)=>{const b=c.polygon[(i+1)%c.polygon.length];return (b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x)>=-EPS;});
}
function half(poly,a,b,sign){
 const out=[],distance=p=>sign*((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x));
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],dp=distance(p),dq=distance(q),inside=dp>=0,next=dq>=0;
  if(inside)out.push(p);
  if(inside!==next){const t=dp/(dp-dq);out.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});}
 }
 return out;
}
function triangulate(p){
 const out=[];
 for(let i=1;i+1<p.length;i++){
  const a=p[0],b=p[i],c=p[i+1];
  if(Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))>EPS)out.push([a,b,c]);
 }
 return out;
}
// Split each triangle into disjoint outside fragments and the inside
// fragment. Shared boundary vertices are kept at both elevations.
export function cutTerrainTriangles(triangles,cuts){
 let current=triangles;
 for(const cut of cuts){
  const next=[];
  for(const t of current){
   let inside=t;
   for(let i=0;i<cut.polygon.length&&inside.length>=3;i++){
    const a=cut.polygon[i],b=cut.polygon[(i+1)%cut.polygon.length];
    next.push(...triangulate(half(inside,a,b,-1)));inside=half(inside,a,b,1);
   }
   next.push(...triangulate(inside.map(p=>({...p,z:cutHeight(cut,p.x,p.y)}))));
  }
  current=next;
 }
 return current;
}
// Clip a polygon edge into each original terrain triangle, then build
// exact vertical wall quads where the floor is lower than the ground.
export function cutWallFaces(triangle,cut){
 const walls=[];
 for(let i=0;i<cut.polygon.length;i++){
  if(cut.skipWalls?.includes(i))continue;
  const a=cut.polygon[i],b=cut.polygon[(i+1)%cut.polygon.length];let lo=0,hi=1;
  for(let j=0;j<3;j++){
   const p=triangle[j],q=triangle[(j+1)%3],d=v=>(q.x-p.x)*(v.y-p.y)-(q.y-p.y)*(v.x-p.x),da=d(a),db=d(b);
   if(da<0&&db<0){lo=1;hi=0;break;}
   if(da<0||db<0){const t=da/(da-db);if(da<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);}
  }
  if(hi-lo<=EPS)continue;
  const [p,q,r]=triangle,det=(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  const point=t=>{const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,u=((x-p.x)*(r.y-p.y)-(y-p.y)*(r.x-p.x))/det,v=((q.x-p.x)*(y-p.y)-(q.y-p.y)*(x-p.x))/det;return {x,y,z:p.z+u*(q.z-p.z)+v*(r.z-p.z)};};
  const u=point(lo),v=point(hi),floor=p=>i===cut.portalEdge?Math.min(p.z,Math.max(cut.portalRoof,cutHeight(cut,p.x,p.y))):cutHeight(cut,p.x,p.y),f={...u,z:floor(u)},g={...v,z:floor(v)};
  if(Math.max(u.z-f.z,v.z-g.z)>EPS||cut.roadbed&&Math.max(f.z-u.z,g.z-v.z)>EPS)walls.push([u,v,g,f]);
 }
 return walls;
}
