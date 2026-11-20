// B2 验收：五格背包只有一套 1..5 编号、急救包能叠、左键点格子就吃、金币显示成金色「金币 N」。
import {chromium} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const OUT = 'artifacts/inventory';
mkdirSync(OUT, {recursive: true});

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));

await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), null, {timeout: 120000});
// 战役模式：点开始 → 自动随机职业开打
await page.click('#start');
await page.waitForFunction(() => document.getElementById('hud') && !document.getElementById('hud').classList.contains('hidden'), null, {timeout: 60000});
await page.waitForTimeout(1200);
await page.evaluate(() => window.__game.hold());

const layout = await page.evaluate(() => ({
  weaponSlots: !!document.getElementById('weapon-slots'),
  slotCount: document.querySelectorAll('#slot-bar .slot').length,
  slotNumbers: Array.from(document.querySelectorAll('#slot-bar .slot b')).map(b => b.textContent),
}));

// 塞三个急救包 + 两个汉堡，看是不是叠在同一格
const stacked = await page.evaluate(() => {
  const g = window.__game;
  g.grant('medkit');
  g.grant('medkit');
  g.grant('medkit');
  g.grant('food-burger');
  g.grant('food-burger');
  g.teleport(0, 150, 1);
  return g.bagInfo();
});

await page.waitForTimeout(600);
await page.screenshot({path: `${OUT}/slots-stacked.png`});

// 掉血后用左键点急救包那一格（走 HUD 的点击事件，等价玩家点格子）
const healed = await page.evaluate(() => {
  const g = window.__game;
  g.hurt(60);
  const before = g.healInfo().health;
  const cells = document.querySelectorAll('#slot-bar .slot');
  const kit = Array.from(g.bagInfo().items).indexOf('medkit');
  if (kit >= 0) cells[kit].dispatchEvent(new MouseEvent('click', {bubbles: true}));
  return {before, after: g.healInfo().health, kit, bag: g.bagInfo()};
});

// Tab 面板：五格 + 数量 + 点击可用
await page.evaluate(() => { window.__game.openInventory?.(); });
await page.keyboard.press('Tab');
await page.waitForTimeout(500);
await page.screenshot({path: `${OUT}/tab-panel.png`});
const panel = await page.evaluate(() => ({
  cells: Array.from(document.querySelectorAll('#inventory-grid .inventory-item')).map(el => el.textContent),
  supplies: document.getElementById('supplies')?.textContent,
  coinText: document.getElementById('coins')?.textContent,
  coinColor: getComputedStyle(document.getElementById('coins')).color,
}));

console.log(JSON.stringify({layout, stacked, healed, panel, errors}, null, 1));
await browser.close();
