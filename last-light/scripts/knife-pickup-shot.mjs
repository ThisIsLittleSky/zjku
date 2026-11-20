// 掉落物建模的目视验收：行政楼门厅那把刀。
import {chromium} from 'playwright';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-'));
const outDir = 'D:/My_Project/张家口学院/last-light/artifacts/loot';
fs.mkdirSync(outDir, {recursive: true});

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => window.__game?.ready?.().ready === true, null, {timeout: 180000});
await page.click('#mode-campaign');
await page.click('#start');
await page.evaluate(() => window.__game.unpause());
await page.waitForTimeout(1000);

const info = await page.evaluate(() => {
  const g = window.__game;
  g.campaignTo(1);
  g.campaignStep(0);
  g.tick(40);
  g.teleport(55, 116.4, 1);
  const p = g.playerPos();
  const dx = 55 - p[0], dz = 114 - p[2], dy = .1 - (p[1] + .72);
  g.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
  // 数一下掉落物组里挂了几何体：方块是 1 个 box，换成模型后应该更多
  const g2 = g.scene.getObjectByProperty('type', 'Group');
  return {pickups: g.pickups(), info: g.campaignInfo().id, hasGroup: !!g2};
});
await page.waitForTimeout(2500);
const file = path.join(tmp, 'lobby-knife.png');
await page.screenshot({path: file});
fs.copyFileSync(file, path.join(outDir, 'lobby-knife.png'));
console.log(JSON.stringify(info));
await browser.close();
