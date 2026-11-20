import {chromium} from '@playwright/test';
import fs from 'node:fs';

// 手部试验台截图：node scripts/hand-lab.mjs [weapon] [phases...]
const OUT = 'artifacts/hand-lab';
fs.mkdirSync(OUT, {recursive: true});

const weapons = process.argv[2] ? [process.argv[2]] : ['knife'];
const phases = process.argv.slice(3).map(Number);
const views = phases.length ? phases.map(p => ({phase: p, yaw: 0, view: 'fp'})) : [{phase: 0, yaw: 0, view: 'fp'}];
views.push({phase: 0, yaw: -0.9, view: 'fp', tag: 'angled'});
views.push({phase: 0, yaw: 0, view: 'orbit', tag: 'orbit'});

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 900, height: 620}, deviceScaleFactor: 1});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

for (const w of weapons) {
  for (const v of views) {
    const q = new URLSearchParams({w, phase: String(v.phase), yaw: String(v.yaw), view: v.view === 'orbit' ? 'orbit' : 'fp'});
    await page.goto(`http://127.0.0.1:5173/hand-lab.html?${q}`);
    await page.waitForFunction(() => window.__ready === true, null, {timeout: 60000}).catch(() => {});
    await page.waitForTimeout(400);
    const name = `${w}-${v.tag ?? `p${String(v.phase).replace('.', '')}`}`;
    await page.screenshot({path: `${OUT}/${name}.png`});
  }
}
console.log(JSON.stringify({errors: errors.slice(0, 6)}, null, 2));
await browser.close();
