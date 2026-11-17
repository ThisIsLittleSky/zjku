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
const out = await page.evaluate(() => (window.__game).probe(-330, -255, -300, -40));
console.log(JSON.stringify(out));
await browser.close();

