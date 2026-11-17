import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => window.__game);
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(600);
const seen = [];
for (let i = 0; i < 7; i++) {
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(260);
  seen.push(await page.evaluate(() => ({ w: window.__game.state().weather, label: document.querySelector('#weather-label').textContent, clock: document.querySelector('#temperature').textContent })));
}
const select = await page.evaluate(() => document.querySelector('#weather').value);
const opts = await page.evaluate(() => [...document.querySelectorAll('#weather option')].map(o => o.value + ':' + o.textContent));
console.log(JSON.stringify({ errors, seen, select, opts }, null, 1));
await browser.close();
