import {chromium} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:1000}});await page.goto('http://127.0.0.1:5173/?qa=1');await page.waitForFunction(()=>window.__game,{timeout:60000});await page.click('#mode-explore');await page.click('#start');await page.waitForTimeout(1000);
 const profile=async()=>page.evaluate(async()=>{const times=[];let prev=performance.now();for(let i=0;i<240;i++){window.__game.look(i/240*Math.PI*2,0);await new Promise(requestAnimationFrame);const now=performance.now();times.push(now-prev);prev=now;}const sorted=[...times].sort((a,b)=>a-b);return {mean:times.reduce((a,b)=>a+b)/times.length,p50:sorted[120],p95:sorted[228],p99:sorted[237],max:sorted.at(-1),over33:times.filter(x=>x>33.3).length,state:window.__game.state()};});
 const results={first:await profile(),second:await profile()};console.log(JSON.stringify(results,null,2));fs.writeFileSync('artifacts/turn-before.json',JSON.stringify(results,null,2));
}finally{await browser.close();}
