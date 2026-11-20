// #4/#6 验收：行政楼东北角武器库 + 储物点整齐摆放（截图 + 坐标网格检查）。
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
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => window.__game?.ready?.().ready === true, null, {timeout: 180000});
await page.click('#mode-campaign');
await page.click('#start');
await page.evaluate(() => window.__game.unpause());
await page.waitForTimeout(1200);

async function shot(name) {
  const file = path.join(tmp, name + '.png');
  await page.screenshot({path: file});
  fs.copyFileSync(file, path.join(outDir, name + '.png'));
}

// 关掉章节卡与对话，避免盖住画面
async function clearOverlays() {
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(220);
  }
}

const info = await page.evaluate(() => {
  const g = window.__game;
  g.campaignTo(1);
  g.tick(20);
  return {count: g.stashes(), list: g.pickups(), info: g.campaignInfo()};
});
await clearOverlays();
await page.waitForTimeout(600);

// 站在库房门口朝里看（库房中心 74,93）
await page.evaluate(() => {
  const g = window.__game;
  g.teleport(74, 97.6, 1);
  g.tick(10);
  const p = g.playerPos();
  const dx = 74 - p[0], dz = 92.8 - p[2], dy = .25 - (p[1] + .72);
  g.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
});
await page.waitForTimeout(1200);
await shot('armory-ne');

// 俯视同一格
await page.evaluate(() => {
  const g = window.__game;
  g.teleport(74, 94.3, 1);
  g.tick(6);
  g.look(Math.PI, -.92);
});
await page.waitForTimeout(900);
await shot('armory-top');

console.log(JSON.stringify({info, errors: errors.slice(0, 4)}));
await browser.close();
