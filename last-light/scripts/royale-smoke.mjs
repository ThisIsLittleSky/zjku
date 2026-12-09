import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {preview} from 'vite';

// Run after npm run build. Exercise the production page and its actual room middleware.
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false},logLevel:'error'});
try{
  const base='http://127.0.0.1:'+server.httpServer.address().port;
  const page=await fetch(base+'/royale.html');
  assert.match(await page.text(),/明湖生存赛/);
  async function post(path,data,token=''){
    const res=await fetch(base+'/api/royale/'+path,{method:'POST',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)});
    const value=await res.json();assert.equal(res.status,200,JSON.stringify(value));return value;
  }
  const a=await post('create',{name:'联机甲'});
  const b=await post('join',{name:'联机乙',code:a.view.code});
  const command=(seq,action)=>({actions:[{seq,action}]});
  const prep=await post('sync',command(1,{type:'start'}),a.token);
  assert.equal(prep.phase,'prepare');
  const selected=await post('sync',command(2,{type:'pick',x:76,z:22}),a.token);
  assert.ok(selected.pick.y>24);
  const proximity=c=>Math.hypot(c.x-48,c.z-78);
  const cache=prep.caches.filter(c=>c.grade==='A').sort((x,y)=>proximity(x)-proximity(y))[0];
  assert.ok(cache,'Expected an A crate in the room');
  const guestPick=await post('sync',command(1,{type:'pick',x:cache.x,z:cache.z}),b.token);
  await wait(guestPick.deadline-Date.now()+200);
  const battle=await post('sync',{},a.token);
  assert.equal(battle.phase,'battle');
  assert.equal(battle.zone,null);assert.ok(battle.zoneAt>battle.now);
  assert.ok(battle.players.find(p=>p.id===battle.self).y>24);
  const gear=await post('sync',command(2,{type:'loot',cacheId:cache.id}),b.token);
  assert.equal(gear.bag[gear.hand].id,'ak');
  const pull={...command(3,{type:'trigger',slot:gear.hand,pitch:1.2}),input:{pitch:1.2}};
  const first=await post('sync',pull,b.token);
  assert.equal(first.ammo,gear.ammo-1);
  const shot=first.shots.at(-1);
  assert.equal(shot.actionSeq,3);assert.equal(shot.weapon,'ak');
  // Retry after the weapon is ready again, as if the first HTTP response had been lost.
  await wait(300);
  const retry=await post('sync',pull,b.token);
  assert.deepEqual(retry.shots,first.shots);assert.equal(retry.ammo,first.ammo);
  const observer=await post('sync',{},a.token);
  assert.equal(observer.shots.at(-1).id,shot.id);
  assert.deepEqual((await post('sync',{afterShot:shot.id},a.token)).shots,[]);
  const reload=await post('sync',command(4,{type:'reload',slot:gear.hand}),b.token);
  const loading=reload.players.find(p=>p.id===reload.self).reload;
  assert.equal(loading.end-loading.start,2100);assert.equal(reload.ammo,first.ammo);
  await wait(loading.end-Date.now()+120);
  const filled=await post('sync',{},b.token);
  assert.equal(filled.ammo,gear.ammo);assert.equal(filled.reserve,gear.reserve-1);
  await post('leave',{},b.token);
  const end=await post('sync',{},a.token);assert.equal(end.phase,'finished');
  const lobby=await post('sync',command(3,{type:'lobby'}),a.token);assert.equal(lobby.phase,'lobby');
  await post('leave',{},a.token);
  console.log('Preview verified deployment, AK shot retry, observer replay cursor, timed reload, victory and rematch.');
}finally{await server.close();}
