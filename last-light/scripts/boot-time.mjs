// 启动耗时测量：?qa=1[&notiles=1]，打印 ready 时间与错误
import {chromium} from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/?qa=1';
const limit = Number(process.argv[3] ?? 240);

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

await page.goto(url, {waitUntil: 'domcontentloaded'});
const t0 = Date.now();
let ready = false;
while (Date.now() - t0 < limit * 1000) {
  await page.waitForTimeout(4000);
  const st = await page.evaluate(() => ({ready: window.__game?.ready, txt: document.getElementById('loading-text')?.textContent}));
  if (st.ready) { ready = true; console.log(`READY at ${((Date.now() - t0) / 1000).toFixed(0)}s`); break; }
  if (Date.now() - t0 > limit * 1000 - 5000) console.log('timeout, last:', JSON.stringify(st));
}
console.log(JSON.stringify({url, ready, errors: errors.slice(0, 5)}));
await browser.close();
