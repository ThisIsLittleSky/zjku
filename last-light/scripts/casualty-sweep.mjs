// 心肺复苏伤员：试不同的躺姿参数，一次出多张图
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
await page.waitForTimeout(2200);
await page.evaluate(() => {
  const info = window.__game.casualtyInfo();
  const cx = (info.box[0][0] + info.box[1][0]) / 2, cz = (info.box[0][2] + info.box[1][2]) / 2;
  const dx = cx - -158, dz = cz - 122.6, dy = .25 - (1 + .72);
  window.__game.look(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz) || 1));
});
await page.waitForTimeout(2000);

const variants = [
  ['rot-160', () => window.__game.casualtyPose(-Math.PI / 2, 0.16)],
  ['frozen', () => (window.__game.casualtyFreeze(), window.__game.casualtyPose(-Math.PI / 2, 0.16))],
  ['body-rot', () => (window.__game.casualtyPose(0, 0.16), window.__game.casualtyBody(-Math.PI / 2))],
  ['body-frozen', () => (window.__game.casualtyPose(0, 0.16), window.__game.casualtyBody(-Math.PI / 2))],
];
for (const [name, fn] of variants) {
  const info = await page.evaluate(fn);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__game.render());
  await page.waitForTimeout(200);
  await page.screenshot({path: `${OUT}/${name}.png`});
  console.log(name, JSON.stringify(info && info.box));
}
console.log(JSON.stringify({errors}));
await browser.close();
