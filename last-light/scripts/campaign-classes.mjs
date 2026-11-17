import {chromium} from '@playwright/test';
import fs from 'node:fs';

const out = 'artifacts/campaign';
fs.mkdirSync(out, {recursive: true});

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 1600, height: 1000}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

const shot = async (name) => { await page.screenshot({path: `${out}/${name}.png`}); };

await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => window.__game, null, {timeout: 60000});
await page.waitForSelector('#select', {state: 'attached', timeout: 60000});
await page.waitForFunction(() => document.getElementById('start') && !document.getElementById('start').disabled, null, {timeout: 60000});

// 1) select overlay
await page.click('#mode-campaign');
await page.click('#start');
await page.waitForSelector('#select:not(.hidden)');
await page.waitForTimeout(600);
await shot('select');

const report = {errors};
const snap = async () => page.evaluate(() => window.__game.state());

// 2) assault kit in game
await page.click('[data-class="assault"]');
await page.waitForTimeout(1200);
await page.keyboard.press('KeyP');
await page.waitForTimeout(300);
await shot('hud-assault');
report.assault = await snap();

const backToMenu = async () => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const btn = page.locator('#quit');
  if (await btn.count()) await btn.first().click();
  await page.waitForTimeout(700);
};

// 3) sniper zoom + awp
await backToMenu();
await page.click('#start');
await page.click('[data-class="sniper"]');
await page.waitForTimeout(1200);
await page.evaluate(() => window.__game.teleport(22, 150));
await page.waitForTimeout(600);
await shot('hud-sniper');
report.sniper = await snap();

// 4) driver + vehicle
await backToMenu();
await page.click('#start');
await page.click('[data-class="driver"]');
await page.waitForTimeout(1200);
await page.evaluate(() => { window.__game.teleport(22, 192); window.__game.look(0, 0.02); });
await page.waitForTimeout(800);
await shot('vehicle-gate');
report.driver = await snap();
await page.evaluate(() => { window.__game.resume(); window.__game.interact(); });
await page.waitForTimeout(600);
await page.keyboard.down('KeyW');
await page.waitForTimeout(1500);
await page.keyboard.up('KeyW');
await shot('driving');
report.driving = await snap();
await page.evaluate(() => window.__game.interact());
await page.waitForTimeout(500);
report.exited = await snap();

// 5) hold stage + extract heli
await page.evaluate(() => { window.__game.jump(5); window.__game.teleport(-169, -196); window.__game.look(0, 0.05); });
await page.waitForTimeout(1500);
await shot('hold');
report.hold = await snap();
await page.evaluate(() => window.__game.jump(6));
await page.waitForTimeout(2600);
await page.evaluate(() => { window.__game.teleport(-169, -186); window.__game.look(0, 0.18); });
await page.waitForTimeout(1200);
await shot('extract');
report.extract = await snap();

fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({errors, stages: [report.assault?.stage, report.hold?.stage, report.extract?.stage], heli: report.extract?.heli, driving: report.driving?.driving}, null, 0));
await browser.close();
