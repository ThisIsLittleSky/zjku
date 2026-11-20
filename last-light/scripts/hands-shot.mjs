import {chromium} from '@playwright/test';
import fs from 'node:fs';

// 第一人称手部 / 折叠刀 / 挥砍特写探针。
// 走和 shots.mjs 相同的进场流程，然后切武器、开火、在挥砍曲线的不同相位截图。
const OUT = 'artifacts/hands';
fs.mkdirSync(OUT, {recursive: true});

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}, deviceScaleFactor: 1});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
await page.waitForTimeout(1500);
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(900);
await page.evaluate(() => window.__game.hold());
await page.waitForTimeout(600);

// 漫游模式按设计不显示第一人称武器，探针里把根部 visible 锁成 true 才能拍到。
await page.evaluate(() => {
  const root = window.__game.equipment.root;
  Object.defineProperty(root, 'visible', {get: () => true, set: () => {}, configurable: true});
});

async function shot(name) {
  await page.screenshot({path: `${OUT}/${name}.png`});
}

await page.evaluate(() => window.__game.equipment.build('knife'));
await page.waitForTimeout(1800);
await shot('knife-idle');

for (const phase of [0.10, 0.22, 0.32, 0.45, 0.68]) {
  await page.evaluate(() => { window.__game.unpause(); window.__game.equipment.fire(); });
  await page.waitForTimeout(phase * 1000);
  await shot(`knife-swing-${String(phase).replace('.', '')}`);
  await page.waitForTimeout(900);
}

for (const w of ['fists', 'ak', 'awp', 'deagle', 'mop']) {
  await page.evaluate(id => window.__game.equipment.build(id), w);
  await page.waitForTimeout(900);
  await shot(`weapon-${w}`);
}

const info = await page.evaluate(() => ({
  state: window.__game.state(),
  handling: window.__game.handling(),
  view: window.__game.view(),
  equipChildren: window.__game.equipment.gun?.root?.children?.length ?? null,
  handMeshes: (window.__game.equipment.gun?.hands ?? []).map(h => ({name: h.name, parts: h.children.map(c => `${c.name}:${c.children.length}`)})),
}));
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({errors, info}, null, 2));
console.log(JSON.stringify({errors: errors.slice(0, 8), weapon: info.state.weapon, draws: info.state.draws, tris: info.state.triangles, hands: info.handMeshes}, null, 2));
await browser.close();
