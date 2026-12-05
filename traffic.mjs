// Daily routines are deterministic from the citizen identity and current assigned roads.
export const MAX_VISIBLE_CARS=96;
export const DAY_SECONDS=72;
const palette=['#e8d6a7','#b8d5e1','#dc9f88','#e5e6db','#93a9b4','#c8b6d6'];
export const roadTypes={
 road:{name:"Local road",cost:15,capacity:3,intersection:2,minutes:14,color:"#81897e",density:1},
 street:{name:"Main street",cost:30,capacity:6,intersection:4,minutes:10,color:"#697a78",density:2},
 avenue:{name:"Avenue",cost:55,capacity:12,intersection:8,minutes:7,color:"#53686e",density:3},
 citystreet:{name:"Street",cost:15,capacity:6,intersection:4,minutes:10,color:"#5c686a",density:3},
 highway:{name:"Highway",cost:60,capacity:20,intersection:14,minutes:4,color:"#454e55",density:0}
};
export function roadClass(tile){return Object.hasOwn(roadTypes,tile?.roadType)?tile.roadType:"road";}
export function isRoadTool(kind){return Object.hasOwn(roadTypes,kind);}
export const isHighway=t=>t?.kind==="road"&&roadClass(t)==="highway";
// An access edge has no separate construction tool or stored ramp type.
export function roadTransition(from,to){
 if(isHighway(from)&&!isHighway(to))return "exit";
 if(!isHighway(from)&&isHighway(to))return "entry";
 return "through";
}
export function roadEdgeMinutes(state,a,b){
 const p=roadPoint(state,a),q=roadPoint(state,b),from=state?.tiles?.[a],to=state?.tiles?.[b];
 const mixed=roadTransition(from,to)!=="through";
 return (mixed?Math.max(roadTypes[roadClass(from)].minutes,roadTypes[roadClass(to)].minutes)+2:roadTypes[roadClass(to)].minutes)*Math.hypot(q.x-p.x,q.y-p.y);
}
// Orthogonal road contacts remain automatic. Diagonal contacts must be
// explicitly built in both directions; mere corner contact never connects.
export const roadDeck=t=>Number.isInteger(t?.roadDeck)?t.roadDeck:(t?.elevation||0);
export const raisedRoad=t=>t?.kind==="road"&&roadDeck(t)>(t.elevation||0);
export const buriedRoad=t=>t?.kind==="road"&&roadDeck(t)<(t.elevation||0);
export const separatedRoad=t=>raisedRoad(t)||buriedRoad(t);
export const MAX_GRADE_SPAN=8;
export function roadNeighbors(state,k,N=state.size||Math.sqrt(state.tiles?.length||576)){
 const t=state.tiles?.[k];if(t?.kind!=="road")return [];
 const x=k%N,y=Math.floor(k/N),out=[];
 for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
  const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;
  const j=ny*N+nx,other=state.tiles[j];if(other?.kind!=="road")continue;
  if(separatedRoad(t)||separatedRoad(other)||isHighway(t)||isHighway(other))continue;
  if(dx&&dy&&(!t.roadLinks?.includes(dx+","+dy)||!other.roadLinks?.includes(-dx+","+-dy)))continue;
  out.push(j);
 }
 for(const pair of t.gradeLinks||[]){
  if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isInteger))continue;
  const [dx,dy]=pair,nx=x+dx,ny=y+dy,d=Math.max(Math.abs(dx),Math.abs(dy));
  if(!d||d>MAX_GRADE_SPAN||d>1&&dx&&dy||nx<0||ny<0||nx>=N||ny>=N)continue;
  const j=ny*N+nx,other=state.tiles[j];
  if(other?.kind==="road"&&other.gradeLinks?.some(p=>p[0]===-dx&&p[1]===-dy)&&!out.includes(j))out.push(j);
 }
 return out;
}
// Recognize small, explicitly connected diagonal street rings, not ordinary
// rectangular city blocks. An empty island and three approaches are required.
const roundaboutPatterns=[
 [[1,0],[2,1],[1,2],[0,1]],
 [[1,0],[2,0],[3,0],[4,1],[4,2],[4,3],[3,4],[2,4],[1,4],[0,3],[0,2],[0,1]]
];
export function detectRoundabouts(state,N=state?.size||Math.sqrt(state?.tiles?.length||576)){
 const result=new Map();if(!state?.tiles)return result;
 for(let k=0;k<state.tiles.length;k++){
  const top=state.tiles[k];if(top?.kind!=="road"||isHighway(top)||separatedRoad(top)||!top.roadLinks?.length||result.has(k))continue;
  const ox=k%N-1,oy=Math.floor(k/N);
  for(const pattern of roundaboutPatterns){
   const extent=pattern.length===4?2:4;
   if(ox<0||oy<0||ox+extent>=N||oy+extent>=N)continue;
   const nodes=pattern.map(([x,y])=>(oy+y)*N+ox+x),set=new Set(nodes),deck=roadDeck(top);
   if(nodes.some(j=>{const v=state.tiles[j];return v?.kind!=="road"||isHighway(v)||isOneWay(v)||separatedRoad(v)||roadDeck(v)!==deck||result.has(j);}))continue;
   const cx=ox+extent/2,cy=oy+extent/2;
   let clear=true;
   for(let y=oy+1;y<oy+extent;y++)for(let x=ox+1;x<ox+extent;x++){
    const j=y*N+x,v=state.tiles[j];if(!set.has(j)&&(v.kind||v.zone||v.urbanOwner!==undefined||v.terrain==="water"))clear=false;
   }
   if(!clear)continue;
   const approaches=new Set(),records=[];
   for(let i=0;i<nodes.length;i++){
    const j=nodes[i],prev=nodes[(i+nodes.length-1)%nodes.length],next=nodes[(i+1)%nodes.length],links=roadNeighbors(state,j,N);
    if(!links.includes(prev)||!links.includes(next)||links.some(l=>set.has(l)&&l!==prev&&l!==next)){clear=false;break;}
    const external=links.filter(l=>!set.has(l)),jx=j%N-cx,jy=Math.floor(j/N)-cy;
    if(external.some(l=>isHighway(state.tiles[l])||separatedRoad(state.tiles[l])||((l%N-cx)*jx+(Math.floor(l/N)-cy)*jy)<=jx*jx+jy*jy)){clear=false;break;}
    for(const l of external)approaches.add(l);
    // Counterclockwise circulation in map coordinates (right-hand traffic).
    records.push([j,{id:nodes[0],next:prev,previous:next,external,cx,cy,size:nodes.length}]);
   }
   if(clear&&approaches.size>=3){for(const [j,record] of records)result.set(j,record);break;}
  }
 }
 return result;
}
export function validRoadFlow(flow){
 return !!flow&&Array.isArray(flow.in)&&Array.isArray(flow.out)&&[flow.in,flow.out].every(v=>v.length===2&&v.every(n=>Number.isInteger(n)&&Math.abs(n)<=1)&&(v[0]||v[1]));
}
export const orientedProfile=key=>['street-oneway','avenue-oneway','avenue-asymmetric'].includes(key);
export function isOneWay(tile){return tile?.kind==='road'&&['street-oneway','avenue-oneway'].includes(tile.roadProfile)&&validRoadProfile(tile.roadType,tile.roadProfile)&&validRoadFlow(tile.roadFlow);}
export function allowedRoadDirection(state,a,b,N=state.size||Math.sqrt(state.tiles.length)){
 const p=state.tiles[a],q=state.tiles[b],dx=Math.sign(b%N-a%N),dy=Math.sign(Math.floor(b/N)-Math.floor(a/N));
 const same=v=>v[0]===dx&&v[1]===dy,opposite=v=>v[0]===-dx&&v[1]===-dy;
 if(isOneWay(p)&&(opposite(p.roadFlow.in)||opposite(p.roadFlow.out)))return false;
 if(isOneWay(q)&&(opposite(q.roadFlow.in)||opposite(q.roadFlow.out)))return false;
 // On the same one-way corridor the explicit path controls direction.
 // Perpendicular side streets remain legal entrances and exits.
 if(isOneWay(p)&&isOneWay(q)&&(!same(p.roadFlow.out)||!same(q.roadFlow.in)))return false;
 return true;
}
export function drivingNeighbors(state,k,N=state.size||Math.sqrt(state.tiles?.length||576),roundabouts=detectRoundabouts(state,N)){
 const ring=roundabouts.get(k),links=roadNeighbors(state,k,N);
 return links.filter(j=>(!ring||j!==ring.previous)&&allowedRoadDirection(state,k,j,N));
}
// Legacy anchors [x,y] are always quarter-parcel coordinates. New
// eighth-parcel anchors explicitly encode their resolution [x,y,8].
export const ROAD_SUBDIVISIONS=4;
export const ROAD_PRECISIONS=Object.freeze([4,8]);
export function anchorDivisions(a){return a?.length===3?a[2]:ROAD_SUBDIVISIONS;}
export function validRoadAnchor(a){if(!Array.isArray(a)||![2,3].includes(a.length))return false;const n=anchorDivisions(a);return ROAD_PRECISIONS.includes(n)&&a.slice(0,2).every(v=>Number.isInteger(v)&&v>=0&&v<n);}
export function anchorOffset(a,axis){return validRoadAnchor(a)?(a[axis]+.5)/anchorDivisions(a):.5;}
export function encodeRoadAnchor(x,y,n=4){return n===4?[x,y]:[x,y,n];}
export function roadPoint(state,k,N=state?.size||Math.sqrt(state?.tiles?.length||576)){
 const a=state?.tiles?.[k]?.roadAnchor;
 return {x:k%N+anchorOffset(a,0),y:Math.floor(k/N)+anchorOffset(a,1)};
}
// Stable geometric edge identity is independent of the parcels crossed.
 // Endpoint node IDs remain legacy parcel IDs until the graph migration.
export function roadSegmentRecord(state,u,v,N=state.size||Math.sqrt(state.tiles.length)){
 const a=Math.min(u,v),b=Math.max(u,v),from=state.tiles[a],to=state.tiles[b];
 if(a===b||from?.kind!=='road'||to?.kind!=='road')return null;
 return {id:a+':'+b,a,b,start:roadPoint(state,a,N),end:roadPoint(state,b,N),
  deckStart:roadDeck(from),deckEnd:roadDeck(to),type:roadClass(from),endType:roadClass(to),
  anchored:validRoadAnchor(from.roadAnchor)||validRoadAnchor(to.roadAnchor)};
}
// Clip a centerline against a parcel or expanded parcel. Return the
// interval on the original edge, without creating any routing nodes.
export function clipRoadSegment(segment,x,y,padding=0){
 const {start,end}=segment,dx=end.x-start.x,dy=end.y-start.y;
 let lo=0,hi=1;
 for(const [p,q] of [[-dx,start.x-x+padding],[dx,x+1+padding-start.x],[-dy,start.y-y+padding],[dy,y+1+padding-start.y]]){
  if(Math.abs(p)<1e-12){if(q<0)return null;continue;}
  const r=q/p;if(p<0)lo=Math.max(lo,r);else hi=Math.min(hi,r);
  if(lo>hi)return null;
 }
 const point=t=>({x:start.x+dx*t,y:start.y+dy*t,deck:segment.deckStart+(segment.deckEnd-segment.deckStart)*t});
 return {from:lo,to:hi,start:point(lo),end:point(hi)};
}
// Circular minor arcs: the radius is in world parcels, not screen pixels.
export function spatialArcGeometry(a,b,radius,bend=1){
 const dx=b.x-a.x,dy=b.y-a.y,chord=Math.hypot(dx,dy);
 if(!Number.isFinite(radius)||radius<.25||chord<1e-9||radius<chord/2-1e-9||![1,-1].includes(bend))return null;
 const half=chord/2,h=Math.sqrt(Math.max(0,radius*radius-half*half)),nx=-dy/chord,ny=dx/chord;
 const center={x:(a.x+b.x)/2-bend*nx*h,y:(a.y+b.y)/2-bend*ny*h};
 const angle=Math.atan2(a.y-center.y,a.x-center.x),sweep=-bend*2*Math.asin(Math.min(1,half/radius)),length=radius*Math.abs(sweep);
 const steps=Math.max(8,Math.ceil(length/.065),Math.ceil(Math.abs(sweep)/.06));
 const points=Array.from({length:steps+1},(_,i)=>{const u=i/steps,t=angle+sweep*u;return {x:center.x+radius*Math.cos(t),y:center.y+radius*Math.sin(t)};});
 points[0]={x:a.x,y:a.y};points[steps]={x:b.x,y:b.y};
 return {center,radius,bend,angle,sweep,length,points};
}
export function spatialEdgePoints(edge){if(edge.arcGeometry)return edge.arcGeometry.points;if(edge.endGeometry){const n=Math.max(8,Math.ceil(edge.length/.12));return Array.from({length:n+1},(_,i)=>({x:edge.start.x+(edge.end.x-edge.start.x)*i/n,y:edge.start.y+(edge.end.y-edge.start.y)*i/n}));}return [edge.start,edge.end];}
export function spatialEdgeDistance(p,edge){const points=spatialEdgePoints(edge);let best=Infinity;for(let i=1;i<points.length;i++)best=Math.min(best,spatialPointDistance(p,points[i-1],points[i]));return best;}
// Profiles for the independent graph. Widths are in world parcels.
export const spatialRoadProfiles=Object.freeze({
 'local':{type:'road',name:'Local road',lanesForward:1,lanesBackward:1,median:'none',laneWidth:.145,shoulder:.045,medianWidth:0},
 'street-2':{type:'citystreet',name:'Street · 2 lanes',lanesForward:1,lanesBackward:1,median:'none',laneWidth:.20,shoulder:.07,medianWidth:0},
 'avenue-3':{type:'avenue',name:'Avenue · 2+1 lanes',lanesForward:2,lanesBackward:1,median:'painted',laneWidth:.18,shoulder:.07,medianWidth:.04},
 'avenue-4':{type:'avenue',name:'Avenue · 4 lanes',lanesForward:2,lanesBackward:2,median:'painted',laneWidth:.18,shoulder:.07,medianWidth:.04},
 'avenue-concrete':{type:'avenue',name:'Avenue · concrete median',lanesForward:2,lanesBackward:2,median:'physical',laneWidth:.18,shoulder:.07,medianWidth:.16},
 'avenue-green':{type:'avenue',name:'Boulevard · planted median',lanesForward:2,lanesBackward:2,median:'green',laneWidth:.18,shoulder:.07,medianWidth:.26},
 'highway-4':{type:'highway',name:'Highway · 4 lanes',lanesForward:2,lanesBackward:2,median:'painted',laneWidth:.19,shoulder:.09,medianWidth:.04},
 'highway-6':{type:'highway',name:'Highway · 6 lanes',lanesForward:3,lanesBackward:3,median:'painted',laneWidth:.19,shoulder:.09,medianWidth:.04}
});
// Fictional city speed policy; the map uses a compressed gameplay clock.
export const spatialSpeedDefaults=Object.freeze({road:30,street:40,citystreet:40,avenue:60,highway:100});
export function spatialDefaultSpeed(profile,endProfile=null){
 const a=spatialRoadProfiles[profile],b=endProfile?spatialRoadProfiles[endProfile]:a;
 return a&&b?Math.min(spatialSpeedDefaults[a.type],spatialSpeedDefaults[b.type]):null;
}
const spatialDefaultProfile={road:'local',street:'street-2',citystreet:'street-2',avenue:'avenue-4',highway:'highway-4'};
export function spatialProfileGeometry(key,forward=true,backward=true){
 const p=spatialRoadProfiles[key];if(!p||!forward&&!backward)return null;
 const lanes=p.lanesForward+p.lanesBackward,lanesForward=forward?(backward?p.lanesForward:lanes):0,lanesBackward=backward?(forward?p.lanesBackward:lanes):0;
 const medianWidth=forward&&backward?p.medianWidth:0,median=forward&&backward?p.median:'none',asphaltHalfWidth=(lanes*p.laneWidth+medianWidth)/2,halfWidth=asphaltHalfWidth+p.shoulder;
 // Offsets from left to right in the normal of the construction direction.
 const divider=-asphaltHalfWidth+lanesBackward*p.laneWidth;
 const markings=[];
 for(let i=1;i<lanesBackward;i++)markings.push(-asphaltHalfWidth+i*p.laneWidth);
 for(let i=1;i<lanesForward;i++)markings.push(divider+medianWidth+i*p.laneWidth);
 return {...p,key,lanesForward,lanesBackward,median,medianWidth,asphaltHalfWidth,halfWidth,divider,markings};
}
// Cross sections of a taper use smoothstep along the original segment.
// Route edges remain indivisible; tapered roads cannot be split yet.
export function spatialTransitionMinLength(a,b){
 return Math.max(.75,4*Math.abs(a.halfWidth-b.halfWidth),.35*Math.abs(a.lanesForward+a.lanesBackward-b.lanesForward-b.lanesBackward));
}
export function spatialSection(edge,t){
 const a=edge.geometry,b=edge.endGeometry??a,u=Math.max(0,Math.min(1,t)),v=u*u*(3-2*u),mix=(x,y)=>x+(y-x)*v;
 return {halfWidth:mix(a.halfWidth,b.halfWidth),asphaltHalfWidth:mix(a.asphaltHalfWidth,b.asphaltHalfWidth),divider:mix(a.divider,b.divider),medianWidth:mix(a.medianWidth,b.medianWidth),median:u<.5?a.median:b.median};
}
function spatialMarkOffsets(p,side){
 const count=side===1?p.lanesForward:p.lanesBackward,origin=side===1?p.divider+p.medianWidth:p.divider;
 return Array.from({length:Math.max(0,count-1)},(_,i)=>origin+side*(i+1)*p.laneWidth);
}
export function spatialMarkTracks(edge){
 const a=edge.geometry,b=edge.endGeometry??a,tracks=[];
 for(const side of [-1,1]){
  const x=spatialMarkOffsets(a,side),y=spatialMarkOffsets(b,side);
  for(let i=0;i<Math.max(x.length,y.length);i++)tracks.push({start:x[i]??side*a.asphaltHalfWidth,end:y[i]??side*b.asphaltHalfWidth});
 }
 if(a.lanesForward&&a.lanesBackward&&!a.medianWidth&&b.lanesForward&&b.lanesBackward&&!b.medianWidth)tracks.push({start:a.divider,end:b.divider});
 return tracks;
}
export function spatialEdgeHalfWidth(edge){return Math.max(edge.geometry.halfWidth,edge.endGeometry?.halfWidth??0);}
// Experimental geometry-first graph. IDs are explicit, not parcel IDs.
// Geometric contact never creates a link; only declared edges do.
export function createSpatialRoadGraph(nodes,edges){
 const byId=new Map(),adjacency=new Map(),segments=new Map(),parcels=new Map();
 for(const node of nodes){
  const {id,x,y,deck=0}=node;
  if(typeof id!=='string'||!id||byId.has(id)||![x,y,deck].every(Number.isFinite))throw Error('Invalid spatial road node');
  byId.set(id,{id,x,y,deck});adjacency.set(id,[]);
  const key=Math.floor(x)+','+Math.floor(y);
  if(!parcels.has(key))parcels.set(key,[]);parcels.get(key).push(id);
 }
 for(const edge of edges){
  const {id,a,b,type='citystreet',forward=true,backward=true}=edge,start=byId.get(a),end=byId.get(b);
  if(typeof id!=='string'||!id||segments.has(id)||!start||!end||a===b||!isRoadTool(type)||typeof forward!=='boolean'||typeof backward!=='boolean'||!forward&&!backward)throw Error('Invalid spatial road segment');
  const profileKey=edge.profile??spatialDefaultProfile[type],profile=spatialProfileGeometry(profileKey,forward,backward);
  if(!profile||profile.type!==type&&!(type==='street'&&profile.type==='citystreet'))throw Error('Invalid spatial road profile');
  const arcGeometry=edge.arc?spatialArcGeometry(start,end,edge.arc.radius,edge.arc.bend):null;
  if(edge.arc&&(!arcGeometry||arcGeometry.radius<=profile.halfWidth))throw Error('Invalid circular road arc');
  const length=arcGeometry?.length??Math.hypot(end.x-start.x,end.y-start.y);
  if(length<1e-9)throw Error('Zero-length spatial road segment');
  const endGeometry=edge.endProfile?spatialProfileGeometry(edge.endProfile,forward,backward):null;
  if(edge.endProfile&&(!endGeometry||arcGeometry||edge.endProfile===profileKey||length<spatialTransitionMinLength(profile,endGeometry)-1e-9))throw Error('Invalid road transition');
  const defaultSpeed=spatialDefaultSpeed(profileKey,edge.endProfile),speedLimit=edge.speedLimit??defaultSpeed;
  if(!Number.isInteger(speedLimit)||speedLimit<10||speedLimit>defaultSpeed||speedLimit%10)throw Error('Invalid spatial speed limit');
  // Retain baseline gameplay travel times, scaling only for posted restrictions.
  const minutes=length*(endGeometry?Math.max(roadTypes[type].minutes,roadTypes[endGeometry.type].minutes):roadTypes[type].minutes)*defaultSpeed/speedLimit;
  const segment={id,a,b,start,end,deckStart:start.deck,deckEnd:end.deck,type,forward,backward,length,minutes,profile:profileKey,geometry:profile,defaultSpeed,speedLimit,...(endGeometry?{endProfile:edge.endProfile,endGeometry}:{}),...(arcGeometry?{arc:{radius:arcGeometry.radius,bend:arcGeometry.bend},arcGeometry}:{})};
  segments.set(id,segment);
  if(forward)adjacency.get(a).push({to:b,id,minutes});
  if(backward)adjacency.get(b).push({to:a,id,minutes});
 }
 return {nodes:byId,segments,adjacency,parcels};
}
// Junction approaches use tangents, not the chord of a curved segment.
function spatialApproach(edge,node){
 const points=spatialEdgePoints(edge),first=edge.a===node,near=first?points[0]:points.at(-1),next=first?points[1]:points.at(-2),len=Math.hypot(next.x-near.x,next.y-near.y),p=first?edge.geometry:edge.endGeometry??edge.geometry;
 return {edge:edge.id,ux:(next.x-near.x)/len,uy:(next.y-near.y)/len,first,incoming:first?edge.backward:edge.forward,outgoing:first?edge.forward:edge.backward,lanes:first?p.lanesBackward:p.lanesForward,geometry:p};
}
export function spatialJunctionControls(graph){
 const byNode=new Map([...graph.nodes.keys()].map(id=>[id,[]]));
 for(const edge of graph.segments.values()){byNode.get(edge.a).push(spatialApproach(edge,edge.a));byNode.get(edge.b).push(spatialApproach(edge,edge.b));}
 const controls=new Map();
 for(const [id,arms] of byNode){
  if(arms.length<3)continue;
  const node=graph.nodes.get(id),score=arm=>roadTypes[graph.segments.get(arm.edge).type].capacity;
  const axes=[0,0];for(const arm of arms){arm.axis=Math.abs(arm.ux)>=Math.abs(arm.uy)?0:1;axes[arm.axis]+=score(arm);}
  const major=axes[1]>axes[0]?1:0,kind=arms.some(v=>graph.segments.get(v.edge).type==='highway')?'priority':arms.length>=4&&Math.max(...arms.map(score))>=6?'signal':'priority';
  for(const arm of arms){
   arm.control=kind==='signal'?'signal':arm.axis===major?'none':graph.segments.get(arm.edge).type==='road'&&arms.some(v=>v.axis===major&&score(v)>=12)&&!arms.some(v=>graph.segments.get(v.edge).type==='highway')?'stop':'yield';
   arm.mount=arm.control==='signal'&&arm.lanes>=2?'overhead':'post';
   if(!arm.incoming){arm.control='none';arm.laneMoves=[];continue;}
   const moves=new Set();
   for(const other of arms){
    if(other.edge===arm.edge||!other.outgoing)continue;
    const dx=-arm.ux,dy=-arm.uy,dot=dx*other.ux+dy*other.uy,cross=dx*other.uy-dy*other.ux;
    const turn=dot>.707?'straight':dot<-.707?'uturn':cross<0?'left':'right';
    if(turn!=='uturn')moves.add(turn);
   }
   const ordered=['left','straight','right'].filter(v=>moves.has(v));
   // Lane 0 is leftmost in the direction of travel.
   arm.laneMoves=Array.from({length:arm.lanes},()=>[]);
   if(arm.lanes===1)arm.laneMoves[0]=ordered;
   else{
    if(moves.has('left'))arm.laneMoves[0].push('left');
    if(moves.has('right'))arm.laneMoves.at(-1).push('right');
    if(moves.has('straight')){
     let free=arm.laneMoves.map((m,i)=>m.length?-1:i).filter(i=>i>=0);
     if(!free.length)free=[arm.lanes-1];
     for(const i of free)arm.laneMoves[i].push('straight');
    }
    for(let i=0;i<arm.lanes;i++)if(!arm.laneMoves[i].length)arm.laneMoves[i]=ordered.slice();
   }
  }
  controls.set(id,{node,arms,major,kind,offset:0});
 }
 return controls;
}
// A movement is legal only if the exit is reachable from at least one
// marked incoming lane. U-turns at controlled junctions are excluded.
// A separate 16-minute compressed cycle for the spatial prototype:
 // two vehicle phases, clearance intervals, then an exclusive walk phase.
export function spatialSignalPhase(control,minute){
 const p=((minute+(control.offset||0))%16+16)%16;
 return p<5?0:p<6?-1:p<11?1:-1;
}
export function spatialPedestrianPhase(control,minute){
 const p=((minute+(control.offset||0))%16+16)%16;
 return p>=12&&p<15?'walk':'stop';
}
export function spatialSignalWait(control,axis,minute){
 const p=((minute+(control.offset||0))%16+16)%16,start=axis===0?0:6;
 return p>=start&&p<start+5?0:(start-p+16)%16;
}
// Crosswalks are derived only at ground-level urban junctions. Exclude
// motorways, curves, tapers and approaches too short for a safe apron.
export function spatialPedestrianCrossings(graph,controls=spatialJunctionControls(graph)){
 const crossings=[];
 for(const [id,control] of controls){
  if(control.node.deck!==0||control.arms.some(a=>a.geometry.type==='highway'))continue;
  const apron=Math.max(.35,...control.arms.map(a=>a.geometry.halfWidth));
  for(const arm of control.arms){
   const edge=graph.segments.get(arm.edge),p=arm.geometry;
   if(!['street','citystreet','avenue'].includes(p.type)||edge.arc||edge.endGeometry||edge.deckStart!==0||edge.deckEnd!==0)continue;
   const distance=apron+.13,depth=.16;
   if(distance+depth+.18>edge.length*.5)continue;
   const painted=p.median==='painted'||p.median==='none';
   const bands=painted?[[-p.asphaltHalfWidth,p.asphaltHalfWidth]]:[[-p.asphaltHalfWidth,p.divider],[p.divider+p.medianWidth,p.asphaltHalfWidth]];
   const side=arm.first?1:-1;
   const stripes=[];
   for(const [lo,hi] of bands)for(let w=lo+.025;w+.035<=hi-.015;w+=.075){
    const point=(d,o)=>({x:control.node.x+arm.ux*d-arm.uy*o*side,y:control.node.y+arm.uy*d+arm.ux*o*side});
    stripes.push([point(distance,w),point(distance,w+.035),point(distance+depth,w+.035),point(distance+depth,w)]);
   }
   const posts=control.kind==='signal'?[-1,1].map(sign=>({x:control.node.x+arm.ux*(distance+.06)-arm.uy*sign*(p.halfWidth+.07),y:control.node.y+arm.uy*(distance+.06)+arm.ux*sign*(p.halfWidth+.07)})):[];
   crossings.push({id:id+':'+arm.edge,node:id,edge:arm.edge,signal:control.kind==='signal',distance,stopDistance:distance+depth+.10,stripes,posts});
  }
 }
 return crossings;
}
export function spatialApproachDelay(control,edge,minute){
 const arm=control?.arms.find(v=>v.edge===edge&&v.incoming);
 if(!arm)return 0;
 if(arm.control==='signal')return spatialSignalWait(control,arm.axis,minute);
 return arm.control==='stop'?1:arm.control==='yield'?.5:0;
}
export function spatialMovementAllowed(control,from,to){
 if(!control)return true;
 const a=control.arms.find(v=>v.edge===from&&v.incoming),b=control.arms.find(v=>v.edge===to&&v.outgoing);
 if(!a||!b||a===b)return false;
 const dot=-a.ux*b.ux-a.uy*b.uy,cross=-a.ux*b.uy+a.uy*b.ux;
 const turn=dot>.707?'straight':dot<-.707?'uturn':cross<0?'left':'right';
 return a.laneMoves.some(m=>m.includes(turn));
}
// Stable IDs and explicit directional edges allow independent nodes in a
// parcel. Dijkstra uses a binary heap rather than scanning all nodes.
export function spatialRoadRoute(graph,start,end){
 if(!graph.nodes.has(start)||!graph.nodes.has(end))return null;
 const distance=new Map([[start,0]]),previous=new Map(),heap=[];
 const less=(a,b)=>a.d<b.d||a.d===b.d&&a.id<b.id;
 function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(!less(v,heap[p]))break;heap[i]=heap[p];i=p;}heap[i]=v;}
 function pop(){const root=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],v))break;heap[i]=heap[j];i=j;}heap[i]=v;}return root;}
 push({id:start,d:0});
 while(heap.length){
  const {id,d}=pop();if(d!==distance.get(id))continue;if(id===end)break;
  for(const edge of graph.adjacency.get(id)){const next=d+edge.minutes;if(next>=(distance.get(edge.to)??Infinity))continue;distance.set(edge.to,next);previous.set(edge.to,{from:id,edge:edge.id});push({id:edge.to,d:next});}
 }
 if(!distance.has(end))return null;
 const nodes=[end],segments=[];for(let at=end;at!==start;){const p=previous.get(at);segments.push(p.edge);at=p.from;nodes.push(at);}
 return {nodes:nodes.reverse(),segments:segments.reverse(),minutes:distance.get(end)};
}
export function spatialControlledRoute(graph,start,end,departure=null){
 if(!graph.nodes.has(start)||!graph.nodes.has(end))return null;
 const controls=spatialJunctionControls(graph),key=(n,e)=>JSON.stringify([n,e]),first=key(start,null),distance=new Map([[first,0]]),prev=new Map(),queue=[{node:start,edge:null,k:first,d:0}];
 let goal=null;
 while(queue.length){
  queue.sort((a,b)=>b.d-a.d||b.k.localeCompare(a.k));const cur=queue.pop();if(cur.d!==distance.get(cur.k))continue;
  if(cur.node===end){goal=cur;break;}
  for(const v of graph.adjacency.get(cur.node)){
   if(cur.edge&&!spatialMovementAllowed(controls.get(cur.node),cur.edge,v.id))continue;
   const k=key(v.to,v.id),d=cur.d+v.minutes+(cur.edge&&Number.isFinite(departure)?spatialApproachDelay(controls.get(cur.node),cur.edge,departure+cur.d):0);if(d>=(distance.get(k)??Infinity))continue;
   distance.set(k,d);prev.set(k,cur);queue.push({node:v.to,edge:v.id,k,d});
  }
 }
 if(!goal)return null;
 const nodes=[goal.node],segments=[];for(let cur=goal;cur.k!==first;){segments.push(cur.edge);cur=prev.get(cur.k);nodes.push(cur.node);}
 return {nodes:nodes.reverse(),segments:segments.reverse(),minutes:goal.d};
}
// Narrow-road editor: immutable graph transactions, explicit endpoint snapping,
// and conservative swept-width clearance for distinct ground-level edges.
export const SPATIAL_EDIT_HALF_WIDTH=.19;
export function spatialPointDistance(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/d)):0;
 return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
function spatialSegmentDistance(a,b,c,d){
 const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
 return Math.min(spatialPointDistance(a,c,d),spatialPointDistance(b,c,d),spatialPointDistance(c,a,b),spatialPointDistance(d,a,b));
}
export function spatialEditorPoint(graph,p){
 if(!p||![p.x,p.y].every(Number.isFinite))return null;
 const nearest=[...graph.nodes.values()].map(n=>({n,d:Math.hypot(n.x-p.x,n.y-p.y)})).filter(v=>v.d<=.115).sort((a,b)=>a.d-b.d||a.n.id.localeCompare(b.n.id))[0];
 if(nearest)return {...nearest.n};
 return {x:(Math.floor(p.x*8)+.5)/8,y:(Math.floor(p.y*8)+.5)/8,deck:0};
}
function spatialRoadConflict(points,edge,shared,halfWidth=SPATIAL_EDIT_HALF_WIDTH){
 const other=spatialEdgePoints(edge),clearance=halfWidth+spatialEdgeHalfWidth(edge)+.002,apron=Math.max(.55,clearance*1.5);
 if(shared){
  const next=Math.hypot(points[0].x-shared.x,points[0].y-shared.y)<1e-7?points[1]:points.at(-2);
  const prev=edge.a===shared.id?other[1]:other.at(-2);
  const ux=prev.x-shared.x,uy=prev.y-shared.y,vx=next.x-shared.x,vy=next.y-shared.y;
  if((ux*vx+uy*vy)/(Math.hypot(ux,uy)*Math.hypot(vx,vy))>.5)return 'Junction angle too narrow';
  // Trim the ordinary shared junction apron before testing curved pieces.
  // Straight/shared junctions retain the existing angle-only behavior.
  if(points.length===2&&other.length===2)return null;
  const outside=(p,q)=>Math.min(Math.hypot(p.x-shared.x,p.y-shared.y),Math.hypot(q.x-shared.x,q.y-shared.y))>apron;
  for(let i=1;i<points.length;i++)for(let j=1;j<other.length;j++){
   if(!outside(points[i-1],points[i])&&!outside(other[j-1],other[j]))continue;
   // Straight pieces incident to the junction have one endpoint inside it;
   // clip their local apron so proximity there doesn't reject a legal turn.
   const trim=(p,q)=>{if(Math.hypot(p.x-shared.x,p.y-shared.y)<1e-7){const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<=apron)return null;return [{x:p.x+(q.x-p.x)*apron/d,y:p.y+(q.y-p.y)*apron/d},q];}if(Math.hypot(q.x-shared.x,q.y-shared.y)<1e-7){const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<=apron)return null;return [p,{x:q.x+(p.x-q.x)*apron/d,y:q.y+(p.y-q.y)*apron/d}];}return [p,q];};
   const a=trim(points[i-1],points[i]),b=trim(other[j-1],other[j]);
   if(a&&b&&spatialSegmentDistance(...a,...b)<clearance)return 'Road overlap beyond junction';
  }
  return null;
 }
 for(let i=1;i<points.length;i++)for(let j=1;j<other.length;j++)if(spatialSegmentDistance(points[i-1],points[i],other[j-1],other[j])<clearance)return 'Road overlap: connect at an existing node';
 return null;
}
export function planSpatialArc(graph,from,to,radius,bend=1,oneWay=false,profileKey='local'){
 const a=spatialEditorPoint(graph,from),b=spatialEditorPoint(graph,to),fail=(error,points)=>({error,a,b,points,graph});
 if(!a||!b||a.deck!==0||b.deck!==0)return fail('Outside ground-level test area');
 if(Math.hypot(a.x-b.x,a.y-b.y)<.25)return fail('Drag a longer segment');
 const profile=spatialProfileGeometry(profileKey,true,!oneWay);if(!profile)return fail('Unknown road profile');
 const arc=spatialArcGeometry(a,b,radius,bend);if(!arc||radius<=profile.halfWidth)return fail('Radius too small for this distance or width');
 if(arc.points.some(p=>p.x< -4||p.x>=4||p.y< -2||p.y>=3))return fail('Curve leaves the test area',arc.points);
 const nodes=[...graph.nodes.values()],edges=[...graph.segments.values()],idFor=p=>p.id??'n:'+p.x+','+p.y+','+p.deck,ai=idFor(a),bi=idFor(b);
 for(const edge of edges){
  if((edge.a===ai&&edge.b===bi)||(edge.a===bi&&edge.b===ai))return fail('Segment already exists',arc.points);
  const shared=edge.a===ai||edge.b===ai?{...a,id:ai}:edge.a===bi||edge.b===bi?{...b,id:bi}:null;
  const error=spatialRoadConflict(arc.points,edge,shared,profile.halfWidth);if(error)return fail(error,arc.points);
 }
 for(const p of [a,b])if(!graph.nodes.has(idFor(p)))nodes.push({...p,id:idFor(p)});
 const edge={id:'e:'+ai+'>'+bi,a:ai,b:bi,type:profile.type,profile:profileKey,forward:true,backward:!oneWay,arc:{radius,bend}};
 return {error:null,a,b,points:arc.points,edge,graph:createSpatialRoadGraph(nodes,[...edges,edge])};
}
export function planSpatialRoad(graph,from,to,oneWay=false,autoJunctions=false,profileKey='local'){
 if(autoJunctions)return planSpatialJunctionRoad(graph,from,to,oneWay,profileKey);
 const a=spatialEditorPoint(graph,from),b=spatialEditorPoint(graph,to);
 const fail=error=>({error,a,b,graph});
 const profile=spatialProfileGeometry(profileKey,true,!oneWay);if(!profile)return fail('Unknown road profile');
 if(!a||!b||[a,b].some(p=>p.x< -4||p.x>=4||p.y< -2||p.y>=3))return fail('Outside the test area');
 if(Math.hypot(a.x-b.x,a.y-b.y)<.25)return fail('Drag a longer segment');
 const nodes=[...graph.nodes.values()],edges=[...graph.segments.values()];
 const idFor=p=>p.id??'n:'+p.x+','+p.y+','+p.deck;
 const ai=idFor(a),bi=idFor(b);
 for(const edge of edges){
  if((edge.a===ai&&edge.b===bi)||(edge.a===bi&&edge.b===ai))return fail('Segment already exists');
  const shared=edge.a===ai||edge.b===ai?a:edge.a===bi||edge.b===bi?b:null;
  if(edge.arc){const error=spatialRoadConflict([a,b],edge,shared,profile.halfWidth);if(error)return fail(error);continue;}
  if(shared){
   const other=edge.a===shared.id?edge.end:edge.start,next=shared===a?b:a;
   const ux=other.x-shared.x,uy=other.y-shared.y,vx=next.x-shared.x,vy=next.y-shared.y;
   const cosine=(ux*vx+uy*vy)/(Math.hypot(ux,uy)*Math.hypot(vx,vy));
   if(cosine>.5)return fail('Junction angle too narrow');
   continue;
  }
  if(spatialSegmentDistance(a,b,edge.start,edge.end)<profile.halfWidth+spatialEdgeHalfWidth(edge)-1e-9)return fail('Road overlap: connect at an existing node');
 }
 for(const p of [a,b])if(!graph.nodes.has(idFor(p)))nodes.push({...p,id:idFor(p)});
 const edge={id:'e:'+ai+'>'+bi,a:ai,b:bi,type:profile.type,profile:profileKey,forward:true,backward:!oneWay};
 edges.push(edge);
 return {error:null,a,b,edge,graph:createSpatialRoadGraph(nodes,edges)};
}
// Ground-level junction transaction. Project endpoints onto nearby roads,
 // split crossed edges in their original direction, and validate every
 // new piece using the existing clearance/angle rules before committing.
export function planSpatialJunctionRoad(graph,from,to,oneWay=false,profileKey='local'){
 const EPS=1e-8,round=v=>Math.round(v*1e9)/1e9;
 const nodes=new Map(graph.nodes),cuts=new Map(),newCuts=[];
 const fail=error=>({error,a,b,graph});
 function nodeAt(x,y,preferred){
  const matches=[...nodes.values()].filter(p=>p.deck===0&&Math.hypot(x-p.x,y-p.y)<EPS);
  if(matches.length>1)return null;
  if(matches.length)return matches[0];
  const p={id:preferred??'n:'+round(x)+','+round(y)+',0',x:round(x),y:round(y),deck:0};nodes.set(p.id,p);return p;
 }
 function addCut(edge,u,p){if(u<=EPS||u>=1-EPS)return;const list=cuts.get(edge.id)||[];if(!list.some(v=>v.p.id===p.id))list.push({u,p});cuts.set(edge.id,list);}
 function endpoint(raw){
  const snapped=spatialEditorPoint(graph,raw);if(!snapped||snapped.id)return snapped;
  let best=null;
  for(const e of graph.segments.values()){
   if(e.arc||e.endGeometry||e.deckStart!==0||e.deckEnd!==0)continue;
   const dx=e.end.x-e.start.x,dy=e.end.y-e.start.y,u=((raw.x-e.start.x)*dx+(raw.y-e.start.y)*dy)/(e.length*e.length);
   if(u<=EPS||u>=1-EPS)continue;
   const x=e.start.x+dx*u,y=e.start.y+dy*u,d=Math.hypot(raw.x-x,raw.y-y);
   if(d<=.115&&(!best||d<best.d))best={e,u,x,y,d};
  }
  if(!best)return snapped;
  const p=nodeAt(best.x,best.y);if(!p)return null;addCut(best.e,best.u,p);return p;
 }
 const a=endpoint(from),b=endpoint(to);
 if(!a||!b||[a,b].some(p=>p.deck!==0||p.x< -4||p.x>=4||p.y< -2||p.y>=3))return fail('Outside ground-level test area');
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
 if(len<.25)return fail('Drag a longer segment');
 const start=nodeAt(a.x,a.y,a.id),end=nodeAt(b.x,b.y,b.id);
 if(!start||!end)return fail('Ambiguous junction');
 newCuts.push({u:0,p:start},{u:1,p:end});
 for(const e of graph.segments.values()){
  if(e.arc||e.endGeometry||e.deckStart!==0||e.deckEnd!==0)continue;
  const ex=e.end.x-e.start.x,ey=e.end.y-e.start.y,det=dx*ey-dy*ex;
  if(Math.abs(det)<EPS)continue; // collinear or parallel: normal clearance validation
  const rx=e.start.x-a.x,ry=e.start.y-a.y,u=(rx*ey-ry*ex)/det,v=(rx*dy-ry*dx)/det;
  if(u< -EPS||u>1+EPS||v< -EPS||v>1+EPS)continue;
  const p=v<=EPS?e.start:v>=1-EPS?e.end:nodeAt(a.x+u*dx,a.y+u*dy);
  if(!p)return fail('Ambiguous junction');
  const existing=newCuts.find(c=>Math.abs(c.u-u)<EPS);
  if(existing&&existing.p.id!==p.id)return fail('Ambiguous junction');
  if(!existing)newCuts.push({u,p});
  addCut(e,v,p);
 }
 const edges=[];
 for(const e of graph.segments.values()){
  const split=cuts.get(e.id);
  if(!split?.length){edges.push(e);continue;}
  const points=[{u:0,p:e.start},...split.sort((a,b)=>a.u-b.u),{u:1,p:e.end}];
  for(let i=1;i<points.length;i++){
   const p=points[i-1].p,q=points[i].p;
   if(Math.hypot(p.x-q.x,p.y-q.y)<.25-EPS)return fail('Junctions too close');
   edges.push({id:e.id+'~'+i,a:p.id,b:q.id,type:e.type,profile:e.profile,speedLimit:e.speedLimit,forward:e.forward,backward:e.backward});
  }
 }
 newCuts.sort((a,b)=>a.u-b.u);
 let draft=createSpatialRoadGraph([...nodes.values()],edges),built=[];
 for(let i=1;i<newCuts.length;i++){
  const p=newCuts[i-1].p,q=newCuts[i].p;
  if(Math.hypot(p.x-q.x,p.y-q.y)<.25-EPS)return fail('Junctions too close');
  const next=planSpatialRoad(draft,p,q,oneWay,false,profileKey);
  if(next.error)return fail(next.error);
  draft=next.graph;built.push(next.edge);
 }
 const junctions=newCuts.filter(c=>cuts.size&&[...cuts.values()].some(list=>list.some(v=>v.p.id===c.p.id))).map(c=>c.p);
 return {error:null,a:start,b:end,edge:built[0],edges:built,junctions,graph:draft};
}
export function planSpatialTransition(graph,from,to,profileKey,endKey,oneWay=false){
 const a=spatialEditorPoint(graph,from),b=spatialEditorPoint(graph,to),fail=error=>({error,a,b,graph});
 const start=spatialProfileGeometry(profileKey,true,!oneWay),end=spatialProfileGeometry(endKey,true,!oneWay);
 if(!start||!end||profileKey===endKey)return fail('Choose two different profiles');
 if(!a||!b||[a,b].some(p=>p.deck!==0||p.x< -4||p.x>=4||p.y< -2||p.y>=3))return fail('Outside ground-level test area');
 const length=Math.hypot(b.x-a.x,b.y-a.y),min=spatialTransitionMinLength(start,end);
 if(length<min-1e-9)return fail('Transition needs at least '+min.toFixed(2)+' parcels');
 // Use the maximum envelope conservatively, even at the narrow end.
 const idFor=p=>p.id??'n:'+p.x+','+p.y+','+p.deck,ai=idFor(a),bi=idFor(b),width=Math.max(start.halfWidth,end.halfWidth);
 for(const e of graph.segments.values()){
  if((e.a===ai&&e.b===bi)||(e.a===bi&&e.b===ai))return fail('Segment already exists');
  const shared=e.a===ai||e.b===ai?{...a,id:ai}:e.a===bi||e.b===bi?{...b,id:bi}:null;
  // Straight taper shares an explicit junction; other contacts are blocked.
  const error=spatialRoadConflict([a,b],e,shared,width);if(error)return fail(error);
 }
 const nodes=[...graph.nodes.values()];for(const p of [a,b])if(!graph.nodes.has(idFor(p)))nodes.push({...p,id:idFor(p)});
 const edge={id:'e:'+ai+'>'+bi,a:ai,b:bi,type:start.type,profile:profileKey,endProfile:endKey,forward:true,backward:!oneWay};
 return {error:null,a,b,edge,graph:createSpatialRoadGraph(nodes,[...graph.segments.values(),edge])};
}
// Edit existing segment policy without altering geometry or other edges.
export function setSpatialSpeedLimit(graph,id,value=null){
 const e=graph.segments.get(id),fail=error=>({error,graph});
 if(!e)return fail('Select a road segment');
 const limit=value??e.defaultSpeed;
 if(!Number.isInteger(limit)||limit<10||limit>e.defaultSpeed||limit%10)return fail('Limit must be 10–'+e.defaultSpeed+' km/h in steps of 10');
 if(limit===e.speedLimit)return {error:null,graph};
 const edges=[...graph.segments.values()].map(v=>v.id===id?{...v,speedLimit:limit}:v);
 return {error:null,graph:createSpatialRoadGraph([...graph.nodes.values()],edges)};
}
// Sign positions follow actual curved centerlines and the lane direction.
export function spatialSpeedSigns(edge){
 if(edge.length<1.2)return [];
 const points=spatialEdgePoints(edge),signs=[];
 for(const direction of [1,-1]){
  if(direction===1?!edge.forward:!edge.backward)continue;
  const u=direction===1?.22:.78,at=u*(points.length-1),i=Math.min(points.length-2,Math.floor(at)),t=at-i,p=points[i],q=points[i+1],dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy),w=spatialSection(edge,u).halfWidth+.07;
  signs.push({x:p.x+dx*t-dy/len*w*direction,y:p.y+dy*t+dx/len*w*direction,limit:edge.speedLimit,direction});
 }
 return signs;
}
// Guide signs describe actual legal directed highway connections.
// Generic route labels are deterministic, not invented district names.
export function spatialHighwayGuides(graph){
 const incident=new Map([...graph.nodes.keys()].map(id=>[id,[]]));
 for(const e of graph.segments.values())for(const id of [e.a,e.b])incident.get(id).push(spatialApproach(e,id));
 const result=[];
 for(const [id,arms] of incident){
  const node=graph.nodes.get(id),high=arm=>arm.geometry.type==='highway',motorway=arms.filter(high),local=arms.filter(v=>!high(v));
  if(!motorway.length||!local.length)continue;
  for(const arm of arms){
   if(!arm.incoming)continue;
   const edge=graph.segments.get(arm.edge);
   if(edge.length<1.0)continue;
   const exits=arms.filter(v=>v.edge!==arm.edge&&v.outgoing&&high(v)!==high(arm)&&spatialMovementAllowed({arms:arms.map(a=>({...a,laneMoves:[['left','straight','right']]}))},arm.edge,v.edge));
   if(!exits.length)continue;
   const kind=high(arm)?'exit':'entry',continuation=high(arm)&&motorway.some(v=>v.edge!==arm.edge&&v.outgoing&&(-arm.ux*v.ux-arm.uy*v.uy)>.707);
   const dist=Math.min(edge.length*.55,Math.max(.55,arm.geometry.halfWidth+.25)),points=spatialEdgePoints(edge),ordered=arm.first?points:[...points].reverse();
   // Walk the polyline backwards from the junction to locate the sign.
   let remain=dist,p=ordered[0],ux=arm.ux,uy=arm.uy;
   for(let i=1;i<ordered.length;i++){const q=ordered[i],r=ordered[i-1],len=Math.hypot(q.x-r.x,q.y-r.y);if(len<1e-9)continue;ux=(q.x-r.x)/len;uy=(q.y-r.y)/len;const u=Math.min(1,remain/len);p={x:r.x+(q.x-r.x)*u,y:r.y+(q.y-r.y)*u};if(remain<=len)break;remain-=len;}
   const branch=exits.slice().sort((a,b)=>a.edge.localeCompare(b.edge))[0],cross=-arm.ux*branch.uy+arm.uy*branch.ux,dot=-arm.ux*branch.ux-arm.uy*branch.uy;
   const turn=dot>.707?'straight':cross<0?'left':'right';
   result.push({id:id+':'+arm.edge,node:id,edge:arm.edge,kind,continuation,turn,targets:exits.map(v=>v.edge).sort(),x:p.x,y:p.y,ux,uy,halfWidth:arm.geometry.halfWidth,lanes:arm.lanes,mount:kind==='exit'&&arm.lanes>=2?'gantry':'post'});
  }
 }
 return result.sort((a,b)=>a.id.localeCompare(b.id));
}
export function removeSpatialRoad(graph,id){
 if(!graph.segments.has(id))return graph;
 const edges=[...graph.segments.values()].filter(e=>e.id!==id);
 const used=new Set(edges.flatMap(e=>[e.a,e.b]));
 return createSpatialRoadGraph([...graph.nodes.values()].filter(n=>used.has(n.id)),edges);
}
// Adapter for regression comparisons; the current live graph stays intact.
export function spatialGraphFromCity(state){
 const N=state.size||Math.sqrt(state.tiles.length),nodes=[],edges=[],seen=new Set(),rings=detectRoundabouts(state,N),legal=new Map();
 for(let k=0;k<state.tiles.length;k++)if(state.tiles[k].kind==='road'){
  nodes.push({id:String(k),...roadPoint(state,k,N),deck:roadDeck(state.tiles[k])});
  legal.set(k,new Set(drivingNeighbors(state,k,N,rings)));
 }
 for(const k of legal.keys())for(const j of roadNeighbors(state,k,N)){
  const r=roadSegmentRecord(state,k,j,N);if(!r||seen.has(r.id))continue;seen.add(r.id);
  const forward=legal.get(r.a).has(r.b),backward=legal.get(r.b).has(r.a);
  if(forward||backward)edges.push({id:r.id,a:String(r.a),b:String(r.b),type:r.type,forward,backward});
 }
 return createSpatialRoadGraph(nodes,edges);
}
// Multi-source Dijkstra, in travel minutes. Service coverage still uses
// parcel distance; this tree is for trips only.
export function fastestRoadTree(state,starts,roads=null,penalties=null,roundabouts=detectRoundabouts(state)){
 const size=state.tiles.length,N=state.size||Math.sqrt(size),prev=new Int32Array(size).fill(-1),distance=new Float64Array(size).fill(-1),heap=[];
 const less=(a,b)=>a.d<b.d||a.d===b.d&&a.k<b.k;
 function push(v){let i=heap.length;heap.push(v);while(i>0){const p=(i-1)>>1;if(!less(v,heap[p]))break;heap[i]=heap[p];i=p;}heap[i]=v;}
 function pop(){const root=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&less(heap[j+1],heap[j]))j++;if(!less(heap[j],v))break;heap[i]=heap[j];i=j;}heap[i]=v;}return root;}
 for(const k of starts)if(Number.isInteger(k)&&state.tiles[k]?.kind==="road"&&(!roads||roads.has(k))&&distance[k]<0){distance[k]=0;push({k,d:0});}
 while(heap.length){const {k,d}=pop();if(d!==distance[k])continue;
  for(const j of drivingNeighbors(state,k,N,roundabouts)){
   if(roads&&!roads.has(j))continue;
   const edge=roadEdgeMinutes(state,k,j),extra=penalties?.get(j)||0,next=d+edge*(1+Math.max(0,extra));
   if(distance[j]<0||next<distance[j]-1e-9){distance[j]=next;prev[j]=k;push({k:j,d:next});}
  }
 }
 return {distance,prev};
}
export function fastestRoadPath(tree,ends){
 let best=-1;for(const k of ends)if(tree.distance[k]>=0&&(best<0||tree.distance[k]<tree.distance[best]||tree.distance[k]===tree.distance[best]&&k<best))best=k;
 if(best<0)return null;
 const path=[];for(let k=best;k>=0;k=tree.prev[k])path.push(k);return path.reverse();
}
// Derive a shared access curve tangent to the adjacent highway segment.
export function accessCurve(state,a,b,N=state?.size||Math.sqrt(state?.tiles?.length||576)){
 if(!state?.tiles||roadTransition(state.tiles[a],state.tiles[b])==="through")return null;
 const highway=isHighway(state.tiles[a])?a:b,street=highway===a?b:a;
 const h=roadPoint(state,highway,N),s=roadPoint(state,street,N),vx=s.x-h.x,vy=s.y-h.y,len=Math.hypot(vx,vy);
 const candidates=roadNeighbors(state,highway,N).filter(j=>isHighway(state.tiles[j])).map(j=>{
  const p=roadPoint(state,j,N),dx=p.x-h.x,dy=p.y-h.y,d=Math.hypot(dx,dy);
  return {j,x:dx/d,y:dy/d,score:(vx*dx+vy*dy)/d,d};
 }).filter(v=>v.d>0).sort((u,v)=>v.score-u.score||u.j-v.j);
 const dir=candidates[0];if(!dir||len<.001)return null;
 const d=Math.min(.32,len*.38,dir.d*.4);
 return {x:h.x+dir.x*d,y:h.y+dir.y*d};
}
export function curvePoint(a,b,c,t){
 if(!c)return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,dx:b.x-a.x,dy:b.y-a.y};
 const q=1-t;
 return {x:q*q*a.x+2*q*t*c.x+t*t*b.x,y:q*q*a.y+2*q*t*c.y+t*t*b.y,dx:2*(q*(c.x-a.x)+t*(b.x-c.x)),dy:2*(q*(c.y-a.y)+t*(b.y-c.y))};
}
const travelMinutes=(path,state)=>Math.min(90,Math.max(8,path.slice(1).reduce((n,k,i)=>n+roadEdgeMinutes(state,path[i],k),0)));
// Lane 0 is the outside lane, lane 1 the inside lane. Avenues now
// use real directional lanes too; retain the public highwaySegments API.
export const directionalLaneProfiles={
 road:{offsets:[.085],capacity:1.5},
 street:{offsets:[.13],capacity:3},
 citystreet:{offsets:[.12],capacity:3},
 avenue:{offsets:[.245,.12],capacity:3},
 highway:{offsets:[.25,.09],capacity:5}
};
// Presets extend the legacy road class without changing its connectivity.
export const roadProfilePresets=Object.freeze({
 'street-twoway':{family:'citystreet',name:'2 lanes · two way',lanes:1,median:'none'},
 'street-oneway':{family:'citystreet',name:'2 lanes · one way (drag direction)',lanes:2,oneWay:true,median:'none'},
 'avenue-oneway':{family:'avenue',name:'3 lanes · one way (drag direction)',lanes:3,oneWay:true,median:'none'},
 'avenue-asymmetric':{family:'avenue',name:'2 + 1 lanes (drag toward two lanes)',lanes:2,backward:1,median:'painted'},
 'avenue-open':{family:'avenue',name:'4 lanes · no median',lanes:2,median:'none'},
 'avenue-painted':{family:'avenue',name:'4 lanes · painted median',lanes:2,median:'painted'},
 'avenue-concrete':{family:'avenue',name:'4 lanes · concrete median',lanes:2,median:'physical'},
 'avenue-green':{family:'avenue',name:'4 lanes · planted median',lanes:2,median:'green'},
 'highway-four':{family:'highway',name:'4 lanes · painted divider',lanes:2,median:'painted'},
 'highway-six':{family:'highway',name:'6 lanes · painted divider',lanes:3,median:'painted'}
});
export function validRoadProfile(kind,key){return typeof key==='string'&&Object.hasOwn(roadProfilePresets,key)&&roadProfilePresets[key].family===kind;}
export function roadProfile(tile){
 const family=roadClass(tile),key=validRoadProfile(family,tile?.roadProfile)?tile.roadProfile:null;
 const preset=key?roadProfilePresets[key]:null,base=directionalLaneProfiles[family];
 const lanes=preset?.lanes??base.offsets.length;
 return {key,family,lanesForward:lanes,lanesBackward:preset?.oneWay?0:preset?.backward??lanes,oneWay:!!preset?.oneWay,median:preset?.median??(family==='avenue'?'green':family==='highway'?'painted':'none'),sidewalk:['street','avenue','citystreet'].includes(family)?'urban':'none',offsets:preset?.oneWay?(lanes===3?[.22,0,-.22]:[.125,-.125]):key==='avenue-asymmetric'?[.23,0]:lanes===3?[.34,.20,.07]:base.offsets,laneCapacity:base.capacity};
}
// A 2+1 road has two lanes in the build direction and one in reverse.
export function directionalOffsets(tile,dx,dy){
 const p=roadProfile(tile);
 if(p.key!=='avenue-asymmetric'||!validRoadFlow(tile.roadFlow))return p.offsets;
 const same=v=>v[0]===dx&&v[1]===dy,opposite=v=>v[0]===-dx&&v[1]===-dy;
 return [tile.roadFlow.in,tile.roadFlow.out].some(opposite)&&![tile.roadFlow.in,tile.roadFlow.out].some(same)?[.23]:p.offsets;
}
export function highwaySegments(state,path,citizenId){
 if(!state?.tiles||!path.some(k=>isHighway(state.tiles[k])||roadClass(state.tiles[k])==='avenue'||isOneWay(state.tiles[k])))return null;
 const edges=path.slice(1).map((k,i)=>{
  const a=path[i],from=state.tiles[a],to=state.tiles[k],transition=roadTransition(from,to);
  const fromClass=roadClass(from),toClass=roadClass(to),highway=isHighway(from)&&isHighway(to),avenue=fromClass==='avenue'&&toClass==='avenue';
  const N=state.size||Math.sqrt(state.tiles.length),dx=Math.sign(k%N-a%N),dy=Math.sign(Math.floor(k/N)-Math.floor(a/N));
  return {a,b:k,transition,highway,avenue,fromClass,toClass,fromProfile:roadProfile(from),toProfile:roadProfile(to),fromOffsets:directionalOffsets(from,dx,dy),toOffsets:directionalOffsets(to,dx,dy),minutes:roadEdgeMinutes(state,a,k)};
 });
 for(const [i,e] of edges.entries()){
  const oneWay=e.fromProfile.oneWay&&e.toProfile.oneWay,wide=e.highway||e.avenue||oneWay;
  const approach=edges[i-1],departure=edges[i+1];
  const compatible=v=>!v||v.fromClass===e.fromClass&&v.toClass===e.toClass;
  const laneCount=Math.min(e.fromOffsets.length,e.toOffsets.length),special=oneWay||e.fromProfile.key==='avenue-asymmetric'||e.toProfile.key==='avenue-asymmetric',offsets=special?(e.fromOffsets.length===laneCount?e.fromOffsets:e.toOffsets):laneCount===3?e.fromOffsets:directionalLaneProfiles[e.fromClass].offsets;
  const sameWidth=e.fromOffsets.length===e.toOffsets.length&&(!approach||approach.fromOffsets.length===laneCount)&&(!departure||departure.toOffsets.length===laneCount);
  e.lane=wide&&sameWidth&&compatible(approach)&&compatible(departure)?(laneCount===2?(citizenId%2===0?1:0):citizenId%laneCount):0;
  e.offset=wide?offsets[e.lane]:directionalLaneProfiles[e.toClass].offsets[0];
  if(e.transition!=="through")e.capacity=2;
  else if(wide)e.capacity=e.fromProfile.laneCapacity;
 }
 for(const [i,e] of edges.entries()){
  // Use the preceding edge's terminal offset at a shared node, so lane
  // changes and road-width transitions do not teleport the car sideways.
  e.endOffset=e.transition==="entry"?.25:e.transition==="exit"?.15:e.offset;
  e.startOffset=e.transition==="exit"?.25:e.transition==="entry"?.15:edges[i-1]?.endOffset??e.fromOffsets[e.lane]??e.fromOffsets[0];
 }
 return edges;
}
export function walkable(t){return t?.kind==="footpath"||t?.kind==="road"&&!separatedRoad(t)&&!isHighway(t);}
export function walkingNeighbors(s,k,N=s.size||Math.sqrt(s.tiles.length)){
 const t=s.tiles[k];if(!walkable(t))return [];
 const x=k%N,y=Math.floor(k/N),out=[];
 if(t.kind==="road")for(const j of roadNeighbors(s,k,N))if(walkable(s.tiles[j]))out.push(j);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(!dx&&!dy||x+dx<0||y+dy<0||x+dx>=N||y+dy>=N)continue;
  const j=(y+dy)*N+x+dx,v=s.tiles[j];if(!walkable(v)||out.includes(j)||t.kind==="road"&&v.kind==="road"||Math.abs((t.elevation||0)-(v.elevation||0))>1)continue;
  if(dx&&dy&&(t.kind!=="footpath"||v.kind!=="footpath"||!t.walkLinks?.includes(dx+","+dy)||!v.walkLinks?.includes(-dx+","+-dy)))continue;
  out.push(j);
 }
 return out.sort((a,b)=>a-b);
}
// Short walking trips are bounded to twelve network nodes, and must make
// use of a dedicated pedestrian path in this initial rollout.
const WALK_LIMIT=12;
function walkAccess(state,k,N){
 if(!Number.isInteger(k)||!state.tiles[k])return [];
 if(walkable(state.tiles[k]))return [k];
 const root=state.tiles[k].urbanOwner??k,lots=[root],x=root%N,y=Math.floor(root/N);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(x+dx<0||y+dy<0||x+dx>=N||y+dy>=N)continue;
  const j=(y+dy)*N+x+dx;if(state.tiles[j].urbanOwner===root)lots.push(j);
 }
 const result=new Set();
 for(const j of lots)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const x=j%N+dx,y=Math.floor(j/N)+dy;if(x<0||y<0||x>=N||y>=N)continue;
  const l=y*N+x;if(walkable(state.tiles[l]))result.add(l);
 }
 return [...result].sort((a,b)=>a-b);
}
function walkMinutes(path,state){return Math.max(6,Math.ceil(6+path.slice(1).reduce((n,k,i)=>{const a=roadPoint(state,path[i]),b=roadPoint(state,k);return n+12*Math.hypot(a.x-b.x,a.y-b.y);},0)));}
export function chooseWalkingPath(state,from,to,carPath,cache=new Map()){
 if(!state?.tiles||!carPath?.length)return null;
 const key=from+":"+to;let path=cache.get(key);
 if(path===undefined){
  const N=state.size||Math.sqrt(state.tiles.length),ends=new Set(walkAccess(state,to,N)),queue=[],seen=new Set();
  // Track whether a route uses a dedicated path, not merely a sidewalk.
  for(const k of walkAccess(state,from,N)){const used=state.tiles[k].kind==='footpath',key=k+':'+used;queue.push({path:[k],used});seen.add(key);}
  path=null;
  for(let i=0;i<queue.length;i++){
   const cur=queue[i],k=cur.path.at(-1);
   if(cur.used&&ends.has(k)&&cur.path.length>1){path=cur.path;break;}
   if(cur.path.length>=WALK_LIMIT)continue;
   for(const j of walkingNeighbors(state,k,N)){if(cur.path.includes(j))continue;const used=cur.used||state.tiles[j].kind==='footpath',key=j+':'+used;if(seen.has(key))continue;seen.add(key);queue.push({path:[...cur.path,j],used});}
  }
  if(cache.size<2048)cache.set(key,path);
 }
 // Parking/vehicle access adds eight abstract minutes to mode comparison.
 return path&&walkMinutes(path,state)<=travelMinutes(carPath,state)+8?path:null;
}
function offset(id,salt,range){return (Math.imul(id+salt,2654435761)>>>0)%range;}
export function dailyRoutine(c,state=null,roundabouts=detectRoundabouts(state),routeCache=new Map(),walkCache=null){
 const work=Number.isInteger(c.job)&&c.route?.length>0,shop=Number.isInteger(c.shop)&&c.shoppingRoute?.length>0&&(c.id%3===0||!work);
 const trips=[];
 const directed=!!state?.tiles&&(roundabouts.size>0||state.tiles.some(isOneWay));
 const legal=path=>path.every((k,i)=>!i||drivingNeighbors(state,path[i-1],state.size||Math.sqrt(state.tiles.length),roundabouts).includes(k));
 function legalRoute(path){
  if(!directed||legal(path))return path;
  const start=path[0],end=path.at(-1);if(!routeCache.has(start))routeCache.set(start,fastestRoadTree(state,[start],null,null,roundabouts));
  return fastestRoadPath(routeCache.get(start),[end]);
 }
 const add=(purpose,path,departure,reverse=false,walking=null)=>{let route=reverse?[...(walking||path)].reverse():(walking||path);
  if(walking){const duration=walkMinutes(route,state);trips.push({purpose,mode:'walk',path:route,start:departure,end:departure+duration,points:route.map(k=>roadPoint(state,k))});return departure+duration;}
  route=legalRoute(route);if(!route)return departure;
  const duration=travelMinutes(route,state),curves=route.slice(1).map((k,i)=>accessCurve(state,route[i],k)),segments=highwaySegments(state,route,c.id);
  const sum=segments?.reduce((n,e)=>n+e.minutes,0)||1;
  let cursor=departure;
  const segmentEnds=segments?segments.map(e=>{e.minutes=e.minutes/sum*duration;return cursor+=e.minutes;}):null;
  trips.push({purpose,path:route,start:departure,end:departure+duration,...(segments?{segments,segmentEnds}:{}),...(curves.some(Boolean)?{curves}:{}),...(route.some(k=>validRoadAnchor(state?.tiles?.[k]?.roadAnchor)||state?.tiles?.[k]?.gradeLinks?.length)?{points:route.map(k=>roadPoint(state,k))}:{})});return departure+duration;};
 const wc=walkCache??(state?.tiles?.some(t=>t.kind==='footpath')?new Map():null);
 const workWalk=wc&&work?chooseWalkingPath(state,c.home,c.job,c.route,wc):null,shopWalk=wc&&shop?chooseWalkingPath(state,c.home,c.shop,c.shoppingRoute,wc):null;
 if(work&&(workWalk||!directed||legalRoute(c.route)&&legalRoute([...c.route].reverse()))){const depart=390+offset(c.id,13,90),arrive=add('work',c.route,depart,false,workWalk);add('home',c.route,Math.max(arrive+480,960+offset(c.id,91,90)),true,workWalk);}
 if(shop&&(shopWalk||!directed||legalRoute(c.shoppingRoute)&&legalRoute([...c.shoppingRoute].reverse()))){const depart=work?1170+offset(c.id,7,35):600+offset(c.id,7,120);const arrive=add('shopping',c.shoppingRoute,depart,false,shopWalk);add('home',c.shoppingRoute,arrive+45,true,shopWalk);}
 return trips.sort((a,b)=>a.start-b.start);
}
export function routineAt(c,minute,trips=dailyRoutine(c)){
 const m=((minute%1440)+1440)%1440;let activity=m<360||m>=1380?'resting':'home',location=c.home;
 for(const trip of trips){
  if(m<trip.start)break;
  if(m<trip.end)return {activity:'travel',purpose:trip.purpose,trip,progress:(m-trip.start)/(trip.end-trip.start),location:null};
  activity=trip.purpose==='work'?'working':trip.purpose==='shopping'?'shopping':m>=1380?'resting':'home';
  location=trip.purpose==='work'?c.job:trip.purpose==='shopping'?c.shop:c.home;
 }
 return {activity,location,trip:null};
}
// Forecast simultaneous demand in 15-minute buckets using all citizens, not only visible cars.
export const TRAFFIC_BUCKET=15;
export function roadCapacity(state,k,N=state.size||Math.sqrt(state.tiles?.length||576)){
 if(state.tiles?.[k]?.kind!=="road")return 3;
 const exits=roadNeighbors(state,k,N).length;
 const tile=state.tiles[k],type=roadTypes[roadClass(tile)],profile=roadProfile(tile),scale=(profile.lanesForward+profile.lanesBackward)/(2*directionalLaneProfiles[roadClass(tile)].offsets.length);return Math.round((exits>=3?type.intersection:type.capacity)*scale);
}
// Junctions are derived from the road graph, never separate build tools.
export function approachAxis(from,to,N){return Math.abs(from%N-to%N)>=Math.abs(Math.floor(from/N)-Math.floor(to/N))?0:1;}
export function intersectionControl(state,k,peak=0,N=state.size||Math.sqrt(state.tiles?.length||576)){
 const tile=state.tiles?.[k];if(tile?.kind!=="road"||isHighway(tile))return null;
 const neighbors=roadNeighbors(state,k,N);
 // Highway junctions retain merge priority; no traffic lights on motorways.
 if(neighbors.length<3||neighbors.some(j=>isHighway(state.tiles[j])))return null;
 const axes=[[],[]];for(const j of neighbors)axes[approachAxis(j,k,N)].push(j);
 if(axes.some(list=>!list.length))return null;
 const score=list=>list.reduce((n,j)=>n+roadTypes[roadClass(state.tiles[j])].capacity,0);
 const major=score(axes[1])>score(axes[0])?1:0;
 const capacity=roadCapacity(state,k,N),signal=neighbors.length>=3&&peak>=Math.max(3,capacity*.8);
 return {kind:signal?"signal":"priority",major,axes,offset:k%12};
}
export function signalPhase(control,minute){
 const phase=((minute+control.offset)%12+12)%12;
 return phase<5?0:phase<6?-1:phase<11?1:-1;
}
export function signalWait(control,axis,minute){
 const phase=((minute+control.offset)%12+12)%12;
 const start=axis===0?0:6;
 if(phase>=start&&phase<start+5)return 0;
 return (start-phase+12)%12;
}
function bucketKey(k,m){return k+":"+Math.floor(m/TRAFFIC_BUCKET);}
const laneKey=(e,bin)=>e.a+">"+e.b+":"+e.lane+":"+bin;
export function forecastLoad(state,routines,N=state.size||Math.sqrt(state.tiles?.length||576),roundabouts=detectRoundabouts(state,N)){
 const load=new Map(),capacity=new Map(),laneLoad=new Map(),mainline=new Map(),arrivals=new Map(),exits=new Map(),mergeWait=new Map(),exitWait=new Map(),spillback=new Map(),approachLoad=new Map(),controls=new Map(),peaks=new Map(),ringLoad=new Map();
 for(let k=0;k<(state.tiles?.length||0);k++)if(state.tiles[k].kind==='road')capacity.set(k,roadCapacity(state,k,N));
 for(const r of routines)for(const trip of r.trips){
  if(trip.mode==='walk')continue;
  const steps=trip.path.length-1;if(steps<1)continue;const dt=(trip.end-trip.start)/steps;
  for(let i=0;i<steps;i++){
   const k=trip.path[i+1],begin=i===0?trip.start:trip.segmentEnds?.[i-1]??trip.start+i*dt,end=trip.segmentEnds?.[i]??begin+dt,e=trip.segments?.[i];
   if(!capacity.has(k))capacity.set(k,roadCapacity(state,k,N));
   if(e?.transition==="entry"){
    // Reserve the receiving directional outer lane, not the whole junction.
    const next=trip.segments?.[i+1],target=next?.highway?{...next,lane:0}:null;
    const key=target?k+">"+target.b:String(k),list=arrivals.get(key)||[];
    list.push({trip,index:i,time:end,id:r.citizen?.id??0,k,target});arrivals.set(key,list);
   }
   if(e?.transition==="exit"){
    const key=e.a+">"+e.b,list=exits.get(key)||[];
    list.push({trip,index:i,time:begin,id:r.citizen?.id??0});exits.set(key,list);
   }
   for(let bin=Math.floor(begin/TRAFFIC_BUCKET);bin<Math.ceil(end/TRAFFIC_BUCKET);bin++){
    const overlap=Math.max(0,Math.min(end,(bin+1)*TRAFFIC_BUCKET)-Math.max(begin,bin*TRAFFIC_BUCKET));
    const key=k+":"+bin;load.set(key,(load.get(key)||0)+overlap/TRAFFIC_BUCKET);
    peaks.set(k,Math.max(peaks.get(k)||0,load.get(key)));
    const ak=key+":"+approachAxis(trip.path[i],k,N);approachLoad.set(ak,(approachLoad.get(ak)||0)+overlap/TRAFFIC_BUCKET);
    const ring=roundabouts.get(k);if(ring&&roundabouts.get(trip.path[i])?.id===ring.id)ringLoad.set(key,(ringLoad.get(key)||0)+overlap/TRAFFIC_BUCKET);
    if(e?.capacity){const lane=laneKey(e,bin);laneLoad.set(lane,(laneLoad.get(lane)||0)+overlap/TRAFFIC_BUCKET);}
    if(e?.highway&&e.lane===0){mainline.set(key,(mainline.get(key)||0)+overlap/TRAFFIC_BUCKET);}
   }
  }
 }
 // Reserve merge slots in arrival order across all approaches to a highway node.
 // Mainline traffic has priority; a saturated outer lane slows ramp discharge.
 // This is a bounded forecast, not a frame-dependent microscopic simulation.
 for(const list of arrivals.values()){
  list.sort((a,b)=>a.time-b.time||a.id-b.id||a.index-b.index);
  let next=0;
  for(const item of list){
   const occupancy=(item.target?(laneLoad.get(laneKey(item.target,Math.floor(item.time/TRAFFIC_BUCKET)))||0):(mainline.get(bucketKey(item.k,item.time))||0))/5;
   const headway=1.5+Math.min(6,Math.max(0,occupancy)*3);
   const release=Math.max(item.time,next)+(occupancy>=1?Math.min(6,occupancy*2):0);
   next=release+headway;
   const delay=release-item.time,waits=mergeWait.get(item.trip)||new Map();waits.set(item.index,delay);mergeWait.set(item.trip,waits);
   // Long queues also consume capacity on up to four upstream parcels.
   // Attribute pressure to the arrival bucket; keep this bounded.
   const depth=Math.min(4,Math.floor(delay/6));
   for(let back=0;back<depth;back++){
    const upstream=item.trip.path[item.index-back];if(upstream===undefined)break;
    const key=bucketKey(upstream,item.time),pressure=Math.min(2,delay/(12*(back+1)));
    spillback.set(key,Math.max(spillback.get(key)||0,pressure));
   }
  }
 }
 // Each directional exit ramp has its own discharge queue. Congestion
 // backs up onto the approaching highway without stopping the other direction.
 for(const list of exits.values()){
  list.sort((a,b)=>a.time-b.time||a.id-b.id||a.index-b.index);
  let next=0;
  for(const item of list){
   const release=Math.max(item.time,next),delay=release-item.time;next=release+2;
   const waits=exitWait.get(item.trip)||new Map();waits.set(item.index,delay);exitWait.set(item.trip,waits);
   for(let back=0;back<Math.min(4,Math.floor(delay/6));back++){
    const upstream=item.trip.path[item.index-back];if(upstream===undefined)break;
    const key=bucketKey(upstream,item.time);spillback.set(key,Math.max(spillback.get(key)||0,Math.min(2,delay/(12*(back+1)))));
   }
  }
 }
 for(const k of capacity.keys()){
  const ring=roundabouts.get(k),c=ring?{kind:'roundabout',...ring}:intersectionControl(state,k,peaks.get(k)||0,N);if(c)controls.set(k,c);
 }
 return {load,capacity,laneLoad,mainline,mergeWait,exitWait,spillback,controls,approachLoad,N,roundabouts,ringLoad};
}
function retimeTrip(trip,start,forecast){
 const steps=trip.path.length-1,free=trip.end-trip.start;
 if(trip.mode==='walk')return {...trip,start,end:start+free,delay:0};
 if(steps<1)return {...trip,start,end:start+free,segmentEnds:[],delay:0};
 const dt=free/steps,segmentEnds=[],segmentMotion=[],segmentWait=[];let minute=start;
 for(let i=0;i<steps;i++){
  const k=trip.path[i+1],e=trip.segments?.[i],ratio=(forecast.load.get(bucketKey(k,minute))||0)/(forecast.capacity.get(k)||3);
  const laneRatio=e?.capacity?(forecast.laneLoad.get(laneKey(e,Math.floor(minute/TRAFFIC_BUCKET)))||0)/e.capacity:0;
  const spill=forecast.spillback.get(bucketKey(k,minute))||0;
  const factor=1+Math.min(1.5,Math.max(0,Math.max(ratio,laneRatio)-1)*.65+spill*.35);
  const motion=(e?.minutes??dt)*factor,control=forecast.controls.get(k);
  let wait=(forecast.mergeWait.get(trip)?.get(i)||0)+(forecast.exitWait.get(trip)?.get(i)||0);
  if(control&&i<steps-1){
   const axis=approachAxis(trip.path[i],k,forecast.N),arrival=minute+motion*.8;
   if(control.kind==="roundabout"){
    if(forecast.roundabouts.get(trip.path[i])?.id!==control.id){const circulating=forecast.ringLoad.get(bucketKey(k,arrival))||0;wait+=Math.min(6,Math.max(0,circulating)*1.5);}
   }else if(control.kind==="signal")wait+=signalWait(control,axis,arrival);
   else if(axis!==control.major){
    const competing=forecast.approachLoad.get(bucketKey(k,arrival)+":"+control.major)||0;
    wait+=Math.min(4,Math.max(0,competing-1)*.7);
   }
  }
  segmentMotion.push(motion);segmentWait.push(wait);
  minute+=motion+wait;segmentEnds.push(minute);
 }
 return {...trip,start,end:minute,segmentEnds,segmentMotion,segmentWait,delay:Math.max(0,minute-start-free)};
}
function congestedRoutine(trips,forecast){
 const result=[];let last=0;
 for(let i=0;i<trips.length;i++){
  const trip=trips[i];
  const dwell=trip.purpose==="home"&&trips[i-1]?.purpose==="shopping"?45:0;
  const start=Math.max(trip.start,last+dwell);
  const revised=retimeTrip(trip,start,forecast);
  if(trip.purpose==="shopping"){
   const next=trips[i+1];
   if(next&&retimeTrip(next,revised.end+45,forecast).end>1440)break;
  }
  result.push(revised);last=revised.end;
 }
 return result;
}
// Build a conservative peak-period penalty per parcel. A single bounded
// rerouting pass avoids unstable repeated changes within the same forecast.
export function routingPenalties(forecast){
 const penalties=new Map();
 for(const [key,count] of forecast.load){const k=Number(key.split(":")[0]),cap=forecast.capacity.get(k)||3,pressure=Math.min(1.5,Math.max(0,count/cap-1)*.65);if(pressure>0)penalties.set(k,Math.max(penalties.get(k)||0,pressure));}
 for(const [key,count] of forecast.spillback){const k=Number(key.split(":")[0]);penalties.set(k,Math.min(2,Math.max(penalties.get(k)||0,count*.35)));}
 return penalties;
}
export function rerouteCitizens(state,baseline,forecast){
 const rings=forecast.roundabouts||detectRoundabouts(state),returnCache=new Map(),walkCache=state.tiles?.some(t=>t.kind==='footpath')?new Map():null;
 if(!rings.size&&!state.tiles?.some(t=>isHighway(t)||isOneWay(t)))return baseline;
 const penalties=routingPenalties(forecast);if(!penalties.size)return baseline;
 const cache=new Map(),maxTrees=128;
 function routeCost(path){let cost=0;for(let i=1;i<path.length;i++)cost+=roadEdgeMinutes(state,path[i-1],path[i])*(1+(penalties.get(path[i])||0));return cost;}
 function alternative(path){
  if(!Array.isArray(path)||path.length<2)return path;
  const start=path[0],end=path.at(-1);
  if(!cache.has(start)){if(cache.size>=maxTrees)return path;cache.set(start,fastestRoadTree(state,[start],null,penalties,rings));}
  const candidate=fastestRoadPath(cache.get(start),[end]);
  return candidate&&routeCost(candidate)<routeCost(path)*.9?candidate:path;
 }
 return baseline.map(r=>{
  const c=r.citizen,route=alternative(c.route),shoppingRoute=alternative(c.shoppingRoute);
  return route===c.route&&shoppingRoute===c.shoppingRoute?r:{citizen:c,trips:dailyRoutine({...c,route,shoppingRoute},state,rings,returnCache,walkCache)};
 });
}
export function commuterPool(state,limit=MAX_VISIBLE_CARS){
 const rings=detectRoundabouts(state),returnCache=new Map(),walkCache=state.tiles?.some(t=>t.kind==='footpath')?new Map():false;
 const initial=(state.citizens||[]).map(c=>({citizen:c,trips:dailyRoutine(c,state,rings,returnCache,walkCache)}));
 const firstForecast=forecastLoad(state,initial,state.size||Math.sqrt(state.tiles?.length||576),rings);
 const baseline=rerouteCitizens(state,initial,firstForecast);
 const forecast=baseline===initial?firstForecast:forecastLoad(state,baseline,firstForecast.N,rings);
 const routines=baseline.map(r=>({citizen:r.citizen,trips:congestedRoutine(r.trips,forecast)}));
 let workDelay=0,workMinutes=0,plannedWorkMinutes=0,workers=0;
 for(let i=0;i<routines.length;i++){
  const free=baseline[i].trips,actual=routines[i].trips;
  if(free[0]?.purpose!=="work")continue;
  workers++;const planned=Math.max(0,free[1].start-free[0].end),effective=Math.max(0,actual[1].start-actual[0].end);
  plannedWorkMinutes+=planned;workMinutes+=Math.min(planned,effective);workDelay+=actual[0].delay;
 }
 return {size:state.size||Math.sqrt(state.tiles?.length||576),total:routines.filter(r=>r.trips.some(t=>t.path.length>1)).length,routines,forecast,workDelay:workers?workDelay/workers:0,productivity:plannedWorkMinutes?workMinutes/plannedWorkMinutes:1,limit:Math.max(0,Math.floor(limit))};
}
export function trafficStatus(pool,minute){
 const cells=new Map();
 for(const r of pool.routines){const car=carPosition(r.citizen,minute,pool.size||24,r.trips);if(car)cells.set(car.cell,(cells.get(car.cell)||0)+1);}
 let congested=0,peak=0;
 for(const [k,count] of cells){const ratio=count/(pool.forecast.capacity.get(k)||3);peak=Math.max(peak,ratio);if(ratio>1)congested++;}
 return {cells,congested,peak,averageDelay:pool.workDelay,productivity:pool.productivity};
}
export function carPosition(c,minute,N=24,trips=dailyRoutine(c)){
 minute=((minute%1440)+1440)%1440;
 const status=routineAt(c,minute,trips),trip=status.trip;
 if(!trip||trip.mode==='walk'||trip.path.length<2)return null;
 const path=trip.path,steps=path.length-1;let i,alpha;
 if(trip.segmentEnds?.length){i=trip.segmentEnds.findIndex(end=>minute<end);if(i<0)i=steps-1;const start=i?trip.segmentEnds[i-1]:trip.start;alpha=Math.max(0,Math.min(1,(minute-start)/(trip.segmentEnds[i]-start)));}
 else{const t=status.progress*steps;i=Math.min(steps-1,Math.floor(t));alpha=t-i;}
 const a=path[i],b=path[i+1];
 const distance=Math.max(Math.abs(a%N-b%N),Math.abs(Math.floor(a/N)-Math.floor(b/N)));if(distance!==1&&!(distance>=2&&distance<=MAX_GRADE_SPAN&&trip.points&&(a%N===b%N||Math.floor(a/N)===Math.floor(b/N))))return null;
 const ax=trip.points?.[i]?.x??a%N+.5,ay=trip.points?.[i]?.y??Math.floor(a/N)+.5,bx=trip.points?.[i+1]?.x??b%N+.5,by=trip.points?.[i+1]?.y??Math.floor(b/N)+.5,dx=bx-ax,dy=by-ay;
 const e=trip.segments?.[i],wait=trip.segmentWait?.[i]||0,motion=trip.segmentMotion?.[i]||0;
 let queued=false;
 if(wait>0&&motion>0){
  const elapsed=alpha*(motion+wait),approach=motion*.8;
  queued=elapsed>=approach&&elapsed<approach+wait;
  alpha=elapsed<approach?elapsed/motion:queued?.8:(elapsed-wait)/motion;
 }
 if(e?.transition==="entry")alpha=.65*alpha+.35*alpha*alpha;
 else if(e?.transition==="exit")alpha=1.35*alpha-.35*alpha*alpha;
 const p=curvePoint({x:ax,y:ay},{x:bx,y:by},trip.curves?.[i],alpha);
 const laneOffset=e?e.startOffset+(e.endOffset-e.startOffset)*alpha:.15;
 const length=Math.hypot(p.dx,p.dy)||1,ux=p.dx/length,uy=p.dy/length;
 return {id:c.id,from:a,to:b,alpha,x:p.x-uy*laneOffset,y:p.y+ux*laneOffset,dx:ux,dy:uy,lane:e?.lane??0,highway:!!e?.highway,avenue:!!e?.avenue,transition:e?.transition??"through",queued,geometry:{a:{x:ax,y:ay},b:{x:bx,y:by},curve:trip.curves?.[i],startOffset:e?.startOffset??.15,endOffset:e?.endOffset??.15},cell:alpha<.5?a:b,purpose:trip.purpose,outbound:trip.purpose!=='home',color:palette[c.id%palette.length]};
}
// Render a finite queue per directed segment and lane without stacking cars.
 // Overflow remains in trafficStatus and the forecast, but is not drawn.
 export function spaceTraffic(cars){
  const groups=new Map(),result=[];
  for(const car of cars){
   const key=car.from+">"+car.to+":"+car.lane,list=groups.get(key)||[];
   list.push(car);groups.set(key,list);
  }
  for(const list of groups.values()){
   list.sort((a,b)=>b.alpha-a.alpha||a.id-b.id);
   let front=Infinity;
   for(const car of list){
    const g=car.geometry;if(!g){result.push(car);continue;}
    const length=Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)||1;
    const alpha=Math.min(car.alpha,front-.4/length);if(alpha<0)continue;
    const p=curvePoint(g.a,g.b,g.curve,alpha),d=Math.hypot(p.dx,p.dy)||1,ux=p.dx/d,uy=p.dy/d,offset=g.startOffset+(g.endOffset-g.startOffset)*alpha;
    result.push({...car,alpha,x:p.x-uy*offset,y:p.y+ux*offset,dx:ux,dy:uy});front=alpha;
   }
  }
  return result;
 }
export function trafficFrame(pool,minute,N=pool.size||24){
 const raw=[];for(const r of pool.routines){const p=carPosition(r.citizen,minute,N,r.trips);if(p)raw.push(p);}
 const cars=spaceTraffic(raw);
 if(cars.length<=pool.limit)return cars;
 return Array.from({length:pool.limit},(_,i)=>cars[Math.floor(i*cars.length/pool.limit)]);
}
export function pedestrianFrame(pool,minute,limit=64){
 const out=[],N=pool.size||24;
 for(const r of pool.routines){
  const status=routineAt(r.citizen,minute,r.trips),trip=status.trip;if(trip?.mode!=='walk'||trip.path.length<2)continue;
  const progress=status.progress*(trip.path.length-1),i=Math.min(trip.path.length-2,Math.floor(progress)),alpha=progress-i;
  const a=trip.points[i],b=trip.points[i+1],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
  out.push({id:r.citizen.id,x:a.x+dx*alpha-dy/d*.12,y:a.y+dy*alpha+dx/d*.12,from:trip.path[i],to:trip.path[i+1],alpha,cell:alpha<.5?trip.path[i]:trip.path[i+1],color:palette[r.citizen.id%palette.length]});
 }
 return out.length<=limit?out:Array.from({length:limit},(_,i)=>out[Math.floor(i*out.length/limit)]);
}
export function routineSummary(pool,minute){
 const result={resting:0,home:0,working:0,shopping:0,travel:0,roadTrips:0,walking:0};
 for(const r of pool.routines){const a=routineAt(r.citizen,minute,r.trips);result[a.activity]++;if(a.trip?.path.length>1){if(a.trip.mode==='walk')result.walking++;else result.roadTrips++;}}
 return result;
}
export function clockLabel(minute){
 const m=Math.floor(((minute%1440)+1440)%1440);
 return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
}
