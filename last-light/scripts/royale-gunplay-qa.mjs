import assert from 'node:assert/strict';
import {access, mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium, expect} from '@playwright/test';
import {preview} from 'vite';

const output='artifacts/royale-gunplay';

// Observe actual decoded sample starts, including each slice of the reload recording.
function recordAudio(){
  const labels=new WeakMap();
  const decoded=new Set();
  const events=[];
  window.gunplayAudio={decoded,events};
  const read=Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer=async function(...args){
    const value=await read.apply(this,args);
    if(this.url.includes('/sfx/'))labels.set(value,new URL(this.url).pathname.split('/').pop());
    return value;
  };
  const decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=async function(data,...args){
    const buffer=await decode.call(this,data,...args);
    const name=labels.get(data);
    if(name){labels.set(buffer,name);decoded.add(name);}
    return buffer;
  };
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    const name=labels.get(this.buffer);
    if(name)events.push({name,offset:args[1]??0});
    return start.apply(this,args);
  };
}

async function executable(){
  if(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const edge=join(process.env['ProgramFiles(x86)']??'', 'Microsoft','Edge','Application','msedge.exe');
  if(process.platform==='win32'&&await access(edge).then(()=>true,()=>false))return edge;
  return chromium.executablePath();
}

const server=process.env.ROYALE_QA_URL?null:await preview({preview:{host:'127.0.0.1',port:0},logLevel:'error'});
const base=process.env.ROYALE_QA_URL??('http://127.0.0.1:'+server.httpServer.address().port);
const evidence={};
const faults=[];
let browser;
async function openPlayer(name){
  const context=await browser.newContext({viewport:{width:820,height:600}});
  await context.addInitScript(recordAudio);
  const page=await context.newPage();
  const player={page,name,view:null};
  page.on('pageerror',error=>faults.push(name+' '+error.message));
  page.on('response',async response=>{
    if(!response.url().endsWith('/api/royale/sync')||!response.ok())return;
    const view=await response.json().catch(()=>null);
    if(view&&(!player.view||player.view.now<=view.now))player.view=view;
  });
  await page.goto(base+'/royale.html');
  await page.locator('#nickname').fill(name);
  return player;
}
async function until(player,condition,message){
  await expect.poll(()=>player.view&&condition(player.view),{message,timeout:30000,intervals:[50,100]}).toBeTruthy();
  return player.view;
}
async function deploy(player,point){
  const canvas=player.page.locator('#field-map');
  const rect=await canvas.boundingBox();
  // The tactical map spans 540 metres, centred at (0, -58).
  await canvas.click({position:{x:(.5+point.x/540)*rect.width,y:(.5+(point.z+58)/540)*rect.height}});
  await until(player,v=>v.pick,'map confirmed landing');
}
const audio=(player,sample)=>player.page.evaluate(name=>window.gunplayAudio.events.filter(e=>e.name===name).map(e=>e.offset),sample);
const rifle='reload-rifle.wav';
try{
  await mkdir(output,{recursive:true});
  browser=await chromium.launch({executablePath:await executable(),headless:true,args:[
    '--enable-webgl','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  ]});
  const host=await openPlayer('QA射手');
  const guest=await openPlayer('QA观察者');
  await host.page.locator('#access button[value=create]').click();
  await expect(host.page.locator('#room')).toBeVisible({timeout:120000});
  await guest.page.locator('#code').fill((await host.page.locator('#room-code').textContent()).trim());
  await guest.page.locator('#access button[value=join]').click();
  await expect(guest.page.locator('#room')).toBeVisible({timeout:120000});
  await host.page.locator('#start-match').click();
  const prep=await until(host,v=>v.phase==='prepare','prepare phase');
  await until(guest,v=>v.phase==='prepare','guest prepare phase');
  const distance=p=>Math.hypot(p.x-48,p.z-78);
  const cache=prep.caches.filter(p=>p.grade==='A').sort((a,b)=>distance(a)-distance(b))[0];
  await deploy(host,cache);
  await deploy(guest,cache);
  await until(host,v=>v.phase==='battle','host deployed');
  await until(guest,v=>v.phase==='battle','observer deployed');
  for(const player of [guest,host]){
    await player.page.bringToFront();
    await player.page.locator('#enter-battle').click();
    await player.page.waitForFunction(()=>!!document.pointerLockElement);
    await player.page.waitForFunction(()=>['ak.wav','reload-rifle.wav'].every(name=>window.gunplayAudio.decoded.has(name)));
  }
  await host.page.keyboard.press('f');
  const gear=await until(host,v=>v.bag[v.hand]?.id==='ak','AK equipped from A crate');
  const slot=gear.hand,shooter=gear.self;
  const actor=v=>v.players.find(p=>p.id===shooter);
  assert.equal(gear.ammo,30);
  // Re-select the same slot and fire immediately. This used to swallow the first click.
  await host.page.keyboard.press(String(slot+1));
  await host.page.mouse.down();
  await host.page.waitForTimeout(900);
  await host.page.mouse.up();
  // Ordered action after release ensures that no later held-fire tick can change this snapshot.
  const barrier=host.view.ack;
  await host.page.keyboard.press(String(slot+1));
  const stopped=await until(host,v=>v.ack>barrier&&v.ammo<gear.ammo&&!v.players.find(p=>p.id===shooter).reload,'release confirmed');
  await until(guest,v=>actor(v).shots===actor(stopped).shots,'observer received whole burst');
  const rounds=gear.ammo-stopped.ammo;
  assert.ok(rounds>=2);
  assert.equal(actor(stopped).shots,rounds);
  for(const player of [host,guest]){
    await expect.poll(async()=>(await audio(player,'ak.wav')).length,{timeout:7000}).toBe(rounds);
  }
  evidence.burst={clipBefore:gear.ammo,clipAfter:stopped.ammo,rounds};
  await host.page.keyboard.press('r');
  await until(host,v=>actor(v).reload,'shooter started reload');
  await until(guest,v=>actor(v).reload,'observer saw reload');
  await expect.poll(async()=>(await audio(host,rifle)).length,{timeout:2000,intervals:[30]}).toBe(1);
  await host.page.keyboard.press('1');
  const cancelled=await until(host,v=>v.hand===0&&!actor(v).reload,'interrupted by knife');
  await until(guest,v=>actor(v).hand===0&&!actor(v).reload,'observer saw interruption');
  assert.equal(cancelled.bag[slot].clip,stopped.ammo);
  assert.equal(cancelled.bag[slot].reserve,stopped.reserve);
  await host.page.waitForTimeout(2200);
  const cancelledBeats=await Promise.all([audio(host,rifle),audio(guest,rifle)]);
  for(const beats of cancelledBeats)assert.ok(beats.every(offset=>offset===.14),'cancelled reload played a later beat');
  evidence.interrupted={clip:cancelled.bag[slot].clip,reserve:cancelled.bag[slot].reserve,beats:cancelledBeats};
  await host.page.keyboard.press(String(slot+1));
  await until(host,v=>v.hand===slot,'same AK selected');
  await host.page.keyboard.press('r');
  const done=await until(host,v=>v.ammo===30&&!actor(v).reload,'completed reload');
  assert.equal(done.reserve,gear.reserve-rounds);
  for(const [i,player] of [host,guest].entries()){
    const beats=await audio(player,rifle);
    assert.deepEqual(beats.slice(cancelledBeats[i].length),[.14,.98,1.19],'three beats of completed reload');
    assert.equal((await audio(player,'ak.wav')).length,rounds,'no duplicated rounds');
  }
  evidence.completed={clip:done.ammo,reserve:done.reserve,beats:[.14,.98,1.19]};
  assert.deepEqual(faults,[]);
  console.log(JSON.stringify(evidence));
}finally{
  await writeFile(join(output,'verified.json'),JSON.stringify({evidence,faults},null,2));
  await browser?.close();
  await server?.close();
}
