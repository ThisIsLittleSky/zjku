// 截图核对：HUD、手持通知书、三号公寓三层火、一号公寓 C 字。
import {chromium} from '@playwright/test';
import fs from 'node:fs';
const out='artifacts/shots';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1600,height:900}});
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(()=>window.__game,{timeout:90000});
await page.click('#mode-campaign');await page.click('#start');
await page.waitForTimeout(1500);
const g=(fn,...args)=>page.evaluate(([fn,args])=>window.__game[fn](...args),[fn,args]);

// 1) 行政楼刀战 + HUD
await g('campaignTo',1);await page.waitForTimeout(400);await g('campaignStep',1);
await page.waitForTimeout(1500);
await page.screenshot({path:`${out}/01-hud-enemies.png`});

// 2) 手持录取通知书（横幅关闭，只看手上的纸）
await page.evaluate(()=>{const G=window.__game;G.weapon('letter');G.look(0.9,-0.1);});
await page.waitForTimeout(1200);
await page.screenshot({path:`${out}/02-letter-in-hand.png`});

// 3) 三号公寓三层火
await g('campaignTo',6);await page.waitForTimeout(400);await g('campaignStep',2);
await page.waitForTimeout(1200);
await g('teleport',178,-190,1);
await page.waitForTimeout(900);
await page.evaluate(()=>window.__game.look(Math.PI/2,0.30));
await page.waitForTimeout(700);
await page.screenshot({path:`${out}/03-fire-dorm3.png`});

// 4) 一号公寓 C 字俯瞰
await g('teleport',172,120,14);
await page.waitForTimeout(900);
await page.evaluate(()=>window.__game.look(Math.PI,0.62));
await page.waitForTimeout(600);
await page.screenshot({path:`${out}/04-dorm1-cshape.png`});

// 5) 实验田（护栏已删）
await g('teleport',161,150,3);
await page.waitForTimeout(900);
await page.evaluate(()=>window.__game.look(Math.PI,.35));
await page.waitForTimeout(600);
await page.screenshot({path:`${out}/05-field-nofence.png`});

await browser.close();
console.log('shots written to '+out);
