
const toolCategory={"citystreet":"roads","avenue":"roads","highway":"roads","footpath":"roads","residential":"zones","commercial":"zones","industrial":"zones","district":"zones","power":"services","water":"services","recycle":"services","park":"services","firestation":"services","clinic":"services","police":"services","mine":"resources","coalmine":"resources","ironmine":"resources","oilwell":"resources","farm":"resources","forestry":"resources","depot":"resources","steelmill":"industry","refinery":"industry","sawmill":"industry","foodplant":"industry","cementplant":"industry","toolworks":"industry","machineworks":"industry","furnitureworks":"industry","precastworks":"industry","flatten":"terrain","bulldoze":"terrain"};
async function selectBuildTool(page,kind){if(toolCategory[kind])await page.locator('[data-group='+toolCategory[kind]+']').click();await page.locator('[data-tool='+kind+']').click();}
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {createEngine} from './simulation.mjs';
const {fresh,place,buildArea,tick,id}=createEngine(24),largeId=(x,y)=>(y+52)*128+x+52;
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore',cwd:process.env.CITYSIM_SITE_DIR||process.cwd()});
let browser;
// Keep historical browser regression coverage in the test harness only.
// The production client has no URL switch enabling legacy road construction.
async function legacyPage(options){
 const page=await browser.newPage(options);
 await page.route('**/app.mjs*',async route=>{
  const response=await route.fetch(),body=await response.text();
  if(!body.includes('const legacyRoadEditing=false;'))throw Error('Missing legacy regression seam');
  await route.fulfill({response,body:body.replace('const legacyRoadEditing=false;','const legacyRoadEditing=true;')});
 });
 return page;
}
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/')).ok)break;}catch{}if(i===49)throw Error('HTTP server unavailable');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true});
 {
  const page=await legacyPage({viewport:{width:1280,height:800}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('citysim-v1','sentinel'));
  await page.goto('http://127.0.0.1:8765/graph-lab.html');
  await page.waitForURL('**/?lab=structures');await page.locator('#road-lab').waitFor({state:'visible'});
  assert.equal(await page.locator('#lab-case').inputValue(),'p1-overview');assert.equal(await page.locator('#map').evaluate(el=>el.tagName),'CANVAS');
  await page.locator('#graph-toggle').click();assert.match(await page.locator('#graph-info').textContent(),/nodes · .*segments · graph routing/);await page.locator('#graph-split').click();assert.equal(await page.locator('#graph-split').getAttribute('aria-pressed'),'true');await page.locator('#graph-split').click();await page.locator('#graph-connect').click();assert.equal(await page.locator('#graph-connect').getAttribute('aria-pressed'),'true');await page.locator('#graph-remove').click();assert.equal(await page.locator('#graph-connect').getAttribute('aria-pressed'),'false');await page.locator('#graph-remove').click();
  await page.locator('#graph-toggle').click();await page.locator('#lab-case').selectOption('p1-tunnel');await page.locator('#lab-tunnels').check();
  await page.locator('#lab-reset').click();assert.equal(await page.locator('#lab-case').inputValue(),'p1-tunnel');
  await page.locator('#lab-exit').click();assert.equal(await page.locator('#road-lab').isVisible(),false);
  await page.locator('#graph-toggle').click();assert.match(await page.locator('#graph-info').textContent(),/graph routing/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('citysim-v1')),'sentinel');assert.deepEqual(errors,[]);await page.close();
  console.log('Public lab URL opens the real CitySim canvas, shared graph diagnostics and isolated fixture');
 }
 for(const viewport of [{width:1280,height:800},{width:820,height:700}]){
  const page=await legacyPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify({version:4,seed:'browser-empty',day:0,minute:360,money:6000,stone:0,materials:0,pop:0,citizens:[],nextCitizenId:1,tiles:Array.from({length:576},(_,i)=>({terrain:'grass',elevation:0,kind:i===300?'road':null,zone:null}))}));});
  await page.goto('http://127.0.0.1:8765/?city=1');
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
 const page=await legacyPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},city);
 await page.goto('http://127.0.0.1:8765/?city=1');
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
 const earthPage=await legacyPage({viewport:{width:1280,height:800}}),earthErrors=[];
 earthPage.on('pageerror',e=>earthErrors.push(e.message));
 await earthPage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},earth);
 await earthPage.goto('http://127.0.0.1:8765/?city=1');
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
 const roadPage=await legacyPage({viewport:{width:1280,height:800}}),roadErrors=[];
 roadPage.on('pageerror',e=>roadErrors.push(e.message));
 await roadPage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},roadsCity);
 await roadPage.goto('http://127.0.0.1:8765/?city=1');
 await roadPage.locator('#pause').click();
 await selectBuildTool(roadPage,'citystreet');
 await roadPage.locator('[data-road-shape="diagonal"]').click();assert.equal(await roadPage.locator('#road-mode').inputValue(),'diagonal');assert.equal(await roadPage.locator('[data-road-shape="diagonal"]').getAttribute('aria-pressed'),'true');await roadPage.locator('#road-assist summary').click();await roadPage.locator('#road-guides').uncheck();await roadPage.locator('#road-guides').check();await roadPage.locator('#road-guide-density').selectOption('3');await roadPage.locator('#road-guide-density').selectOption('2');await roadPage.locator('#road-assist summary').click();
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
 await roadPage.locator('#road-action').selectOption('bridge');assert.equal(await roadPage.locator('#road-level').inputValue(),'1');assert.match(await roadPage.locator('#road-hud-level').textContent(),/Bridge/);await roadPage.locator('#road-action').selectOption('build');assert.equal(await roadPage.locator('#road-level').inputValue(),'0');
 await roadPage.locator('[data-road-shape="rectangle"]').click();assert.equal(await roadPage.locator('#road-mode').inputValue(),'rectangle');await roadPage.locator('[data-road-shape="roundabout"]').click();assert.equal(await roadPage.locator('#road-mode').inputValue(),'roundabout');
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
 const chainPage=await legacyPage({viewport:{width:1280,height:800}}),chainErrors=[];
 chainPage.on('pageerror',e=>chainErrors.push(e.message));
 await chainPage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},roadsCity);
 await chainPage.goto('http://127.0.0.1:8765/?city=1');await chainPage.locator('#pause').click();await selectBuildTool(chainPage,'citystreet');
 await chainPage.locator('#road-chain').check();
 const cm=await chainPage.locator('#map').boundingBox(),cx=cm.x+cm.width/2,cy=cm.y+cm.height*.45;
 await chainPage.mouse.click(cx,cy+12);await chainPage.mouse.move(cx+72,cy+48);assert.match(await chainPage.locator('#road-hud-metrics').textContent(),/Direct 3.00 parcels/);
 await chainPage.mouse.click(cx+72,cy+48);await chainPage.mouse.click(cx,cy+84);await chainPage.keyboard.press('Escape');
 await chainPage.locator('#save').click();const chainSaved=await chainPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(chainSaved.tiles[roadEngine.id(67,64)].kind,'road');assert.equal(chainSaved.tiles[roadEngine.id(67,67)].kind,'road');assert.equal(chainSaved.tiles[roadEngine.id(66,66)].kind,null);
 await chainPage.mouse.click(cx,cy+84);await chainPage.mouse.click(cx+24,cy+96,{button:'right'});assert.match(await chainPage.locator('#notice').textContent(),/Continuous road ended/);
 assert.deepEqual(chainErrors,[]);await chainPage.close();
 const pairPage=await legacyPage({viewport:{width:1280,height:800}}),pairErrors=[];
 pairPage.on('pageerror',e=>pairErrors.push(e.message));await pairPage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},roadsCity);
 await pairPage.goto('http://127.0.0.1:8765/?city=1');await pairPage.locator('#pause').click();await selectBuildTool(pairPage,'citystreet');await pairPage.locator('#road-action').selectOption('parallel');await pairPage.locator('#road-parallel-gap').selectOption('3');
 const pm=await pairPage.locator('#map').boundingBox(),px=pm.x+pm.width/2,py=pm.y+pm.height*.45;
 await pairPage.mouse.move(px+48,py+36);await pairPage.mouse.down();await pairPage.mouse.move(px+120,py+72,{steps:6});assert.match(await pairPage.locator('#road-hud-detail').textContent(),/Two roads/);await pairPage.mouse.up();await pairPage.locator('#save').click();
 const pairSaved=await pairPage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));assert.equal(pairSaved.tiles[roadEngine.id(69,64)].kind,'road');assert.equal(pairSaved.tiles[roadEngine.id(69,67)].kind,'road');assert.equal(pairSaved.tiles[roadEngine.id(69,65)].kind,null);assert.deepEqual(pairErrors,[]);await pairPage.close();
 const curvePage=await legacyPage({viewport:{width:1280,height:800}}),curveErrors=[];
 curvePage.on('pageerror',e=>curveErrors.push(e.message));await curvePage.addInitScript(saved=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify(saved));},roadsCity);
 await curvePage.goto('http://127.0.0.1:8765/?city=1');await curvePage.locator('#pause').click();await selectBuildTool(curvePage,'citystreet');await curvePage.locator('[data-road-shape="freecurve"]').click();
 const fm=await curvePage.locator('#map').boundingBox(),fx=fm.x+fm.width/2,fy=fm.y+fm.height*.45;
 await curvePage.mouse.click(fx,fy+12);assert.match(await curvePage.locator('#road-hud-hint').textContent(),/2\/3/);
 await curvePage.mouse.click(fx+24,fy+48);assert.match(await curvePage.locator('#road-hud-hint').textContent(),/3\/3/);
 await curvePage.mouse.move(fx+96,fy+108);await curvePage.mouse.click(fx+96,fy+108);
 assert.match(await curvePage.locator('#notice').textContent(),/Curve built/);await curvePage.locator('#save').click();
 const curveSaved=await curvePage.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));assert.equal(curveSaved.tiles[roadEngine.id(70,66)].kind,'road');assert.ok(curveSaved.tiles.some((t,k)=>t.kind==='road'&&Math.floor(k/128)>=65&&k%128>=65&&k%128<=69));
 assert.ok(Object.keys(curveSaved.roadGeometry||{}).length>0);
 const {mkdir:mkdirCurve,writeFile:writeCurve}=await import('node:fs/promises');await mkdirCurve('visual-artifacts',{recursive:true});
 await curvePage.mouse.move(1,1);await curvePage.locator('#map').screenshot({path:'visual-artifacts/graph-curve-production.png'});
 await curvePage.reload();await curvePage.locator('#map').waitFor();await curvePage.locator('#graph-toggle').click();assert.match(await curvePage.locator('#graph-info').textContent(),/graph routing/);
 await curvePage.locator('#graph-toggle').click();
 assert.deepEqual(curveErrors,[]);await curvePage.close();
 console.log('Road layout, continuous clicks, fine-grid construction and elevation keyboard drag/save passed');
 const publicLab=await legacyPage({viewport:{width:1600,height:1000}}),publicLabErrors=[];
 publicLab.on('pageerror',e=>publicLabErrors.push(e.message));
 await publicLab.goto('http://127.0.0.1:8765/?city=1');
 await publicLab.locator('#lab-open').click();
 assert.equal(await publicLab.locator('#lab-case').inputValue(),'v6-overview');
 assert.deepEqual(await publicLab.locator('#lab-case optgroup').evaluateAll(groups=>groups.map(g=>g.label)),['Roads · living city','Buildings','Performance','Spatial resolution','Roads · playable structures']);
 assert.equal(await publicLab.locator('#lab-case option').count(),22);
 assert.match(await publicLab.locator('#lab-case-info').textContent(),/^1 \/ 22/);
 await publicLab.locator('#lab-prev').click();assert.equal(await publicLab.locator('#lab-case').inputValue(),'p1-roundabout');
 await publicLab.locator('#lab-next').click();assert.equal(await publicLab.locator('#lab-case').inputValue(),'v6-overview');
 await publicLab.locator('#lab-next').click();assert.equal(await publicLab.locator('#lab-case').inputValue(),'v6-housing');
 await publicLab.locator('#lab-exit').click();assert.deepEqual(publicLabErrors,[]);await publicLab.close();
 const labPage=await legacyPage({viewport:{width:1600,height:1000}}),labErrors=[];
 labPage.on('pageerror',e=>labErrors.push(e.message));await labPage.goto('http://127.0.0.1:8765/?labHistory=1');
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
 assert.equal(spatialImages.size,4);await labPage.locator('#lab-grid-size').selectOption('4');
 await labPage.locator('#lab-occupancy').check();assert.equal(await labPage.locator('#lab-occupancy-legend').isVisible(),true);assert.match(await labPage.locator('#lab-resolution-info').textContent(),/conflicting cells/);
 await labPage.locator('#lab-compare').click();await labPage.locator('#lab-current').evaluate(img=>img.decode());assert.match(await labPage.locator('#lab-current-label').textContent(),/grid4x4-occupancy/);assert.equal(spatialImages.has(await labPage.locator('#lab-current').getAttribute('src')),false);await labPage.locator('#lab-close').click();await labPage.locator('#lab-occupancy').uncheck();await labPage.locator('#lab-grid-lines').check();await labPage.locator('#lab-grid-lines').uncheck();
 await labPage.locator('#lab-benchmark').click();await labPage.waitForFunction(()=>document.getElementById('lab-benchmark-result').textContent.includes('CPU p95'),{},{timeout:30000});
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
 // Unmodified production city: old road buttons absent; native tools always available.
 {
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1',JSON.stringify({version:4,seed:'native-only',day:0,minute:360,money:6000,stone:0,materials:0,pop:0,citizens:[],nextCitizenId:1,tiles:Array.from({length:576},(_,i)=>({terrain:'grass',elevation:0,kind:i===300?'road':null,zone:null}))}));});
 await page.goto('http://127.0.0.1:8765/?city=1');
 await page.locator('#pause').click();
 for(const kind of ['citystreet','avenue','highway'])assert.equal(await page.locator('[data-tool='+kind+']').count(),0);
 assert.equal(await page.locator('#graph-connect').isVisible(),true);assert.equal(await page.locator('#graph-curve').isVisible(),true);assert.equal(await page.locator('#graph-remove').isVisible(),true);
 await page.locator('#graph-connect').click();
 const box=await page.locator('#map').boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height*.45;
 await page.keyboard.press('Escape');
 await page.locator('#graph-connect').click();
 await page.mouse.click(cx-48,cy-72);await page.mouse.click(cx+48,cy-24);
 assert.match(await page.locator('#notice').textContent(),/Road built/);
 await page.locator('#save').click();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(saved.nativeRoadOnly,true);assert.equal(saved.roadTopology.nativeLinks.length,1);
 assert.equal(await page.locator('[data-tool=flatten]').count(),0);
 await page.locator('[data-group=terrain]').click();
 await page.locator('#world-brush-tools summary').click();
 assert.equal(await page.locator('#city-world-brush-slot #world-brush-tools').isVisible(),true);
 await page.locator('#world-brush-radius').fill('2');await page.locator('#world-brush-strength').fill('1');
 await page.locator('#world-brush-mode').selectOption('lower');await page.locator('#world-brush-active').click();
 await page.mouse.move(cx+96,cy+60);
 assert.match(await page.locator('#world-brush-status').textContent(),/vertices ·/);
 await page.mouse.click(cx+96,cy+60);
 assert.match(await page.locator('#world-brush-status').textContent(),/vertices changed/);
 await page.locator('#save').click();
 const edited=await page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.equal(edited.worldTerrain.revision,saved.worldTerrain.revision+1);
 assert.ok(edited.worldTerrain.heights.some(h=>h<0));assert.ok(edited.money<saved.money);
 assert.ok(edited.pendingCapital.earthworks>0);
 await page.reload();await page.locator('#pause').click();await page.locator('#save').click();
 const reloaded=await page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')));
 assert.deepEqual(reloaded.worldTerrain,edited.worldTerrain);
 await page.locator('#lab-open').click();assert.equal(await page.locator('#lab-case').inputValue(),'n1-overview');
 await page.locator('#lab-exit').click();assert.equal(await page.locator('#graph-connect').isVisible(),true);
 await page.locator('#save').click();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-v1')).worldTerrain),edited.worldTerrain);
 assert.deepEqual(errors,[]);await page.close();
 }
 {
 const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');await page.locator('#road-lab').waitFor({state:'visible'});
 assert.equal(await page.locator('#lab-case').inputValue(),'n1-sandbox');
 assert.equal(await page.locator('#graph-connect').getAttribute('aria-pressed'),'true');
 const box=await page.locator('#map').boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,z=2.8*Math.min(box.width/1600,box.height/1000);
 const click=(x,y)=>page.mouse.click(cx+(x-y)*24*z,cy+(x+y)*12*z);
 await page.locator('#native-cross-section').selectOption('avenue');
 await click(-3,0);await page.mouse.move(cx+3*24*z,cy+3*12*z);
 await click(3,.1);assert.match(await page.locator('#notice').textContent(),/Road built/);
 await page.locator('#native-cross-section').selectOption('street');
 await click(0,-3);await click(0,3);assert.match(await page.locator('#notice').textContent(),/Road built/);
 await page.locator('#sandbox-save').click();
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-native-sandbox-v1')));
 const saved=await read();assert.equal(saved.roadTopology.nativeLinks.length,4);assert.equal(saved.citizens.length,0);assert.ok(saved.roadTopology.nativeLinks.filter(e=>e.section==='avenue').every(e=>e.points.every(p=>Math.abs(p.y-64)<1e-5)));
 await page.reload();await page.locator('#sandbox-save').click();const restored=await read();assert.deepEqual(restored.roadTopology.nativeLinks,saved.roadTopology.nativeLinks);
 const edge=restored.roadTopology.nativeLinks.filter(e=>e.section==='avenue').sort((a,b)=>b.points[3].x-a.points[3].x)[0];
 const m=edge.points.reduce((p,v,i)=>({x:p.x+v.x*[.125,.375,.375,.125][i],y:p.y+v.y*[.125,.375,.375,.125][i],z:p.z+v.z*[.125,.375,.375,.125][i]}),{x:0,y:0,z:0});
 const newBox=await page.locator('#map').boundingBox(),newZoom=2.8*Math.min(newBox.width/1600,newBox.height/1000);
 const px=newBox.x+newBox.width/2+(m.x-m.y)*24*newZoom,py=newBox.y+newBox.height/2+((m.x+m.y-128)*12-m.z*27-1)*newZoom;
 await page.locator('#graph-remove').click();await page.mouse.move(px,py);await page.mouse.click(px,py);assert.match(await page.locator('#notice').textContent(),/Connection removed/);
 await page.locator('#sandbox-save').click();assert.equal((await read()).roadTopology.nativeLinks.length,3);
 await page.locator('#sandbox-undo').click();await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,restored.roadTopology.nativeLinks);
 await page.keyboard.press('Control+y');await page.locator('#sandbox-save').click();assert.equal((await read()).roadTopology.nativeLinks.length,3);
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,restored.roadTopology.nativeLinks);
 await click(-3,0);await page.mouse.move(cx-3*24*z-2*24*z,cy-3*12*z+2*12*z);
 assert.match(await page.locator('#notice').textContent(),/\d+\.\d+ u · \d+°/);
 await click(-3,2);assert.match(await page.locator('#notice').textContent(),/Road built/);
 await click(-1.5,2);assert.match(await page.locator('#notice').textContent(),/Road built/);
 await page.keyboard.press('Escape');await page.locator('#sandbox-save').click();const chained=await read();assert.equal(chained.roadTopology.nativeLinks.length,6);
 assert.equal(chained.roadTopology.nativeLinks.at(-2).to,chained.roadTopology.nativeLinks.at(-1).from);
 const last=chained.roadTopology.nativeLinks.at(-1),mid=last.points.reduce((p,v,i)=>({x:p.x+v.x*[.125,.375,.375,.125][i],y:p.y+v.y*[.125,.375,.375,.125][i]}),{x:0,y:0});
 await page.locator('#graph-upgrade').click();await page.locator('#native-cross-section').selectOption('avenue');
 await page.mouse.move(cx+(mid.x-mid.y)*24*z,cy+((mid.x+mid.y-128)*12-1)*z);
 assert.match(await page.locator('#notice').textContent(),/Convert to avenue/);
 await page.mouse.click(cx+(mid.x-mid.y)*24*z,cy+((mid.x+mid.y-128)*12-1)*z);
 assert.match(await page.locator('#notice').textContent(),/Road converted/);
 await page.locator('#sandbox-save').click();const converted=(await read()).roadTopology.nativeLinks.find(v=>v.id===last.id);
 assert.deepEqual(converted.points,last.points);assert.equal(converted.section,'avenue');
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,chained.roadTopology.nativeLinks);
 await page.locator('#graph-reshape').click();await page.mouse.click(cx+(mid.x-mid.y)*24*z,cy+((mid.x+mid.y-128)*12-1)*z);
 assert.match(await page.locator('#notice').textContent(),/Move the cursor to reshape/);
 const control={x:mid.x,y:mid.y+.23};
 await page.keyboard.down('Alt');
 await page.mouse.move(cx+(control.x-control.y)*24*z,cy+(control.x+control.y-128)*12*z);
 assert.match(await page.locator('#notice').textContent(),/click to reshape/);
 await page.mouse.click(cx+(control.x-control.y)*24*z,cy+(control.x+control.y-128)*12*z);
 await page.keyboard.up('Alt');assert.match(await page.locator('#notice').textContent(),/Road reshaped/);
 await page.locator('#sandbox-save').click();const reshaped=(await read()).roadTopology.nativeLinks.find(v=>v.id===last.id);
 assert.notDeepEqual(reshaped.points,last.points);assert.deepEqual(reshaped.points[0],last.points[0]);assert.deepEqual(reshaped.points[3],last.points[3]);assert.equal(reshaped.from,last.from);assert.equal(reshaped.to,last.to);
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,chained.roadTopology.nativeLinks);

 const junction=chained.roadTopology.freeNodes.find(n=>Math.abs(n.x-64)<.01&&Math.abs(n.y-64)<.01);
 assert.ok(junction);const target={x:junction.x+.2,y:junction.y+.2};
 await page.locator('#graph-move').click();await click(junction.x-64,junction.y-64);
 assert.match(await page.locator('#notice').textContent(),/Move the node/);
 await page.keyboard.down('Alt');await page.mouse.move(cx+(target.x-target.y)*24*z,cy+(target.x+target.y-128)*12*z);
 assert.match(await page.locator('#notice').textContent(),/4 connected road/);
 await click(target.x-64,target.y-64);await page.keyboard.up('Alt');
 assert.match(await page.locator('#notice').textContent(),/Node moved · 4 roads updated/);
 await page.locator('#sandbox-save').click();const moved=await read(),node=moved.roadTopology.freeNodes.find(n=>n.id===junction.id);
 assert.ok(Math.hypot(node.x-target.x,node.y-target.y)<.05);
 assert.equal(moved.roadTopology.nativeLinks.length,chained.roadTopology.nativeLinks.length);
 for(const old of chained.roadTopology.nativeLinks){const now=moved.roadTopology.nativeLinks.find(v=>v.id===old.id);assert.equal(now.from,old.from);assert.equal(now.to,old.to);if(old.from===junction.id||old.to===junction.id)assert.notDeepEqual(now.points,old.points);else assert.deepEqual(now.points,old.points);}
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,chained.roadTopology.nativeLinks);


 assert.equal(await page.evaluate(()=>localStorage.getItem('citysim-v1')),null);
 assert.deepEqual(errors,[]);await page.close();
 console.log('Production sandbox: blank entry, build crossing, save, reload and demolition passed');
 }
 {
 const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/');await page.locator('#road-lab').waitFor({state:'visible'});
 const box=await page.locator('#map').boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,z=2.8*Math.min(box.width/1600,box.height/1000),click=(x,y)=>page.mouse.click(cx+(x-y)*24*z,cy+(x+y)*12*z);
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-native-sandbox-v1')));
 await page.locator('#graph-roundabout').click();await page.locator('#native-cross-section').selectOption('street');
 await click(0,0);await page.mouse.move(cx+2*24*z,cy+2*12*z);
 assert.match(await page.locator('#notice').textContent(),/Radius 2\.00 u/);
 await click(2,0);assert.match(await page.locator('#notice').textContent(),/Roundabout built/);
 await page.locator('#sandbox-save').click();const ring=await read();assert.equal(ring.roadTopology.nativeLinks.length,8);assert.ok(ring.roadTopology.nativeLinks.every(e=>e.direction==='forward'));
 await page.locator('#graph-connect').click();await click(2,0);await click(3.5,0);assert.match(await page.locator('#notice').textContent(),/Road built/);
 await page.locator('#sandbox-save').click();assert.equal((await read()).roadTopology.nativeLinks.length,9);
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,ring.roadTopology.nativeLinks);
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.equal((await read()).roadTopology?.nativeLinks?.length||0,0);
 await page.keyboard.press('Control+y');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,ring.roadTopology.nativeLinks);
 assert.deepEqual(errors,[]);await page.close();console.log('Production sandbox roundabout placement, approach and atomic undo passed');
 }
 {
 const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/');await page.locator('#road-lab').waitFor({state:'visible'});
 const box=await page.locator('#map').boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,z=2.8*Math.min(box.width/1600,box.height/1000),click=(x,y)=>page.mouse.click(cx+(x-y)*24*z,cy+(x+y)*12*z);
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('citysim-native-sandbox-v1')));
 await page.locator('#graph-highway-pair').click();await click(-3,0);await page.mouse.move(cx,cy);
 assert.match(await page.locator('#notice').textContent(),/Highway · 3 \+ 3 lanes/);
 await click(0,0);assert.match(await page.locator('#notice').textContent(),/Highway pair built/);
 await page.locator('#sandbox-save').click();const pair=await read();assert.equal(pair.roadTopology.nativeLinks.length,2);assert.ok(pair.roadTopology.nativeLinks.every(e=>e.section==='highway'&&e.direction==='forward'));
 await click(3,.06);assert.match(await page.locator('#notice').textContent(),/Highway pair built/);
 await page.locator('#sandbox-save').click();const chain=await read();assert.equal(chain.roadTopology.nativeLinks.length,4);assert.equal(chain.roadTopology.freeNodes.length,6);
 assert.equal(chain.roadTopology.nativeLinks[2].from,pair.roadTopology.nativeLinks[0].to);
 assert.equal(chain.roadTopology.nativeLinks[3].to,pair.roadTopology.nativeLinks[1].from);
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,pair.roadTopology.nativeLinks);
 await page.keyboard.press('Control+y');await page.locator('#sandbox-save').click();assert.deepEqual((await read()).roadTopology.nativeLinks,chain.roadTopology.nativeLinks);
 await page.keyboard.press('Control+z');await page.locator('#sandbox-save').click();
 await page.reload();await page.locator('#graph-highway-pair').click();await click(.06,.04);await click(3,0);
 assert.match(await page.locator('#notice').textContent(),/Highway pair built/);
 await page.locator('#sandbox-save').click();const rejoined=await read();assert.equal(rejoined.roadTopology.freeNodes.length,6);
 assert.equal(rejoined.roadTopology.nativeLinks[2].from,pair.roadTopology.nativeLinks[0].to);
 assert.equal(rejoined.roadTopology.nativeLinks[3].to,pair.roadTopology.nativeLinks[1].from);
 assert.deepEqual(errors,[]);await page.close();console.log('Production sandbox divided highway placement and atomic undo passed');
 }
 {
 const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/?lab=native');await page.locator('#road-lab').waitFor({state:'visible'});
 assert.equal(await page.locator('#lab-case option').count(),1);assert.equal(await page.locator('#lab-case').isVisible(),false);assert.equal(await page.locator('#lab-next').isVisible(),false);assert.match(await page.locator('#lab-fixture-label').textContent(),/STRESS LAB/);
 await page.locator('#lab-compare').click();await page.locator('#lab-current').evaluate(img=>img.decode());assert.equal(await page.locator('#lab-current').evaluate(img=>img.naturalWidth),1600);
 assert.deepEqual(errors,[]);await page.close();
 }
 const focusPage=await browser.newPage({viewport:{width:1600,height:1000}}),focusErrors=[];
 focusPage.on('pageerror',e=>focusErrors.push(e.message));await focusPage.addInitScript(()=>{if(!localStorage.getItem('citysim-v1'))localStorage.setItem('citysim-v1','protected-save');});
 await focusPage.goto('http://127.0.0.1:8765/?lab=native&testViews=1');await focusPage.locator('#road-lab').waitFor({state:'visible'});
 assert.equal(await focusPage.locator('#lab-case').inputValue(),'n1-overview');assert.equal(await focusPage.locator('#lab-case option').count(),15);
 assert.equal(await focusPage.locator('#construction-dock').isVisible(),false);assert.equal(await focusPage.locator('#pause').isDisabled(),true);
 assert.equal(await focusPage.locator('#graph-connect').isVisible(),true);assert.equal(await focusPage.locator('#graph-curve').isVisible(),true);
 assert.match(await focusPage.locator('#graph-info').textContent(),/nodes · .*segments/);
 const {mkdir:mkdirNative,writeFile:writeNative}=await import('node:fs/promises');await mkdirNative('visual-artifacts/native-construction-v1',{recursive:true});
 const cases=await focusPage.locator('#lab-case option').evaluateAll(els=>els.map(el=>el.value));
 const images=new Map();
 for(const name of cases){
  await focusPage.locator('#lab-case').selectOption(name);await focusPage.locator('#lab-compare').click();await focusPage.locator('#lab-current').evaluate(img=>img.decode());
  const png=await focusPage.locator('#lab-current').getAttribute('src');assert.match(png,/^data:image\/png;base64,/);
  assert.deepEqual(await focusPage.locator('#lab-current').evaluate(img=>[img.naturalWidth,img.naturalHeight]),[1600,1000]);
  images.set(name,png);await writeNative('visual-artifacts/native-construction-v1/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
  await focusPage.locator('#lab-close').click();
 }
 assert.equal(new Set(images.values()).size,cases.length);
 await focusPage.locator('#lab-case').selectOption('n1-cross');await focusPage.locator('#lab-compare').click();
 assert.equal(await focusPage.locator('#lab-current').getAttribute('src'),images.get('n1-cross'));
 await focusPage.locator('#lab-pin').click();
 await focusPage.waitForFunction(()=>document.getElementById('lab-reference-label').textContent.includes('saved locally'));
 await focusPage.waitForFunction(()=>document.getElementById('lab-difference').textContent.includes('0.000% changed'));
 await focusPage.locator('#lab-close').click();await focusPage.reload();await focusPage.locator('#lab-case').selectOption('n1-cross');await focusPage.locator('#lab-compare').click();
 await focusPage.waitForFunction(()=>document.getElementById('lab-reference').src.startsWith('data:image/png'));
 assert.equal(await focusPage.locator('#lab-reference').getAttribute('src'),images.get('n1-cross'));
 await focusPage.locator('#lab-close').click();await focusPage.locator('#lab-reset').click();await focusPage.locator('#lab-compare').click();
 assert.equal(await focusPage.locator('#lab-current').getAttribute('src'),images.get('n1-cross'));await focusPage.locator('#lab-close').click();
 await focusPage.locator('#lab-case').selectOption('n1-clearance');await focusPage.locator('#lab-visual-options summary').click();await focusPage.locator('#lab-occupancy').check();
 await focusPage.locator('#lab-compare').click();const occupancy=await focusPage.locator('#lab-current').getAttribute('src');assert.notEqual(occupancy,images.get('n1-clearance'));
 await writeNative('visual-artifacts/native-construction-v1/n1-clearance-occupancy.png',Buffer.from(occupancy.split(',')[1],'base64'));await focusPage.locator('#lab-close').click();

 {
 // Real canvas interaction, using the fixed clearance case camera.
 await focusPage.locator('#lab-occupancy').uncheck();await focusPage.locator('#lab-visual-options summary').click();
 await focusPage.locator('#native-building-tools summary').click();
 await focusPage.locator('#native-building-kind').selectOption('park');
 await focusPage.locator('#native-building-width').fill('0.8');await focusPage.locator('#native-building-depth').fill('0.6');
 await focusPage.locator('#native-building-rotate').click();assert.equal(await focusPage.locator('#native-building-angle').inputValue(),'15');
 await focusPage.locator('#native-building-place').click();await focusPage.locator('#lab-camera').click();
 const canvasBox=await focusPage.locator('#map').boundingBox(),z=3.3*Math.min(canvasBox.width/1600,canvasBox.height/1000);
 const cx=canvasBox.x+canvasBox.width/2,cy=canvasBox.y+canvasBox.height/2;
 await focusPage.mouse.move(cx,cy);await focusPage.mouse.click(cx,cy);
 assert.match(await focusPage.locator('#native-building-status').textContent(),/native-road/);
 const px=cx,py=cy-48*z;await focusPage.mouse.move(px,py);
 assert.match(await focusPage.locator('#native-building-status').textContent(),/Clear footprint/);
 await focusPage.mouse.click(px,py);assert.match(await focusPage.locator('#native-building-status').textContent(),/Building placed · nb:1/);
 await focusPage.mouse.click(px,py);assert.match(await focusPage.locator('#native-building-status').textContent(),/free-building/);
 await focusPage.locator('#native-building-remove').click();
 await focusPage.mouse.click(px,py-2*z);assert.match(await focusPage.locator('#native-building-status').textContent(),/Building demolished · nb:1/);
 await focusPage.locator('#lab-reset').click();
 }

 {
 await focusPage.locator('#native-building-tools summary').click();
 await focusPage.locator('#native-parcel-tools summary').click();
 await focusPage.locator('#native-parcel-zone').selectOption('residential');
 await focusPage.locator('#native-parcel-side').selectOption('left');
 await focusPage.locator('#native-parcel-zone-tool').click();
 await focusPage.locator('#lab-camera').click();
 const box=await focusPage.locator('#map').boundingBox(),z=3.3*Math.min(box.width/1600,box.height/1000);
 const cx=box.x+box.width/2,cy=box.y+box.height/2;
 await focusPage.mouse.move(cx,cy);
 assert.match(await focusPage.locator('#native-parcel-status').textContent(),/5 clear lots/);
 await focusPage.mouse.click(cx,cy);
 assert.match(await focusPage.locator('#native-parcel-status').textContent(),/5 lots created/);
 const px=cx+36*z,py=cy-18*z;
 await focusPage.locator('#native-parcel-build').click();
 await focusPage.mouse.move(px,py);
 assert.match(await focusPage.locator('#native-parcel-status').textContent(),/Building fits/);
 await focusPage.mouse.click(px,py);
 assert.match(await focusPage.locator('#native-parcel-status').textContent(),/Lot building placed · nb:1/);
 await focusPage.locator('#native-parcel-remove').click();
 await focusPage.mouse.click(px,py);
 assert.match(await focusPage.locator('#native-parcel-status').textContent(),/Remove the building/);
 await focusPage.mouse.click(px+1.58*24*z,py+1.58*12*z);
 assert.match(await focusPage.locator('#native-parcel-status').textContent(),/Lot cleared/);
 await focusPage.locator('#lab-compare').click();
 const zoningCapture=await focusPage.locator('#lab-current').getAttribute('src');
 assert.notEqual(zoningCapture,images.get('n1-clearance'));
 await writeNative('visual-artifacts/native-construction-v1/adaptive-zoning.png',Buffer.from(zoningCapture.split(',')[1],'base64'));
 await focusPage.locator('#lab-close').click();
 await focusPage.locator('#lab-reset').click();
 await focusPage.locator('#lab-compare').click();
 assert.equal(await focusPage.locator('#lab-current').getAttribute('src'),images.get('n1-clearance'));
 await focusPage.locator('#lab-close').click();
 }
 {
 await focusPage.locator('#native-parcel-tools summary').click();
 await focusPage.locator('#lab-case').selectOption('n1-world-water');
 await focusPage.locator('#world-brush-tools summary').click();
 await focusPage.locator('#world-brush-mode').selectOption('raise');
 await focusPage.locator('#world-brush-radius').fill('3');
 await focusPage.locator('#world-brush-strength').fill('1');
 await focusPage.locator('#world-brush-active').click();
 await focusPage.locator('#lab-camera').click();
 const box=await focusPage.locator('#map').boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2;
 // The water plane is visible at the center of the fixed basin; picking
 // resolves its underlying bed for native terrain editing.
 await focusPage.mouse.move(cx,cy);
 assert.match(await focusPage.locator('#world-brush-status').textContent(),/vertices ·/);
 await focusPage.mouse.click(cx,cy);
 assert.match(await focusPage.locator('#world-brush-status').textContent(),/vertices changed/);
 await focusPage.locator('#lab-reset').click();
 await focusPage.locator('#lab-compare').click();
 assert.equal(await focusPage.locator('#lab-current').getAttribute('src'),images.get('n1-world-water'));
 await focusPage.locator('#lab-close').click();
 }
 {
 await focusPage.locator('#lab-case').selectOption('n1-elevated');
 await focusPage.locator('#lab-camera').click();
 assert.equal(await focusPage.locator('#native-deck-height').isVisible(),true);
 await focusPage.locator('#native-deck-height').selectOption('2');
 await focusPage.locator('#graph-connect').click();
 const box=await focusPage.locator('#map').boundingBox(),z=3.3*Math.min(box.width/1600,box.height/1000),cx=box.x+box.width/2,cy=box.y+box.height/2;
 // Additional independent deck parallel to the original one, above the
 // flat world. Alt forces new nodes instead of snapping.
 await focusPage.keyboard.down('Alt');
 await focusPage.mouse.click(cx-96*z,cy-24*z);
 await focusPage.mouse.click(cx-144*z,cy);
 await focusPage.keyboard.up('Alt');
 assert.match(await focusPage.locator('#notice').textContent(),/Road built/);
 await focusPage.locator('#native-deck-height').selectOption('0');
 await focusPage.keyboard.press('Escape');
 await focusPage.locator('#lab-reset').click();
 }
 assert.equal(await focusPage.evaluate(()=>localStorage.getItem('citysim-v1')),'protected-save');assert.deepEqual(focusErrors,[]);await focusPage.close();
 console.log('Native construction stress: all thirteen fixed captures, occupancy, persistent comparison, deterministic reset and save isolation passed');
}finally{await browser?.close();server.kill();}
