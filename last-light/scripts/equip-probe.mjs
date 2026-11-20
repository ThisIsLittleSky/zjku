import {chromium} from '@playwright/test';

// 读游戏里第一人称视图模型的实际变换：node scripts/equip-probe.mjs knife ak
const weapons = process.argv.slice(2).length ? process.argv.slice(2) : ['knife'];
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => document.querySelector('#loading')?.classList.contains('hidden'), null, {timeout: 90000});
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(900);
await page.evaluate(() => window.__game.hold());
for (const w of weapons) {
  const info = await page.evaluate(id => {
    const g = window.__game;
    g.equipment.build(id);
    const eq = g.equipment;
    eq.root.visible = true;
    eq.update(.016, 1, false, false, 0, false, false, 0);
    const hand = eq.root.getObjectByName('hand-right');
    const swing = eq.root.getObjectByName('melee-swing');
    const v = (o) => o ? [+o.x.toFixed(3), +o.y.toFixed(3), +o.z.toFixed(3)] : null;
    return {
      id: eq.id,
      rootPos: v(eq.root.position), rootRot: v(eq.root.rotation),
      modelScale: +eq.model.scale.x.toFixed(3),
      handPos: v(hand?.position), handRot: v(hand?.rotation),
      swingPos: v(swing?.position), swingRot: v(swing?.rotation),
      camPos: g.view().cam, camRot: g.view().rot,
      scaleChain: (() => { const out = []; let o = hand; while (o && o !== eq.root) { out.push([o.name || o.type, +o.scale.x.toFixed(3)]); o = o.parent; } return out; })(),
    };
  }, w);
  console.log(w, JSON.stringify(info, null, 1));
}
await browser.close();
