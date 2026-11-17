import {chromium} from '@playwright/test';
const browser = await chromium.launch({headless: true, executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1280, height: 800}});
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => window.__game);
await page.waitForFunction(() => !document.getElementById('start').disabled);
await page.click('#start');
await page.waitForTimeout(300);
await page.click('[data-class="assault"]');
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const v = [...document.querySelectorAll('.vital')].map(e => e.textContent.trim() + '|' + Math.round(e.getBoundingClientRect().height));
  const st = window.__game.state();
  return {vitals: v, armor: st.armor, cls: st.cls, vehicle: st.vehicleVisible, pos: st.position};
});
console.log(JSON.stringify(info));
await browser.close();
