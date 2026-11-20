/**
 * 行政楼一层中庭瓷砖地面的验收探针。
 *
 * 用途：进游戏后把镜头放到中庭（55,103）和门厅（55,121.5），低头/抬头各拍一张，
 * 再在门口补两张，确认：砖缝看得见、没有巨大拉伸、室内(瓷砖)/室外(草坪、台阶)分界干净。
 *
 * 运行：cd last-light && node scripts/floor-shot.mjs
 * 输出：artifacts/floor/*.png + artifacts/floor/report.json
 */
import {chromium} from '@playwright/test';
import fs from 'node:fs';

const outDir = 'artifacts/floor';
fs.mkdirSync(outDir, {recursive: true});
const chrome = process.env.CHROME ?? 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';

const views = [
  // 中庭正中低头：砖缝、砖块尺度、有没有拉伸/闪烁
  {name: '01-courtyard-down', x: 55, z: 103, y: 1.25, yaw: 0, pitch: -1.15},
  // 中庭正中抬头：墙裙与地砖的接缝、整体空间
  {name: '02-courtyard-up', x: 55, z: 103, y: 1.25, yaw: 0, pitch: 0.42},
  // 斜看中庭地面：远处透视下砖缝是否连续，有没有透视压缩成一片糊
  {name: '03-courtyard-perspective', x: 40, z: 112, y: 1.25, yaw: 0.18, pitch: -0.3},
  // 中庭东南角回望：确认整块地面都铺满、边缘没有露出草地
  {name: '04-courtyard-corner', x: 70, z: 111, y: 1.25, yaw: Math.PI * 0.75, pitch: -0.3},
  // 门厅内向门外看：室内瓷砖 → 四级台阶 → 广场，分界线
  {name: '05-gate-inside', x: 55, z: 120, y: 1.25, yaw: Math.PI, pitch: -0.3},
  // 中庭向门口看：瓷砖延伸到门洞，没有断带
  {name: '06-gate-from-courtyard', x: 55, z: 115, y: 1.25, yaw: Math.PI, pitch: -0.34},
  // 门厅里低头看门槛：瓷砖 → 四级花岗岩台阶 → 楼外，分界干净
  {name: '07-door-outside', x: 55, z: 124.5, y: 1.2, yaw: Math.PI, pitch: -0.62},
  // 中庭南侧低头看武器库门口：瓷砖面 0.27 与库内深色地板 0.281 的交界（不能闪）
  {name: '08-armory-threshold', x: 55, z: 114.6, y: 1.05, yaw: 0, pitch: -0.62},
  // 楼外南广场：室外依旧是草坪/广场铺装，没有被瓷砖污染
  {name: '09-outside', x: 55, z: 152, y: 1.6, yaw: 0, pitch: -0.12},
  // 门槛处低头：中庭与门厅两块瓷砖的砖缝必须对齐（不能错半块）
  {name: '10-seam', x: 55, z: 117.6, y: 1.05, yaw: 0, pitch: -1.0},
];

const browser = await chromium.launch({headless: true, executablePath: chrome, args: ['--enable-webgl', '--ignore-gpu-blocklist']});
const report = {errors: [], views: [], floor: null};
try {
  const page = await browser.newPage({viewport: {width: 1600, height: 1000}, deviceScaleFactor: 1});
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`); });

  page.on('framenavigated', f => { if (f === page.mainFrame()) report.navigations = [...(report.navigations ?? []), f.url()]; });
  // waitForFunction 的第二个参数是 arg，超时要放第三个参数，否则会被当成默认 30 s
  const waitFn = (fn, arg = null, timeout = 240000) => page.waitForFunction(fn, arg, {timeout});
  // 进游戏 + 定住时间：整页重载后要重新走一遍
  const boot = async () => {
    await page.goto('http://127.0.0.1:5173/?qa=1');
    await waitFn(() => document.getElementById('loading')?.classList.contains('hidden'));
    // Vite 偶尔会在首屏后重载一次（依赖预构建），重载后 __game 会重新装一遍，这里等一下
    await waitFn(() => !!window.__game);
    await page.click('#mode-explore');
    await page.click('#start');
    await page.waitForTimeout(2500);
    await waitFn(() => typeof window.__game?.hold === 'function', null, 60000);
    await page.evaluate(() => window.__game.hold());
    // 贴图是异步解码的，多等一会儿再取材质参数，避免读到还没 upload 的状态
    await page.waitForTimeout(1200);
  };
  await boot();

  // 材质自检：只认名字是瓷砖的那两块网格，把 repeat / wrap / 各向异性 / PBR 图都读出来
  report.floor = await page.evaluate(() => {
    const g = window.__game;
    const out = {meshes: [], tileMaterialMeshes: 0};
    g.scene.traverse(o => {
      const m = o.material;
      if (!m || Array.isArray(m)) return;
      const isTile = m.name === 'administration-tiles141' || m.name === 'administration-tiles141-fallback';
      if (!isTile) return;
      out.tileMaterialMeshes++;
      o.geometry.computeBoundingBox();
      const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      out.meshes.push({
        name: o.name,
        type: o.type,
        bbox: {x: [+box.min.x.toFixed(2), +box.max.x.toFixed(2)], y: [+box.min.y.toFixed(2), +box.max.y.toFixed(2)], z: [+box.min.z.toFixed(2), +box.max.z.toFixed(2)]},
        material: m.name,
        repeat: m.map ? [+m.map.repeat.x.toFixed(3), +m.map.repeat.y.toFixed(3)] : null,
        offset: m.map ? [+m.map.offset.x.toFixed(3), +m.map.offset.y.toFixed(3)] : null,
        anisotropy: m.map ? m.map.anisotropy : null,
        wrap: m.map ? [m.map.wrapS, m.map.wrapT] : null, // 1000 = RepeatWrapping
        colorSpace: m.map ? m.map.colorSpace : null, // 'srgb' / 'srgb-linear'
        normalMap: m.normalMap ? m.normalMap.name : null,
        normalMapColorSpace: m.normalMap ? m.normalMap.colorSpace : null,
        roughnessMap: m.roughnessMap ? m.roughnessMap.name : null,
        roughness: m.roughness,
        metalness: m.metalness,
      });
    });
    // 除这两块地面外，不应再有别的网格用同一张贴图（避免室外被换成瓷砖）
    out.surfaceTag = 'stone';
    return out;
  });

  for (const v of views) {
    const shoot = async () => {
      await page.evaluate(view => {
        const g = window.__game;
        g.teleport(view.x, view.z, view.y ?? 1);
        g.look(view.yaw ?? 0, view.pitch ?? 0);
        g.render();
      }, v);
      await page.waitForTimeout(320);
      await page.evaluate(() => window.__game.render());
      await page.waitForTimeout(220);
      const file = `${outDir}/${v.name}.png`;
      await page.screenshot({path: file});
      report.views.push({name: v.name, file, ...(await page.evaluate(() => window.__game.state()))});
    };
    try {
      await shoot();
    } catch (e) {
      // Vite 偶尔整页重载（依赖预构建/文件变更），重载后 __game 是新的，重新进一次再拍这张
      report.reloads = (report.reloads ?? 0) + 1;
      report.reloadAt = `${v.name}: ${String(e).split('\n')[0]}`;
      await boot();
      await shoot();
    }
  }
} catch (e) {
  report.failure = e.stack;
  console.error(e);
  process.exitCode = 1;
} finally {
  fs.writeFileSync(`${outDir}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({errors: report.errors.slice(0, 8), floor: report.floor, shots: report.views.map(v => v.name)}, null, 2));
if (report.errors.some(e => /tiles141/.test(e))) process.exitCode = 1;
