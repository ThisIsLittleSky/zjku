// B3 / B5 验收：#3 交火距离、#16 未开启章节没有敌人、#21 敌人不贴脸、#6 储物点整齐。
import {chromium} from 'playwright';
import {mkdirSync, writeFileSync} from 'node:fs';

const OUT = 'artifacts/b35';
mkdirSync(OUT, {recursive: true});

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => window.__game?.ready === true, null, {timeout: 180000});
await page.waitForFunction(() => document.querySelector('#loading')?.classList.contains('hidden'), null, {timeout: 120000});
await page.click('#mode-campaign');
await page.click('#start');
await page.evaluate(() => window.__game.hold());
await page.waitForTimeout(600);

// 1) 第 0 章：远处巡逻队不该出场
const ch0 = await page.evaluate(() => {
  window.__game.campaignTo(0);
  window.__game.tick(10);
  const d = window.__game.drones();
  return {visible: d.filter(x => x.vis && x.alive && x.stage === -2).length, all: d.filter(x => x.stage === -2).length};
});

// 2) 第 1 章：行政楼刀战 —— 近战兵不贴脸、持枪兵保持距离
const ch1 = await page.evaluate(() => {
  window.__game.campaignTo(1);
  window.__game.teleport(55, 118, 1.2);
  window.__game.look(Math.PI, 0);
  const samples = [];
  for (let i = 0; i < 12; i++) {
    window.__game.tick(20);
    const p = window.__game.playerPos();
    const alive = window.__game.drones().filter(d => d.vis && d.alive && d.stage === -1);
    const gap = alive.map(d => Math.hypot(d.p[0] - p[0], d.p[2] - p[2]));
    samples.push({min: gap.length ? +Math.min(...gap).toFixed(2) : null, n: alive.length});
  }
  return {samples};
});

// 3) 第 2 章（第 1 章已走完）：行政楼武器库储物点应该整齐排开
const stashLayout = await page.evaluate(() => {
  window.__game.campaignTo(2);
  window.__game.stashes();
  return window.__game.pickups().filter(([, x, z]) => Math.hypot(x - 74, z - 93) < 9);
});

// 4) 截图：行政楼中庭
await page.evaluate(() => {
  window.__game.teleport(55, 112, 1.2);
  window.__game.look(Math.PI * .98, -.05);
  window.__game.tick(4);
});
await page.waitForTimeout(700);
await page.screenshot({path: `${OUT}/admin-hall.png`});

const report = {ch0, ch1min: ch1.samples.map(s => s.min), stashLayout, errors};
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
