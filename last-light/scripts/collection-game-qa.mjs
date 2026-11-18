import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await fs.mkdir('artifacts/collection',{recursive:true});
try{
 await page.goto('http://127.0.0.1:5173/?qa=1');await page.waitForFunction(()=>window.__game,null,{timeout:120000});
 await page.click('#start');await page.selectOption('#character-select','furina');await page.waitForFunction(()=>__game.collection().character==='furina');await page.click('[data-class="assault"]');
 await page.waitForFunction(()=>__game.state().active&&!__game.state().paused);await page.waitForTimeout(700);
 assert.equal(await page.evaluate(()=>__game.collection().avatarVisible),true);
 await page.screenshot({path:'artifacts/collection/game-third-person.png'});
 await page.keyboard.press('KeyF');await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>__game.collection().thirdPerson),false);
 for(const id of ['knife','butterfly','katana','thompson','m72']){
  await page.evaluate(id=>__game.weapon(id),id);await page.waitForTimeout(450);assert.equal(await page.evaluate(()=>__game.state().weapon),id);
  await page.screenshot({path:`artifacts/collection/game-${id}.png`});
 }
 await page.evaluate(()=>{__game.teleport(22,160,1);__game.look(0,-.18);});await page.waitForTimeout(700);
 const before=await page.evaluate(()=>__game.state().ammo.m72);
 await page.mouse.click(720,500);await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>__game.state().ammo.m72),before-1);assert.equal(await page.evaluate(()=>__game.collection().rockets.fired),1);
 await page.waitForFunction(()=>__game.collection().rockets.exploded===1,null,{timeout:10000});
 await page.keyboard.press('KeyR');await page.waitForTimeout(3500);assert.equal(await page.evaluate(()=>__game.state().ammo.m72),1);
 await page.evaluate(()=>__game.weapon('thompson'));await page.waitForTimeout(400);
 const initial=await page.evaluate(()=>__game.state().ammo.thompson);await page.mouse.down();await page.waitForTimeout(450);await page.mouse.up();assert.ok(await page.evaluate(()=>__game.state().ammo.thompson)<initial-1);
 await page.keyboard.press('Escape');await page.waitForSelector('#pause:not(.hidden)');await page.click('#save');
 const saved=await page.evaluate(async()=>{const s=JSON.parse(localStorage.getItem('minghu-campaign-v3'));const {isSave}=await import('/src/state.ts');return {s,valid:isSave(s)};});
 assert.equal(saved.s.character,'furina');assert.equal(saved.valid,true);
 await page.click('#quit');await page.click('#continue');await page.waitForFunction(()=>__game.state().active&&!__game.state().paused);assert.equal(await page.evaluate(()=>__game.collection().character),'furina');
 await page.keyboard.press('Escape');await page.click('#quit');await page.click('#mode-explore');await page.click('#start');await page.waitForFunction(()=>__game.state().active&&!__game.state().paused);assert.equal(await page.evaluate(()=>__game.state().weaponVisible),false);assert.equal(await page.evaluate(()=>__game.state().visibleUnits),0);
 assert.deepEqual(errors,[]);const report=await page.evaluate(()=>({state:__game.state(),collection:__game.collection()}));await fs.writeFile('artifacts/collection/game-report.json',JSON.stringify({report,saved,errors},null,2));console.log('Character, camera, five weapons, rocket impact/reload, automatic fire, save/restore and explore isolation passed.');
}finally{await browser.close();}
