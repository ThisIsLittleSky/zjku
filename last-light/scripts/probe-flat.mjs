import {chromium} from '@playwright/test';
import fs from 'node:fs';

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 900, height: 600}});
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(1200);
const out = await page.evaluate(() => {
  const rows = [];
  window.__game.scene.traverse(o => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    const g = o.geometry;
    g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const flat = bb.max.y - bb.min.y < 0.3;
    const inside = bb.min.x > -95 && bb.max.x < -15 && bb.min.z > 78 && bb.max.z < 130;
    if (!flat || !inside) return;
    rows.push({name: o.name || '(anon)', inst: !!o.isInstancedMesh, count: o.count ?? 1,
      min: [+bb.min.x.toFixed(1), +bb.min.y.toFixed(1), +bb.min.z.toFixed(1)],
      max: [+bb.max.x.toFixed(1), +bb.max.y.toFixed(1), +bb.max.z.toFixed(1)]});
  });
  return rows.slice(0, 60);
});
fs.writeFileSync('artifacts/court-flat.json', JSON.stringify(out, null, 1));
console.log('flat rows', out.length);
await browser.close();
