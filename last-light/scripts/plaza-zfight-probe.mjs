// 西区花园中心圆形铺装的 z-fighting 探针：
// 1) 输出圆盘/外圈石缘的实测顶面 y；2) 三个机位截图（artifacts/plaza/）。
// 用法：node scripts/plaza-zfight-probe.mjs [tag]   tag 默认 after
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';

const TAG = process.argv[2] ?? 'after';
const OUT = 'artifacts/plaza';
mkdirSync(OUT, {recursive: true});

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
// 进场。Vite 可能在改完源码后做一次依赖预构建整页刷新，这里带重试。
const boot = async () => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
    try {
      await page.waitForFunction(() => !!window.__game && document.getElementById('loading')?.classList.contains('hidden'), null, {timeout: 180000});
      await page.click('#mode-explore');
      await page.click('#start');
      await page.waitForTimeout(2500);
      if (await page.evaluate(() => !!window.__game && !!window.__game.hold)) break;
    } catch (e) {
      console.log(`boot attempt ${attempt} failed: ${String(e).slice(0, 120)}`);
    }
  }
  await page.evaluate(() => window.__game.hold());
};
await boot();

const CX = -158, CZ = 105;

const surfaces = await page.evaluate(([cx, cz]) => {
  const THREE = window.__game.THREE;
  const out = [];
  window.__game.scene.traverse(o => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    const inside = cx > b.min.x - .5 && cx < b.max.x + .5 && cz > b.min.z - .5 && cz < b.max.z + .5;
    if (!inside) return;
    if (b.max.y < .15 || b.max.y > .6) return;
    out.push({
      name: o.name || '(unnamed)',
      top: +b.max.y.toFixed(4),
      bottom: +b.min.y.toFixed(4),
      w: +(b.max.x - b.min.x).toFixed(2),
      d: +(b.max.z - b.min.z).toFixed(2),
      mat: o.material?.type === 'MeshStandardMaterial' ? (o.material.color?.getHexString?.() ?? '') : o.material?.type,
    });
  });
  return out.sort((a, b) => b.top - a.top);
}, [CX, CZ]);
console.log(JSON.stringify({tag: TAG, surfacesAtParkCentre: surfaces}, null, 1));

// 共面检测：在圆盘上打一张射线网格，统计“最高命中面 4 mm 以内还有几个面”的点。
// 返回值 coplanarPoints>0 就是存在共面（z-fighting 的来源）。
const coplanar = await page.evaluate(([cx, cz]) => {
  const THREE = window.__game.THREE;
  const ray = new THREE.Raycaster();
  ray.far = 12;
  const targets = [];
  window.__game.scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    if (b.max.y < .15 || b.max.y > .6) return;
    if (b.min.x > cx + 11 || b.max.x < cx - 11 || b.min.z > cz + 11 || b.max.z < cz - 11) return;
    targets.push(o);
  });
  const hits = [];
  const dir = new THREE.Vector3(0, -1, 0);
  for (let dx = -8; dx <= 8; dx += 2) {
    for (let dz = -8; dz <= 8; dz += 2) {
      if (Math.hypot(dx, dz) > 8.5) continue;
      ray.set(new THREE.Vector3(cx + dx, 5, cz + dz), dir);
      const all = ray.intersectObjects(targets, false)
        .filter(h => h.object.isMesh && h.object.material?.visible !== false)
        .sort((a, b) => b.point.y - a.point.y);
      if (!all.length) continue;
      const top = all[0].point.y;
      const twin = all.filter(h => Math.abs(h.point.y - top) < .004);
      // 同一网格被射线擦到共用边时会返回 2 次，按 mesh 去重后再算“几个不同网格叠在同一高度”。
      const objs = [...new Set(twin.map(h => h.object.uuid))];
      hits.push({at: [cx + dx, cz + dz], top: +top.toFixed(4), sameObjectHits: twin.length, stacked: objs.length, names: [...new Set(twin.map(h => h.object.name || '(unnamed)'))]});
    }
  }
  return {
    sampled: hits.length,
    pointsWithStackedMeshes: hits.filter(h => h.stacked > 1).length,
    sample: hits.filter(h => h.stacked > 1).slice(0, 6),
    distinctTops: [...new Set(hits.map(h => h.top))].sort((a, b) => b - a),
  };
}, [CX, CZ]);
console.log(JSON.stringify({tag: TAG, coplanarAtParkCentre: coplanar}, null, 1));

const shot = async (name, x, z, y, yaw, pitch, wait = 900) => {
  await page.evaluate(([x, z, y, yaw, pitch]) => {
    window.__game.teleport(x, z, y);
    window.__game.look(yaw, pitch);
  }, [x, z, y, yaw, pitch]);
  await page.waitForTimeout(wait);
  await page.evaluate(() => window.__game.render());
  await page.waitForTimeout(250);
  await page.screenshot({path: `${OUT}/${TAG}-${name}.png`});
  console.log(JSON.stringify({shot: `${TAG}-${name}.png`, player: await page.evaluate(() => window.__game.playerPos())}));
};

// A：站在广场北侧的十字步道上，正面看圆盘
await shot('a-north', CX, CZ - 13, 1.2, Math.PI, -.38);
// B：从西北斜看，能同时看到外圈石缘与草坪
await shot('b-nw', CX - 9, CZ - 10, 1.2, Math.PI * .72, -.45);
// C：贴近圆心俯视，圆形铺装占满画面
await shot('c-close', CX + .5, CZ - 4, 1.2, Math.PI, -.78);
// D：下沉广场（-91,-140）对照，确认 deck 与周围铺装没有共面闪烁
await shot('d-sunken', -91, -131.5, 1.2, 0, -.25);

console.log(JSON.stringify({errors}));
await browser.close();
