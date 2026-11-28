// Android-like touch acceptance checks for the inventory prototype.
// Run from any directory with: node android-ux/check.cjs
// Optional: ANDROID_UX_URL, CHROME_PATH, PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
//           ANDROID_UX_SHOTS_DIR (defaults to a temp directory).
const { chromium } = require('../last-light/node_modules/playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname);
const defaultHtml = path.join(root, 'assets', 'index.html');
const url = process.env.ANDROID_UX_URL || pathToFileURL(defaultHtml).href;
const shotsDir = process.env.ANDROID_UX_SHOTS_DIR || path.join(os.tmpdir(), 'android-ux-check');
const viewports = (process.env.ANDROID_UX_VIEWPORTS || '640x320,915x412').split(',').map(pair => {
  const [width, height] = pair.trim().split('x').map(Number);
  if (!(width > height && height > 0)) throw new Error(`Invalid landscape viewport: ${pair}`);
  return { width, height };
});
const failures = [];
const checks = [];

function check(condition, message) {
  checks.push(message);
  if (!condition) throw new Error(message);
}

function assertState(actual, expected, label) {
  for (const [key, value] of Object.entries(expected)) {
    check(actual[key] === String(value), `${label}: body.dataset.${key} expected ${value}, got ${actual[key]}`);
  }
}

async function assertTouchTargets(page, width, height, label) {
  const geometry = await page.locator('body').evaluate(body => {
    const selectors = ['[data-action]', '[data-slot]', '[data-quick-slot]', '[data-pick-slot]'];
    const nodes = [...new Set(selectors.flatMap(s => [...body.querySelectorAll(s)]))]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    return {
      viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight },
      targets: nodes.map(el => { const r = el.getBoundingClientRect(); return { selector: el.getAttribute('data-action') ? `[data-action="${el.getAttribute('data-action')}"]` : el.getAttribute('data-slot') !== null ? `[data-slot="${el.getAttribute('data-slot')}"]` : el.getAttribute('data-quick-slot') !== null ? `[data-quick-slot="${el.getAttribute('data-quick-slot')}"]` : `[data-pick-slot="${el.getAttribute('data-pick-slot')}"]`, width: r.width, height: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })
    };
  });
  check(geometry.viewport.scrollWidth <= width && geometry.viewport.scrollHeight <= height, `${label}: no viewport overflow (${JSON.stringify(geometry.viewport)})`);
  for (const target of geometry.targets) {
    check(target.width >= 48 && target.height >= 48, `${label}: ${target.selector} is at least 48x48px (got ${target.width.toFixed(1)}x${target.height.toFixed(1)})`);
    check(target.left >= 0 && target.top >= 0 && target.right <= width && target.bottom <= height, `${label}: ${target.selector} is within viewport`);
  }
}

async function main() {
  fs.mkdirSync(shotsDir, { recursive: true });
  const browserCandidates = [process.env.CHROME_PATH, process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH];
  const browserCache = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (fs.existsSync(browserCache)) {
    browserCandidates.push(...fs.readdirSync(browserCache)
      .filter(name => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)))
      .map(name => path.join(browserCache, name, 'chrome-win64', 'chrome.exe')));
  }
  const executablePath = browserCandidates.find(candidate => candidate && fs.existsSync(candidate));
  const browser = await chromium.launch({ headless: true, executablePath, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
   for (const { width, height } of viewports) {
    const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('body').waitFor();

    const state = () => page.locator('body').evaluate(el => ({ ...el.dataset }));
    const tap = async selector => {
      const locator = page.locator(selector);
      await locator.waitFor({ state: 'visible' });
      await locator.tap();
    };
    const slotText = i => page.locator(`[data-slot="${i}"]`).innerText();
    const quickText = i => page.locator(`[data-quick-slot="${i}"]`).innerText();
    const expectSlot = async (i, part, label) => check((await slotText(i)).includes(part), `${label}: slot ${i} should contain ${JSON.stringify(part)}, got ${JSON.stringify(await slotText(i))}`);

    check(await page.evaluate(() => matchMedia('(orientation: landscape)').matches), 'test viewport is landscape');
    assertState(await state(), { screen: 'hud', held: '0', hp: '40' }, 'initial state');
    for (let i = 0; i < 3; i++) await page.locator(`[data-quick-slot="${i}"]`).waitFor({ state: 'visible' });
    await assertTouchTargets(page, width, height, 'HUD');
    await page.screenshot({ path: path.join(shotsDir, `01-hud-${width}x${height}.png`) });

    // Quick equip bar must select the three advertised loadout slots.
    await tap('[data-quick-slot="1"]');
    assertState(await state(), { screen: 'hud', held: '1' }, 'quick pistol');
    await tap('[data-quick-slot="0"]');
    assertState(await state(), { held: '0' }, 'quick AK');
    await tap('[data-quick-slot="2"]');
    assertState(await state(), { held: '2' }, 'quick medkit');
    await tap('[data-action="quick"]');
    assertState(await state(), { screen: 'quick' }, 'open expanded quick picker');
    await assertTouchTargets(page, width, height, 'quick picker');
    await tap('[data-pick-slot="3"]');
    assertState(await state(), { screen: 'hud', held: '3' }, 'expanded quick picker chooses burger');

    // Bag clicks preview only. Equip returns to HUD; Back cancels the preview.
    await tap('[data-action="bag"]');
    assertState(await state(), { screen: 'bag', held: '3' }, 'open bag');
    for (let i = 0; i < 10; i++) await page.locator(`[data-slot="${i}"]`).waitFor({ state: 'visible' });
    await assertTouchTargets(page, width, height, 'bag');
    await expectSlot(0, 'AK', 'initial loadout');
    await expectSlot(1, '沙漠之鹰', 'initial loadout');
    await expectSlot(2, '急救包', 'initial loadout');
    await expectSlot(3, '汉堡', 'initial loadout');
    await expectSlot(4, '信号棒', 'initial loadout');
    await expectSlot(5, '打火机', 'initial loadout');
    await tap('[data-slot="1"]');
    assertState(await state(), { screen: 'bag', held: '3' }, 'preview pistol without changing held item');
    await tap('[data-action="back"]');
    assertState(await state(), { screen: 'hud', held: '3' }, 'back cancels preview and preserves held slot');
    await tap('[data-action="bag"]');
    await tap('[data-slot="1"]');
    await tap('[data-action="equip"]');
    assertState(await state(), { screen: 'hud', held: '1' }, 'equip preview');

    // Empty slot selection is valid and cannot mutate inventory.
    await tap('[data-action="bag"]');
    await tap('[data-slot="9"]');
    assertState(await state(), { screen: 'bag', held: '1' }, 'preview empty slot without changing held item');
    await tap('[data-action="equip"]');
    assertState(await state(), { screen: 'hud', held: '9' }, 'equip empty slot');

    // Selecting a stack repeatedly previews it without consuming until Use is pressed on HUD.
    await tap('[data-action="bag"]');
    await tap('[data-slot="2"]');
    await tap('[data-action="equip"]');
    assertState(await state(), { screen: 'hud', held: '2' }, 'equip medkit');
    await tap('[data-action="use"]');
    assertState(await state(), { hp: '90' }, 'use first medkit');
    check(!(await quickText(2)).includes('×2'), 'first medkit consumption reduces the stack');
    await page.waitForTimeout(550);
    await tap('[data-action="use"]');
    assertState(await state(), { hp: '100' }, 'use second medkit');
    check((await quickText(2)).includes('空格'), 'medkit stack should be empty');
    // Empty selected slots disable Use and cannot alter HP.
    check(await page.locator('[data-action="use"]').isDisabled(), 'use is disabled for an empty slot');
    assertState(await state(), { hp: '100', held: '2', screen: 'hud' }, 'use empty slot');

    // Drop cancel preserves the complete burger stack; confirmation removes it as one action.
    await tap('[data-action="bag"]');
    await tap('[data-slot="3"]');
    await tap('[data-action="drop"]');
    assertState(await state(), { screen: 'confirm' }, 'open drop confirmation');
    await assertTouchTargets(page, width, height, 'drop confirmation');
    await tap('[data-action="cancel"]');
    assertState(await state(), { screen: 'bag', held: '2' }, 'cancel drop preserves held slot');
    await expectSlot(3, '汉堡', 'cancel keeps burger');
    await tap('[data-action="drop"]');
    assertState(await state(), { screen: 'confirm' }, 'reopen drop confirmation');
    await assertTouchTargets(page, width, height, 'drop confirmation');
    await tap('[data-action="confirm-drop"]');
    assertState(await state(), { screen: 'bag' }, 'confirm drop stack');
    await expectSlot(3, '空', 'confirmed drop removes stack');

    // Both protected signal items remain in the bag and cannot be dropped.
    await tap('[data-slot="4"]');
    const protectedDrop = page.locator('[data-action="drop"]');
    check(await protectedDrop.isDisabled(), 'protected flare drop action is disabled');
    await expectSlot(4, '信号棒', 'protected flare remains');
    await tap('[data-slot="5"]');
    check(await protectedDrop.isDisabled(), 'protected lighter drop action is disabled');
    await expectSlot(5, '打火机', 'protected lighter remains');

    // Exercise the flare → lighter objective chain through touch controls.
    await tap('[data-slot="4"]');
    await tap('[data-action="equip"]');
    await tap('[data-action="use"]');
    await page.waitForTimeout(550);
    await tap('[data-action="bag"]');
    await expectSlot(4, '空', 'placing flare consumes flare');
    await tap('[data-slot="5"]');
    await tap('[data-action="equip"]');
    check(!(await page.locator('[data-action="use"]').isDisabled()), 'lighter is usable after flare placement');
    await tap('[data-action="use"]');
    check(await page.getByText('信号已点亮', { exact: true }).count() > 0, 'lighter completes the signal objective');

    await assertTouchTargets(page, width, height, 'signal complete HUD');
    await page.screenshot({ path: path.join(shotsDir, `02-flare-protected-${width}x${height}.png`) });
    check(errors.length === 0, `no uncaught page errors: ${errors.join(' | ')}`);
    console.log(`PASS ${width}x${height}: ${checks.length} checks`);
    await context.close();
   }
   console.log(`URL: ${url}`);
   console.log(`Screenshots: ${shotsDir}`);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(`FAIL after ${checks.length} checks: ${error.stack || error.message}`);
  process.exitCode = 1;
});
