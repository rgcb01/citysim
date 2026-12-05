import assert from 'node:assert/strict';
import {createEngine} from './simulation.mjs';
const smallEngine=createEngine(24);
const {fresh,place,stats,tick,migrate,buildArea,footprint,plan,demand,id,zoneStatus,growthSummary,inspectTile,roadRoute,syncCitizens,citizenSummary,advanceTime,moduleOwner,ownedModules,modulePlan,moduleOptions,industrialFlow,facilityLayout,operationReport,operatingProfile,utilityNetwork,utilityRanges,wasteNetwork,settleWaste,wasteHousingFactor,WASTE_RANGE,pollutionReport,settlePollution,emergencyNetwork,emergencyRanges,neighborhoodReport,resources,richness,extractionRate,siteExtraction,recipes,recipePlan,runRecipe,stockCapacity,catalog,localConsumption,consumptionPrices,growCity,marketBalance,industryDiagnostics,inventoryCapacity,inventoryReport,initializeInventories,transferInventory,inventorySettlement,urbanTier,densityCeiling,qualityTarget,urbanUpgrade,urbanRoot,urbanLots,urbanBounds,urbanLotPlan,claimUrbanLots,urbanCondition,closedBuilding,urbanStress,canReopen,settleUrbanLifecycle,urbanAppearance,citizenEconomyRules,normalizeCitizenEconomy,citizenClass,jobWage,citizenEconomySummary,settleCitizenEconomy,householdGroups,normalizeHouseholds,housingRent,housingUnits,householdAffordable,householdSummary,laborRoles,normalizeQualification,jobRoles,roleWage,laborMarket,householdClass,householdShopping,migrationReport,migrationLedger,householdMigrationStress,settleMigration,demandByTier,preferredUrbanKind,taxRates,setTaxRate,taxPressure,businessTaxReport,budgetCategory,budgetExpenses,budgetForecast,normalizeBudget}=smallEngine;
const s=fresh();
for(const [x,y,k] of [[11,12,'home'],[13,12,'power'],[12,11,'water'],[12,13,'recycle'],[13,13,'incinerator']])assert.equal(place(s,x,y,k),null);
assert.equal(stats(s).waste,60);
assert.notEqual(place(s,12,13,'bulldoze'),null);
s.tiles[id(11,11)].geology.stone=0;assert.notEqual(place(s,11,11,'mine'),null);
for(let i=0;i<10;i++)tick(s);
assert.equal(s.pop,12);
assert.equal(place(s,10,10,'shop'),null);
assert.equal(stats(s).offline,1);
console.log('Simulation smoke tests passed');
import {generateTerrain} from './terrain.mjs';
assert.deepEqual(generateTerrain('alpha'),generateTerrain('alpha'));
assert.notDeepEqual(generateTerrain('alpha'),generateTerrain('beta'));
for(let i=0;i<100;i++){const t=generateTerrain('seed-'+i);assert.equal(t.length,576);assert(t.every(x=>x.terrain!=='ore'));for(const type of ['stone','coal','iron','oil'])assert(t.some(x=>x.geology[type]>=75));assert(t.some(x=>x.terrain==='water'));assert.equal(t[12*24+12].terrain,'grass');assert.equal(t[12*24+12].elevation,0);assert(t.every(x=>Number.isInteger(x.elevation)&&x.elevation>=0&&x.elevation<=3));}
const previous={...fresh(),version:1,tiles:fresh().tiles.map(({elevation,...t})=>t)};
assert.equal(migrate(previous).version,4);assert.equal(migrate(previous).seed,'legacy');assert(migrate(previous).tiles.every(t=>t.elevation===0));
assert.equal(migrate(null),null);
console.log('Terrain seeds and migration passed');

const city=fresh("zones");
const at=(x,y)=>city.tiles[id(x,y)];
assert.equal(footprint({x:12,y:12},{x:15,y:14},"road").length,6);
assert.equal(buildArea(city,{x:12,y:12},{x:15,y:12},"road").cost,45);
assert.equal(buildArea(city,{x:12,y:12},{x:15,y:12},"road").cost,0);
const cash=city.money;
assert(buildArea(city,{x:0,y:0},{x:12,y:0},"road").error);
assert.equal(city.money,cash);assert.equal(at(12,0).kind,null);
assert.equal(buildArea(city,{x:12,y:13},{x:14,y:13},"residential").cost,15);
assert.equal(at(12,13).kind,null);
tick(city);assert.equal(at(12,13).kind,"home");assert.equal(city.pop,0);
assert.equal(place(city,12,11,"power"),null);
assert.equal(place(city,13,11,"water"),null);
assert.equal(place(city,14,11,"recycle"),null);
assert(demand(city).residential>0);
for(let i=0;i<8;i++)tick(city);
assert.equal(at(12,13).kind,"home");
assert(city.pop>0);
assert.equal(buildArea(city,{x:15,y:13},{x:15,y:13},"commercial").cost,8);
for(let i=0;i<6;i++)tick(city);
assert.equal(at(15,13).kind,"shop");
assert.equal(place(city,12,13,"bulldoze"),null);
assert.equal(at(12,13).zone,null);assert.equal(at(12,13).kind,null);
const old={...fresh(),version:2,tiles:fresh().tiles.map(({zone,...t})=>t)};
assert.equal(migrate(old).version,4);assert(migrate(old).tiles.every(t=>t.zone===null));
const poor=fresh();poor.money=1;assert(plan(poor,{x:12,y:12},{x:13,y:12},"road").error);assert.equal(poor.tiles[id(13,12)].kind,null);
console.log("Road drag, atomic zoning, demand, growth and migration passed");

const boot=fresh("starter");
assert.equal(buildArea(boot,{x:12,y:12},{x:16,y:12},"road").error,null);
for(const [x,y,z] of [[12,13,"residential"],[13,13,"commercial"],[14,13,"industrial"],[15,13,"residential"],[16,14,"residential"]])assert.equal(buildArea(boot,{x,y},{x,y},z).error,null);
assert.equal(zoneStatus(boot,id(12,13)).code,"ready");
assert.equal(zoneStatus(boot,id(16,14)).code,"road");
assert(demand(boot).industrial>0);
tick(boot);
assert.equal(boot.tiles[id(12,13)].kind,"home");
assert.equal(boot.tiles[id(13,13)].kind,"shop");
assert.equal(boot.tiles[id(14,13)].kind,"factory");
assert.equal(boot.pop,0);
assert.equal(zoneStatus(boot,id(12,13)).code,"services");
for(let i=0;i<4;i++)tick(boot);
assert.equal(boot.tiles[id(15,13)].kind,null);
assert.equal(boot.tiles[id(16,14)].kind,null);
assert.equal(growthSummary(boot).zones.residential.built,1);
assert.equal(growthSummary(boot).blocked.road,1);
assert.equal(place(boot,12,11,"power"),null);
assert.equal(place(boot,13,11,"water"),null);
for(let i=0;i<8;i++)tick(boot);
assert(boot.pop>0);
assert.equal(boot.tiles[id(15,13)].kind,"home");
assert.equal(zoneStatus(boot,id(12,13)).code,"built");
console.log("Starter buildings, service recovery, and zone diagnostics passed");

assert.equal(inspectTile(boot,-1,0),null);
assert.equal(inspectTile(boot,12,12).title,"Road");
assert.equal(inspectTile(boot,12,13).title,"Housing");
assert(inspectTile(boot,12,13).rows.some(([k,v])=>k==="Housing capacity"&&v==="12"));
assert.equal(inspectTile(boot,16,14).status,"Connect to the town road network");
assert.equal(inspectTile(boot,12,11).title,"Power station");
assert(inspectTile(boot,12,11).rows.some(([k,v])=>k==="Power capacity"&&v==="100"));
assert(inspectTile(s,12,13).rows.some(([k,v])=>k==="Adjacent modules"&&v==="Incinerator"));
console.log("Inspector terrain, building, zone and module details passed");

const commute=fresh("commute");
assert.equal(buildArea(commute,{x:12,y:12},{x:16,y:12},"road").error,null);
for(const [x,y,k] of [[12,13,"home"],[16,13,"shop"],[12,11,"power"],[13,11,"water"]])assert.equal(place(commute,x,y,k),null);
assert.deepEqual(roadRoute(commute,id(12,13),id(16,13)),[12,13,14,15,16].map(x=>id(x,12)));
for(let i=0;i<10;i++)tick(commute);
assert(commute.pop>0);
assert.equal(commute.citizens.length,commute.pop);
assert.equal(new Set(commute.citizens.map(c=>c.id)).size,commute.pop);
assert(commute.citizens.every(c=>c.home===id(12,13)));
assert(citizenSummary(commute).employed>0);
assert(commute.citizens.every(c=>!c.route||c.route.every(k=>commute.tiles[k].kind==="road")));
const stable=commute.citizens.map(c=>c.id);syncCitizens(commute);assert.deepEqual(commute.citizens.map(c=>c.id),stable);
assert.equal(place(commute,14,12,"bulldoze"),null);
assert.equal(roadRoute(commute,id(12,13),id(16,13)),null);
assert(commute.citizens.every(c=>c.job!==id(16,13)));
assert.equal(place(commute,14,12,"road"),null);
assert(roadRoute(commute,id(12,13),id(16,13)));
const legacy={...commute,version:3};delete legacy.citizens;delete legacy.nextCitizenId;
const upgraded=migrate(legacy);assert.equal(upgraded.version,4);assert.equal(upgraded.citizens.length,upgraded.pop);
assert.equal(migrate(JSON.parse(JSON.stringify(commute))).citizens.length,commute.pop);
assert(inspectTile(commute,12,13).rows.some(([k])=>k==="Residents"));
console.log("Persistent citizens, capacity, road routing, disconnection and migration passed");

import {commuterPool,carPosition,trafficFrame,MAX_VISIBLE_CARS,dailyRoutine,routineAt,routineSummary,clockLabel,trafficStatus,roadCapacity} from './traffic.mjs';
const travelCitizen={id:3,home:id(12,13),job:id(16,13),route:[12,13,14,15,16].map(x=>id(x,12)),shop:id(15,13),shoppingRoute:[12,13,14,15].map(x=>id(x,12))};
const trips=dailyRoutine(travelCitizen);
assert.equal(trips.length,4);assert(trips.every((t,i)=>i===0||t.start>=trips[i-1].end));
assert.equal(routineAt(travelCitizen,0).activity,"resting");
assert.equal(routineAt(travelCitizen,800).activity,"working");
assert.equal(routineAt(travelCitizen,trips[2].end+10).activity,"shopping");
assert.equal(routineAt(travelCitizen,1439).activity,"resting");
const pool=commuterPool({citizens:[travelCitizen,{id:2,home:0,job:null,route:null,shop:null}]});
assert.equal(pool.total,1);
let out=false,back=false,shopping=false;
for(let t=0;t<1440;t+=2){const p=carPosition(travelCitizen,t);if(!p)continue;assert(p.from!==p.to);assert(p.x>=12.5&&p.x<=16.5);assert(Math.abs(p.y-12.5)<=.151);if(p.purpose==="work")out=true;if(p.purpose==="home")back=true;if(p.purpose==="shopping")shopping=true;}
assert(out&&back&&shopping);
assert.deepEqual(trafficFrame(pool,trips[0].start+5),trafficFrame(pool,trips[0].start+5));
assert.equal(routineSummary(pool,800).working,1);
const many=commuterPool({citizens:Array.from({length:200},()=>travelCitizen)});
assert.equal(many.total,200);const visible=trafficFrame(many,trips[0].start+5);assert(visible.length>0&&visible.length<=MAX_VISIBLE_CARS);assert.equal(trafficFrame({...many,limit:0},trips[0].start+5).length,0);assert.equal(trafficStatus(many,trips[0].start+5).cells.values().next().value,200);
assert.equal(clockLabel(360),"06:00");assert.equal(clockLabel(1439),"23:59");
const timeCity=fresh();timeCity.minute=1430;const day=timeCity.day;assert.equal(advanceTime(timeCity,20).days,1);assert.equal(timeCity.day,day+1);assert.equal(timeCity.minute,10);
assert.equal(advanceTime(timeCity,110).changed,true);assert.equal(timeCity.minute,120);
assert.equal(migrate(JSON.parse(JSON.stringify(timeCity))).minute,120);
const shoppers=commute.citizens.filter(c=>c.shop!==null);
assert(shoppers.length>0);assert(shoppers.every(c=>c.shoppingRoute.every(k=>commute.tiles[k].kind==="road")));
console.log("Daily routines, work and shopping routes, vehicle timing, clock rollover and save passed");

const busy=commuterPool({citizens:Array.from({length:80},(_,i)=>({...travelCitizen,id:3+i*3}))});
const free=commuterPool({citizens:[travelCitizen]});
assert.equal(free.workDelay,0);assert.equal(free.productivity,1);
assert(busy.workDelay>0);assert(busy.productivity<1&&busy.productivity>=0);
assert(busy.routines.every(r=>r.trips.every((t,i)=>i===0||t.start>=r.trips[i-1].end)));
assert(busy.routines.some(r=>r.trips[0].segmentEnds.length===4&&r.trips[0].delay>0));
let peak=0;for(let m=390;m<650;m+=5)peak=Math.max(peak,trafficStatus(busy,m).congested);assert(peak>0);
assert.equal(trafficStatus(busy,0).congested,0);
const intersection=fresh();for(const [x,y] of [[11,12],[13,12],[12,11]])assert.equal(place(intersection,x,y,"road"),null);
assert.equal(roadCapacity(intersection,id(12,12)),2);assert.equal(roadCapacity(intersection,id(11,12)),3);
const baselineCity=fresh();baselineCity.citizens=[travelCitizen];tick(baselineCity,false);assert.equal(baselineCity.lastTraffic.productivity,1);
console.log("Congestion forecast, segment delays, road capacity and work efficiency passed");

assert.deepEqual(carPosition(travelCitizen,trips[0].start+5+1440,24,busy.routines[0].trips),carPosition(travelCitizen,trips[0].start+5,24,busy.routines[0].trips));
assert.equal(commuterPool(intersection).forecast.capacity.get(id(12,12)),2);
console.log("Traffic day normalization and idle intersection capacity passed");

import {trafficLevel,trafficCell,sampleOverlay,overlayRegistry} from './overlays.mjs';
assert.equal(trafficLevel(0).key,'free');assert.equal(trafficLevel(.5).key,'free');
assert.equal(trafficLevel(.75).key,'moderate');assert.equal(trafficLevel(1).key,'moderate');
assert.equal(trafficLevel(1.2).key,'congested');assert.equal(trafficLevel(2).key,'saturated');
const layerPool=commuterPool(intersection),root=id(12,12);
const liveStatus={cells:new Map([[root,4]])};
const context={state:intersection,traffic:liveStatus,pool:layerPool,minute:420,mode:'live'};
const overlayMap=sampleOverlay('traffic',context);
assert.equal(overlayMap.size,4);assert.equal(overlayMap.get(root).ratio,2);assert.equal(overlayMap.get(root).level.key,'saturated');
assert.equal(overlayMap.get(id(11,12)).level.key,'free');assert.equal(sampleOverlay('none',context).size,0);
layerPool.forecast.load.set(root+':28',1.5);
assert.equal(trafficCell(intersection,root,liveStatus,layerPool,420,'forecast').level.key,'moderate');
assert.equal(overlayRegistry.traffic.legend.length,4);
console.log("Overlay thresholds, live counts, forecast and road-only sampling passed");

import {DAY_SECONDS} from './traffic.mjs';
assert.equal(DAY_SECONDS,72);
const complex=fresh("modules");
assert.equal(place(complex,12,13,"recycle"),null);
assert.equal(place(complex,13,12,"recycle"),null);
const parentA=id(12,13),parentB=id(13,12),slot=id(13,13);
assert(moduleOptions(complex,parentA).find(o=>o.kind==="incinerator").cells.includes(slot));
assert.equal(modulePlan(complex,parentA,"incinerator",id(12,12)),"Expansion tile unavailable");
const initialFunds=complex.money;
assert.equal(place(complex,13,13,"incinerator",parentA),null);
assert.equal(complex.money,initialFunds-240);assert.equal(moduleOwner(complex,slot),parentA);
assert.deepEqual(ownedModules(complex,parentA),[slot]);assert.deepEqual(ownedModules(complex,parentB),[]);
assert.equal(stats(complex).waste,85);
assert.equal(place(complex,12,13,"bulldoze"),"Remove modules first");
assert.equal(place(complex,13,12,"bulldoze"),null);
assert.equal(moduleOwner(migrate(JSON.parse(JSON.stringify(complex))),slot),parentA);
const oldModule=JSON.parse(JSON.stringify(complex));delete oldModule.tiles[slot].owner;
assert.equal(moduleOwner(migrate(oldModule),slot),parentA);
assert.equal(place(complex,13,13,"bulldoze"),null);
assert.equal(place(complex,12,13,"bulldoze"),null);
console.log("Slower city clock, module ownership, placement, costs and legacy migration passed");

const grid=fresh("power-expansion"),plant=id(12,11);
assert.equal(place(grid,12,11,"power"),null);
assert.equal(stats(grid).power,100);
const electrical=moduleOptions(grid,plant);
assert.deepEqual(electrical.map(o=>o.kind),["turbine","solar"]);
assert.equal(modulePlan(grid,plant,"incinerator",id(11,11)),"Select a compatible facility");
const powerFunds=grid.money;
assert.equal(place(grid,11,11,"turbine",plant),null);
assert.equal(place(grid,13,11,"solar",plant),null);
assert.equal(stats(grid).power,185);assert.equal(stats(grid).jobs,8);assert.equal(grid.money,powerFunds-420);
assert.deepEqual(ownedModules(grid,plant),[id(11,11),id(13,11)]);
assert(inspectTile(grid,12,11).rows.some(([k,v])=>k==="Facility power capacity"&&v==="185"));
assert.equal(moduleOwner(migrate(JSON.parse(JSON.stringify(grid))),id(11,11)),plant);
assert.equal(place(grid,12,11,"bulldoze"),"Remove modules first");
assert.equal(place(grid,11,11,"bulldoze"),null);assert.equal(stats(grid).power,125);
const offlineGrid=fresh("power-offline");
assert.equal(place(offlineGrid,14,12,"power"),null);assert.equal(place(offlineGrid,14,13,"turbine",id(14,12)),null);
assert.equal(stats(offlineGrid).power,0);
assert.equal(place(offlineGrid,13,12,"road"),null);assert.equal(stats(offlineGrid).power,160);
assert.equal(place(offlineGrid,13,12,"bulldoze"),null);assert.equal(stats(offlineGrid).power,0);
console.log("Power expansion, compatible modules, costs, parent access and save migration passed");

const aqua=fresh("water-expansion"),tower=id(12,11);
assert.equal(place(aqua,12,11,"water"),null);
assert.equal(stats(aqua).water,100);
const hydraulic=moduleOptions(aqua,tower);
assert.deepEqual(hydraulic.map(o=>o.kind),["pump","reservoir","treatment"]);
assert.deepEqual(hydraulic.map(o=>o.water),[45,25,70]);
assert.equal(modulePlan(aqua,tower,"solar",id(11,11)),"Select a compatible facility");
const waterFunds=aqua.money;
assert.equal(place(aqua,11,11,"pump",tower),null);
assert.equal(place(aqua,13,11,"reservoir",tower),null);
assert.equal(place(aqua,12,10,"treatment",tower),null);
assert.equal(stats(aqua).water,240);assert.equal(stats(aqua).jobs,8);
assert.equal(aqua.money,waterFunds-610);
assert(inspectTile(aqua,12,11).rows.some(([k,v])=>k==="Facility water capacity"&&v==="240"));
assert.equal(moduleOptions(aqua,tower).every(o=>o.cells.length===0),true);
assert.equal(moduleOwner(migrate(JSON.parse(JSON.stringify(aqua))),id(12,10)),tower);
assert.equal(place(aqua,12,11,"bulldoze"),"Remove modules first");
assert.equal(place(aqua,13,11,"bulldoze"),null);assert.equal(stats(aqua).water,215);
const offlineWater=fresh("water-offline");
assert.equal(place(offlineWater,14,12,"water"),null);
assert.equal(place(offlineWater,14,13,"treatment",id(14,12)),null);
assert.equal(stats(offlineWater).water,0);
assert.equal(place(offlineWater,13,12,"road"),null);assert.equal(stats(offlineWater).water,170);
assert.equal(place(offlineWater,13,12,"bulldoze"),null);assert.equal(stats(offlineWater).water,0);
console.log("Water expansion, capacities, costs, ownership, connectivity and saves passed");

const industry=fresh("industry"),factorySite=id(12,11);
assert.equal(place(industry,12,11,"factory"),null);
assert.deepEqual(moduleOptions(industry,factorySite).map(o=>o.kind),["rawyard","processor","assembly","warehouse","loadingdock"]);
assert.equal(place(industry,11,11,"processor",factorySite),null);
assert.equal(place(industry,13,11,"rawyard",factorySite),null);
assert.equal(place(industry,12,10,"warehouse",factorySite),null);
const industrialStats=stats(industry);
assert.equal(industrialStats.processing,10);assert.equal(industrialStats.stoneStorage,160);assert.equal(industrialStats.goodsStorage,200);
assert(inspectTile(industry,12,11).rows.some(([k,v])=>k==="Stone processed / day"&&v==="10"));
assert.equal(moduleOwner(migrate(JSON.parse(JSON.stringify(industry))),id(11,11)),factorySite);
industry.stone=30;
let flow=industrialFlow(industry,{...industrialStats,service:1},1);
assert.equal(flow.input,10);assert.equal(flow.produced,20);assert.equal(industry.stone,20);assert.equal(industry.materials,20);
industry.materials=199;industry.stone=20;
flow=industrialFlow(industry,{...industrialStats,service:1},1);
assert.equal(flow.input,0);assert.equal(industry.stone,20);assert.equal(industry.materials,199);
industry.stone=165;industry.materials=205;
flow=industrialFlow(industry,{...industrialStats,mines:1,service:1},1);
assert.equal(flow.extracted,0);assert.equal(industry.stone,165);assert.equal(industry.materials,205);
assert.equal(place(industry,13,11,"bulldoze"),null);
assert.equal(stats(industry).stoneStorage,100);assert.equal(industry.stone,165);
assert.equal(place(industry,13,11,"loadingdock",factorySite),null);
assert.equal(stats(industry).dispatch,4);
industry.stone=0;industry.materials=30;
flow=industrialFlow(industry,{...stats(industry),shops:1,service:1},1);
assert.equal(flow.sale,8);assert.equal(industry.materials,22);
assert.equal(industrialFlow(industry,{...stats(industry),shops:0,service:1},1).sale,0);
const disconnectedIndustry=fresh("industry-offline");
assert.equal(place(disconnectedIndustry,14,12,"factory"),null);
assert.equal(place(disconnectedIndustry,14,13,"assembly",id(14,12)),null);
assert.equal(stats(disconnectedIndustry).processing,0);
assert.equal(place(disconnectedIndustry,13,12,"road"),null);assert.equal(stats(disconnectedIndustry).processing,12);
assert.equal(place(disconnectedIndustry,13,12,"bulldoze"),null);assert.equal(stats(disconnectedIndustry).processing,0);
console.log("Industry modules, production, storage limits, dispatch, overflow preservation and access passed");

const visualCity=fresh("complex-visual");
assert.equal(place(visualCity,12,13,"recycle"),null);
assert.equal(place(visualCity,13,12,"recycle"),null);
assert.equal(place(visualCity,13,13,"incinerator",id(12,13)),null);
let layout=facilityLayout(visualCity);
assert.deepEqual(layout.groups.get(id(12,13)).members,[id(12,13),id(13,13)]);
assert.deepEqual(layout.groups.get(id(13,12)).members,[id(13,12)]);
const linked=layout.cells.get(id(13,13));
assert.equal(linked.root,id(12,13));
assert.equal(linked.sides.find(s=>s.dx===-1).neighbor,id(12,13));
assert.equal(linked.sides.find(s=>s.dy===-1).neighbor,null);
assert.equal(layout.cells.get(id(12,13)).sides.find(s=>s.dy===-1).entrance,true);
assert.equal(layout.cells.has(id(12,12)),false);
visualCity.tiles[id(13,13)].elevation=2;
assert.equal(facilityLayout(visualCity).cells.get(id(13,13)).root,id(12,13));
assert.equal(place(visualCity,13,13,"bulldoze"),null);
layout=facilityLayout(visualCity);
assert.deepEqual(layout.groups.get(id(12,13)).members,[id(12,13)]);
assert.equal(layout.cells.has(id(13,13)),false);
console.log("Complex footprints, shared edges, entrance and separate adjacent owners passed");

const operatingCity=fresh("operating");
for(const [x,y,k] of [[12,11,"factory"],[12,13,"home"],[11,12,"power"],[13,12,"water"]])assert.equal(place(operatingCity,x,y,k),null);
assert.equal(place(operatingCity,13,11,"processor",id(12,11)),null);
let operatingStats=stats(operatingCity);
assert.equal(operatingStats.upkeep,16);assert.equal(operatingStats.powerUse,10);assert.equal(operatingStats.waterUse,8);
let report=operationReport(operatingCity,operatingStats,1);
assert.equal(report.cells.get(id(12,11)).efficiency,0);assert.equal(report.totals.processing,0);
operatingCity.pop=12;syncCitizens(operatingCity);
operatingCity.citizens=Array.from({length:4},(_,i)=>({id:i+1,worker:true,home:id(12,13),job:id(13,11),route:[id(12,12)]}));
report=operationReport(operatingCity,stats(operatingCity),.5);
assert.equal(report.cells.get(id(13,11)).staffing,1);assert.equal(report.cells.get(id(13,11)).efficiency,.5);
assert.equal(report.totals.processing,2);assert.equal(report.cells.get(id(12,11)).staffing,0);
operatingCity.stone=10;
const operated=industrialFlow(operatingCity,stats(operatingCity),1,report.totals);assert.equal(operated.input,2);
assert.equal(operatingProfile("processor").upkeep,3);
const disconnectedOp=fresh("offline-upkeep");assert.equal(place(disconnectedOp,14,12,"factory"),null);
assert.equal(stats(disconnectedOp).upkeep,3);assert.equal(stats(disconnectedOp).powerUse,0);
const balance=operatingCity.money;tick(operatingCity,false);
assert.equal(operatingCity.money,balance+operatingCity.lastBudget.net);
assert.equal(operatingCity.lastBudget.upkeep,16);
assert.equal(operatingCity.lastBudget.net,operatingCity.lastBudget.taxes+operatingCity.lastBudget.sales-16);
console.log("Operating profiles, local staffing, actual production, utility demand and budget accounting passed");

const networkCity=fresh("utility-range");
for(const t of networkCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(networkCity,{x:12,y:12},{x:23,y:12},"road").error,null);
for(const [x,y,k] of [[12,11,"power"],[13,11,"water"],[12,13,"home"],[23,13,"home"],[22,13,"factory"]])assert.equal(place(networkCity,x,y,k),null);
let network=utilityNetwork(networkCity);
assert.equal(network.cells.get(id(12,13)).service,1);
assert.equal(network.cells.get(id(23,13)).service,0);
assert.equal(network.cells.get(id(23,13)).power.distance,null);
assert.equal(network.cells.get(id(23,13)).water.distance,null);
assert.equal(stats(networkCity).power,100);
assert.equal(network.power.supplied<=network.power.capacity,true);
assert.equal(network.water.supplied<=network.water.capacity,true);
for(let i=0;i<10;i++)tick(networkCity);
assert(networkCity.citizens.length>0);
assert(networkCity.citizens.every(c=>c.home===id(12,13)));
assert.equal(place(networkCity,23,11,"power"),null);
assert.equal(place(networkCity,22,11,"water"),null);
network=utilityNetwork(networkCity);
assert.equal(network.cells.get(id(23,13)).service,1);
assert.equal(network.cells.get(id(22,13)).service,1);
assert.equal(place(networkCity,20,12,"bulldoze"),null);
assert.equal(utilityNetwork(networkCity).cells.get(id(23,13)).service,0);
assert.equal(utilityRanges.power,10);
const limited=fresh("utility-capacity");for(const t of limited.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(limited,{x:12,y:12},{x:4,y:12},"road").error,null);
assert.equal(buildArea(limited,{x:12,y:12},{x:20,y:12},"road").error,null);
limited.money=20000;
assert.equal(place(limited,12,11,"power"),null);assert.equal(place(limited,13,11,"water"),null);
for(let x=4;x<=20;x++){assert.equal(place(limited,x,13,"home"),null);if(x!==12&&x!==13)assert.equal(place(limited,x,11,"home"),null);}
const supply=utilityNetwork(limited);
assert(supply.water.supplied<=100);assert(supply.power.supplied<=100);
assert(supply.water.need>supply.water.supplied);
assert.equal(supply.water.supplied,100);
assert.deepEqual([...utilityNetwork(limited).cells],[...supply.cells]);
assert(inspectTile(limited,12,13).rows.some(([k])=>k==="Power supply"));
console.log("Utility road distance, capacity allocation, local housing and disconnection passed");

import {utilityOverlay} from './overlays.mjs';
const powerLayer=utilityOverlay(limited,supply,'power',()=>6);
assert.equal(powerLayer.get(id(12,11)).level.key,'source');
assert.equal(powerLayer.get(id(12,13)).level.key,'full');
assert.equal([...powerLayer.values()].some(c=>c.level.key==='none'||c.level.key==='partial'),true);
assert.equal(powerLayer.has(id(0,0)),false);
const waterLayer=utilityOverlay(limited,supply,'water',()=>7);
assert.equal(waterLayer.get(id(13,11)).level.key,'source');
assert.equal(waterLayer.get(id(13,13)).level.key,'full');
assert.equal(waterLayer.has(id(12,12)),true);
const distantLayer=utilityOverlay(networkCity,utilityNetwork(networkCity),'water',()=>7);
assert.equal(distantLayer.get(id(23,13)).level.key,'range');
assert.equal(sampleOverlay('power',{state:limited,utilities:supply,demandForLot:()=>6}).size,powerLayer.size);
console.log("Utility overlays distinguish sources, actual supply, spare capacity and disconnected zones");

import {wasteOverlay} from './overlays.mjs';
const refuse=fresh("waste-test");
for(const t of refuse.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(refuse,{x:12,y:12},{x:23,y:12},"road").error,null);
for(const [x,y,k] of [[12,11,"recycle"],[12,13,"factory"],[23,13,"factory"],[13,11,"sorter"]])assert.equal(place(refuse,x,y,k),null);
const nearWaste=id(12,13),farWaste=id(23,13);
assert.equal(WASTE_RANGE,10);
let refusePlan=wasteNetwork(refuse);
assert.equal(refusePlan.capacity,40);
assert.equal(refusePlan.generated,4);assert.equal(refusePlan.collected,2);assert.equal(refusePlan.cells.get(farWaste).distance,null);
assert.equal(refuse.tiles[farWaste].garbage,undefined);
for(let d=0;d<6;d++)settleWaste(refuse);
assert.equal(refuse.tiles[farWaste].garbage,12);assert.equal(wasteHousingFactor(refuse.tiles[farWaste]),.6);
assert.equal(wasteOverlay(refuse,wasteNetwork(refuse)).get(farWaste).level.key,'overflow');
assert.equal(migrate(JSON.parse(JSON.stringify(refuse))).tiles[farWaste].garbage,12);
assert.equal(place(refuse,23,11,"recycle"),null);
refusePlan=wasteNetwork(refuse);assert.equal(refusePlan.collected,16);
settleWaste(refuse,refusePlan);assert.equal(refuse.tiles[farWaste].garbage,undefined);
assert.equal(wasteOverlay(refuse,wasteNetwork(refuse)).get(farWaste).level.key,'clean');
refuse.tiles[nearWaste].garbage=100;
refusePlan=wasteNetwork(refuse);assert(refusePlan.collected<=refusePlan.capacity);assert.equal(refusePlan.need-refusePlan.collected,refusePlan.remaining);
assert.equal(place(refuse,20,12,"bulldoze"),null);
refuse.tiles[farWaste].garbage=10;
assert.equal(wasteNetwork(refuse).cells.get(farWaste).collected,0);
assert.equal(place(refuse,23,13,"bulldoze"),null);assert.equal(refuse.tiles[farWaste].garbage,undefined);
assert(inspectTile(refuse,12,13).rows.some(([k,v])=>k==="Garbage stored"&&v==="100"));
console.log("Persistent garbage, daily collection, route range, capacity, housing penalty, save and overlay passed");

import {pollutionOverlay} from './overlays.mjs';
const environmentCity=fresh("environment");for(const t of environmentCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(environmentCity,{x:12,y:12},{x:16,y:12},"road").error,null);
assert.equal(place(environmentCity,12,11,"factory"),null);
assert.equal(place(environmentCity,13,11,"processor",id(12,11)),null);
assert.equal(place(environmentCity,14,11,"factory"),null);
assert.equal(place(environmentCity,13,13,"home"),null);
const emissionTile=id(13,11),homeTile=id(13,13);
let environment=pollutionReport(environmentCity);
assert(environment.cells.get(emissionTile).air>environment.cells.get(homeTile).air);
assert.equal(environment.cells.get(id(0,0)).air,0);
assert(environment.cells.get(homeTile).penalty>0);
const beforePark=environment.cells.get(homeTile).air;
assert.equal(place(environmentCity,14,13,"park"),null);
environment=pollutionReport(environmentCity);assert(environment.cells.get(homeTile).air<beforePark);
for(let d=0;d<5;d++)settlePollution(environmentCity);
const contaminated=environmentCity.tiles[emissionTile].soilPollution;
assert(contaminated>0);
assert.equal(migrate(JSON.parse(JSON.stringify(environmentCity))).tiles[emissionTile].soilPollution,contaminated);
assert.equal(place(environmentCity,13,11,"bulldoze"),null);
assert.equal(place(environmentCity,12,11,"bulldoze"),null);
assert.equal(place(environmentCity,14,11,"bulldoze"),null);
assert.equal(environmentCity.tiles[emissionTile].soilPollution,contaminated);
assert.equal(pollutionReport(environmentCity).cells.get(emissionTile).air,0);
settlePollution(environmentCity);assert(environmentCity.tiles[emissionTile].soilPollution<contaminated);
environmentCity.tiles[homeTile].garbage=20;assert(pollutionReport(environmentCity).cells.get(homeTile).air>0);
assert.equal(pollutionOverlay(environmentCity,pollutionReport(environmentCity),"air").size,576);
assert(inspectTile(environmentCity,13,13).rows.some(([k])=>k==="Soil pollution"));
console.log("Pollution spread, greenery, persistent soil, recovery, garbage emissions and overlays passed");

import {emergencyOverlay} from './overlays.mjs';
const safetyCity=fresh("safety");for(const t of safetyCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(safetyCity,{x:12,y:12},{x:23,y:12},"road").error,null);
for(const [x,y,k] of [[12,11,"firestation"],[13,11,"clinic"],[14,11,"police"],[12,13,"home"],[13,13,"factory"],[23,13,"factory"]])assert.equal(place(safetyCity,x,y,k),null);
safetyCity.pop=8;syncCitizens(safetyCity);
const safetyHome=id(12,13),fireRoot=id(12,11);
let safety=emergencyNetwork(safetyCity);
assert.equal(safety.fire.capacity,24);
assert.equal(safety.cells.get(id(13,13)).fire.covered,4);
assert.equal(safety.cells.get(id(23,13)).fire.covered,0);
assert.equal(safety.cells.get(safetyHome).health.need,2);
assert.equal(safety.cells.get(safetyHome).health.covered,2);
assert.equal(safety.cells.get(safetyHome).security.covered,2);
assert.equal(place(safetyCity,11,11,"firebay",fireRoot),null);
assert.equal(emergencyNetwork(safetyCity).fire.capacity,40);
assert.equal(moduleOptions(safetyCity,fireRoot)[0].fire,16);
assert.equal(place(safetyCity,13,10,"ward",id(13,11)),null);
assert.equal(place(safetyCity,14,10,"patrol",id(14,11)),null);
safety=emergencyNetwork(safetyCity);assert.equal(safety.health.capacity,36);assert.equal(safety.security.capacity,40);
assert.equal(emergencyOverlay(safetyCity,safety,"fire").get(fireRoot).level.key,"source");
assert.equal(emergencyOverlay(safetyCity,safety,"fire").get(id(23,13)).level.key,"range");
assert.equal(emergencyRanges.health,8);
assert(inspectTile(safetyCity,12,11).rows.some(([k,v])=>k==="Complex fire capacity"&&v==="40"));
assert.equal(moduleOwner(migrate(JSON.parse(JSON.stringify(safetyCity))),id(11,11)),fireRoot);
assert.equal(place(safetyCity,23,11,"firestation"),null);
assert.equal(emergencyNetwork(safetyCity).cells.get(id(23,13)).fire.covered,4);
assert.equal(place(safetyCity,20,12,"bulldoze"),null);
assert.equal(emergencyNetwork(safetyCity).cells.get(id(23,13)).fire.covered,0);
for(const type of ["fire","health","security"]){const service=emergencyNetwork(safetyCity)[type];assert(service.covered<=service.capacity);}
console.log("Emergency facilities, modular capacity, coverage, environmental demand, save and overlays passed");

import {neighborhoodOverlay} from './overlays.mjs';
const neighborhoodCity=fresh("neighborhood");for(const t of neighborhoodCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(neighborhoodCity,{x:12,y:12},{x:20,y:12},"road").error,null);
for(const [x,y,k] of [[12,11,"power"],[13,11,"water"],[14,11,"recycle"],[15,11,"park"],[16,11,"firestation"],[17,11,"clinic"],[18,11,"police"],[19,11,"factory"],[15,13,"home"],[20,13,"home"]])assert.equal(place(neighborhoodCity,x,y,k),null);
const goodLot=id(15,13),badLot=id(20,13);
let ns=stats(neighborhoodCity),nr=ns.neighborhood;
assert(nr.cells.get(goodLot).green>nr.cells.get(badLot).green);
assert(nr.cells.get(goodLot).landValue>nr.cells.get(badLot).landValue);
assert(nr.cells.get(goodLot).residential>nr.cells.get(badLot).residential);
neighborhoodCity.pop=6;syncCitizens(neighborhoodCity);
assert(neighborhoodCity.citizens.every(c=>c.home===goodLot));
const cleanValue=stats(neighborhoodCity).neighborhood.cells.get(goodLot).landValue;
neighborhoodCity.tiles[goodLot].garbage=20;neighborhoodCity.tiles[goodLot].soilPollution=90;
assert(stats(neighborhoodCity).neighborhood.cells.get(goodLot).landValue<cleanValue);
nr=stats(neighborhoodCity).neighborhood;
assert.equal(neighborhoodOverlay(nr,"landValue").size,nr.cells.size);
assert(inspectTile(neighborhoodCity,15,13).rows.some(([k])=>k==="Local wellbeing"));
const priorityCity=fresh("priority-zones");for(const t of priorityCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(priorityCity,{x:12,y:12},{x:16,y:12},"road").error,null);
assert.equal(place(priorityCity,12,11,"power"),null);
assert.equal(place(priorityCity,13,11,"water"),null);
assert.equal(place(priorityCity,16,11,"park"),null);
assert.equal(buildArea(priorityCity,{x:12,y:13},{x:12,y:13},"residential").error,null);
assert.equal(buildArea(priorityCity,{x:16,y:13},{x:16,y:13},"residential").error,null);
assert(stats(priorityCity).neighborhood.cells.get(id(16,13)).residential>stats(priorityCity).neighborhood.cells.get(id(12,13)).residential);
tick(priorityCity);assert.equal(priorityCity.tiles[id(16,13)].kind,"home");assert.equal(priorityCity.tiles[id(12,13)].kind,null);
console.log("Neighborhood wellbeing, land value, residential preference, development priority and overlay passed");

import {resourceOverlay} from './overlays.mjs';
const geologyCity=fresh("geology");
const geologySnapshot=JSON.stringify(geologyCity.tiles.map(t=>t.geology));
assert(geologyCity.tiles.every(t=>t.terrain!=="ore"));
for(const key of Object.keys(resources)){
 const field=resourceOverlay(geologyCity,key);
 assert(field.size>0);assert([...field.values()].some(c=>c.value>=50));
 assert(geologyCity.tiles.filter(t=>t.terrain==="water").every(t=>richness(t,key)===0));
}
const quarryLot=id(12,11);geologyCity.tiles[quarryLot].geology.stone=24;
assert.notEqual(place(geologyCity,12,11,"mine"),null);
geologyCity.tiles[quarryLot].geology.stone=50;
assert.equal(place(geologyCity,12,11,"mine"),null);
assert.equal(extractionRate(geologyCity.tiles[quarryLot],"stone"),4);
assert.equal(resourceOverlay(geologyCity,"stone").get(quarryLot).level.key,"rich");
assert.equal(place(geologyCity,12,11,"bulldoze"),null);
assert.equal(richness(geologyCity.tiles[quarryLot],"stone"),50);
const legacyGeology=fresh("old-geology");
for(const t of legacyGeology.tiles)delete t.geology;
legacyGeology.tiles[quarryLot].terrain="ore";legacyGeology.tiles[quarryLot].kind="mine";
const migratedGeology=migrate(legacyGeology);
assert.equal(migratedGeology.tiles[quarryLot].kind,"mine");
assert.equal(richness(migratedGeology.tiles[quarryLot],"stone"),100);
assert(migratedGeology.tiles.every(t=>t.terrain!=="ore"));
assert.equal(JSON.stringify(migrate(JSON.parse(JSON.stringify(geologyCity))).tiles.map(t=>t.geology)),JSON.stringify(geologyCity.tiles.map(t=>t.geology)));
assert.notEqual(geologySnapshot,JSON.stringify(geologyCity.tiles.map(t=>t.geology)));
console.log("Underground resource fields, independent surface, quarry richness and legacy migration passed");

const extractionCity=fresh("specialized-extraction");for(const t of extractionCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(extractionCity,{x:12,y:12},{x:16,y:12},"road").error,null);
for(const [x,y,key,kind,module] of [[12,11,"coal","coalmine","coalshaft"],[13,11,"iron","ironmine","ironshaft"],[14,11,"oil","oilwell","oilpump"],[15,11,"stone","mine","crusher"]]){
 const root=id(x,y);extractionCity.tiles[root].geology[key]=24;
 assert.notEqual(place(extractionCity,x,y,kind),null);
 extractionCity.tiles[root].geology[key]=50;
 assert.equal(place(extractionCity,x,y,kind),null);
 extractionCity.tiles[id(x,y-1)].geology[key]=0;
 assert.equal(place(extractionCity,x,y-1,module,root),null);
 assert(siteExtraction(extractionCity,id(x,y-1))>0);
 assert.equal(moduleOwner(extractionCity,id(x,y-1)),root);
 assert.equal(moduleOptions(extractionCity,root)[0].resource,key);
}
assert.equal(siteExtraction(extractionCity,id(12,11)),5);
assert.equal(siteExtraction(extractionCity,id(13,11)),4);
assert.equal(siteExtraction(extractionCity,id(14,11)),5);
assert.equal(siteExtraction(extractionCity,id(15,11)),4);
const rawBefore=JSON.stringify(extractionCity.tiles.map(t=>t.geology));
extractionCity.coal=98;
let extractedRaw=industrialFlow(extractionCity,stats(extractionCity),1,{extraction:4,processing:0,retail:0,dispatch:0,raw:{coal:5,iron:4,oil:5}});
assert.equal(extractedRaw.raw.coal,2);assert.equal(extractionCity.coal,100);
assert.equal(extractionCity.iron,4);assert.equal(extractionCity.oil,5);
for(let i=0;i<25;i++)industrialFlow(extractionCity,stats(extractionCity),1,{extraction:4,processing:0,retail:0,dispatch:0,raw:{coal:5,iron:4,oil:5}});
assert.equal(extractionCity.iron,100);assert.equal(extractionCity.oil,100);
assert.equal(JSON.stringify(extractionCity.tiles.map(t=>t.geology)),rawBefore);
assert.equal(migrate(JSON.parse(JSON.stringify(extractionCity))).oil,100);
assert(inspectTile(extractionCity,12,11).rows.some(([k,v])=>k==="Complex extraction / day"&&v==="8"));
assert.equal(place(extractionCity,12,11,"bulldoze"),"Remove modules first");
console.log("Specialized extraction, modular ownership, resource stocks, nondepletion and storage limits passed");

const renewableCity=fresh("renewable");
for(const t of renewableCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(renewableCity,{x:12,y:12},{x:15,y:12},"road").error,null);
const farmLot=id(12,11),fieldLot=id(12,10),forestLot=id(14,11),loggingLot=id(14,10);
renewableCity.tiles[farmLot].geology.crops=24;
assert.notEqual(place(renewableCity,12,11,"farm"),null);
renewableCity.tiles[farmLot].geology.crops=80;
assert.equal(place(renewableCity,12,11,"farm"),null);
renewableCity.tiles[fieldLot].geology.crops=24;
assert.notEqual(place(renewableCity,12,10,"cropfield",farmLot),null);
renewableCity.tiles[fieldLot].geology.crops=50;
assert.equal(place(renewableCity,12,10,"cropfield",farmLot),null);
assert.equal(siteExtraction(renewableCity,farmLot),8);
assert.equal(siteExtraction(renewableCity,fieldLot),3);
renewableCity.tiles[forestLot].geology.timber=80;
renewableCity.tiles[loggingLot].geology.timber=60;
assert.equal(place(renewableCity,14,11,"forestry"),null);
assert.equal(place(renewableCity,14,10,"loggingplot",forestLot),null);
assert.equal(siteExtraction(renewableCity,loggingLot),3);
const renewableBefore=JSON.stringify(renewableCity.tiles.map(t=>t.geology));
const daily={extraction:0,processing:0,retail:0,dispatch:0,raw:{crops:11,timber:8}};
for(let i=0;i<15;i++)industrialFlow(renewableCity,stats(renewableCity),1,daily);
assert.equal(renewableCity.crops,100);assert.equal(renewableCity.timber,100);
assert.equal(JSON.stringify(renewableCity.tiles.map(t=>t.geology)),renewableBefore);
const oldRenewable=fresh("old-renewable");oldRenewable.tiles[farmLot].geology.stone=99;
for(const t of oldRenewable.tiles){delete t.geology.crops;delete t.geology.timber;}
delete oldRenewable.crops;delete oldRenewable.timber;
const migratedRenewable=migrate(oldRenewable);
assert.equal(migratedRenewable.tiles[farmLot].geology.stone,99);
assert.equal(migratedRenewable.tiles[farmLot].geology.crops,generateTerrain("old-renewable")[farmLot].geology.crops);
assert.equal(migratedRenewable.crops,0);
assert.equal(sampleOverlay("resourceCrops",{state:renewableCity}).get(farmLot).value,80);
assert.equal(sampleOverlay("resourceTimber",{state:renewableCity}).get(forestLot).value,80);
assert.equal(place(renewableCity,12,11,"bulldoze"),"Remove modules first");
console.log("Agriculture, forestry, local field richness, infinite productivity, stock limits and save migration passed");

const storageCity=fresh("storage");
for(const t of storageCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(storageCity,{x:12,y:12},{x:15,y:12},"road").error,null);
assert.equal(place(storageCity,13,11,"depot"),null);
const storageRoot=id(13,11);
assert.equal(place(storageCity,12,11,"bulkstorage",storageRoot),null);
assert.equal(place(storageCity,14,11,"grainstorage",storageRoot),null);
assert.equal(place(storageCity,13,10,"oilstorage",storageRoot),null);
let storageStats=stats(storageCity);
assert.equal(storageStats.stoneStorage,240);assert.equal(storageStats.goodsStorage,200);
assert.equal(storageStats.rawStorage.coal,180);assert.equal(storageStats.rawStorage.iron,180);
assert.equal(storageStats.rawStorage.crops,220);assert.equal(storageStats.rawStorage.oil,220);
assert.equal(moduleOptions(storageCity,storageRoot).find(o=>o.kind==="oilstorage").rawStorage.oil,120);
storageCity.coal=175;
let storageFlow=industrialFlow(storageCity,storageStats,1,{extraction:0,processing:0,retail:0,dispatch:0,raw:{coal:10}});
assert.equal(storageFlow.raw.coal,5);assert.equal(storageCity.coal,180);
assert.equal(place(storageCity,12,11,"bulldoze"),null);
assert.equal(stats(storageCity).rawStorage.coal,100);assert.equal(storageCity.coal,180);
assert.equal(industrialFlow(storageCity,stats(storageCity),1,{extraction:0,processing:0,retail:0,dispatch:0,raw:{coal:10}}).raw.coal,0);
assert.equal(storageCity.coal,180);
assert.equal(place(storageCity,12,11,"timberstorage",storageRoot),null);
assert.equal(stats(storageCity).rawStorage.timber,200);
assert(inspectTile(storageCity,13,11).rows.some(([k,v])=>k==="Complex crude oil storage"&&v==="120"));
assert.equal(migrate(JSON.parse(JSON.stringify(storageCity))).coal,180);
assert.equal(place(storageCity,13,12,"bulldoze"),null);
assert.equal(stats(storageCity).rawStorage.oil,100);
assert.equal(stats(storageCity).rawStorage.timber,100);
assert.equal(place(storageCity,13,12,"road"),null);
assert.equal(stats(storageCity).rawStorage.oil,220);
assert.equal(place(storageCity,13,11,"bulldoze"),"Remove modules first");
console.log("Specialized storage, modular expansion, capacity, overflow preservation, road access and saves passed");

const recipeCity=fresh("recipe-engine"),recipeStats=stats(recipeCity);
assert.equal(stockCapacity(recipeStats,"steel"),100);
assert.equal(stockCapacity(recipeStats,"materials"),100);
recipeCity.iron=11;recipeCity.coal=2;
let steelPlan=recipePlan(recipeCity,recipeStats,"steel",5.9);
assert.equal(steelPlan.requested,5);assert.equal(steelPlan.batches,2);
assert.deepEqual(steelPlan.shortages,["coal"]);assert.equal(recipeCity.iron,11);
const steelResult=runRecipe(recipeCity,recipeStats,"steel",5.9);
assert.equal(steelResult.batches,2);assert.equal(recipeCity.iron,7);assert.equal(recipeCity.coal,0);assert.equal(recipeCity.steel,4);
recipeCity.coal=10;recipeCity.steel=99;
assert.equal(runRecipe(recipeCity,recipeStats,"steel",3).batches,0);
assert.equal(recipeCity.iron,7);assert.equal(recipeCity.coal,10);assert.equal(recipeCity.steel,99);
recipeCity.steel=98;
assert.equal(runRecipe(recipeCity,recipeStats,"steel",3).batches,1);
assert.equal(recipeCity.steel,100);assert.equal(recipeCity.iron,5);assert.equal(recipeCity.coal,9);
recipeCity.oil=5;recipeCity.timber=4;recipeCity.crops=8;recipeCity.stone=12;
const newFlow=industrialFlow(recipeCity,recipeStats,1,{extraction:0,raw:{},processing:2,retail:0,dispatch:0,recipes:{fuel:2,lumber:2,food:3,cement:2}});
assert.equal(newFlow.input,2);assert.equal(newFlow.produced,4);assert.equal(recipeCity.fuel,6);assert.equal(recipeCity.lumber,6);assert.equal(recipeCity.food,9);assert.equal(recipeCity.cement,6);assert.equal(recipeCity.stone,6);
assert.equal(newFlow.recipes.fuel.batches,2);
assert.equal(runRecipe(recipeCity,recipeStats,"missing",2),null);
assert.equal(runRecipe(recipeCity,recipeStats,"food",-2).batches,0);
assert.equal(migrate(JSON.parse(JSON.stringify(recipeCity))).food,9);
assert.equal(Object.keys(recipes).length,10);
console.log("Data-driven recipes, atomic integer batches, multiple inputs, capacity, deterministic flow and saves passed");

const primaryCity=fresh("primary-industry");for(const t of primaryCity.tiles){t.terrain="grass";t.elevation=0;}
primaryCity.money=20000;
assert.equal(buildArea(primaryCity,{x:12,y:12},{x:20,y:12},"road").error,null);
const primaryCases=[[12,"steelmill","blastfurnace","steel",8],[13,"refinery","distillation","fuel",8],[14,"sawmill","sawline","lumber",6],[15,"foodplant","packline","food",6],[16,"cementplant","cementkiln","cement",7]];
for(const [x,kind,module,key,total] of primaryCases){
 const k=id(x,11);assert.equal(place(primaryCity,x,11,kind),null);
 assert.equal(place(primaryCity,x,10,module,k),null);
 assert.equal(stats(primaryCity).recipeCapacity[key],total);
 assert.equal(moduleOptions(primaryCity,k)[0].recipe,key);
 assert.equal(place(primaryCity,x,11,"bulldoze"),"Remove modules first");
 assert(inspectTile(primaryCity,x,11).rows.some(([label,value])=>label==="Complex recipe batches / day"&&value===String(total)));
}
assert.equal(place(primaryCity,18,11,"power"),null);
assert.equal(place(primaryCity,19,11,"water"),null);
assert.equal(place(primaryCity,20,11,"depot"),null);
assert.equal(place(primaryCity,20,10,"goodsdepot",id(20,11)),null);
assert.equal(place(primaryCity,21,11,"oilstorage",id(20,11)),null);
let primaryStats=stats(primaryCity);
assert.equal(primaryStats.productStorage.steel,160);assert.equal(primaryStats.productStorage.fuel,220);
assert.equal(primaryStats.productStorage.food,160);
assert(inspectTile(primaryCity,20,11).rows.some(([label,value])=>label==="Complex fuel storage"&&value==="120"));
primaryCity.iron=60;primaryCity.coal=60;primaryCity.oil=60;primaryCity.timber=60;primaryCity.crops=60;primaryCity.stone=60;
// Full staffing fixture for operation-to-recipe integration (citizens normally assigned by syncCitizens).
primaryCity.citizens=[];let workerId=1;
for(const [x,kind,module] of primaryCases)for(const [y,type] of [[11,kind],[10,module]])for(let i=0;i<catalog[type].jobs;i++)primaryCity.citizens.push({id:workerId++,worker:true,job:id(x,y),route:[id(x,12)]});
const primaryOps=operationReport(primaryCity,primaryStats,1);
for(const [, , ,key,total] of primaryCases)assert.equal(primaryOps.totals.recipes[key],total);
const primaryFlow=industrialFlow(primaryCity,primaryStats,1,primaryOps.totals);
assert.equal(primaryCity.steel,16);assert.equal(primaryCity.fuel,24);assert.equal(primaryCity.lumber,18);assert.equal(primaryCity.food,18);assert.equal(primaryCity.cement,21);
assert.equal(primaryCity.iron,44);assert.equal(primaryCity.coal,52);
assert.equal(primaryFlow.recipes.steel.batches,8);
assert.equal(place(primaryCity,13,12,"bulldoze"),null);
assert.equal(stats(primaryCity).recipeCapacity.fuel,undefined);
assert.equal(stats(primaryCity).productStorage.fuel,100);
assert.equal(primaryCity.fuel,24);
assert.equal(migrate(JSON.parse(JSON.stringify(primaryCity))).steel,16);
console.log("Primary industries, modular recipes, staffed production, product storage and disconnected capacity passed");


const secondaryCity=fresh("secondary-industry");for(const t of secondaryCity.tiles){t.terrain="grass";t.elevation=0;}
secondaryCity.money=30000;
assert.equal(buildArea(secondaryCity,{x:12,y:12},{x:20,y:12},"road").error,null);
const secondaryCases=[[12,"toolworks","toolline","tools",6],[13,"machineworks","machineline","machinery",5],[14,"furnitureworks","furnitureline","furniture",6],[15,"precastworks","precastline","components",6]];
for(const [x,kind,module,key,total] of secondaryCases){
 const k=id(x,11);assert.equal(place(secondaryCity,x,11,kind),null);
 assert.equal(place(secondaryCity,x,10,module,k),null);
 assert.equal(stats(secondaryCity).recipeCapacity[key],total);
 assert.equal(moduleOptions(secondaryCity,k)[0].recipe,key);
 assert(inspectTile(secondaryCity,x,11).rows.some(([label,value])=>label==="Complex recipe batches / day"&&value===String(total)));
}
assert.equal(place(secondaryCity,16,11,"power"),null);
assert.equal(place(secondaryCity,17,11,"water"),null);
assert.equal(place(secondaryCity,18,11,"depot"),null);
assert.equal(place(secondaryCity,18,10,"goodsdepot",id(18,11)),null);
assert.equal(stockCapacity(stats(secondaryCity),"machinery"),160);
assert.equal(stockCapacity(stats(secondaryCity),"components"),160);
secondaryCity.steel=40;secondaryCity.lumber=30;secondaryCity.fuel=20;secondaryCity.cement=20;
secondaryCity.citizens=[];let secondaryWorker=1;
for(const [x,kind,module] of secondaryCases)for(const [y,type] of [[11,kind],[10,module]])for(let i=0;i<catalog[type].jobs;i++)secondaryCity.citizens.push({id:secondaryWorker++,worker:true,job:id(x,y),route:[id(x,12)]});
const secondaryStats=stats(secondaryCity),secondaryOps=operationReport(secondaryCity,secondaryStats,1);
for(const [,,,key,total] of secondaryCases)assert.equal(secondaryOps.totals.recipes[key],total);
const secondaryFlow=industrialFlow(secondaryCity,secondaryStats,1,secondaryOps.totals);
assert.equal(secondaryCity.tools,12);assert.equal(secondaryCity.machinery,5);assert.equal(secondaryCity.furniture,12);assert.equal(secondaryCity.components,12);
assert.equal(secondaryCity.steel,7);assert.equal(secondaryCity.lumber,6);assert.equal(secondaryCity.fuel,10);assert.equal(secondaryCity.cement,8);
assert.equal(secondaryFlow.recipes.machinery.batches,5);
const chainCity=fresh("same-day-chain"),chainStats=stats(chainCity);
chainCity.iron=12;chainCity.coal=6;chainCity.timber=8;chainCity.oil=4;chainCity.stone=4;
const chain=industrialFlow(chainCity,chainStats,1,{extraction:0,processing:0,retail:0,dispatch:0,raw:{},recipes:{steel:6,lumber:4,fuel:2,cement:2,tools:2,machinery:2,furniture:2,components:2}});
assert.equal(chain.recipes.tools.batches,2);assert.equal(chain.recipes.machinery.batches,2);assert.equal(chain.recipes.furniture.batches,2);assert.equal(chain.recipes.components.batches,2);
assert.equal(chainCity.steel,0);assert.equal(chainCity.lumber,4);assert.equal(chainCity.fuel,2);assert.equal(chainCity.cement,2);
assert.equal(chainCity.tools,4);assert.equal(chainCity.machinery,2);assert.equal(chainCity.furniture,4);assert.equal(chainCity.components,4);
const limitedChain=fresh("limited-chain");limitedChain.steel=3;limitedChain.lumber=2;limitedChain.fuel=10;
const limitedFlow=industrialFlow(limitedChain,stats(limitedChain),1,{extraction:0,processing:0,retail:0,dispatch:0,recipes:{tools:2,machinery:2}});
assert.equal(limitedFlow.recipes.tools.batches,1);assert.equal(limitedFlow.recipes.machinery.batches,0);assert.equal(limitedChain.fuel,10);
assert.equal(migrate(JSON.parse(JSON.stringify(chainCity))).components,4);
assert.equal(place(secondaryCity,13,12,"bulldoze"),null);
assert.equal(stats(secondaryCity).recipeCapacity.machinery,undefined);
assert.equal(secondaryCity.machinery,5);
console.log("Secondary manufacturing, same-day primary chains, scarce input allocation, storage and saves passed");

const marketCity=fresh("local-consumption");
marketCity.pop=24;marketCity.citizens=Array.from({length:24},(_,i)=>({id:i+1,shoppingRoute:[id(12,12)],route:i%2===0?[id(12,12)]:null}));
marketCity.food=10;marketCity.furniture=5;marketCity.tools=5;marketCity.machinery=4;marketCity.fuel=6;marketCity.materials=12;
const market=localConsumption(marketCity,{industrialActivity:60},10);
assert.equal(market.products.food.need,6);assert.equal(market.products.food.sold,6);
assert.equal(market.products.furniture.sold,2);assert.equal(market.products.materials.sold,2);
assert.equal(market.retailUsed,10);
assert.equal(market.products.tools.sold,5);assert.equal(market.products.machinery.sold,2);assert.equal(market.products.fuel.sold,3);
assert.equal(marketCity.food,4);assert.equal(marketCity.materials,10);assert.equal(marketCity.fuel,3);
assert.equal(market.revenue,6*4+2*12+2*9+5*10+2*22+3*5);
marketCity.citizens=[];marketCity.food=20;
assert.equal(localConsumption(marketCity,{industrialActivity:0},10).products.food.sold,0);
assert.equal(marketCity.food,20);
const noStock=fresh("no-stock");noStock.pop=12;
const missingMarket=localConsumption(noStock,{industrialActivity:24},8);
assert.equal(missingMarket.products.food.unmet,3);
assert.equal(missingMarket.products.tools.unmet,2);assert.equal(missingMarket.revenue,0);
const boostCity=fresh("prefab-growth");for(const t of boostCity.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(boostCity,{x:12,y:12},{x:16,y:12},"road").error,null);
assert.equal(place(boostCity,12,11,"power"),null);assert.equal(place(boostCity,13,11,"water"),null);
assert.equal(buildArea(boostCity,{x:12,y:13},{x:14,y:13},"residential").error,null);
boostCity.components=2;growCity(boostCity);
assert.equal(stats(boostCity).homes,24);assert.equal(boostCity.components,0);assert.equal(boostCity.constructionComponentsUsed,2);
const boostSettlement=localConsumption(boostCity,{industrialActivity:0},0);assert.equal(boostSettlement.construction,2);assert.equal(boostCity.constructionComponentsUsed,0);
const saleCity=fresh("sale-integration");saleCity.pop=8;saleCity.citizens=Array.from({length:8},(_,i)=>({id:i,shoppingRoute:[id(12,12)]}));
saleCity.crops=4;saleCity.materials=10;
const soldFlow=industrialFlow(saleCity,stats(saleCity),1,{extraction:0,processing:0,retail:4,dispatch:0,raw:{},recipes:{food:2},industrialActivity:0},true);
assert.equal(soldFlow.recipes.food.produced.food,6);assert.equal(soldFlow.consumption.products.food.sold,2);assert.equal(soldFlow.sale,2);assert.equal(saleCity.food,4);assert.equal(soldFlow.consumption.revenue,26);
console.log("Local consumption, shared retail priority, industrial purchases, construction acceleration and revenue passed");


const balanceCity=fresh("market-forecast");
balanceCity.pop=24;balanceCity.citizens=Array.from({length:24},(_,i)=>({id:i+1,shoppingRoute:[id(12,12)],route:i%2===0?[id(12,12)]:null}));
balanceCity.iron=8;balanceCity.coal=2;balanceCity.timber=4;balanceCity.food=10;balanceCity.oil=100;balanceCity.constructionComponentsUsed=2;
const balanceStats=stats(balanceCity),balanceOps={extraction:0,processing:0,retail:3,dispatch:0,raw:{coal:0,oil:5},recipes:{steel:4,tools:2,lumber:2},industrialActivity:24};
const beforeBalance=JSON.stringify(balanceCity);
const forecast=marketBalance(balanceCity,balanceStats,balanceOps);
assert.equal(JSON.stringify(balanceCity),beforeBalance);
assert.equal(forecast.rows.coal.demand,4);assert.equal(forecast.rows.coal.used,2);assert.equal(forecast.rows.coal.status,"shortage");
assert.equal(forecast.rows.iron.status,"blocked");assert.equal(forecast.rows.steel.supply,4);assert.equal(forecast.rows.steel.used,4);
assert.equal(forecast.rows.food.demand,6);assert.equal(forecast.rows.food.used,3);assert.equal(forecast.rows.food.status,"blocked");
assert.equal(forecast.rows.oil.status,"full");assert.equal(forecast.rows.lumber.status,"surplus");
assert.equal(forecast.rows.tools.demand,2);assert.equal(forecast.rows.tools.used,2);assert.equal(forecast.constructionUsed,2);
assert.equal(Object.keys(forecast.rows).length,16);
assert.equal(Object.values(forecast.counts).reduce((n,v)=>n+v,0),16);
const actualBalance=JSON.parse(beforeBalance),actualFlow=industrialFlow(actualBalance,balanceStats,1,balanceOps,true);
for(const row of Object.values(forecast.rows)){assert.equal(row.projected,actualBalance[row.key]);assert.equal(row.stock+row.supply-row.used,row.projected);}
assert.equal(forecast.projectedRevenue,actualFlow.consumption.revenue);
assert.equal(marketBalance(fresh("empty-market")).rows.steel.status,"idle");
console.log("Supply-demand forecasts, nonmutation, stock conservation, shortages, blocked retail, surplus and full storage passed");

import {industryOverlay} from './overlays.mjs';
const diagnosticCity=fresh("industry-diagnostics");
for(const t of diagnosticCity.tiles){t.terrain="grass";t.elevation=0;}
diagnosticCity.money=20000;
assert.equal(buildArea(diagnosticCity,{x:12,y:12},{x:17,y:12},"road").error,null);
assert.equal(place(diagnosticCity,12,11,"steelmill"),null);
assert.equal(place(diagnosticCity,12,10,"blastfurnace",id(12,11)),null);
assert.equal(place(diagnosticCity,13,11,"sawmill"),null);
assert.equal(place(diagnosticCity,16,11,"power"),null);
assert.equal(place(diagnosticCity,17,11,"water"),null);
let di=industryDiagnostics(diagnosticCity);
assert.equal(di.cells.get(id(12,11)).status,"constrained");
assert.equal(di.chains.find(r=>r.key==="steel").nominal,8);
assert.equal(di.chains.find(r=>r.key==="steel").status,"constrained");
assert.equal(di.chains.find(r=>r.key==="fuel").status,"unbuilt");
diagnosticCity.iron=30;diagnosticCity.coal=2;diagnosticCity.timber=20;diagnosticCity.lumber=100;
diagnosticCity.citizens=[];let diagnosticWorker=1;
for(const [x,y,kind] of [[12,11,"steelmill"],[12,10,"blastfurnace"],[13,11,"sawmill"]])for(let i=0;i<catalog[kind].jobs;i++)diagnosticCity.citizens.push({id:diagnosticWorker++,job:id(x,y),route:[id(x,12)]});
const diagBefore=JSON.stringify(diagnosticCity);
di=industryDiagnostics(diagnosticCity);
assert.equal(JSON.stringify(diagnosticCity),diagBefore);
assert.equal(di.cells.get(id(12,11)).status,"inputs");
assert.equal(di.cells.get(id(12,10)).status,"inputs");
assert.equal(di.cells.get(id(13,11)).status,"storage");
assert.equal(di.cells.get(id(12,11)).forecast+di.cells.get(id(12,10)).forecast,2);
assert.equal(di.chains.find(r=>r.key==="steel").batches,2);
assert.equal(di.chains.find(r=>r.key==="steel").inputs.find(r=>r.item==="coal").limited,true);
assert.equal(industryOverlay(di).get(id(13,11)).level.key,"storage");
assert(inspectTile(diagnosticCity,12,11).rows.some(([k,v])=>k==="Production bottleneck"&&v.includes("Coal")));
assert.equal(place(diagnosticCity,13,12,"bulldoze"),null);
assert.equal(industryDiagnostics(diagnosticCity).cells.get(id(13,11)).status,"offline");
console.log("Industrial chain diagnostics, proportional pooled output, bottlenecks, inspector and overlay passed");

const ledgerCity=fresh("local-ledger");for(const t of ledgerCity.tiles){t.terrain="grass";t.elevation=0;}
ledgerCity.money=20000;
assert.equal(buildArea(ledgerCity,{x:12,y:12},{x:17,y:12},"road").error,null);
const mineLot=id(13,11),millLot=id(14,11),depotLot=id(15,11),yardLot=id(15,10);
ledgerCity.tiles[mineLot].geology.coal=100;
assert.equal(place(ledgerCity,13,11,"coalmine"),null);
assert.equal(place(ledgerCity,14,11,"steelmill"),null);
assert.equal(place(ledgerCity,15,11,"depot"),null);
assert.equal(place(ledgerCity,15,10,"bulkstorage",depotLot),null);
ledgerCity.coal=90;ledgerCity.iron=20;
let ledger=initializeInventories(ledgerCity);
assert.equal(ledger.totals.coal,90);assert.equal(ledger.cells.get(yardLot).stock.coal,80);assert.equal(ledger.cells.get(mineLot).stock.coal,10);
assert.equal(inventoryCapacity(ledgerCity.tiles[millLot]).coal,15);
assert.equal(transferInventory(ledgerCity,mineLot,millLot,"coal",6),6);
assert.equal(ledgerCity.coal,90);assert.equal(ledgerCity.tiles[millLot].inventory.coal,6);
assert.equal(transferInventory(ledgerCity,yardLot,millLot,"coal",20),9);
assert.equal(ledgerCity.tiles[millLot].inventory.coal,15);
assert.equal(transferInventory(ledgerCity,mineLot,millLot,"coal",2),0);
assert.equal(place(ledgerCity,13,12,"bulldoze"),null);
ledger=inventoryReport(ledgerCity);assert.equal(ledger.stranded.coal,90);assert.equal(ledger.available.coal,0);
assert.equal(transferInventory(ledgerCity,yardLot,millLot,"coal",1),0);
const isolatedForecast=marketBalance(ledgerCity,stats(ledgerCity),{extraction:0,processing:0,retail:0,dispatch:0,raw:{},recipes:{steel:2},industrialActivity:0});
assert.equal(isolatedForecast.rows.coal.stranded,90);assert.equal(isolatedForecast.rows.coal.projected,90);
assert.equal(isolatedForecast.recipeResults.steel.batches,0);
assert.equal(place(ledgerCity,13,12,"road"),null);
const ledgerOps={extraction:0,processing:0,retail:0,dispatch:0,raw:{coal:5},recipes:{steel:3},industrialActivity:0};
const ledgerForecast=marketBalance(ledgerCity,stats(ledgerCity),ledgerOps);
const settled=inventorySettlement(ledgerCity,stats(ledgerCity),1,ledgerOps);
assert.equal(settled.recipes.steel.batches,3);assert.equal(ledgerCity.coal,92);assert.equal(ledgerCity.iron,14);assert.equal(ledgerCity.steel,6);
assert.equal(ledgerCity.tiles[millLot].inventory.steel,6);
for(const row of Object.values(ledgerForecast.rows))assert.equal(row.projected,ledgerCity[row.key]);
const ledgerReload=migrate(JSON.parse(JSON.stringify(ledgerCity)));
assert.equal(ledgerReload.tiles[millLot].inventory.steel,6);assert.equal(ledgerReload.coal,92);
assert.equal(place(ledgerReload,14,11,"bulldoze"),null);
assert.equal(ledgerReload.stockReserve.steel,6);assert.equal(ledgerReload.steel,6);
assert.equal(ledgerReload.tiles[millLot].inventory,undefined);
console.log("Persistent facility inventories, migration, transfer limits, isolated stock, settlement conservation and demolition recovery passed");

import {roadTypes,roadClass,isRoadTool} from './traffic.mjs';
const hierarchy=fresh("road-hierarchy");
for(const t of hierarchy.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(hierarchy,{x:12,y:12},{x:16,y:12},"road").cost,60);
const initialRoadFunds=hierarchy.money;
assert.equal(buildArea(hierarchy,{x:12,y:12},{x:16,y:12},"street").cost,75);
assert.equal(hierarchy.money,initialRoadFunds-75);
assert.equal(roadCapacity(hierarchy,id(14,12)),6);
assert.equal(buildArea(hierarchy,{x:12,y:12},{x:16,y:12},"avenue").cost,125);
assert.equal(roadCapacity(hierarchy,id(14,12)),12);
assert.equal(buildArea(hierarchy,{x:12,y:12},{x:16,y:12},"road").cost,0);
assert.equal(roadClass(hierarchy.tiles[id(14,12)]),"avenue");
assert.equal(place(hierarchy,14,11,"road"),null);
assert.equal(roadCapacity(hierarchy,id(14,12)),8);
assert.equal(place(hierarchy,12,13,"home"),null);assert.equal(place(hierarchy,16,13,"shop"),null);
assert.deepEqual(roadRoute(hierarchy,id(12,13),id(16,13)),[12,13,14,15,16].map(x=>id(x,12)));
const fastCitizen={id:1,job:id(16,13),home:id(12,13),route:[12,13,14,15,16].map(x=>id(x,12))};
const ordinary=dailyRoutine(fastCitizen)[0],faster=dailyRoutine(fastCitizen,hierarchy)[0];
assert.equal(ordinary.end-ordinary.start,56);assert.equal(faster.end-faster.start,28);
assert.equal(inspectTile(hierarchy,14,12).title,"Avenue");
assert(inspectTile(hierarchy,14,12).rows.some(([k,v])=>k==="Maximum adjacent density"&&v==="High"));
const hierarchySave=migrate(JSON.parse(JSON.stringify(hierarchy)));
assert.equal(roadClass(hierarchySave.tiles[id(14,12)]),"avenue");
assert.equal(roadCapacity(hierarchySave,id(14,12)),8);
const fundsBeforeInvalid=hierarchy.money;
assert(buildArea(hierarchy,{x:12,y:12},{x:12,y:13},"avenue").error);
assert.equal(hierarchy.money,fundsBeforeInvalid);
assert.equal(place(hierarchy,14,12,"bulldoze"),null);assert.equal(hierarchy.tiles[id(14,12)].roadType,undefined);
assert.equal(roadRoute(hierarchy,id(12,13),id(16,13)),null);
console.log("Road hierarchy, upgrade costs, connectivity, intersection capacity, travel time and saves passed");

import {urbanOverlay} from './overlays.mjs';
const urbanCity=fresh("urban-density-quality");for(const t of urbanCity.tiles){t.terrain="grass";t.elevation=0;}
urbanCity.money=30000;
assert.equal(buildArea(urbanCity,{x:12,y:12},{x:18,y:12},"avenue").error,null);
assert.equal(place(urbanCity,12,11,"power"),null);assert.equal(place(urbanCity,13,11,"water"),null);
assert.equal(place(urbanCity,12,13,"home"),null);urbanCity.tiles[id(12,13)].zone="residential";
assert.equal(place(urbanCity,13,13,"mansion"),null);urbanCity.tiles[id(13,13)].zone="residential";
assert.equal(place(urbanCity,14,13,"budgettower"),null);
assert.equal(place(urbanCity,15,13,"offices"),null);
assert.equal(place(urbanCity,16,13,"supermarket"),null);
assert.equal(catalog.mansion.people,4);assert.equal(catalog.budgettower.people,64);
assert.equal(catalog.mansion.density,1);assert.equal(catalog.budgettower.quality,1);
assert.equal(catalog.offices.retail,0);assert(catalog.supermarket.retail>0);
assert.equal(urbanTier("residential",3,1),"budgettower");assert.equal(urbanTier("commercial",2,2),"offices");
assert.equal(densityCeiling(urbanCity,id(12,13)),3);
assert.equal(qualityTarget({landValue:85,wellbeing:80,green:.6,safety:1}),3);
assert.equal(qualityTarget({landValue:80,wellbeing:80,green:0,safety:1}),1);
let uStats=stats(urbanCity);
assert.equal(uStats.homes,80);assert.equal(uStats.commerceJobs,34);assert.equal(uStats.shops,1);
urbanCity.pop=12;syncCitizens(urbanCity);
assert(urbanCity.citizens.every(c=>c.shop===id(16,13)||c.shop===null));
assert.equal(urbanOverlay(urbanCity,catalog,"density").get(id(14,13)).level.key,"high");
assert.equal(urbanOverlay(urbanCity,catalog,"quality").get(id(14,13)).level.key,"economy");
assert.equal(urbanOverlay(urbanCity,catalog,"quality").get(id(13,13)).level.key,"premium");
assert(inspectTile(urbanCity,13,13).rows.some(([k,v])=>k==="Building quality"&&v==="Premium"));
assert(inspectTile(urbanCity,15,13).rows.some(([k,v])=>k==="Business type"&&v==="Office"));
const evo=fresh("urban-evolution");for(const t of evo.tiles){t.terrain="grass";t.elevation=0;}
evo.money=20000;
assert.equal(buildArea(evo,{x:12,y:12},{x:17,y:12},"street").error,null);
assert.equal(place(evo,12,11,"power"),null);assert.equal(place(evo,13,11,"water"),null);
assert.equal(place(evo,12,13,"home"),null);evo.tiles[id(12,13)].zone="residential";
assert.equal(place(evo,13,13,"offices"),null);
evo.pop=12;syncCitizens(evo);
let evoStats=stats(evo);const n=evoStats.neighborhood.cells.get(id(12,13));
Object.assign(n,{landValue:50,wellbeing:50,service:1,green:0,safety:0});
assert.equal(urbanUpgrade(evo,id(12,13),evoStats),"budgetflats");
evo.tiles[id(12,12)].roadType="road";
assert.equal(urbanUpgrade(evo,id(12,13),evoStats),null);
evo.tiles[id(12,12)].roadType="street";
Object.assign(n,{landValue:90,wellbeing:90,green:.8,safety:1});
assert.equal(urbanUpgrade(evo,id(12,13),evoStats),"budgetflats"); // quality upgrade would displace residents
evo.pop=4;syncCitizens(evo);
evoStats=stats(evo);Object.assign(evoStats.neighborhood.cells.get(id(12,13)),{landValue:90,wellbeing:90,green:.8,safety:1,service:1});
assert.equal(urbanUpgrade(evo,id(12,13),evoStats),null); // no affluent demand yet
for(const c of evo.citizens){c.averageIncome=12;c.savings=60;}
assert.equal(urbanUpgrade(evo,id(12,13),evoStats),"townhouse");
const restoredUrban=migrate(JSON.parse(JSON.stringify(urbanCity)));
assert.equal(restoredUrban.tiles[id(14,13)].kind,"budgettower");assert.equal(stats(restoredUrban).homes,80);
console.log("Independent urban density and quality, residential capacity, retail versus offices, road-gated redevelopment and save compatibility passed");

const industrialUrban=fresh("industrial-density");
for(const t of industrialUrban.tiles){t.terrain="grass";t.elevation=0;}
industrialUrban.money=30000;
assert.equal(buildArea(industrialUrban,{x:12,y:12},{x:18,y:12},"avenue").error,null);
assert.equal(place(industrialUrban,12,11,"power"),null);
assert.equal(place(industrialUrban,13,11,"water"),null);
assert.equal(place(industrialUrban,14,11,"industrialhall"),null);
const iRoot=id(14,11),iModule=id(14,10);
assert.equal(place(industrialUrban,14,10,"processor",iRoot),null);
assert.equal(moduleOwner(industrialUrban,iModule),iRoot);
assert.equal(moduleOptions(industrialUrban,iRoot).find(o=>o.kind==="processor").processing,4);
assert.equal(stats(industrialUrban).processing,16);
assert.equal(stats(industrialUrban).industrialJobs,24);
assert.equal(catalog.precisionworkshop.density,1);assert.equal(catalog.precisionworkshop.quality,3);
assert.equal(catalog.industrialcomplex.density,3);assert.equal(catalog.industrialcomplex.quality,1);
assert.equal(catalog.advancedcomplex.processing,40);
assert.equal(urbanTier("industrial",3,3),"advancedcomplex");
assert.equal(urbanOverlay(industrialUrban,catalog,"density").get(iRoot).level.key,"medium");
assert.equal(qualityTarget({service:1,traffic:0,accessScore:1,safety:1,landValue:75},"industrial"),3);
assert.equal(qualityTarget({service:.5,traffic:0,accessScore:1,safety:1,landValue:90},"industrial"),1);
assert(inspectTile(industrialUrban,14,11).rows.some(([k,v])=>k==="Technology level"&&v==="Basic"));
assert.equal(place(industrialUrban,14,11,"bulldoze"),"Remove modules first");
industrialUrban.tiles[iRoot].zone="industrial";
let iStats=stats(industrialUrban);
Object.assign(iStats.neighborhood.cells.get(iRoot),{service:1,traffic:0,accessScore:1,safety:1,landValue:75});
assert.equal(urbanUpgrade(industrialUrban,iRoot,iStats),null); // no qualified workforce
industrialUrban.citizens=Array.from({length:4},(_,i)=>({id:i+1,worker:true,qualification:1,home:null,job:null,route:null}));industrialUrban.pop=4;
assert.equal(urbanUpgrade(industrialUrban,iRoot,iStats),"modernplant");
industrialUrban.citizens=[];industrialUrban.pop=0;
const restoredIndustrial=migrate(JSON.parse(JSON.stringify(industrialUrban)));
assert.equal(moduleOwner(restoredIndustrial,iModule),iRoot);
assert.equal(stats(restoredIndustrial).processing,16);
assert.equal(facilityLayout(restoredIndustrial).cells.get(iModule).root,iRoot);
console.log("Industrial density and technology, factory module compatibility, capacity, upgrade eligibility and saves passed");

const lotCity=fresh("merged-lots");for(const t of lotCity.tiles){t.terrain="grass";t.elevation=0;}
lotCity.money=30000;
assert.equal(buildArea(lotCity,{x:12,y:12},{x:18,y:12},"avenue").error,null);
assert.equal(buildArea(lotCity,{x:12,y:13},{x:13,y:14},"residential").error,null);
const mansionRoot=id(12,13),mansionFar=id(13,14);
lotCity.tiles[mansionRoot].kind="mansion";
assert.equal(urbanLotPlan(lotCity,mansionRoot,"mansion").length,4);
assert.equal(claimUrbanLots(lotCity,mansionRoot,"mansion").length,4);
assert.equal(urbanRoot(lotCity,mansionFar),mansionRoot);
assert.equal(urbanBounds(lotCity,mansionFar).width,2);
assert.equal(urbanBounds(lotCity,mansionFar).height,2);
assert.equal(stats(lotCity).homes,4);
assert.equal(growthSummary(lotCity).zones.residential.built,4);
assert.equal(inspectTile(lotCity,13,14).title,"Mansion");
assert(inspectTile(lotCity,13,14).rows.some(([k,v])=>k==="Building footprint"&&v==="2 × 2 (4 tiles)"));
assert.equal(place(lotCity,13,14,"park"),"Tile unavailable");
assert(plan(lotCity,{x:13,y:14},{x:13,y:14},"commercial").error);
assert(plan(lotCity,{x:13,y:14},{x:13,y:14},"road").error);
assert.equal(urbanOverlay(lotCity,catalog,"quality").get(mansionFar).level.key,"premium");
assert.equal(buildArea(lotCity,{x:15,y:13},{x:16,y:13},"commercial").error,null);
const marketRoot=id(15,13);lotCity.tiles[marketRoot].kind="supermarket";
assert.equal(claimUrbanLots(lotCity,marketRoot,"supermarket").length,2);
assert.equal(stats(lotCity).commerceJobs,10);assert.equal(stats(lotCity).shops,1);
let lotReload=migrate(JSON.parse(JSON.stringify(lotCity)));
assert.equal(urbanLots(lotReload,mansionFar).length,4);
assert.equal(stats(lotReload).homes,4);
assert.equal(place(lotReload,13,14,"bulldoze"),null);
assert.equal(urbanRoot(lotReload,mansionFar),null);
assert.equal(lotReload.tiles[mansionRoot].kind,null);
assert.equal(lotReload.tiles[mansionFar].zone,null);
assert.equal(stats(lotReload).homes,0);
const cliff=fresh("slope-lots");for(const t of cliff.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(buildArea(cliff,{x:12,y:13},{x:13,y:14},"residential").error,null);
cliff.tiles[id(13,13)].elevation=1;cliff.tiles[id(13,14)].terrain="water";cliff.tiles[id(12,14)].kind="park";
cliff.tiles[mansionRoot].kind="mansion";
assert.equal(claimUrbanLots(cliff,mansionRoot,"mansion").length,1);
assert.equal(cliff.tiles[id(12,14)].kind,"park");
console.log("Rectangular multi-parcel buildings, single capacity, reserved zoning, inspection, demolition, overlays and migration passed");

import {conditionOverlay} from './overlays.mjs';
const decayCity=fresh("urban-lifecycle");for(const t of decayCity.tiles){t.terrain="grass";t.elevation=0;}
decayCity.money=30000;
assert.equal(buildArea(decayCity,{x:12,y:12},{x:18,y:12},"street").error,null);
assert.equal(place(decayCity,12,11,"power"),null);assert.equal(place(decayCity,13,11,"water"),null);
assert.equal(buildArea(decayCity,{x:15,y:13},{x:16,y:14},"residential").error,null);
const decayRoot=id(15,13),decayFar=id(16,14);
decayCity.tiles[decayRoot].kind="mansion";claimUrbanLots(decayCity,decayRoot,"mansion");
decayCity.pop=4;syncCitizens(decayCity);
assert.equal(stats(decayCity).homes,4);
assert.equal(place(decayCity,14,12,"bulldoze"),null);
assert(urbanStress(decayCity,decayRoot).includes("No road access"));
for(let day=0;day<2;day++)settleUrbanLifecycle(decayCity);
assert.equal(urbanCondition(decayCity.tiles[decayRoot]),100);
settleUrbanLifecycle(decayCity);
assert.equal(urbanCondition(decayCity.tiles[decayRoot]),75);
assert.equal(conditionOverlay(decayCity,catalog).get(decayFar).level.key,"wear");
for(let day=0;day<3;day++)settleUrbanLifecycle(decayCity);
assert.equal(decayCity.tiles[decayRoot].abandoned,true);
assert.equal(stats(decayCity).abandoned,1);assert.equal(stats(decayCity).homes,0);
assert.equal(urbanLots(decayCity,decayFar).length,4);
assert.equal(inspectTile(decayCity,16,14).status,"Abandoned · awaiting recovery");
assert.equal(conditionOverlay(decayCity,catalog).get(decayFar).level.key,"abandoned");
assert.equal(place(decayCity,14,12,"street"),null);
assert.equal(canReopen(decayCity,decayRoot),true);
settleUrbanLifecycle(decayCity);settleUrbanLifecycle(decayCity);
assert.equal(decayCity.tiles[decayRoot].abandoned,true);
const decaySaved=migrate(JSON.parse(JSON.stringify(decayCity)));
assert.equal(decaySaved.tiles[decayRoot].recoveryDays,2);
assert.equal(settleUrbanLifecycle(decaySaved).reopened,1);
assert.equal(stats(decaySaved).homes,4);assert.equal(urbanCondition(decaySaved.tiles[decayRoot]),60);
settleUrbanLifecycle(decaySaved);settleUrbanLifecycle(decaySaved);
assert.equal(urbanCondition(decaySaved.tiles[decayRoot]),100);
const closedFactory=fresh("closed-complex");for(const t of closedFactory.tiles){t.terrain="grass";t.elevation=0;}
closedFactory.money=20000;
assert.equal(buildArea(closedFactory,{x:12,y:12},{x:17,y:12},"road").error,null);
assert.equal(place(closedFactory,12,11,"power"),null);assert.equal(place(closedFactory,13,11,"water"),null);
assert.equal(place(closedFactory,15,11,"factory"),null);const closedRoot=id(15,11),closedModule=id(15,10);
closedFactory.tiles[closedRoot].zone="industrial";assert.equal(place(closedFactory,15,10,"processor",closedRoot),null);
initializeInventories(closedFactory);closedFactory.tiles[closedRoot].inventory.materials=5;closedFactory.tiles[closedRoot].abandoned=true;closedFactory.tiles[closedRoot].condition=0;
assert.equal(closedBuilding(closedFactory,closedModule),true);
assert.equal(stats(closedFactory).processing,0);
assert.equal(inventoryReport(closedFactory).stranded.materials,5);
assert.equal(stats(closedFactory).utilities.cells.has(closedModule),false);
assert.equal(moduleOwner(closedFactory,closedModule),closedRoot);
assert.equal(canReopen(closedFactory,closedRoot),false); // no workforce
assert.equal(place(closedFactory,15,11,"bulldoze"),"Remove modules first");
console.log("Daily urban deterioration, grace period, abandonment, reopening, saved recovery and modular closure passed");

const styleCity=fresh("urban-art");for(const t of styleCity.tiles){t.terrain="grass";t.elevation=0;}
styleCity.money=30000;
assert.equal(buildArea(styleCity,{x:12,y:12},{x:20,y:12},"avenue").error,null);
for(let x=12;x<=20;x++)assert.equal(place(styleCity,x,13,"home"),null);
const styles=Array.from({length:9},(_,i)=>urbanAppearance(styleCity,id(12+i,13)));
assert.equal(new Set(styles.map(a=>a.variant)).size,3);
assert.equal(new Set(styles.map(a=>a.roof)).size,3);
const styleBefore=urbanAppearance(styleCity,id(12,13));
styleCity.day=12;styleCity.minute=960;
assert.deepEqual(urbanAppearance(styleCity,id(12,13)),styleBefore);
const styleReload=migrate(JSON.parse(JSON.stringify(styleCity)));
assert.deepEqual(urbanAppearance(styleReload,id(12,13)),styleBefore);
styleCity.tiles[id(12,13)].zone="residential";styleCity.tiles[id(12,13)].condition=25;
assert.equal(urbanAppearance(styleCity,id(12,13)).condition,25);
styleCity.tiles[id(12,13)].abandoned=true;
assert.equal(urbanAppearance(styleCity,id(12,13)).closed,true);
assert.equal(urbanAppearance(styleCity,id(12,13)).variant,styleBefore.variant);
assert.equal(urbanAppearance(styleCity,id(12,12)),null);
assert.equal(urbanAppearance(lotCity,mansionFar).style,urbanAppearance(lotCity,mansionRoot).style);
assert(inspectTile(styleCity,12,13).rows.some(([k,v])=>k==="Architecture"&&v===styleBefore.style));
console.log("Deterministic architecture, visual variation, condition, multi-lot style identity and save stability passed");

import {residentWealthOverlay} from './overlays.mjs';
const socialCity=fresh("personal-economy");for(const t of socialCity.tiles){t.terrain="grass";t.elevation=0;}
socialCity.money=30000;
assert.equal(buildArea(socialCity,{x:12,y:12},{x:18,y:12},"road").error,null);
assert.equal(place(socialCity,12,11,"power"),null);assert.equal(place(socialCity,13,11,"water"),null);
assert.equal(place(socialCity,12,13,"home"),null);assert.equal(place(socialCity,13,13,"officetower"),null);
assert.equal(place(socialCity,14,13,"shop"),null);
const socialHome=id(12,13),socialOffice=id(13,13),socialShop=id(14,13),socialRoute=[id(12,12),id(13,12)];
socialCity.citizens=[
 {id:1,home:socialHome,worker:true,job:socialOffice,route:socialRoute},
 {id:2,home:socialHome,worker:false,job:null,route:null},
 {id:3,home:socialHome,worker:true,job:socialShop,route:socialRoute},
 {id:4,home:socialHome,worker:false,job:null,route:null}
];socialCity.pop=4;
const cashSocial=socialCity.money;
assert.equal(jobWage("officetower"),46);assert.equal(jobWage("shop"),16);assert.equal(jobWage("home"),0);
const daySocial=settleCitizenEconomy(socialCity);
assert.equal(daySocial.wages,62);assert.equal(daySocial.income,62);
assert.equal(daySocial.expenses,24);assert.equal(daySocial.savings,98);
assert.equal(socialCity.money,cashSocial);
assert.equal(socialCity.citizens[0].income,23);assert.equal(socialCity.citizens[1].income,23);
assert.equal(socialCity.citizens[2].income,8);assert.equal(socialCity.citizens[3].income,8);
for(let i=0;i<12;i++)settleCitizenEconomy(socialCity);
assert.equal(citizenClass(socialCity.citizens[0]),"high");assert.equal(citizenClass(socialCity.citizens[1]),"high");
assert.equal(citizenClass(socialCity.citizens[2]),"low"); // moving-average income is just below the middle threshold
assert.equal(citizenEconomySummary(socialCity).classes.high,2);
assert.equal(residentWealthOverlay(socialCity,catalog).get(socialHome).level.key,"mixed");
assert(inspectTile(socialCity,12,13).rows.some(([k,v])=>k==="Resident income classes"&&v.includes("2 high")));
const personalSaved=migrate(JSON.parse(JSON.stringify(socialCity)));
assert.equal(personalSaved.citizens[0].savings,socialCity.citizens[0].savings);
assert.equal(personalSaved.citizens[0].averageIncome,socialCity.citizens[0].averageIncome);
const noIncome={...socialCity,citizens:[{id:99,home:socialHome,worker:true,job:null,savings:3,averageIncome:20}],pop:1};
const shortage=settleCitizenEconomy(noIncome);
assert.equal(shortage.savings,0);assert.equal(shortage.expenses,3);assert.equal(shortage.unmet,4);
assert.equal(shortage.financialStress,1);assert.equal(citizenClass(noIncome.citizens[0]),"low");
assert.equal(normalizeCitizenEconomy({savings:-50,averageIncome:Infinity}).savings,0);
assert.equal(citizenClass({averageIncome:12,savings:50}),"middle");
assert.equal(citizenClass({averageIncome:20,savings:150}),"high");
assert.equal(citizenClass({averageIncome:20,savings:1}),"low");
console.log("Personal wages, dependent support, balance conservation, income classes, savings migration and financial stress passed");

assert.equal(housingUnits("mansion"),1);assert.equal(housingUnits("budgettower"),32);
assert.equal(housingRent("home"),2);assert.equal(housingRent("mansion"),12);
const familyCity=fresh("households");
for(const t of familyCity.tiles){t.terrain="grass";t.elevation=0;}familyCity.money=30000;
assert.equal(buildArea(familyCity,{x:12,y:12},{x:18,y:12},"road").error,null);
assert.equal(place(familyCity,12,11,"power"),null);
assert.equal(place(familyCity,13,11,"water"),null);
assert.equal(place(familyCity,12,13,"home"),null);
assert.equal(place(familyCity,13,13,"mansion"),null);
assert.equal(place(familyCity,14,13,"home"),null);
const modest=id(12,13),villa=id(13,13),other=id(14,13);
familyCity.citizens=[
 {id:1,worker:true,home:null,savings:200,averageIncome:20},
 {id:2,worker:false,home:null,savings:150,averageIncome:20},
 {id:3,worker:true,home:null,savings:15,averageIncome:0},
 {id:4,worker:false,home:null,savings:15,averageIncome:0}
];familyCity.pop=4;syncCitizens(familyCity);
assert.equal(familyCity.citizens[0].home,villa);assert.equal(familyCity.citizens[1].home,villa);
assert.equal(familyCity.citizens[0].householdId,familyCity.citizens[1].householdId);
assert.equal(familyCity.citizens[2].home,familyCity.citizens[3].home);
assert(familyCity.citizens[2].home!==villa);
assert.equal(householdSummary(familyCity).households,2);
const familyIds=familyCity.citizens.map(c=>c.householdId);
syncCitizens(familyCity);assert.deepEqual(familyCity.citizens.map(c=>c.householdId),familyIds);
const familyReload=migrate(JSON.parse(JSON.stringify(familyCity)));
assert.deepEqual(familyReload.citizens.map(c=>c.householdId),familyIds);
assert.equal(householdSummary(familyReload).homes.get(villa).households,1);
const oldSavings=familyReload.citizens.reduce((n,c)=>n+c.savings,0),oldTreasury=familyReload.money;
const settledFamily=settleCitizenEconomy(familyReload);
assert.equal(settledFamily.savings,oldSavings+settledFamily.wages-settledFamily.expenses);
assert.equal(familyReload.money,oldTreasury);
assert.equal(householdSummary(familyReload).rentDue,14);
assert(inspectTile(familyReload,13,13).rows.some(([k,v])=>k==="Households"&&v==="1 / 1"));
assert.equal(place(familyReload,13,13,"bulldoze"),null);
assert.equal(familyReload.citizens[0].home,familyReload.citizens[1].home);
assert(familyReload.citizens[0].home!==villa);
console.log("Persistent households, rent, affordability, dwelling limits, joint relocation and balance conservation passed");

const laborCity=fresh("qualified-jobs");
for(const t of laborCity.tiles){t.terrain="grass";t.elevation=0;}
laborCity.money=30000;
assert.equal(buildArea(laborCity,{x:12,y:12},{x:18,y:12},"road").error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"budgettower"],[14,13,"officetower"],[15,13,"factory"]])assert.equal(place(laborCity,x,y,kind),null);
const laborHome=id(12,13),laborOffice=id(14,13),laborFactory=id(15,13);
assert.deepEqual(jobRoles("factory"),{operational:12,technical:0,professional:0});
assert.equal(Object.values(jobRoles("officetower")).reduce((n,v)=>n+v,0),catalog.officetower.jobs);
assert(roleWage("officetower","professional")>roleWage("officetower","operational"));
laborCity.citizens=Array.from({length:12},(_,i)=>({id:i+1,worker:true,home:laborHome,qualification:i<2?2:i<5?1:0}));
laborCity.pop=12;syncCitizens(laborCity);
let marketLabor=laborMarket(laborCity);
assert.equal(marketLabor.qualifications.professional,2);
assert.equal(marketLabor.rows.get(laborOffice).filled.professional,2);
assert.equal(marketLabor.totals.professional.vacant,26);
assert(laborCity.citizens.every(c=>!c.jobRole||laborRoles.indexOf(c.jobRole)<=c.qualification));
assert.equal(Object.values(marketLabor.totals).reduce((n,r)=>n+r.filled,0),citizenSummary(laborCity).employed);
const worker= laborCity.citizens.find(c=>c.qualification===0&&c.job!==null);
worker.experience=9;settleCitizenEconomy(laborCity);
assert.equal(worker.qualification,1);
assert.equal(worker.experience,10);
const career= laborCity.citizens.find(c=>c.qualification===2);
career.job=laborFactory;career.jobRole="operational";career.lastJobChangeDay=0;
laborCity.day=1;syncCitizens(laborCity);
assert.equal(career.job,laborFactory);
laborCity.day=4;syncCitizens(laborCity);
assert.equal(career.job,laborOffice);assert.equal(career.jobRole,"professional");
assert.equal(career.lastJobChangeDay,4);
const laborReload=migrate(JSON.parse(JSON.stringify(laborCity)));
assert.equal(laborReload.citizens.find(c=>c.id===career.id).qualification,2);
assert.equal(laborReload.citizens.find(c=>c.id===career.id).jobRole,"professional");
assert(inspectTile(laborCity,14,13).rows.some(([k,v])=>k==="Professional jobs"&&v.includes("/ 28")));
assert.equal(normalizeQualification({id:1,qualification:7,experience:-1}).qualification,2);
console.log("Qualified job slots, role wages, vacancy counts, experience, career mobility and save compatibility passed");

const tradeCity=fresh("household-trade");for(const t of tradeCity.tiles){t.terrain="grass";t.elevation=0;}
tradeCity.money=30000;tradeCity.day=0;
assert.equal(buildArea(tradeCity,{x:12,y:12},{x:18,y:12},"road").error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"home"],[14,13,"shop"],[15,13,"boutique"]])assert.equal(place(tradeCity,x,y,kind),null);
const tradeHome=id(12,13),tradeShop=id(14,13),tradePremium=id(15,13);
const tradeResident=(id0,householdId,savings,averageIncome,shop=tradeShop)=>({id:id0,householdId,home:tradeHome,savings,averageIncome,shop,shoppingRoute:[id(12,12)],worker:false});
tradeCity.citizens=[tradeResident(1,12,2,0),tradeResident(2,12,1,0),tradeResident(3,6,40,10),tradeResident(4,6,40,10),tradeResident(5,3,200,20,tradePremium),tradeResident(6,3,200,20,tradePremium)];
tradeCity.pop=6;tradeCity.food=10;tradeCity.furniture=10;
assert.equal(householdClass(tradeCity.citizens.slice(4)),"high");
const tradeOps={extraction:0,processing:0,retail:4,dispatch:0,retailSites:{[tradeShop]:2,[tradePremium]:2},raw:{},recipes:{},industrialActivity:0};
const tradeBefore=JSON.stringify(tradeCity);
const tradePlan=householdShopping(tradeCity,tradeOps,4);
assert.equal(JSON.stringify(tradeCity),tradeBefore);
assert.equal(tradePlan.products.food.need,3);assert.equal(tradePlan.products.food.sold,2);assert.equal(tradePlan.products.food.budget,1);
assert.equal(tradePlan.products.furniture.need,3);assert.equal(tradePlan.products.furniture.sold,2);assert.equal(tradePlan.products.furniture.budget,1);
assert.equal(tradePlan.spending,32);assert.equal(tradePlan.classes.high.spending,16);
assert.equal(tradePlan.stores[tradePremium].spending,16);
const tradeLimited=householdShopping(tradeCity,{...tradeOps,retailSites:{[tradeShop]:1,[tradePremium]:0}},4);
assert.equal(tradeLimited.products.food.sold,1);assert.equal(tradeLimited.products.food.capacity,1);assert.equal(tradeLimited.products.furniture.sold,0);
const noAccess={...tradeCity,citizens:tradeCity.citizens.map(c=>({...c,shoppingRoute:null}))};
assert.equal(householdShopping(noAccess,tradeOps,4).products.food.access,2);
const noGoods={...tradeCity,food:0,furniture:0};
assert.equal(householdShopping(noGoods,tradeOps,4).products.food.stock,2);
initializeInventories(tradeCity);
const tradeCash=tradeCity.citizens.reduce((sum,c)=>sum+c.savings,0);
const tradeStats=stats(tradeCity),tradeForecast=marketBalance(tradeCity,tradeStats,tradeOps);
assert.equal(tradeForecast.householdTrade.spending,32);
assert.equal(tradeCity.citizens.reduce((sum,c)=>sum+c.savings,0),tradeCash);
const tradeSettled=inventorySettlement(tradeCity,tradeStats,1,tradeOps);
assert.equal(tradeSettled.consumption.householdTrade.spending,32);
assert.equal(tradeCity.citizens.reduce((sum,c)=>sum+c.savings,0),tradeCash-32);
assert.equal(tradeCity.food,8);assert.equal(tradeCity.furniture,8);
assert.equal(tradeForecast.rows.food.projected,tradeCity.food);
assert.equal(tradeForecast.rows.furniture.projected,tradeCity.furniture);
assert.equal(tradeSettled.consumption.retailUsed,4);
assert.equal(tradeSettled.consumption.revenue,32);
console.log("Income-based household shopping, food priority, cash conservation, store throughput, unmet causes and forecast purity passed");

const migrationCity=fresh("household-migration");for(const t of migrationCity.tiles){t.terrain="grass";t.elevation=0;}migrationCity.money=30000;
assert.equal(buildArea(migrationCity,{x:12,y:12},{x:18,y:12},"road").error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"home"],[13,13,"mansion"],[14,13,"factory"]])assert.equal(place(migrationCity,x,y,kind),null);
const moveFrom=id(12,13),moveTo=id(13,13);
assert(migrationReport(migrationCity).arrivalCapacity>0);
migrationCity.citizens=[{id:1,householdId:1,worker:true,home:moveFrom,savings:150,averageIncome:20},{id:2,householdId:1,worker:false,home:moveFrom,savings:150,averageIncome:20}];migrationCity.pop=2;
syncCitizens(migrationCity);migrationCity.day=4;
let moveStats=stats(migrationCity);
Object.assign(moveStats.neighborhood.cells.get(moveFrom),{wellbeing:55,service:1});
Object.assign(moveStats.neighborhood.cells.get(moveTo),{wellbeing:90,service:1});
assert.equal(settleMigration(migrationCity,moveStats).moves,1);
assert(migrationCity.citizens.every(c=>c.home===moveTo&&c.householdId===1));
assert.equal(migrationLedger(migrationCity).moves,1);
const movedReload=migrate(JSON.parse(JSON.stringify(migrationCity)));
assert(movedReload.citizens.every(c=>c.lastMoveDay===4&&c.householdId===1));
assert.equal(movedReload.migration.moves,1);
const recoveryCity=migrate(JSON.parse(JSON.stringify(movedReload)));
recoveryCity.day=8;
for(const c of recoveryCity.citizens){c.savings=0;c.averageIncome=0;c.rentDue=6;c.rentPaid=0;c.unmetExpenses=5;}
const recoveryStats=stats(recoveryCity);
assert.equal(settleMigration(recoveryCity,recoveryStats).moves,1);
assert(recoveryCity.citizens.every(c=>c.home===moveFrom&&c.householdId===1));
for(const c of movedReload.citizens){c.savings=0;c.averageIncome=0;c.unmetExpenses=5;}
let severe=stats(movedReload);
Object.assign(severe.neighborhood.cells.get(moveTo),{service:0,wellbeing:10});
Object.assign(severe.neighborhood.cells.get(moveFrom),{service:0,wellbeing:10});
for(let i=0;i<6;i++){movedReload.day++;settleMigration(movedReload,severe);assert.equal(movedReload.pop,2);}
movedReload.day++;assert.equal(settleMigration(movedReload,severe).departures,2);
assert.equal(movedReload.pop,0);assert.equal(movedReload.migration.departures,2);
assert.equal(movedReload.migration.reasons.Utilities,2);
const noHomes=fresh("no-immigration");assert.equal(migrationReport(noHomes).arrivalCapacity,0);
console.log("Migration opportunity, household mobility, persistent stress, whole-family departures and save compatibility passed");

const segmentCity=fresh("tier-demand");for(const t of segmentCity.tiles){t.terrain="grass";t.elevation=0;}segmentCity.money=30000;
assert.equal(buildArea(segmentCity,{x:12,y:12},{x:20,y:12},"avenue").error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"budgettower"]])assert.equal(place(segmentCity,x,y,kind),null);
const segmentHome=id(12,13),segmentLot=id(13,13);
assert.equal(buildArea(segmentCity,{x:13,y:13},{x:13,y:13},"residential").error,null);
const initialSegments=demandByTier(segmentCity);
assert.equal(initialSegments.segments.residential[2].pressure,0);
assert.equal(initialSegments.segments.industrial[2].pressure,0);
segmentCity.citizens=Array.from({length:8},(_,i)=>({id:i+1,householdId:Math.floor(i/2)+1,home:segmentHome,worker:i%2===0,qualification:2,savings:200,averageIncome:24}));
segmentCity.pop=8;
let segmentStats=stats(segmentCity);
let segments=demandByTier(segmentCity,segmentStats);
assert.equal(segments.segments.residential[2].wanted,8);
assert.equal(segments.segments.residential[2].pressure,40);
assert(segments.segments.industrial[2].pressure>0);
assert(segments.segments.commercial[2].pressure>0);
assert.equal(segments.totals.residential,Math.max(...segments.segments.residential.map(r=>r.pressure)));
assert.equal(segments.segments.residential[0].supply,64);
Object.assign(segmentStats.neighborhood.cells.get(segmentLot),{service:1,landValue:95,wellbeing:90,green:1,safety:1});
assert.equal(preferredUrbanKind(segmentCity,segmentLot,segmentStats,segments),"mansion");
Object.assign(segmentStats.neighborhood.cells.get(segmentLot),{green:0,safety:0});
assert.equal(preferredUrbanKind(segmentCity,segmentLot,segmentStats,segments),null);
assert.equal(place(segmentCity,14,13,"luxurytower"),null);
segments=demandByTier(segmentCity);
assert.equal(segments.segments.residential[2].pressure,0);
assert.equal(segments.segments.residential[2].supply,32);
const segmentSnapshot=JSON.stringify(segmentCity);demandByTier(segmentCity);assert.equal(JSON.stringify(segmentCity),segmentSnapshot);
console.log("Independent RCI market segments, affordability, qualified labor, local quality limits and demand saturation passed");

const fiscal=fresh("tax-policy");for(const t of fiscal.tiles){t.terrain="grass";t.elevation=0;}fiscal.money=30000;
assert.equal(buildArea(fiscal,{x:12,y:12},{x:18,y:12},"road").error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"home"],[14,13,"shop"],[15,13,"factory"]])assert.equal(place(fiscal,x,y,kind),null);
assert.deepEqual(taxRates(fiscal),{residential:10,commercial:10,industrial:10});
assert.equal(setTaxRate(fiscal,"unknown",10),false);
assert.equal(setTaxRate(fiscal,"industrial",100),true);assert.equal(taxRates(fiscal).industrial,25);
assert.equal(setTaxRate(fiscal,"industrial",10),true);
const normalDemand=demandByTier(fiscal).segments.residential[0].pressure;
const normalMigration=migrationReport(fiscal).arrivalCapacity;
assert.equal(setTaxRate(fiscal,"residential",25),true);
assert(demandByTier(fiscal).segments.residential[0].pressure<normalDemand);
assert(migrationReport(fiscal).arrivalCapacity<normalMigration);
assert.equal(taxPressure(10),1);
const fiscalHome=id(12,13),fiscalShop=id(14,13),fiscalFactory=id(15,13);
fiscal.citizens=[{id:1,householdId:1,home:fiscalHome,worker:true,job:fiscalShop,jobRole:"operational",route:[id(12,12)],savings:50},{id:2,householdId:1,home:fiscalHome,worker:false,job:null,savings:50},{id:3,householdId:2,home:fiscalHome,worker:true,job:fiscalFactory,jobRole:"operational",route:[id(12,12)],savings:50}];fiscal.pop=3;
const fiscBefore=fiscal.citizens.reduce((n,c)=>n+c.savings,0),fiscCash=fiscal.money;
const fiscalPeople=settleCitizenEconomy(fiscal,stats(fiscal),1,taxRates(fiscal));
assert.equal(fiscalPeople.incomeTax,8);assert.equal(fiscalPeople.income,26);
assert.equal(fiscalPeople.savings,fiscBefore+fiscalPeople.wages-fiscalPeople.incomeTax-fiscalPeople.expenses);
assert.equal(fiscal.money,fiscCash);
const fiscOperations=operationReport(fiscal,stats(fiscal),1),business=businessTaxReport(fiscal,fiscOperations);
assert(business.bases.commercial>0);assert(business.bases.industrial>0);
assert.equal(setTaxRate(fiscal,"commercial",0),true);
assert.equal(businessTaxReport(fiscal,fiscOperations).taxes.commercial,0);
const fiscReload=migrate(JSON.parse(JSON.stringify(fiscal)));assert.deepEqual(taxRates(fiscReload),{residential:25,commercial:0,industrial:10});
const treasury=fiscal.money;tick(fiscal,false);
assert.equal(fiscal.lastBudget.sales,0);assert.equal(fiscal.lastBudget.net,fiscal.lastBudget.taxes-fiscal.lastBudget.upkeep);
assert.equal(fiscal.money,treasury+fiscal.lastBudget.net);
assert.equal(fiscal.lastBudget.taxes,Object.values(fiscal.lastBudget.bySector).reduce((n,v)=>n+v,0));
assert.equal(fiscal.lastBudget.bySector.commercial,0);
console.log("Tax configuration, after-tax household income, business activity assessment, demand, immigration, treasury and migration passed");

const ledgerBudget=fresh("municipal-budget");for(const t of ledgerBudget.tiles){t.terrain="grass";t.elevation=0;}
ledgerBudget.money=30000;
const openingBudget=ledgerBudget.money;
const roadInvestment=buildArea(ledgerBudget,{x:12,y:12},{x:17,y:12},"road");assert.equal(roadInvestment.error,null);
const zoneInvestment=buildArea(ledgerBudget,{x:16,y:13},{x:16,y:13},"residential");assert.equal(zoneInvestment.error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"home"],[14,13,"shop"],[15,13,"factory"],[16,11,"park"]])assert.equal(place(ledgerBudget,x,y,kind),null);
const capitalBudget=openingBudget-ledgerBudget.money;
assert.equal(ledgerBudget.pendingCapital.roads,roadInvestment.cost);assert.equal(ledgerBudget.pendingCapital.zoning,zoneInvestment.cost);
assert.equal(ledgerBudget.pendingCapital.power,catalog.power.cost);assert.equal(budgetCategory("generator"),"waste");
const beforeInvalid=JSON.stringify(ledgerBudget.pendingCapital);assert(place(ledgerBudget,12,11,"water"));assert.equal(JSON.stringify(ledgerBudget.pendingCapital),beforeInvalid);
ledgerBudget.pop=8;syncCitizens(ledgerBudget);
const beforeForecast=JSON.stringify(ledgerBudget),forecastBudget=budgetForecast(ledgerBudget);
assert.equal(JSON.stringify(ledgerBudget),beforeForecast);
assert.equal(forecastBudget.capitalTotal,capitalBudget);
assert.equal(forecastBudget.upkeep,stats(ledgerBudget).upkeep);
const savedBudget=migrate(JSON.parse(JSON.stringify(ledgerBudget)));
assert.deepEqual(savedBudget.pendingCapital,ledgerBudget.pendingCapital);
const balanceBudget=ledgerBudget.money;tick(ledgerBudget,false);
const firstBudget=ledgerBudget.budgetHistory[0];
assert.equal(firstBudget.opening,openingBudget);assert.equal(firstBudget.capitalTotal,capitalBudget);
assert.equal(firstBudget.closing,ledgerBudget.money);assert.equal(firstBudget.cashChange,firstBudget.closing-firstBudget.opening);
assert.equal(ledgerBudget.money,balanceBudget+ledgerBudget.lastBudget.net);
assert.equal(firstBudget.upkeep,forecastBudget.upkeep);assert.equal(firstBudget.taxes,forecastBudget.taxes);
assert.equal(Object.values(firstBudget.expenses).reduce((n,v)=>n+v,0),firstBudget.upkeep);
assert.equal(Object.values(firstBudget.revenue).reduce((n,v)=>n+v,0),firstBudget.taxes);
assert.equal(budgetForecast(ledgerBudget).capitalTotal,0);
tick(ledgerBudget,false);assert.equal(ledgerBudget.budgetHistory[1].capitalTotal,0);
assert.equal(ledgerBudget.budgetHistory[1].opening,firstBudget.closing);
const budgetReload=migrate(JSON.parse(JSON.stringify(ledgerBudget)));assert.deepEqual(budgetReload.budgetHistory,ledgerBudget.budgetHistory);
const tinyBudget=fresh("budget-deficit");for(const t of tinyBudget.tiles){t.terrain="grass";t.elevation=0;}
assert.equal(place(tinyBudget,12,11,"power"),null);
const tinyForecast=budgetForecast(tinyBudget);assert(tinyForecast.net<0);assert.equal(tinyForecast.runway,Math.floor(tinyBudget.money/-tinyForecast.net));
for(let i=0;i<62;i++)tick(tinyBudget,false);
assert.equal(tinyBudget.budgetHistory.length,60);assert.equal(tinyBudget.budgetHistory[59].day,62);
console.log("Budget categories, capital cash accounting, nonmutating forecasts, deficit runway, history retention and migration passed");

const largeEngine=createEngine(128),large=largeEngine.fresh("expanded-map");
assert.equal(largeEngine.N,128);assert.equal(large.size,128);assert.equal(large.tiles.length,16384);
assert.equal(large.tiles[largeEngine.id(64,64)].kind,"road");assert.equal(large.tiles[largeEngine.id(64,64)].terrain,"grass");
assert.equal(largeEngine.buildArea(large,{x:64,y:64},{x:70,y:64},"road").error,null);
for(const [x,y,kind] of [[64,63,"power"],[65,63,"water"],[64,65,"home"],[66,65,"factory"]]){
 large.tiles[largeEngine.id(x,y)].terrain="grass";large.tiles[largeEngine.id(x,y)].elevation=0;assert.equal(largeEngine.place(large,x,y,kind),null);
}
large.pop=6;largeEngine.syncCitizens(large);
assert.equal(large.pop,6);assert(large.citizens.some(c=>c.route?.length));
assert.equal(commuterPool(large).size,128);assert.equal(roadCapacity(large,largeEngine.id(65,64)),3);
assert(largeEngine.roadRoute(large,largeEngine.id(64,65),largeEngine.id(66,65)).every(k=>large.tiles[k].kind==="road"));
const oldExpanded=fresh("expanded-legacy");
for(const t of oldExpanded.tiles){t.terrain="grass";t.elevation=0;}
oldExpanded.money=20000;
assert.equal(buildArea(oldExpanded,{x:12,y:12},{x:17,y:12},"road").error,null);
for(const [x,y,kind] of [[12,11,"power"],[13,11,"water"],[12,13,"home"],[14,13,"factory"]])assert.equal(place(oldExpanded,x,y,kind),null);
assert.equal(place(oldExpanded,15,13,"processor",id(14,13)),null);
oldExpanded.pop=6;syncCitizens(oldExpanded);
const oldSnapshot=JSON.parse(JSON.stringify(oldExpanded)),expanded=largeEngine.migrate(oldSnapshot);
const remap=k=>largeEngine.id(k%24+52,Math.floor(k/24)+52);
assert.equal(expanded.tiles.length,16384);assert.equal(expanded.money,oldExpanded.money);assert.equal(expanded.pop,oldExpanded.pop);
assert.equal(expanded.tiles[remap(id(15,13))].owner,remap(id(14,13)));
assert.equal(expanded.tiles[remap(id(14,13))].kind,"factory");
assert.equal(expanded.citizens[0].home,remap(oldExpanded.citizens[0].home));
assert.deepEqual(expanded.citizens.map(c=>c.id),oldExpanded.citizens.map(c=>c.id));
assert.equal(largeEngine.migrate(JSON.parse(JSON.stringify(expanded))).tiles.length,16384);
assert.equal(largeEngine.migrate({...expanded,tiles:expanded.tiles.slice(0,10)}),null);
console.log("128x128 terrain, centered entrance, real large-grid routes, traffic sizing and centered legacy-save migration passed");

const earth=largeEngine.fresh("terrain-tools");
const hills=earth.tiles.map(t=>t.elevation),uniqueHeights=new Set(hills);
assert(uniqueHeights.size>=7);assert(Math.max(...hills)>=7);assert(Math.max(...hills)<=12);
assert.equal(earth.tiles[largeEngine.id(64,64)].elevation,0);
const point=(x,y)=>earth.tiles[largeEngine.id(x,y)];
for(let y=65;y<=67;y++)for(let x=65;x<=67;x++){point(x,y).terrain="grass";point(x,y).elevation=4;}
point(65,65).elevation=2;point(66,65).elevation=0;point(67,65).terrain="forest";
const earthBefore=earth.money,earthSnapshot=JSON.stringify(earth),earthPlan=largeEngine.flattenPlan(earth,{x:65,y:65},{x:67,y:67});
assert.equal(earthPlan.error,null);assert.equal(earthPlan.target,2);assert.equal(earthPlan.cut,14);assert.equal(earthPlan.fill,2);
assert.equal(earthPlan.cost,16*largeEngine.EARTHWORK_COST);assert.equal(JSON.stringify(earth),earthSnapshot);
const earthResult=largeEngine.buildArea(earth,{x:65,y:65},{x:67,y:67},"flatten");
assert.equal(earthResult.cost,earthPlan.cost);assert.equal(earth.money,earthBefore-earthPlan.cost);
assert.equal(earth.pendingCapital.earthworks,earthPlan.cost);
for(let y=65;y<=67;y++)for(let x=65;x<=67;x++)assert.equal(point(x,y).elevation,2);
assert.equal(point(67,65).terrain,"grass");
assert.equal(largeEngine.buildArea(earth,{x:65,y:65},{x:67,y:67},"flatten").cost,0);
point(66,65).terrain="water";const waterSnapshot=JSON.stringify(earth);
assert(largeEngine.buildArea(earth,{x:65,y:65},{x:67,y:67},"flatten").error);assert.equal(JSON.stringify(earth),waterSnapshot);
point(66,65).terrain="grass";point(66,65).elevation=5;point(66,65).kind="road";
assert(largeEngine.flattenPlan(earth,{x:65,y:65},{x:67,y:67}).error);
point(66,65).kind=null;earth.money=0;assert(largeEngine.buildArea(earth,{x:65,y:65},{x:67,y:67},"flatten").error);assert.equal(point(66,65).elevation,5);
const earthReload=largeEngine.migrate(JSON.parse(JSON.stringify(earth)));
assert.equal(earthReload.tiles[largeEngine.id(65,65)].elevation,2);assert.equal(earthReload.pendingCapital.earthworks,earthPlan.cost);
console.log("Expanded relief, atomic cut/fill earthworks, cost preview, protected tiles, treasury and persistence passed");

import {roadNeighbors} from './traffic.mjs';
const roadArt=largeEngine.fresh("road-geometry");
for(let y=60;y<=78;y++)for(let x=60;x<=78;x++){const t=roadArt.tiles[largeEngine.id(x,y)];t.terrain="grass";t.elevation=0;}
roadArt.money=30000;
const roadStart={x:64,y:64},roadEnd={x:68,y:68},keyRoad=(x,y)=>largeEngine.id(x,y);
const diag=largeEngine.plan(roadArt,roadStart,roadEnd,"road","diagonal");
assert.equal(diag.cells.length,5);assert.equal(diag.cost,60);assert.equal(diag.links.length,4);
const oldRoadCash=roadArt.money;
assert.equal(largeEngine.buildArea(roadArt,roadStart,roadEnd,"road","diagonal").error,null);
assert.equal(roadArt.money,oldRoadCash-60);
assert.equal(largeEngine.reachable(roadArt).size,5);
assert(roadNeighbors(roadArt,keyRoad(66,66)).includes(keyRoad(67,67)));
assert.equal(largeEngine.buildArea(roadArt,roadStart,roadEnd,"road","diagonal").cost,0);
const pathRoad=largeEngine.roadRoute(roadArt,keyRoad(64,64),keyRoad(68,68));
assert.equal(pathRoad.length,5);
const diagCitizen={id:1,job:keyRoad(68,68),home:keyRoad(64,64),route:pathRoad};
const diagTrips=dailyRoutine(diagCitizen,roadArt);
const diagCar=carPosition(diagCitizen,diagTrips[0].start+3,128,diagTrips);
assert(diagCar);assert(Math.abs(Math.hypot(diagCar.dx,diagCar.dy)-1)<1e-9);
const diagReload=largeEngine.migrate(JSON.parse(JSON.stringify(roadArt)));
assert.equal(largeEngine.reachable(diagReload).size,5);
assert.equal(largeEngine.place(diagReload,66,66,"bulldoze"),null);
assert.equal(largeEngine.reachable(diagReload).size,2);
assert.equal(diagReload.tiles[keyRoad(65,65)].roadLinks.length,1);
const curve=largeEngine.plan(roadArt,{x:68,y:68},{x:76,y:75},"street","curve");
assert.equal(curve.error,null);assert(curve.links.length>0);
assert.deepEqual(curve.cells[0],{x:68,y:68});assert.deepEqual(curve.cells.at(-1),{x:76,y:75});
assert(curve.cells.every((p,i)=>i===0||Math.max(Math.abs(p.x-curve.cells[i-1].x),Math.abs(p.y-curve.cells[i-1].y))===1));
assert.equal(largeEngine.buildArea(roadArt,{x:68,y:68},{x:76,y:75},"street","curve").error,null);
assert(largeEngine.reachable(roadArt).has(keyRoad(76,75)));
const roadBlock=largeEngine.fresh("road-corner");
for(let y=64;y<=66;y++)for(let x=64;x<=66;x++){const t=roadBlock.tiles[keyRoad(x,y)];t.terrain="grass";t.elevation=0;}
roadBlock.tiles[keyRoad(65,64)].kind="park";
const roadBlockSnapshot=JSON.stringify(roadBlock);
assert(largeEngine.buildArea(roadBlock,{x:64,y:64},{x:65,y:65},"road","diagonal").error);
assert.equal(JSON.stringify(roadBlock),roadBlockSnapshot);
console.log("Diagonal graph connectivity, quarter-tile path sampling, curve layouts, traffic, demolition and save persistence passed");

import {roadPoint,validRoadAnchor,ROAD_SUBDIVISIONS} from './traffic.mjs';
const microCity=largeEngine.fresh("micro-roads");
for(let y=60;y<=72;y++)for(let x=60;x<=72;x++){const t=microCity.tiles[largeEngine.id(x,y)];t.terrain="grass";t.elevation=0;}
microCity.money=30000;
const microFrom={x:64,y:64,subX:2,subY:2},microTo={x:68,y:64,subX:1,subY:1};
const microBefore=JSON.stringify(microCity),microPlan=largeEngine.plan(microCity,microFrom,microTo,"road","diagonal");
assert.equal(microPlan.error,null);assert.equal(microPlan.fine,true);assert.equal(JSON.stringify(microCity),microBefore);
assert(microPlan.micro.length>0);assert.equal(microPlan.anchors.length,4);
assert.equal(largeEngine.buildArea(microCity,microFrom,microTo,"road","diagonal").error,null);
const endMicro=largeEngine.id(68,64),startMicro=largeEngine.id(64,64);
assert.deepEqual(microCity.tiles[endMicro].roadAnchor,[1,1]);
assert.deepEqual(roadPoint(microCity,endMicro),{x:68.375,y:64.375});
assert.deepEqual(roadPoint(microCity,startMicro),{x:64.5,y:64.5});
assert(largeEngine.roadMicroMask(microCity,endMicro)>0);assert(largeEngine.roadMicroMask(microCity,endMicro)<(1n<<64n)-1n);
assert.equal(largeEngine.buildArea(microCity,microFrom,microTo,"road","diagonal").cost,0);
const microRoute=largeEngine.roadRoute(microCity,startMicro,endMicro),microPerson={id:1,home:startMicro,job:endMicro,route:microRoute};
const microTrips=dailyRoutine(microPerson,microCity);assert.deepEqual(microTrips[0].points.at(-1),roadPoint(microCity,endMicro));
assert(carPosition(microPerson,microTrips[0].start+5,128,microTrips));
const microReload=largeEngine.migrate(JSON.parse(JSON.stringify(microCity)));
assert.deepEqual(microReload.tiles[endMicro].roadAnchor,[1,1]);assert.equal(largeEngine.roadMicroMask(microReload,endMicro),largeEngine.roadMicroMask(microCity,endMicro));
assert.equal(largeEngine.place(microReload,68,64,"bulldoze"),null);assert.equal(microReload.tiles[endMicro].roadAnchor,undefined);
const conflictCity=largeEngine.fresh("micro-conflict");
for(let y=63;y<=68;y++)for(let x=63;x<=68;x++){const t=conflictCity.tiles[largeEngine.id(x,y)];t.terrain="grass";t.elevation=0;}
const p1={x:64,y:66,subX:0,subY:0},p2={x:66,y:66,subX:3,subY:0};
assert.equal(largeEngine.buildArea(conflictCity,p1,p2,"road","diagonal").error,null);
const spill=largeEngine.id(65,65);
assert(largeEngine.roadMicroMask(conflictCity,spill)>0);
assert(largeEngine.place(conflictCity,65,65,"park"));
assert(largeEngine.buildArea(conflictCity,{x:65,y:65},{x:65,y:65},"residential").error);
assert.equal(largeEngine.place(conflictCity,65,66,"bulldoze"),null);
assert.equal(ROAD_SUBDIVISIONS,4);assert.equal(validRoadAnchor([4,0]),false);
console.log("Legacy quarter-parcel anchors, 64-bit footprint masks, collision, traffic geometry and migration passed");

import {roadNeighbors as gradeNeighbors,roadDeck as deckHeight} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('grade-crossing');
 for(let y=5;y<=15;y++)for(let x=3;x<=19;x++){const t=s.tiles[e.id(x,y)];t.terrain='grass';t.elevation=0;t.kind=null;t.zone=null;delete t.roadAnchor;delete t.roadLinks;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:11,y:6},{x:11,y:14},'road').error,null);
 const before=s.money;assert.ok(e.buildArea(s,{x:5,y:10},{x:6,y:10},'road','grid',1).error);assert.equal(s.money,before);
 assert.equal(e.buildArea(s,{x:5,y:10},{x:14,y:10},'road','grid',1).error,null);
 assert.equal(deckHeight(s.tiles[e.id(14,10)]),3);
 assert.ok(gradeNeighbors(s,e.id(10,10),24).includes(e.id(12,10)));
 assert.ok(!gradeNeighbors(s,e.id(11,10),24).includes(e.id(10,10)));
 assert.ok(gradeNeighbors(s,e.id(11,10),24).includes(e.id(11,9)));
 assert.equal(e.buildArea(s,{x:14,y:10},{x:18,y:10},'road','grid',0).error,null);
 assert.equal(deckHeight(s.tiles[e.id(18,10)]),0);
 // A second approach can join the same elevated endpoint without joining the lower road.
 const beforeJoin=s.money;
 const wrong=e.buildArea(s,{x:14,y:5},{x:14,y:10},'road','grid',2);
 assert.ok(wrong.error);assert.equal(s.money,beforeJoin);
 const join=e.buildArea(s,{x:14,y:5},{x:14,y:10},'road','grid',1);
 assert.equal(join.error,null);
 assert.ok(gradeNeighbors(s,e.id(14,10),24).includes(e.id(14,9)));
 assert.ok(gradeNeighbors(s,e.id(14,9),24).includes(e.id(14,10)));
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(gradeNeighbors(saved,e.id(10,10),24).includes(e.id(12,10)));
 assert.ok(e.place(s,11,10,'bulldoze'));assert.equal(e.place(s,10,10,'bulldoze'),null);
 assert.ok(!gradeNeighbors(s,e.id(12,10),24).includes(e.id(10,10)));
}
console.log('Grade-separated road checks passed');

{
 const e=createEngine(24),s=e.fresh('water-bridge');
 for(let x=4;x<=16;x++){const t=s.tiles[e.id(x,8)];t.kind=null;t.zone=null;t.elevation=0;t.terrain=x>=9&&x<=11?'water':'grass';}
 s.money=10000;
 const p=e.buildArea(s,{x:4,y:8,subX:1,subY:1},{x:13,y:8,subX:1,subY:1},'street','diagonal',1);
 assert.equal(p.error,null);assert.equal(s.tiles[e.id(10,8)].terrain,'water');assert.equal(deckHeight(s.tiles[e.id(10,8)]),3);
 assert.deepEqual(s.tiles[e.id(13,8)].roadAnchor,[1,1]);
 const r=e.buildArea(s,{x:13,y:8},{x:16,y:8},'street','grid',0);assert.equal(r.error,null);assert.equal(deckHeight(s.tiles[e.id(16,8)]),0);
}
console.log('Fine bridge over water and descending ramp checks passed');

import {roadTransition,isHighway,roadEdgeMinutes} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('automatic-highway-access');
 for(const t of s.tiles){t.terrain='grass';t.elevation=0;}
 s.money=100000;
 const p=e.buildArea(s,{x:12,y:12},{x:14,y:12},'citystreet');assert.equal(p.error,null);
 assert.equal(e.densityCeiling(s,e.id(13,11)),3);
 const h=e.buildArea(s,{x:14,y:12},{x:20,y:12},'highway');assert.equal(h.error,null);assert.equal(h.ramps,1);
 const a=e.id(14,12),b=e.id(15,12),c=e.id(16,12);
 assert.equal(roadClass(s.tiles[a]),'citystreet');assert.ok(isHighway(s.tiles[b]));
 assert.equal(roadTransition(s.tiles[a],s.tiles[b]),'entry');assert.equal(roadTransition(s.tiles[b],s.tiles[a]),'exit');
 assert.ok(gradeNeighbors(s,a,24).includes(b));assert.ok(gradeNeighbors(s,b,24).includes(c));
 assert.equal(e.accessRoads(s,e.id(16,11)).length,0);
 assert.equal(roadCapacity(s,c,24),20);
 assert.ok(roadEdgeMinutes(s,b,c)<roadEdgeMinutes(s,e.id(13,12),a));
 assert.equal(e.buildArea(s,{x:17,y:10},{x:19,y:10},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:18,y:10},{x:18,y:11},'citystreet').error,null);
 const end=e.id(18,12),adj=e.id(18,11);
 assert.ok(!gradeNeighbors(s,adj,24).includes(end));
 const join=e.buildArea(s,{x:18,y:11},{x:18,y:12},'citystreet');assert.equal(join.error,null);assert.equal(join.ramps,1);
 assert.ok(gradeNeighbors(s,adj,24).includes(end));assert.ok(isHighway(s.tiles[end]));
 const before=s.money;assert.ok(e.buildArea(s,{x:16,y:10},{x:16,y:14},'citystreet').error);assert.equal(s.money,before);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(gradeNeighbors(saved,adj,24).includes(end));
 assert.equal(e.place(saved,18,11,'bulldoze'),null);assert.ok(!gradeNeighbors(saved,end,24).includes(adj));
}
{
 const e=createEngine(24),s=e.fresh('raised-highway-access');for(const t of s.tiles){t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:19,y:12},'highway','grid',1).error,null);
 const p=e.buildArea(s,{x:19,y:12},{x:19,y:16},'citystreet','grid',0);assert.equal(p.error,null);assert.equal(p.ramps,1);
 const a=e.id(19,12),b=e.id(19,13);
 assert.ok(isHighway(s.tiles[a]));assert.equal(roadClass(s.tiles[b]),'citystreet');
 assert.ok(gradeNeighbors(s,a,24).includes(b));assert.equal(roadTransition(s.tiles[a],s.tiles[b]),'exit');
}
console.log('Two-tool highway access, explicit connections, frontage and elevated ramps passed');

import {accessCurve,curvePoint} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('curved-highway-access');for(const t of s.tiles){t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:14,y:12},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:14,y:12},{x:20,y:12},'highway').error,null);
 assert.equal(e.buildArea(s,{x:17,y:9},{x:17,y:12},'citystreet').error,null);
 const a=e.id(17,11),b=e.id(17,12),c=accessCurve(s,a,b);
 assert.ok(c);assert.deepEqual(c,accessCurve(s,b,a));
 const p=roadPoint(s,a),q=roadPoint(s,b),mid=curvePoint(p,q,c,.5),reverse=curvePoint(q,p,c,.5);
 assert.equal(mid.x,reverse.x);assert.equal(mid.y,reverse.y);assert.notEqual(mid.x,p.x);
 const finish=curvePoint(p,q,c,1);assert.equal(finish.dy,0);
 const citizen={id:1,home:a,job:b,route:[a,b]},trips=dailyRoutine(citizen,s);
 assert.deepEqual(trips[0].curves,[c]);assert.deepEqual(trips[1].curves,[c]);
 const car=carPosition(citizen,(trips[0].start+trips[0].end)/2,24,trips);assert.ok(car&&Number.isFinite(car.x)&&Number.isFinite(car.dx));
}
console.log('Automatic access curve symmetry, tangent and vehicle motion passed');

import {highwaySegments,forecastLoad as laneForecast} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('directional-lanes');for(const t of s.tiles){t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:14,y:12},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:14,y:12},{x:20,y:12},'highway').error,null);
 assert.equal(e.buildArea(s,{x:20,y:12},{x:22,y:12},'citystreet').error,null);
 const path=Array.from({length:9},(_,i)=>e.id(i+14,12));
 const segments=highwaySegments(s,path,2);
 assert.equal(segments[0].transition,'entry');assert.equal(segments[0].capacity,2);
 assert.equal(segments[1].lane,0);assert.equal(segments[2].lane,1);assert.equal(segments[5].lane,0);
 assert.equal(segments[6].transition,'exit');assert.equal(segments[6].startOffset,.25);
 const c={id:2,home:path[0],job:path.at(-1),route:path},trips=dailyRoutine(c,s),trip=trips[0];
 assert.ok(trip.segments[0].minutes>trip.segments[1].minutes);
 const entry=carPosition(c,(trip.start+trip.segmentEnds[0])/2,24,trips);
 assert.equal(entry.transition,'entry');assert.ok(entry.alpha<.5);
 const exit=carPosition(c,(trip.segmentEnds[5]+trip.segmentEnds[6])/2,24,trips);
 assert.equal(exit.transition,'exit');assert.ok(exit.alpha>.5);
 assert.ok(laneForecast(s,[{citizen:c,trips}]).laneLoad.size>0);
}
console.log('Directional highway lanes, access acceleration and lane capacity passed');

import {spaceTraffic} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('merge-queue');for(const t of s.tiles){t.terrain='grass';t.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:14,y:12},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:14,y:12},{x:20,y:12},'highway').error,null);
 const path=[14,15,16,17].map(x=>e.id(x,12)),main=path.slice(1),c={id:1,home:path[0],job:path.at(-1),route:path};
 const trip=dailyRoutine(c,s)[0],first={citizen:c,trips:[trip]},second={citizen:{...c,id:2},trips:[{...trip}]};
 const free=laneForecast(s,[first,second]);assert.equal(free.mergeWait.get(trip).get(0),0);assert.ok(free.mergeWait.get(second.trips[0]).get(0)>0);
 // Demand from outer-lane mainline traffic raises merge headway.
 const through={id:3,home:main[0],job:main.at(-1),route:main},base=dailyRoutine(through,s)[0];
 // Construct synthetic approach-aligned mainline demand for the target tile.
 const entryNode=path[1],incoming={a:entryNode,b:path[2],lane:0,highway:true,transition:'through',capacity:5,minutes:10};
 const mainTrip={path:[entryNode,path[2]],start:trip.start,end:trip.segmentEnds[0]+1,segments:[incoming],segmentEnds:[trip.segmentEnds[0]+1]};
 const busy=laneForecast(s,[first,second,...Array.from({length:30},(_,i)=>({citizen:{id:i+100},trips:[mainTrip]}))]);
 assert.ok(busy.mergeWait.get(trip).get(0)>0);
 const opposite={...mainTrip,path:[path[2],entryNode],segments:[{...incoming,a:path[2],b:entryNode}]};
 const opposing=laneForecast(s,[first,...Array.from({length:30},(_,i)=>({citizen:{id:i+100},trips:[opposite]}))]);
 assert.equal(opposing.mergeWait.get(trip).get(0),0);
 const car=carPosition(c,trip.start+(trip.segmentEnds[0]-trip.start)*.9,24,[trip]);assert.ok(car);
 const spaced=spaceTraffic([car,{...car,id:2},{...car,id:3},{...car,id:4}]);assert.ok(spaced.length<4);assert.ok(spaced.every((v,i)=>!i||spaced[i-1].alpha-v.alpha>=.39));
}
console.log('FIFO merge reservations, mainline priority and visible queue spacing passed');

import {fastestRoadTree,fastestRoadPath,routingPenalties,rerouteCitizens} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('fastest-road-routing');for(const t of s.tiles){t.terrain='grass';t.elevation=0;t.kind=null;t.zone=null;}s.tiles[e.id(12,12)].kind='road';s.money=100000;
 // Direct road: eight street edges. Highway: ten edges but faster overall.
 assert.equal(e.buildArea(s,{x:12,y:12},{x:20,y:12},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:12,y:12},{x:12,y:11},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:20,y:12},{x:20,y:11},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:12,y:11},{x:20,y:11},'highway').error,null);
 const start=e.id(12,12),end=e.id(20,12),direct=Array.from({length:9},(_,i)=>e.id(12+i,12));
 const route=e.roadRoute(s,start,end);assert.ok(route.length>direct.length);assert.ok(route.some(k=>isHighway(s.tiles[k])));
 const penalties=new Map(route.filter(k=>isHighway(s.tiles[k])).map(k=>[k,2]));
 const alternate=fastestRoadPath(fastestRoadTree(s,[start],null,penalties),[end]);assert.deepEqual(alternate,direct);
 const c={id:1,home:start,job:end,route},initial=[{citizen:c,trips:dailyRoutine(c,s)}];
 const forecast={load:new Map([...penalties.keys()].map(k=>[k+':30',100])),capacity:new Map([...penalties.keys()].map(k=>[k,10])),spillback:new Map()};
 assert.ok(routingPenalties(forecast).size>0);
 const adjusted=rerouteCitizens(s,initial,forecast);assert.deepEqual(adjusted[0].trips[0].path,direct);assert.deepEqual(c.route,route);
}
console.log('Time-weighted highway routes and congestion alternatives passed');

import {intersectionControl,signalPhase,signalWait,approachAxis} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('automatic-intersection');
 for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:9,y:12},{x:15,y:12},'citystreet').error,null);
 assert.equal(e.buildArea(s,{x:12,y:9},{x:12,y:15},'citystreet').error,null);
 const k=e.id(12,12),west=e.id(11,12),east=e.id(13,12),north=e.id(12,11),south=e.id(12,13);
 const low=intersectionControl(s,k,0,24),high=intersectionControl(s,k,10,24);
 assert.equal(low.kind,'priority');assert.equal(high.kind,'signal');assert.equal(intersectionControl(s,west,10,24),null);
 assert.equal(approachAxis(west,k,24),0);assert.equal(approachAxis(north,k,24),1);
 assert.equal(signalPhase(high,12-high.offset),0);assert.equal(signalPhase(high,17-high.offset),-1);assert.equal(signalPhase(high,18-high.offset),1);
 assert.equal(signalWait(high,0,12-high.offset),0);assert.equal(signalWait(high,1,12-high.offset),6);
 assert.equal(signalWait(high,0,18-high.offset),6);
 const citizens=Array.from({length:120},(_,i)=>({id:i+1,home:i%2?west:north,job:i%2?east:south,route:i%2?[west,k,east]:[north,k,south]}));
 s.citizens=citizens;
 const pool=commuterPool(s);assert.equal(pool.forecast.controls.get(k).kind,'signal');
 assert.ok(pool.routines.some(r=>r.trips.some(t=>t.segmentWait?.[0]>0)));
 let stopped=false;for(const r of pool.routines){const trip=r.trips[0];if(!trip?.segmentWait?.[0])continue;
  const moment=trip.start+trip.segmentMotion[0]*.8+trip.segmentWait[0]/2;
  if(carPosition(r.citizen,moment,24,r.trips)?.queued){stopped=true;break;}
 }assert.ok(stopped);
 assert.equal(e.place(s,12,11,'bulldoze'),null);assert.equal(intersectionControl(s,k,0,24).kind,'priority');
}
console.log('Automatic intersection control, signal phases and stopped traffic passed');

import {detectRoundabouts,drivingNeighbors} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('automatic-roundabout');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 const draw=(x,y,u,v,mode='grid')=>assert.equal(e.buildArea(s,{x,y},{x:u,y:v},'citystreet',mode).error,null);
 // Four diagonal edges around an empty central island.
 draw(12,12,13,12);draw(13,12,14,12);draw(14,12,15,11,'diagonal');
 draw(15,11,16,12,'diagonal');draw(16,12,15,13,'diagonal');draw(15,13,14,12,'diagonal');
 draw(16,12,18,12);draw(15,11,15,9);
 const west=e.id(14,12),north=e.id(15,11),east=e.id(16,12),south=e.id(15,13),start=e.id(13,12),end=e.id(17,12);
 const rings=detectRoundabouts(s,24);assert.equal(rings.size,4);
 assert.equal(rings.get(west).next,south);assert.ok(drivingNeighbors(s,west,24,rings).includes(south));assert.ok(!drivingNeighbors(s,west,24,rings).includes(north));
 const route=e.roadRoute(s,start,end);assert.deepEqual(route,[start,west,south,east,end]);
 const c={id:1,home:start,job:end,route},trips=dailyRoutine(c,s);
 assert.deepEqual(trips[1].path,[end,east,north,west,start]);
 s.citizens=[c];const pool=commuterPool(s);assert.equal(pool.forecast.controls.get(west).kind,'roundabout');
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(detectRoundabouts(saved,24).size,4);
 assert.equal(e.place(s,15,13,'bulldoze'),null);assert.equal(detectRoundabouts(s,24).size,0);
}
console.log('Automatic roundabout detection, one-way routing, return trips and removal passed');

import {buriedRoad,separatedRoad} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('underground-road');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:16,y:10},{x:16,y:14},'citystreet').error,null);
 const p=e.buildArea(s,{x:12,y:12},{x:18,y:12},'citystreet','grid',-1);
 assert.equal(p.error,null);assert.equal(p.tunnel,true);
 const a=e.id(15,12),cross=e.id(16,12),b=e.id(17,12);
 assert.equal(deckHeight(s.tiles[a]),-3);assert.ok(buriedRoad(s.tiles[b]));assert.ok(separatedRoad(s.tiles[a]));
 assert.equal(deckHeight(s.tiles[cross]),0);assert.ok(gradeNeighbors(s,a,24).includes(b));assert.ok(!gradeNeighbors(s,a,24).includes(cross));
 assert.ok(!gradeNeighbors(s,cross,24).includes(a));
 assert.equal(e.buildArea(s,{x:18,y:12},{x:22,y:12},'citystreet','grid',0).error,null);
 assert.equal(deckHeight(s.tiles[e.id(22,12)]),0);
 assert.equal(e.accessRoads(s,e.id(18,11)).length,0);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(deckHeight(saved.tiles[a]),-3);assert.ok(gradeNeighbors(saved,a,24).includes(b));
 assert.equal(e.place(saved,15,12,'bulldoze'),null);assert.ok(!gradeNeighbors(saved,b,24).includes(a));
}
console.log('Signed road decks, underground crossing, ramp and save passed');

{
 const e=createEngine(24),s=e.fresh('layered-crossings');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 const build=(x,y,u,v,level=0)=>e.buildArea(s,{x,y},{x:u,y:v},'citystreet','grid',level);
 assert.equal(build(12,5,12,18).error,null);
 assert.equal(build(6,10,18,10,1).error,null);
 assert.equal(build(6,11,18,11,-1).error,null);
 // Three parallel surface streets create a three-parcel crossing.
 assert.equal(build(13,5,13,8).error,null);
 assert.equal(build(14,5,14,8).error,null);
 assert.equal(build(6,7,18,7,-1).error,null);
 const a=e.id(11,7),b=e.id(15,7);
 assert.ok(gradeNeighbors(s,a,24).includes(b));
 assert.ok(!gradeNeighbors(s,e.id(12,7),24).includes(a));
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(gradeNeighbors(saved,a,24).includes(b));
 assert.equal(e.place(saved,11,7,'bulldoze'),null);assert.ok(!gradeNeighbors(saved,b,24).includes(a));
}
{
 const e=createEngine(24),s=e.fresh('three-decks');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 const build=(x,y,u,v,level=0)=>e.buildArea(s,{x,y},{x:u,y:v},'citystreet','grid',level);
 assert.equal(build(12,5,12,18).error,null);
 assert.equal(build(6,10,18,10,1).error,null);
 // Parallel bridge and tunnel cannot share the same endpoints; cross on
 // the same surface parcel via a longer occupied run.
 assert.equal(build(6,10,18,10,-1).error!==null,true);
 const c=e.id(12,10);
 assert.equal(deckHeight(s.tiles[c]),0);
}
console.log('Long grade-separated spans and layer conflict checks passed');

{
 const e=createEngine(24),s=e.fresh('smart-zoning');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:15,y:15},'citystreet','diagonal').error,null);
 const options={density:1,frontage:true},p=e.plan(s,{x:11,y:11},{x:16,y:16},'residential','grid',0,options);
 assert.equal(p.error,null);assert.ok(p.skipped.length>0);assert.ok(p.cells.length>0);
 const before=s.money;
 assert.equal(e.buildArea(s,{x:11,y:11},{x:16,y:16},'residential','grid',0,options).error,null);
 assert.equal(s.money,before-p.cost);
 for(const k of p.changes){assert.equal(s.tiles[k].zoneDensity,1);assert.ok(e.accessRoads(s,k).length);assert.equal(e.densityCeiling(s,k),1);}
 assert.equal(s.tiles[e.id(13,13)].kind,'road');
 assert.equal(s.tiles[e.id(11,16)].zone,null);
 const k=p.changes[0],x=k%24,y=Math.floor(k/24);
 const update=e.buildArea(s,{x,y},{x,y},'residential','grid',0,{density:2,frontage:true});assert.equal(update.cost,0);assert.equal(e.densityCeiling(s,k),2);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(saved.tiles[k].zoneDensity,2);assert.equal(saved.tiles[k].zoneFrontage,true);
}
console.log('Street-frontage zoning, density limits, cost and migration passed');

{
 const e=createEngine(24),s=e.fresh('terrain-brushes');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=10000;
 const p={x:8,y:8},opt={terrainMode:'raise',radius:1,strength:2};
 const before=JSON.stringify(s),preview=e.plan(s,p,p,'flatten','grid',0,opt);
 assert.equal(JSON.stringify(s),before);assert.equal(preview.changes.length,5);assert.equal(preview.fill,10);assert.equal(preview.cost,40);
 const initial=s.money;assert.equal(e.buildArea(s,p,p,'flatten','grid',0,opt).error,null);assert.equal(s.money,initial-40);
 assert.equal(s.tiles[e.id(8,8)].elevation,2);
 const lower=e.buildArea(s,p,p,'flatten','grid',0,{terrainMode:'lower',radius:0,strength:3});assert.equal(lower.cut,2);assert.equal(s.tiles[e.id(8,8)].elevation,0);
 s.tiles[e.id(8,8)].elevation=9;const smooth=e.buildArea(s,p,p,'flatten','grid',0,{terrainMode:'smooth',radius:0,strength:3});assert.equal(smooth.cut,3);assert.equal(s.tiles[e.id(8,8)].elevation,6);
 s.tiles[e.id(9,8)].terrain='water';s.tiles[e.id(7,8)].kind='park';const safe=e.plan(s,p,p,'flatten','grid',0,opt);assert.equal(safe.skipped.length,2);
 const line=e.plan(s,{x:3,y:3},{x:5,y:3},'flatten','grid',0,{terrainMode:'raise',radius:0,strength:1,stroke:[{x:3,y:3},{x:3,y:5},{x:5,y:5},{x:5,y:3}]});assert.equal(line.changes.length,7);
 s.money=0;const snapshot=JSON.stringify(s);assert.ok(e.buildArea(s,p,p,'flatten','grid',0,opt).error);assert.equal(JSON.stringify(s),snapshot);
}
console.log('Terrain brush radius, strength, deterministic smoothing, protected parcels and atomic costs passed');

{
 const e=createEngine(24),s=e.fresh('pedestrian-network');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 const root=e.id(12,12);s.tiles[root].kind='road';s.money=10000;
 const p=e.buildArea(s,{x:12,y:12},{x:15,y:12},'footpath');assert.equal(p.error,null);assert.equal(p.cost,18);
 const last=e.id(15,12),diagonal=e.id(16,13);
 assert.equal(e.buildArea(s,{x:15,y:12},{x:16,y:13},'footpath','diagonal').error,null);
 assert.deepEqual(e.walkingRoute(s,root,diagonal),[root,e.id(13,12),e.id(14,12),last,diagonal]);
 assert.ok(!e.reachable(s).has(last));assert.equal(e.stats(s).buildings,0);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(e.walkingNeighbors(saved,last).includes(diagonal));
 assert.equal(e.place(saved,15,12,'bulldoze'),null);assert.equal(e.walkingRoute(saved,root,diagonal),null);
 assert.equal(e.buildArea(s,{x:12,y:11},{x:12,y:11},'highway').error,null);
 assert.ok(!e.walkingNeighbors(s,root).includes(e.id(12,11)));
}
console.log('Independent pedestrian paths, diagonal links, walking routes, budget and demolition passed');

import {chooseWalkingPath,pedestrianFrame} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('walking-trips');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 const home=e.id(12,13),job=e.id(16,13);s.tiles[e.id(12,12)].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:16,y:12},'citystreet').error,null);
 s.tiles[home].kind='home';s.tiles[job].kind='shop';
 assert.equal(e.buildArea(s,{x:13,y:13},{x:15,y:13},'footpath').error,null);
 const route=e.roadRoute(s,home,job);assert.ok(route?.length);
 const walk=chooseWalkingPath(s,home,job,route);assert.deepEqual(walk,[e.id(13,13),e.id(14,13),e.id(15,13)]);
 const c={id:7,home,job,route};s.citizens=[c];const pool=commuterPool(s),trip=pool.routines[0].trips[0],mid=(trip.start+trip.end)/2;
 assert.equal(trip.mode,'walk');assert.equal(pool.routines[0].trips[1].mode,'walk');assert.equal(pool.forecast.load.size,0);
 assert.equal(trafficStatus(pool,mid).cells.size,0);assert.equal(pedestrianFrame(pool,mid).length,1);assert.equal(pool.productivity,1);
 assert.equal(e.place(s,14,13,'bulldoze'),null);
 assert.equal(chooseWalkingPath(s,home,job,route),null);
}
console.log('Walking mode, traffic exclusion, pedestrian animation and return trips passed');

{
 const e=createEngine(24),s=e.fresh('modular-parks');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=10000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:14,y:12},'footpath').error,null);
 const k=e.id(15,12),before=s.money;assert.equal(e.place(s,15,12,'park'),null);
 assert.ok(e.active(s,k,e.reachable(s)));
 assert.equal(e.place(s,15,11,'parkplaza',k),null);assert.equal(e.place(s,16,12,'parkgarden',k),null);
 assert.equal(e.moduleOwner(s,e.id(15,11)),k);assert.equal(e.ownedModules(s,k).length,2);assert.equal(s.money,before-70-60-45);
 assert.equal(e.facilityLayout(s).groups.get(k).members.length,3);
 assert.ok(e.place(s,15,12,'bulldoze'));
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(e.moduleOwner(saved,e.id(16,12)),k);
 assert.equal(e.place(saved,13,12,'bulldoze'),null);assert.ok(!e.active(saved,k,e.reachable(saved)));
}
console.log('Modular parks, pedestrian access, ownership, costs and save checks passed');

{
 const e=createEngine(24),s=e.fresh('area-removal');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 const root=e.id(12,12);s.tiles[root].kind='road';s.money=10000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:15,y:12},'citystreet').error,null);
 const empty=e.id(13,13),home=e.id(14,13);s.tiles[empty].zone='residential';s.tiles[home].kind='home';s.tiles[home].zone='residential';
 const a={x:12,y:12},b={x:15,y:13},before=JSON.stringify(s),p=e.plan(s,a,b,'bulldoze','grid',0,{filter:'zones'});
 assert.deepEqual(p.changes,[empty]);assert.equal(JSON.stringify(s),before);
 assert.equal(e.buildArea(s,a,b,'bulldoze','grid',0,{filter:'zones'}).changes.length,1);
 assert.equal(s.tiles[home].kind,'home');assert.equal(s.tiles[home].zone,'residential');
 assert.equal(e.buildArea(s,a,b,'bulldoze','grid',0,{filter:'buildings'}).changes.length,1);
 assert.equal(s.tiles[home].kind,null);assert.equal(s.tiles[e.id(15,12)].kind,'road');
 const rem=e.buildArea(s,a,b,'bulldoze','grid',0,{filter:'roads'});
 assert.equal(rem.changes.length,3);assert.equal(rem.blocked.length,1);assert.equal(s.tiles[root].kind,'road');
 assert.equal(e.place(s,12,11,'park'),null);assert.equal(e.place(s,13,11,'parkgarden',e.id(12,11)),null);
 const park=e.id(12,11);assert.equal(e.plan(s,{x:12,y:11},{x:12,y:11},'bulldoze','grid',0,{filter:'buildings'}).blocked.length,1);
 assert.equal(e.buildArea(s,{x:12,y:11},{x:13,y:11},'bulldoze','grid',0,{filter:'buildings'}).changes.length,2);assert.equal(s.tiles[park].kind,null);
}
console.log('Filtered removal, zone clearing, protected entrance and module ordering passed');

{
 const e=createEngine(24),s=e.fresh('road-convert');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 const root=e.id(12,12);s.tiles[root].kind='road';s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:17,y:12},'citystreet').error,null);
 const a={x:14,y:12},b={x:16,y:12},opt={convert:true},before=JSON.stringify(s);
 s.tiles[e.id(15,13)].kind='home';s.tiles[e.id(15,13)].zone='residential';
 const snapshot=JSON.stringify(s),p=e.plan(s,a,b,'highway','grid',0,opt);
 assert.equal(p.error,null);assert.equal(p.cost,135);assert.equal(p.changes.length,3);assert.equal(p.ramps,2);assert.equal(p.frontageLost,1);assert.equal(JSON.stringify(s),snapshot);
 const money=s.money;assert.equal(e.buildArea(s,a,b,'highway','grid',0,opt).error,null);assert.equal(s.money,money-135);
 assert.ok(e.reachable(s).has(e.id(17,12)));assert.equal(s.tiles[e.id(15,13)].kind,'home');assert.equal(e.accessRoads(s,e.id(15,13)).length,0);
 assert.equal(e.buildArea(s,a,b,'citystreet','grid',0,opt).cost,15);assert.ok(e.accessRoads(s,e.id(15,13)).length);
 assert.ok(e.plan(s,{x:12,y:12},b,'highway','grid',0,opt).error);
 assert.ok(e.plan(s,a,{x:16,y:15},'highway','grid',0,opt).error);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.ok(e.reachable(saved).has(e.id(17,12)));
}
console.log('Road conversion preserves graph, costs, buildings and warns on lost frontage');

{
 const e=createEngine(24),s=e.fresh('districts');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=10000;
 e.buildArea(s,{x:12,y:12},{x:15,y:12},'citystreet');
 const d=e.districtCreate(s,'Historic quarter');assert.ok(e.districtUpdate(s,d.id,{density:1,preserve:true}));
 const k=e.id(13,13),p={x:13,y:13},q={x:15,y:13};
 const money=s.money;assert.equal(e.buildArea(s,p,q,'district','grid',0,{district:d.id}).changes.length,3);assert.equal(s.money,money);
 assert.equal(e.districtAt(s,k).name,'Historic quarter');s.tiles[k].zone='residential';assert.equal(e.densityCeiling(s,k),1);
 s.tiles[k].kind='home';assert.equal(e.urbanUpgrade(s,k),null);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(e.districtAt(saved,k).preserve,true);
 assert.equal(e.buildArea(saved,p,p,'district','grid',0,{erase:true}).changes.length,1);assert.equal(e.districtAt(saved,k),null);assert.equal(saved.tiles[k].kind,'home');
 assert.ok(e.districtDelete(saved,d.id));assert.equal(e.districtAt(saved,e.id(14,13)),null);assert.equal(saved.tiles[k].kind,'home');
}
console.log('District assignment, policy, persistence and nondestructive removal passed');

{
 const e=createEngine(24),s=e.fresh('hydraulic-earthworks');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=10000;
 const a={x:8,y:8},b={x:8,y:11},opt={terrainMode:'excavateWater',radius:0};
 s.tiles[e.id(8,8)].elevation=3;s.tiles[e.id(8,9)].zone='residential';s.tiles[e.id(8,10)].kind='park';
 const initial=JSON.stringify(s),p=e.plan(s,a,b,'flatten','grid',0,opt);
 assert.equal(JSON.stringify(s),initial);assert.equal(p.error,null);assert.equal(p.changes.length,2);assert.equal(p.skipped.length,2);assert.equal(p.cost,36);
 const funds=s.money;assert.equal(e.buildArea(s,a,b,'flatten','grid',0,opt).error,null);assert.equal(s.money,funds-36);
 assert.equal(s.tiles[e.id(8,8)].terrain,'water');assert.equal(s.tiles[e.id(8,8)].elevation,0);assert.equal(s.tiles[e.id(8,9)].zone,'residential');assert.equal(s.tiles[e.id(8,10)].kind,'park');
 assert.ok(e.buildArea(s,a,a,'citystreet').error);
 const fill={terrainMode:'reclaimLand',radius:0,strength:3};assert.equal(e.buildArea(s,a,a,'flatten','grid',0,fill).cost,24);
 assert.equal(s.tiles[e.id(8,8)].terrain,'grass');assert.equal(s.tiles[e.id(8,8)].elevation,2);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(saved.tiles[e.id(8,11)].terrain,'water');assert.equal(saved.tiles[e.id(8,8)].elevation,2);
 s.money=0;const snapshot=JSON.stringify(s);assert.ok(e.buildArea(s,a,a,'flatten','grid',0,opt).error);assert.equal(JSON.stringify(s),snapshot);
}
console.log('Hydraulic earthworks, protected parcels, cost, reclamation and persistence passed');

{
 const e=createEngine(24),s=e.fresh('retaining-walls');for(const t of s.tiles){t.kind=null;t.zone=null;t.terrain='grass';t.elevation=0;}
 s.tiles[e.id(12,12)].kind='road';s.money=10000;
 const p={x:8,y:8},k=e.id(8,8);s.tiles[k].elevation=2;
 const opt={terrainMode:'retainWall'},before=JSON.stringify(s),preview=e.plan(s,p,p,'flatten','grid',0,opt);
 assert.equal(JSON.stringify(s),before);assert.equal(preview.error,null);assert.equal(preview.edges.length,4);assert.equal(preview.cost,88);
 const money=s.money;assert.equal(e.buildArea(s,p,p,'flatten','grid',0,opt).error,null);assert.equal(s.money,money-88);assert.equal(e.retainingWalls(s,k).length,4);
 assert.equal(e.retainingWalls(s,e.id(9,8)).length,1);
 assert.ok(e.plan(s,p,p,'flatten','grid',0,opt).error);
 assert.ok(e.buildArea(s,p,p,'flatten','grid',0,{terrainMode:'raise',radius:0}).error);
 const saved=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(e.retainingWalls(saved,k).length,4);
 assert.equal(e.buildArea(saved,p,p,'flatten','grid',0,{terrainMode:'removeWall'}).edges.length,4);assert.equal(e.retainingWalls(saved,k).length,0);
 const water=e.id(10,10),land=e.id(11,10);saved.tiles[water].terrain='water';
 assert.equal(e.buildArea(saved,{x:11,y:10},{x:11,y:10},'flatten','grid',0,opt).cost,16);assert.equal(e.retainingWalls(saved,land)[0].shore,true);
 assert.ok(e.buildArea(saved,{x:10,y:10},{x:10,y:10},'flatten','grid',0,{terrainMode:'reclaimLand',radius:0}).error);
}
console.log('Retaining edge ownership, shoreline, budget, earthworks protection and migration passed');

import {roadHalfWidth,section,ribbonHalf,junctionSurface} from './road-geometry.mjs';
{
 const a={x:0,y:0},b={x:1,y:0},c={x:.4,y:.35};
 for(const curve of [null,c]){
  const p=section(a,b,curve,.5,.22,.36,1,10),q=section(b,a,curve,.5,.36,.22,10,1);
  for(let i=0;i<3;i++){assert.ok(Math.abs(p.left[i]-q.right[i])<1e-8);assert.ok(Math.abs(p.right[i]-q.left[i])<1e-8);}
  const poly=ribbonHalf(a,b,curve,.22,.36,1,10);assert.ok(poly.length>=4&&poly.flat().every(Number.isFinite));
  const area=poly.reduce((v,p,i)=>v+p[0]*poly[(i+1)%poly.length][1]-p[1]*poly[(i+1)%poly.length][0],0);assert.ok(area>0);
 }
 assert.ok(roadHalfWidth.highway>roadHalfWidth.citystreet);
 const hub=junctionSurface(a,[{b,c:null,width:.22,z:1},{b:{x:0,y:1},c:null,width:.22,z:1}],.22,1);
 assert.equal(hub.length,4);
 assert.equal(junctionSurface(a,[{b,c:null,width:.22,z:1}],.22,1).length,4);
}
console.log('World-space road ribbon seam, ramp widths and junction geometry passed');

import {roadCorner,cornerSection,cornerRibbon} from './road-geometry.mjs';
{
 const a={x:0,y:0},arms=[{b:{x:1,y:0},c:null,width:.22,z:1},{b:{x:0,y:1},c:null,width:.22,z:10}];
 const c=roadCorner(a,arms,.22,1);assert.ok(c);
 for(const [i,t] of [[0,0],[1,1]]){
  const v=arms[i],arm=section(a,v.b,null,c.from[i],.22,.22,1,v.z),bend=cornerSection(c,t);
  assert.ok(Math.hypot(arm.x-bend.x,arm.y-bend.y)<1e-9);assert.ok(Math.abs(arm.z-bend.z)<1e-9);
  const other=i===0?bend.right:bend.left;assert.ok(Math.hypot(arm.left[0]-other[0],arm.left[1]-other[1])<1e-9);
 }
 assert.ok(cornerRibbon(c).flat().every(Number.isFinite));
 assert.equal(roadCorner(a,[arms[0],{...arms[0],b:{x:-1,y:0}}],.22,1),null);
 assert.equal(roadCorner(a,[arms[0],{...arms[1],width:.36}],.22,1),null);
}
console.log('Road corner tangent, slope and cross-section continuity passed');

import {makeRoadLab,LAB_ID,LAB_CASES} from './visual-lab.mjs';
import {detectRoundabouts as labRoundabouts,roadNeighbors as labNeighbors,roadTransition as labTransition,raisedRoad as labRaised,buriedRoad as labBuried} from './traffic.mjs';
{
 const e=createEngine(128),s=makeRoadLab(e.fresh),t=makeRoadLab(e.fresh),k=(x,y)=>e.id(64+x,64+y);
 assert.equal(s.seed,LAB_ID);assert.equal(JSON.stringify(s),JSON.stringify(t));assert.equal(LAB_CASES.length,10);
 const rings=labRoundabouts(s);assert.equal(rings.size,16);
 assert.equal(labNeighbors(s,k(0,0)).length,4);assert.equal(labNeighbors(s,k(-2,-13)).length,3);
 assert.equal(labTransition(s.tiles[k(-16,-12)],s.tiles[k(-16,-13)]),'entry');
 assert.ok(labNeighbors(s,k(-14,13)).includes(k(-12,13)));assert.ok(!labNeighbors(s,k(-13,13)).includes(k(-14,13)));
 assert.ok(labRaised(s.tiles[k(0,13)]));assert.equal(s.tiles[k(0,13)].terrain,'water');
 assert.ok(labBuried(s.tiles[k(12,13)]));assert.ok(labNeighbors(s,k(12,13)).includes(k(14,13)));
}
console.log('Deterministic road lab, junctions, roundabouts, access, bridge and tunnel fixtures passed');

import {circleSection,sampledRibbon,roundaboutApproach,highwayAccessGeometry,angleDelta} from './road-geometry.mjs';
{
 const c={x:0,y:0},r=1,half=.22,z=1;
 const a=circleSection(c,r,Math.PI/4,half,z),b=circleSection(c,r,Math.PI/2+angleDelta(Math.PI/2,0)*.5,half,z);
 assert.deepEqual(a.left,b.left);assert.ok(Math.abs(Math.hypot(a.x,a.y)-1)<1e-9);
 const approach=roundaboutApproach(c,1,{x:1,y:0},{x:2,y:0},half,z,z);
 assert.ok(Math.abs(Math.hypot(approach(0).x,approach(0).y)-1)<1e-9);assert.equal(approach(1).x,2);
 assert.ok(sampledRibbon(approach).flat().every(Number.isFinite));
 const ramp=highwayAccessGeometry({x:0,y:0},{x:0,y:1},{x:1,y:0},1,1);
 const start=ramp(0),end=ramp(1);assert.ok(Math.abs(start.nx)<1e-9);assert.ok(start.w<end.w);assert.equal(end.y,1);
 const left=sampledRibbon(ramp,0,.5),right=sampledRibbon(ramp,.5,1);
 assert.deepEqual(left[24],right[0]);assert.deepEqual(left[25],right.at(-1));
}
console.log('Roundabout arc seams, deflected access and tangent highway ramp geometry passed');

{
 const a={x:0,y:0},w=.22;
 const arms=[[1,0],[0,1],[-1,0],[0,-1]].map(([x,y])=>({b:{x,y},c:null,width:w,z:1}));
 for(const layout of [arms,arms.slice(0,3),[arms[2],arms[0],arms[3],arms[1]]]){
  const poly=junctionSurface(a,layout,w,1);
  assert.ok(poly.length>4&&poly.flat().every(Number.isFinite));
  const area=poly.reduce((sum,p,i)=>sum+p[0]*poly[(i+1)%poly.length][1]-p[1]*poly[(i+1)%poly.length][0],0);
  assert.ok(area>0);
  assert.ok(poly.some(p=>p[0]>w&&p[1]>w),'filled rounded corner');
  assert.ok(poly.every(p=>Math.abs(p[0])<=.48&&Math.abs(p[1])<=.48),'bounded fillet');
 }
 assert.deepEqual(junctionSurface(a,arms,w,1),junctionSurface(a,[...arms].reverse(),w,1));
 const tight=[arms[0],{...arms[1],b:{x:1,y:.5}}];
 assert.equal(roadCorner(a,tight,w,1),null);
 const approach=roundaboutApproach(a,1,{x:1,y:0},{x:2,y:0},w,1,1);
 const start=approach(0),end=approach(1);
 assert.ok(Math.abs(start.x*start.ny-start.y*start.nx)<1e-9,'ring tangent');
 assert.ok(Math.abs(end.nx)<1e-9,'outgoing arm tangent');
}
console.log('Bounded rounded junctions, narrow-bend guard and tangent roundabout joins passed');

import {accessTaper,zebraCrossing} from './road-geometry.mjs';
{
 const a={x:0,y:0},w=.36;
 for(const sign of [-1,1]){
  const ramp=highwayAccessGeometry(a,{x:0,y:sign},{x:1,y:0},1,1),shape=accessTaper(a,ramp,w);
  assert.ok(shape.points.flat().every(Number.isFinite));
  assert.ok(shape.points.every(p=>Math.abs(p[0])<=.47&&p[1]*sign>=w-.036));
  assert.ok(shape.points.some(p=>p[1]*sign>w+.12));
  const curb=accessTaper(a,ramp,w,.06);
  assert.ok(Math.abs(Math.abs(curb.points[3][1])-Math.abs(shape.points[3][1])-.06)<1e-9);
 }
 const sample=t=>section(a,{x:1,y:0},null,t,.22,.22,1,1);
 const crosswalk=zebraCrossing(sample,1);
 assert.ok(crosswalk.length>=3);
 assert.ok(crosswalk.flat().every(p=>p[0]>=.34&&p[0]<=.44&&Math.abs(p[1])<=.185001));
 assert.deepEqual(zebraCrossing(sample,.5),[]);
}
console.log('Highway auxiliary taper bounds and asphalt-clipped zebra crossings passed');

import {ADVANCED_LAB_ID,ADVANCED_LAB_CASES} from './visual-lab.mjs';
{
 const e=createEngine(128),s=makeRoadLab(e.fresh,ADVANCED_LAB_ID),k=(x,y)=>e.id(64+x,64+y);
 assert.equal(s.seed,ADVANCED_LAB_ID);assert.equal(ADVANCED_LAB_CASES.length,10);
 assert.equal(JSON.stringify(s),JSON.stringify(makeRoadLab(e.fresh,ADVANCED_LAB_ID)));
 assert.equal(labNeighbors(s,k(-13,-13)).length,4);
 assert.equal(labNeighbors(s,k(0,-13)).length,3);
 assert.ok(labNeighbors(s,k(-14,-3)).includes(k(-13,-3)));
 assert.ok(labNeighbors(s,k(-17,0)).includes(k(-16,1)));
 assert.ok(!labNeighbors(s,k(-13,0)).includes(k(-14,0)));
 assert.ok(labNeighbors(s,k(-14,0)).includes(k(-12,0)));
 assert.ok(labRaised(s.tiles[k(-13,11)]));assert.equal(s.tiles[k(-13,11)].terrain,'water');
 assert.ok(labBuried(s.tiles[k(0,11)]));
 assert.equal(labNeighbors(s,k(13,13)).length,4);
 assert.throws(()=>makeRoadLab(e.fresh,'unknown'));
}
console.log('Advanced road lab determinism, oblique/Y junctions, interchange, bridge and tunnel fixtures passed');

import {straightThrough,medianHalf} from './road-geometry.mjs';
{
 const a={x:0,y:0},u={b:{x:1,y:0}},v={b:{x:-1,y:0}};
 assert.ok(straightThrough(a,[u,v]));assert.ok(!straightThrough(a,[u,v,{b:{x:0,y:1}}]));
 assert.ok(!straightThrough(a,[u,{b:{x:0,y:1}}]));assert.ok(!straightThrough(a,[u,{...v,access:true}]));
 const sample=t=>section(a,u.b,null,t,.31,.31,1,1),flat=medianHalf(sample,.055),taper=medianHalf(sample,.055,true);
 assert.ok(flat.flat().every(Number.isFinite));assert.ok(flat.every(p=>Math.abs(p[1])<=.055001));
 assert.deepEqual(taper[8],taper[9]);assert.equal(taper[8][0],.5);
 assert.equal(Math.abs(flat[8][1]),.055);
}
console.log('Straight-through furniture eligibility and bounded median tapers passed');

import {roadGrain,slopeSkirts,containsRoadPoint} from './road-geometry.mjs';
{
 const a={x:0,y:0},b={x:1,y:0},sample=t=>section(a,b,null,t,.22,.22,1,10);
 const grain=roadGrain(sample,0,.5,13);
 assert.deepEqual(grain,roadGrain(sample,0,.5,13));assert.notDeepEqual(grain,roadGrain(sample,0,.5,14));
 assert.ok(grain.every(p=>p.x>0&&p.x<.5&&Math.abs(p.y)<=.185001&&Math.abs(p.z-(1+9*p.x+.12))<1e-8));
 const skirts=slopeSkirts(sample,0);assert.equal(skirts.length,2);
 assert.ok(skirts.every(p=>p[0][2]===0&&p[1][2]===0&&p[2][2]===5.5));
 assert.deepEqual(slopeSkirts(t=>section(a,b,null,t,.22,.22,10,1),9),[]);
 const concave=[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]];
 assert.ok(containsRoadPoint(concave,.5,3));assert.ok(containsRoadPoint(concave,3,.5));
 assert.ok(!containsRoadPoint(concave,2,2));assert.ok(containsRoadPoint(concave,1,2));
 assert.ok(!containsRoadPoint([[0,0],[1,0],[2,0]],1,0));
}
console.log('World-space material grain, low-side slope support and concave road picking passed');

import {simpleRibbon} from './road-geometry.mjs';
{
 for(const [radius,outer] of [[1,2],[2.08,3]])for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const center={x:0,y:0},node={x:radius*Math.cos(angle),y:radius*Math.sin(angle)},end={x:outer*Math.cos(angle),y:outer*Math.sin(angle)};
  const sample=roundaboutApproach(center,radius,node,end,.22,1,1);
  for(const extra of [0,.065])for(const [from,to] of [[0,.52],[.49,1]])assert.ok(simpleRibbon(sampledRibbon(sample,from,to,extra)),'unfolded roundabout approach');
 }
 const e=createEngine(24),s=e.fresh('exit-queue');for(const tile of s.tiles){tile.terrain='grass';tile.elevation=0;}s.money=100000;
 e.buildArea(s,{x:12,y:12},{x:16,y:12},'highway');e.buildArea(s,{x:16,y:12},{x:19,y:12},'citystreet');
 const path=[14,15,16,17,18].map(x=>e.id(x,12)),segments=highwaySegments(s,path,1);
 const i=segments.findIndex(v=>v.transition==='exit');assert.ok(i>=0);
 const trips=Array.from({length:6},()=>({path,start:400,end:450,segments}));
 const forecast=laneForecast(s,trips.map((trip,id)=>({citizen:{id},trips:[trip]})));
 assert.equal(forecast.exitWait.get(trips[0]).get(i),0);
 assert.equal(forecast.exitWait.get(trips[5]).get(i),10);
 assert.ok(forecast.spillback.size>0);
}
console.log('Roundabout offset safety, directional merge isolation and exit discharge queues passed');

import {directionalLaneProfiles} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('avenue-lanes');for(const tile of s.tiles){tile.terrain='grass';tile.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:12,y:12},{x:19,y:12},'avenue').error,null);
 const path=[13,14,15,16,17,18].map(x=>e.id(x,12));
 const inside=highwaySegments(s,path,2),outside=highwaySegments(s,path,1);
 assert.ok(inside.every(v=>v.avenue&&v.lane===1&&v.capacity===3&&v.offset===.12));
 assert.ok(outside.every(v=>v.avenue&&v.lane===0&&v.capacity===3&&v.offset===.245));
 const trips=[inside,outside].map(segments=>({path,start:400,end:450,segments}));
 const forecast=laneForecast(s,trips.map((trip,id)=>({citizen:{id},trips:[trip]})));
 assert.ok([...forecast.laneLoad.keys()].some(k=>k.includes(':'+1+':')));
 assert.ok([...forecast.laneLoad.keys()].some(k=>k.includes(':'+0+':')));
 const reverse=highwaySegments(s,[...path].reverse(),2);assert.equal(reverse[0].offset,inside[0].offset);
 assert.equal(directionalLaneProfiles.avenue.capacity*4,12);
 // A narrow road connection uses the outer lane; its endpoint offset is
 // inherited by the subsequent edge instead of jumping at the node.
 const narrow=e.id(19,12);s.tiles[narrow].roadType='citystreet';
 const mixed=highwaySegments(s,[...path,narrow],2);
 assert.equal(mixed.at(-2).lane,0);assert.equal(mixed.at(-1).startOffset,mixed.at(-2).endOffset);
}
console.log('Four-lane avenue directional capacity and continuous lane transitions passed');

{
 const a={x:0,y:0},w=roadHalfWidth.citystreet;
 assert.ok(w>=.27);assert.ok(roadHalfWidth.highway>=.42);
 const arms=[{b:{x:1,y:0},c:null,width:w,z:1},{b:{x:0,y:1},c:null,width:w,z:1}];
 const bend=roadCorner(a,arms,w,1,.13);assert.ok(bend);
 assert.ok(Math.abs(bend.radius-.49)<1e-9);
 for(let i=0;i<=16;i++){
  const s=cornerSection(bend,i/16,.13);
  assert.ok(Math.abs(Math.hypot(s.x-bend.center.x,s.y-bend.center.y)-bend.radius)<1e-9);
 }
 assert.ok(simpleRibbon(cornerRibbon(bend,.13)));
 const ramp=highwayAccessGeometry(a,{x:0,y:1},{x:1,y:0},1,1,w);
 assert.equal(ramp(1).w,w);
 const round=roundaboutApproach(a,1,{x:1,y:0},{x:2,y:0},w,1,1);
 for(const [from,to] of [[0,.52],[.49,1]])assert.ok(simpleRibbon(sampledRibbon(round,from,to,.065)));
}
console.log('Wider carriageways and constant-radius sidewalk-safe corners passed');

import {roadProfile,validRoadProfile} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('road-profiles');for(const v of s.tiles){v.terrain='grass';v.elevation=0;}s.money=100000;
 const from={x:13,y:12},to={x:19,y:12},k=e.id(16,12);
 assert.equal(e.buildArea(s,from,to,'highway','grid',0,{roadProfile:'highway-six'}).error,null);
 assert.equal(roadProfile(s.tiles[k]).lanesForward,3);assert.equal(roadCapacity(s,k),30);
 const path=[14,15,16,17,18].map(x=>e.id(x,12));
 for(let lane=0;lane<3;lane++)assert.ok(highwaySegments(s,path,lane).every(v=>v.lane===lane&&v.capacity===5));
 assert.equal(e.plan(s,from,to,'highway','grid',0,{roadProfile:'avenue-green'}).error,'Invalid road profile');
 assert.equal(e.buildArea(s,from,to,'highway','grid',0,{convert:true,roadProfile:'highway-four'}).error,null);
 assert.equal(roadProfile(s.tiles[k]).lanesForward,2);assert.equal(roadCapacity(s,k),20);
 const left={x:13,y:15},right={x:19,y:15},j=e.id(16,15);
 assert.equal(e.buildArea(s,left,right,'avenue','grid',0,{roadProfile:'avenue-concrete'}).error,null);
 assert.equal(roadProfile(s.tiles[j]).median,'physical');
 assert.equal(roadProfile(e.migrate(JSON.parse(JSON.stringify(s))).tiles[j]).median,'physical');
 assert.ok(validRoadProfile('avenue','avenue-open'));
}
console.log('Selectable road profiles, six-lane highway capacity, conversion and save migration passed');

import {PROFILE_LAB_ID,PROFILE_LAB_CASES} from './visual-lab.mjs';
{
 const e=createEngine(128),s=makeRoadLab(e.fresh,PROFILE_LAB_ID),k=(x,y)=>e.id(x+64,y+64);
 assert.equal(PROFILE_LAB_CASES.length,10);
 assert.equal(JSON.stringify(s),JSON.stringify(makeRoadLab(e.fresh,PROFILE_LAB_ID)));
 for(const [y,key] of [[-17,'avenue-open'],[-14,'avenue-painted'],[-11,'avenue-concrete'],[-8,'avenue-green']])assert.equal(s.tiles[k(0,y)].roadProfile,key);
 assert.equal(roadProfile(s.tiles[k(13,-15)]).lanesForward,2);
 assert.equal(roadProfile(s.tiles[k(13,-11)]).lanesForward,3);
 assert.ok(labNeighbors(s,k(-14,0)).includes(k(-13,0)));
 assert.equal(roadProfile(s.tiles[k(-14,0)]).lanesForward,3);assert.equal(roadProfile(s.tiles[k(-13,0)]).lanesForward,2);
 assert.ok(labRaised(s.tiles[k(0,13)]));assert.equal(roadProfile(s.tiles[k(0,13)]).lanesForward,3);
}
console.log('Profile lab catalog, deterministic cameras and lane-drop fixtures passed');

import {isOneWay,drivingNeighbors as oneWayNeighbors,fastestRoadTree as directedTree,fastestRoadPath as directedPath} from './traffic.mjs';
import {DIRECTION_LAB_ID,DIRECTION_LAB_CASES} from './visual-lab.mjs';
{
 const e=createEngine(24),s=e.fresh('one-way');for(const v of s.tiles){v.terrain='grass';v.elevation=0;}s.money=100000;
 const a={x:13,y:12},b={x:18,y:12},k=e.id(15,12),next=e.id(16,12);
 assert.equal(e.buildArea(s,a,b,'citystreet','grid',0,{roadProfile:'street-oneway'}).error,null);
 assert.ok(isOneWay(s.tiles[k]));assert.equal(roadProfile(s.tiles[k]).lanesBackward,0);
 assert.equal(roadCapacity(s,k),6);assert.ok(oneWayNeighbors(s,k).includes(next));assert.ok(!oneWayNeighbors(s,next).includes(k));
 assert.ok(isOneWay(e.migrate(JSON.parse(JSON.stringify(s))).tiles[k]));
 assert.equal(e.buildArea(s,b,a,'citystreet','grid',0,{convert:true,roadProfile:'street-oneway'}).error,null);
 assert.ok(oneWayNeighbors(s,next).includes(k));assert.ok(!oneWayNeighbors(s,k).includes(next));
 assert.equal(e.buildArea(s,a,b,'citystreet','grid',0,{convert:true,roadProfile:'street-twoway'}).error,null);
 assert.ok(oneWayNeighbors(s,k).includes(next)&&oneWayNeighbors(s,next).includes(k));
 const large=createEngine(128),lab=makeRoadLab(large.fresh,DIRECTION_LAB_ID),i=(x,y)=>large.id(x+64,y+64);
 const start=i(-12,-2),end=i(-6,-2),forward=directedPath(directedTree(lab,[start]),[end]),back=directedPath(directedTree(lab,[end]),[start]);
 assert.ok(forward&&back&&back.length>forward.length);
 const citizen={id:2,home:start,job:end,route:forward},trips=dailyRoutine(citizen,lab);
 assert.deepEqual(trips[1].path,back);
 assert.equal(DIRECTION_LAB_CASES.length,3);
 const loop=i(6,-3),loopEnd=i(7,-3);assert.ok(oneWayNeighbors(lab,loop).includes(loopEnd));assert.ok(!oneWayNeighbors(lab,loopEnd).includes(loop));
}
console.log('One-way direction, conversion, saved flow and legal return detours passed');

import {directionalOffsets} from './traffic.mjs';
import {ASYMMETRIC_LAB_ID,ASYMMETRIC_LAB_CASES} from './visual-lab.mjs';
{
 const e=createEngine(24),s=e.fresh('asymmetric');for(const v of s.tiles){v.terrain='grass';v.elevation=0;}s.money=100000;
 const a={x:13,y:12},b={x:19,y:12},k=e.id(16,12),path=[14,15,16,17,18].map(x=>e.id(x,12));
 assert.equal(e.buildArea(s,a,b,'avenue','grid',0,{roadProfile:'avenue-oneway'}).error,null);
 assert.ok(isOneWay(s.tiles[k]));assert.equal(roadProfile(s.tiles[k]).lanesForward,3);assert.equal(roadCapacity(s,k),9);
 assert.ok(!oneWayNeighbors(s,k).includes(e.id(15,12)));
 for(let i=0;i<3;i++)assert.ok(highwaySegments(s,path,i).every(v=>v.lane===i&&v.capacity===3));
 assert.equal(e.buildArea(s,a,b,'avenue','grid',0,{convert:true,roadProfile:'avenue-asymmetric'}).error,null);
 assert.equal(roadProfile(s.tiles[k]).lanesBackward,1);assert.equal(roadCapacity(s,k),9);
 assert.equal(directionalOffsets(s.tiles[k],1,0).length,2);assert.equal(directionalOffsets(s.tiles[k],-1,0).length,1);
 assert.ok(highwaySegments(s,path,2).every(v=>v.lane===1));
 assert.ok(highwaySegments(s,[...path].reverse(),2).every(v=>v.lane===0));
 assert.ok(oneWayNeighbors(s,k).includes(e.id(15,12)));
 const loaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.equal(directionalOffsets(loaded.tiles[k],-1,0).length,1);
 const big=createEngine(128),lab=makeRoadLab(big.fresh,ASYMMETRIC_LAB_ID);assert.equal(ASYMMETRIC_LAB_CASES.length,3);
 assert.equal(JSON.stringify(lab),JSON.stringify(makeRoadLab(big.fresh,ASYMMETRIC_LAB_ID)));
}
console.log('Three-lane one-way and asymmetric directional capacity and persistence passed');

import {URBAN_LAB_ID,URBAN_LAB_CASES} from './visual-lab.mjs';
import {approachStopLine} from './road-geometry.mjs';
import {commuterPool as urbanLabPool,trafficFrame as urbanLabCars,pedestrianFrame as urbanLabWalkers} from './traffic.mjs';
{
 const e=createEngine(128),prepare=s=>{e.initializeInventories(s);e.syncCitizens(s);},s=makeRoadLab(e.fresh,URBAN_LAB_ID,prepare);
 assert.equal(URBAN_LAB_CASES.length,6);assert.equal(s.pop,132);
 assert.ok(s.citizens.some(c=>c.job!==null&&c.route?.length>1));
 assert.ok(s.tiles.some(v=>v.kind==='footpath'));assert.ok(s.tiles.some(v=>v.kind==='supermarket'));
 const pool=urbanLabPool(s);assert.ok(pool.total>0);
 assert.ok(Array.from({length:30},(_,i)=>390+i*5).some(m=>urbanLabCars(pool,m).length>0));
 assert.deepEqual(s,makeRoadLab(e.fresh,URBAN_LAB_ID,prepare));
 const sample=t=>section({x:0,y:0},{x:1,y:0},null,t,.27,.27,1,1);
 const bar=approachStopLine(sample,1);assert.equal(bar.length,4);assert.ok(bar.every(p=>p[1]<0&&p[0]<=.5));
 assert.equal(approachStopLine(sample,.5).length,0);
}
console.log('Living city lab, real commuters, deterministic fixture and incoming stop lines passed');

import {cameraPoint,cameraCell,cameraDepth,cameraFrontSides} from './road-geometry.mjs';
{
 for(let r=0;r<4;r++){
  for(const [x,y] of [[0,0],[127,127],[17,83],[64,64]]){
   const p=cameraCell(x,y,128,r);assert.deepEqual(cameraCell(p.x,p.y,128,-r),{x,y});
   assert.ok(p.x>=0&&p.x<128&&p.y>=0&&p.y<128);
   for(const [dx,dy] of cameraFrontSides(r))assert.equal(cameraDepth(x+dx,y+dy,128,r)-cameraDepth(x,y,128,r),1);
  }
  const p=cameraPoint(12.125,37.875,128,r);assert.deepEqual(cameraPoint(p.x,p.y,128,-r),{x:12.125,y:37.875});
 }
 assert.deepEqual(cameraPoint(64,64,128,3),{x:64,y:64});
}
console.log('Four camera orientations, inverse fine-grid picking and front-facing depth passed');

import {BUILDING_LAB_ID,BUILDING_LAB_CASES,STRESS_LAB_ID,STRESS_LAB_CASES} from './visual-lab.mjs';
{
 const e=createEngine(128),gallery=makeRoadLab(e.fresh,BUILDING_LAB_ID),stress=makeRoadLab(e.fresh,STRESS_LAB_ID);
 assert.equal(BUILDING_LAB_CASES.length,5);assert.equal(STRESS_LAB_CASES.length,2);
 const assets=gallery.tiles.filter(v=>v.kind);
 assert.equal(assets.length,36);assert.ok(assets.every(v=>e.catalog[v.kind]&&v.kind!=='road'));
 assert.ok(stress.tiles.filter(v=>e.catalog[v.kind]?.urban).length>700);
 assert.ok(stress.tiles.filter(v=>v.kind==='road').length>600);
 assert.deepEqual(gallery,makeRoadLab(e.fresh,BUILDING_LAB_ID));
 assert.deepEqual(stress,makeRoadLab(e.fresh,STRESS_LAB_ID));
}
console.log('Isolated building catalogue and deterministic dense rendering fixture passed');

import {SPATIAL_LAB_ID,SPATIAL_LAB_CASES,SPATIAL_DIVISIONS,makeSpatialStudy} from './visual-lab.mjs';
{
 assert.equal(SPATIAL_LAB_CASES.length,5);
 const sizes=SPATIAL_DIVISIONS.map(n=>makeSpatialStudy(n));
 for(const s of sizes){
  assert.equal(s.size,16);assert.equal(s.cellCount,256*s.divisions**2);
  assert.equal(s.faces.length,2*s.cellCount);assert.equal(s.vertexCount,(16*s.divisions+1)**2);
  assert.ok(s.buildings.every(b=>b.w>=s.step&&b.d>=s.step&&Math.abs(b.x*s.divisions-Math.round(b.x*s.divisions))<1e-8));
  assert.ok(s.roads.every(path=>path.every(p=>p.every(v=>Math.abs((v*s.divisions-.5)-Math.round(v*s.divisions-.5))<1e-8))));
  assert.deepEqual(s,makeSpatialStudy(s.divisions));
 }
 assert.ok(sizes.at(-1).roadError<sizes[0].roadError);
 assert.equal(makeRoadLab(createEngine(128).fresh,SPATIAL_LAB_ID).tiles.filter(v=>v.kind).length,0);
}
console.log('Spatial lab: fixed dimensions, actual terrain tessellation, quantized anchors and footprints passed');

import {anchorDivisions,anchorOffset,encodeRoadAnchor} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('fine-eight');for(const v of s.tiles){v.kind=null;v.terrain='grass';v.elevation=0;}s.money=100000;
 const a={x:5,y:7,subX:5,subY:3,divisions:8},b={x:10,y:7,subX:6,subY:3,divisions:8};
 assert.equal(e.buildArea(s,a,b,'citystreet','diagonal').error,null);
 const k=e.id(10,7);assert.deepEqual(s.tiles[k].roadAnchor,[6,3,8]);assert.deepEqual(roadPoint(s,k),{x:10.8125,y:7.4375});
 assert.equal(s.tiles.length,576);assert.ok(e.roadMicroMask(s,k)>0);
 const reloaded=e.migrate(JSON.parse(JSON.stringify(s)));assert.deepEqual(reloaded.tiles[k].roadAnchor,[6,3,8]);assert.deepEqual(roadPoint(reloaded,k),roadPoint(s,k));
 assert.equal(anchorOffset([1,1],0),.375);assert.equal(anchorDivisions([1,1]),4);assert.equal(anchorDivisions([6,3,8]),8);
 assert.equal(validRoadAnchor([8,0,8]),false);assert.equal(validRoadAnchor([1,1,16]),false);
 assert.deepEqual(encodeRoadAnchor(1,2),[1,2]);
 const legacy={x:6,y:10,subX:1,subY:1},end={x:10,y:10,subX:1,subY:1};
 assert.equal(e.buildArea(s,legacy,end,'citystreet','diagonal').error,null);
 assert.deepEqual(s.tiles[e.id(10,10)].roadAnchor,[1,1]);
}
console.log('Mixed legacy and eighth-parcel anchors, persistence and unchanged simulation grid passed');

{
 const e=createEngine(24),s=e.fresh('collision64');for(const v of s.tiles){v.kind=null;v.terrain='grass';v.elevation=0;}s.money=100000;
 const k=e.id(8,8),p={x:8,y:8,subX:7,subY:7,divisions:8};
 const preview=e.plan(s,p,p,'road','diagonal');
 assert.equal(preview.error,null);assert.ok(preview.micro.every(v=>v.divisions===8&&typeof v.mask==='bigint'));
 assert.equal(e.buildArea(s,p,p,'road','diagonal').error,null);
 const mask=e.roadMicroMask(s,k);
 assert.ok(mask&(1n<<63n));assert.equal(mask&1n,0n);
 assert.equal(e.roadMicroMask(s,e.id(0,0)),0n);
 const cells=e.roadMicroCells(s,k);assert.ok(cells.some(v=>v.subX===7&&v.subY===7));
 assert.equal(cells.length,mask.toString(2).replace(/0/g,'').length);
 assert.ok(e.roadMicroMask(s,k,4)&(1n<<15n));
 assert.equal(e.roadMicroMask(e.migrate(JSON.parse(JSON.stringify(s))),k),mask);
 assert.ok(e.roadMicroMask(s,e.id(9,8)));assert.ok(e.place(s,9,8,'park'));
 assert.equal(e.place(s,8,8,'bulldoze'),null);assert.equal(e.roadMicroMask(s,e.id(9,8)),0n);
 assert.equal(e.place(s,9,8,'park'),null);
 assert.equal(s.tiles.length,576);
}
console.log('64-bit collision masks, upper-bit integrity, spillover and demolition release passed');

import {roadSegmentRecord,clipRoadSegment} from './traffic.mjs';
{
 const e=createEngine(24),s=e.fresh('segment-fragments');for(const v of s.tiles){v.kind=null;v.terrain='grass';v.elevation=0;}s.money=100000;
 s.tiles[e.id(12,12)].kind='road';
 assert.equal(e.buildArea(s,{x:11,y:6},{x:11,y:14},'road').error,null);
 assert.equal(e.buildArea(s,{x:5,y:10},{x:14,y:10},'road','grid',1).error,null);
 const k=e.id(11,10),left=e.id(10,10),right=e.id(12,10),up=e.id(11,9),down=e.id(11,11);
 const fragments=e.roadSegmentsAt(s,k);
 assert.equal(fragments.length,3);
 const span=fragments.find(v=>v.id===left+':'+right);assert.ok(span);
 assert.deepEqual(span.fragment.start,{x:11,y:10.5,deck:3});assert.deepEqual(span.fragment.end,{x:12,y:10.5,deck:3});
 assert.equal(fragments.filter(v=>v.fragment.start.deck===0).length,2);
 assert.ok(gradeNeighbors(s,k,24).includes(up)&&gradeNeighbors(s,k,24).includes(down));
 assert.ok(!gradeNeighbors(s,k,24).includes(left));
 assert.deepEqual(roadSegmentRecord(s,left,right),roadSegmentRecord(s,right,left));
 assert.equal(clipRoadSegment(span,0,0),null);
 assert.deepEqual(e.roadSegmentsAt(e.migrate(JSON.parse(JSON.stringify(s))),k),fragments);
 assert.equal(e.place(s,10,10,'bulldoze'),null);
 assert.ok(!e.roadSegmentsAt(s,k).some(v=>v.id===span.id));
}
console.log('Independent segment identity, clipped parcel fragments, grade separation and demolition passed');

import {createSpatialRoadGraph,spatialRoadRoute,spatialGraphFromCity} from './traffic.mjs';
import {makeIndependentRoadStudy} from './visual-lab.mjs';
{
 const {graph,route}=makeIndependentRoadStudy();
 assert.equal(graph.nodes.size,10);assert.equal(graph.segments.size,9);
 assert.deepEqual(graph.parcels.get('-2,0'),['a0','b0']);
 assert.deepEqual(route.nodes,['a0','a1','a2','a3','a4','b4','b3','b2','b1','b0']);
 assert.equal(route.minutes,119);
 assert.equal(spatialRoadRoute(graph,'b0','a0'),null);
 const isolated=createSpatialRoadGraph([...graph.nodes.values()],[...graph.segments.values()].filter(e=>e.id!=='turn'));
 assert.equal(spatialRoadRoute(isolated,'a0','b0'),null);
 const crossing=createSpatialRoadGraph([{id:'a',x:0,y:.5},{id:'b',x:1,y:.5},{id:'c',x:.5,y:0},{id:'d',x:.5,y:1}],[{id:'ab',a:'a',b:'b'},{id:'cd',a:'c',b:'d'}]);
 assert.equal(spatialRoadRoute(crossing,'a','d'),null);
 assert.throws(()=>createSpatialRoadGraph([{id:'a',x:0,y:0},{id:'a',x:1,y:1}],[]));
 const e=createEngine(24),s=e.fresh('spatial-adapter');for(const v of s.tiles){v.terrain='grass';v.elevation=0;}s.money=100000;
 assert.equal(e.buildArea(s,{x:13,y:12},{x:18,y:12},'citystreet','grid',0,{roadProfile:'street-oneway'}).error,null);
 const adapted=spatialGraphFromCity(s),start=String(e.id(14,12)),end=String(e.id(17,12));
 assert.ok(spatialRoadRoute(adapted,start,end));assert.equal(spatialRoadRoute(adapted,end,start),null);
}
console.log('Geometry-first graph prototype, independent same-parcel nodes and explicit directed routes passed');

import {planSpatialRoad,removeSpatialRoad,spatialEditorPoint} from './traffic.mjs';
{
 const empty=createSpatialRoadGraph([],[]);
 const p=planSpatialRoad(empty,{x:-2.9,y:-.8},{x:2.1,y:-.8},true);
 assert.equal(p.error,null);assert.equal(empty.nodes.size,0);
 const q=planSpatialRoad(p.graph,{x:-2.9,y:-.3},{x:2.1,y:-.3},true);
 assert.equal(q.error,null);assert.equal(q.graph.segments.size,2);
 assert.equal(spatialRoadRoute(q.graph,p.edge.a,q.edge.b),null);
 const overlap=planSpatialRoad(q.graph,{x:0,y:-1.8},{x:0,y:1.8});
 assert.ok(overlap.error);assert.equal(overlap.graph,q.graph);
 const connector=planSpatialRoad(q.graph,p.b,q.b);
 assert.equal(connector.error,null);
 assert.ok(spatialRoadRoute(connector.graph,p.edge.a,q.edge.b));
 assert.equal(spatialRoadRoute(connector.graph,q.edge.b,p.edge.a),null);
 const demolished=removeSpatialRoad(connector.graph,connector.edge.id);
 assert.equal(spatialRoadRoute(demolished,p.edge.a,q.edge.b),null);
 assert.equal(removeSpatialRoad(demolished,p.edge.id).nodes.size,2);
 assert.equal(spatialEditorPoint(empty,{x:-.1,y:.1}).x,-.0625);
 assert.ok(planSpatialRoad(empty,{x:5,y:0},{x:6,y:0}).error);
}
console.log('Independent road editor transactions, clearance, direction, routing and demolition passed');

import {planSpatialJunctionRoad} from './traffic.mjs';
{
 const empty=createSpatialRoadGraph([],[]);
 const base=planSpatialRoad(empty,{x:-2.9,y:-.8},{x:2.1,y:-.8},true);
 assert.equal(base.error,null);
 const cross=planSpatialJunctionRoad(base.graph,{x:.1,y:-1.8},{x:.1,y:1.8});
 assert.equal(cross.error,null);assert.equal(cross.graph.nodes.size,5);assert.equal(cross.graph.segments.size,4);assert.equal(cross.junctions.length,1);
 assert.ok(spatialRoadRoute(cross.graph,base.edge.a,cross.b.id));
 assert.equal(spatialRoadRoute(cross.graph,base.edge.b,base.edge.a),null);
 assert.equal(base.graph.segments.size,1);
 const tee=planSpatialRoad(base.graph,{x:.1,y:1.8},{x:.1,y:base.a.y+.04},false,true);
 assert.equal(tee.error,null);assert.equal(tee.graph.nodes.size,4);assert.equal(tee.graph.segments.size,3);
 assert.ok(spatialRoadRoute(tee.graph,base.edge.a,tee.a.id));
 const shallow=planSpatialJunctionRoad(base.graph,{x:-2,y:base.a.y-.25},{x:2,y:base.a.y+.25});
 assert.ok(shallow.error);assert.equal(shallow.graph,base.graph);
 const parallel=planSpatialJunctionRoad(base.graph,{x:-2.9,y:base.a.y+.5},{x:2.1,y:base.a.y+.5});
 assert.equal(parallel.error,null);assert.equal(parallel.graph.segments.size,2);
 const multi=planSpatialJunctionRoad(parallel.graph,{x:.1,y:-1.8},{x:.1,y:1.8});
 assert.equal(multi.error,null);assert.equal(multi.graph.segments.size,7);assert.equal(multi.junctions.length,2);
 assert.ok(planSpatialRoad(base.graph,{x:.1,y:-1.8},{x:.1,y:1.8},false,false).error);
}
console.log('Automatic T/X junctions, multi-crossing, directional split and atomic rejection passed');

import {spatialArcGeometry,planSpatialArc,spatialEdgeDistance} from './traffic.mjs';
{
 const empty=createSpatialRoadGraph([],[]),from={x:-.9375,y:.0625},to={x:1.0625,y:.0625};
 const arc=spatialArcGeometry(from,to,2,1);
 assert.ok(Math.abs(arc.length-2*Math.PI/3)<1e-9);
 assert.deepEqual(arc.points[0],from);assert.deepEqual(arc.points.at(-1),to);
 assert.ok(arc.points.every(p=>Math.abs(Math.hypot(p.x-arc.center.x,p.y-arc.center.y)-2)<1e-8));
 const curve=planSpatialArc(empty,from,to,2,1,true);
 assert.equal(curve.error,null);assert.equal(curve.graph.nodes.size,2);
 const edge=curve.graph.segments.get(curve.edge.id);
 assert.ok(edge.arc);assert.ok(edge.length>2);
 assert.equal(spatialRoadRoute(curve.graph,curve.edge.a,curve.edge.b).minutes,edge.length*14);
 assert.equal(spatialRoadRoute(curve.graph,curve.edge.b,curve.edge.a),null);
 assert.ok(spatialEdgeDistance(arc.points[Math.floor(arc.points.length/2)],edge)<1e-9);
 assert.equal(planSpatialArc(empty,from,to,.5,1).graph,empty);
 assert.ok(planSpatialRoad(curve.graph,{x:.0625,y:-1.4375},{x:.0625,y:1.4375},false,true).error);
 assert.ok(planSpatialArc(curve.graph,from,to,4,-1).error);
 const mirror=planSpatialArc(empty,from,to,2,-1);assert.equal(mirror.error,null);
 assert.ok(mirror.points[Math.floor(mirror.points.length/2)].y<from.y);
 assert.equal(removeSpatialRoad(curve.graph,curve.edge.id).segments.size,0);
}
console.log('Circular radius, arc length, one-way routing, arc picking and collision checks passed');

import {spatialProfileGeometry} from './traffic.mjs';
{
 const local=spatialProfileGeometry('local'),wide=spatialProfileGeometry('highway-6'),green=spatialProfileGeometry('avenue-green'),asym=spatialProfileGeometry('avenue-3'),one=spatialProfileGeometry('avenue-3',true,false);
 assert.equal(local.halfWidth,.19);assert.ok(wide.halfWidth>green.halfWidth&&green.halfWidth>local.halfWidth);
 assert.deepEqual([asym.lanesForward,asym.lanesBackward],[2,1]);assert.deepEqual([one.lanesForward,one.lanesBackward],[3,0]);assert.equal(one.medianWidth,0);
 const empty=createSpatialRoadGraph([],[]),a={x:-2.9375,y:-.9375},b={x:2.0625,y:-.9375};
 const first=planSpatialRoad(empty,a,b,false,false,'highway-6');assert.equal(first.error,null);
 const edge=first.graph.segments.get(first.edge.id);assert.equal(edge.profile,'highway-6');assert.equal(edge.geometry.lanesForward,3);assert.equal(edge.minutes,20);
 assert.ok(planSpatialRoad(first.graph,{x:a.x,y:a.y+.5},{x:b.x,y:b.y+.5},false,false,'local').error);
 assert.equal(planSpatialRoad(first.graph,{x:a.x,y:a.y+1.25},{x:b.x,y:b.y+1.25},false,false,'local').error,null);
 const cross=planSpatialRoad(first.graph,{x:.0625,y:-1.6875},{x:.0625,y:1.6875},false,true,'street-2');
 assert.equal(cross.error,null);assert.equal([...cross.graph.segments.values()].filter(e=>e.profile==='highway-6').length,2);
 const arc=planSpatialArc(empty,{x:-.9375,y:.0625},{x:1.0625,y:.0625},2,1,false,'avenue-green');assert.equal(arc.error,null);assert.equal(arc.graph.segments.get(arc.edge.id).geometry.median,'green');
 assert.ok(planSpatialRoad(empty,a,b,false,false,'bad').error);
}
console.log('Spatial road profiles, asymmetric lanes, medians, width-aware clearance and split preservation passed');

import {planSpatialTransition,spatialSection,spatialMarkTracks,spatialEdgeHalfWidth,spatialTransitionMinLength,spatialEdgePoints} from './traffic.mjs';
{
 const empty=createSpatialRoadGraph([],[]),a={x:-2.9375,y:.0625},b={x:2.0625,y:.0625};
 const result=planSpatialTransition(empty,a,b,'highway-6','street-2');
 assert.equal(result.error,null);
 const edge=result.graph.segments.get(result.edge.id);
 assert.equal(edge.endProfile,'street-2');
 assert.equal(spatialSection(edge,0).halfWidth,edge.geometry.halfWidth);
 assert.equal(spatialSection(edge,1).halfWidth,edge.endGeometry.halfWidth);
 assert.ok(spatialSection(edge,.25).halfWidth>spatialSection(edge,.75).halfWidth);
 assert.equal(spatialEdgeHalfWidth(edge),edge.geometry.halfWidth);
 assert.equal(spatialMarkTracks(edge).length,4);
 assert.ok(spatialEdgePoints(edge).length>2);
 assert.equal(spatialRoadRoute(result.graph,edge.a,edge.b).minutes,50);
 assert.equal(planSpatialTransition(empty,a,{x:a.x+.5,y:a.y},'highway-6','street-2').graph,empty);
 assert.ok(planSpatialRoad(result.graph,{x:0,y:-1.4375},{x:0,y:1.4375},false,true).error);
 const restored=createSpatialRoadGraph([...result.graph.nodes.values()],[...result.graph.segments.values()]);
 assert.deepEqual(spatialSection(restored.segments.get(edge.id),.5),spatialSection(edge,.5));
 const one=planSpatialTransition(empty,a,b,'street-2','avenue-3',true);
 assert.equal(one.error,null);assert.equal(spatialRoadRoute(one.graph,one.edge.b,one.edge.a),null);
 assert.ok(spatialTransitionMinLength(edge.geometry,edge.endGeometry)>1);
}
console.log('Variable cross sections, lane taper tracks, minimum length, routing and collision checks passed');

import {spatialJunctionControls,spatialMovementAllowed,spatialControlledRoute} from './traffic.mjs';
{
 const nodes=[{id:'c',x:0,y:0},{id:'w',x:-2,y:0},{id:'e',x:2,y:0},{id:'n',x:0,y:-2},{id:'s',x:0,y:2}];
 const edges=[{id:'west',a:'w',b:'c',type:'avenue',profile:'avenue-4'},{id:'east',a:'c',b:'e',type:'avenue',profile:'avenue-4'},{id:'north',a:'c',b:'n',type:'citystreet',forward:true,backward:false},{id:'south',a:'s',b:'c',type:'citystreet',forward:true,backward:false}];
 const graph=createSpatialRoadGraph(nodes,edges),control=spatialJunctionControls(graph).get('c');
 assert.equal(control.kind,'signal');assert.equal(control.major,0);
 const west=control.arms.find(v=>v.edge==='west');
 assert.equal(west.laneMoves.length,2);assert.ok(west.laneMoves.some(v=>v.includes('straight')));assert.ok(west.laneMoves.some(v=>v.includes('left')));
 assert.equal(spatialMovementAllowed(control,'west','north'),true);assert.equal(spatialMovementAllowed(control,'west','south'),false);assert.equal(spatialMovementAllowed(control,'west','west'),false);
 assert.ok(spatialControlledRoute(graph,'w','n'));assert.equal(spatialControlledRoute(graph,'n','w'),null);
 const tee=createSpatialRoadGraph(nodes,edges.slice(0,3));assert.equal(spatialJunctionControls(tee).get('c').kind,'priority');
}
console.log('Spatial junction controls, legal lane movements and directed routing passed');

import {makeTrafficControlStudy} from './visual-lab.mjs';
import {spatialApproachDelay} from './traffic.mjs';
{
 const graph=makeTrafficControlStudy(),controls=spatialJunctionControls(graph);
 assert.equal(controls.size,3);
 const c=controls.get('c'),stop=controls.get('t'),yieldControl=controls.get('y2');
 assert.equal(c.kind,'signal');assert.equal(c.arms.find(v=>v.edge==='west').mount,'overhead');
 assert.equal(stop.arms.find(v=>v.edge==='minor').control,'stop');
 assert.equal(yieldControl.arms.find(v=>v.edge==='yieldNorth').control,'yield');
 assert.equal(spatialApproachDelay(stop,'minor',0),1);
 assert.equal(spatialApproachDelay(yieldControl,'yieldNorth',0),.5);
 assert.equal(spatialApproachDelay(c,'west',0),0);assert.equal(spatialApproachDelay(c,'west',6),10);
 const a=spatialControlledRoute(graph,'minor','e'),timed=spatialControlledRoute(graph,'minor','e',0);
 assert.equal(timed.minutes,a.minutes+1);
}
console.log('Traffic fixture, stop/yield control, overhead mounts and timed route estimates passed');

import {spatialDefaultSpeed,setSpatialSpeedLimit,spatialSpeedSigns} from './traffic.mjs';
{
 const empty=createSpatialRoadGraph([],[]),p=planSpatialRoad(empty,{x:-2.9375,y:-.9375},{x:2.0625,y:-.9375},false,false,'avenue-4');
 assert.equal(p.error,null);const original=p.graph.segments.get(p.edge.id);
 assert.equal(original.speedLimit,60);assert.equal(spatialDefaultSpeed('highway-6','street-2'),40);
 const edit=setSpatialSpeedLimit(p.graph,p.edge.id,30);
 assert.equal(edit.error,null);assert.equal(p.graph.segments.get(p.edge.id).speedLimit,60);
 assert.equal(spatialControlledRoute(edit.graph,original.a,original.b).minutes,2*original.minutes);
 assert.equal(setSpatialSpeedLimit(edit.graph,p.edge.id,80).graph,edit.graph);
 assert.equal(setSpatialSpeedLimit(edit.graph,p.edge.id,25).graph,edit.graph);
 const signs=spatialSpeedSigns(edit.graph.segments.get(p.edge.id));
 assert.equal(signs.length,2);assert.ok(signs.every(v=>v.limit===30));assert.ok(signs[0].y>original.start.y&&signs[1].y<original.start.y);
 const cross=planSpatialRoad(edit.graph,{x:.0625,y:-1.6875},{x:.0625,y:1.6875},false,true,'local');
 assert.equal(cross.error,null);assert.equal([...cross.graph.segments.values()].filter(e=>e.profile==='avenue-4'&&e.speedLimit===30).length,2);
 assert.equal(setSpatialSpeedLimit(edit.graph,p.edge.id).graph.segments.get(p.edge.id).speedLimit,60);
 const arc=planSpatialArc(empty,{x:-.9375,y:.0625},{x:1.0625,y:.0625},2,1,true,'street-2');
 assert.equal(spatialSpeedSigns(arc.graph.segments.get(arc.edge.id)).length,1);
}
console.log('Default and custom speed limits, travel time weights, split preservation and sign positions passed');

import {makeHighwayGuideStudy} from './visual-lab.mjs';
import {spatialHighwayGuides} from './traffic.mjs';
{
 const graph=makeHighwayGuideStudy(),signs=spatialHighwayGuides(graph);
 assert.equal(signs.length,2);
 const exit=signs.find(v=>v.kind==='exit'),entry=signs.find(v=>v.kind==='entry');
 assert.equal(exit.edge,'h1');assert.equal(exit.mount,'gantry');assert.equal(exit.continuation,true);
 assert.deepEqual(exit.targets,['off']);assert.ok(exit.x<graph.nodes.get('exit').x);
 assert.equal(entry.edge,'on');assert.equal(entry.mount,'post');assert.deepEqual(entry.targets,['h3']);
 assert.ok(spatialRoadRoute(graph,'west','townExit'));
 assert.equal(spatialRoadRoute(graph,'townExit','west'),null);
 assert.equal(spatialHighwayGuides(removeSpatialRoad(graph,'off')).some(v=>v.kind==='exit'),false);
 assert.equal(spatialHighwayGuides(removeSpatialRoad(graph,'on')).some(v=>v.kind==='entry'),false);
}
console.log('Directional highway guide signs, legal ramp links and removal passed');

import {spatialSignalPhase,spatialPedestrianPhase,spatialSignalWait,spatialPedestrianCrossings} from './traffic.mjs';
{
 const graph=makeTrafficControlStudy(),controls=spatialJunctionControls(graph),c=controls.get('c'),crossings=spatialPedestrianCrossings(graph,controls),signalCrossings=crossings.filter(v=>v.signal);
 assert.equal(signalCrossings.length,4);
 assert.ok(signalCrossings.every(v=>v.posts.length===2&&v.stripes.length>0&&v.stopDistance>v.distance));
 for(let i=0;i<64;i+=.25){
  if(spatialPedestrianPhase(c,i)==='walk'){assert.equal(spatialSignalPhase(c,i),-1);assert.ok(spatialSignalWait(c,0,i)>0&&spatialSignalWait(c,1,i)>0);}
  if(spatialSignalPhase(c,i)!==-1)assert.equal(spatialPedestrianPhase(c,i),'stop');
 }
 assert.equal(spatialPedestrianPhase(c,12),'walk');assert.equal(spatialPedestrianPhase(c,15),'stop');
 assert.equal(spatialSignalPhase(c,16),0);
 assert.equal(spatialPedestrianCrossings(makeHighwayGuideStudy()).length,0);
 assert.equal(spatialPedestrianCrossings(removeSpatialRoad(graph,'north')).filter(v=>v.signal).length,0);
}
console.log('Crosswalk geometry, pedestrian-exclusive signal cycle, stop distances and highway exclusion passed');
