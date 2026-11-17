import {chromium} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
const report={errors:[],views:[]};
try{
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
 page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
 await page.goto('http://127.0.0.1:5173/?qa=1');await page.waitForFunction(()=>window.__game,{timeout:60000});
 await page.click('#mode-explore');await page.click('#start');await page.waitForTimeout(800);await page.keyboard.press('KeyP');
 const capture=async(name,x,z,tx,tz,ty=4)=>{
  await page.evaluate(({x,z,tx,tz,ty})=>{window.__game.teleport(x,z);window.__game.look(Math.atan2(x-tx,z-tz),Math.atan2(ty-1.6,Math.hypot(tx-x,tz-z)));},{x,z,tx,tz,ty});
  await page.waitForTimeout(1100);await page.screenshot({path:`artifacts/${name}.png`});report.views.push({name,state:await page.evaluate(()=>window.__game.state())});
 };
 await capture('revision-gate',0,199,0,178,5);
 await capture('revision-axis',17,146,0,-100,5);
 await capture('revision-humanities',72,48,74,34,4);
 await capture('revision-wencui',-9,14,-22,1,6);
 await capture('revision-zhizhen-c',65,-60,64,-40,5);
 await capture('revision-qinmian',-140,-71,-161,-87,5);
 await page.keyboard.press('Escape');await page.click('#pause-settings');await page.selectOption('#weather','sun');await page.click('[data-close="settings"]');await page.click('#resume');
 await capture('revision-gate-day',0,199,0,178,5);
 console.log(JSON.stringify(report,null,2));if(report.errors.length)process.exitCode=1;
}catch(e){report.failure=e.stack;console.error(e);process.exitCode=1;}finally{fs.writeFileSync('artifacts/architecture-qa.json',JSON.stringify(report,null,2));await browser.close();}
