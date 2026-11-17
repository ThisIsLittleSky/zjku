import {chromium} from 'playwright';
const browser = await chromium.launch({executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'});
const page = await browser.newPage({viewport: {width: 1280, height: 800}});
await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'networkidle'});
await page.waitForFunction(() => window.__game, null, {timeout: 60000});
const read = () => page.evaluate(() => {
  const g = window.__game;
  const s = g.state();
  const cam = g.menuCamera ? g.menuCamera() : null;
  return {yaw: +s.viewYaw.toFixed(4), cam};
});
const samples = [];
for (let i = 0; i < 4; i++) {
  samples.push(await read());
  await page.waitForTimeout(900);
}
console.log(JSON.stringify(samples, null, 1));
await browser.close();
