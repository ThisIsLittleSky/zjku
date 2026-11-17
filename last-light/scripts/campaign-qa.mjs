import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
const report={checks:[],errors:[],screenshots:[]};
try{
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
 page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
 await page.goto('http://127.0.0.1:5173/?qa=1');await page.waitForFunction(()=>window.__game,{timeout:60000});
 const state=()=>page.evaluate(()=>window.__game.state());
 const teleport=(x,z)=>page.evaluate(([x,z])=>window.__game.teleport(x,z),[x,z]);
 const shot=async(name)=>{await page.waitForTimeout(350);await page.screenshot({path:`artifacts/${name}.png`});report.screenshots.push(name);};
 await page.click('#mode-explore');await page.click('#start');await page.waitForTimeout(900);
 let s=await state();assert.equal(s.mode,'explore');assert.equal(s.weaponVisible,false);assert.equal(s.visibleUnits,0);assert.equal(s.visibleLoot,0);assert.equal(s.elapsed,0);
 await page.keyboard.press('Digit1');await page.mouse.click(800,500);await page.keyboard.press('KeyE');await page.keyboard.press('KeyH');await page.keyboard.press('Tab');assert.equal((await state()).ammo.ak,30);assert.equal((await state()).stage,0);assert.equal(await page.locator('#inventory').isVisible(),false);assert.equal(await page.locator('#quest-panel').isVisible(),false);report.checks.push('exploration has no combat objects, interactions or gameplay HUD');
 const rotation=await page.evaluate(async()=>{const frames=[],errors=[];let previous=performance.now();for(let i=0;i<500;i++){document.dispatchEvent(new MouseEvent('mousemove',{movementX:8,movementY:0}));await new Promise(requestAnimationFrame);const now=performance.now();frames.push(now-previous);previous=now;const s=window.__game.state();errors.push(Math.abs(s.requestedYaw-s.viewYaw));}const sorted=[...frames].sort((a,b)=>a-b);return {maxAngleLag:Math.max(...errors),mean:frames.reduce((a,b)=>a+b)/frames.length,p95:sorted[Math.floor(frames.length*.95)],p99:sorted[Math.floor(frames.length*.99)],max:sorted.at(-1),state:window.__game.state()};});
 assert.ok(rotation.maxAngleLag<.017,`render view must track input each frame: ${rotation.maxAngleLag}`);report.rotation=rotation;report.checks.push('continuous mouse rotation through 360 degrees has no angular discontinuity');
 const before=await state();await page.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:1800,movementY:0})));await page.waitForTimeout(100);const after=await state();assert.ok(Math.abs(after.requestedYaw-before.requestedYaw)<.001);report.checks.push('screen-sized cursor warp does not change view');
 await teleport(12,140);await page.evaluate(()=>window.__game.look(0,.06));await page.keyboard.press('KeyP');await shot('explore-sunset-avenue');await page.keyboard.press('KeyP');
 await teleport(-102,-105);await page.evaluate(()=>window.__game.look(-Math.PI/2,.04));await shot('explore-mingde');
 await page.keyboard.press('Escape');await page.click('#pause-settings');await page.selectOption('#weather','sun');await page.click('[data-close="settings"]');await page.click('#resume');await shot('explore-daylight');
 await page.keyboard.press('Escape');await page.click('#save');await page.click('#quit');await page.click('#continue');await page.waitForTimeout(400);assert.equal((await state()).mode,'explore');assert.equal((await state()).weaponVisible,false);report.checks.push('exploration save/continue preserves presentation-only mode');
 await page.keyboard.press('Escape');await page.click('#quit');await page.click('#mode-campaign');await page.click('#start');await page.waitForTimeout(400);assert.equal((await state()).visibleUnits,4);
 await teleport(22,150);await page.keyboard.press('KeyE');await page.waitForTimeout(150);assert.equal((await state()).stage,1);assert.equal((await state()).remaining,8);report.checks.push('rally activates first enemy squad');
 await teleport(0,61);await page.keyboard.down('KeyE');await page.waitForTimeout(3300);await page.keyboard.up('KeyE');assert.equal((await state()).stage,1);report.checks.push('uncleared objective cannot be skipped');
 await page.evaluate(()=>window.__game.damage(30));const health=(await state()).health;await page.keyboard.press('KeyH');assert.ok((await state()).health>health);report.checks.push('combat healing works');
 await page.keyboard.press('Digit1');await page.evaluate(()=>window.__game.aimAtDrone(4));await page.waitForTimeout(250);await page.mouse.click(800,500);await page.waitForTimeout(420);await page.mouse.click(800,500);await page.waitForTimeout(250);assert.equal((await state()).ammo.deagle,5);report.checks.push('firearm ammo consumed');
 await shot('campaign-combat');
 for(const [stage,x,z] of [[1,0,61],[2,-17,-54],[3,-22,-111]]){
  await page.evaluate(()=>window.__game.clearDrones());await teleport(x,z);await page.keyboard.down('KeyE');await page.waitForTimeout(3400);await page.keyboard.up('KeyE');
  const result=await state();if(stage<3)assert.equal(result.stage,stage+1);else assert.equal(result.finished,true);
 }
 assert.equal(await page.locator('#ending').isVisible(),true);report.checks.push('all four campaign objectives reach victory');
 assert.equal(await page.locator('body').innerText().then(t=>/极寒|寒潮|末日/.test(t)),false);report.checks.push('removed survival narrative');
 assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}catch(error){report.failure=error.stack;console.error(error);process.exitCode=1;}finally{fs.writeFileSync('artifacts/campaign-qa.json',JSON.stringify(report,null,2));await browser.close();}
