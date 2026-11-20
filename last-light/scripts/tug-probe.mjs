/**
 * 探针：拔河绳「任务没触发时不出现 / 位置平行于明德楼摆在广场」+ 明德楼楼牌西移到檐下墙面。
 *
 *   cd last-light
 *   node scripts/tug-probe.mjs
 *
 * 输出：
 *   artifacts/tug/      拔河绳默认隐藏 / 打开后两态
 *   artifacts/mingde/   楼牌在檐口正下方的正面照
 *   artifacts/tug/report.json + artifacts/mingde/report.json
 *
 * 开关靠 campaign-props.ts 里 DEV 分支挂到 window 的 __setTugVisible：
 *   window.__setTugVisible(true) / (false)
 */
import {chromium} from '@playwright/test';
import fs from 'node:fs';

const chrome = 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const URL_BASE = 'http://127.0.0.1:5173/';
const TUG_DIR = 'artifacts/tug';
const MGD_DIR = 'artifacts/mingde';
fs.mkdirSync(TUG_DIR, {recursive: true});
fs.mkdirSync(MGD_DIR, {recursive: true});

const report = {errors: [], checks: {}, views: []};

const browser = await chromium.launch({headless: true, executablePath: chrome, args: ['--enable-webgl', '--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage({viewport: {width: 1600, height: 1000}, deviceScaleFactor: 1});
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });

  await page.goto(URL_BASE + '?qa=1');
  await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
  await page.click('#mode-explore');
  await page.click('#start');
  await page.waitForTimeout(900);
  await page.keyboard.press('KeyP'); // 藏 HUD，画面干净

  // ── 机位：teleport(x, z, y) 之后 look(yaw, pitch)；相机在 y+0.72。
  const shoot = async (name, dir, v) => {
    await page.evaluate(cfg => {
      const g = window.__game;
      g.teleport(cfg.x, cfg.z, cfg.y);
      const dx = cfg.tx - cfg.x, dz = cfg.tz - cfg.z;
      const yaw = cfg.yaw ?? Math.atan2(-dx, -dz);
      const pitch = cfg.pitch ?? Math.atan2(cfg.ty - (cfg.y + .72), Math.hypot(dx, dz) || 1);
      g.look(yaw, pitch);
      g.render();
    }, v);
    await page.waitForTimeout(80);
    await page.evaluate(() => window.__game.render());
    await page.screenshot({path: `${dir}/${name}.png`});
    report.views.push({name, file: `${dir}/${name}.png`});
  };

  // ── 量一下场景里真实存在的几何：绳组包围盒、楼牌包围盒
  const measure = () => page.evaluate(() => {
    const g = window.__game;
    const scene = g.scene;
    const bounds = o => {
      if (!o) return null;
      let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      o.updateWorldMatrix(true, true);
      o.traverse(n => {
        if (!n.isMesh || !n.geometry) return;
        const pos = n.geometry.attributes.position;
        if (!pos) return;
        for (let i = 0; i < pos.count; i++) {
          const v = [pos.getX(i), pos.getY(i), pos.getZ(i)];
          const m = n.matrixWorld.elements;
          const p = [
            m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
            m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
            m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
          ];
          for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
        }
      });
      return {min: min.map(n => +n.toFixed(3)), max: max.map(n => +n.toFixed(3))};
    };
    const tug = scene.getObjectByName('campaign-tug-rope');
    const cn = scene.getObjectByName('mingde-south-gold-name');
    const en = scene.getObjectByName('mingde-south-english-name');
    return {
      tugExists: !!tug,
      tugVisible: tug?.visible ?? null,
      tugChildren: tug?.children.length ?? 0,
      tugBounds: bounds(tug),
      cnName: cn?.name ?? null,
      cnPosition: cn ? [cn.position.x, cn.position.y, cn.position.z] : null,
      cnBounds: bounds(cn),
      enPosition: en ? [en.position.x, en.position.y, en.position.z] : null,
      hasWindowHook: typeof window.__setTugVisible === 'function',
    };
  });

  // ── ① 默认状态：绳子不该出现
  report.checks.hidden = await measure();
  await shoot('01-default-plaza', TUG_DIR, {x: -22, z: -103, y: 1, tx: -22, ty: 1.2, tz: -115});
  await shoot('02-default-wide', TUG_DIR, {x: -22, z: -90, y: 9, tx: -22, ty: 1.5, tz: -115});
  await shoot('03-default-top', TUG_DIR, {x: -22, z: -98, y: 26, tx: -22, ty: .2, tz: -115});

  // ── ② 打开：window.__setTugVisible(true)
  await page.evaluate(() => window.__setTugVisible?.(true));
  await page.waitForTimeout(120);
  report.checks.shown = await measure();
  await shoot('04-visible-plaza', TUG_DIR, {x: -22, z: -103, y: 1, tx: -22, ty: 1.2, tz: -115});
  await shoot('05-visible-wide', TUG_DIR, {x: -22, z: -90, y: 9, tx: -22, ty: 1.5, tz: -115});
  await shoot('06-visible-top', TUG_DIR, {x: -22, z: -98, y: 26, tx: -22, ty: .2, tz: -115});
  await shoot('07-visible-closeup', TUG_DIR, {x: -22, z: -106.5, y: 1, tx: -22, ty: 1.2, tz: -114.5});
  await shoot('08-visible-side-post', TUG_DIR, {x: -36, z: -110, y: 2, tx: -22, ty: 1.4, tz: -114.5});

  // ── ③ 关回去，确认开关双向有效
  await page.evaluate(() => window.__setTugVisible?.(false));
  await page.waitForTimeout(120);
  report.checks.hiddenAgain = await measure();
  await shoot('09-hidden-again', TUG_DIR, {x: -22, z: -103, y: 1, tx: -22, ty: 1.2, tz: -115});

  // ── ④ 明德楼楼牌：檐口正下方、偏西（机位避开 x=6.6 那条绿化带的树）
  await shoot('01-name-under-eave', MGD_DIR, {x: 0, z: -95, y: 6, tx: 5, ty: 23.85, tz: -128.85});
  await shoot('02-facade-front', MGD_DIR, {x: -10, z: -80, y: 12, tx: -10, ty: 22, tz: -130});
  await shoot('03-name-close', MGD_DIR, {x: -1, z: -116, y: 21, tx: 5, ty: 23.8, tz: -128.85});
  await shoot('04-eave-top', MGD_DIR, {x: -2, z: -96, y: 30, tx: -2, ty: 24.9, tz: -130});
  await shoot('05-name-side', MGD_DIR, {x: -12, z: -106, y: 18, tx: 5, ty: 23.8, tz: -128.85});
  await shoot('06-name-from-plaza', MGD_DIR, {x: -22, z: -70, y: 14, tx: 5, ty: 23.8, tz: -128.85});

  fs.writeFileSync(`${TUG_DIR}/report.json`, JSON.stringify({errors: report.errors, checks: report.checks, views: report.views.filter(v => v.file.startsWith(TUG_DIR))}, null, 2));
  fs.writeFileSync(`${MGD_DIR}/report.json`, JSON.stringify({errors: report.errors, checks: {gold: report.checks.hidden?.cnPosition, eave: report.checks.hidden?.cnBounds}, views: report.views.filter(v => v.file.startsWith(MGD_DIR))}, null, 2));
  console.log(JSON.stringify({errors: report.errors, checks: report.checks, views: report.views.map(v => v.name)}, null, 2));
  if (report.errors.length) process.exitCode = 1;
} catch (e) {
  report.failure = e.stack;
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
