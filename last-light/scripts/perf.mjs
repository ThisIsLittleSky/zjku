import {chromium} from '@playwright/test';
import fs from 'node:fs';

const chrome = 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const browser = await chromium.launch({headless: true, executablePath: chrome, args: ['--enable-webgl', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1600, height: 1000}, deviceScaleFactor: 1});
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(1200);
await page.keyboard.press('KeyP');

const views = [[4, 100, 0, 80], [0, 58, 0, 8], [-145, 96, -134, 104]];
const sample = async (label) => {
  const out = [];
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(700);
    out.push(await page.evaluate(() => window.__game.state().fps));
  }
  return {label, fps: out, median: out.sort((a, b) => a - b)[2]};
};

const report = [];
for (const [x, z, tx, tz] of views) {
  await page.evaluate(v => {
    const g = window.__game;
    g.teleport(v.x, v.z, 1);
    const dx = v.tx - v.x, dz = v.tz - v.z;
    g.look(Math.atan2(-dx, -dz), Math.atan2(4 - 1.72, Math.hypot(dx, dz) || 1));
  }, {x, z, tx, tz});
  await page.waitForTimeout(900);
  report.push({view: `${x},${z}`, ...(await sample('all'))});
  const info = await page.evaluate(() => {
    const g = window.__game;
    let n = 0, tris = 0, inst = 0;
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const isGrass = (o.name || '').startsWith('lawn-grass');
      if (!isGrass) return;
      n++;
      const cnt = o.isInstancedMesh ? o.count : 1;
      inst += cnt;
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * cnt;
      o.visible = false;
    });
    return {meshes: n, instances: inst, tris};
  });
  report.push({view: `${x},${z}`, grass: info, ...(await sample('no-grass'))});
  await page.evaluate(() => window.__game.scene.traverse(o => {
    if (o.isMesh && (o.name || '').startsWith('lawn-grass')) o.visible = true;
  }));
}
console.log(JSON.stringify(report, null, 2));
fs.writeFileSync('artifacts/perf.json', JSON.stringify(report, null, 2));
await browser.close();
