// #3 专项：只统计持枪敌人的最近距离，确认不再贴脸（各自射程下限外）。
import {chromium} from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({viewport: {width: 960, height: 540}});
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => window.__game?.ready?.().ready === true, null, {timeout: 180000});
await page.click('#mode-campaign');
await page.click('#start');
await page.evaluate(() => window.__game.unpause());
await page.waitForTimeout(1200);

await page.evaluate(() => {
  const g = window.__game;
  g.campaignTo(2);
  g.campaignStep(1);
  g.teleport(-50, 104, 1);
  g.tick(30);
});

const rows = [];
for (let i = 0; i < 16; i++) {
  await page.waitForTimeout(650);
  rows.push(await page.evaluate(() => {
    const gun = window.__game.droneInfo().filter(d => !d.ally && !d.melee);
    return {n: gun.length, min: gun.length ? +Math.min(...gun.map(d => d.dist)).toFixed(2) : null,
      all: gun.map(d => d.dist)};
  }));
}
const mins = rows.map(r => r.min).filter(v => v !== null);

// 第二阶段：玩家跑到射程外，看持枪敌人是否追上来。
await page.evaluate(() => {
  const g = window.__game;
  g.teleport(-50, 150, 1);
  g.tick(20);
});
const chase = [];
for (let i = 0; i < 14; i++) {
  await page.waitForTimeout(650);
  chase.push(await page.evaluate(() => {
    const gun = window.__game.droneInfo().filter(d => !d.ally && !d.melee);
    return gun.length ? +Math.min(...gun.map(d => d.dist)).toFixed(2) : null;
  }));
}

console.log(JSON.stringify({
  counts: rows.map(r => r.n),
  minSeries: mins,
  overallMin: Math.min(...mins),
  under4m: mins.filter(v => v < 4).length,
  chase: chase.filter(v => v !== null),
  errors: errors.slice(0, 4),
}));
await browser.close();
