import {chromium} from '@playwright/test';

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({viewport: {width: 900, height: 600}});
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('hidden'), {timeout: 150000});
await page.click('#mode-explore');
await page.click('#start');
await page.waitForTimeout(1200);
const out = await page.evaluate(() => (window.__game).probe(88, 121, -60, -17));
import('node:fs').then(fs => fs.writeFileSync('artifacts/court-probe.json', JSON.stringify(out, null, 1)));
console.log('rows', out.length);
await browser.close();
