// Initial approach design: straight, constant-grade ramp from flat dry
// land to an existing sealed tunnel endpoint. Read-only until the world
// mesh supports boundary-conforming open cuts and retaining walls.
import {reconcileRoadTopology,createRoadGraph} from './road-graph.mjs';
import {roadRuntime} from './road-runtime.mjs';
import {roadConflicts} from './road-clearance.mjs';
import {makeNativeVerticalProfile} from './road-vertical.mjs';
import {tunnelVolume,TUNNEL_COVER,tunnelAccessCut} from './road-tunnel-geometry.mjs';
import {inspectTerrainEarthwork} from './world-terrain-volume.mjs';
import {nativeWorldVolumes} from './world-volumes.mjs';
import {NATIVE_ROAD_RESERVE,convexFootprintsOverlap,parcelPolygon} from './construction-space.mjs';
import {worldPolygonBounds} from './world-space.mjs';
const EPS=1e-8;
export function planNativeTunnelApproach(state,ground,target,{build=false}={}){
 const fail=(error,details={})=>({error,cost:0,...details});
 const runtime=roadRuntime(state)||reconcileRoadTopology({...state}),graph=runtime.graph,data=graph.serialize();
 const nodes=new Map(data.nodes.map(n=>[n.id,n])),links=state.roadTopology?.nativeLinks||[];
 const a=typeof ground==='string'?nodes.get(ground):ground,b=nodes.get(target);
 const ends=links.filter(e=>e.profile==='tunnel'&&(e.from===target||e.to===target));
 if(!a||!b||ends.length!==1||![a.x,a.y,a.z].every(Number.isFinite))return fail('Choose a ground point and an existing terminal tunnel node');
 const tunnel=ends[0],other=tunnel.from===target?tunnel.points[3]:tunnel.points[0],L=Math.hypot(b.x-a.x,b.y-a.y),D=Math.hypot(other.x-b.x,other.y-b.y);
 if(L<.25||D<.25||a.z-b.z<TUNNEL_COVER+.45-EPS)return fail('Approach needs sufficient descent');
 const ux=(b.x-a.x)/L,uy=(b.y-a.y)/L;
 if((other.x-b.x)*ux+(other.y-b.y)*uy<D-EPS)return fail('Approach must meet the tunnel in a straight continuation');
 const profile=makeNativeVerticalProfile(a,b);
 if(profile.error)return fail(profile.error);
 const bore=tunnelVolume(tunnel.points),r=Math.hypot(bore.polygon[0].x-tunnel.points[0].x,bore.polygon[0].y-tunnel.points[0].y)/Math.SQRT2;
 const end=L-r,drop=a.z-b.z,grade=drop/L;
 const portalDistance=(TUNNEL_COVER+.45)/grade;
 if(portalDistance>=end-EPS)return fail('Not enough covered transition before the tunnel bore');
 const strip=(lo,hi)=>[[lo,-r],[hi,-r],[hi,r],[lo,r]].map(([u,v])=>({x:a.x+u*ux-v*uy,y:a.y+u*uy+v*ux}));
 const polygon=strip(0,end),bounds=worldPolygonBounds(polygon);
 const base=inspectTerrainEarthwork(state,{polygon,level:a.z});
 if(base.error)return fail(base.error);
 if(base.wetArea>EPS||Math.abs(base.minHeight-a.z)>EPS||Math.abs(base.maxHeight-a.z)>EPS)return fail('Approach needs a dry, level construction strip');
 const floor={level:a.z-.15+grade*(ux*a.x+uy*a.y),gradeX:-grade*ux,gradeY:-grade*uy};
 const openPolygon=strip(0,portalDistance),coveredPolygon=strip(portalDistance,end);
 const open=inspectTerrainEarthwork(state,{polygon:openPolygon,...floor});
 const covered=inspectTerrainEarthwork(state,{polygon:coveredPolygon,...floor});
 if(open.error||covered.error)return fail(open.error||covered.error);
 // Covered segment excavates a constant .60-high bore; open segment
 // removes material down to the inclined floor. Existing bore end cap is
 // excluded from the new work so no excavation is charged twice.
 const cut=open.cut,coveredVolume=covered.footprintArea*.60;
 const reservation={polygon,zMin:b.z-.15,zMax:a.z+.01};
 const groundId=typeof ground==='string'?ground:null;
 const ignore=[tunnel.id,tunnel.id+':bore',...links.filter(e=>!e.profile&&groundId&&(e.from===groundId||e.to===groundId)).map(e=>e.id)];
 const blockers=nativeWorldVolumes(state).queryPrism({...reservation,ignore});
 if(blockers.length)return fail('Approach intersects occupied world volume',{blockers});
 for(let y=Math.floor(bounds.yMin);y<Math.ceil(bounds.yMax);y++)for(let x=Math.floor(bounds.xMin);x<Math.ceil(bounds.xMax);x++){
  const t=state.tiles[y*state.size+x];
  if(t&&(t.kind||t.zone||t.urbanOwner!==undefined||t.wallEast||t.wallSouth||t.overpass)&&convexFootprintsOverlap(polygon,parcelPolygon(x,y)))return fail('Approach intersects protected surface land');
 }
 try{
  const candidate=createRoadGraph(data),from=groundId||'tunnel-approach-preview-node',id='tunnel-approach-preview';
  if(!groundId)candidate.addNode(a,from);
  candidate.addEdge(from,target,{id,kind:'citystreet',width:2*NATIVE_ROAD_RESERVE-.16,controls:profile.points.slice(1,3)});
  if(roadConflicts(candidate,id,{radiusForEdge:e=>links.some(v=>v.id===e.id)||e.id===id?NATIVE_ROAD_RESERVE:e.width/2+.08}).length)return fail('Approach conflicts with an existing road');
 }catch(err){return fail('Cannot validate approach: '+err.message);}
 if(build){
  const cut=tunnelAccessCut(profile.points);
  if(!cut||!state.worldTerrain)return fail('Invalid dry portal cut');
  if(links.some(e=>e.profile==='tunnel-access'&&e.to===target))return fail('Tunnel endpoint already has access');
  const work=inspectTerrainEarthwork(state,{polygon:cut.polygon,level:cut.level,gradeX:cut.gradeX,gradeY:cut.gradeY});
  if(work.error)return fail(work.error);
  if(b.z-.15<work.waterLevel-EPS||work.wetArea>EPS)return fail('Portal requires drainage; only dry access supported');
  if(work.minDelta< -EPS||work.cut<=EPS)return fail('Portal requires a cut without fill');
  const topology=state.roadTopology;
  if(!topology||links.length>=2048||(!groundId&&(topology.freeNodes||[]).length>=4096)||!Number.isSafeInteger(topology.nextId)||topology.nextId>=Number.MAX_SAFE_INTEGER-2)return fail('Native network capacity reached');
  let nextId=topology.nextId;const freeNodes=[],from=groundId||'rn:'+nextId++;
  if(!groundId)freeNodes.push({id:from,x:a.x,y:a.y,z:a.z});
  const id='re:'+nextId++,cost=Math.ceil(L*100+work.cut*30);
  if(!Number.isFinite(state.money)||state.money<cost)return fail('Not enough funds');
  return {error:null,id,from,to:target,points:profile.points,cost,freeNodes,nextId,nextLinks:[...links,{id,from,to:target,kind:'citystreet',points:profile.points,profile:'tunnel-access'}],junctions:[],newIds:[id],portal:{x:a.x+(b.x-a.x)*cut.portalT,y:a.y+(b.y-a.y)*cut.portalT,z:b.z},cut:work.cut,openPolygon:cut.polygon,requiresDrainage:false};
 }
 const cost=Math.ceil(L*100+cut*30+coveredVolume*75);
 if(!Number.isFinite(state.money)||state.money<cost)return fail('Not enough funds');
 return {error:null,previewOnly:true,points:profile.points,grade,portal:{x:a.x+portalDistance*ux,y:a.y+portalDistance*uy,z:a.z-portalDistance*grade},openPolygon,coveredPolygon,cut,coveredVolume,cost,requiresDrainage:b.z-.15<base.waterLevel};
}
