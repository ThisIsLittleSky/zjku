import {chromium} from '@playwright/test';
import fs from 'node:fs';
const out = 'artifacts/lawn/';
const species = process.argv[2] ?? 'pine';
const browser = await chromium.launch({headless: true, executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1600, height: 1000}, deviceScaleFactor: 1});
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
await page.click('#settings-open');
await page.selectOption('#weather', 'sun');
await page.click('[data-close="settings"]');
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(700);
const picked = await page.evaluate(sp => {
  const spots = (window.__game.scene.userData.treeSpots ?? []).filter(t => t.species === sp);
  return {total: spots.length, spots: spots.slice(0, 40)};
}, species);
console.log(species, 'count', picked.total);
fs.writeFileSync(out + `spots-${species}.json`, JSON.stringify(picked.spots, null, 1));
// Frame the first three of that species from 9 m away, at eye height.
for (let i = 0; i < Math.min(3, picked.spots.length); i++) {
  const t = picked.spots[i * 3] ?? picked.spots[i];
  const camX = t.x + 8, camZ = t.z + 8;
  await page.evaluate(([cx, cz, tx, tz]) => {
    const g = window.__game;
    g.teleport(cx, cz, 1.6);
    g.look(Math.atan2(cx - tx, cz - tz), Math.atan2(4.2 - 2.3, Math.hypot(cx - tx, cz - tz)));
  }, [camX, camZ, t.x, t.z]);
  await page.waitForTimeout(1000);
  await page.screenshot({path: `${out}tree-${species}-${i}.png`});
}
await browser.close();
