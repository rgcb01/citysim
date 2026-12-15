import {validWorldCuts,planWorldOpenCut as inspectWorldOpenCut,applyWorldOpenCut} from './world-open-cuts.mjs';
import {validWorldCavities,planWorldCavity as inspectWorldCavity,excavateWorldCavity} from './world-cavities.mjs';
import {validWorldTerrain,expandWorldTerrain,syncLegacyTerrainChanges,worldCellIsLevel} from './world-space.mjs';
import {planBlockLots} from './native-block-lots.mjs';
import {lotBuildingShape,shapeSummary} from './native-building-shape.mjs';
import {detectNativeBlocks as extractNativeBlocks,planNativeBlockInterior as inspectNativeBlockInterior} from './native-blocks.mjs';
import {cubicMotionPoint,makeMotionCurve,sampleMotionCurve} from './road-motion.mjs';
import {nativeRoadObstacles,parcelPolygon,inspectBuildingFootprint,nativeBuildingCellOccupied,validNativeBuildingGeometry,NATIVE_ROAD_RESERVE,inspectLandPolygon,nativeParcelCellOccupied} from './construction-space.mjs';
import {hasNativeTraffic,nativePort,roadRuntime} from './road-runtime.mjs';
import {nativeLinkMask,planNativeConnection as planNativeLink,commitNativeConnection,removeNativeConnection as removeNativeLink} from './road-native.mjs';
import {inspectAlignmentCrossings} from './road-intersections.mjs';
import {syncCityRoadGraph,beginRoadMutation,planFreeAlignment,commitRoadGeometry,storedRoadGeometry,nativePhysicalRoads,nativeAccessPorts} from './road-graph.mjs?v=0.13.60';
import {curveFootprintMask} from './road-clearance.mjs';
import {roadHalfWidth} from './road-geometry.mjs';
import {walkable,walkingNeighbors as sharedWalkingNeighbors,commuterPool,roadTypes,roadClass,isRoadTool,roadNeighbors,roadPoint,validRoadAnchor,roadDeck,raisedRoad,buriedRoad,separatedRoad,MAX_GRADE_SPAN,isHighway,roadTransition,fastestRoadTree,detectRoundabouts,roadProfile,validRoadProfile,validRoadFlow,isOneWay,orientedProfile} from './traffic.mjs?v=0.13.36';
import {generateTerrain,MAX_ELEVATION} from './terrain.mjs?v=0.13.16';
export function createEngine(N=128){
if(![24,128].includes(N))throw Error("Unsupported map size");
const center=N/2,id=(x,y)=>y*N+x;
const resources={stone:{name:"Stone",minimum:25},coal:{name:"Coal",minimum:25},iron:{name:"Iron ore",minimum:25},oil:{name:"Crude oil",minimum:25},crops:{name:"Crops",minimum:25},timber:{name:"Timber",minimum:25}};
function richness(t,type){return t?.terrain==="water"?0:Math.max(0,Math.min(100,Math.round(Number(t?.geology?.[type])||0)));}
function extractionRate(t,type,max=8){const value=richness(t,type);return value>=resources[type].minimum?Math.max(1,Math.ceil(max*value/100)):0;}
const rawTypes=['coal','iron','oil','crops','timber'];
const productTypes=['steel','fuel','lumber','food','cement','tools','machinery','furniture','components'];
// Recipes are integer batches. Capacities are batches per day, not output units.
const recipes={
 materials:{name:"Construction materials",inputs:{stone:1},outputs:{materials:2}},
 steel:{name:"Steel",inputs:{iron:2,coal:1},outputs:{steel:2}},
 fuel:{name:"Fuel",inputs:{oil:2},outputs:{fuel:3}},
 lumber:{name:"Lumber",inputs:{timber:2},outputs:{lumber:3}},
 food:{name:"Food",inputs:{crops:2},outputs:{food:3}},
 cement:{name:"Cement",inputs:{stone:2},outputs:{cement:3}},
 tools:{name:"Tools",inputs:{steel:2,lumber:1},outputs:{tools:2}},
 machinery:{name:"Machinery",inputs:{steel:3,fuel:2},outputs:{machinery:1}},
 furniture:{name:"Furniture",inputs:{lumber:3},outputs:{furniture:2}},
 components:{name:"Construction components",inputs:{steel:1,cement:2},outputs:{components:2}}
};
const itemNames={stone:"Stone",coal:"Coal",iron:"Iron ore",oil:"Crude oil",crops:"Crops",timber:"Timber",materials:"Materials",steel:"Steel",fuel:"Fuel",lumber:"Lumber",food:"Food",cement:"Cement",tools:"Tools",machinery:"Machinery",furniture:"Furniture",components:"Construction components"};
function stockCapacity(a,key){return key==="stone"?a.stoneStorage:key==="materials"?a.goodsStorage:(a.rawStorage?.[key]??a.productStorage?.[key]??0);}
function recipeDescription(recipe){const fmt=items=>Object.entries(items).map(([key,n])=>n+" "+itemNames[key].toLowerCase()).join(" + ");return fmt(recipe.inputs)+" → "+fmt(recipe.outputs);}
function recipePlan(s,a,key,capacity){
 const recipe=recipes[key];if(!recipe)return null;
 const requested=Math.max(0,Math.floor(Number.isFinite(capacity)?capacity:0));
 let batches=requested;const shortages=[],full=[];
 for(const [item,amount] of Object.entries(recipe.inputs)){
  const available=Math.max(0,Math.floor(s[item]||0));const limit=Math.floor(available/amount);
  if(limit<requested)shortages.push(item);batches=Math.min(batches,limit);
 }
 for(const [item,amount] of Object.entries(recipe.outputs)){
  const free=Math.max(0,stockCapacity(a,item)-(s[item]||0));const limit=Math.floor(free/amount);
  if(limit<requested)full.push(item);batches=Math.min(batches,limit);
 }
 const scale=items=>Object.fromEntries(Object.entries(items).map(([item,amount])=>[item,amount*batches]));
 return {requested,batches,consumed:scale(recipe.inputs),produced:scale(recipe.outputs),shortages,full};
}
function runRecipe(s,a,key,capacity){
 const result=recipePlan(s,a,key,capacity);if(!result)return null;
 for(const [item,amount] of Object.entries(result.consumed))s[item]=(s[item]||0)-amount;
 for(const [item,amount] of Object.entries(result.produced))s[item]=(s[item]||0)+amount;
 return result;
}
function normalizeRawStocks(s){for(const key of [...rawTypes,...productTypes])s[key]=Number.isFinite(s[key])?Math.max(0,Math.floor(s[key])):0;}
function normalizeGeology(s){
 const defaults=s.tiles.some(t=>!t.geology||t.terrain==="ore"||Object.keys(resources).some(key=>!Number.isFinite(t.geology[key])))?generateTerrain(s.seed||"legacy",N):null;
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],legacy=t.terrain==="ore",oldMine=t.kind==="mine"&&!t.geology;
  if(!t.geology)t.geology={...defaults[k].geology};
  for(const key of Object.keys(resources)){if(!Number.isFinite(t.geology[key]))t.geology[key]=defaults[k].geology[key];t.geology[key]=richness(t,key);}
  if(legacy||oldMine)t.geology.stone=100;
  if(legacy)t.terrain=defaults[k].terrain==="forest"?"forest":"grass";
 }
}
const catalog={road:{name:"Road",cost:15},footpath:{name:"Pedestrian path",cost:6},home:{"name":"Housing","cost":100,"people":12,"urban":"residential","density":1,"quality":1},townhouse:{"name":"Townhouse","cost":100,"people":8,"urban":"residential","density":1,"quality":2},mansion:{"name":"Mansion","cost":100,"people":4,"urban":"residential","density":1,"quality":3},budgetflats:{"name":"Budget apartments","cost":200,"people":32,"urban":"residential","density":2,"quality":1},apartments:{"name":"Apartments","cost":200,"people":24,"urban":"residential","density":2,"quality":2},luxuryflats:{"name":"Luxury apartments","cost":200,"people":16,"urban":"residential","density":2,"quality":3},budgettower:{"name":"Affordable housing tower","cost":300,"people":64,"urban":"residential","density":3,"quality":1},residentialtower:{"name":"Residential tower","cost":300,"people":48,"urban":"residential","density":3,"quality":2},luxurytower:{"name":"Luxury residential tower","cost":300,"people":32,"urban":"residential","density":3,"quality":3}, shop:{"name":"Commerce","cost":180,"jobs":8,"retail":4,"urban":"commercial","density":1,"quality":1},supermarket:{"name":"Neighborhood supermarket","cost":180,"jobs":10,"retail":6,"urban":"commercial","density":1,"quality":2},boutique:{"name":"Upscale boutique","cost":180,"jobs":6,"retail":4,"urban":"commercial","density":1,"quality":3},discountstore:{"name":"Discount store","cost":360,"jobs":20,"retail":10,"urban":"commercial","density":2,"quality":1},offices:{"name":"Office building","cost":360,"jobs":24,"retail":0,"urban":"commercial","density":2,"quality":2},departmentstore:{"name":"Department store","cost":360,"jobs":18,"retail":10,"urban":"commercial","density":2,"quality":3},businesscenter:{"name":"Business center","cost":540,"jobs":48,"retail":0,"urban":"commercial","density":3,"quality":1},mall:{"name":"Shopping mall","cost":540,"jobs":48,"retail":24,"urban":"commercial","density":3,"quality":2},officetower:{"name":"Premium office tower","cost":540,"jobs":56,"retail":0,"urban":"commercial","density":3,"quality":3},mine:{name:"Quarry",cost:250,jobs:8,resource:"stone",extraction:8},crusher:{name:"Crusher",cost:150,jobs:2,resource:"stone",extraction:4,parent:"mine"},coalmine:{name:"Coal mine",cost:380,jobs:10,resource:"coal",extraction:10},coalshaft:{name:"Additional coal shaft",cost:210,jobs:4,resource:"coal",extraction:5,parent:"coalmine"},ironmine:{name:"Iron mine",cost:420,jobs:10,resource:"iron",extraction:8},ironshaft:{name:"Additional iron shaft",cost:240,jobs:4,resource:"iron",extraction:4,parent:"ironmine"},oilwell:{name:"Oil well",cost:450,jobs:6,resource:"oil",extraction:10},oilpump:{name:"Pump unit",cost:230,jobs:2,resource:"oil",extraction:5,parent:"oilwell"},farm:{name:"Farm",cost:260,jobs:6,resource:"crops",extraction:10},cropfield:{name:"Crop field",cost:100,jobs:2,resource:"crops",extraction:6,parent:"farm",localRichness:true},forestry:{name:"Forestry camp",cost:300,jobs:6,resource:"timber",extraction:9},loggingplot:{name:"Managed forest",cost:120,jobs:2,resource:"timber",extraction:5,parent:"forestry",localRichness:true},depot:{name:"Storage depot",cost:240,jobs:2,stoneStorage:60,goodsStorage:100},bulkstorage:{name:"Bulk materials yard",cost:160,jobs:1,stoneStorage:80,rawStorage:{coal:80,iron:80},parent:"depot"},grainstorage:{name:"Grain silos",cost:180,jobs:1,rawStorage:{crops:120},parent:"depot"},oilstorage:{name:"Oil tanks",cost:220,jobs:1,rawStorage:{oil:120},productStorage:{fuel:120},parent:"depot"},timberstorage:{name:"Timber yard",cost:140,jobs:1,rawStorage:{timber:100},parent:"depot"},goodsdepot:{name:"Distribution warehouse",cost:190,jobs:1,goodsStorage:150,productStorage:{steel:60,lumber:60,food:60,cement:60,tools:60,machinery:60,furniture:60,components:60},parent:"depot"},steelmill:{"name":"Steel mill","cost":580,"jobs":12,"processing":5,"recipe":"steel"},blastfurnace:{"name":"Blast furnace","cost":300,"jobs":5,"processing":3,"recipe":"steel","parent":"steelmill"},refinery:{"name":"Oil refinery","cost":540,"jobs":10,"processing":5,"recipe":"fuel"},distillation:{"name":"Distillation unit","cost":280,"jobs":4,"processing":3,"recipe":"fuel","parent":"refinery"},sawmill:{"name":"Sawmill","cost":320,"jobs":6,"processing":4,"recipe":"lumber"},sawline:{"name":"Saw line","cost":160,"jobs":3,"processing":2,"recipe":"lumber","parent":"sawmill"},foodplant:{"name":"Food processing plant","cost":340,"jobs":8,"processing":4,"recipe":"food"},packline:{"name":"Processing and packing line","cost":180,"jobs":3,"processing":2,"recipe":"food","parent":"foodplant"},cementplant:{"name":"Cement plant","cost":400,"jobs":8,"processing":4,"recipe":"cement"},cementkiln:{"name":"Cement kiln","cost":220,"jobs":4,"processing":3,"recipe":"cement","parent":"cementplant"},toolworks:{"name":"Tool factory","cost":460,"jobs":10,"processing":4,"recipe":"tools"},toolline:{"name":"Tool assembly line","cost":210,"jobs":4,"processing":2,"recipe":"tools","parent":"toolworks"},machineworks:{"name":"Machinery factory","cost":620,"jobs":12,"processing":3,"recipe":"machinery"},machineline:{"name":"Mechanical assembly hall","cost":300,"jobs":5,"processing":2,"recipe":"machinery","parent":"machineworks"},furnitureworks:{"name":"Furniture factory","cost":360,"jobs":8,"processing":4,"recipe":"furniture"},furnitureline:{"name":"Furniture workshop","cost":170,"jobs":3,"processing":2,"recipe":"furniture","parent":"furnitureworks"},precastworks:{"name":"Precast plant","cost":490,"jobs":10,"processing":4,"recipe":"components"},precastline:{"name":"Casting yard","cost":230,"jobs":4,"processing":2,"recipe":"components","parent":"precastworks"},factory:{"name":"Factory","cost":400,"jobs":12,"processing":6,"recipe":"materials","urban":"industrial","density":1,"quality":1,"family":"factory"},modernworkshop:{"name":"Modern workshop","cost":400,"jobs":10,"processing":8,"recipe":"materials","urban":"industrial","density":1,"quality":2,"family":"factory"},precisionworkshop:{"name":"Precision workshop","cost":400,"jobs":8,"processing":10,"recipe":"materials","urban":"industrial","density":1,"quality":3,"family":"factory"},industrialhall:{"name":"Industrial hall","cost":800,"jobs":24,"processing":12,"recipe":"materials","urban":"industrial","density":2,"quality":1,"family":"factory"},modernplant:{"name":"Modern manufacturing plant","cost":800,"jobs":20,"processing":16,"recipe":"materials","urban":"industrial","density":2,"quality":2,"family":"factory"},precisionplant:{"name":"Precision manufacturing plant","cost":800,"jobs":16,"processing":20,"recipe":"materials","urban":"industrial","density":2,"quality":3,"family":"factory"},industrialcomplex:{"name":"Heavy industrial complex","cost":1200,"jobs":48,"processing":24,"recipe":"materials","urban":"industrial","density":3,"quality":1,"family":"factory"},moderncomplex:{"name":"Modern industrial complex","cost":1200,"jobs":40,"processing":32,"recipe":"materials","urban":"industrial","density":3,"quality":2,"family":"factory"},advancedcomplex:{"name":"Advanced manufacturing complex","cost":1200,"jobs":32,"processing":40,"recipe":"materials","urban":"industrial","density":3,"quality":3,"family":"factory"},rawyard:{name:"Raw material yard",cost:120,jobs:1,stoneStorage:60,parent:"factory"},processor:{name:"Processing line",cost:220,jobs:4,processing:4,recipe:"materials",parent:"factory"},assembly:{name:"Manufacturing hall",cost:320,jobs:5,processing:6,recipe:"materials",parent:"factory"},warehouse:{name:"Finished goods warehouse",cost:160,jobs:1,goodsStorage:100,parent:"factory"},loadingdock:{name:"Loading dock",cost:190,jobs:2,dispatch:4,parent:"factory"},power:{name:"Power station",cost:350,jobs:4,power:100},turbine:{name:"Turbine hall",cost:260,jobs:3,power:60,parent:"power"},solar:{name:"Solar array",cost:160,jobs:1,power:25,parent:"power"},water:{name:"Water tower",cost:220,jobs:2,water:100},pump:{name:"Pumping station",cost:180,jobs:2,water:45,parent:"water"},reservoir:{name:"Storage reservoir",cost:140,jobs:1,water:25,parent:"water"},treatment:{name:"Treatment unit",cost:290,jobs:3,water:70,parent:"water"},recycle:{name:"Recycling center",cost:300,jobs:4,waste:25},sorter:{name:"Sorting module",cost:150,jobs:2,waste:15,parent:"recycle"},incinerator:{name:"Incinerator",cost:240,jobs:3,waste:35,parent:"recycle"},generator:{name:"Recovery generator",cost:180,jobs:2,power:25,parent:"recycle"},park:{name:"Park",cost:70},parkgarden:{name:"Garden",cost:45,parent:"park",amenity:1,greenery:1},parkplaza:{name:"Public plaza",cost:60,parent:"park",amenity:1,greenery:0},parkplayground:{name:"Playground",cost:80,parent:"park",amenity:1,greenery:.35},parkfountain:{name:"Fountain",cost:100,parent:"park",amenity:1,greenery:.15},firestation:{name:"Fire station",cost:360,jobs:4,fire:24},firebay:{name:"Engine bay",cost:180,jobs:2,fire:16,parent:"firestation"},clinic:{name:"Clinic",cost:320,jobs:4,health:20},ward:{name:"Treatment ward",cost:190,jobs:2,health:16,parent:"clinic"},police:{name:"Police station",cost:340,jobs:4,security:24},patrol:{name:"Patrol garage",cost:170,jobs:2,security:16,parent:"police"}};
// Daily operating cost and utility demand by building type; offline assets still cost upkeep.
const operatingProfiles={
 toolworks:[5,4,2],toolline:[3,2,1],machineworks:[8,6,3],machineline:[4,3,2],furnitureworks:[4,3,1],furnitureline:[2,2,1],precastworks:[6,4,3],precastline:[3,2,2],
 steelmill:[8,7,4],blastfurnace:[4,4,2],refinery:[7,6,3],distillation:[4,3,2],sawmill:[4,3,1],sawline:[2,2,1],foodplant:[4,3,3],packline:[2,2,2],cementplant:[6,5,2],cementkiln:[3,3,1],
 home:[1,1,1],townhouse:[2,2,2],mansion:[3,3,3],budgetflats:[3,3,3],apartments:[4,4,3],luxuryflats:[5,5,4],budgettower:[6,6,6],residentialtower:[7,7,6],luxurytower:[8,8,7],shop:[3,2,1],supermarket:[4,3,2],boutique:[4,3,2],discountstore:[5,4,3],offices:[6,5,3],departmentstore:[6,5,4],businesscenter:[8,7,5],mall:[9,8,6],officetower:[11,9,6],mine:[4,3,2],factory:[5,4,3],modernworkshop:[6,6,3],precisionworkshop:[7,8,3],industrialhall:[10,8,6],modernplant:[12,12,6],precisionplant:[14,16,6],industrialcomplex:[20,16,12],moderncomplex:[24,24,12],advancedcomplex:[28,32,12],
 crusher:[2,2,1],coalmine:[5,4,2],coalshaft:[3,2,1],ironmine:[6,5,3],ironshaft:[3,3,1],oilwell:[6,4,2],oilpump:[3,2,1],farm:[3,1,3],cropfield:[1,0,2],forestry:[3,1,1],loggingplot:[1,0,1],depot:[3,1,1],bulkstorage:[1,0,0],grainstorage:[2,1,0],oilstorage:[2,1,1],timberstorage:[1,0,0],goodsdepot:[2,1,0],
 rawyard:[1,1,0],processor:[3,3,2],assembly:[4,4,2],warehouse:[2,1,1],loadingdock:[2,1,1],
 power:[4,0,2],turbine:[3,0,2],solar:[1,0,0],
 water:[3,2,0],pump:[2,2,0],reservoir:[1,1,0],treatment:[3,3,0],
 recycle:[3,2,1],sorter:[2,2,1],incinerator:[3,3,1],generator:[2,0,1],park:[1,0,1],parkgarden:[1,0,0],parkplaza:[1,0,0],parkplayground:[2,0,0],parkfountain:[2,0,1],
 firestation:[4,2,2],firebay:[2,1,1],clinic:[4,2,2],ward:[2,1,1],police:[4,2,1],patrol:[2,1,1]
};
function operatingProfile(kind){const [upkeep,powerUse,waterUse]=operatingProfiles[kind]||[0,0,0];return {upkeep,powerUse,waterUse};}
const neighbors=(x,y)=>[[x+1,y],[x-1,y],[x,y+1],[x,y-1]].filter(([a,b])=>a>=0&&a<N&&b>=0&&b<N).map(([a,b])=>id(a,b));
// Facility buffers hold real units. Legacy city storage limits remain the shared
// admission budget during the temporary road-connected settlement bridge.
function inventoryCapacity(t){
 const b=catalog[t?.kind];if(!b)return {};
 const caps={};
 const add=(key,n)=>{if(n>0)caps[key]=(caps[key]||0)+n;};
 add("stone",b.stoneStorage||0);add("materials",b.goodsStorage||0);
 for(const [key,n] of Object.entries(b.rawStorage||{}))add(key,n);
 for(const [key,n] of Object.entries(b.productStorage||{}))add(key,n);
 if(b.resource)add(b.resource,b.extraction*3);
 if(b.recipe)for(const [key,n] of Object.entries({...recipes[b.recipe].inputs,...recipes[b.recipe].outputs}))add(key,n*b.processing*3);
 if(b.retail)for(const key of ["food","furniture","materials"])add(key,b.retail*3);
 return caps;
}
function cleanInventory(value){
 const result={};for(const key of Object.keys(itemNames)){const n=value?.[key];if(Number.isFinite(n)&&n>=1)result[key]=Math.floor(n);}return result;
}
function setQuantity(stock,key,n){if(n>0)stock[key]=n;else delete stock[key];}
function inventoryReport(s,roads=reachable(s)){
 const cells=new Map(),reserve=cleanInventory(s.stockReserve),totals={},available={},stranded={};
 for(const key of Object.keys(itemNames)){totals[key]=reserve[key]||0;available[key]=totals[key];stranded[key]=0;}
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],capacity=inventoryCapacity(t),stock=cleanInventory(t.inventory);
  if(!Object.keys(capacity).length&&!Object.keys(stock).length)continue;
  const connected=active(s,k,roads);
  cells.set(k,{stock,capacity,connected});
  for(const [key,n] of Object.entries(stock)){totals[key]+=n;if(connected)available[key]+=n;else stranded[key]+=n;}
 }
 return {cells,reserve,totals,available,stranded};
}
function mirrorInventory(s){const r=inventoryReport(s);for(const [key,n] of Object.entries(r.totals))s[key]=n;return r;}
function inventoryDeposit(s,key,quantity,roads=reachable(s),preferOutput=true){
 let left=quantity;
 const sites=[];
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],b=catalog[t.kind],cap=inventoryCapacity(t)[key]||0;
  if(!cap||!active(s,k,roads))continue;
  const output=b.resource===key||!!recipes[b.recipe]?.outputs[key];
  const storage=key==="stone"?b.stoneStorage:key==="materials"?b.goodsStorage:b.rawStorage?.[key]||b.productStorage?.[key];
  // Keep outputs at producing facilities first; legacy migration favors warehouses.
  const rank=preferOutput?(output?0:storage?1:2):(storage?0:output?1:2);
  sites.push({k,rank,cap});
 }
 sites.sort((a,b)=>a.rank-b.rank||a.k-b.k);
 for(const {k,cap} of sites){
  const t=s.tiles[k];t.inventory??={};
  const take=Math.min(left,Math.max(0,cap-(t.inventory[key]||0)));
  if(take)setQuantity(t.inventory,key,(t.inventory[key]||0)+take);
  left-=take;if(!left)break;
 }
 if(left)s.stockReserve[key]=(s.stockReserve[key]||0)+left;
}
function inventoryWithdraw(s,key,quantity,roads=reachable(s)){
 let left=quantity;
 for(let k=0;k<s.tiles.length&&left;k++){
  const t=s.tiles[k];if(!t.inventory?.[key]||!active(s,k,roads))continue;
  const take=Math.min(left,t.inventory[key]);setQuantity(t.inventory,key,t.inventory[key]-take);left-=take;
 }
 const take=Math.min(left,s.stockReserve[key]||0);setQuantity(s.stockReserve,key,(s.stockReserve[key]||0)-take);left-=take;
 return quantity-left;
}
function initializeInventories(s){
 if(s.inventoryVersion===1){
  s.stockReserve=cleanInventory(s.stockReserve);
  for(const t of s.tiles){
   const stock=cleanInventory(t.inventory),caps=inventoryCapacity(t);
   // Retain overflow but recover cargo from obsolete or incompatible sites.
   for(const [key,n] of Object.entries(stock))if(!caps[key]){s.stockReserve[key]=(s.stockReserve[key]||0)+n;delete stock[key];}
   if(Object.keys(caps).length)t.inventory=stock;else delete t.inventory;
  }
  return mirrorInventory(s);
 }
 const legacy=cleanInventory(s);
 s.inventoryVersion=1;s.stockReserve={};
 for(const t of s.tiles){delete t.inventory;if(Object.keys(inventoryCapacity(t)).length)t.inventory={};}
 const roads=reachable(s);
 for(const [key,n] of Object.entries(legacy))inventoryDeposit(s,key,n,roads,false);
 return mirrorInventory(s);
}
function recoverInventory(s,t){
 if(s.inventoryVersion!==1)return;
 for(const [key,n] of Object.entries(cleanInventory(t.inventory)))s.stockReserve[key]=(s.stockReserve[key]||0)+n;
 delete t.inventory;
}
function transferInventory(s,from,to,key,quantity){
 if(s.inventoryVersion!==1||from===to||!Object.hasOwn(itemNames,key)||!Number.isInteger(quantity)||quantity<=0)return 0;
 const roads=reachable(s),src=s.tiles[from],dst=s.tiles[to],cap=inventoryCapacity(dst)[key]||0;
 if(!src||!dst||!active(s,from,roads)||!active(s,to,roads)||!src.inventory||!cap)return 0;
 dst.inventory??={};
 const moved=Math.min(quantity,src.inventory[key]||0,Math.max(0,cap-(dst.inventory[key]||0)));
 if(moved){setQuantity(src.inventory,key,(src.inventory[key]||0)-moved);setQuantity(dst.inventory,key,(dst.inventory[key]||0)+moved);mirrorInventory(s);}
 return moved;
}
function fresh(seed="citysim"){seed=String(seed);const tiles=generateTerrain(seed,N);tiles[id(center,center)].kind="road";tiles[id(center,center)].roadType="road";return {version:4,size:N,seed,day:0,minute:360,money:6000,stone:0,coal:0,iron:0,oil:0,crops:0,timber:0,steel:0,fuel:0,lumber:0,food:0,cement:0,tools:0,machinery:0,furniture:0,components:0,materials:0,pop:0,citizens:[],nextCitizenId:1,tiles:tiles.map(t=>({...t,zone:null}))};}
function expandLegacyMap(s){
 const old=s.version===4?s:createEngine(24).migrate(s);if(!old||!Array.isArray(old.citizens))return null;
 const offset=(N-24)/2,mapKey=k=>Number.isInteger(k)&&k>=0&&k<576?id(k%24+offset,Math.floor(k/24)+offset):null;
 const tiles=generateTerrain(old.seed||"legacy",N).map(t=>({...t,zone:null}));
 for(let k=0;k<576;k++){
  const t={...old.tiles[k],geology:old.tiles[k].geology?{...old.tiles[k].geology}:undefined};
  for(const field of ["owner","urbanOwner"])if(t[field]!==undefined){const mapped=mapKey(t[field]);if(mapped===null)delete t[field];else t[field]=mapped;}
  tiles[mapKey(k)]=t;
 }
 const citizens=old.citizens.map(c=>({...c,home:mapKey(c.home),job:mapKey(c.job),shop:mapKey(c.shop),route:Array.isArray(c.route)?c.route.map(mapKey).filter(k=>k!==null):null,shoppingRoute:Array.isArray(c.shoppingRoute)?c.shoppingRoute.map(mapKey).filter(k=>k!==null):null}));
 const next={...old,size:N,tiles,citizens};
 if(old.worldCuts!==undefined){if(!Array.isArray(old.worldCuts)||old.worldCuts.some(c=>!Array.isArray(c?.polygon)||c.polygon.some(p=>!p||![p.x,p.y].every(Number.isFinite))))return null;next.worldCuts=old.worldCuts.map(c=>({...c,level:c.level-offset*(c.gradeX+c.gradeY),polygon:c.polygon.map(p=>({x:p.x+offset,y:p.y+offset}))}));}
 if(old.worldCavities!==undefined){if(!Array.isArray(old.worldCavities)||old.worldCavities.some(c=>!Array.isArray(c?.polygon)||c.polygon.some(p=>!p||![p.x,p.y].every(Number.isFinite))))return null;next.worldCavities=old.worldCavities.map(c=>({...c,polygon:c.polygon.map(p=>({x:p.x+offset,y:p.y+offset}))}));}
 if(old.worldTerrain!==undefined){if(!validWorldTerrain(old.worldTerrain,24))return null;next.worldTerrain=expandWorldTerrain({...old,size:24},next,offset);}
 if(Array.isArray(old.nativeBuildings))next.nativeBuildings=old.nativeBuildings.map(b=>({...b,x:b.x+offset,y:b.y+offset,...(Array.isArray(b.shape)?{shape:b.shape.map(p=>({x:p.x+offset,y:p.y+offset}))}:{})}));
 if(Array.isArray(old.nativeParcels))next.nativeParcels=old.nativeParcels.map(b=>({...b,polygon:b.polygon.map(p=>({x:p.x+offset,y:p.y+offset}))}));
 if(old.lastIndustry?.consumption?.householdTrade?.stores){
  const flow=old.lastIndustry,trade=flow.consumption.householdTrade,stores={};
  for(const [key,value] of Object.entries(trade.stores)){const k=mapKey(Number(key));if(k!==null)stores[k]=value;}
  next.lastIndustry={...flow,consumption:{...flow.consumption,householdTrade:{...trade,stores}}};
 }
 return next;
}
function migrate(s){if(!s||![1,2,3,4].includes(s.version)||!Array.isArray(s.tiles))return null;
 if(N===128&&s.tiles.length===576){s=expandLegacyMap(s);if(!s)return null;}
 if(s.tiles.length!==N*N)return null;s.size=N;if(s.worldTerrain!==undefined&&!validWorldTerrain(s.worldTerrain,N))return null;if(!validNativeParcelSave(s)||!validNativeBuildingSave(s)||!validWorldCavities(s)||!validWorldCuts(s))return null;if(s.version===4){if(!Array.isArray(s.citizens))return null;s.minute=Number.isFinite(s.minute)?Math.max(0,Math.min(1439.999,s.minute)):360;normalizeRawStocks(s);normalizeGeology(s);normalizeModules(s);normalizeUrbanLots(s);normalizeDistricts(s);normalizeWalls(s);s.taxRates=taxRates(s);normalizeBudget(s);initializeInventories(s);syncCitizens(s);return s;}const next={...s,version:4,size:N,minute:360,seed:s.version===1?"legacy":s.seed,citizens:[],nextCitizenId:1,tiles:s.tiles.map(t=>({...t,elevation:s.version===1?0:t.elevation,zone:s.version===3?t.zone:null}))};normalizeRawStocks(next);normalizeGeology(next);normalizeModules(next);normalizeUrbanLots(next);normalizeDistricts(next);normalizeWalls(next);next.taxRates=taxRates(next);normalizeBudget(next);initializeInventories(next);syncCitizens(next);return next;}
function reachable(s){
 const root=id(center,center),found=new Set([root]),queue=[root],physical=nativePhysicalRoads(s);
 for(let i=0;i<queue.length;i++){const k=queue[i];for(const j of [...roadNeighbors(s,k,N),...(physical.get(k)?.keys()||[])])if(!found.has(j)){found.add(j);queue.push(j);}}
 return found;
}
function compatibleParent(kind,parent){return !!parent&&(kind===parent||catalog[kind]?.family===parent);}
function moduleOwner(s,k){
 const t=s.tiles[k],parent=catalog[t?.kind]?.parent;
 if(!parent||!Number.isInteger(t.owner)||!compatibleParent(s.tiles[t.owner]?.kind,parent))return null;
 return neighbors(k%N,Math.floor(k/N)).includes(t.owner)?t.owner:null;
}
// An urban parcel is reserved by a single root, never a second operating building.
function urbanRoot(s,k){
 const t=s.tiles[k];if(!t)return null;
 if(catalog[t.kind]?.urban)return k;
 const root=t.urbanOwner,r=s.tiles[root];
 return !t.kind&&Number.isInteger(root)&&catalog[r?.kind]?.urban&&t.zone===r.zone&&r.zone===catalog[r.kind].urban&&t.terrain!=="water"&&t.elevation===r.elevation&&Math.abs(k%N-root%N)<=1&&Math.abs(Math.floor(k/N)-Math.floor(root/N))<=1?root:null;
}
function urbanLots(s,k){
 const root=urbanRoot(s,k);if(root===null)return [];
 const result=[root],x=root%N,y=Math.floor(root/N);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const p={x:x+dx,y:y+dy};if(!validCell(p))continue;const j=id(p.x,p.y);
  if(j!==root&&urbanRoot(s,j)===root)result.push(j);
 }
 return result.sort((a,b)=>a-b);
}
function urbanBounds(s,k){
 const lots=urbanLots(s,k);if(!lots.length)return null;
 const xs=lots.map(j=>j%N),ys=lots.map(j=>Math.floor(j/N)),x=Math.min(...xs),y=Math.min(...ys);
 return {x,y,width:Math.max(...xs)-x+1,height:Math.max(...ys)-y+1,lots};
}
const districtColors=["#d8a85a","#75a7c9","#b69bcf","#7cba9b","#d38c83","#a2ae6a","#b39a7e","#8ba6ac"];
function normalizeDistricts(s){
 const clean=[],seen=new Set();
 for(const d of Array.isArray(s.districts)?s.districts:[]){
  if(!Number.isSafeInteger(d?.id)||d.id<1||seen.has(d.id))continue;
  seen.add(d.id);clean.push({id:d.id,name:String(d.name||"District "+d.id).trim().slice(0,48)||"District "+d.id,color:districtColors.includes(d.color)?d.color:districtColors[(d.id-1)%districtColors.length],density:[1,2,3].includes(d.density)?d.density:3,preserve:d.preserve===true});
 }
 s.districts=clean;s.nextDistrictId=Math.max(1,...clean.map(d=>d.id+1),Number.isSafeInteger(s.nextDistrictId)&&s.nextDistrictId>0?s.nextDistrictId:1);
 for(const t of s.tiles)if(t.district!==undefined&&!seen.has(t.district))delete t.district;
 return s;
}
function districtAt(s,k){const id=s.tiles[k]?.district;return id===undefined?null:(s.districts||[]).find(d=>d.id===id)||null;}
function districtCreate(s,name=""){
 const list=s.districts||(s.districts=[]),id=Math.max(s.nextDistrictId||1,1,...list.map(d=>d.id+1));
 const d={id,name:String(name).trim().slice(0,48)||"District "+id,color:districtColors[(id-1)%districtColors.length],density:3,preserve:false};
 list.push(d);s.nextDistrictId=id+1;return d;
}
function districtUpdate(s,id,options){
 const d=(s.districts||[]).find(d=>d.id===id);if(!d)return false;
 if(typeof options.name==="string"&&options.name.trim())d.name=options.name.trim().slice(0,48);
 if([1,2,3].includes(options.density))d.density=options.density;
 if(typeof options.preserve==="boolean")d.preserve=options.preserve;
 return true;
}
function districtDelete(s,id){
 if(!(s.districts||[]).some(d=>d.id===id))return false;
 s.districts=s.districts.filter(d=>d.id!==id);for(const t of s.tiles)if(t.district===id)delete t.district;return true;
}
function districtPlan(s,from,to,options){
 const cells=footprint(from,to,"district"),changes=[],skipped=[],target=options?.erase?null:options?.district;
 if(target!==null&&!(s.districts||[]).some(d=>d.id===target))return {cells:[],changes,cost:0,error:"Create or select a district",districtEdit:true};
 const seen=new Set();
 for(const p of cells){
  const k=id(p.x,p.y),t=s.tiles[k];if(t.terrain==="water"){skipped.push(p);continue;}
  const root=urbanRoot(s,k);
  for(const j of root===null?[k]:urbanLots(s,root))if(!seen.has(j)){seen.add(j);if((s.tiles[j].district??null)!==target)changes.push(j);}
 }
 return {cells:[...seen].map(k=>({x:k%N,y:Math.floor(k/N)})),changes,skipped,cost:0,error:cells.length?null:"Invalid district selection",districtEdit:true,target};
}
function effectiveZoneLimit(s,k){return Math.min(zoneLimit(s.tiles[k]),districtAt(s,k)?.density??3);}
function zoneLimit(t){return Number.isInteger(t?.zoneDensity)&&t.zoneDensity>=1&&t.zoneDensity<=3?t.zoneDensity:3;}
function normalizeUrbanLots(s){
 for(const t of s.tiles){if(!zones[t.zone]){delete t.zoneDensity;delete t.zoneFrontage;}else{t.zoneDensity=zoneLimit(t);if(t.zoneFrontage!==true)delete t.zoneFrontage;}}
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k];if("urbanOwner" in t&&(t.kind||urbanRoot(s,k)===null))delete t.urbanOwner;
 }
 for(let k=0;k<s.tiles.length;k++){
  if(!catalog[s.tiles[k].kind]?.urban)continue;
  const b=urbanBounds(s,k);
  if(b.lots.length!==b.width*b.height||b.width>2||b.height>2)for(const j of b.lots)if(j!==k)delete s.tiles[j].urbanOwner;
 }
}
function urbanLotPlan(s,k,kind){
 const t=s.tiles[k],b=catalog[kind];if(!b?.urban||t.zone!==b.urban)return [k];
 // Low-density mansions and supermarkets may occupy more land without adding households.
 const size=b.density===3||b.density===2&&b.quality===3||kind==="mansion"||kind==="mall"?4:b.density===2||kind==="supermarket"?2:1;
 const current=urbanLots(s,k),required=current.length?current:[k];
 if(size<=required.length)return required;
 const x=k%N,y=Math.floor(k/N),candidates=[];
 for(const [w,h] of [[2,2],[2,1],[1,2]]){
  if(w*h>size||w*h<required.length)continue;
  for(let ox=0;ox<w;ox++)for(let oy=0;oy<h;oy++){
   const lots=[];let valid=true;
   for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++){
    const p={x:x-ox+dx,y:y-oy+dy};if(!validCell(p)){valid=false;continue;}
    const j=id(p.x,p.y),v=s.tiles[j];
    if(v.zone!==b.urban||(v.district??null)!==(t.district??null)||effectiveZoneLimit(s,j)<b.density||v.terrain==="water"||!compatibilityLand(s,j)||constructionRoadBlocked(s,j)||v.elevation!==t.elevation||j!==k&&(v.kind||v.urbanOwner!==undefined&&urbanRoot(s,j)!==k))valid=false;
    lots.push(j);
   }
   if(valid&&required.every(j=>lots.includes(j)))candidates.push(lots.sort((a,b)=>a-b));
  }
 }
 candidates.sort((a,b)=>b.length-a.length||a[0]-b[0]||a[a.length-1]-b[b.length-1]);
 return candidates[0]||required;
}
function claimUrbanLots(s,k,kind){
 const lots=urbanLotPlan(s,k,kind);
 for(const j of lots)if(j!==k)s.tiles[j].urbanOwner=k;
 return lots;
}
function normalizeModules(s){
 for(let k=0;k<s.tiles.length;k++){const t=s.tiles[k],parent=catalog[t.kind]?.parent;
  t.elevation=t.terrain==="water"?0:terrainElevation(t);
  if(t.kind==="road"){
   t.roadType=roadClass(t);if(!validRoadProfile(t.roadType,t.roadProfile)||orientedProfile(t.roadProfile)&&!validRoadFlow(t.roadFlow))delete t.roadProfile;if(!orientedProfile(t.roadProfile))delete t.roadFlow;if(!validRoadAnchor(t.roadAnchor))delete t.roadAnchor;
   const x=k%N,y=Math.floor(k/N);
   if(Array.isArray(t.roadLinks)){
    t.roadLinks=[...new Set(t.roadLinks)].filter(key=>{
     if(!["-1,-1","-1,1","1,-1","1,1"].includes(key))return false;
     const [dx,dy]=key.split(",").map(Number),nx=x+dx,ny=y+dy;
     const other=nx>=0&&ny>=0&&nx<N&&ny<N?s.tiles[id(nx,ny)]:null;
     return other?.kind==="road"&&Array.isArray(other.roadLinks)&&other.roadLinks.includes(-dx+","+-dy);
    });
    if(!t.roadLinks.length)delete t.roadLinks;
   }else delete t.roadLinks;
  }else{delete t.roadType;delete t.roadProfile;delete t.roadFlow;delete t.roadLinks;delete t.roadAnchor;delete t.roadDeck;delete t.gradeLinks;delete t.roundaboutBuilt;}
  if(t.kind==="footpath"){t.zone=null;delete t.zoneDensity;delete t.zoneFrontage;t.walkLinks=Array.isArray(t.walkLinks)?[...new Set(t.walkLinks)].filter(key=>["-1,-1","-1,1","1,-1","1,1"].includes(key)):[];}else delete t.walkLinks;
  if(catalog[t.kind]?.urban&&t.zone===catalog[t.kind].urban){
   if(t.abandoned===true)t.condition=0;else{delete t.abandoned;t.condition=urbanCondition(t);}
   t.badDays=Math.max(0,Math.min(1000,Math.floor(Number(t.badDays)||0)));
   t.recoveryDays=Math.max(0,Math.min(3,Math.floor(Number(t.recoveryDays)||0)));
  }else{delete t.condition;delete t.abandoned;delete t.badDays;delete t.recoveryDays;}
  if(Number.isFinite(t.soilPollution)&&t.soilPollution>0&&t.terrain!=='water')t.soilPollution=Math.min(100,Math.floor(t.soilPollution));else delete t.soilPollution;
  if(t.kind&&t.kind!=='road'&&Number.isFinite(t.garbage)&&t.garbage>0)t.garbage=Math.floor(t.garbage);else delete t.garbage;
  if(!parent){delete t.owner;continue;}
  if(moduleOwner(s,k)!==null)continue;
  const candidates=neighbors(k%N,Math.floor(k/N)).filter(j=>compatibleParent(s.tiles[j].kind,parent)).sort((a,b)=>a-b);
  t.owner=candidates[0]??null;
 }
}
function ownedModules(s,parent){return s.tiles.map((t,k)=>k).filter(k=>moduleOwner(s,k)===parent);}
// Build a reusable footprint from explicit ownership, never from visual proximity.
function facilityLayout(s){
 const types=new Set(Object.values(catalog).filter(b=>b.parent).map(b=>b.parent));
 const groups=new Map(),cells=new Map();
 for(let k=0;k<s.tiles.length;k++)if(types.has(s.tiles[k].kind)||types.has(catalog[s.tiles[k].kind]?.family))groups.set(k,{root:k,kind:s.tiles[k].kind,members:[k]});
 for(let k=0;k<s.tiles.length;k++){const root=moduleOwner(s,k);if(root!==null&&groups.has(root))groups.get(root).members.push(k);}
 for(const group of groups.values()){
  const members=new Set(group.members);
  for(const k of group.members){
   const x=k%N,y=Math.floor(k/N),sides=[];
   for(const [dx,dy] of [[-1,0],[0,-1],[1,0],[0,1]]){
    const nx=x+dx,ny=y+dy,adjacent=nx>=0&&ny>=0&&nx<N&&ny<N?id(nx,ny):null;
    sides.push({dx,dy,neighbor:members.has(adjacent)?adjacent:null,entrance:k===group.root&&adjacent!==null&&s.tiles[adjacent].kind==="road"});
   }
   cells.set(k,{root:group.root,kind:group.kind,sides});
  }
 }
 return {groups,cells};
}
// Legacy simulation assets are still cell-based. Until foundations migrate,
 // only add new ones on dry terrain matching their compatibility elevation.
 function compatibilityLand(s,k){const t=s.tiles[k];return !!t&&(!s.nativeRoadOnly||worldCellIsLevel(s,k%N,Math.floor(k/N),(t.elevation||0)/3));}
 function modulePlan(s,parent,kind,k){
 const b=catalog[kind],t=s.tiles[k];
 if(!b?.parent||!compatibleParent(s.tiles[parent]?.kind,b.parent))return "Select a compatible facility";
 if(!Number.isInteger(k)||!t||!neighbors(parent%N,Math.floor(parent/N)).includes(k))return "Choose a tile directly beside the facility";
 if(t.kind||t.zone||t.terrain==="water"||urbanRoot(s,k)!==null||constructionRoadBlocked(s,k)||!compatibilityLand(s,k))return "Expansion tile unavailable";
 if(b.parent==="park"&&Math.abs(terrainElevation(t)-terrainElevation(s.tiles[parent]))>1)return "Level terrain before expanding the park";
 if(b.localRichness&&richness(t,b.resource)<resources[b.resource].minimum)return "Expansion needs "+resources[b.resource].name.toLowerCase()+" richness of at least 25%";
 if(s.money<b.cost)return "Not enough funds";
 return null;
}
function moduleOptions(s,parent){
 const t=s.tiles[parent];if(!t)return [];
 return Object.entries(catalog).filter(([,b])=>compatibleParent(t.kind,b.parent)).map(([kind,b])=>({kind,name:b.name,cost:b.cost,jobs:b.jobs||0,power:b.power||0,water:b.water||0,waste:b.waste||0,processing:b.processing||0,stoneStorage:b.stoneStorage||0,goodsStorage:b.goodsStorage||0,dispatch:b.dispatch||0,fire:b.fire||0,health:b.health||0,security:b.security||0,extraction:b.extraction||0,resource:b.resource||null,rawStorage:b.rawStorage||{},productStorage:b.productStorage||{},recipe:b.recipe||null,...operatingProfile(kind),cells:neighbors(parent%N,Math.floor(parent/N)).filter(k=>!modulePlan(s,parent,kind,k))}));
}
// Appearance is derived from seed and root position, never from animation time.
function urbanAppearance(s,k){
 const root=urbanRoot(s,k);if(root===null)return null;
 const t=s.tiles[root],b=catalog[t.kind],q=b.quality,d=b.density;
 let hash=2166136261;
 for(const c of String(s.seed)+":"+root+":"+t.kind){hash=Math.imul(hash^c.charCodeAt(0),16777619);}
 const variant=(hash>>>0)%3,condition=urbanCondition(t),res=b.urban==="residential",industrial=b.urban==="industrial";
 const palettes=industrial?[
  ["#b4a18e","#b9b29b","#a6aca0"],["#a7b9b3","#9fb5b9","#bbc4ae"],["#c2d2cd","#b4c8d5","#d4ddd2"]
 ]:res?[
  ["#c8ac93","#b9b7a0","#c9b8ac"],["#e0c9af","#c1ccc2","#d5c9ad"],["#efe5d5","#e5ddd2","#d4e0d9"]
 ]:[
  ["#a5b5af","#bea98d","#b0b7a3"],["#9eb6c5","#c3c9ba","#a8b7ba"],["#c3d3d5","#d8ddd1","#bccbdc"]
 ];
 const styles=industrial?(q===1?["Brick shed","Sawtooth shed","Heavy workshop"]:q===2?["Modern shed","Ribbed hall","Assembly hall"]:["Clean manufacturing","Technical campus","Precision hall"]):res?(d===1?(q===3?["Courtyard villa","Modern villa","Garden mansion"]:["Gabled house","Flat-roof house","Hipped house"]):["Balcony block","Ribbon windows","Stepped block"]):b.retail?["Awning frontage","Glazed storefront","Corner market"]:["Ribbon office","Glass office","Setback office"];
 return {variant,style:styles[variant],roof:palettes[q-1][variant],height:industrial?16+d*5:d===1?17:d===2?36+variant*2:60+variant*4,condition,closed:t.abandoned===true};
}
function urbanCondition(t){return Number.isFinite(t?.condition)?Math.max(0,Math.min(100,Math.round(t.condition))):100;}
function closedBuilding(s,k){
 const t=s.tiles[k];if(!t)return false;
 const root=urbanRoot(s,k);
 if(root!==null)return s.tiles[root].abandoned===true;
 const owner=moduleOwner(s,k);return owner!==null&&s.tiles[owner].abandoned===true;
}
function active(s,k,roads){const b=catalog[s.tiles[k].kind];if(!b||s.tiles[k].kind==="footpath"||s.tiles[k].kind==="road"||closedBuilding(s,k))return false;
 if(b.parent){const parent=moduleOwner(s,k);return parent!==null&&active(s,parent,roads);}
 if(s.tiles[k].kind==="park")return parkAccess(s,k,roads);
 return accessRoads(s,k,roads).length>0;
}
// Parks can be reached on foot even when the entrance has no car frontage.
function parkAccess(s,k,roads){
 if(accessRoads(s,k,roads).length)return true;
 const lots=[k,...ownedModules(s,k)],q=[],seen=new Set();
 for(const j of lots)for(const l of walkingAccess(s,j)){if(!seen.has(l)){seen.add(l);q.push({k:l,d:0});}}
 for(let i=0;i<q.length;i++){const cur=q[i];if(s.tiles[cur.k].kind==="road"&&roads.has(cur.k))return true;if(cur.d>=24)continue;
  for(const j of walkingNeighbors(s,cur.k))if(!seen.has(j)){seen.add(j);q.push({k:j,d:cur.d+1});}
 }return false;
}
const budgetCategories=["power","water","waste","fire","health","security","parks","residential","commercial","industrial","logistics","other"];
const capitalCategories=["roads","zoning","earthworks",...budgetCategories];
function budgetCategory(kind){
 const b=catalog[kind];if(!b)return "other";
 const root=b.parent||b.family||kind,p=catalog[root]||b;
 if(p.power)return "power";if(p.water)return "water";if(p.waste)return "waste";
 if(p.fire)return "fire";if(p.health)return "health";if(p.security)return "security";
 if(root==="park")return "parks";
 if(p.urban)return p.urban;
 if(p.recipe||p.resource)return "industrial";
 if(p.stoneStorage||p.goodsStorage||p.dispatch||p.rawStorage||p.productStorage)return "logistics";
 return "other";
}
function normalizeCapital(value){
 return Object.fromEntries(capitalCategories.map(key=>[key,Number.isFinite(value?.[key])?Math.max(0,Math.floor(value[key])):0]));
}
function normalizeBudget(s){
 s.pendingCapital=normalizeCapital(s.pendingCapital);
 if(!Array.isArray(s.budgetHistory))s.budgetHistory=[];
 s.budgetHistory=s.budgetHistory.filter(r=>r&&Number.isInteger(r.day)&&Number.isFinite(r.closing)&&Number.isFinite(r.opening)&&Number.isFinite(r.net)&&Number.isFinite(r.capitalTotal)&&r.expenses&&r.revenue).slice(-60);
 return s;
}
function capitalSpend(s,category,amount){
 if(!amount)return;
 if(!s.pendingCapital)s.pendingCapital=normalizeCapital();
 const key=capitalCategories.includes(category)?category:"other";
 s.pendingCapital[key]=(s.pendingCapital[key]||0)+amount;
}
function budgetExpenses(s,operations=operationReport(s)){
 const rows=Object.fromEntries(budgetCategories.map(k=>[k,0]));
 for(const [k,op] of operations.cells)rows[budgetCategory(s.tiles[k].kind)]+=op.upkeep;
 return rows;
}
function wageForCitizen(s,c,a,productivity=1,roads=reachable(s)){
 const k=c.job,b=s.tiles[k],valid=c.worker&&Number.isInteger(k)&&c.route?.length&&b&&active(s,k,roads);
 return valid?Math.floor(roleWage(b.kind,c.jobRole)*(a.utilities.cells.get(k)?.service||0)*Math.max(0,Math.min(1,productivity))*(.5+.5*urbanCondition(s.tiles[moduleOwner(s,k)??k])/100)):0;
}
function budgetForecast(s,a=stats(s),operations=null,productivity=commuterPool(s,0).productivity){
 const ops=operations||operationReport(s,a,productivity),rates=taxRates(s),roads=reachable(s);
 const business=businessTaxReport(s,ops,rates);
 const residential=(s.citizens||[]).reduce((n,c)=>n+Math.floor(wageForCitizen(s,c,a,productivity,roads)*rates.residential/100),0);
 const revenue={residential,...business.taxes},expenses=budgetExpenses(s,ops);
 const taxes=Object.values(revenue).reduce((n,v)=>n+v,0),upkeep=Object.values(expenses).reduce((n,v)=>n+v,0),net=taxes-upkeep;
 const capital=normalizeCapital(s.pendingCapital),capitalTotal=Object.values(capital).reduce((n,v)=>n+v,0);
 return {revenue,expenses,taxes,upkeep,net,capital,capitalTotal,closing:s.money+net,sevenDay:s.money+7*net,runway:net<0?Math.max(0,Math.floor(s.money/-net)):null};
}
function closeBudgetDay(s,budget,operations){
 normalizeBudget(s);
 const capital={...s.pendingCapital},capitalTotal=Object.values(capital).reduce((n,v)=>n+v,0);
 const expenses=budgetExpenses(s,operations),opening=s.money+capitalTotal,closing=s.money+budget.net;
 const record={day:s.day+1,opening,closing,revenue:{...budget.bySector},expenses,taxes:budget.taxes,upkeep:budget.upkeep,net:budget.net,capital,capitalTotal,cashChange:budget.net-capitalTotal,privateSales:budget.privateSales};
 s.budgetHistory.push(record);if(s.budgetHistory.length>60)s.budgetHistory.shift();
 s.pendingCapital=normalizeCapital();return record;
}
function place(s,x,y,kind,owner=null,deferSync=false){beginRoadMutation(s);try{return placeLegacy(s,x,y,kind,owner,deferSync);}finally{if(!deferSync)syncCityRoadGraph(s);}}
function placeLegacy(s,x,y,kind,owner=null,deferSync=false){if(kind==='flatten'||kind==='footpath')return buildArea(s,{x,y},{x,y},kind).error;if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=N||y>=N)return "Outside map";const k=id(x,y),t=s.tiles[k],near=neighbors(x,y);if(kind==="bulldoze"){if(t.kind==="road"&&hasOverpass(s,k))return "Remove adjacent elevated span first";const root=urbanRoot(s,k);if(root!==null&&root!==k)return place(s,root%N,Math.floor(root/N),kind,null,deferSync);if(k===id(center,center))return "Entrance cannot be removed";if(!t.kind&&!t.zone)return "Nothing to remove";if(ownedModules(s,k).length)return "Remove modules first";for(const j of urbanLots(s,k)){if(j!==k){delete s.tiles[j].urbanOwner;s.tiles[j].zone=null;}}recoverInventory(s,t);if(t.kind==="footpath"){for(const j of walkingNeighbors(s,k)){const v=s.tiles[j];if(v.kind==="footpath")v.walkLinks=(v.walkLinks||[]).filter(key=>key!==(x-j%N)+","+(y-Math.floor(j/N)));}delete t.walkLinks;}
 if(t.kind==="road"){
 for(const j of roadNeighbors(s,k,N)){
  const other=s.tiles[j],dx=x-j%N,dy=y-Math.floor(j/N);
   if(other.gradeLinks)other.gradeLinks=other.gradeLinks.filter(p=>p[0]!==dx||p[1]!==dy);
  if(dx&&dy&&Array.isArray(other.roadLinks)){other.roadLinks=other.roadLinks.filter(key=>key!==dx+","+dy);if(!other.roadLinks.length)delete other.roadLinks;}
 }
 }t.kind=null;t.zone=null;delete t.zoneDensity;delete t.zoneFrontage;delete t.roadType;delete t.roadProfile;delete t.roadFlow;delete t.roadLinks;delete t.roadAnchor;delete t.roadDeck;delete t.gradeLinks;delete t.roundaboutBuilt;delete t.owner;delete t.garbage;delete t.condition;delete t.abandoned;delete t.badDays;delete t.recoveryDays;if(!deferSync)syncCitizens(s);return null;}if(isRoadTool(kind))return buildArea(s,{x,y},{x,y},kind).error;const b=catalog[kind];if(!b)return "Select a tool";if(t.kind||urbanRoot(s,k)!==null||t.terrain==="water"||constructionRoadBlocked(s,k)||!compatibilityLand(s,k))return "Tile unavailable";if(b.resource&&!b.parent&&richness(t,b.resource)<resources[b.resource].minimum)return b.name+" needs "+resources[b.resource].name.toLowerCase()+" richness of at least "+resources[b.resource].minimum+"%";if(b.parent){if(owner===null)owner=near.filter(j=>compatibleParent(s.tiles[j].kind,b.parent)).sort((a,b)=>a-b)[0]??null;const error=modulePlan(s,owner,kind,k);if(error)return error;}if(s.money<b.cost)return "Not enough funds";s.money-=b.cost;capitalSpend(s,budgetCategory(kind),b.cost);t.kind=kind;t.zone=null;if(b.parent)t.owner=owner;if(s.inventoryVersion===1&&Object.keys(inventoryCapacity(t)).length)t.inventory={};syncCitizens(s);return null;}
function stats(s){const roads=reachable(s),a={homes:0,jobs:0,power:0,water:0,waste:0,mines:0,factories:0,shops:0,commerceJobs:0,commercialBuildings:0,industrialJobs:0,abandoned:0,deteriorating:0,parks:0,buildings:0,offline:0,processing:0,stoneStorage:100,goodsStorage:100,rawStorage:{coal:100,iron:100,oil:100,crops:100,timber:100},productStorage:Object.fromEntries(productTypes.map(key=>[key,100])),recipeCapacity:{},dispatch:0,upkeep:0,powerUse:0,waterUse:0};s.tiles.forEach((t,k)=>{if(!t.kind||t.kind==="road"||t.kind==="footpath")return;const profile=operatingProfile(t.kind);if(t.abandoned)a.abandoned++;else if(catalog[t.kind]?.urban&&urbanCondition(t)<100)a.deteriorating++;if(!active(s,k,roads)){a.offline++;a.upkeep+=Math.ceil(profile.upkeep/2);return;}a.upkeep+=profile.upkeep;a.powerUse+=profile.powerUse;a.waterUse+=profile.waterUse;const b=catalog[t.kind];a.buildings++;a.homes+=b.people||0;a.jobs+=b.jobs||0;a.power+=b.power||0;a.water+=b.water||0;a.waste+=b.waste||0;for(const key of ['stoneStorage','goodsStorage','dispatch'])a[key]+=b[key]||0;if(b.recipe){a.recipeCapacity[b.recipe]=(a.recipeCapacity[b.recipe]||0)+(b.processing||0);if(b.recipe==='materials')a.processing+=b.processing||0;}for(const key of productTypes)a.productStorage[key]+=b.productStorage?.[key]||0;for(const key of rawTypes)a.rawStorage[key]+=b.rawStorage?.[key]||0;if(b.urban==="commercial"){a.commerceJobs+=b.jobs||0;a.commercialBuildings++;if(b.retail)a.shops++;}if(b.urban==="industrial"){a.factories++;a.industrialJobs+=b.jobs||0;}const field={mine:"mines",park:"parks"}[t.kind];if(field)a[field]++;});a.utilities=utilityNetwork(s,roads);a.powerNeed=a.utilities.power.need;a.waterNeed=a.utilities.water.need;a.wasteReport=wasteNetwork(s,roads);a.wasteNeed=a.wasteReport.generated;a.service=Math.min(a.utilities.power.ratio,a.utilities.water.ratio);a.wasteRatio=a.wasteReport.need?a.wasteReport.collected/a.wasteReport.need:1;a.pollution=pollutionReport(s,roads);a.emergency=emergencyNetwork(s,a.pollution,roads);a.neighborhood=neighborhoodReport(s,a,roads);a.happiness=a.neighborhood.wellbeing;return a;}

const zones={residential:{name:"Residential",cost:5,building:"home"},commercial:{name:"Commercial",cost:8,building:"shop"},industrial:{name:"Industrial",cost:10,building:"factory"}};
const validCell=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<N&&p.y<N;
const roadModes=["grid","diagonal","curve"];
function fineEndpoint(s,p){
 return s.tiles[id(p.x,p.y)].kind==="road"?roadPoint(s,id(p.x,p.y),N):{x:p.x+(p.subX+.5)/4,y:p.y+(p.subY+.5)/4};
}
function isFinePoint(p){return validRoadAnchor([p?.subX,p?.subY]);}
function fineRoadFootprint(s,from,to,mode,customControl=null){
 const a=fineEndpoint(s,from),b=fineEndpoint(s,to),dx=b.x-a.x,dy=b.y-a.y;
 const control=customControl|| (Math.abs(dx)>=Math.abs(dy)?{x:b.x,y:a.y}:{x:a.x,y:b.y});
 const extent=customControl?Math.hypot(control.x-a.x,control.y-a.y)+Math.hypot(b.x-control.x,b.y-control.y):Math.max(Math.abs(dx),Math.abs(dy));
 const steps=Math.max(1,Math.ceil(12*extent)),groups=[];
 function append(x,y){
  const mx=Math.max(0,Math.min(N*4-1,Math.floor(x*4))),my=Math.max(0,Math.min(N*4-1,Math.floor(y*4))),tx=Math.floor(mx/4),ty=Math.floor(my/4),g=groups.at(-1),sample=[Math.max(-.5,Math.min(3.5,(x-tx)*4-.5)),Math.max(-.5,Math.min(3.5,(y-ty)*4-.5))];
  if(g&&g.x===tx&&g.y===ty)g.samples.push(sample);else groups.push({x:tx,y:ty,samples:[sample]});
 }
 for(let i=0;i<=steps;i++){
  const t=i/steps,u=1-t;
  if(mode==="grid"){
   const p=t<=.5?a:control,q=t<=.5?control:b,v=t<=.5?t*2:(t-.5)*2;append(p.x+(q.x-p.x)*v,p.y+(q.y-p.y)*v);
  }else if(mode==="curve")append(u*u*a.x+2*u*t*control.x+t*t*b.x,u*u*a.y+2*u*t*control.y+t*t*b.y);
  else append(a.x+dx*t,a.y+dy*t);
 }
 return groups.map((g,i)=>({x:g.x,y:g.y,...(s.tiles[id(g.x,g.y)].kind==="road"?{}:{anchor:i===0?g.samples[0]:i===groups.length-1?g.samples.at(-1):g.samples[0].map((v,j)=>(v+g.samples.at(-1)[j])/2)})}));
}
// Conservative 16-bit occupancy from the geometry and width of nearby fine
// road segments. Legacy centered roads preserve existing building rules.
function roadMicroMask(s,k){return nativeLinkMask(s,k%N,Math.floor(k/N))|legacyRoadMicroMask(s,k);}
function legacyRoadMicroMask(s,k){
 const x=k%N,y=Math.floor(k/N),segments=[],seen=new Set(),radius={road:.105,street:.16,avenue:.23,citystreet:.105,highway:.23};let nativeMask=0;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;
  const j=id(nx,ny),t=s.tiles[j];if(t.kind!=="road")continue;
  const a=roadPoint(s,j,N);
  if(validRoadAnchor(t.roadAnchor))segments.push({a,b:a,r:radius[roadClass(t)]});
  for(const l of roadNeighbors(s,j,N)){
   if(!validRoadAnchor(t.roadAnchor)&&!validRoadAnchor(s.tiles[l].roadAnchor))continue;
   const key=Math.min(j,l)+":"+Math.max(j,l);if(seen.has(key))continue;seen.add(key);
   const curve=storedRoadGeometry(s,j,l,N);
   if(curve){
    const width=v=>roadHalfWidth[roadClass(v)]+(['street','citystreet','avenue'].includes(roadClass(v))?.13:.06);
    nativeMask|=curveFootprintMask(curve,x,y,Math.max(width(t),width(s.tiles[l])));
   }else segments.push({a,b:roadPoint(s,l,N),r:Math.max(radius[roadClass(t)],radius[roadClass(s.tiles[l])])});
  }
 }
 if(!segments.length)return nativeMask;
 let mask=nativeMask;
 for(let sy=0;sy<4;sy++)for(let sx=0;sx<4;sx++){
  const px=x+(sx+.5)/4,py=y+(sy+.5)/4;
  if(segments.some(({a,b,r})=>{
   const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy)/len)):0;
   return Math.hypot(px-a.x-t*dx,py-a.y-t*dy)<=r+Math.SQRT2/8;
  }))mask|=1<<(sy*4+sx);
 }
 return mask;
}
// All existing parcel-sized construction uses a world rectangle, while
// the legacy reservation remains during the migration.
function planFreeBuildingFootprint(s,rectangle,otherFootprints=[]){
 return inspectBuildingFootprint(s,rectangle,{legacyRoadBlocked:k=>!!legacyRoadMicroMask(s,k),otherFootprints,ownerParcel:rectangle.parcelId??null});
}
// Native construction entities are independent of parcel kinds and simulation.
// Cost is a provisional per-area price; IDs remain monotonic after demolition.
function planNativeBuilding(s,rectangle){
 const b={...rectangle,angle:rectangle?.angle??0};
 if(!validNativeBuildingGeometry(b)||!Object.hasOwn(catalog,b.kind)||isRoadTool(b.kind)||b.kind==='footpath'||catalog[b.kind].parent)return {error:'Invalid native building',cost:0};
 const p=planFreeBuildingFootprint(s,b);
 if(p.error)return {...p,cost:0};
 if(b.parcelId!=null){const lot=s.nativeParcels.find(v=>v.id===b.parcelId);if(catalog[b.kind].urban!==lot.zone)return {...p,error:'Building does not match parcel zoning',cost:0};}
 if((s.nativeBuildings?.length||0)>=4096)return {...p,error:'Native building capacity reached',cost:0};
 const footArea=b.shape?Math.abs(b.shape.reduce((v,p,i)=>{const q=b.shape[(i+1)%b.shape.length];return v+p.x*q.y-q.x*p.y;},0))/2:b.width*b.depth;
 const cost=Math.max(1,Math.ceil(footArea*100*(b.density?[1,1.8,3.2][b.density-1]:1)));
 if(!Number.isFinite(s.money)||s.money<cost)return {...p,cost,error:'Not enough funds'};
 return {...p,cost,building:{kind:b.kind,x:b.x,y:b.y,width:b.width,depth:b.depth,angle:b.angle,elevation:p.elevation,...(b.shape?{shape:b.shape.map(q=>({x:q.x,y:q.y}))}:{}),...(b.density?{density:b.density}:{}),...(b.parcelId!=null?{parcelId:b.parcelId}:{})}};
}
// Optional frontage alignment: width runs along the tangent and the local
// -Y face points toward the road. Geometry, rather than cells, sets clearance.
function alignNativeBuilding(s,rectangle,{maxDistance=3,setback=.15}={}){
 const b={...rectangle,angle:rectangle?.angle??0};
 if(!validNativeBuildingGeometry(b)||!Number.isFinite(maxDistance)||maxDistance<0||maxDistance>12||!Number.isFinite(setback)||setback<0||setback>3)return null;
 const x=Math.floor(b.x),y=Math.floor(b.y);
 if(x<0||y<0||x>=N||y>=N)return null;
 const graph=roadRuntime(s)?.graph,ids=new Set((s.roadTopology?.nativeLinks||[]).map(e=>e.id));
 if(!graph||!ids.size)return null;
 const hit=graph.nearest({x:b.x,y:b.y,z:(s.tiles[id(x,y)].elevation||0)/3},{maxDistance,maxHeightDifference:1e-6,edgeFilter:id=>ids.has(id)});
 if(!hit)return null;
 const tangent=cubicMotionPoint(graph.edgePoints(hit.edge),hit.t),len=Math.hypot(tangent.dx,tangent.dy);
 if(len<1e-9)return null;
 const ux=tangent.dx/len,uy=tangent.dy/len,nx=-uy,ny=ux;
 const side=(b.x-hit.point.x)*nx+(b.y-hit.point.y)*ny>=0?1:-1;
 const angle=Math.atan2(uy*side,ux*side),distance=NATIVE_ROAD_RESERVE+b.depth/2+setback;
 let result=null;
 // Curves may encroach on a long straight building facade. Move outward
 // only enough to clear the same swept road footprint, never ignore blockers.
 for(let i=0;i<=8;i++){
  const d=distance+i*.1,spec={...b,x:hit.point.x+nx*side*d,y:hit.point.y+ny*side*d,angle};
  const plan=planNativeBuilding(s,spec);
  result={roadId:hit.edge,roadPoint:hit.point,t:hit.t,setback:setback+i*.1,spec,plan};
  if(!plan.error||!plan.blockers?.some(v=>v.type==='native-road'&&v.id===hit.edge)||plan.blockers.some(v=>v.type!=='native-road'||v.id!==hit.edge))break;
 }
 return result;
}
// Read-only adaptive frontage subdivision. Each candidate uses a convex
// trapezoid between two arc-length stations, not a parcel-grid rectangle.
// The first/last margins keep lots away from junctions and road end caps.
function planNativeParcels(s,roadId,{width=1.5,depth=2,side='both',zone='residential',setback=.15,gap=.08,margin=.8}={}){
 const fail=error=>({error,parcels:[],rejected:[]});
 if(![width,depth,setback,gap,margin].every(Number.isFinite)||width<.5||width>6||depth<.5||depth>8||setback<.05||setback>3||gap<.02||gap>1||margin<.5||margin>4||!['left','right','both'].includes(side)||!Object.hasOwn(zones,zone))return fail('Invalid frontage parameters');
 const road=s.roadTopology?.nativeLinks?.find(e=>e.id===roadId);
 if(!road)return fail('Choose a native road');
 const curve=makeMotionCurve(road.points),usable=curve.length-2*margin;
 const count=Math.floor((usable+gap+1e-9)/(width+gap));
 if(count<1)return fail('Road is too short for this frontage');
 const occupied=count*width+(count-1)*gap,start=(curve.length-occupied)/2;
 const parcels=[],rejected=[];
 const offset=(p,d,sign)=>{
  const len=Math.hypot(p.dx,p.dy);return {x:p.x-sign*p.dy/len*d,y:p.y+sign*p.dx/len*d};
 };
 for(const sign of side==='both'?[-1,1]:[side==='left'?-1:1])for(let i=0;i<count;i++){
  const from=start+i*(width+gap),to=from+width,a=sampleMotionCurve(curve,from/curve.length),b=sampleMotionCurve(curve,to/curve.length);
  const key=roadId+':'+sign+':'+i;
  let proposal;
  // Curved frontage chords can cut into the swept curb. Increase only the
  // setback of such lots, leaving other obstacles as explicit rejections.
  for(let j=0;j<=8;j++){
   const d=NATIVE_ROAD_RESERVE+setback+j*.1;
   const polygon=[offset(a,d,sign),offset(b,d,sign),offset(b,d+depth,sign),offset(a,d+depth,sign)];
   const p=inspectLandPolygon(s,polygon,{legacyRoadBlocked:k=>!!legacyRoadMicroMask(s,k),otherPolygons:parcels});
   proposal={id:key,roadId,zone,side:sign<0?'left':'right',from,to,frontage:[polygon[0],polygon[1]],polygon,elevation:p.elevation,setback:setback+j*.1,error:p.error,blockers:p.blockers};
   if(!p.error||!p.blockers.length||p.blockers.some(v=>v.type!=='native-road'||v.id!==roadId))break;
  }
  if(proposal.error)rejected.push(proposal);else parcels.push(proposal);
 }
 return {error:null,parcels,rejected,length:curve.length};
}
// Reserve accepted lots as immutable world-space polygons. Source road ID
// records provenance only: removing/splitting a road never deletes land.
function buildNativeParcels(s,roadId,options={}){
 const p=planNativeParcels(s,roadId,options);
 if(p.error)return p;
 if(!p.parcels.length)return {...p,error:'No clear parcels'};
 const next=s.nextNativeParcelId??1;
 if(!Number.isSafeInteger(next)||next<1||next+p.parcels.length>=Number.MAX_SAFE_INTEGER||(s.nativeParcels?.length||0)+p.parcels.length>4096)return {...p,error:'Native parcel capacity reached'};
 const parcels=p.parcels.map((v,i)=>({id:'np:'+(next+i),sourceRoadId:roadId,zone:v.zone,side:v.side,polygon:v.polygon.map(q=>({...q})),elevation:v.elevation}));
 s.nativeParcels=[...(s.nativeParcels||[]),...parcels];s.nextNativeParcelId=next+parcels.length;
 return {...p,parcels};
}
// Zone a whole block: lots follow the block's own streets, corners and
// curves. Unbuilt lots already inside the block are replaced; lots with
// buildings stay and new lots avoid them.
function insideBlock(p,polygon){let hit=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[j],b=polygon[i];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;}
function planNativeBlockLots(s,blockId,options={}){
 const zone=options.zone??'residential';
 if(!Object.hasOwn(zones,zone))return {error:'Invalid zone',lots:[],rejected:[],replaced:[]};
 const block=extractNativeBlocks(s).find(b=>b.id===blockId);
 if(!block)return {error:'Choose a native block',lots:[],rejected:[],replaced:[]};
 const built=new Set((s.nativeBuildings||[]).map(b=>b.parcelId).filter(Boolean));
 const centroid=p=>p.polygon.reduce((v,q)=>({x:v.x+q.x/p.polygon.length,y:v.y+q.y/p.polygon.length}),{x:0,y:0});
 const replaced=(s.nativeParcels||[]).filter(p=>!built.has(p.id)&&insideBlock(centroid(p),block.polygon)).map(p=>p.id),drop=new Set(replaced);
 const shadow={...s,nativeParcels:(s.nativeParcels||[]).filter(p=>!drop.has(p.id))};
 const inspect=(polygon,accepted)=>inspectLandPolygon(shadow,polygon,{legacyRoadBlocked:k=>!!legacyRoadMicroMask(s,k),otherPolygons:accepted.map((l,i)=>({id:'lot:'+i,polygon:l.polygon}))});
 const p=planBlockLots(block,s.roadTopology?.nativeLinks||[],inspect,options);
 return {...p,block,zone,replaced,lots:p.lots.map(l=>({...l,zone}))};
}
function buildNativeBlockLots(s,blockId,options={}){
 const p=planNativeBlockLots(s,blockId,options);if(p.error)return p;
 const next=s.nextNativeParcelId??1,drop=new Set(p.replaced),kept=(s.nativeParcels||[]).filter(v=>!drop.has(v.id));
 if(!Number.isSafeInteger(next)||kept.length+p.lots.length>4096)return {...p,error:'Native parcel capacity reached'};
 const links=new Map((s.roadTopology?.nativeLinks||[]).map(e=>[e.id,e]));
 const parcels=p.lots.map((v,i)=>{
  const road=links.get(v.roadId),a=road.points[0],b=road.points[3],c=v.polygon.reduce((m,q)=>({x:m.x+q.x/4,y:m.y+q.y/4}),{x:0,y:0});
  const side=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>0?'left':'right';
  return {id:'np:'+(next+i),sourceRoadId:v.roadId,zone:p.zone,side,polygon:v.polygon.map(q=>({x:q.x,y:q.y})),elevation:v.elevation,blockId,...(v.corner?{corner:true}:{})};
 });
 s.nativeParcels=[...kept,...parcels];s.nextNativeParcelId=next+parcels.length;
 return {...p,parcels};
}
function removeNativeParcel(s,id){
 if(!s.nativeParcels?.some(p=>p.id===id)||s.nativeBuildings?.some(b=>b.parcelId===id))return false;
 s.nativeParcels=s.nativeParcels.filter(p=>p.id!==id);return true;
}
function validNativeParcelSave(s){
 if(s.nativeParcels===undefined)return s.nextNativeParcelId===undefined;
 if(!Array.isArray(s.nativeParcels)||s.nativeParcels.length>4096||!Number.isSafeInteger(s.nextNativeParcelId)||s.nextNativeParcelId<1)return false;
 // Validate land first, then native buildings against the validated lots.
 const ids=new Set(),shadow={...s,nativeParcels:[],nativeBuildings:[]};
 for(const b of s.nativeParcels){
  if(!b||typeof b.id!=='string'||!/^np:[1-9][0-9]*$/.test(b.id)||ids.has(b.id)||Number(b.id.slice(3))>=s.nextNativeParcelId||typeof b.sourceRoadId!=='string'||!Object.hasOwn(zones,b.zone)||!['left','right'].includes(b.side)||!Array.isArray(b.polygon)||b.polygon.length!==4)return false;
  const p=inspectLandPolygon(shadow,b.polygon,{legacyRoadBlocked:k=>!!legacyRoadMicroMask(shadow,k)});
  if(p.error||p.elevation!==b.elevation)return false;
  ids.add(b.id);shadow.nativeParcels=[...shadow.nativeParcels,b];
 }
 return true;
}
// Automatic placement is a pure proposal: align the front edge toward
// the street, try the requested dimensions, then optionally scale uniformly.
function planParcelBuilding(s,parcelId,{kind=null,width=null,depth=null,shrink=true,density=null}={}){
 const lot=s.nativeParcels?.find(p=>p.id===parcelId);
 if(!lot)return {error:'Choose a native parcel',cost:0};
 kind=kind??zones[lot.zone].building;
 // Lot-fitted footprint: setbacks follow the lot's street edges.
 if(density!==null&&width===null&&depth===null){
  if(![1,2,3].includes(density))return {error:'Invalid density',cost:0};
  const shape=lotBuildingShape(lot,density);
  if(shape){const p=planNativeBuilding(s,{...shapeSummary(shape),kind,shape,density,parcelId});if(!p.error)return p;}
 }
 const [a,b,c,d]=lot.polygon,front=Math.hypot(b.x-a.x,b.y-a.y),rear=Math.hypot(c.x-d.x,c.y-d.y);
 const left=Math.hypot(d.x-a.x,d.y-a.y),right=Math.hypot(c.x-b.x,c.y-b.y);
 const center=lot.polygon.reduce((v,q)=>({x:v.x+q.x/4,y:v.y+q.y/4}),{x:0,y:0});
 const dx=b.x-a.x,dy=b.y-a.y,backX=(c.x+d.x-a.x-b.x)/2,backY=(c.y+d.y-a.y-b.y)/2;
 const side=dx*backY-dy*backX>=0?1:-1,angle=Math.atan2(side*dy,side*dx);
 width=width??Math.min(front,rear)*.8;depth=depth??Math.min(left,right)*.8;
 if(!Number.isFinite(width)||!Number.isFinite(depth)||width<.1||depth<.1||width>32||depth>32)return {error:'Invalid building dimensions',cost:0};
 let p;
 for(let i=0;i<=(shrink?12:0);i++){
  const scale=1-i*.05;
  p=planNativeBuilding(s,{...center,kind,angle,width:width*scale,depth:depth*scale,parcelId});
  if(!p.error)return p;
  if(!p.blockers?.length||p.blockers.some(v=>v.type!=='parcel-boundary'))break;
 }
 return p;
}
function buildParcelBuilding(s,parcelId,options={}){
 const p=planParcelBuilding(s,parcelId,options);if(p.error)return p;
 return buildNativeBuilding(s,p.building);
}
function buildNativeBuilding(s,rectangle){
 const p=planNativeBuilding(s,rectangle);if(p.error)return p;
 const next=s.nextNativeBuildingId??1;
 if(!Number.isSafeInteger(next)||next<1||next>=Number.MAX_SAFE_INTEGER)return {...p,error:'Native building ID capacity reached'};
 const building={id:'nb:'+next,...p.building};
 s.nativeBuildings=[...(s.nativeBuildings||[]),building];s.nextNativeBuildingId=next+1;
 s.money-=p.cost;capitalSpend(s,'other',p.cost);return {...p,building};
}
function removeNativeBuilding(s,id){
 if(!s.nativeBuildings?.some(b=>b.id===id))return false;
 s.nativeBuildings=s.nativeBuildings.filter(b=>b.id!==id);return true;
}
function validNativeBuildingSave(s){
 if(s.nativeBuildings===undefined)return s.nextNativeBuildingId===undefined;
 if(!Array.isArray(s.nativeBuildings)||s.nativeBuildings.length>4096||!Number.isSafeInteger(s.nextNativeBuildingId)||s.nextNativeBuildingId<1)return false;
 const ids=new Set(),shadow={...s,nativeBuildings:[]};
 for(const b of s.nativeBuildings){
  if(!validNativeBuildingGeometry(b)||!Object.hasOwn(catalog,b.kind)||isRoadTool(b.kind)||b.kind==='footpath'||catalog[b.kind].parent||typeof b.id!=='string'||!/^nb:[1-9][0-9]*$/.test(b.id)||ids.has(b.id)||Number(b.id.slice(3))>=s.nextNativeBuildingId)return false;
  const p=planFreeBuildingFootprint(shadow,b);if(p.error||p.elevation!==b.elevation)return false;
  if(b.parcelId!=null&&catalog[b.kind].urban!==shadow.nativeParcels?.find(v=>v.id===b.parcelId)?.zone)return false;
  ids.add(b.id);shadow.nativeBuildings=[...shadow.nativeBuildings,b];
 }
 return true;
}
function constructionRoadBlocked(s,k){
 return nativeParcelCellOccupied(s,k%N,Math.floor(k/N))||nativeBuildingCellOccupied(s,k%N,Math.floor(k/N))||!!legacyRoadMicroMask(s,k)||nativeRoadObstacles(s,parcelPolygon(k%N,Math.floor(k/N))).length>0;
}
function roadMicroCells(s,k){
 const mask=roadMicroMask(s,k),cells=[];
 for(let i=0;i<16;i++)if(mask&(1<<i))cells.push({subX:i%4,subY:Math.floor(i/4)});
 return cells;
}
// Sample the path on a quarter-tile lattice. Construction occupancy remains
// parcel-based; the resulting graph has explicit diagonal edges.
function roadFootprint(from,to,mode="grid"){
 const cells=[],add=(x,y)=>{const prev=cells[cells.length-1];if(!prev||prev.x!==x||prev.y!==y)cells.push({x,y});};
 const dx=to.x-from.x,dy=to.y-from.y;
 if(mode==="grid"||!dx||!dy){
  let x=from.x,y=from.y;add(x,y);
  const axes=Math.abs(dx)>=Math.abs(dy)?["x","y"]:["y","x"];
  for(const axis of axes){if(axis==="x")while(x!==to.x){x+=Math.sign(to.x-x);add(x,y);}else while(y!==to.y){y+=Math.sign(to.y-y);add(x,y);}}
  return cells;
 }
 // A perfect diagonal must visit only diagonal parcels: Math.round on
 // half-cell ties otherwise inserts an unwanted corner when dy is negative.
 if(mode==="diagonal"&&Math.abs(dx)===Math.abs(dy)){for(let i=0;i<=Math.abs(dx);i++)add(from.x+i*Math.sign(dx),from.y+i*Math.sign(dy));return cells;}
 const steps=4*Math.max(Math.abs(dx),Math.abs(dy)),control={x:to.x,y:from.y};
 for(let i=0;i<=steps;i++){
  const t=i/steps,u=1-t;
  const x=mode==="curve"?u*u*from.x+2*u*t*control.x+t*t*to.x:from.x+dx*t;
  const y=mode==="curve"?u*u*from.y+2*u*t*control.y+t*t*to.y:from.y+dy*t;
  add(Math.round(x),Math.round(y));
 }
 return cells;
}
// Closed construction shapes are single atomic plans. The final edge is
// checked separately so the starting parcel is never billed twice.
function closedRoadCells(from,to,mode){
 if(!validCell(from)||!validCell(to))return [];
 if(mode==='rectangle'){
  const dx=Math.sign(to.x-from.x),dy=Math.sign(to.y-from.y),w=Math.abs(to.x-from.x),h=Math.abs(to.y-from.y);
  if(w<2||h<2)return [];
  const cells=[];
  for(let i=0;i<w;i++)cells.push({x:from.x+i*dx,y:from.y});
  for(let i=0;i<h;i++)cells.push({x:to.x,y:from.y+i*dy});
  for(let i=0;i<w;i++)cells.push({x:to.x-i*dx,y:to.y});
  for(let i=0;i<h;i++)cells.push({x:from.x,y:to.y-i*dy});
  return cells;
 }
 const radius=Math.max(Math.abs(to.x-from.x),Math.abs(to.y-from.y));if(!radius)return [];
 const r=radius===1?1:2,pattern=r===1?[[0,-1],[1,0],[0,1],[-1,0]]:[[-1,-2],[0,-2],[1,-2],[2,-1],[2,0],[2,1],[1,2],[0,2],[-1,2],[-2,1],[-2,0],[-2,-1]];
 const cells=pattern.map(([x,y])=>({x:from.x+x,y:from.y+y}));return cells.every(validCell)?cells:[];
}
function footprint(from,to,kind,mode="grid"){
 if(!validCell(from)||!validCell(to))return [];
 const cells=[];
 if(isRoadTool(kind))return roadFootprint(from,to,roadModes.includes(mode)?mode:"grid");
 else for(let y=Math.min(from.y,to.y);y<=Math.max(from.y,to.y);y++)for(let x=Math.min(from.x,to.x);x<=Math.max(from.x,to.x);x++)cells.push({x,y});
 return cells;
}
const EARTHWORK_COST=4;
function terrainElevation(t){return Math.max(0,Math.min(MAX_ELEVATION,Math.round(Number(t?.elevation)||0)));}
// Edge infrastructure belongs to the parcel on the west/north side, so
// adjacent selections cannot duplicate a wall. Offsets survive map migration.
function retainingEdge(s,k,j){
 const a=s.tiles[k],b=s.tiles[j];if(!a||!b)return null;
 const dx=j%N-k%N,dy=Math.floor(j/N)-Math.floor(k/N);
 if(Math.abs(dx)+Math.abs(dy)!==1)return null;
 const owner=dx+dy>0?k:j,field=dx?"wallEast":"wallSouth";
 const delta=Math.abs(terrainElevation(a)-terrainElevation(b)),shore=(a.terrain==="water")!==(b.terrain==="water");
 if(!shore&&!delta||a.terrain==="water"&&b.terrain==="water")return null;
 return {owner,field,a:k,b:j,height:Math.max(1,delta),shore,built:s.tiles[owner][field]===true};
}
function retainingWalls(s,k){
 if(!s.tiles[k])return [];
 return neighbors(k%N,Math.floor(k/N)).map(j=>retainingEdge(s,k,j)).filter(e=>e?.built);
}
function normalizeWalls(s){
 for(let k=0;k<s.tiles.length;k++)for(const [field,dx,dy] of [["wallEast",1,0],["wallSouth",0,1]]){
  const t=s.tiles[k],x=k%N+dx,y=Math.floor(k/N)+dy;
  if(t[field]!==true||!validCell({x,y})||!retainingEdge(s,k,id(x,y)))delete t[field];
 }
}
function retainingPlan(s,from,to,options){
 const remove=options?.terrainMode==="removeWall",cells=footprint(from,to,"flatten"),edges=[],seen=new Set(),changes=new Set(),skipped=[];let cost=0;
 for(const p of cells){
  const k=id(p.x,p.y);let found=false;
  for(const j of neighbors(p.x,p.y)){
   const e=retainingEdge(s,k,j);if(!e||remove!==e.built)continue;
   const key=e.owner+":"+e.field;if(seen.has(key)){found=true;continue;}
   // Never install a wall across an existing ramp or connected footpath.
   if(!remove&&(roadNeighbors(s,k,N).includes(j)||walkingNeighbors(s,k).includes(j)))continue;
   seen.add(key);found=true;edges.push(e);changes.add(e.owner);
   if(!remove)cost+=10+e.height*6;
  }
  if(!found)skipped.push(p);
 }
 return {cells,edges,changes:[...changes],skipped,cost,wallEdit:true,remove,terrainMode:options.terrainMode,error:!cells.length?"Invalid wall selection":!edges.length?"No eligible edges in selection":cost>s.money?"Not enough funds for retaining walls":null};
}
function flattenPlan(s,from,to){
 const cells=footprint(from,to,"flatten"),changes=[];
 if(!cells.length)return {cells,changes,cost:0,target:null,volume:0,error:"Invalid terrain selection"};
 const first=s.tiles[id(from.x,from.y)],target=terrainElevation(first);
 let cost=0,volume=0,cut=0,fill=0,error=null;
 if(first.terrain==="water")error="Choose a land tile as the reference";
 for(const p of cells){
  const k=id(p.x,p.y),t=s.tiles[k],delta=target-terrainElevation(t);
  if(t.terrain==="water"){error||="Cannot terraform water";continue;}
  if(!delta)continue;
  if(t.kind||urbanRoot(s,k)!==null||hasOverpass(s,k)||constructionRoadBlocked(s,k)||retainingWalls(s,k).length){error||="Remove buildings, roads or retaining walls before changing their elevation";continue;}
  changes.push(k);volume+=Math.abs(delta);if(delta>0)fill+=delta;else cut-=delta;
 }
 cost=volume*EARTHWORK_COST;
 if(!error&&cost>s.money)error="Not enough funds for earthworks";
 return {cells,changes,cost,target,volume,cut,fill,error};
}
// A grade-separated span skips the lower road node. Links use offsets for save portability.
function spanLayers(s,k){
 const x=k%N,y=Math.floor(k/N),layers=[];
 for(const [dx,dy] of [[1,0],[0,1]])for(let before=1;before<MAX_GRADE_SPAN;before++){
  const ax=x-dx*before,ay=y-dy*before;if(!validCell({x:ax,y:ay}))break;
  const a=s.tiles[id(ax,ay)];if(a.kind!=="road")continue;
  for(const pair of a.gradeLinks||[]){
   const d=Math.max(Math.abs(pair[0]),Math.abs(pair[1]));
   if(d<=before||d>MAX_GRADE_SPAN||pair[0]!==dx*d||pair[1]!==dy*d)continue;
   const bx=ax+dx*d,by=ay+dy*d;if(!validCell({x:bx,y:by}))continue;
   const b=s.tiles[id(bx,by)];if(b.kind!=="road"||roadDeck(a)!==roadDeck(b)||!b.gradeLinks?.some(p=>p[0]===-dx*d&&p[1]===-dy*d))continue;
   layers.push({deck:roadDeck(a),a:id(ax,ay),b:id(bx,by),type:roadClass(a),length:d});
  }
 }
 return layers.sort((a,b)=>a.deck-b.deck||a.a-b.a);
}
function hasOverpass(s,k){return spanLayers(s,k).length>0;}
// One immutable source snapshot per operation, so smoothing is independent
// of traversal order. A drag sweeps the chosen radius across its path.
function terrainBrushPlan(s,from,to,options){
 const mode=options?.terrainMode;
 if(!["raise","lower","smooth","excavateWater","reclaimLand"].includes(mode))return flattenPlan(s,from,to);
 const radius=Math.max(0,Math.min(4,Math.floor(Number(options?.radius)||0))),strength=Math.max(1,Math.min(3,Math.floor(Number(options?.strength)||1)));
 const points=Array.isArray(options?.stroke)&&options.stroke.length?options.stroke:[from,to],centers=[];
 if(!validCell(from)||!validCell(to)||points.some(p=>!validCell(p)))return {cells:[],changes:[],cost:0,volume:0,error:"Invalid terrain selection"};
 for(let i=0;i<points.length;i++){
  const a=points[Math.max(0,i-1)],b=points[i],dx=b.x-a.x,dy=b.y-a.y,n=Math.max(1,Math.abs(dx),Math.abs(dy));
  for(let j=0;j<=n;j++)centers.push({x:Math.round(a.x+dx*j/n),y:Math.round(a.y+dy*j/n)});
 }
 const selected=new Set();
 for(const p of centers)for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)if(dx*dx+dy*dy<=radius*radius&&validCell({x:p.x+dx,y:p.y+dy}))selected.add(id(p.x+dx,p.y+dy));
 const cells=[],changes=[],targets={},surfaceTargets={},skipped=[];let cut=0,fill=0,shoreCost=0;
 const hydraulic=mode==="excavateWater"||mode==="reclaimLand";
 for(const k of [...selected].sort((a,b)=>a-b)){
  const x=k%N,y=Math.floor(k/N),t=s.tiles[k],p={x,y},old=terrainElevation(t);
  if(t.kind||urbanRoot(s,k)!==null||hasOverpass(s,k)||constructionRoadBlocked(s,k)||retainingWalls(s,k).length||hydraulic&&t.zone||!hydraulic&&t.terrain==="water"){skipped.push(p);continue;}
  if(hydraulic){
   if(mode==="excavateWater"&&t.terrain==="water"||mode==="reclaimLand"&&t.terrain!=="water")continue;
   cells.push(p);changes.push(k);
   if(mode==="excavateWater"){targets[k]=0;surfaceTargets[k]="water";cut+=old+1;shoreCost+=8;}
   else {targets[k]=strength-1;surfaceTargets[k]="grass";fill+=strength;shoreCost+=12;}
   continue;
  }
  let target=old;
  if(mode==="raise")target=Math.min(MAX_ELEVATION,old+strength);
  else if(mode==="lower")target=Math.max(0,old-strength);
  else{
   let total=old,count=1;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy||!validCell({x:x+dx,y:y+dy}))continue;
    const v=s.tiles[id(x+dx,y+dy)];if(v.terrain==="water")continue;
    total+=terrainElevation(v);count++;
   }
   const average=Math.round(total/count);target=old+Math.max(-strength,Math.min(strength,average-old));
  }
  cells.push(p);if(target===old)continue;
  changes.push(k);targets[k]=target;if(target>old)fill+=target-old;else cut+=old-target;
 }
 const volume=cut+fill,cost=volume*EARTHWORK_COST+shoreCost;
 return {cells,changes,targets,surfaceTargets,skipped,cost,volume,cut,fill,shoreCost,terrainMode:mode,error:!cells.length?"No eligible "+(hydraulic?(mode==="excavateWater"?"land":"water"):"land")+" in brush":cost>s.money?"Not enough funds for earthworks":null};
}
// Keep existing road classes for save compatibility. A connection between
// a highway and a street preserves both existing endpoint types.
function roadBuildDecision(t,kind,endpoint){
 if(t.kind!=="road")return {change:true,type:kind,cost:roadTypes[kind].cost};
 const current=roadClass(t);
 if(isHighway(t)!==(kind==="highway")){
  return endpoint?{change:false,type:current,cost:0}:{error:"Connect at an endpoint or cross at a different height"};
 }
 const upgrade=roadTypes[kind].cost>roadTypes[current].cost||kind==="citystreet"&&current==="road";
 return {change:upgrade,type:upgrade?kind:current,cost:upgrade?Math.max(0,roadTypes[kind].cost-roadTypes[current].cost):0};
}
function addGradeEdge(tiles,a,b,dx,dy){
 function add(k,x,y){const t=tiles[k];t.gradeLinks=[...(t.gradeLinks||[]).filter(p=>p[0]!==x||p[1]!==y),[x,y]];}
 add(a,dx,dy);add(b,-dx,-dy);
}
function elevatedPlan(s,from,to,kind,mode,level,bridge=false){
 const fine=isFinePoint(from)&&isFinePoint(to),cells=fine?fineRoadFootprint(s,from,to,roadModes.includes(mode)?mode:"grid"):footprint(from,to,kind,mode);
 const p={cells,cost:0,changes:[],links:[],anchors:[],micro:[],fine,elevated:true,profile:[],gradeEdges:[],ramps:0,error:null};
 const fail=error=>({...p,error});
 if(!Number.isInteger(level)||level< -3||level>3||cells.length<2)return fail("Drag a longer road to change elevation");
 const first=s.tiles[id(from.x,from.y)],last=s.tiles[id(to.x,to.y)],start=first.kind==="road"?roadDeck(first):terrainElevation(first),target=terrainElevation(last)+(bridge?0:level*3),n=cells.length;
 const tunnel=!bridge&&(level<0||buriedRoad(first));p.tunnel=tunnel;p.bridge=bridge;
 const peak=bridge?Math.max(start,target)+level*3:Math.max(start,target);
 if(bridge&&(level<1||start!==terrainElevation(first)||last.kind==='road'&&roadDeck(last)!==target))return fail('Bridge needs two ground endpoints and a positive height');
 if(bridge&&n-1<(peak-start)+(peak-target)+1)return fail('Extend the bridge to fit both ramps and a level deck');
 if(Math.abs(target-start)>n-1)return fail("Ramp too steep: extend the road");
 if(last.kind==="road"&&roadDeck(last)!==target)return fail("Endpoint height does not match existing road");
 if(first.terrain==="water"&&first.kind!=="road")return fail("Start the bridge on land");
 const seen=new Set();
 for(let i=0;i<n;i++){
  const c=cells[i],k=id(c.x,c.y),v=s.tiles[k],ground=terrainElevation(v),deck=tunnel?Math.max(start-i,Math.min(start,target),target-(n-1-i)):Math.min(start+i,peak,target+n-1-i);
  if(seen.has(k))return fail("Road doubles back");seen.add(k);
  if(!tunnel&&deck<ground)return fail("Terrain blocks this road");
  if(tunnel&&v.terrain==="water")return fail("Underwater tunnels are not supported yet");
  if(!tunnel&&v.terrain==="water"&&deck-ground<2)return fail("Bridge needs clearance above water");
  const occupied=v.kind&&v.kind!=="road"||urbanRoot(s,k)!==null,existing=spanLayers(s,k);
  if(existing.some(layer=>Math.abs(layer.deck-deck)<2))return fail("Another span occupies this height");
  if(occupied&&(!tunnel||ground-deck<2))return fail("Only a sufficiently deep tunnel can cross buildings");
  const skip=occupied||v.kind==="road"&&roadDeck(v)!==deck;
  if(skip){
   if(i===0||i===n-1||Math.abs(deck-ground)<2||v.kind==="road"&&Math.abs(deck-roadDeck(v))<2)return fail("Road decks conflict");
   const a=cells[i-1],b=cells[i+1],dx=c.x-a.x,dy=c.y-a.y;
   if(Math.abs(dx)+Math.abs(dy)!==1||b.x-c.x!==dx||b.y-c.y!==dy)return fail("Cross occupied parcels in a straight line");
   if(v.kind==="road"){
    const lower=roadNeighbors(s,k,N);if(!lower.some(j=>(j%N-c.x)*dx+(Math.floor(j/N)-c.y)*dy===0))return fail("Cross existing roads at a right angle");
   }
  }
  const anchor=c.anchor??(validRoadAnchor(v.roadAnchor)?v.roadAnchor:null);

  const decision=skip?{type:kind,change:false,cost:0}:roadBuildDecision(v,kind,i===0||i===n-1);
  if(decision.error)return fail(decision.error);
  p.profile.push({k,x:c.x,y:c.y,deck,skip,anchor,type:decision.type});
  if(skip){p.cost+=roadTypes[kind].cost*(tunnel?3:2);continue;}
  if(decision.change){p.changes.push(k);p.cost+=decision.cost*(v.kind!=="road"?(deck<ground?3:deck>ground?2:1):1);}
 }
 const nodes=p.profile.filter(v=>!v.skip);
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(Math.abs(dx),Math.abs(dy));
  if(!d||d>MAX_GRADE_SPAN||d>1&&dx&&dy)return fail("Crossing span is too long or not straight");
  if(d>1){
   for(let j=1;j<d;j++){
    const middle=id(a.x+dx*j/d,a.y+dy*j/d);
    if(!p.profile.some(v=>v.k===middle&&v.skip&&v.deck===a.deck)||a.deck!==b.deck||Math.abs(a.deck-terrainElevation(s.tiles[middle]))<2)return fail("Build a flat deck with clearance before crossing");
   }
  }else if(dx&&dy&&[s.tiles[id(a.x,b.y)],s.tiles[id(b.x,a.y)]].some(v=>v.kind&&v.kind!=="road"||v.urbanOwner!==undefined))return fail("Diagonal needs a clear corner");
  if(Math.abs(a.deck-b.deck)>d)return fail("Ramp too steep");
  p.gradeEdges.push({a:a.k,b:b.k,dx,dy});
  if((a.type==='highway')!==(b.type==='highway'))p.ramps++;
 }
 if(p.cost>s.money)return fail("Not enough funds for elevated road");
 return p;
}
// Frontage brush clips the selected area to actual street edges. Diagonal
// road contacts count only in this opt-in mode; ordinary zoning stays intact.
// Match lot boundaries to actual native endpoint coordinates, not a
// neighboring road-shaped parcel. The road footprint itself is unbuildable.
const frontagePortCache=new WeakMap();
function nativeFrontage(s,k,roads){
 if(!s.roadTopology?.nativeLinks?.length)return [];
 const x=k%N,y=Math.floor(k/N),tile=s.tiles[k],result=[];
 if(!tile||tile.terrain==='water')return result;
 let ports=frontagePortCache.get(roads);
 if(!ports){ports=nativeAccessPorts(s);frontagePortCache.set(roads,ports);}
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(!dx&&!dy||!validCell({x:x+dx,y:y+dy}))continue;
  const j=id(x+dx,y+dy);if(!roads.has(j)||s.tiles[j].kind||s.tiles[j].zone||s.tiles[j].urbanOwner!==undefined)continue;
  const p=ports.get(j);if(!p||p.z!==(tile.elevation||0)/3)continue;
  const gap=Math.hypot(Math.max(0,x-p.x,p.x-x-1),Math.max(0,y-p.y,p.y-y-1));
  if(gap<=.72)result.push({j,d:Math.hypot(p.x-x-.5,p.y-y-.5)});
 }
 // A lot enters at the nearest available point, not a diagonal
 // neighbor on the same street that would bypass travel distance.
 result.sort((a,b)=>a.d-b.d||a.j-b.j);
 return result.length?[result[0].j]:[];
}
function frontageRoads(s,k,roads=reachable(s)){
 const x=k%N,y=Math.floor(k/N),p={x:x+.5,y:y+.5},result=[];
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  if(!dx&&!dy||!validCell({x:x+dx,y:y+dy}))continue;
  const j=id(x+dx,y+dy),t=s.tiles[j];
  if(t.kind!=="road"||separatedRoad(t)||isHighway(t)||!roads.has(j))continue;
  if(!dx||!dy){result.push(j);continue;}
  // A real diagonal street edge can face a corner parcel. Mere proximity
  // to an isolated diagonal road node does not create frontage.
  const u=roadPoint(s,j,N);
  if(roadNeighbors(s,j,N).some(l=>{
   const v=s.tiles[l];if(separatedRoad(v)||isHighway(v))return false;
   const q=roadPoint(s,l,N),vx=q.x-u.x,vy=q.y-u.y;
   if(!vx||!vy)return false;
   const d=vx*vx+vy*vy,h=Math.max(0,Math.min(1,((p.x-u.x)*vx+(p.y-u.y)*vy)/d));
   return Math.hypot(p.x-u.x-h*vx,p.y-u.y-h*vy)<=1.05;
  }))result.push(j);
 }
 return [...new Set([...result,...nativeFrontage(s,k,roads)])].sort((a,b)=>a-b);
}
function zoningPlan(s,from,to,kind,options){
 const density=zoneLimit({zoneDensity:options?.density}),frontage=options?.frontage===true,selected=footprint(from,to,kind),cells=[],changes=[],skipped=[];
 let cost=0,error=null;const roads=frontage?reachable(s):null;
 for(const p of selected){
  const k=id(p.x,p.y),t=s.tiles[k];
  if(t.terrain==="water"||t.kind||urbanRoot(s,k)!==null||constructionRoadBlocked(s,k)||frontage&&!frontageRoads(s,k,roads).length){skipped.push(p);continue;}
  cells.push(p);
  if(t.zone===kind&&zoneLimit(t)===density&&!!t.zoneFrontage===frontage)continue;
  changes.push(k);if(t.zone!==kind)cost+=zones[kind].cost;
 }
 if(!cells.length)error="No eligible zoning lots in selection";
 else if(cost>s.money)error="Not enough funds";
 return {cells,changes,skipped,cost,error,zoning:true,density,frontage};
}
// Separate pedestrian graph: surface streets have sidewalks, but highways
// and separated road decks never acquire an implicit pedestrian edge.
const walkingNeighbors=(s,k)=>sharedWalkingNeighbors(s,k,N);
function walkingAccess(s,k){
 if(walkable(s.tiles[k]))return [k];
 const root=urbanRoot(s,k),lots=root===null?[k]:urbanLots(s,root);
 return [...new Set(lots.flatMap(j=>neighbors(j%N,Math.floor(j/N))).filter(j=>walkable(s.tiles[j])))].sort((a,b)=>a-b);
}
function walkingRoute(s,from,to){
 const starts=walkingAccess(s,from),ends=new Set(walkingAccess(s,to)),prev=new Int32Array(s.tiles.length).fill(-2),q=[];
 for(const k of starts){prev[k]=-1;q.push(k);}
 for(let i=0;i<q.length;i++){
  const k=q[i];if(ends.has(k)){const path=[];for(let j=k;j>=0;j=prev[j])path.push(j);return path.reverse();}
  for(const j of walkingNeighbors(s,k))if(prev[j]===-2){prev[j]=k;q.push(j);}
 }return null;
}
function pedestrianPlan(s,from,to,mode){
 const cells=validCell(from)&&validCell(to)?roadFootprint(from,to,roadModes.includes(mode)?mode:"grid"):[],changes=[],links=[];let error=null;
 if(!cells.length)error="Invalid pedestrian path";
 for(const [i,p] of cells.entries()){
  const k=id(p.x,p.y),t=s.tiles[k],endpoint=i===0||i===cells.length-1;
  if(t.kind==="footpath")continue;
  if(t.kind==="road"&&endpoint&&walkable(t))continue;
  if(t.kind||urbanRoot(s,k)!==null||t.terrain==="water"||constructionRoadBlocked(s,k)){error="Path needs clear land or a street endpoint";break;}
  changes.push(k);
 }
 const pathNodes=new Set(changes);
 if(!error)for(let i=1;i<cells.length;i++){
  const a=cells[i-1],b=cells[i],k=id(a.x,a.y),j=id(b.x,b.y),dx=b.x-a.x,dy=b.y-a.y;
  if(Math.abs(terrainElevation(s.tiles[k])-terrainElevation(s.tiles[j]))>1){error="Level terrain before building this path";break;}
  if(!dx||!dy)continue;
  if(![k,j].every(l=>pathNodes.has(l)||s.tiles[l].kind==="footpath")){error="Join a street from an adjacent parcel";break;}
  if([id(a.x,b.y),id(b.x,a.y)].some(l=>{const t=s.tiles[l];return t.terrain==="water"||t.kind&&t.kind!=="footpath"||urbanRoot(s,l)!==null;})){error="Diagonal path needs a clear corner";break;}
  links.push({k,j,key:dx+","+dy,reverse:-dx+","+-dy});
 }
 const cost=changes.length*catalog.footpath.cost;if(!error&&cost>s.money)error="Not enough funds";
 return {cells,changes,links,cost,error,pedestrian:true};
}
// Area removal is planned before committing, with conservative protection
// of parents and grade-separated crossings. Zoning-only removal never razes a building.
function removalPlan(s,from,to,options){
 const filter=["all","buildings","roads","paths","zones"].includes(options?.filter)?options.filter:"all";
 const selected=footprint(from,to,"bulldoze"),ids=new Set(),skipped=[],blocked=[],changes=[];
 for(const p of selected){
  const k=id(p.x,p.y),t=s.tiles[k],root=urbanRoot(s,k),j=root??k,v=s.tiles[j];
  const match=filter==="zones"?!!t.zone&&!t.kind&&root===null:
   filter==="roads"?v.kind==="road":filter==="paths"?v.kind==="footpath":
   filter==="buildings"?!!v.kind&&v.kind!=="road"&&v.kind!=="footpath":
   !!v.kind||!!v.zone;
  if(!match){if(t.kind||t.zone||root!==null)skipped.push(p);continue;}
  ids.add(j);
 }
 // Never implicitly remove unselected expansion modules. If all modules
 // are selected, schedule them before their parent.
 const ordered=[...ids].sort((a,b)=>Number(moduleOwner(s,b)!==null)-Number(moduleOwner(s,a)!==null)||a-b);
 for(const k of ordered){
  const t=s.tiles[k],p={x:k%N,y:Math.floor(k/N)};
  if(k===id(center,center)||filter!=="zones"&&t.kind==="road"&&hasOverpass(s,k)||
     filter!=="zones"&&ownedModules(s,k).some(j=>!ids.has(j))){
   blocked.push(p);continue;
  }
  changes.push(k);
 }
 const cells=[],seen=new Set();
 for(const k of changes)for(const j of (filter==="zones"?[k]:[k,...urbanLots(s,k)]))if(!seen.has(j)){seen.add(j);cells.push({x:j%N,y:Math.floor(j/N)});}
 return {cells,changes,skipped:[...skipped,...blocked],blocked,cost:0,error:!selected.length?"Invalid removal area":null,removal:true,filter};
}
// Conversion follows the existing graph, never lays new road cells or
// changes deck elevations. Snapshot implicit street edges before retyping.
function roadConversionPlan(s,from,to,kind){
 const p={cells:[],changes:[],cost:0,ramps:0,gradeEdges:[],conversion:true,frontageLost:0,error:null};
 const fail=error=>({...p,error});
 if(!validCell(from)||!validCell(to))return fail("Choose existing road endpoints");
 const start=id(from.x,from.y),end=id(to.x,to.y);
 if(s.tiles[start].kind!=="road"||s.tiles[end].kind!=="road")return fail("Choose existing road endpoints");
 const prev=new Map([[start,-1]]),q=[start];
 for(let i=0;i<q.length&&!prev.has(end);i++)for(const j of roadNeighbors(s,q[i],N).sort((a,b)=>a-b))if(!prev.has(j)){prev.set(j,q[i]);q.push(j);}
 if(!prev.has(end))return fail("Road endpoints are not connected");
 const path=[];for(let k=end;k>=0;k=prev.get(k))path.push(k);path.reverse();
 p.cells=path.map(k=>({x:k%N,y:Math.floor(k/N)}));
 p.changes=path.filter(k=>roadClass(s.tiles[k])!==kind);
 const selected=new Set(p.changes),shadow={...s,tiles:s.tiles.slice()},cloned=new Set(),seen=new Set(),affected=new Set();
 function edit(k){if(!cloned.has(k)){shadow.tiles[k]={...s.tiles[k]};cloned.add(k);}return shadow.tiles[k];}
 for(const k of p.changes){
  const t=s.tiles[k];if(k===id(center,center)&&kind==="highway")return fail("Keep the city entrance as a street");
  const current=roadClass(t);
  p.cost+=kind==="highway"?Math.max(0,roadTypes[kind].cost-roadTypes[current].cost):5;
  edit(k).roadType=kind;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=k%N+dx,y=Math.floor(k/N)+dy;if(validCell({x,y}))affected.add(id(x,y));}
  for(const j of roadNeighbors(s,k,N)){
   const key=Math.min(k,j)+":"+Math.max(k,j);if(seen.has(key))continue;seen.add(key);
   const dx=j%N-k%N,dy=Math.floor(j/N)-Math.floor(k/N);
   p.gradeEdges.push({a:k,b:j,dx,dy});
   edit(k);edit(j);addGradeEdge(shadow.tiles,k,j,dx,dy);
   if((selected.has(k)?kind==="highway":isHighway(t))!==(selected.has(j)?kind==="highway":isHighway(s.tiles[j])))p.ramps++;
  }
 }
 for(const k of affected){
  const t=shadow.tiles[k];
  if(t.kind!=="road"&&(t.kind||urbanRoot(shadow,k)!==null||t.terrain==="water")&&roadMicroMask(shadow,k)&~roadMicroMask(s,k))return fail("Wider road would overlap occupied land");
 }
 // Do not silently create a new junction by converting nearby highways
 // to streets. Existing explicit ramp connections are retained.
 for(const k of p.changes){
  const old=new Set(roadNeighbors(s,k,N));
  if(roadNeighbors(shadow,k,N).some(j=>!old.has(j)))return fail("Conversion would join an unrelated road");
 }
 if(p.changes.length){
  const before=reachable(s),after=reachable(shadow),roots=new Set();
  for(const k of affected){const t=s.tiles[k];if(t.kind&&t.kind!=="road"&&t.kind!=="footpath"||t.urbanOwner!==undefined)roots.add(urbanRoot(s,k)??k);}
  for(const k of roots)if(accessRoads(s,k,before).length&&!accessRoads(shadow,k,after).length)p.frontageLost++;
 }
 if(p.cost>s.money)return fail("Not enough funds for conversion");
 return p;
}
function basePlan(s,from,to,kind,mode="grid",level=0,options=null){
 if(kind==="district")return districtPlan(s,from,to,options);
 if(isRoadTool(kind)&&options?.convert===true)return roadConversionPlan(s,from,to,kind);
 const closed=isRoadTool(kind)&&["rectangle","roundabout"].includes(mode);
 const freeCurve=isRoadTool(kind)&&mode==='freecurve';
 if(freeCurve){const c=options?.curveControl;if(level!==0||options?.bridge||!validCell(from)||!validCell(to)||!isFinePoint(from)||!isFinePoint(to)||!c||!Number.isFinite(c.x)||!Number.isFinite(c.y)||c.x<0||c.y<0||c.x>=N||c.y>=N||separatedRoad(s.tiles[id(from.x,from.y)]))return {cells:[],changes:[],cost:0,error:'Free curve needs three ground points'};
  const a=fineEndpoint(s,from),b=fineEndpoint(s,to),dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy,along=(c.x-a.x)*dx+(c.y-a.y)*dy;
  if(len<4||along<0||along>len)return {cells:[],changes:[],cost:0,error:'Choose a longer curve without doubling back'};
 }
 if(closed&&(level!==0||options?.bridge===true))return {cells:[],changes:[],cost:0,error:"Closed road shapes require ground level"};
 if(closed&&orientedProfile(options?.roadProfile))return {cells:[],changes:[],cost:0,error:"Choose a two-way profile for closed shapes"};
 if(closed&&mode==="roundabout"&&kind==="highway")return {cells:[],changes:[],cost:0,error:"Use a street for roundabouts"};
 if(kind==="bulldoze")return removalPlan(s,from,to,options);
 if(kind==="footpath")return pedestrianPlan(s,from,to,mode);
 if(zones[kind]&&options)return zoningPlan(s,from,to,kind,options);
 if(isRoadTool(kind)&&validCell(from)&&validCell(to)&&(options?.bridge===true||level!==0||separatedRoad(s.tiles[id(from.x,from.y)])))return elevatedPlan(s,from,to,kind,mode,level,options?.bridge===true);
 if(kind==="flatten")return ["retainWall","removeWall"].includes(options?.terrainMode)?retainingPlan(s,from,to,options):options?.terrainMode?terrainBrushPlan(s,from,to,options):flattenPlan(s,from,to);
 const fine=!closed&&isRoadTool(kind)&&validCell(from)&&validCell(to)&&isFinePoint(from)&&isFinePoint(to);
 // The continuous graph alignment is the source of the fine free-curve
 // preview; the existing parcel planner reserves its compatibility footprint.
 const alignment=freeCurve?planFreeAlignment({...fineEndpoint(s,from),z:terrainElevation(s.tiles[id(from.x,from.y)])/3},{...fineEndpoint(s,to),z:terrainElevation(s.tiles[id(from.x,from.y)])/3},{...options.curveControl,z:terrainElevation(s.tiles[id(from.x,from.y)])/3},N):null;
 const cells=alignment?alignment.cells.map(c=>s.tiles[id(c.x,c.y)].kind==='road'?{x:c.x,y:c.y}:c):closed?closedRoadCells(from,to,mode):fine?fineRoadFootprint(s,from,to,roadModes.includes(mode)?mode:"grid"):footprint(from,to,kind,mode);
 if(freeCurve&&new Set(cells.map(c=>id(c.x,c.y))).size!==cells.length)return {cells,changes:[],cost:0,error:"Curve doubles back into a parcel"};
 if(!cells.length||(!zones[kind]&&!isRoadTool(kind)))return {cells,cost:0,changes:[],error:closed?'Drag a larger shape within the map':'Invalid construction'};
 const roundabout=closed&&mode==='roundabout';
 if(roundabout){
  const radius=cells.length===4?1:2,deck=terrainElevation(s.tiles[id(from.x,from.y)]);
  for(let y=from.y-radius+1;y<from.y+radius;y++)for(let x=from.x-radius+1;x<from.x+radius;x++){
   const v=s.tiles[id(x,y)];if(v.kind||v.zone||v.urbanOwner!==undefined||v.terrain==='water'||terrainElevation(v)!==deck)return {cells,cost:0,changes:[],closed,error:'Roundabout needs a clear, level island'};
  }
  if(cells.some(c=>{const v=s.tiles[id(c.x,c.y)];return terrainElevation(v)!==deck||v.kind==='road'&&(separatedRoad(v)||isHighway(v)||isOneWay(v)||roadDeck(v)!==deck||validRoadAnchor(v.roadAnchor)&&v.roadAnchor.some(a=>a!==1.5));}))return {cells,cost:0,changes:[],closed,error:'Roundabout requires flat, centered two-way streets'};
 }

 const changes=[],types=new Map(),gradeEdges=[];let cost=0,error=null,ramps=0;
 for(const [i,p] of cells.entries()){const k=id(p.x,p.y),t=s.tiles[k];
  if(isRoadTool(kind)&&t.kind==="road"){
   if(separatedRoad(t)){error="Select the matching road elevation first";break;}

   const decision=roadBuildDecision(t,kind,i===0||i===cells.length-1);
   if(decision.error){error=decision.error;break;}
   types.set(k,decision.type);if(decision.change){changes.push(k);cost+=decision.cost;}continue;
  }
  if(zones[kind]&&t.zone===kind)continue;
  if(t.terrain==="water"||t.kind||urbanRoot(s,k)!==null||(!isRoadTool(kind)?constructionRoadBlocked(s,k):nativeLinkMask(s,p.x,p.y))){error="Area contains water, buildings or a road footprint";break;}
  changes.push(k);cost+=isRoadTool(kind)?roadTypes[kind].cost:zones[kind].cost;if(isRoadTool(kind))types.set(k,kind);
 }
 const links=[];
 if(!error&&isRoadTool(kind))for(let i=1;i<cells.length+(closed?1:0);i++){
  const a=cells[i-1],b=cells[i%cells.length],dx=b.x-a.x,dy=b.y-a.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))!==1){error="Invalid road segment";break;}

  const k=id(a.x,a.y),j=id(b.x,b.y),key=dx+","+dy,reverse=-dx+","+-dy;
  if(types.get(k)==="highway"||types.get(j)==="highway"){
   if(Math.abs(terrainElevation(s.tiles[k])-terrainElevation(s.tiles[j]))>1){error="Level the terrain or build a ramp";break;}
   gradeEdges.push({a:k,b:j,dx,dy});
   if((types.get(k)==="highway")!==(types.get(j)==="highway"))ramps++;
  }
  if(!dx||!dy)continue;
  if(s.tiles[k].roadLinks?.includes(key)&&s.tiles[j].roadLinks?.includes(reverse))continue;
  // A diagonal traverses the shared corner. Leave space on both sides,
  // and reject crossing diagonals until a junction type supports them.
  const sides=[id(a.x,b.y),id(b.x,a.y)];
  if(sides.some(i=>{const t=s.tiles[i];return t.terrain==="water"||t.kind&&t.kind!=="road"||t.urbanOwner!==undefined;})){error="Diagonal needs a clear corner";break;}
  if(Math.abs(terrainElevation(s.tiles[k])-terrainElevation(s.tiles[j]))>1){error="Level the terrain before building this diagonal";break;}
  if(s.tiles[sides[0]].roadLinks?.includes(dx+","+(-dy))&&s.tiles[sides[1]].roadLinks?.includes(-dx+","+dy)){error="Crossing diagonal needs an intersection";break;}
  links.push({k,j,key,reverse});
 }
 const anchors=fine?cells.filter(c=>c.anchor).map(c=>({k:id(c.x,c.y),anchor:c.anchor})):[],micro=[];
 let crossings=[];
 if(!error&&alignment&&cells.every(c=>terrainElevation(s.tiles[id(c.x,c.y)])/3===alignment.pieces[0]?.points[0].z)){
  try{crossings=inspectAlignmentCrossings(s,alignment.pieces,N);if(crossings.some(c=>c.type==='clearance'))error='Crossing needs more vertical clearance';else if(crossings.some(c=>c.type==='junction'))error='Crossing needs an explicit junction · snap to an existing road node';}catch(err){error='Cannot validate crossing: '+err.message;}
 }
 if(!error&&isRoadTool(kind)){
  const affected=new Set();
  for(const p of cells)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const x=p.x+dx,y=p.y+dy;if(validCell({x,y}))affected.add(id(x,y));}
  if(fine||[...affected].some(k=>validRoadAnchor(s.tiles[k].roadAnchor))){
   const shadow={...s,tiles:s.tiles.slice()},cloned=new Set();
   function edit(k){if(!cloned.has(k)){shadow.tiles[k]={...s.tiles[k]};cloned.add(k);}return shadow.tiles[k];}
   for(const k of changes){const t=edit(k);t.kind="road";t.roadType=kind;t.zone=null;}
   for(const {a,b,dx,dy} of gradeEdges){edit(a);edit(b);addGradeEdge(shadow.tiles,a,b,dx,dy);}
   for(const {k,anchor} of anchors)edit(k).roadAnchor=anchor;
   for(const {k,j,key,reverse} of links){const a=edit(k),b=edit(j);a.roadLinks=[...new Set([...(a.roadLinks||[]),key])];b.roadLinks=[...new Set([...(b.roadLinks||[]),reverse])];}
   // Use the same geometry that will be persisted after a successful build.
   // Clone the dictionary before committing to avoid modifying the live save.
   if(alignment){shadow.roadGeometry={...s.roadGeometry};commitRoadGeometry(shadow,alignment.pieces);}
   for(const k of affected){
    const mask=roadMicroMask(shadow,k);if(!mask)continue;const t=shadow.tiles[k];
    if(t.kind!=="road"&&(t.kind||urbanRoot(shadow,k)!==null||t.terrain==="water")){error="Road width overlaps a building or water";break;}
    micro.push({k,mask});
   }
  }
 }
 if(!error&&roundabout){
  const shadow={...s,tiles:s.tiles.slice()},edited=new Set();
  const edit=k=>{if(!edited.has(k)){shadow.tiles[k]={...s.tiles[k]};edited.add(k);}return shadow.tiles[k];};
  for(const c of cells){const k=id(c.x,c.y),t=edit(k);t.kind='road';t.roadType=types.get(k)||kind;t.roundaboutBuilt=true;}
  for(const {k,j,key,reverse} of links){const a=edit(k),b=edit(j);a.roadLinks=[...new Set([...(a.roadLinks||[]),key])];b.roadLinks=[...new Set([...(b.roadLinks||[]),reverse])];}
  const rings=detectRoundabouts(shadow,N),root=rings.get(id(cells[0].x,cells[0].y));
  if(!root||root.size!==cells.length||cells.some(c=>rings.get(id(c.x,c.y))?.id!==root.id))error='Roundabout conflicts with existing roads or approaches';
 }
 if(!error&&cost>s.money)error="Not enough funds";
 return {cells,cost,changes,links,anchors,micro,fine,error,gradeEdges,ramps,closed,roundabout,...(alignment?{geometry:alignment.pieces,crossings}:{})};
}
// A parallel pair is two independently routed corridors, committed as one
// transaction. At this stage only centered, cardinal ground paths are supported.
function parallelRoadPlan(s,from,to,kind,level,options){
 const fail=(error,cells=[],paths=[])=>({error,cells,paths,changes:[],cost:0,parallel:true});
 if(!isRoadTool(kind)||level!==0||options.bridge||options.convert||!validCell(from)||!validCell(to))return fail("Parallel roads require ground endpoints");
 const gap=Number(options.parallelGap),side=options.parallelSide==='left'?-1:1;
 if(!Number.isInteger(gap)||gap<2||gap>8)return fail("Choose spacing of 2–8 parcels");
 const dx=to.x-from.x,dy=to.y-from.y;
 if((!dx&&!dy)||(dx&&dy))return fail("Draw a straight cardinal corridor");
 const a={x:from.x,y:from.y},b={x:to.x,y:to.y},offset={x:-Math.sign(dy)*gap*side,y:Math.sign(dx)*gap*side};
 const c={x:a.x+offset.x,y:a.y+offset.y},d={x:b.x+offset.x,y:b.y+offset.y};
 const first=roadFootprint(a,b,'diagonal'),second=validCell(c)&&validCell(d)?roadFootprint(c,d,'diagonal'):[];
 if(!second.length)return fail("Second road would leave the map",first,[first]);
 const paths=[first,second],cells=paths.flat();
 // Avoid silently misaligning existing fine roads or adopting elevated decks.
 if(cells.some(p=>{const t=s.tiles[id(p.x,p.y)];return t.kind==='road'&&(separatedRoad(t)||validRoadAnchor(t.roadAnchor)&&t.roadAnchor.some(v=>v!==1.5));}))return fail("Parallel pair requires centered ground roads",cells,paths);
 const single={...options,parallel:false};
 const p=plan(s,a,b,kind,'diagonal',0,single);
 const q=options.parallelReverse===false?plan(s,c,d,kind,'diagonal',0,single):plan(s,d,c,kind,'diagonal',0,single);
 if(p.error||q.error)return fail(p.error||q.error,cells,paths);
 const cost=p.cost+q.cost;
 if(cost>s.money)return fail("Not enough funds for both roads",cells,paths);
 const combine=key=>[...(p[key]||[]),...(q[key]||[])];
 return {cells,paths,parallel:true,spacing:gap,cost,error:null,changes:combine('changes'),links:combine('links'),anchors:combine('anchors'),micro:[],fine:false,gradeEdges:combine('gradeEdges'),profileEdits:combine('profileEdits'),ramps:(p.ramps||0)+(q.ramps||0)};
}
function plan(s,from,to,kind,mode="grid",level=0,options=null){
 if(kind==='flatten'&&(s.worldCavities?.length||s.worldCuts?.length))return {error:'Use native terrain tools to protect excavated volumes',cost:0,changes:[]};
 if(s.nativeRoadOnly===true&&isRoadTool(kind))return {error:'Legacy road construction is disabled. Use native roads.',cost:0,changes:[]};
 if(s.nativeRoadOnly&&kind==='flatten')return {error:'Use the native world terrain brush',cost:0,changes:[]};
 const p=planLegacy(s,from,to,kind,mode,level,options);
 if(!p.error&&s.nativeRoadOnly&&(zones[kind]||p.pedestrian)&&p.changes.some(k=>!compatibilityLand(s,k)))return {...p,error:'Construction needs dry, level native terrain'};
 if(p.error||!isRoadTool(kind)||!(s.nativeBuildings?.length||s.nativeParcels?.length))return p;
 // The retired parcel road tools use a conservative one-cell buffer until
 // their complete geometry is ported to the native construction engine.
 const cells=[...(p.cells||[]),...(p.profile||[]),...(p.changes||[]).filter(Number.isInteger).map(k=>({x:k%N,y:Math.floor(k/N)}))];
 for(const {x,y} of cells)if(Number.isInteger(x)&&Number.isInteger(y))for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
  if(nativeBuildingCellOccupied(s,x+dx,y+dy)||nativeParcelCellOccupied(s,x+dx,y+dy))return {...p,error:'Legacy road is too close to native construction'};
 return p;
}
function planLegacy(s,from,to,kind,mode="grid",level=0,options=null){
 if(options?.parallel===true)return parallelRoadPlan(s,from,to,kind,level,options);
 const p=basePlan(s,from,to,kind,mode,level,options),key=options?.roadProfile;
 if(p.error||!isRoadTool(kind)||key==null||key==='default')return p;
 if(!validRoadProfile(kind,key))return {...p,error:"Invalid road profile"};
 const candidates=p.conversion?p.cells.map(v=>id(v.x,v.y)):p.elevated?p.profile.filter(v=>!v.skip&&v.type===kind&&p.changes.includes(v.k)).map(v=>v.k):p.changes;
 let edits=candidates.filter(k=>s.tiles[k].roadProfile!==key).map(k=>({k,key}));
 if(orientedProfile(key)){
  const cells=p.elevated?p.profile.filter(v=>!v.skip).map(v=>({x:v.x,y:v.y})):p.cells;
  if(cells.length<2)return {...p,error:"Drag at least two road parcels to set direction"};
  if(p.elevated)return {...p,error:"Directional elevated profiles are not supported yet"};
  const dir=(a,b)=>[Math.sign(b.x-a.x),Math.sign(b.y-a.y)];
  // Direction applies to existing same-class tiles as well as new ones.
  edits=cells.map((v,i)=>({k:id(v.x,v.y),key,flow:{in:dir(cells[Math.max(0,i-1)],i===0?cells[1]:v),out:dir(i===cells.length-1?cells[i-1]:v,cells[Math.min(cells.length-1,i+1)])}}))
   .filter(v=>p.changes.includes(v.k)||roadClass(s.tiles[v.k])===kind)
   .filter(v=>s.tiles[v.k].roadProfile!==key||JSON.stringify(s.tiles[v.k].roadFlow)!==JSON.stringify(v.flow));
 }else if(p.conversion&&key==='street-twoway'){
  edits=candidates.filter(k=>s.tiles[k].roadProfile!==key).map(k=>({k,key}));
 }
 const cost=p.cost+edits.length*(key==='highway-six'?15:5);
 return {...p,profileEdits:edits,cost,error:cost>s.money?"Not enough funds for road profile":null};
}
function buildWorldOpenCut(s,options){const p=applyWorldOpenCut(s,options);if(!p.error)capitalSpend(s,'earthworks',p.cost);return p;}
function buildWorldCavity(s,options){const p=excavateWorldCavity(s,options);if(!p.error)capitalSpend(s,'earthworks',p.cost);return p;}
const planNativeConnection=planNativeLink;
function removeNativeConnection(s,id){const ok=removeNativeLink(s,id);if(ok)syncCitizens(s);return ok;}
function buildNativeConnection(s,from,to,options=null){
 const p=commitNativeConnection(s,from,to,options);if(p.error)return p;
 s.money-=p.cost;capitalSpend(s,'roads',p.cost);syncCitizens(s);return p;
}
function buildArea(s,from,to,kind,mode="grid",level=0,options=null){if(s.nativeRoadOnly===true&&isRoadTool(kind))return {error:'Legacy road construction is disabled. Use native roads.',cost:0,changes:[]};beginRoadMutation(s);try{return buildAreaLegacy(s,from,to,kind,mode,level,options);}finally{syncCityRoadGraph(s);}}
function buildAreaLegacy(s,from,to,kind,mode="grid",level=0,options=null){
 const p=plan(s,from,to,kind,mode,level,options);if(p.error)return p;
 if(p.wallEdit){for(const e of p.edges){if(p.remove)delete s.tiles[e.owner][e.field];else s.tiles[e.owner][e.field]=true;}s.money-=p.cost;capitalSpend(s,"earthworks",p.cost);return p;}
 if(p.districtEdit){for(const k of p.changes){if(p.target===null)delete s.tiles[k].district;else s.tiles[k].district=p.target;}return p;}
 if(p.conversion){for(const k of p.changes){s.tiles[k].roadType=kind;delete s.tiles[k].roadProfile;delete s.tiles[k].roadFlow;}for(const {k,key,flow} of p.profileEdits||[]){s.tiles[k].roadProfile=key;if(flow)s.tiles[k].roadFlow=flow;else delete s.tiles[k].roadFlow;}for(const {a,b,dx,dy} of p.gradeEdges)addGradeEdge(s.tiles,a,b,dx,dy);s.money-=p.cost;capitalSpend(s,"roads",p.cost);if(p.changes.length||p.profileEdits?.length)syncCitizens(s);return p;}
 if(p.removal){
  const removed=[],failed=[];
  for(const k of p.changes){
   const t=s.tiles[k];
   if(p.filter==="zones"){t.zone=null;delete t.zoneDensity;delete t.zoneFrontage;removed.push(k);continue;}
   const error=place(s,k%N,Math.floor(k/N),"bulldoze",null,true);
   if(error)failed.push({k,error});else removed.push(k);
  }
  if(removed.length&&p.filter!=="zones")syncCitizens(s);
  return {...p,changes:removed,failed};
 }
 if(p.pedestrian){for(const k of p.changes){const t=s.tiles[k];t.kind="footpath";t.zone=null;delete t.zoneDensity;delete t.zoneFrontage;}for(const {k,j,key,reverse} of p.links){const a=s.tiles[k],b=s.tiles[j];a.walkLinks=[...new Set([...(a.walkLinks||[]),key])];b.walkLinks=[...new Set([...(b.walkLinks||[]),reverse])];}s.money-=p.cost;capitalSpend(s,"roads",p.cost);return p;}
 if(p.zoning){for(const k of p.changes){const t=s.tiles[k];t.zone=kind;t.zoneDensity=p.density;if(p.frontage)t.zoneFrontage=true;else delete t.zoneFrontage;}s.money-=p.cost;capitalSpend(s,"zoning",p.cost);return p;}
 if(p.elevated){
  for(const v of p.profile){if(v.skip)continue;const t=s.tiles[v.k];
   if(t.roadType!==v.type){delete t.roadProfile;delete t.roadFlow;}t.roadType=v.type;
   t.kind="road";t.zone=null;delete t.zoneDensity;delete t.zoneFrontage;t.roadDeck=v.deck;if(v.anchor)t.roadAnchor=[...v.anchor];
  }
  for(const {k,key,flow} of p.profileEdits||[]){s.tiles[k].roadProfile=key;if(flow)s.tiles[k].roadFlow=flow;else delete s.tiles[k].roadFlow;}
  for(const {a,b,dx,dy} of p.gradeEdges)addGradeEdge(s.tiles,a,b,dx,dy);
  s.money-=p.cost;capitalSpend(s,"roads",p.cost);syncCitizens(s);return p;
 }
 if(kind==="flatten"){
  for(const k of p.changes){const t=s.tiles[k];t.elevation=p.targets?.[k]??p.target;
   if(p.surfaceTargets?.[k]){
    t.terrain=p.surfaceTargets[k];
    if(t.terrain==="water"){delete t.district;delete t.zoneDensity;delete t.zoneFrontage;t.zone=null;}
    // Geological deposits stay with the parcel, regardless of surface cover.
   }else if(t.terrain==="forest")t.terrain="grass";
  }
  syncLegacyTerrainChanges(s,p.changes);
  s.money-=p.cost;capitalSpend(s,"earthworks",p.cost);return p;
 }
 for(const k of p.changes){const t=s.tiles[k];if(isRoadTool(kind)){t.kind="road";if(t.roadType!==kind){delete t.roadProfile;delete t.roadFlow;}t.roadType=kind;t.zone=null;delete t.zoneDensity;delete t.zoneFrontage;}else{t.zone=kind;delete t.zoneDensity;delete t.zoneFrontage;}}
 for(const {k,key,flow} of p.profileEdits||[]){s.tiles[k].roadProfile=key;if(flow)s.tiles[k].roadFlow=flow;else delete s.tiles[k].roadFlow;}
 for(const {a,b,dx,dy} of p.gradeEdges||[])addGradeEdge(s.tiles,a,b,dx,dy);
 if(p.roundabout)for(const c of p.cells)s.tiles[id(c.x,c.y)].roundaboutBuilt=true;
 for(const {k,anchor} of p.anchors||[])s.tiles[k].roadAnchor=[...anchor];
 for(const {k,j,key,reverse} of p.links||[]){const a=s.tiles[k],b=s.tiles[j];a.roadLinks=[...new Set([...(a.roadLinks||[]),key])];b.roadLinks=[...new Set([...(b.roadLinks||[]),reverse])];}
 if(p.geometry)commitRoadGeometry(s,p.geometry);
 s.money-=p.cost;capitalSpend(s,isRoadTool(kind)?'roads':'zoning',p.cost);if(isRoadTool(kind))syncCitizens(s);return p;
}
// Separate market segments. Demand is a bounded pressure index, not a
// percentage probability or a zoning restriction chosen by the player.
const defaultTaxRates={residential:10,commercial:10,industrial:10};
function taxRates(s){
 const out={};
 for(const [zone,rate] of Object.entries(defaultTaxRates)){
  const n=s.taxRates?.[zone];out[zone]=Number.isFinite(n)?Math.max(0,Math.min(25,Math.round(n))):rate;
 }
 return out;
}
function setTaxRate(s,zone,value){
 if(!Object.hasOwn(defaultTaxRates,zone)||!Number.isFinite(value))return false;
 s.taxRates=taxRates(s);s.taxRates[zone]=Math.max(0,Math.min(25,Math.round(value)));return true;
}
function taxPressure(rate){return Math.max(.25,Math.min(1.25,1+(10-rate)*.05));}
// Estimated operating activity, not private business profit.
function businessTaxReport(s,operations,rates=taxRates(s)){
 const bases={commercial:0,industrial:0},taxes={commercial:0,industrial:0},cells=new Map();
 for(const [k,op] of operations.cells){
  const b=catalog[s.tiles[k].kind];if(!b||!op.connected)continue;
  const zone=b.urban==="commercial"?"commercial":b.urban==="industrial"||b.recipe||b.resource?"industrial":null;
  if(!zone)continue;
  const base=Math.floor((b.jobs||0)*jobWage(s.tiles[k].kind)*Math.max(0,Math.min(1,op.efficiency||0))*.5);
  const tax=Math.floor(base*rates[zone]/100);
  bases[zone]+=base;taxes[zone]+=tax;cells.set(k,{zone,base,tax});
 }
 return {bases,taxes,cells,total:taxes.commercial+taxes.industrial};
}
function demandByTier(s,a=stats(s),roads=reachable(s)){
 const segments={residential:[],commercial:[],industrial:[]};
 for(const zone of Object.keys(segments))for(let i=0;i<3;i++)segments[zone].push({tier:i+1,wanted:0,supply:0,pressure:0});
 const residents=s.citizens||[],groups=householdGroups(residents),labor=laborMarket(s,roads),q=labor.qualifications;
 const qualTech=q.technical,qualPro=q.professional;
 const householdCounts=[0,0,0],desiredBeds=[0,0,0];
 for(const g of groups.values()){
  const tier=householdAffordable(g,"mansion")&&householdClass(g)==="high"?3:householdAffordable(g,"townhouse")&&householdClass(g)!=="low"?2:1;
  householdCounts[tier-1]++;desiredBeds[tier-1]+=g.length;
 }
 let basicJobs=0;
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],b=catalog[t.kind];if(!b?.urban||!active(s,k,roads))continue;
  const row=segments[b.urban][b.quality-1];
  if(b.people){
   // A mansion has one household unit even if its nominal bed count is four.
   row.supply+=Math.min(b.people,housingUnits(t.kind)*2);
  }else if(b.urban==="commercial"){row.supply+=b.jobs||0;}
  else{row.supply+=(b.jobs||0)*2/3;if(b.quality===1)basicJobs+=b.jobs||0;}
 }
 // New arrivals start in affordable housing. Better homes respond to local
 // purchasing power rather than assuming that a park creates wealthy citizens.
 const pop=Math.max(0,s.pop||0),starter=Math.max(0,a.jobs*2+12-pop);
 segments.residential[0].wanted=Math.max(12,desiredBeds[0]+starter);
 segments.residential[1].wanted=desiredBeds[1];
 segments.residential[2].wanted=desiredBeds[2];
 // Commercial capacity is measured in jobs; customer demand and office
 // opportunities are planning proxies until businesses have their own accounts.
 segments.commercial[0].wanted=Math.max(8,desiredBeds[0]*.45);
 segments.commercial[1].wanted=desiredBeds[1]*.7+qualTech*1.25;
 segments.commercial[2].wanted=desiredBeds[2]*.85+qualPro*1.5;
 const workers=Math.floor(pop*.5),basicNeed=Math.max(8,Math.max(0,workers-a.jobs)+a.shops*8+Math.min(12,(s.stone||0)/3));
 segments.industrial[0].wanted=basicNeed;
 segments.industrial[1].wanted=qualTech*2+qualPro*.5;
 segments.industrial[2].wanted=qualPro*2+Math.min(qualTech,qualPro*2);
 // Do not promote factories merely because the land is expensive. Qualified
 // workers are a prerequisite, and existing advanced capacity absorbs demand.
 if(!qualTech&&!qualPro)segments.industrial[1].wanted=0;
 if(!qualPro)segments.industrial[2].wanted=0;
 const totals={},rates=taxRates(s);
 for(const [zone,rows] of Object.entries(segments)){
  for(const row of rows){
   row.wanted=Math.round(row.wanted*10)/10;row.supply=Math.round(row.supply*10)/10;
   row.pressure=Math.max(0,Math.min(100,Math.round(Math.max(0,Math.min(100,(row.wanted-row.supply)*(zone==="industrial"?6:5)))*taxPressure(rates[zone]))));
  }
  totals[zone]=Math.max(...rows.map(r=>r.pressure));
 }
 return {segments,totals,householdCounts};
}
function demand(s,a=stats(s)){return demandByTier(s,a).totals;}
function preferredUrbanKind(s,k,a,report=demandByTier(s,a)){
 const zone=s.tiles[k]?.zone;if(!zones[zone])return null;
 const ceiling=qualityTarget(a.neighborhood.cells.get(k),zone);
 const rows=report.segments[zone].filter(r=>r.tier<=ceiling&&r.pressure>0).sort((a,b)=>b.pressure-a.pressure||a.tier-b.tier);
 for(const row of rows){
  const kind=urbanTier(zone,1,row.tier);
  if(kind&&(row.tier===1||urbanUtilitiesFit(s,k,a,kind)))return kind;
 }
 return null;
}
function zoneStatus(s,k,a=stats(s),roads=reachable(s),report=null){
 const root=urbanRoot(s,k);if(root!==null&&root!==k)return zoneStatus(s,root,a,roads,report);
 const t=s.tiles[k],def=zones[t?.zone];if(!def)return null;
 if(t.abandoned)return {code:"abandoned",label:"Abandoned · awaiting recovery"};
 if(!t.kind&&!compatibilityLand(s,k))return {code:"road",label:"Needs dry, level native terrain"};
 if(!t.kind&&constructionRoadBlocked(s,k))return {code:"road",label:"Road footprint overlaps this lot"};
 const connected=accessRoads(s,k,roads).length>0;
 if(!connected)return {code:"road",label:"Connect to the town road network"};
 const supply=a.utilities.cells.get(k),p=a.utilities.power.coverage.get(k),w=a.utilities.water.coverage.get(k);
 const hasPower=t.kind?supply?.power.ratio===1:p?.distance!=null&&p.remaining>=utilityDemand(def.building,"power");
 const hasWater=t.kind?supply?.water.ratio===1:w?.distance!=null&&w.remaining>=utilityDemand(def.building,"water");
 const serviceLabel=!hasPower&&!hasWater?"Needs power and water":!hasPower?"Needs power":"Needs water";
 if(t.kind)return hasPower&&hasWater?{code:"built",label:"Built · connected"}:{code:"services",label:"Built · "+serviceLabel};
 const existing=def.building==="home"?a.homes/12:def.building==="shop"?a.commercialBuildings:a.factories;
 const market=report||demandByTier(s,a,roads);
 if(market.totals[t.zone]<=0)return {code:"demand",label:"Waiting for demand"};
 if(existing>0&&(!hasPower||!hasWater))return {code:"services",label:serviceLabel+" for more development"};
 if(existing>0&&t.zone!=="residential"&&s.pop<4)return {code:"population",label:"Waiting for residents"};
 const kind=preferredUrbanKind(s,k,a,market);if(!kind)return {code:"demand",label:"No demand for locally supported quality"};
 return {code:"ready",label:hasPower&&hasWater?"Ready · "+catalog[kind].name:"Ready · starter building can develop without utilities"};
}
function growthSummary(s,a=stats(s),roads=reachable(s)){
 const result={residential:{built:0,total:0},commercial:{built:0,total:0},industrial:{built:0,total:0}};
 const blocked={road:0,services:0,demand:0,population:0,ready:0},market=demandByTier(s,a,roads);
 for(let k=0;k<s.tiles.length;k++){const t=s.tiles[k];if(!zones[t.zone])continue;const row=result[t.zone];row.total++;if(t.kind||urbanRoot(s,k)!==null){row.built++;continue;}const status=zoneStatus(s,k,a,roads,market);if(status&&status.code in blocked)blocked[status.code]++;}
 return {zones:result,blocked};
}
const urbanKinds=Object.entries(catalog).filter(([,b])=>b.urban);
const urbanTier=(zone,density,quality)=>urbanKinds.find(([,b])=>b.urban===zone&&b.density===density&&b.quality===quality)?.[0]||null;
function densityCeiling(s,k,roads=reachable(s)){
 return Math.min(...(urbanLots(s,k).length?urbanLots(s,k):[k]).map(j=>effectiveZoneLimit(s,j)),Math.max(0,...accessRoads(s,k,roads).map(j=>roadTypes[s.tiles[j].kind==='road'?roadClass(s.tiles[j]):'citystreet'].density)));
}
function qualityTarget(n,zone="residential"){
 if(zone==="industrial"){
  if(!n)return 1;
  // Industry quality models technological capability, not housing prestige.
  if(n.service>=.999&&(1-(n.traffic||0))>=.8&&n.safety>=.75&&n.landValue>=65)return 3;
  if(n.service>=.999&&(1-(n.traffic||0))>=.6&&n.safety>=.5&&n.landValue>=45)return 2;
  return 1;
 }
 if(!n)return 1;
 if(n.landValue>=80&&n.wellbeing>=70&&n.green>=.4&&n.safety>=.75)return 3;
 if(n.landValue>=60&&n.wellbeing>=55&&n.green>=.25&&n.safety>=.5)return 2;
 return 1;
}
function urbanUtilitiesFit(s,k,a,kind){
 const current=s.tiles[k].kind,existing=a.utilities.cells.get(k);
 for(const type of ["power","water"]){
  const supply=existing?.[type],coverage=a.utilities[type].coverage.get(k);
  if(coverage?.distance==null||(current&&supply?.ratio!==1))return false;
  const delta=Math.max(0,utilityDemand(kind,type)-(current?utilityDemand(current,type):0));
  if(delta>coverage.remaining)return false;
 }
 return true;
}
function urbanUpgrade(s,k,a=stats(s),roads=reachable(s),report=null){
 const t=s.tiles[k],b=catalog[t.kind],n=a.neighborhood.cells.get(k);
 if(!b?.urban||t.zone!==b.urban||!n||!active(s,k,roads)||n.service<1||urbanCondition(t)<75)return null;
 if(urbanLots(s,k).some(j=>districtAt(s,j)?.preserve))return null;
 const population=(s.citizens||[]).filter(c=>c.home===k).length;
 const employees=(s.citizens||[]).filter(c=>c.job===k&&c.route?.length).length;
 const used=b.people?population:employees,capacity=b.people||b.jobs;
 const quality=qualityTarget(n,b.urban),ceiling=densityCeiling(s,k,roads),market=(report||demandByTier(s,a,roads)).segments[b.urban];
 const choices=[];
 // A quality change never requires a density change or evicts occupants.
 if(quality>b.quality&&market[b.quality].pressure>0)choices.push(urbanTier(b.urban,b.density,b.quality+1));
 // A busy modest building can densify without improving its quality.
 if(b.density<ceiling&&used>=Math.ceil(capacity*.75)&&market[b.quality-1].pressure>0&&n.landValue>=30+10*(b.density-1))
  choices.push(urbanTier(b.urban,b.density+1,b.quality));
 for(const next of choices){
  if(!next)continue;const target=catalog[next];
  if((target.people||target.jobs)<used||!urbanUtilitiesFit(s,k,a,next))continue;
  if(b.people){const groups=[...householdGroups((s.citizens||[]).filter(c=>c.home===k)).values()];if(groups.length>housingUnits(next)||groups.some(g=>!householdAffordable(g,next)))continue;}
  return next;
 }
 return null;
}
function redevelopUrban(s,k,kind){
 const t=s.tiles[k],stock=cleanInventory(t.inventory);t.kind=kind;claimUrbanLots(s,k,kind);
 if(s.inventoryVersion===1){
  const caps=inventoryCapacity(t);t.inventory={};
  for(const [key,n] of Object.entries(stock)){
   const kept=Math.min(n,caps[key]||0);
   if(kept)t.inventory[key]=kept;
   if(n>kept)s.stockReserve[key]=(s.stockReserve[key]||0)+n-kept;
  }
  if(!Object.keys(caps).length)delete t.inventory;
 }
}
function develop(s){
 const roads=reachable(s);
 for(const [zone,def] of Object.entries(zones)){
  for(let attempt=0;attempt<2;attempt++){
  if(attempt===1&&(s.inventoryVersion===1?inventoryReport(s,roads).available.components:(s.components||0))<2)break;
  const a=stats(s),market=demandByTier(s,a,roads);
  const candidates=s.tiles.map((t,k)=>({t,k})).filter(({t,k})=>!t.kind&&urbanRoot(s,k)===null&&t.zone===zone&&zoneStatus(s,k,a,roads,market)?.code==="ready");
  if(!candidates.length)break;
  candidates.sort((a1,b1)=>(a.neighborhood.cells.get(b1.k)?.[zone]||0)-(a.neighborhood.cells.get(a1.k)?.[zone]||0)||a1.k-b1.k);
  const {t,k}=candidates[0];
  const kind=preferredUrbanKind(s,k,a,market);if(!kind)break;
  t.kind=kind;claimUrbanLots(s,k,kind);if(s.inventoryVersion===1&&Object.keys(inventoryCapacity(t)).length)t.inventory={};
  if(attempt===1){if(s.inventoryVersion===1){inventoryWithdraw(s,"components",2,roads);mirrorInventory(s);}else s.components-=2;s.constructionComponentsUsed=(s.constructionComponentsUsed||0)+2;}
  }
 }
 // Upgrade at most one occupied site of each urban use per growth cycle.
 for(const zone of ["residential","commercial","industrial"]){
  const a=stats(s),candidates=[],market=demandByTier(s,a,roads);
  for(let k=0;k<s.tiles.length;k++){
   const b=catalog[s.tiles[k].kind];if(b?.urban!==zone)continue;
   const next=urbanUpgrade(s,k,a,roads,market);if(next)candidates.push({k,next,score:a.neighborhood.cells.get(k)?.[zone]||0});
  }
  candidates.sort((u,v)=>v.score-u.score||u.k-v.k);
  if(candidates.length)redevelopUrban(s,candidates[0].k,candidates[0].next);
 }
}



function accessRoads(s,k,roads=reachable(s)){
 const t=s.tiles[k];if(!t)return [];
 if(t.kind==="road")return roads.has(k)?[k]:[];
 const root=urbanRoot(s,k);
 if(root!==null&&root!==k)return accessRoads(s,root,roads);
 const parent=catalog[t.kind]?.parent;
 if(parent){const owner=moduleOwner(s,k);return owner===null?[]:accessRoads(s,owner,roads);}
 const lots=root===k?urbanLots(s,k):[k];
 const adjacent=new Set(lots.flatMap(j=>s.tiles[j].zoneFrontage?frontageRoads(s,j,roads):[...neighbors(j%N,Math.floor(j/N)),...nativeFrontage(s,j,roads)]));
 return [...adjacent].filter(j=>roads.has(j)&&(s.tiles[j].kind==='road'&&!separatedRoad(s.tiles[j])&&!isHighway(s.tiles[j])||lots.some(l=>nativeFrontage(s,l,roads).includes(j)))).sort((a,b)=>a-b);
}
// Derived facade direction. Choose the nearest accessible road point to
// the entire footprint, then choose the closest cardinal facade. This
// never changes the occupied parcels or the road's exact coordinates.
function urbanFront(s,k,roads=reachable(s)){
 const root=urbanRoot(s,k)??k,bounds=urbanBounds(s,root)||{x:root%N,y:Math.floor(root/N),width:1,height:1};
 const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2,ports=nativeAccessPorts(s);
 let best=null;
 for(const j of accessRoads(s,root,roads)){
  const p=ports.get(j)||roadPoint(s,j,N),dx=p.x-cx,dy=p.y-cy;
  const gap=Math.hypot(Math.max(0,Math.abs(dx)-bounds.width/2),Math.max(0,Math.abs(dy)-bounds.height/2)),d=Math.hypot(dx,dy);
  if(best&&(gap>best.gap+1e-9||Math.abs(gap-best.gap)<1e-9&&(d>best.d+1e-9||Math.abs(d-best.d)<1e-9&&j>=best.road)))continue;
  // Compare relative displacement to the two half extents for rectangular lots.
  const side=Math.abs(dx)/bounds.width>Math.abs(dy)/bounds.height?(dx>0?'east':'west'):(dy>=0?'south':'north');
  best={road:j,x:p.x,y:p.y,side,gap,d};
 }
 return best||{road:null,x:cx,y:bounds.y+bounds.height,side:'south',gap:null,d:null};
}
function roadTree(s,starts,roads=reachable(s)){
 const physical=nativePhysicalRoads(s);
 const prev=new Int32Array(N*N).fill(-1),distance=physical.size?new Float64Array(N*N).fill(-1):new Int32Array(N*N).fill(-1),queue=[];
 if(!physical.size){
  for(const k of starts)if(roads.has(k)&&distance[k]<0){distance[k]=0;queue.push(k);}
  for(let i=0;i<queue.length;i++){const k=queue[i];for(const j of roadNeighbors(s,k,N))if(roads.has(j)&&distance[j]<0){prev[j]=k;distance[j]=distance[k]+1;queue.push(j);}}
  return {prev,distance};
 }
 const less=(a,b)=>a.d<b.d||a.d===b.d&&a.k<b.k;
 function push(v){let i=queue.length;queue.push(v);while(i){const p=(i-1)>>1;if(!less(v,queue[p]))break;queue[i]=queue[p];i=p;}queue[i]=v;}
 function pop(){const root=queue[0],v=queue.pop();if(queue.length){let i=0;while(i*2+1<queue.length){let j=i*2+1;if(j+1<queue.length&&less(queue[j+1],queue[j]))j++;if(!less(queue[j],v))break;queue[i]=queue[j];i=j;}queue[i]=v;}return root;}
 for(const k of starts)if(roads.has(k)&&distance[k]<0){distance[k]=0;push({k,d:0});}
 while(queue.length){const {k,d}=pop();if(d!==distance[k])continue;
  const next=new Map(roadNeighbors(s,k,N).map(j=>[j,1]));
  for(const [j,length] of physical.get(k)||[])next.set(j,Math.min(next.get(j)??Infinity,length));
  for(const [j,length] of next){const cost=d+length;if(!roads.has(j)||(distance[j]>=0&&cost>=distance[j]-1e-9))continue;
   distance[j]=cost;prev[j]=k;push({k:j,d:cost});
  }
 }
 return {prev,distance};
}
// Utility corridors follow connected roads. Capacity is reserved at full residential occupancy.
const utilityRanges={power:10,water:8};
function utilityDemand(kind,type){
 const b=catalog[kind],p=operatingProfile(kind);
 return (type==="power"?p.powerUse:p.waterUse)+Math.ceil((b?.people||0)*(type==="power"?.4:.5));
}
function utilityNetwork(s,roads=reachable(s)){
 const accesses=new Map(),trees=new Map(),cells=new Map(),result={cells};
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k];if(!t.kind&&!t.zone)continue;
  const access=accessRoads(s,k,roads);accesses.set(k,access);
  if(t.kind&&t.kind!=="road"&&!closedBuilding(s,k))cells.set(k,{connected:access.length>0,service:0});
 }
 function distance(tree,access){let best=Infinity;for(const k of access){const d=tree.distance[k];if(d>=0)best=Math.min(best,d);}return best;}
 for(const type of ["power","water"]){
  const sources=[];
  for(const [k,access] of accesses){
   const capacity=catalog[s.tiles[k].kind]?.[type]||0;if(!capacity||!access.length)continue;
   const key=access.join(",");if(!trees.has(key))trees.set(key,roadTree(s,access,roads));
   sources.push({k,capacity,left:capacity,tree:trees.get(key)});
  }
  function candidates(k){return sources.map(source=>({source,distance:distance(source.tree,accesses.get(k))})).filter(c=>c.distance<=utilityRanges[type]).sort((a,b)=>a.distance-b.distance||a.source.k-b.source.k);}
  const consumers=[];
  for(const [k,cell] of cells){
   const need=utilityDemand(s.tiles[k].kind,type),choices=candidates(k);
   cell[type]={need,supplied:0,distance:choices[0]?.distance??null,ratio:0,sources:[]};
   if(cell.connected)consumers.push({k,cell,choices});
  }
  consumers.sort((a,b)=>(a.choices[0]?.distance??Infinity)-(b.choices[0]?.distance??Infinity)||a.k-b.k);
  let need=0,supplied=0;
  for(const {cell,choices} of consumers){
   const row=cell[type];need+=row.need;
   for(const {source} of choices){
    const amount=Math.min(source.left,row.need-row.supplied);if(amount<=0)continue;
    source.left-=amount;row.supplied+=amount;row.sources.push(source.k);
   }
   row.ratio=row.need?row.supplied/row.need:1;supplied+=row.supplied;
  }
  const coverage=new Map();
  for(const [k] of accesses){
   const choices=candidates(k);
   coverage.set(k,{distance:choices[0]?.distance??null,remaining:choices.reduce((n,c)=>n+c.source.left,0)});
  }
  result[type]={need,supplied,ratio:need?supplied/need:sources.length?1:0,capacity:sources.reduce((n,r)=>n+r.capacity,0),remaining:sources.reduce((n,r)=>n+r.left,0),coverage,sources:new Map(sources.map(r=>[r.k,{capacity:r.capacity,remaining:r.left}]))};
 }
 for(const cell of cells.values())cell.service=cell.connected?Math.min(cell.power.ratio,cell.water.ratio):0;
 return result;
}
// Garbage is persistent per lot; collection is a deterministic daily capacity allocation.
const WASTE_RANGE=10;
const garbageStock=t=>Number.isFinite(t.garbage)?Math.max(0,Math.floor(t.garbage)):0;
function wasteGeneration(kind,residents=0,connected=true){
 if(catalog[kind]?.people)return Math.ceil(residents*.3);
 if(catalog[kind]?.urban==="commercial")return connected?Math.max(1,Math.ceil(catalog[kind].jobs/12)):0;
 if(catalog[kind]?.urban==="industrial")return connected?Math.max(1,Math.ceil(catalog[kind].jobs/6/catalog[kind].quality)):0;
 if(!connected)return 0;
 return ({toolworks:2,toolline:1,machineworks:2,machineline:1,furnitureworks:2,furnitureline:1,precastworks:2,precastline:1,steelmill:2,blastfurnace:1,refinery:2,distillation:1,sawmill:2,sawline:1,foodplant:2,packline:1,cementplant:2,cementkiln:1,shop:1,mine:1,crusher:1,coalmine:2,coalshaft:1,ironmine:2,ironshaft:1,oilwell:2,oilpump:1,farm:1,forestry:1,factory:2,processor:1,assembly:2,warehouse:1,loadingdock:1})[kind]||0;
}
function wasteNetwork(s,roads=reachable(s)){
 const residents=new Map(),sources=[],trees=new Map(),cells=new Map(),coverage=new Map(),consumers=[];
 for(const c of s.citizens||[])if(Number.isInteger(c.home))residents.set(c.home,(residents.get(c.home)||0)+1);
 for(let k=0;k<s.tiles.length;k++){
  const capacity=catalog[s.tiles[k].kind]?.waste||0;if(!capacity)continue;
  const access=accessRoads(s,k,roads);if(!access.length)continue;
  const key=access.join(",");if(!trees.has(key))trees.set(key,roadTree(s,access,roads));
  sources.push({k,capacity,left:capacity,tree:trees.get(key)});
 }
 let generated=0,backlog=0,need=0,collected=0;
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k];if(!t.kind&&!t.zone)continue;
  const access=accessRoads(s,k,roads);
  const choices=sources.map(source=>{let distance=Infinity;for(const j of access){const d=source.tree.distance[j];if(d>=0)distance=Math.min(distance,d);}return {source,distance};}).filter(c=>c.distance<=WASTE_RANGE).sort((a,b)=>a.distance-b.distance||a.source.k-b.source.k);
  coverage.set(k,{distance:choices[0]?.distance??null,choices});
  if(!t.kind||t.kind==="road")continue;
  const stock=garbageStock(t),daily=closedBuilding(s,k)?0:wasteGeneration(t.kind,residents.get(k)||0,access.length>0);
  const row={stock,generated:daily,need:stock+daily,collected:0,remaining:stock+daily,distance:choices[0]?.distance??null};
  cells.set(k,row);generated+=daily;backlog+=stock;need+=row.need;
  if(row.need)consumers.push({k,row,choices});
 }
 // Prioritize accumulated garbage; break ties by route length and tile identity.
 consumers.sort((a,b)=>b.row.stock-a.row.stock||(a.row.distance??Infinity)-(b.row.distance??Infinity)||a.k-b.k);
 for(const {row,choices} of consumers){
  for(const {source} of choices){const take=Math.min(row.remaining,source.left);source.left-=take;row.collected+=take;row.remaining-=take;if(!row.remaining)break;}
  collected+=row.collected;
 }
 for(const [k,c] of coverage)coverage.set(k,{distance:c.distance,remaining:c.choices.reduce((n,v)=>n+v.source.left,0)});
 return {cells,coverage,sources:new Map(sources.map(r=>[r.k,{capacity:r.capacity,remaining:r.left}])),generated,backlog,need,collected,remaining:need-collected,capacity:sources.reduce((n,r)=>n+r.capacity,0),spare:sources.reduce((n,r)=>n+r.left,0)};
}
function settleWaste(s,report=wasteNetwork(s)){
 for(const [k,row] of report.cells){if(row.remaining)s.tiles[k].garbage=row.remaining;else delete s.tiles[k].garbage;}
 s.lastWaste={generated:report.generated,collected:report.collected,remaining:report.remaining};
 return s.lastWaste;
}
function wasteHousingFactor(t){return 1-.4*Math.min(1,garbageStock(t)/12);}
// Abstract environmental indices, not physical concentrations. Air is current;
 // soil is persistent and updated once per day.
const emissionProfiles={toolworks:[11,1],toolline:[6,1],machineworks:[18,2],machineline:[9,1],furnitureworks:[8,1],furnitureline:[4,0],precastworks:[13,2],precastline:[7,1],steelmill:[30,5],blastfurnace:[19,3],refinery:[26,5],distillation:[16,3],sawmill:[9,1],sawline:[5,1],foodplant:[7,1],packline:[4,0],cementplant:[23,4],cementkiln:[15,2],mine:[10,2],crusher:[7,1],coalmine:[18,3],coalshaft:[9,1],ironmine:[14,3],ironshaft:[7,1],oilwell:[16,4],oilpump:[8,2],farm:[2,0],forestry:[3,0],factory:[24,4],modernworkshop:[15,2],precisionworkshop:[8,1],industrialhall:[42,7],modernplant:[26,4],precisionplant:[14,2],industrialcomplex:[70,10],moderncomplex:[44,6],advancedcomplex:[24,3],processor:[16,3],assembly:[20,3],power:[14,1],turbine:[12,1],recycle:[5,1],incinerator:[18,2],generator:[5,1],sorter:[4,1],loadingdock:[3,0]};
const pollutionClamp=n=>Math.max(0,Math.min(100,Math.round(n)));
function pollutionReport(s,roads=reachable(s)){
 const air=new Float64Array(N*N),deposit=new Float64Array(N*N),relief=new Float64Array(N*N),cleanup=new Float64Array(N*N);
 function spread(k,radius,fn){
  const x=k%N,y=Math.floor(k/N);
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   const d=Math.abs(dx)+Math.abs(dy),nx=x+dx,ny=y+dy;
   if(d<=radius&&nx>=0&&nx<N&&ny>=0&&ny<N)fn(id(nx,ny),d);
  }
 }
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],profile=emissionProfiles[t.kind];
  if(profile&&active(s,k,roads)){
   spread(k,4,(j,d)=>air[j]+=profile[0]*(5-d)/5);
   spread(k,2,(j,d)=>deposit[j]+=Math.max(0,profile[1]-d));
  }
  const garbage=garbageStock(t);
  if(garbage){
   spread(k,2,(j,d)=>air[j]+=Math.min(18,garbage)*(3-d)/3);
   spread(k,1,(j,d)=>deposit[j]+=Math.max(0,Math.min(5,Math.floor(garbage/4))-d));
  }
  if((t.kind==="park"||catalog[t.kind]?.greenery>0)&&active(s,k,roads)){const strength=t.kind==="park"?1:catalog[t.kind].greenery;spread(k,3,(j,d)=>{relief[j]+=Math.round(Math.max(0,12-3*d)*strength);cleanup[j]+=Math.round(Math.max(0,3-d)*strength);});}
  else if(!t.kind&&t.terrain==="forest"){relief[k]+=2;cleanup[k]+=1;}
 }
 const cells=new Map();let housingWeight=0,housingImpact=0,polluted=0,meanAir=0,meanSoil=0,land=0;
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],water=t.terrain==="water",a=pollutionClamp(air[k]-relief[k]),soil=water?0:pollutionClamp(t.soilPollution||0);
  const nextSoil=water?0:pollutionClamp(soil+deposit[k]-1-cleanup[k]);
  const severity=Math.max(a,soil),penalty=.35*Math.max(0,severity-25)/75;
  cells.set(k,{air:a,soil,nextSoil,emissions:pollutionClamp(air[k]),mitigation:relief[k],penalty});
  if(!water){land++;meanAir+=a;meanSoil+=soil;if(severity>=50)polluted++;}
  if(catalog[t.kind]?.people&&active(s,k,roads)){housingWeight+=catalog[t.kind].people;housingImpact+=penalty*catalog[t.kind].people;}
 }
 return {cells,polluted,meanAir:land?Math.round(meanAir/land):0,meanSoil:land?Math.round(meanSoil/land):0,housingPenalty:housingWeight?housingImpact/housingWeight/.35:0};
}
function settlePollution(s,report=pollutionReport(s)){
 for(const [k,row] of report.cells){if(row.nextSoil)s.tiles[k].soilPollution=row.nextSoil;else delete s.tiles[k].soilPollution;}
}
// Service demand units are planning proxies, not discrete incidents or patients.
const emergencyRanges={fire:9,health:8,security:10};
function emergencyDemand(s,k,type,pollution,residents){
 const t=s.tiles[k],b=catalog[t.kind];if(!b||t.kind==="road"||closedBuilding(s,k))return 0;
 const industrial=!!b.recipe||(!!b.resource&&!["crops","timber"].includes(b.resource))||["factory","processor","assembly","incinerator","power","turbine"].includes(t.kind);
 if(type==="fire")return b.urban==="industrial"?2+2*b.density:industrial?4:t.kind==="park"||b.parent==="park"?0:1;
 if(type==="health")return b.people?Math.ceil((residents.get(k)||0)/4)+Math.floor((pollution.cells.get(k)?.air||0)/25)+Math.floor(garbageStock(t)/6):0;
 return b.people?Math.ceil((residents.get(k)||0)/4):b.urban==="commercial"?Math.max(1,Math.ceil(b.jobs/4)):industrial?1:0;
}
function emergencyNetwork(s,pollution=pollutionReport(s),roads=reachable(s)){
 const residents=new Map(),accesses=new Map(),trees=new Map(),cells=new Map(),report={cells};
 for(const c of s.citizens||[])if(Number.isInteger(c.home))residents.set(c.home,(residents.get(c.home)||0)+1);
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k];if(!t.kind&&!t.zone)continue;
  accesses.set(k,accessRoads(s,k,roads));if(t.kind&&t.kind!=="road")cells.set(k,{});
 }
 let totalDemand=0,totalCovered=0;
 for(const type of Object.keys(emergencyRanges)){
  const sources=[];
  for(const [k,access] of accesses){
   const capacity=catalog[s.tiles[k].kind]?.[type]||0;
   if(!capacity||!access.length)continue;
   const key=access.join(",");if(!trees.has(key))trees.set(key,roadTree(s,access,roads));
   sources.push({k,capacity,left:capacity,tree:trees.get(key)});
  }
  function candidates(access){return sources.map(source=>{let distance=Infinity;for(const j of access){const d=source.tree.distance[j];if(d>=0)distance=Math.min(distance,d);}return {source,distance};}).filter(c=>c.distance<=emergencyRanges[type]).sort((a,b)=>a.distance-b.distance||a.source.k-b.source.k);}
  const choicesByCell=new Map(),consumers=[];
  for(const [k,access] of accesses){
   const choices=candidates(access);choicesByCell.set(k,choices);
   if(!cells.has(k))continue;
   const need=emergencyDemand(s,k,type,pollution,residents),row={need,covered:0,distance:choices[0]?.distance??null};
   cells.get(k)[type]=row;if(need)consumers.push({k,row,choices});
  }
  consumers.sort((a,b)=>(a.row.distance??Infinity)-(b.row.distance??Infinity)||a.k-b.k);
  let need=0,covered=0;
  for(const {row,choices} of consumers){
   need+=row.need;
   for(const {source} of choices){const take=Math.min(source.left,row.need-row.covered);source.left-=take;row.covered+=take;if(row.covered===row.need)break;}
   covered+=row.covered;
  }
  const coverage=new Map();
  for(const [k,choices] of choicesByCell)coverage.set(k,{distance:choices[0]?.distance??null,remaining:choices.reduce((n,c)=>n+c.source.left,0)});
  report[type]={need,covered,capacity:sources.reduce((n,r)=>n+r.capacity,0),remaining:sources.reduce((n,r)=>n+r.left,0),coverage,sources:new Map(sources.map(r=>[r.k,{capacity:r.capacity,remaining:r.left}]))};
  totalDemand+=need;totalCovered+=covered;
 }
 report.unmetRatio=totalDemand?(totalDemand-totalCovered)/totalDemand:0;return report;
}
// Derived neighborhood indices; no stored land price or taxation yet.
function neighborhoodReport(s,a,roads=reachable(s)){
 const clamp=v=>Math.max(0,Math.min(1,v)),score=v=>Math.round(100*clamp(v));
 const parks=[],shops=[],loads=new Map(),residents=new Map(),cells=new Map();
 for(let k=0;k<s.tiles.length;k++){
  if((s.tiles[k].kind==="park"||catalog[s.tiles[k].kind]?.amenity)&&active(s,k,roads))parks.push(k);
  if(catalog[s.tiles[k].kind]?.retail&&active(s,k,roads))shops.push(k);
 }
 for(const c of s.citizens||[]){
  if(Number.isInteger(c.home))residents.set(c.home,(residents.get(c.home)||0)+1);
  for(const k of c.route||[])loads.set(k,(loads.get(k)||0)+1);
 }
 function proximity(k,points,radius){let v=0;for(const j of points){const d=Math.abs(k%N-j%N)+Math.abs(Math.floor(k/N)-Math.floor(j/N));v=Math.max(v,1-d/radius);}return clamp(v);}
 function potential(network,k,need){const c=network.coverage.get(k);return c?.distance!=null?clamp(c.remaining/Math.max(1,need)):0;}
 let total=0,weight=0,landTotal=0,landCount=0;
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k];if(t.terrain==="water"||(!t.kind&&!t.zone)||t.kind==="road"||t.kind==="footpath")continue;
  const kind=t.kind||zones[t.zone]?.building,access=accessRoads(s,k,roads),connected=access.length>0;
  const utility=a.utilities.cells.get(k);
  const power=utility?utility.power.ratio:potential(a.utilities.power,k,utilityDemand(kind,"power"));
  const water=utility?utility.water.ratio:potential(a.utilities.water,k,utilityDemand(kind,"water"));
  const service=connected?Math.min(power,water):0;
  const waste=a.wasteReport.cells.get(k),garbage=waste?clamp(waste.stock/12):0;
  const collection=waste?.need?clamp(waste.collected/waste.need):potential(a.wasteReport,k,1);
  const environment=a.pollution.cells.get(k),clean=1-clamp(Math.max(environment?.air||0,environment?.soil||0)/100);
  const safetyRow=a.emergency.cells.get(k);
  const safety=["fire","health","security"].reduce((sum,type)=>{
   const row=safetyRow?.[type];
   return sum+(row?.need?row.covered/row.need:potential(a.emergency[type],k,1));
  },0)/3;
  const green=proximity(k,parks,5),shopping=proximity(k,shops,6);
  const traffic=access.length?clamp(Math.min(...access.map(j=>(loads.get(j)||0)/12))):1;
  const accessScore=connected?1-traffic:0;
  const consumption=s.lastIndustry?.consumption?.products;
  const foodBonus=consumption?.food?.need?(consumption.food.ratio||0)*.04:0;
  const furnitureBonus=consumption?.furniture?.need?(consumption.furniture.ratio||0)*.02:0;
  const wellbeing=score(.34*service+.12*collection+.16*clean+.14*safety+.10*green+.06*shopping+.08*accessScore-.12*garbage+(catalog[kind]?.people&&connected?(foodBonus+furnitureBonus)*shopping:0));
  const landValue=score(.30*service+.22*clean+.16*safety+.14*green+.08*shopping+.10*accessScore-.16*garbage);
  const residential=score(.65*landValue/100+.35*wellbeing/100);
  const commercial=score(.45*service+.20*accessScore+.15*shopping+.10*safety+.10*clean);
  const industrial=score(.55*service+.25*accessScore+.10*safety+.10*collection);
  const row={wellbeing,landValue,residential,commercial,industrial,service,collection,clean,safety,green,shopping,traffic};
  cells.set(k,row);landTotal+=landValue;landCount++;
  if(catalog[t.kind]?.people){const n=residents.get(k)||0;total+=wellbeing*n;weight+=n;}
 }
 return {cells,wellbeing:weight?Math.round(total/weight):0,averageLandValue:landCount?Math.round(landTotal/landCount):0};
}
function pathFromTree(tree,ends){
 let best=-1;for(const k of ends)if(tree.distance[k]>=0&&(best<0||tree.distance[k]<tree.distance[best]||tree.distance[k]===tree.distance[best]&&k<best))best=k;
 if(best<0)return null;
 const route=[];for(let k=best;k>=0;k=tree.prev[k])route.push(k);return route.reverse();
}
function roadRoute(s,from,to){
 const roads=reachable(s),starts=accessRoads(s,from,roads),ends=accessRoads(s,to,roads);
 const rings=detectRoundabouts(s,N);return pathFromTree(rings.size||hasNativeTraffic(s)||s.tiles.some(t=>isHighway(t)||isOneWay(t))?fastestRoadTree(s,starts,roads,null,rings):roadTree(s,starts,roads),ends);
}
// Personal balances are deliberately separate from the municipal budget.
const citizenEconomyRules={startingSavings:15,basicExpenses:5,middleIncome:8,middleSavings:35,highIncome:16,highSavings:120};
const laborRoles=["operational","technical","professional"];
function normalizeQualification(c){
 // Seeded immigrant skills until education and regional migration exist.
 const initial=(Math.floor((c.id||1)/2)%10+10)%10;
 c.qualification=Number.isInteger(c.qualification)?Math.max(0,Math.min(2,c.qualification)):initial===9?2:initial>=6?1:0;
 c.experience=Number.isFinite(c.experience)?Math.max(0,Math.floor(c.experience)):0;
 c.lastJobChangeDay=Number.isFinite(c.lastJobChangeDay)?Math.floor(c.lastJobChangeDay):-3;
 if(!laborRoles.includes(c.jobRole))c.jobRole=null;
 return c;
}
function jobRoles(kind){
 const b=catalog[kind],n=b?.jobs||0;
 let technical=0,professional=0;
 if(b?.urban==="industrial"&&b.quality>1){technical=b.quality===2?.35:.50;professional=b.quality===3?.25:0;}
 else if(b?.urban==="commercial"){
  if(!b.retail){technical=.35;professional=b.quality===3?.50:.30;}
  else if(b.quality>1)technical=.20;
 }else if(b?.recipe&&["tools","machinery"].includes(b.recipe)){technical=.35;professional=.15;}
 else if(b?.health){technical=.25;professional=.25;}
 else if(b?.power||b?.water)technical=.25;
 const p=Math.floor(n*professional),t=Math.floor(n*technical);
 return {operational:n-p-t,technical:t,professional:p};
}
function roleWage(kind,role){
 const base=jobWage(kind);return Math.round(base*(role==="professional"?1.4:role==="technical"?1.2:1));
}
function laborMarket(s,roads=reachable(s)){
 const rows=new Map(),qualifications={operational:0,technical:0,professional:0};
 const totals=Object.fromEntries(laborRoles.map(role=>[role,{positions:0,filled:0,vacant:0}]));
 for(let k=0;k<s.tiles.length;k++){
  const kind=s.tiles[k].kind,b=catalog[kind];if(!b?.jobs||!active(s,k,roads))continue;
  const roles=jobRoles(kind),filled={operational:0,technical:0,professional:0};rows.set(k,{roles,filled});
 }
 for(const c of s.citizens||[]){
  if(!c.worker)continue;
  const q=Number.isInteger(c.qualification)?Math.max(0,Math.min(2,c.qualification)):0;qualifications[laborRoles[q]]++;
  const row=rows.get(c.job),role=c.jobRole;
  if(row&&c.route?.length&&laborRoles.includes(role)&&laborRoles.indexOf(role)<=q&&row.filled[role]<row.roles[role])row.filled[role]++;
 }
 for(const row of rows.values())for(const role of laborRoles){totals[role].positions+=row.roles[role];totals[role].filled+=row.filled[role];}
 for(const role of laborRoles)totals[role].vacant=totals[role].positions-totals[role].filled;
 return {qualifications,totals,rows};
}
function normalizeCitizenEconomy(c){
 const integer=(v,fallback)=>Number.isFinite(v)?Math.max(0,Math.min(1e9,Math.floor(v))):fallback;
 normalizeQualification(c);c.savings=integer(c.savings,citizenEconomyRules.startingSavings);
 c.wage=integer(c.wage,0);c.income=integer(c.income,0);c.incomeTax=integer(c.incomeTax,0);c.expenses=integer(c.expenses,0);
 c.unmetExpenses=integer(c.unmetExpenses,0);
 c.migrationStress=integer(c.migrationStress,0);c.lastMoveDay=Number.isFinite(c.lastMoveDay)?Math.floor(c.lastMoveDay):-3;
 c.averageIncome=Number.isFinite(c.averageIncome)?Math.round(Math.max(0,Math.min(1e9,c.averageIncome))*100)/100:0;
 return c;
}
function citizenClass(c){
 const r=citizenEconomyRules,avg=c.averageIncome||0,savings=c.savings||0;
 return avg>=r.highIncome&&savings>=r.highSavings?"high":avg>=r.middleIncome&&savings>=r.middleSavings?"middle":"low";
}
function jobWage(kind){
 const b=catalog[kind];if(!b?.jobs)return 0;
 if(b.urban==="industrial")return [18,26,38][b.quality-1];
 if(b.urban==="commercial")return b.retail?[16,22,28][b.quality-1]:b.quality===3?46:34;
 if(b.recipe)return ["machinery","tools"].includes(b.recipe)?28:22;
 if(b.resource)return 16;
 if(b.health||b.power||b.water)return 24;
 return 20;
}
function citizenEconomySummary(s){
 const classes={low:0,middle:0,high:0},homes=new Map();
 let savings=0,wages=0,income=0,expenses=0,unmet=0,financialStress=0;
 for(const c of s.citizens||[]){
  const group=citizenClass(c);classes[group]++;
  savings+=c.savings??citizenEconomyRules.startingSavings;wages+=c.wage||0;income+=c.income||0;expenses+=c.expenses||0;unmet+=c.unmetExpenses||0;
  if(c.unmetExpenses>0)financialStress++;
  if(Number.isInteger(c.home)){
   if(!homes.has(c.home))homes.set(c.home,{low:0,middle:0,high:0,residents:0,savings:0,income:0});
   const h=homes.get(c.home);h[group]++;h.residents++;h.savings+=c.savings??citizenEconomyRules.startingSavings;h.income+=c.income||0;
  }
 }
 const population=(s.citizens||[]).length;
 return {classes,homes,population,savings,wages,income,expenses,unmet,financialStress,averageIncome:population?Math.round(income/population*100)/100:0,averageSavings:population?Math.round(savings/population*100)/100:0};
}
// Stable one- or two-person households, with room for larger families later.
function householdGroups(list){
 const groups=new Map();
 for(const c of list){const key=Number.isInteger(c.householdId)?c.householdId:c.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);}
 return groups;
}
function normalizeHouseholds(list){
 const groups=new Map(),pending=[];
 for(const c of [...list].sort((a,b)=>a.id-b.id)){
  const key=c.householdId;
  if(Number.isInteger(key)&&key>0&&(!groups.has(key)||groups.get(key).length<2)){
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);
  }else{delete c.householdId;pending.push(c);}
 }
 // Join a compatible singleton from the same residence, or a new arrival
 // to an existing singleton. Existing two-member households never reshuffle.
 for(const c of pending){
  const match=[...groups].find(([,g])=>g.length===1&&g[0].worker!==c.worker&&(g[0].home===c.home||c.home==null));
  if(match){c.householdId=match[0];match[1].push(c);}
  else{let key=c.id;while(groups.has(key))key++;c.householdId=key;groups.set(key,[c]);}
 }
 return groups;
}
function housingRent(kind){
 const b=catalog[kind];return b?.people?[2,6,12][b.quality-1]:0;
}
function housingUnits(kind){
 const b=catalog[kind];return b?.people?(kind==="mansion"?1:Math.ceil(b.people/2)):0;
}
function householdAffordable(group,kind){
 const b=catalog[kind];if(!b?.people)return false;
 if(b.quality===1)return true; // affordable starter stock must remain accessible
 const rent=housingRent(kind),income=group.reduce((n,c)=>n+(c.averageIncome||0),0),savings=group.reduce((n,c)=>n+(c.savings||0),0);
 return income>=group.length*citizenEconomyRules.basicExpenses+rent&&savings>=rent*3;
}
function householdSummary(s){
 const groups=householdGroups(s.citizens||[]),homes=new Map();
 let rent=0,rentDue=0,burdened=0,unaffordable=0;
 for(const g of groups.values()){
  const home=g[0].home,kind=s.tiles[home]?.kind,paid=g.reduce((n,c)=>n+(c.rentPaid||0),0),due=g.reduce((n,c)=>n+(c.rentDue||0),0);
  rent+=paid;rentDue+=due;if(paid<due)burdened++;
  if(kind&&!householdAffordable(g,kind))unaffordable++;
  if(Number.isInteger(home)){
   if(!homes.has(home))homes.set(home,{households:0,rent:0,due:0,burdened:0});
   const h=homes.get(home);h.households++;h.rent+=paid;h.due+=due;if(paid<due)h.burdened++;
  }
 }
 return {households:groups.size,homes,rent,rentDue,burdened,unaffordable};
}
function settleCitizenEconomy(s,a=stats(s),productivity=1,rates={residential:0}){
 const roads=reachable(s),list=s.citizens||[],groups=normalizeHouseholds(list);
 const before=list.reduce((n,c)=>n+(normalizeCitizenEconomy(c).savings),0);
 const factor=Number.isFinite(productivity)?Math.max(0,Math.min(1,productivity)):1;
 for(const c of list){
  c.wage=wageForCitizen(s,c,a,factor,roads);
  c.incomeTax=Math.floor(c.wage*Math.max(0,Math.min(25,rates.residential||0))/100);
  c.income=c.wage-c.incomeTax;
  if(c.wage>0&&c.jobRole){c.experience++;if(c.qualification===0&&c.experience>=10)c.qualification=1;}
 }
 // Share wages only within the persistent household.
 for(const group of groups.values()){
  const earners=group.filter(c=>c.wage>0).sort((a,b)=>a.id-b.id);
  const dependents=group.filter(c=>!c.worker).sort((a,b)=>a.id-b.id);
  for(let i=0;i<Math.min(earners.length,dependents.length);i++){
   const share=Math.floor(earners[i].income/2);earners[i].income-=share;dependents[i].income+=share;
  }
 }
 for(const group of groups.values()){
  const rent=housingRent(s.tiles[group[0].home]?.kind),base=citizenEconomyRules.basicExpenses;
  const entries=group.map((c,i)=>({c,balance:c.savings+c.income,due:Math.floor(rent/group.length)+(i<rent%group.length?1:0)}));
  // Pool surplus to cover essentials and rent for other members, without
  // inventing income or dipping below zero. Essentials are paid first.
  for(const e of entries)for(const donor of entries){
   if(e===donor)continue;
   const transfer=Math.min(Math.max(0,base+e.due-e.balance),Math.max(0,donor.balance-base-donor.due));
   e.balance+=transfer;donor.balance-=transfer;
  }
  for(const {c,balance,due} of entries){
   const essentials=Math.min(base,balance),paid=Math.min(due,balance-essentials);
   c.rentDue=due;c.rentPaid=paid;c.expenses=essentials+paid;c.unmetExpenses=base+due-c.expenses;c.savings=balance-c.expenses;
   c.averageIncome=Math.round((c.averageIncome*.75+c.income*.25)*100)/100;
   if(Math.abs(c.averageIncome-c.income)<=.05)c.averageIncome=c.income;
  }
 }
 const report=citizenEconomySummary(s);report.incomeTax=list.reduce((n,c)=>n+c.incomeTax,0);
 s.lastCitizenEconomy={day:s.day+1,classes:report.classes,wages:report.wages,income:report.income,incomeTax:report.incomeTax,expenses:report.expenses,unmet:report.unmet,savingsBefore:before,savingsAfter:report.savings,financialStress:report.financialStress,rent:householdSummary(s).rent};
 return report;
}
function migrationLedger(s){
 if(!s.migration||typeof s.migration!=="object")s.migration={arrivals:0,departures:0,moves:0,reasons:{}};
 const m=s.migration;
 for(const key of ["arrivals","departures","moves"])m[key]=Number.isFinite(m[key])?Math.max(0,Math.floor(m[key])):0;
 if(!m.reasons||typeof m.reasons!=="object")m.reasons={};return m;
}
function migrationReport(s,a=stats(s),roads=reachable(s)){
 const occupancy=householdSummary(s),labor=laborMarket(s,roads),groups=householdGroups(s.citizens||[]);
 let availableBeds=0,affordableUnits=0,starterBeds=0,appeal=0;
 const residents=new Map(),singles=new Map();
 for(const g of groups.values()){const k=g[0].home;residents.set(k,(residents.get(k)||0)+g.length);if(g.length===1)singles.set(k,(singles.get(k)||0)+1);}
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],b=catalog[t.kind];if(!b?.people||!active(s,k,roads))continue;
  const n=a.neighborhood.cells.get(k),service=a.utilities.cells.get(k)?.service||0;
  const free=Math.max(0,housingUnits(t.kind)-(occupancy.homes.get(k)?.households||0));
  const beds=Math.max(0,Math.floor(b.people*service*wasteHousingFactor(t)*(1-(a.pollution.cells.get(k)?.penalty||0))*(.5+.5*urbanCondition(t)/100))-(residents.get(k)||0));
  if(service<.75||!n||n.wellbeing<30)continue;
  const room=Math.min(beds,free*2+(singles.get(k)||0));
  if(b.quality===1){affordableUnits+=free;starterBeds+=room;appeal=Math.max(appeal,n.wellbeing);}
  availableBeds+=room;
 }
 const vacancies=Object.values(labor.totals).reduce((n,r)=>n+r.vacant,0);
 const unemployed=(s.citizens||[]).filter(c=>c.worker&&(c.job==null||!c.route?.length));
 const freeRoles=Object.fromEntries(laborRoles.map(r=>[r,labor.totals[r].vacant]));
 for(const c of [...unemployed].sort((a,b)=>(b.qualification||0)-(a.qualification||0))){
  const role=[...laborRoles].reverse().find(r=>laborRoles.indexOf(r)<=(c.qualification||0)&&freeRoles[r]>0);
  if(role)freeRoles[role]--;
 }
 const openJobs=Object.values(freeRoles).reduce((n,v)=>n+v,0),allowance=Math.max(0,12-(s.pop||0));
 const arrivalCapacity=Math.min(starterBeds,Math.floor(Math.min(starterBeds,Math.max(allowance,openJobs*2))*taxPressure(taxRates(s).residential)));
 const reason=!starterBeds?"No served affordable housing":!arrivalCapacity?"Not enough job opportunities":appeal<45?"Limited neighborhood appeal":"Open to new households";
 return {availableBeds,affordableUnits,starterBeds,vacancies,openJobs,appeal,arrivalCapacity,reason};
}
function householdMigrationStress(s,g,a){
 const home=g[0].home,kind=s.tiles[home]?.kind,n=a.neighborhood.cells.get(home),workers=g.filter(c=>c.worker),savings=g.reduce((n,c)=>n+(c.savings||0),0);
 const reasons=[];
 if(!n||n.service<.5)reasons.push("Utilities");
 if(n&&n.wellbeing<30)reasons.push("Low wellbeing");
 if(g.some(c=>c.unmetExpenses>0)&&savings<g.length*5)reasons.push("Cost of living");
 if(s.pop>=12&&workers.length&&workers.every(c=>c.job==null||!c.route?.length)&&savings<g.length*10)reasons.push("Unemployment");
 if(kind&&!householdAffordable(g,kind)&&g.some(c=>(c.rentPaid||0)<(c.rentDue||0)))reasons.push("Unaffordable housing");
 return reasons;
}
function settleMigration(s,a=stats(s)){
 const ledger=migrationLedger(s),groups=householdGroups(s.citizens||[]),departing=new Set(),roads=reachable(s);
 const occupancy=new Map(),report={departures:0,moves:0,reasons:{}};
 for(const g of groups.values()){
  const k=g[0].home;if(!occupancy.has(k))occupancy.set(k,{people:0,units:0});
  const h=occupancy.get(k);h.people+=g.length;h.units++;
  const reasons=householdMigrationStress(s,g,a),stress=reasons.length?Math.max(...g.map(c=>c.migrationStress||0))+1:0;
  for(const c of g)c.migrationStress=stress;
 }
 // Try to improve housing before giving up on the city.
 for(const g of groups.values()){
  if(g.some(c=>s.day-(c.lastMoveDay??-3)<3))continue;
  const old=g[0].home,b=catalog[s.tiles[old]?.kind],n=a.neighborhood.cells.get(old);
  if(!b?.people)continue;
  let best=null,bestScore=-Infinity;
  const currentScore=(n?.wellbeing||0)+b.quality*12,poor=!householdAffordable(g,s.tiles[old].kind)||!n||n.service<.5;
  for(let k=0;k<s.tiles.length;k++){
   const t=s.tiles[k],target=catalog[t.kind],local=a.neighborhood.cells.get(k),used=occupancy.get(k)||{people:0,units:0};
   if(k===old||!target?.people||!active(s,k,roads)||!local||local.service<.99||local.wellbeing<30||used.people+g.length>target.people||used.units>=housingUnits(t.kind)||!householdAffordable(g,t.kind))continue;
   if(!poor&&target.quality<b.quality)continue;
   const score=local.wellbeing+target.quality*12;
   if(!poor&&score<currentScore+10)continue;
   if(score>bestScore){best=k;bestScore=score;}
  }
  if(best!==null){
   const from=occupancy.get(old);from.people-=g.length;from.units--;
   if(!occupancy.has(best))occupancy.set(best,{people:0,units:0});
   const to=occupancy.get(best);to.people+=g.length;to.units++;
   for(const c of g){c.home=best;c.lastMoveDay=s.day;c.migrationStress=0;}
   report.moves++;
  }
 }
 for(const g of groups.values()){
  if((g[0].migrationStress||0)<7)continue;
  const reasons=householdMigrationStress(s,g,a);if(!reasons.length)continue;
  for(const c of g)departing.add(c.id);
  report.departures+=g.length;const reason=reasons[0];report.reasons[reason]=(report.reasons[reason]||0)+g.length;
 }
 if(departing.size){s.citizens=s.citizens.filter(c=>!departing.has(c.id));s.pop=s.citizens.length;}
 ledger.departures+=report.departures;ledger.moves+=report.moves;
 for(const [key,n] of Object.entries(report.reasons))ledger.reasons[key]=(ledger.reasons[key]||0)+n;
 s.lastMigration=report;
 if(report.departures||report.moves)syncCitizens(s);
 return report;
}
function syncCitizens(s,cityStats=null){
 syncCityRoadGraph(s,{rebuild:true});
 if(s.constructionLab===true)return;
 const roads=reachable(s),homes=new Map(),jobs=new Map();
 for(let k=0;k<s.tiles.length;k++){const b=catalog[s.tiles[k].kind];if(!b||(!b.people&&!b.jobs)||!active(s,k,roads))continue;const access=accessRoads(s,k,roads);if(!access.length)continue;if(b.people)homes.set(k,{capacity:b.people,used:0,units:housingUnits(s.tiles[k].kind),occupiedUnits:0,access});if(b.jobs)jobs.set(k,{capacity:b.jobs,used:0,roles:jobRoles(s.tiles[k].kind),filled:{operational:0,technical:0,professional:0},access});}
 const capacity=[...homes.values()].reduce((n,h)=>n+h.capacity,0);
 const target=Math.max(0,Math.min(capacity,Math.floor(s.pop)||0));
 const prior=s.citizens||[],priorIds=new Set(prior.map(c=>c.id)),list=[];
 for(const group of householdGroups(prior).values())if(list.length+group.length<=target)list.push(...group);
 list.sort((a,b)=>a.id-b.id);
 s.nextCitizenId=Math.max(1,s.nextCitizenId||1,...prior.map(c=>c.id+1));
 while(list.length<target){const id=s.nextCitizenId++;list.push({id,home:null,job:null,route:null,worker:id%2===1});}
 for(const c of list)normalizeCitizenEconomy(c);
 const city=cityStats||stats(s),utilities=city.utilities;const preferred=[...homes].sort((a,b)=>(utilities.cells.get(b[0])?.service||0)-(utilities.cells.get(a[0])?.service||0)||(city.neighborhood.cells.get(b[0])?.residential||0)-(city.neighborhood.cells.get(a[0])?.residential||0)||a[0]-b[0]);
 const families=normalizeHouseholds(list),assigned=new Set();
 const fits=(h,g)=>h&&h.capacity-h.used>=g.length&&h.occupiedUnits<h.units;
 const service=k=>utilities.cells.get(k)?.service||0;
 function assign(g,k){const h=homes.get(k);h.used+=g.length;h.occupiedUnits++;for(const c of g){if(c.home!==k){c.home=k;c.job=null;c.route=null;}assigned.add(c.id);}}
 // Preserve existing affordable homes first; family members always move together.
 for(const g of families.values()){
  const k=g[0].home,h=homes.get(k);
  if(g.every(c=>c.home===k)&&fits(h,g)&&service(k)>0&&householdAffordable(g,s.tiles[k].kind))assign(g,k);
 }
 for(const g of families.values()){
  if(assigned.has(g[0].id))continue;
  const candidates=preferred.filter(([,h])=>fits(h,g));
  const affordable=candidates.filter(([k])=>householdAffordable(g,s.tiles[k].kind));
  // Prefer the highest affordable quality among equally served homes.
  affordable.sort((u,v)=>service(v[0])-service(u[0])||catalog[s.tiles[v[0]].kind].quality-catalog[s.tiles[u[0]].kind].quality||(city.neighborhood.cells.get(v[0])?.residential||0)-(city.neighborhood.cells.get(u[0])?.residential||0)||u[0]-v[0]);
  const best=affordable[0]||candidates[0];
  if(best)assign(g,best[0]);
 }
 // Household units (especially mansions) can be exhausted before bed capacity.
 // No split placement; households without a free unit leave the city.
 for(let i=list.length-1;i>=0;i--)if(!assigned.has(list[i].id))list.splice(i,1);
 const trees=new Map(),paths=new Map(),rings=detectRoundabouts(s,N),hasOneWay=s.tiles.some(isOneWay),hasHighways=rings.size>0||hasOneWay||hasNativeTraffic(s)||s.tiles.some(isHighway),returnTrees=new Map();
 function commute(home,job){const key=home+":"+job;if(paths.has(key))return paths.get(key);if(!trees.has(home))trees.set(home,hasHighways?fastestRoadTree(s,homes.get(home).access,roads,null,rings):roadTree(s,homes.get(home).access,roads));let path=pathFromTree(trees.get(home),jobs.get(job).access);if(path&&hasOneWay){const end=path.at(-1);if(!returnTrees.has(end))returnTrees.set(end,fastestRoadTree(s,[end],roads,null,rings));if(returnTrees.get(end).distance[path[0]]<0)path=null;}paths.set(key,path);return path;}
 const eligible=(c,j,role)=>laborRoles.indexOf(role)<=c.qualification&&j.filled[role]<j.roles[role];
 const score=(k,role,route)=>roleWage(s.tiles[k].kind,role)*(utilities.cells.get(k)?.service||0)-Math.max(0,route.length-1)*1.5;
 function hire(c,k,role,route){const j=jobs.get(k);if(c.job!==k||c.jobRole!==role)c.lastJobChangeDay=s.day;c.job=k;c.jobRole=role;c.route=route;j.used++;j.filled[role]++;}
 // Keep valid assignments. Legacy workers get the best eligible role at their old site.
 for(const c of list){
  c.route=null;const job=jobs.get(c.job);
  if(!c.worker||!job||job.used>=job.capacity){c.job=null;c.jobRole=null;continue;}
  const route=commute(c.home,c.job);
  const role=laborRoles.includes(c.jobRole)&&eligible(c,job,c.jobRole)?c.jobRole:[...laborRoles].reverse().find(r=>eligible(c,job,r));
  if(!route||!role){c.job=null;c.jobRole=null;continue;}
  hire(c,c.job,role,route);
 }
 function bestOffer(c){
  let best=null;
  for(const [k,j] of jobs){
   if(j.used>=j.capacity)continue;
   const route=commute(c.home,k);if(!route)continue;
   for(const role of laborRoles){
    if(!eligible(c,j,role))continue;
    const value=score(k,role,route);
    if(!best||value>best.value||value===best.value&&route.length<best.route.length)best={k,role,route,value};
   }
  }
  return best;
 }
 // Prioritize qualified workers for scarce technical/professional positions.
 for(const c of [...list].sort((a,b)=>b.qualification-a.qualification||a.id-b.id)){
  if(!c.worker||c.job!==null)continue;
  const best=bestOffer(c);if(best)hire(c,best.k,best.role,best.route);
 }
 // A worker may change jobs only after three days, and for a meaningful
 // improvement in wage net of commute. This avoids rapid job oscillation.
 for(const c of list){
  if(!c.worker||c.job===null||s.day-c.lastJobChangeDay<3)continue;
  const best=bestOffer(c);
  if(!best||best.value<score(c.job,c.jobRole,c.route)+4)continue;
  const old=jobs.get(c.job);old.used--;old.filled[c.jobRole]--;hire(c,best.k,best.role,best.route);
 }
 const shops=[...jobs.keys()].filter(k=>catalog[s.tiles[k].kind]?.retail);
 for(const group of householdGroups(list).values()){
  const home=group[0].home,tier=["low","middle","high"].indexOf(householdClass(group))+1;
  let best=null,bestRoute=null,bestScore=Infinity;
  for(const k of shops){
   const route=commute(home,k);if(!route)continue;
   const quality=catalog[s.tiles[k].kind].quality||1;
   const score=route.length+Math.abs(tier-quality)*2+(1-(utilities.cells.get(k)?.service||0))*5;
   if(score<bestScore){best=k;bestRoute=route;bestScore=score;}
  }
  for(const c of group)Object.assign(c,{shop:best,shoppingRoute:bestRoute});
 }
 const ledger=migrationLedger(s),finalIds=new Set(list.map(c=>c.id));
 const lost=prior.filter(c=>!finalIds.has(c.id)).length,arrived=list.filter(c=>!priorIds.has(c.id)).length;
 ledger.arrivals+=arrived;ledger.departures+=lost;
 if(lost)ledger.reasons["Housing displacement"]=(ledger.reasons["Housing displacement"]||0)+lost;
 s.citizens=list;s.pop=list.length;return citizenSummary(s);
}
function citizenSummary(s){
 const list=s.citizens||[],workers=list.filter(c=>c.worker).length,employed=list.filter(c=>c.job!==null&&c.route?.length).length;
 const steps=list.reduce((n,c)=>n+(c.route?Math.max(0,c.route.length-1):0),0);
 return {residents:list.length,workers,employed,unemployed:workers-employed,averageCommute:employed?Math.round(steps/employed*10)/10:0};
}

function siteExtraction(s,k){
 const b=catalog[s.tiles[k]?.kind];if(!b?.resource)return 0;
 const root=b.parent?moduleOwner(s,k):k;if(root===null)return 0;
 return extractionRate(s.tiles[b.localRichness?k:root],b.resource,b.extraction);
}
function operationReport(s,a=stats(s),trafficEfficiency=1,roads=reachable(s)){
 const counts=new Map();
 for(const c of s.citizens||[])if(Number.isInteger(c.job)&&c.route?.length)counts.set(c.job,(counts.get(c.job)||0)+1);
 const cells=new Map(),totals={extraction:0,processing:0,retail:0,retailSites:{},dispatch:0,raw:{coal:0,iron:0,oil:0,crops:0,timber:0},recipes:{},industrialActivity:0};
 for(let k=0;k<s.tiles.length;k++){
  const kind=s.tiles[k].kind,b=catalog[kind];if(!b||kind==="road")continue;
  const connected=active(s,k,roads),profile=operatingProfile(kind),workers=counts.get(k)||0;
  const staffing=b.jobs?Math.min(1,workers/b.jobs):1;
  const service=a.utilities.cells.get(k)?.service||0;
  const condition=urbanCondition(s.tiles[moduleOwner(s,k)??k]);
  const efficiency=connected?staffing*trafficEfficiency*service*(.5+.5*condition/100):0;
  const row={connected,workers,staffing,efficiency,service,upkeep:connected?profile.upkeep:Math.ceil(profile.upkeep/2),powerUse:connected?profile.powerUse:0,waterUse:connected?profile.waterUse:0};
  cells.set(k,row);
  if(b.resource||b.recipe)totals.industrialActivity+=(b.jobs||0)*efficiency;
  if(b.resource){const output=siteExtraction(s,k)*efficiency;if(b.resource==="stone")totals.extraction+=output;else totals.raw[b.resource]+=output;}
  if(b.retail){totals.retail+=b.retail*efficiency;totals.retailSites[k]=Math.floor(b.retail*efficiency);}
  if(b.recipe){const capacity=(b.processing||0)*efficiency;totals.recipes[b.recipe]=(totals.recipes[b.recipe]||0)+capacity;if(b.recipe==='materials')totals.processing+=capacity;}totals.dispatch+=(b.dispatch||0)*efficiency;
 }
 return {cells,totals};
}
function inspectTile(s,x,y,a=stats(s),roads=reachable(s),operations=null,diagnostics=null){
 if(!validCell({x,y}))return null;
 const k=id(x,y),root=urbanRoot(s,k);if(root!==null&&root!==k)return inspectTile(s,root%N,Math.floor(root/N),a,roads,operations,diagnostics);
 const t=s.tiles[k],b=catalog[t.kind],z=zones[t.zone];
 const near=neighbors(x,y);
 const connected=t.kind==="road"?roads.has(k):t.kind?active(s,k,roads):accessRoads(s,k,roads).length>0;
 const title=t.kind==="road"&&roadClass(t)!=="road"?roadTypes[roadClass(t)].name:b?.name||(z?z.name+" lot":({grass:"Grassland",sand:"Beach",forest:"Forest",water:"Water"}[t.terrain]||"Terrain"));
 const rows=[["Location",x+", "+y],["Terrain",t.terrain],["Elevation",String(t.elevation||0)]];
 const walls=retainingWalls(s,k);if(walls.length)rows.push(["Retaining walls",walls.length+" edge(s) · "+walls.filter(e=>e.shore).length+" waterfront"]);
 const district=districtAt(s,k);if(district)rows.push(["District",district.name],["District density limit",["","Low","Medium","High"][district.density]],["Redevelopment policy",district.preserve?"Preserve existing buildings":"Allowed"]);
 const layers=spanLayers(s,k);if(layers.length)rows.push(["Independent road layers",layers.map(v=>(v.deck>terrainElevation(t)?"+":"")+(v.deck-terrainElevation(t))+" · "+roadTypes[v.type].name).join(" / ")]);
 if(t.kind==="park"||b?.parent==="park")rows.push(["Park access",active(s,k,roads)?"Open · connected":"Needs a street or pedestrian connection"],["Amenity",t.kind==="park"?"Park entrance":b.name]);
 if(t.kind==="footpath")rows.push(["Network","Pedestrians only"],["Walking connections",String(walkingNeighbors(s,k).length)]);
 if(t.kind==="road"){const road=roadTypes[roadClass(t)];rows.push(["Road deck",String(roadDeck(t))],["Structure",buriedRoad(t)?"Tunnel / underground ramp":raisedRoad(t)?"Elevated / ramp":"Ground"],["Road class",road.name],["Lanes",roadProfile(t).lanesForward+" + "+roadProfile(t).lanesBackward],["Median",roadProfile(t).median],["Connected segments",String(roadNeighbors(s,k,N).length)],["Construction anchor",validRoadAnchor(t.roadAnchor)?((t.roadAnchor[0]+.5)/4).toFixed(3)+", "+((t.roadAnchor[1]+.5)/4).toFixed(3)+" parcel":"Parcel center"],["Road microcells",roadMicroCells(s,k).length+" / 16"],["Segment travel time",road.minutes+" city min"],["Maximum adjacent density",["No frontage","Low","Medium","High"][road.density]]);
 const connections=roadNeighbors(s,k,N).filter(j=>roadTransition(t,s.tiles[j])!=="through");
 if(connections.length)rows.push(["Highway access",connections.length+" automatic entry / exit connection"+(connections.length===1?"":"s")]);}
 if(t.terrain!=="water")for(const [key,r] of Object.entries(resources))rows.push([r.name+" richness",richness(t,key)+"%"]);
 const neighborhood=a.neighborhood.cells.get(k);if(neighborhood){
  rows.push(["Land value",neighborhood.landValue+" / 100"],["Local wellbeing",neighborhood.wellbeing+" / 100"]);
  if(t.zone)rows.push(["Zone attractiveness",neighborhood[t.zone]+" / 100"]);
  rows.push(["Nearby parks",Math.round(neighborhood.green*100)+"%"],["Emergency coverage",Math.round(neighborhood.safety*100)+"%"],["Commute route pressure",Math.round(neighborhood.traffic*100)+"%"]);
 }
 const environment=a.pollution.cells.get(k);if(environment){rows.push(["Air pollution",environment.air+" / 100"]);if(t.terrain!=="water")rows.push(["Soil pollution",environment.soil+" / 100"]);if(b?.people)rows.push(["Environmental housing penalty",Math.round(environment.penalty*100)+"%"]);}
 if(z)rows.push(["Zone",z.name],["Zoned density limit",["","Low","Medium","High"][zoneLimit(t)]],["Zoning layout",t.zoneFrontage?"Street frontage":"Area"],["Development",zoneStatus(s,k,a,roads)?.label||""]);
 if(t.terrain!=="water")rows.push(["Road access",connected?"Connected":"Not connected"]);
 if(z&&!b)for(const [key,label] of [["power","Power coverage"],["water","Water coverage"]]){const c=a.utilities[key].coverage.get(k);rows.push([label,c?.distance==null?"Out of range":c.distance+" road tiles · "+c.remaining+" spare capacity"]);}
 if(b){
  if(b.urban){
   rows.push(["Architecture",urbanAppearance(s,k).style]);
   rows.push(["Building condition",urbanCondition(t)+" / 100"],["Lifecycle",t.abandoned?"Abandoned":urbanCondition(t)<100?"Deteriorating / repairing":"Healthy"],["Days under stress",String(t.badDays||0)]);
   if(t.abandoned)rows.push(["Recovery progress",(t.recoveryDays||0)+" / 3 healthy days"]);
   const bounds=urbanBounds(s,k);rows.push(["Building footprint",bounds.width+" × "+bounds.height+" ("+bounds.lots.length+" tiles)"]);
   rows.push(["Density",["","Low","Medium","High"][b.density]],["Building quality",b.urban==="industrial"?["","Basic","Modern","Advanced"][b.quality]:["","Economy","Standard","Premium"][b.quality]],["Road density ceiling",["None","Low","Medium","High"][densityCeiling(s,k,roads)]],["Neighborhood quality potential",(b.urban==="industrial"?["","Basic","Modern","Advanced"]:["","Economy","Standard","Premium"])[qualityTarget(neighborhood,b.urban)]]);
   if(b.urban==="industrial")rows.push(["Technology level",["","Basic","Modern","Advanced"][b.quality]],["Installed production / day",(b.processing*recipes.materials.outputs.materials)+" materials"]);
   if(b.urban==="commercial")rows.push(["Business type",b.retail?"Retail":"Office"],["Retail capacity / day",String(b.retail||0)]);
   if(b.urban==="residential")rows.push(["Residential type",b.density===1&&b.quality===3?"Single-family mansion":b.density===1?"Low-rise housing":b.density===2?"Apartments":"Residential tower"]);
   const market=demandByTier(s,a,roads);rows.push(["Market demand for this tier",market.segments[b.urban][b.quality-1].pressure+" / 100"]);
   const next=urbanUpgrade(s,k,a,roads,market);rows.push(["Redevelopment",next?catalog[next].name:"No eligible upgrade"]);
  }
  const safety=a.emergency.cells.get(k);if(safety)for(const [key,label] of [["fire","Fire protection"],["health","Healthcare"],["security","Police coverage"]]){const row=safety[key];if(row.need)rows.push([label,row.covered+" / "+row.need+(row.distance===null?" (out of range)":"")]);}
  for(const [key,label] of [["fire","Fire service capacity"],["health","Health service capacity"],["security","Police service capacity"]])if(b[key]){const source=a.emergency[key].sources.get(k);rows.push([label,String(b[key])+(source?" · "+source.remaining+" spare":" (offline)")]);}
  const report=operations||operationReport(s,a,1,roads),op=report.cells.get(k);
  if(op){
   const supply=a.utilities.cells.get(k);
   if(supply)for(const [key,label] of [["power","Power supply"],["water","Water supply"]]){const u=supply[key];rows.push([label,u.need?u.supplied+" / "+u.need+(u.distance===null?" (out of range)":""):"Not required"]);}
   rows.push(["Daily upkeep","$"+op.upkeep],["Power / water use",op.powerUse+" / "+op.waterUse]);
   if(b.jobs)rows.push(["Staffing",Math.round(op.staffing*100)+"%"],["Operating efficiency",Math.round(op.efficiency*100)+"%"]);
   const garbage=a.wasteReport.cells.get(k);if(garbage){rows.push(['Garbage stored',String(garbage.stock)],['Waste generated / day',String(garbage.generated)],['Next collection',garbage.collected+' / '+garbage.need+(garbage.distance===null?' (out of range)':'')]);}
   const issues=[];if(environment?.air>=50||environment?.soil>=50)issues.push('High pollution');if(garbage?.stock>=6)issues.push('Garbage accumulation');if(!op.connected)issues.push("No road access");else{if(b.jobs&&op.staffing<1)issues.push("Understaffed");if(op.service<1)issues.push("Utility shortage");if(b.jobs&&op.efficiency<op.staffing*op.service-.001)issues.push("Commute delays");}
   if(b.resource){const cap=b.resource==="stone"?a.stoneStorage:a.rawStorage[b.resource];if((s[b.resource]||0)>=cap)issues.push("Resource storage full");}
   if(b.recipe){const result=recipePlan(s,a,b.recipe,Math.max(1,b.processing||0));if(result){for(const item of result.shortages)issues.push("Insufficient "+itemNames[item].toLowerCase());for(const item of result.full)issues.push(itemNames[item]+" storage limited");}}
   rows.push(["Operation",issues.join(" · ")||"Ready"]);
  }
  const residents=(s.citizens||[]).filter(c=>c.home===k),employees=(s.citizens||[]).filter(c=>c.job===k);
  if(b.people){
   const hhs=householdSummary(s).homes.get(k);rows.push(["Households",(hhs?.households||0)+" / "+housingUnits(t.kind)],["Rent / household / day","$"+housingRent(t.kind)],["Household rent paid / due","$"+(hhs?.rent||0)+" / $"+(hhs?.due||0)],["Households missing rent",String(hhs?.burdened||0)]);
   rows.push(["Residents",residents.length+" / "+b.people],["Employed residents",String(residents.filter(c=>c.job!==null).length)]);
   const h=citizenEconomySummary({citizens:residents});
   const qualifications=laborRoles.map((role,i)=>residents.filter(c=>c.worker&&c.qualification===i).length);
   rows.push(["Resident qualifications",qualifications[0]+" operational · "+qualifications[1]+" technical · "+qualifications[2]+" professional"]);
   rows.push(["Households under sustained stress",String([...householdGroups(residents).values()].filter(g=>g.some(c=>(c.migrationStress||0)>0)).length)]);
   rows.push(["Resident income classes",h.classes.low+" low · "+h.classes.middle+" middle · "+h.classes.high+" high"],["Avg. personal income / day","$"+h.averageIncome],["Avg. personal savings","$"+h.averageSavings],["Residents unable to cover essentials",String(h.financialStress)]);
  }
  if(b.jobs){
   const roles=jobRoles(t.kind),assigned=Object.fromEntries(laborRoles.map(role=>[role,employees.filter(c=>c.jobRole===role&&c.route?.length).length]));
   for(const role of laborRoles)if(roles[role])rows.push([role[0].toUpperCase()+role.slice(1)+" jobs",assigned[role]+" / "+roles[role]+" · $"+roleWage(t.kind,role)+"/day"]);
   rows.push(["Base wage / worker / day","$"+jobWage(t.kind)]);
  }
  if(b.urban){const rates=taxRates(s);rows.push(["Municipal tax rate",rates[b.urban]+"%"]);if(b.people)rows.push(["Resident income tax last day","$"+residents.reduce((n,c)=>n+(c.incomeTax||0),0)]);}
  if(b.jobs)rows.push(["Assigned workers",employees.length+" / "+b.jobs],["Avg. commute",employees.length?(employees.reduce((sum,c)=>sum+Math.max(0,(c.route?.length||1)-1),0)/employees.length).toFixed(1)+" road tiles":"—"]);
  for(const [key,label] of [["people","Housing capacity"],["jobs","Job capacity"],["power","Power capacity"],["water","Water capacity"],["waste","Waste capacity"]])if(b[key])rows.push([label,String(b[key])+(connected?"":" (offline)")]);
  for(const [key,capacity] of Object.entries(b.productStorage||{}))if(capacity)rows.push([itemNames[key]+" storage added",String(capacity)+(connected?"":" (offline)")],[itemNames[key]+" city stock",(s[key]||0)+" / "+stockCapacity(a,key)]);
  for(const [key,capacity] of Object.entries(b.rawStorage||{}))rows.push([resources[key].name+" storage added",String(capacity)+(connected?"":" (offline)")],[resources[key].name+" city stock",(s[key]||0)+" / "+a.rawStorage[key]]);
  if(b.stoneStorage)rows.push(["Stone storage added",String(b.stoneStorage)+(connected?"":" (offline)")],["Stone city stock",s.stone+" / "+a.stoneStorage]);
  if(b.goodsStorage)rows.push(["Goods storage added",String(b.goodsStorage)+(connected?"":" (offline)")],["Goods city stock",s.materials+" / "+a.goodsStorage]);
  if(b.parent){const owner=moduleOwner(s,k);rows.push(["Facility",owner===null?catalog[b.parent].name:catalog[s.tiles[owner].kind].name],["Parent tile",owner===null?"Unassigned":owner%N+", "+Math.floor(owner/N)]);}
  if(moduleOptions(s,k).length){
   const ids=ownedModules(s,k),mods=ids.map(j=>catalog[s.tiles[j].kind]);
   const complexOps=[k,...ids].map(j=>report.cells.get(j)).filter(Boolean);rows.push(["Complex upkeep / day","$"+complexOps.reduce((n,o)=>n+o.upkeep,0)],["Complex power / water use",complexOps.reduce((n,o)=>n+o.powerUse,0)+" / "+complexOps.reduce((n,o)=>n+o.waterUse,0)]);
   rows.push(["Adjacent modules",mods.map(v=>v.name).join(", ")||"None"],["Expansion slots",ids.length+" / "+near.length]);
   for(const key of rawTypes){const total=(b.rawStorage?.[key]||0)+mods.reduce((n,v)=>n+(v.rawStorage?.[key]||0),0);if(total)rows.push(["Complex "+resources[key].name.toLowerCase()+" storage",String(total)+(connected?"":" (offline)")]);}
   for(const key of productTypes){const total=(b.productStorage?.[key]||0)+mods.reduce((n,v)=>n+(v.productStorage?.[key]||0),0);if(total)rows.push(["Complex "+itemNames[key].toLowerCase()+" storage",String(total)+(connected?"":" (offline)")]);}
   for(const [key,label] of [["power","Facility power capacity"],["water","Facility water capacity"],["waste","Facility waste capacity"],["jobs","Facility jobs"],["processing",b.recipe==="materials"?"Stone processed / day":"Complex recipe batches / day"],["stoneStorage","Added stone storage"],["goodsStorage","Added goods storage"],["dispatch","Added dispatch / day"],["fire","Complex fire capacity"],["health","Complex healthcare capacity"],["security","Complex police capacity"]]){
    const total=(b[key]||0)+mods.reduce((n,v)=>n+(v[key]||0),0);
    if(total)rows.push([label,String(total)+(connected?"":" (offline)")]);
   }
  }
  const buffer=inventoryCapacity(t);
  if(Object.keys(buffer).length){
   rows.push(["Local inventory",connected?"Road connected":"Isolated"]);
   for(const [key,capacity] of Object.entries(buffer))rows.push(["Local "+itemNames[key].toLowerCase(),(t.inventory?.[key]||0)+" / "+capacity]);
  }
  if(b.resource||b.recipe){
   const diagnostic=(diagnostics||industryDiagnostics(s,a,report)).cells.get(k);
   if(diagnostic){
    rows.push(["Production forecast",diagnostic.forecast.toFixed(1)+" "+diagnostic.unit+"/day (pooled share)"],["Production bottleneck",diagnostic.reasons.join(" · ")||"Ready"]);
   }
  }
  if(b.resource){
   const key=b.resource,capacity=key==="stone"?a.stoneStorage:a.rawStorage[key];
   rows.push(["Output",resources[key].name+" · up to "+siteExtraction(s,k)+"/day"],["City resource stock",(s[key]||0)+" / "+capacity]);
   if(!b.parent)rows.push(["Complex extraction / day",String([k,...ownedModules(s,k)].reduce((n,j)=>n+siteExtraction(s,j),0))+(connected?"":" (offline)")]);
   else rows.push(["Deposit source",b.localRichness?"Local parcel":"Main facility"]);
  }
  if(b.recipe&&recipes[b.recipe]){
   const recipe=recipes[b.recipe],capacity=(b.processing||0)*(op?.efficiency||0),preview=recipePlan(s,a,b.recipe,capacity);
   rows.push(["Input / output",recipeDescription(recipe)],["Effective batches / day",String(Math.floor(capacity))],["Available batches",String(preview.batches)]);
   if(!b.parent){const complex=[k,...ownedModules(s,k)].filter(j=>catalog[s.tiles[j].kind]?.recipe===b.recipe);const daily=complex.reduce((sum,j)=>sum+(catalog[s.tiles[j].kind].processing||0)*(report.cells.get(j)?.efficiency||0),0);rows.push(["Effective complex batches / day",String(Math.floor(daily))]);}
   for(const item of new Set([...Object.keys(recipe.inputs),...Object.keys(recipe.outputs)]))rows.push([itemNames[item]+" city stock",(s[item]||0)+" / "+stockCapacity(a,item)]);
  }
  if(b.retail){
   const trade=s.lastIndustry?.consumption?.householdTrade?.stores[k];
   rows.push(["Household sales last day","$"+(trade?.spending||0)],["Food / furniture sold",(trade?.food||0)+" / "+(trade?.furniture||0)]);
   rows.push(["Retail products","Food, furniture, materials"]);
   for(const key of ["food","furniture","materials"]){const c=s.lastIndustry?.consumption?.products?.[key];if(c)rows.push(["City "+itemNames[key].toLowerCase()+" sales",c.sold+" / "+c.need]);}
  }
 }
 let status=t.kind?(connected?"Connected":"No road access"):z?(zoneStatus(s,k,a,roads)?.label||"Zoned"):"Undeveloped terrain";
 if(t.kind&&z&&connected)status=zoneStatus(s,k,a,roads)?.label||status;
 if(closedBuilding(s,k))status="Abandoned · awaiting recovery";
 return {title,status,rows};
}

function growCity(s){beginRoadMutation(s);try{return growCityLegacy(s);}finally{syncCityRoadGraph(s);}}
function growCityLegacy(s){
 develop(s);const a=stats(s),pressure=migrationReport(s,a);
 s.pop=Math.min(a.homes,(s.pop||0)+Math.min(3,pressure.arrivalCapacity,pressure.appeal<45?1:3));
 return syncCitizens(s,a);
}
// The city inventory is pooled until physical logistics is implemented.
// Existing overflow is retained after migration/demolition; only new production is capped.
// Daily local consumption; trade/logistics remain pooled until M8.
const consumptionPrices={food:4,furniture:12,tools:10,machinery:22,fuel:5,materials:9};
function householdClass(group){
 const n=Math.max(1,group.length);
 return citizenClass({averageIncome:group.reduce((sum,c)=>sum+(c.averageIncome||0),0)/n,savings:group.reduce((sum,c)=>sum+(c.savings||0),0)/n});
}
// Purchases are planned without mutating citizens or inventing money. Physical
// goods still come from the connected inventory pool, but shop throughput is local.
function householdShopping(s,operations,capacity){
 const groups=[...householdGroups(s.citizens||[])].sort((a,b)=>a[0]-b[0]);
 const start=groups.length?(s.day||0)%groups.length:0;
 const ordered=groups.slice(start).concat(groups.slice(0,start));
 const sites=Object.fromEntries(Object.entries(operations.retailSites||{}).map(([k,n])=>[k,Math.max(0,Math.floor(n))]));
 const balances={},debits={},classes={},stores={},products={},households=[];
 for(const tier of ["low","middle","high"])classes[tier]={households:0,foodNeed:0,foodBought:0,furnitureNeed:0,furnitureBought:0,spending:0};
 for(const key of ["food","furniture"])products[key]={need:0,sold:0,budget:0,access:0,capacity:0,stock:0};
 let remaining=Math.max(0,Math.floor(capacity||0)),spending=0;
 const stock={food:Math.max(0,Math.floor(s.food||0)),furniture:Math.max(0,Math.floor(s.furniture||0))};
 for(const [id,members] of ordered){
  const tier=householdClass(members),period={low:12,middle:6,high:3}[tier];
  const shop=members[0].shop,route=members[0].shoppingRoute;
  const valid=Number.isInteger(shop)&&route?.length&&catalog[s.tiles[shop]?.kind]?.retail&&Object.hasOwn(sites,shop);
  for(const c of members)balances[c.id]=Math.max(0,Math.floor(c.savings||0));
  classes[tier].households++;
  households.push({id,members,tier,shop:valid?shop:null,food:1,furniture:((s.day||0)+id)%period===0?1:0});
 }
 // Every household's food is considered before discretionary furniture.
 for(const key of ["food","furniture"])for(const g of households){
  if(!g[key])continue;
  const p=products[key],cl=classes[g.tier],price=consumptionPrices[key];
  p.need++;cl[key+"Need"]++;
  const available=g.members.reduce((sum,c)=>sum+balances[c.id],0);
  const reserve=key==="furniture"?g.members.length*citizenEconomyRules.basicExpenses+housingRent(s.tiles[g.members[0].home]?.kind):0;
  if(available<price+reserve){p.budget++;continue;}
  if(g.shop===null){p.access++;continue;}
  if(!remaining||!sites[g.shop]){p.capacity++;continue;}
  if(!stock[key]){p.stock++;continue;}
  let unpaid=price;
  // Split actual debits across members, richest available balance first.
  for(const c of [...g.members].sort((a,b)=>balances[b.id]-balances[a.id]||a.id-b.id)){
   const paid=Math.min(unpaid,balances[c.id]);balances[c.id]-=paid;debits[c.id]=(debits[c.id]||0)+paid;unpaid-=paid;
   if(!unpaid)break;
  }
  remaining--;sites[g.shop]--;stock[key]--;p.sold++;cl[key+"Bought"]++;cl.spending+=price;spending+=price;
  const row=stores[g.shop]??={food:0,furniture:0,spending:0};row[key]++;row.spending+=price;
 }
 return {products,classes,stores,spending,debits,households:households.length};
}
function localConsumption(s,operations,retailCapacity){
 const pop=Math.max(0,Math.floor(s.pop||0));
 const shoppers=(s.citizens||[]).filter(c=>c.shoppingRoute?.length).length;
 const trips=(s.citizens||[]).reduce((n,c)=>n+(c.route?.length?1:0)+(c.shoppingRoute?.length?1:0),0);
 const activity=Math.max(0,operations?.industrialActivity||0);
 const need={food:Math.ceil(pop/4),furniture:Math.floor(pop/12),tools:Math.ceil(activity/12),machinery:Math.floor(activity/30),fuel:Math.ceil(trips/12)};
 let retail=Math.max(0,Math.floor(retailCapacity||0)),revenue=0;
 const products={};
 function buy(key,desired,limit=desired){
  const sold=Math.min(desired,Math.max(0,Math.floor(limit)),Math.max(0,Math.floor(s[key]||0)));
  s[key]=(s[key]||0)-sold;const sales=sold*consumptionPrices[key];revenue+=sales;
  products[key]={need:desired,sold,unmet:desired-sold,revenue:sales,ratio:desired?sold/desired:1};
  return sold;
 }
 // Normal city residents have persistent household IDs; retain legacy aggregate
 // settlement for uninitialized synthetic/old citizen records.
 const shopping=operations?.retailSites&&(s.citizens||[]).every(c=>Number.isInteger(c.householdId))?householdShopping(s,operations,retail):null;
 if(shopping){
  for(const key of ["food","furniture"]){const p=shopping.products[key];retail-=buy(key,p.need,p.sold);}
 }else{
  retail-=buy("food",need.food,Math.min(retail,Math.ceil(shoppers/4)));
  retail-=buy("furniture",need.furniture,Math.min(retail,Math.floor(shoppers/12)));
 }
 buy("materials",retail);
 buy("tools",need.tools);buy("machinery",need.machinery);buy("fuel",need.fuel);
 const construction=Math.max(0,Math.floor(s.constructionComponentsUsed||0));s.constructionComponentsUsed=0;
 return {products,revenue,construction,retailCapacity:Math.max(0,Math.floor(retailCapacity||0)),retailUsed:Math.max(0,Math.floor(retailCapacity||0))-retail+products.materials.sold,...(shopping?{householdTrade:shopping}:{})};
}
function industrialFlow(s,a,labor,operations=null,consume=false){
 const factor=Math.max(0,Math.min(1,labor*a.service));
 const extracted=Math.min(Math.max(0,a.stoneStorage-s.stone),Math.floor(operations?operations.extraction:a.mines*8*factor));
 s.stone+=extracted;
 const raw={};normalizeRawStocks(s);for(const key of rawTypes){raw[key]=Math.min(Math.max(0,(a.rawStorage?.[key]??100)-s[key]),Math.floor(Math.max(0,operations?.raw?.[key]||0)));s[key]+=raw[key];}
 const recipeResults={};
 // Primary recipes settle before secondary recipes, which may use freshly produced inputs.
 // Within each tier registry order gives deterministic allocation of scarce shared inputs.
 for(const key of Object.keys(recipes)){
  const capacity=key==='materials'?(operations?(operations.recipes?.[key]??operations.processing??0):(a.processing||0)*factor):(operations?(operations.recipes?.[key]||0):(a.recipeCapacity?.[key]||0)*factor);
  recipeResults[key]=runRecipe(s,a,key,capacity);
 }
 const input=recipeResults.materials.consumed.stone;
 const salesCapacity=Math.floor(operations?Math.min(operations.retail*2,operations.retail+operations.dispatch):Math.min(a.shops*8,a.shops*4+a.dispatch)*factor);
 const consumption=consume?localConsumption(s,operations,salesCapacity):null;
 const sale=consumption?consumption.products.materials.sold:Math.min(s.materials,salesCapacity);
 if(!consumption)s.materials-=sale;
 return {extracted,input,produced:recipeResults.materials.produced.materials,sale,raw,recipes:recipeResults,...(consumption?{consumption}:{})};
}
// Temporary bridge: use only road-connected stocks, replay the pooled settlement
// as actual additions and withdrawals on facility ledgers. Travel time arrives in M8.2–3.
function inventorySettlement(s,a,labor,operations){
 const roads=reachable(s);initializeInventories(s);
 const report=inventoryReport(s,roads),shadow={...s,...report.available};
 const flow=industrialFlow(shadow,a,labor,operations,true);
 const add=(key,n)=>{if(n)inventoryDeposit(s,key,n,roads);};
 const remove=(key,n)=>{if(n&&inventoryWithdraw(s,key,n,roads)!==n)throw Error("Inventory conservation: "+key);};
 add("stone",flow.extracted);
 for(const [key,n] of Object.entries(flow.raw))add(key,n);
 for(const result of Object.values(flow.recipes)){
  for(const [key,n] of Object.entries(result.consumed))remove(key,n);
  for(const [key,n] of Object.entries(result.produced))add(key,n);
 }
 for(const [key,result] of Object.entries(flow.consumption.products))remove(key,result.sold);
 s.constructionComponentsUsed=shadow.constructionComponentsUsed;
 // The forecast only plans debits; the real settlement charges each resident once.
 if(flow.consumption.householdTrade)for(const c of s.citizens||[])c.savings=Math.max(0,(c.savings||0)-(flow.consumption.householdTrade.debits[c.id]||0));
 mirrorInventory(s);return flow;
}
// Forecast exactly one settlement using copied stock counters; never mutate the city.
function marketBalance(s,a=stats(s),operations=operationReport(s,a).totals){
 const keys=Object.keys(itemNames),inventory=s.inventoryVersion===1?inventoryReport(s):null,shadow=inventory?{...s,...inventory.available}:{...s};
 const flow=industrialFlow(shadow,a,1,operations,true);
 const rows=Object.fromEntries(keys.map(key=>[key,{key,name:itemNames[key],stock:Math.max(0,s[key]||0),capacity:stockCapacity(a,key),supply:0,potential:0,demand:0,used:0,localDemand:0,localUsed:0,industrialDemand:0,industrialUsed:0}]));
 rows.stone.supply=flow.extracted;rows.stone.potential=Math.floor(Math.max(0,operations.extraction||0));
 for(const key of rawTypes){rows[key].supply=flow.raw[key];rows[key].potential=Math.floor(Math.max(0,operations.raw?.[key]||0));}
 const producers={};
 for(const [key,r] of Object.entries(recipes)){
  const result=flow.recipes[key];
  for(const [item,amount] of Object.entries(r.inputs)){
   rows[item].industrialDemand+=amount*result.requested;rows[item].industrialUsed+=result.consumed[item];
  }
  for(const [item,amount] of Object.entries(r.outputs)){
   rows[item].supply+=result.produced[item];rows[item].potential+=amount*result.requested;producers[item]=result;
  }
 }
 for(const [key,c] of Object.entries(flow.consumption.products)){
  rows[key].localDemand=c.need;rows[key].localUsed=c.sold;
 }
 const counts={shortage:0,blocked:0,full:0,surplus:0,balanced:0,idle:0};
 for(const row of Object.values(rows)){
  row.demand=row.industrialDemand+row.localDemand;row.used=row.industrialUsed+row.localUsed;
  row.unmet=Math.max(0,row.demand-row.used);row.net=row.supply-row.used;row.available=inventory?inventory.available[row.key]:row.stock;row.stranded=inventory?inventory.stranded[row.key]:0;row.projected=Math.max(0,shadow[row.key]||0)+row.stranded;
  const producer=Object.entries(catalog).find(([,b])=>!b.parent&&(b.resource===row.key||recipes[b.recipe]?.outputs[row.key]));
  const r=producers[row.key];
  if(row.unmet>0&&row.available+row.supply<row.demand){
   row.status="shortage";
   row.advice=row.stranded>0?"Reconnect or reopen isolated inventories":r?.shortages.length?"Supply "+r.shortages.map(k=>itemNames[k]).join(", "):r?.full.length?"Free or expand output storage":producer?"Build or expand "+producer[1].name+"; check staffing and utilities":"Increase supply";
  }else if(row.unmet>0){
   row.status="blocked";
   const purchase=flow.consumption.householdTrade?.products[row.key];
   row.advice=purchase?.budget?"Households cannot afford some purchases":row.localUsed<row.localDemand&&["food","furniture"].includes(row.key)?"Check shopping routes and retail capacity":"Check other recipe inputs and output storage";
  }else if(row.projected-row.stranded>=row.capacity&&row.capacity>0){
   row.status="full";row.advice="Expand storage or reduce production";
  }else if(row.supply>row.demand||(row.stock>0&&row.demand===0)||row.demand>0&&row.projected>row.demand*3){
   row.status="surplus";row.advice="Consider reducing production or adding consumers";
  }else if(row.demand||row.supply||row.stock){
   row.status="balanced";row.advice="No immediate supply change";
  }else{row.status="idle";row.advice="No current activity";}
  counts[row.status]++;
 }
 return {rows,counts,retailCapacity:flow.consumption.retailCapacity,retailUsed:flow.consumption.retailUsed,constructionUsed:flow.consumption.construction,projectedRevenue:flow.consumption.revenue,recipeResults:flow.recipes,householdTrade:flow.consumption.householdTrade||null};
}
// Per-site shares are estimates of the pooled settlement, not physical deliveries.
function industryDiagnostics(s,a=stats(s),operations=operationReport(s,a),balance=marketBalance(s,a,operations.totals)){
 const cells=new Map(),chains=[],counts={offline:0,constrained:0,inputs:0,storage:0,ready:0};
 const groupCapacity={};
 for(const [k,op] of operations.cells){
  const b=catalog[s.tiles[k].kind];if(!b.resource&&!b.recipe)continue;
  const group=b.recipe?"recipe:"+b.recipe:"resource:"+b.resource;
  const nominal=b.recipe?b.processing:siteExtraction(s,k),effective=nominal*op.efficiency;
  groupCapacity[group]=(groupCapacity[group]||0)+effective;
  cells.set(k,{key:k,group,nominal,effective,op,b});
 }
 for(const [k,row] of cells){
  const {b,op,nominal,effective,group}=row;
  const result=b.recipe?balance.recipeResults[b.recipe]:null;
  const output=b.recipe?result.batches:balance.rows[b.resource].supply;
  const share=groupCapacity[group]>0?output*effective/groupCapacity[group]:0;
  const reasons=[];
  if(!op.connected)reasons.push(closedBuilding(s,k)?"Abandoned facility":"No road access");
  else{
   if(op.staffing<.999)reasons.push("Understaffed");
   if(op.service<.999)reasons.push("Utility shortage");
   if(urbanCondition(s.tiles[moduleOwner(s,k)??k])<100)reasons.push("Building deterioration");
   if(op.efficiency<op.staffing*op.service*(.5+.5*urbanCondition(s.tiles[moduleOwner(s,k)??k])/100)-.001)reasons.push("Commute delays");
   if(!nominal)reasons.push("Unsuitable resource site");
   if(result?.shortages.length)reasons.push("Insufficient "+result.shortages.map(key=>itemNames[key]).join(", "));
   if(result?.full.length)reasons.push("Output storage limited: "+result.full.map(key=>itemNames[key]).join(", "));
   if(b.resource&&balance.rows[b.resource].supply<balance.rows[b.resource].potential)reasons.push("Resource storage limited");
   if(!reasons.length&&effective>share+.001)reasons.push("Shared whole-batch rounding");
  }
  const status=!op.connected?"offline":effective<=0?"constrained":result?.shortages.length?"inputs":result?.full.length||b.resource&&balance.rows[b.resource].supply<balance.rows[b.resource].potential?"storage":reasons.length?"constrained":"ready";
  cells.set(k,{status,reasons,nominal,effective,forecast:share,unit:b.recipe?"batches":"units"});
  counts[status]++;
 }
 for(const [key,recipe] of Object.entries(recipes)){
  const result=balance.recipeResults[key],sites=[...cells.keys()].filter(k=>catalog[s.tiles[k].kind].recipe===key);
  const nominal=sites.reduce((n,k)=>n+cells.get(k).nominal,0);
  const inputs=Object.entries(recipe.inputs).map(([item,amount])=>({item,name:itemNames[item],perBatch:amount,requested:amount*result.requested,used:result.consumed[item],limited:result.shortages.includes(item)}));
  const outputs=Object.entries(recipe.outputs).map(([item,amount])=>({item,name:itemNames[item],perBatch:amount,produced:result.produced[item],limited:result.full.includes(item)}));
  const status=!sites.length?"unbuilt":result.requested===0?"constrained":result.shortages.length?"inputs":result.full.length?"storage":result.batches<result.requested?"constrained":"ready";
  chains.push({key,name:recipe.name,inputs,outputs,nominal,requested:result.requested,batches:result.batches,sites:sites.length,status});
 }
 return {cells,chains,counts};
}
// Lifecycle is evaluated once per day, independently of the two-hour growth cycles.
function urbanStress(s,k,a=stats(s),roads=reachable(s)){
 const t=s.tiles[k],b=catalog[t.kind];if(!b?.urban||t.zone!==b.urban)return [];
 const reasons=[],connected=accessRoads(s,k,roads).length>0;
 if(!connected)reasons.push("No road access");
 const service=a.utilities.cells.get(k)?.service||0;
 if(!t.abandoned&&service<.5)reasons.push("Severe utility shortage");
 const env=a.pollution.cells.get(k);
 if(Math.max(env?.air||0,env?.soil||0)>=75)reasons.push("Severe pollution");
 if(garbageStock(t)>=18)reasons.push("Uncollected garbage");
 // Vacancies matter only in established towns with weak demand. Starter buildings
 // have time to attract residents and jobs; a full warehouse alone is not a closure.
 if(!t.abandoned&&s.pop>=12){
  const used=(s.citizens||[]).filter(c=>b.people?c.home===k:c.job===k&&c.route?.length).length;
  if(used<(b.people||b.jobs)*.15&&demand(s,a)[b.urban]===0)reasons.push("Persistent vacancy");
 }
 return reasons;
}
function canReopen(s,k,a=stats(s),roads=reachable(s)){
 const t=s.tiles[k],b=catalog[t.kind];if(!t.abandoned||!b?.urban||urbanStress(s,k,a,roads).length)return false;
 if(demand(s,a)[b.urban]<=0||b.jobs&&s.pop<4)return false;
 // Closed complexes reserve no utility capacity. Check the entire complex
 // before restarting; do not count released capacity twice for its modules.
 for(const type of ["power","water"]){
  let need=0,remaining=Infinity;
  for(const j of [k,...ownedModules(s,k)]){
   const coverage=a.utilities[type].coverage.get(j);
   if(coverage?.distance==null)return false;
   need+=utilityDemand(s.tiles[j].kind,type);
   remaining=Math.min(remaining,coverage.remaining);
  }
  if(need>remaining)return false;
 }
 return true;
}
function settleUrbanLifecycle(s,a=stats(s)){
 const roads=reachable(s),report={deteriorated:0,repaired:0,abandoned:0,reopened:0};
 let changed=false;
 for(let k=0;k<s.tiles.length;k++){
  const t=s.tiles[k],b=catalog[t.kind];
  if(!b?.urban||t.zone!==b.urban)continue;
  if(t.abandoned){
   // Recalculate availability after a prior reopening to avoid overbooking services.
   if(canReopen(s,k,changed?stats(s):a,roads)){
    t.recoveryDays=(t.recoveryDays||0)+1;
    if(t.recoveryDays>=3){delete t.abandoned;t.condition=60;t.badDays=0;t.recoveryDays=0;report.reopened++;changed=true;}
   }else t.recoveryDays=0;
   continue;
  }
  const condition=urbanCondition(t),reasons=urbanStress(s,k,a,roads);
  if(reasons.length){
   t.badDays=(t.badDays||0)+1;
   // Two-day grace; sustained problems cause damage, not immediate closure.
   if(t.badDays>2){t.condition=Math.max(0,condition-25);if(t.condition<condition)report.deteriorated++;}
   if(urbanCondition(t)===0){t.abandoned=true;t.recoveryDays=0;report.abandoned++;changed=true;}
  }else{
   t.badDays=0;t.condition=Math.min(100,condition+20);
   if(t.condition>condition)report.repaired++;
  }
 }
 if(changed)syncCitizens(s);
 s.lastLifecycle=report;return report;
}
function tick(s,grow=true){
 initializeInventories(s);const workforce=grow?growCity(s):citizenSummary(s),a=stats(s),traffic=commuterPool(s,0),labor=Math.min(1,workforce.employed/Math.max(1,a.jobs))*traffic.productivity;
 s.lastTraffic={averageDelay:traffic.workDelay,productivity:traffic.productivity};
 const operations=operationReport(s,a,traffic.productivity),flow=inventorySettlement(s,a,labor,operations.totals),sale=flow.sale;s.lastIndustry=flow;settleWaste(s,a.wasteReport);settlePollution(s,pollutionReport(s));
 const rates=taxRates(s),people=settleCitizenEconomy(s,a,traffic.productivity,rates),business=businessTaxReport(s,operations,rates);
 const bySector={residential:people.incomeTax,...business.taxes},taxes=Object.values(bySector).reduce((n,v)=>n+v,0),sales=0,privateSales=flow.consumption.revenue,upkeep=a.upkeep,net=taxes-upkeep;
 s.lastBudget={taxes,sales,privateSales,upkeep,net,bySector,rates,businessBases:business.bases};const closed=closeBudgetDay(s,s.lastBudget,operations);Object.assign(s.lastBudget,{expenses:closed.expenses,capital:closed.capital,capitalTotal:closed.capitalTotal,cashChange:closed.cashChange,closing:closed.closing});s.money+=net;s.day++;settleUrbanLifecycle(s,stats(s));settleMigration(s,stats(s));return stats(s);
}
// A day is 1440 city minutes. Development runs every two city hours,
// while production, tax and maintenance settle at midnight.
function advanceTime(s,minutes){
 if(!Number.isFinite(minutes)||minutes<=0)return {changed:false,days:0};
 let remaining=minutes,changed=false,days=0;
 s.minute=Number.isFinite(s.minute)?s.minute:360;
 while(remaining>1e-8){
  const boundary=Math.min(1440,(Math.floor(s.minute/120)+1)*120),delta=boundary-s.minute;
  if(remaining<delta){s.minute+=remaining;break;}
  remaining-=delta;s.minute=boundary;changed=true;
  if(boundary===1440){s.minute=0;tick(s,false);days++;}
  growCity(s);
 }
 return {changed,days};
}
return {N,catalog,id,fresh,migrate,reachable,active,place,stats,tick,zones,footprint,plan,buildArea,demand,zoneStatus,growthSummary,inspectTile,accessRoads,roadRoute,syncCitizens,citizenSummary,growCity,advanceTime,moduleOwner,ownedModules,modulePlan,moduleOptions,industrialFlow,facilityLayout,operatingProfile,operationReport,utilityNetwork,utilityRanges,utilityDemand,wasteNetwork,wasteGeneration,settleWaste,WASTE_RANGE,wasteHousingFactor,pollutionReport,settlePollution,emergencyNetwork,emergencyRanges,neighborhoodReport,resources,richness,extractionRate,siteExtraction,recipes,recipePlan,runRecipe,stockCapacity,recipeDescription,itemNames,localConsumption,consumptionPrices,marketBalance,industryDiagnostics,inventoryCapacity,inventoryReport,initializeInventories,transferInventory,inventorySettlement,urbanTier,densityCeiling,qualityTarget,urbanUpgrade,urbanRoot,urbanLots,urbanBounds,urbanFront,urbanLotPlan,claimUrbanLots,normalizeUrbanLots,urbanCondition,closedBuilding,urbanStress,canReopen,settleUrbanLifecycle,urbanAppearance,citizenEconomyRules,normalizeCitizenEconomy,citizenClass,jobWage,citizenEconomySummary,settleCitizenEconomy,householdGroups,normalizeHouseholds,housingRent,housingUnits,householdAffordable,householdSummary,laborRoles,normalizeQualification,jobRoles,roleWage,laborMarket,householdClass,householdShopping,migrationReport,migrationLedger,householdMigrationStress,settleMigration,demandByTier,preferredUrbanKind,defaultTaxRates,taxRates,setTaxRate,taxPressure,businessTaxReport,budgetCategories,capitalCategories,budgetCategory,normalizeBudget,capitalSpend,budgetExpenses,wageForCitizen,budgetForecast,closeBudgetDay,EARTHWORK_COST,terrainElevation,flattenPlan,roadModes,roadFootprint,fineRoadFootprint,roadMicroMask,roadMicroCells,planWorldOpenCut:inspectWorldOpenCut,buildWorldOpenCut,planWorldCavity:inspectWorldCavity,buildWorldCavity,buildNativeConnection,planNativeConnection,removeNativeConnection,planFreeBuildingFootprint,planNativeBuilding,alignNativeBuilding,detectNativeBlocks:extractNativeBlocks,planNativeBlockInterior:inspectNativeBlockInterior,planNativeParcels,buildNativeParcels,planNativeBlockLots,buildNativeBlockLots,removeNativeParcel,planParcelBuilding,buildParcelBuilding,buildNativeBuilding,removeNativeBuilding,walkingNeighbors,walkingAccess,walkingRoute,districtAt,districtCreate,districtUpdate,districtDelete,effectiveZoneLimit,retainingEdge,retainingWalls};
};
export const {N,catalog,id,fresh,migrate,reachable,active,place,stats,tick,zones,footprint,plan,buildArea,demand,zoneStatus,growthSummary,inspectTile,accessRoads,roadRoute,syncCitizens,citizenSummary,growCity,advanceTime,moduleOwner,ownedModules,modulePlan,moduleOptions,industrialFlow,facilityLayout,operatingProfile,operationReport,utilityNetwork,utilityRanges,utilityDemand,wasteNetwork,wasteGeneration,settleWaste,WASTE_RANGE,wasteHousingFactor,pollutionReport,settlePollution,emergencyNetwork,emergencyRanges,neighborhoodReport,resources,richness,extractionRate,siteExtraction,recipes,recipePlan,runRecipe,stockCapacity,recipeDescription,itemNames,localConsumption,consumptionPrices,marketBalance,industryDiagnostics,inventoryCapacity,inventoryReport,initializeInventories,transferInventory,inventorySettlement,urbanTier,densityCeiling,qualityTarget,urbanUpgrade,urbanRoot,urbanLots,urbanBounds,urbanFront,urbanLotPlan,claimUrbanLots,normalizeUrbanLots,urbanCondition,closedBuilding,urbanStress,canReopen,settleUrbanLifecycle,urbanAppearance,citizenEconomyRules,normalizeCitizenEconomy,citizenClass,jobWage,citizenEconomySummary,settleCitizenEconomy,householdGroups,normalizeHouseholds,housingRent,housingUnits,householdAffordable,householdSummary,laborRoles,normalizeQualification,jobRoles,roleWage,laborMarket,householdClass,householdShopping,migrationReport,migrationLedger,householdMigrationStress,settleMigration,demandByTier,preferredUrbanKind,defaultTaxRates,taxRates,setTaxRate,taxPressure,businessTaxReport,budgetCategories,capitalCategories,budgetCategory,normalizeBudget,capitalSpend,budgetExpenses,wageForCitizen,budgetForecast,closeBudgetDay,EARTHWORK_COST,terrainElevation,flattenPlan,roadModes,roadFootprint,fineRoadFootprint,roadMicroMask,roadMicroCells,planWorldOpenCut,buildWorldOpenCut,planWorldCavity,buildWorldCavity,buildNativeConnection,planNativeConnection,removeNativeConnection,planFreeBuildingFootprint,planNativeBuilding,alignNativeBuilding,detectNativeBlocks,planNativeBlockInterior,planNativeParcels,buildNativeParcels,planNativeBlockLots,buildNativeBlockLots,removeNativeParcel,planParcelBuilding,buildParcelBuilding,buildNativeBuilding,removeNativeBuilding,walkingNeighbors,walkingAccess,walkingRoute,districtAt,districtCreate,districtUpdate,districtDelete,effectiveZoneLimit,retainingEdge,retainingWalls}=createEngine();
