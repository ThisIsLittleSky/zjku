import {chromium} from 'playwright';
const browser = await chromium.launch({executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'});
const page = await browser.newPage({viewport: {width: 900, height: 600}});
await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'networkidle'});
await page.waitForFunction(() => window.__game, null, {timeout: 60000});
const rows = await page.evaluate(() => window.__game.probe(-131, -108, -92, -55));
for (const r of rows) console.log(JSON.stringify(r));
await browser.close();
