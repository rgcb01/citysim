// Immutable, hand-authored regression fixture. Layout ID and camera framing
// are part of the screenshot contract: don't change v1 without a new ID.
export const LAB_ID='roads-v1';
export const LAB_CASES=[
 {id:'overview',name:'All road cases',x:0,y:0,zoom:.70},
 {id:'access',name:'01 · Highway entry / exit',x:-13,y:-13,zoom:1.8},
 {id:'tee',name:'02 · T intersections',x:0,y:-13,zoom:1.8},
 {id:'curves',name:'03 · Curves, diagonals, fine anchors',x:13,y:-13,zoom:1.8},
 {id:'diamond',name:'04 · Four-node roundabout',x:-13,y:0,zoom:1.8},
 {id:'cross',name:'05 · Four-way intersections',x:0,y:0,zoom:1.8},
 {id:'octagon',name:'06 · Large roundabout',x:13,y:0,zoom:1.8},
 {id:'overpass',name:'07 · Grade-separated crossing',x:-13,y:13,zoom:1.8},
 {id:'bridge',name:'08 · River bridge / ramps',x:0,y:13,zoom:1.8},
 {id:'tunnel',name:'09 · Tunnel and portals',x:13,y:13,zoom:1.8}
];
export function makeRoadLab(fresh){
 const s=fresh(LAB_ID),N=s.size,c=Math.floor(N/2);
 if(N<44)throw Error('Road lab requires a map at least 44 parcels wide');
 const at=(x,y)=>s.tiles[(c+y)*N+c+x];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const t=s.tiles[y*N+x],dist=Math.max(Math.abs(x-c),Math.abs(y-c));
  t.kind=null;t.zone=null;t.elevation=0;t.terrain=dist>23&&((x*31+y*17)%11<4)?'forest':'grass';
 }
 s.money=1000000;s.minute=720;s.day=1;
 const road=(x,y,type,deck,anchor)=>{
  const t=at(x,y);if(t.kind==='road'&&t.roadType!==type)throw Error('Conflicting fixture road types');
  t.kind='road';t.roadType=type;if(deck!==undefined)t.roadDeck=deck;if(anchor)t.roadAnchor=anchor;
 };
 function link(x,y,X,Y){
  const t=at(x,y),u=at(X,Y),dx=X-x,dy=Y-y;
  for(const [v,p,q] of [[t,dx,dy],[u,-dx,-dy]]){
   v.gradeLinks||=[];if(!v.gradeLinks.some(e=>e[0]===p&&e[1]===q))v.gradeLinks.push([p,q]);
   if(Math.abs(p)===1&&Math.abs(q)===1){v.roadLinks||=[];if(!v.roadLinks.includes(p+','+q))v.roadLinks.push(p+','+q);}
  }
 }
 function path(cx,cy,points,type='citystreet'){
  for(const [x,y,deck,anchor] of points)road(cx+x,cy+y,type,deck,anchor);
  for(let i=1;i<points.length;i++)link(cx+points[i-1][0],cy+points[i-1][1],cx+points[i][0],cy+points[i][1]);
 }
 const seq=(lo,hi,fn)=>Array.from({length:hi-lo+1},(_,i)=>fn(lo+i));
 const H=(cx,cy,y,lo,hi,type='citystreet')=>path(cx,cy,seq(lo,hi,x=>[x,y]),type);
 const V=(cx,cy,x,lo,hi,type='citystreet')=>path(cx,cy,seq(lo,hi,y=>[x,y]),type);
 // 01: two opposite-side highway connections, with diagonal access.
 H(-13,-13,0,-5,5,'highway');
 path(-13,-13,[[-5,4],[-4,3],[-3,2],[-3,1]]);link(-16,-12,-16,-13);
 path(-13,-13,[[5,-4],[4,-3],[3,-2],[3,-1]]);link(-10,-14,-10,-13);
 // 02: tees and dead ends.
 H(0,-13,0,-5,5);V(0,-13,-2,-4,0);V(0,-13,3,0,4);
 // 03: gentle S, right angles, and fine anchors.
 path(13,-13,[[-5,-4],[-4,-4],[-3,-3],[-2,-2],[-1,-2],[0,-2],[1,-1],[2,0],[3,0],[4,0],[5,1]]);
 path(13,-13,[[-5,4,0,[1,1]],[-4,4,0,[1,1]],[-3,4,0,[2,1]],[-2,4,0,[2,2]],[-1,4,0,[2,2]],[0,4,0,[2,2]],[1,3,0,[2,2]],[2,2,0,[2,2]],[3,2,0,[2,2]],[4,2,0,[2,2]],[5,2,0,[2,2]]]);
 // 04: four-node ring, with four radial arms.
 path(-13,0,[[0,-1],[1,0],[0,1],[-1,0],[0,-1]]);
 V(-13,0,0,-5,-1);V(-13,0,0,1,5);H(-13,0,0,-5,-1);H(-13,0,0,1,5);
 // 05: street cross and a highway cross; keep city entrance a street.
 H(0,0,0,-5,5);V(0,0,0,-5,5);
 H(0,0,4,-5,-2);V(0,0,-4,0,4);
 // 06: 12-node octagonal ring and approaches.
 const ring=[[-1,-2],[0,-2],[1,-2],[2,-1],[2,0],[2,1],[1,2],[0,2],[-1,2],[-2,1],[-2,0],[-2,-1],[-1,-2]];
 path(13,0,ring);V(13,0,0,-5,-2);V(13,0,0,2,5);H(13,0,0,-5,-2);H(13,0,0,2,5);
 // 07: bridge skips the lower street's node at the center.
 V(-13,13,0,-5,5);
 path(-13,13,seq(-5,5,x=>[x,0,Math.min(3,5-Math.abs(x))]).filter(p=>p[0]!==0));
 // 08: water beneath a continuous elevated deck.
 for(let y=8;y<=18;y++)for(let x=-1;x<=1;x++)at(x,y).terrain='water';
 path(0,13,seq(-5,5,x=>[x,0,Math.min(3,5-Math.abs(x))]),'highway');
 // 09: hill with tunnel portals, hidden deck and a surface crossing.
 for(let y=10;y<=16;y++)for(let x=11;x<=15;x++){const t=at(x,y);t.elevation=3;t.terrain='grass';}
 V(13,13,0,-3,3);
 path(13,13,seq(-5,5,x=>[x,0,Math.abs(x)>=4?0:Math.abs(x)===3?-1:-2]).filter(p=>p[0]!==0));
 return s;
}
