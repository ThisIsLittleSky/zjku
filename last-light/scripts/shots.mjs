import {chromium} from '@playwright/test';
import fs from 'node:fs';

const configPath = process.argv[2] ?? 'scripts/shots.json';
const config = JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, ''));
const outDir = config.outDir ?? 'artifacts/shots';
fs.mkdirSync(outDir, {recursive: true});

const browser = await chromium.launch({
  headless: true,
  executablePath: config.chrome ?? 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const report = {errors: [], views: []};
try {
  const page = await browser.newPage({viewport: {width: 1600, height: 1000}, deviceScaleFactor: 1});
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`); });
  const query=new URLSearchParams();
  if(!config.menuOnly)query.set('qa','1');
  if(config.menuView)query.set('menu',config.menuView.join(','));
  await page.goto('http://127.0.0.1:5173/' + (query.toString()?'?'+query:''));
  await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});

  if (config.weather) {
    await page.click('#settings-open');
    await page.selectOption('#weather', config.weather);
    await page.click('[data-close="settings"]');
    await page.waitForTimeout(800);
  }

  if (config.menuViews) {
    for (let i = 0; i < config.menuViews.length; i++) {
      const q = new URLSearchParams({menu: config.menuViews[i].join(',')});
      await page.goto('http://127.0.0.1:5173/?' + q);
      await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
      await page.waitForTimeout(config.menuWait ?? 2200);
      await page.screenshot({path: `${outDir}/menu-${i}.png`});
      report.views.push({name: `menu-${i}`, view: config.menuViews[i], state: await page.evaluate(() => window.__game?.state?.() ?? null)});
    }
    console.log(JSON.stringify({errors: report.errors, views: report.views.map(v => v.name)}, null, 2));
    fs.writeFileSync(`${outDir}/report.json`, JSON.stringify(report, null, 2));
    process.exit(report.errors.length ? 1 : 0);
  }

  if (config.menu !== false) {
    await page.waitForTimeout(config.menuWait ?? 2200);
    await page.screenshot({path: `${outDir}/menu.png`});
    report.views.push({name: 'menu', state: await page.evaluate(() => window.__game?.state?.() ?? null)});
    if (config.menuOnly) {
      console.log(JSON.stringify({errors: report.errors, views: report.views.map(v => v.name)}, null, 2));
      process.exit(report.errors.length ? 1 : 0);
    }
  }

  await page.click(config.mode === 'campaign' ? '#mode-campaign' : '#mode-explore');
  await page.click('#start');
  await page.waitForTimeout(400);
  if (config.mode === 'campaign') {
    const card = await page.$('#select:not(.hidden) [data-class]');
    if (card) {
      await page.click(`[data-class="${config.cls ?? 'assault'}"]`);
      await page.waitForTimeout(700);
    }
  }
  await page.waitForTimeout(700);
  await page.keyboard.press('KeyP');

  for (const view of config.views ?? []) {
    await page.evaluate(v => {
      const g = window.__game;
      if (v.weapon) g.weapon(v.weapon);
      if (v.stage !== undefined) g.jump(v.stage);
      if (v.aim !== undefined) g.aim(v.aim);
      g.teleport(v.x, v.z, v.y ?? 1);
      const dx = v.tx - v.x, dz = v.tz - v.z;
      const yaw = v.yaw ?? Math.atan2(-dx, -dz);
      const dist = Math.hypot(dx, dz) || 1;
      const pitch = v.pitch ?? Math.atan2((v.ty ?? 4) - ((v.y ?? 1) + 0.72), dist);
      g.look(yaw, pitch);
    }, view);
    await page.waitForTimeout(view.wait ?? 900);
    await page.screenshot({path: `${outDir}/${view.name}.png`});
    report.views.push({name: view.name, state: await page.evaluate(() => window.__game.state())});
  }
  console.log(JSON.stringify({errors: report.errors, views: report.views.map(v => ({name: v.name, draws: v.state?.draws, tris: v.state?.triangles, fps: v.state?.fps}))}, null, 2));
  if (report.errors.length) process.exitCode = 1;
} catch (e) {
  report.failure = e.stack;
  console.error(e);
  process.exitCode = 1;
} finally {
  fs.writeFileSync(`${outDir}/report.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
