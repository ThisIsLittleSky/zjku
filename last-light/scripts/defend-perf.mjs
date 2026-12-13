import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const output = process.argv[2] || '.local/defend';
const seconds = Number(process.env.DEFEND_SECONDS || 10);
if(!Number.isFinite(seconds)||seconds<=0)throw Error('DEFEND_SECONDS must be positive');
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,
  args:['--enable-webgl','--ignore-gpu-blocklist']});
try {
  await mkdir(output,{recursive:true});
  const page = await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Keep the recorded heading independent of desktop pointer movement under pointer lock.
    document.addEventListener('mousemove',event=>event.stopImmediatePropagation(),true);
    let seed = 7919;
    Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  });
  const url = new URL(process.env.GAME_URL || 'http://localhost:5173/');
  url.searchParams.set('qa','1');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__game?.ready().ready,null,{timeout:180000});
  await page.click('#mode-campaign');
  await page.click('#start');
  await page.waitForFunction(()=>window.__game.campaignTrace().includes('enter:0'),null,{timeout:90000});
  await page.evaluate(()=>{
    const game=window.__game, quality=document.querySelector('#quality');
    quality.value='performance';quality.dispatchEvent(new Event('change'));
    game.hold();game.campaignTo(13);game.campaignStep(1);game.teleport(-169,-206);game.look(Math.PI,.02);
    // Let the simulation run at full load without the unattended player dying.
    game.damage(-100000);
  });
  await page.waitForFunction(()=>window.__game.campaignInfo().remaining>0);
  const profile = process.env.CPU_PROFILE ? await page.context().newCDPSession(page) : null;
  if(profile){await profile.send('Profiler.enable');await profile.send('Profiler.start');}
  const report=await page.evaluate(async(seconds)=>{
    const game=window.__game, next=()=>new Promise(requestAnimationFrame);
    const startState=game.state(), samples=[], intervals=[];
    let previous=await next(), start=previous, nextSample=start, step;
    do {
      const now=await next();intervals.push(now-previous);previous=now;
      if(now>=nextSample){
        const state=game.state(), chapter=game.campaignInfo();
        if(state.paused||state.finished||chapter.chapter!==13)throw Error('Guard sample interrupted');
        samples.push({seconds:(now-start)/1000,units:state.visibleUnits,draws:state.draws,
          triangles:state.triangles,position:state.position,yaw:state.viewYaw,health:state.health,progress:chapter.progress});
        nextSample+=1000;step=chapter.id;
      }
      if(now-start>(seconds*2+60)*1000)throw Error('Guard simulation timed out');
    }while(step==='defend' && (previous-start<seconds*1000));
    const sorted=[...intervals].sort((a,b)=>a-b);
    const q=f=>sorted[Math.ceil(f*sorted.length)-1];
    const gl=document.querySelector('#world').getContext('webgl2');
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {quality:'performance',buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null, highHealthFixture:true,step,
      elapsed:(previous-start)/1000,simulationSeconds:game.state().elapsed-startState.elapsed,
      frames:intervals.length,fps:1000*intervals.length/(previous-start),p50:q(.5),p95:q(.95),
      p99:q(.99),max:q(1),over33:intervals.filter(t=>t>1000/30+.5).length,samples,intervals};
  },seconds);
  if(profile){const data=await profile.send('Profiler.stop');await writeFile(join(output,'cpu.json'),JSON.stringify(data.profile));}
  await writeFile(join(output,'report.json'),JSON.stringify({...report, browser:browser.version(),errors},null,2));
  const {samples,intervals,...summary}=report;console.log(JSON.stringify(summary));
  if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
