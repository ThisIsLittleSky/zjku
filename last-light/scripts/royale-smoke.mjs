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
  await wait(prep.deadline-Date.now()+200);
  const battle=await post('sync',{},a.token);
  assert.equal(battle.phase,'battle');assert.equal(battle.zone.index,0);
  assert.ok(battle.players.find(p=>p.id===battle.self).y>24);
  const fallback=battle.players.find(p=>p.id!==battle.self);
  assert.ok(fallback.y<30&&fallback.hp>0);
  await post('leave',{},b.token);
  const end=await post('sync',{},a.token);assert.equal(end.phase,'finished');
  const lobby=await post('sync',command(3,{type:'lobby'}),a.token);assert.equal(lobby.phase,'lobby');
  await post('leave',{},a.token);
  console.log('Preview verified: private room, two clients, 30s deployment, zone, victory and rematch.');
}finally{await server.close();}
