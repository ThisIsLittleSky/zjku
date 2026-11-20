// 东区试验田围挡碰撞探针：把玩家放到围挡一侧，按住 W 直冲 2 s，看有没有穿过围挡线。
// 用法：node scripts/fence-collider-probe.mjs [tag]    tag 默认 after
// 输出：artifacts/fence/ 下的截图 + 每段测试的 before/after 坐标（JSON）
import {chromium} from 'playwright';
import {mkdirSync,mkdtempSync,readdirSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const TAG = process.argv[2] ?? 'after';
const OUT = 'artifacts/fence';
mkdirSync(OUT, {recursive: true});
// 截图先写临时目录：artifacts/ 在 Vite 监听范围内，直接写会触发整页刷新打断探针。
const TMP = mkdtempSync(join(tmpdir(), 'fence-probe-'));

// 试验田 LANDMARKS（src/world.ts:26）{x:161,z:105,w:67,d:61}
// 围挡四线（src/grounds.ts fenceLine）：北 z=76.5、南 z=133.5、西 x=129.5、东 x=192.5
const NORTH = 76.5, SOUTH = 133.5, WEST = 129.5, EAST = 192.5;

const browser = await chromium.launch({
  executablePath: 'C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe',
});
const page = await browser.newPage({viewport: {width: 1280, height: 720}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
// 进场。Vite 可能在改完源码后做一次依赖预构建整页刷新，这里带重试。
const boot = async () => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.goto('http://127.0.0.1:5173/?qa=1', {waitUntil: 'domcontentloaded'});
    try {
      await page.waitForFunction(() => !!window.__game && document.getElementById('loading')?.classList.contains('hidden'), null, {timeout: 180000});
      await page.click('#mode-explore');
      await page.click('#start');
      await page.waitForTimeout(2500);
      if (await page.evaluate(() => !!window.__game && !!window.__game.hold)) break;
    } catch (e) {
      console.log(`boot attempt ${attempt} failed: ${String(e).slice(0, 120)}`);
    }
  }
  await page.evaluate(() => window.__game.hold());
};
await boot();

// 截图写进 artifacts/ 会让 Vite 的文件监听触发整页刷新，__game 会短暂消失，这里按需重进。
const ensure = async () => {
  const ok = await page.evaluate(() => !!window.__game && !!window.__game.hold).catch(() => false);
  if (!ok) {
    console.log('page lost window.__game, rebooting');
    await boot();
  }
};

// 朝 +z（南）为 yaw=π，朝 -z（北）为 yaw=0
const push = async (name, {x, z, yaw, ms = 2000}) => {
  await ensure();
  const before = await page.evaluate(([x, z, yaw]) => {
    window.__game.teleport(x, z, 1.2);
    window.__game.look(yaw, 0);
    return window.__game.playerPos();
  }, [x, z, yaw]);
  await page.waitForTimeout(400);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(ms);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => window.__game.playerPos());
  // 停下后低头 24°，画面里能直接看到围挡铁丝/柱子与脚前的位置关系。
  await page.evaluate(([yaw]) => window.__game.look(yaw, -.42), [yaw]);
  await page.waitForTimeout(250);
  await page.evaluate(() => window.__game.render());
  await page.waitForTimeout(200);
  await page.screenshot({path: join(TMP, `${name}.png`)});
  const res = {
    test: name, dir: yaw === 0 ? 'N(-z)' : 'S(+z)', ms,
    before: {x: before[0], z: before[2]},
    after: {x: after[0], z: after[2]},
    movedAlongZ: +(after[2] - before[2]).toFixed(2),
  };
  console.log(JSON.stringify(res));
  return res;
};

// 1) 北线：从围挡外侧（北）往南冲，应停在 z≈76.1
await push('north-from-north', {x: 161, z: NORTH - 4, yaw: Math.PI});
// 2) 北线：从围挡内侧（南）往北冲，应停在 z≈76.9
await push('north-from-south', {x: 161, z: NORTH + 4, yaw: 0});
// 3) 南线非门洞段（x=137）：从南往北冲，应停在 z≈133.9
await push('south-from-south', {x: 137, z: SOUTH + 4, yaw: 0});
// 4) 南线门洞（x=161，缺口 152.7..169.3）：应当能穿过去（这是设计上的入口）
await push('south-gate', {x: 161, z: SOUTH + 4, yaw: 0});
// 5) 西线 x=129.5：从西往东冲，用 yaw=-π/2（朝 -x 的反向 = +x）
const west = await push('west-from-west', {x: WEST - 4, z: 105, yaw: -Math.PI / 2});
// 6) 东线 x=192.5：从东往西冲
const east = await push('east-from-east', {x: EAST + 4, z: 105, yaw: Math.PI / 2});

const verdict = {
  northLine: ' 从两侧冲 2 s 后应分别停在 z<76.5 与 z>76.5',
  southLine: 'x=137 段应停在 z>133.5；门洞 x=161 允许穿过',
  westLine: 'x 应停在 <129.5',
  eastLine: 'x 应停在 >192.5',
  westMovedX: +(west.after.x - west.before.x).toFixed(2),
  eastMovedX: +(east.after.x - east.before.x).toFixed(2),
};

// 两张定位图：从围挡外侧看北线整段、从南侧看门洞。
for (const [name, x, z, yaw, pitch] of [
  ['ctx-north-fence', 161, 70.5, Math.PI, -.1],
  ['ctx-south-gate', 161, 138.5, 0, -.08],
]) {
  await ensure();
  await page.evaluate(([x, z, yaw, pitch]) => { window.__game.teleport(x, z, 1.2); window.__game.look(yaw, pitch); }, [x, z, yaw, pitch]);
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__game.render());
  await page.waitForTimeout(250);
  await page.screenshot({path: join(TMP, `${name}.png`)});
}
console.log(JSON.stringify({tag: TAG, verdict, errors}));
await browser.close();
// 全部跑完后才把临时截图搬进 artifacts/fence/（此时再触发整页刷新也无所谓）。
for (const f of readdirSync(TMP)) copyFileSync(join(TMP, f), join(OUT, `${TAG}-${f}`));
rmSync(TMP, {recursive: true, force: true});
console.log(JSON.stringify({screenshots: readdirSync(OUT).filter(f => f.startsWith(`${TAG}-`))}));
