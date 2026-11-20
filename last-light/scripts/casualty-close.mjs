// 心肺复苏伤员：几个 3/4 视角，看人体是否立得住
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

await page.evaluate(() => {
  window.__game.teleport(-158, 122.6, 1);
  window.__game.casualty(-158, 118);
});
await page.waitForTimeout(1500);

// 站在 3/4 方向、低头看伤员胸口
const spots = [
  ['vis-34-left', -159.9, 119.9, 1.9],
  ['vis-34-right', -156.1, 119.9, 1.9],
  ['vis-head', -158.4, 117.2, 1.8],
  ['vis-legs', -158, 121.2, 2.2],
];
for (const [name, px, pz, dist] of spots) {
  await page.evaluate(([px, pz]) => {
    window.__game.teleport(px, pz, 1);
    const dx = -158 - px, dz = 119.2 - pz;
    window.__game.look(Math.atan2(-dx, -dz), Math.atan2(.25 - 1.72, Math.hypot(dx, dz) || 1));
  }, [px, pz]);
  await page.waitForTimeout(350);
  await page.evaluate(() => window.__game.render());
  await page.waitForTimeout(160);
  await page.screenshot({path: `${OUT}/${name}.png`});
  console.log(name, dist);
}
console.log(JSON.stringify({errors}));
await browser.close();
