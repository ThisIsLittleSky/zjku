import {chromium} from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/?qa=1';
const limit = Number(process.argv[3] ?? 60);

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage();
await page.addInitScript(() => {
  window.__raf = 0;
  const tick = () => { window.__raf++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
page.on('console', m => console.log('console.' + m.type() + ': ' + m.text().slice(0, 200)));
page.on('pageerror', e => console.log('pageerror: ' + String(e).slice(0, 400)));
page.on('requestfailed', r => console.log('reqfail: ' + r.url().slice(0, 120) + ' ' + (r.failure()?.errorText ?? '')));

await page.goto(url, {waitUntil: 'domcontentloaded'});
const t0 = Date.now();
for (;;) {
  await page.waitForTimeout(3000);
  const st = await page.evaluate(() => ({
    raf: window.__raf,
    game: typeof window.__game,
    ready: window.__game?.ready,
    txt: document.getElementById('loading-text')?.textContent?.slice(0, 40),
    start: document.getElementById('start')?.hasAttribute('disabled'),
  }));
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s ` + JSON.stringify(st));
  if (st.ready || Date.now() - t0 > limit * 1000) break;
}
await browser.close();
