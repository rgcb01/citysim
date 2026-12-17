import {nativeSurfaceRoadbed,nativeGradedJunctions,SURFACE_MAX_GRADE,SURFACE_MAX_EARTHWORK} from './road-surface-bed.mjs';
import {nativeSection,nativeRoadReserve,validNativeSection,validNativeLanes,validNativeDirection,nativeOneWay} from './road-cross-section.mjs';
import {inspectTerrainEarthwork} from './world-terrain-volume.mjs';
import {planNativeTunnelApproach} from './road-tunnel-approach.mjs';
import {tunnelVolume,tunnelAccessCut,roadAccessCuts} from './road-tunnel-geometry.mjs';
import {inspectTerrainVolume} from './world-terrain-volume.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {planBridgePiers} from './bridge-supports.mjs';
import {pierVolume} from './bridge-support-geometry.mjs';
import {roadIntersectsPolygon} from './road-clearance.mjs';
import {inspectWorldCorridor} from './world-corridors.mjs';
import {makeNativeVerticalProfile} from './road-vertical.mjs';
import {worldCellIsLevel,createWorldSurface} from './world-space.mjs';
import {cubicMotionPoint} from './road-motion.mjs';
import {makeMotionCurve} from './road-motion.mjs';
// Initial graph-native construction: a straight ordinary street between
// two existing persistent nodes. Shared by gameplay and the integrated lab.
import {createRoadGraph,syncCityRoadGraph,reconcileRoadTopology,nativeAlignment,nativeAlignmentProblem,splitCubic} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
import {roadConflicts} from './road-clearance.mjs';
import {NATIVE_ROAD_RESERVE,roadLandFootprint,nativeOccupancyMask,landCellConflict,nativeBuildingRoadObstacles,nativeParcelRoadObstacles,convexFootprintsOverlap} from './construction-space.mjs';
import {roadHalfWidth} from './road-geometry.mjs';
import {roadTypes} from './traffic.mjs';
import {cubicCrossings} from './road-intersections.mjs';
const WIDTH=roadHalfWidth.citystreet,RESERVE=NATIVE_ROAD_RESERVE;
// Sloped ramps: ground may sit this far above the ramp edge (cross slope),
// and fall this far below it (retaining walls).
// Ramps on slopes: a shallow cut (same limit as graded surface roads) or
// an embankment between retaining walls up to RAMP_MAX_WALL.
export const CONNECTOR_GORE=3;
// Samples of a connector farther than CONNECTOR_GORE (along the curve)
// from the shared node must clear the deck pavement plus its own reserve.
function connectorGoreProblem(points,node,pieces,reserve){
 const sample=(p,n)=>Array.from({length:n+1},(_,i)=>cubicMotionPoint(p,i/n));
 const deck=pieces.map(e=>({line:sample(e.points,48),r:nativeSection(e).halfWidth}));
 const seg=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);};
 const curve=sample(points,64),atStart=Math.hypot(curve[0].x-node.x,curve[0].y-node.y)<1e-6,ordered=atStart?curve:curve.slice().reverse();
 let along=0;
 for(let i=1;i<ordered.length;i++){
  along+=Math.hypot(ordered[i].x-ordered[i-1].x,ordered[i].y-ordered[i-1].y);
  if(along<=CONNECTOR_GORE)continue;
  for(const {line,r} of deck)for(let k=1;k<line.length;k++)if(Math.abs(line[k].z-ordered[i].z)<.65&&seg(ordered[i],line[k-1],line[k])<r+reserve-1e-9)return true;
 }
 return false;
}
export const RAMP_GROUND_TOLERANCE=.45,RAMP_MAX_WALL=3;
export function nativeLinkMask(state,x,y){
 return nativeOccupancyMask(state,x,y);
}
function nearbyPathDistances(graph,data,starts,cap=1.5){
 const adj=new Map();
 for(const e of data.edges){
  const p=e.points||graph.edgePoints(e.id),length=p.slice(1).reduce((n,v,i)=>n+Math.hypot(v.x-p[i].x,v.y-p[i].y,v.z-p[i].z),0);
  for(const [a,b] of [[e.from,e.to],[e.to,e.from]]){if(!adj.has(a))adj.set(a,[]);adj.get(a).push({b,length});}
 }
 return new Map(starts.map(start=>{
  const best=new Map([[start,0]]),queue=[start];
  for(let i=0;i<queue.length;i++){const a=queue[i],d=best.get(a);for(const {b,length} of adj.get(a)||[]){const next=d+length;if(next<=cap&&next<(best.get(b)??Infinity)-1e-9){best.set(b,next);queue.push(b);}}}
  return [start,best];
 }));
}
// Identify a motorway attachment at a node or an exact interior snap.
// A branch must travel with the carriageway; an ordinary road tool can
// create an entrance or exit without a separate ramp palette item.
function highwayContact(graph,links,p){
 for(const e of links){
  if(e.section!=='highway'||e.profile)continue;
  if(e.from===p.id||e.to===p.id){const t=e.from===p.id?0:1;return {e,t,tangent:cubicMotionPoint(e.points,t)};}
  const hit=graph.nearest(p,{maxDistance:.025,maxHeightDifference:1e-6});
  if(hit?.edge===e.id&&hit.t>1e-6&&hit.t<1-1e-6)return {e,t:hit.t,tangent:cubicMotionPoint(e.points,hit.t)};
 }
 return null;
}
export function planNativeConnection(state,from,to,options=null){
 if(options?.section==='highway'){
  if(options.profile==='tunnel')return {error:'Highway carriageways cannot use bored tunnels yet',cost:0};
  options={...options,direction:'forward'};
 }
 if(!validNativeDirection(options?.direction)||nativeOneWay(options)&&(options?.profile==='tunnel'||nativeSection(options).median>0&&options?.section!=='highway'))return {error:'One-way roads require a street, avenue or highway without median',cost:0};
 if(!validNativeLanes(options?.section,options?.lanes))return {error:'Only highways choose 2 or 3 lanes',cost:0};
 if(!validNativeSection(options?.section)||options?.profile==='tunnel'&&options?.section&&options.section!=='street')return {error:'Choose a valid road section; bored tunnels currently use Street',cost:0};
 if(options?.profile==='tunnel-approach'){
  // Below the water table the access becomes a sealed, drained concrete
  // trough: buildable, at extra cost, and kept dry by the world surface.
  const p=planNativeTunnelApproach(state,from,to);if(p.error)return p;const sealed=p.requiresDrainage===true;
  const fail=error=>({...p,error,cost:0});
  if(!state.worldTerrain)return fail('Initialize native terrain first');
  const shadow={...state},runtime=roadRuntime(state)||reconcileRoadTopology(shadow),topology=(roadRuntime(state)?state:shadow).roadTopology,links=topology.nativeLinks||[],nodes=runtime.graph.serialize().nodes;
  const tunnel=links.find(e=>e.profile==='tunnel'&&(e.from===to||e.to===to));
  if(!tunnel||links.some(e=>e.profile==='tunnel-access'&&e.to===to))return fail('Tunnel endpoint already has an access');
  let nextId=topology.nextId,freeNodes=[],ground=p.points[0];
  if(typeof from!=='string'){
   if(nodes.some(n=>Math.hypot(n.x-ground.x,n.y-ground.y,n.z-ground.z)<.025))return fail('Select the existing ground node');
   from='rn:'+nextId++;freeNodes.push({id:from,...ground});
  }
  const id='re:'+nextId++,link={id,from,to,kind:'citystreet',points:p.points,profile:'tunnel-access',tunnelId:tunnel.id,...(sealed?{sealed:true}:{})},cut=tunnelAccessCut(link,tunnel);
  if(!cut)return fail('Invalid dry access geometry');
  const work=inspectTerrainEarthwork(state,cut);
  if(work.error||work.minDelta< -1e-8||work.wetArea>1e-8||!sealed&&Math.min(...cut.polygon.map(v=>cut.level+cut.gradeX*v.x+cut.gradeY*v.y))<work.waterLevel-1e-8)return fail(sealed?'Access requires a cut without fill on dry land':'Access requires a dry cut without fill');
  if(links.length>=2048||(topology.freeNodes?.length||0)+freeNodes.length>4096)return fail('Native network capacity reached');
  const length=makeMotionCurve(p.points).length,cost=Math.ceil(length*100+work.cut*30+(sealed?length*120+work.cut*40:0));
  if(state.money<cost)return fail('Not enough funds');
  const portal=cubicMotionPoint(p.points,cut.endT);
  return {...p,error:null,previewOnly:false,cost,cut:work.cut,coveredVolume:0,openPolygon:cut.polygon,coveredPolygon:[],sealed,portal:{x:portal.x,y:portal.y,z:cut.level+cut.gradeX*portal.x+cut.gradeY*portal.y},id,from,to,freeNodes,nextId,nextLinks:[...links,link],junctions:[],newIds:[id],terrainChanged:true};
 }
 const fail=error=>({error,cost:0});
 const N=state.size||Math.sqrt(state.tiles.length),shadow={...state},runtime=roadRuntime(state)||reconcileRoadTopology(shadow),g=runtime.graph,data=g.serialize(),nodes=new Map(data.nodes.map(n=>[n.id,n]));
 let nextId=(roadRuntime(state)?state:shadow).roadTopology.nextId;const freeNodes=[],elevated=options?.profile==='elevated',ramp=options?.profile==='ramp',tunnel=options?.profile==='tunnel',vertical=elevated||ramp||tunnel;
 const surface=state.worldTerrain?createWorldSurface(state):null;
 function resolve(value){
  if(typeof value==='string')return nodes.get(value);
  if(!value||![value.x,value.y,value.z].every(Number.isFinite)||value.x<0||value.y<0||value.x>=N||value.y>=N)return null;
  const t=state.tiles[Math.floor(value.y)*N+Math.floor(value.x)];
  const ground=surface?.sample(value.x,value.y);
  // A point snapped onto an existing graded road carries the roadbed
  // height, not the natural ground height; accept it so T junctions can
  // attach to the interior of sloped roads.
  const onRoad=()=>{const hit=g.nearest(value,{maxDistance:.02,maxHeightDifference:.02});return !!hit&&((roadRuntime(state)?state:shadow).roadTopology.nativeLinks||[]).some(e=>e.id===hit.edge&&!e.profile);};
  if(!t||Math.abs(value.z)>32||!vertical&&(t.terrain==='water'||(ground?ground.submerged||Math.abs(ground.z-value.z)>1e-6&&!onRoad():(t.elevation||0)/3!==value.z&&!onRoad())))return null;
  // A point on an existing node reuses that node instead of duplicating it.
  const same=[...nodes.values()].find(n=>Math.hypot(n.x-value.x,n.y-value.y,n.z-value.z)<.025);
  if(same)return same;
  const p={id:'rn:'+nextId++,x:value.x,y:value.y,z:value.z};nodes.set(p.id,p);freeNodes.push(p);return p;
 }
 const a=resolve(from),b=resolve(to);
 if(!a||!b||a.id===b.id)return fail('Choose distinct nodes or free points on level land');
 from=a.id;to=b.id;
 // Surface profiles follow actual world heights, with derived roadbed sections.
 if(!vertical&&!surface&&Math.abs(a.z-b.z)>1e-9)return fail('Initialize world terrain for graded roads');
 const existing=(roadRuntime(state)?state:shadow).roadTopology.nativeLinks||[],startHighway=highwayContact(g,existing,a),endHighway=highwayContact(g,existing,b);
 let access=null;
 if(!vertical&&options?.section!=='highway'&&(startHighway||endHighway)){
  if(startHighway&&endHighway)return fail('Connect highway accesses one at a time');
  if(nativeSection(options).median>0)return fail('Use a street or avenue for highway access');
  const h=startHighway||endHighway,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),t=h.tangent,tl=Math.hypot(t.dx,t.dy);
  const angle=Math.atan2(Math.abs(t.dx*dy-t.dy*dx),t.dx*dx+t.dy*dy);
  if(length<1.5||!tl||angle<Math.PI/9||angle>Math.PI/3)return fail('Highway access needs a downstream approach at 20–60 degrees');
  // Curve control reduces the angle near the highway without becoming
  // tangent enough to produce overlapping parallel road reservations.
  const sign=startHighway?1:-1,origin=startHighway?a:b,ux=dx/length,uy=dy/length,hx=t.dx/tl,hy=t.dy/tl;
  const vx=ux*.8+hx*.2,vy=uy*.8+hy*.2;
  const control=options?.control??{x:origin.x+sign*vx*length*.5,y:origin.y+sign*vy*length*.5,z:a.z};
  options={...options,direction:'forward',control};access=startHighway?'exit':'entrance';
 }
 // Highway interchanges: a one-way connector may leave or join an elevated
 // highway deck, at a deck node or at an interior point that splits the
 // deck (with its piers), like a city builder's motorway connector.
 const deckContact=p=>{
  for(const e of existing){
   if(e.section!=='highway'||e.profile!=='elevated')continue;
   if(e.from===p.id||e.to===p.id){const t=e.from===p.id?0:1;return {e,t,tangent:cubicMotionPoint(e.points,t)};}
   const hit=g.nearest(p,{maxDistance:.025,maxHeightDifference:1e-6,edgeFilter:id=>id===e.id});
   if(hit&&hit.t>1e-6&&hit.t<1-1e-6)return {e,t:hit.t,tangent:cubicMotionPoint(e.points,hit.t)};
  }
  return null;
 };
 const connector=(elevated||ramp)&&options?.section!=='highway',startDeck=connector?deckContact(a):null,endDeck=connector?deckContact(b):null;
 let deckAccess=null;
 if(startDeck||endDeck){
  if(startDeck&&endDeck)return fail('Connect highway accesses one at a time');
  if(nativeSection(options).median>0)return fail('Use a street or avenue for a highway connector');
  const h=startDeck||endDeck,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),t=h.tangent,tl=Math.hypot(t.dx,t.dy);
  const angle=Math.atan2(Math.abs(t.dx*dy-t.dy*dx),t.dx*dx+t.dy*dy);
  if(length<1.5||!tl||angle<Math.PI/9||angle>Math.PI/3)return fail('Highway connector needs a downstream approach at 20–60 degrees');
  const sign=startDeck?1:-1,origin=startDeck?a:b,ux=dx/length,uy=dy/length,hx=t.dx/tl,hy=t.dy/tl;
  const vx=ux*.8+hx*.2,vy=uy*.8+hy*.2;
  const control=options?.control??{x:origin.x+sign*vx*length*.5,y:origin.y+sign*vy*length*.5,z:a.z};
  options={...options,direction:'forward',control};access=startDeck?'exit':'entrance';deckAccess={...h,node:startDeck?a:b};
 }
 // On a straight continuation match the tangent of the existing road
 // automatically. Never modify an existing alignment or guess a grade
 // at a junction with ambiguous directions.
 const dx=b.x-a.x,dy=b.y-a.y,span=Math.hypot(dx,dy),ux=dx/span,uy=dy/span;
 const straight=span>0&&(!options?.control||Math.abs((options.control.x-a.x)*uy-(options.control.y-a.y)*ux)<1e-7);
 function continuationGrade(n,atStart){
  // The one arm exactly opposite the new road (a straight continuation,
  // also through a junction) fixes the grade; anything else is ambiguous.
  const arms=existing.filter(e=>!e.profile&&(e.from===n.id||e.to===n.id)).map(e=>{const p=e.from===n.id?e.points:e.points.slice().reverse(),vx=p[1].x-p[0].x,vy=p[1].y-p[0].y,l=Math.hypot(vx,vy);return {l,along:l<1e-8?0:(vx*ux+vy*uy)/l*(atStart?-1:1),grade:l<1e-8?0:(p[1].z-p[0].z)/l*(atStart?-1:1)};}).filter(v=>v.l>=1e-8&&v.along>=.99999);
  return arms.length===1?arms[0].grade:null;
 }
 const startGrade=!vertical&&surface&&straight?continuationGrade(a,true):null,endGrade=!vertical&&surface&&straight?continuationGrade(b,false):null;
 const profile=makeNativeVerticalProfile(a,b,{control:options?.control??null,startGrade,endGrade,maxGrade:!vertical&&options?.section!=='highway'?SURFACE_MAX_GRADE:.12});
 const points=profile.error?null:profile.points;
 if(!points&&vertical&&/grade/.test(profile.error||'')){const rise=Math.abs(b.z-a.z),run=rise/.12;return fail((ramp?'Ramp':'Elevated road')+' too steep: a rise of '+rise.toFixed(2)+' needs at least '+run.toFixed(1)+' u (max 12%)'+(run>12?'; draw the bridge from the ground for automatic ramps':''));}
 if(!points)return fail(profile.error||'Use a road of 0.25–12 parcels with a gentle forward curve');
 const length=makeMotionCurve(points).length;
 if(data.edges.some(e=>e.from===from&&e.to===to||e.from===to&&e.to===from))return fail('Nodes are already connected');
 // One atomic topology proposal. Preserve the old ID on the first
 // fragment; all other fragments and junctions use monotonic IDs.
 const oldLinks=(roadRuntime(state)?state:shadow).roadTopology.nativeLinks||[],nativeIds=new Set(oldLinks.map(e=>e.id)),id='re:'+nextId++;
 let nextLinks=[],junctions=[],newIds=[];
 if(tunnel){
  const bore=tunnelVolume(points);
  if(!bore||bore.zMin< -32)return fail('Tunnel requires a straight level alignment');
  const terrain=inspectTerrainVolume(state,bore);
  if(terrain.error)return fail(terrain.error);
  if(terrain.minCover<bore.minCover-1e-8||terrain.solidVolume<terrain.volume-1e-8)return fail('Tunnel requires continuous solid ground and sufficient cover');
  if(nativeWorldVolumes(state).queryPrism({...bore,clearance:.05}).length)return fail('Tunnel bore intersects an occupied volume');
  const footprint=roadLandFootprint(points);
  for(const {x,y} of footprint.cells){
   if(x<0||y<0||x>=N||y>=N)return fail('Tunnel leaves the map');
   const t=state.tiles[y*N+x];if(t.kind&&t.kind!=='road'||t.urbanOwner!==undefined||t.overpass||t.wallEast||t.wallSouth)return fail('Tunnel intersects protected legacy construction');
  }
  try{
   const candidate=createRoadGraph(data);for(const p of freeNodes)candidate.addNode(p,p.id);
   candidate.addEdge(from,to,{id,kind:'citystreet',width:2*RESERVE-.16,controls:points.slice(1,3)});
   if(roadConflicts(candidate,id,{radiusForEdge:v=>v.id===id?RESERVE:nativeIds.has(v.id)?nativeRoadReserve(oldLinks.find(e=>e.id===v.id)):v.width/2+.08}).length)return fail('Tunnel needs clearance from other roads');
  }catch(err){return fail('Cannot validate tunnel: '+err.message);}
  if(oldLinks.length>=2048||((roadRuntime(state)?state:shadow).roadTopology.freeNodes?.length||0)+freeNodes.length>4096)return fail('Native network capacity reached');
  const cost=Math.ceil(length*roadTypes.citystreet.cost*4+terrain.solidVolume*75);
  if(!Number.isFinite(state.money)||state.money<cost)return fail('Not enough funds');
  return {error:null,id,from,to,points,cost,cells:footprint.cells.map(({x,y,mask})=>({k:y*N+x,mask})),freeNodes,nextId,nextLinks:[...oldLinks,{id,from,to,kind:'citystreet',points,profile:'tunnel'}],junctions:[],newIds:[id],bore};
 }
 // Elevated links are deliberately independent decks for now. Interior
 // same-level crossings require a later grade-aware junction planner.
 if(vertical){
  // First ramp implementation: a dry, level approach strip, with one
  // surface endpoint and one existing elevated deck endpoint. No cuts,
  // tunnels, or unsupported floating endpoints are authorized.
  // The low end sits on the ground surface, level or sloped (not water).
  const isGround=n=>{const t=state.tiles[Math.floor(n.y)*N+Math.floor(n.x)];if(!t||t.terrain==='water')return false;if(!surface)return worldCellIsLevel(state,Math.floor(n.x),Math.floor(n.y),n.z)&&(t.elevation||0)/3===n.z;const g=surface.sample(n.x,n.y);return !!g&&!g.submerged&&Math.abs(g.z-n.z)<1e-6;};
  const low=a.z<b.z?a:b,high=low===a?b:a;
  if(ramp&&(!isGround(low)||high.z-low.z<.73||!(deckAccess?.node===high)&&!oldLinks.some(e=>e.profile==='elevated'&&(e.from===high.id||e.to===high.id))))return fail('Ramp needs a ground endpoint and an existing elevated deck node');
  // Decks and ramps keep their chosen cross section (Street to Highway).
  const deckReserve=nativeRoadReserve(options),deckSection=nativeSection(options);
  // Piers of the deck a connector leaves (or joins) right at the split
  // carry both roadways; they are not obstacles to the connector.
  const sharedPiers=deckAccess?(deckAccess.e.piers||[]).map((v,i)=>({v,i})).filter(({v})=>{const q=pierVolume(deckAccess.e.points,v);return Math.hypot(q.x-deckAccess.node.x,q.y-deckAccess.node.y)<3;}).map(({i})=>deckAccess.e.id+':pier:'+i):[];
  const corridor=inspectWorldCorridor(state,{points,radius:deckReserve,ignore:sharedPiers,clearance:.1});
  if(corridor.error)return fail(corridor.error);
  if(!ramp&&(corridor.minGroundClearance<.65||corridor.sections.some(s=>s.terrain.waterVolume>1e-8)))return fail('Elevated deck requires .65 clearance above terrain and dry deck');
  // On slopes the ramp rides an embankment between retaining walls: the
  // ground may fall away below it (up to RAMP_MAX_WALL) and rise into it
  // only as a shallow cut; at the low end it meets the surface.
  if(ramp){
   for(const sec of corridor.sections){
    const top=Math.max(sec.from.z,sec.to.z),bottom=Math.min(sec.from.z,sec.to.z);
    if(sec.terrain.waterVolume>1e-8)return fail('Ramp requires a dry approach strip');
    if(sec.terrain.maxHeight>top+RAMP_GROUND_TOLERANCE)return fail('Ramp would cut into the slope: land it where the ground falls away or is level');
    if(sec.terrain.minHeight<bottom-RAMP_MAX_WALL)return fail('Ramp embankment too tall: land it on higher ground');
   }
  }
  const footprint=roadLandFootprint(points,deckReserve);
  for(const {x,y} of footprint.cells){
   if(x<0||y<0||x>=N||y>=N)return fail('Connection leaves the map');
   const t=state.tiles[y*N+x];if(t.kind&&t.kind!=='road'||t.urbanOwner!==undefined||ramp&&(t.zone||t.terrain==='water'))return fail('Vertical road intersects protected land');
  }
  if(corridor.blockers.some(v=>v.kind!=='road'))return fail('Elevated deck intersects occupied volume');
  // A connector at an interior deck point splits that deck in two; each
  // half keeps its own piers (re-planned if a half was left without one).
  let deckPieces=null;
  if(deckAccess&&deckAccess.t>0&&deckAccess.t<1){
   const e=deckAccess.e,t=deckAccess.t,part=splitCubic(e.points,t),node=deckAccess.node.id;
   if(Math.hypot(part.left[0].x-part.left[3].x,part.left[0].y-part.left[3].y)<.5||Math.hypot(part.right[0].x-part.right[3].x,part.right[0].y-part.right[3].y)<.5)return fail('Highway connector too close to the end of the deck');
   const piers=(e.piers||[]).filter(v=>Math.abs(v.t-t)>.02),second='re:'+nextId++;
   deckPieces=[{...e,to:node,points:part.left,piers:piers.filter(v=>v.t<t).map(v=>({...v,t:v.t/t}))},{...e,id:second,from:node,points:part.right,piers:piers.filter(v=>v.t>t).map(v=>({...v,t:(v.t-t)/(1-t)}))}];
   const carried=[e.id,...oldLinks.filter(v=>v.profile==='elevated'&&v.id!==e.id&&[v.from,v.to].some(n=>n===e.from||n===e.to)).map(v=>v.id)];
   for(const piece of deckPieces)if(!piece.piers.length){const sup=planBridgePiers(state,piece.points,{ignore:carried});if(sup.error)return fail('Highway connector: '+sup.error);piece.piers=sup.piers;}
  }
  try{
   const candidate=createRoadGraph(data);
   for(const p of freeNodes)candidate.addNode(p,p.id);
   if(deckPieces)candidate.removeEdge(deckAccess.e.id);
   candidate.addEdge(from,to,{id,kind:'citystreet',width:2*deckReserve-.16,controls:points.slice(1,3)});
   const paths={edges:[...candidate.serialize().edges.filter(e=>e.id!==id),...(deckPieces||[])]};
   let clash=roadConflicts(candidate,id,{junctionDistances:nearbyPathDistances(candidate,deckPieces?paths:data,[from,to]),radiusForEdge:v=>v.id===id?deckReserve:nativeIds.has(v.id)?nativeRoadReserve(oldLinks.find(e=>e.id===v.id)):v.width/2+.08});
   // Against the deck it leaves, the connector tapers out of the carriageway
   // through a gore: overlap is allowed only within CONNECTOR_GORE of the
   // node, also across a joint between deck pieces.
   const gore=deckAccess?[...(deckPieces||[]),...oldLinks.filter(v=>v.id!==deckAccess.e.id&&v.section==='highway'&&v.profile==='elevated'&&(near=>near.has(v.from)||near.has(v.to))(nearbyPathDistances(candidate,paths,[deckAccess.node.id],CONNECTOR_GORE).get(deckAccess.node.id)))]:[];
   if(!deckPieces&&deckAccess)gore.push(deckAccess.e);
   const goreIds=new Set(gore.map(v=>v.id));clash=clash.filter(c=>!goreIds.has(c.id));
   if(clash.length)return fail('Elevated road needs clearance from other roads');
   if(gore.length&&connectorGoreProblem(points,deckAccess.node,gore,deckReserve))return fail('Highway connector must diverge from the deck: draw it at 20–60 degrees away from the carriageway');
  }catch(err){return fail('Cannot validate elevated connection: '+err.message);}
  if(oldLinks.length>=2048||((roadRuntime(state)?state:shadow).roadTopology.freeNodes?.length||0)+freeNodes.length>4096)return fail('Native network capacity reached');
  const supports=ramp?{piers:[],cost:0}:planBridgePiers(state,points);
  if(supports.error)return fail(supports.error);
  const cost=Math.ceil(length*roadTypes.citystreet.cost*(ramp?2:3)*deckSection.costFactor)+supports.cost;
  if(state.money<cost)return fail('Not enough funds');
  return {error:null,id,from,to,points,cost,cells:footprint.cells.map(({x,y,mask})=>({k:y*N+x,mask})),freeNodes,nextId,nextLinks:[...(deckPieces?oldLinks.flatMap(e=>e.id===deckAccess.e.id?deckPieces:[e]):oldLinks),{id,from,to,kind:'citystreet',points,profile:ramp?'ramp':'elevated',...(nativeOneWay(options)?{direction:'forward'}:{}),...(options?.section&&options.section!=='street'?{section:options.section}:{}),...(options?.section==='highway'&&options?.lanes===2?{lanes:2}:{}),...(ramp?{}:{piers:supports.piers})}],junctions:deckPieces?[deckAccess.node]:[],newIds:[id],corridor,...(access?{access}:{})};
 }
 const footprint=roadLandFootprint(points,nativeRoadReserve(options)),needsBed=!!surface&&(points.some(p=>Math.abs(p.z-a.z)>1e-8)||footprint.cells.some(({x,y})=>!worldCellIsLevel(state,x,y,a.z)));
 let earthwork=null;
 if(needsBed){
  const bed=nativeSurfaceRoadbed({id:'preview',points,section:options?.section});
  if(!bed)return fail('Curve too tight for a graded roadbed; use a gentler curve');
  earthwork={cut:0,fill:0};
  for(const section of bed.sections){
   const work=inspectTerrainEarthwork(state,section);
   if(work.error||work.wetArea>1e-8||work.minDelta< -SURFACE_MAX_EARTHWORK||work.maxDelta>SURFACE_MAX_EARTHWORK||section.polygon.some(p=>section.level+section.gradeX*p.x+section.gradeY*p.y<work.waterLevel-1e-8)){
    // Overlapping a tunnel access trough is the usual cause next to one.
    const trough=roadAccessCuts(state).some(c=>convexFootprintsOverlap(c.polygon,section.polygon));
    return fail(trough?'Too close to a tunnel access trough: continue straight from its top, or keep the street clear of the trough':'Terrain exceeds road cut/fill limits; smooth it or use a bridge');
   }
   earthwork.cut+=work.cut;earthwork.fill+=work.fill;
  }
 }
 const cuts=new Map(),incoming=[],splitBeds=[];
 const interior=t=>t>1e-6&&t<1-1e-6;
 const endpoint=(t,a,b)=>interior(t)?null:t<.5?a:b;
 function cut(list,t,node){if(interior(t)&&!list.some(v=>Math.abs(v.t-t)<1e-6))list.push({t,node});}
 function nodeAt(hit){
  let j=junctions.find(v=>Math.hypot(v.x-hit.x,v.y-hit.y,v.z-hit.z)<1e-6);
  if(j)return j.id;
  j={id:'rn:'+nextId++,x:hit.x,y:hit.y,z:hit.z};freeNodes.push(j);junctions.push(j);return j.id;
 }
 function splitLink(link,list,created){
  let lo=0,from=link.from,remaining=link.points,edgeId=link.id;
  // Curved graded roads keep one grade plane across all their pieces.
  const parent=link.earthwork?nativeSurfaceRoadbed(link):null,a0=link.points[0],b0=link.points[3];
  const curved=link.points.some(v=>Math.abs((v.x-a0.x)*(b0.y-a0.y)-(v.y-a0.y)*(b0.x-a0.x))>1e-7*Math.hypot(b0.x-a0.x,b0.y-a0.y));
  const bedPlane=parent&&!parent.variable&&curved?{gradeX:parent.gradeX,gradeY:parent.gradeY}:null;
  for(const stop of [...list.sort((a,b)=>a.t-b.t),{t:1,node:link.to}]){
   const part=stop.t===1?{left:remaining}:splitCubic(remaining,(stop.t-lo)/(1-lo));
   const p=part.left,a=p[0],b=p[3],c={x:(3*p[1].x-a.x)/2,y:(3*p[1].y-a.y)/2,z:a.z};
   const piece={...link,id:edgeId,from,to:stop.node,points:p,...(bedPlane?{bedPlane}:{})};
   if(Math.hypot(a.x-b.x,a.y-b.y)<.5||!(link.earthwork?nativeSurfaceRoadbed(piece):nativeAlignment(a,b,c)))throw Error('Junctions need more spacing or a compatible grade');
   if(link.earthwork&&!created)splitBeds.push(piece);
   nextLinks.push(piece);if(created)newIds.push(edgeId);
   if(stop.t<1){remaining=part.right;edgeId='re:'+nextId++;from=stop.node;lo=stop.t;}
  }
 }
 try{
  for(const edge of data.edges)for(const h of cubicCrossings(points,g.edgePoints(edge.id))){
   if(h.type==='separated')continue;
   const first=endpoint(h.t,from,to),second=endpoint(h.u,edge.from,edge.to);
   if(first&&first===second)continue;
   const old=oldLinks.find(v=>v.id===edge.id);
   const motorway=oldLinks.find(v=>v.id===edge.id&&v.section==='highway');
   if(motorway&&(!first||options?.section==='highway'))return fail('Highways cannot be crossed at grade: use Deck › bridge or tunnel, or end the street on the highway for a ramp');
   if(options?.section==='highway'&&!second)return fail('Highway crossings require grade separation');
   if(oldLinks.some(v=>v.id===edge.id&&v.profile))return fail('Vertical road junction editing is not supported yet');
   if(h.type!=='junction')return fail('Crossing needs greater vertical clearance');
   if(!nativeIds.has(edge.id))return fail('Snap to an existing legacy road node');
   if(first&&second)return fail('Coincident endpoints must share a node');
   const v=cubicMotionPoint(points,h.t),w=cubicMotionPoint(g.edgePoints(edge.id),h.u),sine=Math.abs(v.dx*w.dy-v.dy*w.dx)/(Math.hypot(v.dx,v.dy)*Math.hypot(w.dx,w.dy));
   if(sine<.35)return fail('Intersection angle is too shallow');
   const node=first||second||nodeAt(h.point);
   if(!junctions.some(j=>j.id===node))junctions.push({...h.point,id:node});
   cut(incoming,h.t,node);
   if(!cuts.has(edge.id))cuts.set(edge.id,[]);
   cut(cuts.get(edge.id),h.u,node);
  }
  // Legacy edges remain untouched; all native fragments are validated
  // against the same candidate graph before any state or money changes.
  const candidate=createRoadGraph(data);
  for(const p of freeNodes)candidate.addNode(p,p.id);
  for(const e of oldLinks){
   if(cuts.get(e.id)?.length){candidate.removeEdge(e.id);splitLink(e,cuts.get(e.id),false);}
   else nextLinks.push(e);
  }
  const incomingLink={id,from,to,kind:'citystreet',points,...(needsBed?{earthwork:true}:{}),...(nativeOneWay(options)?{direction:'forward'}:{}),...(options?.section&&options.section!=='street'?{section:options.section}:{}),...(options?.section==='highway'&&options.lanes===2?{lanes:2}:{})};
  if(incoming.length)splitLink(incomingLink,incoming,true);
  else {nextLinks.push(incomingLink);newIds.push(id);}
  const changed=new Set([...cuts].filter(([,list])=>list.length).map(([key])=>key).concat(newIds)),existing=new Set(data.edges.map(e=>e.id));
  for(const e of nextLinks)if(changed.has(e.id)||!existing.has(e.id))
   candidate.addEdge(e.from,e.to,{id:e.id,kind:e.kind,width:2*nativeSection(e).halfWidth,backward:!nativeOneWay(e),controls:e.points.slice(1,3)});
  // Split pieces of existing graded roads re-derive their roadbeds; they
  // must still respect the terrain limits the original road satisfied.
  for(const piece of splitBeds)for(const section of nativeSurfaceRoadbed(piece).sections){
   const work=inspectTerrainEarthwork(state,section);
   if(work.error||work.wetArea>1e-8||work.minDelta< -SURFACE_MAX_EARTHWORK||work.maxDelta>SURFACE_MAX_EARTHWORK)return fail('Junction would push the existing roadbed past cut/fill limits');
  }
  const newNodes=new Set([from,to,...junctions.map(j=>j.id)]);
  for(const [node,bed] of nativeGradedJunctions(nextLinks))if(newNodes.has(node)){
   if(bed.error)return fail(bed.error);
   const work=inspectTerrainEarthwork(state,bed);
   if(work.error||work.wetArea>1e-8||work.minDelta< -SURFACE_MAX_EARTHWORK||work.maxDelta>SURFACE_MAX_EARTHWORK||bed.polygon.some(p=>bed.level+bed.gradeX*p.x+bed.gradeY*p.y<work.waterLevel-1e-8))return fail('Junction terrain exceeds cut/fill limits');
   if(!earthwork)earthwork={cut:0,fill:0};
  }
  const allNative=new Set(nextLinks.map(e=>e.id)),created=new Set(newIds),snapshot=candidate.serialize();
  const preexisting={edges:snapshot.edges.filter(e=>!created.has(e.id))};
  for(const edgeId of newIds){
   const e=nextLinks.find(v=>v.id===edgeId);
   let clash=roadConflicts(candidate,edgeId,{junctionDistances:nearbyPathDistances(candidate,preexisting,[e.from,e.to]),radiusForEdge:v=>allNative.has(v.id)?nativeRoadReserve(nextLinks.find(e=>e.id===v.id)):v.width/2+.08});
   // A highway access tapers out of (or into) its carriageway through a
   // gore, also across a joint of the carriageway's segments: near the
   // contact node the carriageway is checked by the gore rule instead.
   if(access&&clash.length){
    const node=startHighway?from:to,near=nearbyPathDistances(candidate,preexisting,[node],CONNECTOR_GORE).get(node);
    const carriageway=nextLinks.filter(v=>v.section==='highway'&&!v.profile&&(near.has(v.from)||near.has(v.to)));
    const ids=new Set(carriageway.map(v=>v.id)),rest=clash.filter(c=>!ids.has(c.id));
    if(rest.length<clash.length&&connectorGoreProblem(points,nodes.get(node)??freeNodes.find(v=>v.id===node),carriageway,nativeRoadReserve(options)))return fail('Highway access must diverge from the carriageway: draw it at 20–60 degrees away from it');
    clash=rest;
   }
   if(clash.length){
    // Neighbours at the same node only overlap when the angle is too shallow.
    const sharing=clash.some(c=>{const o=nextLinks.find(v=>v.id===c.id);return o&&[o.from,o.to].some(n=>n===e.from||n===e.to);});
    return fail(sharing?'Junction angle too shallow: the roads would overlap past the corner; meet at about 25° or more':'Road footprints overlap outside a junction');
   }
  }
 }catch(err){return fail('Cannot validate connection: '+err.message);}
 const cells=[];
 if(oldLinks.some(e=>(e.piers||[]).some(p=>roadIntersectsPolygon(footprint.shape,pierVolume(e.points,p).polygon))))return fail('Connection intersects a bridge pier');
 if(nativeBuildingRoadObstacles(state,footprint.shape).length)return fail('Connection intersects a native building');
 if(nativeParcelRoadObstacles(state,footprint.shape).length)return fail('Connection intersects a native parcel');
 for(const {x,y,mask} of footprint.cells){
  if(x<0||y<0||x>=N||y>=N)return fail('Connection leaves the map');
  const k=y*N+x,t=state.tiles[k];
  if(landCellConflict(t,{road:true,z:needsBed?null:a.z})||!needsBed&&!worldCellIsLevel(state,x,y,a.z))return fail('Connection needs clear land');
  cells.push({k,mask});
 }
 if(nextLinks.length>2048||((roadRuntime(state)?state:shadow).roadTopology.freeNodes?.length||0)+freeNodes.length>4096)return fail('Native network capacity reached');
 const cost=Math.ceil(length*roadTypes.citystreet.cost*nativeSection(options).costFactor+(earthwork?(earthwork.cut+earthwork.fill)*30:0));
 if(state.money<cost)return fail('Not enough funds');
 return {error:null,id,from,to,points,cost,cells,freeNodes,nextId,nextLinks,junctions,newIds,...(access?{access}:{}),...(earthwork?{terrainChanged:true,earthwork}: {})};
}
export function commitNativeConnection(state,from,to,options=null){
 const p=planNativeConnection(state,from,to,options);if(p.error)return p;
 if(p.previewOnly)return {...p,error:'Approach preview only: terrain cut and drainage execution not available yet'};
 syncCityRoadGraph(state,{enable:true});
 const topology=state.roadTopology;
 state.roadTopology={...topology,nextId:p.nextId,freeNodes:[...(topology.freeNodes||[]),...p.freeNodes],nativeLinks:p.nextLinks};
 if(p.terrainChanged)state.worldTerrain={...state.worldTerrain,revision:state.worldTerrain.revision+1};
 syncCityRoadGraph(state,{rebuild:true});return p;
}
export function removeNativeConnection(state,id){
 if(!state.roadTopology?.nativeLinks?.some(e=>e.id===id))return false;
 const removed=state.roadTopology.nativeLinks.filter(e=>e.id===id||e.tunnelId===id);
 state.roadTopology={...state.roadTopology,nativeLinks:state.roadTopology.nativeLinks.filter(e=>e.id!==id&&e.tunnelId!==id)};
 if(removed.some(e=>e.profile==='tunnel-access'||e.earthwork)&&state.worldTerrain)state.worldTerrain={...state.worldTerrain,revision:state.worldTerrain.revision+1};
 syncCityRoadGraph(state,{enable:true,rebuild:true});return true;
}

// Graded (earthwork) edits: every changed link must still derive a valid
// roadbed within cut/fill limits, and every graded junction at a touched
// node must still fit the terrain. Returns an error message or null.
function gradedEditProblem(state,nextLinks,changed,touched){
 for(const e of changed){
  if(!e.earthwork)continue;
  const bed=nativeSurfaceRoadbed(e);
  if(!bed)return 'A graded road can only vary its grade on a straight line; use a gentler or straighter shape';
  for(const section of bed.sections){
   const work=inspectTerrainEarthwork(state,section);
   if(work.error||work.wetArea>1e-8||work.minDelta< -SURFACE_MAX_EARTHWORK||work.maxDelta>SURFACE_MAX_EARTHWORK||section.polygon.some(p=>section.level+section.gradeX*p.x+section.gradeY*p.y<work.waterLevel-1e-8))return 'Terrain exceeds road cut/fill limits; smooth it or use a bridge';
  }
 }
 for(const [node,bed] of nativeGradedJunctions(nextLinks))if(touched.has(node)){
  if(bed.error)return bed.error;
  const work=inspectTerrainEarthwork(state,bed);
  if(work.error||work.wetArea>1e-8||work.minDelta< -SURFACE_MAX_EARTHWORK||work.maxDelta>SURFACE_MAX_EARTHWORK||bed.polygon.some(p=>bed.level+bed.gradeX*p.x+bed.gradeY*p.y<work.waterLevel-1e-8))return 'Junction terrain exceeds cut/fill limits';
 }
 return null;
}
// Surface links whose land is not level at their own height need a roadbed.
function needsRoadbed(state,points,radius){
 const a=points[0];if(points.some(p=>Math.abs(p.z-a.z)>1e-8))return true;
 return roadLandFootprint(points,radius).cells.some(({x,y})=>!worldCellIsLevel(state,x,y,a.z));
}
const bumpTerrain=state=>{if(state.worldTerrain)state.worldTerrain={...state.worldTerrain,revision:state.worldTerrain.revision+1};};
// Cross-section edits retain every persistent node, curve and edge ID.
// Validate the replacement envelope before touching the authoritative graph.
export function planNativeRoadSection(state,id,section){
 const fail=error=>({error,cost:0});
 if(typeof section!=='string'||!validNativeSection(section))return fail('Choose a valid road cross section');
 const links=state.roadTopology?.nativeLinks||[],old=links.find(e=>e.id===id);
 if(!old||old.profile)return fail('Choose an existing surface road');
 if(section==='highway'||old.section==='highway')return fail('Highway carriageways cannot yet be converted in place');
 if(nativeSection(old).id===section)return fail('Road already has this section');
 const replacement={...old};if(section==='street')delete replacement.section;else replacement.section=section;
 if(nativeOneWay(old)&&nativeSection(replacement).median>0)return fail('Median roads require two-way traffic');
 const radius=nativeRoadReserve(replacement),points=old.points,N=state.size||Math.sqrt(state.tiles.length);
 const footprint=roadLandFootprint(points,radius);
 if(radius>nativeRoadReserve(old)){
  if(links.some(e=>(e.piers||[]).some(p=>roadIntersectsPolygon(footprint.shape,pierVolume(e.points,p).polygon))))return fail('Wider road intersects a bridge pier');
  if(nativeBuildingRoadObstacles(state,footprint.shape).length)return fail('Wider road intersects a native building');
  if(nativeParcelRoadObstacles(state,footprint.shape).length)return fail('Wider road intersects a native parcel');
  for(const {x,y} of footprint.cells){if(x<0||y<0||x>=N||y>=N)return fail('Wider road leaves the map');if(old.earthwork?landCellConflict(state.tiles[y*N+x],{road:true}):landCellConflict(state.tiles[y*N+x],{road:true,z:points[0].z})||!worldCellIsLevel(state,x,y,points[0].z))return fail(old.earthwork?'Wider road needs clear land':'Wider road needs clear level land');}
  try{
   const runtime=roadRuntime(state)||reconcileRoadTopology({...state}),data=runtime.graph.serialize(),graph=createRoadGraph(data),byId=new Map(links.map(e=>[e.id,e]));byId.set(id,replacement);
   if(roadConflicts(graph,id,{junctionDistances:nearbyPathDistances(graph,{edges:data.edges.filter(e=>e.id!==id)},[old.from,old.to]),radiusForEdge:e=>byId.has(e.id)?nativeRoadReserve(byId.get(e.id)):e.width/2+.08}).length)return fail('Wider road overlaps another road outside a junction');
  }catch(err){return fail('Cannot validate road section: '+err.message);}
 }
 if(old.earthwork){const problem=gradedEditProblem(state,links.map(e=>e.id===id?replacement:e),[replacement],new Set([old.from,old.to]));if(problem)return fail(problem);}
 const cost=Math.ceil(makeMotionCurve(points).length*roadTypes.citystreet.cost*Math.max(0,nativeSection(replacement).costFactor-nativeSection(old).costFactor));
 if(state.money<cost)return fail('Not enough funds');
 return {error:null,id,points,section,replacement,cost,...(old.earthwork?{terrainChanged:true}:{})};
}
export function commitNativeRoadSection(state,id,section){
 const p=planNativeRoadSection(state,id,section);if(p.error)return p;
 const topology=state.roadTopology;state.roadTopology={...topology,nativeLinks:topology.nativeLinks.map(e=>e.id===id?p.replacement:e)};
 if(p.terrainChanged)bumpTerrain(state);
 state.money-=p.cost;syncCityRoadGraph(state,{enable:true,rebuild:true});return p;
}

// Reshape a surface edge with fixed endpoints. Reject new intersections,
// including crossings inside a junction's normal footprint allowance.
export function planNativeRoadCurve(state,id,control){
 const fail=(error,points=null)=>({error,cost:0,points});
 const links=state.roadTopology?.nativeLinks||[],old=links.find(e=>e.id===id);
 if(!old||old.profile)return fail('Choose a surface road to reshape');
 if(old.section==='highway')return fail('Highway carriageways cannot be reshaped in place');
 // Endpoints keep their heights; the new shape takes a uniform grade
 // between them and a roadbed wherever the land is not level.
 const a=old.points[0],b=old.points[3],flat=Math.abs(a.z-b.z)<1e-9,profile=flat?null:makeNativeVerticalProfile(a,b,{control,maxGrade:SURFACE_MAX_GRADE});
 if(profile?.error)return fail(profile.error);
 const points=flat?nativeAlignment(a,b,control):profile.points;
 if(!points)return fail(nativeAlignmentProblem(a,b,control)||'Curve needs a gentle forward control');
 const graded=old.earthwork||needsRoadbed(state,points,nativeRoadReserve(old)),replacement={...old,points,...(graded?{earthwork:true}:{})};delete replacement.bedPlane;
 if(points.every((p,i)=>Math.hypot(p.x-old.points[i].x,p.y-old.points[i].y)<1e-7))return fail('Curve is unchanged',points);
 const N=state.size||Math.sqrt(state.tiles.length),radius=nativeRoadReserve(old),footprint=roadLandFootprint(points,radius);
 if(links.some(e=>(e.piers||[]).some(p=>roadIntersectsPolygon(footprint.shape,pierVolume(e.points,p).polygon))))return fail('Curve intersects a bridge pier',points);
 if(nativeBuildingRoadObstacles(state,footprint.shape).length)return fail('Curve intersects a native building',points);
 if(nativeParcelRoadObstacles(state,footprint.shape).length)return fail('Curve intersects a native parcel',points);
 for(const {x,y} of footprint.cells){if(x<0||y<0||x>=N||y>=N)return fail('Curve leaves the map',points);if(landCellConflict(state.tiles[y*N+x],{road:true,...(graded?{}:{z:a.z})})||!graded&&!worldCellIsLevel(state,x,y,a.z))return fail('Curve needs clear land',points);}
 if(graded){const problem=gradedEditProblem(state,links.map(e=>e.id===id?replacement:e),[replacement],new Set([old.from,old.to]));if(problem)return fail(problem,points);}
 try{
  const runtime=roadRuntime(state)||reconcileRoadTopology({...state}),data=runtime.graph.serialize(),graph=createRoadGraph(data),byId=new Map(links.map(e=>[e.id,e]));
  for(const other of data.edges){
   if(other.id===id)continue;
   for(const hit of cubicCrossings(points,graph.edgePoints(other.id))){
    if(hit.type==='separated')continue;
    const left=hit.t<1e-6?old.from:hit.t>1-1e-6?old.to:null,right=hit.u<1e-6?other.from:hit.u>1-1e-6?other.to:null;
    if(hit.type!=='junction'||!left||left!==right)return fail('Curve would create a new intersection',points);
   }
  }
  graph.removeEdge(id);graph.addEdge(old.from,old.to,{id,kind:old.kind,width:2*nativeSection(old).halfWidth,backward:!nativeOneWay(old),controls:points.slice(1,3)});
  if(roadConflicts(graph,id,{junctionDistances:nearbyPathDistances(graph,{edges:data.edges.filter(e=>e.id!==id)},[old.from,old.to]),radiusForEdge:e=>byId.has(e.id)?nativeRoadReserve(byId.get(e.id)):e.width/2+.08}).length)return fail('Curve overlaps another road outside a junction',points);
 }catch(err){return fail('Cannot validate curve: '+err.message,points);}
 const cost=Math.ceil(Math.max(0,makeMotionCurve(points).length-makeMotionCurve(old.points).length)*roadTypes.citystreet.cost*nativeSection(old).costFactor);
 if(state.money<cost)return fail('Not enough funds',points);
 return {error:null,id,points,replacement,cost,...(graded?{terrainChanged:true}:{})};
}
export function commitNativeRoadCurve(state,id,control){
 const p=planNativeRoadCurve(state,id,control);if(p.error)return p;
 const topology=state.roadTopology;state.roadTopology={...topology,nativeLinks:topology.nativeLinks.map(e=>e.id===id?p.replacement:e)};
 if(p.terrainChanged)bumpTerrain(state);
 state.money-=p.cost;syncCityRoadGraph(state,{enable:true,rebuild:true});return p;
}

// Move one free surface node and all incident alignments atomically.
// Retain the quadratic control's normalized longitudinal/lateral offset
// relative to each chord; straight roads stay straight.
export function planNativeNodeMove(state,id,target){
 const fail=(error,replacements=[])=>({error,cost:0,replacements});
 const topology=state.roadTopology,old=topology?.freeNodes?.find(n=>n.id===id),links=topology?.nativeLinks||[];
 const incident=links.filter(e=>e.from===id||e.to===id),N=state.size||Math.sqrt(state.tiles.length);
 if(!old||!incident.length||incident.some(e=>e.profile))return fail('Choose a free surface node without bridge or tunnel attachments');
 if(!target||![target.x,target.y,target.z].every(Number.isFinite)||Math.abs(target.z-old.z)>8||target.x<0||target.y<0||target.x>=N||target.y>=N)return fail('Move the node onto land on the map');
 if(Math.abs(target.z-old.z)>1e-9&&incident.some(e=>e.section==='highway'))return fail('Highway nodes stay at their level');
 if(Math.hypot(target.x-old.x,target.y-old.y)<1e-5)return fail('Node is unchanged');
 const runtime=roadRuntime(state)||reconcileRoadTopology({...state}),data=runtime.graph.serialize();
 if(data.nodes.some(n=>n.id!==id&&Math.hypot(n.x-target.x,n.y-target.y,n.z-target.z)<.025))return fail('Nodes cannot be merged by moving');
 const moved={id,x:target.x,y:target.y,z:target.z},replacements=[];
 for(const e of incident){
  const [a,b,,d]=e.points,dx=d.x-a.x,dy=d.y-a.y,L2=dx*dx+dy*dy;
  const cx=(3*b.x-a.x)/2-a.x,cy=(3*b.y-a.y)/2-a.y,u=(cx*dx+cy*dy)/L2,v=(cy*dx-cx*dy)/L2;
  const start=e.from===id?moved:a,end=e.to===id?moved:d,x=end.x-start.x,y=end.y-start.y;
  const control={x:start.x+u*x-v*y,y:start.y+u*y+v*x,z:start.z},straight=Math.abs(v)<1e-9;
  // Uniform grade between the (possibly different) endpoint heights.
  const profile=Math.abs(start.z-end.z)<1e-9?null:makeNativeVerticalProfile(start,end,{control:straight?null:control,maxGrade:e.section==='highway'?.12:SURFACE_MAX_GRADE});
  if(profile?.error)return fail('Connected road: '+profile.error,replacements);
  const points=profile?profile.points:nativeAlignment(start,end,straight?null:control);
  if(!points||Math.hypot(x,y)<.5)return fail('Every connected road needs a valid length and curvature',replacements);
  const graded=e.earthwork||needsRoadbed(state,points,nativeRoadReserve(e)),next={...e,points,...(graded?{earthwork:true}:{})};delete next.bedPlane;
  replacements.push(next);
 }
 const byId=new Map(links.map(e=>[e.id,e]));for(const e of replacements)byId.set(e.id,e);
 const changed=new Set(replacements.map(e=>e.id)),radiusForEdge=e=>byId.has(e.id)?nativeRoadReserve(byId.get(e.id)):e.width/2+.08;
 for(const e of replacements){
  const footprint=roadLandFootprint(e.points,nativeRoadReserve(e));
  if(links.some(r=>(r.piers||[]).some(p=>roadIntersectsPolygon(footprint.shape,pierVolume(r.points,p).polygon))))return fail('Moved road intersects a bridge pier',replacements);
  if(nativeBuildingRoadObstacles(state,footprint.shape).length)return fail('Moved road intersects a native building',replacements);
  if(nativeParcelRoadObstacles(state,footprint.shape).length)return fail('Moved road intersects a native parcel',replacements);
  for(const {x,y} of footprint.cells)if(x<0||y<0||x>=N||y>=N||landCellConflict(state.tiles[y*N+x],{road:true,...(e.earthwork?{}:{z:e.points[0].z})})||!e.earthwork&&!worldCellIsLevel(state,x,y,e.points[0].z))return fail('Moved roads need clear land',replacements);
 }
 const graded=replacements.some(e=>e.earthwork);
 if(graded){const problem=gradedEditProblem(state,links.map(e=>byId.get(e.id)),replacements,new Set(replacements.flatMap(e=>[e.from,e.to])));if(problem)return fail(problem,replacements);}
 try{
  // Build a complete hypothetical graph before checking any changed edge.
  const graph=createRoadGraph({version:data.version,nodes:data.nodes.map(n=>n.id===id?moved:n),edges:data.edges.filter(e=>!changed.has(e.id))});
  for(const e of replacements)graph.addEdge(e.from,e.to,{id:e.id,kind:e.kind,width:2*nativeSection(e).halfWidth,backward:!nativeOneWay(e),controls:e.points.slice(1,3)});
  const snapshot=graph.serialize();
  for(const e of replacements){
   for(const other of snapshot.edges){
    if(e.id===other.id)continue;
    for(const hit of cubicCrossings(e.points,graph.edgePoints(other.id))){
     if(hit.type==='separated')continue;
     const a=hit.t<1e-6?e.from:hit.t>1-1e-6?e.to:null,b=hit.u<1e-6?other.from:hit.u>1-1e-6?other.to:null;
     if(hit.type!=='junction'||!a||a!==b)return fail('Moving the node would create a new intersection',replacements);
    }
   }
   if(roadConflicts(graph,e.id,{junctionDistances:nearbyPathDistances(graph,{edges:snapshot.edges.filter(r=>r.id!==e.id)},[e.from,e.to]),radiusForEdge}).length)return fail('Moved roads overlap outside a junction',replacements);
  }
 }catch(err){return fail('Cannot validate node move: '+err.message,replacements);}
 return {error:null,cost:0,id,node:moved,replacements,...(graded?{terrainChanged:true}:{})};
}
export function commitNativeNodeMove(state,id,target){
 const p=planNativeNodeMove(state,id,target);if(p.error)return p;
 const topology=state.roadTopology,changed=new Map(p.replacements.map(e=>[e.id,e]));
 state.roadTopology={...topology,freeNodes:topology.freeNodes.map(n=>n.id===id?p.node:n),nativeLinks:topology.nativeLinks.map(e=>changed.get(e.id)||e)};
 if(p.terrainChanged)bumpTerrain(state);
 syncCityRoadGraph(state,{enable:true,rebuild:true});return p;
}

// An eight-arc native ring. All arcs and nodes are validated together;
// roads may subsequently attach at ring nodes or split a ring arc.
export function planNativeRoundabout(state,center,radius,section='street'){
 const fail=(error,links=[])=>({error,cost:0,links});
 if(!center||![center.x,center.y,center.z,radius].every(Number.isFinite)||!['street','avenue'].includes(section)||radius<(section==='avenue'?3:2)||radius>12)return fail('Choose a radius of 2–12 units (avenue: 3–12)');
 const shadow={...state},runtime=roadRuntime(state)||reconcileRoadTopology(shadow),topology=(roadRuntime(state)?state:shadow).roadTopology,data=runtime.graph.serialize(),old=topology.nativeLinks||[],N=state.size||Math.sqrt(state.tiles.length);
 let nextId=topology.nextId;
 if(old.length+8>2048||(topology.freeNodes?.length||0)+8>4096)return fail('Native network capacity reached');
 const freeNodes=Array.from({length:8},(_,i)=>{const t=-i*Math.PI/4;return {id:'rn:'+nextId++,x:center.x+radius*Math.cos(t),y:center.y+radius*Math.sin(t),z:center.z};});
 const links=[];
 for(let i=0;i<8;i++){
  const t=-(i+.5)*Math.PI/4,r=radius/Math.cos(Math.PI/8),a=freeNodes[i],b=freeNodes[(i+1)%8],control={x:center.x+r*Math.cos(t),y:center.y+r*Math.sin(t),z:center.z},points=nativeAlignment(a,b,control);
  if(!points)return fail('Invalid ring curvature',links);
  links.push({id:'re:'+nextId++,from:a.id,to:b.id,kind:'citystreet',direction:'forward',...(section==='avenue'?{section}:{}),points});
 }
 for(const n of freeNodes)if(data.nodes.some(v=>Math.hypot(v.x-n.x,v.y-n.y,v.z-n.z)<.025))return fail('Ring overlaps an existing node; place on clear land',links);
 const all=new Map([...old,...links].map(e=>[e.id,e])),ringIds=new Set(links.map(e=>e.id)),reserve=e=>all.has(e.id)?nativeRoadReserve(all.get(e.id)):e.width/2+.08;
 for(const e of links){
  const footprint=roadLandFootprint(e.points,nativeRoadReserve(e));
  if(old.some(r=>(r.piers||[]).some(p=>roadIntersectsPolygon(footprint.shape,pierVolume(r.points,p).polygon))))return fail('Ring intersects a bridge pier',links);
  if(nativeBuildingRoadObstacles(state,footprint.shape).length||nativeParcelRoadObstacles(state,footprint.shape).length)return fail('Ring intersects existing construction',links);
  for(const {x,y} of footprint.cells)if(x<0||y<0||x>=N||y>=N||landCellConflict(state.tiles[y*N+x],{road:true,z:center.z})||!worldCellIsLevel(state,x,y,center.z))return fail('Roundabout needs clear level land',links);
 }
 try{
  const graph=createRoadGraph(data);for(const n of freeNodes)graph.addNode(n,n.id);
  for(const e of links)graph.addEdge(e.from,e.to,{id:e.id,kind:e.kind,width:2*nativeSection(e).halfWidth,backward:false,controls:e.points.slice(1,3)});
  const snapshot=graph.serialize();
  for(const e of links){
   for(const other of data.edges)if(cubicCrossings(e.points,graph.edgePoints(other.id)).some(h=>h.type!=='separated'))return fail('Ring crosses an existing road; connect approaches after placement',links);
   if(roadConflicts(graph,e.id,{junctionDistances:nearbyPathDistances(graph,{edges:snapshot.edges.filter(r=>r.id!==e.id)},[e.from,e.to]),radiusForEdge:reserve}).length)return fail('Roundabout footprint overlaps another road',links);
  }
 }catch(err){return fail('Cannot validate roundabout: '+err.message,links);}
 const cost=Math.ceil(links.reduce((n,e)=>n+makeMotionCurve(e.points).length*roadTypes.citystreet.cost*nativeSection(e).costFactor,0));
 if(state.money<cost)return fail('Not enough funds',links);
 return {error:null,cost,links,freeNodes,nextId,radius,center,section};
}
export function commitNativeRoundabout(state,center,radius,section='street'){
 const p=planNativeRoundabout(state,center,radius,section);if(p.error)return p;
 syncCityRoadGraph(state,{enable:true});const t=state.roadTopology;
 state.roadTopology={...t,nextId:p.nextId,freeNodes:[...(t.freeNodes||[]),...p.freeNodes],nativeLinks:[...(t.nativeLinks||[]),...p.links]};
 state.money-=p.cost;syncCityRoadGraph(state,{enable:true,rebuild:true});return p;
}

// Derive a paired open end from opposite highway directions, not a second
// saved road system. Each carriageway must have exactly one highway edge
// at the endpoint, and the midpoint must be perpendicular to both.
export function nativeHighwayPairEnds(state){
 const links=(state.roadTopology?.nativeLinks||[]).filter(e=>e.section==='highway'&&!e.profile),nodes=new Map();
 for(const e of links)for(const atStart of [true,false]){
  const id=atStart?e.from:e.to,point=e.points[atStart?0:3],v=cubicMotionPoint(e.points,atStart?0:1),l=Math.hypot(v.dx,v.dy);
  if(!l)continue;
  if(!nodes.has(id))nodes.set(id,[]);
  nodes.get(id).push({id,point,atStart,dx:v.dx/l,dy:v.dy/l});
 }
 const incoming=[],outgoing=[];
 for(const list of nodes.values())if(list.length===1)(list[0].atStart?outgoing:incoming).push(list[0]);
 const candidates=[];
 for(const a of incoming)for(const b of outgoing){
  const x=a.point.x-b.point.x,y=a.point.y-b.point.y,spacing=Math.hypot(x,y);
  if(spacing<1.3-1e-6||spacing>4+1e-6||Math.abs(a.point.z-b.point.z)>1e-6)continue;
  if(a.dx*b.dx+a.dy*b.dy>-.9999||Math.abs(x*a.dx+y*a.dy)>.025||(-a.dy*x+a.dx*y)/spacing<.9999)continue;
  candidates.push({x:(a.point.x+b.point.x)/2,y:(a.point.y+b.point.y)/2,z:a.point.z,forward:a.id,reverse:b.id,dx:a.dx,dy:a.dy,spacing});
 }
 // Avoid assigning a carriageway to more than one neighboring pair.
 candidates.sort((a,b)=>a.spacing-b.spacing||a.forward.localeCompare(b.forward)||a.reverse.localeCompare(b.reverse));
 const used=new Set(),ends=[];
 for(const c of candidates)if(!used.has(c.forward)&&!used.has(c.reverse)){used.add(c.forward);used.add(c.reverse);ends.push(c);}
 return ends;
}
export function nearestNativeHighwayPairEnd(state,point,tolerance=.025){
 if(!point||![point.x,point.y,point.z,tolerance].every(Number.isFinite)||tolerance<0)return null;
 let best=null,dist=tolerance;
 for(const p of nativeHighwayPairEnds(state)){const d=Math.hypot(point.x-p.x,point.y-p.y,point.z-p.z);if(d<=dist){best=p;dist=d;}}
 return best;
}
// Atomic paired surface carriageways, optionally reusing both open-end
// node IDs at either end. Clear-ground creation and extension share the
// same existing native collision and persistence pipeline.
export function planNativeHighwayPair(state,start,end,spacing=1.6,lanes=3){
 const fail=(error,links=[])=>({error,cost:0,links});
 if(!start||!end||![start.x,start.y,start.z,end.x,end.y,end.z,spacing].every(Number.isFinite)||start.z!==end.z||spacing<1.3||spacing>4)return fail('Choose level endpoints and carriageway spacing of 1.3–4 units');
 const a=nearestNativeHighwayPairEnd(state,start),b=nearestNativeHighwayPairEnd(state,end);
 if(a)start=a;if(b)end=b;
 if(a&&b&&Math.abs(a.spacing-b.spacing)>.025)return fail('Paired endpoints must use the same carriageway spacing');
 spacing=a?.spacing??b?.spacing??spacing;
 // Extensions keep the lane count of the pair they continue.
 const joined=[a,b].filter(Boolean).flatMap(p=>[p.forward,p.reverse]).filter(id=>typeof id==='string'),near=(state.roadTopology?.nativeLinks||[]).find(e=>e.section==='highway'&&joined.some(id=>e.from===id||e.to===id));
 if(near)lanes=near.lanes===2?2:3;
 const hw=lanes===2?{section:'highway',lanes:2}:{section:'highway'};
 const dx=end.x-start.x,dy=end.y-start.y,L=Math.hypot(dx,dy);
 if(L<1.5||L>12)return fail('Highway pair length must be 1.5–12 units');
 const ux=dx/L,uy=dy/L;
 // A turn is inferred from the existing pair's terminal tangent. The
 // opposing carriageways share cross sections at both ends, and each
 // quadratic is tangent to the same start/end directions.
 const reflect=v=>({x:2*(v.x*ux+v.y*uy)*ux-v.x,y:2*(v.x*ux+v.y*uy)*uy-v.y});
 const h0=a?{x:a.dx,y:a.dy}:b?reflect({x:-b.dx,y:-b.dy}):{x:ux,y:uy};
 const h1=b?{x:-b.dx,y:-b.dy}:reflect(h0);
 const expected=reflect(h0),dot=h0.x*ux+h0.y*uy;
 if(dot<Math.cos(Math.PI/6)-1e-8||h1.x*ux+h1.y*uy<Math.cos(Math.PI/6)-1e-8||Math.hypot(h1.x-expected.x,h1.y-expected.y)>.002)return fail('Choose a gentler highway turn (up to 60° per segment)');
 const turn=h0.x*h1.y-h0.y*h1.x,curved=Math.abs(turn)>1e-6;
 if(!curved&&((a&&Math.abs(dx*a.dy-dy*a.dx)>.025)||(b&&Math.abs(dx*b.dy-dy*b.dx)>.025)))return fail('Extend the paired highway along its current heading');
 const offset=(p,h,sign)=>({x:p.x-sign*h.y*spacing/2,y:p.y+sign*h.x*spacing/2,z:p.z});
 const shadow={...state};reconcileRoadTopology(shadow);
 const data=shadow.roadTopology.graph,nodes=new Map(data.nodes.map(n=>[n.id,n]));
 const f0=a?.forward??offset(start,h0,1),f1=b?.reverse??offset(end,h1,1),r0=b?.forward??offset(end,h1,-1),r1=a?.reverse??offset(start,h0,-1);
 const point=v=>typeof v==='string'?nodes.get(v):v;
 const control=(a,b)=>{const p=point(a),q=point(b);if(!curved)return null;const t=((q.x-p.x)*h1.y-(q.y-p.y)*h1.x)/turn;return {x:p.x+h0.x*t,y:p.y+h0.y*t,z:p.z};};
 const fc=control(f0,f1),rc=control(r1,r0);
 const preview=[{section:'highway',direction:'forward',points:nativeAlignment(point(f0),point(f1),fc)},{section:'highway',direction:'forward',points:nativeAlignment(point(r0),point(r1),rc)}];
 if(preview.some(e=>!e.points))return fail('Highway turn is too tight for both carriageways',preview);
 if(curved){
  // Quadratic offsets approximate a circular pair: validate corresponding
  // cross sections and keep the reserved corridors separated throughout.
  for(let i=0;i<=32;i++){
   const a=cubicMotionPoint(preview[0].points,i/32),b=cubicMotionPoint(preview[1].points,1-i/32),d=Math.hypot(a.x-b.x,a.y-b.y);
   if(Math.abs(d-spacing)>spacing*.08)return fail('Highway turn cannot preserve the median clearance',preview);
  }
 }
 const first=planNativeConnection(shadow,f0,f1,{...hw,control:fc});
 if(first.error||first.junctions.length)return fail(first.error||'Pair placement requires clear endpoints',preview);
 const initial=shadow.roadTopology;
 shadow.roadTopology={...initial,nextId:first.nextId,freeNodes:[...(initial.freeNodes||[]),...first.freeNodes],nativeLinks:first.nextLinks};shadow.money-=first.cost;
 const second=planNativeConnection(shadow,r0,r1,{...hw,control:rc});
 if(second.error||second.junctions.length)return fail(second.error||'Pair placement requires clear endpoints',preview);
 const total=first.cost+second.cost;
 return {error:null,cost:total,spacing,links:second.nextLinks.filter(e=>e.id===first.id||e.id===second.id),nextId:second.nextId,freeNodes:[...first.freeNodes,...second.freeNodes],nextLinks:second.nextLinks,start:{x:start.x,y:start.y,z:start.z},end:{x:end.x,y:end.y,z:end.z},joinedStart:!!a,joinedEnd:!!b,curved};
}
export function commitNativeHighwayPair(state,start,end,spacing=1.6,lanes=3){
 const p=planNativeHighwayPair(state,start,end,spacing,lanes);if(p.error)return p;
 syncCityRoadGraph(state,{enable:true});const t=state.roadTopology;
 state.roadTopology={...t,nextId:p.nextId,freeNodes:[...(t.freeNodes||[]),...p.freeNodes],nativeLinks:p.nextLinks};
 state.money-=p.cost;syncCityRoadGraph(state,{enable:true,rebuild:true});return p;
}
