// 心肺复苏伤员建模探针：把人放到镜头前面拍照
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';

const OUT = 'artifacts/casualty';
mkdirSync(OUT, {recursive: true});
const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), null, {timeout: 180000});
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(2500);
await page.evaluate(() => window.__game.hold());

const shot = async name => {
  await page.evaluate(() => window.__game.render());
  await page.waitForTimeout(220);
  await page.screenshot({path: `${OUT}/${name}.png`});
};

// 站到空地上，把人放在前方 1.6 m
const info = await page.evaluate(() => {
  // 真实的心肺复苏任务点（campaign/script.ts 第 61 行）
  window.__game.teleport(-158, 119.6, 1);
  window.__game.casualty(-158, 118);
  const p = window.__game.playerPos();
  const at = window.__game.casualtyInfo();
  window.__game.teleport(-158, 122.6, 1);
  const dx = at.at[0] - (-158), dz = at.at[2] - 122.6, dy = .3 - (1 + .72);
  window.__game.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
  return {at, player: p};
});
console.log(JSON.stringify(info));
await page.waitForTimeout(2200);
console.log(JSON.stringify(await page.evaluate(() => window.__game.casualtyInfo())));
await shot('lying-front');

await page.evaluate(() => { window.__game.teleport(-159.4, 116.5, 1); window.__game.look(-2.2, -.5); });
await page.waitForTimeout(1200);
await shot('lying-from-head');

await page.evaluate(() => { window.__game.teleport(-156.6, 118, 1); window.__game.look(-Math.PI / 2, -.5); });
await page.waitForTimeout(1200);
await shot('lying-side');

console.log(JSON.stringify({errors}, null, 1));
await browser.close();
