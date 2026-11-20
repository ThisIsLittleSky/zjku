import {chromium} from '@playwright/test';
import fs from 'node:fs';

// 单看武器本体：node scripts/weapon-alone.mjs knife [knife2 ...]
const OUT = 'artifacts/hand-lab';
fs.mkdirSync(OUT, {recursive: true});
const weapons = process.argv.slice(2).length ? process.argv.slice(2) : ['knife'];
const views = [
  {view: 'fp', yaw: 0, tag: 'alone-fp'},
  {view: 'side', yaw: 0, tag: 'alone-side'},
  {view: 'orbit', yaw: 0, tag: 'alone-orbit'},
];
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 900, height: 620}});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
for (const w of weapons) {
  for (const v of views) {
    const q = new URLSearchParams({w, phase: '0', yaw: String(v.yaw), view: v.view, nohand: '1', dist: '0.34'});
    await page.goto(`http://127.0.0.1:5173/hand-lab.html?${q}`);
    await page.waitForFunction(() => window.__ready === true, null, {timeout: 60000}).catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({path: `${OUT}/${w}-${v.tag}.png`});
  }
}
console.log(JSON.stringify({errors: errors.slice(0, 4)}));
await browser.close();
