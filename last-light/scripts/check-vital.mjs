import {chromium} from '@playwright/test';
const browser = await chromium.launch({headless: true, executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1280, height: 800}});
await page.goto('http://127.0.0.1:5173/?qa=1');
await page.waitForFunction(() => window.__game);
await page.waitForFunction(() => !document.getElementById('start').disabled);
await page.click('#start');
await page.waitForTimeout(200);
await page.click('[data-class="assault"]');
await page.waitForTimeout(800);
const info = await page.evaluate(() => {
  const row = document.querySelectorAll('.vital')[1];
  const cs = getComputedStyle(row);
  const inner = row.firstElementChild;
  const ics = inner ? getComputedStyle(inner) : null;
  return {html: row.outerHTML.slice(0, 300), display: cs.display, height: cs.height, overflow: cs.overflow, innerDisplay: ics?.display, innerHeight: ics?.height, parent: row.parentElement?.className, parentHeight: row.parentElement?.getBoundingClientRect().height};
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
