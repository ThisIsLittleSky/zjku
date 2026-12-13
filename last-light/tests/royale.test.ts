import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import R from '@dimforge/rapier3d-compat';
import {campusSnapshot,createService} from '../server/service.ts';
import {Room} from '../server/room.ts';
import {CHARACTER_IDS} from '../src/collection.ts';
import {ARMS,DURATIONS,FINALE_HOLD_MS,FINALE_MOVE_MS,FULL_THEATER,MIN_PREP_MS,RADII,SEMI_TRIGGER_BUFFER_MS,SITES,ZONE_GRACE_MS,distance,zoneGap} from '../src/royale/rules.ts';
const skins=CHARACTER_IDS.filter(id=>id!=='soldier');

const snapshot=await campusSnapshot();
function lobby(){
  const room=new Room('ABCDEF',snapshot,0);
  const a=room.join('甲',0),b=room.join('乙',0);
  return {room,a,b};
}
test('stadium station is exclusive, keeps the bag intact and releases on disconnect',()=>{
 const {room,a,b}=lobby(),c=room.join('丙',0);
 try{
  room.act(a,{type:'start'},0);
  for(const [id,x,z] of [[a,-169,-204],[b,-169,-220],[c,-171,-206]])room.act(id,{type:'pick',x,z},0);
  room.tick(30000);
  const p=room.players.get(a)!,enemy=room.players.get(b)!;
  assert.ok(room.view(a,30000).station.nearby);
  assert.ok(room.view(a,30000).caches.every(c=>Math.hypot(c.x+169,c.z+206)>3.6));
  room.act(b,{type:'mount'},30001);assert.equal(room.view(b,30001).station.owner,null);
  const before=JSON.stringify(p.bag);
  room.act(a,{type:'mount'},30002);room.act(c,{type:'mount'},30003);
  assert.equal(room.view(c,30003).station.owner,a);
  room.act(c,{type:'stationShot'},30005);assert.equal(room.view(c,30005).station.belt,200);
  p.input.pitch=-.075;p.input.fire=true;p.input.forward=1;p.seen=30100;
  room.tick(30100);
  const v=room.view(b,30100);
  assert.equal(v.station.belt,199);assert.equal(v.shots.at(-1)?.weapon,'minigun');
  assert.equal(enemy.state.hp,100-ARMS.minigun.damage);
  assert.equal(p.state.z,-206);assert.equal(JSON.stringify(p.bag),before);
  p.input.forward=0;
  room.act(a,{type:'dismount'},30110);assert.equal(room.view(b,30110).station.owner,null);
  assert.ok(Math.abs(p.state.z+204)<.1);
  room.tick(30111);
  room.act(c,{type:'mount'},30111);assert.equal(room.view(a,30111).station.owner,c);
  room.players.get(c)!.seen=30112;room.tick(30112);
  room.act(c,{type:'dismount'},30115);
  room.tick(30120);
  room.act(a,{type:'mount'},30120);assert.equal(room.view(a,30120).station.owner,a);
  room.tick(30130);assert.equal(room.view(a,30130).station.belt,199);
  room.tick(33200);assert.equal(room.view(b,33200).station.owner,null);
  p.seen=33201;room.act(a,{type:'mount'},33201);assert.equal(room.view(a,33201).station.owner,a);
  room.leave(a);assert.equal(room.view(b,33202).station.owner,null);
 }finally{room.dispose();}
});

test('host gate, protected preparation, chosen roof, random fallback and five nested warnings',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(b,{type:'start'},0);assert.equal(room.phase,'lobby');
    room.act(b,{type:'team',team:0},0);room.act(a,{type:'start'},0);assert.equal(room.phase,'lobby');
    room.act(b,{type:'team',team:1},0);room.act(a,{type:'start'},0);
    assert.equal(room.phase,'prepare');assert.throws(()=>room.join('迟到',1));
    assert.equal(room.theater.r,FULL_THEATER.r);assert.equal(room.theater.sites.length,SITES.length);
    for(const site of room.theater.sites)assert.ok(room.caches.some(c=>c.grade===site.grade&&distance(c,site)<17),site.name);
    const p=room.players.get(a)!,q=room.players.get(b)!;
    assert.ok(skins.includes(p.state.character));assert.ok(skins.includes(q.state.character));
    assert.equal(room.view(a,0).players.find(m=>m.id===a)?.character,p.state.character);
    assert.equal(p.state.y,200);room.act(a,{type:'trigger'},1);room.act(a,{type:'build',kind:'hut'},1);
    assert.equal(room.view(a,1).ammo,0);assert.equal(room.buildings.length,0);
    room.act(a,{type:'pick',x:76,z:22},29_990);assert.ok(p.pick&&p.pick.y>24);
    room.act(a,{type:'pick',x:Infinity,z:22},29_999);assert.ok(p.pick!.y>24);
    assert.equal(room.view(b,0).pick,null);room.tick(29_999);assert.equal(room.phase,'prepare');
    room.tick(30_000);assert.equal(room.phase,'battle');assert.ok(distance(p.pick!,p.state)<.15);assert.ok(q.state.y<30);
    assert.equal(room.zone,null);assert.equal(room.zoneAt,30_000+ZONE_GRACE_MS);
    assert.equal(room.view(a,30_000).zoneAt,30_000+ZONE_GRACE_MS);
    p.seen=q.seen=30_000+ZONE_GRACE_MS;
    room.tick(30_000+ZONE_GRACE_MS-1);assert.equal(room.zone,null);
    let now=30_000+ZONE_GRACE_MS;room.tick(now);
    assert.ok(room.zone);assert.equal(room.zone!.from.r,RADII[0]);
    for(const [i,seconds] of DURATIONS.entries()){
      const z=room.zone!;assert.equal(z.index,i);assert.equal(z.end-now,seconds*1000);
      assert.ok(Math.hypot(z.target.x-z.from.x,z.target.z-z.from.z)+z.target.r<=z.from.r+1e-6);
      assert.deepEqual(z.current,z.from);const mid=(z.warnEnd+z.end)/2;
      p.seen=q.seen=mid;room.tick(mid);assert.ok(z.current.r<z.from.r&&z.current.r>z.target.r);
      now=z.end;p.seen=q.seen=now;room.tick(now);
    }
    assert.deepEqual(room.zone!.current,room.zone!.target);
    room.leave(a);assert.equal(room.phase,'finished');assert.equal(room.winner,q.state.team);
    assert.equal(room.host,b);room.act(b,{type:'lobby'},now);assert.equal(room.phase,'lobby');
  }finally{room.dispose();}
});
test('real campus interactions arbitrate shared crates, building cover, firing, teams and elimination',()=>{
  const {room,a,b}=lobby(),ally=room.join('丙',0);
  try{
    room.act(ally,{type:'team',team:0},0);room.act(a,{type:'start'},0);
    for(const [i,id] of [a,b,ally].entries())room.act(id,{type:'pick',x:-17,z:40-i*8},0);
    room.tick(30_000);
    const p=room.players.get(a)!,enemy=room.players.get(b)!,friend=room.players.get(ally)!;
    for(const q of [p,enemy,friend])q.state.hp=100;
    room.caches=[{...p.state,id:1,grade:'A'}];
    assert.equal(room.view(a,30_005).lootable?.grade,'A');
    room.act(a,{type:'loot',cacheId:1},30_010);
    assert.equal(p.state.weapon,'ak');assert.equal(p.wood,4);assert.equal(room.caches.length,0);
    assert.match(p.notice,/AK-47/);assert.equal(room.view(a,30_010).lootable,null);
    assert.equal(p.bag.filter(s=>s?.kind==='weapon'&&s.id==='ak').length,1);
    assert.equal(room.view(a,30_010).ammo,30);assert.equal(room.view(a,30_010).reserve,15);
    room.act(a,{type:'loot',cacheId:1},30_010);assert.match(p.notice,/已被领取/);
    p.input.yaw=0;room.act(a,{type:'trigger'},30_020);assert.equal(enemy.state.hp,73);
    const hitView=room.view(a,30_020);assert.ok(hitView.hits.some(h=>h.kind==='hit'));
    room.act(a,{type:'trigger'},30_030);assert.equal(enemy.state.hp,73);
    const original=p.wood;
    room.act(a,{type:'build',kind:'hut'},30_100);
    assert.equal(room.buildings.length,0);assert.equal(p.wood,original);
    p.input.yaw=Math.PI/2;room.act(a,{type:'build',kind:'hut',rot:90},30_150);
    assert.equal(room.buildings.length,1,p.notice);assert.equal(p.wood,original-2);
    assert.equal(room.buildings[0].rot,90);assert.ok(room.buildings[0].born<=30_150);
    const house=room.buildings[0];
    // rot 90°: 后墙朝 -x，门洞朝 +x
    assert.equal(room.arena!.canReach(a,house,{...house,x:house.x-4}),false);
    assert.equal(room.arena!.canReach(a,house,{...house,x:house.x+4}),true);
    const saved={x:p.state.x,y:p.state.y,z:p.state.z};
    Object.assign(p.state,house);
    room.caches=[{...house,x:house.x-4,id:9,grade:'B'}];
    assert.equal(room.view(a,30_160).lootable,null);
    Object.assign(p.state,saved);
    assert.ok(zoneGap({x:0,z:0},{x:0,z:0,r:10})<0);
    assert.equal(Math.round(zoneGap({x:20,z:0},{x:0,z:0,r:10})),10);
    room.caches=[{...enemy.state,id:2,grade:'C'},{...friend.state,id:3,grade:'C'}];
    room.act(b,{type:'loot'},30_180);room.act(ally,{type:'loot'},30_180);
    enemy.input.yaw=0;friend.state.team=enemy.state.team;
    room.act(b,{type:'trigger'},30_200);assert.equal(friend.state.hp,100);
    friend.state.team=p.state.team;
    room.arena!.remove(a);p.state.hp=0;assert.equal(room.phase,'battle');
    friend.input.yaw=Math.PI;enemy.state.hp=12;room.act(ally,{type:'trigger'},31_000);
    assert.equal(room.phase,'finished');assert.equal(room.winner,friend.state.team);
    const report=room.view(ally,31_000);
    assert.ok(report.hits.some(h=>h.kind==='elim'&&h.target===enemy.state.name));
    assert.equal(report.damageDealt,12,'overkill is excluded');
    assert.equal(report.survivalMs,room.view(ally,39_000).survivalMs);
    assert.ok(report.survivalMs!>0);
  }finally{room.dispose();}
});
test('everyone can select one roof, move after deployment, heal and die to the same zone tick',()=>{
  const {room,a,b}=lobby();
  try{
    for(let i=2;i<16;i++)room.join('队员'+i,0);
    assert.throws(()=>room.join('候补',0));
    room.act(a,{type:'start'},0);
    assert.equal(room.theater.sites.length,SITES.length);assert.equal(room.theater.r,RADII[0]);
    for(const id of room.players.keys())room.act(id,{type:'pick',x:76,z:22},29_999);
    room.tick(30_000);assert.equal(room.zone,null);
    const zoneOn=30_000+ZONE_GRACE_MS;
    for(const player of room.players.values())player.seen=zoneOn;
    room.tick(zoneOn);assert.ok(room.zone);
    const team=[...room.players.values()];
    for(const [i,p] of team.entries()){
      assert.ok(p.state.y>24);
      for(const q of team.slice(i+1))assert.ok(distance(p.state,q.state)>1.3);
    }
    const p=room.players.get(a)!,q=room.players.get(b)!;
    const x=q.state.x;q.input.side=1;q.seen=zoneOn;
    room.tick(zoneOn+50);assert.ok(q.state.x>x);
    p.state.hp=30;p.bag[1]={kind:'item',id:'medkit',count:2};p.hand=1;
    room.act(a,{type:'trigger'},zoneOn+50);
    assert.equal(p.state.hp,70);assert.equal(room.view(a,zoneOn+50).meds,1);assert.match(p.notice,/医疗包/);
    room.act(a,{type:'trigger'},zoneOn+51);assert.match(p.notice,/冷却/);
    p.state.hp=100;p.nextHeal=0;room.act(a,{type:'trigger'},zoneOn+3_100);assert.match(p.notice,/生命已满/);
    p.bag[1]={kind:'item',id:'strength-pill',count:1};p.hand=1;p.nextHeal=0;
    room.act(a,{type:'trigger'},zoneOn+3_100);
    assert.equal(p.state.maxStamina,500);assert.equal(p.state.stamina,500);assert.match(p.notice,/大力丸/);
    Object.assign(p.state,{x:-84.411,y:1.38,z:-103.486});
    assert.equal(room.view(a,zoneOn+3_100).motto,true);
    room.act(a,{type:'motto'},zoneOn+3_110);assert.equal(p.relicTaken,true);assert.match(p.notice,/校徽/);
    assert.ok(p.bag.some(s=>s?.kind==='weapon'&&s.id==='katana'));
    assert.equal(p.state.weapon,'katana');
    assert.equal(room.view(a,zoneOn+3_110).meds,3);
    assert.match(p.notice,/龙纹武士刀/);
    assert.doesNotMatch(p.notice,/大力丸|汉堡|炸鸡|建材/);
    room.act(a,{type:'motto'},zoneOn+3_120);assert.match(p.notice,/已经空了/);
    p.wood=0;assert.match(room.view(a,zoneOn+3_120).buildable.hall??'',/建材不足/);
    const outside={x:-200,z:-200,r:10};room.zone!.from=room.zone!.target=outside;room.zone!.current=outside;
    p.state.hp=70;room.tick(zoneOn+3_150);assert.ok(p.state.hp<70);
    for(const player of team)player.state.hp=.01;
    room.tick(zoneOn+3_200);assert.equal(room.phase,'finished');assert.equal(room.winner,null);
  }finally{room.dispose();}
});
test('bag keeps duplicate guns with separate magazines and only reports real loot changes',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(b,{type:'team',team:1},0);room.act(a,{type:'start'},0);
    room.act(a,{type:'pick',x:-17,z:140},0);room.tick(30_000);
    const p=room.players.get(a)!;
    room.caches=[{...p.state,id:1,grade:'A'},{...p.state,x:p.state.x+1,id:2,grade:'A'},{...p.state,x:p.state.x+2,id:3,grade:'C'}];
    room.act(a,{type:'loot',cacheId:1},30_010);
    for(let i=0;i<p.bag.length;i++)if(p.bag[i]?.kind==='item')p.bag[i]=null;
    room.act(a,{type:'loot',cacheId:2},30_020);
    const aks=p.bag.filter(s=>s?.kind==='weapon'&&s.id==='ak');
    assert.equal(aks.length,2);
    assert.equal(aks[0]!.kind==='weapon'&&aks[0].clip,30);
    assert.equal(aks[1]!.kind==='weapon'&&aks[1].clip,30);
    if(aks[0]!.kind==='weapon')aks[0].clip=11;
    room.act(a,{type:'equip',slot:p.bag.findIndex(s=>s===aks[1])},30_030);
    assert.equal(room.view(a,30_030).ammo,30);
    room.act(a,{type:'equip',slot:p.bag.findIndex(s=>s===aks[0])},30_040);
    assert.equal(room.view(a,30_040).ammo,11);
    room.act(a,{type:'loot',cacheId:3},30_050);
    assert.match(p.notice,/沙鹰|弹药|医疗|建材/);
    assert.ok(!/未领取/.test(p.notice)||/沙鹰/.test(p.notice)||p.bag.some(s=>s?.kind==='weapon'&&s.id==='deagle'));
  }finally{room.dispose();}
});
test('reload is timed and cancellable, empty guns stay held, and semi-auto is edge driven',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(b,{type:'team',team:1},0);room.act(a,{type:'start'},0);room.act(a,{type:'pick',x:55,z:104},0);room.act(b,{type:'pick',x:22,z:165},0);room.tick(room.deadline);
    const p=room.players.get(a)!;
    p.bag[1]={kind:'weapon',id:'deagle',clip:7,reserve:12};p.hand=1;room.act(a,{type:'trigger'},room.deadline+10,41);
    assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,6);
    assert.equal(room.view(a,room.deadline+10).shots.at(-1)?.actionSeq,41);
    p.input.fire=true;room.tick(room.deadline+1_500);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,6);
    room.act(a,{type:'reload'},room.deadline+1_510);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,6);assert.ok(p.reload);
    room.tick(room.deadline+3_009);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,6);
    room.tick(room.deadline+3_010);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,7);assert.equal(p.reload,null);
    p.bag[1]={kind:'weapon',id:'deagle',clip:0,reserve:12};p.hand=1;room.act(a,{type:'trigger'},room.deadline+3_700);
    assert.equal(p.state.weapon,'deagle');assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,0);assert.ok(p.reload);
    p.bag[2]={kind:'weapon',id:'ak',clip:2,reserve:4};room.act(a,{type:'equip',slot:2},room.deadline+3_701);
    assert.equal(p.reload,null);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,0);
    assert.equal(room.view(a,room.deadline+3_701).players.find(x=>x.id===a)?.weapon,'ak');
    p.bag[2]={kind:'weapon',id:'ak',clip:2,reserve:10};p.hand=2;p.input.fire=true;
    p.seen=room.deadline+4_000;room.tick(room.deadline+4_000);const n=p.state.shots;p.seen=room.deadline+4_250;room.tick(room.deadline+4_250);assert.equal(p.state.shots,n+1);
    assert.ok(room.view(b,room.deadline+4_250).shots.some(s=>s.shooter===a&&s.weapon==='ak'));
    p.bag[3]={kind:'weapon',id:'awp',clip:5,reserve:5};room.act(a,{type:'equip',slot:3},room.deadline+4_300);
    p.input.fire=true;p.seen=room.deadline+4_600;room.act(a,{type:'trigger'},room.deadline+4_600,42);
    const lastShot=room.view(b,room.deadline+4_600).shots.at(-1)!;
    assert.equal(lastShot.weapon,'awp');assert.equal(lastShot.actionSeq,42);
    assert.deepEqual(room.view(b,room.deadline+4_600,lastShot.id).shots,[]);
    const awpShots=p.state.shots;p.seen=room.deadline+5_800;room.tick(room.deadline+5_800);assert.equal(p.state.shots,awpShots);
    const wall=room.arena!.world.createCollider(R.ColliderDesc.cuboid(.3,.5,.3).setTranslation(0,1.35,-.4));
    room.arena!.world.step();
    const actor=room.arena!.actors.get(a)!;actor.body.setTranslation({x:0,y:.85,z:0},true);Object.assign(p.state,{x:0,y:0,z:0,yaw:0});
    p.input.yaw=0;p.input.pitch=0;assert.equal(room.arena!.muzzleBlocked(a,p.state,0,0),true);
    assert.equal(room.arena!.muzzleBlocked(a,p.state,Math.PI/2,0),false);
    room.arena!.world.removeCollider(wall,true);
    actor.body.setTranslation({x:0,y:26.85,z:0},true);actor.grounded=true;Object.assign(p.state,{x:0,y:26,z:0});
    assert.equal(room.arena!.grounded(a),true);
  }finally{room.dispose();}
});
for(const weapon of ['deagle','awp'] as const)test(weapon+' preserves the first buffered aim and never fires before cooldown',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(a,{type:'start'},0);
    room.act(a,{type:'pick',x:55,z:104},0);
    room.tick(room.deadline);
    const p=room.players.get(a)!,t=room.deadline+20;
    const gun={kind:'weapon' as const,id:weapon,clip:4,reserve:2};
    p.bag[1]=gun;
    room.act(a,{type:'equip',slot:1},t);
    room.act(a,{type:'trigger',pitch:1},t,1);
    const ready=t+ARMS[weapon].delay,windowStart=ready-SEMI_TRIGGER_BUFFER_MS;
    room.act(a,{type:'trigger'},windowStart-1,2);
    assert.equal(room.view(a,windowStart-1).bufferedTriggerSeq,undefined);
    room.act(a,{type:'trigger',yaw:Math.PI/2,pitch:.9},windowStart,3);
    assert.equal(room.view(a,windowStart).bufferedTriggerSeq,3);
    assert.equal(room.view(b,windowStart).bufferedTriggerSeq,undefined);
    room.tick(ready-1);
    assert.equal(gun.clip,3);
    room.act(a,{type:'trigger',yaw:0,pitch:.4},ready,4);
    room.tick(ready);
    const after=room.view(a,ready),shot=after.shots.at(-1)!;
    assert.equal(gun.clip,2);
    assert.equal(after.bufferedTriggerSeq,undefined);
    assert.equal(shot.actionSeq,3);
    assert.equal(shot.at,ready);
    assert.ok(shot.impact&&shot.impact.x<shot.origin.x&&Math.abs(shot.impact.z-shot.origin.z)<.001);
    room.tick(ready+ARMS[weapon].delay);
    assert.equal(gun.clip,2);
  }finally{room.dispose();}
});
test('buffered semi-auto clicks expire or cancel on switch and successful reload',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(b,{type:'team',team:1},0);room.act(a,{type:'start'},0);room.act(a,{type:'pick',x:55,z:104},0);room.act(b,{type:'pick',x:22,z:165},0);room.tick(room.deadline);
    const p=room.players.get(a)!;const t=room.deadline+20;
    p.bag[1]={kind:'weapon',id:'deagle',clip:7,reserve:12};room.act(a,{type:'equip',slot:1},t);
    room.act(a,{type:'trigger'},t,101);
    room.act(a,{type:'trigger'},t+320,102);
    room.act(a,{type:'trigger'},t+330,103);
    room.act(a,{type:'trigger'},t+399,104);
    assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,6);
    room.tick(t+399);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,6);
    room.tick(t+400);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,5);
    assert.equal(room.view(b,t+400).shots.at(-1)?.actionSeq,102);
    room.act(a,{type:'trigger'},t+720,105);
    room.tick(t+1_121);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,5);
    room.act(a,{type:'trigger'},t+1_200,106);
    room.act(a,{type:'trigger'},t+1_520,107);
    room.act(a,{type:'equip',slot:0},t+1_530);
    room.act(a,{type:'equip',slot:1},t+1_540);
    room.tick(t+1_600);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,4);
    room.act(a,{type:'trigger'},t+1_600,108);
    room.act(a,{type:'trigger'},t+1_920,109);
    const deagle=p.bag[1]!;if(deagle?.kind==='weapon')deagle.reserve=0;
    room.act(a,{type:'reload'},t+1_930);assert.ok(p.semiTrigger);
    if(deagle?.kind==='weapon')deagle.reserve=12;
    room.act(a,{type:'reload'},t+1_940);assert.equal(p.semiTrigger,null);
    room.tick(t+2_000);assert.equal(p.bag[1]?.kind==='weapon'&&p.bag[1].clip,3);
  }finally{room.dispose();}
});
test('last bullet, dry fire and two identical rifles keep the firing slot and its reload distinct',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(a,{type:'start'},0);
    room.tick(room.deadline);
    const player=room.players.get(a)!;
    const first={kind:'weapon' as const,id:'ak' as const,clip:1,reserve:0};
    const second={...first,clip:11,reserve:8};
    player.bag[1]=first;player.bag[2]=second;
    let t=room.deadline+100;
    room.act(a,{type:'equip',slot:1},t);
    room.act(a,{type:'trigger',slot:1,pitch:1.4},t,4);
    const last=room.view(b,t).shots.at(-1)!;
    assert.equal(last.weapon,'ak');
    assert.equal(last.slot,1);
    assert.equal(first.clip,0);
    t+=300;
    room.act(a,{type:'trigger',slot:1},t,5);
    assert.equal(room.view(a,t).players.find(p=>p.id===a)?.weapon,'ak');
    assert.deepEqual(room.view(b,t,last.id).shots,[]);
    room.act(a,{type:'equip',slot:2},++t);
    room.act(a,{type:'trigger',slot:1},++t,6);
    assert.equal(second.clip,11);
    room.act(a,{type:'reload',slot:2},++t);
    const loading=room.view(b,t).players.find(p=>p.id===a)?.reload;
    assert.equal(loading?.slot,2);
    room.act(a,{type:'equip',slot:2},++t);
    assert.deepEqual(player.reload,loading);
    room.act(a,{type:'equip',slot:1},++t);
    room.tick(t+2200);
    assert.deepEqual([first.clip,first.reserve,second.clip,second.reserve],[0,0,11,8]);
    assert.equal(room.view(b,t+2200).players.find(p=>p.id===a)?.reload,null);
  }finally{room.dispose();}
});
test('team picks, early deploy, finale move, pings and rematch ready',()=>{
  const {room,a,b}=lobby();
  try{
    room.act(b,{type:'team',team:0},0);room.act(b,{type:'team',team:1},0);room.act(a,{type:'start'},0);
    room.act(a,{type:'pick',x:55,z:104},1_000);
    room.act(b,{type:'pick',x:22,z:165},1_100);
    assert.ok(room.deadline<=1_100+MIN_PREP_MS);
    assert.ok(room.view(a,1_100).players.find(p=>p.id===a)?.pick);
    room.act(a,{type:'ping',x:10,z:50,danger:false},1_200);
    assert.ok(room.view(a,1_200).pings.some(p=>p.label.includes('中央')||p.label.includes('地面')||p.label.length>0));
    room.tick(room.deadline);
    assert.equal(room.phase,'battle');assert.equal(room.zone,null);
    let now=room.deadline+ZONE_GRACE_MS;
    room.players.get(a)!.seen=now;room.players.get(b)!.seen=now;room.tick(now);assert.ok(room.zone);
    for(const _ of DURATIONS){
      now=room.zone!.end;room.players.get(a)!.seen=now;room.players.get(b)!.seen=now;room.tick(now);
    }
    assert.equal(room.zone!.finale,undefined);
    now=room.zone!.end+FINALE_HOLD_MS;room.tick(now);
    assert.equal(room.zone!.finale,true);
    const from={...room.zone!.current};
    now=room.zone!.finaleStart!+FINALE_MOVE_MS/2;room.tick(now);
    assert.ok(Math.hypot(room.zone!.current.x-from.x,room.zone!.current.z-from.z)>0);
    room.players.get(a)!.state.hp=0;room.players.get(b)!.state.hp=0;room.tick(now+50);
    assert.equal(room.phase,'finished');
    room.act(a,{type:'ready'},now+100);assert.equal(room.view(a,now+100).ready,true);
  }finally{room.dispose();}
});
test('two independent HTTP clients share a room and retry actions exactly once',async()=>{
  const service=createService(),http=createServer((req,res)=>void service.handle(req,res,()=>res.end()));
  await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve));
  const addr=http.address();assert.ok(addr&&typeof addr==='object');
  const post=async(path:string,data:unknown,token='')=>{
    const response=await fetch('http://127.0.0.1:'+addr.port+'/api/royale/'+path,{method:'POST',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)});
    return {status:response.status,body:await response.json()};
  };
  try{
    const {body:host}=await post('create',{name:'甲'});assert.match(host.view.code,/^[A-Z2-9]{6}$/);
    const {body:guest}=await post('join',{code:host.view.code.toLowerCase(),name:'乙'});
    assert.ok(guest.token!==host.token);assert.equal(guest.view.players.length,2);
    assert.equal((await post('sync',{},'invalid')).status,401);
    const team=(team:number)=>({actions:[{seq:1,action:{type:'team',team},clientAt:Date.now()}]});
    await post('sync',team(2),guest.token);await post('sync',team(3),guest.token);
    const {body:view}=await post('sync',{},host.token);
    assert.equal(view.players.find((p:{id:number})=>p.id===guest.view.self).team,2);
    await post('leave',{},host.token);assert.equal((await post('sync',{},guest.token)).body.host,guest.view.self);
  }finally{service.close();await new Promise<void>(resolve=>http.close(()=>resolve()));}
});

test('room readiness, bag reordering and standings survive a team leaving',()=>{
 const {room,a,b}=lobby();
 try{
  room.act(b,{type:'ready'},0);
  assert.equal(room.view(a,0).players.find(p=>p.id===b)?.ready,true);
  const skin=room.players.get(a)!.state.character;
  room.act(a,{type:'start'},0);
  assert.equal(room.players.get(a)!.state.character,skin);
  assert.equal(room.view(b,1).ready,false);
  room.tick(30_000);
  const mine=room.players.get(a)!;
  const first=mine.bag[0];
  room.act(a,{type:'swap',from:0,to:10},30_001);
  assert.equal(mine.bag[0],first);
  room.act(a,{type:'swap',from:0,to:4},30_002);
  assert.equal(mine.bag[4],first);
  assert.equal(mine.hand,4);
  assert.equal(mine.bag[0],null);
  room.leave(b);
  assert.deepEqual(room.view(a,30_003).standings?.map(s=>s.rank),[1,2]);
 }finally{room.dispose();}
});

test('field pack protects starter gear, consumes once and restores a dropped stack exactly once',()=>{
 const {room,a,b}=lobby();
 try{
  room.act(a,{type:'start'},0);
  room.act(a,{type:'pick',x:-17,z:40},1);
  room.act(b,{type:'pick',x:100,z:40},1);
  room.tick(30_000);
  const p=room.players.get(a)!;
  p.state.airborne=false;p.state.hp=20;
  p.bag[1]={kind:'item',id:'medkit',count:3};
  room.act(a,{type:'drop',slot:0},30_010);
  assert.equal(p.bag[0]?.id,'knife');
  room.act(a,{type:'consume',slot:1},30_011);
  assert.equal(p.bag[1]?.count,2);
  room.act(a,{type:'drop',slot:1},30_012);
  assert.equal(p.bag[1],null);assert.equal(p.hand,0);
  const cache=room.view(a,30_013).nearby!.find(c=>c.drop)!;
  assert.ok(cache&&cache.drop?.id==='medkit');
  room.act(b,{type:'loot',cacheId:cache.id},30_014);
  assert.equal(room.view(b,30_014).meds,0);
  for(let n=0;n<2;n++)room.act(a,{type:'loot',cacheId:cache.id},30_015+n);
  assert.equal(room.view(a,30_017).meds,2);
  assert.equal(room.view(a,30_017).nearby?.some(c=>c.drop),false);
 }finally{room.dispose();}
});
