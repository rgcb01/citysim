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
  if(t.kind!=='road'&&(t.kind||!t.zone))continue;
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
export const overlayRegistry={
 traffic:{name:'Traffic',legend:trafficLevels,modes:[{key:'live',label:'Live'},{key:'forecast',label:'Forecast'}],sample({state,traffic,pool,minute,mode}){
  const cells=new Map();
  for(let k=0;k<state.tiles.length;k++)if(state.tiles[k].kind==='road')cells.set(k,trafficCell(state,k,traffic,pool,minute,mode));
  return cells;
 }},
 power:utilityLayer('power','Electricity'),water:utilityLayer('water','Water')
};
export function sampleOverlay(key,context){return overlayRegistry[key]?.sample(context)||new Map();}
