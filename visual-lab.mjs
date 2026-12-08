import {commitNativeRoundabout,commitNativeHighwayPair} from './road-native.mjs';
import {applyWorldOpenCut} from './world-open-cuts.mjs';
import {initializeWorldTerrain} from './world-space.mjs';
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
export const ADVANCED_LAB_ID='roads-v2';
export const ADVANCED_LAB_CASES=[
 {id:'v2-overview',name:'All advanced cases',x:0,y:0,zoom:.70},
 {id:'v2-oblique',name:'10 · Oblique X crossing',x:-13,y:-13,zoom:1.8},
 {id:'v2-y',name:'11 · Y junction and tight bends',x:0,y:-13,zoom:1.8},
 {id:'v2-widths',name:'12 · Mixed road widths',x:13,y:-13,zoom:1.8},
 {id:'v2-diamond',name:'13 · Diamond interchange',x:-13,y:0,zoom:1.8},
 {id:'v2-slopes',name:'14 · Terrain-following roads',x:0,y:0,zoom:1.8},
 {id:'v2-switchbacks',name:'15 · Switchback ascent',x:13,y:0,zoom:1.8},
 {id:'v2-river',name:'16 · Parallel river crossings',x:-13,y:13,zoom:1.8},
 {id:'v2-tunnel',name:'17 · Twin tunnel mouths',x:0,y:13,zoom:1.8},
 {id:'v2-blocks',name:'18 · Urban blocks',x:13,y:13,zoom:1.8}
];
export const PROFILE_LAB_ID='roads-v3';
export const PROFILE_LAB_CASES=[
 {id:'v3-overview',name:'All road profiles',x:0,y:0,zoom:.78,notes:'Compare carriageways, medians, lane changes and junctions.'},
 {id:'v3-local',name:'19 · Local road comparison',x:-13,y:-13,zoom:2.3,notes:'Gravel, ordinary street and main street, parallel.'},
 {id:'v3-medians',name:'20 · Four avenue medians',x:0,y:-13,zoom:2.3,notes:'No median, painted divider, concrete and planted divider.'},
 {id:'v3-highways',name:'21 · Four vs six lanes',x:13,y:-13,zoom:2.3,notes:'Compare lane markings on two straight motorways.'},
 {id:'v3-transition',name:'22 · Lane drop 6 to 4',x:-13,y:0,zoom:2.3,notes:'Six lanes become four on one connected highway.'},
 {id:'v3-cross',name:'23 · Boulevard junction',x:0,y:0,zoom:2.3,notes:'Planted avenue crosses a concrete-median avenue.'},
 {id:'v3-curve',name:'24 · Six-lane bends',x:13,y:0,zoom:2.3,notes:'Lane stripes must follow the curve.'},
 {id:'v3-access',name:'25 · Six-lane access',x:-13,y:13,zoom:2.3,notes:'Motorway connected to two street approaches.'},
 {id:'v3-bridge',name:'26 · Wide elevated road',x:0,y:13,zoom:2.3,notes:'Six lanes across a water crossing.'},
 {id:'v3-blocks',name:'27 · Boulevard network',x:13,y:13,zoom:2.3,notes:'Mixed local streets and planted avenues.'}
];
export const DIRECTION_LAB_ID='roads-v4';
export const DIRECTION_LAB_CASES=[
 {id:'v4-overview',name:'Directional roads overview',x:0,y:0,zoom:1.8,notes:'One-way streets, return loops and paired corridors.'},
 {id:'v4-pair',name:'28 · One-way pair',x:-9,y:0,zoom:2.3,notes:'Opposite directions connected by two-way cross streets.'},
 {id:'v4-loop',name:'29 · One-way loop',x:9,y:0,zoom:2.3,notes:'Continuous clockwise route with four corners.'}
];
export const ASYMMETRIC_LAB_ID='roads-v5';
export const ASYMMETRIC_LAB_CASES=[
 {id:'v5-overview',name:'Asymmetric road profiles',x:0,y:0,zoom:1.55,notes:'Compare oriented lane distributions and opposite-direction avenues.'},
 {id:'v5-three',name:'30 · Three-lane one-way avenues',x:-9,y:0,zoom:2.3,notes:'Three lanes across paired avenues with reverse flows.'},
 {id:'v5-asymmetric',name:'31 · Asymmetric 2+1 avenues',x:9,y:0,zoom:2.3,notes:'Two lanes in the build direction and one lane in reverse.'}
];
export const URBAN_LAB_ID='roads-v6';
export const URBAN_LAB_CASES=[
 {id:'v6-overview',name:'32 · Living city overview',x:0,y:0,zoom:1.15,minute:450,notes:'Morning commute in a compact mixed-use city.'},
 {id:'v6-housing',name:'33 · Residential streets',x:-8,y:0,zoom:2.3,minute:450,notes:'Low and medium density housing, sidewalks and local streets.'},
 {id:'v6-center',name:'34 · Commercial avenue',x:4,y:0,zoom:2.3,minute:465,notes:'Shops, offices, parking forecourts and busy avenue junctions.'},
 {id:'v6-walk',name:'35 · Pedestrian shortcut',x:-3,y:3,zoom:2.3,minute:450,notes:'Walking routes between housing, shops and parks.'},
 {id:'v6-evening',name:'36 · Evening commute',x:0,y:0,zoom:1.15,minute:1005,notes:'Return trips on the same fixed network.'},
 {id:'v6-night',name:'37 · Night lighting',x:0,y:0,zoom:1.15,minute:1260,notes:'Street lighting and building silhouettes after dark.'}
];
export const BUILDING_LAB_ID='buildings-v1',STRESS_LAB_ID='stress-v1';
export const BUILDING_LAB_CASES=[
 {id:'b1-overview',name:'38 · Building catalogue',x:0,y:0,zoom:1.3,notes:'Isolated assets without roads; compare silhouettes and dimensions.'},
 {id:'b1-homes',name:'39 · Housing densities',x:-9,y:-9,zoom:2.5,notes:'Three densities and three quality tiers.'},
 {id:'b1-commerce',name:'40 · Commercial densities',x:9,y:-9,zoom:2.5,notes:'Shops, offices and commercial towers.'},
 {id:'b1-industry',name:'41 · Industrial buildings',x:-9,y:9,zoom:2.5,notes:'Factories, workshops and industrial facilities.'},
 {id:'b1-services',name:'42 · Public services',x:9,y:9,zoom:2.5,notes:'Utility, emergency and park assets.'}
];
export const STRESS_LAB_CASES=[
 {id:'s1-overview',name:'43 · Dense city render stress',x:0,y:0,zoom:.72,notes:'Large static grid with dense buildings; rendering only, not population simulation.'},
 {id:'s1-close',name:'44 · Dense city close-up',x:0,y:0,zoom:2.3,notes:'Compare detail and resolution at street level.'}
];
export const SPATIAL_LAB_ID='spatial-v1';
export const SPATIAL_LAB_CASES=[
 {id:'g1-overview',name:'45 · Spatial resolution overview',x:0,y:0,zoom:2.05,notes:'Same world dimensions, road width and terrain profile at every grid resolution.'},
 {id:'g1-roads',name:'46 · Road anchor precision',x:-3,y:-2,zoom:3.15,notes:'Identical target control points snapped to the selected microgrid.'},
 {id:'g1-buildings',name:'47 · Building footprint precision',x:-3,y:3,zoom:3.15,notes:'Identical target footprint bounds snapped to the selected microgrid.'},
 {id:'g1-terrain',name:'48 · Terrain mesh precision',x:4,y:0,zoom:3.15,notes:'Sample the same continuous hill using finer or coarser low-poly triangles.'}
];
export const SPATIAL_DIVISIONS=[1,2,4,8];
export function spatialHeight(x,y){
 const t=Math.max(0,Math.min(1,(x-1)/6));
 return 24*t*t*(3-2*t)*(.75+.25*Math.cos(y*.43));
}
// Rasterize the same fixed-width road ribbons and snapped building bounds used
// by the spatial renderer. Positive-area intersection is conservative at the
// microcell level; boundary-only contact does not reserve a neighbouring cell.
export const SPATIAL_ROAD_HALF_WIDTH=.36;
export function spatialOccupancy(divisions,roads,buildings,size=16){
 if(!SPATIAL_DIVISIONS.includes(divisions)||!Number.isInteger(size)||size<1)throw Error('Invalid spatial grid');
 const side=size*divisions,step=1/divisions,half=size/2,flags=new Uint8Array(side*side);
 const raster=(poly,flag)=>{
  const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);
  const minX=Math.max(0,Math.floor((Math.min(...xs)+half)*divisions)),maxX=Math.min(side-1,Math.ceil((Math.max(...xs)+half)*divisions)-1);
  const minY=Math.max(0,Math.floor((Math.min(...ys)+half)*divisions)),maxY=Math.min(side-1,Math.ceil((Math.max(...ys)+half)*divisions)-1);
  const axes=[[1,0],[0,1]];
  for(let k=0;k<poly.length;k++){const p=poly[k],q=poly[(k+1)%poly.length],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);if(len>1e-10)axes.push([-dy/len,dx/len]);}
  const ranges=axes.map(([nx,ny])=>{const values=poly.map(p=>p[0]*nx+p[1]*ny);return [nx,ny,Math.min(...values),Math.max(...values)];});
  for(let j=minY;j<=maxY;j++)for(let i=minX;i<=maxX;i++){
   const cx=-half+(i+.5)*step,cy=-half+(j+.5)*step;
   if(ranges.every(([nx,ny,lo,hi])=>{const mid=cx*nx+cy*ny,r=(Math.abs(nx)+Math.abs(ny))*step/2;return Math.min(hi,mid+r)-Math.max(lo,mid-r)>1e-9;}))flags[j*side+i]|=flag;
  }
 };
 for(const path of roads)for(let i=1;i<path.length;i++){
  const p=path[i-1],q=path[i],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);if(len<1e-10)continue;
  const nx=-dy/len*SPATIAL_ROAD_HALF_WIDTH,ny=dx/len*SPATIAL_ROAD_HALF_WIDTH;
  raster([[p[0]+nx,p[1]+ny],[q[0]+nx,q[1]+ny],[q[0]-nx,q[1]-ny],[p[0]-nx,p[1]-ny]],1);
 }
 for(const {x,y,w,d} of buildings)if(w>0&&d>0)raster([[x,y],[x+w,y],[x+w,y+d],[x,y+d]],2);
 const occupied=[],parcelFlags=new Uint8Array(size*size);let roadCells=0,buildingCells=0,conflictCells=0;
 for(let k=0;k<flags.length;k++){const flag=flags[k];if(!flag)continue;occupied.push(k);if(flag&1)roadCells++;if(flag&2)buildingCells++;if(flag===3)conflictCells++;
  const parcel=Math.floor(k%side/divisions)+Math.floor(Math.floor(k/side)/divisions)*size;parcelFlags[parcel]|=flag|(flag===3?4:0);
 }
 const sharedParcels=parcelFlags.filter(v=>v===3).length;
 return {flags,occupied,roadCells,buildingCells,conflictCells,sharedParcels,freeCells:flags.length-occupied.length};
}
export function makeSpatialStudy(divisions=4){
 if(!SPATIAL_DIVISIONS.includes(divisions))throw Error('Unsupported spatial subdivision');
 const size=16,half=size/2,side=size*divisions,step=1/divisions;
 const point=(x,y)=>[x,y,spatialHeight(x,y)];
 const faces=[];
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){
  const x=-half+i*step,y=-half+j*step;
  const a=point(x,y),b=point(x+step,y),c=point(x+step,y+step),d=point(x,y+step);
  faces.push([a,b,c],[a,c,d]);
 }
 const snapCenter=v=>(Math.floor(v*divisions)+.5)/divisions;
 const snapEdge=v=>Math.round(v*divisions)/divisions;
 const targetRoads=[
  [[-7.35,-4.15],[-5.64,-4.10],[-4.18,-3.68],[-3.12,-2.73],[-1.72,-1.20],[.27,-.48]],
  [[-6.38,-1.13],[-4.96,-1.17],[-3.58,-1.18],[-1.84,-1.20],[.28,-1.21]]
 ];
 const roads=targetRoads.map(points=>points.map(([x,y])=>[snapCenter(x),snapCenter(y)]).filter((p,i,arr)=>!i||p[0]!==arr[i-1][0]||p[1]!==arr[i-1][1]));
 const targets=[
  {x:-7.35,y:1.20,w:1.55,d:1.28,height:16,color:'#bba68c'},
  {x:-5.25,y:1.13,w:1.42,d:1.65,height:26,color:'#a3b9b4'},
  {x:-3.22,y:1.42,w:1.63,d:1.30,height:40,color:'#a4b2c1'},
  {x:-1.03,y:1.38,w:1.24,d:1.70,height:20,color:'#c6b49e'},
  {x:-7.18,y:4.08,w:1.82,d:1.44,height:21,color:'#c5b19b'},
  {x:-4.92,y:4.22,w:1.70,d:1.36,height:32,color:'#9db3ae'},
  {x:-2.83,y:4.17,w:2.08,d:1.76,height:48,color:'#a2b1bd'}
 ];
 const buildings=targets.map(v=>{const x=snapEdge(v.x),y=snapEdge(v.y);return {...v,x,y,w:Math.max(step,snapEdge(v.x+v.w)-x),d:Math.max(step,snapEdge(v.y+v.d)-y)};});
 const roadError=targetRoads.flat().reduce((sum,[x,y])=>sum+Math.hypot(snapCenter(x)-x,snapCenter(y)-y),0)/targetRoads.flat().length;
 return {divisions,size,side,step,faces,roads,buildings,roadError,cellCount:side*side,vertexCount:(side+1)**2,occupancy:spatialOccupancy(divisions,roads,buildings,size)};
}
// Only the latest fixture of each family belongs in the public picker.
// Keep older immutable fixtures available for regression captures.
export const PLAYABLE_ROAD_LAB_ID='playable-roads-v1';
export const PLAYABLE_ROAD_LAB_CASES=[
 {id:'p1-overview',name:'Road structures · overview',x:0,y:3,zoom:1.05,notes:'Actual city roads, built with the production construction API.'},
 {id:'p1-cross',name:'X and T intersections',x:-8,y:0,zoom:2.1,notes:'Use normal road tools to extend or modify intersections.'},
 {id:'p1-bridge',name:'Bridge and ramps',x:0,y:0,zoom:2.2,notes:'Continuous elevated crossing; no ground junction.'},
 {id:'p1-tunnel',name:'Tunnel and portals',x:10,y:2,zoom:2.1,notes:'Toggle Underground to inspect the actual tunnel.'},
 {id:'p1-roundabout',name:'Roundabout and Y junction',x:-5,y:12,zoom:1.8,notes:'Actual roundabout and diagonal construction.'}
];
// The fixture is built by exactly the same public buildArea function as the
// game. No direct road-tile/grade-link authoring or alternate renderer.
export function makePlayableRoadLab(fresh,buildArea,prepareCity=null){
 const s=makeRoadLab(fresh,SPATIAL_LAB_ID),c=s.size/2;
 s.seed=PLAYABLE_ROAD_LAB_ID;s.money=1000000;
 const p=(x,y)=>({x:c+x,y:c+y});
 const road=(a,b,kind='citystreet',mode='grid',level=0,options=null)=>{
  const r=buildArea(s,p(...a),p(...b),kind,mode,level,options);
  if(r.error)throw Error('Playable fixture '+a+' → '+b+': '+r.error);
  return r;
 };
 road([-18,0],[18,0]);road([-10,-6],[-10,5]);road([16,-6],[16,0]);
 road([0,-9],[0,8],'citystreet','grid',1,{bridge:true});
 road([10,-10],[10,6],'citystreet','grid',-1);
 road([10,6],[10,14],'citystreet','grid',0);
 road([-12,12],[-10,12],'citystreet','roundabout');
 road([0,12],[-4,8],'citystreet','diagonal');road([0,12],[4,8],'citystreet','diagonal');road([0,12],[0,17]);
 s.money=1000000;if(prepareCity)prepareCity(s);return s;
}
// Stable regression fixture. Append new cases in unused areas or introduce
// another fixture ID; do not change existing geometry or camera framing.
export const NATIVE_STRESS_ID='native-construction-v1';
export const NATIVE_STRESS_CASES=[
 {id:'n1-overview',name:'All native construction cases',x:0,y:0,zoom:.75,notes:'Production native roads only · no city simulation'},
 {id:'n1-lines',name:'01 · Straight and diagonal',x:-16,y:-16,zoom:3.3,notes:'Inspect endpoints, curb width and diagonal alignment.'},
 {id:'n1-curves',name:'02 · Free curves',x:0,y:-16,zoom:3.3,notes:'Inspect both curve directions, smooth edges and stripe continuity.'},
 {id:'n1-cross',name:'03 · Automatic X junction',x:16,y:-16,zoom:3.3,notes:'Four native branches; check asphalt and corners.'},
 {id:'n1-tee',name:'04 · Automatic T junction',x:-16,y:0,zoom:3.3,notes:'Endpoint snaps to an existing segment; inspect sidewalk joins.'},
 {id:'n1-multiple',name:'05 · Multiple crossings',x:0,y:0,zoom:3.3,notes:'One construction crosses two existing roads atomically.'},
 {id:'n1-parallel',name:'06 · Parallel roads',x:16,y:0,zoom:3.3,notes:'Separate roads with close spacing, including subparcel positioning.'},
 {id:'n1-chain',name:'07 · Connected curves',x:-16,y:16,zoom:3.3,notes:'Check tangent continuity and joins between independently built curves.'},
 {id:'n1-clearance',name:'08 · Road and building clearance',x:0,y:16,zoom:3.3,notes:'Real building and road placement; use occupancy overlay to inspect reservations.'},
 {id:'n1-blocks',name:'09 · Connected blocks',x:16,y:16,zoom:3.3,notes:'Nine automatic intersections; look for gaps, overlapping curb and abrupt cuts.'},
 {id:'n1-world-surface',name:'10 · Continuous terrain',x:32,y:0,zoom:3.3,notes:'Shared triangle mesh across chunk seams; continuous slopes and exact ground picking.'},
 {id:'n1-world-water',name:'11 · Continuous shoreline',x:32,y:-20,zoom:3.3,notes:'Submerged terrain, clipped coastline and dry land across chunk boundaries.'},
 {id:'n1-elevated',name:'12 · Grade-separated roads',x:-32,y:0,zoom:3.3,notes:'Native grade-separated crossings: elevated deck, surface approach ramp and sealed underground bore. Choose a tunnel depth to inspect underground roads.'},
 {id:'n1-open-cut',name:'13 · Inclined excavation',x:32,y:16,zoom:3.3,notes:'Real dry open cut across parcel and chunk boundaries, with an inclined floor and retaining walls.'},
 {id:'n1-tapers',name:'14 · Native width transitions',x:0,y:-32,zoom:3.3,notes:'Arterial to street and avenue to boulevard: inspect taper edges, median ends and the Lanes diagnostic.'}
];
export function makeNativeConstructionLab(fresh,buildNative,place){
 const s=makeRoadLab(fresh,SPATIAL_LAB_ID),c=Math.floor(s.size/2);
 s.seed=NATIVE_STRESS_ID;s.constructionLab=true;s.money=1000000;s.pop=0;s.citizens=[];s.minute=720;
 // The fixture never authors road tiles or graph edges directly.
 delete s.roadTopology;delete s.roadGeometry;
 const p=(cx,cy,x,y)=>({x:c+cx+x,y:c+cy+y,z:0});
 const road=(cx,cy,a,b,control=null)=>{
  const r=buildNative(s,typeof a==='string'?a:p(cx,cy,...a),typeof b==='string'?b:p(cx,cy,...b),control?{control:p(cx,cy,...control)}:null);
  if(r.error)throw Error('Native fixture '+cx+','+cy+' '+a+' → '+b+': '+r.error);
  return r;
 };
 road(-16,-16,[-5,-3],[5,-3]);road(-16,-16,[-5,0],[5,4]);
 road(0,-16,[-5,-3],[5,-3],[0,0]);road(0,-16,[-5,3],[5,3],[0,0]);
 road(16,-16,[-5,0],[5,0]);road(16,-16,[0,-5],[0,5]);
 road(-16,0,[-5,0],[5,0]);road(-16,0,[0,-5],[0,0]);
 for(const y of [-3,3])road(0,0,[-5,y],[5,y]);
 road(0,0,[0,-5],[0,5]);
 for(const y of [-2.95,-2.05,.9,2.7])road(16,0,[-5,y],[5,y]);
 const chain=road(-16,16,[-6,-2],[0,0],[-3,0]);road(-16,16,chain.to,[6,2],[3,0]);
 road(0,16,[-5,0],[5,0]);
 for(const x of [-4,-1,2,4]){const error=place(s,c+x,c+18,'park');if(error)throw Error('Native clearance building: '+error);}
 for(const y of [-4,0,4])road(16,16,[-6,y],[6,y]);
 for(const x of [-4,0,4])road(16,16,[x,-6],[x,6]);
 if(s.size>=96){
  for(const [dy,first,second] of [[-3,'arterial','street'],[3,'avenue','boulevard']]){
   const a=buildNative(s,p(0,-32,-6,dy),p(0,-32,0,dy),{section:first});if(a.error)throw Error('Taper fixture: '+a.error);
   const b=buildNative(s,a.to,p(0,-32,6,dy),{section:second});if(b.error)throw Error('Taper fixture: '+b.error);
  }
  // Wide four-arm crossing added to the existing cumulative world.
  const turnArterial=buildNative(s,p(0,32,-6,0),p(0,32,6,0),{section:'arterial'});
  if(turnArterial.error)throw Error('Turn lane arterial fixture: '+turnArterial.error);
  const turnCross=buildNative(s,p(0,32,0,-6),p(0,32,0,6),{section:'avenue'});
  if(turnCross.error)throw Error('Turn lane crossing fixture: '+turnCross.error);
  // Permanent additions to the same cumulative flat test world.
  const ring=commitNativeRoundabout(s,p(-16,-32,0,0),3);
  if(ring.error)throw Error('Roundabout fixture: '+ring.error);
  const exit=buildNative(s,ring.freeNodes[0].id,p(-16,-32,6,0));if(exit.error)throw Error('Ring approach: '+exit.error);
  const pair=commitNativeHighwayPair(s,p(16,-32,-6,0),p(16,-32,0,0));
  if(pair.error)throw Error('Highway fixture: '+pair.error);
  const continuation=commitNativeHighwayPair(s,p(16,-32,0,0),p(16,-32,6,0));
  if(continuation.error)throw Error('Highway continuation fixture: '+continuation.error);
  const on=buildNative(s,p(16,-32,-4,4.8),pair.links[0].to);
  if(on.error)throw Error('Highway entrance fixture: '+on.error);
  const off=buildNative(s,pair.links[0].to,p(16,-32,4,4.8));
  if(off.error)throw Error('Highway exit fixture: '+off.error);
  // Extend the existing highway, not a new lab or independent fixture.
  const highwayCurve=commitNativeHighwayPair(s,p(16,-32,6,0),p(16,-32,13,2));
  if(highwayCurve.error)throw Error('Curved highway fixture: '+highwayCurve.error);

  road(-32,0,[-5,0],[5,0]);
  const elevated=buildNative(s,{x:c-32,y:c-5,z:1},{x:c-32,y:c+5,z:1.5},{profile:'elevated'});
  if(elevated.error)throw Error('Elevated fixture: '+elevated.error);
  const approach=road(-32,0,[0,-19],[0,-15]);
  const ramp=buildNative(s,approach.to,elevated.from,{profile:'ramp'});
  if(ramp.error)throw Error('Ramp fixture: '+ramp.error);
  const tunnel=buildNative(s,{x:c-29,y:c-5,z:-1.5},{x:c-29,y:c+5,z:-1.5},{profile:'tunnel'});
  if(tunnel.error)throw Error('Tunnel fixture: '+tunnel.error);
 }
 // A deterministic relief patch, away from all road test cases.
 if(s.size>=96)for(let y=c-8;y<=c+8;y++)for(let x=c+24;x<=c+40;x++){
  const dx=(x-c-32)/8,dy=(y-c)/8;
  s.tiles[y*s.size+x].elevation=Math.max(0,Math.round(12*(1-dx*dx-dy*dy)));
 }
 // Basin carved directly into the native vertex field, not water tiles.
 if(s.size>=96){
  const surface=initializeWorldTerrain(s),step=s.size+1;
  for(let y=c-28;y<=c-12;y++)for(let x=c+24;x<=c+40;x++){
   const r2=((x-c-32)/8)**2+((y-c+20)/8)**2;
   if(r2<1)surface.heights[y*step+x]=5*(r2-.48)*(1-r2);
  }
  // Flat raised ground permits a dry cut without drainage.
  for(let y=c+10;y<=c+22;y++)for(let x=c+26;x<=c+38;x++)surface.heights[y*step+x]=2;
  const x=c+32,y=c+16,polygon=[{x:x-4.2,y:y-.6},{x:x+4.2,y:y-.6},{x:x+4.2,y:y+.6},{x:x-4.2,y:y+.6}];
  const cut=applyWorldOpenCut(s,{polygon,level:1.2+.1*x,gradeX:-.1});
  if(cut.error)throw Error('Open cut fixture: '+cut.error);
  // Only the isolated elevation exhibit is raised, leaving the main
  // road catalogue flat and the same camera available for each release.
  for(let y=c+12;y<=c+22;y++)for(let x=c-39;x<=c-25;x++)surface.heights[y*step+x]=.08*(x-(c-39));
  const slope=buildNative(s,{x:c-37,y:c+16,z:.16},{x:c-27,y:c+16,z:.96});
  if(slope.error)throw Error('Surface grade fixture: '+slope.error);
  const curvedSlope=buildNative(s,{x:c-37,y:c+19,z:.16},{x:c-27,y:c+19,z:.96},{section:'avenue',control:{x:c-32,y:c+21,z:.56}});
  if(curvedSlope.error)throw Error('Curved surface grade fixture: '+curvedSlope.error);
  const gradeX=buildNative(s,{x:c-32,y:c+13,z:.56},{x:c-32,y:c+18,z:.56});
  if(gradeX.error)throw Error('Graded X fixture: '+gradeX.error);
  const gradeT=buildNative(s,{x:c-35,y:c+13,z:.32},{x:c-35,y:c+16,z:.32});
  if(gradeT.error)throw Error('Graded T fixture: '+gradeT.error);
  // A flat-to-incline transition, in unused space in the SAME stress map.
  for(let y=c-36;y<=c-28;y++)for(let x=c-40;x<=c-24;x++)surface.heights[y*step+x]=Math.max(0,x-(c-35))*.08;
  const approachFlat=buildNative(s,{x:c-39,y:c-32,z:0},{x:c-35,y:c-32,z:0});
  if(approachFlat.error)throw Error('Flat grade transition fixture: '+approachFlat.error);
  const smoothGrade=buildNative(s,approachFlat.to,{x:c-27,y:c-32,z:.64});
  if(smoothGrade.error)throw Error('Smooth grade transition fixture: '+smoothGrade.error);



 }
 s.money=1000000;return s;
}
export const NATIVE_STRESS_GROUP={id:NATIVE_STRESS_ID,label:'Native construction · stress test',cases:NATIVE_STRESS_CASES};
export const CURRENT_LAB_GROUPS=[
 {id:URBAN_LAB_ID,label:'Roads · living city',cases:URBAN_LAB_CASES},
 {id:BUILDING_LAB_ID,label:'Buildings',cases:BUILDING_LAB_CASES},
 {id:STRESS_LAB_ID,label:'Performance',cases:STRESS_LAB_CASES},
 {id:SPATIAL_LAB_ID,label:'Spatial resolution',cases:SPATIAL_LAB_CASES},
 {id:PLAYABLE_ROAD_LAB_ID,label:'Roads · playable structures',cases:PLAYABLE_ROAD_LAB_CASES}
];
export const HISTORICAL_LAB_GROUPS=[
 {id:LAB_ID,label:LAB_ID,cases:LAB_CASES},
 {id:ADVANCED_LAB_ID,label:ADVANCED_LAB_ID,cases:ADVANCED_LAB_CASES},
 {id:PROFILE_LAB_ID,label:PROFILE_LAB_ID,cases:PROFILE_LAB_CASES},
 {id:DIRECTION_LAB_ID,label:DIRECTION_LAB_ID,cases:DIRECTION_LAB_CASES},
 {id:ASYMMETRIC_LAB_ID,label:ASYMMETRIC_LAB_ID,cases:ASYMMETRIC_LAB_CASES}
];
export function makeRoadLab(fresh,fixture=LAB_ID,prepareCity=null){
 if(![LAB_ID,ADVANCED_LAB_ID,PROFILE_LAB_ID,DIRECTION_LAB_ID,ASYMMETRIC_LAB_ID,URBAN_LAB_ID,BUILDING_LAB_ID,STRESS_LAB_ID,SPATIAL_LAB_ID].includes(fixture))throw Error('Unknown road lab fixture');
 const s=fresh(fixture),N=s.size,c=Math.floor(N/2);
 if(N<44)throw Error('Road lab requires a map at least 44 parcels wide');
 const at=(x,y)=>s.tiles[(c+y)*N+c+x];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const t=s.tiles[y*N+x],dist=Math.max(Math.abs(x-c),Math.abs(y-c));
  t.kind=null;t.zone=null;t.elevation=0;t.terrain=dist>23&&((x*31+y*17)%11<4)?'forest':'grass';
 }
 s.money=1000000;s.minute=720;s.day=1;
 if(fixture===SPATIAL_LAB_ID)return s;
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
 if(fixture===BUILDING_LAB_ID||fixture===STRESS_LAB_ID){
  const homes=['home','townhouse','mansion','budgetflats','apartments','luxuryflats','budgettower','residentialtower','luxurytower'];
  const shops=['shop','supermarket','boutique','discountstore','offices','departmentstore','businesscenter','mall','officetower'];
  const industry=['factory','modernworkshop','precisionworkshop','industrialhall','modernplant','steelmill','sawmill','cementplant','foodplant'];
  const services=['power','water','recycle','firestation','clinic','police','park','depot','forestry'];
  const put=(x,y,kind,zone,density)=>{const t=at(x,y);t.kind=kind;t.zone=zone;if(zone)t.zoneDensity=density;};
  if(fixture===BUILDING_LAB_ID){
   for(const [cx,cy,kinds,zone] of [[-9,-9,homes,'residential'],[9,-9,shops,'commercial'],[-9,9,industry,'industrial'],[9,9,services,null]]){
    kinds.forEach((kind,i)=>put(cx+(i%3-1)*3,cy+(Math.floor(i/3)-1)*3,kind,zone&&((zone!=='industrial'||i<5)?zone:null),Math.floor(i/3)+1));
   }
  }else{
   // Static high-density render workload. Every fourth parcel is a street.
   for(let y=-20;y<=20;y++)for(let x=-20;x<=20;x++){
    if(x%4===0||y%4===0){const arterial=x===0||y===0;road(x,y,arterial?'avenue':'citystreet');if(arterial)at(x,y).roadProfile='avenue-green';}
    else if(x%4!==2||y%4!==2){const i=((x*13+y*17)%9+9)%9;put(x,y,y<0?homes[i]:shops[i],y<0?'residential':'commercial',Math.floor(i/3)+1);}
   }
  }
  return s;
 }
 if(fixture===URBAN_LAB_ID){
  // A connected grid anchored at the real city entrance. The central
  // planted boulevard runs east-west; local roads provide frontage.
  H(0,0,0,-13,13,'avenue');
  for(let x=-13;x<=13;x++)at(x,0).roadProfile='avenue-green';
  for(const y of [-6,6])H(0,0,y,-12,12);
  for(const x of [-12,-6,0,6,12]){V(0,0,x,-6,-1);V(0,0,x,1,6);}
  const building=(x,y,kind,zone=null,density=1)=>{
   const t=at(x,y);if(t.kind)throw Error('Occupied urban lab parcel');
   t.kind=kind;t.zone=zone;if(zone)t.zoneDensity=density;
  };
  // Frontage-facing residences west, employment and retail east.
  for(const x of [-11,-10,-9,-8,-7,-5,-4,-3,-2,-1]){
   building(x,-1,x%3===0?'budgetflats':'home','residential',x%3===0?2:1);
   building(x,-5,x%3===0?'townhouse':'home','residential');
  }
  for(const x of [-11,-9,-7,-5,-2,-1])building(x,1,x%2?'home':'apartments','residential',x%2?1:2);
  for(const x of [1,2,3,4,5,7,8,9,10,11]){
   const kind=x%3===0?'offices':x%3===1?'supermarket':'shop';
   building(x,-1,kind,'commercial',kind==='offices'?2:1);
   building(x,1,x%3===0?'businesscenter':'shop','commercial',x%3===0?3:1);
  }
  for(const x of [7,9,11])building(x,5,x===9?'modernworkshop':'factory','industrial');
  building(-12,-7,'power');building(-11,-7,'water');
  building(0,-7,'power');building(1,-7,'water');
  building(12,-7,'power');building(11,-7,'water');
  building(7,-5,'recycle');building(8,-5,'clinic');building(9,-5,'firestation');building(10,-5,'police');
  building(-4,2,'park');building(-2,4,'park');building(3,5,'park');
  // Two pedestrian links across otherwise empty blocks.
  for(let y=2;y<=5;y++)at(-3,y).kind='footpath';
  for(let x=-2;x<=-1;x++)at(x,3).kind='footpath';
  for(let y=2;y<=5;y++)at(3,y).kind=y===5?'park':'footpath';
  s.pop=132;s.minute=450;
  if(prepareCity)prepareCity(s);
  return s;
 }
 if(fixture===ASYMMETRIC_LAB_ID){
  const oriented=(cx,cy,y,key,sign)=>{
   H(cx,cy,y,-5,5,'avenue');
   for(let x=-5;x<=5;x++){const t=at(cx+x,cy+y);t.roadProfile=key;t.roadFlow={in:[sign,0],out:[sign,0]};}
  };
  oriented(-9,0,-2,'avenue-oneway',1);oriented(-9,0,2,'avenue-oneway',-1);
  V(-9,0,-5,-1,1);V(-9,0,5,-1,1);
  oriented(9,0,-2,'avenue-asymmetric',1);oriented(9,0,2,'avenue-asymmetric',-1);
  return s;
 }
 if(fixture===DIRECTION_LAB_ID){
  const one=(cx,cy,points,loop=false)=>{
   path(cx,cy,points);
   const dir=(a,b)=>[Math.sign(b[0]-a[0]),Math.sign(b[1]-a[1])];
   for(let i=0;i<points.length;i++){
    const p=points[i],prev=i?points[i-1]:loop?points.at(-1):p,next=i<points.length-1?points[i+1]:loop?points[0]:p;
    const t=at(cx+p[0],cy+p[1]);t.roadProfile='street-oneway';
    t.roadFlow={in:prev===p?dir(p,next):dir(prev,p),out:next===p?dir(prev,p):dir(p,next)};
   }
   if(loop)link(cx+points.at(-1)[0],cy+points.at(-1)[1],cx+points[0][0],cy+points[0][1]);
  };
  one(-9,0,seq(-4,4,x=>[x,-2]));one(-9,0,seq(-4,4,x=>[-x,2]));
  V(-9,0,-4,-1,1);V(-9,0,4,-1,1);
  one(9,0,[...seq(-3,3,x=>[x,-3]),...seq(-2,3,y=>[3,y]),...seq(-2,3,x=>[-x,3]),...seq(-2,2,y=>[-3,-y])].filter((p,i,arr)=>i===0||p[0]!==arr[i-1][0]||p[1]!==arr[i-1][1]),true);
  return s;
 }
 if(fixture===PROFILE_LAB_ID){
  const profile=(cx,cy,points,type,key)=>{path(cx,cy,points,type);for(const [x,y] of points)at(cx+x,cy+y).roadProfile=key;};
  const row=(cx,cy,y,key,type='avenue')=>profile(cx,cy,seq(-5,5,x=>[x,y]),type,key);
  H(-13,-13,-3,-5,5,'road');H(-13,-13,0,-5,5,'citystreet');H(-13,-13,3,-5,5,'street');
  ['avenue-open','avenue-painted','avenue-concrete','avenue-green'].forEach((key,i)=>row(0,-13,-4+i*3,key));
  row(13,-13,-2,'highway-four','highway');row(13,-13,2,'highway-six','highway');
  profile(-13,0,seq(-5,5,x=>[x,0]),'highway','highway-six');
  for(let x=0;x<=5;x++)at(-13+x,0).roadProfile='highway-four';
  row(0,0,0,'avenue-green');
  profile(0,0,seq(-5,5,y=>[0,y]),'avenue','avenue-concrete');at(0,0).roadProfile='avenue-green';
  profile(13,0,[[-5,-3],[-4,-3],[-3,-3],[-2,-2],[-1,-1],[0,0],[1,0],[2,0],[3,1],[4,2],[5,3]],'highway','highway-six');
  row(-13,13,0,'highway-six','highway');
  path(-13,13,[[-5,4],[-4,3],[-3,2],[-3,1]]);link(-16,14,-16,13);
  path(-13,13,[[5,-4],[4,-3],[3,-2],[3,-1]]);link(-10,12,-10,13);
  for(let y=8;y<=18;y++)for(let x=-1;x<=1;x++)at(x,y).terrain='water';
  profile(0,13,seq(-5,5,x=>[x,0,Math.min(3,5-Math.abs(x))]),'highway','highway-six');
  row(13,13,-3,'avenue-green');row(13,13,3,'avenue-painted');
  for(const x of [-3,0,3]){
   V(13,13,x,-5,-4);V(13,13,x,-2,2);V(13,13,x,4,5);
  }
  return s;
 }
 if(fixture===ADVANCED_LAB_ID){
  // 10: a diagonal crosses an orthogonal road at a shared node.
  H(-13,-13,0,-5,5);path(-13,-13,seq(-4,4,i=>[i,i]));
  // 11: two diagonal branches and a third straight approach.
  path(0,-13,[[0,5],[0,4],[0,3],[0,2],[0,1],[0,0],[-1,-1],[-2,-2],[-3,-3],[-4,-4]]);
  path(0,-13,[[0,0],[1,-1],[2,-2],[3,-2],[4,-1],[5,-1]]);
  // 12: seamless changes in road class and width.
  H(13,-13,0,-5,-2,'road');H(13,-13,0,-1,1,'citystreet');H(13,-13,0,2,5,'avenue');
  link(11,-13,12,-13);link(14,-13,15,-13);
  V(13,-13,0,-4,-1,'street');V(13,-13,0,1,4,'avenue');
  link(13,-14,13,-13);link(13,-12,13,-13);
  // 13: elevated highway crosses the surface arterial without joining it.
  // Four diagonal ramps connect the arterial to the highway.
  path(-13,0,seq(-5,5,x=>[x,0,3]).filter(p=>p[0]!==0),'highway');
  V(-13,0,0,-5,5,'avenue');
  for(const side of [-1,1])for(const end of [-1,1]){
   path(-13,0,[[side*3,end,2],[side*2,end*2,1],[side,end*3,0]]);
   link(-13+side*4,0,-13+side*3,end);
   link(-13+side,end*3,-13,end*3);
  }
  // 14: a stepped natural slope with two ground-level roads following it.
  for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++)at(x,y).elevation=Math.max(0,Math.floor((x+5)/3));
  H(0,0,-2,-5,5);H(0,0,2,-5,5,'avenue');
  // 15: switchback alignment on a terraced hillside.
  for(let y=-5;y<=5;y++)for(let x=8;x<=18;x++)at(x,y).elevation=Math.floor((y+5)/2);
  path(13,0,[[-5,-4],[-4,-4],[-3,-4],[-2,-4],[-1,-4],[0,-3],[0,-2],[-1,-1],[-2,-1],[-3,-1],[-4,0],[-4,1],[-3,2],[-2,2],[-1,2],[0,2],[1,3],[2,4],[3,4],[4,4]]);
  // 16: parallel decks over the same river.
  for(let y=8;y<=18;y++)for(let x=-15;x<=-11;x++)at(x,y).terrain='water';
  for(const y of [-2,2])path(-13,13,seq(-5,5,x=>[x,y,Math.min(3,5-Math.abs(x))]),y===-2?'highway':'citystreet');
  // 17: parallel underground corridors through a low ridge.
  for(let y=8;y<=18;y++)for(let x=-2;x<=2;x++)at(x,y).elevation=3;
  for(const y of [-2,2])path(0,13,seq(-5,5,x=>[x,y,Math.abs(x)>=4?0:Math.abs(x)===3?-1:-2]));
  // 18: compact urban network with multiple connected intersections.
  for(const y of [-4,0,4])H(13,13,y,-5,5,'citystreet');
  for(const x of [-4,0,4])V(13,13,x,-5,5,'citystreet');
  return s;
 }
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

// Free construction uses the exact same native world and production tools as
// the fixed fixture, but contains no authored roads, buildings or citizens.
export const NATIVE_SANDBOX_CASE={id:'n1-sandbox',name:'Free construction',x:0,y:0,zoom:2.8,notes:'Blank world · build any road · no simulation or budget limit.'};
export function makeNativeSandbox(fresh,seed='native-sandbox'){
 const s=fresh(seed);for(const t of s.tiles){t.kind=null;t.zone=null;delete t.roadType;}
 delete s.roadTopology;delete s.roadGeometry;s.nativeRoadOnly=true;s.constructionLab=true;s.money=1e12;s.pop=0;s.citizens=[];s.minute=720;
 initializeWorldTerrain(s);return s;
}
