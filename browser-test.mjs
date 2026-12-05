
const toolCategory={"citystreet":"roads","avenue":"roads","highway":"roads","footpath":"roads","residential":"zones","commercial":"zones","industrial":"zones","district":"zones","power":"services","water":"services","recycle":"services","park":"services","firestation":"services","clinic":"services","police":"services","mine":"resources","coalmine":"resources","ironmine":"resources","oilwell":"resources","farm":"resources","forestry":"resources","depot":"resources","steelmill":"industry","refinery":"industry","sawmill":"industry","foodplant":"industry","cementplant":"industry","toolworks":"industry","machineworks":"industry","furnitureworks":"industry","precastworks":"industry","flatten":"terrain","bulldoze":"terrain"};
async function selectBuildTool(page,kind){if(toolCategory[kind])await page.locator('[data-group='+toolCategory[kind]+']').click();await page.locator('[data-tool='+kind+']').click();}
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {createEngine} from './simulation.mjs';
const {fresh,place,buildArea,tick,id}=createEngine(24),largeId=(x,y)=>(y+52)*128+x+52;
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/')).ok)break;}catch{}if(i===49)throw Error('HTTP server unavailable');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:1280,height:800},{width:820,height:700}]){
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify({version:4,seed:'browser-empty',day:0,minute:360,money:6000,stone:0,materials:0,pop:0,citizens:[],nextCitizenId:1,tiles:Array.from({length:576},(_,i)=>({terrain:'grass',elevation:0,kind:i===300?'road':null,zone:null}))}));});
  await page.goto('http://127.0.0.1:8765/');
  const inspect=page.locator('[data-tool=inspect]'),panel=page.locator('#inspector'),title=page.locator('#inspect-title');
  await inspect.waitFor();
  await page.locator('#pause').click();
  assert.equal(await panel.isVisible(),false);
  await inspect.click();await panel.waitFor({state:'visible'});
  assert.equal(await title.textContent(),'Select a building');
  const canvas=await page.locator('#map').boundingBox();
  const cx=canvas.x+canvas.width/2,cy=canvas.y+canvas.height*.45;
  await page.mouse.click(cx,cy+12);
  assert.equal(await title.textContent(),'Road');
  const toggle=page.locator('#overlay-select'),legend=page.locator('#overlay-legend'),mode=page.locator('#overlay-mode');
  await toggle.selectOption('traffic');assert.equal(await legend.isVisible(),true);assert.equal(await toggle.inputValue(),'traffic');assert.match(await legend.innerText(),/Free flow/);assert.match(await page.locator('#inspect-rows').innerText(),/Current load/);
  await mode.selectOption('forecast');assert.match(await legend.innerText(),/Expected vehicles/);assert.equal(await title.textContent(),'Road');
  await toggle.selectOption('power');assert.equal(await legend.isVisible(),true);assert.equal(await mode.isVisible(),false);assert.match(await legend.innerText(),/Out of range/);
  await toggle.selectOption('water');assert.match(await legend.innerText(),/WATER/);assert.match(await legend.innerText(),/units delivered/);
  await toggle.selectOption('waste');assert.match(await legend.innerText(),/WASTE/);assert.match(await legend.innerText(),/Severe accumulation/);
  await toggle.selectOption('air');assert.match(await legend.innerText(),/AIR POLLUTION/);assert.match(await legend.innerText(),/Severe/);
  await toggle.selectOption('soil');assert.match(await legend.innerText(),/SOIL POLLUTION/);assert.match(await legend.innerText(),/Persistent soil/);
  await toggle.selectOption('fire');assert.match(await legend.innerText(),/FIRE PROTECTION/);assert.match(await legend.innerText(),/demand covered/);
  await toggle.selectOption('health');assert.match(await legend.innerText(),/HEALTHCARE/);
  await toggle.selectOption('security');assert.match(await legend.innerText(),/POLICE/);
  await toggle.selectOption('wellbeing');assert.match(await legend.innerText(),/WELLBEING/);
  await toggle.selectOption('landValue');assert.match(await legend.innerText(),/LAND VALUE/);assert.match(await legend.innerText(),/Mean lot value/);
  await toggle.selectOption('urbanDensity');assert.match(await legend.innerText(),/URBAN DENSITY/);await toggle.selectOption('urbanQuality');assert.match(await legend.innerText(),/BUILDING QUALITY/);
  await toggle.selectOption('buildingCondition');assert.match(await legend.innerText(),/BUILDING CONDITION/);assert.match(await legend.innerText(),/Abandoned/);
  await toggle.selectOption('residentWealth');assert.match(await legend.innerText(),/RESIDENT INCOME CLASSES/);assert.match(await legend.innerText(),/High income/);
  await toggle.selectOption('industryStatus');assert.match(await legend.innerText(),/INDUSTRY STATUS/);assert.match(await legend.innerText(),/Missing inputs/);
  await toggle.selectOption('resourceCoal');assert.match(await legend.innerText(),/COAL RICHNESS/);assert.match(await legend.innerText(),/25% minimum richness/);
  await toggle.selectOption('resourceOil');assert.match(await legend.innerText(),/OIL RICHNESS/);
  await toggle.selectOption('none');assert.equal(await legend.isVisible(),false);assert.equal(await title.textContent(),'Road');
  await page.locator('#close-inspector').click();assert.equal(await panel.isVisible(),false);
  for(const angle of ['90°','180°','270°','0°']){await page.locator('#camera-right').click();assert.equal(await page.locator('#camera-angle').textContent(),angle);}
  await page.keyboard.press('q');assert.equal(await page.locator('#camera-angle').textContent(),'270°');await page.keyboard.press('e');assert.equal(await page.locator('#camera-angle').textContent(),'0°');

  assert.equal(await page.locator('[data-tool=street],[data-tool=road]').count(),0);
  assert.equal(await page.locator('[data-tool=avenue]').count(),1);
  await selectBuildTool(page,'avenue');assert.equal(await page.locator('#road-profile option').count(),7);await page.locator('#road-profile').selectOption('avenue-concrete');assert.equal(await page.locator('#road-profile').inputValue(),'avenue-concrete');
  assert.equal(await page.locator('[data-tool=highway]').count(),1);
  await selectBuildTool(page,'citystreet');await page.mouse.click(cx,cy+12);await inspect.click();await page.mouse.click(cx,cy+12);assert.equal(await title.textContent(),'Street');assert.match(await page.locator('#inspect-rows').innerText(),/High/);
  await page.locator('#close-inspector').click();
  await selectBuildTool(page,'power');
  await page.mouse.click(cx+24,cy);
  await inspect.click();
  assert.equal(await panel.isVisible(),true);assert.equal(await title.textContent(),'Power station');
  assert.match(await page.locator('#inspect-rows').innerText(),/Power capacity/);
  await page.keyboard.press('Escape');assert.equal(await panel.isVisible(),false);
  await page.mouse.click(cx+24,cy-16);
  assert.equal(await panel.isVisible(),true);assert.equal(await title.textContent(),'Power station');
  assert.match(await page.locator('#inspect-rows').innerText(),/Assigned workers/);
  assert.equal(await page.locator('#module-panel').isVisible(),true);
  await page.locator('[data-module=turbine]').click();
  await page.mouse.click(cx+48,cy+12);
  assert.equal(await title.textContent(),'Power station');
  assert.match(await page.locator('#inspect-rows').innerText(),/Turbine hall/);
  assert.match(await page.locator('#inspect-rows').innerText(),/160/);
  await page.locator('#close-inspector').click();
  await selectBuildTool(page,'recycle');await page.mouse.click(cx-24,cy+24);
  await inspect.click();assert.equal(await title.textContent(),'Recycling center');
  const modulePanel=page.locator('#module-panel');assert.equal(await modulePanel.isVisible(),true);
  await page.locator('[data-module=incinerator]').click();assert.equal(await page.locator('#module-cancel').isVisible(),true);
  await page.locator('#module-cancel').click();assert.equal(await page.locator('#module-cancel').isVisible(),false);
  await page.locator('[data-module=incinerator]').click();await page.mouse.click(cx,cy+36);
  assert.equal(await title.textContent(),'Recycling center');
  assert.match(await page.locator('#inspect-rows').innerText(),/Incinerator/);
  await page.locator('#close-inspector').click();
  await selectBuildTool(page,'water');await page.mouse.click(cx-24,cy);
  assert.match(await page.locator('#notice').textContent(),/Water placed/);
  await inspect.click();assert.equal(await title.textContent(),'Water tower');
  assert.equal(await page.locator('#module-panel').isVisible(),true);
  assert.match(await page.locator('[data-module=pump]').innerText(),/\+45 water capacity/);
  await page.locator('[data-module=pump]').click();await page.mouse.click(cx-48,cy-12);
  assert.equal(await title.textContent(),'Water tower');
  assert.match(await page.locator('#inspect-rows').innerText(),/Pumping station/);
  assert.match(await page.locator('#inspect-rows').innerText(),/145/);
  assert.match(await page.locator('#notice').textContent(),/Pumping station added/);
  await toggle.selectOption('water');assert.match(await legend.innerText(),/units delivered/);assert.equal(await title.textContent(),'Water tower');
  await toggle.selectOption('none');
  await page.locator('#save').click();const moduleSave=await page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
  assert.equal(moduleSave.size,128);assert.equal(moduleSave.tiles.length,16384);
  assert.equal(moduleSave.tiles[largeId(13,13)].owner,largeId(12,13));
  assert.equal(moduleSave.tiles[largeId(13,11)].kind,'turbine');assert.equal(moduleSave.tiles[largeId(13,11)].owner,largeId(12,11));
  assert.equal(moduleSave.tiles[largeId(10,12)].kind,'pump');assert.equal(moduleSave.tiles[largeId(10,12)].owner,largeId(11,12));
  const frozen=await page.locator('#city-clock').textContent();await page.waitForTimeout(350);assert.equal(await page.locator('#city-clock').textContent(),frozen);
  assert.deepEqual(errors,[]);
  await selectBuildTool(page,'mine');assert.equal(await toggle.inputValue(),'resourceStone');assert.match(await legend.innerText(),/STONE RICHNESS/);
  await selectBuildTool(page,'coalmine');assert.equal(await toggle.inputValue(),'resourceCoal');
  await selectBuildTool(page,'ironmine');assert.equal(await toggle.inputValue(),'resourceIron');
  await selectBuildTool(page,'oilwell');assert.equal(await toggle.inputValue(),'resourceOil');
  await selectBuildTool(page,'farm');assert.equal(await toggle.inputValue(),'resourceCrops');assert.match(await legend.innerText(),/SOIL FERTILITY/);
  await selectBuildTool(page,'forestry');assert.equal(await toggle.inputValue(),'resourceTimber');assert.match(await legend.innerText(),/FOREST PRODUCTIVITY/);
  assert.match(await page.locator('#resource-summary').textContent(),/Crops/);
  await selectBuildTool(page,'depot');assert.equal(await page.locator('[data-tool=depot]').getAttribute('aria-pressed'),'true');
  for(const kind of ['steelmill','refinery','sawmill','foodplant','cementplant']){const tool=page.locator('[data-tool='+kind+']');await selectBuildTool(page,kind);assert.equal(await tool.getAttribute('aria-pressed'),'true');}
  for(const kind of ['toolworks','machineworks','furnitureworks','precastworks']){const tool=page.locator('[data-tool='+kind+']');await selectBuildTool(page,kind);assert.equal(await tool.getAttribute('aria-pressed'),'true');}
  assert.match(await page.locator('#product-summary').textContent(),/machinery/);
  await page.locator('#market-open').click();assert.equal(await page.locator('#market-panel').isVisible(),true);assert.equal(await page.locator('#market-rows tr').count(),16);assert.match(await page.locator('#market-summary').textContent(),/shortages/);assert.match(await page.locator('#household-market').textContent(),/Household forecast/);assert.match(await page.locator('#inventory-summary').textContent(),/local inventories/);await page.locator('#market-tab-chains').click();assert.equal(await page.locator('#market-chains-view').isVisible(),true);assert.equal(await page.locator('#chain-rows tr').count(),10);await page.locator('#market-tab-balance').click();assert.equal(await page.locator('#market-balance-view').isVisible(),true);await page.locator('#market-close').click();assert.equal(await page.locator('#market-panel').isVisible(),false);
  console.log('Inspector passed in Chromium '+viewport.width+'x'+viewport.height);
  await page.close();
 }
 const city=fresh('browser-city');
 assert.equal(buildArea(city,{x:12,y:12},{x:16,y:12},'road').error,null);
 for(const [x,y,k] of [[12,13,'home'],[16,13,'shop'],[12,11,'power'],[13,11,'water']])assert.equal(place(city,x,y,k),null);
 assert.equal(place(city,14,13,'factory'),null);city.tiles[id(15,13)].terrain='grass';city.tiles[id(15,13)].elevation=0;
 for(let i=0;i<8;i++)tick(city);
 city.minute=420;
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},city);
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-tool=inspect]').waitFor();
 await page.locator('#pause').click();
 const map=await page.locator('#map').boundingBox(),mx=map.x+map.width/2,my=map.y+map.height*.45;
 await page.mouse.click(mx+24,my+24);
 assert.equal(await page.locator('#inspect-title').textContent(),'Factory');
 assert.match(await page.locator('#inspect-rows').innerText(),/Technology level/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Building footprint/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Building condition/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Architecture/);
 assert.match(await page.locator('[data-module=processor]').innerText(),/\+4 stone\/day/);
 await page.locator('[data-module=processor]').click();
 await page.mouse.click(mx+48,my+60);
 assert.equal(await page.locator('#inspect-title').textContent(),'Factory');
 assert.match(await page.locator('#inspect-rows').innerText(),/Processing line/);
 assert.match(await page.locator('#notice').textContent(),/Processing line added/);
 assert.match(await page.locator('#inspect-rows').innerText(),/2 tiles/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Complex upkeep \/ day/);
 assert.match(await page.locator('#budget-summary').textContent(),/Upkeep/);
 assert.match(await page.locator('#utility-summary').textContent(),/Power delivered/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Power supply/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Water supply/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Garbage stored/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Next collection/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Air pollution/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Soil pollution/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Fire protection/);
 assert.match(await page.locator('#safety-summary').textContent(),/Fire/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Local wellbeing/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Land value/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Effective batches/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Production bottleneck/);
 assert.match(await page.locator('#inspect-rows').innerText(),/Local inventory/);
 assert.match(await page.locator('#production-summary').textContent(),/Production last day/);
 assert.match(await page.locator('#consumption-summary').textContent(),/Local consumption/);
 await page.mouse.click(mx+48,my+42);
 assert.equal(await page.locator('#inspect-title').textContent(),'Processing line');
 assert.match(await page.locator('#inspect-rows').innerText(),/Operating efficiency/);
 assert.equal(await page.locator('#facility-parent').isVisible(),true);
 await page.locator('#facility-parent').click();
 assert.equal(await page.locator('#inspect-title').textContent(),'Factory');
 assert.equal(await page.locator('#facility-parent').isVisible(),false);
 await page.locator('#close-inspector').click();
 const clock=await page.locator('#city-clock').textContent();
 assert.match(await page.locator('#employment-summary').textContent(),/workers employed/);
 assert.equal(await page.locator('#city-details').isVisible(),false);await page.locator('#city-details-toggle').click();await page.locator('#demand-breakdown summary').click();assert.equal(await page.locator('#demand-breakdown .demand-row').count(),9);assert.match(await page.locator('#pressure-residential-1').textContent(),/^\d+$/);await page.locator('#demand-breakdown summary').click();await page.locator('#city-details-close').click();
 assert.match(await page.locator('#citizen-economy-summary').textContent(),/low.*middle.*high income/);assert.match(await page.locator('#citizen-finance-summary').textContent(),/Savings/);assert.match(await page.locator('#household-summary').textContent(),/households/);assert.match(await page.locator('#labor-summary').textContent(),/operational.*technical.*professional/);assert.match(await page.locator('#qualification-summary').textContent(),/Qualified workers/);assert.match(await page.locator('#household-consumption-summary').textContent(),/Household purchases/);assert.match(await page.locator('#migration-summary').textContent(),/Migration:/);assert.match(await page.locator('#migration-pressure').textContent(),/affordable beds/);
 assert.match(await page.locator('#traffic-summary').textContent(),/driving.*walking/);
 assert.match(await page.locator('#congestion-summary').textContent(),/expected work efficiency/);
 await page.waitForTimeout(400);assert.equal(await page.locator('#city-clock').textContent(),clock);
 await page.locator('#pause').click();
 await page.waitForFunction(old=>document.querySelector('#city-clock').textContent!==old,clock);
 await page.locator('#pause').click();
 await page.locator('#tax-open').click();
 await page.locator('#tax-panel').waitFor({state:'visible'});
 await page.locator('#tax-residential').fill('15');
 assert.equal(await page.locator('#tax-value-residential').textContent(),'15%');
 assert.match(await page.locator('#tax-forecast').textContent(),/Estimated daily taxes/);
 await page.locator('#budget-tab').click();
 assert.equal(await page.locator('#budget-view').isVisible(),true);
 assert.equal(await page.locator('#tax-view').isVisible(),false);
 assert.match(await page.locator('#budget-balance').textContent(),/\$/);
 assert.equal(await page.locator('#budget-revenue-rows tr').count(),4);
 assert((await page.locator('#budget-history-rows tr').count())>0);
 await page.locator('#tax-tab').click();
 assert.equal(await page.locator('#tax-value-residential').textContent(),'15%');
 await page.locator('#tax-close').click();
 await page.locator('#save').click();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(saved.size,128);assert.equal(saved.tiles.length,16384);
 assert.equal(saved.taxRates.residential,15);assert(saved.budgetHistory.length>0);assert(saved.pendingCapital);
 assert.equal(saved.inventoryVersion,1);assert(saved.tiles[largeId(15,13)].inventory);
 assert.equal(saved.tiles[largeId(15,13)].kind,'processor');assert.equal(saved.tiles[largeId(15,13)].owner,largeId(14,13));
 assert(saved.citizens.every(c=>Number.isFinite(c.savings)&&Number.isFinite(c.averageIncome)&&Number.isInteger(c.householdId)&&Number.isInteger(c.qualification)));
 assert(saved.citizens.length>0);assert(saved.minute>=420);assert(saved.citizens.some(c=>c.job!==null));
 await page.reload();
 await page.locator('[data-tool=inspect]').waitFor();
 assert.match(await page.locator('#employment-summary').textContent(),/workers employed/);
 assert.deepEqual(errors,[]);
 console.log('Populated city: time, workforce, traffic, pause and save/reload passed');
 await page.close();
 const earthEngine=createEngine(128),earth=earthEngine.fresh('browser-earthworks');
 for(let y=60;y<=70;y++)for(let x=60;x<=70;x++){const t=earth.tiles[earthEngine.id(x,y)];t.terrain='grass';t.elevation=0;}
 earth.tiles[earthEngine.id(66,65)].elevation=2;
 const earthPage=await browser.newPage({viewport:{width:1280,height:800}}),earthErrors=[];
 earthPage.on('pageerror',e=>earthErrors.push(e.message));
 await earthPage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},earth);
 await earthPage.goto('http://127.0.0.1:8765/');
 await earthPage.locator('#pause').click();
 await selectBuildTool(earthPage,'flatten');
 const em=await earthPage.locator('#map').boundingBox(),ex=em.x+em.width/2,ey=em.y+em.height*.45;
 await earthPage.mouse.move(ex,ey+36);await earthPage.mouse.down();
 await earthPage.mouse.move(ex+24,ey+30,{steps:5});
 assert.match(await earthPage.locator('#notice').textContent(),/Cut 2.*\$8/);
 await earthPage.mouse.up();
 await earthPage.locator('#save').click();
 const earthSave=await earthPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(earthSave.tiles[66+65*128].elevation,0);
 assert.equal(earthSave.pendingCapital.earthworks,8);
 assert.equal(earthSave.money,earth.money-8);
 await earthPage.locator('#terrain-mode').selectOption('raise');await earthPage.locator('#terrain-radius').selectOption('0');await earthPage.locator('#terrain-strength').selectOption('2');
 await earthPage.mouse.click(ex,ey+36);await earthPage.locator('#save').click();
 const raisedEarth=await earthPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));assert.equal(raisedEarth.tiles[65+65*128].elevation,2);assert.equal(raisedEarth.pendingCapital.earthworks,16);
 assert.deepEqual(earthErrors,[]);
 await earthPage.close();
 console.log('Large-map terrain leveling drag, cost preview and save passed');
 const roadEngine=createEngine(128),roadsCity=roadEngine.fresh('browser-road-layout');
 for(let y=60;y<=74;y++)for(let x=60;x<=74;x++){const t=roadsCity.tiles[roadEngine.id(x,y)];t.terrain='grass';t.elevation=0;}
 const roadPage=await browser.newPage({viewport:{width:1280,height:800}}),roadErrors=[];
 roadPage.on('pageerror',e=>roadErrors.push(e.message));
 await roadPage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},roadsCity);
 await roadPage.goto('http://127.0.0.1:8765/');
 await roadPage.locator('#pause').click();
 await selectBuildTool(roadPage,'citystreet');
 await roadPage.locator('#road-mode').selectOption('diagonal');
 const rm=await roadPage.locator('#map').boundingBox(),rx=rm.x+rm.width/2,ry=rm.y+rm.height*.45;
 await roadPage.mouse.move(rx,ry+12);await roadPage.mouse.down();await roadPage.mouse.move(rx,ry+60,{steps:8});await roadPage.mouse.up();
 await roadPage.locator('#save').click();
 const roadSaved=await roadPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(roadSaved.tiles[roadEngine.id(65,65)].kind,'road');
 assert(roadSaved.tiles[roadEngine.id(65,65)].roadLinks.includes('1,1'));
 assert.equal(roadSaved.tiles[roadEngine.id(66,66)].kind,'road');
 assert.deepEqual(roadErrors,[]);
 await roadPage.locator('#road-snap').selectOption('fine');
 await roadPage.mouse.move(rx+72,ry+45);await roadPage.mouse.down();
 await roadPage.mouse.move(rx+120,ry+69,{steps:6});await roadPage.mouse.up();
 await roadPage.locator('#save').click();
 const fineSaved=await roadPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(fineSaved.tiles[roadEngine.id(67,64)].kind,'road');
 assert.deepEqual(fineSaved.tiles[roadEngine.id(67,64)].roadAnchor,[1,1]);
 assert.deepEqual(fineSaved.tiles[roadEngine.id(69,64)].roadAnchor,[1,1]);
 assert.deepEqual(roadErrors,[]);
 // Raise the selected road while dragging and save the resulting deck.
 await roadPage.locator('#road-mode').selectOption('grid');
 await roadPage.locator('#road-snap').selectOption('parcel');
 await selectBuildTool(roadPage,'citystreet');
 await roadPage.mouse.move(rx,ry+12);await roadPage.mouse.down();
 await roadPage.mouse.move(rx+96,ry-36,{steps:8});
 await roadPage.keyboard.press('PageUp');
 assert.equal(await roadPage.locator('#road-level').inputValue(),'1');
 assert.match(await roadPage.locator('#road-hud-level').textContent(),/\+1/);
 assert.equal(await roadPage.locator('#road-hud-plan').isVisible(),true);
 assert.equal(await roadPage.locator('#road-hud-profile').isVisible(),true);
 assert.match(await roadPage.locator('#road-hud-detail').textContent(),/Climb \+3/);
 await roadPage.mouse.up();
 assert.equal(await roadPage.locator('#road-hud-plan').isVisible(),false);
 await roadPage.locator('#save').click();
 const raisedSave=await roadPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(raisedSave.tiles[roadEngine.id(64,60)].roadDeck,3);
 assert.equal(raisedSave.tiles[roadEngine.id(64,63)].roadDeck,1);
 await roadPage.keyboard.press('PageDown');
 assert.equal(await roadPage.locator('#road-level').inputValue(),'0');
 // Connect another approach by pointing at the visible raised deck, not its ground projection.
 await roadPage.keyboard.press('PageUp');
 await roadPage.mouse.move(rx,ry-84);await roadPage.mouse.down();
 await roadPage.mouse.move(rx+96,ry-64,{steps:8});await roadPage.mouse.up();
 await roadPage.locator('#save').click();
 const junctionSave=await roadPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(junctionSave.tiles[roadEngine.id(63,60)].roadDeck,3);
 assert.ok(junctionSave.tiles[roadEngine.id(64,60)].gradeLinks.some(p=>p[0]===-1&&p[1]===0));

 // Highway built from the existing fine street, then a street access to its endpoint.
 await roadPage.keyboard.press('PageDown');
 await selectBuildTool(roadPage,'highway');
 // Use parcel centers instead of points exactly on shared tile boundaries.
 await roadPage.mouse.move(rx+120,ry+72);await roadPage.mouse.down();
 await roadPage.mouse.move(rx+216,ry+120,{steps:8});
 assert.match(await roadPage.locator('#notice').textContent(),/1 highway access connection/);
 await roadPage.mouse.up();
 assert.match(await roadPage.locator('#notice').textContent(),/1 automatic highway connection/);
 await roadPage.locator('#save').click();
 const highwaySave=await roadPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(highwaySave.tiles[roadEngine.id(69,64)].roadType,'citystreet');
 assert.equal(highwaySave.tiles[roadEngine.id(73,64)].roadType,'highway');
 assert.ok(highwaySave.tiles[roadEngine.id(69,64)].gradeLinks.some(p=>p[0]===1&&p[1]===0));
 assert.deepEqual(roadErrors,[]);
 await roadPage.close();
 console.log('Road layout, fine-grid construction and elevation keyboard drag/save passed');
 const labPage=await browser.newPage({viewport:{width:1600,height:1000}}),labErrors=[];
 labPage.on('pageerror',e=>labErrors.push(e.message));await labPage.goto('http://127.0.0.1:8765/');
 await labPage.locator('#pause').click();await labPage.locator('#save').click();
 const normalSave=await labPage.evaluate(()=>localStorage.getItem('citysim-v1'));
 await labPage.locator('#lab-open').click();assert.equal(await labPage.locator('#road-lab').isVisible(),true);assert.equal(await labPage.locator('#save').isDisabled(),true);
 // Test actual Blob download and the native file-sharing path with a stub.
 await labPage.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files?.length===1&&files[0].type==='image/png'});Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{window.__sharedPng={name:files[0].name,type:files[0].type,size:files[0].size};}});});
 await labPage.locator('#lab-capture').click();assert.equal(await labPage.locator('#lab-export').isVisible(),true);await labPage.locator('#lab-preview').evaluate(img=>img.decode());
 assert.deepEqual(await labPage.locator('#lab-preview').evaluate(img=>[img.naturalWidth,img.naturalHeight]),[1600,1000]);
 await labPage.locator('#lab-share').click();const shared=await labPage.evaluate(()=>window.__sharedPng);assert.match(shared.name,/roads-v1-overview.*\.png$/);assert.equal(shared.type,'image/png');assert.ok(shared.size>1000);
 const [download]=await Promise.all([labPage.waitForEvent('download'),labPage.locator('#lab-download').click()]);assert.equal(download.suggestedFilename(),shared.name);assert.equal(await download.failure(),null);
 await labPage.locator('#lab-export-close').click();assert.equal(await labPage.locator('#lab-export').isVisible(),false);
 await labPage.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});});
 await labPage.locator('#lab-capture').click();assert.equal(await labPage.locator('#lab-share').isVisible(),false);assert.match(await labPage.locator('#lab-capture-status').textContent(),/press and hold/);await labPage.locator('#lab-export-close').click();
 await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
 const size=await labPage.locator('#lab-current').evaluate(img=>[img.naturalWidth,img.naturalHeight]);assert.deepEqual(size,[1600,1000]);
 const first=await labPage.locator('#lab-current').getAttribute('src');await labPage.locator('#lab-close').click();
 await labPage.locator('#lab-reset').click();await labPage.locator('#lab-compare').click();assert.equal(await labPage.locator('#lab-current').getAttribute('src'),first);
 const {mkdir,writeFile}=await import('node:fs/promises');await mkdir('visual-artifacts',{recursive:true});await writeFile('visual-artifacts/roads-v1-overview.png',Buffer.from(first.split(',')[1],'base64'));
 await labPage.locator('#lab-close').click();await labPage.locator('#lab-case').selectOption('tunnel');await labPage.locator('#lab-tunnels').check();await labPage.locator('#lab-compare').click();const tunnel=await labPage.locator('#lab-current').getAttribute('src');await writeFile('visual-artifacts/roads-v1-tunnel.png',Buffer.from(tunnel.split(',')[1],'base64'));
 await labPage.locator('#lab-close').click();await labPage.locator('#lab-tunnels').uncheck();
 for(const name of ['diamond','octagon','access']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.notEqual(png,first);await writeFile('visual-artifacts/roads-v1-'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
  await labPage.locator('#lab-close').click();
 }
 for(const name of ['v2-overview','v2-oblique','v2-y','v2-widths','v2-diamond','v2-slopes','v2-switchbacks','v2-river','v2-tunnel','v2-blocks']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.notEqual(png,first);
  assert.match(await labPage.locator('#lab-current-label').textContent(),/roads-v2/);
  await writeFile('visual-artifacts/roads-v2-'+name.slice(3)+'.png',Buffer.from(png.split(',')[1],'base64'));
  await labPage.locator('#lab-close').click();
 }
 for(const name of ['v3-overview','v3-local','v3-medians','v3-highways','v3-transition','v3-cross','v3-curve','v3-access','v3-bridge','v3-blocks']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.notEqual(png,first);
  assert.match(await labPage.locator('#lab-current-label').textContent(),/roads-v3/);
  await writeFile('visual-artifacts/roads-v3-'+name.slice(3)+'.png',Buffer.from(png.split(',')[1],'base64'));
  if(name==='v3-medians'){await labPage.locator('#lab-pin').click();assert.equal(await labPage.locator('#lab-reference').getAttribute('src'),png);}
  await labPage.locator('#lab-close').click();
 }
 await labPage.locator('#lab-case').selectOption('v3-medians');await labPage.locator('#lab-compare').click();assert.match(await labPage.locator('#lab-reference-label').textContent(),/pinned/);await labPage.locator('#lab-close').click();
 await labPage.locator('#lab-next').click();assert.equal(await labPage.locator('#lab-case').inputValue(),'v3-highways');
 await labPage.locator('#lab-prev').click();assert.equal(await labPage.locator('#lab-case').inputValue(),'v3-medians');
 for(const name of ['v4-overview','v4-pair','v4-loop']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.match(await labPage.locator('#lab-current-label').textContent(),/roads-v4/);
  await writeFile('visual-artifacts/roads-v4-'+name.slice(3)+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 for(const name of ['v5-overview','v5-three','v5-asymmetric']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.match(await labPage.locator('#lab-current-label').textContent(),/roads-v5/);
  await writeFile('visual-artifacts/roads-v5-'+name.slice(3)+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 for(const name of ['v6-overview','v6-housing','v6-center','v6-walk','v6-evening','v6-night']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.match(await labPage.locator('#lab-current-label').textContent(),/roads-v6/);
  await writeFile('visual-artifacts/roads-v6-'+name.slice(3)+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 await labPage.locator('#lab-case').selectOption('v6-overview');
 for(const angle of [90,180,270]){
  await labPage.locator('#camera-right').click();await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.match(await labPage.locator('#lab-current-label').textContent(),new RegExp('rot'+angle));
  await writeFile('visual-artifacts/roads-v6-rot'+angle+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 await labPage.locator('#lab-camera').click();assert.equal(await labPage.locator('#camera-angle').textContent(),'0°');
 for(const name of ['b1-overview','b1-homes','b1-commerce','b1-industry','b1-services','s1-overview','s1-close']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.match(await labPage.locator('#lab-current-label').textContent(),/buildings-v1|stress-v1/);
  await writeFile('visual-artifacts/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 await labPage.locator('#lab-case').selectOption('v6-overview');
 await labPage.locator('#lab-visual-options summary').click();
 await labPage.locator('#lab-case').selectOption('g1-overview');
 const spatialImages=new Set();
 for(const n of ['1','2','4','8']){
  await labPage.locator('#lab-grid-size').selectOption(n);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');spatialImages.add(png);
  assert.deepEqual(await labPage.locator('#lab-current').evaluate(img=>[img.naturalWidth,img.naturalHeight]),[1600,1000]);assert.match(await labPage.locator('#lab-current-label').textContent(),new RegExp('grid'+n+'x'+n));
  await writeFile('visual-artifacts/spatial-grid'+n+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 assert.equal(spatialImages.size,4);await labPage.locator('#lab-grid-size').selectOption('4');await labPage.locator('#lab-grid-lines').check();await labPage.locator('#lab-grid-lines').uncheck();
 await labPage.locator('#lab-benchmark').click();await labPage.waitForFunction(()=>document.getElementById('lab-benchmark-result').textContent.includes('CPU p95'),{},{timeout:30000});
 for(const name of ['m1-overview','m1-street','m1-avenue','m1-highway','m1-buildings']){
  await labPage.locator('#lab-case').selectOption(name);await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await labPage.locator('#lab-current').getAttribute('src');assert.match(await labPage.locator('#lab-current-label').textContent(),/scale-v1/);
  await writeFile('visual-artifacts/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));await labPage.locator('#lab-close').click();
 }
 await labPage.locator('#lab-case').selectOption('v6-overview');
 await labPage.locator('#lab-layer-buildings').uncheck();await labPage.locator('#lab-compare').click();assert.match(await labPage.locator('#lab-current-label').textContent(),/no-buildings/);await labPage.locator('#lab-close').click();
 await labPage.locator('#lab-layer-buildings').check();
 await labPage.locator('#lab-building-detail').selectOption('simple');await labPage.locator('#lab-compare').click();assert.match(await labPage.locator('#lab-current-label').textContent(),/simple-buildings/);await labPage.locator('#lab-close').click();
 await labPage.locator('#lab-building-detail').selectOption('full');
 await labPage.locator('#lab-benchmark').click();await labPage.waitForFunction(()=>document.getElementById('lab-benchmark-result').textContent.includes('CPU p95'),{},{timeout:30000});
 await labPage.locator('#lab-visual-options summary').click();
 await labPage.locator('#lab-case').selectOption('overview');await labPage.locator('#lab-compare').click();
 assert.equal(await labPage.locator('#lab-current').getAttribute('src'),first);await labPage.locator('#lab-close').click();
 await labPage.locator('#lab-exit').click();assert.equal(await labPage.locator('#road-lab').isVisible(),false);assert.equal(await labPage.evaluate(()=>localStorage.getItem('citysim-v1')),normalSave);assert.deepEqual(labErrors,[]);await labPage.close();
 console.log('Road lab fixed-size deterministic capture and normal-save isolation passed');
}finally{await browser?.close();server.kill();}
