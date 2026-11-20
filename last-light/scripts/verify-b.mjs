// 26 条清单的批量验收探针：boot → 章节 0/1/2/8 → 采样 AI 距离、储物点、巡逻、标记、拔河绳。
import {chromium} from 'playwright';

const url = 'http://127.0.0.1:5173/?qa=1';
const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

await page.goto(url, {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => window.__game?.ready?.().ready === true, null, {timeout: 180000});
console.log('boot ok');

await page.click('#mode-campaign');
await page.click('#start');
const card = page.locator('[data-class="assault"]');
if (await card.count() && await card.isVisible() && await card.isEnabled()) await card.click();
await page.evaluate(() => window.__game.unpause());
await page.waitForTimeout(1500);

const out = {};

// ---- 第 0 章：关卡奖励不该出现、南侧半途不该有自由敌人、储物点整齐 ----
out.ch0 = await page.evaluate(() => {
  const g = window.__game;
  g.campaignTo(0);
  g.tick(30);
  const count = g.stashes();
  return {chapter: g.campaignInfo().chapter, stashes: count, pickups: g.pickups(), patrol: g.patrolInfo(), marker: g.markerInfo()};
});

// ---- 第 1 章：行政楼近战兵空手 + 交火距离 ----
out.ch1 = await page.evaluate(() => {
  const g = window.__game;
  g.campaignTo(1);
  g.campaignStep(1);
  g.teleport(55, 112, 1);
  g.tick(60);
  return {info: g.campaignInfo(), drones: g.droneInfo()};
});
const samples = [];
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(700);
  samples.push(await page.evaluate(() => {
    const g = window.__game;
    const ds = g.droneInfo().filter(d => !d.ally);
    return ds.length ? Math.min(...ds.map(d => d.dist)) : null;
  }));
}
out.ch1.samples = samples.filter(v => v !== null);

// ---- 第 2 章：指引落在圆顶东侧 + 敌人围圆楼 ----
out.ch2 = await page.evaluate(() => {
  const g = window.__game;
  g.campaignTo(2);
  g.campaignStep(1);
  g.teleport(-50, 130, 1);
  g.tick(60);
  const ring = g.droneInfo().filter(d => !d.ally).map(d => ({kind: d.kind, r: +Math.hypot(d.x + 50, d.z - 104).toFixed(1)}));
  g.campaignStep(2);
  const climb = g.campaignInfo();
  g.campaignStep(3);
  const rescue = g.campaignInfo();
  return {ring, climb: {x: climb.x, z: climb.z, title: climb.title}, rescue: {x: rescue.x, z: rescue.z, title: rescue.title}};
});

// ---- 第 8 章：拔河绳只在触发步出现 ----
out.ch8 = await page.evaluate(() => {
  const g = window.__game;
  const rope = () => g.scene.getObjectByName('campaign-tug-rope');
  g.campaignTo(7);
  g.tick(10);
  const idle = rope()?.visible ?? null;
  g.campaignTo(8);
  const steps = [];
  for (let s = 0; s < 4; s++) {
    g.campaignStep(s);
    g.tick(6);
    steps.push({step: s, id: g.campaignInfo().id, rope: rope()?.visible ?? null});
  }
  return {idle, steps};
});

out.errors = errors.slice(0, 6);
console.log(JSON.stringify(out, null, 1));
await browser.close();
