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
export const overlayRegistry={
 traffic:{name:'Traffic',legend:trafficLevels,modes:[{key:'live',label:'Live'},{key:'forecast',label:'Forecast'}],sample({state,traffic,pool,minute,mode}){
  const cells=new Map();
  for(let k=0;k<state.tiles.length;k++)if(state.tiles[k].kind==='road')cells.set(k,trafficCell(state,k,traffic,pool,minute,mode));
  return cells;
 }}
};
export function sampleOverlay(key,context){return overlayRegistry[key]?.sample(context)||new Map();}
