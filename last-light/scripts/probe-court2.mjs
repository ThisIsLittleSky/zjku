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
  const g = window.__game;
  const m = new (window.THREE_MATRIX || Object)();
  void m;
  const groups = {};
  g.scene.traverse(o => {
    if (!o.isInstancedMesh) return;
    const mat = o.material;
    const key = (o.name || '(batch)') + '|' + (mat?.color ? '#' + mat.color.getHexString() : 'tex') + '|' + (o.count || 0);
    const arr = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) {
      const px = arr[i * 16 + 12], py = arr[i * 16 + 13], pz = arr[i * 16 + 14];
      if (px < -92 || px > -18 || pz < 80 || pz > 128 || py < 1.5) continue;
      const sx = Math.hypot(arr[i * 16 + 0], arr[i * 16 + 1], arr[i * 16 + 2]);
      const sy = Math.hypot(arr[i * 16 + 4], arr[i * 16 + 5], arr[i * 16 + 6]);
      const sz = Math.hypot(arr[i * 16 + 8], arr[i * 16 + 9], arr[i * 16 + 10]);
      groups[key] = groups[key] || {count: 0, samples: []};
      groups[key].count++;
      if (groups[key].samples.length < 4 && sy > 1.5) groups[key].samples.push([+px.toFixed(1), +py.toFixed(1), +pz.toFixed(1), +sx.toFixed(2), +sy.toFixed(2), +sz.toFixed(2)]);
    }
  });
  return groups;
});
fs.writeFileSync('artifacts/court-instances.json', JSON.stringify(out, null, 1));
console.log('groups', Object.keys(out).length);
await browser.close();
