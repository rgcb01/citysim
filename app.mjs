import {N,catalog,id,fresh,migrate,reachable,active,place,stats,tick,zones,plan,buildArea,demand,zoneStatus,growthSummary,inspectTile,citizenSummary,advanceTime,moduleOwner,moduleOptions,modulePlan,facilityLayout,operationReport,utilityDemand,marketBalance,industryDiagnostics,initializeInventories,inventoryReport,urbanRoot,urbanLots,urbanBounds,urbanCondition,closedBuilding,urbanAppearance,citizenEconomySummary,householdSummary,laborMarket,migrationReport,demandByTier,taxRates,setTaxRate,businessTaxReport,budgetForecast,EARTHWORK_COST,roadMicroCells} from './simulation.mjs?v=0.12.4';
import {commuterPool,trafficFrame,routineSummary,clockLabel,DAY_SECONDS,trafficStatus,roadCapacity,roadTypes,roadClass,isRoadTool,roadNeighbors,roadPoint,validRoadAnchor,roadDeck,raisedRoad} from './traffic.mjs?v=0.12.4';
import {overlayRegistry,sampleOverlay,trafficCell} from './overlays.mjs?v=0.12.4';
const $=x=>document.getElementById(x),canvas=$('map'),ctx=canvas.getContext('2d');
const randomSeed=()=>Math.random().toString(36).slice(2,10);
let state=fresh(randomSeed());try{const s=migrate(JSON.parse(localStorage.getItem('citysim-v1')));if(s)state=s;}catch{}
let tool='inspect',hover=null,selected=null,zoom=1,pan={x:0,y:0},w=1,h=1,paused=false,speed=1,drag=null,brush=null,inspectOpen=false,moduleBuild=null,moduleSignature='';
let roadMode='grid',roadSnap='parcel',roadLevel=0;
function setRoadLevel(value){roadLevel=Math.max(0,Math.min(3,value));$('road-level').value=String(roadLevel);if(brush&&isRoadTool(brush.kind)){brush.level=roadLevel;const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,roadLevel);say(p.error||'Road elevation '+roadLevel+' · }
let overlay='none',overlayMode='live',overlayCells=new Map(),trafficCache=null;
let lastClockPaint=0,trafficPool=commuterPool(state),lastFrame=null,lastPaint=0,cityStatsCache=stats(state),roadCache=reachable(state),frameCars=[],facilityView=facilityLayout(state),operationsCache=null,marketCache=null,industryCache=null;
const colors={toolworks:'#a5b6b4',toolline:'#95a9a6',machineworks:'#a7adbd',machineline:'#979eaf',furnitureworks:'#c0aa8d',furnitureline:'#b29c82',precastworks:'#bab6ac',precastline:'#aaa99e',steelmill:'#a7a4a2',blastfurnace:'#9c9894',refinery:'#aeb4a5',distillation:'#9eaba1',sawmill:'#b9a184',sawline:'#a98e6e',foodplant:'#c3c6aa',packline:'#b5bca2',cementplant:'#b8b5a5',cementkiln:'#ada89a',home:'#e9ddbd',shop:'#9dbbc5',mine:'#a49a88',crusher:'#9d998d',coalmine:'#777f7a',coalshaft:'#888f88',ironmine:'#b39983',ironshaft:'#ad9584',oilwell:'#b8ae8c',oilpump:'#a5a18c',farm:'#bcad81',cropfield:'#a8b476',forestry:'#829b7c',loggingplot:'#72936b',depot:'#adb6b0',bulkstorage:'#b6aa94',grainstorage:'#d4c5a4',oilstorage:'#a2b0b4',timberstorage:'#ad9576',goodsdepot:'#aab7b9',factory:'#b6a2a0',rawyard:'#9f9986',processor:'#a9a3b1',assembly:'#bca6a0',warehouse:'#b2b8ab',loadingdock:'#9da9a5',power:'#d0ad78',turbine:'#c9bca0',solar:'#526e85',water:'#9dbbd1',pump:'#a4bbc0',reservoir:'#88b5c3',treatment:'#c3d3c9',recycle:'#94b698',sorter:'#a4c9ad',incinerator:'#c6a193',generator:'#e0be78',park:'#83ac79',firestation:'#b77d70',firebay:'#c7a391',clinic:'#d0ded4',ward:'#c4d5cd',police:'#91a6b8',patrol:'#a5b7c1'};
const labels={road:'Local road',street:'Main street',avenue:'Avenue',residential:'Residential',commercial:'Commercial',industrial:'Industrial',mine:'Quarry',coalmine:'Coal mine',ironmine:'Iron mine',oilwell:'Oil well',farm:'Farm',forestry:'Forestry',depot:'Storage',steelmill:'Steel mill',refinery:'Refinery',sawmill:'Sawmill',foodplant:'Food plant',cementplant:'Cement',toolworks:'Tools',machineworks:'Machinery',furnitureworks:'Furniture',precastworks:'Precast',power:'Power',water:'Water',recycle:'Recycle',park:'Park',firestation:'Fire',clinic:'Clinic',police:'Police',flatten:'Level terrain',bulldoze:'Remove',inspect:'Inspect'};
const zoneColors={residential:'#86bb82',commercial:'#83a9d4',industrial:'#d9b66f'};
function origin(){return {x:w/2+pan.x,y:h*.45-N*12*zoom+pan.y};}
function project(x,y,z=0){const o=origin();return [o.x+(x-y)*24*zoom,o.y+((x+y)*12-z)*zoom];}
let pickCell=null,pickFaces=[],groundFaces=[],deckFaces=[];
function unproject(px,py,faces=pickFaces){for(let i=faces.length-1;i>=0;i--){const {points,cell}=faces[i];let pos=false,neg=false,area=0;for(let j=0;j<points.length;j++){const a=points[j],b=points[(j+1)%points.length],cross=(b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]);area+=a[0]*b[1]-b[0]*a[1];if(cross>.001)pos=true;if(cross<-.001)neg=true;}if(Math.abs(area)>.01&&!(pos&&neg))return cell;}return {x:-1,y:-1};}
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
 const deckHit=isRoadTool(tool)&&startRoad?unproject(px,py,deckFaces):null;
 if(deckHit&&deckHit.x>=0){const t=state.tiles[id(deckHit.x,deckHit.y)];return roadSnap==='fine'?{...deckHit,subX:t.roadAnchor?.[0]??2,subY:t.roadAnchor?.[1]??2}:deckHit;}
 const p=unproject(px,py,tool==='inspect'||tool==='bulldoze'?pickFaces:groundFaces);
 if(isRoadTool(tool)&&roadSnap==='fine'&&inside(p)){
  const o=origin(),z=heightAt(p.x,p.y),diff=(px-o.x)/(24*zoom),sum=((py-o.y)/zoom+z)/12;
  return {...p,subX:Math.max(0,Math.min(3,Math.floor(((sum+diff)/2-p.x)*4))),subY:Math.max(0,Math.min(3,Math.floor(((sum-diff)/2-p.y)*4)))};
 }
 return p;
}
const heightAt=(x,y)=>x>=0&&y>=0&&x<N&&y<N?(state.tiles[id(x,y)].elevation||0)*9:0;
function localProject(x,y,z=0){return project(x,y,z+(pickCell?heightAt(pickCell.x,pickCell.y):0));}
function polygon(points,fill,stroke){if(pickCell)pickFaces.push({points,cell:pickCell});ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function tile(x,y,fill,stroke){const z=heightAt(x,y);polygon([project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)],fill,stroke);}
function block(x,y,dx,dy,z,c){const a=localProject(x,y,z),b=localProject(x+dx,y,z),d=localProject(x+dx,y+dy,z),e=localProject(x,y+dy,z);polygon([b,d,localProject(x+dx,y+dy),localProject(x+dx,y)],'#788c83');polygon([e,d,localProject(x+dx,y+dy),localProject(x,y+dy)],'#a0afa2');polygon([a,b,d,e],c,'#64796c');}
function line(a,b,c,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}
const facilityPalettes={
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
function drawRoad(x,y,k,road,overlayColor){
 const t=state.tiles[k],className=roadClass(t),width={road:9,street:13,avenue:19}[className]*zoom;
 const anchor=roadPoint(state,k,N),center=project(anchor.x,anchor.y,roadDeck(t)*9+1),neighbors=roadNeighbors(state,k,N),fine=validRoadAnchor(t.roadAnchor)||neighbors.some(j=>validRoadAnchor(state.tiles[j].roadAnchor));
 const ends=neighbors.map(j=>{
  const nx=j%N,ny=Math.floor(j/N);
  const other=roadPoint(state,j,N);return project((anchor.x+other.x)/2,(anchor.y+other.y)/2,(roadDeck(t)+roadDeck(state.tiles[j]))*4.5+1);
 });
 // Round the actual junction centerlines instead of filling square parcels.
 // The road ribbon width is independent of the land parcel.
 const path=(shift=0)=>{
  ctx.beginPath();
  if(ends.length===2&&!fine){
   ctx.moveTo(ends[0][0],ends[0][1]+shift);ctx.quadraticCurveTo(center[0],center[1]+shift,ends[1][0],ends[1][1]+shift);
  }else for(const end of ends){ctx.moveTo(center[0],center[1]+shift);ctx.lineTo(end[0],end[1]+shift);}
 };
 const color=overlayColor||road.color;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 if(raisedRoad(t)){line(project(anchor.x,anchor.y,heightAt(x,y)),center,'#6a7772',Math.max(2,4*zoom));path(3*zoom);ctx.strokeStyle='#4f605f';ctx.lineWidth=width+5*zoom;ctx.stroke();}
 if(!ends.length){ctx.fillStyle=color;ctx.beginPath();ctx.arc(center[0],center[1],width*.58,0,Math.PI*2);ctx.fill();}
 else{
  path();ctx.strokeStyle='#a3a99c';ctx.lineWidth=width+3*zoom;ctx.stroke();
  path();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  if(!overlayColor){path();ctx.strokeStyle=className==='street'?'#e9d9a4':'#dce0d4';ctx.lineWidth=Math.max(.7,zoom);ctx.setLineDash(className==='avenue'?[]:[3*zoom,3*zoom]);ctx.stroke();ctx.setLineDash([]);}
 }
 ctx.restore();
}
function drawCar(car){
 const za=roadDeck(state.tiles[car.from])*9,zb=roadDeck(state.tiles[car.to])*9;
 const ground=za+(zb-za)*car.alpha;
 const halfL=.18,halfW=.10;
 const corner=(l,w,z)=>project(car.x+car.dx*l-car.dy*w,car.y+car.dy*l+car.dx*w,ground+z);
 const a=corner(-halfL,-halfW,4),b=corner(halfL,-halfW,4),c=corner(halfL,halfW,4),d=corner(-halfL,halfW,4);
 const base=[corner(-halfL,-halfW,0),corner(halfL,-halfW,0),corner(halfL,halfW,0),corner(-halfL,halfW,0)];
 const prev=pickCell;pickCell=null; // Cars do not intercept building or road selection.
 polygon(base,'#27383055');
 polygon([b,c,base[2],base[1]],'#4c5a58');
 polygon([c,d,base[3],base[2]],'#647371');
 polygon([a,b,c,d],car.color,'#53615c');
 polygon([corner(-.055,-.085,4.4),corner(.07,-.085,4.4),corner(.07,.085,4.4),corner(-.055,.085,4.4)],'#607b80');
 pickCell=prev;
}
function urbanMarkerHeight(k){const a=urbanAppearance(state,k);return a?a.height+16:42;}
function agedColor(hex,condition){
 const value=parseInt(hex.slice(1),16),f=Math.max(0,Math.min(1,(100-condition)/100));
 const rgb=[(value>>16)&255,(value>>8)&255,value&255];
 return '#'+rgb.map((v,i)=>Math.round(v*(1-f*.72)+[124,121,105][i]*f*.72).toString(16).padStart(2,'0')).join('');
}
function urbanGroundRect(x,y,w,h,color){
 polygon([localProject(x,y,.5),localProject(x+w,y,.5),localProject(x+w,y+h,.5),localProject(x,y+h,.5)],color);
}
function drawUrbanFootprint(bounds,b,root){
 const {x,y,width:w,height:h}=bounds,q=b.quality,d=b.density,industrial=b.urban==='industrial',res=b.urban==='residential';
 const a=urbanAppearance(state,root),v=a.variant,H=a.height,wear=a.condition,roof=agedColor(a.roof,wear);
 const c=color=>agedColor(color,wear),window=a.closed?'#4e544d':c(q===1?'#657b78':'#afd0d7');
 const garden=res&&d===1&&q===3,parking=!res&&(w*h>1||d===1&&b.retail);
 const inset=garden?.23:.10,front=parking?.23:inset;
 const X=x+inset,Y=y+inset,W=w-2*inset,D=h-inset-front;
 // Setbacks are decoration only; all geometry fits inside the reserved footprint.
 if(garden){
  urbanGroundRect(x+.04,y+.04,w-.08,h-.08,c('#9ab58b'));
  urbanGroundRect(x+w*.46,y+h-.22,w*.08,.20,c('#d7c9b4'));
  for(const dx of [.10,w-.16])block(x+dx,y+h-.15,.06,.06,5,c('#6f8b69'));
 }else if(parking){
  urbanGroundRect(x+.05,y+h-.20,w-.10,.16,c('#858e88'));
  for(let p=.16;p<w-.1;p+=.24)line(localProject(x+p,y+h-.19,1),localProject(x+p,y+h-.05,1),c('#d6d9c9'),1.2*zoom);
 }
 block(X,Y,W,D,H,roof);
 // Cladding, windows and entrances on both visible facades.
 const wallY=Y+D,wallX=X+W;
 const pitch=v===1?.21:.25;
 if(industrial){
  for(let u=X+.10;u<wallX-.10;u+=pitch)line(localProject(u,wallY,7),localProject(u+.10,wallY,7),window,2.8*zoom);
  for(let u=X+.13;u<wallX-.12;u+=.35)line(localProject(u,wallY,3),localProject(u,wallY,12),c('#738078'),1.3*zoom);
  if(q===1){for(let j=0;j<d;j++)block(X+.10+j*W/(d+1),Y+.10,.10,.13,H+12,c('#969487'));}
  else if(q===2){for(let j=0;j<Math.min(3,d+1);j++)block(X+.10+j*W/(d+2),Y+.12,.14,.19,H+4,c('#b9c0b3'));}
  else for(let j=0;j<3;j++)line(localProject(X+.10,Y+D*(.25+j*.22),H+1),localProject(wallX-.10,Y+D*(.25+j*.22),H+1),c('#668a9d'),2.7*zoom);
 }else{
  const floorStep=res?9:8;
  for(let floor=8;floor<H-2;floor+=floorStep){
   for(let u=X+.12;u<wallX-.13;u+=pitch){
    line(localProject(u,wallY,floor),localProject(u+.09,wallY,floor),window,2.8*zoom);
    if(res&&d>1&&v===0)line(localProject(u-.02,wallY,floor-3),localProject(u+.11,wallY,floor-3),c('#d2d3c5'),1.8*zoom);
   }
   for(let u=Y+.12;u<wallY-.13;u+=pitch)line(localProject(wallX,u,floor),localProject(wallX,u+.09,floor),window,2.8*zoom);
   if(!res&&v===0)line(localProject(X+.06,wallY,floor-3),localProject(wallX-.06,wallY,floor-3),c('#d7dcd1'),1.1*zoom);
  }
  if(res&&d===1&&v!==1&&!garden){
   const mid=Y+D/2,peak=H+8;
   polygon([localProject(X,Y,H),localProject(wallX,Y,H),localProject(wallX,mid,peak),localProject(X,mid,peak)],c(v===0?'#9e7763':'#75877e'));
   polygon([localProject(X,mid,peak),localProject(wallX,mid,peak),localProject(wallX,wallY,H),localProject(X,wallY,H)],c(v===0?'#bc9076':'#97a69a'));
   polygon([localProject(wallX,Y,H),localProject(wallX,mid,peak),localProject(wallX,wallY,H)],roof);
  }else if(garden||d>1&&v===2){
   block(X+W*.24,Y+D*.24,W*.52,D*.52,H+5,c('#d0d7c9'));
  }else if(d>1&&!res&&!b.retail){
   block(X+W*.32,Y+D*.32,W*.36,D*.36,H+4,c('#a8b9bb'));
  }
  if(b.retail){
   line(localProject(X+.06,wallY,7),localProject(wallX-.06,wallY,7),a.closed?'#77766a':c(['#d6b37a','#799ba7','#9cae81'][v]),3.4*zoom);
   if(v===0)for(let u=X+.13;u<wallX-.10;u+=.20)line(localProject(u,wallY,7),localProject(u+.055,wallY,7),c('#f4e5c9'),3.4*zoom);
  }else line(localProject(X+W*.5,wallY,1),localProject(X+W*.5,wallY,6),c('#60776d'),3.5*zoom);
 }
 if(wear<=50){
  line(localProject(X+W*.62,wallY,H*.63),localProject(X+W*.56,wallY,H*.40),c('#605e55'),1.1*zoom);
  line(localProject(X+W*.56,wallY,H*.40),localProject(X+W*.65,wallY,H*.25),c('#605e55'),1.1*zoom);
 }
 if(a.closed){
  for(let u=X+.13;u<wallX-.12;u+=pitch)line(localProject(u,wallY,4),localProject(u+.10,wallY,10),'#82765f',2.4*zoom);
 }
}
function render(){
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#d8e2d2';ctx.fillRect(0,0,w,h);
 pickFaces=[];groundFaces=[];deckFaces=[];const roads=roadCache,cityStats=cityStatsCache;frameCars=trafficFrame(trafficPool,state.minute,N);const carsByCell=new Map();for(const car of frameCars){if(!carsByCell.has(car.cell))carsByCell.set(car.cell,[]);carsByCell.get(car.cell).push(car);}
 // Clip traversal to a padded isometric viewport. Include tall buildings
 // and the frontmost parcel of merged lots even if the ground is offscreen.
 const raised=[];const o=origin(),padX=120*zoom,padY=240*zoom;
 const minSum=Math.max(0,Math.floor((-o.y-padY)/(12*zoom))),maxSum=Math.min(2*N-2,Math.ceil((h-o.y+padY)/(12*zoom)));
 const minDiff=(-o.x-padX)/(24*zoom),maxDiff=(w-o.x+padX)/(24*zoom);
 for(let sum=minSum;sum<=maxSum;sum++)for(let x=Math.max(0,sum-N+1,Math.floor((sum+minDiff)/2));x<=Math.min(N-1,sum,Math.ceil((sum+maxDiff)/2));x++){
  const y=sum-x;const k=id(x,y),t=state.tiles[k],z=heightAt(x,y);pickCell={x,y};
  const east=heightAt(x+1,y),south=heightAt(x,y+1);
  if(z>east)polygon([project(x+1,y,z),project(x+1,y+1,z),project(x+1,y+1,east),project(x+1,y,east)],'#889980');
  if(z>south)polygon([project(x,y+1,z),project(x+1,y+1,z),project(x+1,y+1,south),project(x,y+1,south)],'#9dad91');
  const level=t.elevation||0;
  const greens=['#b8cda4','#b5c99e','#b0c59a','#a9bf93','#a3b98d','#9eb38a','#97ab85','#91a47f','#8c9d79','#8b9774','#919877','#9ca083','#a9ab8e'];
  const land=t.terrain==='water'?'#9bbdc3':t.terrain==='sand'?'#d5cba9':t.terrain==='forest'?(level>=8?'#8b9e7c':'#9fb990'):greens[Math.min(12,level)];
  tile(x,y,(overlay==='air'||overlay==='soil'||overlay.startsWith('resource'))?overlayCells.get(k)?.level.color||land:land,'#aabd9e');groundFaces.push(pickFaces[pickFaces.length-1]);
  const root=urbanRoot(state,k),bounds=root!==null?urbanBounds(state,root):null;
  if(bounds&&bounds.lots.length>1){
   const b=catalog[state.tiles[root].kind];tile(x,y,b.density===1&&b.quality===3&&b.urban==='residential'?'#9db78d':zoneColors[b.urban]||'#a6b59e');
   const last=bounds.lots[bounds.lots.length-1];
   if(k===last){
    pickCell={x:root%N,y:Math.floor(root/N)};drawUrbanFootprint(bounds,b,root);
    if(closedBuilding(state,root)){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2,urbanMarkerHeight(root));ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
    const marker=overlayCells.get(root);if(marker){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2, urbanMarkerHeight(root));ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.stroke();}
   }
   continue;
  }
  if(t.kind==='road'){
   const road=roadTypes[roadClass(t)];if(raisedRoad(t))raised.push({x,y,k,road});else drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
   for(const car of (carsByCell.get(k)||[]).sort((a,b)=>(a.x+a.y)-(b.x+b.y)))if(!raisedRoad(state.tiles[car.from])&&!raisedRoad(state.tiles[car.to]))drawCar(car);
  }else if(t.kind){
   const v=t.kind;if(facilityView.cells.has(k))drawFacilityPad(x,y,k);else tile(x,y,t.zone?zoneColors[t.zone]:'#a6b59e');
   if(v==='park'){block(x+.34,y+.34,.32,.32,10,colors[v]);}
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
   }else if(!active(state,k,roads)||(t.zone&&(cityStats.utilities.cells.get(k)?.service??0)<1)||(cityStats.wasteReport.cells.get(k)?.stock||0)>=6){const [px,py]=localProject(x+.5,y+.5,35);ctx.fillStyle='#b76c48';ctx.beginPath();ctx.arc(px,py,3.5*zoom,0,Math.PI*2);ctx.fill();}
  }else if(t.zone){
   tile(x,y,overlayCells.get(k)?.level.color||zoneColors[t.zone]||land,'#f4f5df');
   if(zoneStatus(state,k,cityStats,roads)?.code==='road'){const [px,py]=localProject(x+.5,y+.5,1);ctx.fillStyle='#a25739';ctx.fillRect(px-2*zoom,py-2*zoom,4*zoom,4*zoom);}
  }else if(t.terrain==='forest'){
   for(const [dx,dy,h] of [[.26,.30,13],[.66,.62,19]]){block(x+dx-.035,y+dy-.035,.07,.07,6,'#897e65');const a=localProject(x+dx,y+dy,h),b=localProject(x+dx+.19,y+dy+.16,4),c=localProject(x+dx-.18,y+dy+.16,4),d=localProject(x+dx-.18,y+dy-.15,4);polygon([a,b,c],'#577e5f');polygon([a,c,d],'#75966d');}
  }
 }
 pickCell=null;
 for(const {x,y,k,road} of raised){
  drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
  const pt=roadPoint(state,k,N),c=project(pt.x,pt.y,roadDeck(state.tiles[k])*9+1),radius=({road:5,street:7,avenue:10}[roadClass(state.tiles[k])]+2)*zoom;
  const hit={cell:{x,y},points:[[c[0]-radius,c[1]-radius],[c[0]+radius,c[1]-radius],[c[0]+radius,c[1]+radius],[c[0]-radius,c[1]+radius]]};
  deckFaces.push(hit);pickFaces.push(hit);
 }
 for(const car of frameCars)if(raisedRoad(state.tiles[car.from])||raisedRoad(state.tiles[car.to]))drawCar(car);
 drawFacilitySelection();
 if(moduleBuild){const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);for(const k of option?.cells||[])tile(k%N,Math.floor(k/N),'#8bcaa477','#3a855b');}
 if(brush){
  const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level);
  if(p.elevated){
   const pts=p.profile.map(c=>project(c.x+(c.anchor?(c.anchor[0]+.5)/4:.5),c.y+(c.anchor?(c.anchor[1]+.5)/4:.5),c.deck*9+3));
   for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],p.error?'#d35e54':'#fff',Math.max(3,6*zoom));
   if(p.error)for(const c of p.cells)tile(c.x,c.y,'#d35e5433','#b5483c');
  }else{
  if(isRoadTool(brush.kind)&&p.cells.length>1&&!p.fine){
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();p.cells.forEach((c,i)=>{const pt=project(c.x+.5,c.y+.5,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...pt);else ctx.moveTo(...pt);});ctx.strokeStyle=p.error?'#b5483c':'#ffffff';ctx.lineWidth=3*zoom;ctx.stroke();ctx.restore();
  }
  for(const c of p.cells){
   if(p.fine&&!p.error)continue;
   const color=p.error?'#d35e5477':brush.kind==='flatten'?'#f0d07b55':isRoadTool(brush.kind)?roadTypes[brush.kind].color+'a0':zoneColors[brush.kind]+'a0';
   tile(c.x,c.y,color,p.error?'#b5483c':'#fff');
   if(brush.kind==='flatten'&&!p.error&&heightAt(c.x,c.y)!==p.target*9){
    const z=p.target*9;
    polygon([project(c.x,c.y,z),project(c.x+1,c.y,z),project(c.x+1,c.y+1,z),project(c.x,c.y+1,z)],'#ffe6a24d','#d99a37');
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
 if(isRoadTool(tool)&&roadSnap==='fine'&&hover&&inside(hover)){
  const x=hover.x,y=hover.y,z=heightAt(x,y)+3;
  for(let i=1;i<4;i++){line(project(x+i/4,y,z),project(x+i/4,y+1,z),'#f8faf399',.7);line(project(x,y+i/4,z),project(x+1,y+i/4,z),'#f8faf399',.7);}
  if(Number.isInteger(hover.subX)){
   const a=x+hover.subX/4,b=y+hover.subY/4;polygon([project(a,b,z),project(a+.25,b,z),project(a+.25,b+.25,z),project(a,b+.25,z)],'#ffed9866','#fff');
  }
 }
 for(const p of [selected,hover])if(p&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N){
  const k=id(p.x,p.y),lots=urbanLots(state,k);
  for(const j of lots.length?lots:[k])tile(j%N,Math.floor(j/N),p===hover?'#ffffff22':'#ffeb7833',p===hover?'#fff':'#e3a94d');
 }
 if(tool==='inspect'&&selected){const [px,py]=project(selected.x+.5,selected.y+.5,heightAt(selected.x,selected.y)+(state.tiles[id(selected.x,selected.y)].kind&&state.tiles[id(selected.x,selected.y)].kind!=='road'?42:5));ctx.beginPath();ctx.moveTo(px-5,py-8);ctx.lineTo(px+5,py-8);ctx.lineTo(px,py);ctx.closePath();ctx.fillStyle='#e3a94d';ctx.fill();}
}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);render();}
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
function refresh(){if(state.inventoryVersion!==1)initializeInventories(state);const a=stats(state),people=citizenSummary(state);cityStatsCache=a;roadCache=reachable(state);facilityView=facilityLayout(state);trafficPool=commuterPool(state);operationsCache=operationReport(state,a,trafficPool.productivity,roadCache);marketCache=marketBalance(state,a,operationsCache.totals);industryCache=industryDiagnostics(state,a,operationsCache,marketCache);if($('market-panel').open)updateMarket();if($('tax-panel').open){updateTaxPanel();if(!$('budget-view').hidden)updateBudgetPanel();}updateClock();$('employment-summary').textContent=people.employed+' / '+people.workers+' workers employed · '+people.averageCommute+' tiles average commute';const e=citizenEconomySummary(state);$('citizen-economy-summary').textContent='Residents: '+e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';$('citizen-finance-summary').textContent='Avg. income $'+e.averageIncome+'/day · Savings $'+e.averageSavings+' · '+e.financialStress+' in financial stress';const hh=householdSummary(state);$('household-summary').textContent=hh.households+' households · Rent $'+hh.rent+' / $'+hh.rentDue+' · '+hh.burdened+' behind on rent';const labor=laborMarket(state,roadCache);$('labor-summary').textContent='Jobs filled: '+Object.entries(labor.totals).map(([role,r])=>role+' '+r.filled+'/'+r.positions).join(' · ');$('qualification-summary').textContent='Qualified workers: '+Object.entries(labor.qualifications).map(([role,n])=>role+' '+n).join(' · ');const migration=migrationReport(state,a,roadCache),ledger=state.migration||{};$('migration-summary').textContent='Migration: +'+(ledger.arrivals||0)+' / −'+(ledger.departures||0)+' residents · '+(ledger.moves||0)+' household moves';$('migration-pressure').textContent=migration.reason+' · '+migration.starterBeds+' affordable beds · '+migration.openJobs+' open jobs';$('world-seed').textContent=state.seed+' · '+N+' × '+N+' tiles';$('utility-summary').textContent='Power delivered '+a.utilities.power.supplied+'/'+a.powerNeed+' · Water delivered '+a.utilities.water.supplied+'/'+a.waterNeed+' · Waste collection '+a.wasteReport.collected+'/'+a.wasteReport.need;$('lifecycle-summary').textContent='Buildings: '+a.deteriorating+' deteriorating · '+a.abandoned+' abandoned';$('environment-summary').textContent='Environment: '+a.pollution.polluted+' severe tiles · Wellbeing '+a.happiness+'% · Land '+a.neighborhood.averageLandValue+'/100';$('safety-summary').textContent='Fire '+a.emergency.fire.covered+'/'+a.emergency.fire.need+' · Health '+a.emergency.health.covered+'/'+a.emergency.health.need+' · Police '+a.emergency.security.covered+'/'+a.emergency.security.need;$('resource-summary').textContent='Coal '+(state.coal||0)+'/'+a.rawStorage.coal+' · Iron '+(state.iron||0)+'/'+a.rawStorage.iron+' · Oil '+(state.oil||0)+'/'+a.rawStorage.oil+' · Crops '+(state.crops||0)+'/'+a.rawStorage.crops+' · Timber '+(state.timber||0)+'/'+a.rawStorage.timber;$('product-summary').textContent='Products: '+Object.entries(a.productStorage).map(([key,cap])=>key+' '+(state[key]||0)+'/'+cap).join(' · ');$('production-summary').textContent='Production last day: '+(state.lastIndustry?.recipes?Object.entries(state.lastIndustry.recipes).filter(([,r])=>r.batches>0).map(([key,r])=>key+' '+Object.values(r.produced).reduce((n,v)=>n+v,0)).join(' · ')||'No production':state.lastIndustry?state.lastIndustry.produced+' materials':'No completed day');const consumption=state.lastIndustry?.consumption;$('consumption-summary').textContent=consumption?'Local consumption: '+['food','furniture','tools','machinery','fuel'].map(key=>key+' '+consumption.products[key].sold+'/'+consumption.products[key].need).join(' · ')+' · Construction components '+consumption.construction:'Local consumption: no completed day';$('household-consumption-summary').textContent=consumption?.householdTrade?'Household purchases $'+consumption.householdTrade.spending+' · Food '+consumption.householdTrade.products.food.sold+'/'+consumption.householdTrade.products.food.need:'Household purchases: no completed day';$('budget-summary').textContent='Upkeep $'+a.upkeep+'/day'+(state.lastBudget?' · Taxes $'+state.lastBudget.taxes+' · Last day '+(state.lastBudget.net>=0?'+$':'−$')+Math.abs(state.lastBudget.net):'');const detail=demandByTier(state,a,roadCache),d=detail.totals,g=growthSummary(state,a,roadCache);for(const [zone,rows] of Object.entries(detail.segments))for(const r of rows){const bar=$('demand-'+zone+'-'+r.tier),label=$('pressure-'+zone+'-'+r.tier);bar.style.width=r.pressure+'%';label.textContent=r.pressure;bar.parentElement.setAttribute('aria-label',zone+' tier '+r.tier+' demand '+r.pressure+' of 100');bar.parentElement.title='Target '+r.wanted+' · Capacity '+r.supply;}for(const [k,v] of Object.entries(d)){const bar=$('demand-'+k);bar.style.width=v+'%';bar.parentElement.setAttribute('aria-label',k+' demand '+v+'%');$('growth-'+k).textContent=g.zones[k].built+'/'+g.zones[k].total;}const notes=[];if(g.blocked.ready)notes.push(g.blocked.ready+' ready to develop');if(g.blocked.road)notes.push(g.blocked.road+' need road access');if(g.blocked.services)notes.push(g.blocked.services+' need more utilities');if(g.blocked.demand)notes.push(g.blocked.demand+' waiting for demand');if(g.blocked.population)notes.push(g.blocked.population+' waiting for residents');if(a.service<1&&a.buildings)notes.push('Utility shortage: check distance and supply capacity');if(a.pollution.polluted)notes.push(a.pollution.polluted+' heavily polluted tiles');if(a.wasteReport.backlog)notes.push(a.wasteReport.backlog+' garbage awaiting collection');if(consumption){for(const key of ['food','furniture','tools','machinery','fuel'])if(consumption.products[key].unmet>0)notes.push(key+' local demand unmet');}if(state.stone>=a.stoneStorage)notes.push('Stone storage full');for(const key of ['coal','iron','oil','crops','timber'])if(state[key]>=a.rawStorage[key])notes.push(key+' storage full');if(state.materials>=a.goodsStorage)notes.push('Goods storage full');for(const [key,cap] of Object.entries(a.productStorage))if(state[key]>=cap)notes.push(key+' storage full');$('growth-notes').textContent=(paused?'Simulation paused. ':'')+(notes.join(' · ')||'Paint zones along connected roads.');$('metrics').replaceChildren(...[['Funds','$'+Math.round(state.money).toLocaleString()],['People',state.pop],['Jobs',a.jobs],['Power',a.power+'/'+a.powerNeed],['Water',a.water+'/'+a.waterNeed],['Waste',a.wasteReport.backlog+' stored'],['Stone',state.stone+'/'+a.stoneStorage],['Goods',state.materials+'/'+a.goodsStorage],['Day',state.day]].map(([k,v])=>{const el=document.createElement('div');el.className='metric';const small=document.createElement('small'),b=document.createElement('b');small.textContent=k;b.textContent=v;el.append(small,b);return el;}));updateInspector(a);render();}
function updateClock(){
 const minute=state.minute??360,r=routineSummary(trafficPool,minute),traffic=trafficStatus(trafficPool,minute);trafficCache=traffic;updateOverlay();
 $('city-clock').textContent=clockLabel(minute);
 $('traffic-summary').textContent=r.roadTrips+' on the road · '+r.working+' working · '+r.shopping+' shopping';$('congestion-summary').textContent=traffic.congested+' congested tiles · '+Math.round(traffic.averageDelay)+' min avg. work delay · '+Math.round(traffic.productivity*100)+'% expected work efficiency';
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
 if(state.tiles[id(selected.x,selected.y)].kind==='road'){const k=id(selected.x,selected.y),live=trafficCell(state,k,trafficCache,trafficPool,state.minute),forecast=trafficCell(state,k,trafficCache,trafficPool,state.minute,'forecast');data.rows.push(['Current vehicles',String(live.count)],['Road capacity',String(live.capacity)],['Traffic',live.level.label],['Current load',Math.round(live.ratio*100)+'%'],['Forecast load',Math.round(forecast.ratio*100)+'%']);}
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
for(const [k,label] of Object.entries(labels)){const b=document.createElement('button');b.type='button';b.textContent=label;const small=document.createElement('small');small.textContent=k==='flatten'?'$'+EARTHWORK_COST+'/level':isRoadTool(k)?'$'+roadTypes[k].cost+'/tile':zones[k]?'$'+zones[k].cost+'/tile':catalog[k]?'$'+catalog[k].cost:'—';b.append(small);b.dataset.tool=k;b.classList.toggle('selected',k===tool);b.setAttribute('aria-pressed',String(k===tool));if(k==='inspect')b.setAttribute('aria-controls','inspector');b.onclick=()=>{tool=k;document.querySelectorAll('[data-tool]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});brush=null;moduleBuild=null;inspectOpen=k==='inspect';if(k!=='inspect')selected=null;canvas.style.cursor=k==='inspect'?'pointer':'crosshair';if(catalog[k]?.resource){const r=catalog[k].resource;setOverlay('resource'+r[0].toUpperCase()+r.slice(1));}say(k==='inspect'?'Click a building, zone or terrain to inspect':k==='flatten'?'Drag from a reference elevation to level an area. Water and occupied tiles are protected.':zones[k]||isRoadTool(k)?'Click and drag to build or upgrade':catalog[k]?.parent?'Place beside a recycling center':label+' selected');refresh();};$('tools').append(b);}
$('road-level').onchange=e=>setRoadLevel(Number(e.target.value));
$('road-snap').onchange=e=>{roadSnap=e.target.value;brush=null;say(roadSnap==='fine'?'Fine construction · 4 × 4 microgrid · drag from any highlighted point':'Parcel-center construction');render();};
$('road-mode').onchange=e=>{roadMode=e.target.value;if(brush&&isRoadTool(brush.kind))brush=null;say('Road layout: '+e.target.selectedOptions[0].textContent+' · drag between endpoints');render();};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const inside=p=>p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2||e.button===1||e.shiftKey){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 const p=pointerCell(e,true);
 if(moduleBuild){if(!inside(p))return;const k=id(p.x,p.y),error=modulePlan(state,moduleBuild.parent,moduleBuild.kind,k);if(error){say(error);return;}
  const {parent,kind}=moduleBuild,err=place(state,p.x,p.y,kind,parent);
  if(err){say(err);return;}selected={x:parent%N,y:Math.floor(parent/N)};moduleBuild=null;say(catalog[kind].name+' added to facility');refresh();return;}
 if(tool==='inspect')inspectOpen=true;if(!inside(p)){if(tool==='inspect'){selected=null;refresh();}return;}selected=p;
 if(isRoadTool(tool)||zones[tool]||tool==='flatten'){brush={from:p,to:p,kind:tool,mode:roadMode,level:roadLevel};canvas.setPointerCapture(e.pointerId);const b=plan(state,p,p,tool,roadMode,roadLevel);say(b.error||(tool==='flatten'?'Level '+b.target+' · drag to select area':labels[tool]+' · $'+b.cost));}
 else if(tool!=='inspect'){const err=place(state,p.x,p.y,tool);say(err||labels[tool]+' placed');}else say('Inspecting '+inspectTile(state,p.x,p.y).title);refresh();
});
canvas.addEventListener('pointermove',e=>{
 if(drag){pan.x+=e.clientX-drag.x;pan.y+=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};}
 else{hover=pointerCell(e);if(brush&&inside(hover)){brush.to=hover;const b=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level);say(b.error||(brush.kind==='flatten'?'Level '+b.target+' · Cut '+b.cut+' · Fill '+b.fill+' · $'+b.cost:labels[brush.kind]+' · '+b.changes.length+' tiles'+(b.fine&&!b.elevated?' · '+b.micro.reduce((n,r)=>n+r.mask.toString(2).replace(/0/g,'').length,0)+' microcells':'')+' · $'+b.cost));}}
 render();
});
canvas.addEventListener('pointerup',e=>{
 if(brush){const p=pointerCell(e);if(inside(p)){const b=buildArea(state,brush.from,p,brush.kind,brush.mode,brush.level);say(b.error||b.changes.length+(brush.kind==='flatten'?' tiles leveled to '+b.target:zones[brush.kind]?' tiles zoned · buildings develop automatically':' road tiles built')+' · $'+b.cost);selected=p;}else say('Construction cancelled');brush=null;}
 drag=null;refresh();
});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(brush)say('Construction cancelled');brush=null;drag=null;render();});
canvas.addEventListener('pointerleave',()=>{hover=null;render();});
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;const o=origin();zoom=Math.max(.45,Math.min(2.8,zoom*Math.exp(-e.deltaY*.001)));const n=origin();pan.x+=e.offsetX-(n.x+(e.offsetX-o.x)*zoom/old);pan.y+=e.offsetY-(n.y+(e.offsetY-o.y)*zoom/old);render();},{passive:false});
window.addEventListener('keydown',e=>{if(isRoadTool(tool)&&!e.target.matches?.('input,textarea')&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();setRoadLevel(roadLevel+(e.key==='PageUp'?1:-1));return;}if(e.target.matches?.('input,textarea,select'))return;if(e.key==='Escape'){if(moduleBuild){moduleBuild=null;say('Expansion cancelled');}else if(brush){brush=null;say('Construction cancelled');}else{selected=null;inspectOpen=false;}refresh();return;}const d={w:[0,45],s:[0,-45],a:[45,0],d:[-45,0]}[e.key.toLowerCase()];if(d){pan.x+=d[0];pan.y+=d[1];render();}});window.addEventListener('resize',resize);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';refresh();};$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×';};
function save(){try{localStorage.setItem('citysim-v1',JSON.stringify(state));say('Town saved locally');}catch{say('Local storage unavailable');}}
$('save').onclick=save;$('reset').onclick=()=>{const seed=prompt('Enter a world seed, or leave blank for a random map. This replaces the local save.','');if(seed!==null){state=fresh(seed.trim()||randomSeed());selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;pan={x:0,y:0};zoom=1;save();refresh();}};
canvas.style.cursor='pointer';
function animate(now){
 const dt=lastFrame===null?0:Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!paused){
  const result=advanceTime(state,dt*speed*1440/DAY_SECONDS);
  if(result.changed){refresh();}
  else if(now-lastPaint>=1000/30&&trafficPool.total){lastPaint=now;render();}
  if(now-lastClockPaint>=200){lastClockPaint=now;updateClock();if(tool==='inspect'&&inspectOpen&&selected)updateInspector(cityStatsCache);if(overlay!=='none'&&!trafficPool.total)render();}
 }
 requestAnimationFrame(animate);
}
resize();refresh();requestAnimationFrame(animate);
+p.cost);}else say('Road elevation: '+(roadLevel?'+'+roadLevel:'Ground')+' · Page Up / Page Down');render();}
let overlay='none',overlayMode='live',overlayCells=new Map(),trafficCache=null;
let lastClockPaint=0,trafficPool=commuterPool(state),lastFrame=null,lastPaint=0,cityStatsCache=stats(state),roadCache=reachable(state),frameCars=[],facilityView=facilityLayout(state),operationsCache=null,marketCache=null,industryCache=null;
const colors={toolworks:'#a5b6b4',toolline:'#95a9a6',machineworks:'#a7adbd',machineline:'#979eaf',furnitureworks:'#c0aa8d',furnitureline:'#b29c82',precastworks:'#bab6ac',precastline:'#aaa99e',steelmill:'#a7a4a2',blastfurnace:'#9c9894',refinery:'#aeb4a5',distillation:'#9eaba1',sawmill:'#b9a184',sawline:'#a98e6e',foodplant:'#c3c6aa',packline:'#b5bca2',cementplant:'#b8b5a5',cementkiln:'#ada89a',home:'#e9ddbd',shop:'#9dbbc5',mine:'#a49a88',crusher:'#9d998d',coalmine:'#777f7a',coalshaft:'#888f88',ironmine:'#b39983',ironshaft:'#ad9584',oilwell:'#b8ae8c',oilpump:'#a5a18c',farm:'#bcad81',cropfield:'#a8b476',forestry:'#829b7c',loggingplot:'#72936b',depot:'#adb6b0',bulkstorage:'#b6aa94',grainstorage:'#d4c5a4',oilstorage:'#a2b0b4',timberstorage:'#ad9576',goodsdepot:'#aab7b9',factory:'#b6a2a0',rawyard:'#9f9986',processor:'#a9a3b1',assembly:'#bca6a0',warehouse:'#b2b8ab',loadingdock:'#9da9a5',power:'#d0ad78',turbine:'#c9bca0',solar:'#526e85',water:'#9dbbd1',pump:'#a4bbc0',reservoir:'#88b5c3',treatment:'#c3d3c9',recycle:'#94b698',sorter:'#a4c9ad',incinerator:'#c6a193',generator:'#e0be78',park:'#83ac79',firestation:'#b77d70',firebay:'#c7a391',clinic:'#d0ded4',ward:'#c4d5cd',police:'#91a6b8',patrol:'#a5b7c1'};
const labels={road:'Local road',street:'Main street',avenue:'Avenue',residential:'Residential',commercial:'Commercial',industrial:'Industrial',mine:'Quarry',coalmine:'Coal mine',ironmine:'Iron mine',oilwell:'Oil well',farm:'Farm',forestry:'Forestry',depot:'Storage',steelmill:'Steel mill',refinery:'Refinery',sawmill:'Sawmill',foodplant:'Food plant',cementplant:'Cement',toolworks:'Tools',machineworks:'Machinery',furnitureworks:'Furniture',precastworks:'Precast',power:'Power',water:'Water',recycle:'Recycle',park:'Park',firestation:'Fire',clinic:'Clinic',police:'Police',flatten:'Level terrain',bulldoze:'Remove',inspect:'Inspect'};
const zoneColors={residential:'#86bb82',commercial:'#83a9d4',industrial:'#d9b66f'};
function origin(){return {x:w/2+pan.x,y:h*.45-N*12*zoom+pan.y};}
function project(x,y,z=0){const o=origin();return [o.x+(x-y)*24*zoom,o.y+((x+y)*12-z)*zoom];}
let pickCell=null,pickFaces=[],groundFaces=[],deckFaces=[];
function unproject(px,py,faces=pickFaces){for(let i=faces.length-1;i>=0;i--){const {points,cell}=faces[i];let pos=false,neg=false,area=0;for(let j=0;j<points.length;j++){const a=points[j],b=points[(j+1)%points.length],cross=(b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]);area+=a[0]*b[1]-b[0]*a[1];if(cross>.001)pos=true;if(cross<-.001)neg=true;}if(Math.abs(area)>.01&&!(pos&&neg))return cell;}return {x:-1,y:-1};}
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
 const deckHit=isRoadTool(tool)&&startRoad?unproject(px,py,deckFaces):null;
 if(deckHit&&deckHit.x>=0){const t=state.tiles[id(deckHit.x,deckHit.y)];return roadSnap==='fine'?{...deckHit,subX:t.roadAnchor?.[0]??2,subY:t.roadAnchor?.[1]??2}:deckHit;}
 const p=unproject(px,py,tool==='inspect'||tool==='bulldoze'?pickFaces:groundFaces);
 if(isRoadTool(tool)&&roadSnap==='fine'&&inside(p)){
  const o=origin(),z=heightAt(p.x,p.y),diff=(px-o.x)/(24*zoom),sum=((py-o.y)/zoom+z)/12;
  return {...p,subX:Math.max(0,Math.min(3,Math.floor(((sum+diff)/2-p.x)*4))),subY:Math.max(0,Math.min(3,Math.floor(((sum-diff)/2-p.y)*4)))};
 }
 return p;
}
const heightAt=(x,y)=>x>=0&&y>=0&&x<N&&y<N?(state.tiles[id(x,y)].elevation||0)*9:0;
function localProject(x,y,z=0){return project(x,y,z+(pickCell?heightAt(pickCell.x,pickCell.y):0));}
function polygon(points,fill,stroke){if(pickCell)pickFaces.push({points,cell:pickCell});ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}}
function tile(x,y,fill,stroke){const z=heightAt(x,y);polygon([project(x,y,z),project(x+1,y,z),project(x+1,y+1,z),project(x,y+1,z)],fill,stroke);}
function block(x,y,dx,dy,z,c){const a=localProject(x,y,z),b=localProject(x+dx,y,z),d=localProject(x+dx,y+dy,z),e=localProject(x,y+dy,z);polygon([b,d,localProject(x+dx,y+dy),localProject(x+dx,y)],'#788c83');polygon([e,d,localProject(x+dx,y+dy),localProject(x,y+dy)],'#a0afa2');polygon([a,b,d,e],c,'#64796c');}
function line(a,b,c,width){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();}
const facilityPalettes={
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
function drawRoad(x,y,k,road,overlayColor){
 const t=state.tiles[k],className=roadClass(t),width={road:9,street:13,avenue:19}[className]*zoom;
 const anchor=roadPoint(state,k,N),center=project(anchor.x,anchor.y,roadDeck(t)*9+1),neighbors=roadNeighbors(state,k,N),fine=validRoadAnchor(t.roadAnchor)||neighbors.some(j=>validRoadAnchor(state.tiles[j].roadAnchor));
 const ends=neighbors.map(j=>{
  const nx=j%N,ny=Math.floor(j/N);
  const other=roadPoint(state,j,N);return project((anchor.x+other.x)/2,(anchor.y+other.y)/2,(roadDeck(t)+roadDeck(state.tiles[j]))*4.5+1);
 });
 // Round the actual junction centerlines instead of filling square parcels.
 // The road ribbon width is independent of the land parcel.
 const path=(shift=0)=>{
  ctx.beginPath();
  if(ends.length===2&&!fine){
   ctx.moveTo(ends[0][0],ends[0][1]+shift);ctx.quadraticCurveTo(center[0],center[1]+shift,ends[1][0],ends[1][1]+shift);
  }else for(const end of ends){ctx.moveTo(center[0],center[1]+shift);ctx.lineTo(end[0],end[1]+shift);}
 };
 const color=overlayColor||road.color;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 if(raisedRoad(t)){line(project(anchor.x,anchor.y,heightAt(x,y)),center,'#6a7772',Math.max(2,4*zoom));path(3*zoom);ctx.strokeStyle='#4f605f';ctx.lineWidth=width+5*zoom;ctx.stroke();}
 if(!ends.length){ctx.fillStyle=color;ctx.beginPath();ctx.arc(center[0],center[1],width*.58,0,Math.PI*2);ctx.fill();}
 else{
  path();ctx.strokeStyle='#a3a99c';ctx.lineWidth=width+3*zoom;ctx.stroke();
  path();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  if(!overlayColor){path();ctx.strokeStyle=className==='street'?'#e9d9a4':'#dce0d4';ctx.lineWidth=Math.max(.7,zoom);ctx.setLineDash(className==='avenue'?[]:[3*zoom,3*zoom]);ctx.stroke();ctx.setLineDash([]);}
 }
 ctx.restore();
}
function drawCar(car){
 const za=roadDeck(state.tiles[car.from])*9,zb=roadDeck(state.tiles[car.to])*9;
 const ground=za+(zb-za)*car.alpha;
 const halfL=.18,halfW=.10;
 const corner=(l,w,z)=>project(car.x+car.dx*l-car.dy*w,car.y+car.dy*l+car.dx*w,ground+z);
 const a=corner(-halfL,-halfW,4),b=corner(halfL,-halfW,4),c=corner(halfL,halfW,4),d=corner(-halfL,halfW,4);
 const base=[corner(-halfL,-halfW,0),corner(halfL,-halfW,0),corner(halfL,halfW,0),corner(-halfL,halfW,0)];
 const prev=pickCell;pickCell=null; // Cars do not intercept building or road selection.
 polygon(base,'#27383055');
 polygon([b,c,base[2],base[1]],'#4c5a58');
 polygon([c,d,base[3],base[2]],'#647371');
 polygon([a,b,c,d],car.color,'#53615c');
 polygon([corner(-.055,-.085,4.4),corner(.07,-.085,4.4),corner(.07,.085,4.4),corner(-.055,.085,4.4)],'#607b80');
 pickCell=prev;
}
function urbanMarkerHeight(k){const a=urbanAppearance(state,k);return a?a.height+16:42;}
function agedColor(hex,condition){
 const value=parseInt(hex.slice(1),16),f=Math.max(0,Math.min(1,(100-condition)/100));
 const rgb=[(value>>16)&255,(value>>8)&255,value&255];
 return '#'+rgb.map((v,i)=>Math.round(v*(1-f*.72)+[124,121,105][i]*f*.72).toString(16).padStart(2,'0')).join('');
}
function urbanGroundRect(x,y,w,h,color){
 polygon([localProject(x,y,.5),localProject(x+w,y,.5),localProject(x+w,y+h,.5),localProject(x,y+h,.5)],color);
}
function drawUrbanFootprint(bounds,b,root){
 const {x,y,width:w,height:h}=bounds,q=b.quality,d=b.density,industrial=b.urban==='industrial',res=b.urban==='residential';
 const a=urbanAppearance(state,root),v=a.variant,H=a.height,wear=a.condition,roof=agedColor(a.roof,wear);
 const c=color=>agedColor(color,wear),window=a.closed?'#4e544d':c(q===1?'#657b78':'#afd0d7');
 const garden=res&&d===1&&q===3,parking=!res&&(w*h>1||d===1&&b.retail);
 const inset=garden?.23:.10,front=parking?.23:inset;
 const X=x+inset,Y=y+inset,W=w-2*inset,D=h-inset-front;
 // Setbacks are decoration only; all geometry fits inside the reserved footprint.
 if(garden){
  urbanGroundRect(x+.04,y+.04,w-.08,h-.08,c('#9ab58b'));
  urbanGroundRect(x+w*.46,y+h-.22,w*.08,.20,c('#d7c9b4'));
  for(const dx of [.10,w-.16])block(x+dx,y+h-.15,.06,.06,5,c('#6f8b69'));
 }else if(parking){
  urbanGroundRect(x+.05,y+h-.20,w-.10,.16,c('#858e88'));
  for(let p=.16;p<w-.1;p+=.24)line(localProject(x+p,y+h-.19,1),localProject(x+p,y+h-.05,1),c('#d6d9c9'),1.2*zoom);
 }
 block(X,Y,W,D,H,roof);
 // Cladding, windows and entrances on both visible facades.
 const wallY=Y+D,wallX=X+W;
 const pitch=v===1?.21:.25;
 if(industrial){
  for(let u=X+.10;u<wallX-.10;u+=pitch)line(localProject(u,wallY,7),localProject(u+.10,wallY,7),window,2.8*zoom);
  for(let u=X+.13;u<wallX-.12;u+=.35)line(localProject(u,wallY,3),localProject(u,wallY,12),c('#738078'),1.3*zoom);
  if(q===1){for(let j=0;j<d;j++)block(X+.10+j*W/(d+1),Y+.10,.10,.13,H+12,c('#969487'));}
  else if(q===2){for(let j=0;j<Math.min(3,d+1);j++)block(X+.10+j*W/(d+2),Y+.12,.14,.19,H+4,c('#b9c0b3'));}
  else for(let j=0;j<3;j++)line(localProject(X+.10,Y+D*(.25+j*.22),H+1),localProject(wallX-.10,Y+D*(.25+j*.22),H+1),c('#668a9d'),2.7*zoom);
 }else{
  const floorStep=res?9:8;
  for(let floor=8;floor<H-2;floor+=floorStep){
   for(let u=X+.12;u<wallX-.13;u+=pitch){
    line(localProject(u,wallY,floor),localProject(u+.09,wallY,floor),window,2.8*zoom);
    if(res&&d>1&&v===0)line(localProject(u-.02,wallY,floor-3),localProject(u+.11,wallY,floor-3),c('#d2d3c5'),1.8*zoom);
   }
   for(let u=Y+.12;u<wallY-.13;u+=pitch)line(localProject(wallX,u,floor),localProject(wallX,u+.09,floor),window,2.8*zoom);
   if(!res&&v===0)line(localProject(X+.06,wallY,floor-3),localProject(wallX-.06,wallY,floor-3),c('#d7dcd1'),1.1*zoom);
  }
  if(res&&d===1&&v!==1&&!garden){
   const mid=Y+D/2,peak=H+8;
   polygon([localProject(X,Y,H),localProject(wallX,Y,H),localProject(wallX,mid,peak),localProject(X,mid,peak)],c(v===0?'#9e7763':'#75877e'));
   polygon([localProject(X,mid,peak),localProject(wallX,mid,peak),localProject(wallX,wallY,H),localProject(X,wallY,H)],c(v===0?'#bc9076':'#97a69a'));
   polygon([localProject(wallX,Y,H),localProject(wallX,mid,peak),localProject(wallX,wallY,H)],roof);
  }else if(garden||d>1&&v===2){
   block(X+W*.24,Y+D*.24,W*.52,D*.52,H+5,c('#d0d7c9'));
  }else if(d>1&&!res&&!b.retail){
   block(X+W*.32,Y+D*.32,W*.36,D*.36,H+4,c('#a8b9bb'));
  }
  if(b.retail){
   line(localProject(X+.06,wallY,7),localProject(wallX-.06,wallY,7),a.closed?'#77766a':c(['#d6b37a','#799ba7','#9cae81'][v]),3.4*zoom);
   if(v===0)for(let u=X+.13;u<wallX-.10;u+=.20)line(localProject(u,wallY,7),localProject(u+.055,wallY,7),c('#f4e5c9'),3.4*zoom);
  }else line(localProject(X+W*.5,wallY,1),localProject(X+W*.5,wallY,6),c('#60776d'),3.5*zoom);
 }
 if(wear<=50){
  line(localProject(X+W*.62,wallY,H*.63),localProject(X+W*.56,wallY,H*.40),c('#605e55'),1.1*zoom);
  line(localProject(X+W*.56,wallY,H*.40),localProject(X+W*.65,wallY,H*.25),c('#605e55'),1.1*zoom);
 }
 if(a.closed){
  for(let u=X+.13;u<wallX-.12;u+=pitch)line(localProject(u,wallY,4),localProject(u+.10,wallY,10),'#82765f',2.4*zoom);
 }
}
function render(){
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#d8e2d2';ctx.fillRect(0,0,w,h);
 pickFaces=[];groundFaces=[];deckFaces=[];const roads=roadCache,cityStats=cityStatsCache;frameCars=trafficFrame(trafficPool,state.minute,N);const carsByCell=new Map();for(const car of frameCars){if(!carsByCell.has(car.cell))carsByCell.set(car.cell,[]);carsByCell.get(car.cell).push(car);}
 // Clip traversal to a padded isometric viewport. Include tall buildings
 // and the frontmost parcel of merged lots even if the ground is offscreen.
 const raised=[];const o=origin(),padX=120*zoom,padY=240*zoom;
 const minSum=Math.max(0,Math.floor((-o.y-padY)/(12*zoom))),maxSum=Math.min(2*N-2,Math.ceil((h-o.y+padY)/(12*zoom)));
 const minDiff=(-o.x-padX)/(24*zoom),maxDiff=(w-o.x+padX)/(24*zoom);
 for(let sum=minSum;sum<=maxSum;sum++)for(let x=Math.max(0,sum-N+1,Math.floor((sum+minDiff)/2));x<=Math.min(N-1,sum,Math.ceil((sum+maxDiff)/2));x++){
  const y=sum-x;const k=id(x,y),t=state.tiles[k],z=heightAt(x,y);pickCell={x,y};
  const east=heightAt(x+1,y),south=heightAt(x,y+1);
  if(z>east)polygon([project(x+1,y,z),project(x+1,y+1,z),project(x+1,y+1,east),project(x+1,y,east)],'#889980');
  if(z>south)polygon([project(x,y+1,z),project(x+1,y+1,z),project(x+1,y+1,south),project(x,y+1,south)],'#9dad91');
  const level=t.elevation||0;
  const greens=['#b8cda4','#b5c99e','#b0c59a','#a9bf93','#a3b98d','#9eb38a','#97ab85','#91a47f','#8c9d79','#8b9774','#919877','#9ca083','#a9ab8e'];
  const land=t.terrain==='water'?'#9bbdc3':t.terrain==='sand'?'#d5cba9':t.terrain==='forest'?(level>=8?'#8b9e7c':'#9fb990'):greens[Math.min(12,level)];
  tile(x,y,(overlay==='air'||overlay==='soil'||overlay.startsWith('resource'))?overlayCells.get(k)?.level.color||land:land,'#aabd9e');groundFaces.push(pickFaces[pickFaces.length-1]);
  const root=urbanRoot(state,k),bounds=root!==null?urbanBounds(state,root):null;
  if(bounds&&bounds.lots.length>1){
   const b=catalog[state.tiles[root].kind];tile(x,y,b.density===1&&b.quality===3&&b.urban==='residential'?'#9db78d':zoneColors[b.urban]||'#a6b59e');
   const last=bounds.lots[bounds.lots.length-1];
   if(k===last){
    pickCell={x:root%N,y:Math.floor(root/N)};drawUrbanFootprint(bounds,b,root);
    if(closedBuilding(state,root)){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2,urbanMarkerHeight(root));ctx.fillStyle='#9c634f';ctx.fillRect(px-5*zoom,py-5*zoom,10*zoom,10*zoom);}
    const marker=overlayCells.get(root);if(marker){const [px,py]=localProject(bounds.x+bounds.width/2,bounds.y+bounds.height/2, urbanMarkerHeight(root));ctx.beginPath();ctx.arc(px,py,5*zoom,0,Math.PI*2);ctx.fillStyle=marker.level.color;ctx.fill();ctx.strokeStyle='#f8faf3';ctx.stroke();}
   }
   continue;
  }
  if(t.kind==='road'){
   const road=roadTypes[roadClass(t)];if(raisedRoad(t))raised.push({x,y,k,road});else drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
   for(const car of (carsByCell.get(k)||[]).sort((a,b)=>(a.x+a.y)-(b.x+b.y)))if(!raisedRoad(state.tiles[car.from])&&!raisedRoad(state.tiles[car.to]))drawCar(car);
  }else if(t.kind){
   const v=t.kind;if(facilityView.cells.has(k))drawFacilityPad(x,y,k);else tile(x,y,t.zone?zoneColors[t.zone]:'#a6b59e');
   if(v==='park'){block(x+.34,y+.34,.32,.32,10,colors[v]);}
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
   }else if(!active(state,k,roads)||(t.zone&&(cityStats.utilities.cells.get(k)?.service??0)<1)||(cityStats.wasteReport.cells.get(k)?.stock||0)>=6){const [px,py]=localProject(x+.5,y+.5,35);ctx.fillStyle='#b76c48';ctx.beginPath();ctx.arc(px,py,3.5*zoom,0,Math.PI*2);ctx.fill();}
  }else if(t.zone){
   tile(x,y,overlayCells.get(k)?.level.color||zoneColors[t.zone]||land,'#f4f5df');
   if(zoneStatus(state,k,cityStats,roads)?.code==='road'){const [px,py]=localProject(x+.5,y+.5,1);ctx.fillStyle='#a25739';ctx.fillRect(px-2*zoom,py-2*zoom,4*zoom,4*zoom);}
  }else if(t.terrain==='forest'){
   for(const [dx,dy,h] of [[.26,.30,13],[.66,.62,19]]){block(x+dx-.035,y+dy-.035,.07,.07,6,'#897e65');const a=localProject(x+dx,y+dy,h),b=localProject(x+dx+.19,y+dy+.16,4),c=localProject(x+dx-.18,y+dy+.16,4),d=localProject(x+dx-.18,y+dy-.15,4);polygon([a,b,c],'#577e5f');polygon([a,c,d],'#75966d');}
  }
 }
 pickCell=null;
 for(const {x,y,k,road} of raised){
  drawRoad(x,y,k,road,overlayCells.get(k)?.level.color);
  const pt=roadPoint(state,k,N),c=project(pt.x,pt.y,roadDeck(state.tiles[k])*9+1),radius=({road:5,street:7,avenue:10}[roadClass(state.tiles[k])]+2)*zoom;
  const hit={cell:{x,y},points:[[c[0]-radius,c[1]-radius],[c[0]+radius,c[1]-radius],[c[0]+radius,c[1]+radius],[c[0]-radius,c[1]+radius]]};
  deckFaces.push(hit);pickFaces.push(hit);
 }
 for(const car of frameCars)if(raisedRoad(state.tiles[car.from])||raisedRoad(state.tiles[car.to]))drawCar(car);
 drawFacilitySelection();
 if(moduleBuild){const option=moduleOptions(state,moduleBuild.parent).find(o=>o.kind===moduleBuild.kind);for(const k of option?.cells||[])tile(k%N,Math.floor(k/N),'#8bcaa477','#3a855b');}
 if(brush){
  const p=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level);
  if(p.elevated){
   const pts=p.profile.map(c=>project(c.x+(c.anchor?(c.anchor[0]+.5)/4:.5),c.y+(c.anchor?(c.anchor[1]+.5)/4:.5),c.deck*9+3));
   for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],p.error?'#d35e54':'#fff',Math.max(3,6*zoom));
   if(p.error)for(const c of p.cells)tile(c.x,c.y,'#d35e5433','#b5483c');
  }else{
  if(isRoadTool(brush.kind)&&p.cells.length>1&&!p.fine){
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();p.cells.forEach((c,i)=>{const pt=project(c.x+.5,c.y+.5,heightAt(c.x,c.y)+3);if(i)ctx.lineTo(...pt);else ctx.moveTo(...pt);});ctx.strokeStyle=p.error?'#b5483c':'#ffffff';ctx.lineWidth=3*zoom;ctx.stroke();ctx.restore();
  }
  for(const c of p.cells){
   if(p.fine&&!p.error)continue;
   const color=p.error?'#d35e5477':brush.kind==='flatten'?'#f0d07b55':isRoadTool(brush.kind)?roadTypes[brush.kind].color+'a0':zoneColors[brush.kind]+'a0';
   tile(c.x,c.y,color,p.error?'#b5483c':'#fff');
   if(brush.kind==='flatten'&&!p.error&&heightAt(c.x,c.y)!==p.target*9){
    const z=p.target*9;
    polygon([project(c.x,c.y,z),project(c.x+1,c.y,z),project(c.x+1,c.y+1,z),project(c.x,c.y+1,z)],'#ffe6a24d','#d99a37');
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
 if(isRoadTool(tool)&&roadSnap==='fine'&&hover&&inside(hover)){
  const x=hover.x,y=hover.y,z=heightAt(x,y)+3;
  for(let i=1;i<4;i++){line(project(x+i/4,y,z),project(x+i/4,y+1,z),'#f8faf399',.7);line(project(x,y+i/4,z),project(x+1,y+i/4,z),'#f8faf399',.7);}
  if(Number.isInteger(hover.subX)){
   const a=x+hover.subX/4,b=y+hover.subY/4;polygon([project(a,b,z),project(a+.25,b,z),project(a+.25,b+.25,z),project(a,b+.25,z)],'#ffed9866','#fff');
  }
 }
 for(const p of [selected,hover])if(p&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N){
  const k=id(p.x,p.y),lots=urbanLots(state,k);
  for(const j of lots.length?lots:[k])tile(j%N,Math.floor(j/N),p===hover?'#ffffff22':'#ffeb7833',p===hover?'#fff':'#e3a94d');
 }
 if(tool==='inspect'&&selected){const [px,py]=project(selected.x+.5,selected.y+.5,heightAt(selected.x,selected.y)+(state.tiles[id(selected.x,selected.y)].kind&&state.tiles[id(selected.x,selected.y)].kind!=='road'?42:5));ctx.beginPath();ctx.moveTo(px-5,py-8);ctx.lineTo(px+5,py-8);ctx.lineTo(px,py);ctx.closePath();ctx.fillStyle='#e3a94d';ctx.fill();}
}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);render();}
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
function refresh(){if(state.inventoryVersion!==1)initializeInventories(state);const a=stats(state),people=citizenSummary(state);cityStatsCache=a;roadCache=reachable(state);facilityView=facilityLayout(state);trafficPool=commuterPool(state);operationsCache=operationReport(state,a,trafficPool.productivity,roadCache);marketCache=marketBalance(state,a,operationsCache.totals);industryCache=industryDiagnostics(state,a,operationsCache,marketCache);if($('market-panel').open)updateMarket();if($('tax-panel').open){updateTaxPanel();if(!$('budget-view').hidden)updateBudgetPanel();}updateClock();$('employment-summary').textContent=people.employed+' / '+people.workers+' workers employed · '+people.averageCommute+' tiles average commute';const e=citizenEconomySummary(state);$('citizen-economy-summary').textContent='Residents: '+e.classes.low+' low · '+e.classes.middle+' middle · '+e.classes.high+' high income';$('citizen-finance-summary').textContent='Avg. income $'+e.averageIncome+'/day · Savings $'+e.averageSavings+' · '+e.financialStress+' in financial stress';const hh=householdSummary(state);$('household-summary').textContent=hh.households+' households · Rent $'+hh.rent+' / $'+hh.rentDue+' · '+hh.burdened+' behind on rent';const labor=laborMarket(state,roadCache);$('labor-summary').textContent='Jobs filled: '+Object.entries(labor.totals).map(([role,r])=>role+' '+r.filled+'/'+r.positions).join(' · ');$('qualification-summary').textContent='Qualified workers: '+Object.entries(labor.qualifications).map(([role,n])=>role+' '+n).join(' · ');const migration=migrationReport(state,a,roadCache),ledger=state.migration||{};$('migration-summary').textContent='Migration: +'+(ledger.arrivals||0)+' / −'+(ledger.departures||0)+' residents · '+(ledger.moves||0)+' household moves';$('migration-pressure').textContent=migration.reason+' · '+migration.starterBeds+' affordable beds · '+migration.openJobs+' open jobs';$('world-seed').textContent=state.seed+' · '+N+' × '+N+' tiles';$('utility-summary').textContent='Power delivered '+a.utilities.power.supplied+'/'+a.powerNeed+' · Water delivered '+a.utilities.water.supplied+'/'+a.waterNeed+' · Waste collection '+a.wasteReport.collected+'/'+a.wasteReport.need;$('lifecycle-summary').textContent='Buildings: '+a.deteriorating+' deteriorating · '+a.abandoned+' abandoned';$('environment-summary').textContent='Environment: '+a.pollution.polluted+' severe tiles · Wellbeing '+a.happiness+'% · Land '+a.neighborhood.averageLandValue+'/100';$('safety-summary').textContent='Fire '+a.emergency.fire.covered+'/'+a.emergency.fire.need+' · Health '+a.emergency.health.covered+'/'+a.emergency.health.need+' · Police '+a.emergency.security.covered+'/'+a.emergency.security.need;$('resource-summary').textContent='Coal '+(state.coal||0)+'/'+a.rawStorage.coal+' · Iron '+(state.iron||0)+'/'+a.rawStorage.iron+' · Oil '+(state.oil||0)+'/'+a.rawStorage.oil+' · Crops '+(state.crops||0)+'/'+a.rawStorage.crops+' · Timber '+(state.timber||0)+'/'+a.rawStorage.timber;$('product-summary').textContent='Products: '+Object.entries(a.productStorage).map(([key,cap])=>key+' '+(state[key]||0)+'/'+cap).join(' · ');$('production-summary').textContent='Production last day: '+(state.lastIndustry?.recipes?Object.entries(state.lastIndustry.recipes).filter(([,r])=>r.batches>0).map(([key,r])=>key+' '+Object.values(r.produced).reduce((n,v)=>n+v,0)).join(' · ')||'No production':state.lastIndustry?state.lastIndustry.produced+' materials':'No completed day');const consumption=state.lastIndustry?.consumption;$('consumption-summary').textContent=consumption?'Local consumption: '+['food','furniture','tools','machinery','fuel'].map(key=>key+' '+consumption.products[key].sold+'/'+consumption.products[key].need).join(' · ')+' · Construction components '+consumption.construction:'Local consumption: no completed day';$('household-consumption-summary').textContent=consumption?.householdTrade?'Household purchases $'+consumption.householdTrade.spending+' · Food '+consumption.householdTrade.products.food.sold+'/'+consumption.householdTrade.products.food.need:'Household purchases: no completed day';$('budget-summary').textContent='Upkeep $'+a.upkeep+'/day'+(state.lastBudget?' · Taxes $'+state.lastBudget.taxes+' · Last day '+(state.lastBudget.net>=0?'+$':'−$')+Math.abs(state.lastBudget.net):'');const detail=demandByTier(state,a,roadCache),d=detail.totals,g=growthSummary(state,a,roadCache);for(const [zone,rows] of Object.entries(detail.segments))for(const r of rows){const bar=$('demand-'+zone+'-'+r.tier),label=$('pressure-'+zone+'-'+r.tier);bar.style.width=r.pressure+'%';label.textContent=r.pressure;bar.parentElement.setAttribute('aria-label',zone+' tier '+r.tier+' demand '+r.pressure+' of 100');bar.parentElement.title='Target '+r.wanted+' · Capacity '+r.supply;}for(const [k,v] of Object.entries(d)){const bar=$('demand-'+k);bar.style.width=v+'%';bar.parentElement.setAttribute('aria-label',k+' demand '+v+'%');$('growth-'+k).textContent=g.zones[k].built+'/'+g.zones[k].total;}const notes=[];if(g.blocked.ready)notes.push(g.blocked.ready+' ready to develop');if(g.blocked.road)notes.push(g.blocked.road+' need road access');if(g.blocked.services)notes.push(g.blocked.services+' need more utilities');if(g.blocked.demand)notes.push(g.blocked.demand+' waiting for demand');if(g.blocked.population)notes.push(g.blocked.population+' waiting for residents');if(a.service<1&&a.buildings)notes.push('Utility shortage: check distance and supply capacity');if(a.pollution.polluted)notes.push(a.pollution.polluted+' heavily polluted tiles');if(a.wasteReport.backlog)notes.push(a.wasteReport.backlog+' garbage awaiting collection');if(consumption){for(const key of ['food','furniture','tools','machinery','fuel'])if(consumption.products[key].unmet>0)notes.push(key+' local demand unmet');}if(state.stone>=a.stoneStorage)notes.push('Stone storage full');for(const key of ['coal','iron','oil','crops','timber'])if(state[key]>=a.rawStorage[key])notes.push(key+' storage full');if(state.materials>=a.goodsStorage)notes.push('Goods storage full');for(const [key,cap] of Object.entries(a.productStorage))if(state[key]>=cap)notes.push(key+' storage full');$('growth-notes').textContent=(paused?'Simulation paused. ':'')+(notes.join(' · ')||'Paint zones along connected roads.');$('metrics').replaceChildren(...[['Funds','$'+Math.round(state.money).toLocaleString()],['People',state.pop],['Jobs',a.jobs],['Power',a.power+'/'+a.powerNeed],['Water',a.water+'/'+a.waterNeed],['Waste',a.wasteReport.backlog+' stored'],['Stone',state.stone+'/'+a.stoneStorage],['Goods',state.materials+'/'+a.goodsStorage],['Day',state.day]].map(([k,v])=>{const el=document.createElement('div');el.className='metric';const small=document.createElement('small'),b=document.createElement('b');small.textContent=k;b.textContent=v;el.append(small,b);return el;}));updateInspector(a);render();}
function updateClock(){
 const minute=state.minute??360,r=routineSummary(trafficPool,minute),traffic=trafficStatus(trafficPool,minute);trafficCache=traffic;updateOverlay();
 $('city-clock').textContent=clockLabel(minute);
 $('traffic-summary').textContent=r.roadTrips+' on the road · '+r.working+' working · '+r.shopping+' shopping';$('congestion-summary').textContent=traffic.congested+' congested tiles · '+Math.round(traffic.averageDelay)+' min avg. work delay · '+Math.round(traffic.productivity*100)+'% expected work efficiency';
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
 if(state.tiles[id(selected.x,selected.y)].kind==='road'){const k=id(selected.x,selected.y),live=trafficCell(state,k,trafficCache,trafficPool,state.minute),forecast=trafficCell(state,k,trafficCache,trafficPool,state.minute,'forecast');data.rows.push(['Current vehicles',String(live.count)],['Road capacity',String(live.capacity)],['Traffic',live.level.label],['Current load',Math.round(live.ratio*100)+'%'],['Forecast load',Math.round(forecast.ratio*100)+'%']);}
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
for(const [k,label] of Object.entries(labels)){const b=document.createElement('button');b.type='button';b.textContent=label;const small=document.createElement('small');small.textContent=k==='flatten'?'$'+EARTHWORK_COST+'/level':isRoadTool(k)?'$'+roadTypes[k].cost+'/tile':zones[k]?'$'+zones[k].cost+'/tile':catalog[k]?'$'+catalog[k].cost:'—';b.append(small);b.dataset.tool=k;b.classList.toggle('selected',k===tool);b.setAttribute('aria-pressed',String(k===tool));if(k==='inspect')b.setAttribute('aria-controls','inspector');b.onclick=()=>{tool=k;document.querySelectorAll('[data-tool]').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b));});brush=null;moduleBuild=null;inspectOpen=k==='inspect';if(k!=='inspect')selected=null;canvas.style.cursor=k==='inspect'?'pointer':'crosshair';if(catalog[k]?.resource){const r=catalog[k].resource;setOverlay('resource'+r[0].toUpperCase()+r.slice(1));}say(k==='inspect'?'Click a building, zone or terrain to inspect':k==='flatten'?'Drag from a reference elevation to level an area. Water and occupied tiles are protected.':zones[k]||isRoadTool(k)?'Click and drag to build or upgrade':catalog[k]?.parent?'Place beside a recycling center':label+' selected');refresh();};$('tools').append(b);}
$('road-level').onchange=e=>setRoadLevel(Number(e.target.value));
$('road-snap').onchange=e=>{roadSnap=e.target.value;brush=null;say(roadSnap==='fine'?'Fine construction · 4 × 4 microgrid · drag from any highlighted point':'Parcel-center construction');render();};
$('road-mode').onchange=e=>{roadMode=e.target.value;if(brush&&isRoadTool(brush.kind))brush=null;say('Road layout: '+e.target.selectedOptions[0].textContent+' · drag between endpoints');render();};
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const inside=p=>p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
canvas.addEventListener('pointerdown',e=>{
 if(e.button===2||e.button===1||e.shiftKey){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 const p=pointerCell(e,true);
 if(moduleBuild){if(!inside(p))return;const k=id(p.x,p.y),error=modulePlan(state,moduleBuild.parent,moduleBuild.kind,k);if(error){say(error);return;}
  const {parent,kind}=moduleBuild,err=place(state,p.x,p.y,kind,parent);
  if(err){say(err);return;}selected={x:parent%N,y:Math.floor(parent/N)};moduleBuild=null;say(catalog[kind].name+' added to facility');refresh();return;}
 if(tool==='inspect')inspectOpen=true;if(!inside(p)){if(tool==='inspect'){selected=null;refresh();}return;}selected=p;
 if(isRoadTool(tool)||zones[tool]||tool==='flatten'){brush={from:p,to:p,kind:tool,mode:roadMode,level:roadLevel};canvas.setPointerCapture(e.pointerId);const b=plan(state,p,p,tool,roadMode,roadLevel);say(b.error||(tool==='flatten'?'Level '+b.target+' · drag to select area':labels[tool]+' · $'+b.cost));}
 else if(tool!=='inspect'){const err=place(state,p.x,p.y,tool);say(err||labels[tool]+' placed');}else say('Inspecting '+inspectTile(state,p.x,p.y).title);refresh();
});
canvas.addEventListener('pointermove',e=>{
 if(drag){pan.x+=e.clientX-drag.x;pan.y+=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};}
 else{hover=pointerCell(e);if(brush&&inside(hover)){brush.to=hover;const b=plan(state,brush.from,brush.to,brush.kind,brush.mode,brush.level);say(b.error||(brush.kind==='flatten'?'Level '+b.target+' · Cut '+b.cut+' · Fill '+b.fill+' · $'+b.cost:labels[brush.kind]+' · '+b.changes.length+' tiles'+(b.fine&&!b.elevated?' · '+b.micro.reduce((n,r)=>n+r.mask.toString(2).replace(/0/g,'').length,0)+' microcells':'')+' · $'+b.cost));}}
 render();
});
canvas.addEventListener('pointerup',e=>{
 if(brush){const p=pointerCell(e);if(inside(p)){const b=buildArea(state,brush.from,p,brush.kind,brush.mode,brush.level);say(b.error||b.changes.length+(brush.kind==='flatten'?' tiles leveled to '+b.target:zones[brush.kind]?' tiles zoned · buildings develop automatically':' road tiles built')+' · $'+b.cost);selected=p;}else say('Construction cancelled');brush=null;}
 drag=null;refresh();
});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(brush)say('Construction cancelled');brush=null;drag=null;render();});
canvas.addEventListener('pointerleave',()=>{hover=null;render();});
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;const o=origin();zoom=Math.max(.45,Math.min(2.8,zoom*Math.exp(-e.deltaY*.001)));const n=origin();pan.x+=e.offsetX-(n.x+(e.offsetX-o.x)*zoom/old);pan.y+=e.offsetY-(n.y+(e.offsetY-o.y)*zoom/old);render();},{passive:false});
window.addEventListener('keydown',e=>{if(isRoadTool(tool)&&!e.target.matches?.('input,textarea')&&(e.key==='PageUp'||e.key==='PageDown')){e.preventDefault();setRoadLevel(roadLevel+(e.key==='PageUp'?1:-1));return;}if(e.target.matches?.('input,textarea,select'))return;if(e.key==='Escape'){if(moduleBuild){moduleBuild=null;say('Expansion cancelled');}else if(brush){brush=null;say('Construction cancelled');}else{selected=null;inspectOpen=false;}refresh();return;}const d={w:[0,45],s:[0,-45],a:[45,0],d:[-45,0]}[e.key.toLowerCase()];if(d){pan.x+=d[0];pan.y+=d[1];render();}});window.addEventListener('resize',resize);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';refresh();};$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×';};
function save(){try{localStorage.setItem('citysim-v1',JSON.stringify(state));say('Town saved locally');}catch{say('Local storage unavailable');}}
$('save').onclick=save;$('reset').onclick=()=>{const seed=prompt('Enter a world seed, or leave blank for a random map. This replaces the local save.','');if(seed!==null){state=fresh(seed.trim()||randomSeed());selected=null;hover=null;brush=null;drag=null;moduleBuild=null;inspectOpen=false;pan={x:0,y:0};zoom=1;save();refresh();}};
canvas.style.cursor='pointer';
function animate(now){
 const dt=lastFrame===null?0:Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!paused){
  const result=advanceTime(state,dt*speed*1440/DAY_SECONDS);
  if(result.changed){refresh();}
  else if(now-lastPaint>=1000/30&&trafficPool.total){lastPaint=now;render();}
  if(now-lastClockPaint>=200){lastClockPaint=now;updateClock();if(tool==='inspect'&&inspectOpen&&selected)updateInspector(cityStatsCache);if(overlay!=='none'&&!trafficPool.total)render();}
 }
 requestAnimationFrame(animate);
}
resize();refresh();requestAnimationFrame(animate);
