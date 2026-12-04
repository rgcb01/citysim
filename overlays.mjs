// Independent map layers. A layer provides a legend and a sampled map of cell styles.
export const trafficLevels=[
 {key:'free',label:'Free flow',color:'#79b38b',max:.5},
 {key:'moderate',label:'Moderate',color:'#d8c16a',max:1},
 {key:'congested',label:'Congested',color:'#db945a',max:1.5},
 {key:'saturated',label:'Saturated',color:'#c65f57',max:Infinity}
];
export function trafficLevel(ratio){return trafficLevels.find(l=>ratio<=l.max)||trafficLevels[3];}
export function trafficCell(state,k,traffic,pool,minute,mode='live'){
 const capacity=pool.forecast.capacity.get(k)||3;
 const count=traffic.cells.get(k)||0;
 const bucket=Math.floor((((minute%1440)+1440)%1440)/15);
 const forecast=pool.forecast.load.get(k+':'+bucket)||0;
 const load=mode==='forecast'?forecast:count;
 const ratio=load/capacity;
 return {count,capacity,forecast,load,ratio,level:trafficLevel(ratio)};
}
export const utilityLevels=[
 {key:'full',label:'Fully supplied',color:'#79b38b'},
 {key:'partial',label:'Partial supply',color:'#d8b769'},
 {key:'none',label:'No supply / capacity',color:'#c66b60'},
 {key:'range',label:'Out of range',color:'#8a8691'},
 {key:'available',label:'Spare capacity',color:'#91b5c8'},
 {key:'source',label:'Supply source',color:'#d4c377'}
];
const utilityLevel=Object.fromEntries(utilityLevels.map(l=>[l.key,l]));
export function utilityOverlay(state,network,type,demandForLot){
 const cells=new Map(),service=network?.[type];if(!service)return cells;
 for(let k=0;k<state.tiles.length;k++){
  const t=state.tiles[k],supply=network.cells.get(k)?.[type],coverage=service.coverage.get(k),source=service.sources.get(k);
  if(source){cells.set(k,{level:utilityLevel.source,source,kind:'source'});continue;}
  if(supply&&supply.need>0){
   const level=supply.distance===null?'range':supply.ratio>=1?'full':supply.ratio>0?'partial':'none';
   cells.set(k,{level:utilityLevel[level],ratio:supply.ratio,kind:'consumer'});continue;
  }
  if(!service.explicit&&t.kind!=='road'&&(t.kind||!t.zone))continue;
  if(service.explicit&&t.terrain==='water')continue;
  if(!coverage)continue;
  const required=t.kind==='road'?1:Math.max(1,demandForLot(t.zone,type));
  const level=coverage.distance===null?'range':coverage.remaining>=required?'available':'none';
  cells.set(k,{level:utilityLevel[level],kind:t.kind==='road'?'road':'lot',remaining:coverage.remaining});
 }
 return cells;
}
function utilityLayer(type,name){
 return {name,legend:utilityLevels,modes:[],sample({state,utilities,demandForLot}){return utilityOverlay(state,utilities,type,demandForLot);}};
}
export const wasteLevels=[
 {key:'clean',label:'Collected / clean',color:'#79b38b'},
 {key:'partial',label:'Waste accumulating',color:'#d8b769'},
 {key:'overflow',label:'Severe accumulation',color:'#c66b60'},
 {key:'range',label:'Outside collection range',color:'#8a8691'},
 {key:'available',label:'Collection capacity',color:'#91b5c8'},
 {key:'source',label:'Waste facility',color:'#d4c377'}
];
export function wasteOverlay(state,report){
 const cells=new Map();if(!report)return cells;
 const levels=Object.fromEntries(wasteLevels.map(l=>[l.key,l]));
 for(const [k,c] of report.coverage){
  const row=report.cells.get(k),source=report.sources.get(k),t=state.tiles[k];
  let key;
  if(source)key='source';
  else if(row&&(row.need||row.stock))key=row.remaining>=12?'overflow':row.remaining>0?'partial':'clean';
  else if(t.kind==='road'||t.zone&&!t.kind)key=c.distance===null?'range':c.remaining>0?'available':'partial';
  else continue;
  cells.set(k,{level:levels[key]});
 }
 return cells;
}
export const pollutionLevels=[
 {key:'clean',label:'Clean / low',color:'#9abf9b',max:10},
 {key:'moderate',label:'Moderate',color:'#d8c77c',max:25},
 {key:'high',label:'High',color:'#da965e',max:49},
 {key:'severe',label:'Severe',color:'#bd655c',max:100}
];
export function pollutionOverlay(state,report,type){
 const cells=new Map();if(!report)return cells;
 for(const [k,row] of report.cells){
  if(type==='soil'&&state.tiles[k].terrain==='water')continue;
  const value=row[type];cells.set(k,{value,level:pollutionLevels.find(l=>value<=l.max)||pollutionLevels[3]});
 }
 return cells;
}
function pollutionLayer(type,name){return {name,legend:pollutionLevels,modes:[],sample({state,pollution}){return pollutionOverlay(state,pollution,type);}};}
export function emergencyOverlay(state,report,type){
 const cells=new Map(),service=report?.[type];if(!service)return cells;
 for(const [k,c] of service.coverage){
  const row=report.cells.get(k)?.[type],t=state.tiles[k];
  let key;
  if(service.sources.has(k))key='source';
  else if(row?.need)key=row.distance===null?'range':row.covered===row.need?'full':row.covered?'partial':'none';
  else if(t.kind==='road'||(!t.kind&&t.zone))key=c.distance===null?'range':c.remaining?'available':'none';
  else continue;
  cells.set(k,{level:utilityLevel[key]});
 }
 return cells;
}
function emergencyLayer(type,name){return {name,legend:utilityLevels,modes:[],sample({state,emergency}){return emergencyOverlay(state,emergency,type);}};}
export const neighborhoodLevels=[
 {key:'low',label:'Low (0–24)',color:'#c66b60',max:24},
 {key:'fair',label:'Fair (25–49)',color:'#d8a16d',max:49},
 {key:'good',label:'Good (50–74)',color:'#d8c77c',max:74},
 {key:'high',label:'High (75–100)',color:'#79b38b',max:100}
];
export function neighborhoodOverlay(report,type){
 const cells=new Map();if(!report)return cells;
 for(const [k,row] of report.cells){const value=row[type];cells.set(k,{value,level:neighborhoodLevels.find(l=>value<=l.max)||neighborhoodLevels[3]});}
 return cells;
}
function neighborhoodLayer(type,name){return {name,legend:neighborhoodLevels,modes:[],sample({neighborhood}){return neighborhoodOverlay(neighborhood,type);}};}
export const resourceLevels=[
 {key:'poor',label:'Poor (0–24%)',color:'#c5cfb7',max:24},
 {key:'usable',label:'Usable (25–49%)',color:'#a3b89c',max:49},
 {key:'rich',label:'Rich (50–74%)',color:'#648d79',max:74},
 {key:'veryRich',label:'Very rich (75–100%)',color:'#315d50',max:100}
];
export function resourceOverlay(state,type){
 const cells=new Map();
 for(let k=0;k<state.tiles.length;k++){
  const t=state.tiles[k];if(t.terrain==='water')continue;
  const value=Math.max(0,Math.min(100,Math.round(Number(t.geology?.[type])||0)));
  cells.set(k,{value,level:resourceLevels.find(l=>value<=l.max)||resourceLevels[3]});
 }
 return cells;
}
function resourceLayer(type,name){return {name,legend:resourceLevels,modes:[],sample({state}){return resourceOverlay(state,type);}};}
export const industryLevels=[
 {key:'ready',label:'Ready',color:'#6f9c79'},
 {key:'constrained',label:'Operating limits',color:'#d2b16c'},
 {key:'inputs',label:'Missing inputs',color:'#c76d5e'},
 {key:'storage',label:'Storage limited',color:'#b08ba9'},
 {key:'offline',label:'Disconnected',color:'#7c8885'}
];
export function industryOverlay(diagnostics){
 const cells=new Map();if(!diagnostics)return cells;
 for(const [k,r] of diagnostics.cells)cells.set(k,{value:r.forecast,level:industryLevels.find(l=>l.key===r.status)});
 return cells;
}
const urbanDensityLevels=[{key:'low',label:'Low density',color:'#9ab7a0'},{key:'medium',label:'Medium density',color:'#659686'},{key:'high',label:'High density',color:'#315d50'}];
const urbanQualityLevels=[{key:'economy',label:'Economy / basic',color:'#c7b598'},{key:'standard',label:'Standard / modern',color:'#a5b6c5'},{key:'premium',label:'Premium / advanced',color:'#746a9a'}];
export function urbanOverlay(state,catalog,axis){
 const levels=axis==='density'?urbanDensityLevels:urbanQualityLevels,cells=new Map();
 for(let k=0;k<state.tiles.length;k++){const t=state.tiles[k],b=catalog?.[t.kind||state.tiles[t.urbanOwner]?.kind];if(b?.urban)cells.set(k,{value:b[axis],level:levels[b[axis]-1]});}
 return cells;
}
const conditionLevels=[{key:'healthy',label:'Healthy',color:'#79b38b'},{key:'wear',label:'Deteriorating',color:'#d8b769'},{key:'critical',label:'Critical',color:'#c66b60'},{key:'abandoned',label:'Abandoned',color:'#838983'}];
export function conditionOverlay(state,catalog){
 const cells=new Map();
 for(let k=0;k<state.tiles.length;k++){
  const t=state.tiles[k],root=t.kind?t:state.tiles[t.urbanOwner],b=catalog?.[root?.kind];
  if(!b?.urban)continue;
  const value=root.condition??100,level=conditionLevels[root.abandoned?3:value<=25?2:value<100?1:0];cells.set(k,{value,level});
 }
 return cells;
}
const residentWealthLevels=[{key:'low',label:'Low income',color:'#c7b598'},{key:'middle',label:'Middle income',color:'#8aaf9f'},{key:'high',label:'High income',color:'#716eaa'},{key:'mixed',label:'Mixed / tied',color:'#a3aab4'}];
export function residentWealthOverlay(state,catalog){
 const groups=new Map(),cells=new Map();
 for(const c of state.citizens||[]){
  if(!Number.isInteger(c.home)||!catalog?.[state.tiles[c.home]?.kind]?.people)continue;
  if(!groups.has(c.home))groups.set(c.home,[0,0,0]);
  const avg=c.averageIncome||0,savings=c.savings||0,group=avg>=16&&savings>=120?2:avg>=8&&savings>=35?1:0;
  groups.get(c.home)[group]++;
 }
 for(let k=0;k<state.tiles.length;k++){
  const t=state.tiles[k],counts=groups.get(t.kind?k:t.urbanOwner);if(!counts)continue;
  const max=Math.max(...counts),top=counts.filter(n=>n===max).length,index=top>1?3:counts.indexOf(max);
  cells.set(k,{value:max,level:residentWealthLevels[index]});
 }
 return cells;
}
export const overlayRegistry={
 residentWealth:{name:'Resident income classes',legend:residentWealthLevels,modes:[],sample({state,catalog}){return residentWealthOverlay(state,catalog);}},
 buildingCondition:{name:'Building condition',legend:conditionLevels,modes:[],sample({state,catalog}){return conditionOverlay(state,catalog);}},
 urbanDensity:{name:'Urban density',legend:urbanDensityLevels,modes:[],sample({state,catalog}){return urbanOverlay(state,catalog,'density');}},
 urbanQuality:{name:'Building quality',legend:urbanQualityLevels,modes:[],sample({state,catalog}){return urbanOverlay(state,catalog,'quality');}},
 industryStatus:{name:'Industry status',legend:industryLevels,modes:[],sample({industry}){return industryOverlay(industry);}},
 traffic:{name:'Traffic',legend:trafficLevels,modes:[{key:'live',label:'Live'},{key:'forecast',label:'Forecast'}],sample({state,traffic,pool,minute,mode}){
  const cells=new Map();
  for(let k=0;k<state.tiles.length;k++)if(state.tiles[k].kind==='road')cells.set(k,trafficCell(state,k,traffic,pool,minute,mode));
  return cells;
 }},
 power:utilityLayer('power','Electricity'),water:utilityLayer('water','Water'),sewer:utilityLayer('sewer','Sewage'),waste:{name:'Waste',legend:wasteLevels,modes:[],sample({state,waste}){return wasteOverlay(state,waste);}},
 air:pollutionLayer('air','Air pollution'),soil:pollutionLayer('soil','Soil pollution'),
 fire:emergencyLayer('fire','Fire protection'),health:emergencyLayer('health','Healthcare'),security:emergencyLayer('security','Police'),
 wellbeing:neighborhoodLayer('wellbeing','Wellbeing'),landValue:neighborhoodLayer('landValue','Land value'),
 resourceStone:resourceLayer('stone','Stone richness'),resourceCoal:resourceLayer('coal','Coal richness'),resourceIron:resourceLayer('iron','Iron ore richness'),resourceOil:resourceLayer('oil','Oil richness'),resourceCrops:resourceLayer('crops','Soil fertility'),resourceTimber:resourceLayer('timber','Forest productivity')
};
export function sampleOverlay(key,context){return overlayRegistry[key]?.sample(context)||new Map();}
