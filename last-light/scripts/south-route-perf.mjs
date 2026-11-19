import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const output = process.argv[2] || '.local/south-route';
const url = process.env.GAME_URL || 'http://localhost:5173/';
const quality = process.env.GAME_QUALITY || 'medium';
if (!['high','medium','low','performance'].includes(quality)) throw Error('Unknown GAME_QUALITY');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  await mkdir(output, {recursive: true});
  const page = await browser.newPage({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 1});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const target = new URL(url);
  target.searchParams.set('qa', '1');
  await page.goto(target.href, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__game?.ready().ready, null, {timeout: 180000});
  await page.click('#mode-explore');
  await page.click('#start');
  await page.evaluate(preset => {
    window.__game.hold();
    const quality = document.querySelector('#quality');
    quality.value = preset;
    quality.dispatchEvent(new Event('change'));
  }, quality);
  const segments = [
    {name: 'gate', from: [21,194], to: [21,151], heading: -.02, turn: 1.4},
    {name: 'admin', from: [21,151], to: [48,146], heading: -.7, turn: .6},
    {name: 'zhixing', from: [48,146], to: [-17,143], heading: 1.1, turn: .55},
    {name: 'axis', from: [-17,143], to: [-13,96], heading: 1.15, turn: .65},
  ];
  const metadata = await page.evaluate(() => {
    const canvas = document.querySelector('canvas[data-engine]');
    const gl = canvas.getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], weather: window.__game.state().weather};
  });
  const routes = [];
  for (const warmup of [true, false]) {
    for (const segment of segments) {
      const result = await page.evaluate(async ({segment, warmup}) => {
        const game = window.__game;
        const next = () => new Promise(requestAnimationFrame);
        const frames = warmup ? 48 : 180;
        const position = t => {
          const [x,z] = segment.from;
          game.teleport(x + (segment.to[0]-x)*t, z + (segment.to[1]-z)*t, 1);
          game.look(segment.heading + Math.sin(t * Math.PI * 2)*segment.turn, -.025);
        };
        position(0);
        await next();
        let previous = await next();
        const times = [], draws = [], triangles = [];
        for (let i = 1; i <= frames; i++) {
          position(i/frames);
          const stamp = await next();
          times.push(stamp-previous);
          previous = stamp;
          const state = game.state();
          draws.push(state.draws);
          triangles.push(state.triangles);
        }
        if (game.state().paused || !game.state().active) throw Error('Route did not run in active play');
        const quantile = (values, q) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*q)-1];
        return {name:segment.name, frames, fps:1000*frames/times.reduce((a,b)=>a+b),
          p50:quantile(times,.5), p95:quantile(times,.95), p99:quantile(times,.99),
          over33:times.filter(t=>t>1000/30+.5).length, draws:quantile(draws,.5),
          triangles:quantile(triangles,.5), intervalsMs:times};
      }, {segment, warmup});
      if (!warmup) {

        result.heaviest = await page.evaluate(async () => {
          const top = new Map(), restore = [];
          window.__game.scene.traverseVisible(o => {
            if (!o.isMesh) return;
            const saved = o.onBeforeRender;
            restore.push(() => o.onBeforeRender = saved);
            o.onBeforeRender = function(...args) {
              const g = this.geometry, count = (g.index?.count ?? g.attributes.position.count)/3 * (this.isInstancedMesh ? this.count : 1);
              const key = this.name || this.parent.name || this.geometry.type;
              top.set(key,(top.get(key)||0)+count);
              return saved.apply(this,args);
            };
          });
          await new Promise(requestAnimationFrame);
          restore.forEach(f=>f());
          return [...top].sort((a,b)=>b[1]-a[1]).slice(0,12);
        });
        routes.push(result);
        await page.screenshot({path:join(output, segment.name+'.png')});
      }
    }
  }
  const report = {browser:browser.version(), ...metadata, quality, errors, routes};
  await writeFile(join(output,'report.json'), JSON.stringify(report,null,2));
  console.log(JSON.stringify(routes.map(({intervalsMs,...summary})=>summary)));
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
