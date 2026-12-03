import {generateTerrain} from './terrain.mjs';
const engine = function engine(){
const N=24, id=(x,y)=>y*N+x;
const catalog={road:{name:"Road",cost:15},home:{name:"Housing",cost:100,people:12},shop:{name:"Commerce",cost:180,jobs:8},mine:{name:"Quarry",cost:250,jobs:8},factory:{name:"Factory",cost:400,jobs:12},power:{name:"Power station",cost:350,jobs:4,power:100},water:{name:"Water tower",cost:220,jobs:2,water:100},recycle:{name:"Recycling center",cost:300,jobs:4,waste:25},sorter:{name:"Sorting module",cost:150,jobs:2,waste:15,parent:"recycle"},incinerator:{name:"Incinerator",cost:240,jobs:3,waste:35,parent:"recycle"},generator:{name:"Recovery generator",cost:180,jobs:2,power:25,parent:"recycle"},park:{name:"Park",cost:70}};
const neighbors=(x,y)=>[[x+1,y],[x-1,y],[x,y+1],[x,y-1]].filter(([a,b])=>a>=0&&a<N&&b>=0&&b<N).map(([a,b])=>id(a,b));
function fresh(seed="citysim"){seed=String(seed);const tiles=generateTerrain(seed,N);tiles[id(12,12)].kind="road";return {version:3,seed,day:0,money:6000,stone:0,materials:0,pop:0,tiles:tiles.map(t=>({...t,zone:null}))};}
function migrate(s){if(!s||![1,2,3].includes(s.version)||!Array.isArray(s.tiles)||s.tiles.length!==N*N)return null;if(s.version===3)return s;return {...s,version:3,seed:s.version===1?"legacy":s.seed,tiles:s.tiles.map(t=>({...t,elevation:s.version===1?0:t.elevation,zone:null}))};}
function reachable(s){const root=id(12,12),found=new Set([root]),queue=[root];for(let i=0;i<queue.length;i++){const k=queue[i];for(const j of neighbors(k%N,Math.floor(k/N)))if(s.tiles[j].kind==="road"&&!found.has(j)){found.add(j);queue.push(j);}}return found;}
function active(s,k,roads){const b=catalog[s.tiles[k].kind];if(!b||s.tiles[k].kind==="road")return false;return neighbors(k%N,Math.floor(k/N)).some(j=>b.parent?s.tiles[j].kind===b.parent&&active(s,j,roads):roads.has(j));}
function place(s,x,y,kind){if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=N||y>=N)return "Outside map";const k=id(x,y),t=s.tiles[k],near=neighbors(x,y);if(kind==="bulldoze"){if(k===id(12,12))return "Entrance cannot be removed";if(!t.kind&&!t.zone)return "Nothing to remove";if(t.kind==="recycle"&&near.some(j=>catalog[s.tiles[j].kind]?.parent==="recycle"))return "Remove modules first";t.kind=null;t.zone=null;return null;}const b=catalog[kind];if(!b)return "Select a tool";if(t.kind||t.terrain==="water")return "Tile unavailable";if(kind==="mine"&&t.terrain!=="ore")return "Quarry needs a stone deposit";if(b.parent&&!near.some(j=>s.tiles[j].kind===b.parent))return "Place beside a recycling center";if(s.money<b.cost)return "Not enough funds";s.money-=b.cost;t.kind=kind;t.zone=null;return null;}
function stats(s){const roads=reachable(s),a={homes:0,jobs:0,power:0,water:0,waste:0,mines:0,factories:0,shops:0,parks:0,buildings:0,offline:0};s.tiles.forEach((t,k)=>{if(!t.kind||t.kind==="road")return;if(!active(s,k,roads)){a.offline++;return;}const b=catalog[t.kind];a.buildings++;a.homes+=b.people||0;a.jobs+=b.jobs||0;a.power+=b.power||0;a.water+=b.water||0;a.waste+=b.waste||0;const field={mine:"mines",factory:"factories",shop:"shops",park:"parks"}[t.kind];if(field)a[field]++;});a.powerNeed=Math.ceil(s.pop*.4+a.buildings*2);a.waterNeed=Math.ceil(s.pop*.5+a.buildings);a.wasteNeed=Math.ceil(s.pop*.3);a.service=Math.min(1,a.power/Math.max(1,a.powerNeed),a.water/Math.max(1,a.waterNeed));a.wasteRatio=Math.min(1,a.waste/Math.max(1,a.wasteNeed));a.happiness=Math.round(100*Math.min(1,.35+.4*a.service+.15*a.wasteRatio+.1*Math.min(1,a.parks/2)));return a;}

const zones={residential:{name:"Residential",cost:5,building:"home"},commercial:{name:"Commercial",cost:8,building:"shop"},industrial:{name:"Industrial",cost:10,building:"factory"}};
const validCell=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
function footprint(from,to,kind){
 if(!validCell(from)||!validCell(to))return [];
 const cells=[];
 if(kind==="road"){
  let x=from.x,y=from.y;cells.push({x,y});
  const axes=Math.abs(to.x-x)>=Math.abs(to.y-y)?["x","y"]:["y","x"];
  for(const axis of axes){if(axis==="x")while(x!==to.x){x+=Math.sign(to.x-x);cells.push({x,y});}else while(y!==to.y){y+=Math.sign(to.y-y);cells.push({x,y});}}
 }else for(let y=Math.min(from.y,to.y);y<=Math.max(from.y,to.y);y++)for(let x=Math.min(from.x,to.x);x<=Math.max(from.x,to.x);x++)cells.push({x,y});
 return cells;
}
function plan(s,from,to,kind){
 const cells=footprint(from,to,kind);if(!cells.length||(!zones[kind]&&kind!=="road"))return {cells,cost:0,changes:[],error:"Invalid construction"};
 const changes=[];let cost=0,error=null;
 for(const p of cells){const k=id(p.x,p.y),t=s.tiles[k];
  if(kind==="road"&&t.kind==="road"||zones[kind]&&t.zone===kind)continue;
  if(t.terrain==="water"||t.kind){error="Area contains water or buildings";break;}
  changes.push(k);cost+=kind==="road"?catalog.road.cost:zones[kind].cost;
 }
 if(!error&&cost>s.money)error="Not enough funds";
 return {cells,cost,changes,error};
}
function buildArea(s,from,to,kind){
 const p=plan(s,from,to,kind);if(p.error)return p;
 for(const k of p.changes){const t=s.tiles[k];if(kind==="road"){t.kind="road";t.zone=null;}else t.zone=kind;}
 s.money-=p.cost;return p;
}
function demand(s,a=stats(s)){
 const clamp=n=>Math.max(0,Math.min(100,Math.round(n)));
 const workers=Math.floor(s.pop*.5);
 return {residential:clamp((a.jobs*2+12-a.homes)*5),commercial:clamp((Math.max(8,s.pop*.45)-a.shops*8)*5),industrial:clamp((Math.max(0,workers-a.jobs)+Math.max(0,a.shops-a.factories)*8+Math.min(12,s.stone/3))*6)};
}
function develop(s){
 const roads=reachable(s);
 for(const [zone,def] of Object.entries(zones)){
  const a=stats(s),d=demand(s,a);if(d[zone]<=0||a.power<a.powerNeed+2||a.water<a.waterNeed+1)continue;
  if(zone!=="residential"&&s.pop<4)continue;
  if(zone==="residential"&&a.homes>=a.jobs*2+12)continue;
  const candidates=s.tiles.map((t,k)=>({t,k})).filter(({t,k})=>!t.kind&&t.zone===zone&&neighbors(k%N,Math.floor(k/N)).some(j=>roads.has(j)));
  if(!candidates.length)continue;
  const {t}=candidates[s.day%candidates.length];t.kind=def.building;
 }
}

function tick(s){develop(s);const a=stats(s),target=Math.floor(Math.min(a.homes,a.jobs*2+12)*a.service*(.6+.4*a.wasteRatio));s.pop=Math.min(a.homes,Math.max(0,s.pop+Math.sign(target-s.pop)*Math.min(3,Math.abs(target-s.pop))));const labor=Math.min(1,s.pop/Math.max(1,a.jobs));s.stone+=Math.floor(a.mines*8*labor*a.service);const input=Math.min(s.stone,Math.floor(a.factories*6*labor*a.service));s.stone-=input;s.materials+=input*2;const sale=Math.min(s.materials,Math.floor(a.shops*4*labor));s.materials-=sale;s.money+=s.pop*2+sale*9-a.buildings*2;s.day++;return stats(s);}
return {N,catalog,id,fresh,migrate,reachable,active,place,stats,tick,zones,footprint,plan,buildArea,demand};
};
export const {N,catalog,id,fresh,migrate,reachable,active,place,stats,tick,zones,footprint,plan,buildArea,demand}=engine();
