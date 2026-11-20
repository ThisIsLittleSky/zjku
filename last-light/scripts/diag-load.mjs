// 诊断：把浏览器控制台与网络失败都打出来，看页面为什么卡在 loading。
import {chromium} from '@playwright/test';

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({viewport: {width: 900, height: 600}});
page.on('console', m => console.log(`[${m.type()}] ${m.text()}`));
page.on('pageerror', e => console.log(`[pageerror] ${e.message}`));
page.on('requestfailed', r => console.log(`[failed] ${r.url()} ${r.failure()?.errorText}`));
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForTimeout(12000);
const state = await page.evaluate(() => ({
  loading: document.getElementById('loading')?.className,
  text: document.getElementById('loading-text')?.textContent,
  start: document.getElementById('start')?.outerHTML?.slice(0, 120),
}));
console.log(JSON.stringify(state));
await page.screenshot({path: 'artifacts/inventory/diag.png'});
await browser.close();
