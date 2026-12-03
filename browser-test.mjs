import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/')).ok)break;}catch{}if(i===49)throw Error('HTTP server unavailable');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:1280,height:800},{width:820,height:700}]){
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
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
  await page.locator('#close-inspector').click();assert.equal(await panel.isVisible(),false);
  await page.locator('[data-tool=power]').click();
  await page.mouse.click(cx+24,cy);
  await inspect.click();
  assert.equal(await panel.isVisible(),true);assert.equal(await title.textContent(),'Power station');
  assert.match(await page.locator('#inspect-rows').innerText(),/Power capacity/);
  await page.keyboard.press('Escape');assert.equal(await panel.isVisible(),false);
  await page.mouse.click(cx+24,cy-16);
  assert.equal(await panel.isVisible(),true);assert.equal(await title.textContent(),'Power station');
  assert.deepEqual(errors,[]);
  console.log('Inspector passed in Chromium '+viewport.width+'x'+viewport.height);
  await page.close();
 }
}finally{await browser?.close();server.kill();}
