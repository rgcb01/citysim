import {nativeTrafficControls,nativeSignalState} from './road-native-controls.mjs';
import {nativeLanes} from './road-runtime.mjs';
import {sampleNativeLane} from './road-native-lanes.mjs';
import {nativeJunctionGeometry,nativeJunctionDisk} from './road-native-junctions.mjs';
import {nativeSection,laneSeparators,nativeOneWay} from './road-cross-section.mjs';
import {tunnelAccessCut} from './road-tunnel-geometry.mjs';
import {pierVolume} from './bridge-support-geometry.mjs';
import {planWorldBrush,applyWorldBrush} from './world-terrain-edit.mjs';
import {initializeWorldTerrain,createWorldSurface,pickWorldTriangle} from './world-space.mjs';
import {rectangleFootprint} from './construction-space.mjs';
import {syncCityRoadGraph,cubicRoadPoint,storedRoadGeometry,splitCityRoad} from './road-graph.mjs?v=0.13.84';
import {LAB_ID,LAB_CASES,ADVANCED_LAB_ID,ADVANCED_LAB_CASES,PROFILE_LAB_ID,PROFILE_LAB_CASES,DIRECTION_LAB_ID,DIRECTION_LAB_CASES,ASYMMETRIC_LAB_ID,ASYMMETRIC_LAB_CASES,URBAN_LAB_ID,URBAN_LAB_CASES,BUILDING_LAB_ID,BUILDING_LAB_CASES,STRESS_LAB_ID,STRESS_LAB_CASES,SPATIAL_LAB_ID,SPATIAL_LAB_CASES,makeSpatialStudy,SPATIAL_ROAD_HALF_WIDTH,makeRoadLab,makePlayableRoadLab,PLAYABLE_ROAD_LAB_ID,makeNativeConstructionLab,makeNativeSandbox,NATIVE_SANDBOX_CASE,NATIVE_STRESS_ID,NATIVE_STRESS_GROUP,CURRENT_LAB_GROUPS,HISTORICAL_LAB_GROUPS} from './visual-lab.mjs?v=0.13.84';
import {roadHalfWidth,section,graphRoadSampler,ribbonHalf,junctionSurface,roadCorner,cornerSection,cornerRibbon,angleDelta,circleSection,sampledRibbon,roundaboutApproach,highwayAccessGeometry,accessTaper,zebraCrossing,approachStopLine,straightThrough,medianHalf,roadGrain,slopeSkirts,containsRoadPoint,cameraPoint,cameraCell,cameraDepth,cameraFrontSides,urbanFacadeFrame,roadGuideSpacing,snapRoadDirection,closestRoadNode} from './road-geometry.mjs?v=0.13.60';
import {N,catalog,id,fresh,migrate,reachable,active,place,stats,tick,zones,plan,buildArea,demand,zoneStatus,growthSummary,inspectTile,citizenSummary,advanceTime,moduleOwner,moduleOptions,modulePlan,facilityLayout,operationReport,utilityDemand,marketBalance,industryDiagnostics,initializeInventories,inventoryReport,urbanRoot,urbanLots,urbanBounds,urbanFront,urbanCondition,closedBuilding,urbanAppearance,citizenEconomySummary,householdSummary,laborMarket,migrationReport,demandByTier,taxRates,setTaxRate,businessTaxReport,budgetForecast,capitalSpend,EARTHWORK_COST,roadMicroMask,roadMicroCells,buildNativeConnection,planNativeConnection,removeNativeConnection,planNativeBuilding,alignNativeBuilding,buildNativeBuilding,removeNativeBuilding,planNativeParcels,buildNativeParcels,removeNativeParcel,planParcelBuilding,buildParcelBuilding,walkingNeighbors,districtAt,districtCreate,districtUpdate,districtDelete,retainingEdge,syncCitizens} from './simulation.mjs?v=0.13.84';
import {commuterPool,trafficFrame,pedestrianFrame,routineSummary,clockLabel,DAY_SECONDS,trafficStatus,roadCapacity,roadTypes,roadClass,isRoadTool,roadNeighbors,roadPoint,validRoadAnchor,roadDeck,raisedRoad,buriedRoad,separatedRoad,roadTransition,accessCurve,curvePoint,signalPhase,detectRoundabouts,roadProfile,roadProfilePresets,isOneWay} from './traffic.mjs?v=0.13.60';
import {overlayRegistry,sampleOverlay,trafficCell} from './overlays.mjs?v=0.13.60';
const $=x=>document.getElementById(x),canvas=$('map'),ctx=canvas.getContext('2d');
const randomSeed=()=>Math.random().toString(36).slice(2,10);
const labQuery=new URLSearchParams(location.search),showLabHistory=labQuery.get('labHistory')==='1';
const legacyRoadEditing=false;
const nativeFocus=labQuery.get('lab')==='native'||(!labQuery.has('city')&&!showLabHistory&&(!legacyRoadEditing||labQuery.get('lab')!=='structures'));
const sandboxMode=nativeFocus&&labQuery.get('lab')!=='native';
const sandboxKey='citysim-native-sandbox-v1';
let state=fresh(nativeFocus?'construction-workspace':randomSeed());if(!nativeFocus)try{const s=migrate(JSON.parse(localStorage.getItem('citysim-v1')));if(s)state=s;}catch{}
state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);
let rotation=0;
let tool='inspect',hover=null,selected=null,zoom=1,pan={x:0,y:0},w=1,h=1,paused=false,speed=1,drag=null,brush=null,inspectOpen=false,moduleBuild=null,moduleSignature='';
const labGroups=sandboxMode?[{id:NATIVE_STRESS_ID,label:'Free construction',cases:[NATIVE_SANDBOX_CASE]}]:nativeFocus?[NATIVE_STRESS_GROUP]:showLabHistory?[...HISTORICAL_LAB_GROUPS,...CURRENT_LAB_GROUPS]:legacyRoadEditing?CURRENT_LAB_GROUPS:[NATIVE_STRESS_GROUP];
const allLabCases=labGroups.flatMap(group=>group.cases);
const defaultLabCase=allLabCases[0].id;
let labSession=null,labCase=defaultLabCase,labReferenceUrl=null;
let laneDiagnostic=false;
let graphDiagnostic=false,diagnosticGraph=null,graphSplitMode=false,graphConnectMode=false,graphRemoveMode=false,graphStart=null,graphPreview=null,graphCurveMode=false,graphEnd=null;
function updateGraphDiagnostic(){const shared=syncCityRoadGraph(state,{enable:true});diagnosticGraph=graphDiagnostic||focusedLab()||!legacyRoadEditing?shared:null;const s=graphDiagnostic||focusedLab()?shared?.serialize():null;$('graph-info').textContent=s?s.nodes.length+' nodes · '+s.edges.length+' segments · graph routing':'';}
function drawLaneDiagnostic(){
 if(!laneDiagnostic||!labShow('roads'))return;
 const network=nativeLanes(state);if(!network)return;
 const draw=(sample,steps,color,width)=>{ctx.beginPath();for(let i=0;i<=steps;i++){const p=sample(i/steps),q=project(p.x,p.y,p.z*27+4);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
 ctx.save();ctx.globalAlpha=.85;
 for(const lane of network.lanes.values()){
  const color=lane.reverse?'#e9a877':'#79d4e3';draw(t=>sampleNativeLane(lane,t),16,color,1.2);
  const p=sampleNativeLane(lane,.55),q=sampleNativeLane(lane,.45),dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx,dy)||1;
  const a=project(p.x,p.y,p.z*27+4),b=project(p.x-.1*dx/d+.06*dy/d,p.y-.1*dy/d-.06*dx/d,p.z*27+4),c=project(p.x-.1*dx/d-.06*dy/d,p.y-.1*dy/d+.06*dx/d,p.z*27+4);
  ctx.beginPath();ctx.moveTo(...b);ctx.lineTo(...a);ctx.lineTo(...c);ctx.strokeStyle=color;ctx.stroke();
 }
 for(const c of network.connections)draw(t=>cubicRoadPoint(c.points,t),12,c.turn==='straight'?'#dedb91':c.turn==='left'?'#c99df5':'#9ce4a2',1);
 ctx.restore();
}
function drawGraphDiagnostic(){if(!diagnosticGraph||!graphDiagnostic)return;const s=diagnosticGraph.serialize();ctx.save();ctx.globalAlpha=.85;for(const e of s.edges){const p=diagnosticGraph.edgePoints(e.id);if(p.every(v=>v.z<0)&&roadLevel>=0)continue;const points=Array.from({length:9},(_,i)=>cubicRoadPoint(p,i/8));ctx.beginPath();points.forEach((v,i)=>{const q=project(v.x,v.y,(v.z<0?0:v.z*27)+4);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);});ctx.strokeStyle='#f2ce66';ctx.lineWidth=1.4;ctx.stroke();}const anchors=new Set(Object.values(state.roadTopology?.anchors||{}));for(const n of s.nodes){if(anchors.has(n.id)&&!graphConnectMode||n.z<0&&roadLevel>=0)continue;const q=project(n.x,n.y,Math.max(0,n.z*27)+4);ctx.beginPath();ctx.arc(q[0],q[1],4.5,0,Math.PI*2);ctx.fillStyle=n.id===graphStart?'#75d7a0':'#f4cd76';ctx.fill();ctx.strokeStyle='#534b34';ctx.lineWidth=1;ctx.stroke();}ctx.restore();}
function setGraphSplitMode(value){setWorldBrush(false);setNativeBuildingMode(null);setNativeParcelMode(null);graphSplitMode=!!value;graphConnectMode=false;graphRemoveMode=false;graphStart=null;graphPreview=null;graphEnd=null;graphCurveMode=false;$('graph-curve').setAttribute('aria-pressed','false');brush=null;$('graph-split').setAttribute('aria-pressed',String(graphSplitMode));$('graph-connect').setAttribute('aria-pressed','false');$('graph-remove').setAttribute('aria-pressed','false');}
function graphScreen(n){return project(n.x,n.y,Math.max(0,n.z*27)+4);}
function graphPointer(e){
 const rect=canvas.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};
}
function nativePointerTarget(e){
 if(!diagnosticGraph)return null;
 const {x,y}=graphPointer(e);let hit=null,dist=11;const offset=Number($('native-deck-height').value)||0,approach=$('native-deck-height').value==='approach',tunnelNodes=new Set((state.roadTopology?.nativeLinks||[]).filter(v=>v.profile==='tunnel').flatMap(v=>[v.from,v.to]));
 if(!e.altKey)for(const n of diagnosticGraph.serialize().nodes){if(approach?(graphStart?!tunnelNodes.has(n.id):tunnelNodes.has(n.id)||Math.abs(n.z-(activeWorldSurface()?.sample(n.x,n.y)?.z??0))>1e-6):n.z<0&&roadLevel>=0&&offset>=0)continue;if(offset&&Math.abs(n.z-(activeWorldSurface()?.sample(n.x,n.y)?.z??0)-offset)>.2)continue;const p=graphScreen(n),d=Math.hypot(p[0]-x,p[1]-y);if(d<dist){dist=d;hit=n;}}
 if(hit)return hit.id;
 if(approach&&graphStart)return null;
 let ground=activeWorldSurface()?pickGroundWorld(x,y):null;
 if(ground?.water&&offset===0)return null;
 if(!ground){
  const cell=unproject(x,y,groundFaces);if(!inside(cell))return null;
  const o=origin(),z=heightAt(cell.x,cell.y),diff=(x-o.x)/(24*zoom),sum=((y-o.y)/zoom+z)/12;
  const world=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);
  ground={x:Math.max(cell.x,Math.min(cell.x+.999999,world.x)),y:Math.max(cell.y,Math.min(cell.y+.999999,world.y)),z:(state.tiles[id(cell.x,cell.y)].elevation||0)/3};
 }
 if(offset)return {...ground,z:ground.z+offset};
 if(!e.altKey&&!(graphCurveMode&&graphEnd)){
  const snap=diagnosticGraph.nearest(ground,{maxDistance:.28,maxHeightDifference:1e-6});
  if(snap&&state.roadTopology?.nativeLinks?.some(v=>v.id===snap.edge))return snap.point;
 }
 return ground;
}
// Native world-space building construction and picking.
let nativeBuildingMode=null,nativeBuildingPoint=null,nativeBuildingFaces=[];
function setNativeBuildingMode(mode){
 nativeBuildingMode=mode;nativeBuildingPoint=null;
 for(const key of ['place','remove'])$('native-building-'+key).setAttribute('aria-pressed',String(key===mode));
}
function buildingGroundPoint(e){
 const {x,y}=graphPointer(e),hit=activeWorldSurface()?pickGroundWorld(x,y):null;if(hit)return hit.water?null:{x:hit.x,y:hit.y};
 const cell=unproject(x,y,groundFaces);if(!inside(cell))return null;
 const o=origin(),diff=(x-o.x)/(24*zoom),sum=((y-o.y)/zoom+heightAt(cell.x,cell.y))/12;
 const p=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);
 return {x:Math.max(cell.x,Math.min(cell.x+.999999,p.x)),y:Math.max(cell.y,Math.min(cell.y+.999999,p.y))};
}
let nativeParcelMode=null,nativeParcelTarget=null,nativeParcelPreview=null;
function setNativeParcelMode(mode){
 nativeParcelMode=mode;nativeParcelTarget=null;nativeParcelPreview=null;
 for(const key of ['zone-tool','build','remove'])$('native-parcel-'+key).setAttribute('aria-pressed',String(mode===key));
}
function parcelStatus(text){$('native-parcel-status').textContent=text;say(text);}
function nativeParcelOptions(){return {zone:$('native-parcel-zone').value,width:$('native-parcel-width').valueAsNumber,depth:$('native-parcel-depth').valueAsNumber,side:$('native-parcel-side').value};}
function parcelAtPointer(e){
 const p=buildingGroundPoint(e);if(!p)return null;
 return (state.nativeParcels||[]).find(lot=>containsRoadPoint(lot.polygon.map(q=>[q.x,q.y]),p.x,p.y))||null;
}
function roadAtParcelPointer(e){
 const p=buildingGroundPoint(e);if(!p||!diagnosticGraph)return null;
 const ids=new Set((state.roadTopology?.nativeLinks||[]).map(v=>v.id));
 return diagnosticGraph.nearest({...p,z:(state.tiles[id(Math.floor(p.x),Math.floor(p.y))].elevation||0)/3},{maxDistance:.65,maxHeightDifference:1e-6,edgeFilter:id=>ids.has(id)})?.edge||null;
}
function updateParcelPreview(){
 if(!nativeParcelTarget){nativeParcelPreview=null;return;}
 if(nativeParcelMode==='zone-tool'){
  nativeParcelPreview=planNativeParcels(state,nativeParcelTarget,nativeParcelOptions());
  const p=nativeParcelPreview;parcelStatus(p.error||p.parcels.length+' clear lots · '+p.rejected.length+' blocked');
 }else if(nativeParcelMode==='build'){
  nativeParcelPreview=planParcelBuilding(state,nativeParcelTarget);
  parcelStatus(nativeParcelPreview.error||'Building fits · $'+nativeParcelPreview.cost);
 }else{nativeParcelPreview=null;parcelStatus('Clear lot · '+nativeParcelTarget);}
}
function previewNativeParcel(e){
 const target=nativeParcelMode==='zone-tool'?roadAtParcelPointer(e):parcelAtPointer(e)?.id||null;
 if(target===nativeParcelTarget)return;
 nativeParcelTarget=target;updateParcelPreview();
 if(!target)parcelStatus(nativeParcelMode==='zone-tool'?'Point at a native road':'Point at a native lot');
}
function handleNativeParcel(e){
 previewNativeParcel(e);if(!nativeParcelTarget)return;
 const target=nativeParcelTarget;
 if(nativeParcelMode==='zone-tool'){
  const p=buildNativeParcels(state,target,nativeParcelOptions());parcelStatus(p.error||p.parcels.length+' lots created · '+p.rejected.length+' blocked');
 }else if(nativeParcelMode==='build'){
  const p=buildParcelBuilding(state,target);parcelStatus(p.error||'Lot building placed · '+p.building.id);
 }else parcelStatus(removeNativeParcel(state,target)?'Lot cleared · '+target:'Remove the building before clearing this lot');
 nativeParcelTarget=null;nativeParcelPreview=null;refresh();
}
function drawNativeParcels(){
 const fills={residential:'#80b76b88',commercial:'#6c9fca88',industrial:'#c3aa6388'},edges={residential:'#c5e1ab',commercial:'#b4d8fa',industrial:'#ead193'};
 for(const lot of state.nativeParcels||[]){
  const z=lot.elevation*9+1.5,pts=lot.polygon.map(q=>project(q.x,q.y,z));
  polygon(pts,fills[lot.zone],edges[lot.zone]);
  line(pts[0],pts[1],edges[lot.zone],2*zoom);
  if(lot.id===nativeParcelTarget&&nativeParcelMode==='remove')polygon(pts,'#d34f4966','#f2867e');
 }
}
function drawNativeParcelPreview(){
 const p=nativeParcelPreview;if(!focusedLab()||!p)return;
 if(nativeParcelMode==='zone-tool'){
  for(const lot of [...(p.parcels||[]),...(p.rejected||[])]){
   const pts=lot.polygon.map(q=>project(q.x,q.y,(lot.elevation??0)*9+3));
   polygon(pts,lot.error?'#d34f4966':'#61b99777',lot.error?'#f2867e':'#c0f4d2');
  }
 }else if(nativeParcelMode==='build'&&p.polygon?.length){
  const pts=p.polygon.map(q=>project(q.x,q.y,(p.elevation??0)*9+3));
  polygon(pts,p.error?'#d34f4977':'#61b99777',p.error?'#f2867e':'#c0f4d2');
 }
}
function nativeBuildingSpec(p){
 return {...p,kind:$('native-building-kind').value,width:$('native-building-width').valueAsNumber,depth:$('native-building-depth').valueAsNumber,angle:$('native-building-angle').valueAsNumber*Math.PI/180};
}
function nativeBuildingProposal(p){
 const spec=nativeBuildingSpec(p),aligned=$('native-building-align').checked?alignNativeBuilding(state,spec):null;
 return aligned||{spec,plan:planNativeBuilding(state,spec)};
}
function buildingStatus(text){$('native-building-status').textContent=text;say(text);}
function previewBuilding(p){
 nativeBuildingPoint=p;if(!p)return;
 const {plan,roadId}=nativeBuildingProposal(p);
 buildingStatus(plan.error?(plan.blockers?.[0]?.type||plan.error):(roadId?'Aligned to road · $':'Clear footprint · $')+plan.cost);
}
function handleNativeBuilding(e){
 if(nativeBuildingMode==='remove'){
  const {x,y}=graphPointer(e),hit=[...nativeBuildingFaces].reverse().find(f=>containsRoadPoint(f.points,x,y));
  if(hit&&removeNativeBuilding(state,hit.id)){buildingStatus('Building demolished · '+hit.id);refresh();}else buildingStatus('Click a native building');
  return;
 }
 const p=buildingGroundPoint(e);if(!p)return;
 const {spec}=nativeBuildingProposal(p),result=buildNativeBuilding(state,spec);
 buildingStatus(result.error?(result.blockers?.[0]?.type||result.error):'Building placed · '+result.building.id+' · $'+result.cost);
 nativeBuildingPoint=null;refresh();
}
function drawNativeBuildings(){
 nativeBuildingFaces=[];if(!labShow('buildings'))return;
 const sorted=(state.nativeBuildings||[]).map(b=>({b,poly:rectangleFootprint(b)})).sort((a,b)=>cameraDepth(a.b.x,a.b.y,N,rotation)-cameraDepth(b.b.x,b.b.y,N,rotation));
 const shades={home:['#d7c7ad','#a99c88','#b9ac95'],shop:['#a5c2c7','#65878e','#789fa5'],factory:['#b4b6ad','#777e79','#90968e'],park:['#92b37c','#76996a','#83a573']};
 for(const {b,poly} of sorted){
  const z=b.elevation*9+1,height=b.kind==='park'?1:b.kind==='factory'?22:b.kind==='shop'?18:14;
  const base=poly.map(p=>project(p.x,p.y,z)),top=poly.map(p=>project(p.x,p.y,z+height)),colors=shades[b.kind]||shades.home;
  const sides=[];
  for(let i=0;i<4;i++){const j=(i+1)%4;if(top[j][0]<top[i][0])sides.push({i,points:[base[i],base[j],top[j],top[i]],depth:(base[i][1]+base[j][1])/2});}
  sides.sort((a,b)=>a.depth-b.depth);
  for(const f of sides){polygon(f.points,colors[1+f.i%2],'#59625e');nativeBuildingFaces.push({id:b.id,points:f.points});}
  polygon(top,colors[0],'#59625e');nativeBuildingFaces.push({id:b.id,points:top});
 }
 if(labSettings.occupancy)for(const {b,poly} of sorted)polygon(poly.map(p=>project(p.x,p.y,b.elevation*9+2)),'#c49b4255','#e7c578');
}
function drawNativeBuildingPreview(){
 if(!focusedLab()||nativeBuildingMode!=='place'||!nativeBuildingPoint)return;
 const {spec,plan,roadPoint}=nativeBuildingProposal(nativeBuildingPoint);
 if(!plan.polygon?.length)return;
 const z=heightAt(Math.floor(spec.x),Math.floor(spec.y))+3;
 if(roadPoint)line(project(roadPoint.x,roadPoint.y,roadPoint.z*27+3),project(spec.x,spec.y,z),'#f2ce66',1.5);
 polygon(plan.polygon.map(p=>project(p.x,p.y,z)),plan.error?'#d34f4977':'#61b99777',plan.error?'#f2867e':'#c0f4d2');
}
function nativeTargetPoint(target){return typeof target==='string'?diagnosticGraph?.serialize().nodes.find(n=>n.id===target):target;}
function connectGraphAtPointer(e){
 const hit=nativePointerTarget(e);if(!hit){say('Choose a road node or a point on the ground');return;}
 if(!graphStart){graphStart=hit;graphPreview=null;say($('native-deck-height').value==='approach'?'Choose the endpoint of an existing tunnel':'Choose the destination · Alt disables node snapping');render();return;}
 if(graphCurveMode&&!graphEnd){graphEnd=hit;graphPreview=null;say('Choose the curve control point');render();return;}
 const control=graphCurveMode?nativeTargetPoint(hit):null;
 const p=buildNativeConnection(state,graphStart,graphCurveMode?graphEnd:hit,{control,section:$('native-deck-height').value==='0'?$('native-cross-section').value:undefined,direction:$('native-direction').disabled?undefined:$('native-direction').value,profile:$('native-deck-height').value==='approach'?'tunnel-approach':$('native-deck-height').value==='ramp'?'ramp':Number($('native-deck-height').value)<0?'tunnel':Number($('native-deck-height').value)>0?'elevated':undefined});
 if(p.error){say(p.error);render();return;}
 graphStart=null;graphPreview=null;graphEnd=null;say(sandboxMode?'Road built · choose the next start point':'Road built · 
}
function previewNativeConnection(e){
 if(!graphStart)return;
 const target=nativePointerTarget(e);graphPreview=target?{target:graphEnd??target,plan:planNativeConnection(state,graphStart,graphEnd??target,{control:graphEnd?nativeTargetPoint(target):null,section:$('native-deck-height').value==='0'?$('native-cross-section').value:undefined,direction:$('native-direction').disabled?undefined:$('native-direction').value,profile:$('native-deck-height').value==='approach'?'tunnel-approach':$('native-deck-height').value==='ramp'?'ramp':Number($('native-deck-height').value)<0?'tunnel':Number($('native-deck-height').value)>0?'elevated':undefined})}:null;
 if(graphPreview){const p=graphPreview.plan;say(p.error||(p.previewOnly?'Approach preview · $'+p.cost+' · cut '+p.cut.toFixed(2)+(p.requiresDrainage?' · drainage required':''):sandboxMode?'Road preview · click to build':'Free road · ));}
}
function drawNativePreview(){
 if(!graphConnectMode||!graphStart)return;
 const a=nativeTargetPoint(graphStart),b=nativeTargetPoint(graphPreview?.target);if(!a)return;
 const p=graphScreen(a);ctx.save();
 if(b){const q=graphScreen(b);const plan=graphPreview.plan;if(sandboxMode&&plan.points){const half=nativeSection({section:$('native-cross-section').value}).halfWidth,base=graphRoadSampler(plan.points,half,half,0,0),sample=(t,extra=0)=>{const p=base(t,extra),z=cubicRoadPoint(plan.points,t).z*27+1;return {...p,z,left:[p.left[0],p.left[1],z],right:[p.right[0],p.right[1],z]};};ctx.globalAlpha=.45;paintRibbon(sample,0,1,.13,plan.error?'#ce554b':'#82cfa0');ctx.globalAlpha=1;}ctx.beginPath();ctx.moveTo(...p);const points=graphPreview.plan.points;if(points){for(let i=1;i<=32;i++)ctx.lineTo(...graphScreen(cubicRoadPoint(points,i/32)));}else ctx.lineTo(...q);ctx.strokeStyle=graphPreview.plan.error?'#ce554b':'#eacb75';ctx.lineWidth=5*zoom;ctx.setLineDash([8,4]);ctx.stroke();ctx.setLineDash([]);}
 if(graphPreview?.plan?.portal){const p=graphPreview.plan.portal,z=activeWorldSurface()?.sample(p.x,p.y)?.z??0,q=project(p.x,p.y,z*27+4);ctx.fillStyle='#957bc9';ctx.fillRect(q[0]-5,q[1]-5,10,10);}
 for(const j of graphPreview?.plan?.junctions||[]){const q=graphScreen(j);ctx.beginPath();ctx.arc(q[0],q[1],5,0,Math.PI*2);ctx.fillStyle='#f2cc72';ctx.fill();}
 ctx.beginPath();ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fillStyle='#75d7a0';ctx.fill();ctx.restore();
}
function removeGraphAtPointer(e){
 const {x,y}=graphPointer(e);let best=null,dist=10;
 for(const n of state.roadTopology?.nativeLinks||[]){if((n.profile==='tunnel')!==(Number($('native-deck-height').value)<0))continue;let a=graphScreen(n.points[0]);for(let i=1;i<=32;i++){const b=graphScreen(cubicRoadPoint(n.points,i/32)),dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);if(d<dist){best=n.id;dist=d;}a=b;}}
 if(best&&removeNativeConnection(state,best)){say('Connection removed');refresh();}else say('Click a native connection');
}
function drawNativeTunnelOverlay(){
 if($('native-deck-height').value!=='approach'&&Number($('native-deck-height').value)>=0)return;
 ctx.save();ctx.setLineDash([7,4]);ctx.lineCap='round';
 for(const e of state.roadTopology?.nativeLinks||[]){
  if(e.profile!=='tunnel')continue;
  ctx.beginPath();for(let i=0;i<=32;i++){const p=cubicRoadPoint(e.points,i/32),ground=activeWorldSurface()?.sample(p.x,p.y),q=project(p.x,p.y,(ground?.z??0)*27+5);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);}
  ctx.strokeStyle='#957bc9';ctx.lineWidth=6*zoom;ctx.stroke();
 }
 ctx.restore();
}
function drawNativeBridgePiers(){
 const old=pickCell;pickCell=null;
 const piers=(state.roadTopology?.nativeLinks||[]).flatMap(e=>(e.piers||[]).map(p=>pierVolume(e.points,p))).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation));
 for(const p of piers){
  const base=p.polygon.map(v=>project(v.x,v.y,p.zMin*27)),top=p.polygon.map(v=>project(v.x,v.y,p.zMax*27));
  const sides=[];
  for(let i=0;i<4;i++){const j=(i+1)%4;if(top[j][0]<top[i][0])sides.push({i,points:[base[i],base[j],top[j],top[i]],depth:(base[i][1]+base[j][1])/2});}
  for(const f of sides.sort((a,b)=>a.depth-b.depth))polygon(f.points,f.i%2?'#89979a':'#a4afb0','#6f7f82');
  polygon(top,'#b7c1c1','#6f7f82');
 }
 pickCell=old;
}
function drawNativeControls(){
 const network=nativeLanes(state);if(!network)return;
 const controls=nativeTrafficControls(network),links=new Map((state.roadTopology?.nativeLinks||[]).map(e=>[e.id,e]));
 const old=pickCell;pickCell=null;ctx.save();
 for(const control of controls.junctions.values())for(const approach of control.approaches.values()){
  if(approach.kind==='priority')continue;
  const lanes=approach.lanes.map(id=>network.lanes.get(id)).sort((a,b)=>a.rank-b.rank),outer=lanes[0],inner=lanes.at(-1);
  if(!outer||!inner)continue;
  const p=sampleNativeLane(outer,1),q=sampleNativeLane(inner,1),s=outer.sample(outer.end),side=outer.reverse?-1:1,w=nativeSection(links.get(outer.edge)).laneWidth;
  const nx=s.nx*side,ny=s.ny*side,z=p.z*27+1;
  const point=(v,d,h=0)=>project(v.x+nx*d,v.y+ny*d,z+h);
  const left=point(q,-w/2+.025,.3),right=point(p,w/2-.025,.3);
  if(approach.kind==='yield'){
   const count=Math.max(2,lanes.length*2);
   for(let i=0;i<count;i++){
    const lerp=t=>[left[0]+(right[0]-left[0])*t,left[1]+(right[1]-left[1])*t];
    line(lerp(i/count),lerp((i+.52)/count),'#f1efe3',Math.max(.75,1.1*zoom));
   }
  }else line(left,right,'#f1efe3',Math.max(.8,1.4*zoom));
  const base=point(p,w/2+.055),head=point(p,w/2+.055,9),scale=Math.max(.65,Math.min(1.5,zoom));
  line(base,head,'#53605d',Math.max(1,1.5*scale));
  const [x,y]=head;
  if(approach.kind==='signal'){
   const green=nativeSignalState(control,approach,state.minute??0)==='green';
   ctx.fillStyle='#30383b';ctx.fillRect(x-2.7*scale,y-6.8*scale,5.4*scale,11.8*scale);
   for(const [dy,color] of [[-4.2,green?'#694944':'#f36d61'],[2.5,green?'#64db82':'#385e47']]){
    ctx.beginPath();ctx.arc(x,y+dy*scale,1.75*scale,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
   }
  }else if(approach.kind==='stop'){
   const r=4.2*scale,points=Array.from({length:8},(_,i)=>[x+Math.cos((i+.5)*Math.PI/4)*r,y+Math.sin((i+.5)*Math.PI/4)*r]);
   polygon(points,'#cb4d45','#fff3e7');
   if(scale>=1){ctx.font='bold '+Math.max(3.5,4*scale)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('STOP',x,y);}
  }else{
   const r=4.6*scale;
   polygon([[x-r,y-r*.65],[x+r,y-r*.65],[x,y+r]],'#c95147');
   polygon([[x-r*.62,y-r*.4],[x+r*.62,y-r*.4],[x,y+r*.58]],'#fbf7e9');
  }
 }
 ctx.restore();pickCell=old;
}
function drawNativeConnections(pass,elevated=false){
 const old=pickCell;pickCell=null;
 const links=state.roadTopology?.nativeLinks||[],junctions=nativeJunctionGeometry(links),m=roadMaterials.citystreet;
 const drawHub=(hub,extra,color)=>polygon(nativeJunctionDisk(hub,extra).map(p=>project(p.x,p.y,p.z*27+1)),color);
 // All road bases and hubs are drawn before asphalt; all asphalt and
 // junction patches are drawn before medians or lane paint.
 for(const e of links){
  if(e.profile==='tunnel'||(e.profile==='elevated'||e.profile==='ramp')!==elevated)continue;
  const cut=e.profile==='tunnel-access'?tunnelAccessCut(e,links.find(v=>v.id===e.tunnelId)):null,end=cut?.endT??1;
  const section=nativeSection(e),half=section.halfWidth,base=graphRoadSampler(e.points,half,half,0,0),sample=(t,extra=0)=>{const p=base(t,extra),z=cubicRoadPoint(e.points,t).z*27+1;return {...p,z,left:[p.left[0],p.left[1],z],right:[p.right[0],p.right[1],z]};};
  if(pass==='base'){paintRibbon(sample,0,end,.13,'#c6c8bc');paintRibbon(sample,0,end,.035,m.edge);}
  else if(pass==='asphalt')paintRibbon(sample,0,end,0,m.surface);
  else if(pass==='markings'){
   const trim=junctions.trims.get(e.id),lo=trim?.start??0,hi=Math.min(end,trim?.end??1);
   if(hi<=lo)continue;
   if(section.median>0)paintRibbon(sample,lo,hi,section.median/2-half,'#87966e',.1);
   const len=trim?.length??Math.hypot(e.points[3].x-e.points[0].x,e.points[3].y-e.points[0].y);
   for(let d=Math.max(.32,len*lo);d<len*hi-.32;d+=.42){if(!section.median&&!nativeOneWay(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),0,'#e3e1cb',.75);for(const offset of laneSeparators(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),offset,'#d4d6ce',.65);}
   if(nativeOneWay(e))for(let d=Math.max(.65,len*lo+.13);d<len*hi-.45;d+=1.5){const p=sample(d/len),q=sample((d-.13)/len),tip=project(p.x,p.y,p.z+.2),left=project(q.x+q.nx*.08,q.y+q.ny*.08,q.z+.2),right=project(q.x-q.nx*.08,q.y-q.ny*.08,q.z+.2);ctx.beginPath();ctx.moveTo(...left);ctx.lineTo(...tip);ctx.lineTo(...right);ctx.strokeStyle='#e3e1cb';ctx.lineWidth=Math.max(.8,1.1*zoom);ctx.stroke();}
  }
 }
 if(!elevated)for(const hub of junctions.hubs){
  if(pass==='base'){drawHub(hub,.13,'#c6c8bc');drawHub(hub,.035,m.edge);}
  else if(pass==='asphalt')drawHub(hub,0,m.surface);
 }
 pickCell=old;
}
function splitGraphAtPointer(e){
 if(!diagnosticGraph)return;
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;let best=null;
 for(const edge of diagnosticGraph.serialize().edges){
  const points=diagnosticGraph.edgePoints(edge.id);if(points.every(p=>p.z<0)&&roadLevel>=0)continue;
  const toScreen=t=>{const v=cubicRoadPoint(points,t);return project(v.x,v.y,Math.max(0,v.z*27)+4);};
  let a=toScreen(0);
  for(let i=1;i<=16;i++){const b=toScreen(i/16),dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,u=den?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/den)):0,d=Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);if(d<9&&(!best||d<best.d))best={id:edge.id,t:(i-1+u)/16,d};a=b;}
 }
 if(!best){say('Click an existing road centerline');return;}
 const result=splitCityRoad(state,best.id,best.t);say(result.error||'Road node inserted · '+result.node);refresh();
}

const labFixture=()=>labCase.startsWith('n1-')?NATIVE_STRESS_ID:labCase.startsWith('p1-')?PLAYABLE_ROAD_LAB_ID:labCase.startsWith('g1-')?SPATIAL_LAB_ID:labCase.startsWith('b1-')?BUILDING_LAB_ID:labCase.startsWith('s1-')?STRESS_LAB_ID:labCase.startsWith('v6-')?URBAN_LAB_ID:labCase.startsWith('v5-')?ASYMMETRIC_LAB_ID:labCase.startsWith('v4-')?DIRECTION_LAB_ID:labCase.startsWith('v3-')?PROFILE_LAB_ID:labCase.startsWith('v2-')?ADVANCED_LAB_ID:LAB_ID;

const labSettings={divisions:4,grid:false,occupancy:false,roads:true,buildings:true,traffic:true,vegetation:true,roadDetail:'full',buildingDetail:'full'};
const focusedLab=()=>!!labSession&&labFixture()===NATIVE_STRESS_ID;
const labShow=key=>focusedLab()&&['traffic','vegetation'].includes(key)?false:!labSession||labSettings[key];
const labFull=key=>!labSession||labSettings[key]==='full';
const labStaticAssets=()=>labSession&&[BUILDING_LAB_ID,STRESS_LAB_ID,NATIVE_STRESS_ID].includes(labFixture());
const spatialActive=()=>!!labSession&&labFixture()===SPATIAL_LAB_ID;
let spatialCache=null;
function spatialStudy(){if(spatialCache?.divisions!==labSettings.divisions)spatialCache=makeSpatialStudy(labSettings.divisions);return spatialCache;}
let roadMode='grid',roadSnap='parcel',roadLevel=0,zoneDensity=3,zoneFrontage=false;
const closedRoadMode=()=>['rectangle','roundabout'].includes(roadMode);
const freeCurveMode=()=>roadMode==='freecurve';
const zoningOptions=()=>({density:zoneDensity,frontage:zoneFrontage});
let terrainMode='level',terrainRadius=2,terrainStrength=1;
const terrainOptions=()=>({terrainMode,radius:terrainRadius,strength:terrainStrength});
const wallMode=()=>terrainMode==='retainWall'||terrainMode==='removeWall';
let selectedRoadProfile='default';
let roadConvert=false,roadBridge=false,roadGuides=true,guideDensity=2,roadAngleSnap=true,roadNodeSnap=true,roadChain=false,roadParallel=false,parallelGap=3,parallelSide='right',parallelReverse=true,removalFilter='all',selectedDistrict=null,districtErase=false;
function districtNotice(p){return p.error||p.changes.length+' district parcels '+(p.target===null?'to clear':'to assign');}
function districtOptions(){return {district:selectedDistrict,erase:districtErase};}
function conversionNotice(p){return p.error||p.changes.length+' road parcels to convert · $'+p.cost+(p.ramps?' · '+p.ramps+' highway connections':'')+(p.frontageLost?' · WARNING: '+p.frontageLost+' buildings lose street access':'');}
function removalNotice(p){return p.error||p.changes.length+(p.filter==='zones'?' zones to clear':' objects to remove')+(p.blocked?.length?' · '+p.blocked.length+' protected':'')+(p.failed?.length?' · '+p.failed.length+' blocked':'');}
function terrainNotice(p){if(p.wallEdit)return p.error||p.edges.length+' wall edges '+(p.remove?'to remove':'to build')+' · $'+p.cost;return p.error||(p.terrainMode==='excavateWater'?'Excavate water':p.terrainMode==='reclaimLand'?'Reclaim land':p.terrainMode?p.terrainMode[0].toUpperCase()+p.terrainMode.slice(1):'Level '+p.target)+' · Cut '+p.cut+' · Fill '+p.fill+' · $'+p.cost+(p.skipped?.length?' · '+p.skipped.length+' protected':'');}
function setRoadLevel(value){if(roadParallel||freeCurveMode())value=0;roadLevel=Math.max(roadBridge?1:-3,Math.min(3,value));if(roadLevel!==0&&brush?.chain)brush=null;if(roadLevel!==0&&closedRoadMode()){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}$('road-level').value=String(roadLevel);if(brush&&isRoadTool(brush.kind)){brush.level=roadLevel;const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,roadLevel,brush.options);say(p.error||'Road elevation '+roadLevel+' · $'+p.cost);}else say('Road elevation: '+(roadLevel>0?'+'+roadLevel:roadLevel<0?String(roadLevel)+' · Tunnel':'Ground')+' · Page Up / Page Down');render();}
let overlay='none',overlayMode='live',overlayCells=new Map(),trafficCache=null;
let lastClockPaint=0,trafficPool=commuterPool(state),lastFrame=null,lastPaint=0,cityStatsCache=stats(state),roadCache=reachable(state),frameCars=[],facilityView=facilityLayout(state),operationsCache=null,marketCache=null,industryCache=null;
const colors={toolworks:'#a5b6b4',toolline:'#95a9a6',machineworks:'#a7adbd',machineline:'#979eaf',furnitureworks:'#c0aa8d',furnitureline:'#b29c82',precastworks:'#bab6ac',precastline:'#aaa99e',steelmill:'#a7a4a2',blastfurnace:'#9c9894',refinery:'#aeb4a5',distillation:'#9eaba1',sawmill:'#b9a184',sawline:'#a98e6e',foodplant:'#c3c6aa',packline:'#b5bca2',cementplant:'#b8b5a5',cementkiln:'#ada89a',home:'#e9ddbd',shop:'#9dbbc5',mine:'#a49a88',crusher:'#9d998d',coalmine:'#777f7a',coalshaft:'#888f88',ironmine:'#b39983',ironshaft:'#ad9584',oilwell:'#b8ae8c',oilpump:'#a5a18c',farm:'#bcad81',cropfield:'#a8b476',forestry:'#829b7c',loggingplot:'#72936b',depot:'#adb6b0',bulkstorage:'#b6aa94',grainstorage:'#d4c5a4',oilstorage:'#a2b0b4',timberstorage:'#ad9576',goodsdepot:'#aab7b9',factory:'#b6a2a0',rawyard:'#9f9986',processor:'#a9a3b1',assembly:'#bca6a0',warehouse:'#b2b8ab',loadingdock:'#9da9a5',power:'#d0ad78',turbine:'#c9bca0',solar:'#526e85',water:'#9dbbd1',pump:'#a4bbc0',reservoir:'#88b5c3',treatment:'#c3d3c9',recycle:'#94b698',sorter:'#a4c9ad',incinerator:'#c6a193',generator:'#e0be78',park:'#83ac79',firestation:'#b77d70',firebay:'#c7a391',clinic:'#d0ded4',ward:'#c4d5cd',police:'#91a6b8',patrol:'#a5b7c1'};
const labels={citystreet:'Street',avenue:'Avenue',highway:'Highway',footpath:'Footpath',residential:'Residential',commercial:'Commercial',industrial:'Industrial',mine:'Quarry',coalmine:'Coal mine',ironmine:'Iron mine',oilwell:'Oil well',farm:'Farm',forestry:'Forestry',depot:'Storage',steelmill:'Steel mill',refinery:'Refinery',sawmill:'Sawmill',foodplant:'Food plant',cementplant:'Cement',toolworks:'Tools',machineworks:'Machinery',furnitureworks:'Furniture',precastworks:'Precast',power:'Power',water:'Water',recycle:'Recycle',park:'Park',firestation:'Fire',clinic:'Clinic',police:'Police',flatten:'Terrain',district:'District',bulldoze:'Remove',inspect:'Inspect'};
const zoneColors={residential:'#86bb82',commercial:'#83a9d4',industrial:'#d9b66f'};
function origin(){return {x:w/2+pan.x,y:h*.45-N*12*zoom+pan.y};}
function project(x,y,z=0){const o=origin(),p=cameraPoint(x,y,N,rotation);return [o.x+(p.x-p.y)*24*zoom,o.y+((p.x+p.y)*12-z)*zoom];}
function updateCameraAngle(){$('camera-angle').textContent=(rotation*90)+'°';}
function rotateCamera(delta){if(brush||drag)return;const o=origin(),diff=(w/2-o.x)/(24*zoom),sum=(h*.45-o.y)/(12*zoom),focus=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);rotation=(rotation+delta+4)%4;const p=cameraPoint(focus.x,focus.y,N,rotation);pan={x:-(p.x-p.y)*24*zoom,y:(N-p.x-p.y)*12*zoom};hover=null;updateCameraAngle();render();}
let pickCell=null,pickFaces=[],groundFaces=[],deckFaces=[];
let surfaceSnapshot=null,worldSurface=null;
let worldBrushActive=false,worldBrushPoint=null,worldBrushPlan=null,worldBrushLevel=null,worldBrushSampling=false;
function setWorldBrush(active){
 worldBrushActive=active;worldBrushPoint=null;worldBrushPlan=null;worldBrushSampling=false;
 $('world-brush-active').setAttribute('aria-pressed',String(active));
}
function brushOptions(point){return {x:point.x,y:point.y,mode:$('world-brush-mode').value,radius:$('world-brush-radius').valueAsNumber,strength:$('world-brush-strength').valueAsNumber,target:worldBrushLevel??undefined};}
function worldBrushStatus(message){$('world-brush-status').textContent=message;say(message);}
function previewWorldBrush(e){
 const {x,y}=graphPointer(e);worldBrushPoint=pickGroundWorld(x,y);worldBrushPlan=worldBrushPoint?planWorldBrush(state,brushOptions(worldBrushPoint)):null;
 if(worldBrushPlan)worldBrushStatus(worldBrushSampling?'Click a reference height':worldBrushPlan.error||worldBrushPlan.changes.length+' vertices · $'+worldBrushPlan.cost);
}
function commitWorldBrush(e){
 previewWorldBrush(e);if(!worldBrushPoint)return;
 if(worldBrushSampling){worldBrushLevel=worldBrushPoint.z;worldBrushSampling=false;$('world-brush-mode').value='level';worldBrushStatus('Reference height '+worldBrushLevel.toFixed(2));render();return;}
 const p=applyWorldBrush(state,brushOptions(worldBrushPoint));
 worldBrushStatus(p.error||p.changes.length+' vertices changed · $'+p.cost);
 if(!p.error)capitalSpend(state,'earthworks',p.cost);
 worldBrushPlan=null;refresh();
}
function drawWorldBrush(){
 if(!activeWorldSurface()||!worldBrushActive||!worldBrushPoint)return;
 const surface=activeWorldSurface(),radius=$('world-brush-radius').valueAsNumber;
 if(!surface||!Number.isFinite(radius)||radius<=0||radius>12)return;
 const points=[];
 for(let i=0;i<=64;i++){const angle=i*Math.PI/32,x=worldBrushPoint.x+radius*Math.cos(angle),y=worldBrushPoint.y+radius*Math.sin(angle),p=surface.sample(x,y);points.push(p?project(x,y,Math.max(p.z,p.submerged?p.waterLevel:p.z)*27+1):null);}
 for(let i=1;i<points.length;i++)if(points[i-1]&&points[i])line(points[i-1],points[i],worldBrushPlan?.error?'#f2867e':'#f2ce66',2);
}
function activeWorldSurface(){
 if(legacyRoadEditing||!state.worldTerrain||labSession&&!focusedLab())return null;
 if(surfaceSnapshot!==state.worldTerrain){surfaceSnapshot=state.worldTerrain;worldSurface=createWorldSurface(state);}
 return worldSurface;
}
function pickGroundWorld(px,py){
 for(let i=groundFaces.length-1;i>=0;i--){const f=groundFaces[i];if(f.world){const hit=pickWorldTriangle(f.world,f.points,px,py);if(hit){if(f.water){const bed=activeWorldSurface().sample(hit.x,hit.y);return {...hit,z:bed.z,water:true};}return hit;}}}
 return null;
}
function unproject(px,py,faces=pickFaces){for(let i=faces.length-1;i>=0;i--){const {points,cell}=faces[i];if(containsRoadPoint(points,px,py))return cell;}return {x:-1,y:-1};}
const roadChainEnabled=()=>isRoadTool(tool)&&roadChain&&!closedRoadMode()&&!freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const freeCurveEnabled=()=>isRoadTool(tool)&&freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const roadAnchorPoint=p=>{const k=id(p.x,p.y);return state.tiles[k]?.kind==='road'?roadPoint(state,k,N):{x:p.x+(Number.isFinite(p.subX)?(p.subX+.5)/4:.5),y:p.y+(Number.isFinite(p.subY)?(p.subY+.5)/4:.5)};};
function nearbyRoadNode(p,px,py,level){
 const candidates=[];
 for(let y=Math.max(0,p.y-2);y<=Math.min(N-1,p.y+2);y++)for(let x=Math.max(0,p.x-2);x<=Math.min(N-1,p.x+2);x++){
  const k=id(x,y),t=state.tiles[k];
  if(t.kind!=='road'||roadDeck(t)!==(t.elevation||0)+level*3)continue;
  const pt=roadPoint(state,k,N),[sx,sy]=project(pt.x,pt.y,roadDeck(t)*9);
  candidates.push({k,x,y,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5,px:sx,py:sy});
 }
 return closestRoadNode({x:px,y:py},candidates,12);
}
function pointerCell(e,startRoad=false){
 const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 // Construction targets the ground grid, inspection and demolition target visible geometry.
 // Expansion highlights are drawn above roofs, so their ground cells must take precedence.
 if(moduleBuild){
  const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);
  const allowed=new Set(option?.cells||[]);
  const hit=unproject(px,py,groundFaces.filter(f=>allowed.has(id(f.cell.x,f.cell.y))));
  if(hit.x>=0)return hit;
  return unproject(px,py,groundFaces);
 }
 // Starting a ramp snaps to any visible deck; finishing it only snaps to a
 // compatible height so a ground road can still pass beneath the elevated one.
 const deckHit=isRoadTool(tool)&&!roadParallel&&!freeCurveMode()&&(startRoad||brush)?unproject(px,py,deckFaces):null;
 if(deckHit&&deckHit.x>=0){
  const t=state.tiles[id(deckHit.x,deckHit.y)],level=roadBridge?0:brush?.level??roadLevel;
  if(startRoad||roadConvert||roadDeck(t)===(t.elevation||0)+level*3)return roadSnap==='fine'?{...deckHit,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5}:deckHit;
 }
 const p=unproject(px,py,tool==='inspect'||tool==='bulldoze'?pickFaces:groundFaces);
 if(isRoadTool(tool)&&roadParallel&&inside(p)){if(brush){const a=brush.from,dx=p.x-a.x,dy=p.y-a.y;return Math.abs(dx)>=Math.abs(dy)?{x:p.x,y:a.y}:{x:a.x,y:p.y};}return p;}
 if(isRoadTool(tool)&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&inside(p)){
  const o=origin(),z=heightAt(p.x,p.y),diff=(px-o.x)/(24*zoom),sum=((py-o.y)/zoom+z)/12;
  const world=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);
  const level=roadBridge?0:(brush?.level??roadLevel);
  if(freeCurveMode()&&brush?.curveStage===1){const x=Math.max(p.x,Math.min(p.x+.999999,world.x)),y=Math.max(p.y,Math.min(p.y+.999999,world.y));return {x:p.x,y:p.y,subX:(x-p.x)*4-.5,subY:(y-p.y)*4-.5};}
  if(roadNodeSnap&&!e.altKey&&!roadConvert&&!roadBridge){const node=nearbyRoadNode(p,px,py,level);if(node)return {x:node.x,y:node.y,subX:node.subX,subY:node.subY,snap:'node'};}
  const existing=state.tiles[id(p.x,p.y)];
  if(existing.kind==='road'&&(startRoad||roadConvert||roadDeck(existing)===(existing.elevation||0)+(roadBridge?0:(brush?.level??roadLevel)*3)))return {...p,subX:existing.roadAnchor?.[0]??1.5,subY:existing.roadAnchor?.[1]??1.5};
  const snap=(v,cell)=>Math.abs(v-cell-.5)<=.075?cell+.5:cell+(Math.max(0,Math.min(3,Math.floor((v-cell)*4)))+.5)/4;
  let x=snap(world.x,p.x),y=snap(world.y,p.y);
  if(brush&&isRoadTool(brush.kind)&&roadGuides&&!e.altKey&&!freeCurveMode()){
   const a=brush.from,ax=a.x+(a.subX+.5)/4,ay=a.y+(a.subY+.5)/4,dx=world.x-ax,dy=world.y-ay;
   if(e.shiftKey){if(Math.abs(dx)>=Math.abs(dy))y=ay;else x=ax;}
   else if(Math.abs(dx)>=Math.abs(dy)&&Math.abs(dy)<.19)y=ay;
   else if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dx)<.19)x=ax;
   else if(roadAngleSnap&&brush.mode==='diagonal'){const q=snapRoadDirection({x:ax,y:ay},{x,y});if(q.x>=0&&q.x<N&&q.y>=0&&q.y<N){x=q.x;y=q.y;}}
  }
  const cx=Math.floor(x),cy=Math.floor(y);return {x:cx,y:cy,subX:(x-cx)*4-.5,subY:(y-cy)*4-.5};
 }
 return p;
}
const heightAt=(x,y)=>x>=0&&y>=0&&x<N&&y<N?(state.tiles[id(x,y)].elevation||0)*9:0;
function localProject(x,y,z=0){return project(x,y,z+(pickCell?heightAt(pickCell.x,pickCell.y):0));}
function polygon(points,fill,stroke){if(pickCell)pickFaces.push({points,cell:pickCell});ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function tile(x,y,fill,stroke){const z=heightAt(x,y);polygon([project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)],fill,stroke);}
function block(x,y,dx,dy,z,c){
 const corners=[[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]],top=corners.map(p=>localProject(...p,z)),base=corners.map(p=>localProject(...p));
 const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
 for(const [i,d] of cameraFrontSides(rotation).entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
 polygon(top,c,'#64796c');
}
function line(a,b,c,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}
const facilityPalettes={
 park:{pad:"#a9bf8e",edge:"#91a47e",link:"#d9c9a7"},
 toolworks:{pad:'#b7c2ba',edge:'#858b7e',link:'#d3ccba'},machineworks:{pad:'#b8bdc5',edge:'#858b7e',link:'#d3ccba'},furnitureworks:{pad:'#c5b9a5',edge:'#858b7e',link:'#d3ccba'},precastworks:{pad:'#c7c3b6',edge:'#858b7e',link:'#d3ccba'},
 steelmill:{pad:'#b6b7ae',edge:'#858b7e',link:'#d3ccba'},refinery:{pad:'#bdc1b3',edge:'#858b7e',link:'#d3ccba'},sawmill:{pad:'#c1b89f',edge:'#858b7e',link:'#d3ccba'},foodplant:{pad:'#c3ccbc',edge:'#858b7e',link:'#d3ccba'},cementplant:{pad:'#c3bca9',edge:'#858b7e',link:'#d3ccba'},
 depot:{pad:'#b8bdb1',edge:'#859388',link:'#d1d6c8'},
 farm:{pad:'#b9b78c',edge:'#8d936a',link:'#d4c9a3'},forestry:{pad:'#a6bb9c',edge:'#728b70',link:'#c6d0b1'},
 mine:{pad:'#bcb9aa',edge:'#8d897b',link:'#d4c9b5'},coalmine:{pad:'#aab0a8',edge:'#707d74',link:'#c4c9bc'},ironmine:{pad:'#bfb3a3',edge:'#9a897b',link:'#dac5aa'},oilwell:{pad:'#c5bda8',edge:'#948b72',link:'#d8cfad'},
 factory:{pad:'#b0b2a4',edge:'#7a8377',link:'#d2ccaf'},
 power:{pad:'#c6bd9f',edge:'#908468',link:'#d9bc73'},
 water:{pad:'#a9c1bd',edge:'#718f92',link:'#83b1c2'},
 recycle:{pad:'#afc3aa',edge:'#728d73',link:'#d2d5b5'},
 firestation:{pad:'#c8b5aa',edge:'#9b796f',link:'#e5c4ad'},clinic:{pad:'#c0cec4',edge:'#8a9f91',link:'#e0e9dd'},police:{pad:'#b6c5cc',edge:'#7b929f',link:'#d5e0e2'}
};
function sidePoints(x,y,dx,dy,z,inset=0){
 const a=project(x+.5+dx*(.5-inset)-dy*(.5-inset),y+.5+dy*(.5-inset)+dx*(.5-inset),z);
 const b=project(x+.5+dx*(.5-inset)+dy*(.5-inset),y+.5+dy*(.5-inset)-dx*(.5-inset),z);
 return [a,b];
}
function drawFacilityPad(x,y,k){
 const cell=facilityView.cells.get(k);if(!cell)return;
 const palette=facilityPalettes[cell.kind]||facilityPalettes[catalog[cell.kind]?.family],z=heightAt(x,y);
 tile(x,y,palette.pad);
 for(const side of cell.sides){
  const {dx,dy,neighbor,entrance}=side;
  if(neighbor===null&&!entrance){const [a,b]=sidePoints(x,y,dx,dy,z+1,.045);line(a,b,palette.edge,1.1*zoom);continue;}
  const mid=project(x+.5+dx*.5,y+.5+dy*.5,z+1);
  const inner=project(x+.5+dx*.24,y+.5+dy*.24,z+1);
  line(inner,mid,palette.edge,5*zoom);line(inner,mid,palette.link,3*zoom);
  if(neighbor!==null){
   const other=heightAt(neighbor%N,Math.floor(neighbor/N));
   if(z>other){const low=project(x+.5+dx*.5,y+.5+dy*.5,other+1);line(mid,low,palette.edge,5*zoom);line(mid,low,palette.link,3*zoom);}
  }
 }
}
function drawFacilitySelection(){
 if(tool!=='inspect'||!selected||!inspectOpen)return;
 const cell=facilityView.cells.get(id(selected.x,selected.y));if(!cell)return;
 const group=facilityView.groups.get(cell.root);
 for(const k of group.members){
  const x=k%N,y=Math.floor(k/N),z=heightAt(x,y);
  for(const side of facilityView.cells.get(k).sides)if(side.neighbor===null){
   const [a,b]=sidePoints(x,y,side.dx,side.dy,z+2,.025);
   line(a,b,'#304f4099',4*zoom);line(a,b,'#f2dc91',2*zoom);
  }
 }
}
// Palette and screen-space widths are shared by deck, curb and picking.
const roadVisualWidth={road:13,street:16,avenue:22,citystreet:16,highway:25};
const ringWidth=roadHalfWidth.citystreet;
const roadMaterials={
 road:{surface:'#a69b80',edge:'#b5ab8c',grain:['#786b5140','#e2d6b04d']},
 street:{surface:'#686e70',edge:'#c1c0b3',grain:['#2a343933','#e2e4db24']},
 citystreet:{surface:'#515b60',edge:'#c2c4b9',grain:['#202a3138','#d8e0dd25']},
 avenue:{surface:'#59636a',edge:'#c1c5ba',grain:['#252f3838','#d8e0dd25']},
 highway:{surface:'#404950',edge:'#9ca6a3',grain:['#1e282e40','#d5dedb20']}
};
function materialGrain(sample,from,to,seed,material,count=14){
 if(zoom<1.05)return;
 for(const p of roadGrain(sample,from,to,seed,count)){
  const [x,y]=project(p.x,p.y,p.z);
  ctx.fillStyle=material.grain[p.light?1:0];
  ctx.fillRect(x,y,Math.max(.65,zoom*.55),Math.max(.65,zoom*.43));
 }
}
function bridgePier(x,y,bottom,top,wide){
 if(top-bottom<7)return;
 const r=wide?.16:.12,cap=wide?.25:.19;
 const at=(u,v,z)=>project(x+u,y+v,z);
 const old=pickCell;pickCell=null;
 polygon([at(-r,-r,bottom),at(r,-r,bottom),at(r,r,bottom),at(-r,r,bottom)],'#40534b44');
 polygon([at(r,-r,bottom),at(r,r,bottom),at(r,r,top-3),at(r,-r,top-3)],'#7c8a86');
 polygon([at(-r,r,bottom),at(r,r,bottom),at(r,r,top-3),at(-r,r,top-3)],'#a0aaa3');
 polygon([at(-cap,-cap,top-3),at(cap,-cap,top-3),at(cap,cap,top-3),at(-cap,cap,top-3)],'#b1b9b0');
 polygon([at(-cap,cap,top-3),at(cap,cap,top-3),at(cap,cap,top),at(-cap,cap,top)],'#78857f');
 pickCell=old;
}
let visualRings=new Map(),visualAccess=new Map();
function visualAccessFor(k,j){
 const key=Math.min(k,j)+':'+Math.max(k,j);
 if(visualAccess.has(key))return visualAccess.get(key);
 const h=roadClass(state.tiles[k])==='highway'?k:j,s=h===k?j:k,curve=accessCurve(state,h,s,N);
 if(!curve){visualAccess.set(key,null);return null;}
 const hp=roadPoint(state,h,N),sp=roadPoint(state,s,N);
 const sample=highwayAccessGeometry(hp,sp,{x:curve.x-hp.x,y:curve.y-hp.y},roadDeck(state.tiles[h])*9+1,roadDeck(state.tiles[s])*9+1,roadHalfWidth[roadClass(state.tiles[s])]);
 const v={h,s,sample};visualAccess.set(key,v);return v;
}
function paintRibbon(sample,from,to,extra,fill,shift=0){
 const world=sampledRibbon(sample,from,to,extra,24);
 const screen=world.map(v=>project(v[0],v[1],v[2]+shift));
 const old=pickCell;pickCell=null;polygon(screen,fill);pickCell=old;
 if(old&&!shift)for(let i=0;i<24;i++){
  const p=sample(from+(to-from)*i/24,extra),q=sample(from+(to-from)*(i+1)/24,extra);
  pickFaces.push({cell:old,points:[p.left,p.right,q.right,q.left].map(v=>project(...v))});
 }
}
function paintStripe(sample,from,to,offset,color,width=.8){
 ctx.beginPath();for(let i=0;i<=16;i++){const s=sample(from+(to-from)*i/16,0),p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.18);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(.55,width*zoom);ctx.stroke();
}
function ringSample(k,j){
 const ring=visualRings.get(k),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,anchor=roadPoint(state,k,N),other=roadPoint(state,j,N),z=roadDeck(state.tiles[k])*9+1;
 const start=Math.atan2(anchor.y-center.y,anchor.x-center.x),end=Math.atan2(other.y-center.y,other.x-center.x),delta=angleDelta(start,end);
 return (t,extra=0)=>circleSection(center,radius,start+delta*t,ringWidth,z,extra);
}
// Small deterministic scenery primitives; no simulation objects or hitboxes.
function roadShrub(x,y,z,r=.11){
 const p=project(x,y,z),q=project(x,y,z+2.4);
 ctx.fillStyle='#405d4c55';ctx.beginPath();ctx.ellipse(p[0],p[1],r*31*zoom,r*15*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#527b55';ctx.beginPath();ctx.ellipse(q[0],q[1],r*25*zoom,r*20*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#80a06b';ctx.beginPath();ctx.ellipse(q[0]-r*5*zoom,q[1]-r*5*zoom,r*13*zoom,r*10*zoom,0,0,Math.PI*2);ctx.fill();
}
function roadLamp(x,y,z,nx,ny){
 const p=project(x,y,z),q=project(x,y,z+12),r=project(x+nx*.12,y+ny*.12,z+12);
 line(p,q,'#596665',Math.max(.65,1.05*zoom));line(q,r,'#596665',Math.max(.65,1.05*zoom));
 const night=state.minute<360||state.minute>=1140;
 line(r,project(x+nx*.17,y+ny*.17,z+12),night?'#f8dea0':'#d7dfd8',Math.max(.8,1.7*zoom));
}
function drawRoundabout(k,road,overlayColor,pass){
 const ring=visualRings.get(k),anchor=roadPoint(state,k,N),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,z=roadDeck(state.tiles[k])*9+1;
 const base=pass==='base'||pass==='all',asphalt=pass==='asphalt'||pass==='all',marks=pass==='markings'||pass==='all';
 const arcs=[ring.next,ring.previous].map(j=>ringSample(k,j)),approaches=ring.external.map(j=>({j,sample:roundaboutApproach(center,radius,anchor,roadPoint(state,j,N),ringWidth,z,roadDeck(state.tiles[j])*9+1)}));
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 if(base||asphalt){
  const extra=base?.065:0,fill=base?'#b8bdae':overlayColor||roadMaterials[roadClass(state.tiles[k])].surface;
  // All ring halves meet at the exact same angular midpoint.
  for(const sample of arcs)paintRibbon(sample,0,.512,extra,fill);
  for(const {sample} of approaches)paintRibbon(sample,0,.52,extra,fill);
 }
 if(marks&&!overlayColor){
  const material=roadMaterials[roadClass(state.tiles[k])];
  arcs.forEach((sample,i)=>materialGrain(sample,0,.5,k*11+i,material));
  approaches.forEach(({sample},i)=>materialGrain(sample,0,.5,k*17+i,material));
  // Only the top ring node owns the island, so it never draws twice.
  if(anchor.y<center.y&&Math.abs(anchor.x-center.x)<.1){
   const old=pickCell;pickCell=null;
   const disk=(r,fill)=>polygon(Array.from({length:48},(_,i)=>{const angle=2*Math.PI*i/48;return project(center.x+r*Math.cos(angle),center.y+r*Math.sin(angle),z);}),fill);
   disk(radius-ringWidth-.07,'#b3bcab');disk(radius-ringWidth-.14,'#88a875');
   const count=ring.size===4?3:7,dist=radius-.61;
   for(let i=0;i<count;i++){const angle=2*Math.PI*i/count;roadShrub(center.x+dist*Math.cos(angle),center.y+dist*Math.sin(angle),z,.12);}
   if(ring.size!==4)roadShrub(center.x,center.y,z,.20);
   pickCell=old;
  }
  for(const sample of arcs){paintStripe(sample,0,.5,-(ringWidth-.035),'#d6dcd0',.65);const p=sample(0),q=sample(.5),arc=radius*Math.abs(angleDelta(Math.atan2(p.y-center.y,p.x-center.x),Math.atan2(q.y-center.y,q.x-center.x)));const start=approaches.length?Math.min(.5,.5*.30/Math.max(.001,arc)):0;if(start<.5)paintStripe(sample,start,.5,ringWidth-.035,'#d6dcd0',.65);}
  const sample=arcs[0],p=sample(.30),q=sample(.10),u=sample(.18);
  line(project(q.x,q.y,q.z+.3),project(p.x,p.y,p.z+.3),'#f2ebd7',1.15*zoom);
  for(const sign of [-1,1])line(project(p.x,p.y,p.z+.3),project(u.x+u.nx*.075*sign,u.y+u.ny*.075*sign,u.z+.3),'#f2ebd7',1.15*zoom);
  for(const {sample} of approaches){
   const s=sample(.42),p=project(s.x+s.nx*.19,s.y+s.ny*.19,s.z+.3),q=project(s.x-s.nx*.19,s.y-s.ny*.19,s.z+.3);
   line(p,q,'#f1e8d3',1.5*zoom);
  }
 }
 ctx.restore();
}
function drawRoad(x,y,k,road,overlayColor,pass='all'){
 if(visualRings.has(k)){drawRoundabout(k,road,overlayColor,pass);return;}
 const t=state.tiles[k],className=roadClass(t),half=roadHalfWidth[className],deck=roadDeck(t)*9+1;
 const anchor=roadPoint(state,k,N),neighbors=roadNeighbors(state,k,N).filter(j=>!buriedRoad(state.tiles[j]));
 const arms=neighbors.map(j=>({j,b:roadPoint(state,j,N),c:accessCurve(state,k,j,N),width:roadHalfWidth[roadClass(state.tiles[j])],z:roadDeck(state.tiles[j])*9+1,access:roadTransition(t,state.tiles[j])!=='through'?visualAccessFor(k,j):null,ring:visualRings.get(j)}));
 // Use persistent graph controls on the production road arms. The existing
 // special access/ring renderers keep their own paths during migration.
 for(const v of arms){const p=!v.access&&!v.ring&&storedRoadGeometry(state,k,v.j,N);if(p)v.sample=graphRoadSampler(p,half,v.width,deck,v.z);}
 const armSample=(v,t,extra=0)=>v.sample?v.sample(t,extra):section(anchor,v.b,v.c,t,half,v.width,deck,v.z,extra);
 const material=roadMaterials[className],color=overlayColor||material.surface,raised=raisedRoad(t),urban=!raised&&['street','citystreet','avenue'].includes(className),curb=raised?'#a4aea8':material.edge;
 const portals=roadNeighbors(state,k,N).filter(j=>buriedRoad(state.tiles[j]));
 const tapers=className==='highway'?arms.filter(v=>v.access?.h===k).map(v=>v.access.sample):[];
 const ordinary=arms.filter(v=>!v.access&&!v.ring),mainline=className==='highway'&&ordinary.length===2,corner=ordinary.length===arms.length?roadCorner(anchor,ordinary,half,deck,urban?.13:.06):null;
 const through=straightThrough(anchor,arms)&&!portals.length;
 const profile=roadProfile(t),median=className==='avenue'&&['green','physical'].includes(profile.median)&&urban&&through&&arms.every(v=>Math.abs(v.z-deck)<1e-8);
 function neighborMedian(j){
  const tile=state.tiles[j];if(roadClass(tile)!=='avenue'||raisedRoad(tile)||buriedRoad(tile)||roadProfile(tile).median!==profile.median)return false;
  const p=roadPoint(state,j,N),ns=roadNeighbors(state,j,N);
  return ns.every(n=>!visualRings.has(n)&&!buriedRoad(state.tiles[n])&&roadDeck(state.tiles[n])===roadDeck(tile))&&straightThrough(p,ns.map(n=>({b:roadPoint(state,n,N),c:accessCurve(state,j,n,N)})));
 }
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 function surface(extra,fill,shift=0,ground=false){
  const rounded=ground?null:corner;
  const polys=ordinary.map((v,i)=>{
   const from=rounded?.from[i]??0,to=.5+Math.min(.035,.015/Math.max(.1,Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)));
   if(v.sample&&!ground)return sampledRibbon(v.sample,from,to,extra,16);
   return ribbonHalf(anchor,v.b,v.c,half,v.width,ground?heightAt(x,y)+.3:deck,ground?heightAt(v.j%N,Math.floor(v.j/N))+.3:v.z,extra,from,to);
  });
  const hub=rounded?cornerRibbon(rounded,extra):junctionSurface(anchor,ordinary.length?ordinary:arms,half,ground?heightAt(x,y)+.3:deck,extra);if(hub.length>=3)polys.push(hub);
  ctx.beginPath();for(const poly of polys){if(poly.length<3)continue;const screen=poly.map(v=>project(v[0],v[1],v[2]+shift));screen.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();if(pickCell&&!ground&&!shift)pickFaces.push({points:screen,cell:pickCell});}
  ctx.fillStyle=fill;ctx.fill();
  if(!ground){
   for(const sample of tapers){
    const shape=accessTaper(anchor,sample,half,extra);
    polygon(shape.points.map(p=>project(p[0],p[1],p[2]+shift)),fill);
   }
   for(const j of portals){
    const b=roadPoint(state,j,N),d=Math.hypot(b.x-anchor.x,b.y-anchor.y)||1;
    const to=Math.min(.49,.37/d);
    paintRibbon((t,e)=>section(anchor,b,null,t,half,half,deck,deck,e),0,to,extra,fill,shift);
   }
  }
  if(!ground)for(const v of arms){
   if(v.access){const q=v.access;paintRibbon(q.sample,k===q.h?0:.49,k===q.h?.51:1,extra,fill,shift);}
   else if(v.ring){const center={x:v.ring.cx+.5,y:v.ring.cy+.5},radius=v.ring.size===4?1:2.08,sample=roundaboutApproach(center,radius,v.b,anchor,ringWidth,v.z,deck);paintRibbon(sample,.49,1,extra,fill,shift);}
  }
 }
 if((pass==='all'||pass==='base')&&raised){surface(.10,'#26382f28',0,true);bridgePier(anchor.x,anchor.y,heightAt(x,y),roadDeck(t)*9-2,className==='highway');surface(.055,'#626e69',-3);surface(.055,'#8d9b92',-1.5);}
 if(pass==='all'||pass==='base'){
  if(!raised&&!t.roadAnchor)for(const v of ordinary){
   const other=state.tiles[v.j],dx=v.b.x-anchor.x,dy=v.b.y-anchor.y;
   if(v.c||v.sample||other.roadAnchor||raisedRoad(other)||Math.abs(dx)+Math.abs(dy)!==1||v.z<=deck)continue;
   const sample=t=>section(anchor,v.b,null,t,half,v.width,deck,v.z);
   const old=pickCell;pickCell=null;
   for(const poly of slopeSkirts(sample,heightAt(x,y),corner?.from[ordinary.indexOf(v)]??0,.5,urban?.11:.07))polygon(poly.map(p=>project(...p)),'#8e9788');
   pickCell=old;
  }
  if(urban)surface(.13,'#c6c8bc');
  surface(urban?.035:.06,curb);
 }
 if(pass==='all'||pass==='asphalt')surface(0,color);
 if(pass!=='all'&&pass!=='markings'){ctx.restore();return;}
 if(!overlayColor&&labFull('roadDetail')){
  ordinary.forEach((v,i)=>materialGrain(t=>armSample(v,t),corner?.from[i]??0,.5,k*17+i,material,className==='road'?24:12));
  if(corner)materialGrain(t=>cornerSection(corner,t),0,1,k*19,material);
  // Concrete slab joints on continuous urban sidewalks. Keep them off
  // junctions and shoulders transitioning into different road classes.
  if(urban&&through&&zoom>=1.05)for(const v of ordinary){
   if(roadClass(state.tiles[v.j])!==className)continue;
   for(const t of [.18,.39]){
    const s=armSample(v,t);
    for(const sign of [-1,1]){
     const at=d=>project(s.x+s.nx*d*sign,s.y+s.ny*d*sign,s.z+.12);
     line(at(s.w+.04),at(s.w+.125),'#7d898066',Math.max(.5,.6*zoom));
    }
   }
  }
 }
 // Every marking is projected in the same world plane as its ribbon.
 // Half-edge patterns are mirrored across the midpoint; intersections are clear.
 function stripe(v,offset,from,to,paint,weight){
  if(to<=from)return;
  ctx.beginPath();const n=v.c||v.sample?12:1;
  for(let i=0;i<=n;i++){
   const s=armSample(v,from+(to-from)*i/n);
   const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);
   if(i)ctx.lineTo(...p);else ctx.moveTo(...p);
  }
  ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
 }
 // Dashed separator on the auxiliary shoulder, leaving the entry mouth clear.
 if(!overlayColor)for(const sample of tapers){
  const shape=accessTaper(anchor,sample,half);
  for(const [p,q] of [[-.41,-.32],[-.25,-.16],[.24,.33]])line(project(...shape.mark(p)),project(...shape.mark(q)),'#e3e1cf',Math.max(.55,.72*zoom));
 }
 if(!overlayColor)for(const [index,v] of arms.entries()){
  if(v.ring)continue;
  if(v.access){const q=v.access;if(k===q.h){paintStripe(q.sample,.12,.49,0,'#e5e1cf',.85);for(const d of [.16,.28,.40])paintStripe(q.sample,d,Math.min(.49,d+.05),-.10,'#d5d9cc',.6);}else paintStripe(q.sample,.54,.93,0,'#e5e1cf',.75);continue;}
  const highway=className==='highway'&&roadClass(state.tiles[v.j])==='highway',mixed=roadTransition(t,state.tiles[v.j])!=='through';
  const junction=!mainline&&(arms.length!==2||arms.some(e=>e.c));
  // Measure the clear region in world units so long bridge spans still get markings.
  const dist=Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)||1;
  const begin=corner?.from[index]??(junction?Math.min(.47,(half+(arms.length>=3?.13:.08))/dist):0);
  if(mixed){stripe(v,0,Math.max(begin,.17),.5,'#d6bd82',.8);continue;}
  if(className==='road')continue;
  if(urban&&ordinary.length>=3&&!v.c&&Math.abs(v.z-deck)<1e-8&&['street','citystreet','avenue'].includes(roadClass(state.tiles[v.j]))){
   const sample=t=>armSample(v,t);
   const crossing=zebraCrossing(sample,dist,Math.min(.37,(half+.11)/dist));
   if(crossing.length){const old=pickCell;pickCell=null;for(const poly of crossing)polygon(poly.map(p=>project(...p)),'#e6e5d6');if(!isOneWay(t)&&!isOneWay(state.tiles[v.j])&&profile.key!=='avenue-asymmetric'&&roadProfile(state.tiles[v.j]).key!=='avenue-asymmetric'){const bar=approachStopLine(sample,dist);if(bar.length)polygon(bar.map(p=>project(...p)),'#e5e5db');}pickCell=old;continue;}
  }
  if(isOneWay(t)){
   for(const offset of profile.lanesForward===3?[-.11,.11]:[0])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(profile.key==='avenue-asymmetric'&&t.roadFlow){
   const dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),same=t.roadFlow.out[0]===dx&&t.roadFlow.out[1]===dy||t.roadFlow.in[0]===dx&&t.roadFlow.in[1]===dy,sign=same?1:-1;
   stripe(v,-sign*.115,begin,.5,'#d9c18c',.85);for(let d=begin;d<.5;d+=.18)stripe(v,sign*.115,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(highway){
   stripe(v,-.025,begin,.5,'#d9c18c',.70);
   stripe(v,.025,begin,.5,'#d9c18c',.70);
   const six=profile.lanesForward===3&&roadProfile(state.tiles[v.j]).lanesForward===3;
   for(const offset of six?[-.27,-.135,.135,.27]:[-.17,.17])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.095),'#dce0d4',.7);
   if(!junction)for(const sign of [-1,1])stripe(v,sign*.37,begin,.5,'#b9c2bc',.65);
  }else if(median&&roadClass(state.tiles[v.j])==='avenue'){
   const sample=t=>armSample(v,t);
   const taper=!neighborMedian(v.j),old=pickCell;pickCell=null;
   polygon(medianHalf(sample,.055,taper).map(p=>project(...p)),'#bfc7b6');
   polygon(medianHalf(sample,.035,taper).map(p=>project(p[0],p[1],p[2]+.25)),profile.median==='green'?'#77946d':'#a7aba4');
   pickCell=old;
   for(const offset of [-.18,.18])for(let d=.04;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else{
   if(className==='avenue'&&roadClass(state.tiles[v.j])==='avenue')for(const offset of [-.18,.18])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
   if(className==='avenue'&&profile.median==='painted'){stripe(v,-.025,begin,.5,'#d9c18c',.65);stripe(v,.025,begin,.5,'#d9c18c',.65);}else for(let d=Math.max(begin,.08);d<.5;d+=.21)stripe(v,0,d,Math.min(.5,d+.10),'#e3e1cb',.75);
  }
 }
 if(corner&&!overlayColor){
  const curvedStripe=(offset,paint,weight,from=0,to=1)=>{
   ctx.beginPath();for(let i=0;i<=12;i++){const s=cornerSection(corner,from+(to-from)*i/12);const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
   ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
  };
  if(className==='highway'){curvedStripe(-.025,'#d9c18c',.70);curvedStripe(.025,'#d9c18c',.70);for(const sign of [-1,1]){curvedStripe(sign*.37,'#b9c2bc',.65);for(const offset of profile.lanesForward===3?[.135,.27]:[.17])curvedStripe(sign*offset,'#dce0d4',.7,.3,.7);}}
  else if(isOneWay(t)){for(const offset of profile.lanesForward===3?[-.11,.11]:[0])curvedStripe(offset,'#e0e2d8',.65,.3,.7);}
  else if(profile.key==='avenue-asymmetric'&&t.roadFlow){const v=arms[0],dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),sign=t.roadFlow.in[0]===-dx&&t.roadFlow.in[1]===-dy?1:-1;curvedStripe(-sign*.115,'#d9c18c',.85);curvedStripe(sign*.115,'#e0e2d8',.65,.3,.7);}
  else if(className!=='road'){curvedStripe(0,'#e3e1cb',.75,.33,.67);if(className==='avenue')for(const sign of [-1,1])curvedStripe(sign*.18,'#e0e2d8',.65,.3,.7);}
 }
 if(isOneWay(t)&&!overlayColor&&zoom>=.65&&(x+y)%2===0){
  const d=t.roadFlow.out,len=Math.hypot(...d)||1,ux=d[0]/len,uy=d[1]/len;
  for(const offset of profile.offsets){
   const p=(u,v)=>project(anchor.x+ux*u-uy*(offset+v),anchor.y+uy*u+ux*(offset+v),deck+.3);
   line(p(-.13,0),p(.13,0),'#e6e7df',Math.max(.7,.85*zoom));
   line(p(.13,0),p(.04,-.045),'#e6e7df',Math.max(.7,.85*zoom));line(p(.13,0),p(.04,.045),'#e6e7df',Math.max(.7,.85*zoom));
  }
 }
 // Lamp spacing is tied to world coordinates, never frame time. Keep
 // fixtures away from intersections, ramps, curves and underground roads.
 if(labFull('roadDetail')&&urban&&through&&!overlayColor&&zoom>=.65&&(x+y)%3===0){
  const v=arms[0],s=armSample(v,0),sign=(x+y)%2===0?1:-1;
  const old=pickCell;pickCell=null;
  roadLamp(anchor.x+s.nx*(half+.085)*sign,anchor.y+s.ny*(half+.085)*sign,deck,-s.nx*sign,-s.ny*sign);
  if(median&&profile.median==='green'&&arms.every(v=>roadClass(state.tiles[v.j])==='avenue')&&(x+y)%6===0)roadShrub(anchor.x,anchor.y,deck,.047);
  pickCell=old;
 }
 // Low parapets trace the real deck edge, not the parcel boundary.
 if(raised){
  const old=pickCell;pickCell=null;
  const rail=(sample,from,to)=>{
   const steps=8;
   for(const sign of [-1,1])for(let i=0;i<steps;i++){
    const p=sample(from+(to-from)*i/steps),q=sample(from+(to-from)*(i+1)/steps);
    const edge=(s,z)=>project(s.x+s.nx*(s.w+.035)*sign,s.y+s.ny*(s.w+.035)*sign,s.z+z);
    polygon([edge(p,.2),edge(q,.2),edge(q,2.2),edge(p,2.2)],'#919e99');
    line(edge(p,2.2),edge(q,2.2),'#d2d8cf',Math.max(.6,.8*zoom));
   }
  };
  if(ordinary.length<=2)for(const [i,v] of ordinary.entries())rail(t=>armSample(v,t),corner?.from[i]??0,.5);
  if(corner)rail(t=>cornerSection(corner,t),0,1);
  pickCell=old;
 }
 // Tunnel portal at the surface, visible even in normal view.
 for(const j of portals){const b=roadPoint(state,j,N),dx=b.x-anchor.x,dy=b.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,z=deck;
  const w=half+.105,position=Math.min(.37,d*.49),at=(side,height,depth=0)=>project(anchor.x+ux*(position+depth)-uy*side,anchor.y+uy*(position+depth)+ux*side,z+height);
  const old=pickCell;pickCell=null;
  for(const sign of [-1,1]){
   polygon([at(sign*w,0,-.29),at(sign*w,0),at(sign*w,8),at(sign*w,1.5,-.29)],'#85918a','#6c7972');
  }
  const arch=(width,top)=>[at(-width,0),at(width,0),at(width,top-2),at(width*.70,top),at(-width*.70,top),at(-width,top-2)];
  polygon(arch(w,8),'#adb7ad','#6c7972');
  polygon(arch(half,6.5),'#263035');
  line(at(-w*.70,8),at(w*.70,8),'#d1d5c8',Math.max(1,1.5*zoom));pickCell=old;
 }
 // Derived traffic control; nothing is persisted and no new toolbar button.
 const junction=trafficPool.forecast.controls.get(k);
 if(junction?.kind==="roundabout"&&!overlayColor){
  const next=roadPoint(state,junction.next,N),dx=next.x-anchor.x,dy=next.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
  const p=project(anchor.x+ux*.24,anchor.y+uy*.24,roadDeck(t)*9+2),q=project(anchor.x+ux*.06,anchor.y+uy*.06,roadDeck(t)*9+2);
  line(q,p,"#f0e8d0",Math.max(1,1.3*zoom));
  for(const sign of [-1,1])line(p,project(anchor.x+ux*.08-uy*.09*sign,anchor.y+uy*.08+ux*.09*sign,roadDeck(t)*9+2),"#f0e8d0",Math.max(1,1.3*zoom));
  for(const j of junction.external){const b=roadPoint(state,j,N),vx=b.x-anchor.x,vy=b.y-anchor.y,len=Math.hypot(vx,vy)||1,x=vx/len,y=vy/len,z=roadDeck(t)*9+2;
   const p=project(anchor.x+x*.38-y*.15,anchor.y+y*.38+x*.15,z),q=project(anchor.x+x*.38+y*.15,anchor.y+y*.38-x*.15,z);line(p,q,"#f1e8d3",Math.max(1,2*zoom));
  }
 }else if(junction&&!overlayColor){
  const phase=junction.kind==="signal"?signalPhase(junction,state.minute):junction.major;
  for(const [axis,approaches] of junction.axes.entries())for(const j of approaches){
   const p=roadPoint(state,j,N),dx=p.x-anchor.x,dy=p.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
   const x=anchor.x+ux*.34-uy*.23,y=anchor.y+uy*.34+ux*.23,z=roadDeck(t)*9+2;
   const base=project(x,y,z);
   if(junction.kind==="signal"){
    const top=project(x,y,z+8);
    line(base,top,'#354145',Math.max(1,1.4*zoom));
    ctx.fillStyle='#283438';ctx.fillRect(top[0]-2.6*zoom,top[1]-2.6*zoom,5.2*zoom,5.2*zoom);
    ctx.fillStyle=phase===axis?'#62d981':phase===-1?'#f5c867':'#eb635b';ctx.beginPath();ctx.arc(top[0],top[1],Math.max(1.3,1.8*zoom),0,Math.PI*2);ctx.fill();
   }else if(axis!==junction.major){
    const top=project(x,y,z+5);line(base,top,'#354145',Math.max(1,zoom));
    ctx.fillStyle='#f1e8d3';ctx.strokeStyle='#b45748';ctx.lineWidth=Math.max(.7,zoom);ctx.beginPath();ctx.moveTo(top[0]-2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0]+2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0],top[1]+2.5*zoom);ctx.closePath();ctx.fill();ctx.stroke();
   }
  }
 }
 ctx.restore();
}
function drawPedestrian(p){
 const za=heightAt(p.from%N,Math.floor(p.from/N)),zb=heightAt(p.to%N,Math.floor(p.to/N)),z=za+(zb-za)*p.alpha;
 const [x,y]=project(p.x,p.y,z+1);if(x<0||x>w||y<0||y>h+10)return;
 ctx.save();ctx.lineCap='round';line([x,y],[x+2*zoom,y],'#27383055',2*zoom);
 const step=Math.sin(p.alpha*18)*zoom;
 line([x,y-3*zoom],[x+step,y],'#384747',1.3*zoom);line([x,y-3*zoom],[x-step,y],'#384747',1.3*zoom);
 line([x,y-3*zoom],[x,y-7*zoom],p.color,3*zoom);
 ctx.fillStyle='#dbb99c';ctx.beginPath();ctx.arc(x,y-8*zoom,1.5*zoom,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawCar(car){
 const ringA=visualRings.get(car.from),ringB=visualRings.get(car.to);
 let sample=null,alpha=car.alpha,reverse=false;
 if(ringA&&ringB&&ringA.id===ringB.id){sample=ringSample(car.from,car.to);const s=sample(alpha),a=sample(Math.min(1,alpha+.001)),b=sample(Math.max(0,alpha-.001)),d=Math.hypot(a.x-b.x,a.y-b.y)||1;car={...car,x:s.x,y:s.y,dx:(a.x-b.x)/d,dy:(a.y-b.y)/d};sample=null;}
 else if(ringA||ringB){const ring=ringA||ringB,k=ringA?car.from:car.to,j=ringA?car.to:car.from;sample=roundaboutApproach({x:ring.cx+.5,y:ring.cy+.5},ring.size===4?1:2.08,roadPoint(state,k,N),roadPoint(state,j,N),ringWidth,roadDeck(state.tiles[k])*9+1,roadDeck(state.tiles[j])*9+1);reverse=!ringA;}
 else if(roadTransition(state.tiles[car.from],state.tiles[car.to])!=='through'){const q=visualAccessFor(car.from,car.to);if(q){sample=q.sample;reverse=car.from!==q.h;}}
 if(sample&&!car.nativeConnector){const s=sample(reverse?1-alpha:alpha),sign=reverse?-1:1;car={...car,x:s.x+s.nx*.07*sign,y:s.y+s.ny*.07*sign,dx:s.ny*sign,dy:-s.nx*sign};}
 if(buriedRoad(state.tiles[car.from])||buriedRoad(state.tiles[car.to]))return;
 const za=roadDeck(state.tiles[car.from])*9,zb=roadDeck(state.tiles[car.to])*9;
 const ground=za+(zb-za)*car.alpha;
 const halfL=.18,halfW=car.highway&&Math.min(roadProfile(state.tiles[car.from]).lanesForward,roadProfile(state.tiles[car.to]).lanesForward)===3?.05:car.avenue?.055:car.highway?.065:.075;
 const corner=(l,w,z)=>project(car.x+car.dx*l-car.dy*w,car.y+car.dy*l+car.dx*w,ground+z);
 const a=corner(-halfL,-halfW,4),b=corner(halfL,-halfW,4),c=corner(halfL,halfW,4),d=corner(-halfL,halfW,4);
 const base=[corner(-halfL,-halfW,0),corner(halfL,-halfW,0),corner(halfL,halfW,0),corner(-halfL,halfW,0)];
 const prev=pickCell;pickCell=null; // Cars do not intercept building or road selection.
 polygon(base,'#27383055');
 polygon([b,c,base[2],base[1]],'#4c5a58');
 polygon([c,d,base[3],base[2]],'#647371');
 polygon([a,b,c,d],car.color,'#53615c');
 const glass=halfW*.78;
 polygon([corner(-.055,-glass,4.4),corner(.07,-glass,4.4),corner(.07,glass,4.4),corner(-.055,glass,4.4)],'#607b80');
 for(const sign of [-1,1]){
  const front=corner(halfL,halfW*.65*sign,2.2),rear=corner(-halfL,halfW*.65*sign,2.2);
  ctx.fillStyle='#f4ebcb';ctx.fillRect(front[0]-.6*zoom,front[1]-.5*zoom,1.2*zoom,zoom);
  ctx.fillStyle='#ba6455';ctx.fillRect(rear[0]-.6*zoom,rear[1]-.5*zoom,1.2*zoom,zoom);
 }
 pickCell=prev;
}
function urbanMarkerHeight(k){const a=urbanAppearance(state,k);return a?a.height+16:42;}
function agedColor(hex,condition){
 const value=parseInt(hex.slice(1),16),f=Math.max(0,Math.min(1,(100-condition)/100));
 const rgb=[(value>>16)&255,(value>>8)&255,value&255];
 return '#'+rgb.map((v,i)=>Math.round(v*(1-f*.72)+[124,121,105][i]*f*.72).toString(16).padStart(2,'0')).join('');
}
// Stable cosmetic variation: no additional simulation or save fields.
function sceneryRandom(k,salt){let v=Math.imul(k+1,374761393)^Math.imul(salt+1,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967296;}
function tintTerrain(hex,amount){
 const n=parseInt(hex.slice(1),16),channel=s=>Math.max(0,Math.min(255,((n>>s)&255)+amount)).toString(16).padStart(2,'0');return '#'+channel(16)+channel(8)+channel(0);
}
const terrainColors=['#a8bf91','#a6bc8d','#a2b789','#9eb285','#98ad80','#92a67c','#8c9e76','#899673','#878f70','#898d76','#92937e','#9b9a88','#aaa99a'];
function landscapeTile(x,y,k,t,z,land,heat){
 const editing=!!brush||isRoadTool(tool)||tool==='footpath'||!!zones[tool]||tool==='flatten'||tool==='district'||tool==='bulldoze';
 const mesh=activeWorldSurface()?.cellTriangles(x,y);
 if(mesh){for(const world of mesh.triangles){
  const points=world.map(v=>project(v.x,v.y,v.z*27)),center=world.reduce((p,v)=>({x:p.x+v.x/3,y:p.y+v.y/3}),{x:0,y:0}),sample=activeWorldSurface().sample(center.x,center.y);
  const light=Math.round((sample.normal.x*.35-sample.normal.y*.45)*22);
  const base=mesh.material==='water'?'#a49b79':mesh.material==='sand'?'#d6c6a0':mesh.material==='forest'?'#98b182':terrainColors[Math.min(12,Math.max(0,Math.round(sample.z*3)))];
  polygon(points,heat||tintTerrain(base,light),undefined);groundFaces.push({...pickFaces[pickFaces.length-1],world});
 }
 for(const wall of mesh.walls||[]){const old=pickCell;pickCell=null;polygon(wall.map(v=>project(v.x,v.y,v.z*27)),'#9e9380','#817865');pickCell=old;}
 // Draw clipped horizontal water separately from the terrain. The picker
 // uses the visible water polygon, but returns the bed height for editing.
 for(const water of mesh.water){
  const points=water.map(v=>project(v.x,v.y,v.z*27));
  polygon(points,'#83aeb9',undefined);
  for(let i=1;i+1<water.length;i++)groundFaces.push({cell:{x,y},world:[water[0],water[i],water[i+1]],points:[points[0],points[i],points[i+1]],water:true});
 }
 return;}
 else{tile(x,y,heat||land,editing?'#85977d66':undefined);groundFaces.push(pickFaces[pickFaces.length-1]);}
 if(heat||t.kind||t.zone)return;
 const old=pickCell;pickCell=null;
 if(t.terrain==='water'){
  if(sceneryRandom(k,8)>.63&&zoom>.65){const u=.17+sceneryRandom(k,9)*.45,v=.2+sceneryRandom(k,10)*.55;line(project(x+u,y+v,z+.1),project(x+u+.22,y+v,z+.1),'#cee1df70',Math.max(.55,.65*zoom));}
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].terrain==='water')continue;
   const u=dx===1?1:0,v=dy===1?1:0;
   line(project(x+u,y+v,z+.2),project(x+(dx?u:1),y+(dy?v:1),z+.2),'#dce4d0a0',1.8*zoom);
  }
 }else if(t.terrain!=='forest'&&zoom>.8&&sceneryRandom(k,3)>.67){
  const u=.15+sceneryRandom(k,4)*.6,v=.15+sceneryRandom(k,5)*.6;
  line(project(x+u,y+v,z+.2),project(x+u+.09,y+v-.04,z+.2),t.terrain==='sand'?'#c0b28e70':'#788f6260',.9*zoom);
 }
 pickCell=old;
}
function scenicTree(x,y,k,salt,height=19,conifer=false){
 const old=pickCell;pickCell=null;
 const z=old?heightAt(old.x,old.y):0,at=(u,v,h)=>project(x+u,y+v,z+h);
 const radius=conifer?.17:.19,variation=Math.floor(sceneryRandom(k,salt)*12)-6;
 polygon([at(-.13,.03,.2),at(.21,.03,.2),at(.29,.18,.2),at(-.03,.18,.2)],'#425b3930');
 line(at(0,0,0),at(0,0,height*.55),'#82755b',Math.max(1,2.1*zoom));
 if(conifer){
  for(const [h,r] of [[height*.62,radius],[height*.82,radius*.75],[height,radius*.52]]){
   const apex=at(0,0,h),left=at(-r,r,h-height*.40),right=at(r,r,h-height*.40),back=at(r,-r,h-height*.40);
   polygon([apex,left,right],tintTerrain('#587b50',variation));polygon([apex,right,back],tintTerrain('#3e6544',variation));
  }
 }else{
  const top=at(0,0,height),left=at(-radius,0,height*.64),front=at(0,radius,height*.55),right=at(radius,0,height*.65),back=at(0,-radius,height*.72);
  polygon([top,left,front],tintTerrain('#80a065',variation));polygon([top,front,right],tintTerrain('#648b54',variation));polygon([top,right,back],tintTerrain('#51764b',variation));
 }
 pickCell=old;
}
function drawPark(x,y,k){
 tile(x,y,'#91ad79');
 urbanGroundRect(x+.06,y+.06,.88,.88,'#a9bf8e');
 urbanGroundRect(x+.44,y+.06,.12,.88,'#d9c9a7');
 urbanGroundRect(x+.06,y+.44,.88,.12,'#d9c9a7');
 for(const [i,u,v] of [[0,.22,.22],[1,.78,.22],[2,.22,.78],[3,.78,.78]])scenicTree(x+u,y+v,k,i,14+sceneryRandom(k,i)*5,i===2);
 const old=pickCell;pickCell=null;const z=heightAt(x,y);
 line(project(x+.34,y+.36,z+2),project(x+.60,y+.36,z+2),'#806b50',2*zoom);
 line(project(x+.64,y+.66,z+2),project(x+.64,y+.85,z+2),'#806b50',2*zoom);
 pickCell=old;
}
function drawParkModule(x,y,k,kind){
 const z=heightAt(x,y),at=(u,v,h=1)=>project(x+u,y+v,z+h);
 if(kind==='parkgarden'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#a9bf8e');
  for(const [i,u,v] of [[0,.24,.24],[1,.76,.24],[2,.24,.76],[3,.76,.76]]){scenicTree(x+u,y+v,k,i,15+i,false);urbanGroundRect(x+u-.07,y+v-.07,.14,.14,i%2?'#d4a6a1':'#e7d19b');}
 }else if(kind==='parkplaza'){
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d9c9b2');
  for(let u=.25;u<.8;u+=.2)line(at(u,.12),at(u,.88),'#bcb09b',.7*zoom);
  for(let v=.25;v<.8;v+=.2)line(at(.12,v),at(.88,v),'#bcb09b',.7*zoom);
  for(const u of [.20,.80])line(at(u,.24,2),at(u,.76,2),'#826d55',2.4*zoom);
 }else if(kind==='parkplayground'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#e1c28d');
  block(x+.22,y+.23,.22,.22,10,'#cf9d68');
  polygon([at(.22,.23,10),at(.44,.23,10),at(.44,.10,2),at(.22,.10,2)],'#739da8');
  for(const u of [.60,.83])line(at(u,.28),at(u,.28,11),'#857c6c',2*zoom);
  line(at(.60,.28,11),at(.83,.28,11),'#857c6c',2*zoom);
  line(at(.70,.28,11),at(.70,.28,4),'#777d73',zoom);
  line(at(.66,.28,4),at(.74,.28,4),'#b57554',2*zoom);
 }else{
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d5cbb5');
  polygon([at(.50,.12),at(.88,.50),at(.50,.88),at(.12,.50)],'#8c9e9b');
  polygon([at(.50,.22,2),at(.78,.50,2),at(.50,.78,2),at(.22,.50,2)],'#86bbc7');
  block(x+.45,y+.45,.10,.10,7,'#c6c9bd');
  for(const u of [-.08,.08])line(at(.50,.50,13),at(.50+u,.50,4),'#d2eaed',1.2*zoom);
 }
}
function urbanGroundRect(x,y,w,h,color){
 polygon([localProject(x,y,.5),localProject(x+w,y,.5),localProject(x+w,y+h,.5),localProject(x,y+h,.5)],color);
}
function drawUrbanFootprint(bounds,b,root){
 const {turn,x,y,w,h,world}=urbanFacadeFrame(bounds,urbanFront(state,root,roadCache).side);
 const at=(u,v,z=0)=>localProject(...world(u,v),z);
 const localSides=cameraFrontSides((rotation+turn)%4);
 const visible=(dx,dy)=>localSides.some(p=>p[0]===dx&&p[1]===dy);
 const volume=(u,v,dx,dy,z,c)=>{
  const corners=[[u,v],[u+dx,v],[u+dx,v+dy],[u,v+dy]],top=corners.map(p=>at(...p,z)),base=corners.map(p=>at(...p));
  const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
  for(const [i,d] of localSides.entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
  polygon(top,c,'#64796c');
 };
 const ground=(u,v,dx,dy,c)=>polygon([at(u,v,.5),at(u+dx,v,.5),at(u+dx,v+dy,.5),at(u,v+dy,.5)],c);
 const tree=(u,v,...args)=>scenicTree(...world(u,v),...args);
 const q=b.quality,d=b.density,industrial=b.urban==='industrial',res=b.urban==='residential';
 const a=urbanAppearance(state,root),v=a.variant,H=a.height,wear=a.condition,roof=agedColor(a.roof,wear);
 const c=color=>agedColor(color,wear),window=a.closed?'#4e544d':c(q===1?'#657b78':'#afd0d7');
 const garden=res&&d===1&&q===3,parking=!res&&(w*h>1||d===1&&b.retail);
 const inset=garden?.23:.10,front=parking?.23:inset;
 const X=x+inset,Y=y+inset,W=w-2*inset,D=h-inset-front;
 if(labFull('buildingDetail')&&!garden&&!parking)ground(x+w*.46,Y+D,w*.08,front-.015,c('#c9c7b7'));
 if(!labFull('buildingDetail')){volume(X,Y,W,D,H,roof);return;}
 // Setbacks are decoration only; all geometry fits inside the reserved footprint.
 if(garden){
  ground(x+.04,y+.04,w-.08,h-.08,c('#9ab58b'));
  ground(x+w*.46,y+h-.22,w*.08,.20,c('#d7c9b4'));
  for(const [i,dx] of [.15,w-.15].entries())tree(x+dx,y+h-.15,root,40+i,9+i*2,false);
 }else if(parking){
  ground(x+.05,y+h-.20,w-.10,.16,c('#858e88'));
  for(let p=.16;p<w-.1;p+=.24)line(at(x+p,y+h-.19,1),at(x+p,y+h-.05,1),c('#d6d9c9'),1.2*zoom);
 }
 volume(X,Y,W,D,H,roof);
 // Cladding, windows and entrances on both visible facades.
 const wallY=Y+D,wallX=X+W;
 const pitch=v===1?.21:.25;
 // Alternate facades are visible after rotating the camera.
 if(localSides.some(([dx,dy])=>dx<0||dy<0)){for(const [dx,dy] of localSides){if(dx===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(X,u,floor),at(X,u+.09,floor),window,2.8*zoom);}if(dy===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=X+.12;u<wallX-.13;u+=pitch)line(at(u,Y,floor),at(u+.09,Y,floor),window,2.8*zoom);}}}
 if(industrial){
  if(visible(0,1))for(let u=X+.10;u<wallX-.10;u+=pitch)line(at(u,wallY,7),at(u+.10,wallY,7),window,2.8*zoom);
  if(visible(0,1))for(let u=X+.13;u<wallX-.12;u+=.35)line(at(u,wallY,3),at(u,wallY,12),c('#738078'),1.3*zoom);
  if(q===1){for(let j=0;j<d;j++)volume(X+.10+j*W/(d+1),Y+.10,.10,.13,H+12,c('#969487'));}
  else if(q===2){for(let j=0;j<Math.min(3,d+1);j++)volume(X+.10+j*W/(d+2),Y+.12,.14,.19,H+4,c('#b9c0b3'));}
  else for(let j=0;j<3;j++)line(at(X+.10,Y+D*(.25+j*.22),H+1),at(wallX-.10,Y+D*(.25+j*.22),H+1),c('#668a9d'),2.7*zoom);
 }else{
  const floorStep=res?9:8;
  for(let floor=8;floor<H-2;floor+=floorStep){
   if(visible(0,1))for(let u=X+.12;u<wallX-.13;u+=pitch){
    line(at(u,wallY,floor),at(u+.09,wallY,floor),window,2.8*zoom);
    if(res&&d>1&&v===0)line(at(u-.02,wallY,floor-3),at(u+.11,wallY,floor-3),c('#d2d3c5'),1.8*zoom);
   }
   if(visible(1,0))for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(wallX,u,floor),at(wallX,u+.09,floor),window,2.8*zoom);
   if(visible(0,1)&&!res&&v===0)line(at(X+.06,wallY,floor-3),at(wallX-.06,wallY,floor-3),c('#d7dcd1'),1.1*zoom);
  }
  if(res&&d===1&&v!==1&&!garden){
   const mid=Y+D/2,peak=H+8;
   polygon([at(X,Y,H),at(wallX,Y,H),at(wallX,mid,peak),at(X,mid,peak)],c(v===0?'#9e7763':'#75877e'));
   polygon([at(X,mid,peak),at(wallX,mid,peak),at(wallX,wallY,H),at(X,wallY,H)],c(v===0?'#bc9076':'#97a69a'));
   if(visible(1,0))polygon([at(wallX,Y,H),at(wallX,mid,peak),at(wallX,wallY,H)],roof);
   if(visible(-1,0))polygon([at(X,Y,H),at(X,mid,peak),at(X,wallY,H)],roof);
  }else if(garden||d>1&&v===2){
   volume(X+W*.24,Y+D*.24,W*.52,D*.52,H+5,c('#d0d7c9'));
  }else if(d>1&&!res&&!b.retail){
   volume(X+W*.32,Y+D*.32,W*.36,D*.36,H+4,c('#a8b9bb'));
  }
  if(b.retail&&visible(0,1)){
   line(at(X+.06,wallY,7),at(wallX-.06,wallY,7),a.closed?'#77766a':c(['#d6b37a','#799ba7','#9cae81'][v]),3.4*zoom);
   if(v===0)for(let u=X+.13;u<wallX-.10;u+=.20)line(at(u,wallY,7),at(u+.055,wallY,7),c('#f4e5c9'),3.4*zoom);
  }else if(visible(0,1))line(at(X+W*.5,wallY,1),at(X+W*.5,wallY,6),c('#60776d'),3.5*zoom);
 }
 if(wear<=50&&visible(0,1)){
  line(at(X+W*.62,wallY,H*.63),at(X+W*.56,wallY,H*.40),c('#605e55'),1.1*zoom);
  line(at(X+W*.56,wallY,H*.40),at(X+W*.65,wallY,H*.25),c('#605e55'),1.1*zoom);
 }
 if(a.closed&&visible(0,1)){
  for(let u=X+.13;u<wallX-.12;u+=pitch)line(at(u,wallY,4),at(u+.10,wallY,10),'#82765f',2.4*zoom);
 }
}
const hudLevels=Array.from({length:7},(_,i)=>{const el=document.createElement('span');el.textContent=i===3?'0':i>3?'+'+(i-3):String(i-3);$('road-hud-levels').append(el);return el;});
function updateRoadHUD(p=null){
 const hud=$('road-build-hud'),visible=isRoadTool(tool)||tool==='footpath';hud.hidden=!visible;if(!visible)return;
 $('road-hud-tool').textContent=labels[tool];$('road-hud-level').textContent=roadParallel?'Parallel pair':roadBridge?'Bridge +'+roadLevel:roadLevel===0?'Ground':roadLevel>0?'+'+roadLevel+' · Elevated':roadLevel+' · Tunnel';
 hudLevels.forEach((el,i)=>el.dataset.active=String(i-3===roadLevel));
 $('road-hud-hint').textContent=freeCurveEnabled()?(brush?.curveStage===1?'2/3 · Click control point':brush?.curveStage===2?'3/3 · Click destination · Esc to cancel':'1/3 · Click start'):roadParallel?'Drag first road · second road follows at selected spacing':roadChainEnabled()?'Click start, then click each endpoint · Esc or right-click to stop':'PgUp / PgDn · Drag to build';
 const panel=$('road-hud-plan');panel.hidden=!p;hud.dataset.invalid=String(!!p?.error);if(!p)return;
 const metrics=$('road-hud-metrics');metrics.textContent='';
 if(brush&&isRoadTool(brush.kind)&&!p.closed&&p.cells.length>1){const a=roadAnchorPoint(brush.from),b=roadAnchorPoint(brush.to),dx=b.x-a.x,dy=b.y-a.y;metrics.textContent='Direct '+Math.hypot(dx,dy).toFixed(2)+' parcels · '+((Math.atan2(dy,dx)*180/Math.PI+360)%360).toFixed(1)+'°'+(brush.to.snap==='node'?' · Node snap':'');}
 $('road-hud-length').textContent=p.cells.length+' parcels'+(p.parallel?' · two roads':p.closed?(p.roundabout?' · roundabout':' · block'):'');$('road-hud-cost').textContent='$'+p.cost.toLocaleString('en-US');
 const profile=p.profile||[],graph=$('road-hud-profile');graph.hidden=profile.length<2;
 let detail=p.conversion?conversionNotice(p):p.error||'Ready to build';
 if(!p.error&&profile.length){
  const first=profile[0],last=profile.at(-1),rise=last.deck-first.deck,skips=profile.filter(v=>v.skip).length;
  detail=(p.bridge?'Bridge peak +'+(Math.max(...profile.map(v=>v.deck))-first.deck):rise>0?'Climb +'+rise:rise<0?'Descent '+rise:'Level deck')+' height units'+(skips?' · '+skips+' separated crossing(s)':'');
 }
 if(!p.error&&p.parallel)detail='Two roads · '+p.spacing+' parcel centerline spacing';
 if(!p.conversion&&!p.error&&p.ramps)detail+=' · '+p.ramps+' highway access';
 $('road-hud-detail').textContent=detail;
 if(!graph.hidden){
  const ground=profile.map(v=>state.tiles[v.k].elevation||0),deck=profile.map(v=>v.deck),lo=Math.min(...ground,...deck)-1,hi=Math.max(...ground,...deck)+1;
  const path=values=>values.map((v,i)=>(i?'L':'M')+(5+i*210/(values.length-1)).toFixed(1)+' '+(51-(v-lo)/(hi-lo)*46).toFixed(1)).join(' ');
  $('road-hud-ground').setAttribute('d',path(ground));$('road-hud-deck').setAttribute('d',path(deck));
 }
}
function renderSpatial(){
 const study=spatialStudy(),center=N/2,at=(x,y,z=0)=>project(center+x,center+y,z),depth=p=>cameraDepth(center+p[0],center+p[1],N,rotation);
 pickCell=null;pickFaces=[];groundFaces=[];deckFaces=[];
 // A true sampled terrain mesh with constant dimensions and fixed pixel resolution.
 const faces=study.faces.slice().sort((p,q)=>p.reduce((s,v)=>s+depth(v),0)-q.reduce((s,v)=>s+depth(v),0));
 for(const face of faces){const [p,q,r]=face,ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz)||1;const shade=Math.round((-.4*nx-.3*ny+.85*nz)/len*16);polygon(face.map(v=>at(...v)),tintTerrain('#a3b991',shade),labSettings.grid?'#75896c55':null);}
 if(labSettings.occupancy){
  const {flags,occupied}=study.occupancy,{side,step,size}=study;
  for(const k of occupied.slice().sort((a,b)=>depth([a%side,Math.floor(a/side)])-depth([b%side,Math.floor(b/side)]))){
   const x=-size/2+(k%side)*step,y=-size/2+Math.floor(k/side)*step,flag=flags[k];
   polygon([at(x,y,.7),at(x+step,y,.7),at(x+step,y+step,.7),at(x,y+step,.7)],flag===3?'#d65b52':flag===1?'#56788d':'#d4a85f',labSettings.grid?'#ffffff88':null);
  }
  return;
 }
 if(labShow('roads'))for(const points of study.roads){
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  // Draw fixed-width world-space ribbons, not screen-space lines.
  for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
   for(const [half,color,z] of [[SPATIAL_ROAD_HALF_WIDTH,'#c6c8bc',.2],[.27,'#505b60',.3]])polygon([at(p[0]+nx*half,p[1]+ny*half,z),at(q[0]+nx*half,q[1]+ny*half,z),at(q[0]-nx*half,q[1]-ny*half,z),at(p[0]-nx*half,p[1]-ny*half,z)],color);
   if(labFull('roadDetail'))for(let d=.15;d<len;d+=.36){const e=Math.min(len,d+.16);line(at(p[0]+dx*d/len,p[1]+dy*d/len,.45),at(p[0]+dx*e/len,p[1]+dy*e/len,.45),'#e4e4d8',Math.max(.7,zoom));}
  }
  ctx.restore();
 }
 if(labShow('buildings'))for(const v of study.buildings.slice().sort((p,q)=>depth([p.x+p.w/2,p.y+p.d/2])-depth([q.x+q.w/2,q.y+q.d/2]))){
  const x=center+v.x,y=center+v.y;block(x,y,v.w,v.d,v.height,v.color);
  if(labFull('buildingDetail'))for(const [dx,dy] of cameraFrontSides(rotation))for(let z=7;z<v.height-2;z+=8){if(dx)for(let p=.16;p<v.d-.1;p+=.32){const xx=x+(dx>0?v.w:0);line(project(xx,y+p,z),project(xx,y+p+.12,z),'#657c80',2.5*zoom);}else for(let p=.16;p<v.w-.1;p+=.32){const yy=y+(dy>0?v.d:0);line(project(x+p,yy,z),project(x+p+.12,yy,z),'#657c80',2.5*zoom);}}
 }
}
function render(){
 const roadControls=isRoadTool(tool)||tool==='footpath';
 for(const key of ['road-layout-label','road-snap-label','road-level-label'])$(key).hidden=!roadControls;
 $('district-controls').hidden=tool!=='district';
 $('road-convert-label').hidden=!isRoadTool(tool);
 $('road-chain').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||closedRoadMode()||freeCurveMode()||roadLevel!==0;
 const noFreeCurve=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||roadLevel!==0;
 document.querySelector('[data-road-shape="freecurve"]').disabled=noFreeCurve;$('road-mode').querySelector('option[value=freecurve]').disabled=noFreeCurve;
 $('road-parallel-options').hidden=!isRoadTool(tool)||!roadParallel;
 $('road-snap-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-level-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-layout-label').hidden=!roadControls||roadParallel;
 $('road-shapes').hidden=roadParallel;
 for(const b of document.querySelectorAll('[data-road-shape="rectangle"],[data-road-shape="roundabout"]'))b.disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(b.dataset.roadShape==='roundabout'&&tool==='highway');
 for(const value of ['rectangle','roundabout'])$('road-mode').querySelector('option[value='+value+']').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(value==='roundabout'&&tool==='highway');
 $('zoning-controls').hidden=!zones[tool];$('terrain-controls').hidden=tool!=='flatten';$('removal-controls').hidden=tool!=='bulldoze';$('terrain-radius').disabled=terrainMode==='level'||wallMode();$('terrain-strength').disabled=terrainMode==='level'||terrainMode==='excavateWater'||wallMode();
 updateRoadHUD();
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#d8e2d2';ctx.fillRect(0,0,w,h);
 if(spatialActive()){renderSpatial();return;}
 pickFaces=[];groundFaces=[];deckFaces=[];const roads=roadCache,cityStats=cityStatsCache;frameCars=labShow('traffic')&&labShow('roads')?trafficFrame(trafficPool,state.minute,N):[];const walkersByCell=new Map();for(const p of labShow('traffic')&&labShow('roads')?pedestrianFrame(trafficPool,state.minute):[]){const list=walkersByCell.get(p.cell)||[];list.push(p);walkersByCell.set(p.cell,list);}const carsByCell=new Map();for(const car of frameCars){if(car.nativeConnector)continue;if(!carsByCell.has(car.cell))carsByCell.set(car.cell,[]);carsByCell.get(car.cell).push(car);}
 // Clip traversal to a padded isometric viewport. Include tall buildings
 // and the frontmost parcel of merged lots even if the ground is offscreen.
 visualRings=detectRoundabouts(state,N);visualAccess=new Map();
 const raised=[],visible=[],surfaceRoads=[];const o=origin(),padX=120*zoom,padY=240*zoom;
 const minSum=Math.max(0,Math.floor((-o.y-padY)/(12*zoom))),maxSum=Math.min(2*N-2,Math.ceil((h-o.y+padY)/(12*zoom)));
 const minDiff=(-o.x-padX)/(24*zoom),maxDiff=(w-o.x+padX)/(24*zoom);
 for(let sum=minSum;sum<=maxSum;sum++)for(let x=Math.max(0,sum-N+1,Math.floor((sum+minDiff)/2));x<=Math.min(N-1,sum,Math.ceil((sum+maxDiff)/2));x++){
  const viewY=sum-x,world=cameraCell(x,viewY,N,-rotation);{const x=world.x,y=world.y;const k=id(x,y),t=state.tiles[k],z=heightAt(x,y);pickCell={x,y};visible.push({x,y,k,t,z});
  const level=t.elevation||0,variation=Math.floor(sceneryRandom(k,1)*9)-4;
  if(!activeWorldSurface())for(const [i,[dx,dy]] of cameraFrontSides(rotation).entries()){const other=heightAt(x+dx,y+dy);if(z<=other)continue;const [p,q]=sidePoints(x,y,dx,dy,z),[r,s]=sidePoints(x,y,dx,dy,other);polygon([p,q,s,r],tintTerrain(i?'#919c80':'#798773',variation));if(z-other>=18){const [u,v]=sidePoints(x,y,dx,dy,z-8);line(u,v,i?'#b2ac9280':'#a6a28c80',1.2*zoom);}}
  const base=t.terrain==='water'?'#84acb5':t.terrain==='sand'?'#d6c6a0':t.terrain==='forest'?(level>=8?'#899a75':'#98b182'):terrainColors[Math.min(12,level)];
  const land=tintTerrain(base,variation),heat=(overlay==='air'||overlay==='soil'||overlay.startsWith('resource'))?overlayCells.get(k)?.level.color:null;
  landscapeTile(x,y,k,t,z,land,heat);
  // Stone revetments follow parcel boundaries without taking building space.
  for(const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;
   const edge=retainingEdge(state,k,id(nx,ny));if(!edge?.built)continue;
   const other=heightAt(nx,ny);
   if(z<other||z===other&&t.terrain==='water')continue;
   const base=Math.min(z,other),top=z+1.4,[a,b]=sidePoints(x,y,dx,dy,top),[c,d]=sidePoints(x,y,dx,dy,base-(edge.shore?2:0));
   if(z>other&&cameraFrontSides(rotation).some(v=>v[0]===dx&&v[1]===dy)||edge.shore&&z===other){polygon([a,b,d,c],dx===1?'#858d8c':'#a1a5a0','#666e6c');for(let q=base+5;q<top-2;q+=6){const [u,v]=sidePoints(x,y,dx,dy,q);line(u,v,'#6f767777',.65*zoom);}}
   line(a,b,'#717b77',4*zoom);line(a,b,'#c8cbc0',2.1*zoom);
  }
  if(tool==='district'){const d=districtAt(state,k);if(d){tile(x,y,d.color+'66');for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].district!==d.id){const [a,b]=sidePoints(x,y,dx,dy,z+1,.025);line(a,b,d.color,2.5*zoom);}}}}
  if(labShow('roads')&&t.kind==='road'&&!buriedRoad(t)){const item={x,y,k,road:roadTypes[roadClass(t)]};if(raisedRoad(t))raised.push(item);else surfaceRoads.push(item);}
 }}
 // Terrain first, then all ground road material layers, then buildings.
 // This prevents a neighboring ground tile or curb from painting over asphalt.
 for(const pass of ['base','asphalt','markings']){if(labShow('roads'))drawNativeConnections(pass);for(const {x,y,k,road} of surfaceRoads){pickCell={x,y};drawRoad(x,y,k,road,overlayCells.get(k)?.level.color,pass);}}
 for(const {x,y,k,t,z} of visible){pickCell={x,y};const level=t.elevation||0;
  const root=urbanRoot(state,k),bounds=root!==null?urbanBounds(state,root):null;
  if(!labShow('buildings')&&(root!==null||t.kind&&t.kind!=='road'&&t.kind!=='footpath'))continue;
  if(!labShow('roads')&&t.kind==='footpath')continue;
  if(bounds&&bounds.lots.length>1){
   const b=catalog[state.tiles[root].kind];tile(x,y,b.density===1&&b.quality===3&&b.urban==='residential'?'#9db78d':zoneColors[b.urban]||'#a6b59e');
   const last=rotation===0?bounds.lots[bounds.lots.length-1]:bounds.lots.reduce((a,b)=>cameraDepth(a%N,Math.floor(a/N),N,rotation)>cameraDepth(b%N,Math.floor(b/N),N,rotation)?a:b);
   if(k===last){
    pickCell={x:root%N,y:Math.floor(root/N)};drawUrbanFootprint(bounds,b,root);
    if(closedBuilding(state,root)){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2,urbanMarkerHeight(root));ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
    const marker=overlayCells.get(root);if(marker){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2, urbanMarkerHeight(root));ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.stroke();}
   }
   continue;
  }
  if(t.kind==='road'){

   for(const car of (carsByCell.get(k)||[]).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation)))if(!raisedRoad(state.tiles[car.from])&&!raisedRoad(state.tiles[car.to]))drawCar(car);
   for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind==='footpath'){
   const center=project(x+.5,y+.5,z+1),links=walkingNeighbors(state,k);ctx.save();ctx.lineCap='round';
   if(!links.length){ctx.fillStyle='#d9c9a7';ctx.beginPath();ctx.arc(center[0],center[1],3*zoom,0,Math.PI*2);ctx.fill();}
   for(const j of links){const b=roadPoint(state,j,N),end=project((x+.5+b.x)/2,(y+.5+b.y)/2,(z+heightAt(j%N,Math.floor(j/N)))/2+1);line(center,end,'#9b947e',8*zoom);line(center,end,'#d9c9a7',6*zoom);if(state.tiles[j].kind==='road')line(end,project(b.x,b.y,heightAt(j%N,Math.floor(j/N))+1),'#d9c9a7',3*zoom);}
   ctx.restore();for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind){
   const v=t.kind;if(facilityView.cells.has(k))drawFacilityPad(x,y,k);else tile(x,y,t.zone?zoneColors[t.zone]:'#a6b59e');
   if(v==='park'){drawPark(x,y,k);}
   else if(catalog[v]?.parent==='park'){drawParkModule(x,y,k,v);}
   else if(catalog[v]?.urban){
    drawUrbanFootprint(bounds,catalog[v],k);
   }else if(['firestation','firebay','clinic','ward','police','patrol'].includes(v)){
    const main=['firestation','clinic','police'].includes(v),height=main?19:13;
    block(x+.10,y+.12,.8,.76,height,colors[v]);
    if(v==='clinic'||v==='ward'){
     line(localProject(x+.30,y+.5,height+1),localProject(x+.70,y+.5,height+1),'#b45f57',2.8*zoom);
     line(localProject(x+.5,y+.30,height+1),localProject(x+.5,y+.70,height+1),'#b45f57',2.8*zoom);
    }else{
     const accent=v==='firestation'||v==='firebay'?'#a95248':'#527c9a';
     block(x+.19,y+.25,.22,.32,height+4,accent);
     line(localProject(x+.47,y+.22,height+1),localProject(x+.47,y+.77,height+1),'#e4e5dc',1.6*zoom);
    }
   }else if(['depot','bulkstorage','grainstorage','oilstorage','timberstorage','goodsdepot'].includes(v)){
    if(v==='grainstorage'||v==='oilstorage'){
     for(const dx of [.16,.55]){block(x+dx,y+.25,.28,.47,v==='grainstorage'?26:15,colors[v]);block(x+dx+.025,y+.29,.23,.39,v==='grainstorage'?28:17,'#d6d5c6');}
    }else if(v==='bulkstorage'||v==='timberstorage'){
     block(x+.10,y+.12,.80,.76,3,'#b5b5a6');
     for(let i=0;i<3;i++)block(x+.15,y+.19+i*.22,.68,.13,v==='timberstorage'?7:10,v==='timberstorage'?'#947354':['#aba59a','#626f69','#af8973'][i]);
    }else{
     block(x+.10,y+.14,.80,.70,v==='depot'?18:23,colors[v]);for(let i=0;i<3;i++)block(x+.18+i*.23,y+.64,.17,.20,7,'#d3d4c6');
    }
   }else if(['toolworks','toolline','machineworks','machineline','furnitureworks','furnitureline','precastworks','precastline'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.10,y+.12,.78,.73,group==='machinery'?25:19,colors[v]);
    if(group==='machinery'||group==='tools'){
     block(x+.18,y+.22,.28,.28,group==='machinery'?29:22,'#a3a9a7');
     for(let i=0;i<3;i++)block(x+.21+i*.22,y+.68,.15,.12,7,'#73847f');
    }else if(group==='furniture'){
     for(let i=0;i<3;i++)block(x+.18,y+.65+i*.065,.58,.045,6,'#947455');
     block(x+.52,y+.18,.22,.24,22,'#d2c4aa');
    }else{
     for(let i=0;i<3;i++)block(x+.16+i*.23,y+.62,.17,.24,8,'#d0cdc1');
     block(x+.60,y+.17,.17,.20,25,'#a5aa9c');
    }
   }else if(['steelmill','blastfurnace','refinery','distillation','sawmill','sawline','foodplant','packline','cementplant','cementkiln'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.12,y+.12,.76,.72,group==='steel'?24:group==='fuel'?17:19,colors[v]);
    if(group==='steel'||group==='cement'){
     block(x+.62,y+.20,.16,.19,34,'#8d9089');
     block(x+.22,y+.28,.26,.28,group==='steel'?28:23,'#a4a89b');
     block(x+.22,y+.62,.42,.15,8,'#858b82');
    }else if(group==='fuel'){
     for(const dx of [.18,.53]){block(x+dx,y+.20,.25,.38,30,'#a6b2ad');block(x+dx+.025,y+.23,.20,.32,32,'#c1c8bc');}
     line(localProject(x+.30,y+.40,34),localProject(x+.66,y+.40,34),'#778d86',2.3*zoom);
    }else if(group==='lumber'){
     for(let i=0;i<3;i++)block(x+.16,y+.68+i*.055,.60,.04,7,'#977453');
    }else{
     block(x+.25,y+.20,.22,.26,22,'#e2dfc8');block(x+.60,y+.50,.18,.24,12,'#9eaaa0');
    }
   }else if(v==='farm'||v==='cropfield'){
    for(let i=0;i<5;i++){const y0=y+.12+i*.15;block(x+.10,y0,.80,.075,2,i%2?'#829956':'#a6b76d');}
    if(v==='farm'){block(x+.12,y+.12,.36,.35,15,'#b89872');block(x+.62,y+.13,.20,.22,17,'#bfc1ab');}
   }else if(v==='forestry'||v==='loggingplot'){
    if(v==='forestry'){block(x+.12,y+.13,.38,.34,14,'#ae9979');block(x+.54,y+.13,.32,.20,5,'#92765e');}
    for(const [dx,dy,h] of [[.26,.65,14],[.69,.66,19]]){block(x+dx-.035,y+dy-.035,.07,.07,6,'#897e65');const a=localProject(x+dx,y+dy,h),b=localProject(x+dx+.17,y+dy+.14,4),c=localProject(x+dx-.17,y+dy+.14,4),d=localProject(x+dx-.17,y+dy-.14,4);polygon([a,b,c],'#577e5f');polygon([a,c,d],'#75966d');}
   }else if(['mine','crusher','coalmine','coalshaft','ironmine','ironshaft','oilwell','oilpump'].includes(v)){
    block(x+.12,y+.14,.76,.72,7,colors[v]);
    if(v==='oilwell'||v==='oilpump'){
     block(x+.18,y+.22,.26,.30,20,colors[v]);block(x+.60,y+.57,.23,.26,13,'#84918a');
     line(localProject(x+.3,y+.36,22),localProject(x+.75,y+.35,17),'#5f6c64',3*zoom);
     line(localProject(x+.75,y+.35,17),localProject(x+.75,y+.35,7),'#5f6c64',1.5*zoom);
    }else{
     block(x+.16,y+.18,.32,.40,18,colors[v]);
     block(x+.60,y+.23,.20,.26,v==='mine'||v==='crusher'?13:28,'#858c81');
     block(x+.52,y+.63,.28,.18,10,v==='coalmine'||v==='coalshaft'?'#48534f':v==='ironmine'||v==='ironshaft'?'#ab8065':'#c5beae');
    }
   }else if(v==='solar'){
    block(x+.09,y+.12,.82,.76,3,'#b8bba6');
    for(const dx of [.15,.55]){
     const a=localProject(x+dx,y+.18,9),b=localProject(x+dx+.30,y+.18,9),c=localProject(x+dx+.30,y+.78,4),d=localProject(x+dx,y+.78,4);
     polygon([a,b,c,d],colors[v],'#c4d3d9');
     line(localProject(x+dx,y+.48,6.5),localProject(x+dx+.30,y+.48,6.5),'#9fb8c6',.8*zoom);
     line(localProject(x+dx+.15,y+.18,9),localProject(x+dx+.15,y+.78,4),'#9fb8c6',.8*zoom);
    }
   }else if(v==='pump'){
    block(x+.09,y+.12,.82,.76,4,'#b4c4bb');
    block(x+.17,y+.23,.39,.52,15,colors[v]);
    block(x+.63,y+.25,.16,.48,9,'#6c99ac');
    line(localProject(x+.48,y+.38,13),localProject(x+.72,y+.38,13),'#6c99ac',3*zoom);
   }else if(v==='reservoir'){
    block(x+.07,y+.09,.86,.82,6,'#c1c9b7');
    block(x+.15,y+.17,.70,.66,9,colors[v]);
    polygon([localProject(x+.21,y+.23,9.5),localProject(x+.79,y+.23,9.5),localProject(x+.79,y+.77,9.5),localProject(x+.21,y+.77,9.5)],'#72aabb','#bfd7da');
    for(const dy of [.38,.59])line(localProject(x+.28,y+dy,10),localProject(x+.72,y+dy,10),'#a5ced4',.8*zoom);
   }else if(v==='treatment'){
    block(x+.08,y+.1,.84,.80,4,'#a9bdb3');
    for(const dx of [.17,.55]){
     block(x+dx,y+.18,.27,.54,10,colors[v]);
     polygon([localProject(x+dx+.04,y+.23,10.5),localProject(x+dx+.23,y+.23,10.5),localProject(x+dx+.23,y+.67,10.5),localProject(x+dx+.04,y+.67,10.5)],'#709ba6','#e0e4da');
    }
   }else if(v==='rawyard'){
    block(x+.08,y+.12,.84,.76,3,'#b9b6a1');
    for(const [dx,dy] of [[.17,.23],[.48,.22],[.31,.55]])block(x+dx,y+dy,.23,.22,7,colors[v]);
   }else if(v==='processor'||v==='assembly'||v==='warehouse'){
    block(x+.09,y+.12,.82,.76,v==='assembly'?23:18,colors[v]);
    if(v==='processor'){block(x+.58,y+.24,.14,.20,30,'#888f95');block(x+.22,y+.28,.22,.30,24,'#8e9b9b');}
    if(v==='assembly')for(const dx of [.23,.47,.71])line(localProject(x+dx,y+.16,24),localProject(x+dx,y+.83,24),'#d9c8bb',1.2*zoom);
    if(v==='warehouse')for(const dx of [.25,.55])line(localProject(x+dx,y+.18,19),localProject(x+dx,y+.82,19),'#e3e3d6',1.2*zoom);
   }else if(v==='loadingdock'){
    block(x+.08,y+.12,.84,.76,4,'#bfc8bb');
    block(x+.12,y+.18,.32,.64,13,colors[v]);
    for(const dy of [.23,.53]){block(x+.52,y+dy,.27,.21,6,'#d0b78c');}
   }else if(v==='turbine'){
    block(x+.10,y+.13,.8,.74,16,colors[v]);
    block(x+.24,y+.28,.25,.36,23,'#9aa9a6');
    block(x+.58,y+.24,.18,.18,29,'#b1aaa1');
   }else{
    block(x+.10,y+.12,.8,.76,v==='water'?30:v==='factory'?24:16,colors[v]);if(['factory','power','incinerator'].includes(v))block(x+.60,y+.23,.16,.16,35,'#b1aaa1');
   }
   if(closedBuilding(state,k)){const [px,py]=localProject(x+.5,y+.5,catalog[v]?.urban?urbanMarkerHeight(k):42);ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
   if(overlay!=='none'&&overlay!=='traffic'&&overlayCells.has(k)){
    const marker=overlayCells.get(k),[px,py]=localProject(x+.5,y+.5,urbanMarkerHeight(k));
    ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.lineWidth=1.5*zoom;ctx.stroke();
   }else if(!labStaticAssets()&&(!active(state,k,roads)||(t.zone&&(cityStats.utilities.cells.get(k)?.service??0)<1)||(cityStats.wasteReport.cells.get(k)?.stock||0)>=6)){const [px,py]=localProject(x+.5,y+.5,35);ctx.fillStyle='#b76c48';ctx.beginPath();ctx.arc(px,py,3.5*zoom,0,Math.PI*2);ctx.fill();}
  }else if(t.zone){
   tile(x,y,overlayCells.get(k)?.level.color||zoneColors[t.zone]||'#a6b59e','#f4f5df');
   if(zoneStatus(state,k,cityStats,roads)?.code==='road'){const [px,py]=localProject(x+.5,y+.5,1);ctx.fillStyle='#a25739';ctx.fillRect(px-2*zoom,py-2*zoom,4*zoom,4*zoom);}
  }else if(t.terrain==='forest'&&labShow('vegetation')){
   const count=zoom<.7?1:2+(sceneryRandom(k,11)>.78?1:0);
   for(let i=0;i<count;i++){
    const u=[.25,.70,.43][i]+(sceneryRandom(k,12+i)-.5)*.13,v=[.22,.65,.44][i]+(sceneryRandom(k,16+i)-.5)*.13;
    scenicTree(x+u,y+v,k,20+i,14+sceneryRandom(k,24+i)*12,level>=5||sceneryRandom(k,28+i)>.52);
   }
  }
 }
 pickCell=null;
 for(const {x,y,k,road} of raised){
  drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
  const pt=roadPoint(state,k,N),c=project(pt.x,pt.y,roadDeck(state.tiles[k])*9+1),radius=(roadVisualWidth[roadClass(state.tiles[k])]/2+2)*zoom;
  const hit={cell:{x,y},points:[[c[0]-radius,c[1]-radius],[c[0]+radius,c[1]-radius],[c[0]+radius,c[1]+radius],[c[0]-radius,c[1]+radius]]};
  deckFaces.push(hit);pickFaces.push(hit);
 }
 for(const car of frameCars)if(car.nativeConnector||raisedRoad(state.tiles[car.from])||raisedRoad(state.tiles[car.to]))drawCar(car);
 if(focusedLab()&&labSettings.occupancy){ctx.save();ctx.globalAlpha=.45;for(const {x,y,k} of visible){const mask=roadMicroMask(state,k);if(!mask)continue;for(let i=0;i<16;i++)if(mask&(1<<i)){const u=x+(i%4)/4,v=y+Math.floor(i/4)/4,z=heightAt(x,y)+2;polygon([project(u,v,z),project(u+.25,v,z),project(u+.25,v+.25,z),project(u,v+.25,z)],'#5789bd','#f1f4f0');}}ctx.restore();}
 drawNativeParcels();drawNativeBuildings();if(labShow('roads')){drawNativeBridgePiers();for(const pass of ['base','asphalt','markings'])drawNativeConnections(pass,true);}if(labShow('roads'))drawNativeControls();drawNativeTunnelOverlay();drawLaneDiagnostic();drawGraphDiagnostic();drawNativePreview();drawNativeBuildingPreview();drawNativeParcelPreview();drawWorldBrush();
 // Below-ground view is a surface projection: avoids drawing tunnels over
 // unrelated lower screen parcels, and keeps the normal terrain picker.
 if(roadLevel<0&&labShow('roads')){ctx.save();ctx.setLineDash([5*zoom,4*zoom]);
  const seen=new Set();for(let k=0;k<state.tiles.length;k++){const t=state.tiles[k];if(!buriedRoad(t))continue;
   const a=roadPoint(state,k,N),p=project(a.x,a.y,(t.elevation||0)*9+3);
   for(const j of roadNeighbors(state,k,N)){const key=Math.min(k,j)+":"+Math.max(k,j);if(seen.has(key))continue;seen.add(key);
    const b=roadPoint(state,j,N),q=project(b.x,b.y,(state.tiles[j].elevation||0)*9+3);line(p,q,"#7060aa",Math.max(2,5*zoom));}
  }ctx.restore();
 }
 drawFacilitySelection();
 if(moduleBuild){const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);for(const k of option?.cells||[])tile(k%N,Math.floor(k/N),'#8bcaa477','#3a855b');}
 if(brush){
  const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);
  if(isRoadTool(brush.kind))updateRoadHUD(p);
  if(brush.curveStage===2){const a=roadAnchorPoint(brush.from),c=brush.options.curveControl,b=roadAnchorPoint(brush.to);const point=q=>project(q.x,q.y,heightAt(Math.floor(q.x),Math.floor(q.y))+4);ctx.save();ctx.setLineDash([4,4]);line(point(a),point(c),'#eacb80',1.4);line(point(c),point(b),'#eacb80',1.4);ctx.restore();const [sx,sy]=point(c);ctx.fillStyle='#eacb80';ctx.fillRect(sx-4,sy-4,8,8);}
  if(p.elevated){
   const pts=p.profile.map(c=>project(c.x+(c.anchor?(c.anchor[0]+.5)/4:.5),c.y+(c.anchor?(c.anchor[1]+.5)/4:.5),(p.tunnel?heightAt(c.x,c.y):c.deck*9)+3));
   for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],p.error?'#d35e54':p.tunnel?'#8f77db':'#fff',Math.max(3,6*zoom));
   // Mark endpoints and each change of slope; show the actual deck level.
   for(let i=0;i<pts.length;i++){
    const v=p.profile[i],before=p.profile[i-1],after=p.profile[i+1];
    if(i&&after&&v.deck-before.deck===after.deck-v.deck&&!v.skip)continue;
    const [px,py]=pts[i];ctx.save();ctx.font=Math.max(10,11*zoom)+'px system-ui';ctx.textAlign='center';
    const relative=v.deck-(state.tiles[v.k].elevation||0),label=(relative>0?'+':'')+relative;
    const width=ctx.measureText(label).width+10;ctx.fillStyle=p.error?'#91463e':'#26382f';ctx.fillRect(px-width/2,py-19*zoom,width,14*zoom);ctx.fillStyle='#fff';ctx.fillText(label,px,py-8*zoom);ctx.restore();
   }
   if(p.error)for(const c of p.cells)tile(c.x,c.y,'#d35e5433','#b5483c');
  }else{
  if((isRoadTool(brush.kind)||brush.kind==='footpath')&&p.cells.length>1&&!p.fine){
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const path of p.paths||[p.cells]){path.forEach((c,i)=>{const pt=project(c.x+.5,c.y+.5,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...pt);else ctx.moveTo(...pt);});if(p.closed)ctx.closePath();}ctx.strokeStyle=p.error?'#b5483c':'#ffffff';ctx.lineWidth=3*zoom;ctx.stroke();ctx.restore();
  }
  if(p.geometry?.length){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const e of p.geometry){for(let i=0;i<=12;i++){const v=cubicRoadPoint(e.points,i/12),q=project(v.x,v.y,v.z*27+4);if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);}}ctx.strokeStyle=p.error?'#b5483c':'#fff2bd';ctx.lineWidth=2.5*zoom;ctx.stroke();ctx.restore();}
  for(const c of p.crossings||[]){const q=project(c.point.x,c.point.y,c.point.z*27+5);ctx.save();ctx.beginPath();ctx.arc(q[0],q[1],6*zoom,0,Math.PI*2);ctx.fillStyle=c.type==='separated'?'#59a9c7':'#c64e42';ctx.fill();ctx.strokeStyle='#fff2d7';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();}
  for(const c of p.skipped||[])tile(c.x,c.y,'#72807825','#86928260');
  if(p.wallEdit)for(const e of p.edges){const x=e.a%N,y=Math.floor(e.a/N),dx=e.b%N-x,dy=Math.floor(e.b/N)-y,z=Math.max(heightAt(x,y),heightAt(e.b%N,Math.floor(e.b/N)))+3;const [a,b]=sidePoints(x,y,dx,dy,z);line(a,b,p.error||p.remove?'#d45f52':'#e8d49a',4*zoom);}
  for(const c of p.cells){
   if(p.wallEdit||p.fine&&!p.error)continue;
   const color=p.error?'#d35e5477':brush.kind==='district'?'#d9bb7588':brush.kind==='bulldoze'?'#d35e5477':brush.kind==='flatten'?(p.terrainMode==='excavateWater'?'#68b7d299':p.terrainMode==='reclaimLand'?'#c7b38199':'#f0d07b55'):brush.kind==='footpath'?'#d9c9a788':isRoadTool(brush.kind)?roadTypes[brush.kind].color+'a0':zoneColors[brush.kind]+'a0';
   tile(c.x,c.y,color,p.error?'#b5483c':'#fff');
   const target=p.targets?.[id(c.x,c.y)]??p.target;
   if(brush.kind==='flatten'&&!p.error&&Number.isFinite(target)&&heightAt(c.x,c.y)!==target*9){
    const z=target*9;
    polygon([project(c.x,c.y,z),project(c.x+1,c.y,z),project(c.x+1,c.y+1,z),project(c.x,c.y+1,z)],z>heightAt(c.x,c.y)?'#ffe6a24d':'#92c5da66',z>heightAt(c.x,c.y)?'#d99a37':'#629ab0');
    line(project(c.x+.5,c.y+.5,heightAt(c.x,c.y)),project(c.x+.5,c.y+.5,z),'#d99a37',1.5*zoom);
   }
  }
  if(p.fine&&!p.error){
   for(const {k,mask} of p.micro||[]){const x=k%N,y=Math.floor(k/N),z=heightAt(x,y)+2;for(let i=0;i<16;i++)if(mask&(1<<i)){
    const a=x+(i%4)/4,b=y+Math.floor(i/4)/4;polygon([project(a,b,z),project(a+.25,b,z),project(a+.25,b+.25,z),project(a,b+.25,z)],'#e5ce9077','#e5ce90');
   }}
   const anchors=new Map((p.anchors||[]).map(a=>[a.k,a.anchor]));
   ctx.save();ctx.beginPath();p.cells.forEach((c,i)=>{const k=id(c.x,c.y),a=anchors.get(k),pt=a?{x:c.x+(a[0]+.5)/4,y:c.y+(a[1]+.5)/4}:roadPoint(state,k,N),screen=project(pt.x,pt.y,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...screen);else ctx.moveTo(...screen);});ctx.strokeStyle='#fff';ctx.lineWidth=2*zoom;ctx.stroke();ctx.restore();
  }
 }
 }
 if(isRoadTool(tool)&&!roadParallel&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&hover&&inside(hover)){
  const x=hover.x,y=hover.y,z=heightAt(x,y)+3;
  for(let i=1;i<4;i++){line(project(x+i/4,y,z),project(x+i/4,y+1,z),'#f8faf399',.7);line(project(x,y+i/4,z),project(x+1,y+i/4,z),'#f8faf399',.7);}
  if(validRoadAnchor([hover.subX,hover.subY])){const p=project(x+(hover.subX+.5)/4,y+(hover.subY+.5)/4,z);ctx.beginPath();ctx.arc(...p,3.5,0,2*Math.PI);ctx.fillStyle='#fff2ad';ctx.fill();ctx.strokeStyle='#495b50';ctx.stroke();}
 }
 if(isRoadTool(tool)&&roadGuides&&(brush||hover)&&!roadConvert){
  const a=brush?.from||hover;
  if(inside(a)){
   const t=state.tiles[id(a.x,a.y)],p=t.kind==='road'?roadPoint(state,id(a.x,a.y),N):{x:a.x+(Number.isFinite(a.subX)?(a.subX+.5)/4:.5),y:a.y+(Number.isFinite(a.subY)?(a.subY+.5)/4:.5)};
   if(brush||t.kind==='road'){
    const z=heightAt(a.x,a.y)+3;
    ctx.save();ctx.setLineDash([5,5]);
    const spacing=roadGuideSpacing(guideDensity,roadHalfWidth[tool]||.27);
    for(const offset of brush?[0]:[-spacing,0,spacing]){
     const x=p.x+offset,y=p.y+offset;
     if(y>=0&&y<=N)line(project(Math.max(0,p.x-8),y,z),project(Math.min(N,p.x+8),y,z),'#ffffffb0',1);
     if(x>=0&&x<=N)line(project(x,Math.max(0,p.y-8),z),project(x,Math.min(N,p.y+8),z),'#ffffffb0',1);
    }
    ctx.restore();
    if(!brush){const [sx,sy]=project(p.x,p.y,z);ctx.save();ctx.font='11px system-ui';ctx.fillStyle='#26382f';ctx.fillRect(sx+8,sy-20,92,16);ctx.fillStyle='#fff';ctx.fillText('Guide '+spacing+' parcels',sx+12,sy-8);ctx.restore();}
   }
  }
 }
 for(const p of [selected,hover])if(p&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N){
  const k=id(p.x,p.y),lots=urbanLots(state,k);
  for(const j of lots.length?lots:[k])tile(j%N,Math.floor(j/N),p===hover?'#ffffff22':'#ffeb7833',p===hover?'#fff':'#e3a94d');
 }
 if(tool==='inspect'&&selected){const [px,py]=project(selected.x+.5,selected.y+.5,heightAt(selected.x,selected.y)+(state.tiles[id(selected.x,selected.y)].kind&&state.tiles[id(selected.x,selected.y)].kind!=='road'?42:5));ctx.beginPath();ctx.moveTo(px-5,py-8);ctx.lineTo(px+5,py-8);ctx.lineTo(px,py);ctx.closePath();ctx.fillStyle='#e3a94d';ctx.fill();}
}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);render();if(labSession)updateSpatialInfo();}
function updateMarket(){
 const balance=marketCache||marketBalance(state,cityStatsCache,operationsCache.totals);
 const c=balance.counts;const ledger=inventoryReport(state);const reserved=Object.values(ledger.reserve).reduce((n,v)=>n+v,0);const isolated=Object.values(ledger.stranded).reduce((n,v)=>n+v,0);$('inventory-summary').textContent=ledger.cells.size+' local inventories · '+reserved+' units in municipal reserve · '+isolated+' isolated units';
 $('market-summary').textContent=c.shortage+' shortages · '+c.blocked+' blocked · '+(c.full+c.surplus)+' surplus/full';
 $('market-revenue').textContent='Projected local sales $'+balance.projectedRevenue+' / day · Retail '+balance.retailUsed+'/'+balance.retailCapacity+' · Components already used today '+balance.constructionUsed;
 const trade=balance.householdTrade;
 $('household-market').textContent=trade?'Household forecast: $'+trade.spending+' · Food '+trade.products.food.sold+'/'+trade.products.food.need+' · Furniture '+trade.products.furniture.sold+'/'+trade.products.furniture.need:'Household forecast: no initialized households';
 $('household-market-limits').textContent=trade?'Unmet orders: '+['budget','access','capacity','stock'].map(key=>key+' '+(trade.products.food[key]+trade.products.furniture[key])).join(' · '):'';
 $('household-market-classes').replaceChildren(...Object.entries(trade?.classes||{}).map(([tier,row])=>{
  const tr=document.createElement('tr');
  for(const val of [tier,row.households,row.foodBought+'/'+row.foodNeed,row.furnitureBought+'/'+row.furnitureNeed,'$'+row.spending]){const td=document.createElement('td');td.textContent=val;tr.append(td);}return tr;
 }));
 const industry=industryCache||industryDiagnostics(state,cityStatsCache,operationsCache,balance);
 $('chain-rows').replaceChildren(...industry.chains.map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  const input=r.inputs.map(i=>i.perBatch+' '+i.name+(i.limited?' (short)':'')).join(' + ');
  const output=r.outputs.map(o=>o.perBatch+' '+o.name+(o.limited?' (storage)':'')).join(' + ');
  for(const value of [r.name,input,output,String(r.sites),r.batches+' / '+r.requested+' / '+r.nominal,r.status]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
 $('market-rows').replaceChildren(...Object.values(balance.rows).map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  for(const value of [r.name,r.stock+' / '+r.capacity+(r.stranded?' ('+r.stranded+' isolated)':''),String(r.supply),String(r.demand),String(r.used),String(r.projected),r.status,r.advice]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
}
$('market-open').onclick=()=>{updateMarket();$('market-panel').showModal();};
$('market-close').onclick=()=>$('market-panel').close();
function updateTaxPanel(){
 const rates=taxRates(state),last=state.lastBudget,forecast=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity);
 for(const zone of Object.keys(rates)){
  $('tax-'+zone).value=rates[zone];$('tax-value-'+zone).textContent=rates[zone]+'%';
  $('tax-collected-'+zone).textContent=last?.bySector?'$'+last.bySector[zone]:'—';
 }
 $('tax-forecast').textContent='Estimated daily taxes: $'+forecast.taxes+' · Upkeep $'+forecast.upkeep;
 $('tax-last').textContent=last?.bySector?'Last day: taxes $'+last.taxes+' · Upkeep $'+last.upkeep+' · Net '+(last.net>=0?'+$':'−$')+Math.abs(last.net)+' · Private sales $'+last.privateSales:'No completed fiscal day';
}
$('tax-open').onclick=()=>{updateTaxPanel();$('tax-panel').showModal();};
$('tax-close').onclick=()=>$('tax-panel').close();
const budgetLabels={residential:'Residential',commercial:'Commercial',industrial:'Industrial',power:'Electricity',water:'Water',waste:'Waste',fire:'Fire protection',health:'Healthcare',security:'Police',parks:'Parks',logistics:'Logistics',other:'Other',roads:'Roads',zoning:'Zoning',earthworks:'Earthworks'};
function budgetTab(show){
 $('budget-view').hidden=!show;$('tax-view').hidden=show;
 $('budget-tab').setAttribute('aria-pressed',String(show));$('tax-tab').setAttribute('aria-pressed',String(!show));
 if(show)updateBudgetPanel();
}
$('tax-tab').onclick=()=>budgetTab(false);$('budget-tab').onclick=()=>budgetTab(true);
function updateBudgetPanel(){
 const b=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity),money=n=>'$'+Math.round(n).toLocaleString(),signed=n=>(n<0?'−':'+')+money(Math.abs(n));
 $('budget-balance').textContent=money(state.money);$('budget-operating').textContent=signed(b.net);
 $('budget-next').textContent=money(b.closing);$('budget-week').textContent=money(b.sevenDay);
 $('budget-runway').textContent=b.runway===null?'Operating surplus or balanced budget':b.runway+' full days of funds at current deficit';
 $('budget-capital').textContent=money(b.capitalTotal);
 const row=values=>{const tr=document.createElement('tr');for(const v of values){const td=document.createElement('td');td.textContent=v;tr.append(td);}return tr;};
 $('budget-revenue-rows').replaceChildren(...Object.entries(b.revenue).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.taxes)]));
 $('budget-expense-rows').replaceChildren(...Object.entries(b.expenses).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.upkeep)]));
 $('budget-capital-rows').replaceChildren(...Object.entries(b.capital).filter(([,v])=>v>0).map(([k,v])=>row([budgetLabels[k],money(v)])));
 const history=(state.budgetHistory||[]).slice(-14).reverse();
 $('budget-history-rows').replaceChildren(...history.map(h=>row([h.day,money(h.opening),money(h.taxes),money(h.upkeep),money(h.capitalTotal),signed(h.cashChange),money(h.closing)])));
 $('budget-history-empty').hidden=history.length>0;
}
for(const zone of ['residential','commercial','industrial'])$('tax-'+zone).oninput=e=>{if(setTaxRate(state,zone,Number(e.target.value)))refresh();};
function marketTab(chains){
 $('market-balance-view').hidden=chains;$('market-chains-view').hidden=!chains;
 $('market-tab-balance').setAttribute('aria-pressed',String(!chains));$('market-tab-chains').setAttribute('aria-pressed',String(chains));
}
$('market-tab-balance').onclick=()=>marketTab(false);
$('market-tab-chains').onclick=()=>marketTab(true);
function refresh(){updateGraphDiagnostic();if(focusedLab()){if(sandboxMode)state.money=1e12;paused=true;overlay='none';overlayCells=new Map();roadCache=new Set();facilityView={cells:new Map(),groups:new Map()};$('inspector').hidden=true;render();return;}if(state.inventoryVersion!==1)initializeInventories(state);const a=stats(state),people=citizenSummary(state);cityStatsCache=a;roadCache=reachable(state);facilityView=facilityLayout(state);trafficPool=commuterPool(state);operationsCache=operationReport(state,a,trafficPool.productivity,roadCache);marketCache=marketBalance(state,a,operationsCache.totals);industryCache=industryDiagnostics(state,a,operationsCache,marketCache);if($('market-panel').open)updateMarket();if($('tax-panel').open){updateTaxPanel();if(!$('budget-view').hidden)updateBudgetPanel();}updateClock();$('employment-summary').textContent=people.employed+' / '+people.workers+' workers employed · '+people.averageCommute+' tiles average commute';const e=citizenEconomySummary(state);$('citizen-economy-summary').textContent='Residents: '+e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';$('citizen-finance-summary').textContent='Avg. income $'+e.averageIncome+'/day · Savings $'+e.averageSavings+' · '+e.financialStress+' in financial stress';const hh=householdSummary(state);$('household-summary').textContent=hh.households+' households · Rent $'+hh.rent+' / $'+hh.rentDue+' · '+hh.burdened+' behind on rent';const labor=laborMarket(state,roadCache);$('labor-summary').textContent='Jobs filled: '+Object.entries(labor.totals).map(([role,r])=>role+' '+r.filled+'/'+r.positions).join(' · ');$('qualification-summary').textContent='Qualified workers: '+Object.entries(labor.qualifications).map(([role,n])=>role+' '+n).join(' · ');const migration=migrationReport(state,a,roadCache),ledger=state.migration||{};$('migration-summary').textContent='Migration: +'+(ledger.arrivals||0)+' / −'+(ledger.departures||0)+' residents · '+(ledger.moves||0)+' household moves';$('migration-pressure').textContent=migration.reason+' · '+migration.starterBeds+' affordable beds · '+migration.openJobs+' open jobs';$('world-seed').textContent=state.seed+' · '+N+' × '+N+' tiles';$('utility-summary').textContent='Power delivered '+a.utilities.power.supplied+'/'+a.powerNeed+' · Water delivered '+a.utilities.water.supplied+'/'+a.waterNeed+' · Waste collection '+a.wasteReport.collected+'/'+a.wasteReport.need;$('lifecycle-summary').textContent='Buildings: '+a.deteriorating+' deteriorating · '+a.abandoned+' abandoned';$('environment-summary').textContent='Environment: '+a.pollution.polluted+' severe tiles · Wellbeing '+a.happiness+'% · Land '+a.neighborhood.averageLandValue+'/100';$('safety-summary').textContent='Fire '+a.emergency.fire.covered+'/'+a.emergency.fire.need+' · Health '+a.emergency.health.covered+'/'+a.emergency.health.need+' · Police '+a.emergency.security.covered+'/'+a.emergency.security.need;$('resource-summary').textContent='Coal '+(state.coal||0)+'/'+a.rawStorage.coal+' · Iron '+(state.iron||0)+'/'+a.rawStorage.iron+' · Oil '+(state.oil||0)+'/'+a.rawStorage.oil+' · Crops '+(state.crops||0)+'/'+a.rawStorage.crops+' · Timber '+(state.timber||0)+'/'+a.rawStorage.timber;$('product-summary').textContent='Products: '+Object.entries(a.productStorage).map(([key,cap])=>key+' '+(state[key]||0)+'/'+cap).join(' · ');$('production-summary').textContent='Production last day: '+(state.lastIndustry?.recipes?Object.entries(state.lastIndustry.recipes).filter(([,r])=>r.batches>0).map(([key,r])=>key+' '+Object.values(r.produced).reduce((n,v)=>n+v,0)).join(' · ')||'No production':state.lastIndustry?state.lastIndustry.produced+' materials':'No completed day');const consumption=state.lastIndustry?.consumption;$('consumption-summary').textContent=consumption?'Local consumption: '+['food','furniture','tools','machinery','fuel'].map(key=>key+' '+consumption.products[key].sold+'/'+consumption.products[key].need).join(' · ')+' · Construction components '+consumption.construction:'Local consumption: no completed day';$('household-consumption-summary').textContent=consumption?.householdTrade?'Household purchases $'+consumption.householdTrade.spending+' · Food '+consumption.householdTrade.products.food.sold+'/'+consumption.householdTrade.products.food.need:'Household purchases: no completed day';$('budget-summary').textContent='Upkeep $'+a.upkeep+'/day'+(state.lastBudget?' · Taxes $'+state.lastBudget.taxes+' · Last day '+(state.lastBudget.net>=0?'+$':'−$')+Math.abs(state.lastBudget.net):'');const detail=demandByTier(state,a,roadCache),d=detail.totals,g=growthSummary(state,a,roadCache);for(const [zone,rows] of Object.entries(detail.segments))for(const r of rows){const bar=$('demand-'+zone+'-'+r.tier),label=$('pressure-'+zone+'-'+r.tier);bar.style.width=r.pressure+'%';label.textContent=r.pressure;bar.parentElement.setAttribute('aria-label',zone+' tier '+r.tier+' demand '+r.pressure+' of 100');bar.parentElement.title='Target '+r.wanted+' · Capacity '+r.supply;}for(const [k,v] of Object.entries(d)){const bar=$('demand-'+k);bar.style.width=v+'%';bar.parentElement.setAttribute('aria-label',k+' demand '+v+'%');$('growth-'+k).textContent=g.zones[k].built+'/'+g.zones[k].total;}const notes=[];if(g.blocked.ready)notes.push(g.blocked.ready+' ready to develop');if(g.blocked.road)notes.push(g.blocked.road+' need road access');if(g.blocked.services)notes.push(g.blocked.services+' need more utilities');if(g.blocked.demand)notes.push(g.blocked.demand+' waiting for demand');if(g.blocked.population)notes.push(g.blocked.population+' waiting for residents');if(a.service<1&&a.buildings)notes.push('Utility shortage: check distance and supply capacity');if(a.pollution.polluted)notes.push(a.pollution.polluted+' heavily polluted tiles');if(a.wasteReport.backlog)notes.push(a.wasteReport.backlog+' garbage awaiting collection');if(consumption){for(const key of ['food','furniture','tools','machinery','fuel'])if(consumption.products[key].unmet>0)notes.push(key+' local demand unmet');}if(state.stone>=a.stoneStorage)notes.push('Stone storage full');for(const key of ['coal','iron','oil','crops','timber'])if(state[key]>=a.rawStorage[key])notes.push(key+' storage full');if(state.materials>=a.goodsStorage)notes.push('Goods storage full');for(const [key,cap] of Object.entries(a.productStorage))if(state[key]>=cap)notes.push(key+' storage full');$('growth-notes').textContent=(paused?'Simulation paused. ':'')+(notes.join(' · ')||'Paint zones along connected roads.');$('metrics').replaceChildren(...[['Funds','$'+Math.round(state.money).toLocaleString()],['People',state.pop],['Jobs',a.jobs],['Power',a.power+'/'+a.powerNeed],['Water',a.water+'/'+a.waterNeed],['Waste',a.wasteReport.backlog+' stored'],['Stone',state.stone+'/'+a.stoneStorage],['Goods',state.materials+'/'+a.goodsStorage],['Day',state.day]].map(([k,v])=>{const el=document.createElement('div');el.className='metric';const small=document.createElement('small'),b=document.createElement('b');small.textContent=k;b.textContent=v;el.append(small,b);return el;}));updateInspector(a);render();}
function updateClock(){
 const minute=state.minute??360,r=routineSummary(trafficPool,minute),traffic=trafficStatus(trafficPool,minute);trafficCache=traffic;updateOverlay();
 $('city-clock').textContent=clockLabel(minute);
 $('traffic-summary').textContent=r.roadTrips+' driving · '+r.walking+' walking · '+r.working+' working · '+r.shopping+' shopping';$('congestion-summary').textContent=traffic.congested+' congested tiles · '+Math.round(traffic.averageDelay)+' min avg. work delay · '+Math.round(traffic.productivity*100)+'% expected work efficiency';
}
function updateOverlay(){
 overlayCells=sampleOverlay(overlay,{state,traffic:trafficCache,pool:trafficPool,minute:state.minute??360,mode:overlayMode,utilities:cityStatsCache.utilities,waste:cityStatsCache.wasteReport,pollution:cityStatsCache.pollution,emergency:cityStatsCache.emergency,neighborhood:cityStatsCache.neighborhood,industry:industryCache,catalog,demandForLot:(zone,type)=>utilityDemand(zones[zone]?.building,type)});
 const legend=$('overlay-legend'),layer=overlayRegistry[overlay];legend.hidden=!layer;
 if(!layer)return;
 $('overlay-title').textContent=layer.name.toUpperCase();
 if(overlay==='traffic'){
  $('overlay-caption').textContent=overlayMode==='forecast'?'Expected vehicles per 15-minute interval':'Vehicles currently on each road tile';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.ratio>1).length+' / '+overlayCells.size+' roads above capacity';
 }else if(overlay==='residentWealth'){
  $('overlay-caption').textContent='Dominant resident income class, based on recent income and savings. Mixed ties are shown separately. Empty buildings are omitted.';
  const e=citizenEconomySummary(state);$('overlay-count').textContent=e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';
 }else if(overlay==='buildingCondition'){
  $('overlay-caption').textContent='Daily building condition and abandonment. Improve services and demand to reopen closed properties.';
  $('overlay-count').textContent=cityStatsCache.abandoned+' abandoned · '+cityStatsCache.deteriorating+' deteriorating';
 }else if(overlay==='urbanDensity'||overlay==='urbanQuality'){
  $('overlay-caption').textContent=overlay==='urbanDensity'?'Building density is independent of quality. Roads limit maximum density.':'Residential/commercial quality and industrial technology are independent of density.';
  $('overlay-count').textContent=overlayCells.size+' zoned building sites';
 }else if(overlay==='industryStatus'){
  $('overlay-caption').textContent='Production sites: road access, workforce, utilities, input and storage constraints. Forecasts use pooled city stocks.';
  const c=industryCache?.counts;$('overlay-count').textContent=c?c.ready+' ready · '+(c.offline+c.constrained+c.inputs+c.storage)+' limited sites':'No production sites';
 }else if(overlay.startsWith('resource')){
  $('overlay-caption').textContent=['resourceCrops','resourceTimber'].includes(overlay)?'Natural productivity of each parcel. Farming and forestry require suitable land; productivity does not deplete.':'Underground resource richness. Extraction requires a suitable site; surface terrain stays unchanged.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=25).length+' suitable land tiles · 25% minimum richness';
 }else if(overlay==='wellbeing'||overlay==='landValue'){
  const n=cityStatsCache.neighborhood;
  $('overlay-caption').textContent=overlay==='wellbeing'?'Local quality of life, based on services, environment, amenities and access.':'Relative desirability of developed and zoned lots (not a sale price).';
  $('overlay-count').textContent=overlay==='wellbeing'?'Resident-weighted wellbeing '+n.wellbeing+'/100':'Mean lot value '+n.averageLandValue+'/100';
 }else if(['fire','health','security'].includes(overlay)){
  const e=cityStatsCache.emergency[overlay];
  $('overlay-caption').textContent='Estimated service coverage and available response capacity; not live incidents.';
  $('overlay-count').textContent=e.covered+' / '+e.need+' demand covered · '+e.remaining+' spare';
 }else if(overlay==='air'||overlay==='soil'){
  const p=cityStatsCache.pollution;
  $('overlay-caption').textContent=overlay==='air'?'Current local emissions, reduced by distance and greenery.':'Persistent soil contamination; recovers gradually after emissions stop.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=50).length+' severely polluted tiles · Mean land index '+(overlay==='air'?p.meanAir:p.meanSoil)+'/100';
 }else if(overlay==='waste'){
  const report=cityStatsCache.wasteReport;
  $('overlay-caption').textContent='Building markers show projected garbage after the next daily collection.';
  $('overlay-count').textContent=report.collected+' / '+report.need+' collected · '+report.backlog+' stored';
 }else{
  const u=cityStatsCache.utilities[overlay]; // summary uses actual network allocation
  $('overlay-caption').textContent='Building markers show actual supply; roads and lots show coverage and spare capacity.';
  $('overlay-count').textContent=u.supplied+' / '+u.need+' units delivered · '+u.remaining+' spare';
 }
}
function setOverlay(key){
 overlay=overlayRegistry[key]?key:'none';$('overlay-select').value=overlay;
 $('overlay-mode').hidden=overlay!=='traffic';
 if(overlay!=='none'){
  const layer=overlayRegistry[overlay];
  $('overlay-swatches').replaceChildren(...layer.legend.map(l=>{const el=document.createElement('span'),swatch=document.createElement('i');swatch.style.background=l.color;el.append(swatch,document.createTextNode(l.label));return el;}));
 }
 updateOverlay();render();
}
$('overlay-select').onchange=e=>setOverlay(e.target.value);
$('overlay-mode').onchange=e=>{overlayMode=e.target.value;updateOverlay();render();};
function updateInspector(a=stats(state)){
 const panel=$('inspector'),data=tool==='inspect'&&selected?inspectTile(state,selected.x,selected.y,a,roadCache,operationsCache,industryCache):null;
 panel.hidden=tool!=='inspect'||!inspectOpen;
 if(panel.hidden){updateModulePanel(null);$('facility-parent').hidden=true;return;}
 if(!data){updateModulePanel(null);$('facility-parent').hidden=true;$('inspect-title').textContent='Select a building';$('inspect-status').textContent='Click any building, road, zone or terrain on the map.';$('inspect-rows').replaceChildren();return;}
 const clicked=id(selected.x,selected.y),selectedKey=urbanRoot(state,clicked)??clicked,owner=moduleOwner(state,selectedKey),complex=facilityView.cells.get(selectedKey);
 $('facility-parent').hidden=owner===null;
 if(complex)data.rows.push(['Complex footprint',facilityView.groups.get(complex.root).members.length+' tiles']);
 updateModulePanel(selectedKey);
 $('inspect-title').textContent=data.title;
 $('inspect-status').textContent=data.status;
 if(state.tiles[id(selected.x,selected.y)].kind==='road'){const k=id(selected.x,selected.y),live=trafficCell(state,k,trafficCache,trafficPool,state.minute),forecast=trafficCell(state,k,trafficCache,trafficPool,state.minute,'forecast');data.rows.push(['Current vehicles',String(live.count)],['Road capacity',String(live.capacity)],['Traffic',live.level.label],['Current load',Math.round(live.ratio*100)+'%'],['Forecast load',Math.round(forecast.ratio*100)+'%']);const c=trafficPool.forecast.controls.get(k);if(c)data.rows.push(['Intersection control',c.kind==='roundabout'?'Roundabout · counterclockwise':c.kind==='signal'?'Automatic traffic lights':'Yield / priority'],...(c.kind==='signal'?[['Signal phase',['East / west','North / south'][signalPhase(c,state.minute)]||'All red']]:[]));}
 $('inspect-rows').replaceChildren(...data.rows.flatMap(([key,value])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;return [dt,dd];}));
}
function updateModulePanel(parent){
 const options=parent===null?[]:moduleOptions(state,parent),panel=$('module-panel');
 panel.hidden=!options.length;
 const signature=JSON.stringify([parent,options,moduleBuild]);
 if(signature===moduleSignature)return;moduleSignature=signature;
 $('module-options').replaceChildren(...options.map(o=>{
  const b=document.createElement('button'),name=document.createElement('strong'),details=document.createElement('small');
  b.type='button';b.dataset.module=o.kind;b.disabled=!o.cells.length;
  b.setAttribute('aria-pressed',String(moduleBuild?.kind===o.kind&&moduleBuild?.parent===parent));
  name.textContent=o.name+' · $'+o.cost;
  details.textContent=[o.waste?'+'+o.waste+' waste capacity':'',o.power?'+'+o.power+' power capacity':'',o.water?'+'+o.water+' water capacity':'',o.processing?'+'+o.processing+' '+(o.recipe==='materials'?'stone/day':'batches/day'):'',o.stoneStorage?'+'+o.stoneStorage+' stone storage':'',o.goodsStorage?'+'+o.goodsStorage+' goods storage':'',o.dispatch?'+'+o.dispatch+' dispatch/day':'',o.fire?'+'+o.fire+' fire capacity':'',o.health?'+'+o.health+' health capacity':'',o.security?'+'+o.security+' police capacity':'',o.extraction?'+'+o.extraction+' max extraction/day':'',...Object.entries(o.rawStorage||{}).map(([key,cap])=>'+'+cap+' '+key+' storage'),...Object.entries(o.productStorage||{}).filter(([,cap])=>cap>0).map(([key,cap])=>'+'+cap+' '+key+' storage'),'+'+o.jobs+' jobs','$'+o.upkeep+'/day',o.powerUse+' power / '+o.waterUse+' water',o.cells.length+' available tiles'].filter(Boolean).join(' · ');
  b.append(name,details);b.onclick=()=>{moduleBuild={parent,kind:o.kind};say('Choose a highlighted expansion tile · Esc to cancel');updateModulePanel(parent);render();};return b;
 }));
 $('module-cancel').hidden=!moduleBuild;
}
$('facility-parent').onclick=()=>{if(!selected)return;const owner=moduleOwner(state,id(selected.x,selected.y));if(owner===null)return;selected={x:owner%N,y:Math.floor(owner/N)};moduleBuild=null;refresh();};
$('module-cancel').onclick=()=>{moduleBuild=null;say('Expansion cancelled');refresh();};
$('close-inspector').onclick=()=>{moduleBuild=null;inspectOpen=false;selected=null;refresh();};
function say(t){$('notice').textContent=t;}
const toolGroups={"roads":legacyRoadEditing?["citystreet","avenue","highway","footpath"]:["footpath"],"zones":["residential","commercial","industrial","district"],"services":["power","water","recycle","park","firestation","clinic","police"],"resources":["mine","coalmine","ironmine","oilwell","farm","forestry","depot"],"industry":["steelmill","refinery","sawmill","foodplant","cementplant","toolworks","machineworks","furnitureworks","precastworks"],"terrain":legacyRoadEditing?["flatten","bulldoze"]:["bulldoze"]};
let selectedGroup='roads';
function showToolGroup(group){selectedGroup=group;if(!legacyRoadEditing&&!labSession){$('world-brush-tools').hidden=group!=='terrain';if(group!=='terrain')setWorldBrush(false);}for(const el of document.querySelectorAll('[data-group]'))el.setAttribute('aria-pressed',String(el.dataset.group===group));for(const el of document.querySelectorAll('[data-tool]'))el.hidden=el.dataset.tool!=='inspect'&&!toolGroups[group]?.includes(el.dataset.tool);}
for(const el of document.querySelectorAll('[data-group]'))el.onclick=()=>{const group=el.dataset.group;showToolGroup(group);if(tool!=='inspect'&&!toolGroups[group].includes(tool))document.querySelector('[data-tool='+toolGroups[group][0]+']')?.click();};
$('city-details-toggle').onclick=()=>{const panel=$('city-details');panel.hidden=!panel.hidden;$('city-details-toggle').setAttribute('aria-expanded',String(!panel.hidden));};
$('city-details-close').onclick=()=>{$('city-details').hidden=true;$('city-details-toggle').setAttribute('aria-expanded','false');};
for(const [k,label] of Object.entries(labels)){if(!legacyRoadEditing&&(isRoadTool(k)||k==="flatten"))continue;const b=document.createElement('button');b.type='button';b.textContent=label;const small=document.createElement('small');small.textContent=k==='flatten'?'$'+EARTHWORK_COST+'/level':isRoadTool(k)?'$'+roadTypes[k].cost+'/tile':zones[k]?'$'+zones[k].cost+'/tile':catalog[k]?'$'+catalog[k].cost:'—';b.append(small);b.dataset.tool=k;b.classList.toggle('selected',k===tool);b.setAttribute('aria-pressed',String(k===tool));if(k==='inspect')b.setAttribute('aria-controls','inspector');b.onclick=()=>{setGraphSplitMode(false);tool=k;if((closedRoadMode()||freeCurveMode())&&(!isRoadTool(k)||k==='highway'&&roadMode==='roundabout')){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}refreshRoadProfiles();if(k==='district')refreshDistrictControls();document.querySelectorAll('[data-tool]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});brush=null;moduleBuild=null;inspectOpen=k==='inspect';if(k!=='inspect')selected=null;canvas.style.cursor=k==='inspect'?'pointer':'crosshair';if(catalog[k]?.resource){const r=catalog[k].resource;setOverlay('resource'+r[0].toUpperCase()+r.slice(1));}say(k==='inspect'?'Click a building, zone or terrain to inspect':k==='flatten'?'Drag from a reference elevation to level an area. Water and occupied tiles are protected.':zones[k]||isRoadTool(k)?'Click and drag to build or upgrade':catalog[k]?.parent?'Place beside a recycling center':label+' selected');refresh();};$('tools').append(b);}
if(!legacyRoadEditing)$('city-world-brush-slot').append($('world-brush-tools'));
showToolGroup(selectedGroup);
function refreshRoadProfiles(){
 const select=$('road-profile'),presets=Object.entries(roadProfilePresets).filter(([,p])=>p.family===tool);
 select.replaceChildren(new Option('Standard / unchanged','default'),...presets.map(([key,p])=>new Option(p.name,key)));
 if(!presets.some(([key])=>key===selectedRoadProfile))selectedRoadProfile='default';
 select.value=selectedRoadProfile;select.disabled=!presets.length;
}
refreshRoadProfiles();
$('road-profile').onchange=e=>{selectedRoadProfile=e.target.value;brush=null;say('Road profile · '+e.target.selectedOptions[0].textContent);render();};
$('terrain-mode').onchange=e=>{terrainMode=e.target.value;brush=null;say(wallMode()?'Drag an area to edit slope and shoreline edges':terrainMode==='level'?'Drag from a reference height':terrainMode==='excavateWater'?'Excavate unzoned land into water · drag to preview':terrainMode==='reclaimLand'?'Fill water with land · strength sets final height':'Drag the brush over land; release to apply');render();};
$('terrain-radius').onchange=e=>{terrainRadius=Number(e.target.value);brush=null;render();};
$('terrain-strength').onchange=e=>{terrainStrength=Number(e.target.value);brush=null;render();};
$('remove-filter').onchange=e=>{removalFilter=e.target.value;brush=null;say('Drag to preview removal');render();};
$('zone-density').onchange=e=>{zoneDensity=Number(e.target.value);if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('zone-layout').onchange=e=>{zoneFrontage=e.target.value==='frontage';if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('road-level').onchange=e=>setRoadLevel(Number(e.target.value));
$('road-snap').onchange=e=>{roadSnap=e.target.value;brush=null;say(roadSnap==='fine'?'Fine construction · 4 × 4 microgrid · drag from any highlighted point':'Parcel-center construction');render();};
function refreshDistrictControls(){
 const list=state.districts||[];if(!list.some(d=>d.id===selectedDistrict))selectedDistrict=list[0]?.id??null;
 const d=list.find(d=>d.id===selectedDistrict),select=$('district-select');
 select.replaceChildren(...(list.length?list.map(d=>{const o=document.createElement('option');o.value=String(d.id);o.textContent=d.name;return o;}):[new Option('No districts','')]));
 select.value=d?String(d.id):'';$('district-name').value=d?.name||'';$('district-density').value=String(d?.density||3);$('district-preserve').checked=!!d?.preserve;
 for(const key of ['district-name','district-density','district-preserve','district-delete'])$(key).disabled=!d;
}
$('district-new').onclick=()=>{selectedDistrict=districtCreate(state).id;districtErase=false;$('district-erase').checked=false;refreshDistrictControls();refresh();};
$('district-select').onchange=e=>{selectedDistrict=Number(e.target.value)||null;brush=null;refreshDistrictControls();render();};
$('district-name').onchange=e=>{districtUpdate(state,selectedDistrict,{name:e.target.value});refreshDistrictControls();refresh();};
$('district-density').onchange=e=>{districtUpdate(state,selectedDistrict,{density:Number(e.target.value)});refresh();};
$('district-preserve').onchange=e=>{districtUpdate(state,selectedDistrict,{preserve:e.target.checked});refresh();};
$('district-erase').onchange=e=>{districtErase=e.target.checked;brush=null;render();};
$('district-delete').onclick=()=>{if(selectedDistrict!==null&&confirm('Delete district boundaries and policies? Buildings will remain.')){districtDelete(state,selectedDistrict);refreshDistrictControls();refresh();}};
$('road-action').onchange=e=>{roadConvert=e.target.value==='convert';roadBridge=e.target.value==='bridge';roadParallel=e.target.value==='parallel';brush=null;if((closedRoadMode()||freeCurveMode())&&(roadConvert||roadBridge||roadParallel)){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}if(roadBridge){setRoadLevel(Math.max(1,roadLevel));say('Bridge · drag between two ground endpoints · both ramps included');}else{setRoadLevel(0);say(roadParallel?'Parallel pair · drag along one cardinal axis':roadConvert?'Choose road type and drag between existing road endpoints':'Build new road');}render();};
$('road-mode').onchange=e=>{roadMode=e.target.value;if(brush&&(isRoadTool(brush.kind)||brush.kind==='footpath'))brush=null;document.querySelectorAll('[data-road-shape]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.roadShape===roadMode)));say(roadMode==='freecurve'?'Free curve · click start, control and end':roadMode==='roundabout'?'Roundabout · drag from the island center for a small or large circle':roadMode==='rectangle'?'Block · drag between opposite corners': 'Road layout: '+e.target.selectedOptions[0].textContent+' · drag between endpoints');render();};
document.querySelectorAll('[data-road-shape]').forEach(b=>b.onclick=()=>{$('road-mode').value=b.dataset.roadShape;$('road-mode').dispatchEvent(new Event('change'));});
$('road-guides').onchange=e=>{roadGuides=e.target.checked;render();};
$('road-guide-density').onchange=e=>{guideDensity=Number(e.target.value);render();};
$('road-angle-snap').onchange=e=>{roadAngleSnap=e.target.checked;render();};
$('road-node-snap').onchange=e=>{roadNodeSnap=e.target.checked;render();};
$('road-chain').onchange=e=>{roadChain=e.target.checked;brush=null;render();};
 $('road-parallel-gap').onchange=e=>{parallelGap=Number(e.target.value);brush=null;render();};
 $('road-parallel-side').onchange=e=>{parallelSide=e.target.value;brush=null;render();};
 $('road-parallel-direction').onchange=e=>{parallelReverse=e.target.value==='opposite';brush=null;render();};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const inside=p=>p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2&&graphConnectMode){graphStart=null;graphPreview=null;graphEnd=null;say('Road cancelled');render();return;}
 if(e.button===2&&brush?.chain){const curve=!!brush.curveStage;brush=null;say(curve?'Curve cancelled':'Continuous road ended');refresh();return;}
 if(e.button===2||e.button===1||e.shiftKey&&!isRoadTool(tool)){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 if(spatialActive()){say('Spatial study is a read-only geometry experiment. Use the grid selector.');return;}
 if(activeWorldSurface()&&worldBrushActive){commitWorldBrush(e);return;}
 if(focusedLab()&&nativeParcelMode){handleNativeParcel(e);return;}
 if(focusedLab()&&nativeBuildingMode){handleNativeBuilding(e);return;}
 if(graphSplitMode){splitGraphAtPointer(e);return;}
 if(graphConnectMode){connectGraphAtPointer(e);return;}
 if(graphRemoveMode){removeGraphAtPointer(e);return;}
 if(focusedLab()){say('Choose Free road, Free curve or Remove link. Right drag to pan.');return;}
 if(freeCurveEnabled()){
  const p=pointerCell(e,!brush?.curveStage);if(!inside(p))return;
  if(!brush?.curveStage){
   if(separatedRoad(state.tiles[id(p.x,p.y)])){say('Choose a ground endpoint');return;}
   brush={from:p,to:p,kind:tool,mode:'diagonal',level:0,options:{roadProfile:selectedRoadProfile},chain:true,curveStage:1};say('Click a control point to set the bend');render();return;
  }
  if(brush.curveStage===1){
   const control={x:p.x+(p.subX+.5)/4,y:p.y+(p.subY+.5)/4};
   brush={...brush,mode:'freecurve',to:p,options:{...brush.options,curveControl:control},curveStage:2};say('Click the destination to build the curve');render();return;
  }
  const result=buildArea(state,brush.from,p,brush.kind,'freecurve',0,brush.options);
  if(result.error){say(result.error);render();return;}
  selected=p;brush=null;say('Curve built · $'+result.cost);refresh();return;
 }
 if(roadChainEnabled()){
  const p=pointerCell(e,!brush?.chain);if(!inside(p))return;
  if(!brush?.chain){brush={from:p,to:p,kind:tool,mode:roadMode,level:0,options:{roadProfile:selectedRoadProfile},chain:true};say('Start selected · click next endpoint');render();return;}
  if(p.x===brush.from.x&&p.y===brush.from.y){say('Choose another parcel for the next segment');return;}
  const b=buildArea(state,brush.from,p,brush.kind,brush.mode,0,brush.options);
  if(b.error){say(b.error);render();return;}
  const end=state.tiles[id(p.x,p.y)],anchor=roadSnap==='fine'?{subX:end.roadAnchor?.[0]??1.5,subY:end.roadAnchor?.[1]??1.5}:{};
  const next={x:p.x,y:p.y,...anchor};brush={...brush,from:next,to:next};selected=next;say('Segment built · $'+b.cost+' · click next endpoint');refresh();return;
 }
 const p=pointerCell(e,true);
 if(moduleBuild){if(!inside(p))return;const k=id(p.x,p.y),error=modulePlan(state,moduleBuild.parent,moduleBuild.kind,k);if(error){say(error);return;}
  const {parent,kind}=moduleBuild,err=place(state,p.x,p.y,kind,parent);
  if(err){say(err);return;}selected={x:parent%N,y:Math.floor(parent/N)};moduleBuild=null;say(catalog[kind].name+' added to facility');refresh();return;}
 if(tool==='inspect')inspectOpen=true;if(!inside(p)){if(tool==='inspect'){selected=null;refresh();}return;}selected=p;
 if(isRoadTool(tool)||tool==='footpath'||zones[tool]||tool==='flatten'||tool==='bulldoze'||tool==='district'){brush={from:p,to:p,kind:tool,mode:roadMode,level:roadLevel,options:zones[tool]?zoningOptions():tool==='flatten'?{...terrainOptions(),stroke:[p]}:tool==='bulldoze'?{filter:removalFilter}:tool==='district'?districtOptions():isRoadTool(tool)?{convert:roadConvert,bridge:roadBridge,roadProfile:selectedRoadProfile,parallel:roadParallel,parallelGap,parallelSide,parallelReverse}:null};canvas.setPointerCapture(e.pointerId);const b=plan(state,p,p,tool,roadMode,roadLevel,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):tool==='bulldoze'?removalNotice(b):tool==='flatten'?terrainNotice(b):labels[tool]+' · $'+b.cost));}
 else if(tool!=='inspect'){const err=place(state,p.x,p.y,tool);say(err||labels[tool]+' placed');}else say('Inspecting '+inspectTile(state,p.x,p.y).title);refresh();
});
canvas.addEventListener('pointermove',e=>{
 if(drag){pan.x+=e.clientX-drag.x;pan.y+=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};}
 else if(activeWorldSurface()&&worldBrushActive){previewWorldBrush(e);}
 else if(focusedLab()&&nativeParcelMode){previewNativeParcel(e);}
 else if(focusedLab()&&nativeBuildingMode==='place'){previewBuilding(buildingGroundPoint(e));}
 else if(graphConnectMode){previewNativeConnection(e);}
 else{hover=pointerCell(e);if(brush&&inside(hover)){brush.to=hover;if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level'){const stroke=brush.options.stroke,last=stroke.at(-1);if(last.x!==hover.x||last.y!==hover.y)stroke.push(hover);}const b=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):brush.kind==='bulldoze'?removalNotice(b):brush.kind==='flatten'?terrainNotice(b):labels[brush.kind]+' · '+b.changes.length+' tiles'+(b.ramps?' · '+b.ramps+' highway access connection(s)':'')+(b.fine&&!b.elevated?' · '+b.micro.reduce((n,r)=>n+r.mask.toString(2).replace(/0/g,'').length,0)+' microcells':'')+' · $'+b.cost));}}
 render();
});
canvas.addEventListener('pointerup',e=>{
 if(brush?.chain){drag=null;render();return;}
 if(brush){const p=pointerCell(e);if(inside(p)){if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level')brush.options.stroke.push(p);const b=buildArea(state,brush.from,p,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.wallEdit?b.edges.length+' wall edges '+(b.remove?'removed':'built')+' · $'+b.cost:b.districtEdit?b.changes.length+' district parcels updated':b.conversion?b.changes.length+' road parcels converted · $'+b.cost+(b.frontageLost?' · '+b.frontageLost+' buildings lost street access':''):brush.kind==='bulldoze'?b.changes.length+(b.filter==='zones'?' zones cleared':' objects removed')+(b.blocked?.length?' · '+b.blocked.length+' protected':'')+(b.failed?.length?' · '+b.failed.length+' blocked':''):b.changes.length+(brush.kind==='flatten'?' terrain tiles changed':zones[brush.kind]?' tiles zoned · buildings develop automatically':brush.kind==='footpath'?' pedestrian tiles built':' road tiles built')+(b.ramps?' · '+b.ramps+' automatic highway connection(s)':'')+' · $'+b.cost));selected=p;}else say('Construction cancelled');brush=null;}
 drag=null;refresh();
});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(brush?.chain&&event==='lostpointercapture'){drag=null;return;}if(brush)say('Construction cancelled');brush=null;drag=null;render();});
canvas.addEventListener('pointerleave',()=>{hover=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;render();});
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;const o=origin();zoom=Math.max(.45,Math.min(2.8,zoom*Math.exp(-e.deltaY*.001)));const n=origin();pan.x+=e.offsetX-(n.x+(e.offsetX-o.x)*zoom/old);pan.y+=e.offsetY-(n.y+(e.offsetY-o.y)*zoom/old);render();},{passive:false});
window.addEventListener('keydown',e=>{if(isRoadTool(tool)&&!e.target.matches?.('input,textarea')&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();setRoadLevel(roadLevel+(e.key==='PageUp'?1:-1));return;}if(e.target.matches?.('input,textarea,select'))return;if(e.key.toLowerCase()==='q'||e.key.toLowerCase()==='e'){e.preventDefault();rotateCamera(e.key.toLowerCase()==='q'?-1:1);return;}if(e.key==='Escape'){if((focusedLab()||!legacyRoadEditing)&&(worldBrushActive||nativeParcelMode||nativeBuildingMode||graphStart||graphConnectMode||graphRemoveMode||graphSplitMode)){setGraphSplitMode(false);say('Construction cancelled');render();return;}if(moduleBuild){moduleBuild=null;say('Expansion cancelled');}else if(brush){brush=null;say('Construction cancelled');}else{selected=null;inspectOpen=false;}refresh();return;}const d={w:[0,45],s:[0,-45],a:[45,0],d:[-45,0]}[e.key.toLowerCase()];if(d){pan.x+=d[0];pan.y+=d[1];render();}});window.addEventListener('resize',resize);
$('camera-left').onclick=()=>rotateCamera(-1);$('camera-right').onclick=()=>rotateCamera(1);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';refresh();};$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×';};
function save(){if(labSession){say('Lab is temporary. Use Capture PNG or return to your city.');return;}try{localStorage.setItem('citysim-v1',JSON.stringify(state));say('Town saved locally');}catch{say('Local storage unavailable');}}
$('save').onclick=save;$('reset').onclick=()=>{if(labSession){resetLab();return;}const seed=prompt('Enter a world seed, or leave blank for a random map. This replaces the local save.','');if(seed!==null){state=fresh(seed.trim()||randomSeed());state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);worldBrushLevel=null;setGraphSplitMode(false);selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;pan={x:0,y:0};zoom=1;save();refresh();}};
function labCamera(width=w,height=h){
 const view=allLabCases.find(v=>v.id===labCase)||allLabCases[0];
 $('lab-case-info').textContent=(allLabCases.indexOf(view)+1)+' / '+allLabCases.length+' · '+(view.notes||view.name);
 zoom=view.zoom*Math.min(width/1600,height/1000);
 const p=cameraPoint(view.x,view.y,0,rotation);pan={x:-(p.x-p.y)*24*zoom,y:height*.05-(p.x+p.y)*12*zoom};
}
function labClear(){selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;tool='inspect';document.querySelectorAll('[data-tool]').forEach(el=>{el.classList.toggle('selected',el.dataset.tool==='inspect');el.setAttribute('aria-pressed',String(el.dataset.tool==='inspect'));});}
function resetLab(restore=false){
 worldBrushLevel=null;setGraphSplitMode(false);
 const prepare=s=>{initializeInventories(s);syncCitizens(s);};state=focusedLab()?(sandboxMode?makeNativeSandbox(fresh):makeNativeConstructionLab(fresh,buildNativeConnection,place)):labFixture()===PLAYABLE_ROAD_LAB_ID?makePlayableRoadLab(fresh,buildArea,prepare):makeRoadLab(fresh,labFixture(),prepare);if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;if(sandboxMode&&restore)try{const saved=migrate(JSON.parse(localStorage.getItem(sandboxKey)));if(saved?.constructionLab&&saved.nativeRoadOnly)state=saved;}catch{}$('lab-fixture-label').textContent=sandboxMode?'SANDBOX · FREE CONSTRUCTION':'LAB · '+labFixture();paused=true;$('pause').textContent='Resume';roadLevel=$('lab-tunnels').checked?-1:0;$('road-level').value=String(roadLevel);state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);labClear();labCamera();refresh();setOverlay('none');updateSpatialInfo();if(sandboxMode){graphConnectMode=true;$('graph-connect').setAttribute('aria-pressed','true');say('Click start and end to build a road. Right drag to pan · wheel to zoom · Q/E to rotate.');render();}else say('Lab · '+labFixture()+' · fixed fixture');
}
function syncNativeDirection(){const disabled=$('native-deck-height').value!=='0'||nativeSection({section:$('native-cross-section').value}).median>0;$('native-direction').disabled=disabled;if(disabled)$('native-direction').value='both';}
function resetNativeSettings(){const was=graphConnectMode,curve=graphCurveMode;setGraphSplitMode(false);if(sandboxMode&&was){graphConnectMode=true;graphCurveMode=curve&&!$('graph-curve').disabled;$(graphCurveMode?'graph-curve':'graph-connect').setAttribute('aria-pressed','true');}render();}
$('native-direction').onchange=resetNativeSettings;
$('native-cross-section').onchange=()=>{syncNativeDirection();resetNativeSettings();};
$('native-deck-height').onchange=()=>{$('native-cross-section').disabled=$('native-deck-height').value!=='0';syncNativeDirection();$('graph-curve').disabled=$('native-deck-height').value==='approach';resetNativeSettings();};
function syncNativeRoadButtons(){$('native-direction-label').hidden=legacyRoadEditing&&!focusedLab();syncNativeDirection();$('native-section-label').hidden=legacyRoadEditing&&!focusedLab();$('native-deck-label').hidden=legacyRoadEditing&&!focusedLab();for(const key of ['graph-connect','graph-curve','graph-remove'])$(key).hidden=legacyRoadEditing&&!graphDiagnostic&&!focusedLab();$('graph-split').hidden=!graphDiagnostic&&!focusedLab();}
function enterLab(){
 if(labSession)return;
 $('sandbox-save').hidden=!sandboxMode;$('lab-exit').textContent=sandboxMode?'Stress Lab':nativeFocus?'Free construction':'Exit lab / City';$('lab-reset').textContent=sandboxMode?'Clear world':'Reset fixture';
 labSession={state,paused,pan:{...pan},zoom,overlay,roadLevel,rotation};rotation=0;updateCameraAngle();labCase=defaultLabCase;$('lab-case').value=labCase;$('lab-tunnels').checked=false;
 $('road-lab').hidden=false;$('lab-open').hidden=true;
 if(focusedLab()){$('lab-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=false;$('native-parcel-tools').hidden=false;$('native-building-tools').hidden=false;document.body.classList.add('native-construction-focus');for(const key of ['traffic','vegetation']){$('lab-layer-'+key).checked=false;$('lab-layer-'+key).disabled=true;}for(const key of ['graph-split','graph-connect','graph-curve','graph-remove'])$(key).hidden=false;$('pause').disabled=true;$('speed').disabled=true;$('lab-tunnels').disabled=true;}$('reset').disabled=true;$('save').disabled=true;resize();resetLab(true);
}
function leaveLab(){
 if(!labSession)return;setGraphSplitMode(false);
 const old=labSession;labSession=null;document.body.classList.remove('native-construction-focus');$('city-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=legacyRoadEditing||selectedGroup!=='terrain';$('native-parcel-tools').hidden=true;$('native-building-tools').hidden=true;for(const key of ['traffic','vegetation']){$('lab-layer-'+key).disabled=false;$('lab-layer-'+key).checked=labSettings[key];}syncNativeRoadButtons();$('pause').disabled=false;$('speed').disabled=false;$('lab-tunnels').disabled=false;state=old.state;paused=old.paused;pan=old.pan;zoom=old.zoom;roadLevel=old.roadLevel;rotation=old.rotation;updateCameraAngle();$('road-level').value=String(roadLevel);$('pause').textContent=paused?'Resume':'Pause';
 $('road-lab').hidden=true;$('lab-open').hidden=false;$('reset').disabled=false;$('save').disabled=false;labClear();resize();refresh();setOverlay(old.overlay);say('Returned to your city. Lab did not change your save.');
}
function labCapture(){
 if(!labSession)return null;
 const saved={w,h,zoom,pan:{...pan},hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan},minute=state.minute;
 try{
  w=1600;h=1000;canvas.width=w;canvas.height=h;ctx.setTransform(1,0,0,1,0,0);hover=null;selected=null;brush=null;graphStart=null;graphPreview=null;graphEnd=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;tool='inspect';overlay='none';roadLevel=$('lab-tunnels').checked?-1:0;if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;labCamera();render();
  return canvas.toDataURL('image/png');
 }finally{
  ({w,h,zoom,pan,hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan}=saved);state.minute=minute;resize();
 }
}
function labFilename(){return 'citysim-'+labFixture()+'-'+labCase.replace(/^(?:v[23456]|b1|s1|g1)-/,'')+($('lab-tunnels').checked?'-underground':'')+(rotation?'-rot'+rotation*90:'')+(spatialActive()?'-grid'+labSettings.divisions+'x'+labSettings.divisions+(labSettings.grid?'-lines':'')+(labSettings.occupancy?'-occupancy':''):'')+(['roads','buildings','traffic','vegetation'].filter(k=>!labShow(k)).map(k=>'-no-'+k).join(''))+(labSettings.roadDetail==='simple'?'-simple-roads':'')+(labSettings.buildingDetail==='simple'?'-simple-buildings':'')+(focusedLab()&&labSettings.occupancy?'-occupancy':'')+(focusedLab()&&graphDiagnostic?'-graph':'')+(laneDiagnostic?'-lanes':'')+'-0.13.81.png';}
$('lab-case').replaceChildren(...labGroups.map(({id,label,cases})=>{const group=document.createElement('optgroup');group.label=showLabHistory?id:label;group.append(...cases.map(v=>new Option(showLabHistory?v.name:v.name.replace(/^\d+ · /,''),v.id)));return group;}));
$('world-brush-active').onclick=()=>{const next=!worldBrushActive;setGraphSplitMode(false);setWorldBrush(next);worldBrushStatus(next?'Click ground to modify terrain':'Terrain brush ended');render();};
$('world-brush-sample').onclick=()=>{setGraphSplitMode(false);setWorldBrush(true);worldBrushSampling=true;worldBrushStatus('Click a reference height');render();};
for(const key of ['mode','radius','strength'])$('world-brush-'+key).oninput=()=>{if(worldBrushPoint)worldBrushPlan=planWorldBrush(state,brushOptions(worldBrushPoint));render();};
for(const key of ['zone-tool','build','remove'])$('native-parcel-'+key).onclick=()=>{
 const mode=nativeParcelMode===key?null:key;setGraphSplitMode(false);setNativeParcelMode(mode);
 parcelStatus(mode==='zone-tool'?'Point at a road · click to zone':mode==='build'?'Point at a lot · click to build':mode==='remove'?'Click a vacant lot to clear':'Zoning tool ended');render();
};
for(const key of ['zone','width','depth','side'])$('native-parcel-'+key).oninput=()=>{updateParcelPreview();render();};
for(const key of ['place','remove'])$('native-building-'+key).onclick=()=>{
 const mode=nativeBuildingMode===key?null:key;setGraphSplitMode(false);setNativeBuildingMode(mode);
 buildingStatus(mode==='place'?'Move over the ground · click to place':mode==='remove'?'Click a native building to demolish':'Building tool ended');render();
};
for(const key of ['kind','width','depth','angle','align'])$('native-building-'+key).oninput=()=>{if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('native-building-rotate').onclick=()=>{const el=$('native-building-angle');el.value=String(((Number(el.value)||0)+15)%360);if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('lane-toggle').onclick=()=>{laneDiagnostic=!laneDiagnostic;$('lane-toggle').setAttribute('aria-pressed',String(laneDiagnostic));const n=nativeLanes(state);if(laneDiagnostic&&n)say(n.lanes.size+' lanes · '+n.connections.length+' connectors · cyan/orange directions, yellow straight, purple left, green right');render();};
$('graph-toggle').onclick=()=>{graphDiagnostic=!graphDiagnostic;$('graph-toggle').setAttribute('aria-pressed',String(graphDiagnostic));syncNativeRoadButtons();setGraphSplitMode(false);updateGraphDiagnostic();render();};
$('graph-split').onclick=()=>{setGraphSplitMode(!graphSplitMode);say(graphSplitMode?'Click a road centerline to insert a persistent node':'Node split ended');render();};
$('graph-connect').onclick=()=>{const next=!graphConnectMode||graphCurveMode;setGraphSplitMode(false);graphConnectMode=next;$('graph-connect').setAttribute('aria-pressed',String(next));say(next?'Choose a ground point or road node':'Connection ended');render();};
$('graph-curve').onclick=()=>{const next=!graphCurveMode;setGraphSplitMode(false);graphCurveMode=next;graphConnectMode=next;$('graph-curve').setAttribute('aria-pressed',String(next));say(next?'Choose curve start, end and control point':'Curve ended');render();};
$('graph-remove').onclick=()=>{const next=!graphRemoveMode;setGraphSplitMode(false);graphRemoveMode=next;$('graph-remove').setAttribute('aria-pressed',String(next));say(next?'Click a native connection to remove it':'Removal ended');render();};
$('sandbox-save').onclick=()=>{if(!sandboxMode)return;try{localStorage.setItem(sandboxKey,JSON.stringify(state));say('Sandbox saved locally');}catch{say('Could not save sandbox locally');}};
$('lab-open').onclick=enterLab;$('lab-exit').onclick=()=>{if(nativeFocus){location.href=sandboxMode?'?lab=native':'./';return;}leaveLab();};$('lab-reset').onclick=()=>{if(sandboxMode&&!confirm('Clear the sandbox and start a new world?'))return;resetLab();if(sandboxMode)try{localStorage.removeItem(sandboxKey);}catch{}};
function selectLabCase(value){
 if(!allLabCases.some(v=>v.id===value)){$('lab-case').value=labCase;return;}
 const previous=labFixture();labCase=value;$('lab-case').value=value;
 if(labFixture()!==previous){resetLab();return;}if(labFixture()===URBAN_LAB_ID){state.minute=allLabCases.find(v=>v.id===labCase).minute;paused=true;$('pause').textContent='Resume';updateClock();}labClear();labCamera();render();
}
$('lab-case').onchange=e=>selectLabCase(e.target.value);
function stepLabCase(delta){const i=allLabCases.findIndex(v=>v.id===labCase);selectLabCase(allLabCases[(i+delta+allLabCases.length)%allLabCases.length].id);}
$('lab-prev').onclick=()=>stepLabCase(-1);$('lab-next').onclick=()=>stepLabCase(1);
$('lab-camera').onclick=()=>{rotation=0;updateCameraAngle();labClear();labCamera();render();};
$('lab-tunnels').onchange=e=>{roadLevel=e.target.checked?-1:0;render();};
for(const key of ['roads','buildings','traffic','vegetation']){
 $('lab-layer-'+key).onchange=e=>{labSettings[key]=e.target.checked;render();};
}
for(const [key,id] of [['roadDetail','lab-road-detail'],['buildingDetail','lab-building-detail']]){
 $(id).onchange=e=>{labSettings[key]=e.target.value;render();};
}
function updateSpatialInfo(){
 const active=spatialActive();$('lab-grid-size').disabled=!active;$('lab-grid-lines').disabled=!active;$('lab-occupancy').disabled=!active&&!focusedLab();$('lab-occupancy-legend').hidden=!active||!labSettings.occupancy;
 if(!active){$('lab-resolution-info').textContent=focusedLab()?'Native geometry · no road grid · fixed noon · simulation disabled':'Spatial resolution is tested in spatial-v1. Normal city road anchors remain 4 × 4.';return;}
 const s=spatialStudy();$('lab-resolution-info').textContent=s.divisions+' × '+s.divisions+' per parcel · '+s.cellCount.toLocaleString()+' microcells · '+s.faces.length.toLocaleString()+' triangles · mean anchor deviation '+s.roadError.toFixed(3)+' parcels · '+s.occupancy.roadCells+' road cells · '+s.occupancy.buildingCells+' building cells · '+s.occupancy.conflictCells+' conflicting cells · '+s.occupancy.sharedParcels+' shared parcels without conflicts';
}
$('lab-grid-size').onchange=e=>{labSettings.divisions=Number(e.target.value);updateSpatialInfo();render();};
$('lab-grid-lines').onchange=e=>{labSettings.grid=e.target.checked;render();};
$('lab-occupancy').onchange=e=>{labSettings.occupancy=e.target.checked;updateSpatialInfo();render();};
function benchKey(){return JSON.stringify([labCase,rotation,zoom,pan,w,h,labSettings,state.minute,paused,$('lab-tunnels').checked]);}
$('lab-benchmark').onclick=async()=>{
 if(!labSession)return;
 paused=true;$('pause').textContent='Resume';labClear();labCamera();render();
 const session=labSession,key=benchKey(),button=$('lab-benchmark'),status=$('lab-benchmark-result');
 button.disabled=true;status.textContent='Measuring 24 redraws…';
 const times=[],stamps=[];let cancelled=false;
 try{
  for(let i=0;i<27;i++){
   const stamp=await new Promise(resolve=>requestAnimationFrame(resolve));
   if(labSession!==session||benchKey()!==key){cancelled=true;break;}
   const start=performance.now();render();const elapsed=performance.now()-start;
   if(i>=3){times.push(elapsed);stamps.push(stamp);}
  }
  if(cancelled){status.textContent='Measurement cancelled: scene changed.';return;}
  const sorted=[...times].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1],mean=times.reduce((a,b)=>a+b,0)/times.length;
  const fps=1000*(stamps.length-1)/(stamps.at(-1)-stamps[0]);
  status.textContent=(spatialActive()?labSettings.divisions+' × '+labSettings.divisions+' grid · ':'')+canvas.width+' × '+canvas.height+' pixels · '+fps.toFixed(1)+' redraw FPS · '+mean.toFixed(2)+' ms CPU avg · '+p95.toFixed(2)+' ms CPU p95';
 }finally{button.disabled=false;}
};
// Prepare a real PNG file before the user presses Share, so the native
// share sheet is invoked within that second, direct user gesture.
let captureFile=null,captureUrl=null;
function clearCapture(){
 if(captureUrl)URL.revokeObjectURL(captureUrl);
 captureUrl=null;captureFile=null;$('lab-preview').removeAttribute('src');$('lab-download').removeAttribute('href');$('lab-share').disabled=true;
}
$('lab-capture').onclick=()=>{
 const png=labCapture();if(!png)return;
 clearCapture();
 const bytes=Uint8Array.from(atob(png.split(',')[1]),c=>c.charCodeAt(0));
 captureFile=new File([bytes],labFilename(),{type:'image/png'});
 captureUrl=URL.createObjectURL(captureFile);
 $('lab-preview').src=captureUrl;$('lab-download').href=captureUrl;$('lab-download').download=captureFile.name;
 $('lab-capture-name').textContent=captureFile.name;
 let supported=false;try{supported=!!navigator.share&&!!navigator.canShare?.({files:[captureFile]});}catch{}
 $('lab-share').hidden=!supported;$('lab-share').disabled=!supported;
 $('lab-capture-status').textContent=supported?'Share the PNG or press and hold the image to save it.':'Download the PNG, or press and hold the image to save or share it. If downloads are blocked, open CitySim in Safari.';
 $('lab-export').showModal();
};
$('lab-share').onclick=async()=>{
 if(!captureFile)return;
 try{await navigator.share({files:[captureFile]});$('lab-capture-status').textContent='Share sheet completed.';}
 catch(e){if(e.name!=='AbortError')$('lab-capture-status').textContent='Sharing unavailable. Press and hold the image, or open CitySim in Safari to save it.';}
};
$('lab-export-close').onclick=()=>$('lab-export').close();
$('lab-export').addEventListener('close',clearCapture);
const labBaselines=new Map();
const labBaselineKey=()=>labFixture()+':'+labCase+':'+$('lab-tunnels').checked+':'+rotation+(focusedLab()?':'+JSON.stringify([labSettings.roads,labSettings.buildings,labSettings.roadDetail,labSettings.buildingDetail,labSettings.occupancy,graphDiagnostic,laneDiagnostic]):'');
let baselineDb=null;
function openBaselineDb(){
 if(!baselineDb)baselineDb=new Promise((resolve,reject)=>{const request=indexedDB.open('citysim-lab-references',1);request.onupgradeneeded=()=>request.result.createObjectStore('captures');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
 return baselineDb;
}
async function baselineStorage(key,value){
 const db=await openBaselineDb();return new Promise((resolve,reject)=>{const tx=db.transaction('captures',value?'readwrite':'readonly'),store=tx.objectStore('captures'),req=value?store.put(value,key):store.get(key);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
function cacheBaseline(key,value){labBaselines.delete(key);labBaselines.set(key,value);if(labBaselines.size>12)labBaselines.delete(labBaselines.keys().next().value);}
async function comparePixels(key,baseline){
 const output=$('lab-difference');output.textContent='';
 if(!baseline)return;
 const a=$('lab-reference'),b=$('lab-current');
 try{await Promise.all([a.decode(),b.decode()]);if(key!==labBaselineKey()||a.src!==baseline.png)return;
  if(a.naturalWidth!==b.naturalWidth||a.naturalHeight!==b.naturalHeight){output.textContent='Different image dimensions · visual comparison only';return;}
  const tmp=document.createElement('canvas');tmp.width=a.naturalWidth;tmp.height=a.naturalHeight;
  const c=tmp.getContext('2d',{willReadFrequently:true});c.drawImage(a,0,0);const prev=c.getImageData(0,0,tmp.width,tmp.height).data;c.clearRect(0,0,tmp.width,tmp.height);c.drawImage(b,0,0);const curr=c.getImageData(0,0,tmp.width,tmp.height).data;
  let different=0;for(let i=0;i<curr.length;i+=4)if(Math.max(Math.abs(prev[i]-curr[i]),Math.abs(prev[i+1]-curr[i+1]),Math.abs(prev[i+2]-curr[i+2]),Math.abs(prev[i+3]-curr[i+3]))>12)different++;
  output.textContent=(100*different/(curr.length/4)).toFixed(3)+'% changed pixels · RGB/alpha threshold 12 · not a bug verdict';
 }catch{output.textContent='Pixel comparison unavailable';}
}
function showLabBaseline(){
 const key=labBaselineKey(),baseline=labBaselines.get(key);
 if(labReferenceUrl){URL.revokeObjectURL(labReferenceUrl);labReferenceUrl=null;}
 const img=$('lab-reference');img.hidden=!baseline;
 if(baseline)img.src=baseline.png;else img.removeAttribute('src');
 $('lab-reference-label').textContent=baseline?.name||'No reference for this case';
 if(focusedLab()){
  comparePixels(key,baseline);
  if(!baseline)baselineStorage(key).then(value=>{if(value&&!labBaselines.has(key)){cacheBaseline(key,value);if(labBaselineKey()===key&&$('lab-comparison').open)showLabBaseline();}}).catch(()=>{});
 }
}
$('lab-compare').onclick=()=>{const png=labCapture();if(!png)return;$('lab-current').src=png;$('lab-current-label').textContent=labFilename();showLabBaseline();$('lab-comparison').showModal();};
$('lab-pin').onclick=()=>{
 const png=$('lab-current').src;if(!png)return;
 // Bound memory use: a reference per case, at most eight cases.
 const key=labBaselineKey(),value={png,name:$('lab-current-label').textContent+' · pinned'};cacheBaseline(key,value);showLabBaseline();
 if(focusedLab())baselineStorage(key,value).then(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · saved locally';}).catch(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · session only (storage unavailable)';});
};
$('lab-close').onclick=()=>$('lab-comparison').close();
$('lab-reference-file').onchange=e=>{
 const file=e.target.files?.[0];if(!file||!file.type.startsWith('image/'))return;
 const key=labBaselineKey(),reader=new FileReader();
 if(file.size>15*1024*1024){$('lab-reference-label').textContent='Reference exceeds 15 MB';return;}
 reader.onload=()=>{const value={png:String(reader.result),name:file.name};cacheBaseline(key,value);if(focusedLab())baselineStorage(key,value).catch(()=>{});if(labBaselineKey()===key)showLabBaseline();};
 reader.readAsDataURL(file);e.target.value='';
};
canvas.style.cursor='pointer';
function animate(now){
 const dt=lastFrame===null?0:Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!paused&&!focusedLab()){
  const result=advanceTime(state,dt*speed*1440/DAY_SECONDS);
  if(result.changed){refresh();}
  else if(now-lastPaint>=1000/30&&trafficPool.total){lastPaint=now;render();}
  if(now-lastClockPaint>=200){lastClockPaint=now;updateClock();if(tool==='inspect'&&inspectOpen&&selected)updateInspector(cityStatsCache);if(overlay!=='none'&&!trafficPool.total)render();}
 }
 requestAnimationFrame(animate);
}
syncNativeRoadButtons();resize();if(nativeFocus){enterLab();}else{refresh();if(legacyRoadEditing&&labQuery.get('lab')==='structures'){enterLab();selectLabCase('p1-overview');}}requestAnimationFrame(animate);
+p.cost);refresh();
}
function previewNativeConnection(e){
 if(!graphStart)return;
 const target=nativePointerTarget(e);graphPreview=target?{target:graphEnd??target,plan:planNativeConnection(state,graphStart,graphEnd??target,{control:graphEnd?nativeTargetPoint(target):null,section:$('native-deck-height').value==='0'?$('native-cross-section').value:undefined,direction:$('native-direction').disabled?undefined:$('native-direction').value,profile:$('native-deck-height').value==='approach'?'tunnel-approach':$('native-deck-height').value==='ramp'?'ramp':Number($('native-deck-height').value)<0?'tunnel':Number($('native-deck-height').value)>0?'elevated':undefined})}:null;
 if(graphPreview){const p=graphPreview.plan;say(p.error||(p.previewOnly?'Approach preview · $'+p.cost+' · cut '+p.cut.toFixed(2)+(p.requiresDrainage?' · drainage required':''):'Free road · $'+p.cost));}
}
function drawNativePreview(){
 if(!graphConnectMode||!graphStart)return;
 const a=nativeTargetPoint(graphStart),b=nativeTargetPoint(graphPreview?.target);if(!a)return;
 const p=graphScreen(a);ctx.save();
 if(b){const q=graphScreen(b);ctx.beginPath();ctx.moveTo(...p);const points=graphPreview.plan.points;if(points){for(let i=1;i<=32;i++)ctx.lineTo(...graphScreen(cubicRoadPoint(points,i/32)));}else ctx.lineTo(...q);ctx.strokeStyle=graphPreview.plan.error?'#ce554b':'#eacb75';ctx.lineWidth=5*zoom;ctx.setLineDash([8,4]);ctx.stroke();ctx.setLineDash([]);}
 if(graphPreview?.plan?.portal){const p=graphPreview.plan.portal,z=activeWorldSurface()?.sample(p.x,p.y)?.z??0,q=project(p.x,p.y,z*27+4);ctx.fillStyle='#957bc9';ctx.fillRect(q[0]-5,q[1]-5,10,10);}
 for(const j of graphPreview?.plan?.junctions||[]){const q=graphScreen(j);ctx.beginPath();ctx.arc(q[0],q[1],5,0,Math.PI*2);ctx.fillStyle='#f2cc72';ctx.fill();}
 ctx.beginPath();ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fillStyle='#75d7a0';ctx.fill();ctx.restore();
}
function removeGraphAtPointer(e){
 const {x,y}=graphPointer(e);let best=null,dist=10;
 for(const n of state.roadTopology?.nativeLinks||[]){if((n.profile==='tunnel')!==(Number($('native-deck-height').value)<0))continue;let a=graphScreen(n.points[0]);for(let i=1;i<=32;i++){const b=graphScreen(cubicRoadPoint(n.points,i/32)),dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);if(d<dist){best=n.id;dist=d;}a=b;}}
 if(best&&removeNativeConnection(state,best)){say('Connection removed');refresh();}else say('Click a native connection');
}
function drawNativeTunnelOverlay(){
 if($('native-deck-height').value!=='approach'&&Number($('native-deck-height').value)>=0)return;
 ctx.save();ctx.setLineDash([7,4]);ctx.lineCap='round';
 for(const e of state.roadTopology?.nativeLinks||[]){
  if(e.profile!=='tunnel')continue;
  ctx.beginPath();for(let i=0;i<=32;i++){const p=cubicRoadPoint(e.points,i/32),ground=activeWorldSurface()?.sample(p.x,p.y),q=project(p.x,p.y,(ground?.z??0)*27+5);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);}
  ctx.strokeStyle='#957bc9';ctx.lineWidth=6*zoom;ctx.stroke();
 }
 ctx.restore();
}
function drawNativeBridgePiers(){
 const old=pickCell;pickCell=null;
 const piers=(state.roadTopology?.nativeLinks||[]).flatMap(e=>(e.piers||[]).map(p=>pierVolume(e.points,p))).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation));
 for(const p of piers){
  const base=p.polygon.map(v=>project(v.x,v.y,p.zMin*27)),top=p.polygon.map(v=>project(v.x,v.y,p.zMax*27));
  const sides=[];
  for(let i=0;i<4;i++){const j=(i+1)%4;if(top[j][0]<top[i][0])sides.push({i,points:[base[i],base[j],top[j],top[i]],depth:(base[i][1]+base[j][1])/2});}
  for(const f of sides.sort((a,b)=>a.depth-b.depth))polygon(f.points,f.i%2?'#89979a':'#a4afb0','#6f7f82');
  polygon(top,'#b7c1c1','#6f7f82');
 }
 pickCell=old;
}
function drawNativeControls(){
 const network=nativeLanes(state);if(!network)return;
 const controls=nativeTrafficControls(network),links=new Map((state.roadTopology?.nativeLinks||[]).map(e=>[e.id,e]));
 const old=pickCell;pickCell=null;ctx.save();
 for(const control of controls.junctions.values())for(const approach of control.approaches.values()){
  if(approach.kind==='priority')continue;
  const lanes=approach.lanes.map(id=>network.lanes.get(id)).sort((a,b)=>a.rank-b.rank),outer=lanes[0],inner=lanes.at(-1);
  if(!outer||!inner)continue;
  const p=sampleNativeLane(outer,1),q=sampleNativeLane(inner,1),s=outer.sample(outer.end),side=outer.reverse?-1:1,w=nativeSection(links.get(outer.edge)).laneWidth;
  const nx=s.nx*side,ny=s.ny*side,z=p.z*27+1;
  const point=(v,d,h=0)=>project(v.x+nx*d,v.y+ny*d,z+h);
  const left=point(q,-w/2+.025,.3),right=point(p,w/2-.025,.3);
  if(approach.kind==='yield'){
   const count=Math.max(2,lanes.length*2);
   for(let i=0;i<count;i++){
    const lerp=t=>[left[0]+(right[0]-left[0])*t,left[1]+(right[1]-left[1])*t];
    line(lerp(i/count),lerp((i+.52)/count),'#f1efe3',Math.max(.75,1.1*zoom));
   }
  }else line(left,right,'#f1efe3',Math.max(.8,1.4*zoom));
  const base=point(p,w/2+.055),head=point(p,w/2+.055,9),scale=Math.max(.65,Math.min(1.5,zoom));
  line(base,head,'#53605d',Math.max(1,1.5*scale));
  const [x,y]=head;
  if(approach.kind==='signal'){
   const green=nativeSignalState(control,approach,state.minute??0)==='green';
   ctx.fillStyle='#30383b';ctx.fillRect(x-2.7*scale,y-6.8*scale,5.4*scale,11.8*scale);
   for(const [dy,color] of [[-4.2,green?'#694944':'#f36d61'],[2.5,green?'#64db82':'#385e47']]){
    ctx.beginPath();ctx.arc(x,y+dy*scale,1.75*scale,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
   }
  }else if(approach.kind==='stop'){
   const r=4.2*scale,points=Array.from({length:8},(_,i)=>[x+Math.cos((i+.5)*Math.PI/4)*r,y+Math.sin((i+.5)*Math.PI/4)*r]);
   polygon(points,'#cb4d45','#fff3e7');
   if(scale>=1){ctx.font='bold '+Math.max(3.5,4*scale)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('STOP',x,y);}
  }else{
   const r=4.6*scale;
   polygon([[x-r,y-r*.65],[x+r,y-r*.65],[x,y+r]],'#c95147');
   polygon([[x-r*.62,y-r*.4],[x+r*.62,y-r*.4],[x,y+r*.58]],'#fbf7e9');
  }
 }
 ctx.restore();pickCell=old;
}
function drawNativeConnections(pass,elevated=false){
 const old=pickCell;pickCell=null;
 const links=state.roadTopology?.nativeLinks||[],junctions=nativeJunctionGeometry(links),m=roadMaterials.citystreet;
 const drawHub=(hub,extra,color)=>polygon(nativeJunctionDisk(hub,extra).map(p=>project(p.x,p.y,p.z*27+1)),color);
 // All road bases and hubs are drawn before asphalt; all asphalt and
 // junction patches are drawn before medians or lane paint.
 for(const e of links){
  if(e.profile==='tunnel'||(e.profile==='elevated'||e.profile==='ramp')!==elevated)continue;
  const cut=e.profile==='tunnel-access'?tunnelAccessCut(e,links.find(v=>v.id===e.tunnelId)):null,end=cut?.endT??1;
  const section=nativeSection(e),half=section.halfWidth,base=graphRoadSampler(e.points,half,half,0,0),sample=(t,extra=0)=>{const p=base(t,extra),z=cubicRoadPoint(e.points,t).z*27+1;return {...p,z,left:[p.left[0],p.left[1],z],right:[p.right[0],p.right[1],z]};};
  if(pass==='base'){paintRibbon(sample,0,end,.13,'#c6c8bc');paintRibbon(sample,0,end,.035,m.edge);}
  else if(pass==='asphalt')paintRibbon(sample,0,end,0,m.surface);
  else if(pass==='markings'){
   const trim=junctions.trims.get(e.id),lo=trim?.start??0,hi=Math.min(end,trim?.end??1);
   if(hi<=lo)continue;
   if(section.median>0)paintRibbon(sample,lo,hi,section.median/2-half,'#87966e',.1);
   const len=trim?.length??Math.hypot(e.points[3].x-e.points[0].x,e.points[3].y-e.points[0].y);
   for(let d=Math.max(.32,len*lo);d<len*hi-.32;d+=.42){if(!section.median&&!nativeOneWay(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),0,'#e3e1cb',.75);for(const offset of laneSeparators(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),offset,'#d4d6ce',.65);}
   if(nativeOneWay(e))for(let d=Math.max(.65,len*lo+.13);d<len*hi-.45;d+=1.5){const p=sample(d/len),q=sample((d-.13)/len),tip=project(p.x,p.y,p.z+.2),left=project(q.x+q.nx*.08,q.y+q.ny*.08,q.z+.2),right=project(q.x-q.nx*.08,q.y-q.ny*.08,q.z+.2);ctx.beginPath();ctx.moveTo(...left);ctx.lineTo(...tip);ctx.lineTo(...right);ctx.strokeStyle='#e3e1cb';ctx.lineWidth=Math.max(.8,1.1*zoom);ctx.stroke();}
  }
 }
 if(!elevated)for(const hub of junctions.hubs){
  if(pass==='base'){drawHub(hub,.13,'#c6c8bc');drawHub(hub,.035,m.edge);}
  else if(pass==='asphalt')drawHub(hub,0,m.surface);
 }
 pickCell=old;
}
function splitGraphAtPointer(e){
 if(!diagnosticGraph)return;
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;let best=null;
 for(const edge of diagnosticGraph.serialize().edges){
  const points=diagnosticGraph.edgePoints(edge.id);if(points.every(p=>p.z<0)&&roadLevel>=0)continue;
  const toScreen=t=>{const v=cubicRoadPoint(points,t);return project(v.x,v.y,Math.max(0,v.z*27)+4);};
  let a=toScreen(0);
  for(let i=1;i<=16;i++){const b=toScreen(i/16),dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,u=den?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/den)):0,d=Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);if(d<9&&(!best||d<best.d))best={id:edge.id,t:(i-1+u)/16,d};a=b;}
 }
 if(!best){say('Click an existing road centerline');return;}
 const result=splitCityRoad(state,best.id,best.t);say(result.error||'Road node inserted · '+result.node);refresh();
}

const labFixture=()=>labCase.startsWith('n1-')?NATIVE_STRESS_ID:labCase.startsWith('p1-')?PLAYABLE_ROAD_LAB_ID:labCase.startsWith('g1-')?SPATIAL_LAB_ID:labCase.startsWith('b1-')?BUILDING_LAB_ID:labCase.startsWith('s1-')?STRESS_LAB_ID:labCase.startsWith('v6-')?URBAN_LAB_ID:labCase.startsWith('v5-')?ASYMMETRIC_LAB_ID:labCase.startsWith('v4-')?DIRECTION_LAB_ID:labCase.startsWith('v3-')?PROFILE_LAB_ID:labCase.startsWith('v2-')?ADVANCED_LAB_ID:LAB_ID;

const labSettings={divisions:4,grid:false,occupancy:false,roads:true,buildings:true,traffic:true,vegetation:true,roadDetail:'full',buildingDetail:'full'};
const focusedLab=()=>!!labSession&&labFixture()===NATIVE_STRESS_ID;
const labShow=key=>focusedLab()&&['traffic','vegetation'].includes(key)?false:!labSession||labSettings[key];
const labFull=key=>!labSession||labSettings[key]==='full';
const labStaticAssets=()=>labSession&&[BUILDING_LAB_ID,STRESS_LAB_ID,NATIVE_STRESS_ID].includes(labFixture());
const spatialActive=()=>!!labSession&&labFixture()===SPATIAL_LAB_ID;
let spatialCache=null;
function spatialStudy(){if(spatialCache?.divisions!==labSettings.divisions)spatialCache=makeSpatialStudy(labSettings.divisions);return spatialCache;}
let roadMode='grid',roadSnap='parcel',roadLevel=0,zoneDensity=3,zoneFrontage=false;
const closedRoadMode=()=>['rectangle','roundabout'].includes(roadMode);
const freeCurveMode=()=>roadMode==='freecurve';
const zoningOptions=()=>({density:zoneDensity,frontage:zoneFrontage});
let terrainMode='level',terrainRadius=2,terrainStrength=1;
const terrainOptions=()=>({terrainMode,radius:terrainRadius,strength:terrainStrength});
const wallMode=()=>terrainMode==='retainWall'||terrainMode==='removeWall';
let selectedRoadProfile='default';
let roadConvert=false,roadBridge=false,roadGuides=true,guideDensity=2,roadAngleSnap=true,roadNodeSnap=true,roadChain=false,roadParallel=false,parallelGap=3,parallelSide='right',parallelReverse=true,removalFilter='all',selectedDistrict=null,districtErase=false;
function districtNotice(p){return p.error||p.changes.length+' district parcels '+(p.target===null?'to clear':'to assign');}
function districtOptions(){return {district:selectedDistrict,erase:districtErase};}
function conversionNotice(p){return p.error||p.changes.length+' road parcels to convert · $'+p.cost+(p.ramps?' · '+p.ramps+' highway connections':'')+(p.frontageLost?' · WARNING: '+p.frontageLost+' buildings lose street access':'');}
function removalNotice(p){return p.error||p.changes.length+(p.filter==='zones'?' zones to clear':' objects to remove')+(p.blocked?.length?' · '+p.blocked.length+' protected':'')+(p.failed?.length?' · '+p.failed.length+' blocked':'');}
function terrainNotice(p){if(p.wallEdit)return p.error||p.edges.length+' wall edges '+(p.remove?'to remove':'to build')+' · $'+p.cost;return p.error||(p.terrainMode==='excavateWater'?'Excavate water':p.terrainMode==='reclaimLand'?'Reclaim land':p.terrainMode?p.terrainMode[0].toUpperCase()+p.terrainMode.slice(1):'Level '+p.target)+' · Cut '+p.cut+' · Fill '+p.fill+' · $'+p.cost+(p.skipped?.length?' · '+p.skipped.length+' protected':'');}
function setRoadLevel(value){if(roadParallel||freeCurveMode())value=0;roadLevel=Math.max(roadBridge?1:-3,Math.min(3,value));if(roadLevel!==0&&brush?.chain)brush=null;if(roadLevel!==0&&closedRoadMode()){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}$('road-level').value=String(roadLevel);if(brush&&isRoadTool(brush.kind)){brush.level=roadLevel;const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,roadLevel,brush.options);say(p.error||'Road elevation '+roadLevel+' · $'+p.cost);}else say('Road elevation: '+(roadLevel>0?'+'+roadLevel:roadLevel<0?String(roadLevel)+' · Tunnel':'Ground')+' · Page Up / Page Down');render();}
let overlay='none',overlayMode='live',overlayCells=new Map(),trafficCache=null;
let lastClockPaint=0,trafficPool=commuterPool(state),lastFrame=null,lastPaint=0,cityStatsCache=stats(state),roadCache=reachable(state),frameCars=[],facilityView=facilityLayout(state),operationsCache=null,marketCache=null,industryCache=null;
const colors={toolworks:'#a5b6b4',toolline:'#95a9a6',machineworks:'#a7adbd',machineline:'#979eaf',furnitureworks:'#c0aa8d',furnitureline:'#b29c82',precastworks:'#bab6ac',precastline:'#aaa99e',steelmill:'#a7a4a2',blastfurnace:'#9c9894',refinery:'#aeb4a5',distillation:'#9eaba1',sawmill:'#b9a184',sawline:'#a98e6e',foodplant:'#c3c6aa',packline:'#b5bca2',cementplant:'#b8b5a5',cementkiln:'#ada89a',home:'#e9ddbd',shop:'#9dbbc5',mine:'#a49a88',crusher:'#9d998d',coalmine:'#777f7a',coalshaft:'#888f88',ironmine:'#b39983',ironshaft:'#ad9584',oilwell:'#b8ae8c',oilpump:'#a5a18c',farm:'#bcad81',cropfield:'#a8b476',forestry:'#829b7c',loggingplot:'#72936b',depot:'#adb6b0',bulkstorage:'#b6aa94',grainstorage:'#d4c5a4',oilstorage:'#a2b0b4',timberstorage:'#ad9576',goodsdepot:'#aab7b9',factory:'#b6a2a0',rawyard:'#9f9986',processor:'#a9a3b1',assembly:'#bca6a0',warehouse:'#b2b8ab',loadingdock:'#9da9a5',power:'#d0ad78',turbine:'#c9bca0',solar:'#526e85',water:'#9dbbd1',pump:'#a4bbc0',reservoir:'#88b5c3',treatment:'#c3d3c9',recycle:'#94b698',sorter:'#a4c9ad',incinerator:'#c6a193',generator:'#e0be78',park:'#83ac79',firestation:'#b77d70',firebay:'#c7a391',clinic:'#d0ded4',ward:'#c4d5cd',police:'#91a6b8',patrol:'#a5b7c1'};
const labels={citystreet:'Street',avenue:'Avenue',highway:'Highway',footpath:'Footpath',residential:'Residential',commercial:'Commercial',industrial:'Industrial',mine:'Quarry',coalmine:'Coal mine',ironmine:'Iron mine',oilwell:'Oil well',farm:'Farm',forestry:'Forestry',depot:'Storage',steelmill:'Steel mill',refinery:'Refinery',sawmill:'Sawmill',foodplant:'Food plant',cementplant:'Cement',toolworks:'Tools',machineworks:'Machinery',furnitureworks:'Furniture',precastworks:'Precast',power:'Power',water:'Water',recycle:'Recycle',park:'Park',firestation:'Fire',clinic:'Clinic',police:'Police',flatten:'Terrain',district:'District',bulldoze:'Remove',inspect:'Inspect'};
const zoneColors={residential:'#86bb82',commercial:'#83a9d4',industrial:'#d9b66f'};
function origin(){return {x:w/2+pan.x,y:h*.45-N*12*zoom+pan.y};}
function project(x,y,z=0){const o=origin(),p=cameraPoint(x,y,N,rotation);return [o.x+(p.x-p.y)*24*zoom,o.y+((p.x+p.y)*12-z)*zoom];}
function updateCameraAngle(){$('camera-angle').textContent=(rotation*90)+'°';}
function rotateCamera(delta){if(brush||drag)return;const o=origin(),diff=(w/2-o.x)/(24*zoom),sum=(h*.45-o.y)/(12*zoom),focus=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);rotation=(rotation+delta+4)%4;const p=cameraPoint(focus.x,focus.y,N,rotation);pan={x:-(p.x-p.y)*24*zoom,y:(N-p.x-p.y)*12*zoom};hover=null;updateCameraAngle();render();}
let pickCell=null,pickFaces=[],groundFaces=[],deckFaces=[];
let surfaceSnapshot=null,worldSurface=null;
let worldBrushActive=false,worldBrushPoint=null,worldBrushPlan=null,worldBrushLevel=null,worldBrushSampling=false;
function setWorldBrush(active){
 worldBrushActive=active;worldBrushPoint=null;worldBrushPlan=null;worldBrushSampling=false;
 $('world-brush-active').setAttribute('aria-pressed',String(active));
}
function brushOptions(point){return {x:point.x,y:point.y,mode:$('world-brush-mode').value,radius:$('world-brush-radius').valueAsNumber,strength:$('world-brush-strength').valueAsNumber,target:worldBrushLevel??undefined};}
function worldBrushStatus(message){$('world-brush-status').textContent=message;say(message);}
function previewWorldBrush(e){
 const {x,y}=graphPointer(e);worldBrushPoint=pickGroundWorld(x,y);worldBrushPlan=worldBrushPoint?planWorldBrush(state,brushOptions(worldBrushPoint)):null;
 if(worldBrushPlan)worldBrushStatus(worldBrushSampling?'Click a reference height':worldBrushPlan.error||worldBrushPlan.changes.length+' vertices · $'+worldBrushPlan.cost);
}
function commitWorldBrush(e){
 previewWorldBrush(e);if(!worldBrushPoint)return;
 if(worldBrushSampling){worldBrushLevel=worldBrushPoint.z;worldBrushSampling=false;$('world-brush-mode').value='level';worldBrushStatus('Reference height '+worldBrushLevel.toFixed(2));render();return;}
 const p=applyWorldBrush(state,brushOptions(worldBrushPoint));
 worldBrushStatus(p.error||p.changes.length+' vertices changed · $'+p.cost);
 if(!p.error)capitalSpend(state,'earthworks',p.cost);
 worldBrushPlan=null;refresh();
}
function drawWorldBrush(){
 if(!activeWorldSurface()||!worldBrushActive||!worldBrushPoint)return;
 const surface=activeWorldSurface(),radius=$('world-brush-radius').valueAsNumber;
 if(!surface||!Number.isFinite(radius)||radius<=0||radius>12)return;
 const points=[];
 for(let i=0;i<=64;i++){const angle=i*Math.PI/32,x=worldBrushPoint.x+radius*Math.cos(angle),y=worldBrushPoint.y+radius*Math.sin(angle),p=surface.sample(x,y);points.push(p?project(x,y,Math.max(p.z,p.submerged?p.waterLevel:p.z)*27+1):null);}
 for(let i=1;i<points.length;i++)if(points[i-1]&&points[i])line(points[i-1],points[i],worldBrushPlan?.error?'#f2867e':'#f2ce66',2);
}
function activeWorldSurface(){
 if(legacyRoadEditing||!state.worldTerrain||labSession&&!focusedLab())return null;
 if(surfaceSnapshot!==state.worldTerrain){surfaceSnapshot=state.worldTerrain;worldSurface=createWorldSurface(state);}
 return worldSurface;
}
function pickGroundWorld(px,py){
 for(let i=groundFaces.length-1;i>=0;i--){const f=groundFaces[i];if(f.world){const hit=pickWorldTriangle(f.world,f.points,px,py);if(hit){if(f.water){const bed=activeWorldSurface().sample(hit.x,hit.y);return {...hit,z:bed.z,water:true};}return hit;}}}
 return null;
}
function unproject(px,py,faces=pickFaces){for(let i=faces.length-1;i>=0;i--){const {points,cell}=faces[i];if(containsRoadPoint(points,px,py))return cell;}return {x:-1,y:-1};}
const roadChainEnabled=()=>isRoadTool(tool)&&roadChain&&!closedRoadMode()&&!freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const freeCurveEnabled=()=>isRoadTool(tool)&&freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const roadAnchorPoint=p=>{const k=id(p.x,p.y);return state.tiles[k]?.kind==='road'?roadPoint(state,k,N):{x:p.x+(Number.isFinite(p.subX)?(p.subX+.5)/4:.5),y:p.y+(Number.isFinite(p.subY)?(p.subY+.5)/4:.5)};};
function nearbyRoadNode(p,px,py,level){
 const candidates=[];
 for(let y=Math.max(0,p.y-2);y<=Math.min(N-1,p.y+2);y++)for(let x=Math.max(0,p.x-2);x<=Math.min(N-1,p.x+2);x++){
  const k=id(x,y),t=state.tiles[k];
  if(t.kind!=='road'||roadDeck(t)!==(t.elevation||0)+level*3)continue;
  const pt=roadPoint(state,k,N),[sx,sy]=project(pt.x,pt.y,roadDeck(t)*9);
  candidates.push({k,x,y,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5,px:sx,py:sy});
 }
 return closestRoadNode({x:px,y:py},candidates,12);
}
function pointerCell(e,startRoad=false){
 const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 // Construction targets the ground grid, inspection and demolition target visible geometry.
 // Expansion highlights are drawn above roofs, so their ground cells must take precedence.
 if(moduleBuild){
  const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);
  const allowed=new Set(option?.cells||[]);
  const hit=unproject(px,py,groundFaces.filter(f=>allowed.has(id(f.cell.x,f.cell.y))));
  if(hit.x>=0)return hit;
  return unproject(px,py,groundFaces);
 }
 // Starting a ramp snaps to any visible deck; finishing it only snaps to a
 // compatible height so a ground road can still pass beneath the elevated one.
 const deckHit=isRoadTool(tool)&&!roadParallel&&!freeCurveMode()&&(startRoad||brush)?unproject(px,py,deckFaces):null;
 if(deckHit&&deckHit.x>=0){
  const t=state.tiles[id(deckHit.x,deckHit.y)],level=roadBridge?0:brush?.level??roadLevel;
  if(startRoad||roadConvert||roadDeck(t)===(t.elevation||0)+level*3)return roadSnap==='fine'?{...deckHit,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5}:deckHit;
 }
 const p=unproject(px,py,tool==='inspect'||tool==='bulldoze'?pickFaces:groundFaces);
 if(isRoadTool(tool)&&roadParallel&&inside(p)){if(brush){const a=brush.from,dx=p.x-a.x,dy=p.y-a.y;return Math.abs(dx)>=Math.abs(dy)?{x:p.x,y:a.y}:{x:a.x,y:p.y};}return p;}
 if(isRoadTool(tool)&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&inside(p)){
  const o=origin(),z=heightAt(p.x,p.y),diff=(px-o.x)/(24*zoom),sum=((py-o.y)/zoom+z)/12;
  const world=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);
  const level=roadBridge?0:(brush?.level??roadLevel);
  if(freeCurveMode()&&brush?.curveStage===1){const x=Math.max(p.x,Math.min(p.x+.999999,world.x)),y=Math.max(p.y,Math.min(p.y+.999999,world.y));return {x:p.x,y:p.y,subX:(x-p.x)*4-.5,subY:(y-p.y)*4-.5};}
  if(roadNodeSnap&&!e.altKey&&!roadConvert&&!roadBridge){const node=nearbyRoadNode(p,px,py,level);if(node)return {x:node.x,y:node.y,subX:node.subX,subY:node.subY,snap:'node'};}
  const existing=state.tiles[id(p.x,p.y)];
  if(existing.kind==='road'&&(startRoad||roadConvert||roadDeck(existing)===(existing.elevation||0)+(roadBridge?0:(brush?.level??roadLevel)*3)))return {...p,subX:existing.roadAnchor?.[0]??1.5,subY:existing.roadAnchor?.[1]??1.5};
  const snap=(v,cell)=>Math.abs(v-cell-.5)<=.075?cell+.5:cell+(Math.max(0,Math.min(3,Math.floor((v-cell)*4)))+.5)/4;
  let x=snap(world.x,p.x),y=snap(world.y,p.y);
  if(brush&&isRoadTool(brush.kind)&&roadGuides&&!e.altKey&&!freeCurveMode()){
   const a=brush.from,ax=a.x+(a.subX+.5)/4,ay=a.y+(a.subY+.5)/4,dx=world.x-ax,dy=world.y-ay;
   if(e.shiftKey){if(Math.abs(dx)>=Math.abs(dy))y=ay;else x=ax;}
   else if(Math.abs(dx)>=Math.abs(dy)&&Math.abs(dy)<.19)y=ay;
   else if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dx)<.19)x=ax;
   else if(roadAngleSnap&&brush.mode==='diagonal'){const q=snapRoadDirection({x:ax,y:ay},{x,y});if(q.x>=0&&q.x<N&&q.y>=0&&q.y<N){x=q.x;y=q.y;}}
  }
  const cx=Math.floor(x),cy=Math.floor(y);return {x:cx,y:cy,subX:(x-cx)*4-.5,subY:(y-cy)*4-.5};
 }
 return p;
}
const heightAt=(x,y)=>x>=0&&y>=0&&x<N&&y<N?(state.tiles[id(x,y)].elevation||0)*9:0;
function localProject(x,y,z=0){return project(x,y,z+(pickCell?heightAt(pickCell.x,pickCell.y):0));}
function polygon(points,fill,stroke){if(pickCell)pickFaces.push({points,cell:pickCell});ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function tile(x,y,fill,stroke){const z=heightAt(x,y);polygon([project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)],fill,stroke);}
function block(x,y,dx,dy,z,c){
 const corners=[[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]],top=corners.map(p=>localProject(...p,z)),base=corners.map(p=>localProject(...p));
 const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
 for(const [i,d] of cameraFrontSides(rotation).entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
 polygon(top,c,'#64796c');
}
function line(a,b,c,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}
const facilityPalettes={
 park:{pad:"#a9bf8e",edge:"#91a47e",link:"#d9c9a7"},
 toolworks:{pad:'#b7c2ba',edge:'#858b7e',link:'#d3ccba'},machineworks:{pad:'#b8bdc5',edge:'#858b7e',link:'#d3ccba'},furnitureworks:{pad:'#c5b9a5',edge:'#858b7e',link:'#d3ccba'},precastworks:{pad:'#c7c3b6',edge:'#858b7e',link:'#d3ccba'},
 steelmill:{pad:'#b6b7ae',edge:'#858b7e',link:'#d3ccba'},refinery:{pad:'#bdc1b3',edge:'#858b7e',link:'#d3ccba'},sawmill:{pad:'#c1b89f',edge:'#858b7e',link:'#d3ccba'},foodplant:{pad:'#c3ccbc',edge:'#858b7e',link:'#d3ccba'},cementplant:{pad:'#c3bca9',edge:'#858b7e',link:'#d3ccba'},
 depot:{pad:'#b8bdb1',edge:'#859388',link:'#d1d6c8'},
 farm:{pad:'#b9b78c',edge:'#8d936a',link:'#d4c9a3'},forestry:{pad:'#a6bb9c',edge:'#728b70',link:'#c6d0b1'},
 mine:{pad:'#bcb9aa',edge:'#8d897b',link:'#d4c9b5'},coalmine:{pad:'#aab0a8',edge:'#707d74',link:'#c4c9bc'},ironmine:{pad:'#bfb3a3',edge:'#9a897b',link:'#dac5aa'},oilwell:{pad:'#c5bda8',edge:'#948b72',link:'#d8cfad'},
 factory:{pad:'#b0b2a4',edge:'#7a8377',link:'#d2ccaf'},
 power:{pad:'#c6bd9f',edge:'#908468',link:'#d9bc73'},
 water:{pad:'#a9c1bd',edge:'#718f92',link:'#83b1c2'},
 recycle:{pad:'#afc3aa',edge:'#728d73',link:'#d2d5b5'},
 firestation:{pad:'#c8b5aa',edge:'#9b796f',link:'#e5c4ad'},clinic:{pad:'#c0cec4',edge:'#8a9f91',link:'#e0e9dd'},police:{pad:'#b6c5cc',edge:'#7b929f',link:'#d5e0e2'}
};
function sidePoints(x,y,dx,dy,z,inset=0){
 const a=project(x+.5+dx*(.5-inset)-dy*(.5-inset),y+.5+dy*(.5-inset)+dx*(.5-inset),z);
 const b=project(x+.5+dx*(.5-inset)+dy*(.5-inset),y+.5+dy*(.5-inset)-dx*(.5-inset),z);
 return [a,b];
}
function drawFacilityPad(x,y,k){
 const cell=facilityView.cells.get(k);if(!cell)return;
 const palette=facilityPalettes[cell.kind]||facilityPalettes[catalog[cell.kind]?.family],z=heightAt(x,y);
 tile(x,y,palette.pad);
 for(const side of cell.sides){
  const {dx,dy,neighbor,entrance}=side;
  if(neighbor===null&&!entrance){const [a,b]=sidePoints(x,y,dx,dy,z+1,.045);line(a,b,palette.edge,1.1*zoom);continue;}
  const mid=project(x+.5+dx*.5,y+.5+dy*.5,z+1);
  const inner=project(x+.5+dx*.24,y+.5+dy*.24,z+1);
  line(inner,mid,palette.edge,5*zoom);line(inner,mid,palette.link,3*zoom);
  if(neighbor!==null){
   const other=heightAt(neighbor%N,Math.floor(neighbor/N));
   if(z>other){const low=project(x+.5+dx*.5,y+.5+dy*.5,other+1);line(mid,low,palette.edge,5*zoom);line(mid,low,palette.link,3*zoom);}
  }
 }
}
function drawFacilitySelection(){
 if(tool!=='inspect'||!selected||!inspectOpen)return;
 const cell=facilityView.cells.get(id(selected.x,selected.y));if(!cell)return;
 const group=facilityView.groups.get(cell.root);
 for(const k of group.members){
  const x=k%N,y=Math.floor(k/N),z=heightAt(x,y);
  for(const side of facilityView.cells.get(k).sides)if(side.neighbor===null){
   const [a,b]=sidePoints(x,y,side.dx,side.dy,z+2,.025);
   line(a,b,'#304f4099',4*zoom);line(a,b,'#f2dc91',2*zoom);
  }
 }
}
// Palette and screen-space widths are shared by deck, curb and picking.
const roadVisualWidth={road:13,street:16,avenue:22,citystreet:16,highway:25};
const ringWidth=roadHalfWidth.citystreet;
const roadMaterials={
 road:{surface:'#a69b80',edge:'#b5ab8c',grain:['#786b5140','#e2d6b04d']},
 street:{surface:'#686e70',edge:'#c1c0b3',grain:['#2a343933','#e2e4db24']},
 citystreet:{surface:'#515b60',edge:'#c2c4b9',grain:['#202a3138','#d8e0dd25']},
 avenue:{surface:'#59636a',edge:'#c1c5ba',grain:['#252f3838','#d8e0dd25']},
 highway:{surface:'#404950',edge:'#9ca6a3',grain:['#1e282e40','#d5dedb20']}
};
function materialGrain(sample,from,to,seed,material,count=14){
 if(zoom<1.05)return;
 for(const p of roadGrain(sample,from,to,seed,count)){
  const [x,y]=project(p.x,p.y,p.z);
  ctx.fillStyle=material.grain[p.light?1:0];
  ctx.fillRect(x,y,Math.max(.65,zoom*.55),Math.max(.65,zoom*.43));
 }
}
function bridgePier(x,y,bottom,top,wide){
 if(top-bottom<7)return;
 const r=wide?.16:.12,cap=wide?.25:.19;
 const at=(u,v,z)=>project(x+u,y+v,z);
 const old=pickCell;pickCell=null;
 polygon([at(-r,-r,bottom),at(r,-r,bottom),at(r,r,bottom),at(-r,r,bottom)],'#40534b44');
 polygon([at(r,-r,bottom),at(r,r,bottom),at(r,r,top-3),at(r,-r,top-3)],'#7c8a86');
 polygon([at(-r,r,bottom),at(r,r,bottom),at(r,r,top-3),at(-r,r,top-3)],'#a0aaa3');
 polygon([at(-cap,-cap,top-3),at(cap,-cap,top-3),at(cap,cap,top-3),at(-cap,cap,top-3)],'#b1b9b0');
 polygon([at(-cap,cap,top-3),at(cap,cap,top-3),at(cap,cap,top),at(-cap,cap,top)],'#78857f');
 pickCell=old;
}
let visualRings=new Map(),visualAccess=new Map();
function visualAccessFor(k,j){
 const key=Math.min(k,j)+':'+Math.max(k,j);
 if(visualAccess.has(key))return visualAccess.get(key);
 const h=roadClass(state.tiles[k])==='highway'?k:j,s=h===k?j:k,curve=accessCurve(state,h,s,N);
 if(!curve){visualAccess.set(key,null);return null;}
 const hp=roadPoint(state,h,N),sp=roadPoint(state,s,N);
 const sample=highwayAccessGeometry(hp,sp,{x:curve.x-hp.x,y:curve.y-hp.y},roadDeck(state.tiles[h])*9+1,roadDeck(state.tiles[s])*9+1,roadHalfWidth[roadClass(state.tiles[s])]);
 const v={h,s,sample};visualAccess.set(key,v);return v;
}
function paintRibbon(sample,from,to,extra,fill,shift=0){
 const world=sampledRibbon(sample,from,to,extra,24);
 const screen=world.map(v=>project(v[0],v[1],v[2]+shift));
 const old=pickCell;pickCell=null;polygon(screen,fill);pickCell=old;
 if(old&&!shift)for(let i=0;i<24;i++){
  const p=sample(from+(to-from)*i/24,extra),q=sample(from+(to-from)*(i+1)/24,extra);
  pickFaces.push({cell:old,points:[p.left,p.right,q.right,q.left].map(v=>project(...v))});
 }
}
function paintStripe(sample,from,to,offset,color,width=.8){
 ctx.beginPath();for(let i=0;i<=16;i++){const s=sample(from+(to-from)*i/16,0),p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.18);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(.55,width*zoom);ctx.stroke();
}
function ringSample(k,j){
 const ring=visualRings.get(k),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,anchor=roadPoint(state,k,N),other=roadPoint(state,j,N),z=roadDeck(state.tiles[k])*9+1;
 const start=Math.atan2(anchor.y-center.y,anchor.x-center.x),end=Math.atan2(other.y-center.y,other.x-center.x),delta=angleDelta(start,end);
 return (t,extra=0)=>circleSection(center,radius,start+delta*t,ringWidth,z,extra);
}
// Small deterministic scenery primitives; no simulation objects or hitboxes.
function roadShrub(x,y,z,r=.11){
 const p=project(x,y,z),q=project(x,y,z+2.4);
 ctx.fillStyle='#405d4c55';ctx.beginPath();ctx.ellipse(p[0],p[1],r*31*zoom,r*15*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#527b55';ctx.beginPath();ctx.ellipse(q[0],q[1],r*25*zoom,r*20*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#80a06b';ctx.beginPath();ctx.ellipse(q[0]-r*5*zoom,q[1]-r*5*zoom,r*13*zoom,r*10*zoom,0,0,Math.PI*2);ctx.fill();
}
function roadLamp(x,y,z,nx,ny){
 const p=project(x,y,z),q=project(x,y,z+12),r=project(x+nx*.12,y+ny*.12,z+12);
 line(p,q,'#596665',Math.max(.65,1.05*zoom));line(q,r,'#596665',Math.max(.65,1.05*zoom));
 const night=state.minute<360||state.minute>=1140;
 line(r,project(x+nx*.17,y+ny*.17,z+12),night?'#f8dea0':'#d7dfd8',Math.max(.8,1.7*zoom));
}
function drawRoundabout(k,road,overlayColor,pass){
 const ring=visualRings.get(k),anchor=roadPoint(state,k,N),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,z=roadDeck(state.tiles[k])*9+1;
 const base=pass==='base'||pass==='all',asphalt=pass==='asphalt'||pass==='all',marks=pass==='markings'||pass==='all';
 const arcs=[ring.next,ring.previous].map(j=>ringSample(k,j)),approaches=ring.external.map(j=>({j,sample:roundaboutApproach(center,radius,anchor,roadPoint(state,j,N),ringWidth,z,roadDeck(state.tiles[j])*9+1)}));
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 if(base||asphalt){
  const extra=base?.065:0,fill=base?'#b8bdae':overlayColor||roadMaterials[roadClass(state.tiles[k])].surface;
  // All ring halves meet at the exact same angular midpoint.
  for(const sample of arcs)paintRibbon(sample,0,.512,extra,fill);
  for(const {sample} of approaches)paintRibbon(sample,0,.52,extra,fill);
 }
 if(marks&&!overlayColor){
  const material=roadMaterials[roadClass(state.tiles[k])];
  arcs.forEach((sample,i)=>materialGrain(sample,0,.5,k*11+i,material));
  approaches.forEach(({sample},i)=>materialGrain(sample,0,.5,k*17+i,material));
  // Only the top ring node owns the island, so it never draws twice.
  if(anchor.y<center.y&&Math.abs(anchor.x-center.x)<.1){
   const old=pickCell;pickCell=null;
   const disk=(r,fill)=>polygon(Array.from({length:48},(_,i)=>{const angle=2*Math.PI*i/48;return project(center.x+r*Math.cos(angle),center.y+r*Math.sin(angle),z);}),fill);
   disk(radius-ringWidth-.07,'#b3bcab');disk(radius-ringWidth-.14,'#88a875');
   const count=ring.size===4?3:7,dist=radius-.61;
   for(let i=0;i<count;i++){const angle=2*Math.PI*i/count;roadShrub(center.x+dist*Math.cos(angle),center.y+dist*Math.sin(angle),z,.12);}
   if(ring.size!==4)roadShrub(center.x,center.y,z,.20);
   pickCell=old;
  }
  for(const sample of arcs){paintStripe(sample,0,.5,-(ringWidth-.035),'#d6dcd0',.65);const p=sample(0),q=sample(.5),arc=radius*Math.abs(angleDelta(Math.atan2(p.y-center.y,p.x-center.x),Math.atan2(q.y-center.y,q.x-center.x)));const start=approaches.length?Math.min(.5,.5*.30/Math.max(.001,arc)):0;if(start<.5)paintStripe(sample,start,.5,ringWidth-.035,'#d6dcd0',.65);}
  const sample=arcs[0],p=sample(.30),q=sample(.10),u=sample(.18);
  line(project(q.x,q.y,q.z+.3),project(p.x,p.y,p.z+.3),'#f2ebd7',1.15*zoom);
  for(const sign of [-1,1])line(project(p.x,p.y,p.z+.3),project(u.x+u.nx*.075*sign,u.y+u.ny*.075*sign,u.z+.3),'#f2ebd7',1.15*zoom);
  for(const {sample} of approaches){
   const s=sample(.42),p=project(s.x+s.nx*.19,s.y+s.ny*.19,s.z+.3),q=project(s.x-s.nx*.19,s.y-s.ny*.19,s.z+.3);
   line(p,q,'#f1e8d3',1.5*zoom);
  }
 }
 ctx.restore();
}
function drawRoad(x,y,k,road,overlayColor,pass='all'){
 if(visualRings.has(k)){drawRoundabout(k,road,overlayColor,pass);return;}
 const t=state.tiles[k],className=roadClass(t),half=roadHalfWidth[className],deck=roadDeck(t)*9+1;
 const anchor=roadPoint(state,k,N),neighbors=roadNeighbors(state,k,N).filter(j=>!buriedRoad(state.tiles[j]));
 const arms=neighbors.map(j=>({j,b:roadPoint(state,j,N),c:accessCurve(state,k,j,N),width:roadHalfWidth[roadClass(state.tiles[j])],z:roadDeck(state.tiles[j])*9+1,access:roadTransition(t,state.tiles[j])!=='through'?visualAccessFor(k,j):null,ring:visualRings.get(j)}));
 // Use persistent graph controls on the production road arms. The existing
 // special access/ring renderers keep their own paths during migration.
 for(const v of arms){const p=!v.access&&!v.ring&&storedRoadGeometry(state,k,v.j,N);if(p)v.sample=graphRoadSampler(p,half,v.width,deck,v.z);}
 const armSample=(v,t,extra=0)=>v.sample?v.sample(t,extra):section(anchor,v.b,v.c,t,half,v.width,deck,v.z,extra);
 const material=roadMaterials[className],color=overlayColor||material.surface,raised=raisedRoad(t),urban=!raised&&['street','citystreet','avenue'].includes(className),curb=raised?'#a4aea8':material.edge;
 const portals=roadNeighbors(state,k,N).filter(j=>buriedRoad(state.tiles[j]));
 const tapers=className==='highway'?arms.filter(v=>v.access?.h===k).map(v=>v.access.sample):[];
 const ordinary=arms.filter(v=>!v.access&&!v.ring),mainline=className==='highway'&&ordinary.length===2,corner=ordinary.length===arms.length?roadCorner(anchor,ordinary,half,deck,urban?.13:.06):null;
 const through=straightThrough(anchor,arms)&&!portals.length;
 const profile=roadProfile(t),median=className==='avenue'&&['green','physical'].includes(profile.median)&&urban&&through&&arms.every(v=>Math.abs(v.z-deck)<1e-8);
 function neighborMedian(j){
  const tile=state.tiles[j];if(roadClass(tile)!=='avenue'||raisedRoad(tile)||buriedRoad(tile)||roadProfile(tile).median!==profile.median)return false;
  const p=roadPoint(state,j,N),ns=roadNeighbors(state,j,N);
  return ns.every(n=>!visualRings.has(n)&&!buriedRoad(state.tiles[n])&&roadDeck(state.tiles[n])===roadDeck(tile))&&straightThrough(p,ns.map(n=>({b:roadPoint(state,n,N),c:accessCurve(state,j,n,N)})));
 }
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 function surface(extra,fill,shift=0,ground=false){
  const rounded=ground?null:corner;
  const polys=ordinary.map((v,i)=>{
   const from=rounded?.from[i]??0,to=.5+Math.min(.035,.015/Math.max(.1,Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)));
   if(v.sample&&!ground)return sampledRibbon(v.sample,from,to,extra,16);
   return ribbonHalf(anchor,v.b,v.c,half,v.width,ground?heightAt(x,y)+.3:deck,ground?heightAt(v.j%N,Math.floor(v.j/N))+.3:v.z,extra,from,to);
  });
  const hub=rounded?cornerRibbon(rounded,extra):junctionSurface(anchor,ordinary.length?ordinary:arms,half,ground?heightAt(x,y)+.3:deck,extra);if(hub.length>=3)polys.push(hub);
  ctx.beginPath();for(const poly of polys){if(poly.length<3)continue;const screen=poly.map(v=>project(v[0],v[1],v[2]+shift));screen.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();if(pickCell&&!ground&&!shift)pickFaces.push({points:screen,cell:pickCell});}
  ctx.fillStyle=fill;ctx.fill();
  if(!ground){
   for(const sample of tapers){
    const shape=accessTaper(anchor,sample,half,extra);
    polygon(shape.points.map(p=>project(p[0],p[1],p[2]+shift)),fill);
   }
   for(const j of portals){
    const b=roadPoint(state,j,N),d=Math.hypot(b.x-anchor.x,b.y-anchor.y)||1;
    const to=Math.min(.49,.37/d);
    paintRibbon((t,e)=>section(anchor,b,null,t,half,half,deck,deck,e),0,to,extra,fill,shift);
   }
  }
  if(!ground)for(const v of arms){
   if(v.access){const q=v.access;paintRibbon(q.sample,k===q.h?0:.49,k===q.h?.51:1,extra,fill,shift);}
   else if(v.ring){const center={x:v.ring.cx+.5,y:v.ring.cy+.5},radius=v.ring.size===4?1:2.08,sample=roundaboutApproach(center,radius,v.b,anchor,ringWidth,v.z,deck);paintRibbon(sample,.49,1,extra,fill,shift);}
  }
 }
 if((pass==='all'||pass==='base')&&raised){surface(.10,'#26382f28',0,true);bridgePier(anchor.x,anchor.y,heightAt(x,y),roadDeck(t)*9-2,className==='highway');surface(.055,'#626e69',-3);surface(.055,'#8d9b92',-1.5);}
 if(pass==='all'||pass==='base'){
  if(!raised&&!t.roadAnchor)for(const v of ordinary){
   const other=state.tiles[v.j],dx=v.b.x-anchor.x,dy=v.b.y-anchor.y;
   if(v.c||v.sample||other.roadAnchor||raisedRoad(other)||Math.abs(dx)+Math.abs(dy)!==1||v.z<=deck)continue;
   const sample=t=>section(anchor,v.b,null,t,half,v.width,deck,v.z);
   const old=pickCell;pickCell=null;
   for(const poly of slopeSkirts(sample,heightAt(x,y),corner?.from[ordinary.indexOf(v)]??0,.5,urban?.11:.07))polygon(poly.map(p=>project(...p)),'#8e9788');
   pickCell=old;
  }
  if(urban)surface(.13,'#c6c8bc');
  surface(urban?.035:.06,curb);
 }
 if(pass==='all'||pass==='asphalt')surface(0,color);
 if(pass!=='all'&&pass!=='markings'){ctx.restore();return;}
 if(!overlayColor&&labFull('roadDetail')){
  ordinary.forEach((v,i)=>materialGrain(t=>armSample(v,t),corner?.from[i]??0,.5,k*17+i,material,className==='road'?24:12));
  if(corner)materialGrain(t=>cornerSection(corner,t),0,1,k*19,material);
  // Concrete slab joints on continuous urban sidewalks. Keep them off
  // junctions and shoulders transitioning into different road classes.
  if(urban&&through&&zoom>=1.05)for(const v of ordinary){
   if(roadClass(state.tiles[v.j])!==className)continue;
   for(const t of [.18,.39]){
    const s=armSample(v,t);
    for(const sign of [-1,1]){
     const at=d=>project(s.x+s.nx*d*sign,s.y+s.ny*d*sign,s.z+.12);
     line(at(s.w+.04),at(s.w+.125),'#7d898066',Math.max(.5,.6*zoom));
    }
   }
  }
 }
 // Every marking is projected in the same world plane as its ribbon.
 // Half-edge patterns are mirrored across the midpoint; intersections are clear.
 function stripe(v,offset,from,to,paint,weight){
  if(to<=from)return;
  ctx.beginPath();const n=v.c||v.sample?12:1;
  for(let i=0;i<=n;i++){
   const s=armSample(v,from+(to-from)*i/n);
   const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);
   if(i)ctx.lineTo(...p);else ctx.moveTo(...p);
  }
  ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
 }
 // Dashed separator on the auxiliary shoulder, leaving the entry mouth clear.
 if(!overlayColor)for(const sample of tapers){
  const shape=accessTaper(anchor,sample,half);
  for(const [p,q] of [[-.41,-.32],[-.25,-.16],[.24,.33]])line(project(...shape.mark(p)),project(...shape.mark(q)),'#e3e1cf',Math.max(.55,.72*zoom));
 }
 if(!overlayColor)for(const [index,v] of arms.entries()){
  if(v.ring)continue;
  if(v.access){const q=v.access;if(k===q.h){paintStripe(q.sample,.12,.49,0,'#e5e1cf',.85);for(const d of [.16,.28,.40])paintStripe(q.sample,d,Math.min(.49,d+.05),-.10,'#d5d9cc',.6);}else paintStripe(q.sample,.54,.93,0,'#e5e1cf',.75);continue;}
  const highway=className==='highway'&&roadClass(state.tiles[v.j])==='highway',mixed=roadTransition(t,state.tiles[v.j])!=='through';
  const junction=!mainline&&(arms.length!==2||arms.some(e=>e.c));
  // Measure the clear region in world units so long bridge spans still get markings.
  const dist=Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)||1;
  const begin=corner?.from[index]??(junction?Math.min(.47,(half+(arms.length>=3?.13:.08))/dist):0);
  if(mixed){stripe(v,0,Math.max(begin,.17),.5,'#d6bd82',.8);continue;}
  if(className==='road')continue;
  if(urban&&ordinary.length>=3&&!v.c&&Math.abs(v.z-deck)<1e-8&&['street','citystreet','avenue'].includes(roadClass(state.tiles[v.j]))){
   const sample=t=>armSample(v,t);
   const crossing=zebraCrossing(sample,dist,Math.min(.37,(half+.11)/dist));
   if(crossing.length){const old=pickCell;pickCell=null;for(const poly of crossing)polygon(poly.map(p=>project(...p)),'#e6e5d6');if(!isOneWay(t)&&!isOneWay(state.tiles[v.j])&&profile.key!=='avenue-asymmetric'&&roadProfile(state.tiles[v.j]).key!=='avenue-asymmetric'){const bar=approachStopLine(sample,dist);if(bar.length)polygon(bar.map(p=>project(...p)),'#e5e5db');}pickCell=old;continue;}
  }
  if(isOneWay(t)){
   for(const offset of profile.lanesForward===3?[-.11,.11]:[0])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(profile.key==='avenue-asymmetric'&&t.roadFlow){
   const dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),same=t.roadFlow.out[0]===dx&&t.roadFlow.out[1]===dy||t.roadFlow.in[0]===dx&&t.roadFlow.in[1]===dy,sign=same?1:-1;
   stripe(v,-sign*.115,begin,.5,'#d9c18c',.85);for(let d=begin;d<.5;d+=.18)stripe(v,sign*.115,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(highway){
   stripe(v,-.025,begin,.5,'#d9c18c',.70);
   stripe(v,.025,begin,.5,'#d9c18c',.70);
   const six=profile.lanesForward===3&&roadProfile(state.tiles[v.j]).lanesForward===3;
   for(const offset of six?[-.27,-.135,.135,.27]:[-.17,.17])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.095),'#dce0d4',.7);
   if(!junction)for(const sign of [-1,1])stripe(v,sign*.37,begin,.5,'#b9c2bc',.65);
  }else if(median&&roadClass(state.tiles[v.j])==='avenue'){
   const sample=t=>armSample(v,t);
   const taper=!neighborMedian(v.j),old=pickCell;pickCell=null;
   polygon(medianHalf(sample,.055,taper).map(p=>project(...p)),'#bfc7b6');
   polygon(medianHalf(sample,.035,taper).map(p=>project(p[0],p[1],p[2]+.25)),profile.median==='green'?'#77946d':'#a7aba4');
   pickCell=old;
   for(const offset of [-.18,.18])for(let d=.04;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else{
   if(className==='avenue'&&roadClass(state.tiles[v.j])==='avenue')for(const offset of [-.18,.18])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
   if(className==='avenue'&&profile.median==='painted'){stripe(v,-.025,begin,.5,'#d9c18c',.65);stripe(v,.025,begin,.5,'#d9c18c',.65);}else for(let d=Math.max(begin,.08);d<.5;d+=.21)stripe(v,0,d,Math.min(.5,d+.10),'#e3e1cb',.75);
  }
 }
 if(corner&&!overlayColor){
  const curvedStripe=(offset,paint,weight,from=0,to=1)=>{
   ctx.beginPath();for(let i=0;i<=12;i++){const s=cornerSection(corner,from+(to-from)*i/12);const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
   ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
  };
  if(className==='highway'){curvedStripe(-.025,'#d9c18c',.70);curvedStripe(.025,'#d9c18c',.70);for(const sign of [-1,1]){curvedStripe(sign*.37,'#b9c2bc',.65);for(const offset of profile.lanesForward===3?[.135,.27]:[.17])curvedStripe(sign*offset,'#dce0d4',.7,.3,.7);}}
  else if(isOneWay(t)){for(const offset of profile.lanesForward===3?[-.11,.11]:[0])curvedStripe(offset,'#e0e2d8',.65,.3,.7);}
  else if(profile.key==='avenue-asymmetric'&&t.roadFlow){const v=arms[0],dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),sign=t.roadFlow.in[0]===-dx&&t.roadFlow.in[1]===-dy?1:-1;curvedStripe(-sign*.115,'#d9c18c',.85);curvedStripe(sign*.115,'#e0e2d8',.65,.3,.7);}
  else if(className!=='road'){curvedStripe(0,'#e3e1cb',.75,.33,.67);if(className==='avenue')for(const sign of [-1,1])curvedStripe(sign*.18,'#e0e2d8',.65,.3,.7);}
 }
 if(isOneWay(t)&&!overlayColor&&zoom>=.65&&(x+y)%2===0){
  const d=t.roadFlow.out,len=Math.hypot(...d)||1,ux=d[0]/len,uy=d[1]/len;
  for(const offset of profile.offsets){
   const p=(u,v)=>project(anchor.x+ux*u-uy*(offset+v),anchor.y+uy*u+ux*(offset+v),deck+.3);
   line(p(-.13,0),p(.13,0),'#e6e7df',Math.max(.7,.85*zoom));
   line(p(.13,0),p(.04,-.045),'#e6e7df',Math.max(.7,.85*zoom));line(p(.13,0),p(.04,.045),'#e6e7df',Math.max(.7,.85*zoom));
  }
 }
 // Lamp spacing is tied to world coordinates, never frame time. Keep
 // fixtures away from intersections, ramps, curves and underground roads.
 if(labFull('roadDetail')&&urban&&through&&!overlayColor&&zoom>=.65&&(x+y)%3===0){
  const v=arms[0],s=armSample(v,0),sign=(x+y)%2===0?1:-1;
  const old=pickCell;pickCell=null;
  roadLamp(anchor.x+s.nx*(half+.085)*sign,anchor.y+s.ny*(half+.085)*sign,deck,-s.nx*sign,-s.ny*sign);
  if(median&&profile.median==='green'&&arms.every(v=>roadClass(state.tiles[v.j])==='avenue')&&(x+y)%6===0)roadShrub(anchor.x,anchor.y,deck,.047);
  pickCell=old;
 }
 // Low parapets trace the real deck edge, not the parcel boundary.
 if(raised){
  const old=pickCell;pickCell=null;
  const rail=(sample,from,to)=>{
   const steps=8;
   for(const sign of [-1,1])for(let i=0;i<steps;i++){
    const p=sample(from+(to-from)*i/steps),q=sample(from+(to-from)*(i+1)/steps);
    const edge=(s,z)=>project(s.x+s.nx*(s.w+.035)*sign,s.y+s.ny*(s.w+.035)*sign,s.z+z);
    polygon([edge(p,.2),edge(q,.2),edge(q,2.2),edge(p,2.2)],'#919e99');
    line(edge(p,2.2),edge(q,2.2),'#d2d8cf',Math.max(.6,.8*zoom));
   }
  };
  if(ordinary.length<=2)for(const [i,v] of ordinary.entries())rail(t=>armSample(v,t),corner?.from[i]??0,.5);
  if(corner)rail(t=>cornerSection(corner,t),0,1);
  pickCell=old;
 }
 // Tunnel portal at the surface, visible even in normal view.
 for(const j of portals){const b=roadPoint(state,j,N),dx=b.x-anchor.x,dy=b.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,z=deck;
  const w=half+.105,position=Math.min(.37,d*.49),at=(side,height,depth=0)=>project(anchor.x+ux*(position+depth)-uy*side,anchor.y+uy*(position+depth)+ux*side,z+height);
  const old=pickCell;pickCell=null;
  for(const sign of [-1,1]){
   polygon([at(sign*w,0,-.29),at(sign*w,0),at(sign*w,8),at(sign*w,1.5,-.29)],'#85918a','#6c7972');
  }
  const arch=(width,top)=>[at(-width,0),at(width,0),at(width,top-2),at(width*.70,top),at(-width*.70,top),at(-width,top-2)];
  polygon(arch(w,8),'#adb7ad','#6c7972');
  polygon(arch(half,6.5),'#263035');
  line(at(-w*.70,8),at(w*.70,8),'#d1d5c8',Math.max(1,1.5*zoom));pickCell=old;
 }
 // Derived traffic control; nothing is persisted and no new toolbar button.
 const junction=trafficPool.forecast.controls.get(k);
 if(junction?.kind==="roundabout"&&!overlayColor){
  const next=roadPoint(state,junction.next,N),dx=next.x-anchor.x,dy=next.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
  const p=project(anchor.x+ux*.24,anchor.y+uy*.24,roadDeck(t)*9+2),q=project(anchor.x+ux*.06,anchor.y+uy*.06,roadDeck(t)*9+2);
  line(q,p,"#f0e8d0",Math.max(1,1.3*zoom));
  for(const sign of [-1,1])line(p,project(anchor.x+ux*.08-uy*.09*sign,anchor.y+uy*.08+ux*.09*sign,roadDeck(t)*9+2),"#f0e8d0",Math.max(1,1.3*zoom));
  for(const j of junction.external){const b=roadPoint(state,j,N),vx=b.x-anchor.x,vy=b.y-anchor.y,len=Math.hypot(vx,vy)||1,x=vx/len,y=vy/len,z=roadDeck(t)*9+2;
   const p=project(anchor.x+x*.38-y*.15,anchor.y+y*.38+x*.15,z),q=project(anchor.x+x*.38+y*.15,anchor.y+y*.38-x*.15,z);line(p,q,"#f1e8d3",Math.max(1,2*zoom));
  }
 }else if(junction&&!overlayColor){
  const phase=junction.kind==="signal"?signalPhase(junction,state.minute):junction.major;
  for(const [axis,approaches] of junction.axes.entries())for(const j of approaches){
   const p=roadPoint(state,j,N),dx=p.x-anchor.x,dy=p.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
   const x=anchor.x+ux*.34-uy*.23,y=anchor.y+uy*.34+ux*.23,z=roadDeck(t)*9+2;
   const base=project(x,y,z);
   if(junction.kind==="signal"){
    const top=project(x,y,z+8);
    line(base,top,'#354145',Math.max(1,1.4*zoom));
    ctx.fillStyle='#283438';ctx.fillRect(top[0]-2.6*zoom,top[1]-2.6*zoom,5.2*zoom,5.2*zoom);
    ctx.fillStyle=phase===axis?'#62d981':phase===-1?'#f5c867':'#eb635b';ctx.beginPath();ctx.arc(top[0],top[1],Math.max(1.3,1.8*zoom),0,Math.PI*2);ctx.fill();
   }else if(axis!==junction.major){
    const top=project(x,y,z+5);line(base,top,'#354145',Math.max(1,zoom));
    ctx.fillStyle='#f1e8d3';ctx.strokeStyle='#b45748';ctx.lineWidth=Math.max(.7,zoom);ctx.beginPath();ctx.moveTo(top[0]-2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0]+2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0],top[1]+2.5*zoom);ctx.closePath();ctx.fill();ctx.stroke();
   }
  }
 }
 ctx.restore();
}
function drawPedestrian(p){
 const za=heightAt(p.from%N,Math.floor(p.from/N)),zb=heightAt(p.to%N,Math.floor(p.to/N)),z=za+(zb-za)*p.alpha;
 const [x,y]=project(p.x,p.y,z+1);if(x<0||x>w||y<0||y>h+10)return;
 ctx.save();ctx.lineCap='round';line([x,y],[x+2*zoom,y],'#27383055',2*zoom);
 const step=Math.sin(p.alpha*18)*zoom;
 line([x,y-3*zoom],[x+step,y],'#384747',1.3*zoom);line([x,y-3*zoom],[x-step,y],'#384747',1.3*zoom);
 line([x,y-3*zoom],[x,y-7*zoom],p.color,3*zoom);
 ctx.fillStyle='#dbb99c';ctx.beginPath();ctx.arc(x,y-8*zoom,1.5*zoom,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawCar(car){
 const ringA=visualRings.get(car.from),ringB=visualRings.get(car.to);
 let sample=null,alpha=car.alpha,reverse=false;
 if(ringA&&ringB&&ringA.id===ringB.id){sample=ringSample(car.from,car.to);const s=sample(alpha),a=sample(Math.min(1,alpha+.001)),b=sample(Math.max(0,alpha-.001)),d=Math.hypot(a.x-b.x,a.y-b.y)||1;car={...car,x:s.x,y:s.y,dx:(a.x-b.x)/d,dy:(a.y-b.y)/d};sample=null;}
 else if(ringA||ringB){const ring=ringA||ringB,k=ringA?car.from:car.to,j=ringA?car.to:car.from;sample=roundaboutApproach({x:ring.cx+.5,y:ring.cy+.5},ring.size===4?1:2.08,roadPoint(state,k,N),roadPoint(state,j,N),ringWidth,roadDeck(state.tiles[k])*9+1,roadDeck(state.tiles[j])*9+1);reverse=!ringA;}
 else if(roadTransition(state.tiles[car.from],state.tiles[car.to])!=='through'){const q=visualAccessFor(car.from,car.to);if(q){sample=q.sample;reverse=car.from!==q.h;}}
 if(sample&&!car.nativeConnector){const s=sample(reverse?1-alpha:alpha),sign=reverse?-1:1;car={...car,x:s.x+s.nx*.07*sign,y:s.y+s.ny*.07*sign,dx:s.ny*sign,dy:-s.nx*sign};}
 if(buriedRoad(state.tiles[car.from])||buriedRoad(state.tiles[car.to]))return;
 const za=roadDeck(state.tiles[car.from])*9,zb=roadDeck(state.tiles[car.to])*9;
 const ground=za+(zb-za)*car.alpha;
 const halfL=.18,halfW=car.highway&&Math.min(roadProfile(state.tiles[car.from]).lanesForward,roadProfile(state.tiles[car.to]).lanesForward)===3?.05:car.avenue?.055:car.highway?.065:.075;
 const corner=(l,w,z)=>project(car.x+car.dx*l-car.dy*w,car.y+car.dy*l+car.dx*w,ground+z);
 const a=corner(-halfL,-halfW,4),b=corner(halfL,-halfW,4),c=corner(halfL,halfW,4),d=corner(-halfL,halfW,4);
 const base=[corner(-halfL,-halfW,0),corner(halfL,-halfW,0),corner(halfL,halfW,0),corner(-halfL,halfW,0)];
 const prev=pickCell;pickCell=null; // Cars do not intercept building or road selection.
 polygon(base,'#27383055');
 polygon([b,c,base[2],base[1]],'#4c5a58');
 polygon([c,d,base[3],base[2]],'#647371');
 polygon([a,b,c,d],car.color,'#53615c');
 const glass=halfW*.78;
 polygon([corner(-.055,-glass,4.4),corner(.07,-glass,4.4),corner(.07,glass,4.4),corner(-.055,glass,4.4)],'#607b80');
 for(const sign of [-1,1]){
  const front=corner(halfL,halfW*.65*sign,2.2),rear=corner(-halfL,halfW*.65*sign,2.2);
  ctx.fillStyle='#f4ebcb';ctx.fillRect(front[0]-.6*zoom,front[1]-.5*zoom,1.2*zoom,zoom);
  ctx.fillStyle='#ba6455';ctx.fillRect(rear[0]-.6*zoom,rear[1]-.5*zoom,1.2*zoom,zoom);
 }
 pickCell=prev;
}
function urbanMarkerHeight(k){const a=urbanAppearance(state,k);return a?a.height+16:42;}
function agedColor(hex,condition){
 const value=parseInt(hex.slice(1),16),f=Math.max(0,Math.min(1,(100-condition)/100));
 const rgb=[(value>>16)&255,(value>>8)&255,value&255];
 return '#'+rgb.map((v,i)=>Math.round(v*(1-f*.72)+[124,121,105][i]*f*.72).toString(16).padStart(2,'0')).join('');
}
// Stable cosmetic variation: no additional simulation or save fields.
function sceneryRandom(k,salt){let v=Math.imul(k+1,374761393)^Math.imul(salt+1,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967296;}
function tintTerrain(hex,amount){
 const n=parseInt(hex.slice(1),16),channel=s=>Math.max(0,Math.min(255,((n>>s)&255)+amount)).toString(16).padStart(2,'0');return '#'+channel(16)+channel(8)+channel(0);
}
const terrainColors=['#a8bf91','#a6bc8d','#a2b789','#9eb285','#98ad80','#92a67c','#8c9e76','#899673','#878f70','#898d76','#92937e','#9b9a88','#aaa99a'];
function landscapeTile(x,y,k,t,z,land,heat){
 const editing=!!brush||isRoadTool(tool)||tool==='footpath'||!!zones[tool]||tool==='flatten'||tool==='district'||tool==='bulldoze';
 const mesh=activeWorldSurface()?.cellTriangles(x,y);
 if(mesh){for(const world of mesh.triangles){
  const points=world.map(v=>project(v.x,v.y,v.z*27)),center=world.reduce((p,v)=>({x:p.x+v.x/3,y:p.y+v.y/3}),{x:0,y:0}),sample=activeWorldSurface().sample(center.x,center.y);
  const light=Math.round((sample.normal.x*.35-sample.normal.y*.45)*22);
  const base=mesh.material==='water'?'#a49b79':mesh.material==='sand'?'#d6c6a0':mesh.material==='forest'?'#98b182':terrainColors[Math.min(12,Math.max(0,Math.round(sample.z*3)))];
  polygon(points,heat||tintTerrain(base,light),undefined);groundFaces.push({...pickFaces[pickFaces.length-1],world});
 }
 for(const wall of mesh.walls||[]){const old=pickCell;pickCell=null;polygon(wall.map(v=>project(v.x,v.y,v.z*27)),'#9e9380','#817865');pickCell=old;}
 // Draw clipped horizontal water separately from the terrain. The picker
 // uses the visible water polygon, but returns the bed height for editing.
 for(const water of mesh.water){
  const points=water.map(v=>project(v.x,v.y,v.z*27));
  polygon(points,'#83aeb9',undefined);
  for(let i=1;i+1<water.length;i++)groundFaces.push({cell:{x,y},world:[water[0],water[i],water[i+1]],points:[points[0],points[i],points[i+1]],water:true});
 }
 return;}
 else{tile(x,y,heat||land,editing?'#85977d66':undefined);groundFaces.push(pickFaces[pickFaces.length-1]);}
 if(heat||t.kind||t.zone)return;
 const old=pickCell;pickCell=null;
 if(t.terrain==='water'){
  if(sceneryRandom(k,8)>.63&&zoom>.65){const u=.17+sceneryRandom(k,9)*.45,v=.2+sceneryRandom(k,10)*.55;line(project(x+u,y+v,z+.1),project(x+u+.22,y+v,z+.1),'#cee1df70',Math.max(.55,.65*zoom));}
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].terrain==='water')continue;
   const u=dx===1?1:0,v=dy===1?1:0;
   line(project(x+u,y+v,z+.2),project(x+(dx?u:1),y+(dy?v:1),z+.2),'#dce4d0a0',1.8*zoom);
  }
 }else if(t.terrain!=='forest'&&zoom>.8&&sceneryRandom(k,3)>.67){
  const u=.15+sceneryRandom(k,4)*.6,v=.15+sceneryRandom(k,5)*.6;
  line(project(x+u,y+v,z+.2),project(x+u+.09,y+v-.04,z+.2),t.terrain==='sand'?'#c0b28e70':'#788f6260',.9*zoom);
 }
 pickCell=old;
}
function scenicTree(x,y,k,salt,height=19,conifer=false){
 const old=pickCell;pickCell=null;
 const z=old?heightAt(old.x,old.y):0,at=(u,v,h)=>project(x+u,y+v,z+h);
 const radius=conifer?.17:.19,variation=Math.floor(sceneryRandom(k,salt)*12)-6;
 polygon([at(-.13,.03,.2),at(.21,.03,.2),at(.29,.18,.2),at(-.03,.18,.2)],'#425b3930');
 line(at(0,0,0),at(0,0,height*.55),'#82755b',Math.max(1,2.1*zoom));
 if(conifer){
  for(const [h,r] of [[height*.62,radius],[height*.82,radius*.75],[height,radius*.52]]){
   const apex=at(0,0,h),left=at(-r,r,h-height*.40),right=at(r,r,h-height*.40),back=at(r,-r,h-height*.40);
   polygon([apex,left,right],tintTerrain('#587b50',variation));polygon([apex,right,back],tintTerrain('#3e6544',variation));
  }
 }else{
  const top=at(0,0,height),left=at(-radius,0,height*.64),front=at(0,radius,height*.55),right=at(radius,0,height*.65),back=at(0,-radius,height*.72);
  polygon([top,left,front],tintTerrain('#80a065',variation));polygon([top,front,right],tintTerrain('#648b54',variation));polygon([top,right,back],tintTerrain('#51764b',variation));
 }
 pickCell=old;
}
function drawPark(x,y,k){
 tile(x,y,'#91ad79');
 urbanGroundRect(x+.06,y+.06,.88,.88,'#a9bf8e');
 urbanGroundRect(x+.44,y+.06,.12,.88,'#d9c9a7');
 urbanGroundRect(x+.06,y+.44,.88,.12,'#d9c9a7');
 for(const [i,u,v] of [[0,.22,.22],[1,.78,.22],[2,.22,.78],[3,.78,.78]])scenicTree(x+u,y+v,k,i,14+sceneryRandom(k,i)*5,i===2);
 const old=pickCell;pickCell=null;const z=heightAt(x,y);
 line(project(x+.34,y+.36,z+2),project(x+.60,y+.36,z+2),'#806b50',2*zoom);
 line(project(x+.64,y+.66,z+2),project(x+.64,y+.85,z+2),'#806b50',2*zoom);
 pickCell=old;
}
function drawParkModule(x,y,k,kind){
 const z=heightAt(x,y),at=(u,v,h=1)=>project(x+u,y+v,z+h);
 if(kind==='parkgarden'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#a9bf8e');
  for(const [i,u,v] of [[0,.24,.24],[1,.76,.24],[2,.24,.76],[3,.76,.76]]){scenicTree(x+u,y+v,k,i,15+i,false);urbanGroundRect(x+u-.07,y+v-.07,.14,.14,i%2?'#d4a6a1':'#e7d19b');}
 }else if(kind==='parkplaza'){
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d9c9b2');
  for(let u=.25;u<.8;u+=.2)line(at(u,.12),at(u,.88),'#bcb09b',.7*zoom);
  for(let v=.25;v<.8;v+=.2)line(at(.12,v),at(.88,v),'#bcb09b',.7*zoom);
  for(const u of [.20,.80])line(at(u,.24,2),at(u,.76,2),'#826d55',2.4*zoom);
 }else if(kind==='parkplayground'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#e1c28d');
  block(x+.22,y+.23,.22,.22,10,'#cf9d68');
  polygon([at(.22,.23,10),at(.44,.23,10),at(.44,.10,2),at(.22,.10,2)],'#739da8');
  for(const u of [.60,.83])line(at(u,.28),at(u,.28,11),'#857c6c',2*zoom);
  line(at(.60,.28,11),at(.83,.28,11),'#857c6c',2*zoom);
  line(at(.70,.28,11),at(.70,.28,4),'#777d73',zoom);
  line(at(.66,.28,4),at(.74,.28,4),'#b57554',2*zoom);
 }else{
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d5cbb5');
  polygon([at(.50,.12),at(.88,.50),at(.50,.88),at(.12,.50)],'#8c9e9b');
  polygon([at(.50,.22,2),at(.78,.50,2),at(.50,.78,2),at(.22,.50,2)],'#86bbc7');
  block(x+.45,y+.45,.10,.10,7,'#c6c9bd');
  for(const u of [-.08,.08])line(at(.50,.50,13),at(.50+u,.50,4),'#d2eaed',1.2*zoom);
 }
}
function urbanGroundRect(x,y,w,h,color){
 polygon([localProject(x,y,.5),localProject(x+w,y,.5),localProject(x+w,y+h,.5),localProject(x,y+h,.5)],color);
}
function drawUrbanFootprint(bounds,b,root){
 const {turn,x,y,w,h,world}=urbanFacadeFrame(bounds,urbanFront(state,root,roadCache).side);
 const at=(u,v,z=0)=>localProject(...world(u,v),z);
 const localSides=cameraFrontSides((rotation+turn)%4);
 const visible=(dx,dy)=>localSides.some(p=>p[0]===dx&&p[1]===dy);
 const volume=(u,v,dx,dy,z,c)=>{
  const corners=[[u,v],[u+dx,v],[u+dx,v+dy],[u,v+dy]],top=corners.map(p=>at(...p,z)),base=corners.map(p=>at(...p));
  const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
  for(const [i,d] of localSides.entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
  polygon(top,c,'#64796c');
 };
 const ground=(u,v,dx,dy,c)=>polygon([at(u,v,.5),at(u+dx,v,.5),at(u+dx,v+dy,.5),at(u,v+dy,.5)],c);
 const tree=(u,v,...args)=>scenicTree(...world(u,v),...args);
 const q=b.quality,d=b.density,industrial=b.urban==='industrial',res=b.urban==='residential';
 const a=urbanAppearance(state,root),v=a.variant,H=a.height,wear=a.condition,roof=agedColor(a.roof,wear);
 const c=color=>agedColor(color,wear),window=a.closed?'#4e544d':c(q===1?'#657b78':'#afd0d7');
 const garden=res&&d===1&&q===3,parking=!res&&(w*h>1||d===1&&b.retail);
 const inset=garden?.23:.10,front=parking?.23:inset;
 const X=x+inset,Y=y+inset,W=w-2*inset,D=h-inset-front;
 if(labFull('buildingDetail')&&!garden&&!parking)ground(x+w*.46,Y+D,w*.08,front-.015,c('#c9c7b7'));
 if(!labFull('buildingDetail')){volume(X,Y,W,D,H,roof);return;}
 // Setbacks are decoration only; all geometry fits inside the reserved footprint.
 if(garden){
  ground(x+.04,y+.04,w-.08,h-.08,c('#9ab58b'));
  ground(x+w*.46,y+h-.22,w*.08,.20,c('#d7c9b4'));
  for(const [i,dx] of [.15,w-.15].entries())tree(x+dx,y+h-.15,root,40+i,9+i*2,false);
 }else if(parking){
  ground(x+.05,y+h-.20,w-.10,.16,c('#858e88'));
  for(let p=.16;p<w-.1;p+=.24)line(at(x+p,y+h-.19,1),at(x+p,y+h-.05,1),c('#d6d9c9'),1.2*zoom);
 }
 volume(X,Y,W,D,H,roof);
 // Cladding, windows and entrances on both visible facades.
 const wallY=Y+D,wallX=X+W;
 const pitch=v===1?.21:.25;
 // Alternate facades are visible after rotating the camera.
 if(localSides.some(([dx,dy])=>dx<0||dy<0)){for(const [dx,dy] of localSides){if(dx===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(X,u,floor),at(X,u+.09,floor),window,2.8*zoom);}if(dy===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=X+.12;u<wallX-.13;u+=pitch)line(at(u,Y,floor),at(u+.09,Y,floor),window,2.8*zoom);}}}
 if(industrial){
  if(visible(0,1))for(let u=X+.10;u<wallX-.10;u+=pitch)line(at(u,wallY,7),at(u+.10,wallY,7),window,2.8*zoom);
  if(visible(0,1))for(let u=X+.13;u<wallX-.12;u+=.35)line(at(u,wallY,3),at(u,wallY,12),c('#738078'),1.3*zoom);
  if(q===1){for(let j=0;j<d;j++)volume(X+.10+j*W/(d+1),Y+.10,.10,.13,H+12,c('#969487'));}
  else if(q===2){for(let j=0;j<Math.min(3,d+1);j++)volume(X+.10+j*W/(d+2),Y+.12,.14,.19,H+4,c('#b9c0b3'));}
  else for(let j=0;j<3;j++)line(at(X+.10,Y+D*(.25+j*.22),H+1),at(wallX-.10,Y+D*(.25+j*.22),H+1),c('#668a9d'),2.7*zoom);
 }else{
  const floorStep=res?9:8;
  for(let floor=8;floor<H-2;floor+=floorStep){
   if(visible(0,1))for(let u=X+.12;u<wallX-.13;u+=pitch){
    line(at(u,wallY,floor),at(u+.09,wallY,floor),window,2.8*zoom);
    if(res&&d>1&&v===0)line(at(u-.02,wallY,floor-3),at(u+.11,wallY,floor-3),c('#d2d3c5'),1.8*zoom);
   }
   if(visible(1,0))for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(wallX,u,floor),at(wallX,u+.09,floor),window,2.8*zoom);
   if(visible(0,1)&&!res&&v===0)line(at(X+.06,wallY,floor-3),at(wallX-.06,wallY,floor-3),c('#d7dcd1'),1.1*zoom);
  }
  if(res&&d===1&&v!==1&&!garden){
   const mid=Y+D/2,peak=H+8;
   polygon([at(X,Y,H),at(wallX,Y,H),at(wallX,mid,peak),at(X,mid,peak)],c(v===0?'#9e7763':'#75877e'));
   polygon([at(X,mid,peak),at(wallX,mid,peak),at(wallX,wallY,H),at(X,wallY,H)],c(v===0?'#bc9076':'#97a69a'));
   if(visible(1,0))polygon([at(wallX,Y,H),at(wallX,mid,peak),at(wallX,wallY,H)],roof);
   if(visible(-1,0))polygon([at(X,Y,H),at(X,mid,peak),at(X,wallY,H)],roof);
  }else if(garden||d>1&&v===2){
   volume(X+W*.24,Y+D*.24,W*.52,D*.52,H+5,c('#d0d7c9'));
  }else if(d>1&&!res&&!b.retail){
   volume(X+W*.32,Y+D*.32,W*.36,D*.36,H+4,c('#a8b9bb'));
  }
  if(b.retail&&visible(0,1)){
   line(at(X+.06,wallY,7),at(wallX-.06,wallY,7),a.closed?'#77766a':c(['#d6b37a','#799ba7','#9cae81'][v]),3.4*zoom);
   if(v===0)for(let u=X+.13;u<wallX-.10;u+=.20)line(at(u,wallY,7),at(u+.055,wallY,7),c('#f4e5c9'),3.4*zoom);
  }else if(visible(0,1))line(at(X+W*.5,wallY,1),at(X+W*.5,wallY,6),c('#60776d'),3.5*zoom);
 }
 if(wear<=50&&visible(0,1)){
  line(at(X+W*.62,wallY,H*.63),at(X+W*.56,wallY,H*.40),c('#605e55'),1.1*zoom);
  line(at(X+W*.56,wallY,H*.40),at(X+W*.65,wallY,H*.25),c('#605e55'),1.1*zoom);
 }
 if(a.closed&&visible(0,1)){
  for(let u=X+.13;u<wallX-.12;u+=pitch)line(at(u,wallY,4),at(u+.10,wallY,10),'#82765f',2.4*zoom);
 }
}
const hudLevels=Array.from({length:7},(_,i)=>{const el=document.createElement('span');el.textContent=i===3?'0':i>3?'+'+(i-3):String(i-3);$('road-hud-levels').append(el);return el;});
function updateRoadHUD(p=null){
 const hud=$('road-build-hud'),visible=isRoadTool(tool)||tool==='footpath';hud.hidden=!visible;if(!visible)return;
 $('road-hud-tool').textContent=labels[tool];$('road-hud-level').textContent=roadParallel?'Parallel pair':roadBridge?'Bridge +'+roadLevel:roadLevel===0?'Ground':roadLevel>0?'+'+roadLevel+' · Elevated':roadLevel+' · Tunnel';
 hudLevels.forEach((el,i)=>el.dataset.active=String(i-3===roadLevel));
 $('road-hud-hint').textContent=freeCurveEnabled()?(brush?.curveStage===1?'2/3 · Click control point':brush?.curveStage===2?'3/3 · Click destination · Esc to cancel':'1/3 · Click start'):roadParallel?'Drag first road · second road follows at selected spacing':roadChainEnabled()?'Click start, then click each endpoint · Esc or right-click to stop':'PgUp / PgDn · Drag to build';
 const panel=$('road-hud-plan');panel.hidden=!p;hud.dataset.invalid=String(!!p?.error);if(!p)return;
 const metrics=$('road-hud-metrics');metrics.textContent='';
 if(brush&&isRoadTool(brush.kind)&&!p.closed&&p.cells.length>1){const a=roadAnchorPoint(brush.from),b=roadAnchorPoint(brush.to),dx=b.x-a.x,dy=b.y-a.y;metrics.textContent='Direct '+Math.hypot(dx,dy).toFixed(2)+' parcels · '+((Math.atan2(dy,dx)*180/Math.PI+360)%360).toFixed(1)+'°'+(brush.to.snap==='node'?' · Node snap':'');}
 $('road-hud-length').textContent=p.cells.length+' parcels'+(p.parallel?' · two roads':p.closed?(p.roundabout?' · roundabout':' · block'):'');$('road-hud-cost').textContent='$'+p.cost.toLocaleString('en-US');
 const profile=p.profile||[],graph=$('road-hud-profile');graph.hidden=profile.length<2;
 let detail=p.conversion?conversionNotice(p):p.error||'Ready to build';
 if(!p.error&&profile.length){
  const first=profile[0],last=profile.at(-1),rise=last.deck-first.deck,skips=profile.filter(v=>v.skip).length;
  detail=(p.bridge?'Bridge peak +'+(Math.max(...profile.map(v=>v.deck))-first.deck):rise>0?'Climb +'+rise:rise<0?'Descent '+rise:'Level deck')+' height units'+(skips?' · '+skips+' separated crossing(s)':'');
 }
 if(!p.error&&p.parallel)detail='Two roads · '+p.spacing+' parcel centerline spacing';
 if(!p.conversion&&!p.error&&p.ramps)detail+=' · '+p.ramps+' highway access';
 $('road-hud-detail').textContent=detail;
 if(!graph.hidden){
  const ground=profile.map(v=>state.tiles[v.k].elevation||0),deck=profile.map(v=>v.deck),lo=Math.min(...ground,...deck)-1,hi=Math.max(...ground,...deck)+1;
  const path=values=>values.map((v,i)=>(i?'L':'M')+(5+i*210/(values.length-1)).toFixed(1)+' '+(51-(v-lo)/(hi-lo)*46).toFixed(1)).join(' ');
  $('road-hud-ground').setAttribute('d',path(ground));$('road-hud-deck').setAttribute('d',path(deck));
 }
}
function renderSpatial(){
 const study=spatialStudy(),center=N/2,at=(x,y,z=0)=>project(center+x,center+y,z),depth=p=>cameraDepth(center+p[0],center+p[1],N,rotation);
 pickCell=null;pickFaces=[];groundFaces=[];deckFaces=[];
 // A true sampled terrain mesh with constant dimensions and fixed pixel resolution.
 const faces=study.faces.slice().sort((p,q)=>p.reduce((s,v)=>s+depth(v),0)-q.reduce((s,v)=>s+depth(v),0));
 for(const face of faces){const [p,q,r]=face,ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz)||1;const shade=Math.round((-.4*nx-.3*ny+.85*nz)/len*16);polygon(face.map(v=>at(...v)),tintTerrain('#a3b991',shade),labSettings.grid?'#75896c55':null);}
 if(labSettings.occupancy){
  const {flags,occupied}=study.occupancy,{side,step,size}=study;
  for(const k of occupied.slice().sort((a,b)=>depth([a%side,Math.floor(a/side)])-depth([b%side,Math.floor(b/side)]))){
   const x=-size/2+(k%side)*step,y=-size/2+Math.floor(k/side)*step,flag=flags[k];
   polygon([at(x,y,.7),at(x+step,y,.7),at(x+step,y+step,.7),at(x,y+step,.7)],flag===3?'#d65b52':flag===1?'#56788d':'#d4a85f',labSettings.grid?'#ffffff88':null);
  }
  return;
 }
 if(labShow('roads'))for(const points of study.roads){
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  // Draw fixed-width world-space ribbons, not screen-space lines.
  for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
   for(const [half,color,z] of [[SPATIAL_ROAD_HALF_WIDTH,'#c6c8bc',.2],[.27,'#505b60',.3]])polygon([at(p[0]+nx*half,p[1]+ny*half,z),at(q[0]+nx*half,q[1]+ny*half,z),at(q[0]-nx*half,q[1]-ny*half,z),at(p[0]-nx*half,p[1]-ny*half,z)],color);
   if(labFull('roadDetail'))for(let d=.15;d<len;d+=.36){const e=Math.min(len,d+.16);line(at(p[0]+dx*d/len,p[1]+dy*d/len,.45),at(p[0]+dx*e/len,p[1]+dy*e/len,.45),'#e4e4d8',Math.max(.7,zoom));}
  }
  ctx.restore();
 }
 if(labShow('buildings'))for(const v of study.buildings.slice().sort((p,q)=>depth([p.x+p.w/2,p.y+p.d/2])-depth([q.x+q.w/2,q.y+q.d/2]))){
  const x=center+v.x,y=center+v.y;block(x,y,v.w,v.d,v.height,v.color);
  if(labFull('buildingDetail'))for(const [dx,dy] of cameraFrontSides(rotation))for(let z=7;z<v.height-2;z+=8){if(dx)for(let p=.16;p<v.d-.1;p+=.32){const xx=x+(dx>0?v.w:0);line(project(xx,y+p,z),project(xx,y+p+.12,z),'#657c80',2.5*zoom);}else for(let p=.16;p<v.w-.1;p+=.32){const yy=y+(dy>0?v.d:0);line(project(x+p,yy,z),project(x+p+.12,yy,z),'#657c80',2.5*zoom);}}
 }
}
function render(){
 const roadControls=isRoadTool(tool)||tool==='footpath';
 for(const key of ['road-layout-label','road-snap-label','road-level-label'])$(key).hidden=!roadControls;
 $('district-controls').hidden=tool!=='district';
 $('road-convert-label').hidden=!isRoadTool(tool);
 $('road-chain').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||closedRoadMode()||freeCurveMode()||roadLevel!==0;
 const noFreeCurve=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||roadLevel!==0;
 document.querySelector('[data-road-shape="freecurve"]').disabled=noFreeCurve;$('road-mode').querySelector('option[value=freecurve]').disabled=noFreeCurve;
 $('road-parallel-options').hidden=!isRoadTool(tool)||!roadParallel;
 $('road-snap-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-level-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-layout-label').hidden=!roadControls||roadParallel;
 $('road-shapes').hidden=roadParallel;
 for(const b of document.querySelectorAll('[data-road-shape="rectangle"],[data-road-shape="roundabout"]'))b.disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(b.dataset.roadShape==='roundabout'&&tool==='highway');
 for(const value of ['rectangle','roundabout'])$('road-mode').querySelector('option[value='+value+']').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(value==='roundabout'&&tool==='highway');
 $('zoning-controls').hidden=!zones[tool];$('terrain-controls').hidden=tool!=='flatten';$('removal-controls').hidden=tool!=='bulldoze';$('terrain-radius').disabled=terrainMode==='level'||wallMode();$('terrain-strength').disabled=terrainMode==='level'||terrainMode==='excavateWater'||wallMode();
 updateRoadHUD();
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#d8e2d2';ctx.fillRect(0,0,w,h);
 if(spatialActive()){renderSpatial();return;}
 pickFaces=[];groundFaces=[];deckFaces=[];const roads=roadCache,cityStats=cityStatsCache;frameCars=labShow('traffic')&&labShow('roads')?trafficFrame(trafficPool,state.minute,N):[];const walkersByCell=new Map();for(const p of labShow('traffic')&&labShow('roads')?pedestrianFrame(trafficPool,state.minute):[]){const list=walkersByCell.get(p.cell)||[];list.push(p);walkersByCell.set(p.cell,list);}const carsByCell=new Map();for(const car of frameCars){if(car.nativeConnector)continue;if(!carsByCell.has(car.cell))carsByCell.set(car.cell,[]);carsByCell.get(car.cell).push(car);}
 // Clip traversal to a padded isometric viewport. Include tall buildings
 // and the frontmost parcel of merged lots even if the ground is offscreen.
 visualRings=detectRoundabouts(state,N);visualAccess=new Map();
 const raised=[],visible=[],surfaceRoads=[];const o=origin(),padX=120*zoom,padY=240*zoom;
 const minSum=Math.max(0,Math.floor((-o.y-padY)/(12*zoom))),maxSum=Math.min(2*N-2,Math.ceil((h-o.y+padY)/(12*zoom)));
 const minDiff=(-o.x-padX)/(24*zoom),maxDiff=(w-o.x+padX)/(24*zoom);
 for(let sum=minSum;sum<=maxSum;sum++)for(let x=Math.max(0,sum-N+1,Math.floor((sum+minDiff)/2));x<=Math.min(N-1,sum,Math.ceil((sum+maxDiff)/2));x++){
  const viewY=sum-x,world=cameraCell(x,viewY,N,-rotation);{const x=world.x,y=world.y;const k=id(x,y),t=state.tiles[k],z=heightAt(x,y);pickCell={x,y};visible.push({x,y,k,t,z});
  const level=t.elevation||0,variation=Math.floor(sceneryRandom(k,1)*9)-4;
  if(!activeWorldSurface())for(const [i,[dx,dy]] of cameraFrontSides(rotation).entries()){const other=heightAt(x+dx,y+dy);if(z<=other)continue;const [p,q]=sidePoints(x,y,dx,dy,z),[r,s]=sidePoints(x,y,dx,dy,other);polygon([p,q,s,r],tintTerrain(i?'#919c80':'#798773',variation));if(z-other>=18){const [u,v]=sidePoints(x,y,dx,dy,z-8);line(u,v,i?'#b2ac9280':'#a6a28c80',1.2*zoom);}}
  const base=t.terrain==='water'?'#84acb5':t.terrain==='sand'?'#d6c6a0':t.terrain==='forest'?(level>=8?'#899a75':'#98b182'):terrainColors[Math.min(12,level)];
  const land=tintTerrain(base,variation),heat=(overlay==='air'||overlay==='soil'||overlay.startsWith('resource'))?overlayCells.get(k)?.level.color:null;
  landscapeTile(x,y,k,t,z,land,heat);
  // Stone revetments follow parcel boundaries without taking building space.
  for(const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;
   const edge=retainingEdge(state,k,id(nx,ny));if(!edge?.built)continue;
   const other=heightAt(nx,ny);
   if(z<other||z===other&&t.terrain==='water')continue;
   const base=Math.min(z,other),top=z+1.4,[a,b]=sidePoints(x,y,dx,dy,top),[c,d]=sidePoints(x,y,dx,dy,base-(edge.shore?2:0));
   if(z>other&&cameraFrontSides(rotation).some(v=>v[0]===dx&&v[1]===dy)||edge.shore&&z===other){polygon([a,b,d,c],dx===1?'#858d8c':'#a1a5a0','#666e6c');for(let q=base+5;q<top-2;q+=6){const [u,v]=sidePoints(x,y,dx,dy,q);line(u,v,'#6f767777',.65*zoom);}}
   line(a,b,'#717b77',4*zoom);line(a,b,'#c8cbc0',2.1*zoom);
  }
  if(tool==='district'){const d=districtAt(state,k);if(d){tile(x,y,d.color+'66');for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].district!==d.id){const [a,b]=sidePoints(x,y,dx,dy,z+1,.025);line(a,b,d.color,2.5*zoom);}}}}
  if(labShow('roads')&&t.kind==='road'&&!buriedRoad(t)){const item={x,y,k,road:roadTypes[roadClass(t)]};if(raisedRoad(t))raised.push(item);else surfaceRoads.push(item);}
 }}
 // Terrain first, then all ground road material layers, then buildings.
 // This prevents a neighboring ground tile or curb from painting over asphalt.
 for(const pass of ['base','asphalt','markings']){if(labShow('roads'))drawNativeConnections(pass);for(const {x,y,k,road} of surfaceRoads){pickCell={x,y};drawRoad(x,y,k,road,overlayCells.get(k)?.level.color,pass);}}
 for(const {x,y,k,t,z} of visible){pickCell={x,y};const level=t.elevation||0;
  const root=urbanRoot(state,k),bounds=root!==null?urbanBounds(state,root):null;
  if(!labShow('buildings')&&(root!==null||t.kind&&t.kind!=='road'&&t.kind!=='footpath'))continue;
  if(!labShow('roads')&&t.kind==='footpath')continue;
  if(bounds&&bounds.lots.length>1){
   const b=catalog[state.tiles[root].kind];tile(x,y,b.density===1&&b.quality===3&&b.urban==='residential'?'#9db78d':zoneColors[b.urban]||'#a6b59e');
   const last=rotation===0?bounds.lots[bounds.lots.length-1]:bounds.lots.reduce((a,b)=>cameraDepth(a%N,Math.floor(a/N),N,rotation)>cameraDepth(b%N,Math.floor(b/N),N,rotation)?a:b);
   if(k===last){
    pickCell={x:root%N,y:Math.floor(root/N)};drawUrbanFootprint(bounds,b,root);
    if(closedBuilding(state,root)){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2,urbanMarkerHeight(root));ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
    const marker=overlayCells.get(root);if(marker){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2, urbanMarkerHeight(root));ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.stroke();}
   }
   continue;
  }
  if(t.kind==='road'){

   for(const car of (carsByCell.get(k)||[]).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation)))if(!raisedRoad(state.tiles[car.from])&&!raisedRoad(state.tiles[car.to]))drawCar(car);
   for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind==='footpath'){
   const center=project(x+.5,y+.5,z+1),links=walkingNeighbors(state,k);ctx.save();ctx.lineCap='round';
   if(!links.length){ctx.fillStyle='#d9c9a7';ctx.beginPath();ctx.arc(center[0],center[1],3*zoom,0,Math.PI*2);ctx.fill();}
   for(const j of links){const b=roadPoint(state,j,N),end=project((x+.5+b.x)/2,(y+.5+b.y)/2,(z+heightAt(j%N,Math.floor(j/N)))/2+1);line(center,end,'#9b947e',8*zoom);line(center,end,'#d9c9a7',6*zoom);if(state.tiles[j].kind==='road')line(end,project(b.x,b.y,heightAt(j%N,Math.floor(j/N))+1),'#d9c9a7',3*zoom);}
   ctx.restore();for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind){
   const v=t.kind;if(facilityView.cells.has(k))drawFacilityPad(x,y,k);else tile(x,y,t.zone?zoneColors[t.zone]:'#a6b59e');
   if(v==='park'){drawPark(x,y,k);}
   else if(catalog[v]?.parent==='park'){drawParkModule(x,y,k,v);}
   else if(catalog[v]?.urban){
    drawUrbanFootprint(bounds,catalog[v],k);
   }else if(['firestation','firebay','clinic','ward','police','patrol'].includes(v)){
    const main=['firestation','clinic','police'].includes(v),height=main?19:13;
    block(x+.10,y+.12,.8,.76,height,colors[v]);
    if(v==='clinic'||v==='ward'){
     line(localProject(x+.30,y+.5,height+1),localProject(x+.70,y+.5,height+1),'#b45f57',2.8*zoom);
     line(localProject(x+.5,y+.30,height+1),localProject(x+.5,y+.70,height+1),'#b45f57',2.8*zoom);
    }else{
     const accent=v==='firestation'||v==='firebay'?'#a95248':'#527c9a';
     block(x+.19,y+.25,.22,.32,height+4,accent);
     line(localProject(x+.47,y+.22,height+1),localProject(x+.47,y+.77,height+1),'#e4e5dc',1.6*zoom);
    }
   }else if(['depot','bulkstorage','grainstorage','oilstorage','timberstorage','goodsdepot'].includes(v)){
    if(v==='grainstorage'||v==='oilstorage'){
     for(const dx of [.16,.55]){block(x+dx,y+.25,.28,.47,v==='grainstorage'?26:15,colors[v]);block(x+dx+.025,y+.29,.23,.39,v==='grainstorage'?28:17,'#d6d5c6');}
    }else if(v==='bulkstorage'||v==='timberstorage'){
     block(x+.10,y+.12,.80,.76,3,'#b5b5a6');
     for(let i=0;i<3;i++)block(x+.15,y+.19+i*.22,.68,.13,v==='timberstorage'?7:10,v==='timberstorage'?'#947354':['#aba59a','#626f69','#af8973'][i]);
    }else{
     block(x+.10,y+.14,.80,.70,v==='depot'?18:23,colors[v]);for(let i=0;i<3;i++)block(x+.18+i*.23,y+.64,.17,.20,7,'#d3d4c6');
    }
   }else if(['toolworks','toolline','machineworks','machineline','furnitureworks','furnitureline','precastworks','precastline'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.10,y+.12,.78,.73,group==='machinery'?25:19,colors[v]);
    if(group==='machinery'||group==='tools'){
     block(x+.18,y+.22,.28,.28,group==='machinery'?29:22,'#a3a9a7');
     for(let i=0;i<3;i++)block(x+.21+i*.22,y+.68,.15,.12,7,'#73847f');
    }else if(group==='furniture'){
     for(let i=0;i<3;i++)block(x+.18,y+.65+i*.065,.58,.045,6,'#947455');
     block(x+.52,y+.18,.22,.24,22,'#d2c4aa');
    }else{
     for(let i=0;i<3;i++)block(x+.16+i*.23,y+.62,.17,.24,8,'#d0cdc1');
     block(x+.60,y+.17,.17,.20,25,'#a5aa9c');
    }
   }else if(['steelmill','blastfurnace','refinery','distillation','sawmill','sawline','foodplant','packline','cementplant','cementkiln'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.12,y+.12,.76,.72,group==='steel'?24:group==='fuel'?17:19,colors[v]);
    if(group==='steel'||group==='cement'){
     block(x+.62,y+.20,.16,.19,34,'#8d9089');
     block(x+.22,y+.28,.26,.28,group==='steel'?28:23,'#a4a89b');
     block(x+.22,y+.62,.42,.15,8,'#858b82');
    }else if(group==='fuel'){
     for(const dx of [.18,.53]){block(x+dx,y+.20,.25,.38,30,'#a6b2ad');block(x+dx+.025,y+.23,.20,.32,32,'#c1c8bc');}
     line(localProject(x+.30,y+.40,34),localProject(x+.66,y+.40,34),'#778d86',2.3*zoom);
    }else if(group==='lumber'){
     for(let i=0;i<3;i++)block(x+.16,y+.68+i*.055,.60,.04,7,'#977453');
    }else{
     block(x+.25,y+.20,.22,.26,22,'#e2dfc8');block(x+.60,y+.50,.18,.24,12,'#9eaaa0');
    }
   }else if(v==='farm'||v==='cropfield'){
    for(let i=0;i<5;i++){const y0=y+.12+i*.15;block(x+.10,y0,.80,.075,2,i%2?'#829956':'#a6b76d');}
    if(v==='farm'){block(x+.12,y+.12,.36,.35,15,'#b89872');block(x+.62,y+.13,.20,.22,17,'#bfc1ab');}
   }else if(v==='forestry'||v==='loggingplot'){
    if(v==='forestry'){block(x+.12,y+.13,.38,.34,14,'#ae9979');block(x+.54,y+.13,.32,.20,5,'#92765e');}
    for(const [dx,dy,h] of [[.26,.65,14],[.69,.66,19]]){block(x+dx-.035,y+dy-.035,.07,.07,6,'#897e65');const a=localProject(x+dx,y+dy,h),b=localProject(x+dx+.17,y+dy+.14,4),c=localProject(x+dx-.17,y+dy+.14,4),d=localProject(x+dx-.17,y+dy-.14,4);polygon([a,b,c],'#577e5f');polygon([a,c,d],'#75966d');}
   }else if(['mine','crusher','coalmine','coalshaft','ironmine','ironshaft','oilwell','oilpump'].includes(v)){
    block(x+.12,y+.14,.76,.72,7,colors[v]);
    if(v==='oilwell'||v==='oilpump'){
     block(x+.18,y+.22,.26,.30,20,colors[v]);block(x+.60,y+.57,.23,.26,13,'#84918a');
     line(localProject(x+.3,y+.36,22),localProject(x+.75,y+.35,17),'#5f6c64',3*zoom);
     line(localProject(x+.75,y+.35,17),localProject(x+.75,y+.35,7),'#5f6c64',1.5*zoom);
    }else{
     block(x+.16,y+.18,.32,.40,18,colors[v]);
     block(x+.60,y+.23,.20,.26,v==='mine'||v==='crusher'?13:28,'#858c81');
     block(x+.52,y+.63,.28,.18,10,v==='coalmine'||v==='coalshaft'?'#48534f':v==='ironmine'||v==='ironshaft'?'#ab8065':'#c5beae');
    }
   }else if(v==='solar'){
    block(x+.09,y+.12,.82,.76,3,'#b8bba6');
    for(const dx of [.15,.55]){
     const a=localProject(x+dx,y+.18,9),b=localProject(x+dx+.30,y+.18,9),c=localProject(x+dx+.30,y+.78,4),d=localProject(x+dx,y+.78,4);
     polygon([a,b,c,d],colors[v],'#c4d3d9');
     line(localProject(x+dx,y+.48,6.5),localProject(x+dx+.30,y+.48,6.5),'#9fb8c6',.8*zoom);
     line(localProject(x+dx+.15,y+.18,9),localProject(x+dx+.15,y+.78,4),'#9fb8c6',.8*zoom);
    }
   }else if(v==='pump'){
    block(x+.09,y+.12,.82,.76,4,'#b4c4bb');
    block(x+.17,y+.23,.39,.52,15,colors[v]);
    block(x+.63,y+.25,.16,.48,9,'#6c99ac');
    line(localProject(x+.48,y+.38,13),localProject(x+.72,y+.38,13),'#6c99ac',3*zoom);
   }else if(v==='reservoir'){
    block(x+.07,y+.09,.86,.82,6,'#c1c9b7');
    block(x+.15,y+.17,.70,.66,9,colors[v]);
    polygon([localProject(x+.21,y+.23,9.5),localProject(x+.79,y+.23,9.5),localProject(x+.79,y+.77,9.5),localProject(x+.21,y+.77,9.5)],'#72aabb','#bfd7da');
    for(const dy of [.38,.59])line(localProject(x+.28,y+dy,10),localProject(x+.72,y+dy,10),'#a5ced4',.8*zoom);
   }else if(v==='treatment'){
    block(x+.08,y+.1,.84,.80,4,'#a9bdb3');
    for(const dx of [.17,.55]){
     block(x+dx,y+.18,.27,.54,10,colors[v]);
     polygon([localProject(x+dx+.04,y+.23,10.5),localProject(x+dx+.23,y+.23,10.5),localProject(x+dx+.23,y+.67,10.5),localProject(x+dx+.04,y+.67,10.5)],'#709ba6','#e0e4da');
    }
   }else if(v==='rawyard'){
    block(x+.08,y+.12,.84,.76,3,'#b9b6a1');
    for(const [dx,dy] of [[.17,.23],[.48,.22],[.31,.55]])block(x+dx,y+dy,.23,.22,7,colors[v]);
   }else if(v==='processor'||v==='assembly'||v==='warehouse'){
    block(x+.09,y+.12,.82,.76,v==='assembly'?23:18,colors[v]);
    if(v==='processor'){block(x+.58,y+.24,.14,.20,30,'#888f95');block(x+.22,y+.28,.22,.30,24,'#8e9b9b');}
    if(v==='assembly')for(const dx of [.23,.47,.71])line(localProject(x+dx,y+.16,24),localProject(x+dx,y+.83,24),'#d9c8bb',1.2*zoom);
    if(v==='warehouse')for(const dx of [.25,.55])line(localProject(x+dx,y+.18,19),localProject(x+dx,y+.82,19),'#e3e3d6',1.2*zoom);
   }else if(v==='loadingdock'){
    block(x+.08,y+.12,.84,.76,4,'#bfc8bb');
    block(x+.12,y+.18,.32,.64,13,colors[v]);
    for(const dy of [.23,.53]){block(x+.52,y+dy,.27,.21,6,'#d0b78c');}
   }else if(v==='turbine'){
    block(x+.10,y+.13,.8,.74,16,colors[v]);
    block(x+.24,y+.28,.25,.36,23,'#9aa9a6');
    block(x+.58,y+.24,.18,.18,29,'#b1aaa1');
   }else{
    block(x+.10,y+.12,.8,.76,v==='water'?30:v==='factory'?24:16,colors[v]);if(['factory','power','incinerator'].includes(v))block(x+.60,y+.23,.16,.16,35,'#b1aaa1');
   }
   if(closedBuilding(state,k)){const [px,py]=localProject(x+.5,y+.5,catalog[v]?.urban?urbanMarkerHeight(k):42);ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
   if(overlay!=='none'&&overlay!=='traffic'&&overlayCells.has(k)){
    const marker=overlayCells.get(k),[px,py]=localProject(x+.5,y+.5,urbanMarkerHeight(k));
    ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.lineWidth=1.5*zoom;ctx.stroke();
   }else if(!labStaticAssets()&&(!active(state,k,roads)||(t.zone&&(cityStats.utilities.cells.get(k)?.service??0)<1)||(cityStats.wasteReport.cells.get(k)?.stock||0)>=6)){const [px,py]=localProject(x+.5,y+.5,35);ctx.fillStyle='#b76c48';ctx.beginPath();ctx.arc(px,py,3.5*zoom,0,Math.PI*2);ctx.fill();}
  }else if(t.zone){
   tile(x,y,overlayCells.get(k)?.level.color||zoneColors[t.zone]||'#a6b59e','#f4f5df');
   if(zoneStatus(state,k,cityStats,roads)?.code==='road'){const [px,py]=localProject(x+.5,y+.5,1);ctx.fillStyle='#a25739';ctx.fillRect(px-2*zoom,py-2*zoom,4*zoom,4*zoom);}
  }else if(t.terrain==='forest'&&labShow('vegetation')){
   const count=zoom<.7?1:2+(sceneryRandom(k,11)>.78?1:0);
   for(let i=0;i<count;i++){
    const u=[.25,.70,.43][i]+(sceneryRandom(k,12+i)-.5)*.13,v=[.22,.65,.44][i]+(sceneryRandom(k,16+i)-.5)*.13;
    scenicTree(x+u,y+v,k,20+i,14+sceneryRandom(k,24+i)*12,level>=5||sceneryRandom(k,28+i)>.52);
   }
  }
 }
 pickCell=null;
 for(const {x,y,k,road} of raised){
  drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
  const pt=roadPoint(state,k,N),c=project(pt.x,pt.y,roadDeck(state.tiles[k])*9+1),radius=(roadVisualWidth[roadClass(state.tiles[k])]/2+2)*zoom;
  const hit={cell:{x,y},points:[[c[0]-radius,c[1]-radius],[c[0]+radius,c[1]-radius],[c[0]+radius,c[1]+radius],[c[0]-radius,c[1]+radius]]};
  deckFaces.push(hit);pickFaces.push(hit);
 }
 for(const car of frameCars)if(car.nativeConnector||raisedRoad(state.tiles[car.from])||raisedRoad(state.tiles[car.to]))drawCar(car);
 if(focusedLab()&&labSettings.occupancy){ctx.save();ctx.globalAlpha=.45;for(const {x,y,k} of visible){const mask=roadMicroMask(state,k);if(!mask)continue;for(let i=0;i<16;i++)if(mask&(1<<i)){const u=x+(i%4)/4,v=y+Math.floor(i/4)/4,z=heightAt(x,y)+2;polygon([project(u,v,z),project(u+.25,v,z),project(u+.25,v+.25,z),project(u,v+.25,z)],'#5789bd','#f1f4f0');}}ctx.restore();}
 drawNativeParcels();drawNativeBuildings();if(labShow('roads')){drawNativeBridgePiers();for(const pass of ['base','asphalt','markings'])drawNativeConnections(pass,true);}if(labShow('roads'))drawNativeControls();drawNativeTunnelOverlay();drawLaneDiagnostic();drawGraphDiagnostic();drawNativePreview();drawNativeBuildingPreview();drawNativeParcelPreview();drawWorldBrush();
 // Below-ground view is a surface projection: avoids drawing tunnels over
 // unrelated lower screen parcels, and keeps the normal terrain picker.
 if(roadLevel<0&&labShow('roads')){ctx.save();ctx.setLineDash([5*zoom,4*zoom]);
  const seen=new Set();for(let k=0;k<state.tiles.length;k++){const t=state.tiles[k];if(!buriedRoad(t))continue;
   const a=roadPoint(state,k,N),p=project(a.x,a.y,(t.elevation||0)*9+3);
   for(const j of roadNeighbors(state,k,N)){const key=Math.min(k,j)+":"+Math.max(k,j);if(seen.has(key))continue;seen.add(key);
    const b=roadPoint(state,j,N),q=project(b.x,b.y,(state.tiles[j].elevation||0)*9+3);line(p,q,"#7060aa",Math.max(2,5*zoom));}
  }ctx.restore();
 }
 drawFacilitySelection();
 if(moduleBuild){const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);for(const k of option?.cells||[])tile(k%N,Math.floor(k/N),'#8bcaa477','#3a855b');}
 if(brush){
  const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);
  if(isRoadTool(brush.kind))updateRoadHUD(p);
  if(brush.curveStage===2){const a=roadAnchorPoint(brush.from),c=brush.options.curveControl,b=roadAnchorPoint(brush.to);const point=q=>project(q.x,q.y,heightAt(Math.floor(q.x),Math.floor(q.y))+4);ctx.save();ctx.setLineDash([4,4]);line(point(a),point(c),'#eacb80',1.4);line(point(c),point(b),'#eacb80',1.4);ctx.restore();const [sx,sy]=point(c);ctx.fillStyle='#eacb80';ctx.fillRect(sx-4,sy-4,8,8);}
  if(p.elevated){
   const pts=p.profile.map(c=>project(c.x+(c.anchor?(c.anchor[0]+.5)/4:.5),c.y+(c.anchor?(c.anchor[1]+.5)/4:.5),(p.tunnel?heightAt(c.x,c.y):c.deck*9)+3));
   for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],p.error?'#d35e54':p.tunnel?'#8f77db':'#fff',Math.max(3,6*zoom));
   // Mark endpoints and each change of slope; show the actual deck level.
   for(let i=0;i<pts.length;i++){
    const v=p.profile[i],before=p.profile[i-1],after=p.profile[i+1];
    if(i&&after&&v.deck-before.deck===after.deck-v.deck&&!v.skip)continue;
    const [px,py]=pts[i];ctx.save();ctx.font=Math.max(10,11*zoom)+'px system-ui';ctx.textAlign='center';
    const relative=v.deck-(state.tiles[v.k].elevation||0),label=(relative>0?'+':'')+relative;
    const width=ctx.measureText(label).width+10;ctx.fillStyle=p.error?'#91463e':'#26382f';ctx.fillRect(px-width/2,py-19*zoom,width,14*zoom);ctx.fillStyle='#fff';ctx.fillText(label,px,py-8*zoom);ctx.restore();
   }
   if(p.error)for(const c of p.cells)tile(c.x,c.y,'#d35e5433','#b5483c');
  }else{
  if((isRoadTool(brush.kind)||brush.kind==='footpath')&&p.cells.length>1&&!p.fine){
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const path of p.paths||[p.cells]){path.forEach((c,i)=>{const pt=project(c.x+.5,c.y+.5,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...pt);else ctx.moveTo(...pt);});if(p.closed)ctx.closePath();}ctx.strokeStyle=p.error?'#b5483c':'#ffffff';ctx.lineWidth=3*zoom;ctx.stroke();ctx.restore();
  }
  if(p.geometry?.length){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const e of p.geometry){for(let i=0;i<=12;i++){const v=cubicRoadPoint(e.points,i/12),q=project(v.x,v.y,v.z*27+4);if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);}}ctx.strokeStyle=p.error?'#b5483c':'#fff2bd';ctx.lineWidth=2.5*zoom;ctx.stroke();ctx.restore();}
  for(const c of p.crossings||[]){const q=project(c.point.x,c.point.y,c.point.z*27+5);ctx.save();ctx.beginPath();ctx.arc(q[0],q[1],6*zoom,0,Math.PI*2);ctx.fillStyle=c.type==='separated'?'#59a9c7':'#c64e42';ctx.fill();ctx.strokeStyle='#fff2d7';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();}
  for(const c of p.skipped||[])tile(c.x,c.y,'#72807825','#86928260');
  if(p.wallEdit)for(const e of p.edges){const x=e.a%N,y=Math.floor(e.a/N),dx=e.b%N-x,dy=Math.floor(e.b/N)-y,z=Math.max(heightAt(x,y),heightAt(e.b%N,Math.floor(e.b/N)))+3;const [a,b]=sidePoints(x,y,dx,dy,z);line(a,b,p.error||p.remove?'#d45f52':'#e8d49a',4*zoom);}
  for(const c of p.cells){
   if(p.wallEdit||p.fine&&!p.error)continue;
   const color=p.error?'#d35e5477':brush.kind==='district'?'#d9bb7588':brush.kind==='bulldoze'?'#d35e5477':brush.kind==='flatten'?(p.terrainMode==='excavateWater'?'#68b7d299':p.terrainMode==='reclaimLand'?'#c7b38199':'#f0d07b55'):brush.kind==='footpath'?'#d9c9a788':isRoadTool(brush.kind)?roadTypes[brush.kind].color+'a0':zoneColors[brush.kind]+'a0';
   tile(c.x,c.y,color,p.error?'#b5483c':'#fff');
   const target=p.targets?.[id(c.x,c.y)]??p.target;
   if(brush.kind==='flatten'&&!p.error&&Number.isFinite(target)&&heightAt(c.x,c.y)!==target*9){
    const z=target*9;
    polygon([project(c.x,c.y,z),project(c.x+1,c.y,z),project(c.x+1,c.y+1,z),project(c.x,c.y+1,z)],z>heightAt(c.x,c.y)?'#ffe6a24d':'#92c5da66',z>heightAt(c.x,c.y)?'#d99a37':'#629ab0');
    line(project(c.x+.5,c.y+.5,heightAt(c.x,c.y)),project(c.x+.5,c.y+.5,z),'#d99a37',1.5*zoom);
   }
  }
  if(p.fine&&!p.error){
   for(const {k,mask} of p.micro||[]){const x=k%N,y=Math.floor(k/N),z=heightAt(x,y)+2;for(let i=0;i<16;i++)if(mask&(1<<i)){
    const a=x+(i%4)/4,b=y+Math.floor(i/4)/4;polygon([project(a,b,z),project(a+.25,b,z),project(a+.25,b+.25,z),project(a,b+.25,z)],'#e5ce9077','#e5ce90');
   }}
   const anchors=new Map((p.anchors||[]).map(a=>[a.k,a.anchor]));
   ctx.save();ctx.beginPath();p.cells.forEach((c,i)=>{const k=id(c.x,c.y),a=anchors.get(k),pt=a?{x:c.x+(a[0]+.5)/4,y:c.y+(a[1]+.5)/4}:roadPoint(state,k,N),screen=project(pt.x,pt.y,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...screen);else ctx.moveTo(...screen);});ctx.strokeStyle='#fff';ctx.lineWidth=2*zoom;ctx.stroke();ctx.restore();
  }
 }
 }
 if(isRoadTool(tool)&&!roadParallel&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&hover&&inside(hover)){
  const x=hover.x,y=hover.y,z=heightAt(x,y)+3;
  for(let i=1;i<4;i++){line(project(x+i/4,y,z),project(x+i/4,y+1,z),'#f8faf399',.7);line(project(x,y+i/4,z),project(x+1,y+i/4,z),'#f8faf399',.7);}
  if(validRoadAnchor([hover.subX,hover.subY])){const p=project(x+(hover.subX+.5)/4,y+(hover.subY+.5)/4,z);ctx.beginPath();ctx.arc(...p,3.5,0,2*Math.PI);ctx.fillStyle='#fff2ad';ctx.fill();ctx.strokeStyle='#495b50';ctx.stroke();}
 }
 if(isRoadTool(tool)&&roadGuides&&(brush||hover)&&!roadConvert){
  const a=brush?.from||hover;
  if(inside(a)){
   const t=state.tiles[id(a.x,a.y)],p=t.kind==='road'?roadPoint(state,id(a.x,a.y),N):{x:a.x+(Number.isFinite(a.subX)?(a.subX+.5)/4:.5),y:a.y+(Number.isFinite(a.subY)?(a.subY+.5)/4:.5)};
   if(brush||t.kind==='road'){
    const z=heightAt(a.x,a.y)+3;
    ctx.save();ctx.setLineDash([5,5]);
    const spacing=roadGuideSpacing(guideDensity,roadHalfWidth[tool]||.27);
    for(const offset of brush?[0]:[-spacing,0,spacing]){
     const x=p.x+offset,y=p.y+offset;
     if(y>=0&&y<=N)line(project(Math.max(0,p.x-8),y,z),project(Math.min(N,p.x+8),y,z),'#ffffffb0',1);
     if(x>=0&&x<=N)line(project(x,Math.max(0,p.y-8),z),project(x,Math.min(N,p.y+8),z),'#ffffffb0',1);
    }
    ctx.restore();
    if(!brush){const [sx,sy]=project(p.x,p.y,z);ctx.save();ctx.font='11px system-ui';ctx.fillStyle='#26382f';ctx.fillRect(sx+8,sy-20,92,16);ctx.fillStyle='#fff';ctx.fillText('Guide '+spacing+' parcels',sx+12,sy-8);ctx.restore();}
   }
  }
 }
 for(const p of [selected,hover])if(p&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N){
  const k=id(p.x,p.y),lots=urbanLots(state,k);
  for(const j of lots.length?lots:[k])tile(j%N,Math.floor(j/N),p===hover?'#ffffff22':'#ffeb7833',p===hover?'#fff':'#e3a94d');
 }
 if(tool==='inspect'&&selected){const [px,py]=project(selected.x+.5,selected.y+.5,heightAt(selected.x,selected.y)+(state.tiles[id(selected.x,selected.y)].kind&&state.tiles[id(selected.x,selected.y)].kind!=='road'?42:5));ctx.beginPath();ctx.moveTo(px-5,py-8);ctx.lineTo(px+5,py-8);ctx.lineTo(px,py);ctx.closePath();ctx.fillStyle='#e3a94d';ctx.fill();}
}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);render();if(labSession)updateSpatialInfo();}
function updateMarket(){
 const balance=marketCache||marketBalance(state,cityStatsCache,operationsCache.totals);
 const c=balance.counts;const ledger=inventoryReport(state);const reserved=Object.values(ledger.reserve).reduce((n,v)=>n+v,0);const isolated=Object.values(ledger.stranded).reduce((n,v)=>n+v,0);$('inventory-summary').textContent=ledger.cells.size+' local inventories · '+reserved+' units in municipal reserve · '+isolated+' isolated units';
 $('market-summary').textContent=c.shortage+' shortages · '+c.blocked+' blocked · '+(c.full+c.surplus)+' surplus/full';
 $('market-revenue').textContent='Projected local sales $'+balance.projectedRevenue+' / day · Retail '+balance.retailUsed+'/'+balance.retailCapacity+' · Components already used today '+balance.constructionUsed;
 const trade=balance.householdTrade;
 $('household-market').textContent=trade?'Household forecast: $'+trade.spending+' · Food '+trade.products.food.sold+'/'+trade.products.food.need+' · Furniture '+trade.products.furniture.sold+'/'+trade.products.furniture.need:'Household forecast: no initialized households';
 $('household-market-limits').textContent=trade?'Unmet orders: '+['budget','access','capacity','stock'].map(key=>key+' '+(trade.products.food[key]+trade.products.furniture[key])).join(' · '):'';
 $('household-market-classes').replaceChildren(...Object.entries(trade?.classes||{}).map(([tier,row])=>{
  const tr=document.createElement('tr');
  for(const val of [tier,row.households,row.foodBought+'/'+row.foodNeed,row.furnitureBought+'/'+row.furnitureNeed,'$'+row.spending]){const td=document.createElement('td');td.textContent=val;tr.append(td);}return tr;
 }));
 const industry=industryCache||industryDiagnostics(state,cityStatsCache,operationsCache,balance);
 $('chain-rows').replaceChildren(...industry.chains.map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  const input=r.inputs.map(i=>i.perBatch+' '+i.name+(i.limited?' (short)':'')).join(' + ');
  const output=r.outputs.map(o=>o.perBatch+' '+o.name+(o.limited?' (storage)':'')).join(' + ');
  for(const value of [r.name,input,output,String(r.sites),r.batches+' / '+r.requested+' / '+r.nominal,r.status]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
 $('market-rows').replaceChildren(...Object.values(balance.rows).map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  for(const value of [r.name,r.stock+' / '+r.capacity+(r.stranded?' ('+r.stranded+' isolated)':''),String(r.supply),String(r.demand),String(r.used),String(r.projected),r.status,r.advice]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
}
$('market-open').onclick=()=>{updateMarket();$('market-panel').showModal();};
$('market-close').onclick=()=>$('market-panel').close();
function updateTaxPanel(){
 const rates=taxRates(state),last=state.lastBudget,forecast=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity);
 for(const zone of Object.keys(rates)){
  $('tax-'+zone).value=rates[zone];$('tax-value-'+zone).textContent=rates[zone]+'%';
  $('tax-collected-'+zone).textContent=last?.bySector?'$'+last.bySector[zone]:'—';
 }
 $('tax-forecast').textContent='Estimated daily taxes: $'+forecast.taxes+' · Upkeep $'+forecast.upkeep;
 $('tax-last').textContent=last?.bySector?'Last day: taxes $'+last.taxes+' · Upkeep $'+last.upkeep+' · Net '+(last.net>=0?'+$':'−$')+Math.abs(last.net)+' · Private sales $'+last.privateSales:'No completed fiscal day';
}
$('tax-open').onclick=()=>{updateTaxPanel();$('tax-panel').showModal();};
$('tax-close').onclick=()=>$('tax-panel').close();
const budgetLabels={residential:'Residential',commercial:'Commercial',industrial:'Industrial',power:'Electricity',water:'Water',waste:'Waste',fire:'Fire protection',health:'Healthcare',security:'Police',parks:'Parks',logistics:'Logistics',other:'Other',roads:'Roads',zoning:'Zoning',earthworks:'Earthworks'};
function budgetTab(show){
 $('budget-view').hidden=!show;$('tax-view').hidden=show;
 $('budget-tab').setAttribute('aria-pressed',String(show));$('tax-tab').setAttribute('aria-pressed',String(!show));
 if(show)updateBudgetPanel();
}
$('tax-tab').onclick=()=>budgetTab(false);$('budget-tab').onclick=()=>budgetTab(true);
function updateBudgetPanel(){
 const b=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity),money=n=>'$'+Math.round(n).toLocaleString(),signed=n=>(n<0?'−':'+')+money(Math.abs(n));
 $('budget-balance').textContent=money(state.money);$('budget-operating').textContent=signed(b.net);
 $('budget-next').textContent=money(b.closing);$('budget-week').textContent=money(b.sevenDay);
 $('budget-runway').textContent=b.runway===null?'Operating surplus or balanced budget':b.runway+' full days of funds at current deficit';
 $('budget-capital').textContent=money(b.capitalTotal);
 const row=values=>{const tr=document.createElement('tr');for(const v of values){const td=document.createElement('td');td.textContent=v;tr.append(td);}return tr;};
 $('budget-revenue-rows').replaceChildren(...Object.entries(b.revenue).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.taxes)]));
 $('budget-expense-rows').replaceChildren(...Object.entries(b.expenses).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.upkeep)]));
 $('budget-capital-rows').replaceChildren(...Object.entries(b.capital).filter(([,v])=>v>0).map(([k,v])=>row([budgetLabels[k],money(v)])));
 const history=(state.budgetHistory||[]).slice(-14).reverse();
 $('budget-history-rows').replaceChildren(...history.map(h=>row([h.day,money(h.opening),money(h.taxes),money(h.upkeep),money(h.capitalTotal),signed(h.cashChange),money(h.closing)])));
 $('budget-history-empty').hidden=history.length>0;
}
for(const zone of ['residential','commercial','industrial'])$('tax-'+zone).oninput=e=>{if(setTaxRate(state,zone,Number(e.target.value)))refresh();};
function marketTab(chains){
 $('market-balance-view').hidden=chains;$('market-chains-view').hidden=!chains;
 $('market-tab-balance').setAttribute('aria-pressed',String(!chains));$('market-tab-chains').setAttribute('aria-pressed',String(chains));
}
$('market-tab-balance').onclick=()=>marketTab(false);
$('market-tab-chains').onclick=()=>marketTab(true);
function refresh(){updateGraphDiagnostic();if(focusedLab()){if(sandboxMode)state.money=1e12;paused=true;overlay='none';overlayCells=new Map();roadCache=new Set();facilityView={cells:new Map(),groups:new Map()};$('inspector').hidden=true;render();return;}if(state.inventoryVersion!==1)initializeInventories(state);const a=stats(state),people=citizenSummary(state);cityStatsCache=a;roadCache=reachable(state);facilityView=facilityLayout(state);trafficPool=commuterPool(state);operationsCache=operationReport(state,a,trafficPool.productivity,roadCache);marketCache=marketBalance(state,a,operationsCache.totals);industryCache=industryDiagnostics(state,a,operationsCache,marketCache);if($('market-panel').open)updateMarket();if($('tax-panel').open){updateTaxPanel();if(!$('budget-view').hidden)updateBudgetPanel();}updateClock();$('employment-summary').textContent=people.employed+' / '+people.workers+' workers employed · '+people.averageCommute+' tiles average commute';const e=citizenEconomySummary(state);$('citizen-economy-summary').textContent='Residents: '+e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';$('citizen-finance-summary').textContent='Avg. income $'+e.averageIncome+'/day · Savings $'+e.averageSavings+' · '+e.financialStress+' in financial stress';const hh=householdSummary(state);$('household-summary').textContent=hh.households+' households · Rent $'+hh.rent+' / $'+hh.rentDue+' · '+hh.burdened+' behind on rent';const labor=laborMarket(state,roadCache);$('labor-summary').textContent='Jobs filled: '+Object.entries(labor.totals).map(([role,r])=>role+' '+r.filled+'/'+r.positions).join(' · ');$('qualification-summary').textContent='Qualified workers: '+Object.entries(labor.qualifications).map(([role,n])=>role+' '+n).join(' · ');const migration=migrationReport(state,a,roadCache),ledger=state.migration||{};$('migration-summary').textContent='Migration: +'+(ledger.arrivals||0)+' / −'+(ledger.departures||0)+' residents · '+(ledger.moves||0)+' household moves';$('migration-pressure').textContent=migration.reason+' · '+migration.starterBeds+' affordable beds · '+migration.openJobs+' open jobs';$('world-seed').textContent=state.seed+' · '+N+' × '+N+' tiles';$('utility-summary').textContent='Power delivered '+a.utilities.power.supplied+'/'+a.powerNeed+' · Water delivered '+a.utilities.water.supplied+'/'+a.waterNeed+' · Waste collection '+a.wasteReport.collected+'/'+a.wasteReport.need;$('lifecycle-summary').textContent='Buildings: '+a.deteriorating+' deteriorating · '+a.abandoned+' abandoned';$('environment-summary').textContent='Environment: '+a.pollution.polluted+' severe tiles · Wellbeing '+a.happiness+'% · Land '+a.neighborhood.averageLandValue+'/100';$('safety-summary').textContent='Fire '+a.emergency.fire.covered+'/'+a.emergency.fire.need+' · Health '+a.emergency.health.covered+'/'+a.emergency.health.need+' · Police '+a.emergency.security.covered+'/'+a.emergency.security.need;$('resource-summary').textContent='Coal '+(state.coal||0)+'/'+a.rawStorage.coal+' · Iron '+(state.iron||0)+'/'+a.rawStorage.iron+' · Oil '+(state.oil||0)+'/'+a.rawStorage.oil+' · Crops '+(state.crops||0)+'/'+a.rawStorage.crops+' · Timber '+(state.timber||0)+'/'+a.rawStorage.timber;$('product-summary').textContent='Products: '+Object.entries(a.productStorage).map(([key,cap])=>key+' '+(state[key]||0)+'/'+cap).join(' · ');$('production-summary').textContent='Production last day: '+(state.lastIndustry?.recipes?Object.entries(state.lastIndustry.recipes).filter(([,r])=>r.batches>0).map(([key,r])=>key+' '+Object.values(r.produced).reduce((n,v)=>n+v,0)).join(' · ')||'No production':state.lastIndustry?state.lastIndustry.produced+' materials':'No completed day');const consumption=state.lastIndustry?.consumption;$('consumption-summary').textContent=consumption?'Local consumption: '+['food','furniture','tools','machinery','fuel'].map(key=>key+' '+consumption.products[key].sold+'/'+consumption.products[key].need).join(' · ')+' · Construction components '+consumption.construction:'Local consumption: no completed day';$('household-consumption-summary').textContent=consumption?.householdTrade?'Household purchases $'+consumption.householdTrade.spending+' · Food '+consumption.householdTrade.products.food.sold+'/'+consumption.householdTrade.products.food.need:'Household purchases: no completed day';$('budget-summary').textContent='Upkeep $'+a.upkeep+'/day'+(state.lastBudget?' · Taxes $'+state.lastBudget.taxes+' · Last day '+(state.lastBudget.net>=0?'+$':'−$')+Math.abs(state.lastBudget.net):'');const detail=demandByTier(state,a,roadCache),d=detail.totals,g=growthSummary(state,a,roadCache);for(const [zone,rows] of Object.entries(detail.segments))for(const r of rows){const bar=$('demand-'+zone+'-'+r.tier),label=$('pressure-'+zone+'-'+r.tier);bar.style.width=r.pressure+'%';label.textContent=r.pressure;bar.parentElement.setAttribute('aria-label',zone+' tier '+r.tier+' demand '+r.pressure+' of 100');bar.parentElement.title='Target '+r.wanted+' · Capacity '+r.supply;}for(const [k,v] of Object.entries(d)){const bar=$('demand-'+k);bar.style.width=v+'%';bar.parentElement.setAttribute('aria-label',k+' demand '+v+'%');$('growth-'+k).textContent=g.zones[k].built+'/'+g.zones[k].total;}const notes=[];if(g.blocked.ready)notes.push(g.blocked.ready+' ready to develop');if(g.blocked.road)notes.push(g.blocked.road+' need road access');if(g.blocked.services)notes.push(g.blocked.services+' need more utilities');if(g.blocked.demand)notes.push(g.blocked.demand+' waiting for demand');if(g.blocked.population)notes.push(g.blocked.population+' waiting for residents');if(a.service<1&&a.buildings)notes.push('Utility shortage: check distance and supply capacity');if(a.pollution.polluted)notes.push(a.pollution.polluted+' heavily polluted tiles');if(a.wasteReport.backlog)notes.push(a.wasteReport.backlog+' garbage awaiting collection');if(consumption){for(const key of ['food','furniture','tools','machinery','fuel'])if(consumption.products[key].unmet>0)notes.push(key+' local demand unmet');}if(state.stone>=a.stoneStorage)notes.push('Stone storage full');for(const key of ['coal','iron','oil','crops','timber'])if(state[key]>=a.rawStorage[key])notes.push(key+' storage full');if(state.materials>=a.goodsStorage)notes.push('Goods storage full');for(const [key,cap] of Object.entries(a.productStorage))if(state[key]>=cap)notes.push(key+' storage full');$('growth-notes').textContent=(paused?'Simulation paused. ':'')+(notes.join(' · ')||'Paint zones along connected roads.');$('metrics').replaceChildren(...[['Funds','$'+Math.round(state.money).toLocaleString()],['People',state.pop],['Jobs',a.jobs],['Power',a.power+'/'+a.powerNeed],['Water',a.water+'/'+a.waterNeed],['Waste',a.wasteReport.backlog+' stored'],['Stone',state.stone+'/'+a.stoneStorage],['Goods',state.materials+'/'+a.goodsStorage],['Day',state.day]].map(([k,v])=>{const el=document.createElement('div');el.className='metric';const small=document.createElement('small'),b=document.createElement('b');small.textContent=k;b.textContent=v;el.append(small,b);return el;}));updateInspector(a);render();}
function updateClock(){
 const minute=state.minute??360,r=routineSummary(trafficPool,minute),traffic=trafficStatus(trafficPool,minute);trafficCache=traffic;updateOverlay();
 $('city-clock').textContent=clockLabel(minute);
 $('traffic-summary').textContent=r.roadTrips+' driving · '+r.walking+' walking · '+r.working+' working · '+r.shopping+' shopping';$('congestion-summary').textContent=traffic.congested+' congested tiles · '+Math.round(traffic.averageDelay)+' min avg. work delay · '+Math.round(traffic.productivity*100)+'% expected work efficiency';
}
function updateOverlay(){
 overlayCells=sampleOverlay(overlay,{state,traffic:trafficCache,pool:trafficPool,minute:state.minute??360,mode:overlayMode,utilities:cityStatsCache.utilities,waste:cityStatsCache.wasteReport,pollution:cityStatsCache.pollution,emergency:cityStatsCache.emergency,neighborhood:cityStatsCache.neighborhood,industry:industryCache,catalog,demandForLot:(zone,type)=>utilityDemand(zones[zone]?.building,type)});
 const legend=$('overlay-legend'),layer=overlayRegistry[overlay];legend.hidden=!layer;
 if(!layer)return;
 $('overlay-title').textContent=layer.name.toUpperCase();
 if(overlay==='traffic'){
  $('overlay-caption').textContent=overlayMode==='forecast'?'Expected vehicles per 15-minute interval':'Vehicles currently on each road tile';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.ratio>1).length+' / '+overlayCells.size+' roads above capacity';
 }else if(overlay==='residentWealth'){
  $('overlay-caption').textContent='Dominant resident income class, based on recent income and savings. Mixed ties are shown separately. Empty buildings are omitted.';
  const e=citizenEconomySummary(state);$('overlay-count').textContent=e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';
 }else if(overlay==='buildingCondition'){
  $('overlay-caption').textContent='Daily building condition and abandonment. Improve services and demand to reopen closed properties.';
  $('overlay-count').textContent=cityStatsCache.abandoned+' abandoned · '+cityStatsCache.deteriorating+' deteriorating';
 }else if(overlay==='urbanDensity'||overlay==='urbanQuality'){
  $('overlay-caption').textContent=overlay==='urbanDensity'?'Building density is independent of quality. Roads limit maximum density.':'Residential/commercial quality and industrial technology are independent of density.';
  $('overlay-count').textContent=overlayCells.size+' zoned building sites';
 }else if(overlay==='industryStatus'){
  $('overlay-caption').textContent='Production sites: road access, workforce, utilities, input and storage constraints. Forecasts use pooled city stocks.';
  const c=industryCache?.counts;$('overlay-count').textContent=c?c.ready+' ready · '+(c.offline+c.constrained+c.inputs+c.storage)+' limited sites':'No production sites';
 }else if(overlay.startsWith('resource')){
  $('overlay-caption').textContent=['resourceCrops','resourceTimber'].includes(overlay)?'Natural productivity of each parcel. Farming and forestry require suitable land; productivity does not deplete.':'Underground resource richness. Extraction requires a suitable site; surface terrain stays unchanged.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=25).length+' suitable land tiles · 25% minimum richness';
 }else if(overlay==='wellbeing'||overlay==='landValue'){
  const n=cityStatsCache.neighborhood;
  $('overlay-caption').textContent=overlay==='wellbeing'?'Local quality of life, based on services, environment, amenities and access.':'Relative desirability of developed and zoned lots (not a sale price).';
  $('overlay-count').textContent=overlay==='wellbeing'?'Resident-weighted wellbeing '+n.wellbeing+'/100':'Mean lot value '+n.averageLandValue+'/100';
 }else if(['fire','health','security'].includes(overlay)){
  const e=cityStatsCache.emergency[overlay];
  $('overlay-caption').textContent='Estimated service coverage and available response capacity; not live incidents.';
  $('overlay-count').textContent=e.covered+' / '+e.need+' demand covered · '+e.remaining+' spare';
 }else if(overlay==='air'||overlay==='soil'){
  const p=cityStatsCache.pollution;
  $('overlay-caption').textContent=overlay==='air'?'Current local emissions, reduced by distance and greenery.':'Persistent soil contamination; recovers gradually after emissions stop.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=50).length+' severely polluted tiles · Mean land index '+(overlay==='air'?p.meanAir:p.meanSoil)+'/100';
 }else if(overlay==='waste'){
  const report=cityStatsCache.wasteReport;
  $('overlay-caption').textContent='Building markers show projected garbage after the next daily collection.';
  $('overlay-count').textContent=report.collected+' / '+report.need+' collected · '+report.backlog+' stored';
 }else{
  const u=cityStatsCache.utilities[overlay]; // summary uses actual network allocation
  $('overlay-caption').textContent='Building markers show actual supply; roads and lots show coverage and spare capacity.';
  $('overlay-count').textContent=u.supplied+' / '+u.need+' units delivered · '+u.remaining+' spare';
 }
}
function setOverlay(key){
 overlay=overlayRegistry[key]?key:'none';$('overlay-select').value=overlay;
 $('overlay-mode').hidden=overlay!=='traffic';
 if(overlay!=='none'){
  const layer=overlayRegistry[overlay];
  $('overlay-swatches').replaceChildren(...layer.legend.map(l=>{const el=document.createElement('span'),swatch=document.createElement('i');swatch.style.background=l.color;el.append(swatch,document.createTextNode(l.label));return el;}));
 }
 updateOverlay();render();
}
$('overlay-select').onchange=e=>setOverlay(e.target.value);
$('overlay-mode').onchange=e=>{overlayMode=e.target.value;updateOverlay();render();};
function updateInspector(a=stats(state)){
 const panel=$('inspector'),data=tool==='inspect'&&selected?inspectTile(state,selected.x,selected.y,a,roadCache,operationsCache,industryCache):null;
 panel.hidden=tool!=='inspect'||!inspectOpen;
 if(panel.hidden){updateModulePanel(null);$('facility-parent').hidden=true;return;}
 if(!data){updateModulePanel(null);$('facility-parent').hidden=true;$('inspect-title').textContent='Select a building';$('inspect-status').textContent='Click any building, road, zone or terrain on the map.';$('inspect-rows').replaceChildren();return;}
 const clicked=id(selected.x,selected.y),selectedKey=urbanRoot(state,clicked)??clicked,owner=moduleOwner(state,selectedKey),complex=facilityView.cells.get(selectedKey);
 $('facility-parent').hidden=owner===null;
 if(complex)data.rows.push(['Complex footprint',facilityView.groups.get(complex.root).members.length+' tiles']);
 updateModulePanel(selectedKey);
 $('inspect-title').textContent=data.title;
 $('inspect-status').textContent=data.status;
 if(state.tiles[id(selected.x,selected.y)].kind==='road'){const k=id(selected.x,selected.y),live=trafficCell(state,k,trafficCache,trafficPool,state.minute),forecast=trafficCell(state,k,trafficCache,trafficPool,state.minute,'forecast');data.rows.push(['Current vehicles',String(live.count)],['Road capacity',String(live.capacity)],['Traffic',live.level.label],['Current load',Math.round(live.ratio*100)+'%'],['Forecast load',Math.round(forecast.ratio*100)+'%']);const c=trafficPool.forecast.controls.get(k);if(c)data.rows.push(['Intersection control',c.kind==='roundabout'?'Roundabout · counterclockwise':c.kind==='signal'?'Automatic traffic lights':'Yield / priority'],...(c.kind==='signal'?[['Signal phase',['East / west','North / south'][signalPhase(c,state.minute)]||'All red']]:[]));}
 $('inspect-rows').replaceChildren(...data.rows.flatMap(([key,value])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;return [dt,dd];}));
}
function updateModulePanel(parent){
 const options=parent===null?[]:moduleOptions(state,parent),panel=$('module-panel');
 panel.hidden=!options.length;
 const signature=JSON.stringify([parent,options,moduleBuild]);
 if(signature===moduleSignature)return;moduleSignature=signature;
 $('module-options').replaceChildren(...options.map(o=>{
  const b=document.createElement('button'),name=document.createElement('strong'),details=document.createElement('small');
  b.type='button';b.dataset.module=o.kind;b.disabled=!o.cells.length;
  b.setAttribute('aria-pressed',String(moduleBuild?.kind===o.kind&&moduleBuild?.parent===parent));
  name.textContent=o.name+' · $'+o.cost;
  details.textContent=[o.waste?'+'+o.waste+' waste capacity':'',o.power?'+'+o.power+' power capacity':'',o.water?'+'+o.water+' water capacity':'',o.processing?'+'+o.processing+' '+(o.recipe==='materials'?'stone/day':'batches/day'):'',o.stoneStorage?'+'+o.stoneStorage+' stone storage':'',o.goodsStorage?'+'+o.goodsStorage+' goods storage':'',o.dispatch?'+'+o.dispatch+' dispatch/day':'',o.fire?'+'+o.fire+' fire capacity':'',o.health?'+'+o.health+' health capacity':'',o.security?'+'+o.security+' police capacity':'',o.extraction?'+'+o.extraction+' max extraction/day':'',...Object.entries(o.rawStorage||{}).map(([key,cap])=>'+'+cap+' '+key+' storage'),...Object.entries(o.productStorage||{}).filter(([,cap])=>cap>0).map(([key,cap])=>'+'+cap+' '+key+' storage'),'+'+o.jobs+' jobs','$'+o.upkeep+'/day',o.powerUse+' power / '+o.waterUse+' water',o.cells.length+' available tiles'].filter(Boolean).join(' · ');
  b.append(name,details);b.onclick=()=>{moduleBuild={parent,kind:o.kind};say('Choose a highlighted expansion tile · Esc to cancel');updateModulePanel(parent);render();};return b;
 }));
 $('module-cancel').hidden=!moduleBuild;
}
$('facility-parent').onclick=()=>{if(!selected)return;const owner=moduleOwner(state,id(selected.x,selected.y));if(owner===null)return;selected={x:owner%N,y:Math.floor(owner/N)};moduleBuild=null;refresh();};
$('module-cancel').onclick=()=>{moduleBuild=null;say('Expansion cancelled');refresh();};
$('close-inspector').onclick=()=>{moduleBuild=null;inspectOpen=false;selected=null;refresh();};
function say(t){$('notice').textContent=t;}
const toolGroups={"roads":legacyRoadEditing?["citystreet","avenue","highway","footpath"]:["footpath"],"zones":["residential","commercial","industrial","district"],"services":["power","water","recycle","park","firestation","clinic","police"],"resources":["mine","coalmine","ironmine","oilwell","farm","forestry","depot"],"industry":["steelmill","refinery","sawmill","foodplant","cementplant","toolworks","machineworks","furnitureworks","precastworks"],"terrain":legacyRoadEditing?["flatten","bulldoze"]:["bulldoze"]};
let selectedGroup='roads';
function showToolGroup(group){selectedGroup=group;if(!legacyRoadEditing&&!labSession){$('world-brush-tools').hidden=group!=='terrain';if(group!=='terrain')setWorldBrush(false);}for(const el of document.querySelectorAll('[data-group]'))el.setAttribute('aria-pressed',String(el.dataset.group===group));for(const el of document.querySelectorAll('[data-tool]'))el.hidden=el.dataset.tool!=='inspect'&&!toolGroups[group]?.includes(el.dataset.tool);}
for(const el of document.querySelectorAll('[data-group]'))el.onclick=()=>{const group=el.dataset.group;showToolGroup(group);if(tool!=='inspect'&&!toolGroups[group].includes(tool))document.querySelector('[data-tool='+toolGroups[group][0]+']')?.click();};
$('city-details-toggle').onclick=()=>{const panel=$('city-details');panel.hidden=!panel.hidden;$('city-details-toggle').setAttribute('aria-expanded',String(!panel.hidden));};
$('city-details-close').onclick=()=>{$('city-details').hidden=true;$('city-details-toggle').setAttribute('aria-expanded','false');};
for(const [k,label] of Object.entries(labels)){if(!legacyRoadEditing&&(isRoadTool(k)||k==="flatten"))continue;const b=document.createElement('button');b.type='button';b.textContent=label;const small=document.createElement('small');small.textContent=k==='flatten'?'$'+EARTHWORK_COST+'/level':isRoadTool(k)?'$'+roadTypes[k].cost+'/tile':zones[k]?'$'+zones[k].cost+'/tile':catalog[k]?'$'+catalog[k].cost:'—';b.append(small);b.dataset.tool=k;b.classList.toggle('selected',k===tool);b.setAttribute('aria-pressed',String(k===tool));if(k==='inspect')b.setAttribute('aria-controls','inspector');b.onclick=()=>{setGraphSplitMode(false);tool=k;if((closedRoadMode()||freeCurveMode())&&(!isRoadTool(k)||k==='highway'&&roadMode==='roundabout')){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}refreshRoadProfiles();if(k==='district')refreshDistrictControls();document.querySelectorAll('[data-tool]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});brush=null;moduleBuild=null;inspectOpen=k==='inspect';if(k!=='inspect')selected=null;canvas.style.cursor=k==='inspect'?'pointer':'crosshair';if(catalog[k]?.resource){const r=catalog[k].resource;setOverlay('resource'+r[0].toUpperCase()+r.slice(1));}say(k==='inspect'?'Click a building, zone or terrain to inspect':k==='flatten'?'Drag from a reference elevation to level an area. Water and occupied tiles are protected.':zones[k]||isRoadTool(k)?'Click and drag to build or upgrade':catalog[k]?.parent?'Place beside a recycling center':label+' selected');refresh();};$('tools').append(b);}
if(!legacyRoadEditing)$('city-world-brush-slot').append($('world-brush-tools'));
showToolGroup(selectedGroup);
function refreshRoadProfiles(){
 const select=$('road-profile'),presets=Object.entries(roadProfilePresets).filter(([,p])=>p.family===tool);
 select.replaceChildren(new Option('Standard / unchanged','default'),...presets.map(([key,p])=>new Option(p.name,key)));
 if(!presets.some(([key])=>key===selectedRoadProfile))selectedRoadProfile='default';
 select.value=selectedRoadProfile;select.disabled=!presets.length;
}
refreshRoadProfiles();
$('road-profile').onchange=e=>{selectedRoadProfile=e.target.value;brush=null;say('Road profile · '+e.target.selectedOptions[0].textContent);render();};
$('terrain-mode').onchange=e=>{terrainMode=e.target.value;brush=null;say(wallMode()?'Drag an area to edit slope and shoreline edges':terrainMode==='level'?'Drag from a reference height':terrainMode==='excavateWater'?'Excavate unzoned land into water · drag to preview':terrainMode==='reclaimLand'?'Fill water with land · strength sets final height':'Drag the brush over land; release to apply');render();};
$('terrain-radius').onchange=e=>{terrainRadius=Number(e.target.value);brush=null;render();};
$('terrain-strength').onchange=e=>{terrainStrength=Number(e.target.value);brush=null;render();};
$('remove-filter').onchange=e=>{removalFilter=e.target.value;brush=null;say('Drag to preview removal');render();};
$('zone-density').onchange=e=>{zoneDensity=Number(e.target.value);if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('zone-layout').onchange=e=>{zoneFrontage=e.target.value==='frontage';if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('road-level').onchange=e=>setRoadLevel(Number(e.target.value));
$('road-snap').onchange=e=>{roadSnap=e.target.value;brush=null;say(roadSnap==='fine'?'Fine construction · 4 × 4 microgrid · drag from any highlighted point':'Parcel-center construction');render();};
function refreshDistrictControls(){
 const list=state.districts||[];if(!list.some(d=>d.id===selectedDistrict))selectedDistrict=list[0]?.id??null;
 const d=list.find(d=>d.id===selectedDistrict),select=$('district-select');
 select.replaceChildren(...(list.length?list.map(d=>{const o=document.createElement('option');o.value=String(d.id);o.textContent=d.name;return o;}):[new Option('No districts','')]));
 select.value=d?String(d.id):'';$('district-name').value=d?.name||'';$('district-density').value=String(d?.density||3);$('district-preserve').checked=!!d?.preserve;
 for(const key of ['district-name','district-density','district-preserve','district-delete'])$(key).disabled=!d;
}
$('district-new').onclick=()=>{selectedDistrict=districtCreate(state).id;districtErase=false;$('district-erase').checked=false;refreshDistrictControls();refresh();};
$('district-select').onchange=e=>{selectedDistrict=Number(e.target.value)||null;brush=null;refreshDistrictControls();render();};
$('district-name').onchange=e=>{districtUpdate(state,selectedDistrict,{name:e.target.value});refreshDistrictControls();refresh();};
$('district-density').onchange=e=>{districtUpdate(state,selectedDistrict,{density:Number(e.target.value)});refresh();};
$('district-preserve').onchange=e=>{districtUpdate(state,selectedDistrict,{preserve:e.target.checked});refresh();};
$('district-erase').onchange=e=>{districtErase=e.target.checked;brush=null;render();};
$('district-delete').onclick=()=>{if(selectedDistrict!==null&&confirm('Delete district boundaries and policies? Buildings will remain.')){districtDelete(state,selectedDistrict);refreshDistrictControls();refresh();}};
$('road-action').onchange=e=>{roadConvert=e.target.value==='convert';roadBridge=e.target.value==='bridge';roadParallel=e.target.value==='parallel';brush=null;if((closedRoadMode()||freeCurveMode())&&(roadConvert||roadBridge||roadParallel)){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}if(roadBridge){setRoadLevel(Math.max(1,roadLevel));say('Bridge · drag between two ground endpoints · both ramps included');}else{setRoadLevel(0);say(roadParallel?'Parallel pair · drag along one cardinal axis':roadConvert?'Choose road type and drag between existing road endpoints':'Build new road');}render();};
$('road-mode').onchange=e=>{roadMode=e.target.value;if(brush&&(isRoadTool(brush.kind)||brush.kind==='footpath'))brush=null;document.querySelectorAll('[data-road-shape]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.roadShape===roadMode)));say(roadMode==='freecurve'?'Free curve · click start, control and end':roadMode==='roundabout'?'Roundabout · drag from the island center for a small or large circle':roadMode==='rectangle'?'Block · drag between opposite corners': 'Road layout: '+e.target.selectedOptions[0].textContent+' · drag between endpoints');render();};
document.querySelectorAll('[data-road-shape]').forEach(b=>b.onclick=()=>{$('road-mode').value=b.dataset.roadShape;$('road-mode').dispatchEvent(new Event('change'));});
$('road-guides').onchange=e=>{roadGuides=e.target.checked;render();};
$('road-guide-density').onchange=e=>{guideDensity=Number(e.target.value);render();};
$('road-angle-snap').onchange=e=>{roadAngleSnap=e.target.checked;render();};
$('road-node-snap').onchange=e=>{roadNodeSnap=e.target.checked;render();};
$('road-chain').onchange=e=>{roadChain=e.target.checked;brush=null;render();};
 $('road-parallel-gap').onchange=e=>{parallelGap=Number(e.target.value);brush=null;render();};
 $('road-parallel-side').onchange=e=>{parallelSide=e.target.value;brush=null;render();};
 $('road-parallel-direction').onchange=e=>{parallelReverse=e.target.value==='opposite';brush=null;render();};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const inside=p=>p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2&&graphConnectMode){graphStart=null;graphPreview=null;graphEnd=null;say('Road cancelled');render();return;}
 if(e.button===2&&brush?.chain){const curve=!!brush.curveStage;brush=null;say(curve?'Curve cancelled':'Continuous road ended');refresh();return;}
 if(e.button===2||e.button===1||e.shiftKey&&!isRoadTool(tool)){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 if(spatialActive()){say('Spatial study is a read-only geometry experiment. Use the grid selector.');return;}
 if(activeWorldSurface()&&worldBrushActive){commitWorldBrush(e);return;}
 if(focusedLab()&&nativeParcelMode){handleNativeParcel(e);return;}
 if(focusedLab()&&nativeBuildingMode){handleNativeBuilding(e);return;}
 if(graphSplitMode){splitGraphAtPointer(e);return;}
 if(graphConnectMode){connectGraphAtPointer(e);return;}
 if(graphRemoveMode){removeGraphAtPointer(e);return;}
 if(focusedLab()){say('Choose Free road, Free curve or Remove link. Right drag to pan.');return;}
 if(freeCurveEnabled()){
  const p=pointerCell(e,!brush?.curveStage);if(!inside(p))return;
  if(!brush?.curveStage){
   if(separatedRoad(state.tiles[id(p.x,p.y)])){say('Choose a ground endpoint');return;}
   brush={from:p,to:p,kind:tool,mode:'diagonal',level:0,options:{roadProfile:selectedRoadProfile},chain:true,curveStage:1};say('Click a control point to set the bend');render();return;
  }
  if(brush.curveStage===1){
   const control={x:p.x+(p.subX+.5)/4,y:p.y+(p.subY+.5)/4};
   brush={...brush,mode:'freecurve',to:p,options:{...brush.options,curveControl:control},curveStage:2};say('Click the destination to build the curve');render();return;
  }
  const result=buildArea(state,brush.from,p,brush.kind,'freecurve',0,brush.options);
  if(result.error){say(result.error);render();return;}
  selected=p;brush=null;say('Curve built · $'+result.cost);refresh();return;
 }
 if(roadChainEnabled()){
  const p=pointerCell(e,!brush?.chain);if(!inside(p))return;
  if(!brush?.chain){brush={from:p,to:p,kind:tool,mode:roadMode,level:0,options:{roadProfile:selectedRoadProfile},chain:true};say('Start selected · click next endpoint');render();return;}
  if(p.x===brush.from.x&&p.y===brush.from.y){say('Choose another parcel for the next segment');return;}
  const b=buildArea(state,brush.from,p,brush.kind,brush.mode,0,brush.options);
  if(b.error){say(b.error);render();return;}
  const end=state.tiles[id(p.x,p.y)],anchor=roadSnap==='fine'?{subX:end.roadAnchor?.[0]??1.5,subY:end.roadAnchor?.[1]??1.5}:{};
  const next={x:p.x,y:p.y,...anchor};brush={...brush,from:next,to:next};selected=next;say('Segment built · $'+b.cost+' · click next endpoint');refresh();return;
 }
 const p=pointerCell(e,true);
 if(moduleBuild){if(!inside(p))return;const k=id(p.x,p.y),error=modulePlan(state,moduleBuild.parent,moduleBuild.kind,k);if(error){say(error);return;}
  const {parent,kind}=moduleBuild,err=place(state,p.x,p.y,kind,parent);
  if(err){say(err);return;}selected={x:parent%N,y:Math.floor(parent/N)};moduleBuild=null;say(catalog[kind].name+' added to facility');refresh();return;}
 if(tool==='inspect')inspectOpen=true;if(!inside(p)){if(tool==='inspect'){selected=null;refresh();}return;}selected=p;
 if(isRoadTool(tool)||tool==='footpath'||zones[tool]||tool==='flatten'||tool==='bulldoze'||tool==='district'){brush={from:p,to:p,kind:tool,mode:roadMode,level:roadLevel,options:zones[tool]?zoningOptions():tool==='flatten'?{...terrainOptions(),stroke:[p]}:tool==='bulldoze'?{filter:removalFilter}:tool==='district'?districtOptions():isRoadTool(tool)?{convert:roadConvert,bridge:roadBridge,roadProfile:selectedRoadProfile,parallel:roadParallel,parallelGap,parallelSide,parallelReverse}:null};canvas.setPointerCapture(e.pointerId);const b=plan(state,p,p,tool,roadMode,roadLevel,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):tool==='bulldoze'?removalNotice(b):tool==='flatten'?terrainNotice(b):labels[tool]+' · $'+b.cost));}
 else if(tool!=='inspect'){const err=place(state,p.x,p.y,tool);say(err||labels[tool]+' placed');}else say('Inspecting '+inspectTile(state,p.x,p.y).title);refresh();
});
canvas.addEventListener('pointermove',e=>{
 if(drag){pan.x+=e.clientX-drag.x;pan.y+=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};}
 else if(activeWorldSurface()&&worldBrushActive){previewWorldBrush(e);}
 else if(focusedLab()&&nativeParcelMode){previewNativeParcel(e);}
 else if(focusedLab()&&nativeBuildingMode==='place'){previewBuilding(buildingGroundPoint(e));}
 else if(graphConnectMode){previewNativeConnection(e);}
 else{hover=pointerCell(e);if(brush&&inside(hover)){brush.to=hover;if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level'){const stroke=brush.options.stroke,last=stroke.at(-1);if(last.x!==hover.x||last.y!==hover.y)stroke.push(hover);}const b=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):brush.kind==='bulldoze'?removalNotice(b):brush.kind==='flatten'?terrainNotice(b):labels[brush.kind]+' · '+b.changes.length+' tiles'+(b.ramps?' · '+b.ramps+' highway access connection(s)':'')+(b.fine&&!b.elevated?' · '+b.micro.reduce((n,r)=>n+r.mask.toString(2).replace(/0/g,'').length,0)+' microcells':'')+' · $'+b.cost));}}
 render();
});
canvas.addEventListener('pointerup',e=>{
 if(brush?.chain){drag=null;render();return;}
 if(brush){const p=pointerCell(e);if(inside(p)){if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level')brush.options.stroke.push(p);const b=buildArea(state,brush.from,p,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.wallEdit?b.edges.length+' wall edges '+(b.remove?'removed':'built')+' · $'+b.cost:b.districtEdit?b.changes.length+' district parcels updated':b.conversion?b.changes.length+' road parcels converted · $'+b.cost+(b.frontageLost?' · '+b.frontageLost+' buildings lost street access':''):brush.kind==='bulldoze'?b.changes.length+(b.filter==='zones'?' zones cleared':' objects removed')+(b.blocked?.length?' · '+b.blocked.length+' protected':'')+(b.failed?.length?' · '+b.failed.length+' blocked':''):b.changes.length+(brush.kind==='flatten'?' terrain tiles changed':zones[brush.kind]?' tiles zoned · buildings develop automatically':brush.kind==='footpath'?' pedestrian tiles built':' road tiles built')+(b.ramps?' · '+b.ramps+' automatic highway connection(s)':'')+' · $'+b.cost));selected=p;}else say('Construction cancelled');brush=null;}
 drag=null;refresh();
});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(brush?.chain&&event==='lostpointercapture'){drag=null;return;}if(brush)say('Construction cancelled');brush=null;drag=null;render();});
canvas.addEventListener('pointerleave',()=>{hover=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;render();});
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;const o=origin();zoom=Math.max(.45,Math.min(2.8,zoom*Math.exp(-e.deltaY*.001)));const n=origin();pan.x+=e.offsetX-(n.x+(e.offsetX-o.x)*zoom/old);pan.y+=e.offsetY-(n.y+(e.offsetY-o.y)*zoom/old);render();},{passive:false});
window.addEventListener('keydown',e=>{if(isRoadTool(tool)&&!e.target.matches?.('input,textarea')&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();setRoadLevel(roadLevel+(e.key==='PageUp'?1:-1));return;}if(e.target.matches?.('input,textarea,select'))return;if(e.key.toLowerCase()==='q'||e.key.toLowerCase()==='e'){e.preventDefault();rotateCamera(e.key.toLowerCase()==='q'?-1:1);return;}if(e.key==='Escape'){if((focusedLab()||!legacyRoadEditing)&&(worldBrushActive||nativeParcelMode||nativeBuildingMode||graphStart||graphConnectMode||graphRemoveMode||graphSplitMode)){setGraphSplitMode(false);say('Construction cancelled');render();return;}if(moduleBuild){moduleBuild=null;say('Expansion cancelled');}else if(brush){brush=null;say('Construction cancelled');}else{selected=null;inspectOpen=false;}refresh();return;}const d={w:[0,45],s:[0,-45],a:[45,0],d:[-45,0]}[e.key.toLowerCase()];if(d){pan.x+=d[0];pan.y+=d[1];render();}});window.addEventListener('resize',resize);
$('camera-left').onclick=()=>rotateCamera(-1);$('camera-right').onclick=()=>rotateCamera(1);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';refresh();};$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×';};
function save(){if(labSession){say('Lab is temporary. Use Capture PNG or return to your city.');return;}try{localStorage.setItem('citysim-v1',JSON.stringify(state));say('Town saved locally');}catch{say('Local storage unavailable');}}
$('save').onclick=save;$('reset').onclick=()=>{if(labSession){resetLab();return;}const seed=prompt('Enter a world seed, or leave blank for a random map. This replaces the local save.','');if(seed!==null){state=fresh(seed.trim()||randomSeed());state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);worldBrushLevel=null;setGraphSplitMode(false);selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;pan={x:0,y:0};zoom=1;save();refresh();}};
function labCamera(width=w,height=h){
 const view=allLabCases.find(v=>v.id===labCase)||allLabCases[0];
 $('lab-case-info').textContent=(allLabCases.indexOf(view)+1)+' / '+allLabCases.length+' · '+(view.notes||view.name);
 zoom=view.zoom*Math.min(width/1600,height/1000);
 const p=cameraPoint(view.x,view.y,0,rotation);pan={x:-(p.x-p.y)*24*zoom,y:height*.05-(p.x+p.y)*12*zoom};
}
function labClear(){selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;tool='inspect';document.querySelectorAll('[data-tool]').forEach(el=>{el.classList.toggle('selected',el.dataset.tool==='inspect');el.setAttribute('aria-pressed',String(el.dataset.tool==='inspect'));});}
function resetLab(restore=false){
 worldBrushLevel=null;setGraphSplitMode(false);
 const prepare=s=>{initializeInventories(s);syncCitizens(s);};state=focusedLab()?(sandboxMode?makeNativeSandbox(fresh):makeNativeConstructionLab(fresh,buildNativeConnection,place)):labFixture()===PLAYABLE_ROAD_LAB_ID?makePlayableRoadLab(fresh,buildArea,prepare):makeRoadLab(fresh,labFixture(),prepare);if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;if(sandboxMode&&restore)try{const saved=migrate(JSON.parse(localStorage.getItem(sandboxKey)));if(saved?.constructionLab&&saved.nativeRoadOnly)state=saved;}catch{}$('lab-fixture-label').textContent=sandboxMode?'SANDBOX · FREE CONSTRUCTION':'LAB · '+labFixture();paused=true;$('pause').textContent='Resume';roadLevel=$('lab-tunnels').checked?-1:0;$('road-level').value=String(roadLevel);state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);labClear();labCamera();refresh();setOverlay('none');updateSpatialInfo();if(sandboxMode){graphConnectMode=true;$('graph-connect').setAttribute('aria-pressed','true');say('Click start and end to build a road. Right drag to pan · wheel to zoom · Q/E to rotate.');render();}else say('Lab · '+labFixture()+' · fixed fixture');
}
function syncNativeDirection(){const disabled=$('native-deck-height').value!=='0'||nativeSection({section:$('native-cross-section').value}).median>0;$('native-direction').disabled=disabled;if(disabled)$('native-direction').value='both';}
$('native-direction').onchange=()=>{setGraphSplitMode(false);render();};
$('native-cross-section').onchange=()=>{syncNativeDirection();const was=graphConnectMode,curve=graphCurveMode;setGraphSplitMode(false);if(sandboxMode&&was){graphConnectMode=true;graphCurveMode=curve;$(curve?'graph-curve':'graph-connect').setAttribute('aria-pressed','true');}render();};
$('native-deck-height').onchange=()=>{$('native-cross-section').disabled=$('native-deck-height').value!=='0';syncNativeDirection();setGraphSplitMode(false);$('graph-curve').disabled=$('native-deck-height').value==='approach';render();};
function syncNativeRoadButtons(){$('native-direction-label').hidden=legacyRoadEditing&&!focusedLab();syncNativeDirection();$('native-section-label').hidden=legacyRoadEditing&&!focusedLab();$('native-deck-label').hidden=legacyRoadEditing&&!focusedLab();for(const key of ['graph-connect','graph-curve','graph-remove'])$(key).hidden=legacyRoadEditing&&!graphDiagnostic&&!focusedLab();$('graph-split').hidden=!graphDiagnostic&&!focusedLab();}
function enterLab(){
 if(labSession)return;
 $('sandbox-save').hidden=!sandboxMode;$('lab-exit').textContent=sandboxMode?'Stress Lab':nativeFocus?'Free construction':'Exit lab / City';$('lab-reset').textContent=sandboxMode?'Clear world':'Reset fixture';
 labSession={state,paused,pan:{...pan},zoom,overlay,roadLevel,rotation};rotation=0;updateCameraAngle();labCase=defaultLabCase;$('lab-case').value=labCase;$('lab-tunnels').checked=false;
 $('road-lab').hidden=false;$('lab-open').hidden=true;
 if(focusedLab()){$('lab-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=false;$('native-parcel-tools').hidden=false;$('native-building-tools').hidden=false;document.body.classList.add('native-construction-focus');for(const key of ['traffic','vegetation']){$('lab-layer-'+key).checked=false;$('lab-layer-'+key).disabled=true;}for(const key of ['graph-split','graph-connect','graph-curve','graph-remove'])$(key).hidden=false;$('pause').disabled=true;$('speed').disabled=true;$('lab-tunnels').disabled=true;}$('reset').disabled=true;$('save').disabled=true;resize();resetLab(true);
}
function leaveLab(){
 if(!labSession)return;setGraphSplitMode(false);
 const old=labSession;labSession=null;document.body.classList.remove('native-construction-focus');$('city-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=legacyRoadEditing||selectedGroup!=='terrain';$('native-parcel-tools').hidden=true;$('native-building-tools').hidden=true;for(const key of ['traffic','vegetation']){$('lab-layer-'+key).disabled=false;$('lab-layer-'+key).checked=labSettings[key];}syncNativeRoadButtons();$('pause').disabled=false;$('speed').disabled=false;$('lab-tunnels').disabled=false;state=old.state;paused=old.paused;pan=old.pan;zoom=old.zoom;roadLevel=old.roadLevel;rotation=old.rotation;updateCameraAngle();$('road-level').value=String(roadLevel);$('pause').textContent=paused?'Resume':'Pause';
 $('road-lab').hidden=true;$('lab-open').hidden=false;$('reset').disabled=false;$('save').disabled=false;labClear();resize();refresh();setOverlay(old.overlay);say('Returned to your city. Lab did not change your save.');
}
function labCapture(){
 if(!labSession)return null;
 const saved={w,h,zoom,pan:{...pan},hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan},minute=state.minute;
 try{
  w=1600;h=1000;canvas.width=w;canvas.height=h;ctx.setTransform(1,0,0,1,0,0);hover=null;selected=null;brush=null;graphStart=null;graphPreview=null;graphEnd=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;tool='inspect';overlay='none';roadLevel=$('lab-tunnels').checked?-1:0;if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;labCamera();render();
  return canvas.toDataURL('image/png');
 }finally{
  ({w,h,zoom,pan,hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan}=saved);state.minute=minute;resize();
 }
}
function labFilename(){return 'citysim-'+labFixture()+'-'+labCase.replace(/^(?:v[23456]|b1|s1|g1)-/,'')+($('lab-tunnels').checked?'-underground':'')+(rotation?'-rot'+rotation*90:'')+(spatialActive()?'-grid'+labSettings.divisions+'x'+labSettings.divisions+(labSettings.grid?'-lines':'')+(labSettings.occupancy?'-occupancy':''):'')+(['roads','buildings','traffic','vegetation'].filter(k=>!labShow(k)).map(k=>'-no-'+k).join(''))+(labSettings.roadDetail==='simple'?'-simple-roads':'')+(labSettings.buildingDetail==='simple'?'-simple-buildings':'')+(focusedLab()&&labSettings.occupancy?'-occupancy':'')+(focusedLab()&&graphDiagnostic?'-graph':'')+(laneDiagnostic?'-lanes':'')+'-0.13.81.png';}
$('lab-case').replaceChildren(...labGroups.map(({id,label,cases})=>{const group=document.createElement('optgroup');group.label=showLabHistory?id:label;group.append(...cases.map(v=>new Option(showLabHistory?v.name:v.name.replace(/^\d+ · /,''),v.id)));return group;}));
$('world-brush-active').onclick=()=>{const next=!worldBrushActive;setGraphSplitMode(false);setWorldBrush(next);worldBrushStatus(next?'Click ground to modify terrain':'Terrain brush ended');render();};
$('world-brush-sample').onclick=()=>{setGraphSplitMode(false);setWorldBrush(true);worldBrushSampling=true;worldBrushStatus('Click a reference height');render();};
for(const key of ['mode','radius','strength'])$('world-brush-'+key).oninput=()=>{if(worldBrushPoint)worldBrushPlan=planWorldBrush(state,brushOptions(worldBrushPoint));render();};
for(const key of ['zone-tool','build','remove'])$('native-parcel-'+key).onclick=()=>{
 const mode=nativeParcelMode===key?null:key;setGraphSplitMode(false);setNativeParcelMode(mode);
 parcelStatus(mode==='zone-tool'?'Point at a road · click to zone':mode==='build'?'Point at a lot · click to build':mode==='remove'?'Click a vacant lot to clear':'Zoning tool ended');render();
};
for(const key of ['zone','width','depth','side'])$('native-parcel-'+key).oninput=()=>{updateParcelPreview();render();};
for(const key of ['place','remove'])$('native-building-'+key).onclick=()=>{
 const mode=nativeBuildingMode===key?null:key;setGraphSplitMode(false);setNativeBuildingMode(mode);
 buildingStatus(mode==='place'?'Move over the ground · click to place':mode==='remove'?'Click a native building to demolish':'Building tool ended');render();
};
for(const key of ['kind','width','depth','angle','align'])$('native-building-'+key).oninput=()=>{if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('native-building-rotate').onclick=()=>{const el=$('native-building-angle');el.value=String(((Number(el.value)||0)+15)%360);if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('lane-toggle').onclick=()=>{laneDiagnostic=!laneDiagnostic;$('lane-toggle').setAttribute('aria-pressed',String(laneDiagnostic));const n=nativeLanes(state);if(laneDiagnostic&&n)say(n.lanes.size+' lanes · '+n.connections.length+' connectors · cyan/orange directions, yellow straight, purple left, green right');render();};
$('graph-toggle').onclick=()=>{graphDiagnostic=!graphDiagnostic;$('graph-toggle').setAttribute('aria-pressed',String(graphDiagnostic));syncNativeRoadButtons();setGraphSplitMode(false);updateGraphDiagnostic();render();};
$('graph-split').onclick=()=>{setGraphSplitMode(!graphSplitMode);say(graphSplitMode?'Click a road centerline to insert a persistent node':'Node split ended');render();};
$('graph-connect').onclick=()=>{const next=!graphConnectMode||graphCurveMode;setGraphSplitMode(false);graphConnectMode=next;$('graph-connect').setAttribute('aria-pressed',String(next));say(next?'Choose a ground point or road node':'Connection ended');render();};
$('graph-curve').onclick=()=>{const next=!graphCurveMode;setGraphSplitMode(false);graphCurveMode=next;graphConnectMode=next;$('graph-curve').setAttribute('aria-pressed',String(next));say(next?'Choose curve start, end and control point':'Curve ended');render();};
$('graph-remove').onclick=()=>{const next=!graphRemoveMode;setGraphSplitMode(false);graphRemoveMode=next;$('graph-remove').setAttribute('aria-pressed',String(next));say(next?'Click a native connection to remove it':'Removal ended');render();};
$('sandbox-save').onclick=()=>{if(!sandboxMode)return;try{localStorage.setItem(sandboxKey,JSON.stringify(state));say('Sandbox saved locally');}catch{say('Could not save sandbox locally');}};
$('lab-open').onclick=enterLab;$('lab-exit').onclick=()=>{if(nativeFocus){location.href=sandboxMode?'?lab=native':'./';return;}leaveLab();};$('lab-reset').onclick=()=>{if(sandboxMode&&!confirm('Clear the sandbox and start a new world?'))return;resetLab();if(sandboxMode)try{localStorage.removeItem(sandboxKey);}catch{}};
function selectLabCase(value){
 if(!allLabCases.some(v=>v.id===value)){$('lab-case').value=labCase;return;}
 const previous=labFixture();labCase=value;$('lab-case').value=value;
 if(labFixture()!==previous){resetLab();return;}if(labFixture()===URBAN_LAB_ID){state.minute=allLabCases.find(v=>v.id===labCase).minute;paused=true;$('pause').textContent='Resume';updateClock();}labClear();labCamera();render();
}
$('lab-case').onchange=e=>selectLabCase(e.target.value);
function stepLabCase(delta){const i=allLabCases.findIndex(v=>v.id===labCase);selectLabCase(allLabCases[(i+delta+allLabCases.length)%allLabCases.length].id);}
$('lab-prev').onclick=()=>stepLabCase(-1);$('lab-next').onclick=()=>stepLabCase(1);
$('lab-camera').onclick=()=>{rotation=0;updateCameraAngle();labClear();labCamera();render();};
$('lab-tunnels').onchange=e=>{roadLevel=e.target.checked?-1:0;render();};
for(const key of ['roads','buildings','traffic','vegetation']){
 $('lab-layer-'+key).onchange=e=>{labSettings[key]=e.target.checked;render();};
}
for(const [key,id] of [['roadDetail','lab-road-detail'],['buildingDetail','lab-building-detail']]){
 $(id).onchange=e=>{labSettings[key]=e.target.value;render();};
}
function updateSpatialInfo(){
 const active=spatialActive();$('lab-grid-size').disabled=!active;$('lab-grid-lines').disabled=!active;$('lab-occupancy').disabled=!active&&!focusedLab();$('lab-occupancy-legend').hidden=!active||!labSettings.occupancy;
 if(!active){$('lab-resolution-info').textContent=focusedLab()?'Native geometry · no road grid · fixed noon · simulation disabled':'Spatial resolution is tested in spatial-v1. Normal city road anchors remain 4 × 4.';return;}
 const s=spatialStudy();$('lab-resolution-info').textContent=s.divisions+' × '+s.divisions+' per parcel · '+s.cellCount.toLocaleString()+' microcells · '+s.faces.length.toLocaleString()+' triangles · mean anchor deviation '+s.roadError.toFixed(3)+' parcels · '+s.occupancy.roadCells+' road cells · '+s.occupancy.buildingCells+' building cells · '+s.occupancy.conflictCells+' conflicting cells · '+s.occupancy.sharedParcels+' shared parcels without conflicts';
}
$('lab-grid-size').onchange=e=>{labSettings.divisions=Number(e.target.value);updateSpatialInfo();render();};
$('lab-grid-lines').onchange=e=>{labSettings.grid=e.target.checked;render();};
$('lab-occupancy').onchange=e=>{labSettings.occupancy=e.target.checked;updateSpatialInfo();render();};
function benchKey(){return JSON.stringify([labCase,rotation,zoom,pan,w,h,labSettings,state.minute,paused,$('lab-tunnels').checked]);}
$('lab-benchmark').onclick=async()=>{
 if(!labSession)return;
 paused=true;$('pause').textContent='Resume';labClear();labCamera();render();
 const session=labSession,key=benchKey(),button=$('lab-benchmark'),status=$('lab-benchmark-result');
 button.disabled=true;status.textContent='Measuring 24 redraws…';
 const times=[],stamps=[];let cancelled=false;
 try{
  for(let i=0;i<27;i++){
   const stamp=await new Promise(resolve=>requestAnimationFrame(resolve));
   if(labSession!==session||benchKey()!==key){cancelled=true;break;}
   const start=performance.now();render();const elapsed=performance.now()-start;
   if(i>=3){times.push(elapsed);stamps.push(stamp);}
  }
  if(cancelled){status.textContent='Measurement cancelled: scene changed.';return;}
  const sorted=[...times].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1],mean=times.reduce((a,b)=>a+b,0)/times.length;
  const fps=1000*(stamps.length-1)/(stamps.at(-1)-stamps[0]);
  status.textContent=(spatialActive()?labSettings.divisions+' × '+labSettings.divisions+' grid · ':'')+canvas.width+' × '+canvas.height+' pixels · '+fps.toFixed(1)+' redraw FPS · '+mean.toFixed(2)+' ms CPU avg · '+p95.toFixed(2)+' ms CPU p95';
 }finally{button.disabled=false;}
};
// Prepare a real PNG file before the user presses Share, so the native
// share sheet is invoked within that second, direct user gesture.
let captureFile=null,captureUrl=null;
function clearCapture(){
 if(captureUrl)URL.revokeObjectURL(captureUrl);
 captureUrl=null;captureFile=null;$('lab-preview').removeAttribute('src');$('lab-download').removeAttribute('href');$('lab-share').disabled=true;
}
$('lab-capture').onclick=()=>{
 const png=labCapture();if(!png)return;
 clearCapture();
 const bytes=Uint8Array.from(atob(png.split(',')[1]),c=>c.charCodeAt(0));
 captureFile=new File([bytes],labFilename(),{type:'image/png'});
 captureUrl=URL.createObjectURL(captureFile);
 $('lab-preview').src=captureUrl;$('lab-download').href=captureUrl;$('lab-download').download=captureFile.name;
 $('lab-capture-name').textContent=captureFile.name;
 let supported=false;try{supported=!!navigator.share&&!!navigator.canShare?.({files:[captureFile]});}catch{}
 $('lab-share').hidden=!supported;$('lab-share').disabled=!supported;
 $('lab-capture-status').textContent=supported?'Share the PNG or press and hold the image to save it.':'Download the PNG, or press and hold the image to save or share it. If downloads are blocked, open CitySim in Safari.';
 $('lab-export').showModal();
};
$('lab-share').onclick=async()=>{
 if(!captureFile)return;
 try{await navigator.share({files:[captureFile]});$('lab-capture-status').textContent='Share sheet completed.';}
 catch(e){if(e.name!=='AbortError')$('lab-capture-status').textContent='Sharing unavailable. Press and hold the image, or open CitySim in Safari to save it.';}
};
$('lab-export-close').onclick=()=>$('lab-export').close();
$('lab-export').addEventListener('close',clearCapture);
const labBaselines=new Map();
const labBaselineKey=()=>labFixture()+':'+labCase+':'+$('lab-tunnels').checked+':'+rotation+(focusedLab()?':'+JSON.stringify([labSettings.roads,labSettings.buildings,labSettings.roadDetail,labSettings.buildingDetail,labSettings.occupancy,graphDiagnostic,laneDiagnostic]):'');
let baselineDb=null;
function openBaselineDb(){
 if(!baselineDb)baselineDb=new Promise((resolve,reject)=>{const request=indexedDB.open('citysim-lab-references',1);request.onupgradeneeded=()=>request.result.createObjectStore('captures');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
 return baselineDb;
}
async function baselineStorage(key,value){
 const db=await openBaselineDb();return new Promise((resolve,reject)=>{const tx=db.transaction('captures',value?'readwrite':'readonly'),store=tx.objectStore('captures'),req=value?store.put(value,key):store.get(key);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
function cacheBaseline(key,value){labBaselines.delete(key);labBaselines.set(key,value);if(labBaselines.size>12)labBaselines.delete(labBaselines.keys().next().value);}
async function comparePixels(key,baseline){
 const output=$('lab-difference');output.textContent='';
 if(!baseline)return;
 const a=$('lab-reference'),b=$('lab-current');
 try{await Promise.all([a.decode(),b.decode()]);if(key!==labBaselineKey()||a.src!==baseline.png)return;
  if(a.naturalWidth!==b.naturalWidth||a.naturalHeight!==b.naturalHeight){output.textContent='Different image dimensions · visual comparison only';return;}
  const tmp=document.createElement('canvas');tmp.width=a.naturalWidth;tmp.height=a.naturalHeight;
  const c=tmp.getContext('2d',{willReadFrequently:true});c.drawImage(a,0,0);const prev=c.getImageData(0,0,tmp.width,tmp.height).data;c.clearRect(0,0,tmp.width,tmp.height);c.drawImage(b,0,0);const curr=c.getImageData(0,0,tmp.width,tmp.height).data;
  let different=0;for(let i=0;i<curr.length;i+=4)if(Math.max(Math.abs(prev[i]-curr[i]),Math.abs(prev[i+1]-curr[i+1]),Math.abs(prev[i+2]-curr[i+2]),Math.abs(prev[i+3]-curr[i+3]))>12)different++;
  output.textContent=(100*different/(curr.length/4)).toFixed(3)+'% changed pixels · RGB/alpha threshold 12 · not a bug verdict';
 }catch{output.textContent='Pixel comparison unavailable';}
}
function showLabBaseline(){
 const key=labBaselineKey(),baseline=labBaselines.get(key);
 if(labReferenceUrl){URL.revokeObjectURL(labReferenceUrl);labReferenceUrl=null;}
 const img=$('lab-reference');img.hidden=!baseline;
 if(baseline)img.src=baseline.png;else img.removeAttribute('src');
 $('lab-reference-label').textContent=baseline?.name||'No reference for this case';
 if(focusedLab()){
  comparePixels(key,baseline);
  if(!baseline)baselineStorage(key).then(value=>{if(value&&!labBaselines.has(key)){cacheBaseline(key,value);if(labBaselineKey()===key&&$('lab-comparison').open)showLabBaseline();}}).catch(()=>{});
 }
}
$('lab-compare').onclick=()=>{const png=labCapture();if(!png)return;$('lab-current').src=png;$('lab-current-label').textContent=labFilename();showLabBaseline();$('lab-comparison').showModal();};
$('lab-pin').onclick=()=>{
 const png=$('lab-current').src;if(!png)return;
 // Bound memory use: a reference per case, at most eight cases.
 const key=labBaselineKey(),value={png,name:$('lab-current-label').textContent+' · pinned'};cacheBaseline(key,value);showLabBaseline();
 if(focusedLab())baselineStorage(key,value).then(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · saved locally';}).catch(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · session only (storage unavailable)';});
};
$('lab-close').onclick=()=>$('lab-comparison').close();
$('lab-reference-file').onchange=e=>{
 const file=e.target.files?.[0];if(!file||!file.type.startsWith('image/'))return;
 const key=labBaselineKey(),reader=new FileReader();
 if(file.size>15*1024*1024){$('lab-reference-label').textContent='Reference exceeds 15 MB';return;}
 reader.onload=()=>{const value={png:String(reader.result),name:file.name};cacheBaseline(key,value);if(focusedLab())baselineStorage(key,value).catch(()=>{});if(labBaselineKey()===key)showLabBaseline();};
 reader.readAsDataURL(file);e.target.value='';
};
canvas.style.cursor='pointer';
function animate(now){
 const dt=lastFrame===null?0:Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!paused&&!focusedLab()){
  const result=advanceTime(state,dt*speed*1440/DAY_SECONDS);
  if(result.changed){refresh();}
  else if(now-lastPaint>=1000/30&&trafficPool.total){lastPaint=now;render();}
  if(now-lastClockPaint>=200){lastClockPaint=now;updateClock();if(tool==='inspect'&&inspectOpen&&selected)updateInspector(cityStatsCache);if(overlay!=='none'&&!trafficPool.total)render();}
 }
 requestAnimationFrame(animate);
}
syncNativeRoadButtons();resize();if(nativeFocus){enterLab();}else{refresh();if(legacyRoadEditing&&labQuery.get('lab')==='structures'){enterLab();selectLabCase('p1-overview');}}requestAnimationFrame(animate);
+p.cost));}
}
function drawNativePreview(){
 if(!graphConnectMode||!graphStart)return;
 const a=nativeTargetPoint(graphStart),b=nativeTargetPoint(graphPreview?.target);if(!a)return;
 const p=graphScreen(a);ctx.save();
 if(b){const q=graphScreen(b);ctx.beginPath();ctx.moveTo(...p);const points=graphPreview.plan.points;if(points){for(let i=1;i<=32;i++)ctx.lineTo(...graphScreen(cubicRoadPoint(points,i/32)));}else ctx.lineTo(...q);ctx.strokeStyle=graphPreview.plan.error?'#ce554b':'#eacb75';ctx.lineWidth=5*zoom;ctx.setLineDash([8,4]);ctx.stroke();ctx.setLineDash([]);}
 if(graphPreview?.plan?.portal){const p=graphPreview.plan.portal,z=activeWorldSurface()?.sample(p.x,p.y)?.z??0,q=project(p.x,p.y,z*27+4);ctx.fillStyle='#957bc9';ctx.fillRect(q[0]-5,q[1]-5,10,10);}
 for(const j of graphPreview?.plan?.junctions||[]){const q=graphScreen(j);ctx.beginPath();ctx.arc(q[0],q[1],5,0,Math.PI*2);ctx.fillStyle='#f2cc72';ctx.fill();}
 ctx.beginPath();ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fillStyle='#75d7a0';ctx.fill();ctx.restore();
}
function removeGraphAtPointer(e){
 const {x,y}=graphPointer(e);let best=null,dist=10;
 for(const n of state.roadTopology?.nativeLinks||[]){if((n.profile==='tunnel')!==(Number($('native-deck-height').value)<0))continue;let a=graphScreen(n.points[0]);for(let i=1;i<=32;i++){const b=graphScreen(cubicRoadPoint(n.points,i/32)),dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);if(d<dist){best=n.id;dist=d;}a=b;}}
 if(best&&removeNativeConnection(state,best)){say('Connection removed');refresh();}else say('Click a native connection');
}
function drawNativeTunnelOverlay(){
 if($('native-deck-height').value!=='approach'&&Number($('native-deck-height').value)>=0)return;
 ctx.save();ctx.setLineDash([7,4]);ctx.lineCap='round';
 for(const e of state.roadTopology?.nativeLinks||[]){
  if(e.profile!=='tunnel')continue;
  ctx.beginPath();for(let i=0;i<=32;i++){const p=cubicRoadPoint(e.points,i/32),ground=activeWorldSurface()?.sample(p.x,p.y),q=project(p.x,p.y,(ground?.z??0)*27+5);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);}
  ctx.strokeStyle='#957bc9';ctx.lineWidth=6*zoom;ctx.stroke();
 }
 ctx.restore();
}
function drawNativeBridgePiers(){
 const old=pickCell;pickCell=null;
 const piers=(state.roadTopology?.nativeLinks||[]).flatMap(e=>(e.piers||[]).map(p=>pierVolume(e.points,p))).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation));
 for(const p of piers){
  const base=p.polygon.map(v=>project(v.x,v.y,p.zMin*27)),top=p.polygon.map(v=>project(v.x,v.y,p.zMax*27));
  const sides=[];
  for(let i=0;i<4;i++){const j=(i+1)%4;if(top[j][0]<top[i][0])sides.push({i,points:[base[i],base[j],top[j],top[i]],depth:(base[i][1]+base[j][1])/2});}
  for(const f of sides.sort((a,b)=>a.depth-b.depth))polygon(f.points,f.i%2?'#89979a':'#a4afb0','#6f7f82');
  polygon(top,'#b7c1c1','#6f7f82');
 }
 pickCell=old;
}
function drawNativeControls(){
 const network=nativeLanes(state);if(!network)return;
 const controls=nativeTrafficControls(network),links=new Map((state.roadTopology?.nativeLinks||[]).map(e=>[e.id,e]));
 const old=pickCell;pickCell=null;ctx.save();
 for(const control of controls.junctions.values())for(const approach of control.approaches.values()){
  if(approach.kind==='priority')continue;
  const lanes=approach.lanes.map(id=>network.lanes.get(id)).sort((a,b)=>a.rank-b.rank),outer=lanes[0],inner=lanes.at(-1);
  if(!outer||!inner)continue;
  const p=sampleNativeLane(outer,1),q=sampleNativeLane(inner,1),s=outer.sample(outer.end),side=outer.reverse?-1:1,w=nativeSection(links.get(outer.edge)).laneWidth;
  const nx=s.nx*side,ny=s.ny*side,z=p.z*27+1;
  const point=(v,d,h=0)=>project(v.x+nx*d,v.y+ny*d,z+h);
  const left=point(q,-w/2+.025,.3),right=point(p,w/2-.025,.3);
  if(approach.kind==='yield'){
   const count=Math.max(2,lanes.length*2);
   for(let i=0;i<count;i++){
    const lerp=t=>[left[0]+(right[0]-left[0])*t,left[1]+(right[1]-left[1])*t];
    line(lerp(i/count),lerp((i+.52)/count),'#f1efe3',Math.max(.75,1.1*zoom));
   }
  }else line(left,right,'#f1efe3',Math.max(.8,1.4*zoom));
  const base=point(p,w/2+.055),head=point(p,w/2+.055,9),scale=Math.max(.65,Math.min(1.5,zoom));
  line(base,head,'#53605d',Math.max(1,1.5*scale));
  const [x,y]=head;
  if(approach.kind==='signal'){
   const green=nativeSignalState(control,approach,state.minute??0)==='green';
   ctx.fillStyle='#30383b';ctx.fillRect(x-2.7*scale,y-6.8*scale,5.4*scale,11.8*scale);
   for(const [dy,color] of [[-4.2,green?'#694944':'#f36d61'],[2.5,green?'#64db82':'#385e47']]){
    ctx.beginPath();ctx.arc(x,y+dy*scale,1.75*scale,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
   }
  }else if(approach.kind==='stop'){
   const r=4.2*scale,points=Array.from({length:8},(_,i)=>[x+Math.cos((i+.5)*Math.PI/4)*r,y+Math.sin((i+.5)*Math.PI/4)*r]);
   polygon(points,'#cb4d45','#fff3e7');
   if(scale>=1){ctx.font='bold '+Math.max(3.5,4*scale)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('STOP',x,y);}
  }else{
   const r=4.6*scale;
   polygon([[x-r,y-r*.65],[x+r,y-r*.65],[x,y+r]],'#c95147');
   polygon([[x-r*.62,y-r*.4],[x+r*.62,y-r*.4],[x,y+r*.58]],'#fbf7e9');
  }
 }
 ctx.restore();pickCell=old;
}
function drawNativeConnections(pass,elevated=false){
 const old=pickCell;pickCell=null;
 const links=state.roadTopology?.nativeLinks||[],junctions=nativeJunctionGeometry(links),m=roadMaterials.citystreet;
 const drawHub=(hub,extra,color)=>polygon(nativeJunctionDisk(hub,extra).map(p=>project(p.x,p.y,p.z*27+1)),color);
 // All road bases and hubs are drawn before asphalt; all asphalt and
 // junction patches are drawn before medians or lane paint.
 for(const e of links){
  if(e.profile==='tunnel'||(e.profile==='elevated'||e.profile==='ramp')!==elevated)continue;
  const cut=e.profile==='tunnel-access'?tunnelAccessCut(e,links.find(v=>v.id===e.tunnelId)):null,end=cut?.endT??1;
  const section=nativeSection(e),half=section.halfWidth,base=graphRoadSampler(e.points,half,half,0,0),sample=(t,extra=0)=>{const p=base(t,extra),z=cubicRoadPoint(e.points,t).z*27+1;return {...p,z,left:[p.left[0],p.left[1],z],right:[p.right[0],p.right[1],z]};};
  if(pass==='base'){paintRibbon(sample,0,end,.13,'#c6c8bc');paintRibbon(sample,0,end,.035,m.edge);}
  else if(pass==='asphalt')paintRibbon(sample,0,end,0,m.surface);
  else if(pass==='markings'){
   const trim=junctions.trims.get(e.id),lo=trim?.start??0,hi=Math.min(end,trim?.end??1);
   if(hi<=lo)continue;
   if(section.median>0)paintRibbon(sample,lo,hi,section.median/2-half,'#87966e',.1);
   const len=trim?.length??Math.hypot(e.points[3].x-e.points[0].x,e.points[3].y-e.points[0].y);
   for(let d=Math.max(.32,len*lo);d<len*hi-.32;d+=.42){if(!section.median&&!nativeOneWay(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),0,'#e3e1cb',.75);for(const offset of laneSeparators(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),offset,'#d4d6ce',.65);}
   if(nativeOneWay(e))for(let d=Math.max(.65,len*lo+.13);d<len*hi-.45;d+=1.5){const p=sample(d/len),q=sample((d-.13)/len),tip=project(p.x,p.y,p.z+.2),left=project(q.x+q.nx*.08,q.y+q.ny*.08,q.z+.2),right=project(q.x-q.nx*.08,q.y-q.ny*.08,q.z+.2);ctx.beginPath();ctx.moveTo(...left);ctx.lineTo(...tip);ctx.lineTo(...right);ctx.strokeStyle='#e3e1cb';ctx.lineWidth=Math.max(.8,1.1*zoom);ctx.stroke();}
  }
 }
 if(!elevated)for(const hub of junctions.hubs){
  if(pass==='base'){drawHub(hub,.13,'#c6c8bc');drawHub(hub,.035,m.edge);}
  else if(pass==='asphalt')drawHub(hub,0,m.surface);
 }
 pickCell=old;
}
function splitGraphAtPointer(e){
 if(!diagnosticGraph)return;
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;let best=null;
 for(const edge of diagnosticGraph.serialize().edges){
  const points=diagnosticGraph.edgePoints(edge.id);if(points.every(p=>p.z<0)&&roadLevel>=0)continue;
  const toScreen=t=>{const v=cubicRoadPoint(points,t);return project(v.x,v.y,Math.max(0,v.z*27)+4);};
  let a=toScreen(0);
  for(let i=1;i<=16;i++){const b=toScreen(i/16),dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,u=den?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/den)):0,d=Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);if(d<9&&(!best||d<best.d))best={id:edge.id,t:(i-1+u)/16,d};a=b;}
 }
 if(!best){say('Click an existing road centerline');return;}
 const result=splitCityRoad(state,best.id,best.t);say(result.error||'Road node inserted · '+result.node);refresh();
}

const labFixture=()=>labCase.startsWith('n1-')?NATIVE_STRESS_ID:labCase.startsWith('p1-')?PLAYABLE_ROAD_LAB_ID:labCase.startsWith('g1-')?SPATIAL_LAB_ID:labCase.startsWith('b1-')?BUILDING_LAB_ID:labCase.startsWith('s1-')?STRESS_LAB_ID:labCase.startsWith('v6-')?URBAN_LAB_ID:labCase.startsWith('v5-')?ASYMMETRIC_LAB_ID:labCase.startsWith('v4-')?DIRECTION_LAB_ID:labCase.startsWith('v3-')?PROFILE_LAB_ID:labCase.startsWith('v2-')?ADVANCED_LAB_ID:LAB_ID;

const labSettings={divisions:4,grid:false,occupancy:false,roads:true,buildings:true,traffic:true,vegetation:true,roadDetail:'full',buildingDetail:'full'};
const focusedLab=()=>!!labSession&&labFixture()===NATIVE_STRESS_ID;
const labShow=key=>focusedLab()&&['traffic','vegetation'].includes(key)?false:!labSession||labSettings[key];
const labFull=key=>!labSession||labSettings[key]==='full';
const labStaticAssets=()=>labSession&&[BUILDING_LAB_ID,STRESS_LAB_ID,NATIVE_STRESS_ID].includes(labFixture());
const spatialActive=()=>!!labSession&&labFixture()===SPATIAL_LAB_ID;
let spatialCache=null;
function spatialStudy(){if(spatialCache?.divisions!==labSettings.divisions)spatialCache=makeSpatialStudy(labSettings.divisions);return spatialCache;}
let roadMode='grid',roadSnap='parcel',roadLevel=0,zoneDensity=3,zoneFrontage=false;
const closedRoadMode=()=>['rectangle','roundabout'].includes(roadMode);
const freeCurveMode=()=>roadMode==='freecurve';
const zoningOptions=()=>({density:zoneDensity,frontage:zoneFrontage});
let terrainMode='level',terrainRadius=2,terrainStrength=1;
const terrainOptions=()=>({terrainMode,radius:terrainRadius,strength:terrainStrength});
const wallMode=()=>terrainMode==='retainWall'||terrainMode==='removeWall';
let selectedRoadProfile='default';
let roadConvert=false,roadBridge=false,roadGuides=true,guideDensity=2,roadAngleSnap=true,roadNodeSnap=true,roadChain=false,roadParallel=false,parallelGap=3,parallelSide='right',parallelReverse=true,removalFilter='all',selectedDistrict=null,districtErase=false;
function districtNotice(p){return p.error||p.changes.length+' district parcels '+(p.target===null?'to clear':'to assign');}
function districtOptions(){return {district:selectedDistrict,erase:districtErase};}
function conversionNotice(p){return p.error||p.changes.length+' road parcels to convert · $'+p.cost+(p.ramps?' · '+p.ramps+' highway connections':'')+(p.frontageLost?' · WARNING: '+p.frontageLost+' buildings lose street access':'');}
function removalNotice(p){return p.error||p.changes.length+(p.filter==='zones'?' zones to clear':' objects to remove')+(p.blocked?.length?' · '+p.blocked.length+' protected':'')+(p.failed?.length?' · '+p.failed.length+' blocked':'');}
function terrainNotice(p){if(p.wallEdit)return p.error||p.edges.length+' wall edges '+(p.remove?'to remove':'to build')+' · $'+p.cost;return p.error||(p.terrainMode==='excavateWater'?'Excavate water':p.terrainMode==='reclaimLand'?'Reclaim land':p.terrainMode?p.terrainMode[0].toUpperCase()+p.terrainMode.slice(1):'Level '+p.target)+' · Cut '+p.cut+' · Fill '+p.fill+' · $'+p.cost+(p.skipped?.length?' · '+p.skipped.length+' protected':'');}
function setRoadLevel(value){if(roadParallel||freeCurveMode())value=0;roadLevel=Math.max(roadBridge?1:-3,Math.min(3,value));if(roadLevel!==0&&brush?.chain)brush=null;if(roadLevel!==0&&closedRoadMode()){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}$('road-level').value=String(roadLevel);if(brush&&isRoadTool(brush.kind)){brush.level=roadLevel;const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,roadLevel,brush.options);say(p.error||'Road elevation '+roadLevel+' · $'+p.cost);}else say('Road elevation: '+(roadLevel>0?'+'+roadLevel:roadLevel<0?String(roadLevel)+' · Tunnel':'Ground')+' · Page Up / Page Down');render();}
let overlay='none',overlayMode='live',overlayCells=new Map(),trafficCache=null;
let lastClockPaint=0,trafficPool=commuterPool(state),lastFrame=null,lastPaint=0,cityStatsCache=stats(state),roadCache=reachable(state),frameCars=[],facilityView=facilityLayout(state),operationsCache=null,marketCache=null,industryCache=null;
const colors={toolworks:'#a5b6b4',toolline:'#95a9a6',machineworks:'#a7adbd',machineline:'#979eaf',furnitureworks:'#c0aa8d',furnitureline:'#b29c82',precastworks:'#bab6ac',precastline:'#aaa99e',steelmill:'#a7a4a2',blastfurnace:'#9c9894',refinery:'#aeb4a5',distillation:'#9eaba1',sawmill:'#b9a184',sawline:'#a98e6e',foodplant:'#c3c6aa',packline:'#b5bca2',cementplant:'#b8b5a5',cementkiln:'#ada89a',home:'#e9ddbd',shop:'#9dbbc5',mine:'#a49a88',crusher:'#9d998d',coalmine:'#777f7a',coalshaft:'#888f88',ironmine:'#b39983',ironshaft:'#ad9584',oilwell:'#b8ae8c',oilpump:'#a5a18c',farm:'#bcad81',cropfield:'#a8b476',forestry:'#829b7c',loggingplot:'#72936b',depot:'#adb6b0',bulkstorage:'#b6aa94',grainstorage:'#d4c5a4',oilstorage:'#a2b0b4',timberstorage:'#ad9576',goodsdepot:'#aab7b9',factory:'#b6a2a0',rawyard:'#9f9986',processor:'#a9a3b1',assembly:'#bca6a0',warehouse:'#b2b8ab',loadingdock:'#9da9a5',power:'#d0ad78',turbine:'#c9bca0',solar:'#526e85',water:'#9dbbd1',pump:'#a4bbc0',reservoir:'#88b5c3',treatment:'#c3d3c9',recycle:'#94b698',sorter:'#a4c9ad',incinerator:'#c6a193',generator:'#e0be78',park:'#83ac79',firestation:'#b77d70',firebay:'#c7a391',clinic:'#d0ded4',ward:'#c4d5cd',police:'#91a6b8',patrol:'#a5b7c1'};
const labels={citystreet:'Street',avenue:'Avenue',highway:'Highway',footpath:'Footpath',residential:'Residential',commercial:'Commercial',industrial:'Industrial',mine:'Quarry',coalmine:'Coal mine',ironmine:'Iron mine',oilwell:'Oil well',farm:'Farm',forestry:'Forestry',depot:'Storage',steelmill:'Steel mill',refinery:'Refinery',sawmill:'Sawmill',foodplant:'Food plant',cementplant:'Cement',toolworks:'Tools',machineworks:'Machinery',furnitureworks:'Furniture',precastworks:'Precast',power:'Power',water:'Water',recycle:'Recycle',park:'Park',firestation:'Fire',clinic:'Clinic',police:'Police',flatten:'Terrain',district:'District',bulldoze:'Remove',inspect:'Inspect'};
const zoneColors={residential:'#86bb82',commercial:'#83a9d4',industrial:'#d9b66f'};
function origin(){return {x:w/2+pan.x,y:h*.45-N*12*zoom+pan.y};}
function project(x,y,z=0){const o=origin(),p=cameraPoint(x,y,N,rotation);return [o.x+(p.x-p.y)*24*zoom,o.y+((p.x+p.y)*12-z)*zoom];}
function updateCameraAngle(){$('camera-angle').textContent=(rotation*90)+'°';}
function rotateCamera(delta){if(brush||drag)return;const o=origin(),diff=(w/2-o.x)/(24*zoom),sum=(h*.45-o.y)/(12*zoom),focus=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);rotation=(rotation+delta+4)%4;const p=cameraPoint(focus.x,focus.y,N,rotation);pan={x:-(p.x-p.y)*24*zoom,y:(N-p.x-p.y)*12*zoom};hover=null;updateCameraAngle();render();}
let pickCell=null,pickFaces=[],groundFaces=[],deckFaces=[];
let surfaceSnapshot=null,worldSurface=null;
let worldBrushActive=false,worldBrushPoint=null,worldBrushPlan=null,worldBrushLevel=null,worldBrushSampling=false;
function setWorldBrush(active){
 worldBrushActive=active;worldBrushPoint=null;worldBrushPlan=null;worldBrushSampling=false;
 $('world-brush-active').setAttribute('aria-pressed',String(active));
}
function brushOptions(point){return {x:point.x,y:point.y,mode:$('world-brush-mode').value,radius:$('world-brush-radius').valueAsNumber,strength:$('world-brush-strength').valueAsNumber,target:worldBrushLevel??undefined};}
function worldBrushStatus(message){$('world-brush-status').textContent=message;say(message);}
function previewWorldBrush(e){
 const {x,y}=graphPointer(e);worldBrushPoint=pickGroundWorld(x,y);worldBrushPlan=worldBrushPoint?planWorldBrush(state,brushOptions(worldBrushPoint)):null;
 if(worldBrushPlan)worldBrushStatus(worldBrushSampling?'Click a reference height':worldBrushPlan.error||worldBrushPlan.changes.length+' vertices · $'+worldBrushPlan.cost);
}
function commitWorldBrush(e){
 previewWorldBrush(e);if(!worldBrushPoint)return;
 if(worldBrushSampling){worldBrushLevel=worldBrushPoint.z;worldBrushSampling=false;$('world-brush-mode').value='level';worldBrushStatus('Reference height '+worldBrushLevel.toFixed(2));render();return;}
 const p=applyWorldBrush(state,brushOptions(worldBrushPoint));
 worldBrushStatus(p.error||p.changes.length+' vertices changed · $'+p.cost);
 if(!p.error)capitalSpend(state,'earthworks',p.cost);
 worldBrushPlan=null;refresh();
}
function drawWorldBrush(){
 if(!activeWorldSurface()||!worldBrushActive||!worldBrushPoint)return;
 const surface=activeWorldSurface(),radius=$('world-brush-radius').valueAsNumber;
 if(!surface||!Number.isFinite(radius)||radius<=0||radius>12)return;
 const points=[];
 for(let i=0;i<=64;i++){const angle=i*Math.PI/32,x=worldBrushPoint.x+radius*Math.cos(angle),y=worldBrushPoint.y+radius*Math.sin(angle),p=surface.sample(x,y);points.push(p?project(x,y,Math.max(p.z,p.submerged?p.waterLevel:p.z)*27+1):null);}
 for(let i=1;i<points.length;i++)if(points[i-1]&&points[i])line(points[i-1],points[i],worldBrushPlan?.error?'#f2867e':'#f2ce66',2);
}
function activeWorldSurface(){
 if(legacyRoadEditing||!state.worldTerrain||labSession&&!focusedLab())return null;
 if(surfaceSnapshot!==state.worldTerrain){surfaceSnapshot=state.worldTerrain;worldSurface=createWorldSurface(state);}
 return worldSurface;
}
function pickGroundWorld(px,py){
 for(let i=groundFaces.length-1;i>=0;i--){const f=groundFaces[i];if(f.world){const hit=pickWorldTriangle(f.world,f.points,px,py);if(hit){if(f.water){const bed=activeWorldSurface().sample(hit.x,hit.y);return {...hit,z:bed.z,water:true};}return hit;}}}
 return null;
}
function unproject(px,py,faces=pickFaces){for(let i=faces.length-1;i>=0;i--){const {points,cell}=faces[i];if(containsRoadPoint(points,px,py))return cell;}return {x:-1,y:-1};}
const roadChainEnabled=()=>isRoadTool(tool)&&roadChain&&!closedRoadMode()&&!freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const freeCurveEnabled=()=>isRoadTool(tool)&&freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const roadAnchorPoint=p=>{const k=id(p.x,p.y);return state.tiles[k]?.kind==='road'?roadPoint(state,k,N):{x:p.x+(Number.isFinite(p.subX)?(p.subX+.5)/4:.5),y:p.y+(Number.isFinite(p.subY)?(p.subY+.5)/4:.5)};};
function nearbyRoadNode(p,px,py,level){
 const candidates=[];
 for(let y=Math.max(0,p.y-2);y<=Math.min(N-1,p.y+2);y++)for(let x=Math.max(0,p.x-2);x<=Math.min(N-1,p.x+2);x++){
  const k=id(x,y),t=state.tiles[k];
  if(t.kind!=='road'||roadDeck(t)!==(t.elevation||0)+level*3)continue;
  const pt=roadPoint(state,k,N),[sx,sy]=project(pt.x,pt.y,roadDeck(t)*9);
  candidates.push({k,x,y,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5,px:sx,py:sy});
 }
 return closestRoadNode({x:px,y:py},candidates,12);
}
function pointerCell(e,startRoad=false){
 const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 // Construction targets the ground grid, inspection and demolition target visible geometry.
 // Expansion highlights are drawn above roofs, so their ground cells must take precedence.
 if(moduleBuild){
  const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);
  const allowed=new Set(option?.cells||[]);
  const hit=unproject(px,py,groundFaces.filter(f=>allowed.has(id(f.cell.x,f.cell.y))));
  if(hit.x>=0)return hit;
  return unproject(px,py,groundFaces);
 }
 // Starting a ramp snaps to any visible deck; finishing it only snaps to a
 // compatible height so a ground road can still pass beneath the elevated one.
 const deckHit=isRoadTool(tool)&&!roadParallel&&!freeCurveMode()&&(startRoad||brush)?unproject(px,py,deckFaces):null;
 if(deckHit&&deckHit.x>=0){
  const t=state.tiles[id(deckHit.x,deckHit.y)],level=roadBridge?0:brush?.level??roadLevel;
  if(startRoad||roadConvert||roadDeck(t)===(t.elevation||0)+level*3)return roadSnap==='fine'?{...deckHit,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5}:deckHit;
 }
 const p=unproject(px,py,tool==='inspect'||tool==='bulldoze'?pickFaces:groundFaces);
 if(isRoadTool(tool)&&roadParallel&&inside(p)){if(brush){const a=brush.from,dx=p.x-a.x,dy=p.y-a.y;return Math.abs(dx)>=Math.abs(dy)?{x:p.x,y:a.y}:{x:a.x,y:p.y};}return p;}
 if(isRoadTool(tool)&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&inside(p)){
  const o=origin(),z=heightAt(p.x,p.y),diff=(px-o.x)/(24*zoom),sum=((py-o.y)/zoom+z)/12;
  const world=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);
  const level=roadBridge?0:(brush?.level??roadLevel);
  if(freeCurveMode()&&brush?.curveStage===1){const x=Math.max(p.x,Math.min(p.x+.999999,world.x)),y=Math.max(p.y,Math.min(p.y+.999999,world.y));return {x:p.x,y:p.y,subX:(x-p.x)*4-.5,subY:(y-p.y)*4-.5};}
  if(roadNodeSnap&&!e.altKey&&!roadConvert&&!roadBridge){const node=nearbyRoadNode(p,px,py,level);if(node)return {x:node.x,y:node.y,subX:node.subX,subY:node.subY,snap:'node'};}
  const existing=state.tiles[id(p.x,p.y)];
  if(existing.kind==='road'&&(startRoad||roadConvert||roadDeck(existing)===(existing.elevation||0)+(roadBridge?0:(brush?.level??roadLevel)*3)))return {...p,subX:existing.roadAnchor?.[0]??1.5,subY:existing.roadAnchor?.[1]??1.5};
  const snap=(v,cell)=>Math.abs(v-cell-.5)<=.075?cell+.5:cell+(Math.max(0,Math.min(3,Math.floor((v-cell)*4)))+.5)/4;
  let x=snap(world.x,p.x),y=snap(world.y,p.y);
  if(brush&&isRoadTool(brush.kind)&&roadGuides&&!e.altKey&&!freeCurveMode()){
   const a=brush.from,ax=a.x+(a.subX+.5)/4,ay=a.y+(a.subY+.5)/4,dx=world.x-ax,dy=world.y-ay;
   if(e.shiftKey){if(Math.abs(dx)>=Math.abs(dy))y=ay;else x=ax;}
   else if(Math.abs(dx)>=Math.abs(dy)&&Math.abs(dy)<.19)y=ay;
   else if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dx)<.19)x=ax;
   else if(roadAngleSnap&&brush.mode==='diagonal'){const q=snapRoadDirection({x:ax,y:ay},{x,y});if(q.x>=0&&q.x<N&&q.y>=0&&q.y<N){x=q.x;y=q.y;}}
  }
  const cx=Math.floor(x),cy=Math.floor(y);return {x:cx,y:cy,subX:(x-cx)*4-.5,subY:(y-cy)*4-.5};
 }
 return p;
}
const heightAt=(x,y)=>x>=0&&y>=0&&x<N&&y<N?(state.tiles[id(x,y)].elevation||0)*9:0;
function localProject(x,y,z=0){return project(x,y,z+(pickCell?heightAt(pickCell.x,pickCell.y):0));}
function polygon(points,fill,stroke){if(pickCell)pickFaces.push({points,cell:pickCell});ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function tile(x,y,fill,stroke){const z=heightAt(x,y);polygon([project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)],fill,stroke);}
function block(x,y,dx,dy,z,c){
 const corners=[[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]],top=corners.map(p=>localProject(...p,z)),base=corners.map(p=>localProject(...p));
 const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
 for(const [i,d] of cameraFrontSides(rotation).entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
 polygon(top,c,'#64796c');
}
function line(a,b,c,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}
const facilityPalettes={
 park:{pad:"#a9bf8e",edge:"#91a47e",link:"#d9c9a7"},
 toolworks:{pad:'#b7c2ba',edge:'#858b7e',link:'#d3ccba'},machineworks:{pad:'#b8bdc5',edge:'#858b7e',link:'#d3ccba'},furnitureworks:{pad:'#c5b9a5',edge:'#858b7e',link:'#d3ccba'},precastworks:{pad:'#c7c3b6',edge:'#858b7e',link:'#d3ccba'},
 steelmill:{pad:'#b6b7ae',edge:'#858b7e',link:'#d3ccba'},refinery:{pad:'#bdc1b3',edge:'#858b7e',link:'#d3ccba'},sawmill:{pad:'#c1b89f',edge:'#858b7e',link:'#d3ccba'},foodplant:{pad:'#c3ccbc',edge:'#858b7e',link:'#d3ccba'},cementplant:{pad:'#c3bca9',edge:'#858b7e',link:'#d3ccba'},
 depot:{pad:'#b8bdb1',edge:'#859388',link:'#d1d6c8'},
 farm:{pad:'#b9b78c',edge:'#8d936a',link:'#d4c9a3'},forestry:{pad:'#a6bb9c',edge:'#728b70',link:'#c6d0b1'},
 mine:{pad:'#bcb9aa',edge:'#8d897b',link:'#d4c9b5'},coalmine:{pad:'#aab0a8',edge:'#707d74',link:'#c4c9bc'},ironmine:{pad:'#bfb3a3',edge:'#9a897b',link:'#dac5aa'},oilwell:{pad:'#c5bda8',edge:'#948b72',link:'#d8cfad'},
 factory:{pad:'#b0b2a4',edge:'#7a8377',link:'#d2ccaf'},
 power:{pad:'#c6bd9f',edge:'#908468',link:'#d9bc73'},
 water:{pad:'#a9c1bd',edge:'#718f92',link:'#83b1c2'},
 recycle:{pad:'#afc3aa',edge:'#728d73',link:'#d2d5b5'},
 firestation:{pad:'#c8b5aa',edge:'#9b796f',link:'#e5c4ad'},clinic:{pad:'#c0cec4',edge:'#8a9f91',link:'#e0e9dd'},police:{pad:'#b6c5cc',edge:'#7b929f',link:'#d5e0e2'}
};
function sidePoints(x,y,dx,dy,z,inset=0){
 const a=project(x+.5+dx*(.5-inset)-dy*(.5-inset),y+.5+dy*(.5-inset)+dx*(.5-inset),z);
 const b=project(x+.5+dx*(.5-inset)+dy*(.5-inset),y+.5+dy*(.5-inset)-dx*(.5-inset),z);
 return [a,b];
}
function drawFacilityPad(x,y,k){
 const cell=facilityView.cells.get(k);if(!cell)return;
 const palette=facilityPalettes[cell.kind]||facilityPalettes[catalog[cell.kind]?.family],z=heightAt(x,y);
 tile(x,y,palette.pad);
 for(const side of cell.sides){
  const {dx,dy,neighbor,entrance}=side;
  if(neighbor===null&&!entrance){const [a,b]=sidePoints(x,y,dx,dy,z+1,.045);line(a,b,palette.edge,1.1*zoom);continue;}
  const mid=project(x+.5+dx*.5,y+.5+dy*.5,z+1);
  const inner=project(x+.5+dx*.24,y+.5+dy*.24,z+1);
  line(inner,mid,palette.edge,5*zoom);line(inner,mid,palette.link,3*zoom);
  if(neighbor!==null){
   const other=heightAt(neighbor%N,Math.floor(neighbor/N));
   if(z>other){const low=project(x+.5+dx*.5,y+.5+dy*.5,other+1);line(mid,low,palette.edge,5*zoom);line(mid,low,palette.link,3*zoom);}
  }
 }
}
function drawFacilitySelection(){
 if(tool!=='inspect'||!selected||!inspectOpen)return;
 const cell=facilityView.cells.get(id(selected.x,selected.y));if(!cell)return;
 const group=facilityView.groups.get(cell.root);
 for(const k of group.members){
  const x=k%N,y=Math.floor(k/N),z=heightAt(x,y);
  for(const side of facilityView.cells.get(k).sides)if(side.neighbor===null){
   const [a,b]=sidePoints(x,y,side.dx,side.dy,z+2,.025);
   line(a,b,'#304f4099',4*zoom);line(a,b,'#f2dc91',2*zoom);
  }
 }
}
// Palette and screen-space widths are shared by deck, curb and picking.
const roadVisualWidth={road:13,street:16,avenue:22,citystreet:16,highway:25};
const ringWidth=roadHalfWidth.citystreet;
const roadMaterials={
 road:{surface:'#a69b80',edge:'#b5ab8c',grain:['#786b5140','#e2d6b04d']},
 street:{surface:'#686e70',edge:'#c1c0b3',grain:['#2a343933','#e2e4db24']},
 citystreet:{surface:'#515b60',edge:'#c2c4b9',grain:['#202a3138','#d8e0dd25']},
 avenue:{surface:'#59636a',edge:'#c1c5ba',grain:['#252f3838','#d8e0dd25']},
 highway:{surface:'#404950',edge:'#9ca6a3',grain:['#1e282e40','#d5dedb20']}
};
function materialGrain(sample,from,to,seed,material,count=14){
 if(zoom<1.05)return;
 for(const p of roadGrain(sample,from,to,seed,count)){
  const [x,y]=project(p.x,p.y,p.z);
  ctx.fillStyle=material.grain[p.light?1:0];
  ctx.fillRect(x,y,Math.max(.65,zoom*.55),Math.max(.65,zoom*.43));
 }
}
function bridgePier(x,y,bottom,top,wide){
 if(top-bottom<7)return;
 const r=wide?.16:.12,cap=wide?.25:.19;
 const at=(u,v,z)=>project(x+u,y+v,z);
 const old=pickCell;pickCell=null;
 polygon([at(-r,-r,bottom),at(r,-r,bottom),at(r,r,bottom),at(-r,r,bottom)],'#40534b44');
 polygon([at(r,-r,bottom),at(r,r,bottom),at(r,r,top-3),at(r,-r,top-3)],'#7c8a86');
 polygon([at(-r,r,bottom),at(r,r,bottom),at(r,r,top-3),at(-r,r,top-3)],'#a0aaa3');
 polygon([at(-cap,-cap,top-3),at(cap,-cap,top-3),at(cap,cap,top-3),at(-cap,cap,top-3)],'#b1b9b0');
 polygon([at(-cap,cap,top-3),at(cap,cap,top-3),at(cap,cap,top),at(-cap,cap,top)],'#78857f');
 pickCell=old;
}
let visualRings=new Map(),visualAccess=new Map();
function visualAccessFor(k,j){
 const key=Math.min(k,j)+':'+Math.max(k,j);
 if(visualAccess.has(key))return visualAccess.get(key);
 const h=roadClass(state.tiles[k])==='highway'?k:j,s=h===k?j:k,curve=accessCurve(state,h,s,N);
 if(!curve){visualAccess.set(key,null);return null;}
 const hp=roadPoint(state,h,N),sp=roadPoint(state,s,N);
 const sample=highwayAccessGeometry(hp,sp,{x:curve.x-hp.x,y:curve.y-hp.y},roadDeck(state.tiles[h])*9+1,roadDeck(state.tiles[s])*9+1,roadHalfWidth[roadClass(state.tiles[s])]);
 const v={h,s,sample};visualAccess.set(key,v);return v;
}
function paintRibbon(sample,from,to,extra,fill,shift=0){
 const world=sampledRibbon(sample,from,to,extra,24);
 const screen=world.map(v=>project(v[0],v[1],v[2]+shift));
 const old=pickCell;pickCell=null;polygon(screen,fill);pickCell=old;
 if(old&&!shift)for(let i=0;i<24;i++){
  const p=sample(from+(to-from)*i/24,extra),q=sample(from+(to-from)*(i+1)/24,extra);
  pickFaces.push({cell:old,points:[p.left,p.right,q.right,q.left].map(v=>project(...v))});
 }
}
function paintStripe(sample,from,to,offset,color,width=.8){
 ctx.beginPath();for(let i=0;i<=16;i++){const s=sample(from+(to-from)*i/16,0),p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.18);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(.55,width*zoom);ctx.stroke();
}
function ringSample(k,j){
 const ring=visualRings.get(k),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,anchor=roadPoint(state,k,N),other=roadPoint(state,j,N),z=roadDeck(state.tiles[k])*9+1;
 const start=Math.atan2(anchor.y-center.y,anchor.x-center.x),end=Math.atan2(other.y-center.y,other.x-center.x),delta=angleDelta(start,end);
 return (t,extra=0)=>circleSection(center,radius,start+delta*t,ringWidth,z,extra);
}
// Small deterministic scenery primitives; no simulation objects or hitboxes.
function roadShrub(x,y,z,r=.11){
 const p=project(x,y,z),q=project(x,y,z+2.4);
 ctx.fillStyle='#405d4c55';ctx.beginPath();ctx.ellipse(p[0],p[1],r*31*zoom,r*15*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#527b55';ctx.beginPath();ctx.ellipse(q[0],q[1],r*25*zoom,r*20*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#80a06b';ctx.beginPath();ctx.ellipse(q[0]-r*5*zoom,q[1]-r*5*zoom,r*13*zoom,r*10*zoom,0,0,Math.PI*2);ctx.fill();
}
function roadLamp(x,y,z,nx,ny){
 const p=project(x,y,z),q=project(x,y,z+12),r=project(x+nx*.12,y+ny*.12,z+12);
 line(p,q,'#596665',Math.max(.65,1.05*zoom));line(q,r,'#596665',Math.max(.65,1.05*zoom));
 const night=state.minute<360||state.minute>=1140;
 line(r,project(x+nx*.17,y+ny*.17,z+12),night?'#f8dea0':'#d7dfd8',Math.max(.8,1.7*zoom));
}
function drawRoundabout(k,road,overlayColor,pass){
 const ring=visualRings.get(k),anchor=roadPoint(state,k,N),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,z=roadDeck(state.tiles[k])*9+1;
 const base=pass==='base'||pass==='all',asphalt=pass==='asphalt'||pass==='all',marks=pass==='markings'||pass==='all';
 const arcs=[ring.next,ring.previous].map(j=>ringSample(k,j)),approaches=ring.external.map(j=>({j,sample:roundaboutApproach(center,radius,anchor,roadPoint(state,j,N),ringWidth,z,roadDeck(state.tiles[j])*9+1)}));
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 if(base||asphalt){
  const extra=base?.065:0,fill=base?'#b8bdae':overlayColor||roadMaterials[roadClass(state.tiles[k])].surface;
  // All ring halves meet at the exact same angular midpoint.
  for(const sample of arcs)paintRibbon(sample,0,.512,extra,fill);
  for(const {sample} of approaches)paintRibbon(sample,0,.52,extra,fill);
 }
 if(marks&&!overlayColor){
  const material=roadMaterials[roadClass(state.tiles[k])];
  arcs.forEach((sample,i)=>materialGrain(sample,0,.5,k*11+i,material));
  approaches.forEach(({sample},i)=>materialGrain(sample,0,.5,k*17+i,material));
  // Only the top ring node owns the island, so it never draws twice.
  if(anchor.y<center.y&&Math.abs(anchor.x-center.x)<.1){
   const old=pickCell;pickCell=null;
   const disk=(r,fill)=>polygon(Array.from({length:48},(_,i)=>{const angle=2*Math.PI*i/48;return project(center.x+r*Math.cos(angle),center.y+r*Math.sin(angle),z);}),fill);
   disk(radius-ringWidth-.07,'#b3bcab');disk(radius-ringWidth-.14,'#88a875');
   const count=ring.size===4?3:7,dist=radius-.61;
   for(let i=0;i<count;i++){const angle=2*Math.PI*i/count;roadShrub(center.x+dist*Math.cos(angle),center.y+dist*Math.sin(angle),z,.12);}
   if(ring.size!==4)roadShrub(center.x,center.y,z,.20);
   pickCell=old;
  }
  for(const sample of arcs){paintStripe(sample,0,.5,-(ringWidth-.035),'#d6dcd0',.65);const p=sample(0),q=sample(.5),arc=radius*Math.abs(angleDelta(Math.atan2(p.y-center.y,p.x-center.x),Math.atan2(q.y-center.y,q.x-center.x)));const start=approaches.length?Math.min(.5,.5*.30/Math.max(.001,arc)):0;if(start<.5)paintStripe(sample,start,.5,ringWidth-.035,'#d6dcd0',.65);}
  const sample=arcs[0],p=sample(.30),q=sample(.10),u=sample(.18);
  line(project(q.x,q.y,q.z+.3),project(p.x,p.y,p.z+.3),'#f2ebd7',1.15*zoom);
  for(const sign of [-1,1])line(project(p.x,p.y,p.z+.3),project(u.x+u.nx*.075*sign,u.y+u.ny*.075*sign,u.z+.3),'#f2ebd7',1.15*zoom);
  for(const {sample} of approaches){
   const s=sample(.42),p=project(s.x+s.nx*.19,s.y+s.ny*.19,s.z+.3),q=project(s.x-s.nx*.19,s.y-s.ny*.19,s.z+.3);
   line(p,q,'#f1e8d3',1.5*zoom);
  }
 }
 ctx.restore();
}
function drawRoad(x,y,k,road,overlayColor,pass='all'){
 if(visualRings.has(k)){drawRoundabout(k,road,overlayColor,pass);return;}
 const t=state.tiles[k],className=roadClass(t),half=roadHalfWidth[className],deck=roadDeck(t)*9+1;
 const anchor=roadPoint(state,k,N),neighbors=roadNeighbors(state,k,N).filter(j=>!buriedRoad(state.tiles[j]));
 const arms=neighbors.map(j=>({j,b:roadPoint(state,j,N),c:accessCurve(state,k,j,N),width:roadHalfWidth[roadClass(state.tiles[j])],z:roadDeck(state.tiles[j])*9+1,access:roadTransition(t,state.tiles[j])!=='through'?visualAccessFor(k,j):null,ring:visualRings.get(j)}));
 // Use persistent graph controls on the production road arms. The existing
 // special access/ring renderers keep their own paths during migration.
 for(const v of arms){const p=!v.access&&!v.ring&&storedRoadGeometry(state,k,v.j,N);if(p)v.sample=graphRoadSampler(p,half,v.width,deck,v.z);}
 const armSample=(v,t,extra=0)=>v.sample?v.sample(t,extra):section(anchor,v.b,v.c,t,half,v.width,deck,v.z,extra);
 const material=roadMaterials[className],color=overlayColor||material.surface,raised=raisedRoad(t),urban=!raised&&['street','citystreet','avenue'].includes(className),curb=raised?'#a4aea8':material.edge;
 const portals=roadNeighbors(state,k,N).filter(j=>buriedRoad(state.tiles[j]));
 const tapers=className==='highway'?arms.filter(v=>v.access?.h===k).map(v=>v.access.sample):[];
 const ordinary=arms.filter(v=>!v.access&&!v.ring),mainline=className==='highway'&&ordinary.length===2,corner=ordinary.length===arms.length?roadCorner(anchor,ordinary,half,deck,urban?.13:.06):null;
 const through=straightThrough(anchor,arms)&&!portals.length;
 const profile=roadProfile(t),median=className==='avenue'&&['green','physical'].includes(profile.median)&&urban&&through&&arms.every(v=>Math.abs(v.z-deck)<1e-8);
 function neighborMedian(j){
  const tile=state.tiles[j];if(roadClass(tile)!=='avenue'||raisedRoad(tile)||buriedRoad(tile)||roadProfile(tile).median!==profile.median)return false;
  const p=roadPoint(state,j,N),ns=roadNeighbors(state,j,N);
  return ns.every(n=>!visualRings.has(n)&&!buriedRoad(state.tiles[n])&&roadDeck(state.tiles[n])===roadDeck(tile))&&straightThrough(p,ns.map(n=>({b:roadPoint(state,n,N),c:accessCurve(state,j,n,N)})));
 }
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 function surface(extra,fill,shift=0,ground=false){
  const rounded=ground?null:corner;
  const polys=ordinary.map((v,i)=>{
   const from=rounded?.from[i]??0,to=.5+Math.min(.035,.015/Math.max(.1,Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)));
   if(v.sample&&!ground)return sampledRibbon(v.sample,from,to,extra,16);
   return ribbonHalf(anchor,v.b,v.c,half,v.width,ground?heightAt(x,y)+.3:deck,ground?heightAt(v.j%N,Math.floor(v.j/N))+.3:v.z,extra,from,to);
  });
  const hub=rounded?cornerRibbon(rounded,extra):junctionSurface(anchor,ordinary.length?ordinary:arms,half,ground?heightAt(x,y)+.3:deck,extra);if(hub.length>=3)polys.push(hub);
  ctx.beginPath();for(const poly of polys){if(poly.length<3)continue;const screen=poly.map(v=>project(v[0],v[1],v[2]+shift));screen.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();if(pickCell&&!ground&&!shift)pickFaces.push({points:screen,cell:pickCell});}
  ctx.fillStyle=fill;ctx.fill();
  if(!ground){
   for(const sample of tapers){
    const shape=accessTaper(anchor,sample,half,extra);
    polygon(shape.points.map(p=>project(p[0],p[1],p[2]+shift)),fill);
   }
   for(const j of portals){
    const b=roadPoint(state,j,N),d=Math.hypot(b.x-anchor.x,b.y-anchor.y)||1;
    const to=Math.min(.49,.37/d);
    paintRibbon((t,e)=>section(anchor,b,null,t,half,half,deck,deck,e),0,to,extra,fill,shift);
   }
  }
  if(!ground)for(const v of arms){
   if(v.access){const q=v.access;paintRibbon(q.sample,k===q.h?0:.49,k===q.h?.51:1,extra,fill,shift);}
   else if(v.ring){const center={x:v.ring.cx+.5,y:v.ring.cy+.5},radius=v.ring.size===4?1:2.08,sample=roundaboutApproach(center,radius,v.b,anchor,ringWidth,v.z,deck);paintRibbon(sample,.49,1,extra,fill,shift);}
  }
 }
 if((pass==='all'||pass==='base')&&raised){surface(.10,'#26382f28',0,true);bridgePier(anchor.x,anchor.y,heightAt(x,y),roadDeck(t)*9-2,className==='highway');surface(.055,'#626e69',-3);surface(.055,'#8d9b92',-1.5);}
 if(pass==='all'||pass==='base'){
  if(!raised&&!t.roadAnchor)for(const v of ordinary){
   const other=state.tiles[v.j],dx=v.b.x-anchor.x,dy=v.b.y-anchor.y;
   if(v.c||v.sample||other.roadAnchor||raisedRoad(other)||Math.abs(dx)+Math.abs(dy)!==1||v.z<=deck)continue;
   const sample=t=>section(anchor,v.b,null,t,half,v.width,deck,v.z);
   const old=pickCell;pickCell=null;
   for(const poly of slopeSkirts(sample,heightAt(x,y),corner?.from[ordinary.indexOf(v)]??0,.5,urban?.11:.07))polygon(poly.map(p=>project(...p)),'#8e9788');
   pickCell=old;
  }
  if(urban)surface(.13,'#c6c8bc');
  surface(urban?.035:.06,curb);
 }
 if(pass==='all'||pass==='asphalt')surface(0,color);
 if(pass!=='all'&&pass!=='markings'){ctx.restore();return;}
 if(!overlayColor&&labFull('roadDetail')){
  ordinary.forEach((v,i)=>materialGrain(t=>armSample(v,t),corner?.from[i]??0,.5,k*17+i,material,className==='road'?24:12));
  if(corner)materialGrain(t=>cornerSection(corner,t),0,1,k*19,material);
  // Concrete slab joints on continuous urban sidewalks. Keep them off
  // junctions and shoulders transitioning into different road classes.
  if(urban&&through&&zoom>=1.05)for(const v of ordinary){
   if(roadClass(state.tiles[v.j])!==className)continue;
   for(const t of [.18,.39]){
    const s=armSample(v,t);
    for(const sign of [-1,1]){
     const at=d=>project(s.x+s.nx*d*sign,s.y+s.ny*d*sign,s.z+.12);
     line(at(s.w+.04),at(s.w+.125),'#7d898066',Math.max(.5,.6*zoom));
    }
   }
  }
 }
 // Every marking is projected in the same world plane as its ribbon.
 // Half-edge patterns are mirrored across the midpoint; intersections are clear.
 function stripe(v,offset,from,to,paint,weight){
  if(to<=from)return;
  ctx.beginPath();const n=v.c||v.sample?12:1;
  for(let i=0;i<=n;i++){
   const s=armSample(v,from+(to-from)*i/n);
   const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);
   if(i)ctx.lineTo(...p);else ctx.moveTo(...p);
  }
  ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
 }
 // Dashed separator on the auxiliary shoulder, leaving the entry mouth clear.
 if(!overlayColor)for(const sample of tapers){
  const shape=accessTaper(anchor,sample,half);
  for(const [p,q] of [[-.41,-.32],[-.25,-.16],[.24,.33]])line(project(...shape.mark(p)),project(...shape.mark(q)),'#e3e1cf',Math.max(.55,.72*zoom));
 }
 if(!overlayColor)for(const [index,v] of arms.entries()){
  if(v.ring)continue;
  if(v.access){const q=v.access;if(k===q.h){paintStripe(q.sample,.12,.49,0,'#e5e1cf',.85);for(const d of [.16,.28,.40])paintStripe(q.sample,d,Math.min(.49,d+.05),-.10,'#d5d9cc',.6);}else paintStripe(q.sample,.54,.93,0,'#e5e1cf',.75);continue;}
  const highway=className==='highway'&&roadClass(state.tiles[v.j])==='highway',mixed=roadTransition(t,state.tiles[v.j])!=='through';
  const junction=!mainline&&(arms.length!==2||arms.some(e=>e.c));
  // Measure the clear region in world units so long bridge spans still get markings.
  const dist=Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)||1;
  const begin=corner?.from[index]??(junction?Math.min(.47,(half+(arms.length>=3?.13:.08))/dist):0);
  if(mixed){stripe(v,0,Math.max(begin,.17),.5,'#d6bd82',.8);continue;}
  if(className==='road')continue;
  if(urban&&ordinary.length>=3&&!v.c&&Math.abs(v.z-deck)<1e-8&&['street','citystreet','avenue'].includes(roadClass(state.tiles[v.j]))){
   const sample=t=>armSample(v,t);
   const crossing=zebraCrossing(sample,dist,Math.min(.37,(half+.11)/dist));
   if(crossing.length){const old=pickCell;pickCell=null;for(const poly of crossing)polygon(poly.map(p=>project(...p)),'#e6e5d6');if(!isOneWay(t)&&!isOneWay(state.tiles[v.j])&&profile.key!=='avenue-asymmetric'&&roadProfile(state.tiles[v.j]).key!=='avenue-asymmetric'){const bar=approachStopLine(sample,dist);if(bar.length)polygon(bar.map(p=>project(...p)),'#e5e5db');}pickCell=old;continue;}
  }
  if(isOneWay(t)){
   for(const offset of profile.lanesForward===3?[-.11,.11]:[0])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(profile.key==='avenue-asymmetric'&&t.roadFlow){
   const dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),same=t.roadFlow.out[0]===dx&&t.roadFlow.out[1]===dy||t.roadFlow.in[0]===dx&&t.roadFlow.in[1]===dy,sign=same?1:-1;
   stripe(v,-sign*.115,begin,.5,'#d9c18c',.85);for(let d=begin;d<.5;d+=.18)stripe(v,sign*.115,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(highway){
   stripe(v,-.025,begin,.5,'#d9c18c',.70);
   stripe(v,.025,begin,.5,'#d9c18c',.70);
   const six=profile.lanesForward===3&&roadProfile(state.tiles[v.j]).lanesForward===3;
   for(const offset of six?[-.27,-.135,.135,.27]:[-.17,.17])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.095),'#dce0d4',.7);
   if(!junction)for(const sign of [-1,1])stripe(v,sign*.37,begin,.5,'#b9c2bc',.65);
  }else if(median&&roadClass(state.tiles[v.j])==='avenue'){
   const sample=t=>armSample(v,t);
   const taper=!neighborMedian(v.j),old=pickCell;pickCell=null;
   polygon(medianHalf(sample,.055,taper).map(p=>project(...p)),'#bfc7b6');
   polygon(medianHalf(sample,.035,taper).map(p=>project(p[0],p[1],p[2]+.25)),profile.median==='green'?'#77946d':'#a7aba4');
   pickCell=old;
   for(const offset of [-.18,.18])for(let d=.04;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else{
   if(className==='avenue'&&roadClass(state.tiles[v.j])==='avenue')for(const offset of [-.18,.18])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
   if(className==='avenue'&&profile.median==='painted'){stripe(v,-.025,begin,.5,'#d9c18c',.65);stripe(v,.025,begin,.5,'#d9c18c',.65);}else for(let d=Math.max(begin,.08);d<.5;d+=.21)stripe(v,0,d,Math.min(.5,d+.10),'#e3e1cb',.75);
  }
 }
 if(corner&&!overlayColor){
  const curvedStripe=(offset,paint,weight,from=0,to=1)=>{
   ctx.beginPath();for(let i=0;i<=12;i++){const s=cornerSection(corner,from+(to-from)*i/12);const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
   ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
  };
  if(className==='highway'){curvedStripe(-.025,'#d9c18c',.70);curvedStripe(.025,'#d9c18c',.70);for(const sign of [-1,1]){curvedStripe(sign*.37,'#b9c2bc',.65);for(const offset of profile.lanesForward===3?[.135,.27]:[.17])curvedStripe(sign*offset,'#dce0d4',.7,.3,.7);}}
  else if(isOneWay(t)){for(const offset of profile.lanesForward===3?[-.11,.11]:[0])curvedStripe(offset,'#e0e2d8',.65,.3,.7);}
  else if(profile.key==='avenue-asymmetric'&&t.roadFlow){const v=arms[0],dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),sign=t.roadFlow.in[0]===-dx&&t.roadFlow.in[1]===-dy?1:-1;curvedStripe(-sign*.115,'#d9c18c',.85);curvedStripe(sign*.115,'#e0e2d8',.65,.3,.7);}
  else if(className!=='road'){curvedStripe(0,'#e3e1cb',.75,.33,.67);if(className==='avenue')for(const sign of [-1,1])curvedStripe(sign*.18,'#e0e2d8',.65,.3,.7);}
 }
 if(isOneWay(t)&&!overlayColor&&zoom>=.65&&(x+y)%2===0){
  const d=t.roadFlow.out,len=Math.hypot(...d)||1,ux=d[0]/len,uy=d[1]/len;
  for(const offset of profile.offsets){
   const p=(u,v)=>project(anchor.x+ux*u-uy*(offset+v),anchor.y+uy*u+ux*(offset+v),deck+.3);
   line(p(-.13,0),p(.13,0),'#e6e7df',Math.max(.7,.85*zoom));
   line(p(.13,0),p(.04,-.045),'#e6e7df',Math.max(.7,.85*zoom));line(p(.13,0),p(.04,.045),'#e6e7df',Math.max(.7,.85*zoom));
  }
 }
 // Lamp spacing is tied to world coordinates, never frame time. Keep
 // fixtures away from intersections, ramps, curves and underground roads.
 if(labFull('roadDetail')&&urban&&through&&!overlayColor&&zoom>=.65&&(x+y)%3===0){
  const v=arms[0],s=armSample(v,0),sign=(x+y)%2===0?1:-1;
  const old=pickCell;pickCell=null;
  roadLamp(anchor.x+s.nx*(half+.085)*sign,anchor.y+s.ny*(half+.085)*sign,deck,-s.nx*sign,-s.ny*sign);
  if(median&&profile.median==='green'&&arms.every(v=>roadClass(state.tiles[v.j])==='avenue')&&(x+y)%6===0)roadShrub(anchor.x,anchor.y,deck,.047);
  pickCell=old;
 }
 // Low parapets trace the real deck edge, not the parcel boundary.
 if(raised){
  const old=pickCell;pickCell=null;
  const rail=(sample,from,to)=>{
   const steps=8;
   for(const sign of [-1,1])for(let i=0;i<steps;i++){
    const p=sample(from+(to-from)*i/steps),q=sample(from+(to-from)*(i+1)/steps);
    const edge=(s,z)=>project(s.x+s.nx*(s.w+.035)*sign,s.y+s.ny*(s.w+.035)*sign,s.z+z);
    polygon([edge(p,.2),edge(q,.2),edge(q,2.2),edge(p,2.2)],'#919e99');
    line(edge(p,2.2),edge(q,2.2),'#d2d8cf',Math.max(.6,.8*zoom));
   }
  };
  if(ordinary.length<=2)for(const [i,v] of ordinary.entries())rail(t=>armSample(v,t),corner?.from[i]??0,.5);
  if(corner)rail(t=>cornerSection(corner,t),0,1);
  pickCell=old;
 }
 // Tunnel portal at the surface, visible even in normal view.
 for(const j of portals){const b=roadPoint(state,j,N),dx=b.x-anchor.x,dy=b.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,z=deck;
  const w=half+.105,position=Math.min(.37,d*.49),at=(side,height,depth=0)=>project(anchor.x+ux*(position+depth)-uy*side,anchor.y+uy*(position+depth)+ux*side,z+height);
  const old=pickCell;pickCell=null;
  for(const sign of [-1,1]){
   polygon([at(sign*w,0,-.29),at(sign*w,0),at(sign*w,8),at(sign*w,1.5,-.29)],'#85918a','#6c7972');
  }
  const arch=(width,top)=>[at(-width,0),at(width,0),at(width,top-2),at(width*.70,top),at(-width*.70,top),at(-width,top-2)];
  polygon(arch(w,8),'#adb7ad','#6c7972');
  polygon(arch(half,6.5),'#263035');
  line(at(-w*.70,8),at(w*.70,8),'#d1d5c8',Math.max(1,1.5*zoom));pickCell=old;
 }
 // Derived traffic control; nothing is persisted and no new toolbar button.
 const junction=trafficPool.forecast.controls.get(k);
 if(junction?.kind==="roundabout"&&!overlayColor){
  const next=roadPoint(state,junction.next,N),dx=next.x-anchor.x,dy=next.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
  const p=project(anchor.x+ux*.24,anchor.y+uy*.24,roadDeck(t)*9+2),q=project(anchor.x+ux*.06,anchor.y+uy*.06,roadDeck(t)*9+2);
  line(q,p,"#f0e8d0",Math.max(1,1.3*zoom));
  for(const sign of [-1,1])line(p,project(anchor.x+ux*.08-uy*.09*sign,anchor.y+uy*.08+ux*.09*sign,roadDeck(t)*9+2),"#f0e8d0",Math.max(1,1.3*zoom));
  for(const j of junction.external){const b=roadPoint(state,j,N),vx=b.x-anchor.x,vy=b.y-anchor.y,len=Math.hypot(vx,vy)||1,x=vx/len,y=vy/len,z=roadDeck(t)*9+2;
   const p=project(anchor.x+x*.38-y*.15,anchor.y+y*.38+x*.15,z),q=project(anchor.x+x*.38+y*.15,anchor.y+y*.38-x*.15,z);line(p,q,"#f1e8d3",Math.max(1,2*zoom));
  }
 }else if(junction&&!overlayColor){
  const phase=junction.kind==="signal"?signalPhase(junction,state.minute):junction.major;
  for(const [axis,approaches] of junction.axes.entries())for(const j of approaches){
   const p=roadPoint(state,j,N),dx=p.x-anchor.x,dy=p.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
   const x=anchor.x+ux*.34-uy*.23,y=anchor.y+uy*.34+ux*.23,z=roadDeck(t)*9+2;
   const base=project(x,y,z);
   if(junction.kind==="signal"){
    const top=project(x,y,z+8);
    line(base,top,'#354145',Math.max(1,1.4*zoom));
    ctx.fillStyle='#283438';ctx.fillRect(top[0]-2.6*zoom,top[1]-2.6*zoom,5.2*zoom,5.2*zoom);
    ctx.fillStyle=phase===axis?'#62d981':phase===-1?'#f5c867':'#eb635b';ctx.beginPath();ctx.arc(top[0],top[1],Math.max(1.3,1.8*zoom),0,Math.PI*2);ctx.fill();
   }else if(axis!==junction.major){
    const top=project(x,y,z+5);line(base,top,'#354145',Math.max(1,zoom));
    ctx.fillStyle='#f1e8d3';ctx.strokeStyle='#b45748';ctx.lineWidth=Math.max(.7,zoom);ctx.beginPath();ctx.moveTo(top[0]-2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0]+2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0],top[1]+2.5*zoom);ctx.closePath();ctx.fill();ctx.stroke();
   }
  }
 }
 ctx.restore();
}
function drawPedestrian(p){
 const za=heightAt(p.from%N,Math.floor(p.from/N)),zb=heightAt(p.to%N,Math.floor(p.to/N)),z=za+(zb-za)*p.alpha;
 const [x,y]=project(p.x,p.y,z+1);if(x<0||x>w||y<0||y>h+10)return;
 ctx.save();ctx.lineCap='round';line([x,y],[x+2*zoom,y],'#27383055',2*zoom);
 const step=Math.sin(p.alpha*18)*zoom;
 line([x,y-3*zoom],[x+step,y],'#384747',1.3*zoom);line([x,y-3*zoom],[x-step,y],'#384747',1.3*zoom);
 line([x,y-3*zoom],[x,y-7*zoom],p.color,3*zoom);
 ctx.fillStyle='#dbb99c';ctx.beginPath();ctx.arc(x,y-8*zoom,1.5*zoom,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawCar(car){
 const ringA=visualRings.get(car.from),ringB=visualRings.get(car.to);
 let sample=null,alpha=car.alpha,reverse=false;
 if(ringA&&ringB&&ringA.id===ringB.id){sample=ringSample(car.from,car.to);const s=sample(alpha),a=sample(Math.min(1,alpha+.001)),b=sample(Math.max(0,alpha-.001)),d=Math.hypot(a.x-b.x,a.y-b.y)||1;car={...car,x:s.x,y:s.y,dx:(a.x-b.x)/d,dy:(a.y-b.y)/d};sample=null;}
 else if(ringA||ringB){const ring=ringA||ringB,k=ringA?car.from:car.to,j=ringA?car.to:car.from;sample=roundaboutApproach({x:ring.cx+.5,y:ring.cy+.5},ring.size===4?1:2.08,roadPoint(state,k,N),roadPoint(state,j,N),ringWidth,roadDeck(state.tiles[k])*9+1,roadDeck(state.tiles[j])*9+1);reverse=!ringA;}
 else if(roadTransition(state.tiles[car.from],state.tiles[car.to])!=='through'){const q=visualAccessFor(car.from,car.to);if(q){sample=q.sample;reverse=car.from!==q.h;}}
 if(sample&&!car.nativeConnector){const s=sample(reverse?1-alpha:alpha),sign=reverse?-1:1;car={...car,x:s.x+s.nx*.07*sign,y:s.y+s.ny*.07*sign,dx:s.ny*sign,dy:-s.nx*sign};}
 if(buriedRoad(state.tiles[car.from])||buriedRoad(state.tiles[car.to]))return;
 const za=roadDeck(state.tiles[car.from])*9,zb=roadDeck(state.tiles[car.to])*9;
 const ground=za+(zb-za)*car.alpha;
 const halfL=.18,halfW=car.highway&&Math.min(roadProfile(state.tiles[car.from]).lanesForward,roadProfile(state.tiles[car.to]).lanesForward)===3?.05:car.avenue?.055:car.highway?.065:.075;
 const corner=(l,w,z)=>project(car.x+car.dx*l-car.dy*w,car.y+car.dy*l+car.dx*w,ground+z);
 const a=corner(-halfL,-halfW,4),b=corner(halfL,-halfW,4),c=corner(halfL,halfW,4),d=corner(-halfL,halfW,4);
 const base=[corner(-halfL,-halfW,0),corner(halfL,-halfW,0),corner(halfL,halfW,0),corner(-halfL,halfW,0)];
 const prev=pickCell;pickCell=null; // Cars do not intercept building or road selection.
 polygon(base,'#27383055');
 polygon([b,c,base[2],base[1]],'#4c5a58');
 polygon([c,d,base[3],base[2]],'#647371');
 polygon([a,b,c,d],car.color,'#53615c');
 const glass=halfW*.78;
 polygon([corner(-.055,-glass,4.4),corner(.07,-glass,4.4),corner(.07,glass,4.4),corner(-.055,glass,4.4)],'#607b80');
 for(const sign of [-1,1]){
  const front=corner(halfL,halfW*.65*sign,2.2),rear=corner(-halfL,halfW*.65*sign,2.2);
  ctx.fillStyle='#f4ebcb';ctx.fillRect(front[0]-.6*zoom,front[1]-.5*zoom,1.2*zoom,zoom);
  ctx.fillStyle='#ba6455';ctx.fillRect(rear[0]-.6*zoom,rear[1]-.5*zoom,1.2*zoom,zoom);
 }
 pickCell=prev;
}
function urbanMarkerHeight(k){const a=urbanAppearance(state,k);return a?a.height+16:42;}
function agedColor(hex,condition){
 const value=parseInt(hex.slice(1),16),f=Math.max(0,Math.min(1,(100-condition)/100));
 const rgb=[(value>>16)&255,(value>>8)&255,value&255];
 return '#'+rgb.map((v,i)=>Math.round(v*(1-f*.72)+[124,121,105][i]*f*.72).toString(16).padStart(2,'0')).join('');
}
// Stable cosmetic variation: no additional simulation or save fields.
function sceneryRandom(k,salt){let v=Math.imul(k+1,374761393)^Math.imul(salt+1,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967296;}
function tintTerrain(hex,amount){
 const n=parseInt(hex.slice(1),16),channel=s=>Math.max(0,Math.min(255,((n>>s)&255)+amount)).toString(16).padStart(2,'0');return '#'+channel(16)+channel(8)+channel(0);
}
const terrainColors=['#a8bf91','#a6bc8d','#a2b789','#9eb285','#98ad80','#92a67c','#8c9e76','#899673','#878f70','#898d76','#92937e','#9b9a88','#aaa99a'];
function landscapeTile(x,y,k,t,z,land,heat){
 const editing=!!brush||isRoadTool(tool)||tool==='footpath'||!!zones[tool]||tool==='flatten'||tool==='district'||tool==='bulldoze';
 const mesh=activeWorldSurface()?.cellTriangles(x,y);
 if(mesh){for(const world of mesh.triangles){
  const points=world.map(v=>project(v.x,v.y,v.z*27)),center=world.reduce((p,v)=>({x:p.x+v.x/3,y:p.y+v.y/3}),{x:0,y:0}),sample=activeWorldSurface().sample(center.x,center.y);
  const light=Math.round((sample.normal.x*.35-sample.normal.y*.45)*22);
  const base=mesh.material==='water'?'#a49b79':mesh.material==='sand'?'#d6c6a0':mesh.material==='forest'?'#98b182':terrainColors[Math.min(12,Math.max(0,Math.round(sample.z*3)))];
  polygon(points,heat||tintTerrain(base,light),undefined);groundFaces.push({...pickFaces[pickFaces.length-1],world});
 }
 for(const wall of mesh.walls||[]){const old=pickCell;pickCell=null;polygon(wall.map(v=>project(v.x,v.y,v.z*27)),'#9e9380','#817865');pickCell=old;}
 // Draw clipped horizontal water separately from the terrain. The picker
 // uses the visible water polygon, but returns the bed height for editing.
 for(const water of mesh.water){
  const points=water.map(v=>project(v.x,v.y,v.z*27));
  polygon(points,'#83aeb9',undefined);
  for(let i=1;i+1<water.length;i++)groundFaces.push({cell:{x,y},world:[water[0],water[i],water[i+1]],points:[points[0],points[i],points[i+1]],water:true});
 }
 return;}
 else{tile(x,y,heat||land,editing?'#85977d66':undefined);groundFaces.push(pickFaces[pickFaces.length-1]);}
 if(heat||t.kind||t.zone)return;
 const old=pickCell;pickCell=null;
 if(t.terrain==='water'){
  if(sceneryRandom(k,8)>.63&&zoom>.65){const u=.17+sceneryRandom(k,9)*.45,v=.2+sceneryRandom(k,10)*.55;line(project(x+u,y+v,z+.1),project(x+u+.22,y+v,z+.1),'#cee1df70',Math.max(.55,.65*zoom));}
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].terrain==='water')continue;
   const u=dx===1?1:0,v=dy===1?1:0;
   line(project(x+u,y+v,z+.2),project(x+(dx?u:1),y+(dy?v:1),z+.2),'#dce4d0a0',1.8*zoom);
  }
 }else if(t.terrain!=='forest'&&zoom>.8&&sceneryRandom(k,3)>.67){
  const u=.15+sceneryRandom(k,4)*.6,v=.15+sceneryRandom(k,5)*.6;
  line(project(x+u,y+v,z+.2),project(x+u+.09,y+v-.04,z+.2),t.terrain==='sand'?'#c0b28e70':'#788f6260',.9*zoom);
 }
 pickCell=old;
}
function scenicTree(x,y,k,salt,height=19,conifer=false){
 const old=pickCell;pickCell=null;
 const z=old?heightAt(old.x,old.y):0,at=(u,v,h)=>project(x+u,y+v,z+h);
 const radius=conifer?.17:.19,variation=Math.floor(sceneryRandom(k,salt)*12)-6;
 polygon([at(-.13,.03,.2),at(.21,.03,.2),at(.29,.18,.2),at(-.03,.18,.2)],'#425b3930');
 line(at(0,0,0),at(0,0,height*.55),'#82755b',Math.max(1,2.1*zoom));
 if(conifer){
  for(const [h,r] of [[height*.62,radius],[height*.82,radius*.75],[height,radius*.52]]){
   const apex=at(0,0,h),left=at(-r,r,h-height*.40),right=at(r,r,h-height*.40),back=at(r,-r,h-height*.40);
   polygon([apex,left,right],tintTerrain('#587b50',variation));polygon([apex,right,back],tintTerrain('#3e6544',variation));
  }
 }else{
  const top=at(0,0,height),left=at(-radius,0,height*.64),front=at(0,radius,height*.55),right=at(radius,0,height*.65),back=at(0,-radius,height*.72);
  polygon([top,left,front],tintTerrain('#80a065',variation));polygon([top,front,right],tintTerrain('#648b54',variation));polygon([top,right,back],tintTerrain('#51764b',variation));
 }
 pickCell=old;
}
function drawPark(x,y,k){
 tile(x,y,'#91ad79');
 urbanGroundRect(x+.06,y+.06,.88,.88,'#a9bf8e');
 urbanGroundRect(x+.44,y+.06,.12,.88,'#d9c9a7');
 urbanGroundRect(x+.06,y+.44,.88,.12,'#d9c9a7');
 for(const [i,u,v] of [[0,.22,.22],[1,.78,.22],[2,.22,.78],[3,.78,.78]])scenicTree(x+u,y+v,k,i,14+sceneryRandom(k,i)*5,i===2);
 const old=pickCell;pickCell=null;const z=heightAt(x,y);
 line(project(x+.34,y+.36,z+2),project(x+.60,y+.36,z+2),'#806b50',2*zoom);
 line(project(x+.64,y+.66,z+2),project(x+.64,y+.85,z+2),'#806b50',2*zoom);
 pickCell=old;
}
function drawParkModule(x,y,k,kind){
 const z=heightAt(x,y),at=(u,v,h=1)=>project(x+u,y+v,z+h);
 if(kind==='parkgarden'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#a9bf8e');
  for(const [i,u,v] of [[0,.24,.24],[1,.76,.24],[2,.24,.76],[3,.76,.76]]){scenicTree(x+u,y+v,k,i,15+i,false);urbanGroundRect(x+u-.07,y+v-.07,.14,.14,i%2?'#d4a6a1':'#e7d19b');}
 }else if(kind==='parkplaza'){
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d9c9b2');
  for(let u=.25;u<.8;u+=.2)line(at(u,.12),at(u,.88),'#bcb09b',.7*zoom);
  for(let v=.25;v<.8;v+=.2)line(at(.12,v),at(.88,v),'#bcb09b',.7*zoom);
  for(const u of [.20,.80])line(at(u,.24,2),at(u,.76,2),'#826d55',2.4*zoom);
 }else if(kind==='parkplayground'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#e1c28d');
  block(x+.22,y+.23,.22,.22,10,'#cf9d68');
  polygon([at(.22,.23,10),at(.44,.23,10),at(.44,.10,2),at(.22,.10,2)],'#739da8');
  for(const u of [.60,.83])line(at(u,.28),at(u,.28,11),'#857c6c',2*zoom);
  line(at(.60,.28,11),at(.83,.28,11),'#857c6c',2*zoom);
  line(at(.70,.28,11),at(.70,.28,4),'#777d73',zoom);
  line(at(.66,.28,4),at(.74,.28,4),'#b57554',2*zoom);
 }else{
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d5cbb5');
  polygon([at(.50,.12),at(.88,.50),at(.50,.88),at(.12,.50)],'#8c9e9b');
  polygon([at(.50,.22,2),at(.78,.50,2),at(.50,.78,2),at(.22,.50,2)],'#86bbc7');
  block(x+.45,y+.45,.10,.10,7,'#c6c9bd');
  for(const u of [-.08,.08])line(at(.50,.50,13),at(.50+u,.50,4),'#d2eaed',1.2*zoom);
 }
}
function urbanGroundRect(x,y,w,h,color){
 polygon([localProject(x,y,.5),localProject(x+w,y,.5),localProject(x+w,y+h,.5),localProject(x,y+h,.5)],color);
}
function drawUrbanFootprint(bounds,b,root){
 const {turn,x,y,w,h,world}=urbanFacadeFrame(bounds,urbanFront(state,root,roadCache).side);
 const at=(u,v,z=0)=>localProject(...world(u,v),z);
 const localSides=cameraFrontSides((rotation+turn)%4);
 const visible=(dx,dy)=>localSides.some(p=>p[0]===dx&&p[1]===dy);
 const volume=(u,v,dx,dy,z,c)=>{
  const corners=[[u,v],[u+dx,v],[u+dx,v+dy],[u,v+dy]],top=corners.map(p=>at(...p,z)),base=corners.map(p=>at(...p));
  const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
  for(const [i,d] of localSides.entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
  polygon(top,c,'#64796c');
 };
 const ground=(u,v,dx,dy,c)=>polygon([at(u,v,.5),at(u+dx,v,.5),at(u+dx,v+dy,.5),at(u,v+dy,.5)],c);
 const tree=(u,v,...args)=>scenicTree(...world(u,v),...args);
 const q=b.quality,d=b.density,industrial=b.urban==='industrial',res=b.urban==='residential';
 const a=urbanAppearance(state,root),v=a.variant,H=a.height,wear=a.condition,roof=agedColor(a.roof,wear);
 const c=color=>agedColor(color,wear),window=a.closed?'#4e544d':c(q===1?'#657b78':'#afd0d7');
 const garden=res&&d===1&&q===3,parking=!res&&(w*h>1||d===1&&b.retail);
 const inset=garden?.23:.10,front=parking?.23:inset;
 const X=x+inset,Y=y+inset,W=w-2*inset,D=h-inset-front;
 if(labFull('buildingDetail')&&!garden&&!parking)ground(x+w*.46,Y+D,w*.08,front-.015,c('#c9c7b7'));
 if(!labFull('buildingDetail')){volume(X,Y,W,D,H,roof);return;}
 // Setbacks are decoration only; all geometry fits inside the reserved footprint.
 if(garden){
  ground(x+.04,y+.04,w-.08,h-.08,c('#9ab58b'));
  ground(x+w*.46,y+h-.22,w*.08,.20,c('#d7c9b4'));
  for(const [i,dx] of [.15,w-.15].entries())tree(x+dx,y+h-.15,root,40+i,9+i*2,false);
 }else if(parking){
  ground(x+.05,y+h-.20,w-.10,.16,c('#858e88'));
  for(let p=.16;p<w-.1;p+=.24)line(at(x+p,y+h-.19,1),at(x+p,y+h-.05,1),c('#d6d9c9'),1.2*zoom);
 }
 volume(X,Y,W,D,H,roof);
 // Cladding, windows and entrances on both visible facades.
 const wallY=Y+D,wallX=X+W;
 const pitch=v===1?.21:.25;
 // Alternate facades are visible after rotating the camera.
 if(localSides.some(([dx,dy])=>dx<0||dy<0)){for(const [dx,dy] of localSides){if(dx===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(X,u,floor),at(X,u+.09,floor),window,2.8*zoom);}if(dy===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=X+.12;u<wallX-.13;u+=pitch)line(at(u,Y,floor),at(u+.09,Y,floor),window,2.8*zoom);}}}
 if(industrial){
  if(visible(0,1))for(let u=X+.10;u<wallX-.10;u+=pitch)line(at(u,wallY,7),at(u+.10,wallY,7),window,2.8*zoom);
  if(visible(0,1))for(let u=X+.13;u<wallX-.12;u+=.35)line(at(u,wallY,3),at(u,wallY,12),c('#738078'),1.3*zoom);
  if(q===1){for(let j=0;j<d;j++)volume(X+.10+j*W/(d+1),Y+.10,.10,.13,H+12,c('#969487'));}
  else if(q===2){for(let j=0;j<Math.min(3,d+1);j++)volume(X+.10+j*W/(d+2),Y+.12,.14,.19,H+4,c('#b9c0b3'));}
  else for(let j=0;j<3;j++)line(at(X+.10,Y+D*(.25+j*.22),H+1),at(wallX-.10,Y+D*(.25+j*.22),H+1),c('#668a9d'),2.7*zoom);
 }else{
  const floorStep=res?9:8;
  for(let floor=8;floor<H-2;floor+=floorStep){
   if(visible(0,1))for(let u=X+.12;u<wallX-.13;u+=pitch){
    line(at(u,wallY,floor),at(u+.09,wallY,floor),window,2.8*zoom);
    if(res&&d>1&&v===0)line(at(u-.02,wallY,floor-3),at(u+.11,wallY,floor-3),c('#d2d3c5'),1.8*zoom);
   }
   if(visible(1,0))for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(wallX,u,floor),at(wallX,u+.09,floor),window,2.8*zoom);
   if(visible(0,1)&&!res&&v===0)line(at(X+.06,wallY,floor-3),at(wallX-.06,wallY,floor-3),c('#d7dcd1'),1.1*zoom);
  }
  if(res&&d===1&&v!==1&&!garden){
   const mid=Y+D/2,peak=H+8;
   polygon([at(X,Y,H),at(wallX,Y,H),at(wallX,mid,peak),at(X,mid,peak)],c(v===0?'#9e7763':'#75877e'));
   polygon([at(X,mid,peak),at(wallX,mid,peak),at(wallX,wallY,H),at(X,wallY,H)],c(v===0?'#bc9076':'#97a69a'));
   if(visible(1,0))polygon([at(wallX,Y,H),at(wallX,mid,peak),at(wallX,wallY,H)],roof);
   if(visible(-1,0))polygon([at(X,Y,H),at(X,mid,peak),at(X,wallY,H)],roof);
  }else if(garden||d>1&&v===2){
   volume(X+W*.24,Y+D*.24,W*.52,D*.52,H+5,c('#d0d7c9'));
  }else if(d>1&&!res&&!b.retail){
   volume(X+W*.32,Y+D*.32,W*.36,D*.36,H+4,c('#a8b9bb'));
  }
  if(b.retail&&visible(0,1)){
   line(at(X+.06,wallY,7),at(wallX-.06,wallY,7),a.closed?'#77766a':c(['#d6b37a','#799ba7','#9cae81'][v]),3.4*zoom);
   if(v===0)for(let u=X+.13;u<wallX-.10;u+=.20)line(at(u,wallY,7),at(u+.055,wallY,7),c('#f4e5c9'),3.4*zoom);
  }else if(visible(0,1))line(at(X+W*.5,wallY,1),at(X+W*.5,wallY,6),c('#60776d'),3.5*zoom);
 }
 if(wear<=50&&visible(0,1)){
  line(at(X+W*.62,wallY,H*.63),at(X+W*.56,wallY,H*.40),c('#605e55'),1.1*zoom);
  line(at(X+W*.56,wallY,H*.40),at(X+W*.65,wallY,H*.25),c('#605e55'),1.1*zoom);
 }
 if(a.closed&&visible(0,1)){
  for(let u=X+.13;u<wallX-.12;u+=pitch)line(at(u,wallY,4),at(u+.10,wallY,10),'#82765f',2.4*zoom);
 }
}
const hudLevels=Array.from({length:7},(_,i)=>{const el=document.createElement('span');el.textContent=i===3?'0':i>3?'+'+(i-3):String(i-3);$('road-hud-levels').append(el);return el;});
function updateRoadHUD(p=null){
 const hud=$('road-build-hud'),visible=isRoadTool(tool)||tool==='footpath';hud.hidden=!visible;if(!visible)return;
 $('road-hud-tool').textContent=labels[tool];$('road-hud-level').textContent=roadParallel?'Parallel pair':roadBridge?'Bridge +'+roadLevel:roadLevel===0?'Ground':roadLevel>0?'+'+roadLevel+' · Elevated':roadLevel+' · Tunnel';
 hudLevels.forEach((el,i)=>el.dataset.active=String(i-3===roadLevel));
 $('road-hud-hint').textContent=freeCurveEnabled()?(brush?.curveStage===1?'2/3 · Click control point':brush?.curveStage===2?'3/3 · Click destination · Esc to cancel':'1/3 · Click start'):roadParallel?'Drag first road · second road follows at selected spacing':roadChainEnabled()?'Click start, then click each endpoint · Esc or right-click to stop':'PgUp / PgDn · Drag to build';
 const panel=$('road-hud-plan');panel.hidden=!p;hud.dataset.invalid=String(!!p?.error);if(!p)return;
 const metrics=$('road-hud-metrics');metrics.textContent='';
 if(brush&&isRoadTool(brush.kind)&&!p.closed&&p.cells.length>1){const a=roadAnchorPoint(brush.from),b=roadAnchorPoint(brush.to),dx=b.x-a.x,dy=b.y-a.y;metrics.textContent='Direct '+Math.hypot(dx,dy).toFixed(2)+' parcels · '+((Math.atan2(dy,dx)*180/Math.PI+360)%360).toFixed(1)+'°'+(brush.to.snap==='node'?' · Node snap':'');}
 $('road-hud-length').textContent=p.cells.length+' parcels'+(p.parallel?' · two roads':p.closed?(p.roundabout?' · roundabout':' · block'):'');$('road-hud-cost').textContent='$'+p.cost.toLocaleString('en-US');
 const profile=p.profile||[],graph=$('road-hud-profile');graph.hidden=profile.length<2;
 let detail=p.conversion?conversionNotice(p):p.error||'Ready to build';
 if(!p.error&&profile.length){
  const first=profile[0],last=profile.at(-1),rise=last.deck-first.deck,skips=profile.filter(v=>v.skip).length;
  detail=(p.bridge?'Bridge peak +'+(Math.max(...profile.map(v=>v.deck))-first.deck):rise>0?'Climb +'+rise:rise<0?'Descent '+rise:'Level deck')+' height units'+(skips?' · '+skips+' separated crossing(s)':'');
 }
 if(!p.error&&p.parallel)detail='Two roads · '+p.spacing+' parcel centerline spacing';
 if(!p.conversion&&!p.error&&p.ramps)detail+=' · '+p.ramps+' highway access';
 $('road-hud-detail').textContent=detail;
 if(!graph.hidden){
  const ground=profile.map(v=>state.tiles[v.k].elevation||0),deck=profile.map(v=>v.deck),lo=Math.min(...ground,...deck)-1,hi=Math.max(...ground,...deck)+1;
  const path=values=>values.map((v,i)=>(i?'L':'M')+(5+i*210/(values.length-1)).toFixed(1)+' '+(51-(v-lo)/(hi-lo)*46).toFixed(1)).join(' ');
  $('road-hud-ground').setAttribute('d',path(ground));$('road-hud-deck').setAttribute('d',path(deck));
 }
}
function renderSpatial(){
 const study=spatialStudy(),center=N/2,at=(x,y,z=0)=>project(center+x,center+y,z),depth=p=>cameraDepth(center+p[0],center+p[1],N,rotation);
 pickCell=null;pickFaces=[];groundFaces=[];deckFaces=[];
 // A true sampled terrain mesh with constant dimensions and fixed pixel resolution.
 const faces=study.faces.slice().sort((p,q)=>p.reduce((s,v)=>s+depth(v),0)-q.reduce((s,v)=>s+depth(v),0));
 for(const face of faces){const [p,q,r]=face,ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz)||1;const shade=Math.round((-.4*nx-.3*ny+.85*nz)/len*16);polygon(face.map(v=>at(...v)),tintTerrain('#a3b991',shade),labSettings.grid?'#75896c55':null);}
 if(labSettings.occupancy){
  const {flags,occupied}=study.occupancy,{side,step,size}=study;
  for(const k of occupied.slice().sort((a,b)=>depth([a%side,Math.floor(a/side)])-depth([b%side,Math.floor(b/side)]))){
   const x=-size/2+(k%side)*step,y=-size/2+Math.floor(k/side)*step,flag=flags[k];
   polygon([at(x,y,.7),at(x+step,y,.7),at(x+step,y+step,.7),at(x,y+step,.7)],flag===3?'#d65b52':flag===1?'#56788d':'#d4a85f',labSettings.grid?'#ffffff88':null);
  }
  return;
 }
 if(labShow('roads'))for(const points of study.roads){
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  // Draw fixed-width world-space ribbons, not screen-space lines.
  for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
   for(const [half,color,z] of [[SPATIAL_ROAD_HALF_WIDTH,'#c6c8bc',.2],[.27,'#505b60',.3]])polygon([at(p[0]+nx*half,p[1]+ny*half,z),at(q[0]+nx*half,q[1]+ny*half,z),at(q[0]-nx*half,q[1]-ny*half,z),at(p[0]-nx*half,p[1]-ny*half,z)],color);
   if(labFull('roadDetail'))for(let d=.15;d<len;d+=.36){const e=Math.min(len,d+.16);line(at(p[0]+dx*d/len,p[1]+dy*d/len,.45),at(p[0]+dx*e/len,p[1]+dy*e/len,.45),'#e4e4d8',Math.max(.7,zoom));}
  }
  ctx.restore();
 }
 if(labShow('buildings'))for(const v of study.buildings.slice().sort((p,q)=>depth([p.x+p.w/2,p.y+p.d/2])-depth([q.x+q.w/2,q.y+q.d/2]))){
  const x=center+v.x,y=center+v.y;block(x,y,v.w,v.d,v.height,v.color);
  if(labFull('buildingDetail'))for(const [dx,dy] of cameraFrontSides(rotation))for(let z=7;z<v.height-2;z+=8){if(dx)for(let p=.16;p<v.d-.1;p+=.32){const xx=x+(dx>0?v.w:0);line(project(xx,y+p,z),project(xx,y+p+.12,z),'#657c80',2.5*zoom);}else for(let p=.16;p<v.w-.1;p+=.32){const yy=y+(dy>0?v.d:0);line(project(x+p,yy,z),project(x+p+.12,yy,z),'#657c80',2.5*zoom);}}
 }
}
function render(){
 const roadControls=isRoadTool(tool)||tool==='footpath';
 for(const key of ['road-layout-label','road-snap-label','road-level-label'])$(key).hidden=!roadControls;
 $('district-controls').hidden=tool!=='district';
 $('road-convert-label').hidden=!isRoadTool(tool);
 $('road-chain').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||closedRoadMode()||freeCurveMode()||roadLevel!==0;
 const noFreeCurve=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||roadLevel!==0;
 document.querySelector('[data-road-shape="freecurve"]').disabled=noFreeCurve;$('road-mode').querySelector('option[value=freecurve]').disabled=noFreeCurve;
 $('road-parallel-options').hidden=!isRoadTool(tool)||!roadParallel;
 $('road-snap-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-level-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-layout-label').hidden=!roadControls||roadParallel;
 $('road-shapes').hidden=roadParallel;
 for(const b of document.querySelectorAll('[data-road-shape="rectangle"],[data-road-shape="roundabout"]'))b.disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(b.dataset.roadShape==='roundabout'&&tool==='highway');
 for(const value of ['rectangle','roundabout'])$('road-mode').querySelector('option[value='+value+']').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(value==='roundabout'&&tool==='highway');
 $('zoning-controls').hidden=!zones[tool];$('terrain-controls').hidden=tool!=='flatten';$('removal-controls').hidden=tool!=='bulldoze';$('terrain-radius').disabled=terrainMode==='level'||wallMode();$('terrain-strength').disabled=terrainMode==='level'||terrainMode==='excavateWater'||wallMode();
 updateRoadHUD();
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#d8e2d2';ctx.fillRect(0,0,w,h);
 if(spatialActive()){renderSpatial();return;}
 pickFaces=[];groundFaces=[];deckFaces=[];const roads=roadCache,cityStats=cityStatsCache;frameCars=labShow('traffic')&&labShow('roads')?trafficFrame(trafficPool,state.minute,N):[];const walkersByCell=new Map();for(const p of labShow('traffic')&&labShow('roads')?pedestrianFrame(trafficPool,state.minute):[]){const list=walkersByCell.get(p.cell)||[];list.push(p);walkersByCell.set(p.cell,list);}const carsByCell=new Map();for(const car of frameCars){if(car.nativeConnector)continue;if(!carsByCell.has(car.cell))carsByCell.set(car.cell,[]);carsByCell.get(car.cell).push(car);}
 // Clip traversal to a padded isometric viewport. Include tall buildings
 // and the frontmost parcel of merged lots even if the ground is offscreen.
 visualRings=detectRoundabouts(state,N);visualAccess=new Map();
 const raised=[],visible=[],surfaceRoads=[];const o=origin(),padX=120*zoom,padY=240*zoom;
 const minSum=Math.max(0,Math.floor((-o.y-padY)/(12*zoom))),maxSum=Math.min(2*N-2,Math.ceil((h-o.y+padY)/(12*zoom)));
 const minDiff=(-o.x-padX)/(24*zoom),maxDiff=(w-o.x+padX)/(24*zoom);
 for(let sum=minSum;sum<=maxSum;sum++)for(let x=Math.max(0,sum-N+1,Math.floor((sum+minDiff)/2));x<=Math.min(N-1,sum,Math.ceil((sum+maxDiff)/2));x++){
  const viewY=sum-x,world=cameraCell(x,viewY,N,-rotation);{const x=world.x,y=world.y;const k=id(x,y),t=state.tiles[k],z=heightAt(x,y);pickCell={x,y};visible.push({x,y,k,t,z});
  const level=t.elevation||0,variation=Math.floor(sceneryRandom(k,1)*9)-4;
  if(!activeWorldSurface())for(const [i,[dx,dy]] of cameraFrontSides(rotation).entries()){const other=heightAt(x+dx,y+dy);if(z<=other)continue;const [p,q]=sidePoints(x,y,dx,dy,z),[r,s]=sidePoints(x,y,dx,dy,other);polygon([p,q,s,r],tintTerrain(i?'#919c80':'#798773',variation));if(z-other>=18){const [u,v]=sidePoints(x,y,dx,dy,z-8);line(u,v,i?'#b2ac9280':'#a6a28c80',1.2*zoom);}}
  const base=t.terrain==='water'?'#84acb5':t.terrain==='sand'?'#d6c6a0':t.terrain==='forest'?(level>=8?'#899a75':'#98b182'):terrainColors[Math.min(12,level)];
  const land=tintTerrain(base,variation),heat=(overlay==='air'||overlay==='soil'||overlay.startsWith('resource'))?overlayCells.get(k)?.level.color:null;
  landscapeTile(x,y,k,t,z,land,heat);
  // Stone revetments follow parcel boundaries without taking building space.
  for(const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;
   const edge=retainingEdge(state,k,id(nx,ny));if(!edge?.built)continue;
   const other=heightAt(nx,ny);
   if(z<other||z===other&&t.terrain==='water')continue;
   const base=Math.min(z,other),top=z+1.4,[a,b]=sidePoints(x,y,dx,dy,top),[c,d]=sidePoints(x,y,dx,dy,base-(edge.shore?2:0));
   if(z>other&&cameraFrontSides(rotation).some(v=>v[0]===dx&&v[1]===dy)||edge.shore&&z===other){polygon([a,b,d,c],dx===1?'#858d8c':'#a1a5a0','#666e6c');for(let q=base+5;q<top-2;q+=6){const [u,v]=sidePoints(x,y,dx,dy,q);line(u,v,'#6f767777',.65*zoom);}}
   line(a,b,'#717b77',4*zoom);line(a,b,'#c8cbc0',2.1*zoom);
  }
  if(tool==='district'){const d=districtAt(state,k);if(d){tile(x,y,d.color+'66');for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].district!==d.id){const [a,b]=sidePoints(x,y,dx,dy,z+1,.025);line(a,b,d.color,2.5*zoom);}}}}
  if(labShow('roads')&&t.kind==='road'&&!buriedRoad(t)){const item={x,y,k,road:roadTypes[roadClass(t)]};if(raisedRoad(t))raised.push(item);else surfaceRoads.push(item);}
 }}
 // Terrain first, then all ground road material layers, then buildings.
 // This prevents a neighboring ground tile or curb from painting over asphalt.
 for(const pass of ['base','asphalt','markings']){if(labShow('roads'))drawNativeConnections(pass);for(const {x,y,k,road} of surfaceRoads){pickCell={x,y};drawRoad(x,y,k,road,overlayCells.get(k)?.level.color,pass);}}
 for(const {x,y,k,t,z} of visible){pickCell={x,y};const level=t.elevation||0;
  const root=urbanRoot(state,k),bounds=root!==null?urbanBounds(state,root):null;
  if(!labShow('buildings')&&(root!==null||t.kind&&t.kind!=='road'&&t.kind!=='footpath'))continue;
  if(!labShow('roads')&&t.kind==='footpath')continue;
  if(bounds&&bounds.lots.length>1){
   const b=catalog[state.tiles[root].kind];tile(x,y,b.density===1&&b.quality===3&&b.urban==='residential'?'#9db78d':zoneColors[b.urban]||'#a6b59e');
   const last=rotation===0?bounds.lots[bounds.lots.length-1]:bounds.lots.reduce((a,b)=>cameraDepth(a%N,Math.floor(a/N),N,rotation)>cameraDepth(b%N,Math.floor(b/N),N,rotation)?a:b);
   if(k===last){
    pickCell={x:root%N,y:Math.floor(root/N)};drawUrbanFootprint(bounds,b,root);
    if(closedBuilding(state,root)){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2,urbanMarkerHeight(root));ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
    const marker=overlayCells.get(root);if(marker){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2, urbanMarkerHeight(root));ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.stroke();}
   }
   continue;
  }
  if(t.kind==='road'){

   for(const car of (carsByCell.get(k)||[]).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation)))if(!raisedRoad(state.tiles[car.from])&&!raisedRoad(state.tiles[car.to]))drawCar(car);
   for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind==='footpath'){
   const center=project(x+.5,y+.5,z+1),links=walkingNeighbors(state,k);ctx.save();ctx.lineCap='round';
   if(!links.length){ctx.fillStyle='#d9c9a7';ctx.beginPath();ctx.arc(center[0],center[1],3*zoom,0,Math.PI*2);ctx.fill();}
   for(const j of links){const b=roadPoint(state,j,N),end=project((x+.5+b.x)/2,(y+.5+b.y)/2,(z+heightAt(j%N,Math.floor(j/N)))/2+1);line(center,end,'#9b947e',8*zoom);line(center,end,'#d9c9a7',6*zoom);if(state.tiles[j].kind==='road')line(end,project(b.x,b.y,heightAt(j%N,Math.floor(j/N))+1),'#d9c9a7',3*zoom);}
   ctx.restore();for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind){
   const v=t.kind;if(facilityView.cells.has(k))drawFacilityPad(x,y,k);else tile(x,y,t.zone?zoneColors[t.zone]:'#a6b59e');
   if(v==='park'){drawPark(x,y,k);}
   else if(catalog[v]?.parent==='park'){drawParkModule(x,y,k,v);}
   else if(catalog[v]?.urban){
    drawUrbanFootprint(bounds,catalog[v],k);
   }else if(['firestation','firebay','clinic','ward','police','patrol'].includes(v)){
    const main=['firestation','clinic','police'].includes(v),height=main?19:13;
    block(x+.10,y+.12,.8,.76,height,colors[v]);
    if(v==='clinic'||v==='ward'){
     line(localProject(x+.30,y+.5,height+1),localProject(x+.70,y+.5,height+1),'#b45f57',2.8*zoom);
     line(localProject(x+.5,y+.30,height+1),localProject(x+.5,y+.70,height+1),'#b45f57',2.8*zoom);
    }else{
     const accent=v==='firestation'||v==='firebay'?'#a95248':'#527c9a';
     block(x+.19,y+.25,.22,.32,height+4,accent);
     line(localProject(x+.47,y+.22,height+1),localProject(x+.47,y+.77,height+1),'#e4e5dc',1.6*zoom);
    }
   }else if(['depot','bulkstorage','grainstorage','oilstorage','timberstorage','goodsdepot'].includes(v)){
    if(v==='grainstorage'||v==='oilstorage'){
     for(const dx of [.16,.55]){block(x+dx,y+.25,.28,.47,v==='grainstorage'?26:15,colors[v]);block(x+dx+.025,y+.29,.23,.39,v==='grainstorage'?28:17,'#d6d5c6');}
    }else if(v==='bulkstorage'||v==='timberstorage'){
     block(x+.10,y+.12,.80,.76,3,'#b5b5a6');
     for(let i=0;i<3;i++)block(x+.15,y+.19+i*.22,.68,.13,v==='timberstorage'?7:10,v==='timberstorage'?'#947354':['#aba59a','#626f69','#af8973'][i]);
    }else{
     block(x+.10,y+.14,.80,.70,v==='depot'?18:23,colors[v]);for(let i=0;i<3;i++)block(x+.18+i*.23,y+.64,.17,.20,7,'#d3d4c6');
    }
   }else if(['toolworks','toolline','machineworks','machineline','furnitureworks','furnitureline','precastworks','precastline'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.10,y+.12,.78,.73,group==='machinery'?25:19,colors[v]);
    if(group==='machinery'||group==='tools'){
     block(x+.18,y+.22,.28,.28,group==='machinery'?29:22,'#a3a9a7');
     for(let i=0;i<3;i++)block(x+.21+i*.22,y+.68,.15,.12,7,'#73847f');
    }else if(group==='furniture'){
     for(let i=0;i<3;i++)block(x+.18,y+.65+i*.065,.58,.045,6,'#947455');
     block(x+.52,y+.18,.22,.24,22,'#d2c4aa');
    }else{
     for(let i=0;i<3;i++)block(x+.16+i*.23,y+.62,.17,.24,8,'#d0cdc1');
     block(x+.60,y+.17,.17,.20,25,'#a5aa9c');
    }
   }else if(['steelmill','blastfurnace','refinery','distillation','sawmill','sawline','foodplant','packline','cementplant','cementkiln'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.12,y+.12,.76,.72,group==='steel'?24:group==='fuel'?17:19,colors[v]);
    if(group==='steel'||group==='cement'){
     block(x+.62,y+.20,.16,.19,34,'#8d9089');
     block(x+.22,y+.28,.26,.28,group==='steel'?28:23,'#a4a89b');
     block(x+.22,y+.62,.42,.15,8,'#858b82');
    }else if(group==='fuel'){
     for(const dx of [.18,.53]){block(x+dx,y+.20,.25,.38,30,'#a6b2ad');block(x+dx+.025,y+.23,.20,.32,32,'#c1c8bc');}
     line(localProject(x+.30,y+.40,34),localProject(x+.66,y+.40,34),'#778d86',2.3*zoom);
    }else if(group==='lumber'){
     for(let i=0;i<3;i++)block(x+.16,y+.68+i*.055,.60,.04,7,'#977453');
    }else{
     block(x+.25,y+.20,.22,.26,22,'#e2dfc8');block(x+.60,y+.50,.18,.24,12,'#9eaaa0');
    }
   }else if(v==='farm'||v==='cropfield'){
    for(let i=0;i<5;i++){const y0=y+.12+i*.15;block(x+.10,y0,.80,.075,2,i%2?'#829956':'#a6b76d');}
    if(v==='farm'){block(x+.12,y+.12,.36,.35,15,'#b89872');block(x+.62,y+.13,.20,.22,17,'#bfc1ab');}
   }else if(v==='forestry'||v==='loggingplot'){
    if(v==='forestry'){block(x+.12,y+.13,.38,.34,14,'#ae9979');block(x+.54,y+.13,.32,.20,5,'#92765e');}
    for(const [dx,dy,h] of [[.26,.65,14],[.69,.66,19]]){block(x+dx-.035,y+dy-.035,.07,.07,6,'#897e65');const a=localProject(x+dx,y+dy,h),b=localProject(x+dx+.17,y+dy+.14,4),c=localProject(x+dx-.17,y+dy+.14,4),d=localProject(x+dx-.17,y+dy-.14,4);polygon([a,b,c],'#577e5f');polygon([a,c,d],'#75966d');}
   }else if(['mine','crusher','coalmine','coalshaft','ironmine','ironshaft','oilwell','oilpump'].includes(v)){
    block(x+.12,y+.14,.76,.72,7,colors[v]);
    if(v==='oilwell'||v==='oilpump'){
     block(x+.18,y+.22,.26,.30,20,colors[v]);block(x+.60,y+.57,.23,.26,13,'#84918a');
     line(localProject(x+.3,y+.36,22),localProject(x+.75,y+.35,17),'#5f6c64',3*zoom);
     line(localProject(x+.75,y+.35,17),localProject(x+.75,y+.35,7),'#5f6c64',1.5*zoom);
    }else{
     block(x+.16,y+.18,.32,.40,18,colors[v]);
     block(x+.60,y+.23,.20,.26,v==='mine'||v==='crusher'?13:28,'#858c81');
     block(x+.52,y+.63,.28,.18,10,v==='coalmine'||v==='coalshaft'?'#48534f':v==='ironmine'||v==='ironshaft'?'#ab8065':'#c5beae');
    }
   }else if(v==='solar'){
    block(x+.09,y+.12,.82,.76,3,'#b8bba6');
    for(const dx of [.15,.55]){
     const a=localProject(x+dx,y+.18,9),b=localProject(x+dx+.30,y+.18,9),c=localProject(x+dx+.30,y+.78,4),d=localProject(x+dx,y+.78,4);
     polygon([a,b,c,d],colors[v],'#c4d3d9');
     line(localProject(x+dx,y+.48,6.5),localProject(x+dx+.30,y+.48,6.5),'#9fb8c6',.8*zoom);
     line(localProject(x+dx+.15,y+.18,9),localProject(x+dx+.15,y+.78,4),'#9fb8c6',.8*zoom);
    }
   }else if(v==='pump'){
    block(x+.09,y+.12,.82,.76,4,'#b4c4bb');
    block(x+.17,y+.23,.39,.52,15,colors[v]);
    block(x+.63,y+.25,.16,.48,9,'#6c99ac');
    line(localProject(x+.48,y+.38,13),localProject(x+.72,y+.38,13),'#6c99ac',3*zoom);
   }else if(v==='reservoir'){
    block(x+.07,y+.09,.86,.82,6,'#c1c9b7');
    block(x+.15,y+.17,.70,.66,9,colors[v]);
    polygon([localProject(x+.21,y+.23,9.5),localProject(x+.79,y+.23,9.5),localProject(x+.79,y+.77,9.5),localProject(x+.21,y+.77,9.5)],'#72aabb','#bfd7da');
    for(const dy of [.38,.59])line(localProject(x+.28,y+dy,10),localProject(x+.72,y+dy,10),'#a5ced4',.8*zoom);
   }else if(v==='treatment'){
    block(x+.08,y+.1,.84,.80,4,'#a9bdb3');
    for(const dx of [.17,.55]){
     block(x+dx,y+.18,.27,.54,10,colors[v]);
     polygon([localProject(x+dx+.04,y+.23,10.5),localProject(x+dx+.23,y+.23,10.5),localProject(x+dx+.23,y+.67,10.5),localProject(x+dx+.04,y+.67,10.5)],'#709ba6','#e0e4da');
    }
   }else if(v==='rawyard'){
    block(x+.08,y+.12,.84,.76,3,'#b9b6a1');
    for(const [dx,dy] of [[.17,.23],[.48,.22],[.31,.55]])block(x+dx,y+dy,.23,.22,7,colors[v]);
   }else if(v==='processor'||v==='assembly'||v==='warehouse'){
    block(x+.09,y+.12,.82,.76,v==='assembly'?23:18,colors[v]);
    if(v==='processor'){block(x+.58,y+.24,.14,.20,30,'#888f95');block(x+.22,y+.28,.22,.30,24,'#8e9b9b');}
    if(v==='assembly')for(const dx of [.23,.47,.71])line(localProject(x+dx,y+.16,24),localProject(x+dx,y+.83,24),'#d9c8bb',1.2*zoom);
    if(v==='warehouse')for(const dx of [.25,.55])line(localProject(x+dx,y+.18,19),localProject(x+dx,y+.82,19),'#e3e3d6',1.2*zoom);
   }else if(v==='loadingdock'){
    block(x+.08,y+.12,.84,.76,4,'#bfc8bb');
    block(x+.12,y+.18,.32,.64,13,colors[v]);
    for(const dy of [.23,.53]){block(x+.52,y+dy,.27,.21,6,'#d0b78c');}
   }else if(v==='turbine'){
    block(x+.10,y+.13,.8,.74,16,colors[v]);
    block(x+.24,y+.28,.25,.36,23,'#9aa9a6');
    block(x+.58,y+.24,.18,.18,29,'#b1aaa1');
   }else{
    block(x+.10,y+.12,.8,.76,v==='water'?30:v==='factory'?24:16,colors[v]);if(['factory','power','incinerator'].includes(v))block(x+.60,y+.23,.16,.16,35,'#b1aaa1');
   }
   if(closedBuilding(state,k)){const [px,py]=localProject(x+.5,y+.5,catalog[v]?.urban?urbanMarkerHeight(k):42);ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
   if(overlay!=='none'&&overlay!=='traffic'&&overlayCells.has(k)){
    const marker=overlayCells.get(k),[px,py]=localProject(x+.5,y+.5,urbanMarkerHeight(k));
    ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.lineWidth=1.5*zoom;ctx.stroke();
   }else if(!labStaticAssets()&&(!active(state,k,roads)||(t.zone&&(cityStats.utilities.cells.get(k)?.service??0)<1)||(cityStats.wasteReport.cells.get(k)?.stock||0)>=6)){const [px,py]=localProject(x+.5,y+.5,35);ctx.fillStyle='#b76c48';ctx.beginPath();ctx.arc(px,py,3.5*zoom,0,Math.PI*2);ctx.fill();}
  }else if(t.zone){
   tile(x,y,overlayCells.get(k)?.level.color||zoneColors[t.zone]||'#a6b59e','#f4f5df');
   if(zoneStatus(state,k,cityStats,roads)?.code==='road'){const [px,py]=localProject(x+.5,y+.5,1);ctx.fillStyle='#a25739';ctx.fillRect(px-2*zoom,py-2*zoom,4*zoom,4*zoom);}
  }else if(t.terrain==='forest'&&labShow('vegetation')){
   const count=zoom<.7?1:2+(sceneryRandom(k,11)>.78?1:0);
   for(let i=0;i<count;i++){
    const u=[.25,.70,.43][i]+(sceneryRandom(k,12+i)-.5)*.13,v=[.22,.65,.44][i]+(sceneryRandom(k,16+i)-.5)*.13;
    scenicTree(x+u,y+v,k,20+i,14+sceneryRandom(k,24+i)*12,level>=5||sceneryRandom(k,28+i)>.52);
   }
  }
 }
 pickCell=null;
 for(const {x,y,k,road} of raised){
  drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
  const pt=roadPoint(state,k,N),c=project(pt.x,pt.y,roadDeck(state.tiles[k])*9+1),radius=(roadVisualWidth[roadClass(state.tiles[k])]/2+2)*zoom;
  const hit={cell:{x,y},points:[[c[0]-radius,c[1]-radius],[c[0]+radius,c[1]-radius],[c[0]+radius,c[1]+radius],[c[0]-radius,c[1]+radius]]};
  deckFaces.push(hit);pickFaces.push(hit);
 }
 for(const car of frameCars)if(car.nativeConnector||raisedRoad(state.tiles[car.from])||raisedRoad(state.tiles[car.to]))drawCar(car);
 if(focusedLab()&&labSettings.occupancy){ctx.save();ctx.globalAlpha=.45;for(const {x,y,k} of visible){const mask=roadMicroMask(state,k);if(!mask)continue;for(let i=0;i<16;i++)if(mask&(1<<i)){const u=x+(i%4)/4,v=y+Math.floor(i/4)/4,z=heightAt(x,y)+2;polygon([project(u,v,z),project(u+.25,v,z),project(u+.25,v+.25,z),project(u,v+.25,z)],'#5789bd','#f1f4f0');}}ctx.restore();}
 drawNativeParcels();drawNativeBuildings();if(labShow('roads')){drawNativeBridgePiers();for(const pass of ['base','asphalt','markings'])drawNativeConnections(pass,true);}if(labShow('roads'))drawNativeControls();drawNativeTunnelOverlay();drawLaneDiagnostic();drawGraphDiagnostic();drawNativePreview();drawNativeBuildingPreview();drawNativeParcelPreview();drawWorldBrush();
 // Below-ground view is a surface projection: avoids drawing tunnels over
 // unrelated lower screen parcels, and keeps the normal terrain picker.
 if(roadLevel<0&&labShow('roads')){ctx.save();ctx.setLineDash([5*zoom,4*zoom]);
  const seen=new Set();for(let k=0;k<state.tiles.length;k++){const t=state.tiles[k];if(!buriedRoad(t))continue;
   const a=roadPoint(state,k,N),p=project(a.x,a.y,(t.elevation||0)*9+3);
   for(const j of roadNeighbors(state,k,N)){const key=Math.min(k,j)+":"+Math.max(k,j);if(seen.has(key))continue;seen.add(key);
    const b=roadPoint(state,j,N),q=project(b.x,b.y,(state.tiles[j].elevation||0)*9+3);line(p,q,"#7060aa",Math.max(2,5*zoom));}
  }ctx.restore();
 }
 drawFacilitySelection();
 if(moduleBuild){const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);for(const k of option?.cells||[])tile(k%N,Math.floor(k/N),'#8bcaa477','#3a855b');}
 if(brush){
  const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);
  if(isRoadTool(brush.kind))updateRoadHUD(p);
  if(brush.curveStage===2){const a=roadAnchorPoint(brush.from),c=brush.options.curveControl,b=roadAnchorPoint(brush.to);const point=q=>project(q.x,q.y,heightAt(Math.floor(q.x),Math.floor(q.y))+4);ctx.save();ctx.setLineDash([4,4]);line(point(a),point(c),'#eacb80',1.4);line(point(c),point(b),'#eacb80',1.4);ctx.restore();const [sx,sy]=point(c);ctx.fillStyle='#eacb80';ctx.fillRect(sx-4,sy-4,8,8);}
  if(p.elevated){
   const pts=p.profile.map(c=>project(c.x+(c.anchor?(c.anchor[0]+.5)/4:.5),c.y+(c.anchor?(c.anchor[1]+.5)/4:.5),(p.tunnel?heightAt(c.x,c.y):c.deck*9)+3));
   for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],p.error?'#d35e54':p.tunnel?'#8f77db':'#fff',Math.max(3,6*zoom));
   // Mark endpoints and each change of slope; show the actual deck level.
   for(let i=0;i<pts.length;i++){
    const v=p.profile[i],before=p.profile[i-1],after=p.profile[i+1];
    if(i&&after&&v.deck-before.deck===after.deck-v.deck&&!v.skip)continue;
    const [px,py]=pts[i];ctx.save();ctx.font=Math.max(10,11*zoom)+'px system-ui';ctx.textAlign='center';
    const relative=v.deck-(state.tiles[v.k].elevation||0),label=(relative>0?'+':'')+relative;
    const width=ctx.measureText(label).width+10;ctx.fillStyle=p.error?'#91463e':'#26382f';ctx.fillRect(px-width/2,py-19*zoom,width,14*zoom);ctx.fillStyle='#fff';ctx.fillText(label,px,py-8*zoom);ctx.restore();
   }
   if(p.error)for(const c of p.cells)tile(c.x,c.y,'#d35e5433','#b5483c');
  }else{
  if((isRoadTool(brush.kind)||brush.kind==='footpath')&&p.cells.length>1&&!p.fine){
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const path of p.paths||[p.cells]){path.forEach((c,i)=>{const pt=project(c.x+.5,c.y+.5,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...pt);else ctx.moveTo(...pt);});if(p.closed)ctx.closePath();}ctx.strokeStyle=p.error?'#b5483c':'#ffffff';ctx.lineWidth=3*zoom;ctx.stroke();ctx.restore();
  }
  if(p.geometry?.length){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const e of p.geometry){for(let i=0;i<=12;i++){const v=cubicRoadPoint(e.points,i/12),q=project(v.x,v.y,v.z*27+4);if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);}}ctx.strokeStyle=p.error?'#b5483c':'#fff2bd';ctx.lineWidth=2.5*zoom;ctx.stroke();ctx.restore();}
  for(const c of p.crossings||[]){const q=project(c.point.x,c.point.y,c.point.z*27+5);ctx.save();ctx.beginPath();ctx.arc(q[0],q[1],6*zoom,0,Math.PI*2);ctx.fillStyle=c.type==='separated'?'#59a9c7':'#c64e42';ctx.fill();ctx.strokeStyle='#fff2d7';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();}
  for(const c of p.skipped||[])tile(c.x,c.y,'#72807825','#86928260');
  if(p.wallEdit)for(const e of p.edges){const x=e.a%N,y=Math.floor(e.a/N),dx=e.b%N-x,dy=Math.floor(e.b/N)-y,z=Math.max(heightAt(x,y),heightAt(e.b%N,Math.floor(e.b/N)))+3;const [a,b]=sidePoints(x,y,dx,dy,z);line(a,b,p.error||p.remove?'#d45f52':'#e8d49a',4*zoom);}
  for(const c of p.cells){
   if(p.wallEdit||p.fine&&!p.error)continue;
   const color=p.error?'#d35e5477':brush.kind==='district'?'#d9bb7588':brush.kind==='bulldoze'?'#d35e5477':brush.kind==='flatten'?(p.terrainMode==='excavateWater'?'#68b7d299':p.terrainMode==='reclaimLand'?'#c7b38199':'#f0d07b55'):brush.kind==='footpath'?'#d9c9a788':isRoadTool(brush.kind)?roadTypes[brush.kind].color+'a0':zoneColors[brush.kind]+'a0';
   tile(c.x,c.y,color,p.error?'#b5483c':'#fff');
   const target=p.targets?.[id(c.x,c.y)]??p.target;
   if(brush.kind==='flatten'&&!p.error&&Number.isFinite(target)&&heightAt(c.x,c.y)!==target*9){
    const z=target*9;
    polygon([project(c.x,c.y,z),project(c.x+1,c.y,z),project(c.x+1,c.y+1,z),project(c.x,c.y+1,z)],z>heightAt(c.x,c.y)?'#ffe6a24d':'#92c5da66',z>heightAt(c.x,c.y)?'#d99a37':'#629ab0');
    line(project(c.x+.5,c.y+.5,heightAt(c.x,c.y)),project(c.x+.5,c.y+.5,z),'#d99a37',1.5*zoom);
   }
  }
  if(p.fine&&!p.error){
   for(const {k,mask} of p.micro||[]){const x=k%N,y=Math.floor(k/N),z=heightAt(x,y)+2;for(let i=0;i<16;i++)if(mask&(1<<i)){
    const a=x+(i%4)/4,b=y+Math.floor(i/4)/4;polygon([project(a,b,z),project(a+.25,b,z),project(a+.25,b+.25,z),project(a,b+.25,z)],'#e5ce9077','#e5ce90');
   }}
   const anchors=new Map((p.anchors||[]).map(a=>[a.k,a.anchor]));
   ctx.save();ctx.beginPath();p.cells.forEach((c,i)=>{const k=id(c.x,c.y),a=anchors.get(k),pt=a?{x:c.x+(a[0]+.5)/4,y:c.y+(a[1]+.5)/4}:roadPoint(state,k,N),screen=project(pt.x,pt.y,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...screen);else ctx.moveTo(...screen);});ctx.strokeStyle='#fff';ctx.lineWidth=2*zoom;ctx.stroke();ctx.restore();
  }
 }
 }
 if(isRoadTool(tool)&&!roadParallel&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&hover&&inside(hover)){
  const x=hover.x,y=hover.y,z=heightAt(x,y)+3;
  for(let i=1;i<4;i++){line(project(x+i/4,y,z),project(x+i/4,y+1,z),'#f8faf399',.7);line(project(x,y+i/4,z),project(x+1,y+i/4,z),'#f8faf399',.7);}
  if(validRoadAnchor([hover.subX,hover.subY])){const p=project(x+(hover.subX+.5)/4,y+(hover.subY+.5)/4,z);ctx.beginPath();ctx.arc(...p,3.5,0,2*Math.PI);ctx.fillStyle='#fff2ad';ctx.fill();ctx.strokeStyle='#495b50';ctx.stroke();}
 }
 if(isRoadTool(tool)&&roadGuides&&(brush||hover)&&!roadConvert){
  const a=brush?.from||hover;
  if(inside(a)){
   const t=state.tiles[id(a.x,a.y)],p=t.kind==='road'?roadPoint(state,id(a.x,a.y),N):{x:a.x+(Number.isFinite(a.subX)?(a.subX+.5)/4:.5),y:a.y+(Number.isFinite(a.subY)?(a.subY+.5)/4:.5)};
   if(brush||t.kind==='road'){
    const z=heightAt(a.x,a.y)+3;
    ctx.save();ctx.setLineDash([5,5]);
    const spacing=roadGuideSpacing(guideDensity,roadHalfWidth[tool]||.27);
    for(const offset of brush?[0]:[-spacing,0,spacing]){
     const x=p.x+offset,y=p.y+offset;
     if(y>=0&&y<=N)line(project(Math.max(0,p.x-8),y,z),project(Math.min(N,p.x+8),y,z),'#ffffffb0',1);
     if(x>=0&&x<=N)line(project(x,Math.max(0,p.y-8),z),project(x,Math.min(N,p.y+8),z),'#ffffffb0',1);
    }
    ctx.restore();
    if(!brush){const [sx,sy]=project(p.x,p.y,z);ctx.save();ctx.font='11px system-ui';ctx.fillStyle='#26382f';ctx.fillRect(sx+8,sy-20,92,16);ctx.fillStyle='#fff';ctx.fillText('Guide '+spacing+' parcels',sx+12,sy-8);ctx.restore();}
   }
  }
 }
 for(const p of [selected,hover])if(p&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N){
  const k=id(p.x,p.y),lots=urbanLots(state,k);
  for(const j of lots.length?lots:[k])tile(j%N,Math.floor(j/N),p===hover?'#ffffff22':'#ffeb7833',p===hover?'#fff':'#e3a94d');
 }
 if(tool==='inspect'&&selected){const [px,py]=project(selected.x+.5,selected.y+.5,heightAt(selected.x,selected.y)+(state.tiles[id(selected.x,selected.y)].kind&&state.tiles[id(selected.x,selected.y)].kind!=='road'?42:5));ctx.beginPath();ctx.moveTo(px-5,py-8);ctx.lineTo(px+5,py-8);ctx.lineTo(px,py);ctx.closePath();ctx.fillStyle='#e3a94d';ctx.fill();}
}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);render();if(labSession)updateSpatialInfo();}
function updateMarket(){
 const balance=marketCache||marketBalance(state,cityStatsCache,operationsCache.totals);
 const c=balance.counts;const ledger=inventoryReport(state);const reserved=Object.values(ledger.reserve).reduce((n,v)=>n+v,0);const isolated=Object.values(ledger.stranded).reduce((n,v)=>n+v,0);$('inventory-summary').textContent=ledger.cells.size+' local inventories · '+reserved+' units in municipal reserve · '+isolated+' isolated units';
 $('market-summary').textContent=c.shortage+' shortages · '+c.blocked+' blocked · '+(c.full+c.surplus)+' surplus/full';
 $('market-revenue').textContent='Projected local sales $'+balance.projectedRevenue+' / day · Retail '+balance.retailUsed+'/'+balance.retailCapacity+' · Components already used today '+balance.constructionUsed;
 const trade=balance.householdTrade;
 $('household-market').textContent=trade?'Household forecast: $'+trade.spending+' · Food '+trade.products.food.sold+'/'+trade.products.food.need+' · Furniture '+trade.products.furniture.sold+'/'+trade.products.furniture.need:'Household forecast: no initialized households';
 $('household-market-limits').textContent=trade?'Unmet orders: '+['budget','access','capacity','stock'].map(key=>key+' '+(trade.products.food[key]+trade.products.furniture[key])).join(' · '):'';
 $('household-market-classes').replaceChildren(...Object.entries(trade?.classes||{}).map(([tier,row])=>{
  const tr=document.createElement('tr');
  for(const val of [tier,row.households,row.foodBought+'/'+row.foodNeed,row.furnitureBought+'/'+row.furnitureNeed,'$'+row.spending]){const td=document.createElement('td');td.textContent=val;tr.append(td);}return tr;
 }));
 const industry=industryCache||industryDiagnostics(state,cityStatsCache,operationsCache,balance);
 $('chain-rows').replaceChildren(...industry.chains.map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  const input=r.inputs.map(i=>i.perBatch+' '+i.name+(i.limited?' (short)':'')).join(' + ');
  const output=r.outputs.map(o=>o.perBatch+' '+o.name+(o.limited?' (storage)':'')).join(' + ');
  for(const value of [r.name,input,output,String(r.sites),r.batches+' / '+r.requested+' / '+r.nominal,r.status]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
 $('market-rows').replaceChildren(...Object.values(balance.rows).map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  for(const value of [r.name,r.stock+' / '+r.capacity+(r.stranded?' ('+r.stranded+' isolated)':''),String(r.supply),String(r.demand),String(r.used),String(r.projected),r.status,r.advice]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
}
$('market-open').onclick=()=>{updateMarket();$('market-panel').showModal();};
$('market-close').onclick=()=>$('market-panel').close();
function updateTaxPanel(){
 const rates=taxRates(state),last=state.lastBudget,forecast=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity);
 for(const zone of Object.keys(rates)){
  $('tax-'+zone).value=rates[zone];$('tax-value-'+zone).textContent=rates[zone]+'%';
  $('tax-collected-'+zone).textContent=last?.bySector?'$'+last.bySector[zone]:'—';
 }
 $('tax-forecast').textContent='Estimated daily taxes: $'+forecast.taxes+' · Upkeep $'+forecast.upkeep;
 $('tax-last').textContent=last?.bySector?'Last day: taxes $'+last.taxes+' · Upkeep $'+last.upkeep+' · Net '+(last.net>=0?'+$':'−$')+Math.abs(last.net)+' · Private sales $'+last.privateSales:'No completed fiscal day';
}
$('tax-open').onclick=()=>{updateTaxPanel();$('tax-panel').showModal();};
$('tax-close').onclick=()=>$('tax-panel').close();
const budgetLabels={residential:'Residential',commercial:'Commercial',industrial:'Industrial',power:'Electricity',water:'Water',waste:'Waste',fire:'Fire protection',health:'Healthcare',security:'Police',parks:'Parks',logistics:'Logistics',other:'Other',roads:'Roads',zoning:'Zoning',earthworks:'Earthworks'};
function budgetTab(show){
 $('budget-view').hidden=!show;$('tax-view').hidden=show;
 $('budget-tab').setAttribute('aria-pressed',String(show));$('tax-tab').setAttribute('aria-pressed',String(!show));
 if(show)updateBudgetPanel();
}
$('tax-tab').onclick=()=>budgetTab(false);$('budget-tab').onclick=()=>budgetTab(true);
function updateBudgetPanel(){
 const b=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity),money=n=>'$'+Math.round(n).toLocaleString(),signed=n=>(n<0?'−':'+')+money(Math.abs(n));
 $('budget-balance').textContent=money(state.money);$('budget-operating').textContent=signed(b.net);
 $('budget-next').textContent=money(b.closing);$('budget-week').textContent=money(b.sevenDay);
 $('budget-runway').textContent=b.runway===null?'Operating surplus or balanced budget':b.runway+' full days of funds at current deficit';
 $('budget-capital').textContent=money(b.capitalTotal);
 const row=values=>{const tr=document.createElement('tr');for(const v of values){const td=document.createElement('td');td.textContent=v;tr.append(td);}return tr;};
 $('budget-revenue-rows').replaceChildren(...Object.entries(b.revenue).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.taxes)]));
 $('budget-expense-rows').replaceChildren(...Object.entries(b.expenses).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.upkeep)]));
 $('budget-capital-rows').replaceChildren(...Object.entries(b.capital).filter(([,v])=>v>0).map(([k,v])=>row([budgetLabels[k],money(v)])));
 const history=(state.budgetHistory||[]).slice(-14).reverse();
 $('budget-history-rows').replaceChildren(...history.map(h=>row([h.day,money(h.opening),money(h.taxes),money(h.upkeep),money(h.capitalTotal),signed(h.cashChange),money(h.closing)])));
 $('budget-history-empty').hidden=history.length>0;
}
for(const zone of ['residential','commercial','industrial'])$('tax-'+zone).oninput=e=>{if(setTaxRate(state,zone,Number(e.target.value)))refresh();};
function marketTab(chains){
 $('market-balance-view').hidden=chains;$('market-chains-view').hidden=!chains;
 $('market-tab-balance').setAttribute('aria-pressed',String(!chains));$('market-tab-chains').setAttribute('aria-pressed',String(chains));
}
$('market-tab-balance').onclick=()=>marketTab(false);
$('market-tab-chains').onclick=()=>marketTab(true);
function refresh(){updateGraphDiagnostic();if(focusedLab()){if(sandboxMode)state.money=1e12;paused=true;overlay='none';overlayCells=new Map();roadCache=new Set();facilityView={cells:new Map(),groups:new Map()};$('inspector').hidden=true;render();return;}if(state.inventoryVersion!==1)initializeInventories(state);const a=stats(state),people=citizenSummary(state);cityStatsCache=a;roadCache=reachable(state);facilityView=facilityLayout(state);trafficPool=commuterPool(state);operationsCache=operationReport(state,a,trafficPool.productivity,roadCache);marketCache=marketBalance(state,a,operationsCache.totals);industryCache=industryDiagnostics(state,a,operationsCache,marketCache);if($('market-panel').open)updateMarket();if($('tax-panel').open){updateTaxPanel();if(!$('budget-view').hidden)updateBudgetPanel();}updateClock();$('employment-summary').textContent=people.employed+' / '+people.workers+' workers employed · '+people.averageCommute+' tiles average commute';const e=citizenEconomySummary(state);$('citizen-economy-summary').textContent='Residents: '+e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';$('citizen-finance-summary').textContent='Avg. income $'+e.averageIncome+'/day · Savings $'+e.averageSavings+' · '+e.financialStress+' in financial stress';const hh=householdSummary(state);$('household-summary').textContent=hh.households+' households · Rent $'+hh.rent+' / $'+hh.rentDue+' · '+hh.burdened+' behind on rent';const labor=laborMarket(state,roadCache);$('labor-summary').textContent='Jobs filled: '+Object.entries(labor.totals).map(([role,r])=>role+' '+r.filled+'/'+r.positions).join(' · ');$('qualification-summary').textContent='Qualified workers: '+Object.entries(labor.qualifications).map(([role,n])=>role+' '+n).join(' · ');const migration=migrationReport(state,a,roadCache),ledger=state.migration||{};$('migration-summary').textContent='Migration: +'+(ledger.arrivals||0)+' / −'+(ledger.departures||0)+' residents · '+(ledger.moves||0)+' household moves';$('migration-pressure').textContent=migration.reason+' · '+migration.starterBeds+' affordable beds · '+migration.openJobs+' open jobs';$('world-seed').textContent=state.seed+' · '+N+' × '+N+' tiles';$('utility-summary').textContent='Power delivered '+a.utilities.power.supplied+'/'+a.powerNeed+' · Water delivered '+a.utilities.water.supplied+'/'+a.waterNeed+' · Waste collection '+a.wasteReport.collected+'/'+a.wasteReport.need;$('lifecycle-summary').textContent='Buildings: '+a.deteriorating+' deteriorating · '+a.abandoned+' abandoned';$('environment-summary').textContent='Environment: '+a.pollution.polluted+' severe tiles · Wellbeing '+a.happiness+'% · Land '+a.neighborhood.averageLandValue+'/100';$('safety-summary').textContent='Fire '+a.emergency.fire.covered+'/'+a.emergency.fire.need+' · Health '+a.emergency.health.covered+'/'+a.emergency.health.need+' · Police '+a.emergency.security.covered+'/'+a.emergency.security.need;$('resource-summary').textContent='Coal '+(state.coal||0)+'/'+a.rawStorage.coal+' · Iron '+(state.iron||0)+'/'+a.rawStorage.iron+' · Oil '+(state.oil||0)+'/'+a.rawStorage.oil+' · Crops '+(state.crops||0)+'/'+a.rawStorage.crops+' · Timber '+(state.timber||0)+'/'+a.rawStorage.timber;$('product-summary').textContent='Products: '+Object.entries(a.productStorage).map(([key,cap])=>key+' '+(state[key]||0)+'/'+cap).join(' · ');$('production-summary').textContent='Production last day: '+(state.lastIndustry?.recipes?Object.entries(state.lastIndustry.recipes).filter(([,r])=>r.batches>0).map(([key,r])=>key+' '+Object.values(r.produced).reduce((n,v)=>n+v,0)).join(' · ')||'No production':state.lastIndustry?state.lastIndustry.produced+' materials':'No completed day');const consumption=state.lastIndustry?.consumption;$('consumption-summary').textContent=consumption?'Local consumption: '+['food','furniture','tools','machinery','fuel'].map(key=>key+' '+consumption.products[key].sold+'/'+consumption.products[key].need).join(' · ')+' · Construction components '+consumption.construction:'Local consumption: no completed day';$('household-consumption-summary').textContent=consumption?.householdTrade?'Household purchases $'+consumption.householdTrade.spending+' · Food '+consumption.householdTrade.products.food.sold+'/'+consumption.householdTrade.products.food.need:'Household purchases: no completed day';$('budget-summary').textContent='Upkeep $'+a.upkeep+'/day'+(state.lastBudget?' · Taxes $'+state.lastBudget.taxes+' · Last day '+(state.lastBudget.net>=0?'+$':'−$')+Math.abs(state.lastBudget.net):'');const detail=demandByTier(state,a,roadCache),d=detail.totals,g=growthSummary(state,a,roadCache);for(const [zone,rows] of Object.entries(detail.segments))for(const r of rows){const bar=$('demand-'+zone+'-'+r.tier),label=$('pressure-'+zone+'-'+r.tier);bar.style.width=r.pressure+'%';label.textContent=r.pressure;bar.parentElement.setAttribute('aria-label',zone+' tier '+r.tier+' demand '+r.pressure+' of 100');bar.parentElement.title='Target '+r.wanted+' · Capacity '+r.supply;}for(const [k,v] of Object.entries(d)){const bar=$('demand-'+k);bar.style.width=v+'%';bar.parentElement.setAttribute('aria-label',k+' demand '+v+'%');$('growth-'+k).textContent=g.zones[k].built+'/'+g.zones[k].total;}const notes=[];if(g.blocked.ready)notes.push(g.blocked.ready+' ready to develop');if(g.blocked.road)notes.push(g.blocked.road+' need road access');if(g.blocked.services)notes.push(g.blocked.services+' need more utilities');if(g.blocked.demand)notes.push(g.blocked.demand+' waiting for demand');if(g.blocked.population)notes.push(g.blocked.population+' waiting for residents');if(a.service<1&&a.buildings)notes.push('Utility shortage: check distance and supply capacity');if(a.pollution.polluted)notes.push(a.pollution.polluted+' heavily polluted tiles');if(a.wasteReport.backlog)notes.push(a.wasteReport.backlog+' garbage awaiting collection');if(consumption){for(const key of ['food','furniture','tools','machinery','fuel'])if(consumption.products[key].unmet>0)notes.push(key+' local demand unmet');}if(state.stone>=a.stoneStorage)notes.push('Stone storage full');for(const key of ['coal','iron','oil','crops','timber'])if(state[key]>=a.rawStorage[key])notes.push(key+' storage full');if(state.materials>=a.goodsStorage)notes.push('Goods storage full');for(const [key,cap] of Object.entries(a.productStorage))if(state[key]>=cap)notes.push(key+' storage full');$('growth-notes').textContent=(paused?'Simulation paused. ':'')+(notes.join(' · ')||'Paint zones along connected roads.');$('metrics').replaceChildren(...[['Funds','$'+Math.round(state.money).toLocaleString()],['People',state.pop],['Jobs',a.jobs],['Power',a.power+'/'+a.powerNeed],['Water',a.water+'/'+a.waterNeed],['Waste',a.wasteReport.backlog+' stored'],['Stone',state.stone+'/'+a.stoneStorage],['Goods',state.materials+'/'+a.goodsStorage],['Day',state.day]].map(([k,v])=>{const el=document.createElement('div');el.className='metric';const small=document.createElement('small'),b=document.createElement('b');small.textContent=k;b.textContent=v;el.append(small,b);return el;}));updateInspector(a);render();}
function updateClock(){
 const minute=state.minute??360,r=routineSummary(trafficPool,minute),traffic=trafficStatus(trafficPool,minute);trafficCache=traffic;updateOverlay();
 $('city-clock').textContent=clockLabel(minute);
 $('traffic-summary').textContent=r.roadTrips+' driving · '+r.walking+' walking · '+r.working+' working · '+r.shopping+' shopping';$('congestion-summary').textContent=traffic.congested+' congested tiles · '+Math.round(traffic.averageDelay)+' min avg. work delay · '+Math.round(traffic.productivity*100)+'% expected work efficiency';
}
function updateOverlay(){
 overlayCells=sampleOverlay(overlay,{state,traffic:trafficCache,pool:trafficPool,minute:state.minute??360,mode:overlayMode,utilities:cityStatsCache.utilities,waste:cityStatsCache.wasteReport,pollution:cityStatsCache.pollution,emergency:cityStatsCache.emergency,neighborhood:cityStatsCache.neighborhood,industry:industryCache,catalog,demandForLot:(zone,type)=>utilityDemand(zones[zone]?.building,type)});
 const legend=$('overlay-legend'),layer=overlayRegistry[overlay];legend.hidden=!layer;
 if(!layer)return;
 $('overlay-title').textContent=layer.name.toUpperCase();
 if(overlay==='traffic'){
  $('overlay-caption').textContent=overlayMode==='forecast'?'Expected vehicles per 15-minute interval':'Vehicles currently on each road tile';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.ratio>1).length+' / '+overlayCells.size+' roads above capacity';
 }else if(overlay==='residentWealth'){
  $('overlay-caption').textContent='Dominant resident income class, based on recent income and savings. Mixed ties are shown separately. Empty buildings are omitted.';
  const e=citizenEconomySummary(state);$('overlay-count').textContent=e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';
 }else if(overlay==='buildingCondition'){
  $('overlay-caption').textContent='Daily building condition and abandonment. Improve services and demand to reopen closed properties.';
  $('overlay-count').textContent=cityStatsCache.abandoned+' abandoned · '+cityStatsCache.deteriorating+' deteriorating';
 }else if(overlay==='urbanDensity'||overlay==='urbanQuality'){
  $('overlay-caption').textContent=overlay==='urbanDensity'?'Building density is independent of quality. Roads limit maximum density.':'Residential/commercial quality and industrial technology are independent of density.';
  $('overlay-count').textContent=overlayCells.size+' zoned building sites';
 }else if(overlay==='industryStatus'){
  $('overlay-caption').textContent='Production sites: road access, workforce, utilities, input and storage constraints. Forecasts use pooled city stocks.';
  const c=industryCache?.counts;$('overlay-count').textContent=c?c.ready+' ready · '+(c.offline+c.constrained+c.inputs+c.storage)+' limited sites':'No production sites';
 }else if(overlay.startsWith('resource')){
  $('overlay-caption').textContent=['resourceCrops','resourceTimber'].includes(overlay)?'Natural productivity of each parcel. Farming and forestry require suitable land; productivity does not deplete.':'Underground resource richness. Extraction requires a suitable site; surface terrain stays unchanged.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=25).length+' suitable land tiles · 25% minimum richness';
 }else if(overlay==='wellbeing'||overlay==='landValue'){
  const n=cityStatsCache.neighborhood;
  $('overlay-caption').textContent=overlay==='wellbeing'?'Local quality of life, based on services, environment, amenities and access.':'Relative desirability of developed and zoned lots (not a sale price).';
  $('overlay-count').textContent=overlay==='wellbeing'?'Resident-weighted wellbeing '+n.wellbeing+'/100':'Mean lot value '+n.averageLandValue+'/100';
 }else if(['fire','health','security'].includes(overlay)){
  const e=cityStatsCache.emergency[overlay];
  $('overlay-caption').textContent='Estimated service coverage and available response capacity; not live incidents.';
  $('overlay-count').textContent=e.covered+' / '+e.need+' demand covered · '+e.remaining+' spare';
 }else if(overlay==='air'||overlay==='soil'){
  const p=cityStatsCache.pollution;
  $('overlay-caption').textContent=overlay==='air'?'Current local emissions, reduced by distance and greenery.':'Persistent soil contamination; recovers gradually after emissions stop.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=50).length+' severely polluted tiles · Mean land index '+(overlay==='air'?p.meanAir:p.meanSoil)+'/100';
 }else if(overlay==='waste'){
  const report=cityStatsCache.wasteReport;
  $('overlay-caption').textContent='Building markers show projected garbage after the next daily collection.';
  $('overlay-count').textContent=report.collected+' / '+report.need+' collected · '+report.backlog+' stored';
 }else{
  const u=cityStatsCache.utilities[overlay]; // summary uses actual network allocation
  $('overlay-caption').textContent='Building markers show actual supply; roads and lots show coverage and spare capacity.';
  $('overlay-count').textContent=u.supplied+' / '+u.need+' units delivered · '+u.remaining+' spare';
 }
}
function setOverlay(key){
 overlay=overlayRegistry[key]?key:'none';$('overlay-select').value=overlay;
 $('overlay-mode').hidden=overlay!=='traffic';
 if(overlay!=='none'){
  const layer=overlayRegistry[overlay];
  $('overlay-swatches').replaceChildren(...layer.legend.map(l=>{const el=document.createElement('span'),swatch=document.createElement('i');swatch.style.background=l.color;el.append(swatch,document.createTextNode(l.label));return el;}));
 }
 updateOverlay();render();
}
$('overlay-select').onchange=e=>setOverlay(e.target.value);
$('overlay-mode').onchange=e=>{overlayMode=e.target.value;updateOverlay();render();};
function updateInspector(a=stats(state)){
 const panel=$('inspector'),data=tool==='inspect'&&selected?inspectTile(state,selected.x,selected.y,a,roadCache,operationsCache,industryCache):null;
 panel.hidden=tool!=='inspect'||!inspectOpen;
 if(panel.hidden){updateModulePanel(null);$('facility-parent').hidden=true;return;}
 if(!data){updateModulePanel(null);$('facility-parent').hidden=true;$('inspect-title').textContent='Select a building';$('inspect-status').textContent='Click any building, road, zone or terrain on the map.';$('inspect-rows').replaceChildren();return;}
 const clicked=id(selected.x,selected.y),selectedKey=urbanRoot(state,clicked)??clicked,owner=moduleOwner(state,selectedKey),complex=facilityView.cells.get(selectedKey);
 $('facility-parent').hidden=owner===null;
 if(complex)data.rows.push(['Complex footprint',facilityView.groups.get(complex.root).members.length+' tiles']);
 updateModulePanel(selectedKey);
 $('inspect-title').textContent=data.title;
 $('inspect-status').textContent=data.status;
 if(state.tiles[id(selected.x,selected.y)].kind==='road'){const k=id(selected.x,selected.y),live=trafficCell(state,k,trafficCache,trafficPool,state.minute),forecast=trafficCell(state,k,trafficCache,trafficPool,state.minute,'forecast');data.rows.push(['Current vehicles',String(live.count)],['Road capacity',String(live.capacity)],['Traffic',live.level.label],['Current load',Math.round(live.ratio*100)+'%'],['Forecast load',Math.round(forecast.ratio*100)+'%']);const c=trafficPool.forecast.controls.get(k);if(c)data.rows.push(['Intersection control',c.kind==='roundabout'?'Roundabout · counterclockwise':c.kind==='signal'?'Automatic traffic lights':'Yield / priority'],...(c.kind==='signal'?[['Signal phase',['East / west','North / south'][signalPhase(c,state.minute)]||'All red']]:[]));}
 $('inspect-rows').replaceChildren(...data.rows.flatMap(([key,value])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;return [dt,dd];}));
}
function updateModulePanel(parent){
 const options=parent===null?[]:moduleOptions(state,parent),panel=$('module-panel');
 panel.hidden=!options.length;
 const signature=JSON.stringify([parent,options,moduleBuild]);
 if(signature===moduleSignature)return;moduleSignature=signature;
 $('module-options').replaceChildren(...options.map(o=>{
  const b=document.createElement('button'),name=document.createElement('strong'),details=document.createElement('small');
  b.type='button';b.dataset.module=o.kind;b.disabled=!o.cells.length;
  b.setAttribute('aria-pressed',String(moduleBuild?.kind===o.kind&&moduleBuild?.parent===parent));
  name.textContent=o.name+' · $'+o.cost;
  details.textContent=[o.waste?'+'+o.waste+' waste capacity':'',o.power?'+'+o.power+' power capacity':'',o.water?'+'+o.water+' water capacity':'',o.processing?'+'+o.processing+' '+(o.recipe==='materials'?'stone/day':'batches/day'):'',o.stoneStorage?'+'+o.stoneStorage+' stone storage':'',o.goodsStorage?'+'+o.goodsStorage+' goods storage':'',o.dispatch?'+'+o.dispatch+' dispatch/day':'',o.fire?'+'+o.fire+' fire capacity':'',o.health?'+'+o.health+' health capacity':'',o.security?'+'+o.security+' police capacity':'',o.extraction?'+'+o.extraction+' max extraction/day':'',...Object.entries(o.rawStorage||{}).map(([key,cap])=>'+'+cap+' '+key+' storage'),...Object.entries(o.productStorage||{}).filter(([,cap])=>cap>0).map(([key,cap])=>'+'+cap+' '+key+' storage'),'+'+o.jobs+' jobs','$'+o.upkeep+'/day',o.powerUse+' power / '+o.waterUse+' water',o.cells.length+' available tiles'].filter(Boolean).join(' · ');
  b.append(name,details);b.onclick=()=>{moduleBuild={parent,kind:o.kind};say('Choose a highlighted expansion tile · Esc to cancel');updateModulePanel(parent);render();};return b;
 }));
 $('module-cancel').hidden=!moduleBuild;
}
$('facility-parent').onclick=()=>{if(!selected)return;const owner=moduleOwner(state,id(selected.x,selected.y));if(owner===null)return;selected={x:owner%N,y:Math.floor(owner/N)};moduleBuild=null;refresh();};
$('module-cancel').onclick=()=>{moduleBuild=null;say('Expansion cancelled');refresh();};
$('close-inspector').onclick=()=>{moduleBuild=null;inspectOpen=false;selected=null;refresh();};
function say(t){$('notice').textContent=t;}
const toolGroups={"roads":legacyRoadEditing?["citystreet","avenue","highway","footpath"]:["footpath"],"zones":["residential","commercial","industrial","district"],"services":["power","water","recycle","park","firestation","clinic","police"],"resources":["mine","coalmine","ironmine","oilwell","farm","forestry","depot"],"industry":["steelmill","refinery","sawmill","foodplant","cementplant","toolworks","machineworks","furnitureworks","precastworks"],"terrain":legacyRoadEditing?["flatten","bulldoze"]:["bulldoze"]};
let selectedGroup='roads';
function showToolGroup(group){selectedGroup=group;if(!legacyRoadEditing&&!labSession){$('world-brush-tools').hidden=group!=='terrain';if(group!=='terrain')setWorldBrush(false);}for(const el of document.querySelectorAll('[data-group]'))el.setAttribute('aria-pressed',String(el.dataset.group===group));for(const el of document.querySelectorAll('[data-tool]'))el.hidden=el.dataset.tool!=='inspect'&&!toolGroups[group]?.includes(el.dataset.tool);}
for(const el of document.querySelectorAll('[data-group]'))el.onclick=()=>{const group=el.dataset.group;showToolGroup(group);if(tool!=='inspect'&&!toolGroups[group].includes(tool))document.querySelector('[data-tool='+toolGroups[group][0]+']')?.click();};
$('city-details-toggle').onclick=()=>{const panel=$('city-details');panel.hidden=!panel.hidden;$('city-details-toggle').setAttribute('aria-expanded',String(!panel.hidden));};
$('city-details-close').onclick=()=>{$('city-details').hidden=true;$('city-details-toggle').setAttribute('aria-expanded','false');};
for(const [k,label] of Object.entries(labels)){if(!legacyRoadEditing&&(isRoadTool(k)||k==="flatten"))continue;const b=document.createElement('button');b.type='button';b.textContent=label;const small=document.createElement('small');small.textContent=k==='flatten'?'$'+EARTHWORK_COST+'/level':isRoadTool(k)?'$'+roadTypes[k].cost+'/tile':zones[k]?'$'+zones[k].cost+'/tile':catalog[k]?'$'+catalog[k].cost:'—';b.append(small);b.dataset.tool=k;b.classList.toggle('selected',k===tool);b.setAttribute('aria-pressed',String(k===tool));if(k==='inspect')b.setAttribute('aria-controls','inspector');b.onclick=()=>{setGraphSplitMode(false);tool=k;if((closedRoadMode()||freeCurveMode())&&(!isRoadTool(k)||k==='highway'&&roadMode==='roundabout')){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}refreshRoadProfiles();if(k==='district')refreshDistrictControls();document.querySelectorAll('[data-tool]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});brush=null;moduleBuild=null;inspectOpen=k==='inspect';if(k!=='inspect')selected=null;canvas.style.cursor=k==='inspect'?'pointer':'crosshair';if(catalog[k]?.resource){const r=catalog[k].resource;setOverlay('resource'+r[0].toUpperCase()+r.slice(1));}say(k==='inspect'?'Click a building, zone or terrain to inspect':k==='flatten'?'Drag from a reference elevation to level an area. Water and occupied tiles are protected.':zones[k]||isRoadTool(k)?'Click and drag to build or upgrade':catalog[k]?.parent?'Place beside a recycling center':label+' selected');refresh();};$('tools').append(b);}
if(!legacyRoadEditing)$('city-world-brush-slot').append($('world-brush-tools'));
showToolGroup(selectedGroup);
function refreshRoadProfiles(){
 const select=$('road-profile'),presets=Object.entries(roadProfilePresets).filter(([,p])=>p.family===tool);
 select.replaceChildren(new Option('Standard / unchanged','default'),...presets.map(([key,p])=>new Option(p.name,key)));
 if(!presets.some(([key])=>key===selectedRoadProfile))selectedRoadProfile='default';
 select.value=selectedRoadProfile;select.disabled=!presets.length;
}
refreshRoadProfiles();
$('road-profile').onchange=e=>{selectedRoadProfile=e.target.value;brush=null;say('Road profile · '+e.target.selectedOptions[0].textContent);render();};
$('terrain-mode').onchange=e=>{terrainMode=e.target.value;brush=null;say(wallMode()?'Drag an area to edit slope and shoreline edges':terrainMode==='level'?'Drag from a reference height':terrainMode==='excavateWater'?'Excavate unzoned land into water · drag to preview':terrainMode==='reclaimLand'?'Fill water with land · strength sets final height':'Drag the brush over land; release to apply');render();};
$('terrain-radius').onchange=e=>{terrainRadius=Number(e.target.value);brush=null;render();};
$('terrain-strength').onchange=e=>{terrainStrength=Number(e.target.value);brush=null;render();};
$('remove-filter').onchange=e=>{removalFilter=e.target.value;brush=null;say('Drag to preview removal');render();};
$('zone-density').onchange=e=>{zoneDensity=Number(e.target.value);if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('zone-layout').onchange=e=>{zoneFrontage=e.target.value==='frontage';if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('road-level').onchange=e=>setRoadLevel(Number(e.target.value));
$('road-snap').onchange=e=>{roadSnap=e.target.value;brush=null;say(roadSnap==='fine'?'Fine construction · 4 × 4 microgrid · drag from any highlighted point':'Parcel-center construction');render();};
function refreshDistrictControls(){
 const list=state.districts||[];if(!list.some(d=>d.id===selectedDistrict))selectedDistrict=list[0]?.id??null;
 const d=list.find(d=>d.id===selectedDistrict),select=$('district-select');
 select.replaceChildren(...(list.length?list.map(d=>{const o=document.createElement('option');o.value=String(d.id);o.textContent=d.name;return o;}):[new Option('No districts','')]));
 select.value=d?String(d.id):'';$('district-name').value=d?.name||'';$('district-density').value=String(d?.density||3);$('district-preserve').checked=!!d?.preserve;
 for(const key of ['district-name','district-density','district-preserve','district-delete'])$(key).disabled=!d;
}
$('district-new').onclick=()=>{selectedDistrict=districtCreate(state).id;districtErase=false;$('district-erase').checked=false;refreshDistrictControls();refresh();};
$('district-select').onchange=e=>{selectedDistrict=Number(e.target.value)||null;brush=null;refreshDistrictControls();render();};
$('district-name').onchange=e=>{districtUpdate(state,selectedDistrict,{name:e.target.value});refreshDistrictControls();refresh();};
$('district-density').onchange=e=>{districtUpdate(state,selectedDistrict,{density:Number(e.target.value)});refresh();};
$('district-preserve').onchange=e=>{districtUpdate(state,selectedDistrict,{preserve:e.target.checked});refresh();};
$('district-erase').onchange=e=>{districtErase=e.target.checked;brush=null;render();};
$('district-delete').onclick=()=>{if(selectedDistrict!==null&&confirm('Delete district boundaries and policies? Buildings will remain.')){districtDelete(state,selectedDistrict);refreshDistrictControls();refresh();}};
$('road-action').onchange=e=>{roadConvert=e.target.value==='convert';roadBridge=e.target.value==='bridge';roadParallel=e.target.value==='parallel';brush=null;if((closedRoadMode()||freeCurveMode())&&(roadConvert||roadBridge||roadParallel)){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}if(roadBridge){setRoadLevel(Math.max(1,roadLevel));say('Bridge · drag between two ground endpoints · both ramps included');}else{setRoadLevel(0);say(roadParallel?'Parallel pair · drag along one cardinal axis':roadConvert?'Choose road type and drag between existing road endpoints':'Build new road');}render();};
$('road-mode').onchange=e=>{roadMode=e.target.value;if(brush&&(isRoadTool(brush.kind)||brush.kind==='footpath'))brush=null;document.querySelectorAll('[data-road-shape]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.roadShape===roadMode)));say(roadMode==='freecurve'?'Free curve · click start, control and end':roadMode==='roundabout'?'Roundabout · drag from the island center for a small or large circle':roadMode==='rectangle'?'Block · drag between opposite corners': 'Road layout: '+e.target.selectedOptions[0].textContent+' · drag between endpoints');render();};
document.querySelectorAll('[data-road-shape]').forEach(b=>b.onclick=()=>{$('road-mode').value=b.dataset.roadShape;$('road-mode').dispatchEvent(new Event('change'));});
$('road-guides').onchange=e=>{roadGuides=e.target.checked;render();};
$('road-guide-density').onchange=e=>{guideDensity=Number(e.target.value);render();};
$('road-angle-snap').onchange=e=>{roadAngleSnap=e.target.checked;render();};
$('road-node-snap').onchange=e=>{roadNodeSnap=e.target.checked;render();};
$('road-chain').onchange=e=>{roadChain=e.target.checked;brush=null;render();};
 $('road-parallel-gap').onchange=e=>{parallelGap=Number(e.target.value);brush=null;render();};
 $('road-parallel-side').onchange=e=>{parallelSide=e.target.value;brush=null;render();};
 $('road-parallel-direction').onchange=e=>{parallelReverse=e.target.value==='opposite';brush=null;render();};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const inside=p=>p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2&&graphConnectMode){graphStart=null;graphPreview=null;graphEnd=null;say('Road cancelled');render();return;}
 if(e.button===2&&brush?.chain){const curve=!!brush.curveStage;brush=null;say(curve?'Curve cancelled':'Continuous road ended');refresh();return;}
 if(e.button===2||e.button===1||e.shiftKey&&!isRoadTool(tool)){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 if(spatialActive()){say('Spatial study is a read-only geometry experiment. Use the grid selector.');return;}
 if(activeWorldSurface()&&worldBrushActive){commitWorldBrush(e);return;}
 if(focusedLab()&&nativeParcelMode){handleNativeParcel(e);return;}
 if(focusedLab()&&nativeBuildingMode){handleNativeBuilding(e);return;}
 if(graphSplitMode){splitGraphAtPointer(e);return;}
 if(graphConnectMode){connectGraphAtPointer(e);return;}
 if(graphRemoveMode){removeGraphAtPointer(e);return;}
 if(focusedLab()){say('Choose Free road, Free curve or Remove link. Right drag to pan.');return;}
 if(freeCurveEnabled()){
  const p=pointerCell(e,!brush?.curveStage);if(!inside(p))return;
  if(!brush?.curveStage){
   if(separatedRoad(state.tiles[id(p.x,p.y)])){say('Choose a ground endpoint');return;}
   brush={from:p,to:p,kind:tool,mode:'diagonal',level:0,options:{roadProfile:selectedRoadProfile},chain:true,curveStage:1};say('Click a control point to set the bend');render();return;
  }
  if(brush.curveStage===1){
   const control={x:p.x+(p.subX+.5)/4,y:p.y+(p.subY+.5)/4};
   brush={...brush,mode:'freecurve',to:p,options:{...brush.options,curveControl:control},curveStage:2};say('Click the destination to build the curve');render();return;
  }
  const result=buildArea(state,brush.from,p,brush.kind,'freecurve',0,brush.options);
  if(result.error){say(result.error);render();return;}
  selected=p;brush=null;say('Curve built · $'+result.cost);refresh();return;
 }
 if(roadChainEnabled()){
  const p=pointerCell(e,!brush?.chain);if(!inside(p))return;
  if(!brush?.chain){brush={from:p,to:p,kind:tool,mode:roadMode,level:0,options:{roadProfile:selectedRoadProfile},chain:true};say('Start selected · click next endpoint');render();return;}
  if(p.x===brush.from.x&&p.y===brush.from.y){say('Choose another parcel for the next segment');return;}
  const b=buildArea(state,brush.from,p,brush.kind,brush.mode,0,brush.options);
  if(b.error){say(b.error);render();return;}
  const end=state.tiles[id(p.x,p.y)],anchor=roadSnap==='fine'?{subX:end.roadAnchor?.[0]??1.5,subY:end.roadAnchor?.[1]??1.5}:{};
  const next={x:p.x,y:p.y,...anchor};brush={...brush,from:next,to:next};selected=next;say('Segment built · $'+b.cost+' · click next endpoint');refresh();return;
 }
 const p=pointerCell(e,true);
 if(moduleBuild){if(!inside(p))return;const k=id(p.x,p.y),error=modulePlan(state,moduleBuild.parent,moduleBuild.kind,k);if(error){say(error);return;}
  const {parent,kind}=moduleBuild,err=place(state,p.x,p.y,kind,parent);
  if(err){say(err);return;}selected={x:parent%N,y:Math.floor(parent/N)};moduleBuild=null;say(catalog[kind].name+' added to facility');refresh();return;}
 if(tool==='inspect')inspectOpen=true;if(!inside(p)){if(tool==='inspect'){selected=null;refresh();}return;}selected=p;
 if(isRoadTool(tool)||tool==='footpath'||zones[tool]||tool==='flatten'||tool==='bulldoze'||tool==='district'){brush={from:p,to:p,kind:tool,mode:roadMode,level:roadLevel,options:zones[tool]?zoningOptions():tool==='flatten'?{...terrainOptions(),stroke:[p]}:tool==='bulldoze'?{filter:removalFilter}:tool==='district'?districtOptions():isRoadTool(tool)?{convert:roadConvert,bridge:roadBridge,roadProfile:selectedRoadProfile,parallel:roadParallel,parallelGap,parallelSide,parallelReverse}:null};canvas.setPointerCapture(e.pointerId);const b=plan(state,p,p,tool,roadMode,roadLevel,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):tool==='bulldoze'?removalNotice(b):tool==='flatten'?terrainNotice(b):labels[tool]+' · $'+b.cost));}
 else if(tool!=='inspect'){const err=place(state,p.x,p.y,tool);say(err||labels[tool]+' placed');}else say('Inspecting '+inspectTile(state,p.x,p.y).title);refresh();
});
canvas.addEventListener('pointermove',e=>{
 if(drag){pan.x+=e.clientX-drag.x;pan.y+=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};}
 else if(activeWorldSurface()&&worldBrushActive){previewWorldBrush(e);}
 else if(focusedLab()&&nativeParcelMode){previewNativeParcel(e);}
 else if(focusedLab()&&nativeBuildingMode==='place'){previewBuilding(buildingGroundPoint(e));}
 else if(graphConnectMode){previewNativeConnection(e);}
 else{hover=pointerCell(e);if(brush&&inside(hover)){brush.to=hover;if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level'){const stroke=brush.options.stroke,last=stroke.at(-1);if(last.x!==hover.x||last.y!==hover.y)stroke.push(hover);}const b=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):brush.kind==='bulldoze'?removalNotice(b):brush.kind==='flatten'?terrainNotice(b):labels[brush.kind]+' · '+b.changes.length+' tiles'+(b.ramps?' · '+b.ramps+' highway access connection(s)':'')+(b.fine&&!b.elevated?' · '+b.micro.reduce((n,r)=>n+r.mask.toString(2).replace(/0/g,'').length,0)+' microcells':'')+' · $'+b.cost));}}
 render();
});
canvas.addEventListener('pointerup',e=>{
 if(brush?.chain){drag=null;render();return;}
 if(brush){const p=pointerCell(e);if(inside(p)){if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level')brush.options.stroke.push(p);const b=buildArea(state,brush.from,p,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.wallEdit?b.edges.length+' wall edges '+(b.remove?'removed':'built')+' · $'+b.cost:b.districtEdit?b.changes.length+' district parcels updated':b.conversion?b.changes.length+' road parcels converted · $'+b.cost+(b.frontageLost?' · '+b.frontageLost+' buildings lost street access':''):brush.kind==='bulldoze'?b.changes.length+(b.filter==='zones'?' zones cleared':' objects removed')+(b.blocked?.length?' · '+b.blocked.length+' protected':'')+(b.failed?.length?' · '+b.failed.length+' blocked':''):b.changes.length+(brush.kind==='flatten'?' terrain tiles changed':zones[brush.kind]?' tiles zoned · buildings develop automatically':brush.kind==='footpath'?' pedestrian tiles built':' road tiles built')+(b.ramps?' · '+b.ramps+' automatic highway connection(s)':'')+' · $'+b.cost));selected=p;}else say('Construction cancelled');brush=null;}
 drag=null;refresh();
});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(brush?.chain&&event==='lostpointercapture'){drag=null;return;}if(brush)say('Construction cancelled');brush=null;drag=null;render();});
canvas.addEventListener('pointerleave',()=>{hover=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;render();});
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;const o=origin();zoom=Math.max(.45,Math.min(2.8,zoom*Math.exp(-e.deltaY*.001)));const n=origin();pan.x+=e.offsetX-(n.x+(e.offsetX-o.x)*zoom/old);pan.y+=e.offsetY-(n.y+(e.offsetY-o.y)*zoom/old);render();},{passive:false});
window.addEventListener('keydown',e=>{if(isRoadTool(tool)&&!e.target.matches?.('input,textarea')&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();setRoadLevel(roadLevel+(e.key==='PageUp'?1:-1));return;}if(e.target.matches?.('input,textarea,select'))return;if(e.key.toLowerCase()==='q'||e.key.toLowerCase()==='e'){e.preventDefault();rotateCamera(e.key.toLowerCase()==='q'?-1:1);return;}if(e.key==='Escape'){if((focusedLab()||!legacyRoadEditing)&&(worldBrushActive||nativeParcelMode||nativeBuildingMode||graphStart||graphConnectMode||graphRemoveMode||graphSplitMode)){setGraphSplitMode(false);say('Construction cancelled');render();return;}if(moduleBuild){moduleBuild=null;say('Expansion cancelled');}else if(brush){brush=null;say('Construction cancelled');}else{selected=null;inspectOpen=false;}refresh();return;}const d={w:[0,45],s:[0,-45],a:[45,0],d:[-45,0]}[e.key.toLowerCase()];if(d){pan.x+=d[0];pan.y+=d[1];render();}});window.addEventListener('resize',resize);
$('camera-left').onclick=()=>rotateCamera(-1);$('camera-right').onclick=()=>rotateCamera(1);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';refresh();};$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×';};
function save(){if(labSession){say('Lab is temporary. Use Capture PNG or return to your city.');return;}try{localStorage.setItem('citysim-v1',JSON.stringify(state));say('Town saved locally');}catch{say('Local storage unavailable');}}
$('save').onclick=save;$('reset').onclick=()=>{if(labSession){resetLab();return;}const seed=prompt('Enter a world seed, or leave blank for a random map. This replaces the local save.','');if(seed!==null){state=fresh(seed.trim()||randomSeed());state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);worldBrushLevel=null;setGraphSplitMode(false);selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;pan={x:0,y:0};zoom=1;save();refresh();}};
function labCamera(width=w,height=h){
 const view=allLabCases.find(v=>v.id===labCase)||allLabCases[0];
 $('lab-case-info').textContent=(allLabCases.indexOf(view)+1)+' / '+allLabCases.length+' · '+(view.notes||view.name);
 zoom=view.zoom*Math.min(width/1600,height/1000);
 const p=cameraPoint(view.x,view.y,0,rotation);pan={x:-(p.x-p.y)*24*zoom,y:height*.05-(p.x+p.y)*12*zoom};
}
function labClear(){selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;tool='inspect';document.querySelectorAll('[data-tool]').forEach(el=>{el.classList.toggle('selected',el.dataset.tool==='inspect');el.setAttribute('aria-pressed',String(el.dataset.tool==='inspect'));});}
function resetLab(restore=false){
 worldBrushLevel=null;setGraphSplitMode(false);
 const prepare=s=>{initializeInventories(s);syncCitizens(s);};state=focusedLab()?(sandboxMode?makeNativeSandbox(fresh):makeNativeConstructionLab(fresh,buildNativeConnection,place)):labFixture()===PLAYABLE_ROAD_LAB_ID?makePlayableRoadLab(fresh,buildArea,prepare):makeRoadLab(fresh,labFixture(),prepare);if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;if(sandboxMode&&restore)try{const saved=migrate(JSON.parse(localStorage.getItem(sandboxKey)));if(saved?.constructionLab&&saved.nativeRoadOnly)state=saved;}catch{}$('lab-fixture-label').textContent=sandboxMode?'SANDBOX · FREE CONSTRUCTION':'LAB · '+labFixture();paused=true;$('pause').textContent='Resume';roadLevel=$('lab-tunnels').checked?-1:0;$('road-level').value=String(roadLevel);state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);labClear();labCamera();refresh();setOverlay('none');updateSpatialInfo();if(sandboxMode){graphConnectMode=true;$('graph-connect').setAttribute('aria-pressed','true');say('Click start and end to build a road. Right drag to pan · wheel to zoom · Q/E to rotate.');render();}else say('Lab · '+labFixture()+' · fixed fixture');
}
function syncNativeDirection(){const disabled=$('native-deck-height').value!=='0'||nativeSection({section:$('native-cross-section').value}).median>0;$('native-direction').disabled=disabled;if(disabled)$('native-direction').value='both';}
$('native-direction').onchange=()=>{setGraphSplitMode(false);render();};
$('native-cross-section').onchange=()=>{syncNativeDirection();const was=graphConnectMode,curve=graphCurveMode;setGraphSplitMode(false);if(sandboxMode&&was){graphConnectMode=true;graphCurveMode=curve;$(curve?'graph-curve':'graph-connect').setAttribute('aria-pressed','true');}render();};
$('native-deck-height').onchange=()=>{$('native-cross-section').disabled=$('native-deck-height').value!=='0';syncNativeDirection();setGraphSplitMode(false);$('graph-curve').disabled=$('native-deck-height').value==='approach';render();};
function syncNativeRoadButtons(){$('native-direction-label').hidden=legacyRoadEditing&&!focusedLab();syncNativeDirection();$('native-section-label').hidden=legacyRoadEditing&&!focusedLab();$('native-deck-label').hidden=legacyRoadEditing&&!focusedLab();for(const key of ['graph-connect','graph-curve','graph-remove'])$(key).hidden=legacyRoadEditing&&!graphDiagnostic&&!focusedLab();$('graph-split').hidden=!graphDiagnostic&&!focusedLab();}
function enterLab(){
 if(labSession)return;
 $('sandbox-save').hidden=!sandboxMode;$('lab-exit').textContent=sandboxMode?'Stress Lab':nativeFocus?'Free construction':'Exit lab / City';$('lab-reset').textContent=sandboxMode?'Clear world':'Reset fixture';
 labSession={state,paused,pan:{...pan},zoom,overlay,roadLevel,rotation};rotation=0;updateCameraAngle();labCase=defaultLabCase;$('lab-case').value=labCase;$('lab-tunnels').checked=false;
 $('road-lab').hidden=false;$('lab-open').hidden=true;
 if(focusedLab()){$('lab-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=false;$('native-parcel-tools').hidden=false;$('native-building-tools').hidden=false;document.body.classList.add('native-construction-focus');for(const key of ['traffic','vegetation']){$('lab-layer-'+key).checked=false;$('lab-layer-'+key).disabled=true;}for(const key of ['graph-split','graph-connect','graph-curve','graph-remove'])$(key).hidden=false;$('pause').disabled=true;$('speed').disabled=true;$('lab-tunnels').disabled=true;}$('reset').disabled=true;$('save').disabled=true;resize();resetLab(true);
}
function leaveLab(){
 if(!labSession)return;setGraphSplitMode(false);
 const old=labSession;labSession=null;document.body.classList.remove('native-construction-focus');$('city-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=legacyRoadEditing||selectedGroup!=='terrain';$('native-parcel-tools').hidden=true;$('native-building-tools').hidden=true;for(const key of ['traffic','vegetation']){$('lab-layer-'+key).disabled=false;$('lab-layer-'+key).checked=labSettings[key];}syncNativeRoadButtons();$('pause').disabled=false;$('speed').disabled=false;$('lab-tunnels').disabled=false;state=old.state;paused=old.paused;pan=old.pan;zoom=old.zoom;roadLevel=old.roadLevel;rotation=old.rotation;updateCameraAngle();$('road-level').value=String(roadLevel);$('pause').textContent=paused?'Resume':'Pause';
 $('road-lab').hidden=true;$('lab-open').hidden=false;$('reset').disabled=false;$('save').disabled=false;labClear();resize();refresh();setOverlay(old.overlay);say('Returned to your city. Lab did not change your save.');
}
function labCapture(){
 if(!labSession)return null;
 const saved={w,h,zoom,pan:{...pan},hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan},minute=state.minute;
 try{
  w=1600;h=1000;canvas.width=w;canvas.height=h;ctx.setTransform(1,0,0,1,0,0);hover=null;selected=null;brush=null;graphStart=null;graphPreview=null;graphEnd=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;tool='inspect';overlay='none';roadLevel=$('lab-tunnels').checked?-1:0;if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;labCamera();render();
  return canvas.toDataURL('image/png');
 }finally{
  ({w,h,zoom,pan,hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan}=saved);state.minute=minute;resize();
 }
}
function labFilename(){return 'citysim-'+labFixture()+'-'+labCase.replace(/^(?:v[23456]|b1|s1|g1)-/,'')+($('lab-tunnels').checked?'-underground':'')+(rotation?'-rot'+rotation*90:'')+(spatialActive()?'-grid'+labSettings.divisions+'x'+labSettings.divisions+(labSettings.grid?'-lines':'')+(labSettings.occupancy?'-occupancy':''):'')+(['roads','buildings','traffic','vegetation'].filter(k=>!labShow(k)).map(k=>'-no-'+k).join(''))+(labSettings.roadDetail==='simple'?'-simple-roads':'')+(labSettings.buildingDetail==='simple'?'-simple-buildings':'')+(focusedLab()&&labSettings.occupancy?'-occupancy':'')+(focusedLab()&&graphDiagnostic?'-graph':'')+(laneDiagnostic?'-lanes':'')+'-0.13.81.png';}
$('lab-case').replaceChildren(...labGroups.map(({id,label,cases})=>{const group=document.createElement('optgroup');group.label=showLabHistory?id:label;group.append(...cases.map(v=>new Option(showLabHistory?v.name:v.name.replace(/^\d+ · /,''),v.id)));return group;}));
$('world-brush-active').onclick=()=>{const next=!worldBrushActive;setGraphSplitMode(false);setWorldBrush(next);worldBrushStatus(next?'Click ground to modify terrain':'Terrain brush ended');render();};
$('world-brush-sample').onclick=()=>{setGraphSplitMode(false);setWorldBrush(true);worldBrushSampling=true;worldBrushStatus('Click a reference height');render();};
for(const key of ['mode','radius','strength'])$('world-brush-'+key).oninput=()=>{if(worldBrushPoint)worldBrushPlan=planWorldBrush(state,brushOptions(worldBrushPoint));render();};
for(const key of ['zone-tool','build','remove'])$('native-parcel-'+key).onclick=()=>{
 const mode=nativeParcelMode===key?null:key;setGraphSplitMode(false);setNativeParcelMode(mode);
 parcelStatus(mode==='zone-tool'?'Point at a road · click to zone':mode==='build'?'Point at a lot · click to build':mode==='remove'?'Click a vacant lot to clear':'Zoning tool ended');render();
};
for(const key of ['zone','width','depth','side'])$('native-parcel-'+key).oninput=()=>{updateParcelPreview();render();};
for(const key of ['place','remove'])$('native-building-'+key).onclick=()=>{
 const mode=nativeBuildingMode===key?null:key;setGraphSplitMode(false);setNativeBuildingMode(mode);
 buildingStatus(mode==='place'?'Move over the ground · click to place':mode==='remove'?'Click a native building to demolish':'Building tool ended');render();
};
for(const key of ['kind','width','depth','angle','align'])$('native-building-'+key).oninput=()=>{if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('native-building-rotate').onclick=()=>{const el=$('native-building-angle');el.value=String(((Number(el.value)||0)+15)%360);if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('lane-toggle').onclick=()=>{laneDiagnostic=!laneDiagnostic;$('lane-toggle').setAttribute('aria-pressed',String(laneDiagnostic));const n=nativeLanes(state);if(laneDiagnostic&&n)say(n.lanes.size+' lanes · '+n.connections.length+' connectors · cyan/orange directions, yellow straight, purple left, green right');render();};
$('graph-toggle').onclick=()=>{graphDiagnostic=!graphDiagnostic;$('graph-toggle').setAttribute('aria-pressed',String(graphDiagnostic));syncNativeRoadButtons();setGraphSplitMode(false);updateGraphDiagnostic();render();};
$('graph-split').onclick=()=>{setGraphSplitMode(!graphSplitMode);say(graphSplitMode?'Click a road centerline to insert a persistent node':'Node split ended');render();};
$('graph-connect').onclick=()=>{const next=!graphConnectMode||graphCurveMode;setGraphSplitMode(false);graphConnectMode=next;$('graph-connect').setAttribute('aria-pressed',String(next));say(next?'Choose a ground point or road node':'Connection ended');render();};
$('graph-curve').onclick=()=>{const next=!graphCurveMode;setGraphSplitMode(false);graphCurveMode=next;graphConnectMode=next;$('graph-curve').setAttribute('aria-pressed',String(next));say(next?'Choose curve start, end and control point':'Curve ended');render();};
$('graph-remove').onclick=()=>{const next=!graphRemoveMode;setGraphSplitMode(false);graphRemoveMode=next;$('graph-remove').setAttribute('aria-pressed',String(next));say(next?'Click a native connection to remove it':'Removal ended');render();};
$('sandbox-save').onclick=()=>{if(!sandboxMode)return;try{localStorage.setItem(sandboxKey,JSON.stringify(state));say('Sandbox saved locally');}catch{say('Could not save sandbox locally');}};
$('lab-open').onclick=enterLab;$('lab-exit').onclick=()=>{if(nativeFocus){location.href=sandboxMode?'?lab=native':'./';return;}leaveLab();};$('lab-reset').onclick=()=>{if(sandboxMode&&!confirm('Clear the sandbox and start a new world?'))return;resetLab();if(sandboxMode)try{localStorage.removeItem(sandboxKey);}catch{}};
function selectLabCase(value){
 if(!allLabCases.some(v=>v.id===value)){$('lab-case').value=labCase;return;}
 const previous=labFixture();labCase=value;$('lab-case').value=value;
 if(labFixture()!==previous){resetLab();return;}if(labFixture()===URBAN_LAB_ID){state.minute=allLabCases.find(v=>v.id===labCase).minute;paused=true;$('pause').textContent='Resume';updateClock();}labClear();labCamera();render();
}
$('lab-case').onchange=e=>selectLabCase(e.target.value);
function stepLabCase(delta){const i=allLabCases.findIndex(v=>v.id===labCase);selectLabCase(allLabCases[(i+delta+allLabCases.length)%allLabCases.length].id);}
$('lab-prev').onclick=()=>stepLabCase(-1);$('lab-next').onclick=()=>stepLabCase(1);
$('lab-camera').onclick=()=>{rotation=0;updateCameraAngle();labClear();labCamera();render();};
$('lab-tunnels').onchange=e=>{roadLevel=e.target.checked?-1:0;render();};
for(const key of ['roads','buildings','traffic','vegetation']){
 $('lab-layer-'+key).onchange=e=>{labSettings[key]=e.target.checked;render();};
}
for(const [key,id] of [['roadDetail','lab-road-detail'],['buildingDetail','lab-building-detail']]){
 $(id).onchange=e=>{labSettings[key]=e.target.value;render();};
}
function updateSpatialInfo(){
 const active=spatialActive();$('lab-grid-size').disabled=!active;$('lab-grid-lines').disabled=!active;$('lab-occupancy').disabled=!active&&!focusedLab();$('lab-occupancy-legend').hidden=!active||!labSettings.occupancy;
 if(!active){$('lab-resolution-info').textContent=focusedLab()?'Native geometry · no road grid · fixed noon · simulation disabled':'Spatial resolution is tested in spatial-v1. Normal city road anchors remain 4 × 4.';return;}
 const s=spatialStudy();$('lab-resolution-info').textContent=s.divisions+' × '+s.divisions+' per parcel · '+s.cellCount.toLocaleString()+' microcells · '+s.faces.length.toLocaleString()+' triangles · mean anchor deviation '+s.roadError.toFixed(3)+' parcels · '+s.occupancy.roadCells+' road cells · '+s.occupancy.buildingCells+' building cells · '+s.occupancy.conflictCells+' conflicting cells · '+s.occupancy.sharedParcels+' shared parcels without conflicts';
}
$('lab-grid-size').onchange=e=>{labSettings.divisions=Number(e.target.value);updateSpatialInfo();render();};
$('lab-grid-lines').onchange=e=>{labSettings.grid=e.target.checked;render();};
$('lab-occupancy').onchange=e=>{labSettings.occupancy=e.target.checked;updateSpatialInfo();render();};
function benchKey(){return JSON.stringify([labCase,rotation,zoom,pan,w,h,labSettings,state.minute,paused,$('lab-tunnels').checked]);}
$('lab-benchmark').onclick=async()=>{
 if(!labSession)return;
 paused=true;$('pause').textContent='Resume';labClear();labCamera();render();
 const session=labSession,key=benchKey(),button=$('lab-benchmark'),status=$('lab-benchmark-result');
 button.disabled=true;status.textContent='Measuring 24 redraws…';
 const times=[],stamps=[];let cancelled=false;
 try{
  for(let i=0;i<27;i++){
   const stamp=await new Promise(resolve=>requestAnimationFrame(resolve));
   if(labSession!==session||benchKey()!==key){cancelled=true;break;}
   const start=performance.now();render();const elapsed=performance.now()-start;
   if(i>=3){times.push(elapsed);stamps.push(stamp);}
  }
  if(cancelled){status.textContent='Measurement cancelled: scene changed.';return;}
  const sorted=[...times].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1],mean=times.reduce((a,b)=>a+b,0)/times.length;
  const fps=1000*(stamps.length-1)/(stamps.at(-1)-stamps[0]);
  status.textContent=(spatialActive()?labSettings.divisions+' × '+labSettings.divisions+' grid · ':'')+canvas.width+' × '+canvas.height+' pixels · '+fps.toFixed(1)+' redraw FPS · '+mean.toFixed(2)+' ms CPU avg · '+p95.toFixed(2)+' ms CPU p95';
 }finally{button.disabled=false;}
};
// Prepare a real PNG file before the user presses Share, so the native
// share sheet is invoked within that second, direct user gesture.
let captureFile=null,captureUrl=null;
function clearCapture(){
 if(captureUrl)URL.revokeObjectURL(captureUrl);
 captureUrl=null;captureFile=null;$('lab-preview').removeAttribute('src');$('lab-download').removeAttribute('href');$('lab-share').disabled=true;
}
$('lab-capture').onclick=()=>{
 const png=labCapture();if(!png)return;
 clearCapture();
 const bytes=Uint8Array.from(atob(png.split(',')[1]),c=>c.charCodeAt(0));
 captureFile=new File([bytes],labFilename(),{type:'image/png'});
 captureUrl=URL.createObjectURL(captureFile);
 $('lab-preview').src=captureUrl;$('lab-download').href=captureUrl;$('lab-download').download=captureFile.name;
 $('lab-capture-name').textContent=captureFile.name;
 let supported=false;try{supported=!!navigator.share&&!!navigator.canShare?.({files:[captureFile]});}catch{}
 $('lab-share').hidden=!supported;$('lab-share').disabled=!supported;
 $('lab-capture-status').textContent=supported?'Share the PNG or press and hold the image to save it.':'Download the PNG, or press and hold the image to save or share it. If downloads are blocked, open CitySim in Safari.';
 $('lab-export').showModal();
};
$('lab-share').onclick=async()=>{
 if(!captureFile)return;
 try{await navigator.share({files:[captureFile]});$('lab-capture-status').textContent='Share sheet completed.';}
 catch(e){if(e.name!=='AbortError')$('lab-capture-status').textContent='Sharing unavailable. Press and hold the image, or open CitySim in Safari to save it.';}
};
$('lab-export-close').onclick=()=>$('lab-export').close();
$('lab-export').addEventListener('close',clearCapture);
const labBaselines=new Map();
const labBaselineKey=()=>labFixture()+':'+labCase+':'+$('lab-tunnels').checked+':'+rotation+(focusedLab()?':'+JSON.stringify([labSettings.roads,labSettings.buildings,labSettings.roadDetail,labSettings.buildingDetail,labSettings.occupancy,graphDiagnostic,laneDiagnostic]):'');
let baselineDb=null;
function openBaselineDb(){
 if(!baselineDb)baselineDb=new Promise((resolve,reject)=>{const request=indexedDB.open('citysim-lab-references',1);request.onupgradeneeded=()=>request.result.createObjectStore('captures');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
 return baselineDb;
}
async function baselineStorage(key,value){
 const db=await openBaselineDb();return new Promise((resolve,reject)=>{const tx=db.transaction('captures',value?'readwrite':'readonly'),store=tx.objectStore('captures'),req=value?store.put(value,key):store.get(key);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
function cacheBaseline(key,value){labBaselines.delete(key);labBaselines.set(key,value);if(labBaselines.size>12)labBaselines.delete(labBaselines.keys().next().value);}
async function comparePixels(key,baseline){
 const output=$('lab-difference');output.textContent='';
 if(!baseline)return;
 const a=$('lab-reference'),b=$('lab-current');
 try{await Promise.all([a.decode(),b.decode()]);if(key!==labBaselineKey()||a.src!==baseline.png)return;
  if(a.naturalWidth!==b.naturalWidth||a.naturalHeight!==b.naturalHeight){output.textContent='Different image dimensions · visual comparison only';return;}
  const tmp=document.createElement('canvas');tmp.width=a.naturalWidth;tmp.height=a.naturalHeight;
  const c=tmp.getContext('2d',{willReadFrequently:true});c.drawImage(a,0,0);const prev=c.getImageData(0,0,tmp.width,tmp.height).data;c.clearRect(0,0,tmp.width,tmp.height);c.drawImage(b,0,0);const curr=c.getImageData(0,0,tmp.width,tmp.height).data;
  let different=0;for(let i=0;i<curr.length;i+=4)if(Math.max(Math.abs(prev[i]-curr[i]),Math.abs(prev[i+1]-curr[i+1]),Math.abs(prev[i+2]-curr[i+2]),Math.abs(prev[i+3]-curr[i+3]))>12)different++;
  output.textContent=(100*different/(curr.length/4)).toFixed(3)+'% changed pixels · RGB/alpha threshold 12 · not a bug verdict';
 }catch{output.textContent='Pixel comparison unavailable';}
}
function showLabBaseline(){
 const key=labBaselineKey(),baseline=labBaselines.get(key);
 if(labReferenceUrl){URL.revokeObjectURL(labReferenceUrl);labReferenceUrl=null;}
 const img=$('lab-reference');img.hidden=!baseline;
 if(baseline)img.src=baseline.png;else img.removeAttribute('src');
 $('lab-reference-label').textContent=baseline?.name||'No reference for this case';
 if(focusedLab()){
  comparePixels(key,baseline);
  if(!baseline)baselineStorage(key).then(value=>{if(value&&!labBaselines.has(key)){cacheBaseline(key,value);if(labBaselineKey()===key&&$('lab-comparison').open)showLabBaseline();}}).catch(()=>{});
 }
}
$('lab-compare').onclick=()=>{const png=labCapture();if(!png)return;$('lab-current').src=png;$('lab-current-label').textContent=labFilename();showLabBaseline();$('lab-comparison').showModal();};
$('lab-pin').onclick=()=>{
 const png=$('lab-current').src;if(!png)return;
 // Bound memory use: a reference per case, at most eight cases.
 const key=labBaselineKey(),value={png,name:$('lab-current-label').textContent+' · pinned'};cacheBaseline(key,value);showLabBaseline();
 if(focusedLab())baselineStorage(key,value).then(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · saved locally';}).catch(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · session only (storage unavailable)';});
};
$('lab-close').onclick=()=>$('lab-comparison').close();
$('lab-reference-file').onchange=e=>{
 const file=e.target.files?.[0];if(!file||!file.type.startsWith('image/'))return;
 const key=labBaselineKey(),reader=new FileReader();
 if(file.size>15*1024*1024){$('lab-reference-label').textContent='Reference exceeds 15 MB';return;}
 reader.onload=()=>{const value={png:String(reader.result),name:file.name};cacheBaseline(key,value);if(focusedLab())baselineStorage(key,value).catch(()=>{});if(labBaselineKey()===key)showLabBaseline();};
 reader.readAsDataURL(file);e.target.value='';
};
canvas.style.cursor='pointer';
function animate(now){
 const dt=lastFrame===null?0:Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!paused&&!focusedLab()){
  const result=advanceTime(state,dt*speed*1440/DAY_SECONDS);
  if(result.changed){refresh();}
  else if(now-lastPaint>=1000/30&&trafficPool.total){lastPaint=now;render();}
  if(now-lastClockPaint>=200){lastClockPaint=now;updateClock();if(tool==='inspect'&&inspectOpen&&selected)updateInspector(cityStatsCache);if(overlay!=='none'&&!trafficPool.total)render();}
 }
 requestAnimationFrame(animate);
}
syncNativeRoadButtons();resize();if(nativeFocus){enterLab();}else{refresh();if(legacyRoadEditing&&labQuery.get('lab')==='structures'){enterLab();selectLabCase('p1-overview');}}requestAnimationFrame(animate);
+p.cost);refresh();
}
function previewNativeConnection(e){
 if(!graphStart)return;
 const target=nativePointerTarget(e);graphPreview=target?{target:graphEnd??target,plan:planNativeConnection(state,graphStart,graphEnd??target,{control:graphEnd?nativeTargetPoint(target):null,section:$('native-deck-height').value==='0'?$('native-cross-section').value:undefined,direction:$('native-direction').disabled?undefined:$('native-direction').value,profile:$('native-deck-height').value==='approach'?'tunnel-approach':$('native-deck-height').value==='ramp'?'ramp':Number($('native-deck-height').value)<0?'tunnel':Number($('native-deck-height').value)>0?'elevated':undefined})}:null;
 if(graphPreview){const p=graphPreview.plan;say(p.error||(p.previewOnly?'Approach preview · $'+p.cost+' · cut '+p.cut.toFixed(2)+(p.requiresDrainage?' · drainage required':''):'Free road · $'+p.cost));}
}
function drawNativePreview(){
 if(!graphConnectMode||!graphStart)return;
 const a=nativeTargetPoint(graphStart),b=nativeTargetPoint(graphPreview?.target);if(!a)return;
 const p=graphScreen(a);ctx.save();
 if(b){const q=graphScreen(b);ctx.beginPath();ctx.moveTo(...p);const points=graphPreview.plan.points;if(points){for(let i=1;i<=32;i++)ctx.lineTo(...graphScreen(cubicRoadPoint(points,i/32)));}else ctx.lineTo(...q);ctx.strokeStyle=graphPreview.plan.error?'#ce554b':'#eacb75';ctx.lineWidth=5*zoom;ctx.setLineDash([8,4]);ctx.stroke();ctx.setLineDash([]);}
 if(graphPreview?.plan?.portal){const p=graphPreview.plan.portal,z=activeWorldSurface()?.sample(p.x,p.y)?.z??0,q=project(p.x,p.y,z*27+4);ctx.fillStyle='#957bc9';ctx.fillRect(q[0]-5,q[1]-5,10,10);}
 for(const j of graphPreview?.plan?.junctions||[]){const q=graphScreen(j);ctx.beginPath();ctx.arc(q[0],q[1],5,0,Math.PI*2);ctx.fillStyle='#f2cc72';ctx.fill();}
 ctx.beginPath();ctx.arc(p[0],p[1],5,0,Math.PI*2);ctx.fillStyle='#75d7a0';ctx.fill();ctx.restore();
}
function removeGraphAtPointer(e){
 const {x,y}=graphPointer(e);let best=null,dist=10;
 for(const n of state.roadTopology?.nativeLinks||[]){if((n.profile==='tunnel')!==(Number($('native-deck-height').value)<0))continue;let a=graphScreen(n.points[0]);for(let i=1;i<=32;i++){const b=graphScreen(cubicRoadPoint(n.points,i/32)),dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t);if(d<dist){best=n.id;dist=d;}a=b;}}
 if(best&&removeNativeConnection(state,best)){say('Connection removed');refresh();}else say('Click a native connection');
}
function drawNativeTunnelOverlay(){
 if($('native-deck-height').value!=='approach'&&Number($('native-deck-height').value)>=0)return;
 ctx.save();ctx.setLineDash([7,4]);ctx.lineCap='round';
 for(const e of state.roadTopology?.nativeLinks||[]){
  if(e.profile!=='tunnel')continue;
  ctx.beginPath();for(let i=0;i<=32;i++){const p=cubicRoadPoint(e.points,i/32),ground=activeWorldSurface()?.sample(p.x,p.y),q=project(p.x,p.y,(ground?.z??0)*27+5);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);}
  ctx.strokeStyle='#957bc9';ctx.lineWidth=6*zoom;ctx.stroke();
 }
 ctx.restore();
}
function drawNativeBridgePiers(){
 const old=pickCell;pickCell=null;
 const piers=(state.roadTopology?.nativeLinks||[]).flatMap(e=>(e.piers||[]).map(p=>pierVolume(e.points,p))).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation));
 for(const p of piers){
  const base=p.polygon.map(v=>project(v.x,v.y,p.zMin*27)),top=p.polygon.map(v=>project(v.x,v.y,p.zMax*27));
  const sides=[];
  for(let i=0;i<4;i++){const j=(i+1)%4;if(top[j][0]<top[i][0])sides.push({i,points:[base[i],base[j],top[j],top[i]],depth:(base[i][1]+base[j][1])/2});}
  for(const f of sides.sort((a,b)=>a.depth-b.depth))polygon(f.points,f.i%2?'#89979a':'#a4afb0','#6f7f82');
  polygon(top,'#b7c1c1','#6f7f82');
 }
 pickCell=old;
}
function drawNativeControls(){
 const network=nativeLanes(state);if(!network)return;
 const controls=nativeTrafficControls(network),links=new Map((state.roadTopology?.nativeLinks||[]).map(e=>[e.id,e]));
 const old=pickCell;pickCell=null;ctx.save();
 for(const control of controls.junctions.values())for(const approach of control.approaches.values()){
  if(approach.kind==='priority')continue;
  const lanes=approach.lanes.map(id=>network.lanes.get(id)).sort((a,b)=>a.rank-b.rank),outer=lanes[0],inner=lanes.at(-1);
  if(!outer||!inner)continue;
  const p=sampleNativeLane(outer,1),q=sampleNativeLane(inner,1),s=outer.sample(outer.end),side=outer.reverse?-1:1,w=nativeSection(links.get(outer.edge)).laneWidth;
  const nx=s.nx*side,ny=s.ny*side,z=p.z*27+1;
  const point=(v,d,h=0)=>project(v.x+nx*d,v.y+ny*d,z+h);
  const left=point(q,-w/2+.025,.3),right=point(p,w/2-.025,.3);
  if(approach.kind==='yield'){
   const count=Math.max(2,lanes.length*2);
   for(let i=0;i<count;i++){
    const lerp=t=>[left[0]+(right[0]-left[0])*t,left[1]+(right[1]-left[1])*t];
    line(lerp(i/count),lerp((i+.52)/count),'#f1efe3',Math.max(.75,1.1*zoom));
   }
  }else line(left,right,'#f1efe3',Math.max(.8,1.4*zoom));
  const base=point(p,w/2+.055),head=point(p,w/2+.055,9),scale=Math.max(.65,Math.min(1.5,zoom));
  line(base,head,'#53605d',Math.max(1,1.5*scale));
  const [x,y]=head;
  if(approach.kind==='signal'){
   const green=nativeSignalState(control,approach,state.minute??0)==='green';
   ctx.fillStyle='#30383b';ctx.fillRect(x-2.7*scale,y-6.8*scale,5.4*scale,11.8*scale);
   for(const [dy,color] of [[-4.2,green?'#694944':'#f36d61'],[2.5,green?'#64db82':'#385e47']]){
    ctx.beginPath();ctx.arc(x,y+dy*scale,1.75*scale,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
   }
  }else if(approach.kind==='stop'){
   const r=4.2*scale,points=Array.from({length:8},(_,i)=>[x+Math.cos((i+.5)*Math.PI/4)*r,y+Math.sin((i+.5)*Math.PI/4)*r]);
   polygon(points,'#cb4d45','#fff3e7');
   if(scale>=1){ctx.font='bold '+Math.max(3.5,4*scale)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('STOP',x,y);}
  }else{
   const r=4.6*scale;
   polygon([[x-r,y-r*.65],[x+r,y-r*.65],[x,y+r]],'#c95147');
   polygon([[x-r*.62,y-r*.4],[x+r*.62,y-r*.4],[x,y+r*.58]],'#fbf7e9');
  }
 }
 ctx.restore();pickCell=old;
}
function drawNativeConnections(pass,elevated=false){
 const old=pickCell;pickCell=null;
 const links=state.roadTopology?.nativeLinks||[],junctions=nativeJunctionGeometry(links),m=roadMaterials.citystreet;
 const drawHub=(hub,extra,color)=>polygon(nativeJunctionDisk(hub,extra).map(p=>project(p.x,p.y,p.z*27+1)),color);
 // All road bases and hubs are drawn before asphalt; all asphalt and
 // junction patches are drawn before medians or lane paint.
 for(const e of links){
  if(e.profile==='tunnel'||(e.profile==='elevated'||e.profile==='ramp')!==elevated)continue;
  const cut=e.profile==='tunnel-access'?tunnelAccessCut(e,links.find(v=>v.id===e.tunnelId)):null,end=cut?.endT??1;
  const section=nativeSection(e),half=section.halfWidth,base=graphRoadSampler(e.points,half,half,0,0),sample=(t,extra=0)=>{const p=base(t,extra),z=cubicRoadPoint(e.points,t).z*27+1;return {...p,z,left:[p.left[0],p.left[1],z],right:[p.right[0],p.right[1],z]};};
  if(pass==='base'){paintRibbon(sample,0,end,.13,'#c6c8bc');paintRibbon(sample,0,end,.035,m.edge);}
  else if(pass==='asphalt')paintRibbon(sample,0,end,0,m.surface);
  else if(pass==='markings'){
   const trim=junctions.trims.get(e.id),lo=trim?.start??0,hi=Math.min(end,trim?.end??1);
   if(hi<=lo)continue;
   if(section.median>0)paintRibbon(sample,lo,hi,section.median/2-half,'#87966e',.1);
   const len=trim?.length??Math.hypot(e.points[3].x-e.points[0].x,e.points[3].y-e.points[0].y);
   for(let d=Math.max(.32,len*lo);d<len*hi-.32;d+=.42){if(!section.median&&!nativeOneWay(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),0,'#e3e1cb',.75);for(const offset of laneSeparators(e))paintStripe(sample,d/len,Math.min(hi,(d+.2)/len),offset,'#d4d6ce',.65);}
   if(nativeOneWay(e))for(let d=Math.max(.65,len*lo+.13);d<len*hi-.45;d+=1.5){const p=sample(d/len),q=sample((d-.13)/len),tip=project(p.x,p.y,p.z+.2),left=project(q.x+q.nx*.08,q.y+q.ny*.08,q.z+.2),right=project(q.x-q.nx*.08,q.y-q.ny*.08,q.z+.2);ctx.beginPath();ctx.moveTo(...left);ctx.lineTo(...tip);ctx.lineTo(...right);ctx.strokeStyle='#e3e1cb';ctx.lineWidth=Math.max(.8,1.1*zoom);ctx.stroke();}
  }
 }
 if(!elevated)for(const hub of junctions.hubs){
  if(pass==='base'){drawHub(hub,.13,'#c6c8bc');drawHub(hub,.035,m.edge);}
  else if(pass==='asphalt')drawHub(hub,0,m.surface);
 }
 pickCell=old;
}
function splitGraphAtPointer(e){
 if(!diagnosticGraph)return;
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;let best=null;
 for(const edge of diagnosticGraph.serialize().edges){
  const points=diagnosticGraph.edgePoints(edge.id);if(points.every(p=>p.z<0)&&roadLevel>=0)continue;
  const toScreen=t=>{const v=cubicRoadPoint(points,t);return project(v.x,v.y,Math.max(0,v.z*27)+4);};
  let a=toScreen(0);
  for(let i=1;i<=16;i++){const b=toScreen(i/16),dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,u=den?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/den)):0,d=Math.hypot(x-a[0]-u*dx,y-a[1]-u*dy);if(d<9&&(!best||d<best.d))best={id:edge.id,t:(i-1+u)/16,d};a=b;}
 }
 if(!best){say('Click an existing road centerline');return;}
 const result=splitCityRoad(state,best.id,best.t);say(result.error||'Road node inserted · '+result.node);refresh();
}

const labFixture=()=>labCase.startsWith('n1-')?NATIVE_STRESS_ID:labCase.startsWith('p1-')?PLAYABLE_ROAD_LAB_ID:labCase.startsWith('g1-')?SPATIAL_LAB_ID:labCase.startsWith('b1-')?BUILDING_LAB_ID:labCase.startsWith('s1-')?STRESS_LAB_ID:labCase.startsWith('v6-')?URBAN_LAB_ID:labCase.startsWith('v5-')?ASYMMETRIC_LAB_ID:labCase.startsWith('v4-')?DIRECTION_LAB_ID:labCase.startsWith('v3-')?PROFILE_LAB_ID:labCase.startsWith('v2-')?ADVANCED_LAB_ID:LAB_ID;

const labSettings={divisions:4,grid:false,occupancy:false,roads:true,buildings:true,traffic:true,vegetation:true,roadDetail:'full',buildingDetail:'full'};
const focusedLab=()=>!!labSession&&labFixture()===NATIVE_STRESS_ID;
const labShow=key=>focusedLab()&&['traffic','vegetation'].includes(key)?false:!labSession||labSettings[key];
const labFull=key=>!labSession||labSettings[key]==='full';
const labStaticAssets=()=>labSession&&[BUILDING_LAB_ID,STRESS_LAB_ID,NATIVE_STRESS_ID].includes(labFixture());
const spatialActive=()=>!!labSession&&labFixture()===SPATIAL_LAB_ID;
let spatialCache=null;
function spatialStudy(){if(spatialCache?.divisions!==labSettings.divisions)spatialCache=makeSpatialStudy(labSettings.divisions);return spatialCache;}
let roadMode='grid',roadSnap='parcel',roadLevel=0,zoneDensity=3,zoneFrontage=false;
const closedRoadMode=()=>['rectangle','roundabout'].includes(roadMode);
const freeCurveMode=()=>roadMode==='freecurve';
const zoningOptions=()=>({density:zoneDensity,frontage:zoneFrontage});
let terrainMode='level',terrainRadius=2,terrainStrength=1;
const terrainOptions=()=>({terrainMode,radius:terrainRadius,strength:terrainStrength});
const wallMode=()=>terrainMode==='retainWall'||terrainMode==='removeWall';
let selectedRoadProfile='default';
let roadConvert=false,roadBridge=false,roadGuides=true,guideDensity=2,roadAngleSnap=true,roadNodeSnap=true,roadChain=false,roadParallel=false,parallelGap=3,parallelSide='right',parallelReverse=true,removalFilter='all',selectedDistrict=null,districtErase=false;
function districtNotice(p){return p.error||p.changes.length+' district parcels '+(p.target===null?'to clear':'to assign');}
function districtOptions(){return {district:selectedDistrict,erase:districtErase};}
function conversionNotice(p){return p.error||p.changes.length+' road parcels to convert · $'+p.cost+(p.ramps?' · '+p.ramps+' highway connections':'')+(p.frontageLost?' · WARNING: '+p.frontageLost+' buildings lose street access':'');}
function removalNotice(p){return p.error||p.changes.length+(p.filter==='zones'?' zones to clear':' objects to remove')+(p.blocked?.length?' · '+p.blocked.length+' protected':'')+(p.failed?.length?' · '+p.failed.length+' blocked':'');}
function terrainNotice(p){if(p.wallEdit)return p.error||p.edges.length+' wall edges '+(p.remove?'to remove':'to build')+' · $'+p.cost;return p.error||(p.terrainMode==='excavateWater'?'Excavate water':p.terrainMode==='reclaimLand'?'Reclaim land':p.terrainMode?p.terrainMode[0].toUpperCase()+p.terrainMode.slice(1):'Level '+p.target)+' · Cut '+p.cut+' · Fill '+p.fill+' · $'+p.cost+(p.skipped?.length?' · '+p.skipped.length+' protected':'');}
function setRoadLevel(value){if(roadParallel||freeCurveMode())value=0;roadLevel=Math.max(roadBridge?1:-3,Math.min(3,value));if(roadLevel!==0&&brush?.chain)brush=null;if(roadLevel!==0&&closedRoadMode()){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}$('road-level').value=String(roadLevel);if(brush&&isRoadTool(brush.kind)){brush.level=roadLevel;const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,roadLevel,brush.options);say(p.error||'Road elevation '+roadLevel+' · $'+p.cost);}else say('Road elevation: '+(roadLevel>0?'+'+roadLevel:roadLevel<0?String(roadLevel)+' · Tunnel':'Ground')+' · Page Up / Page Down');render();}
let overlay='none',overlayMode='live',overlayCells=new Map(),trafficCache=null;
let lastClockPaint=0,trafficPool=commuterPool(state),lastFrame=null,lastPaint=0,cityStatsCache=stats(state),roadCache=reachable(state),frameCars=[],facilityView=facilityLayout(state),operationsCache=null,marketCache=null,industryCache=null;
const colors={toolworks:'#a5b6b4',toolline:'#95a9a6',machineworks:'#a7adbd',machineline:'#979eaf',furnitureworks:'#c0aa8d',furnitureline:'#b29c82',precastworks:'#bab6ac',precastline:'#aaa99e',steelmill:'#a7a4a2',blastfurnace:'#9c9894',refinery:'#aeb4a5',distillation:'#9eaba1',sawmill:'#b9a184',sawline:'#a98e6e',foodplant:'#c3c6aa',packline:'#b5bca2',cementplant:'#b8b5a5',cementkiln:'#ada89a',home:'#e9ddbd',shop:'#9dbbc5',mine:'#a49a88',crusher:'#9d998d',coalmine:'#777f7a',coalshaft:'#888f88',ironmine:'#b39983',ironshaft:'#ad9584',oilwell:'#b8ae8c',oilpump:'#a5a18c',farm:'#bcad81',cropfield:'#a8b476',forestry:'#829b7c',loggingplot:'#72936b',depot:'#adb6b0',bulkstorage:'#b6aa94',grainstorage:'#d4c5a4',oilstorage:'#a2b0b4',timberstorage:'#ad9576',goodsdepot:'#aab7b9',factory:'#b6a2a0',rawyard:'#9f9986',processor:'#a9a3b1',assembly:'#bca6a0',warehouse:'#b2b8ab',loadingdock:'#9da9a5',power:'#d0ad78',turbine:'#c9bca0',solar:'#526e85',water:'#9dbbd1',pump:'#a4bbc0',reservoir:'#88b5c3',treatment:'#c3d3c9',recycle:'#94b698',sorter:'#a4c9ad',incinerator:'#c6a193',generator:'#e0be78',park:'#83ac79',firestation:'#b77d70',firebay:'#c7a391',clinic:'#d0ded4',ward:'#c4d5cd',police:'#91a6b8',patrol:'#a5b7c1'};
const labels={citystreet:'Street',avenue:'Avenue',highway:'Highway',footpath:'Footpath',residential:'Residential',commercial:'Commercial',industrial:'Industrial',mine:'Quarry',coalmine:'Coal mine',ironmine:'Iron mine',oilwell:'Oil well',farm:'Farm',forestry:'Forestry',depot:'Storage',steelmill:'Steel mill',refinery:'Refinery',sawmill:'Sawmill',foodplant:'Food plant',cementplant:'Cement',toolworks:'Tools',machineworks:'Machinery',furnitureworks:'Furniture',precastworks:'Precast',power:'Power',water:'Water',recycle:'Recycle',park:'Park',firestation:'Fire',clinic:'Clinic',police:'Police',flatten:'Terrain',district:'District',bulldoze:'Remove',inspect:'Inspect'};
const zoneColors={residential:'#86bb82',commercial:'#83a9d4',industrial:'#d9b66f'};
function origin(){return {x:w/2+pan.x,y:h*.45-N*12*zoom+pan.y};}
function project(x,y,z=0){const o=origin(),p=cameraPoint(x,y,N,rotation);return [o.x+(p.x-p.y)*24*zoom,o.y+((p.x+p.y)*12-z)*zoom];}
function updateCameraAngle(){$('camera-angle').textContent=(rotation*90)+'°';}
function rotateCamera(delta){if(brush||drag)return;const o=origin(),diff=(w/2-o.x)/(24*zoom),sum=(h*.45-o.y)/(12*zoom),focus=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);rotation=(rotation+delta+4)%4;const p=cameraPoint(focus.x,focus.y,N,rotation);pan={x:-(p.x-p.y)*24*zoom,y:(N-p.x-p.y)*12*zoom};hover=null;updateCameraAngle();render();}
let pickCell=null,pickFaces=[],groundFaces=[],deckFaces=[];
let surfaceSnapshot=null,worldSurface=null;
let worldBrushActive=false,worldBrushPoint=null,worldBrushPlan=null,worldBrushLevel=null,worldBrushSampling=false;
function setWorldBrush(active){
 worldBrushActive=active;worldBrushPoint=null;worldBrushPlan=null;worldBrushSampling=false;
 $('world-brush-active').setAttribute('aria-pressed',String(active));
}
function brushOptions(point){return {x:point.x,y:point.y,mode:$('world-brush-mode').value,radius:$('world-brush-radius').valueAsNumber,strength:$('world-brush-strength').valueAsNumber,target:worldBrushLevel??undefined};}
function worldBrushStatus(message){$('world-brush-status').textContent=message;say(message);}
function previewWorldBrush(e){
 const {x,y}=graphPointer(e);worldBrushPoint=pickGroundWorld(x,y);worldBrushPlan=worldBrushPoint?planWorldBrush(state,brushOptions(worldBrushPoint)):null;
 if(worldBrushPlan)worldBrushStatus(worldBrushSampling?'Click a reference height':worldBrushPlan.error||worldBrushPlan.changes.length+' vertices · $'+worldBrushPlan.cost);
}
function commitWorldBrush(e){
 previewWorldBrush(e);if(!worldBrushPoint)return;
 if(worldBrushSampling){worldBrushLevel=worldBrushPoint.z;worldBrushSampling=false;$('world-brush-mode').value='level';worldBrushStatus('Reference height '+worldBrushLevel.toFixed(2));render();return;}
 const p=applyWorldBrush(state,brushOptions(worldBrushPoint));
 worldBrushStatus(p.error||p.changes.length+' vertices changed · $'+p.cost);
 if(!p.error)capitalSpend(state,'earthworks',p.cost);
 worldBrushPlan=null;refresh();
}
function drawWorldBrush(){
 if(!activeWorldSurface()||!worldBrushActive||!worldBrushPoint)return;
 const surface=activeWorldSurface(),radius=$('world-brush-radius').valueAsNumber;
 if(!surface||!Number.isFinite(radius)||radius<=0||radius>12)return;
 const points=[];
 for(let i=0;i<=64;i++){const angle=i*Math.PI/32,x=worldBrushPoint.x+radius*Math.cos(angle),y=worldBrushPoint.y+radius*Math.sin(angle),p=surface.sample(x,y);points.push(p?project(x,y,Math.max(p.z,p.submerged?p.waterLevel:p.z)*27+1):null);}
 for(let i=1;i<points.length;i++)if(points[i-1]&&points[i])line(points[i-1],points[i],worldBrushPlan?.error?'#f2867e':'#f2ce66',2);
}
function activeWorldSurface(){
 if(legacyRoadEditing||!state.worldTerrain||labSession&&!focusedLab())return null;
 if(surfaceSnapshot!==state.worldTerrain){surfaceSnapshot=state.worldTerrain;worldSurface=createWorldSurface(state);}
 return worldSurface;
}
function pickGroundWorld(px,py){
 for(let i=groundFaces.length-1;i>=0;i--){const f=groundFaces[i];if(f.world){const hit=pickWorldTriangle(f.world,f.points,px,py);if(hit){if(f.water){const bed=activeWorldSurface().sample(hit.x,hit.y);return {...hit,z:bed.z,water:true};}return hit;}}}
 return null;
}
function unproject(px,py,faces=pickFaces){for(let i=faces.length-1;i>=0;i--){const {points,cell}=faces[i];if(containsRoadPoint(points,px,py))return cell;}return {x:-1,y:-1};}
const roadChainEnabled=()=>isRoadTool(tool)&&roadChain&&!closedRoadMode()&&!freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const freeCurveEnabled=()=>isRoadTool(tool)&&freeCurveMode()&&!roadBridge&&!roadConvert&&!roadParallel&&roadLevel===0;
const roadAnchorPoint=p=>{const k=id(p.x,p.y);return state.tiles[k]?.kind==='road'?roadPoint(state,k,N):{x:p.x+(Number.isFinite(p.subX)?(p.subX+.5)/4:.5),y:p.y+(Number.isFinite(p.subY)?(p.subY+.5)/4:.5)};};
function nearbyRoadNode(p,px,py,level){
 const candidates=[];
 for(let y=Math.max(0,p.y-2);y<=Math.min(N-1,p.y+2);y++)for(let x=Math.max(0,p.x-2);x<=Math.min(N-1,p.x+2);x++){
  const k=id(x,y),t=state.tiles[k];
  if(t.kind!=='road'||roadDeck(t)!==(t.elevation||0)+level*3)continue;
  const pt=roadPoint(state,k,N),[sx,sy]=project(pt.x,pt.y,roadDeck(t)*9);
  candidates.push({k,x,y,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5,px:sx,py:sy});
 }
 return closestRoadNode({x:px,y:py},candidates,12);
}
function pointerCell(e,startRoad=false){
 const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 // Construction targets the ground grid, inspection and demolition target visible geometry.
 // Expansion highlights are drawn above roofs, so their ground cells must take precedence.
 if(moduleBuild){
  const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);
  const allowed=new Set(option?.cells||[]);
  const hit=unproject(px,py,groundFaces.filter(f=>allowed.has(id(f.cell.x,f.cell.y))));
  if(hit.x>=0)return hit;
  return unproject(px,py,groundFaces);
 }
 // Starting a ramp snaps to any visible deck; finishing it only snaps to a
 // compatible height so a ground road can still pass beneath the elevated one.
 const deckHit=isRoadTool(tool)&&!roadParallel&&!freeCurveMode()&&(startRoad||brush)?unproject(px,py,deckFaces):null;
 if(deckHit&&deckHit.x>=0){
  const t=state.tiles[id(deckHit.x,deckHit.y)],level=roadBridge?0:brush?.level??roadLevel;
  if(startRoad||roadConvert||roadDeck(t)===(t.elevation||0)+level*3)return roadSnap==='fine'?{...deckHit,subX:t.roadAnchor?.[0]??1.5,subY:t.roadAnchor?.[1]??1.5}:deckHit;
 }
 const p=unproject(px,py,tool==='inspect'||tool==='bulldoze'?pickFaces:groundFaces);
 if(isRoadTool(tool)&&roadParallel&&inside(p)){if(brush){const a=brush.from,dx=p.x-a.x,dy=p.y-a.y;return Math.abs(dx)>=Math.abs(dy)?{x:p.x,y:a.y}:{x:a.x,y:p.y};}return p;}
 if(isRoadTool(tool)&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&inside(p)){
  const o=origin(),z=heightAt(p.x,p.y),diff=(px-o.x)/(24*zoom),sum=((py-o.y)/zoom+z)/12;
  const world=cameraPoint((sum+diff)/2,(sum-diff)/2,N,-rotation);
  const level=roadBridge?0:(brush?.level??roadLevel);
  if(freeCurveMode()&&brush?.curveStage===1){const x=Math.max(p.x,Math.min(p.x+.999999,world.x)),y=Math.max(p.y,Math.min(p.y+.999999,world.y));return {x:p.x,y:p.y,subX:(x-p.x)*4-.5,subY:(y-p.y)*4-.5};}
  if(roadNodeSnap&&!e.altKey&&!roadConvert&&!roadBridge){const node=nearbyRoadNode(p,px,py,level);if(node)return {x:node.x,y:node.y,subX:node.subX,subY:node.subY,snap:'node'};}
  const existing=state.tiles[id(p.x,p.y)];
  if(existing.kind==='road'&&(startRoad||roadConvert||roadDeck(existing)===(existing.elevation||0)+(roadBridge?0:(brush?.level??roadLevel)*3)))return {...p,subX:existing.roadAnchor?.[0]??1.5,subY:existing.roadAnchor?.[1]??1.5};
  const snap=(v,cell)=>Math.abs(v-cell-.5)<=.075?cell+.5:cell+(Math.max(0,Math.min(3,Math.floor((v-cell)*4)))+.5)/4;
  let x=snap(world.x,p.x),y=snap(world.y,p.y);
  if(brush&&isRoadTool(brush.kind)&&roadGuides&&!e.altKey&&!freeCurveMode()){
   const a=brush.from,ax=a.x+(a.subX+.5)/4,ay=a.y+(a.subY+.5)/4,dx=world.x-ax,dy=world.y-ay;
   if(e.shiftKey){if(Math.abs(dx)>=Math.abs(dy))y=ay;else x=ax;}
   else if(Math.abs(dx)>=Math.abs(dy)&&Math.abs(dy)<.19)y=ay;
   else if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dx)<.19)x=ax;
   else if(roadAngleSnap&&brush.mode==='diagonal'){const q=snapRoadDirection({x:ax,y:ay},{x,y});if(q.x>=0&&q.x<N&&q.y>=0&&q.y<N){x=q.x;y=q.y;}}
  }
  const cx=Math.floor(x),cy=Math.floor(y);return {x:cx,y:cy,subX:(x-cx)*4-.5,subY:(y-cy)*4-.5};
 }
 return p;
}
const heightAt=(x,y)=>x>=0&&y>=0&&x<N&&y<N?(state.tiles[id(x,y)].elevation||0)*9:0;
function localProject(x,y,z=0){return project(x,y,z+(pickCell?heightAt(pickCell.x,pickCell.y):0));}
function polygon(points,fill,stroke){if(pickCell)pickFaces.push({points,cell:pickCell});ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function tile(x,y,fill,stroke){const z=heightAt(x,y);polygon([project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)],fill,stroke);}
function block(x,y,dx,dy,z,c){
 const corners=[[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]],top=corners.map(p=>localProject(...p,z)),base=corners.map(p=>localProject(...p));
 const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
 for(const [i,d] of cameraFrontSides(rotation).entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
 polygon(top,c,'#64796c');
}
function line(a,b,c,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}
const facilityPalettes={
 park:{pad:"#a9bf8e",edge:"#91a47e",link:"#d9c9a7"},
 toolworks:{pad:'#b7c2ba',edge:'#858b7e',link:'#d3ccba'},machineworks:{pad:'#b8bdc5',edge:'#858b7e',link:'#d3ccba'},furnitureworks:{pad:'#c5b9a5',edge:'#858b7e',link:'#d3ccba'},precastworks:{pad:'#c7c3b6',edge:'#858b7e',link:'#d3ccba'},
 steelmill:{pad:'#b6b7ae',edge:'#858b7e',link:'#d3ccba'},refinery:{pad:'#bdc1b3',edge:'#858b7e',link:'#d3ccba'},sawmill:{pad:'#c1b89f',edge:'#858b7e',link:'#d3ccba'},foodplant:{pad:'#c3ccbc',edge:'#858b7e',link:'#d3ccba'},cementplant:{pad:'#c3bca9',edge:'#858b7e',link:'#d3ccba'},
 depot:{pad:'#b8bdb1',edge:'#859388',link:'#d1d6c8'},
 farm:{pad:'#b9b78c',edge:'#8d936a',link:'#d4c9a3'},forestry:{pad:'#a6bb9c',edge:'#728b70',link:'#c6d0b1'},
 mine:{pad:'#bcb9aa',edge:'#8d897b',link:'#d4c9b5'},coalmine:{pad:'#aab0a8',edge:'#707d74',link:'#c4c9bc'},ironmine:{pad:'#bfb3a3',edge:'#9a897b',link:'#dac5aa'},oilwell:{pad:'#c5bda8',edge:'#948b72',link:'#d8cfad'},
 factory:{pad:'#b0b2a4',edge:'#7a8377',link:'#d2ccaf'},
 power:{pad:'#c6bd9f',edge:'#908468',link:'#d9bc73'},
 water:{pad:'#a9c1bd',edge:'#718f92',link:'#83b1c2'},
 recycle:{pad:'#afc3aa',edge:'#728d73',link:'#d2d5b5'},
 firestation:{pad:'#c8b5aa',edge:'#9b796f',link:'#e5c4ad'},clinic:{pad:'#c0cec4',edge:'#8a9f91',link:'#e0e9dd'},police:{pad:'#b6c5cc',edge:'#7b929f',link:'#d5e0e2'}
};
function sidePoints(x,y,dx,dy,z,inset=0){
 const a=project(x+.5+dx*(.5-inset)-dy*(.5-inset),y+.5+dy*(.5-inset)+dx*(.5-inset),z);
 const b=project(x+.5+dx*(.5-inset)+dy*(.5-inset),y+.5+dy*(.5-inset)-dx*(.5-inset),z);
 return [a,b];
}
function drawFacilityPad(x,y,k){
 const cell=facilityView.cells.get(k);if(!cell)return;
 const palette=facilityPalettes[cell.kind]||facilityPalettes[catalog[cell.kind]?.family],z=heightAt(x,y);
 tile(x,y,palette.pad);
 for(const side of cell.sides){
  const {dx,dy,neighbor,entrance}=side;
  if(neighbor===null&&!entrance){const [a,b]=sidePoints(x,y,dx,dy,z+1,.045);line(a,b,palette.edge,1.1*zoom);continue;}
  const mid=project(x+.5+dx*.5,y+.5+dy*.5,z+1);
  const inner=project(x+.5+dx*.24,y+.5+dy*.24,z+1);
  line(inner,mid,palette.edge,5*zoom);line(inner,mid,palette.link,3*zoom);
  if(neighbor!==null){
   const other=heightAt(neighbor%N,Math.floor(neighbor/N));
   if(z>other){const low=project(x+.5+dx*.5,y+.5+dy*.5,other+1);line(mid,low,palette.edge,5*zoom);line(mid,low,palette.link,3*zoom);}
  }
 }
}
function drawFacilitySelection(){
 if(tool!=='inspect'||!selected||!inspectOpen)return;
 const cell=facilityView.cells.get(id(selected.x,selected.y));if(!cell)return;
 const group=facilityView.groups.get(cell.root);
 for(const k of group.members){
  const x=k%N,y=Math.floor(k/N),z=heightAt(x,y);
  for(const side of facilityView.cells.get(k).sides)if(side.neighbor===null){
   const [a,b]=sidePoints(x,y,side.dx,side.dy,z+2,.025);
   line(a,b,'#304f4099',4*zoom);line(a,b,'#f2dc91',2*zoom);
  }
 }
}
// Palette and screen-space widths are shared by deck, curb and picking.
const roadVisualWidth={road:13,street:16,avenue:22,citystreet:16,highway:25};
const ringWidth=roadHalfWidth.citystreet;
const roadMaterials={
 road:{surface:'#a69b80',edge:'#b5ab8c',grain:['#786b5140','#e2d6b04d']},
 street:{surface:'#686e70',edge:'#c1c0b3',grain:['#2a343933','#e2e4db24']},
 citystreet:{surface:'#515b60',edge:'#c2c4b9',grain:['#202a3138','#d8e0dd25']},
 avenue:{surface:'#59636a',edge:'#c1c5ba',grain:['#252f3838','#d8e0dd25']},
 highway:{surface:'#404950',edge:'#9ca6a3',grain:['#1e282e40','#d5dedb20']}
};
function materialGrain(sample,from,to,seed,material,count=14){
 if(zoom<1.05)return;
 for(const p of roadGrain(sample,from,to,seed,count)){
  const [x,y]=project(p.x,p.y,p.z);
  ctx.fillStyle=material.grain[p.light?1:0];
  ctx.fillRect(x,y,Math.max(.65,zoom*.55),Math.max(.65,zoom*.43));
 }
}
function bridgePier(x,y,bottom,top,wide){
 if(top-bottom<7)return;
 const r=wide?.16:.12,cap=wide?.25:.19;
 const at=(u,v,z)=>project(x+u,y+v,z);
 const old=pickCell;pickCell=null;
 polygon([at(-r,-r,bottom),at(r,-r,bottom),at(r,r,bottom),at(-r,r,bottom)],'#40534b44');
 polygon([at(r,-r,bottom),at(r,r,bottom),at(r,r,top-3),at(r,-r,top-3)],'#7c8a86');
 polygon([at(-r,r,bottom),at(r,r,bottom),at(r,r,top-3),at(-r,r,top-3)],'#a0aaa3');
 polygon([at(-cap,-cap,top-3),at(cap,-cap,top-3),at(cap,cap,top-3),at(-cap,cap,top-3)],'#b1b9b0');
 polygon([at(-cap,cap,top-3),at(cap,cap,top-3),at(cap,cap,top),at(-cap,cap,top)],'#78857f');
 pickCell=old;
}
let visualRings=new Map(),visualAccess=new Map();
function visualAccessFor(k,j){
 const key=Math.min(k,j)+':'+Math.max(k,j);
 if(visualAccess.has(key))return visualAccess.get(key);
 const h=roadClass(state.tiles[k])==='highway'?k:j,s=h===k?j:k,curve=accessCurve(state,h,s,N);
 if(!curve){visualAccess.set(key,null);return null;}
 const hp=roadPoint(state,h,N),sp=roadPoint(state,s,N);
 const sample=highwayAccessGeometry(hp,sp,{x:curve.x-hp.x,y:curve.y-hp.y},roadDeck(state.tiles[h])*9+1,roadDeck(state.tiles[s])*9+1,roadHalfWidth[roadClass(state.tiles[s])]);
 const v={h,s,sample};visualAccess.set(key,v);return v;
}
function paintRibbon(sample,from,to,extra,fill,shift=0){
 const world=sampledRibbon(sample,from,to,extra,24);
 const screen=world.map(v=>project(v[0],v[1],v[2]+shift));
 const old=pickCell;pickCell=null;polygon(screen,fill);pickCell=old;
 if(old&&!shift)for(let i=0;i<24;i++){
  const p=sample(from+(to-from)*i/24,extra),q=sample(from+(to-from)*(i+1)/24,extra);
  pickFaces.push({cell:old,points:[p.left,p.right,q.right,q.left].map(v=>project(...v))});
 }
}
function paintStripe(sample,from,to,offset,color,width=.8){
 ctx.beginPath();for(let i=0;i<=16;i++){const s=sample(from+(to-from)*i/16,0),p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.18);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(.55,width*zoom);ctx.stroke();
}
function ringSample(k,j){
 const ring=visualRings.get(k),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,anchor=roadPoint(state,k,N),other=roadPoint(state,j,N),z=roadDeck(state.tiles[k])*9+1;
 const start=Math.atan2(anchor.y-center.y,anchor.x-center.x),end=Math.atan2(other.y-center.y,other.x-center.x),delta=angleDelta(start,end);
 return (t,extra=0)=>circleSection(center,radius,start+delta*t,ringWidth,z,extra);
}
// Small deterministic scenery primitives; no simulation objects or hitboxes.
function roadShrub(x,y,z,r=.11){
 const p=project(x,y,z),q=project(x,y,z+2.4);
 ctx.fillStyle='#405d4c55';ctx.beginPath();ctx.ellipse(p[0],p[1],r*31*zoom,r*15*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#527b55';ctx.beginPath();ctx.ellipse(q[0],q[1],r*25*zoom,r*20*zoom,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#80a06b';ctx.beginPath();ctx.ellipse(q[0]-r*5*zoom,q[1]-r*5*zoom,r*13*zoom,r*10*zoom,0,0,Math.PI*2);ctx.fill();
}
function roadLamp(x,y,z,nx,ny){
 const p=project(x,y,z),q=project(x,y,z+12),r=project(x+nx*.12,y+ny*.12,z+12);
 line(p,q,'#596665',Math.max(.65,1.05*zoom));line(q,r,'#596665',Math.max(.65,1.05*zoom));
 const night=state.minute<360||state.minute>=1140;
 line(r,project(x+nx*.17,y+ny*.17,z+12),night?'#f8dea0':'#d7dfd8',Math.max(.8,1.7*zoom));
}
function drawRoundabout(k,road,overlayColor,pass){
 const ring=visualRings.get(k),anchor=roadPoint(state,k,N),center={x:ring.cx+.5,y:ring.cy+.5},radius=ring.size===4?1:2.08,z=roadDeck(state.tiles[k])*9+1;
 const base=pass==='base'||pass==='all',asphalt=pass==='asphalt'||pass==='all',marks=pass==='markings'||pass==='all';
 const arcs=[ring.next,ring.previous].map(j=>ringSample(k,j)),approaches=ring.external.map(j=>({j,sample:roundaboutApproach(center,radius,anchor,roadPoint(state,j,N),ringWidth,z,roadDeck(state.tiles[j])*9+1)}));
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 if(base||asphalt){
  const extra=base?.065:0,fill=base?'#b8bdae':overlayColor||roadMaterials[roadClass(state.tiles[k])].surface;
  // All ring halves meet at the exact same angular midpoint.
  for(const sample of arcs)paintRibbon(sample,0,.512,extra,fill);
  for(const {sample} of approaches)paintRibbon(sample,0,.52,extra,fill);
 }
 if(marks&&!overlayColor){
  const material=roadMaterials[roadClass(state.tiles[k])];
  arcs.forEach((sample,i)=>materialGrain(sample,0,.5,k*11+i,material));
  approaches.forEach(({sample},i)=>materialGrain(sample,0,.5,k*17+i,material));
  // Only the top ring node owns the island, so it never draws twice.
  if(anchor.y<center.y&&Math.abs(anchor.x-center.x)<.1){
   const old=pickCell;pickCell=null;
   const disk=(r,fill)=>polygon(Array.from({length:48},(_,i)=>{const angle=2*Math.PI*i/48;return project(center.x+r*Math.cos(angle),center.y+r*Math.sin(angle),z);}),fill);
   disk(radius-ringWidth-.07,'#b3bcab');disk(radius-ringWidth-.14,'#88a875');
   const count=ring.size===4?3:7,dist=radius-.61;
   for(let i=0;i<count;i++){const angle=2*Math.PI*i/count;roadShrub(center.x+dist*Math.cos(angle),center.y+dist*Math.sin(angle),z,.12);}
   if(ring.size!==4)roadShrub(center.x,center.y,z,.20);
   pickCell=old;
  }
  for(const sample of arcs){paintStripe(sample,0,.5,-(ringWidth-.035),'#d6dcd0',.65);const p=sample(0),q=sample(.5),arc=radius*Math.abs(angleDelta(Math.atan2(p.y-center.y,p.x-center.x),Math.atan2(q.y-center.y,q.x-center.x)));const start=approaches.length?Math.min(.5,.5*.30/Math.max(.001,arc)):0;if(start<.5)paintStripe(sample,start,.5,ringWidth-.035,'#d6dcd0',.65);}
  const sample=arcs[0],p=sample(.30),q=sample(.10),u=sample(.18);
  line(project(q.x,q.y,q.z+.3),project(p.x,p.y,p.z+.3),'#f2ebd7',1.15*zoom);
  for(const sign of [-1,1])line(project(p.x,p.y,p.z+.3),project(u.x+u.nx*.075*sign,u.y+u.ny*.075*sign,u.z+.3),'#f2ebd7',1.15*zoom);
  for(const {sample} of approaches){
   const s=sample(.42),p=project(s.x+s.nx*.19,s.y+s.ny*.19,s.z+.3),q=project(s.x-s.nx*.19,s.y-s.ny*.19,s.z+.3);
   line(p,q,'#f1e8d3',1.5*zoom);
  }
 }
 ctx.restore();
}
function drawRoad(x,y,k,road,overlayColor,pass='all'){
 if(visualRings.has(k)){drawRoundabout(k,road,overlayColor,pass);return;}
 const t=state.tiles[k],className=roadClass(t),half=roadHalfWidth[className],deck=roadDeck(t)*9+1;
 const anchor=roadPoint(state,k,N),neighbors=roadNeighbors(state,k,N).filter(j=>!buriedRoad(state.tiles[j]));
 const arms=neighbors.map(j=>({j,b:roadPoint(state,j,N),c:accessCurve(state,k,j,N),width:roadHalfWidth[roadClass(state.tiles[j])],z:roadDeck(state.tiles[j])*9+1,access:roadTransition(t,state.tiles[j])!=='through'?visualAccessFor(k,j):null,ring:visualRings.get(j)}));
 // Use persistent graph controls on the production road arms. The existing
 // special access/ring renderers keep their own paths during migration.
 for(const v of arms){const p=!v.access&&!v.ring&&storedRoadGeometry(state,k,v.j,N);if(p)v.sample=graphRoadSampler(p,half,v.width,deck,v.z);}
 const armSample=(v,t,extra=0)=>v.sample?v.sample(t,extra):section(anchor,v.b,v.c,t,half,v.width,deck,v.z,extra);
 const material=roadMaterials[className],color=overlayColor||material.surface,raised=raisedRoad(t),urban=!raised&&['street','citystreet','avenue'].includes(className),curb=raised?'#a4aea8':material.edge;
 const portals=roadNeighbors(state,k,N).filter(j=>buriedRoad(state.tiles[j]));
 const tapers=className==='highway'?arms.filter(v=>v.access?.h===k).map(v=>v.access.sample):[];
 const ordinary=arms.filter(v=>!v.access&&!v.ring),mainline=className==='highway'&&ordinary.length===2,corner=ordinary.length===arms.length?roadCorner(anchor,ordinary,half,deck,urban?.13:.06):null;
 const through=straightThrough(anchor,arms)&&!portals.length;
 const profile=roadProfile(t),median=className==='avenue'&&['green','physical'].includes(profile.median)&&urban&&through&&arms.every(v=>Math.abs(v.z-deck)<1e-8);
 function neighborMedian(j){
  const tile=state.tiles[j];if(roadClass(tile)!=='avenue'||raisedRoad(tile)||buriedRoad(tile)||roadProfile(tile).median!==profile.median)return false;
  const p=roadPoint(state,j,N),ns=roadNeighbors(state,j,N);
  return ns.every(n=>!visualRings.has(n)&&!buriedRoad(state.tiles[n])&&roadDeck(state.tiles[n])===roadDeck(tile))&&straightThrough(p,ns.map(n=>({b:roadPoint(state,n,N),c:accessCurve(state,j,n,N)})));
 }
 ctx.save();ctx.lineCap='butt';ctx.lineJoin='round';
 function surface(extra,fill,shift=0,ground=false){
  const rounded=ground?null:corner;
  const polys=ordinary.map((v,i)=>{
   const from=rounded?.from[i]??0,to=.5+Math.min(.035,.015/Math.max(.1,Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)));
   if(v.sample&&!ground)return sampledRibbon(v.sample,from,to,extra,16);
   return ribbonHalf(anchor,v.b,v.c,half,v.width,ground?heightAt(x,y)+.3:deck,ground?heightAt(v.j%N,Math.floor(v.j/N))+.3:v.z,extra,from,to);
  });
  const hub=rounded?cornerRibbon(rounded,extra):junctionSurface(anchor,ordinary.length?ordinary:arms,half,ground?heightAt(x,y)+.3:deck,extra);if(hub.length>=3)polys.push(hub);
  ctx.beginPath();for(const poly of polys){if(poly.length<3)continue;const screen=poly.map(v=>project(v[0],v[1],v[2]+shift));screen.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();if(pickCell&&!ground&&!shift)pickFaces.push({points:screen,cell:pickCell});}
  ctx.fillStyle=fill;ctx.fill();
  if(!ground){
   for(const sample of tapers){
    const shape=accessTaper(anchor,sample,half,extra);
    polygon(shape.points.map(p=>project(p[0],p[1],p[2]+shift)),fill);
   }
   for(const j of portals){
    const b=roadPoint(state,j,N),d=Math.hypot(b.x-anchor.x,b.y-anchor.y)||1;
    const to=Math.min(.49,.37/d);
    paintRibbon((t,e)=>section(anchor,b,null,t,half,half,deck,deck,e),0,to,extra,fill,shift);
   }
  }
  if(!ground)for(const v of arms){
   if(v.access){const q=v.access;paintRibbon(q.sample,k===q.h?0:.49,k===q.h?.51:1,extra,fill,shift);}
   else if(v.ring){const center={x:v.ring.cx+.5,y:v.ring.cy+.5},radius=v.ring.size===4?1:2.08,sample=roundaboutApproach(center,radius,v.b,anchor,ringWidth,v.z,deck);paintRibbon(sample,.49,1,extra,fill,shift);}
  }
 }
 if((pass==='all'||pass==='base')&&raised){surface(.10,'#26382f28',0,true);bridgePier(anchor.x,anchor.y,heightAt(x,y),roadDeck(t)*9-2,className==='highway');surface(.055,'#626e69',-3);surface(.055,'#8d9b92',-1.5);}
 if(pass==='all'||pass==='base'){
  if(!raised&&!t.roadAnchor)for(const v of ordinary){
   const other=state.tiles[v.j],dx=v.b.x-anchor.x,dy=v.b.y-anchor.y;
   if(v.c||v.sample||other.roadAnchor||raisedRoad(other)||Math.abs(dx)+Math.abs(dy)!==1||v.z<=deck)continue;
   const sample=t=>section(anchor,v.b,null,t,half,v.width,deck,v.z);
   const old=pickCell;pickCell=null;
   for(const poly of slopeSkirts(sample,heightAt(x,y),corner?.from[ordinary.indexOf(v)]??0,.5,urban?.11:.07))polygon(poly.map(p=>project(...p)),'#8e9788');
   pickCell=old;
  }
  if(urban)surface(.13,'#c6c8bc');
  surface(urban?.035:.06,curb);
 }
 if(pass==='all'||pass==='asphalt')surface(0,color);
 if(pass!=='all'&&pass!=='markings'){ctx.restore();return;}
 if(!overlayColor&&labFull('roadDetail')){
  ordinary.forEach((v,i)=>materialGrain(t=>armSample(v,t),corner?.from[i]??0,.5,k*17+i,material,className==='road'?24:12));
  if(corner)materialGrain(t=>cornerSection(corner,t),0,1,k*19,material);
  // Concrete slab joints on continuous urban sidewalks. Keep them off
  // junctions and shoulders transitioning into different road classes.
  if(urban&&through&&zoom>=1.05)for(const v of ordinary){
   if(roadClass(state.tiles[v.j])!==className)continue;
   for(const t of [.18,.39]){
    const s=armSample(v,t);
    for(const sign of [-1,1]){
     const at=d=>project(s.x+s.nx*d*sign,s.y+s.ny*d*sign,s.z+.12);
     line(at(s.w+.04),at(s.w+.125),'#7d898066',Math.max(.5,.6*zoom));
    }
   }
  }
 }
 // Every marking is projected in the same world plane as its ribbon.
 // Half-edge patterns are mirrored across the midpoint; intersections are clear.
 function stripe(v,offset,from,to,paint,weight){
  if(to<=from)return;
  ctx.beginPath();const n=v.c||v.sample?12:1;
  for(let i=0;i<=n;i++){
   const s=armSample(v,from+(to-from)*i/n);
   const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);
   if(i)ctx.lineTo(...p);else ctx.moveTo(...p);
  }
  ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
 }
 // Dashed separator on the auxiliary shoulder, leaving the entry mouth clear.
 if(!overlayColor)for(const sample of tapers){
  const shape=accessTaper(anchor,sample,half);
  for(const [p,q] of [[-.41,-.32],[-.25,-.16],[.24,.33]])line(project(...shape.mark(p)),project(...shape.mark(q)),'#e3e1cf',Math.max(.55,.72*zoom));
 }
 if(!overlayColor)for(const [index,v] of arms.entries()){
  if(v.ring)continue;
  if(v.access){const q=v.access;if(k===q.h){paintStripe(q.sample,.12,.49,0,'#e5e1cf',.85);for(const d of [.16,.28,.40])paintStripe(q.sample,d,Math.min(.49,d+.05),-.10,'#d5d9cc',.6);}else paintStripe(q.sample,.54,.93,0,'#e5e1cf',.75);continue;}
  const highway=className==='highway'&&roadClass(state.tiles[v.j])==='highway',mixed=roadTransition(t,state.tiles[v.j])!=='through';
  const junction=!mainline&&(arms.length!==2||arms.some(e=>e.c));
  // Measure the clear region in world units so long bridge spans still get markings.
  const dist=Math.hypot(v.b.x-anchor.x,v.b.y-anchor.y)||1;
  const begin=corner?.from[index]??(junction?Math.min(.47,(half+(arms.length>=3?.13:.08))/dist):0);
  if(mixed){stripe(v,0,Math.max(begin,.17),.5,'#d6bd82',.8);continue;}
  if(className==='road')continue;
  if(urban&&ordinary.length>=3&&!v.c&&Math.abs(v.z-deck)<1e-8&&['street','citystreet','avenue'].includes(roadClass(state.tiles[v.j]))){
   const sample=t=>armSample(v,t);
   const crossing=zebraCrossing(sample,dist,Math.min(.37,(half+.11)/dist));
   if(crossing.length){const old=pickCell;pickCell=null;for(const poly of crossing)polygon(poly.map(p=>project(...p)),'#e6e5d6');if(!isOneWay(t)&&!isOneWay(state.tiles[v.j])&&profile.key!=='avenue-asymmetric'&&roadProfile(state.tiles[v.j]).key!=='avenue-asymmetric'){const bar=approachStopLine(sample,dist);if(bar.length)polygon(bar.map(p=>project(...p)),'#e5e5db');}pickCell=old;continue;}
  }
  if(isOneWay(t)){
   for(const offset of profile.lanesForward===3?[-.11,.11]:[0])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(profile.key==='avenue-asymmetric'&&t.roadFlow){
   const dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),same=t.roadFlow.out[0]===dx&&t.roadFlow.out[1]===dy||t.roadFlow.in[0]===dx&&t.roadFlow.in[1]===dy,sign=same?1:-1;
   stripe(v,-sign*.115,begin,.5,'#d9c18c',.85);for(let d=begin;d<.5;d+=.18)stripe(v,sign*.115,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else if(highway){
   stripe(v,-.025,begin,.5,'#d9c18c',.70);
   stripe(v,.025,begin,.5,'#d9c18c',.70);
   const six=profile.lanesForward===3&&roadProfile(state.tiles[v.j]).lanesForward===3;
   for(const offset of six?[-.27,-.135,.135,.27]:[-.17,.17])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.095),'#dce0d4',.7);
   if(!junction)for(const sign of [-1,1])stripe(v,sign*.37,begin,.5,'#b9c2bc',.65);
  }else if(median&&roadClass(state.tiles[v.j])==='avenue'){
   const sample=t=>armSample(v,t);
   const taper=!neighborMedian(v.j),old=pickCell;pickCell=null;
   polygon(medianHalf(sample,.055,taper).map(p=>project(...p)),'#bfc7b6');
   polygon(medianHalf(sample,.035,taper).map(p=>project(p[0],p[1],p[2]+.25)),profile.median==='green'?'#77946d':'#a7aba4');
   pickCell=old;
   for(const offset of [-.18,.18])for(let d=.04;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
  }else{
   if(className==='avenue'&&roadClass(state.tiles[v.j])==='avenue')for(const offset of [-.18,.18])for(let d=begin;d<.5;d+=.18)stripe(v,offset,d,Math.min(.5,d+.09),'#e0e2d8',.65);
   if(className==='avenue'&&profile.median==='painted'){stripe(v,-.025,begin,.5,'#d9c18c',.65);stripe(v,.025,begin,.5,'#d9c18c',.65);}else for(let d=Math.max(begin,.08);d<.5;d+=.21)stripe(v,0,d,Math.min(.5,d+.10),'#e3e1cb',.75);
  }
 }
 if(corner&&!overlayColor){
  const curvedStripe=(offset,paint,weight,from=0,to=1)=>{
   ctx.beginPath();for(let i=0;i<=12;i++){const s=cornerSection(corner,from+(to-from)*i/12);const p=project(s.x+s.nx*offset,s.y+s.ny*offset,s.z+.16);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}
   ctx.strokeStyle=paint;ctx.lineWidth=Math.max(.55,weight*zoom);ctx.stroke();
  };
  if(className==='highway'){curvedStripe(-.025,'#d9c18c',.70);curvedStripe(.025,'#d9c18c',.70);for(const sign of [-1,1]){curvedStripe(sign*.37,'#b9c2bc',.65);for(const offset of profile.lanesForward===3?[.135,.27]:[.17])curvedStripe(sign*offset,'#dce0d4',.7,.3,.7);}}
  else if(isOneWay(t)){for(const offset of profile.lanesForward===3?[-.11,.11]:[0])curvedStripe(offset,'#e0e2d8',.65,.3,.7);}
  else if(profile.key==='avenue-asymmetric'&&t.roadFlow){const v=arms[0],dx=Math.sign(v.j%N-k%N),dy=Math.sign(Math.floor(v.j/N)-Math.floor(k/N)),sign=t.roadFlow.in[0]===-dx&&t.roadFlow.in[1]===-dy?1:-1;curvedStripe(-sign*.115,'#d9c18c',.85);curvedStripe(sign*.115,'#e0e2d8',.65,.3,.7);}
  else if(className!=='road'){curvedStripe(0,'#e3e1cb',.75,.33,.67);if(className==='avenue')for(const sign of [-1,1])curvedStripe(sign*.18,'#e0e2d8',.65,.3,.7);}
 }
 if(isOneWay(t)&&!overlayColor&&zoom>=.65&&(x+y)%2===0){
  const d=t.roadFlow.out,len=Math.hypot(...d)||1,ux=d[0]/len,uy=d[1]/len;
  for(const offset of profile.offsets){
   const p=(u,v)=>project(anchor.x+ux*u-uy*(offset+v),anchor.y+uy*u+ux*(offset+v),deck+.3);
   line(p(-.13,0),p(.13,0),'#e6e7df',Math.max(.7,.85*zoom));
   line(p(.13,0),p(.04,-.045),'#e6e7df',Math.max(.7,.85*zoom));line(p(.13,0),p(.04,.045),'#e6e7df',Math.max(.7,.85*zoom));
  }
 }
 // Lamp spacing is tied to world coordinates, never frame time. Keep
 // fixtures away from intersections, ramps, curves and underground roads.
 if(labFull('roadDetail')&&urban&&through&&!overlayColor&&zoom>=.65&&(x+y)%3===0){
  const v=arms[0],s=armSample(v,0),sign=(x+y)%2===0?1:-1;
  const old=pickCell;pickCell=null;
  roadLamp(anchor.x+s.nx*(half+.085)*sign,anchor.y+s.ny*(half+.085)*sign,deck,-s.nx*sign,-s.ny*sign);
  if(median&&profile.median==='green'&&arms.every(v=>roadClass(state.tiles[v.j])==='avenue')&&(x+y)%6===0)roadShrub(anchor.x,anchor.y,deck,.047);
  pickCell=old;
 }
 // Low parapets trace the real deck edge, not the parcel boundary.
 if(raised){
  const old=pickCell;pickCell=null;
  const rail=(sample,from,to)=>{
   const steps=8;
   for(const sign of [-1,1])for(let i=0;i<steps;i++){
    const p=sample(from+(to-from)*i/steps),q=sample(from+(to-from)*(i+1)/steps);
    const edge=(s,z)=>project(s.x+s.nx*(s.w+.035)*sign,s.y+s.ny*(s.w+.035)*sign,s.z+z);
    polygon([edge(p,.2),edge(q,.2),edge(q,2.2),edge(p,2.2)],'#919e99');
    line(edge(p,2.2),edge(q,2.2),'#d2d8cf',Math.max(.6,.8*zoom));
   }
  };
  if(ordinary.length<=2)for(const [i,v] of ordinary.entries())rail(t=>armSample(v,t),corner?.from[i]??0,.5);
  if(corner)rail(t=>cornerSection(corner,t),0,1);
  pickCell=old;
 }
 // Tunnel portal at the surface, visible even in normal view.
 for(const j of portals){const b=roadPoint(state,j,N),dx=b.x-anchor.x,dy=b.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,z=deck;
  const w=half+.105,position=Math.min(.37,d*.49),at=(side,height,depth=0)=>project(anchor.x+ux*(position+depth)-uy*side,anchor.y+uy*(position+depth)+ux*side,z+height);
  const old=pickCell;pickCell=null;
  for(const sign of [-1,1]){
   polygon([at(sign*w,0,-.29),at(sign*w,0),at(sign*w,8),at(sign*w,1.5,-.29)],'#85918a','#6c7972');
  }
  const arch=(width,top)=>[at(-width,0),at(width,0),at(width,top-2),at(width*.70,top),at(-width*.70,top),at(-width,top-2)];
  polygon(arch(w,8),'#adb7ad','#6c7972');
  polygon(arch(half,6.5),'#263035');
  line(at(-w*.70,8),at(w*.70,8),'#d1d5c8',Math.max(1,1.5*zoom));pickCell=old;
 }
 // Derived traffic control; nothing is persisted and no new toolbar button.
 const junction=trafficPool.forecast.controls.get(k);
 if(junction?.kind==="roundabout"&&!overlayColor){
  const next=roadPoint(state,junction.next,N),dx=next.x-anchor.x,dy=next.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
  const p=project(anchor.x+ux*.24,anchor.y+uy*.24,roadDeck(t)*9+2),q=project(anchor.x+ux*.06,anchor.y+uy*.06,roadDeck(t)*9+2);
  line(q,p,"#f0e8d0",Math.max(1,1.3*zoom));
  for(const sign of [-1,1])line(p,project(anchor.x+ux*.08-uy*.09*sign,anchor.y+uy*.08+ux*.09*sign,roadDeck(t)*9+2),"#f0e8d0",Math.max(1,1.3*zoom));
  for(const j of junction.external){const b=roadPoint(state,j,N),vx=b.x-anchor.x,vy=b.y-anchor.y,len=Math.hypot(vx,vy)||1,x=vx/len,y=vy/len,z=roadDeck(t)*9+2;
   const p=project(anchor.x+x*.38-y*.15,anchor.y+y*.38+x*.15,z),q=project(anchor.x+x*.38+y*.15,anchor.y+y*.38-x*.15,z);line(p,q,"#f1e8d3",Math.max(1,2*zoom));
  }
 }else if(junction&&!overlayColor){
  const phase=junction.kind==="signal"?signalPhase(junction,state.minute):junction.major;
  for(const [axis,approaches] of junction.axes.entries())for(const j of approaches){
   const p=roadPoint(state,j,N),dx=p.x-anchor.x,dy=p.y-anchor.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
   const x=anchor.x+ux*.34-uy*.23,y=anchor.y+uy*.34+ux*.23,z=roadDeck(t)*9+2;
   const base=project(x,y,z);
   if(junction.kind==="signal"){
    const top=project(x,y,z+8);
    line(base,top,'#354145',Math.max(1,1.4*zoom));
    ctx.fillStyle='#283438';ctx.fillRect(top[0]-2.6*zoom,top[1]-2.6*zoom,5.2*zoom,5.2*zoom);
    ctx.fillStyle=phase===axis?'#62d981':phase===-1?'#f5c867':'#eb635b';ctx.beginPath();ctx.arc(top[0],top[1],Math.max(1.3,1.8*zoom),0,Math.PI*2);ctx.fill();
   }else if(axis!==junction.major){
    const top=project(x,y,z+5);line(base,top,'#354145',Math.max(1,zoom));
    ctx.fillStyle='#f1e8d3';ctx.strokeStyle='#b45748';ctx.lineWidth=Math.max(.7,zoom);ctx.beginPath();ctx.moveTo(top[0]-2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0]+2.5*zoom,top[1]-2*zoom);ctx.lineTo(top[0],top[1]+2.5*zoom);ctx.closePath();ctx.fill();ctx.stroke();
   }
  }
 }
 ctx.restore();
}
function drawPedestrian(p){
 const za=heightAt(p.from%N,Math.floor(p.from/N)),zb=heightAt(p.to%N,Math.floor(p.to/N)),z=za+(zb-za)*p.alpha;
 const [x,y]=project(p.x,p.y,z+1);if(x<0||x>w||y<0||y>h+10)return;
 ctx.save();ctx.lineCap='round';line([x,y],[x+2*zoom,y],'#27383055',2*zoom);
 const step=Math.sin(p.alpha*18)*zoom;
 line([x,y-3*zoom],[x+step,y],'#384747',1.3*zoom);line([x,y-3*zoom],[x-step,y],'#384747',1.3*zoom);
 line([x,y-3*zoom],[x,y-7*zoom],p.color,3*zoom);
 ctx.fillStyle='#dbb99c';ctx.beginPath();ctx.arc(x,y-8*zoom,1.5*zoom,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawCar(car){
 const ringA=visualRings.get(car.from),ringB=visualRings.get(car.to);
 let sample=null,alpha=car.alpha,reverse=false;
 if(ringA&&ringB&&ringA.id===ringB.id){sample=ringSample(car.from,car.to);const s=sample(alpha),a=sample(Math.min(1,alpha+.001)),b=sample(Math.max(0,alpha-.001)),d=Math.hypot(a.x-b.x,a.y-b.y)||1;car={...car,x:s.x,y:s.y,dx:(a.x-b.x)/d,dy:(a.y-b.y)/d};sample=null;}
 else if(ringA||ringB){const ring=ringA||ringB,k=ringA?car.from:car.to,j=ringA?car.to:car.from;sample=roundaboutApproach({x:ring.cx+.5,y:ring.cy+.5},ring.size===4?1:2.08,roadPoint(state,k,N),roadPoint(state,j,N),ringWidth,roadDeck(state.tiles[k])*9+1,roadDeck(state.tiles[j])*9+1);reverse=!ringA;}
 else if(roadTransition(state.tiles[car.from],state.tiles[car.to])!=='through'){const q=visualAccessFor(car.from,car.to);if(q){sample=q.sample;reverse=car.from!==q.h;}}
 if(sample&&!car.nativeConnector){const s=sample(reverse?1-alpha:alpha),sign=reverse?-1:1;car={...car,x:s.x+s.nx*.07*sign,y:s.y+s.ny*.07*sign,dx:s.ny*sign,dy:-s.nx*sign};}
 if(buriedRoad(state.tiles[car.from])||buriedRoad(state.tiles[car.to]))return;
 const za=roadDeck(state.tiles[car.from])*9,zb=roadDeck(state.tiles[car.to])*9;
 const ground=za+(zb-za)*car.alpha;
 const halfL=.18,halfW=car.highway&&Math.min(roadProfile(state.tiles[car.from]).lanesForward,roadProfile(state.tiles[car.to]).lanesForward)===3?.05:car.avenue?.055:car.highway?.065:.075;
 const corner=(l,w,z)=>project(car.x+car.dx*l-car.dy*w,car.y+car.dy*l+car.dx*w,ground+z);
 const a=corner(-halfL,-halfW,4),b=corner(halfL,-halfW,4),c=corner(halfL,halfW,4),d=corner(-halfL,halfW,4);
 const base=[corner(-halfL,-halfW,0),corner(halfL,-halfW,0),corner(halfL,halfW,0),corner(-halfL,halfW,0)];
 const prev=pickCell;pickCell=null; // Cars do not intercept building or road selection.
 polygon(base,'#27383055');
 polygon([b,c,base[2],base[1]],'#4c5a58');
 polygon([c,d,base[3],base[2]],'#647371');
 polygon([a,b,c,d],car.color,'#53615c');
 const glass=halfW*.78;
 polygon([corner(-.055,-glass,4.4),corner(.07,-glass,4.4),corner(.07,glass,4.4),corner(-.055,glass,4.4)],'#607b80');
 for(const sign of [-1,1]){
  const front=corner(halfL,halfW*.65*sign,2.2),rear=corner(-halfL,halfW*.65*sign,2.2);
  ctx.fillStyle='#f4ebcb';ctx.fillRect(front[0]-.6*zoom,front[1]-.5*zoom,1.2*zoom,zoom);
  ctx.fillStyle='#ba6455';ctx.fillRect(rear[0]-.6*zoom,rear[1]-.5*zoom,1.2*zoom,zoom);
 }
 pickCell=prev;
}
function urbanMarkerHeight(k){const a=urbanAppearance(state,k);return a?a.height+16:42;}
function agedColor(hex,condition){
 const value=parseInt(hex.slice(1),16),f=Math.max(0,Math.min(1,(100-condition)/100));
 const rgb=[(value>>16)&255,(value>>8)&255,value&255];
 return '#'+rgb.map((v,i)=>Math.round(v*(1-f*.72)+[124,121,105][i]*f*.72).toString(16).padStart(2,'0')).join('');
}
// Stable cosmetic variation: no additional simulation or save fields.
function sceneryRandom(k,salt){let v=Math.imul(k+1,374761393)^Math.imul(salt+1,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967296;}
function tintTerrain(hex,amount){
 const n=parseInt(hex.slice(1),16),channel=s=>Math.max(0,Math.min(255,((n>>s)&255)+amount)).toString(16).padStart(2,'0');return '#'+channel(16)+channel(8)+channel(0);
}
const terrainColors=['#a8bf91','#a6bc8d','#a2b789','#9eb285','#98ad80','#92a67c','#8c9e76','#899673','#878f70','#898d76','#92937e','#9b9a88','#aaa99a'];
function landscapeTile(x,y,k,t,z,land,heat){
 const editing=!!brush||isRoadTool(tool)||tool==='footpath'||!!zones[tool]||tool==='flatten'||tool==='district'||tool==='bulldoze';
 const mesh=activeWorldSurface()?.cellTriangles(x,y);
 if(mesh){for(const world of mesh.triangles){
  const points=world.map(v=>project(v.x,v.y,v.z*27)),center=world.reduce((p,v)=>({x:p.x+v.x/3,y:p.y+v.y/3}),{x:0,y:0}),sample=activeWorldSurface().sample(center.x,center.y);
  const light=Math.round((sample.normal.x*.35-sample.normal.y*.45)*22);
  const base=mesh.material==='water'?'#a49b79':mesh.material==='sand'?'#d6c6a0':mesh.material==='forest'?'#98b182':terrainColors[Math.min(12,Math.max(0,Math.round(sample.z*3)))];
  polygon(points,heat||tintTerrain(base,light),undefined);groundFaces.push({...pickFaces[pickFaces.length-1],world});
 }
 for(const wall of mesh.walls||[]){const old=pickCell;pickCell=null;polygon(wall.map(v=>project(v.x,v.y,v.z*27)),'#9e9380','#817865');pickCell=old;}
 // Draw clipped horizontal water separately from the terrain. The picker
 // uses the visible water polygon, but returns the bed height for editing.
 for(const water of mesh.water){
  const points=water.map(v=>project(v.x,v.y,v.z*27));
  polygon(points,'#83aeb9',undefined);
  for(let i=1;i+1<water.length;i++)groundFaces.push({cell:{x,y},world:[water[0],water[i],water[i+1]],points:[points[0],points[i],points[i+1]],water:true});
 }
 return;}
 else{tile(x,y,heat||land,editing?'#85977d66':undefined);groundFaces.push(pickFaces[pickFaces.length-1]);}
 if(heat||t.kind||t.zone)return;
 const old=pickCell;pickCell=null;
 if(t.terrain==='water'){
  if(sceneryRandom(k,8)>.63&&zoom>.65){const u=.17+sceneryRandom(k,9)*.45,v=.2+sceneryRandom(k,10)*.55;line(project(x+u,y+v,z+.1),project(x+u+.22,y+v,z+.1),'#cee1df70',Math.max(.55,.65*zoom));}
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].terrain==='water')continue;
   const u=dx===1?1:0,v=dy===1?1:0;
   line(project(x+u,y+v,z+.2),project(x+(dx?u:1),y+(dy?v:1),z+.2),'#dce4d0a0',1.8*zoom);
  }
 }else if(t.terrain!=='forest'&&zoom>.8&&sceneryRandom(k,3)>.67){
  const u=.15+sceneryRandom(k,4)*.6,v=.15+sceneryRandom(k,5)*.6;
  line(project(x+u,y+v,z+.2),project(x+u+.09,y+v-.04,z+.2),t.terrain==='sand'?'#c0b28e70':'#788f6260',.9*zoom);
 }
 pickCell=old;
}
function scenicTree(x,y,k,salt,height=19,conifer=false){
 const old=pickCell;pickCell=null;
 const z=old?heightAt(old.x,old.y):0,at=(u,v,h)=>project(x+u,y+v,z+h);
 const radius=conifer?.17:.19,variation=Math.floor(sceneryRandom(k,salt)*12)-6;
 polygon([at(-.13,.03,.2),at(.21,.03,.2),at(.29,.18,.2),at(-.03,.18,.2)],'#425b3930');
 line(at(0,0,0),at(0,0,height*.55),'#82755b',Math.max(1,2.1*zoom));
 if(conifer){
  for(const [h,r] of [[height*.62,radius],[height*.82,radius*.75],[height,radius*.52]]){
   const apex=at(0,0,h),left=at(-r,r,h-height*.40),right=at(r,r,h-height*.40),back=at(r,-r,h-height*.40);
   polygon([apex,left,right],tintTerrain('#587b50',variation));polygon([apex,right,back],tintTerrain('#3e6544',variation));
  }
 }else{
  const top=at(0,0,height),left=at(-radius,0,height*.64),front=at(0,radius,height*.55),right=at(radius,0,height*.65),back=at(0,-radius,height*.72);
  polygon([top,left,front],tintTerrain('#80a065',variation));polygon([top,front,right],tintTerrain('#648b54',variation));polygon([top,right,back],tintTerrain('#51764b',variation));
 }
 pickCell=old;
}
function drawPark(x,y,k){
 tile(x,y,'#91ad79');
 urbanGroundRect(x+.06,y+.06,.88,.88,'#a9bf8e');
 urbanGroundRect(x+.44,y+.06,.12,.88,'#d9c9a7');
 urbanGroundRect(x+.06,y+.44,.88,.12,'#d9c9a7');
 for(const [i,u,v] of [[0,.22,.22],[1,.78,.22],[2,.22,.78],[3,.78,.78]])scenicTree(x+u,y+v,k,i,14+sceneryRandom(k,i)*5,i===2);
 const old=pickCell;pickCell=null;const z=heightAt(x,y);
 line(project(x+.34,y+.36,z+2),project(x+.60,y+.36,z+2),'#806b50',2*zoom);
 line(project(x+.64,y+.66,z+2),project(x+.64,y+.85,z+2),'#806b50',2*zoom);
 pickCell=old;
}
function drawParkModule(x,y,k,kind){
 const z=heightAt(x,y),at=(u,v,h=1)=>project(x+u,y+v,z+h);
 if(kind==='parkgarden'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#a9bf8e');
  for(const [i,u,v] of [[0,.24,.24],[1,.76,.24],[2,.24,.76],[3,.76,.76]]){scenicTree(x+u,y+v,k,i,15+i,false);urbanGroundRect(x+u-.07,y+v-.07,.14,.14,i%2?'#d4a6a1':'#e7d19b');}
 }else if(kind==='parkplaza'){
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d9c9b2');
  for(let u=.25;u<.8;u+=.2)line(at(u,.12),at(u,.88),'#bcb09b',.7*zoom);
  for(let v=.25;v<.8;v+=.2)line(at(.12,v),at(.88,v),'#bcb09b',.7*zoom);
  for(const u of [.20,.80])line(at(u,.24,2),at(u,.76,2),'#826d55',2.4*zoom);
 }else if(kind==='parkplayground'){
  urbanGroundRect(x+.10,y+.10,.80,.80,'#e1c28d');
  block(x+.22,y+.23,.22,.22,10,'#cf9d68');
  polygon([at(.22,.23,10),at(.44,.23,10),at(.44,.10,2),at(.22,.10,2)],'#739da8');
  for(const u of [.60,.83])line(at(u,.28),at(u,.28,11),'#857c6c',2*zoom);
  line(at(.60,.28,11),at(.83,.28,11),'#857c6c',2*zoom);
  line(at(.70,.28,11),at(.70,.28,4),'#777d73',zoom);
  line(at(.66,.28,4),at(.74,.28,4),'#b57554',2*zoom);
 }else{
  urbanGroundRect(x+.08,y+.08,.84,.84,'#d5cbb5');
  polygon([at(.50,.12),at(.88,.50),at(.50,.88),at(.12,.50)],'#8c9e9b');
  polygon([at(.50,.22,2),at(.78,.50,2),at(.50,.78,2),at(.22,.50,2)],'#86bbc7');
  block(x+.45,y+.45,.10,.10,7,'#c6c9bd');
  for(const u of [-.08,.08])line(at(.50,.50,13),at(.50+u,.50,4),'#d2eaed',1.2*zoom);
 }
}
function urbanGroundRect(x,y,w,h,color){
 polygon([localProject(x,y,.5),localProject(x+w,y,.5),localProject(x+w,y+h,.5),localProject(x,y+h,.5)],color);
}
function drawUrbanFootprint(bounds,b,root){
 const {turn,x,y,w,h,world}=urbanFacadeFrame(bounds,urbanFront(state,root,roadCache).side);
 const at=(u,v,z=0)=>localProject(...world(u,v),z);
 const localSides=cameraFrontSides((rotation+turn)%4);
 const visible=(dx,dy)=>localSides.some(p=>p[0]===dx&&p[1]===dy);
 const volume=(u,v,dx,dy,z,c)=>{
  const corners=[[u,v],[u+dx,v],[u+dx,v+dy],[u,v+dy]],top=corners.map(p=>at(...p,z)),base=corners.map(p=>at(...p));
  const sides={'1,0':[1,2],'-1,0':[3,0],'0,1':[3,2],'0,-1':[0,1]};
  for(const [i,d] of localSides.entries()){const [j,k]=sides[d.join(',')];polygon([top[j],top[k],base[k],base[j]],i?'#a0afa2':'#788c83');}
  polygon(top,c,'#64796c');
 };
 const ground=(u,v,dx,dy,c)=>polygon([at(u,v,.5),at(u+dx,v,.5),at(u+dx,v+dy,.5),at(u,v+dy,.5)],c);
 const tree=(u,v,...args)=>scenicTree(...world(u,v),...args);
 const q=b.quality,d=b.density,industrial=b.urban==='industrial',res=b.urban==='residential';
 const a=urbanAppearance(state,root),v=a.variant,H=a.height,wear=a.condition,roof=agedColor(a.roof,wear);
 const c=color=>agedColor(color,wear),window=a.closed?'#4e544d':c(q===1?'#657b78':'#afd0d7');
 const garden=res&&d===1&&q===3,parking=!res&&(w*h>1||d===1&&b.retail);
 const inset=garden?.23:.10,front=parking?.23:inset;
 const X=x+inset,Y=y+inset,W=w-2*inset,D=h-inset-front;
 if(labFull('buildingDetail')&&!garden&&!parking)ground(x+w*.46,Y+D,w*.08,front-.015,c('#c9c7b7'));
 if(!labFull('buildingDetail')){volume(X,Y,W,D,H,roof);return;}
 // Setbacks are decoration only; all geometry fits inside the reserved footprint.
 if(garden){
  ground(x+.04,y+.04,w-.08,h-.08,c('#9ab58b'));
  ground(x+w*.46,y+h-.22,w*.08,.20,c('#d7c9b4'));
  for(const [i,dx] of [.15,w-.15].entries())tree(x+dx,y+h-.15,root,40+i,9+i*2,false);
 }else if(parking){
  ground(x+.05,y+h-.20,w-.10,.16,c('#858e88'));
  for(let p=.16;p<w-.1;p+=.24)line(at(x+p,y+h-.19,1),at(x+p,y+h-.05,1),c('#d6d9c9'),1.2*zoom);
 }
 volume(X,Y,W,D,H,roof);
 // Cladding, windows and entrances on both visible facades.
 const wallY=Y+D,wallX=X+W;
 const pitch=v===1?.21:.25;
 // Alternate facades are visible after rotating the camera.
 if(localSides.some(([dx,dy])=>dx<0||dy<0)){for(const [dx,dy] of localSides){if(dx===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(X,u,floor),at(X,u+.09,floor),window,2.8*zoom);}if(dy===-1){for(let floor=8;floor<H-2;floor+=8)for(let u=X+.12;u<wallX-.13;u+=pitch)line(at(u,Y,floor),at(u+.09,Y,floor),window,2.8*zoom);}}}
 if(industrial){
  if(visible(0,1))for(let u=X+.10;u<wallX-.10;u+=pitch)line(at(u,wallY,7),at(u+.10,wallY,7),window,2.8*zoom);
  if(visible(0,1))for(let u=X+.13;u<wallX-.12;u+=.35)line(at(u,wallY,3),at(u,wallY,12),c('#738078'),1.3*zoom);
  if(q===1){for(let j=0;j<d;j++)volume(X+.10+j*W/(d+1),Y+.10,.10,.13,H+12,c('#969487'));}
  else if(q===2){for(let j=0;j<Math.min(3,d+1);j++)volume(X+.10+j*W/(d+2),Y+.12,.14,.19,H+4,c('#b9c0b3'));}
  else for(let j=0;j<3;j++)line(at(X+.10,Y+D*(.25+j*.22),H+1),at(wallX-.10,Y+D*(.25+j*.22),H+1),c('#668a9d'),2.7*zoom);
 }else{
  const floorStep=res?9:8;
  for(let floor=8;floor<H-2;floor+=floorStep){
   if(visible(0,1))for(let u=X+.12;u<wallX-.13;u+=pitch){
    line(at(u,wallY,floor),at(u+.09,wallY,floor),window,2.8*zoom);
    if(res&&d>1&&v===0)line(at(u-.02,wallY,floor-3),at(u+.11,wallY,floor-3),c('#d2d3c5'),1.8*zoom);
   }
   if(visible(1,0))for(let u=Y+.12;u<wallY-.13;u+=pitch)line(at(wallX,u,floor),at(wallX,u+.09,floor),window,2.8*zoom);
   if(visible(0,1)&&!res&&v===0)line(at(X+.06,wallY,floor-3),at(wallX-.06,wallY,floor-3),c('#d7dcd1'),1.1*zoom);
  }
  if(res&&d===1&&v!==1&&!garden){
   const mid=Y+D/2,peak=H+8;
   polygon([at(X,Y,H),at(wallX,Y,H),at(wallX,mid,peak),at(X,mid,peak)],c(v===0?'#9e7763':'#75877e'));
   polygon([at(X,mid,peak),at(wallX,mid,peak),at(wallX,wallY,H),at(X,wallY,H)],c(v===0?'#bc9076':'#97a69a'));
   if(visible(1,0))polygon([at(wallX,Y,H),at(wallX,mid,peak),at(wallX,wallY,H)],roof);
   if(visible(-1,0))polygon([at(X,Y,H),at(X,mid,peak),at(X,wallY,H)],roof);
  }else if(garden||d>1&&v===2){
   volume(X+W*.24,Y+D*.24,W*.52,D*.52,H+5,c('#d0d7c9'));
  }else if(d>1&&!res&&!b.retail){
   volume(X+W*.32,Y+D*.32,W*.36,D*.36,H+4,c('#a8b9bb'));
  }
  if(b.retail&&visible(0,1)){
   line(at(X+.06,wallY,7),at(wallX-.06,wallY,7),a.closed?'#77766a':c(['#d6b37a','#799ba7','#9cae81'][v]),3.4*zoom);
   if(v===0)for(let u=X+.13;u<wallX-.10;u+=.20)line(at(u,wallY,7),at(u+.055,wallY,7),c('#f4e5c9'),3.4*zoom);
  }else if(visible(0,1))line(at(X+W*.5,wallY,1),at(X+W*.5,wallY,6),c('#60776d'),3.5*zoom);
 }
 if(wear<=50&&visible(0,1)){
  line(at(X+W*.62,wallY,H*.63),at(X+W*.56,wallY,H*.40),c('#605e55'),1.1*zoom);
  line(at(X+W*.56,wallY,H*.40),at(X+W*.65,wallY,H*.25),c('#605e55'),1.1*zoom);
 }
 if(a.closed&&visible(0,1)){
  for(let u=X+.13;u<wallX-.12;u+=pitch)line(at(u,wallY,4),at(u+.10,wallY,10),'#82765f',2.4*zoom);
 }
}
const hudLevels=Array.from({length:7},(_,i)=>{const el=document.createElement('span');el.textContent=i===3?'0':i>3?'+'+(i-3):String(i-3);$('road-hud-levels').append(el);return el;});
function updateRoadHUD(p=null){
 const hud=$('road-build-hud'),visible=isRoadTool(tool)||tool==='footpath';hud.hidden=!visible;if(!visible)return;
 $('road-hud-tool').textContent=labels[tool];$('road-hud-level').textContent=roadParallel?'Parallel pair':roadBridge?'Bridge +'+roadLevel:roadLevel===0?'Ground':roadLevel>0?'+'+roadLevel+' · Elevated':roadLevel+' · Tunnel';
 hudLevels.forEach((el,i)=>el.dataset.active=String(i-3===roadLevel));
 $('road-hud-hint').textContent=freeCurveEnabled()?(brush?.curveStage===1?'2/3 · Click control point':brush?.curveStage===2?'3/3 · Click destination · Esc to cancel':'1/3 · Click start'):roadParallel?'Drag first road · second road follows at selected spacing':roadChainEnabled()?'Click start, then click each endpoint · Esc or right-click to stop':'PgUp / PgDn · Drag to build';
 const panel=$('road-hud-plan');panel.hidden=!p;hud.dataset.invalid=String(!!p?.error);if(!p)return;
 const metrics=$('road-hud-metrics');metrics.textContent='';
 if(brush&&isRoadTool(brush.kind)&&!p.closed&&p.cells.length>1){const a=roadAnchorPoint(brush.from),b=roadAnchorPoint(brush.to),dx=b.x-a.x,dy=b.y-a.y;metrics.textContent='Direct '+Math.hypot(dx,dy).toFixed(2)+' parcels · '+((Math.atan2(dy,dx)*180/Math.PI+360)%360).toFixed(1)+'°'+(brush.to.snap==='node'?' · Node snap':'');}
 $('road-hud-length').textContent=p.cells.length+' parcels'+(p.parallel?' · two roads':p.closed?(p.roundabout?' · roundabout':' · block'):'');$('road-hud-cost').textContent='$'+p.cost.toLocaleString('en-US');
 const profile=p.profile||[],graph=$('road-hud-profile');graph.hidden=profile.length<2;
 let detail=p.conversion?conversionNotice(p):p.error||'Ready to build';
 if(!p.error&&profile.length){
  const first=profile[0],last=profile.at(-1),rise=last.deck-first.deck,skips=profile.filter(v=>v.skip).length;
  detail=(p.bridge?'Bridge peak +'+(Math.max(...profile.map(v=>v.deck))-first.deck):rise>0?'Climb +'+rise:rise<0?'Descent '+rise:'Level deck')+' height units'+(skips?' · '+skips+' separated crossing(s)':'');
 }
 if(!p.error&&p.parallel)detail='Two roads · '+p.spacing+' parcel centerline spacing';
 if(!p.conversion&&!p.error&&p.ramps)detail+=' · '+p.ramps+' highway access';
 $('road-hud-detail').textContent=detail;
 if(!graph.hidden){
  const ground=profile.map(v=>state.tiles[v.k].elevation||0),deck=profile.map(v=>v.deck),lo=Math.min(...ground,...deck)-1,hi=Math.max(...ground,...deck)+1;
  const path=values=>values.map((v,i)=>(i?'L':'M')+(5+i*210/(values.length-1)).toFixed(1)+' '+(51-(v-lo)/(hi-lo)*46).toFixed(1)).join(' ');
  $('road-hud-ground').setAttribute('d',path(ground));$('road-hud-deck').setAttribute('d',path(deck));
 }
}
function renderSpatial(){
 const study=spatialStudy(),center=N/2,at=(x,y,z=0)=>project(center+x,center+y,z),depth=p=>cameraDepth(center+p[0],center+p[1],N,rotation);
 pickCell=null;pickFaces=[];groundFaces=[];deckFaces=[];
 // A true sampled terrain mesh with constant dimensions and fixed pixel resolution.
 const faces=study.faces.slice().sort((p,q)=>p.reduce((s,v)=>s+depth(v),0)-q.reduce((s,v)=>s+depth(v),0));
 for(const face of faces){const [p,q,r]=face,ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz)||1;const shade=Math.round((-.4*nx-.3*ny+.85*nz)/len*16);polygon(face.map(v=>at(...v)),tintTerrain('#a3b991',shade),labSettings.grid?'#75896c55':null);}
 if(labSettings.occupancy){
  const {flags,occupied}=study.occupancy,{side,step,size}=study;
  for(const k of occupied.slice().sort((a,b)=>depth([a%side,Math.floor(a/side)])-depth([b%side,Math.floor(b/side)]))){
   const x=-size/2+(k%side)*step,y=-size/2+Math.floor(k/side)*step,flag=flags[k];
   polygon([at(x,y,.7),at(x+step,y,.7),at(x+step,y+step,.7),at(x,y+step,.7)],flag===3?'#d65b52':flag===1?'#56788d':'#d4a85f',labSettings.grid?'#ffffff88':null);
  }
  return;
 }
 if(labShow('roads'))for(const points of study.roads){
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
  // Draw fixed-width world-space ribbons, not screen-space lines.
  for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
   for(const [half,color,z] of [[SPATIAL_ROAD_HALF_WIDTH,'#c6c8bc',.2],[.27,'#505b60',.3]])polygon([at(p[0]+nx*half,p[1]+ny*half,z),at(q[0]+nx*half,q[1]+ny*half,z),at(q[0]-nx*half,q[1]-ny*half,z),at(p[0]-nx*half,p[1]-ny*half,z)],color);
   if(labFull('roadDetail'))for(let d=.15;d<len;d+=.36){const e=Math.min(len,d+.16);line(at(p[0]+dx*d/len,p[1]+dy*d/len,.45),at(p[0]+dx*e/len,p[1]+dy*e/len,.45),'#e4e4d8',Math.max(.7,zoom));}
  }
  ctx.restore();
 }
 if(labShow('buildings'))for(const v of study.buildings.slice().sort((p,q)=>depth([p.x+p.w/2,p.y+p.d/2])-depth([q.x+q.w/2,q.y+q.d/2]))){
  const x=center+v.x,y=center+v.y;block(x,y,v.w,v.d,v.height,v.color);
  if(labFull('buildingDetail'))for(const [dx,dy] of cameraFrontSides(rotation))for(let z=7;z<v.height-2;z+=8){if(dx)for(let p=.16;p<v.d-.1;p+=.32){const xx=x+(dx>0?v.w:0);line(project(xx,y+p,z),project(xx,y+p+.12,z),'#657c80',2.5*zoom);}else for(let p=.16;p<v.w-.1;p+=.32){const yy=y+(dy>0?v.d:0);line(project(x+p,yy,z),project(x+p+.12,yy,z),'#657c80',2.5*zoom);}}
 }
}
function render(){
 const roadControls=isRoadTool(tool)||tool==='footpath';
 for(const key of ['road-layout-label','road-snap-label','road-level-label'])$(key).hidden=!roadControls;
 $('district-controls').hidden=tool!=='district';
 $('road-convert-label').hidden=!isRoadTool(tool);
 $('road-chain').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||closedRoadMode()||freeCurveMode()||roadLevel!==0;
 const noFreeCurve=!isRoadTool(tool)||roadConvert||roadBridge||roadParallel||roadLevel!==0;
 document.querySelector('[data-road-shape="freecurve"]').disabled=noFreeCurve;$('road-mode').querySelector('option[value=freecurve]').disabled=noFreeCurve;
 $('road-parallel-options').hidden=!isRoadTool(tool)||!roadParallel;
 $('road-snap-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-level-label').hidden=!roadControls||roadParallel||freeCurveMode();
 $('road-layout-label').hidden=!roadControls||roadParallel;
 $('road-shapes').hidden=roadParallel;
 for(const b of document.querySelectorAll('[data-road-shape="rectangle"],[data-road-shape="roundabout"]'))b.disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(b.dataset.roadShape==='roundabout'&&tool==='highway');
 for(const value of ['rectangle','roundabout'])$('road-mode').querySelector('option[value='+value+']').disabled=!isRoadTool(tool)||roadConvert||roadBridge||roadLevel!==0||(value==='roundabout'&&tool==='highway');
 $('zoning-controls').hidden=!zones[tool];$('terrain-controls').hidden=tool!=='flatten';$('removal-controls').hidden=tool!=='bulldoze';$('terrain-radius').disabled=terrainMode==='level'||wallMode();$('terrain-strength').disabled=terrainMode==='level'||terrainMode==='excavateWater'||wallMode();
 updateRoadHUD();
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#d8e2d2';ctx.fillRect(0,0,w,h);
 if(spatialActive()){renderSpatial();return;}
 pickFaces=[];groundFaces=[];deckFaces=[];const roads=roadCache,cityStats=cityStatsCache;frameCars=labShow('traffic')&&labShow('roads')?trafficFrame(trafficPool,state.minute,N):[];const walkersByCell=new Map();for(const p of labShow('traffic')&&labShow('roads')?pedestrianFrame(trafficPool,state.minute):[]){const list=walkersByCell.get(p.cell)||[];list.push(p);walkersByCell.set(p.cell,list);}const carsByCell=new Map();for(const car of frameCars){if(car.nativeConnector)continue;if(!carsByCell.has(car.cell))carsByCell.set(car.cell,[]);carsByCell.get(car.cell).push(car);}
 // Clip traversal to a padded isometric viewport. Include tall buildings
 // and the frontmost parcel of merged lots even if the ground is offscreen.
 visualRings=detectRoundabouts(state,N);visualAccess=new Map();
 const raised=[],visible=[],surfaceRoads=[];const o=origin(),padX=120*zoom,padY=240*zoom;
 const minSum=Math.max(0,Math.floor((-o.y-padY)/(12*zoom))),maxSum=Math.min(2*N-2,Math.ceil((h-o.y+padY)/(12*zoom)));
 const minDiff=(-o.x-padX)/(24*zoom),maxDiff=(w-o.x+padX)/(24*zoom);
 for(let sum=minSum;sum<=maxSum;sum++)for(let x=Math.max(0,sum-N+1,Math.floor((sum+minDiff)/2));x<=Math.min(N-1,sum,Math.ceil((sum+maxDiff)/2));x++){
  const viewY=sum-x,world=cameraCell(x,viewY,N,-rotation);{const x=world.x,y=world.y;const k=id(x,y),t=state.tiles[k],z=heightAt(x,y);pickCell={x,y};visible.push({x,y,k,t,z});
  const level=t.elevation||0,variation=Math.floor(sceneryRandom(k,1)*9)-4;
  if(!activeWorldSurface())for(const [i,[dx,dy]] of cameraFrontSides(rotation).entries()){const other=heightAt(x+dx,y+dy);if(z<=other)continue;const [p,q]=sidePoints(x,y,dx,dy,z),[r,s]=sidePoints(x,y,dx,dy,other);polygon([p,q,s,r],tintTerrain(i?'#919c80':'#798773',variation));if(z-other>=18){const [u,v]=sidePoints(x,y,dx,dy,z-8);line(u,v,i?'#b2ac9280':'#a6a28c80',1.2*zoom);}}
  const base=t.terrain==='water'?'#84acb5':t.terrain==='sand'?'#d6c6a0':t.terrain==='forest'?(level>=8?'#899a75':'#98b182'):terrainColors[Math.min(12,level)];
  const land=tintTerrain(base,variation),heat=(overlay==='air'||overlay==='soil'||overlay.startsWith('resource'))?overlayCells.get(k)?.level.color:null;
  landscapeTile(x,y,k,t,z,land,heat);
  // Stone revetments follow parcel boundaries without taking building space.
  for(const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1]]){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;
   const edge=retainingEdge(state,k,id(nx,ny));if(!edge?.built)continue;
   const other=heightAt(nx,ny);
   if(z<other||z===other&&t.terrain==='water')continue;
   const base=Math.min(z,other),top=z+1.4,[a,b]=sidePoints(x,y,dx,dy,top),[c,d]=sidePoints(x,y,dx,dy,base-(edge.shore?2:0));
   if(z>other&&cameraFrontSides(rotation).some(v=>v[0]===dx&&v[1]===dy)||edge.shore&&z===other){polygon([a,b,d,c],dx===1?'#858d8c':'#a1a5a0','#666e6c');for(let q=base+5;q<top-2;q+=6){const [u,v]=sidePoints(x,y,dx,dy,q);line(u,v,'#6f767777',.65*zoom);}}
   line(a,b,'#717b77',4*zoom);line(a,b,'#c8cbc0',2.1*zoom);
  }
  if(tool==='district'){const d=districtAt(state,k);if(d){tile(x,y,d.color+'66');for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||state.tiles[id(nx,ny)].district!==d.id){const [a,b]=sidePoints(x,y,dx,dy,z+1,.025);line(a,b,d.color,2.5*zoom);}}}}
  if(labShow('roads')&&t.kind==='road'&&!buriedRoad(t)){const item={x,y,k,road:roadTypes[roadClass(t)]};if(raisedRoad(t))raised.push(item);else surfaceRoads.push(item);}
 }}
 // Terrain first, then all ground road material layers, then buildings.
 // This prevents a neighboring ground tile or curb from painting over asphalt.
 for(const pass of ['base','asphalt','markings']){if(labShow('roads'))drawNativeConnections(pass);for(const {x,y,k,road} of surfaceRoads){pickCell={x,y};drawRoad(x,y,k,road,overlayCells.get(k)?.level.color,pass);}}
 for(const {x,y,k,t,z} of visible){pickCell={x,y};const level=t.elevation||0;
  const root=urbanRoot(state,k),bounds=root!==null?urbanBounds(state,root):null;
  if(!labShow('buildings')&&(root!==null||t.kind&&t.kind!=='road'&&t.kind!=='footpath'))continue;
  if(!labShow('roads')&&t.kind==='footpath')continue;
  if(bounds&&bounds.lots.length>1){
   const b=catalog[state.tiles[root].kind];tile(x,y,b.density===1&&b.quality===3&&b.urban==='residential'?'#9db78d':zoneColors[b.urban]||'#a6b59e');
   const last=rotation===0?bounds.lots[bounds.lots.length-1]:bounds.lots.reduce((a,b)=>cameraDepth(a%N,Math.floor(a/N),N,rotation)>cameraDepth(b%N,Math.floor(b/N),N,rotation)?a:b);
   if(k===last){
    pickCell={x:root%N,y:Math.floor(root/N)};drawUrbanFootprint(bounds,b,root);
    if(closedBuilding(state,root)){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2,urbanMarkerHeight(root));ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
    const marker=overlayCells.get(root);if(marker){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2, urbanMarkerHeight(root));ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.stroke();}
   }
   continue;
  }
  if(t.kind==='road'){

   for(const car of (carsByCell.get(k)||[]).sort((a,b)=>cameraDepth(a.x,a.y,N,rotation)-cameraDepth(b.x,b.y,N,rotation)))if(!raisedRoad(state.tiles[car.from])&&!raisedRoad(state.tiles[car.to]))drawCar(car);
   for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind==='footpath'){
   const center=project(x+.5,y+.5,z+1),links=walkingNeighbors(state,k);ctx.save();ctx.lineCap='round';
   if(!links.length){ctx.fillStyle='#d9c9a7';ctx.beginPath();ctx.arc(center[0],center[1],3*zoom,0,Math.PI*2);ctx.fill();}
   for(const j of links){const b=roadPoint(state,j,N),end=project((x+.5+b.x)/2,(y+.5+b.y)/2,(z+heightAt(j%N,Math.floor(j/N)))/2+1);line(center,end,'#9b947e',8*zoom);line(center,end,'#d9c9a7',6*zoom);if(state.tiles[j].kind==='road')line(end,project(b.x,b.y,heightAt(j%N,Math.floor(j/N))+1),'#d9c9a7',3*zoom);}
   ctx.restore();for(const p of walkersByCell.get(k)||[])drawPedestrian(p);
  }else if(t.kind){
   const v=t.kind;if(facilityView.cells.has(k))drawFacilityPad(x,y,k);else tile(x,y,t.zone?zoneColors[t.zone]:'#a6b59e');
   if(v==='park'){drawPark(x,y,k);}
   else if(catalog[v]?.parent==='park'){drawParkModule(x,y,k,v);}
   else if(catalog[v]?.urban){
    drawUrbanFootprint(bounds,catalog[v],k);
   }else if(['firestation','firebay','clinic','ward','police','patrol'].includes(v)){
    const main=['firestation','clinic','police'].includes(v),height=main?19:13;
    block(x+.10,y+.12,.8,.76,height,colors[v]);
    if(v==='clinic'||v==='ward'){
     line(localProject(x+.30,y+.5,height+1),localProject(x+.70,y+.5,height+1),'#b45f57',2.8*zoom);
     line(localProject(x+.5,y+.30,height+1),localProject(x+.5,y+.70,height+1),'#b45f57',2.8*zoom);
    }else{
     const accent=v==='firestation'||v==='firebay'?'#a95248':'#527c9a';
     block(x+.19,y+.25,.22,.32,height+4,accent);
     line(localProject(x+.47,y+.22,height+1),localProject(x+.47,y+.77,height+1),'#e4e5dc',1.6*zoom);
    }
   }else if(['depot','bulkstorage','grainstorage','oilstorage','timberstorage','goodsdepot'].includes(v)){
    if(v==='grainstorage'||v==='oilstorage'){
     for(const dx of [.16,.55]){block(x+dx,y+.25,.28,.47,v==='grainstorage'?26:15,colors[v]);block(x+dx+.025,y+.29,.23,.39,v==='grainstorage'?28:17,'#d6d5c6');}
    }else if(v==='bulkstorage'||v==='timberstorage'){
     block(x+.10,y+.12,.80,.76,3,'#b5b5a6');
     for(let i=0;i<3;i++)block(x+.15,y+.19+i*.22,.68,.13,v==='timberstorage'?7:10,v==='timberstorage'?'#947354':['#aba59a','#626f69','#af8973'][i]);
    }else{
     block(x+.10,y+.14,.80,.70,v==='depot'?18:23,colors[v]);for(let i=0;i<3;i++)block(x+.18+i*.23,y+.64,.17,.20,7,'#d3d4c6');
    }
   }else if(['toolworks','toolline','machineworks','machineline','furnitureworks','furnitureline','precastworks','precastline'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.10,y+.12,.78,.73,group==='machinery'?25:19,colors[v]);
    if(group==='machinery'||group==='tools'){
     block(x+.18,y+.22,.28,.28,group==='machinery'?29:22,'#a3a9a7');
     for(let i=0;i<3;i++)block(x+.21+i*.22,y+.68,.15,.12,7,'#73847f');
    }else if(group==='furniture'){
     for(let i=0;i<3;i++)block(x+.18,y+.65+i*.065,.58,.045,6,'#947455');
     block(x+.52,y+.18,.22,.24,22,'#d2c4aa');
    }else{
     for(let i=0;i<3;i++)block(x+.16+i*.23,y+.62,.17,.24,8,'#d0cdc1');
     block(x+.60,y+.17,.17,.20,25,'#a5aa9c');
    }
   }else if(['steelmill','blastfurnace','refinery','distillation','sawmill','sawline','foodplant','packline','cementplant','cementkiln'].includes(v)){
    const group=catalog[v].recipe;
    block(x+.12,y+.12,.76,.72,group==='steel'?24:group==='fuel'?17:19,colors[v]);
    if(group==='steel'||group==='cement'){
     block(x+.62,y+.20,.16,.19,34,'#8d9089');
     block(x+.22,y+.28,.26,.28,group==='steel'?28:23,'#a4a89b');
     block(x+.22,y+.62,.42,.15,8,'#858b82');
    }else if(group==='fuel'){
     for(const dx of [.18,.53]){block(x+dx,y+.20,.25,.38,30,'#a6b2ad');block(x+dx+.025,y+.23,.20,.32,32,'#c1c8bc');}
     line(localProject(x+.30,y+.40,34),localProject(x+.66,y+.40,34),'#778d86',2.3*zoom);
    }else if(group==='lumber'){
     for(let i=0;i<3;i++)block(x+.16,y+.68+i*.055,.60,.04,7,'#977453');
    }else{
     block(x+.25,y+.20,.22,.26,22,'#e2dfc8');block(x+.60,y+.50,.18,.24,12,'#9eaaa0');
    }
   }else if(v==='farm'||v==='cropfield'){
    for(let i=0;i<5;i++){const y0=y+.12+i*.15;block(x+.10,y0,.80,.075,2,i%2?'#829956':'#a6b76d');}
    if(v==='farm'){block(x+.12,y+.12,.36,.35,15,'#b89872');block(x+.62,y+.13,.20,.22,17,'#bfc1ab');}
   }else if(v==='forestry'||v==='loggingplot'){
    if(v==='forestry'){block(x+.12,y+.13,.38,.34,14,'#ae9979');block(x+.54,y+.13,.32,.20,5,'#92765e');}
    for(const [dx,dy,h] of [[.26,.65,14],[.69,.66,19]]){block(x+dx-.035,y+dy-.035,.07,.07,6,'#897e65');const a=localProject(x+dx,y+dy,h),b=localProject(x+dx+.17,y+dy+.14,4),c=localProject(x+dx-.17,y+dy+.14,4),d=localProject(x+dx-.17,y+dy-.14,4);polygon([a,b,c],'#577e5f');polygon([a,c,d],'#75966d');}
   }else if(['mine','crusher','coalmine','coalshaft','ironmine','ironshaft','oilwell','oilpump'].includes(v)){
    block(x+.12,y+.14,.76,.72,7,colors[v]);
    if(v==='oilwell'||v==='oilpump'){
     block(x+.18,y+.22,.26,.30,20,colors[v]);block(x+.60,y+.57,.23,.26,13,'#84918a');
     line(localProject(x+.3,y+.36,22),localProject(x+.75,y+.35,17),'#5f6c64',3*zoom);
     line(localProject(x+.75,y+.35,17),localProject(x+.75,y+.35,7),'#5f6c64',1.5*zoom);
    }else{
     block(x+.16,y+.18,.32,.40,18,colors[v]);
     block(x+.60,y+.23,.20,.26,v==='mine'||v==='crusher'?13:28,'#858c81');
     block(x+.52,y+.63,.28,.18,10,v==='coalmine'||v==='coalshaft'?'#48534f':v==='ironmine'||v==='ironshaft'?'#ab8065':'#c5beae');
    }
   }else if(v==='solar'){
    block(x+.09,y+.12,.82,.76,3,'#b8bba6');
    for(const dx of [.15,.55]){
     const a=localProject(x+dx,y+.18,9),b=localProject(x+dx+.30,y+.18,9),c=localProject(x+dx+.30,y+.78,4),d=localProject(x+dx,y+.78,4);
     polygon([a,b,c,d],colors[v],'#c4d3d9');
     line(localProject(x+dx,y+.48,6.5),localProject(x+dx+.30,y+.48,6.5),'#9fb8c6',.8*zoom);
     line(localProject(x+dx+.15,y+.18,9),localProject(x+dx+.15,y+.78,4),'#9fb8c6',.8*zoom);
    }
   }else if(v==='pump'){
    block(x+.09,y+.12,.82,.76,4,'#b4c4bb');
    block(x+.17,y+.23,.39,.52,15,colors[v]);
    block(x+.63,y+.25,.16,.48,9,'#6c99ac');
    line(localProject(x+.48,y+.38,13),localProject(x+.72,y+.38,13),'#6c99ac',3*zoom);
   }else if(v==='reservoir'){
    block(x+.07,y+.09,.86,.82,6,'#c1c9b7');
    block(x+.15,y+.17,.70,.66,9,colors[v]);
    polygon([localProject(x+.21,y+.23,9.5),localProject(x+.79,y+.23,9.5),localProject(x+.79,y+.77,9.5),localProject(x+.21,y+.77,9.5)],'#72aabb','#bfd7da');
    for(const dy of [.38,.59])line(localProject(x+.28,y+dy,10),localProject(x+.72,y+dy,10),'#a5ced4',.8*zoom);
   }else if(v==='treatment'){
    block(x+.08,y+.1,.84,.80,4,'#a9bdb3');
    for(const dx of [.17,.55]){
     block(x+dx,y+.18,.27,.54,10,colors[v]);
     polygon([localProject(x+dx+.04,y+.23,10.5),localProject(x+dx+.23,y+.23,10.5),localProject(x+dx+.23,y+.67,10.5),localProject(x+dx+.04,y+.67,10.5)],'#709ba6','#e0e4da');
    }
   }else if(v==='rawyard'){
    block(x+.08,y+.12,.84,.76,3,'#b9b6a1');
    for(const [dx,dy] of [[.17,.23],[.48,.22],[.31,.55]])block(x+dx,y+dy,.23,.22,7,colors[v]);
   }else if(v==='processor'||v==='assembly'||v==='warehouse'){
    block(x+.09,y+.12,.82,.76,v==='assembly'?23:18,colors[v]);
    if(v==='processor'){block(x+.58,y+.24,.14,.20,30,'#888f95');block(x+.22,y+.28,.22,.30,24,'#8e9b9b');}
    if(v==='assembly')for(const dx of [.23,.47,.71])line(localProject(x+dx,y+.16,24),localProject(x+dx,y+.83,24),'#d9c8bb',1.2*zoom);
    if(v==='warehouse')for(const dx of [.25,.55])line(localProject(x+dx,y+.18,19),localProject(x+dx,y+.82,19),'#e3e3d6',1.2*zoom);
   }else if(v==='loadingdock'){
    block(x+.08,y+.12,.84,.76,4,'#bfc8bb');
    block(x+.12,y+.18,.32,.64,13,colors[v]);
    for(const dy of [.23,.53]){block(x+.52,y+dy,.27,.21,6,'#d0b78c');}
   }else if(v==='turbine'){
    block(x+.10,y+.13,.8,.74,16,colors[v]);
    block(x+.24,y+.28,.25,.36,23,'#9aa9a6');
    block(x+.58,y+.24,.18,.18,29,'#b1aaa1');
   }else{
    block(x+.10,y+.12,.8,.76,v==='water'?30:v==='factory'?24:16,colors[v]);if(['factory','power','incinerator'].includes(v))block(x+.60,y+.23,.16,.16,35,'#b1aaa1');
   }
   if(closedBuilding(state,k)){const [px,py]=localProject(x+.5,y+.5,catalog[v]?.urban?urbanMarkerHeight(k):42);ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
   if(overlay!=='none'&&overlay!=='traffic'&&overlayCells.has(k)){
    const marker=overlayCells.get(k),[px,py]=localProject(x+.5,y+.5,urbanMarkerHeight(k));
    ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.lineWidth=1.5*zoom;ctx.stroke();
   }else if(!labStaticAssets()&&(!active(state,k,roads)||(t.zone&&(cityStats.utilities.cells.get(k)?.service??0)<1)||(cityStats.wasteReport.cells.get(k)?.stock||0)>=6)){const [px,py]=localProject(x+.5,y+.5,35);ctx.fillStyle='#b76c48';ctx.beginPath();ctx.arc(px,py,3.5*zoom,0,Math.PI*2);ctx.fill();}
  }else if(t.zone){
   tile(x,y,overlayCells.get(k)?.level.color||zoneColors[t.zone]||'#a6b59e','#f4f5df');
   if(zoneStatus(state,k,cityStats,roads)?.code==='road'){const [px,py]=localProject(x+.5,y+.5,1);ctx.fillStyle='#a25739';ctx.fillRect(px-2*zoom,py-2*zoom,4*zoom,4*zoom);}
  }else if(t.terrain==='forest'&&labShow('vegetation')){
   const count=zoom<.7?1:2+(sceneryRandom(k,11)>.78?1:0);
   for(let i=0;i<count;i++){
    const u=[.25,.70,.43][i]+(sceneryRandom(k,12+i)-.5)*.13,v=[.22,.65,.44][i]+(sceneryRandom(k,16+i)-.5)*.13;
    scenicTree(x+u,y+v,k,20+i,14+sceneryRandom(k,24+i)*12,level>=5||sceneryRandom(k,28+i)>.52);
   }
  }
 }
 pickCell=null;
 for(const {x,y,k,road} of raised){
  drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
  const pt=roadPoint(state,k,N),c=project(pt.x,pt.y,roadDeck(state.tiles[k])*9+1),radius=(roadVisualWidth[roadClass(state.tiles[k])]/2+2)*zoom;
  const hit={cell:{x,y},points:[[c[0]-radius,c[1]-radius],[c[0]+radius,c[1]-radius],[c[0]+radius,c[1]+radius],[c[0]-radius,c[1]+radius]]};
  deckFaces.push(hit);pickFaces.push(hit);
 }
 for(const car of frameCars)if(car.nativeConnector||raisedRoad(state.tiles[car.from])||raisedRoad(state.tiles[car.to]))drawCar(car);
 if(focusedLab()&&labSettings.occupancy){ctx.save();ctx.globalAlpha=.45;for(const {x,y,k} of visible){const mask=roadMicroMask(state,k);if(!mask)continue;for(let i=0;i<16;i++)if(mask&(1<<i)){const u=x+(i%4)/4,v=y+Math.floor(i/4)/4,z=heightAt(x,y)+2;polygon([project(u,v,z),project(u+.25,v,z),project(u+.25,v+.25,z),project(u,v+.25,z)],'#5789bd','#f1f4f0');}}ctx.restore();}
 drawNativeParcels();drawNativeBuildings();if(labShow('roads')){drawNativeBridgePiers();for(const pass of ['base','asphalt','markings'])drawNativeConnections(pass,true);}if(labShow('roads'))drawNativeControls();drawNativeTunnelOverlay();drawLaneDiagnostic();drawGraphDiagnostic();drawNativePreview();drawNativeBuildingPreview();drawNativeParcelPreview();drawWorldBrush();
 // Below-ground view is a surface projection: avoids drawing tunnels over
 // unrelated lower screen parcels, and keeps the normal terrain picker.
 if(roadLevel<0&&labShow('roads')){ctx.save();ctx.setLineDash([5*zoom,4*zoom]);
  const seen=new Set();for(let k=0;k<state.tiles.length;k++){const t=state.tiles[k];if(!buriedRoad(t))continue;
   const a=roadPoint(state,k,N),p=project(a.x,a.y,(t.elevation||0)*9+3);
   for(const j of roadNeighbors(state,k,N)){const key=Math.min(k,j)+":"+Math.max(k,j);if(seen.has(key))continue;seen.add(key);
    const b=roadPoint(state,j,N),q=project(b.x,b.y,(state.tiles[j].elevation||0)*9+3);line(p,q,"#7060aa",Math.max(2,5*zoom));}
  }ctx.restore();
 }
 drawFacilitySelection();
 if(moduleBuild){const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);for(const k of option?.cells||[])tile(k%N,Math.floor(k/N),'#8bcaa477','#3a855b');}
 if(brush){
  const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);
  if(isRoadTool(brush.kind))updateRoadHUD(p);
  if(brush.curveStage===2){const a=roadAnchorPoint(brush.from),c=brush.options.curveControl,b=roadAnchorPoint(brush.to);const point=q=>project(q.x,q.y,heightAt(Math.floor(q.x),Math.floor(q.y))+4);ctx.save();ctx.setLineDash([4,4]);line(point(a),point(c),'#eacb80',1.4);line(point(c),point(b),'#eacb80',1.4);ctx.restore();const [sx,sy]=point(c);ctx.fillStyle='#eacb80';ctx.fillRect(sx-4,sy-4,8,8);}
  if(p.elevated){
   const pts=p.profile.map(c=>project(c.x+(c.anchor?(c.anchor[0]+.5)/4:.5),c.y+(c.anchor?(c.anchor[1]+.5)/4:.5),(p.tunnel?heightAt(c.x,c.y):c.deck*9)+3));
   for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],p.error?'#d35e54':p.tunnel?'#8f77db':'#fff',Math.max(3,6*zoom));
   // Mark endpoints and each change of slope; show the actual deck level.
   for(let i=0;i<pts.length;i++){
    const v=p.profile[i],before=p.profile[i-1],after=p.profile[i+1];
    if(i&&after&&v.deck-before.deck===after.deck-v.deck&&!v.skip)continue;
    const [px,py]=pts[i];ctx.save();ctx.font=Math.max(10,11*zoom)+'px system-ui';ctx.textAlign='center';
    const relative=v.deck-(state.tiles[v.k].elevation||0),label=(relative>0?'+':'')+relative;
    const width=ctx.measureText(label).width+10;ctx.fillStyle=p.error?'#91463e':'#26382f';ctx.fillRect(px-width/2,py-19*zoom,width,14*zoom);ctx.fillStyle='#fff';ctx.fillText(label,px,py-8*zoom);ctx.restore();
   }
   if(p.error)for(const c of p.cells)tile(c.x,c.y,'#d35e5433','#b5483c');
  }else{
  if((isRoadTool(brush.kind)||brush.kind==='footpath')&&p.cells.length>1&&!p.fine){
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const path of p.paths||[p.cells]){path.forEach((c,i)=>{const pt=project(c.x+.5,c.y+.5,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...pt);else ctx.moveTo(...pt);});if(p.closed)ctx.closePath();}ctx.strokeStyle=p.error?'#b5483c':'#ffffff';ctx.lineWidth=3*zoom;ctx.stroke();ctx.restore();
  }
  if(p.geometry?.length){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();for(const e of p.geometry){for(let i=0;i<=12;i++){const v=cubicRoadPoint(e.points,i/12),q=project(v.x,v.y,v.z*27+4);if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);}}ctx.strokeStyle=p.error?'#b5483c':'#fff2bd';ctx.lineWidth=2.5*zoom;ctx.stroke();ctx.restore();}
  for(const c of p.crossings||[]){const q=project(c.point.x,c.point.y,c.point.z*27+5);ctx.save();ctx.beginPath();ctx.arc(q[0],q[1],6*zoom,0,Math.PI*2);ctx.fillStyle=c.type==='separated'?'#59a9c7':'#c64e42';ctx.fill();ctx.strokeStyle='#fff2d7';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();}
  for(const c of p.skipped||[])tile(c.x,c.y,'#72807825','#86928260');
  if(p.wallEdit)for(const e of p.edges){const x=e.a%N,y=Math.floor(e.a/N),dx=e.b%N-x,dy=Math.floor(e.b/N)-y,z=Math.max(heightAt(x,y),heightAt(e.b%N,Math.floor(e.b/N)))+3;const [a,b]=sidePoints(x,y,dx,dy,z);line(a,b,p.error||p.remove?'#d45f52':'#e8d49a',4*zoom);}
  for(const c of p.cells){
   if(p.wallEdit||p.fine&&!p.error)continue;
   const color=p.error?'#d35e5477':brush.kind==='district'?'#d9bb7588':brush.kind==='bulldoze'?'#d35e5477':brush.kind==='flatten'?(p.terrainMode==='excavateWater'?'#68b7d299':p.terrainMode==='reclaimLand'?'#c7b38199':'#f0d07b55'):brush.kind==='footpath'?'#d9c9a788':isRoadTool(brush.kind)?roadTypes[brush.kind].color+'a0':zoneColors[brush.kind]+'a0';
   tile(c.x,c.y,color,p.error?'#b5483c':'#fff');
   const target=p.targets?.[id(c.x,c.y)]??p.target;
   if(brush.kind==='flatten'&&!p.error&&Number.isFinite(target)&&heightAt(c.x,c.y)!==target*9){
    const z=target*9;
    polygon([project(c.x,c.y,z),project(c.x+1,c.y,z),project(c.x+1,c.y+1,z),project(c.x,c.y+1,z)],z>heightAt(c.x,c.y)?'#ffe6a24d':'#92c5da66',z>heightAt(c.x,c.y)?'#d99a37':'#629ab0');
    line(project(c.x+.5,c.y+.5,heightAt(c.x,c.y)),project(c.x+.5,c.y+.5,z),'#d99a37',1.5*zoom);
   }
  }
  if(p.fine&&!p.error){
   for(const {k,mask} of p.micro||[]){const x=k%N,y=Math.floor(k/N),z=heightAt(x,y)+2;for(let i=0;i<16;i++)if(mask&(1<<i)){
    const a=x+(i%4)/4,b=y+Math.floor(i/4)/4;polygon([project(a,b,z),project(a+.25,b,z),project(a+.25,b+.25,z),project(a,b+.25,z)],'#e5ce9077','#e5ce90');
   }}
   const anchors=new Map((p.anchors||[]).map(a=>[a.k,a.anchor]));
   ctx.save();ctx.beginPath();p.cells.forEach((c,i)=>{const k=id(c.x,c.y),a=anchors.get(k),pt=a?{x:c.x+(a[0]+.5)/4,y:c.y+(a[1]+.5)/4}:roadPoint(state,k,N),screen=project(pt.x,pt.y,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...screen);else ctx.moveTo(...screen);});ctx.strokeStyle='#fff';ctx.lineWidth=2*zoom;ctx.stroke();ctx.restore();
  }
 }
 }
 if(isRoadTool(tool)&&!roadParallel&&(roadSnap==='fine'||freeCurveMode())&&!closedRoadMode()&&hover&&inside(hover)){
  const x=hover.x,y=hover.y,z=heightAt(x,y)+3;
  for(let i=1;i<4;i++){line(project(x+i/4,y,z),project(x+i/4,y+1,z),'#f8faf399',.7);line(project(x,y+i/4,z),project(x+1,y+i/4,z),'#f8faf399',.7);}
  if(validRoadAnchor([hover.subX,hover.subY])){const p=project(x+(hover.subX+.5)/4,y+(hover.subY+.5)/4,z);ctx.beginPath();ctx.arc(...p,3.5,0,2*Math.PI);ctx.fillStyle='#fff2ad';ctx.fill();ctx.strokeStyle='#495b50';ctx.stroke();}
 }
 if(isRoadTool(tool)&&roadGuides&&(brush||hover)&&!roadConvert){
  const a=brush?.from||hover;
  if(inside(a)){
   const t=state.tiles[id(a.x,a.y)],p=t.kind==='road'?roadPoint(state,id(a.x,a.y),N):{x:a.x+(Number.isFinite(a.subX)?(a.subX+.5)/4:.5),y:a.y+(Number.isFinite(a.subY)?(a.subY+.5)/4:.5)};
   if(brush||t.kind==='road'){
    const z=heightAt(a.x,a.y)+3;
    ctx.save();ctx.setLineDash([5,5]);
    const spacing=roadGuideSpacing(guideDensity,roadHalfWidth[tool]||.27);
    for(const offset of brush?[0]:[-spacing,0,spacing]){
     const x=p.x+offset,y=p.y+offset;
     if(y>=0&&y<=N)line(project(Math.max(0,p.x-8),y,z),project(Math.min(N,p.x+8),y,z),'#ffffffb0',1);
     if(x>=0&&x<=N)line(project(x,Math.max(0,p.y-8),z),project(x,Math.min(N,p.y+8),z),'#ffffffb0',1);
    }
    ctx.restore();
    if(!brush){const [sx,sy]=project(p.x,p.y,z);ctx.save();ctx.font='11px system-ui';ctx.fillStyle='#26382f';ctx.fillRect(sx+8,sy-20,92,16);ctx.fillStyle='#fff';ctx.fillText('Guide '+spacing+' parcels',sx+12,sy-8);ctx.restore();}
   }
  }
 }
 for(const p of [selected,hover])if(p&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N){
  const k=id(p.x,p.y),lots=urbanLots(state,k);
  for(const j of lots.length?lots:[k])tile(j%N,Math.floor(j/N),p===hover?'#ffffff22':'#ffeb7833',p===hover?'#fff':'#e3a94d');
 }
 if(tool==='inspect'&&selected){const [px,py]=project(selected.x+.5,selected.y+.5,heightAt(selected.x,selected.y)+(state.tiles[id(selected.x,selected.y)].kind&&state.tiles[id(selected.x,selected.y)].kind!=='road'?42:5));ctx.beginPath();ctx.moveTo(px-5,py-8);ctx.lineTo(px+5,py-8);ctx.lineTo(px,py);ctx.closePath();ctx.fillStyle='#e3a94d';ctx.fill();}
}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);render();if(labSession)updateSpatialInfo();}
function updateMarket(){
 const balance=marketCache||marketBalance(state,cityStatsCache,operationsCache.totals);
 const c=balance.counts;const ledger=inventoryReport(state);const reserved=Object.values(ledger.reserve).reduce((n,v)=>n+v,0);const isolated=Object.values(ledger.stranded).reduce((n,v)=>n+v,0);$('inventory-summary').textContent=ledger.cells.size+' local inventories · '+reserved+' units in municipal reserve · '+isolated+' isolated units';
 $('market-summary').textContent=c.shortage+' shortages · '+c.blocked+' blocked · '+(c.full+c.surplus)+' surplus/full';
 $('market-revenue').textContent='Projected local sales $'+balance.projectedRevenue+' / day · Retail '+balance.retailUsed+'/'+balance.retailCapacity+' · Components already used today '+balance.constructionUsed;
 const trade=balance.householdTrade;
 $('household-market').textContent=trade?'Household forecast: $'+trade.spending+' · Food '+trade.products.food.sold+'/'+trade.products.food.need+' · Furniture '+trade.products.furniture.sold+'/'+trade.products.furniture.need:'Household forecast: no initialized households';
 $('household-market-limits').textContent=trade?'Unmet orders: '+['budget','access','capacity','stock'].map(key=>key+' '+(trade.products.food[key]+trade.products.furniture[key])).join(' · '):'';
 $('household-market-classes').replaceChildren(...Object.entries(trade?.classes||{}).map(([tier,row])=>{
  const tr=document.createElement('tr');
  for(const val of [tier,row.households,row.foodBought+'/'+row.foodNeed,row.furnitureBought+'/'+row.furnitureNeed,'$'+row.spending]){const td=document.createElement('td');td.textContent=val;tr.append(td);}return tr;
 }));
 const industry=industryCache||industryDiagnostics(state,cityStatsCache,operationsCache,balance);
 $('chain-rows').replaceChildren(...industry.chains.map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  const input=r.inputs.map(i=>i.perBatch+' '+i.name+(i.limited?' (short)':'')).join(' + ');
  const output=r.outputs.map(o=>o.perBatch+' '+o.name+(o.limited?' (storage)':'')).join(' + ');
  for(const value of [r.name,input,output,String(r.sites),r.batches+' / '+r.requested+' / '+r.nominal,r.status]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
 $('market-rows').replaceChildren(...Object.values(balance.rows).map(r=>{
  const tr=document.createElement('tr');tr.dataset.status=r.status;
  for(const value of [r.name,r.stock+' / '+r.capacity+(r.stranded?' ('+r.stranded+' isolated)':''),String(r.supply),String(r.demand),String(r.used),String(r.projected),r.status,r.advice]){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  return tr;
 }));
}
$('market-open').onclick=()=>{updateMarket();$('market-panel').showModal();};
$('market-close').onclick=()=>$('market-panel').close();
function updateTaxPanel(){
 const rates=taxRates(state),last=state.lastBudget,forecast=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity);
 for(const zone of Object.keys(rates)){
  $('tax-'+zone).value=rates[zone];$('tax-value-'+zone).textContent=rates[zone]+'%';
  $('tax-collected-'+zone).textContent=last?.bySector?'$'+last.bySector[zone]:'—';
 }
 $('tax-forecast').textContent='Estimated daily taxes: $'+forecast.taxes+' · Upkeep $'+forecast.upkeep;
 $('tax-last').textContent=last?.bySector?'Last day: taxes $'+last.taxes+' · Upkeep $'+last.upkeep+' · Net '+(last.net>=0?'+$':'−$')+Math.abs(last.net)+' · Private sales $'+last.privateSales:'No completed fiscal day';
}
$('tax-open').onclick=()=>{updateTaxPanel();$('tax-panel').showModal();};
$('tax-close').onclick=()=>$('tax-panel').close();
const budgetLabels={residential:'Residential',commercial:'Commercial',industrial:'Industrial',power:'Electricity',water:'Water',waste:'Waste',fire:'Fire protection',health:'Healthcare',security:'Police',parks:'Parks',logistics:'Logistics',other:'Other',roads:'Roads',zoning:'Zoning',earthworks:'Earthworks'};
function budgetTab(show){
 $('budget-view').hidden=!show;$('tax-view').hidden=show;
 $('budget-tab').setAttribute('aria-pressed',String(show));$('tax-tab').setAttribute('aria-pressed',String(!show));
 if(show)updateBudgetPanel();
}
$('tax-tab').onclick=()=>budgetTab(false);$('budget-tab').onclick=()=>budgetTab(true);
function updateBudgetPanel(){
 const b=budgetForecast(state,cityStatsCache,operationsCache,trafficPool.productivity),money=n=>'$'+Math.round(n).toLocaleString(),signed=n=>(n<0?'−':'+')+money(Math.abs(n));
 $('budget-balance').textContent=money(state.money);$('budget-operating').textContent=signed(b.net);
 $('budget-next').textContent=money(b.closing);$('budget-week').textContent=money(b.sevenDay);
 $('budget-runway').textContent=b.runway===null?'Operating surplus or balanced budget':b.runway+' full days of funds at current deficit';
 $('budget-capital').textContent=money(b.capitalTotal);
 const row=values=>{const tr=document.createElement('tr');for(const v of values){const td=document.createElement('td');td.textContent=v;tr.append(td);}return tr;};
 $('budget-revenue-rows').replaceChildren(...Object.entries(b.revenue).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.taxes)]));
 $('budget-expense-rows').replaceChildren(...Object.entries(b.expenses).map(([k,v])=>row([budgetLabels[k],money(v)])),row(['Total',money(b.upkeep)]));
 $('budget-capital-rows').replaceChildren(...Object.entries(b.capital).filter(([,v])=>v>0).map(([k,v])=>row([budgetLabels[k],money(v)])));
 const history=(state.budgetHistory||[]).slice(-14).reverse();
 $('budget-history-rows').replaceChildren(...history.map(h=>row([h.day,money(h.opening),money(h.taxes),money(h.upkeep),money(h.capitalTotal),signed(h.cashChange),money(h.closing)])));
 $('budget-history-empty').hidden=history.length>0;
}
for(const zone of ['residential','commercial','industrial'])$('tax-'+zone).oninput=e=>{if(setTaxRate(state,zone,Number(e.target.value)))refresh();};
function marketTab(chains){
 $('market-balance-view').hidden=chains;$('market-chains-view').hidden=!chains;
 $('market-tab-balance').setAttribute('aria-pressed',String(!chains));$('market-tab-chains').setAttribute('aria-pressed',String(chains));
}
$('market-tab-balance').onclick=()=>marketTab(false);
$('market-tab-chains').onclick=()=>marketTab(true);
function refresh(){updateGraphDiagnostic();if(focusedLab()){if(sandboxMode)state.money=1e12;paused=true;overlay='none';overlayCells=new Map();roadCache=new Set();facilityView={cells:new Map(),groups:new Map()};$('inspector').hidden=true;render();return;}if(state.inventoryVersion!==1)initializeInventories(state);const a=stats(state),people=citizenSummary(state);cityStatsCache=a;roadCache=reachable(state);facilityView=facilityLayout(state);trafficPool=commuterPool(state);operationsCache=operationReport(state,a,trafficPool.productivity,roadCache);marketCache=marketBalance(state,a,operationsCache.totals);industryCache=industryDiagnostics(state,a,operationsCache,marketCache);if($('market-panel').open)updateMarket();if($('tax-panel').open){updateTaxPanel();if(!$('budget-view').hidden)updateBudgetPanel();}updateClock();$('employment-summary').textContent=people.employed+' / '+people.workers+' workers employed · '+people.averageCommute+' tiles average commute';const e=citizenEconomySummary(state);$('citizen-economy-summary').textContent='Residents: '+e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';$('citizen-finance-summary').textContent='Avg. income $'+e.averageIncome+'/day · Savings $'+e.averageSavings+' · '+e.financialStress+' in financial stress';const hh=householdSummary(state);$('household-summary').textContent=hh.households+' households · Rent $'+hh.rent+' / $'+hh.rentDue+' · '+hh.burdened+' behind on rent';const labor=laborMarket(state,roadCache);$('labor-summary').textContent='Jobs filled: '+Object.entries(labor.totals).map(([role,r])=>role+' '+r.filled+'/'+r.positions).join(' · ');$('qualification-summary').textContent='Qualified workers: '+Object.entries(labor.qualifications).map(([role,n])=>role+' '+n).join(' · ');const migration=migrationReport(state,a,roadCache),ledger=state.migration||{};$('migration-summary').textContent='Migration: +'+(ledger.arrivals||0)+' / −'+(ledger.departures||0)+' residents · '+(ledger.moves||0)+' household moves';$('migration-pressure').textContent=migration.reason+' · '+migration.starterBeds+' affordable beds · '+migration.openJobs+' open jobs';$('world-seed').textContent=state.seed+' · '+N+' × '+N+' tiles';$('utility-summary').textContent='Power delivered '+a.utilities.power.supplied+'/'+a.powerNeed+' · Water delivered '+a.utilities.water.supplied+'/'+a.waterNeed+' · Waste collection '+a.wasteReport.collected+'/'+a.wasteReport.need;$('lifecycle-summary').textContent='Buildings: '+a.deteriorating+' deteriorating · '+a.abandoned+' abandoned';$('environment-summary').textContent='Environment: '+a.pollution.polluted+' severe tiles · Wellbeing '+a.happiness+'% · Land '+a.neighborhood.averageLandValue+'/100';$('safety-summary').textContent='Fire '+a.emergency.fire.covered+'/'+a.emergency.fire.need+' · Health '+a.emergency.health.covered+'/'+a.emergency.health.need+' · Police '+a.emergency.security.covered+'/'+a.emergency.security.need;$('resource-summary').textContent='Coal '+(state.coal||0)+'/'+a.rawStorage.coal+' · Iron '+(state.iron||0)+'/'+a.rawStorage.iron+' · Oil '+(state.oil||0)+'/'+a.rawStorage.oil+' · Crops '+(state.crops||0)+'/'+a.rawStorage.crops+' · Timber '+(state.timber||0)+'/'+a.rawStorage.timber;$('product-summary').textContent='Products: '+Object.entries(a.productStorage).map(([key,cap])=>key+' '+(state[key]||0)+'/'+cap).join(' · ');$('production-summary').textContent='Production last day: '+(state.lastIndustry?.recipes?Object.entries(state.lastIndustry.recipes).filter(([,r])=>r.batches>0).map(([key,r])=>key+' '+Object.values(r.produced).reduce((n,v)=>n+v,0)).join(' · ')||'No production':state.lastIndustry?state.lastIndustry.produced+' materials':'No completed day');const consumption=state.lastIndustry?.consumption;$('consumption-summary').textContent=consumption?'Local consumption: '+['food','furniture','tools','machinery','fuel'].map(key=>key+' '+consumption.products[key].sold+'/'+consumption.products[key].need).join(' · ')+' · Construction components '+consumption.construction:'Local consumption: no completed day';$('household-consumption-summary').textContent=consumption?.householdTrade?'Household purchases $'+consumption.householdTrade.spending+' · Food '+consumption.householdTrade.products.food.sold+'/'+consumption.householdTrade.products.food.need:'Household purchases: no completed day';$('budget-summary').textContent='Upkeep $'+a.upkeep+'/day'+(state.lastBudget?' · Taxes $'+state.lastBudget.taxes+' · Last day '+(state.lastBudget.net>=0?'+$':'−$')+Math.abs(state.lastBudget.net):'');const detail=demandByTier(state,a,roadCache),d=detail.totals,g=growthSummary(state,a,roadCache);for(const [zone,rows] of Object.entries(detail.segments))for(const r of rows){const bar=$('demand-'+zone+'-'+r.tier),label=$('pressure-'+zone+'-'+r.tier);bar.style.width=r.pressure+'%';label.textContent=r.pressure;bar.parentElement.setAttribute('aria-label',zone+' tier '+r.tier+' demand '+r.pressure+' of 100');bar.parentElement.title='Target '+r.wanted+' · Capacity '+r.supply;}for(const [k,v] of Object.entries(d)){const bar=$('demand-'+k);bar.style.width=v+'%';bar.parentElement.setAttribute('aria-label',k+' demand '+v+'%');$('growth-'+k).textContent=g.zones[k].built+'/'+g.zones[k].total;}const notes=[];if(g.blocked.ready)notes.push(g.blocked.ready+' ready to develop');if(g.blocked.road)notes.push(g.blocked.road+' need road access');if(g.blocked.services)notes.push(g.blocked.services+' need more utilities');if(g.blocked.demand)notes.push(g.blocked.demand+' waiting for demand');if(g.blocked.population)notes.push(g.blocked.population+' waiting for residents');if(a.service<1&&a.buildings)notes.push('Utility shortage: check distance and supply capacity');if(a.pollution.polluted)notes.push(a.pollution.polluted+' heavily polluted tiles');if(a.wasteReport.backlog)notes.push(a.wasteReport.backlog+' garbage awaiting collection');if(consumption){for(const key of ['food','furniture','tools','machinery','fuel'])if(consumption.products[key].unmet>0)notes.push(key+' local demand unmet');}if(state.stone>=a.stoneStorage)notes.push('Stone storage full');for(const key of ['coal','iron','oil','crops','timber'])if(state[key]>=a.rawStorage[key])notes.push(key+' storage full');if(state.materials>=a.goodsStorage)notes.push('Goods storage full');for(const [key,cap] of Object.entries(a.productStorage))if(state[key]>=cap)notes.push(key+' storage full');$('growth-notes').textContent=(paused?'Simulation paused. ':'')+(notes.join(' · ')||'Paint zones along connected roads.');$('metrics').replaceChildren(...[['Funds','$'+Math.round(state.money).toLocaleString()],['People',state.pop],['Jobs',a.jobs],['Power',a.power+'/'+a.powerNeed],['Water',a.water+'/'+a.waterNeed],['Waste',a.wasteReport.backlog+' stored'],['Stone',state.stone+'/'+a.stoneStorage],['Goods',state.materials+'/'+a.goodsStorage],['Day',state.day]].map(([k,v])=>{const el=document.createElement('div');el.className='metric';const small=document.createElement('small'),b=document.createElement('b');small.textContent=k;b.textContent=v;el.append(small,b);return el;}));updateInspector(a);render();}
function updateClock(){
 const minute=state.minute??360,r=routineSummary(trafficPool,minute),traffic=trafficStatus(trafficPool,minute);trafficCache=traffic;updateOverlay();
 $('city-clock').textContent=clockLabel(minute);
 $('traffic-summary').textContent=r.roadTrips+' driving · '+r.walking+' walking · '+r.working+' working · '+r.shopping+' shopping';$('congestion-summary').textContent=traffic.congested+' congested tiles · '+Math.round(traffic.averageDelay)+' min avg. work delay · '+Math.round(traffic.productivity*100)+'% expected work efficiency';
}
function updateOverlay(){
 overlayCells=sampleOverlay(overlay,{state,traffic:trafficCache,pool:trafficPool,minute:state.minute??360,mode:overlayMode,utilities:cityStatsCache.utilities,waste:cityStatsCache.wasteReport,pollution:cityStatsCache.pollution,emergency:cityStatsCache.emergency,neighborhood:cityStatsCache.neighborhood,industry:industryCache,catalog,demandForLot:(zone,type)=>utilityDemand(zones[zone]?.building,type)});
 const legend=$('overlay-legend'),layer=overlayRegistry[overlay];legend.hidden=!layer;
 if(!layer)return;
 $('overlay-title').textContent=layer.name.toUpperCase();
 if(overlay==='traffic'){
  $('overlay-caption').textContent=overlayMode==='forecast'?'Expected vehicles per 15-minute interval':'Vehicles currently on each road tile';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.ratio>1).length+' / '+overlayCells.size+' roads above capacity';
 }else if(overlay==='residentWealth'){
  $('overlay-caption').textContent='Dominant resident income class, based on recent income and savings. Mixed ties are shown separately. Empty buildings are omitted.';
  const e=citizenEconomySummary(state);$('overlay-count').textContent=e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';
 }else if(overlay==='buildingCondition'){
  $('overlay-caption').textContent='Daily building condition and abandonment. Improve services and demand to reopen closed properties.';
  $('overlay-count').textContent=cityStatsCache.abandoned+' abandoned · '+cityStatsCache.deteriorating+' deteriorating';
 }else if(overlay==='urbanDensity'||overlay==='urbanQuality'){
  $('overlay-caption').textContent=overlay==='urbanDensity'?'Building density is independent of quality. Roads limit maximum density.':'Residential/commercial quality and industrial technology are independent of density.';
  $('overlay-count').textContent=overlayCells.size+' zoned building sites';
 }else if(overlay==='industryStatus'){
  $('overlay-caption').textContent='Production sites: road access, workforce, utilities, input and storage constraints. Forecasts use pooled city stocks.';
  const c=industryCache?.counts;$('overlay-count').textContent=c?c.ready+' ready · '+(c.offline+c.constrained+c.inputs+c.storage)+' limited sites':'No production sites';
 }else if(overlay.startsWith('resource')){
  $('overlay-caption').textContent=['resourceCrops','resourceTimber'].includes(overlay)?'Natural productivity of each parcel. Farming and forestry require suitable land; productivity does not deplete.':'Underground resource richness. Extraction requires a suitable site; surface terrain stays unchanged.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=25).length+' suitable land tiles · 25% minimum richness';
 }else if(overlay==='wellbeing'||overlay==='landValue'){
  const n=cityStatsCache.neighborhood;
  $('overlay-caption').textContent=overlay==='wellbeing'?'Local quality of life, based on services, environment, amenities and access.':'Relative desirability of developed and zoned lots (not a sale price).';
  $('overlay-count').textContent=overlay==='wellbeing'?'Resident-weighted wellbeing '+n.wellbeing+'/100':'Mean lot value '+n.averageLandValue+'/100';
 }else if(['fire','health','security'].includes(overlay)){
  const e=cityStatsCache.emergency[overlay];
  $('overlay-caption').textContent='Estimated service coverage and available response capacity; not live incidents.';
  $('overlay-count').textContent=e.covered+' / '+e.need+' demand covered · '+e.remaining+' spare';
 }else if(overlay==='air'||overlay==='soil'){
  const p=cityStatsCache.pollution;
  $('overlay-caption').textContent=overlay==='air'?'Current local emissions, reduced by distance and greenery.':'Persistent soil contamination; recovers gradually after emissions stop.';
  $('overlay-count').textContent=[...overlayCells.values()].filter(c=>c.value>=50).length+' severely polluted tiles · Mean land index '+(overlay==='air'?p.meanAir:p.meanSoil)+'/100';
 }else if(overlay==='waste'){
  const report=cityStatsCache.wasteReport;
  $('overlay-caption').textContent='Building markers show projected garbage after the next daily collection.';
  $('overlay-count').textContent=report.collected+' / '+report.need+' collected · '+report.backlog+' stored';
 }else{
  const u=cityStatsCache.utilities[overlay]; // summary uses actual network allocation
  $('overlay-caption').textContent='Building markers show actual supply; roads and lots show coverage and spare capacity.';
  $('overlay-count').textContent=u.supplied+' / '+u.need+' units delivered · '+u.remaining+' spare';
 }
}
function setOverlay(key){
 overlay=overlayRegistry[key]?key:'none';$('overlay-select').value=overlay;
 $('overlay-mode').hidden=overlay!=='traffic';
 if(overlay!=='none'){
  const layer=overlayRegistry[overlay];
  $('overlay-swatches').replaceChildren(...layer.legend.map(l=>{const el=document.createElement('span'),swatch=document.createElement('i');swatch.style.background=l.color;el.append(swatch,document.createTextNode(l.label));return el;}));
 }
 updateOverlay();render();
}
$('overlay-select').onchange=e=>setOverlay(e.target.value);
$('overlay-mode').onchange=e=>{overlayMode=e.target.value;updateOverlay();render();};
function updateInspector(a=stats(state)){
 const panel=$('inspector'),data=tool==='inspect'&&selected?inspectTile(state,selected.x,selected.y,a,roadCache,operationsCache,industryCache):null;
 panel.hidden=tool!=='inspect'||!inspectOpen;
 if(panel.hidden){updateModulePanel(null);$('facility-parent').hidden=true;return;}
 if(!data){updateModulePanel(null);$('facility-parent').hidden=true;$('inspect-title').textContent='Select a building';$('inspect-status').textContent='Click any building, road, zone or terrain on the map.';$('inspect-rows').replaceChildren();return;}
 const clicked=id(selected.x,selected.y),selectedKey=urbanRoot(state,clicked)??clicked,owner=moduleOwner(state,selectedKey),complex=facilityView.cells.get(selectedKey);
 $('facility-parent').hidden=owner===null;
 if(complex)data.rows.push(['Complex footprint',facilityView.groups.get(complex.root).members.length+' tiles']);
 updateModulePanel(selectedKey);
 $('inspect-title').textContent=data.title;
 $('inspect-status').textContent=data.status;
 if(state.tiles[id(selected.x,selected.y)].kind==='road'){const k=id(selected.x,selected.y),live=trafficCell(state,k,trafficCache,trafficPool,state.minute),forecast=trafficCell(state,k,trafficCache,trafficPool,state.minute,'forecast');data.rows.push(['Current vehicles',String(live.count)],['Road capacity',String(live.capacity)],['Traffic',live.level.label],['Current load',Math.round(live.ratio*100)+'%'],['Forecast load',Math.round(forecast.ratio*100)+'%']);const c=trafficPool.forecast.controls.get(k);if(c)data.rows.push(['Intersection control',c.kind==='roundabout'?'Roundabout · counterclockwise':c.kind==='signal'?'Automatic traffic lights':'Yield / priority'],...(c.kind==='signal'?[['Signal phase',['East / west','North / south'][signalPhase(c,state.minute)]||'All red']]:[]));}
 $('inspect-rows').replaceChildren(...data.rows.flatMap(([key,value])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;return [dt,dd];}));
}
function updateModulePanel(parent){
 const options=parent===null?[]:moduleOptions(state,parent),panel=$('module-panel');
 panel.hidden=!options.length;
 const signature=JSON.stringify([parent,options,moduleBuild]);
 if(signature===moduleSignature)return;moduleSignature=signature;
 $('module-options').replaceChildren(...options.map(o=>{
  const b=document.createElement('button'),name=document.createElement('strong'),details=document.createElement('small');
  b.type='button';b.dataset.module=o.kind;b.disabled=!o.cells.length;
  b.setAttribute('aria-pressed',String(moduleBuild?.kind===o.kind&&moduleBuild?.parent===parent));
  name.textContent=o.name+' · $'+o.cost;
  details.textContent=[o.waste?'+'+o.waste+' waste capacity':'',o.power?'+'+o.power+' power capacity':'',o.water?'+'+o.water+' water capacity':'',o.processing?'+'+o.processing+' '+(o.recipe==='materials'?'stone/day':'batches/day'):'',o.stoneStorage?'+'+o.stoneStorage+' stone storage':'',o.goodsStorage?'+'+o.goodsStorage+' goods storage':'',o.dispatch?'+'+o.dispatch+' dispatch/day':'',o.fire?'+'+o.fire+' fire capacity':'',o.health?'+'+o.health+' health capacity':'',o.security?'+'+o.security+' police capacity':'',o.extraction?'+'+o.extraction+' max extraction/day':'',...Object.entries(o.rawStorage||{}).map(([key,cap])=>'+'+cap+' '+key+' storage'),...Object.entries(o.productStorage||{}).filter(([,cap])=>cap>0).map(([key,cap])=>'+'+cap+' '+key+' storage'),'+'+o.jobs+' jobs','$'+o.upkeep+'/day',o.powerUse+' power / '+o.waterUse+' water',o.cells.length+' available tiles'].filter(Boolean).join(' · ');
  b.append(name,details);b.onclick=()=>{moduleBuild={parent,kind:o.kind};say('Choose a highlighted expansion tile · Esc to cancel');updateModulePanel(parent);render();};return b;
 }));
 $('module-cancel').hidden=!moduleBuild;
}
$('facility-parent').onclick=()=>{if(!selected)return;const owner=moduleOwner(state,id(selected.x,selected.y));if(owner===null)return;selected={x:owner%N,y:Math.floor(owner/N)};moduleBuild=null;refresh();};
$('module-cancel').onclick=()=>{moduleBuild=null;say('Expansion cancelled');refresh();};
$('close-inspector').onclick=()=>{moduleBuild=null;inspectOpen=false;selected=null;refresh();};
function say(t){$('notice').textContent=t;}
const toolGroups={"roads":legacyRoadEditing?["citystreet","avenue","highway","footpath"]:["footpath"],"zones":["residential","commercial","industrial","district"],"services":["power","water","recycle","park","firestation","clinic","police"],"resources":["mine","coalmine","ironmine","oilwell","farm","forestry","depot"],"industry":["steelmill","refinery","sawmill","foodplant","cementplant","toolworks","machineworks","furnitureworks","precastworks"],"terrain":legacyRoadEditing?["flatten","bulldoze"]:["bulldoze"]};
let selectedGroup='roads';
function showToolGroup(group){selectedGroup=group;if(!legacyRoadEditing&&!labSession){$('world-brush-tools').hidden=group!=='terrain';if(group!=='terrain')setWorldBrush(false);}for(const el of document.querySelectorAll('[data-group]'))el.setAttribute('aria-pressed',String(el.dataset.group===group));for(const el of document.querySelectorAll('[data-tool]'))el.hidden=el.dataset.tool!=='inspect'&&!toolGroups[group]?.includes(el.dataset.tool);}
for(const el of document.querySelectorAll('[data-group]'))el.onclick=()=>{const group=el.dataset.group;showToolGroup(group);if(tool!=='inspect'&&!toolGroups[group].includes(tool))document.querySelector('[data-tool='+toolGroups[group][0]+']')?.click();};
$('city-details-toggle').onclick=()=>{const panel=$('city-details');panel.hidden=!panel.hidden;$('city-details-toggle').setAttribute('aria-expanded',String(!panel.hidden));};
$('city-details-close').onclick=()=>{$('city-details').hidden=true;$('city-details-toggle').setAttribute('aria-expanded','false');};
for(const [k,label] of Object.entries(labels)){if(!legacyRoadEditing&&(isRoadTool(k)||k==="flatten"))continue;const b=document.createElement('button');b.type='button';b.textContent=label;const small=document.createElement('small');small.textContent=k==='flatten'?'$'+EARTHWORK_COST+'/level':isRoadTool(k)?'$'+roadTypes[k].cost+'/tile':zones[k]?'$'+zones[k].cost+'/tile':catalog[k]?'$'+catalog[k].cost:'—';b.append(small);b.dataset.tool=k;b.classList.toggle('selected',k===tool);b.setAttribute('aria-pressed',String(k===tool));if(k==='inspect')b.setAttribute('aria-controls','inspector');b.onclick=()=>{setGraphSplitMode(false);tool=k;if((closedRoadMode()||freeCurveMode())&&(!isRoadTool(k)||k==='highway'&&roadMode==='roundabout')){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}refreshRoadProfiles();if(k==='district')refreshDistrictControls();document.querySelectorAll('[data-tool]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});brush=null;moduleBuild=null;inspectOpen=k==='inspect';if(k!=='inspect')selected=null;canvas.style.cursor=k==='inspect'?'pointer':'crosshair';if(catalog[k]?.resource){const r=catalog[k].resource;setOverlay('resource'+r[0].toUpperCase()+r.slice(1));}say(k==='inspect'?'Click a building, zone or terrain to inspect':k==='flatten'?'Drag from a reference elevation to level an area. Water and occupied tiles are protected.':zones[k]||isRoadTool(k)?'Click and drag to build or upgrade':catalog[k]?.parent?'Place beside a recycling center':label+' selected');refresh();};$('tools').append(b);}
if(!legacyRoadEditing)$('city-world-brush-slot').append($('world-brush-tools'));
showToolGroup(selectedGroup);
function refreshRoadProfiles(){
 const select=$('road-profile'),presets=Object.entries(roadProfilePresets).filter(([,p])=>p.family===tool);
 select.replaceChildren(new Option('Standard / unchanged','default'),...presets.map(([key,p])=>new Option(p.name,key)));
 if(!presets.some(([key])=>key===selectedRoadProfile))selectedRoadProfile='default';
 select.value=selectedRoadProfile;select.disabled=!presets.length;
}
refreshRoadProfiles();
$('road-profile').onchange=e=>{selectedRoadProfile=e.target.value;brush=null;say('Road profile · '+e.target.selectedOptions[0].textContent);render();};
$('terrain-mode').onchange=e=>{terrainMode=e.target.value;brush=null;say(wallMode()?'Drag an area to edit slope and shoreline edges':terrainMode==='level'?'Drag from a reference height':terrainMode==='excavateWater'?'Excavate unzoned land into water · drag to preview':terrainMode==='reclaimLand'?'Fill water with land · strength sets final height':'Drag the brush over land; release to apply');render();};
$('terrain-radius').onchange=e=>{terrainRadius=Number(e.target.value);brush=null;render();};
$('terrain-strength').onchange=e=>{terrainStrength=Number(e.target.value);brush=null;render();};
$('remove-filter').onchange=e=>{removalFilter=e.target.value;brush=null;say('Drag to preview removal');render();};
$('zone-density').onchange=e=>{zoneDensity=Number(e.target.value);if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('zone-layout').onchange=e=>{zoneFrontage=e.target.value==='frontage';if(brush&&zones[brush.kind])brush.options=zoningOptions();render();};
$('road-level').onchange=e=>setRoadLevel(Number(e.target.value));
$('road-snap').onchange=e=>{roadSnap=e.target.value;brush=null;say(roadSnap==='fine'?'Fine construction · 4 × 4 microgrid · drag from any highlighted point':'Parcel-center construction');render();};
function refreshDistrictControls(){
 const list=state.districts||[];if(!list.some(d=>d.id===selectedDistrict))selectedDistrict=list[0]?.id??null;
 const d=list.find(d=>d.id===selectedDistrict),select=$('district-select');
 select.replaceChildren(...(list.length?list.map(d=>{const o=document.createElement('option');o.value=String(d.id);o.textContent=d.name;return o;}):[new Option('No districts','')]));
 select.value=d?String(d.id):'';$('district-name').value=d?.name||'';$('district-density').value=String(d?.density||3);$('district-preserve').checked=!!d?.preserve;
 for(const key of ['district-name','district-density','district-preserve','district-delete'])$(key).disabled=!d;
}
$('district-new').onclick=()=>{selectedDistrict=districtCreate(state).id;districtErase=false;$('district-erase').checked=false;refreshDistrictControls();refresh();};
$('district-select').onchange=e=>{selectedDistrict=Number(e.target.value)||null;brush=null;refreshDistrictControls();render();};
$('district-name').onchange=e=>{districtUpdate(state,selectedDistrict,{name:e.target.value});refreshDistrictControls();refresh();};
$('district-density').onchange=e=>{districtUpdate(state,selectedDistrict,{density:Number(e.target.value)});refresh();};
$('district-preserve').onchange=e=>{districtUpdate(state,selectedDistrict,{preserve:e.target.checked});refresh();};
$('district-erase').onchange=e=>{districtErase=e.target.checked;brush=null;render();};
$('district-delete').onclick=()=>{if(selectedDistrict!==null&&confirm('Delete district boundaries and policies? Buildings will remain.')){districtDelete(state,selectedDistrict);refreshDistrictControls();refresh();}};
$('road-action').onchange=e=>{roadConvert=e.target.value==='convert';roadBridge=e.target.value==='bridge';roadParallel=e.target.value==='parallel';brush=null;if((closedRoadMode()||freeCurveMode())&&(roadConvert||roadBridge||roadParallel)){$('road-mode').value='grid';$('road-mode').dispatchEvent(new Event('change'));}if(roadBridge){setRoadLevel(Math.max(1,roadLevel));say('Bridge · drag between two ground endpoints · both ramps included');}else{setRoadLevel(0);say(roadParallel?'Parallel pair · drag along one cardinal axis':roadConvert?'Choose road type and drag between existing road endpoints':'Build new road');}render();};
$('road-mode').onchange=e=>{roadMode=e.target.value;if(brush&&(isRoadTool(brush.kind)||brush.kind==='footpath'))brush=null;document.querySelectorAll('[data-road-shape]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.roadShape===roadMode)));say(roadMode==='freecurve'?'Free curve · click start, control and end':roadMode==='roundabout'?'Roundabout · drag from the island center for a small or large circle':roadMode==='rectangle'?'Block · drag between opposite corners': 'Road layout: '+e.target.selectedOptions[0].textContent+' · drag between endpoints');render();};
document.querySelectorAll('[data-road-shape]').forEach(b=>b.onclick=()=>{$('road-mode').value=b.dataset.roadShape;$('road-mode').dispatchEvent(new Event('change'));});
$('road-guides').onchange=e=>{roadGuides=e.target.checked;render();};
$('road-guide-density').onchange=e=>{guideDensity=Number(e.target.value);render();};
$('road-angle-snap').onchange=e=>{roadAngleSnap=e.target.checked;render();};
$('road-node-snap').onchange=e=>{roadNodeSnap=e.target.checked;render();};
$('road-chain').onchange=e=>{roadChain=e.target.checked;brush=null;render();};
 $('road-parallel-gap').onchange=e=>{parallelGap=Number(e.target.value);brush=null;render();};
 $('road-parallel-side').onchange=e=>{parallelSide=e.target.value;brush=null;render();};
 $('road-parallel-direction').onchange=e=>{parallelReverse=e.target.value==='opposite';brush=null;render();};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const inside=p=>p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2&&graphConnectMode){graphStart=null;graphPreview=null;graphEnd=null;say('Road cancelled');render();return;}
 if(e.button===2&&brush?.chain){const curve=!!brush.curveStage;brush=null;say(curve?'Curve cancelled':'Continuous road ended');refresh();return;}
 if(e.button===2||e.button===1||e.shiftKey&&!isRoadTool(tool)){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 if(spatialActive()){say('Spatial study is a read-only geometry experiment. Use the grid selector.');return;}
 if(activeWorldSurface()&&worldBrushActive){commitWorldBrush(e);return;}
 if(focusedLab()&&nativeParcelMode){handleNativeParcel(e);return;}
 if(focusedLab()&&nativeBuildingMode){handleNativeBuilding(e);return;}
 if(graphSplitMode){splitGraphAtPointer(e);return;}
 if(graphConnectMode){connectGraphAtPointer(e);return;}
 if(graphRemoveMode){removeGraphAtPointer(e);return;}
 if(focusedLab()){say('Choose Free road, Free curve or Remove link. Right drag to pan.');return;}
 if(freeCurveEnabled()){
  const p=pointerCell(e,!brush?.curveStage);if(!inside(p))return;
  if(!brush?.curveStage){
   if(separatedRoad(state.tiles[id(p.x,p.y)])){say('Choose a ground endpoint');return;}
   brush={from:p,to:p,kind:tool,mode:'diagonal',level:0,options:{roadProfile:selectedRoadProfile},chain:true,curveStage:1};say('Click a control point to set the bend');render();return;
  }
  if(brush.curveStage===1){
   const control={x:p.x+(p.subX+.5)/4,y:p.y+(p.subY+.5)/4};
   brush={...brush,mode:'freecurve',to:p,options:{...brush.options,curveControl:control},curveStage:2};say('Click the destination to build the curve');render();return;
  }
  const result=buildArea(state,brush.from,p,brush.kind,'freecurve',0,brush.options);
  if(result.error){say(result.error);render();return;}
  selected=p;brush=null;say('Curve built · $'+result.cost);refresh();return;
 }
 if(roadChainEnabled()){
  const p=pointerCell(e,!brush?.chain);if(!inside(p))return;
  if(!brush?.chain){brush={from:p,to:p,kind:tool,mode:roadMode,level:0,options:{roadProfile:selectedRoadProfile},chain:true};say('Start selected · click next endpoint');render();return;}
  if(p.x===brush.from.x&&p.y===brush.from.y){say('Choose another parcel for the next segment');return;}
  const b=buildArea(state,brush.from,p,brush.kind,brush.mode,0,brush.options);
  if(b.error){say(b.error);render();return;}
  const end=state.tiles[id(p.x,p.y)],anchor=roadSnap==='fine'?{subX:end.roadAnchor?.[0]??1.5,subY:end.roadAnchor?.[1]??1.5}:{};
  const next={x:p.x,y:p.y,...anchor};brush={...brush,from:next,to:next};selected=next;say('Segment built · $'+b.cost+' · click next endpoint');refresh();return;
 }
 const p=pointerCell(e,true);
 if(moduleBuild){if(!inside(p))return;const k=id(p.x,p.y),error=modulePlan(state,moduleBuild.parent,moduleBuild.kind,k);if(error){say(error);return;}
  const {parent,kind}=moduleBuild,err=place(state,p.x,p.y,kind,parent);
  if(err){say(err);return;}selected={x:parent%N,y:Math.floor(parent/N)};moduleBuild=null;say(catalog[kind].name+' added to facility');refresh();return;}
 if(tool==='inspect')inspectOpen=true;if(!inside(p)){if(tool==='inspect'){selected=null;refresh();}return;}selected=p;
 if(isRoadTool(tool)||tool==='footpath'||zones[tool]||tool==='flatten'||tool==='bulldoze'||tool==='district'){brush={from:p,to:p,kind:tool,mode:roadMode,level:roadLevel,options:zones[tool]?zoningOptions():tool==='flatten'?{...terrainOptions(),stroke:[p]}:tool==='bulldoze'?{filter:removalFilter}:tool==='district'?districtOptions():isRoadTool(tool)?{convert:roadConvert,bridge:roadBridge,roadProfile:selectedRoadProfile,parallel:roadParallel,parallelGap,parallelSide,parallelReverse}:null};canvas.setPointerCapture(e.pointerId);const b=plan(state,p,p,tool,roadMode,roadLevel,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):tool==='bulldoze'?removalNotice(b):tool==='flatten'?terrainNotice(b):labels[tool]+' · $'+b.cost));}
 else if(tool!=='inspect'){const err=place(state,p.x,p.y,tool);say(err||labels[tool]+' placed');}else say('Inspecting '+inspectTile(state,p.x,p.y).title);refresh();
});
canvas.addEventListener('pointermove',e=>{
 if(drag){pan.x+=e.clientX-drag.x;pan.y+=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};}
 else if(activeWorldSurface()&&worldBrushActive){previewWorldBrush(e);}
 else if(focusedLab()&&nativeParcelMode){previewNativeParcel(e);}
 else if(focusedLab()&&nativeBuildingMode==='place'){previewBuilding(buildingGroundPoint(e));}
 else if(graphConnectMode){previewNativeConnection(e);}
 else{hover=pointerCell(e);if(brush&&inside(hover)){brush.to=hover;if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level'){const stroke=brush.options.stroke,last=stroke.at(-1);if(last.x!==hover.x||last.y!==hover.y)stroke.push(hover);}const b=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.districtEdit?districtNotice(b):b.conversion?conversionNotice(b):brush.kind==='bulldoze'?removalNotice(b):brush.kind==='flatten'?terrainNotice(b):labels[brush.kind]+' · '+b.changes.length+' tiles'+(b.ramps?' · '+b.ramps+' highway access connection(s)':'')+(b.fine&&!b.elevated?' · '+b.micro.reduce((n,r)=>n+r.mask.toString(2).replace(/0/g,'').length,0)+' microcells':'')+' · $'+b.cost));}}
 render();
});
canvas.addEventListener('pointerup',e=>{
 if(brush?.chain){drag=null;render();return;}
 if(brush){const p=pointerCell(e);if(inside(p)){if(brush.kind==='flatten'&&brush.options?.terrainMode!=='level')brush.options.stroke.push(p);const b=buildArea(state,brush.from,p,brush.kind,brush.mode,brush.level,brush.options);say(b.error||(b.wallEdit?b.edges.length+' wall edges '+(b.remove?'removed':'built')+' · $'+b.cost:b.districtEdit?b.changes.length+' district parcels updated':b.conversion?b.changes.length+' road parcels converted · $'+b.cost+(b.frontageLost?' · '+b.frontageLost+' buildings lost street access':''):brush.kind==='bulldoze'?b.changes.length+(b.filter==='zones'?' zones cleared':' objects removed')+(b.blocked?.length?' · '+b.blocked.length+' protected':'')+(b.failed?.length?' · '+b.failed.length+' blocked':''):b.changes.length+(brush.kind==='flatten'?' terrain tiles changed':zones[brush.kind]?' tiles zoned · buildings develop automatically':brush.kind==='footpath'?' pedestrian tiles built':' road tiles built')+(b.ramps?' · '+b.ramps+' automatic highway connection(s)':'')+' · $'+b.cost));selected=p;}else say('Construction cancelled');brush=null;}
 drag=null;refresh();
});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(brush?.chain&&event==='lostpointercapture'){drag=null;return;}if(brush)say('Construction cancelled');brush=null;drag=null;render();});
canvas.addEventListener('pointerleave',()=>{hover=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;render();});
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;const o=origin();zoom=Math.max(.45,Math.min(2.8,zoom*Math.exp(-e.deltaY*.001)));const n=origin();pan.x+=e.offsetX-(n.x+(e.offsetX-o.x)*zoom/old);pan.y+=e.offsetY-(n.y+(e.offsetY-o.y)*zoom/old);render();},{passive:false});
window.addEventListener('keydown',e=>{if(isRoadTool(tool)&&!e.target.matches?.('input,textarea')&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();setRoadLevel(roadLevel+(e.key==='PageUp'?1:-1));return;}if(e.target.matches?.('input,textarea,select'))return;if(e.key.toLowerCase()==='q'||e.key.toLowerCase()==='e'){e.preventDefault();rotateCamera(e.key.toLowerCase()==='q'?-1:1);return;}if(e.key==='Escape'){if((focusedLab()||!legacyRoadEditing)&&(worldBrushActive||nativeParcelMode||nativeBuildingMode||graphStart||graphConnectMode||graphRemoveMode||graphSplitMode)){setGraphSplitMode(false);say('Construction cancelled');render();return;}if(moduleBuild){moduleBuild=null;say('Expansion cancelled');}else if(brush){brush=null;say('Construction cancelled');}else{selected=null;inspectOpen=false;}refresh();return;}const d={w:[0,45],s:[0,-45],a:[45,0],d:[-45,0]}[e.key.toLowerCase()];if(d){pan.x+=d[0];pan.y+=d[1];render();}});window.addEventListener('resize',resize);
$('camera-left').onclick=()=>rotateCamera(-1);$('camera-right').onclick=()=>rotateCamera(1);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';refresh();};$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×';};
function save(){if(labSession){say('Lab is temporary. Use Capture PNG or return to your city.');return;}try{localStorage.setItem('citysim-v1',JSON.stringify(state));say('Town saved locally');}catch{say('Local storage unavailable');}}
$('save').onclick=save;$('reset').onclick=()=>{if(labSession){resetLab();return;}const seed=prompt('Enter a world seed, or leave blank for a random map. This replaces the local save.','');if(seed!==null){state=fresh(seed.trim()||randomSeed());state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);worldBrushLevel=null;setGraphSplitMode(false);selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;pan={x:0,y:0};zoom=1;save();refresh();}};
function labCamera(width=w,height=h){
 const view=allLabCases.find(v=>v.id===labCase)||allLabCases[0];
 $('lab-case-info').textContent=(allLabCases.indexOf(view)+1)+' / '+allLabCases.length+' · '+(view.notes||view.name);
 zoom=view.zoom*Math.min(width/1600,height/1000);
 const p=cameraPoint(view.x,view.y,0,rotation);pan={x:-(p.x-p.y)*24*zoom,y:height*.05-(p.x+p.y)*12*zoom};
}
function labClear(){selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;tool='inspect';document.querySelectorAll('[data-tool]').forEach(el=>{el.classList.toggle('selected',el.dataset.tool==='inspect');el.setAttribute('aria-pressed',String(el.dataset.tool==='inspect'));});}
function resetLab(restore=false){
 worldBrushLevel=null;setGraphSplitMode(false);
 const prepare=s=>{initializeInventories(s);syncCitizens(s);};state=focusedLab()?(sandboxMode?makeNativeSandbox(fresh):makeNativeConstructionLab(fresh,buildNativeConnection,place)):labFixture()===PLAYABLE_ROAD_LAB_ID?makePlayableRoadLab(fresh,buildArea,prepare):makeRoadLab(fresh,labFixture(),prepare);if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;if(sandboxMode&&restore)try{const saved=migrate(JSON.parse(localStorage.getItem(sandboxKey)));if(saved?.constructionLab&&saved.nativeRoadOnly)state=saved;}catch{}$('lab-fixture-label').textContent=sandboxMode?'SANDBOX · FREE CONSTRUCTION':'LAB · '+labFixture();paused=true;$('pause').textContent='Resume';roadLevel=$('lab-tunnels').checked?-1:0;$('road-level').value=String(roadLevel);state.nativeRoadOnly=!legacyRoadEditing;if(!legacyRoadEditing)initializeWorldTerrain(state);labClear();labCamera();refresh();setOverlay('none');updateSpatialInfo();if(sandboxMode){graphConnectMode=true;$('graph-connect').setAttribute('aria-pressed','true');say('Click start and end to build a road. Right drag to pan · wheel to zoom · Q/E to rotate.');render();}else say('Lab · '+labFixture()+' · fixed fixture');
}
function syncNativeDirection(){const disabled=$('native-deck-height').value!=='0'||nativeSection({section:$('native-cross-section').value}).median>0;$('native-direction').disabled=disabled;if(disabled)$('native-direction').value='both';}
$('native-direction').onchange=()=>{setGraphSplitMode(false);render();};
$('native-cross-section').onchange=()=>{syncNativeDirection();const was=graphConnectMode,curve=graphCurveMode;setGraphSplitMode(false);if(sandboxMode&&was){graphConnectMode=true;graphCurveMode=curve;$(curve?'graph-curve':'graph-connect').setAttribute('aria-pressed','true');}render();};
$('native-deck-height').onchange=()=>{$('native-cross-section').disabled=$('native-deck-height').value!=='0';syncNativeDirection();setGraphSplitMode(false);$('graph-curve').disabled=$('native-deck-height').value==='approach';render();};
function syncNativeRoadButtons(){$('native-direction-label').hidden=legacyRoadEditing&&!focusedLab();syncNativeDirection();$('native-section-label').hidden=legacyRoadEditing&&!focusedLab();$('native-deck-label').hidden=legacyRoadEditing&&!focusedLab();for(const key of ['graph-connect','graph-curve','graph-remove'])$(key).hidden=legacyRoadEditing&&!graphDiagnostic&&!focusedLab();$('graph-split').hidden=!graphDiagnostic&&!focusedLab();}
function enterLab(){
 if(labSession)return;
 $('sandbox-save').hidden=!sandboxMode;$('lab-exit').textContent=sandboxMode?'Stress Lab':nativeFocus?'Free construction':'Exit lab / City';$('lab-reset').textContent=sandboxMode?'Clear world':'Reset fixture';
 labSession={state,paused,pan:{...pan},zoom,overlay,roadLevel,rotation};rotation=0;updateCameraAngle();labCase=defaultLabCase;$('lab-case').value=labCase;$('lab-tunnels').checked=false;
 $('road-lab').hidden=false;$('lab-open').hidden=true;
 if(focusedLab()){$('lab-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=false;$('native-parcel-tools').hidden=false;$('native-building-tools').hidden=false;document.body.classList.add('native-construction-focus');for(const key of ['traffic','vegetation']){$('lab-layer-'+key).checked=false;$('lab-layer-'+key).disabled=true;}for(const key of ['graph-split','graph-connect','graph-curve','graph-remove'])$(key).hidden=false;$('pause').disabled=true;$('speed').disabled=true;$('lab-tunnels').disabled=true;}$('reset').disabled=true;$('save').disabled=true;resize();resetLab(true);
}
function leaveLab(){
 if(!labSession)return;setGraphSplitMode(false);
 const old=labSession;labSession=null;document.body.classList.remove('native-construction-focus');$('city-world-brush-slot').append($('world-brush-tools'));$('world-brush-tools').hidden=legacyRoadEditing||selectedGroup!=='terrain';$('native-parcel-tools').hidden=true;$('native-building-tools').hidden=true;for(const key of ['traffic','vegetation']){$('lab-layer-'+key).disabled=false;$('lab-layer-'+key).checked=labSettings[key];}syncNativeRoadButtons();$('pause').disabled=false;$('speed').disabled=false;$('lab-tunnels').disabled=false;state=old.state;paused=old.paused;pan=old.pan;zoom=old.zoom;roadLevel=old.roadLevel;rotation=old.rotation;updateCameraAngle();$('road-level').value=String(roadLevel);$('pause').textContent=paused?'Resume':'Pause';
 $('road-lab').hidden=true;$('lab-open').hidden=false;$('reset').disabled=false;$('save').disabled=false;labClear();resize();refresh();setOverlay(old.overlay);say('Returned to your city. Lab did not change your save.');
}
function labCapture(){
 if(!labSession)return null;
 const saved={w,h,zoom,pan:{...pan},hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan},minute=state.minute;
 try{
  w=1600;h=1000;canvas.width=w;canvas.height=h;ctx.setTransform(1,0,0,1,0,0);hover=null;selected=null;brush=null;graphStart=null;graphPreview=null;graphEnd=null;nativeBuildingPoint=null;nativeParcelTarget=null;nativeParcelPreview=null;worldBrushPoint=null;worldBrushPlan=null;tool='inspect';overlay='none';roadLevel=$('lab-tunnels').checked?-1:0;if(labFixture()===URBAN_LAB_ID)state.minute=allLabCases.find(v=>v.id===labCase).minute;labCamera();render();
  return canvas.toDataURL('image/png');
 }finally{
  ({w,h,zoom,pan,hover,selected,brush,tool,overlay,roadLevel,graphStart,graphPreview,graphEnd,nativeBuildingPoint,nativeParcelTarget,nativeParcelPreview,worldBrushPoint,worldBrushPlan}=saved);state.minute=minute;resize();
 }
}
function labFilename(){return 'citysim-'+labFixture()+'-'+labCase.replace(/^(?:v[23456]|b1|s1|g1)-/,'')+($('lab-tunnels').checked?'-underground':'')+(rotation?'-rot'+rotation*90:'')+(spatialActive()?'-grid'+labSettings.divisions+'x'+labSettings.divisions+(labSettings.grid?'-lines':'')+(labSettings.occupancy?'-occupancy':''):'')+(['roads','buildings','traffic','vegetation'].filter(k=>!labShow(k)).map(k=>'-no-'+k).join(''))+(labSettings.roadDetail==='simple'?'-simple-roads':'')+(labSettings.buildingDetail==='simple'?'-simple-buildings':'')+(focusedLab()&&labSettings.occupancy?'-occupancy':'')+(focusedLab()&&graphDiagnostic?'-graph':'')+(laneDiagnostic?'-lanes':'')+'-0.13.81.png';}
$('lab-case').replaceChildren(...labGroups.map(({id,label,cases})=>{const group=document.createElement('optgroup');group.label=showLabHistory?id:label;group.append(...cases.map(v=>new Option(showLabHistory?v.name:v.name.replace(/^\d+ · /,''),v.id)));return group;}));
$('world-brush-active').onclick=()=>{const next=!worldBrushActive;setGraphSplitMode(false);setWorldBrush(next);worldBrushStatus(next?'Click ground to modify terrain':'Terrain brush ended');render();};
$('world-brush-sample').onclick=()=>{setGraphSplitMode(false);setWorldBrush(true);worldBrushSampling=true;worldBrushStatus('Click a reference height');render();};
for(const key of ['mode','radius','strength'])$('world-brush-'+key).oninput=()=>{if(worldBrushPoint)worldBrushPlan=planWorldBrush(state,brushOptions(worldBrushPoint));render();};
for(const key of ['zone-tool','build','remove'])$('native-parcel-'+key).onclick=()=>{
 const mode=nativeParcelMode===key?null:key;setGraphSplitMode(false);setNativeParcelMode(mode);
 parcelStatus(mode==='zone-tool'?'Point at a road · click to zone':mode==='build'?'Point at a lot · click to build':mode==='remove'?'Click a vacant lot to clear':'Zoning tool ended');render();
};
for(const key of ['zone','width','depth','side'])$('native-parcel-'+key).oninput=()=>{updateParcelPreview();render();};
for(const key of ['place','remove'])$('native-building-'+key).onclick=()=>{
 const mode=nativeBuildingMode===key?null:key;setGraphSplitMode(false);setNativeBuildingMode(mode);
 buildingStatus(mode==='place'?'Move over the ground · click to place':mode==='remove'?'Click a native building to demolish':'Building tool ended');render();
};
for(const key of ['kind','width','depth','angle','align'])$('native-building-'+key).oninput=()=>{if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('native-building-rotate').onclick=()=>{const el=$('native-building-angle');el.value=String(((Number(el.value)||0)+15)%360);if(nativeBuildingPoint)previewBuilding(nativeBuildingPoint);render();};
$('lane-toggle').onclick=()=>{laneDiagnostic=!laneDiagnostic;$('lane-toggle').setAttribute('aria-pressed',String(laneDiagnostic));const n=nativeLanes(state);if(laneDiagnostic&&n)say(n.lanes.size+' lanes · '+n.connections.length+' connectors · cyan/orange directions, yellow straight, purple left, green right');render();};
$('graph-toggle').onclick=()=>{graphDiagnostic=!graphDiagnostic;$('graph-toggle').setAttribute('aria-pressed',String(graphDiagnostic));syncNativeRoadButtons();setGraphSplitMode(false);updateGraphDiagnostic();render();};
$('graph-split').onclick=()=>{setGraphSplitMode(!graphSplitMode);say(graphSplitMode?'Click a road centerline to insert a persistent node':'Node split ended');render();};
$('graph-connect').onclick=()=>{const next=!graphConnectMode||graphCurveMode;setGraphSplitMode(false);graphConnectMode=next;$('graph-connect').setAttribute('aria-pressed',String(next));say(next?'Choose a ground point or road node':'Connection ended');render();};
$('graph-curve').onclick=()=>{const next=!graphCurveMode;setGraphSplitMode(false);graphCurveMode=next;graphConnectMode=next;$('graph-curve').setAttribute('aria-pressed',String(next));say(next?'Choose curve start, end and control point':'Curve ended');render();};
$('graph-remove').onclick=()=>{const next=!graphRemoveMode;setGraphSplitMode(false);graphRemoveMode=next;$('graph-remove').setAttribute('aria-pressed',String(next));say(next?'Click a native connection to remove it':'Removal ended');render();};
$('sandbox-save').onclick=()=>{if(!sandboxMode)return;try{localStorage.setItem(sandboxKey,JSON.stringify(state));say('Sandbox saved locally');}catch{say('Could not save sandbox locally');}};
$('lab-open').onclick=enterLab;$('lab-exit').onclick=()=>{if(nativeFocus){location.href=sandboxMode?'?lab=native':'./';return;}leaveLab();};$('lab-reset').onclick=()=>{if(sandboxMode&&!confirm('Clear the sandbox and start a new world?'))return;resetLab();if(sandboxMode)try{localStorage.removeItem(sandboxKey);}catch{}};
function selectLabCase(value){
 if(!allLabCases.some(v=>v.id===value)){$('lab-case').value=labCase;return;}
 const previous=labFixture();labCase=value;$('lab-case').value=value;
 if(labFixture()!==previous){resetLab();return;}if(labFixture()===URBAN_LAB_ID){state.minute=allLabCases.find(v=>v.id===labCase).minute;paused=true;$('pause').textContent='Resume';updateClock();}labClear();labCamera();render();
}
$('lab-case').onchange=e=>selectLabCase(e.target.value);
function stepLabCase(delta){const i=allLabCases.findIndex(v=>v.id===labCase);selectLabCase(allLabCases[(i+delta+allLabCases.length)%allLabCases.length].id);}
$('lab-prev').onclick=()=>stepLabCase(-1);$('lab-next').onclick=()=>stepLabCase(1);
$('lab-camera').onclick=()=>{rotation=0;updateCameraAngle();labClear();labCamera();render();};
$('lab-tunnels').onchange=e=>{roadLevel=e.target.checked?-1:0;render();};
for(const key of ['roads','buildings','traffic','vegetation']){
 $('lab-layer-'+key).onchange=e=>{labSettings[key]=e.target.checked;render();};
}
for(const [key,id] of [['roadDetail','lab-road-detail'],['buildingDetail','lab-building-detail']]){
 $(id).onchange=e=>{labSettings[key]=e.target.value;render();};
}
function updateSpatialInfo(){
 const active=spatialActive();$('lab-grid-size').disabled=!active;$('lab-grid-lines').disabled=!active;$('lab-occupancy').disabled=!active&&!focusedLab();$('lab-occupancy-legend').hidden=!active||!labSettings.occupancy;
 if(!active){$('lab-resolution-info').textContent=focusedLab()?'Native geometry · no road grid · fixed noon · simulation disabled':'Spatial resolution is tested in spatial-v1. Normal city road anchors remain 4 × 4.';return;}
 const s=spatialStudy();$('lab-resolution-info').textContent=s.divisions+' × '+s.divisions+' per parcel · '+s.cellCount.toLocaleString()+' microcells · '+s.faces.length.toLocaleString()+' triangles · mean anchor deviation '+s.roadError.toFixed(3)+' parcels · '+s.occupancy.roadCells+' road cells · '+s.occupancy.buildingCells+' building cells · '+s.occupancy.conflictCells+' conflicting cells · '+s.occupancy.sharedParcels+' shared parcels without conflicts';
}
$('lab-grid-size').onchange=e=>{labSettings.divisions=Number(e.target.value);updateSpatialInfo();render();};
$('lab-grid-lines').onchange=e=>{labSettings.grid=e.target.checked;render();};
$('lab-occupancy').onchange=e=>{labSettings.occupancy=e.target.checked;updateSpatialInfo();render();};
function benchKey(){return JSON.stringify([labCase,rotation,zoom,pan,w,h,labSettings,state.minute,paused,$('lab-tunnels').checked]);}
$('lab-benchmark').onclick=async()=>{
 if(!labSession)return;
 paused=true;$('pause').textContent='Resume';labClear();labCamera();render();
 const session=labSession,key=benchKey(),button=$('lab-benchmark'),status=$('lab-benchmark-result');
 button.disabled=true;status.textContent='Measuring 24 redraws…';
 const times=[],stamps=[];let cancelled=false;
 try{
  for(let i=0;i<27;i++){
   const stamp=await new Promise(resolve=>requestAnimationFrame(resolve));
   if(labSession!==session||benchKey()!==key){cancelled=true;break;}
   const start=performance.now();render();const elapsed=performance.now()-start;
   if(i>=3){times.push(elapsed);stamps.push(stamp);}
  }
  if(cancelled){status.textContent='Measurement cancelled: scene changed.';return;}
  const sorted=[...times].sort((a,b)=>a-b),p95=sorted[Math.ceil(sorted.length*.95)-1],mean=times.reduce((a,b)=>a+b,0)/times.length;
  const fps=1000*(stamps.length-1)/(stamps.at(-1)-stamps[0]);
  status.textContent=(spatialActive()?labSettings.divisions+' × '+labSettings.divisions+' grid · ':'')+canvas.width+' × '+canvas.height+' pixels · '+fps.toFixed(1)+' redraw FPS · '+mean.toFixed(2)+' ms CPU avg · '+p95.toFixed(2)+' ms CPU p95';
 }finally{button.disabled=false;}
};
// Prepare a real PNG file before the user presses Share, so the native
// share sheet is invoked within that second, direct user gesture.
let captureFile=null,captureUrl=null;
function clearCapture(){
 if(captureUrl)URL.revokeObjectURL(captureUrl);
 captureUrl=null;captureFile=null;$('lab-preview').removeAttribute('src');$('lab-download').removeAttribute('href');$('lab-share').disabled=true;
}
$('lab-capture').onclick=()=>{
 const png=labCapture();if(!png)return;
 clearCapture();
 const bytes=Uint8Array.from(atob(png.split(',')[1]),c=>c.charCodeAt(0));
 captureFile=new File([bytes],labFilename(),{type:'image/png'});
 captureUrl=URL.createObjectURL(captureFile);
 $('lab-preview').src=captureUrl;$('lab-download').href=captureUrl;$('lab-download').download=captureFile.name;
 $('lab-capture-name').textContent=captureFile.name;
 let supported=false;try{supported=!!navigator.share&&!!navigator.canShare?.({files:[captureFile]});}catch{}
 $('lab-share').hidden=!supported;$('lab-share').disabled=!supported;
 $('lab-capture-status').textContent=supported?'Share the PNG or press and hold the image to save it.':'Download the PNG, or press and hold the image to save or share it. If downloads are blocked, open CitySim in Safari.';
 $('lab-export').showModal();
};
$('lab-share').onclick=async()=>{
 if(!captureFile)return;
 try{await navigator.share({files:[captureFile]});$('lab-capture-status').textContent='Share sheet completed.';}
 catch(e){if(e.name!=='AbortError')$('lab-capture-status').textContent='Sharing unavailable. Press and hold the image, or open CitySim in Safari to save it.';}
};
$('lab-export-close').onclick=()=>$('lab-export').close();
$('lab-export').addEventListener('close',clearCapture);
const labBaselines=new Map();
const labBaselineKey=()=>labFixture()+':'+labCase+':'+$('lab-tunnels').checked+':'+rotation+(focusedLab()?':'+JSON.stringify([labSettings.roads,labSettings.buildings,labSettings.roadDetail,labSettings.buildingDetail,labSettings.occupancy,graphDiagnostic,laneDiagnostic]):'');
let baselineDb=null;
function openBaselineDb(){
 if(!baselineDb)baselineDb=new Promise((resolve,reject)=>{const request=indexedDB.open('citysim-lab-references',1);request.onupgradeneeded=()=>request.result.createObjectStore('captures');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
 return baselineDb;
}
async function baselineStorage(key,value){
 const db=await openBaselineDb();return new Promise((resolve,reject)=>{const tx=db.transaction('captures',value?'readwrite':'readonly'),store=tx.objectStore('captures'),req=value?store.put(value,key):store.get(key);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
function cacheBaseline(key,value){labBaselines.delete(key);labBaselines.set(key,value);if(labBaselines.size>12)labBaselines.delete(labBaselines.keys().next().value);}
async function comparePixels(key,baseline){
 const output=$('lab-difference');output.textContent='';
 if(!baseline)return;
 const a=$('lab-reference'),b=$('lab-current');
 try{await Promise.all([a.decode(),b.decode()]);if(key!==labBaselineKey()||a.src!==baseline.png)return;
  if(a.naturalWidth!==b.naturalWidth||a.naturalHeight!==b.naturalHeight){output.textContent='Different image dimensions · visual comparison only';return;}
  const tmp=document.createElement('canvas');tmp.width=a.naturalWidth;tmp.height=a.naturalHeight;
  const c=tmp.getContext('2d',{willReadFrequently:true});c.drawImage(a,0,0);const prev=c.getImageData(0,0,tmp.width,tmp.height).data;c.clearRect(0,0,tmp.width,tmp.height);c.drawImage(b,0,0);const curr=c.getImageData(0,0,tmp.width,tmp.height).data;
  let different=0;for(let i=0;i<curr.length;i+=4)if(Math.max(Math.abs(prev[i]-curr[i]),Math.abs(prev[i+1]-curr[i+1]),Math.abs(prev[i+2]-curr[i+2]),Math.abs(prev[i+3]-curr[i+3]))>12)different++;
  output.textContent=(100*different/(curr.length/4)).toFixed(3)+'% changed pixels · RGB/alpha threshold 12 · not a bug verdict';
 }catch{output.textContent='Pixel comparison unavailable';}
}
function showLabBaseline(){
 const key=labBaselineKey(),baseline=labBaselines.get(key);
 if(labReferenceUrl){URL.revokeObjectURL(labReferenceUrl);labReferenceUrl=null;}
 const img=$('lab-reference');img.hidden=!baseline;
 if(baseline)img.src=baseline.png;else img.removeAttribute('src');
 $('lab-reference-label').textContent=baseline?.name||'No reference for this case';
 if(focusedLab()){
  comparePixels(key,baseline);
  if(!baseline)baselineStorage(key).then(value=>{if(value&&!labBaselines.has(key)){cacheBaseline(key,value);if(labBaselineKey()===key&&$('lab-comparison').open)showLabBaseline();}}).catch(()=>{});
 }
}
$('lab-compare').onclick=()=>{const png=labCapture();if(!png)return;$('lab-current').src=png;$('lab-current-label').textContent=labFilename();showLabBaseline();$('lab-comparison').showModal();};
$('lab-pin').onclick=()=>{
 const png=$('lab-current').src;if(!png)return;
 // Bound memory use: a reference per case, at most eight cases.
 const key=labBaselineKey(),value={png,name:$('lab-current-label').textContent+' · pinned'};cacheBaseline(key,value);showLabBaseline();
 if(focusedLab())baselineStorage(key,value).then(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · saved locally';}).catch(()=>{if(labBaselineKey()===key)$('lab-reference-label').textContent=value.name+' · session only (storage unavailable)';});
};
$('lab-close').onclick=()=>$('lab-comparison').close();
$('lab-reference-file').onchange=e=>{
 const file=e.target.files?.[0];if(!file||!file.type.startsWith('image/'))return;
 const key=labBaselineKey(),reader=new FileReader();
 if(file.size>15*1024*1024){$('lab-reference-label').textContent='Reference exceeds 15 MB';return;}
 reader.onload=()=>{const value={png:String(reader.result),name:file.name};cacheBaseline(key,value);if(focusedLab())baselineStorage(key,value).catch(()=>{});if(labBaselineKey()===key)showLabBaseline();};
 reader.readAsDataURL(file);e.target.value='';
};
canvas.style.cursor='pointer';
function animate(now){
 const dt=lastFrame===null?0:Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!paused&&!focusedLab()){
  const result=advanceTime(state,dt*speed*1440/DAY_SECONDS);
  if(result.changed){refresh();}
  else if(now-lastPaint>=1000/30&&trafficPool.total){lastPaint=now;render();}
  if(now-lastClockPaint>=200){lastClockPaint=now;updateClock();if(tool==='inspect'&&inspectOpen&&selected)updateInspector(cityStatsCache);if(overlay!=='none'&&!trafficPool.total)render();}
 }
 requestAnimationFrame(animate);
}
syncNativeRoadButtons();resize();if(nativeFocus){enterLab();}else{refresh();if(legacyRoadEditing&&labQuery.get('lab')==='structures'){enterLab();selectLabCase('p1-overview');}}requestAnimationFrame(animate);
