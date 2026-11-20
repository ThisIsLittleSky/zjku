import {chromium} from '@playwright/test';

// 读手部试验台的模型包围盒：node scripts/hand-probe.mjs [weapon...]
const weapons = process.argv.slice(2).length ? process.argv.slice(2) : ['knife'];
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 900, height: 620}});
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
page.on('requestfailed', r => console.log('FAILED', r.url()));
page.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });

for (const w of weapons) {
  await page.goto(`http://127.0.0.1:5173/hand-lab.html?w=${w}&view=orbit`);
  await page.waitForFunction(() => window.__ready === true, null, {timeout: 60000}).catch(() => {});
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => {
    const {model, THREE} = window.__lab;
    const box = new THREE.Box3().setFromObject(model.root);
    const size = box.getSize(new THREE.Vector3());
    const parts = [];
    model.root.traverse(o => {
      if (o.isMesh) {
        const b = new THREE.Box3().setFromObject(o);
        const s = b.getSize(new THREE.Vector3());
        parts.push({name: o.name, size: [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)], center: [+b.getCenter(new THREE.Vector3()).x.toFixed(3), +b.getCenter(new THREE.Vector3()).y.toFixed(3), +b.getCenter(new THREE.Vector3()).z.toFixed(3)]});
      }
    });
    const hands = model.hands.map(h => {
      const b = new THREE.Box3().setFromObject(h);
      const s = b.getSize(new THREE.Vector3());
      return {name: h.name, size: [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)], pos: [+h.position.x.toFixed(3), +h.position.y.toFixed(3), +h.position.z.toFixed(3)]};
    });
    return {weapon: model.root.name, size: [+size.x.toFixed(3), +size.y.toFixed(3), +size.z.toFixed(3)], min: [+box.min.x.toFixed(3), +box.min.y.toFixed(3), +box.min.z.toFixed(3)], parts: parts.slice(0, 14), hands};
  });
  console.log(w, JSON.stringify(info, null, 1));
}
await browser.close();
