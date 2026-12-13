import './royale.css';
import './match.css';
import '../compass.css';
import {Compass} from '../compass.ts';
import '../controls.css';
import {bindSlotWheel,FieldPack,KnockoutFeed,clockText,renderReport,type Gear} from '../field-ui';
import {Field} from './scene.ts';
import {LookInput} from '../look-input.ts';
import {pendingGunInput,reloadHint} from './gun-input.ts';
import {drawMap,mapPoint} from './map.ts';
import {CHARACTERS} from '../collection.ts';
import {ARMS,BAG_SLOTS,BLADE_CHARGE_MS,COLORS,CONSUMABLES,SUPPLIES,HOUSES,IDLE,SEMI_TRIGGER_BUFFER_MS,SITES,TEAMS,TEAM_COLORS,isAutomatic,zoneGap,
  type Action,type BagSlot,type House,type Input,type ShotEvent,type Site,type View,type Weapon} from './rules.ts';

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const show=(id:string,on:boolean)=>{el(id).hidden=!on;};
const display=(id:string,message:string)=>{if(el(id).textContent!==message)el(id).textContent=message;};
const compass=new Compass(el('bearing'));
const key='minghu-royale-session';
const houses=Object.keys(HOUSES) as House[];
const keys=new Set<string>();
let field:Field|undefined,loading:Promise<void>|undefined,view:View|undefined;
let token=sessionStorage.getItem(key)??'',seq=0,actions:{seq:number;action:Action;clientAt:number}[]=[];
let firing=false,mapOpen=false,aimFallback=false,dragging=false,inFlight=false,pollTimer=0,predictRaf=0;
let firingSlot=-1;
let chargeAt=0;
const lookInput=new LookInput();
const predictedShots=new Map<number,number>(); // action sequence → firing slot until the room acknowledges it
let localCooldownUntil=0,lastShotId=0;
const shotPlayback:{shot:ShotEvent;due:number;predicted:boolean}[]=[];
let rosterKey='',statusTimer=0,lastViewAt=performance.now(),hitTimer=0,elimTimer=0,lootTimer=0,deathTimer=0;
let mapFocus:Site|undefined,pickPending=false,pickReject='',warnedZone=-1,bannerTimer=0;
let lootBusy=false,lastHitId=0,lastHurtId=0,wantLock=false,lastPingAt=0;
const chart=el<HTMLCanvasElement>('field-map'),overview=el<HTMLCanvasElement>('overview-map');
const minimap=el<HTMLCanvasElement>('minimap');
const team=el<HTMLSelectElement>('team'),nickname=el<HTMLInputElement>('nickname'),code=el<HTMLInputElement>('code');
const leaveDialog=el<HTMLDialogElement>('leave-dialog'),pack=el<HTMLDialogElement>('pack');
const feed=new KnockoutFeed(el('hud'));
bindSlotWheel(()=>{
  if(!field||!controls()||view?.phase!=='battle'||mounted()||!me()?.hp||pack.open||leaveDialog.open||!el('help').hidden)return;
  return {
    slots:view.bag,hand:gunInput(view).hand,
    rotate:field.blueprint?dir=>{field!.turnBlueprint(dir);updateHints();}:undefined,
    select:slot=>{firing=false;chargeAt=0;field!.aiming=false;enqueue({type:'equip',slot});},
  };
});
const inventory=new FieldPack(pack,{
  close:()=>pack.close(),
  take:id=>enqueue({type:'loot',cacheId:id}),
  select:(slot,quick)=>enqueue({type:quick&&view?.bag[slot]?.kind==='item'?'consume':'equip',slot}),
  swap:(from,to)=>enqueue({type:'swap',from,to}),
  drop:slot=>enqueue({type:'drop',slot}),
},true);
code.value=new URLSearchParams(location.search).get('room')?.slice(0,6).toUpperCase()??'';
nickname.value=localStorage.getItem('minghu-royale-name')??'';
TEAMS.forEach((name,i)=>team.add(new Option(name,String(i))));
drawMap(overview);
el('build-options').replaceChildren(...houses.map((kind,i)=>{
  const button=document.createElement('button');
  button.type='button';button.className='build-option';button.dataset.house=kind;
  button.innerHTML=`<b>${i+1}. ${HOUSES[kind].name}</b>${HOUSES[kind].cost} 建材`;
  button.onclick=()=>{if(field&&view?.phase==='battle'&&!mounted()&&(me()?.hp??0)>0){field.blueprint=kind;firing=false;updateHints();}};
  return button;
}));
function status(message:string,ms=3500){
  if(pack.open){inventory.notify(message);return;}
  display('status',message);clearTimeout(statusTimer);
  if(ms)statusTimer=window.setTimeout(()=>display('status',''),ms);
}
function flashHit(elim=false){
  const mark=el(elim?'hitmarker-elim':'hitmarker');
  mark.classList.remove('off');mark.classList.add('on');
  clearTimeout(elim?elimTimer:hitTimer);
  const clear=()=>{mark.classList.remove('on');mark.classList.add('off');};
  if(elim)elimTimer=window.setTimeout(clear,220);
  else hitTimer=window.setTimeout(clear,120);
}
function showLootTip(message:string){
  const node=el('loot-tip');
  node.textContent=message;node.classList.remove('hidden');
  clearTimeout(lootTimer);lootTimer=window.setTimeout(()=>node.classList.add('hidden'),4200);
}
function showDeathCard(v:View){
  const card=el('death-card');
  if(!v.death){card.classList.add('hidden');return;}
  const killer=v.death.killer?`击杀者 ${v.death.killer}`:'安全区淘汰';
  const weapon=v.death.weapon==='zone'?'圈伤':v.death.weapon?ARMS[v.death.weapon].name:'未知';
  const parts=v.death.wounds.map(w=>`${w.source} ${w.amount}`).join(' · ');
  card.replaceChildren(...['淘汰报告 · 个人淘汰 '+me()?.kills,killer,weapon,parts||'承伤构成未知'].map((text,i)=>{
    const row=document.createElement(['small','strong','span','p'][i]);row.textContent=text;return row;
  }));
  card.classList.remove('hidden');
  clearTimeout(deathTimer);deathTimer=window.setTimeout(()=>card.classList.add('hidden'),5200);
}
function flashHurt(dx:number,dz:number){
  const root=el('hit-dir');
  const yaw=field?.yaw??0;
  const bearing=Math.atan2(dx,-dz)+yaw;
  const rel=((bearing%(Math.PI*2))+Math.PI*2)%(Math.PI*2);
  const side=rel<Math.PI/4||rel>7*Math.PI/4?'front':rel<3*Math.PI/4?'right':rel<5*Math.PI/4?'back':'left';
  root.querySelectorAll('i').forEach(i=>i.classList.toggle('on',i.getAttribute('data-side')===side));
  root.classList.add('on');
  window.setTimeout(()=>{root.classList.remove('on');root.querySelectorAll('i').forEach(i=>i.classList.remove('on'));},280);
}
function setZoneHurt(on:boolean){el('zone-hurt').classList.toggle('hidden',!on);}
function showQuestBanner(kicker:string,title:string,hint:string){
  const stack=el('quest-banner-stack');
  const card=document.createElement('div');
  card.className='quest-banner';
  card.innerHTML=`<div class="qb-kicker">${kicker}</div><div class="qb-title">${title}</div><div class="qb-hint">${hint}</div>`;
  stack.replaceChildren(card);
  clearTimeout(bannerTimer);
  bannerTimer=window.setTimeout(()=>card.classList.add('out'),2800);
  window.setTimeout(()=>card.remove(),3500);
}
function setQuest(count:string,title:string,text:string){
  display('quest-count',count);display('quest-title',title);display('quest-text',text);
}
function setPickStatus(kind:'pending'|'ok'|'bad'|'idle',message:string){
  const node=el('pick-status');
  node.hidden=false;node.className='pick-status '+({pending:'warn',ok:'ok',bad:'bad',idle:'warn'}[kind]);
  display('pick-status',message);
}
function hidePickStatus(){el('pick-status').hidden=true;}
function setInteraction(html:string){
  const node=el('interaction');
  node.innerHTML=html;node.classList.toggle('hidden',!html);
}
function setZoneGuide(message:string){
  const node=el('zone-guide');
  display('zone-guide',message);node.classList.toggle('hidden',!message);
}
function setBuildHud(on:boolean){el('build-hud').classList.toggle('hidden',!on);}
function setSpectateBar(on:boolean){el('spectate-bar').classList.toggle('hidden',!on);}
async function loadField(){
  if(!loading){
    field=new Field(el('world'));loading=field.init();
    loading.catch(()=>{loading=undefined;});
  }
  return loading;
}
class RequestError extends Error {status=0}
async function post<T>(path:string,body:unknown,credential=token):Promise<T>{
  const res=await fetch('./api/royale/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+credential},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15_000)});
  if(!res.headers.get('content-type')?.includes('application/json'))throw Error('未连接到房间服务，请使用项目开发或预览服务器');
  const data=await res.json();
  if(!res.ok){const error=new RequestError(data.error??'房间请求失败');error.status=res.status;throw error;}
  return data as T;
}
function enqueue(action:Action){
  if(!token||actions.length>=32)return;
  actions.push({seq:++seq,action,clientAt:view?serverNow(view):Date.now()});
  if(!inFlight)schedule(0);
  return seq;
}
function schedule(delay:number){
  clearTimeout(pollTimer);pollTimer=window.setTimeout(()=>void sync(),delay);
}
function mounted(v=view){return !!v&&v.station.owner===v.self;}
function me(){return view?.players.find(p=>p.id===view!.self);}
function active(){return view?.phase==='prepare'||view?.phase==='battle';}
function controls(){return active()&&!mapOpen&&(!!document.pointerLockElement||aimFallback)&&document.hasFocus();}
function release(){keys.clear();firing=false;dragging=false;chargeAt=0;if(field)field.aiming=false;}
function unlock(){release();aimFallback=false;if(document.pointerLockElement)document.exitPointerLock();}
function enterBattle(){
  mapVisible(false);
  void (async()=>{
    if(!field||!active()||!me()?.hp)return;
    field.sound.init();
    try{await field.renderer.domElement.requestPointerLock();}
    catch{aimFallback=true;status('右键拖动观察，左键射击');}
  })();
}
function mapVisible(on:boolean){
  mapOpen=on;show('chart',on);
  el('enter-battle').hidden=!(on&&view?.phase==='battle'&&(me()?.hp??0)>0);
  el('follow-mate').hidden=!(on&&view?.phase==='prepare');
  el('prep-lock').hidden=!(on&&view?.phase==='prepare');
  if(on){
    unlock();
    if(view)drawMap(chart,view,mapFocus,{heading:field?.yaw});
  }
}
function helpVisible(on:boolean){
  show('help',on);
  if(on)unlock();
}
function reset(){
  pack.close();leaveDialog.close();display('latency','明湖校区　/　多人对战');
  clearCombat();
  token='';sessionStorage.removeItem(key);clearTimeout(pollTimer);seq=0;actions=[];rosterKey='';view=undefined;
  if(field){field.view=undefined;field.blueprint=null;field.spectateId=0;field.predict=undefined;}
  pickPending=false;pickReject='';warnedZone=-1;lootBusy=false;wantLock=false;hidePickStatus();setInteraction('');setZoneGuide('');
  setBuildHud(false);setSpectateBar(false);setZoneHurt(false);helpVisible(false);
  el('loot-tip').classList.add('hidden');el('death-card').classList.add('hidden');
  mapVisible(false);unlock();show('hud',false);show('result',false);show('room',false);show('entry',true);show('lobby',true);
}
function currentWeapon():Weapon{
  const mine=me();if(!mine||!view)return 'knife';
  const held=view.bag[view.hand];
  return held?.kind==='weapon'?held.id:mine.weapon;
}
function gunInput(v:View){
  return pendingGunInput(v.bag,v.hand,actions);
}
function clearCombat(){
  feed.reset();
  predictedShots.clear();
  shotPlayback.length=0;
  lastShotId=lastHitId=lastHurtId=localCooldownUntil=0;
  release();
  field?.resetCombat();
  display('handling-state','');
  el('ammo').classList.remove('low');
}
function serverNow(v:View){return v.now+performance.now()-lastViewAt;}
function availableClip(hand:number,clip:number){
  let count=clip;
  for(const slot of predictedShots.values())if(slot===hand)count--;
  return Math.max(0,count);
}
function requestReload(v:View){
  const pending=gunInput(v),slot=v.bag[pending.hand];
  const clip=slot?.kind==='weapon'?availableClip(pending.hand,slot.clip):0;
  const reload=me()?.reload;
  const hint=reloadHint(pending,slot,clip,!!reload&&serverNow(v)<reload.end);
  if(hint){status(hint,900);return;}
  enqueue({type:'reload',slot:pending.hand});
}
function pullTrigger(pending:ReturnType<typeof gunInput>){
  const v=view,p=me();
  if(!v||!field||!p)return;
  const hand=pending.hand,slot=v.bag[hand];
  if(slot?.kind!=='weapon')return;
  const weapon=slot.id,gun=ARMS[weapon].capacity>0;
  firingSlot=hand;
  firing=isAutomatic(weapon);
  const trigger={type:'trigger',slot:hand,yaw:field.yaw,pitch:field.shotPitch()} as const;
  if(pending.changedHand||pending.changedInventory||pending.reload){
    // Preserve action order when the room has yet to confirm the held gun or its reload.
    enqueue(trigger);
    return;
  }
  const now=serverNow(v);
  if(p.reload){
    if(now>=p.reload.end)enqueue(trigger);
    return;
  }
  const sprint=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&keys.has('KeyW')&&!keys.has('KeyS')&&v.stamina>v.maxStamina*.22;
  if(gun&&(p.blocked||field.blocked||p.sprinting||sprint))return;
  const remaining=Math.max(v.nextShot,localCooldownUntil)-now;
  if(remaining>0){
    if(gun&&!isAutomatic(weapon)&&remaining<=SEMI_TRIGGER_BUFFER_MS&&availableClip(hand,slot.clip)>0)enqueue(trigger);
    return;
  }
  const seq=enqueue(trigger);
  if(seq===undefined)return;
  if(gun&&availableClip(hand,slot.clip)<=0){
    if(!slot.reserve){field.sound.dryFire();status('空仓 · 没有备弹',900);}
    return;
  }
  // Multiple clicks may reach the room in one request. Only predict the first unconfirmed shot.
  if(gun&&(predictedShots.size||pending.trigger||v.bufferedTriggerSeq!==undefined))return;
  localCooldownUntil=now+ARMS[weapon].delay;
  if(gun)predictedShots.set(seq,v.hand);
  field.localShot(weapon);
  if(gun)updateAmmo(v);
}
function updateAmmo(v:View){
  const held=v.bag[v.hand];
  if(held?.kind!=='weapon'||!ARMS[held.id].capacity)return;
  const clip=availableClip(v.hand,held.clip);
  el('ammo').innerHTML=`${String(clip).padStart(2,'0')} <small>/ ${held.reserve}</small>`;
  el('ammo').classList.toggle('low',clip<=Math.max(1,Math.round(ARMS[held.id].capacity*.25)));
}
function updateHandling(v:View){
  const p=me(),slot=v.bag[v.hand];
  let label='';
  if(mounted(v)){
    const {overheat,reload}=v.station;
    if(overheat>0)label='过热冷却 · '+Math.ceil(overheat)+' 秒';
    else if(reload>0)label='自动换弹 · '+reload.toFixed(1)+' 秒';
  }else if(v.phase==='battle'&&p?.hp&&!field?.blueprint&&!mapOpen&&slot?.kind==='weapon'&&ARMS[slot.id].capacity){
    if(p.reload){
      const remaining=Math.max(0,p.reload.end-serverNow(v));
      label='正在换弹 · '+(remaining/1000).toFixed(1)+' 秒';
    }else if(p.blocked||field?.blocked)label='枪口受阻';
    else if(!availableClip(v.hand,slot.clip))label=slot.reserve?'空仓 · R 换弹':'空仓 · 没有备弹';
  }
  display('handling-state',label);
}
function playShots(time:number){
  while(shotPlayback.length&&shotPlayback[0].due<=time){
    const {shot,predicted}=shotPlayback.shift()!;
    if(!field||!view)continue;
    field.presentShot(shot);
    if(shot.weapon==='minigun'||shot.shooter!==view.self||predicted||!me()?.hp)continue;
    if(shot.slot===view.hand&&currentWeapon()===shot.weapon)field.localShot(shot.weapon);
    else field.sound.shot(shot.weapon);
  }
}
function receiveShots(v:View,restoring:boolean){
  const newShots=v.shots.filter(shot=>shot.id>lastShotId);
  if(!newShots.length)return;
  lastShotId=newShots[newShots.length-1].id;
  const recent=newShots.filter(shot=>v.now-shot.at<=600);
  if(restoring||!recent.length)return;
  const now=performance.now();
  // Preserve the spacing inside a delayed batch. Start with the first fresh shot immediately.
  const last=shotPlayback[shotPlayback.length-1];
  const base=last?Math.max(now,last.due+Math.max(0,recent[0].at-last.shot.at)):now;
  for(const shot of recent){
    const predicted=shot.shooter===v.self&&shot.actionSeq!==undefined&&predictedShots.has(shot.actionSeq);
    shotPlayback.push({shot,predicted,due:base+shot.at-recent[0].at});
  }
  playShots(now);
}
async function sync(){
  const session=token;if(!session||inFlight)return;
  inFlight=true;let delay=80;
  const input:Input={...IDLE,yaw:field?.yaw??0,pitch:field?.shotPitch()??0};
  if(controls()&&me()?.hp){
    input.forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
    input.side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    input.sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');input.fire=firing&&!field?.blueprint;
    input.aim=!!field?.aiming&&!field.blueprint;
  }
  try{
    const sent=performance.now();
    const v=await post<View>('sync',{input,actions:actions.slice(0,16),afterShot:lastShotId},session);
    if(token!==session)return;
    display('latency','明湖校区　/　连接正常　'+Math.round(performance.now()-sent)+' ms');
    actions=actions.filter(a=>a.seq>v.ack);seq=Math.max(seq,v.ack);
    render(v);delay=v.phase==='lobby'||v.phase==='finished'?450:75;
    if(actions.length||input.fire!==(firing&&controls()&&!field?.blueprint))delay=0;
  }catch(e){
    if(token!==session)return;
    if(e instanceof RequestError&&e.status===401){reset();status(e.message);return;}
    display('latency','连接中断，正在重连…');status('连接中断，正在重连…');delay=900;
  }finally{inFlight=false;if(token===session)schedule(delay);else if(token)schedule(0);}
}
function submitPick(x:number,z:number){
  if(view?.phase!=='prepare')return;
  field?.sound.init();
  pickPending=true;pickReject='';
  setPickStatus('pending','确认中…');
  setQuest('PREPARE / DROP','选择出生点','正在确认落点');
  enqueue({type:'pick',x,z});
}
function slotLabel(slot:BagSlot|null){
  if(!slot)return '';
  if(slot.kind==='item')return CONSUMABLES[slot.id].name;
  return ARMS[slot.id].name;
}
function renderBag(v:View){
  const root=el('slot-bar');
  const cells=Array.from({length:BAG_SLOTS},(_,i)=>{
    const slot=v.bag[i]??null;
    const count=slot?.kind==='item'?slot.count:0;
    const active=i===v.hand;
    return `<div class="slot${active?' active':''}${slot?'':' empty'}" data-slot="${i}"><b>${i+1}</b>${count>1?`<i class="count">×${count}</i>`:''}<span>${slotLabel(slot)}</span></div>`;
  });
  const html=cells.join('');
  if(root.dataset.layout!==html){root.dataset.layout=html;root.innerHTML=html;}
}
function updateCombatHud(v:View,mine:NonNullable<ReturnType<typeof me>>){
  const living=mine.hp>0?mine:field?.follow(v)??mine;
  const hp=Math.max(0,Math.ceil(living.hp));
  display('health-value',String(hp));
  el('health-bar').style.transform=`scaleX(${Math.max(0,Math.min(1,living.hp/100))})`;
  const stamina=Math.max(0,Math.round(v.stamina));
  const maxStamina=Math.max(1,v.maxStamina||100);
  display('stamina-value',String(stamina));
  el('stamina-bar').style.transform=`scaleX(${Math.max(0,Math.min(1,v.stamina/maxStamina))})`;
  display('meds-chip','医疗 '+v.meds);
  display('wood-chip','建材 '+v.wood);
  renderBag(v);
  el('ammo').classList.remove('low');
  if(v.phase==='prepare'){
    display('weapon-label','准备阶段');
    el('ammo').innerHTML='无敌';
  }else if(mine.hp<=0){
    display('weapon-label',TEAMS[living.team]+' · '+living.name);
    el('ammo').innerHTML=`${hp} <small>生命</small>`;
  }else if(mounted(v)){
    display('weapon-label','加特林 · 温度 '+Math.round(v.station.heat*100)+'%');
    el('ammo').innerHTML=v.station.belt+' <small>/ 200</small>';
    el('ammo').classList.toggle('low',v.station.overheat>0);
  }else{
    const held=v.bag[v.hand];
    if(held?.kind==='item'){
      display('weapon-label',CONSUMABLES[held.id].name);
      el('ammo').innerHTML=`×${held.count} <small>左键使用</small>`;
    }else{
      const label=held?.kind==='weapon'?ARMS[held.id].name:ARMS[mine.weapon].name;
      display('weapon-label',label);
      if(held?.kind==='weapon'&&ARMS[held.id].capacity){
        updateAmmo(v);
      }else if(held?.kind==='weapon'&&held.id==='katana'){
        el('ammo').innerHTML=`蓄力剑气 <small>/ 右键冲刺</small>`;
      }else{
        el('ammo').innerHTML=`-- <small>/ 近战</small>`;
      }
    }
  }
}
function renderRoster(v:View){
  const mine=me()!;
  const roster=JSON.stringify([v.host,v.players.map(p=>[p.id,p.name,p.team,p.ready])]);
  if(roster===rosterKey)return;
  rosterKey=roster;
  const root=el('roster');
  root.replaceChildren(...TEAMS.flatMap((name,teamId)=>{
    const members=v.players.filter(p=>p.team===teamId);
    if(!members.length)return [];
    const block=document.createElement('div');
    block.className='roster-team';block.style.borderColor=TEAM_COLORS[teamId];
    const title=document.createElement('h4');
    title.textContent=`${name}队　${members.length} / 4`;
    const list=document.createElement('ul');
    for(const p of members){
      const row=document.createElement('li');
      const tags=[p.id===v.host?'房主':'',p.id===v.self?'你':''].filter(Boolean);
      row.textContent=p.name+(tags.length?' · '+tags.join(' · '):'');
      const badge=document.createElement('span');badge.textContent=p.ready?'✓ 已准备':'等待中';
      badge.className=p.ready?'ok':'pending';row.append(badge);
      list.append(row);
    }
    block.append(title,list);return [block];
  }));
  team.value=String(mine.team);
}
function consumeEvents(v:View){
  let hits=0,elims=0;
  for(const hit of v.hits??[]){
    if(hit.id<=lastHitId)continue;
    lastHitId=hit.id;
    if(hit.kind==='elim'){
      elims++;
      const later=v.hits.filter(h=>h.id>hit.id&&h.kind==='elim').length;
      feed.show(hit.target??'对方玩家',hit.method?ARMS[hit.method].name:'你',Math.max(1,me()!.kills-later));
    }else hits++;
  }
  if(elims){flashHit(true);field?.sound.tone(220,.18,.18,90);}
  else if(hits){flashHit(false);field?.sound.tone(520,.04,.065,400);}
  let zone=false;
  for(const hurt of v.hurts??[]){
    if(hurt.id<=lastHurtId)continue;
    lastHurtId=hurt.id;
    if(hurt.source==='zone')zone=true;
    else flashHurt(hurt.dx,hurt.dz);
  }
  setZoneHurt(zone);
}
function render(v:View){
  const previous=view;
  if(!previous||previous.phase!==v.phase&&v.phase!=='finished')clearCombat();
  view=v;lastViewAt=performance.now();
  const mine=me()!;const playing=active();
  if(previous&&previous.hand!==v.hand&&v.hand!==firingSlot){firing=false;chargeAt=0;}
  if(mounted(previous)!==mounted(v)){
    release();
    if(field)field.blueprint=null;
  }
  field?.sync(v);
  receiveShots(v,!previous);
  if(!previous){
    lastHitId=v.hits.at(-1)?.id??0;
    lastHurtId=v.hurts.at(-1)?.id??0;
  }
  for(const n of predictedShots.keys())if(n<=v.ack&&n!==v.bufferedTriggerSeq)predictedShots.delete(n);
  consumeEvents(v);
  if(previous?.phase!==v.phase){
    if(field){field.blueprint=null;field.spectateId=0;field.hardSnap=true;}
    setBuildHud(false);setSpectateBar(false);setZoneHurt(false);
    if(v.phase==='prepare'){
      unlock();mapVisible(true);pickPending=false;pickReject='';warnedZone=-1;wantLock=false;
      setPickStatus('idle','倒计时结束后随机部署');
      const skin=CHARACTERS[mine.character]?.name??mine.character;
      setQuest('PREPARE / DROP','选择出生点',`${v.theater.label} · 本局外观：${skin}`);
      showQuestBanner('PREPARE',`外观 · ${skin}`,'点击地图选择出生点，全员确认可提前开打');
      status(`本局随机角色：${skin}`);
      display('theater-label',v.theater.label);refreshSites();
    }else if(v.phase==='battle'){
      pickPending=false;hidePickStatus();lootBusy=false;
      setQuest('BATTLE / LAND','已部署','搜索附近物资箱，留意安全区收缩');
      showQuestBanner('DEPLOY','进入战场','按 F 搜索物资箱 · 出圈后跟随安全区方向标');
      if(wantLock||!mapOpen)enterBattle();
      else if(mapOpen){
        el('enter-battle').hidden=mine.hp<=0;
        display('map-status','已部署　·　点击「进入战斗」接管视角，或按 M 关闭地图');
      }
    }else{
      mapVisible(false);unlock();hidePickStatus();setInteraction('');setZoneGuide('');
    }
  }
  if(v.phase==='prepare'){
    display('theater-label',v.theater.label);
    if(pickPending&&(v.pick||v.notice.includes('无法安全落地')||v.notice==='已确认落点')){
      pickPending=false;
      if(v.pick&&(v.notice==='已确认落点'||!v.notice.includes('无法'))){
        pickReject='';setPickStatus('ok','已确认 · 可重新点击修改');
      }else if(v.notice.includes('无法安全落地')){
        pickReject=v.notice;setPickStatus('bad',v.notice);
      }
    }else if(!pickPending){
      if(v.pick)setPickStatus('ok','已确认 · 可重新点击修改');
      else if(pickReject)setPickStatus('bad',pickReject);
      else setPickStatus('idle','倒计时结束后随机部署');
    }
  }
  show('lobby',v.phase==='lobby');show('entry',false);show('room',v.phase==='lobby');
  if(!playing){pack.close();leaveDialog.close();helpVisible(false);}
  if(playing){
    const members=v.players.filter(p=>p.team===mine.team);
    el<HTMLButtonElement>('follow-mate').disabled=!members.some(p=>p.id!==mine.id&&p.pick);
    display('mate-picks',v.phase==='prepare'?members.map(p=>p.name+(p.pick?'　✓ 已确认':'　选择中')).join('\n'):'');
    display('squad',members.filter(p=>p.id!==mine.id).map(p=>p.name+'　'+(p.hp>0?Math.ceil(p.hp)+' HP':'已淘汰')).join('\n'));
    show('pack-open',v.phase==='battle'&&mine.hp>0&&!mounted(v));
    if(mine.hp<=0)pack.close();
    if(pack.open)inventory.render(packData(v));
    display('nearby',v.lootable&&!field?.blueprint?nearby(v):'');
  }
  show('hud',playing);show('result',v.phase==='finished');
  if(v.phase==='lobby'){
    display('room-code',v.code);
    display('toggle-ready',mine.ready?'取消准备':'准备');
    display('skin',CHARACTERS[mine.character].name);
    if(previous?.phase!=='lobby'||previous.self!==v.self||previous.code!==v.code||previous.players.find(p=>p.id===v.self)?.character!==mine.character){
      field?.portrait(el<HTMLCanvasElement>('portrait'),mine.character);
    }
    renderRoster(v);
    const enough=new Set(v.players.map(p=>p.team)).size>=2;
    const hint=el('start-hint');
    hint.className='start-hint '+(enough?'ready':'wait');
    display('start-hint',enough
      ?`可以开赛 · ${v.players.length} 人 / ${new Set(v.players.map(p=>p.team)).size} 支队伍`
      :'开赛条件：至少两支队伍各有一人');
    const start=el<HTMLButtonElement>('start-match');
    start.disabled=v.self!==v.host||!enough;
    start.textContent=v.self!==v.host?'等待房主开始':enough?'开始比赛':'等待至少两支队伍';
  }else if(v.phase==='finished'){
    display('result-title',v.winner===null?'本局平局':TEAMS[v.winner]+'队胜利');
    display('summary',mine.name+' · '+TEAMS[mine.team]+'队 · 淘汰 '+mine.kills+' 人');
    const teams=v.standings??[],rank=teams.find(t=>t.team===mine.team)?.rank;
    renderReport(el('match-report'),[['队伍排名',rank?'#'+rank:'—'],['淘汰',mine.kills],['造成伤害',Math.round(v.damageDealt??0)],['生存时间',clockText((v.survivalMs??0)/1000)]]);
    display('final-cause',v.death?'淘汰来源　'+(v.death.killer??'安全区'):'');
    display('standings',teams.map(t=>'#'+(t.rank||'—')+'　'+TEAMS[t.team]+'队　 ·　淘汰 '+t.kills+(t.team===mine.team?'　我的队伍':'')).join('\n'));
    el<HTMLButtonElement>('ready-again').disabled=!!mine.ready;
    display('ready-again',mine.ready?'已就绪':'再来一局 · 就绪');
    const ready=v.players.filter(p=>p.ready).map(p=>p.name);
    display('ready-list',ready.length?`再来一局就绪：${ready.join('、')}`:'尚无队友标记就绪');
    const host=v.self===v.host;
    show('again',host);
    el('result-wait').hidden=host;
    el('death-card').classList.add('hidden');
  }else{
    const living=v.players.filter(p=>p.hp>0);
    display('survivors',new Set(living.map(p=>p.team)).size+' 队 / '+living.length+' 存活　'+mine.kills+' 淘汰');
    updateCombatHud(v,mine);
    if(mine.hp<=0){
      if(field)field.blueprint=null;
      if(previous&&previous.players.find(p=>p.id===mine.id)?.hp&&v.death)showDeathCard(v);
    }
    if(mapOpen){
      drawMap(chart,v,mapFocus,{heading:field?.yaw});
      el('enter-battle').hidden=!(v.phase==='battle'&&mine.hp>0);
      el('follow-mate').hidden=v.phase!=='prepare';
      el('prep-lock').hidden=v.phase!=='prepare';
    }
    updateHints();
  }
  updateHandling(v);
  if(v.notice&&v.notice!==previous?.notice){
    if(pack.open&&v.notice.startsWith('已领取'))inventory.notify(v.notice);
    if(v.notice.startsWith('已领取')){if(!pack.open)showLootTip(v.notice);lootBusy=false;}
    else if(v.notice==='已被领取'){showLootTip(v.notice);lootBusy=false;status(v.notice);}
    else if(v.notice==='已使用医疗包'||v.notice.includes('医疗')||v.notice.includes('生命'))status(v.notice);
    else if(v.notice!=='命中'&&!v.notice.startsWith('已淘汰')&&!(pack.open&&v.notice.startsWith('已拿起')))status(v.notice);
    if(lootBusy&&(v.notice.startsWith('已领取')||v.notice==='已被领取'||v.notice.includes('物资箱')))lootBusy=false;
  }
}
function updateZoneMark(v:View,p:NonNullable<ReturnType<typeof me>>,outside:boolean){
  const mark=el('zone-mark'),label=el('zone-mark-label');
  if(!outside||!v.zone||p.hp<=0||!field){mark.classList.add('hidden');setZoneGuide('');return;}
  const c=v.zone.current,dx=c.x-p.x,dz=c.z-p.z,gap=Math.max(0,Math.round(zoneGap(p,c)));
  const bearing=Math.atan2(dx,dz);
  const rel=Math.atan2(Math.sin(bearing-(field.yaw+Math.PI)),Math.cos(bearing-(field.yaw+Math.PI)));
  const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
  const arrow=arrows[Math.round(((rel%(Math.PI*2))+Math.PI*2)%(Math.PI*2)/(Math.PI/4))%8];
  const dist=Math.hypot(dx,dz)||1,edgeX=p.x+dx/dist*gap,edgeZ=p.z+dz/dist*gap,edgeY=p.y+1.2;
  const ndc=projectPoint(edgeX,edgeY,edgeZ);
  let sx:number,sy:number,off=false;
  if(ndc&&Math.abs(ndc.x)<=.92&&Math.abs(ndc.y)<=.9){sx=ndc.x*.5+.5;sy=-ndc.y*.5+.5;}
  else{off=true;sx=rel<-.35?.9:rel>.35?.1:.5;sy=.52;}
  mark.classList.toggle('hidden',false);mark.classList.toggle('offscreen',off);
  mark.style.left=`${sx*innerWidth}px`;mark.style.top=`${sy*innerHeight}px`;
  label.textContent=`安全区 ${arrow} ${gap} 米`;
  setZoneGuide(`安全区 ${arrow} ${gap} 米`);
}
function projectPoint(x:number,y:number,z:number){
  if(!field)return null;
  const cam=field.camera;
  const lx=x-cam.position.x,ly=y-cam.position.y,lz=z-cam.position.z;
  const cy=Math.cos(-cam.rotation.y),sy=Math.sin(-cam.rotation.y);
  const cp=Math.cos(-cam.rotation.x),sp=Math.sin(-cam.rotation.x);
  const rx=lx*cy+lz*sy,rz=-lx*sy+lz*cy;
  const py=ly*cp-rz*sp,pz=ly*sp+rz*cp;
  if(pz<=.05)return null;
  const t=Math.tan(cam.fov*Math.PI/360);
  return {x:rx/(t*cam.aspect*pz),y:py/(t*pz)};
}
function updateBuildHud(v:View){
  if(!field?.blueprint||!me()?.hp){setBuildHud(false);if(field)field.ghostOk=true;return;}
  const kind=field.blueprint,reason=v.buildable[kind];
  field.ghostOk=!reason;
  setBuildHud(true);
  display('build-wood','建材 '+v.wood);
  display('build-count',`${v.built} / 3`);
  Array.from(el('build-options').querySelectorAll<HTMLButtonElement>('.build-option')).forEach(button=>{
    const house=button.dataset.house as House;
    const blocked=!!v.buildable[house];
    button.classList.toggle('active',house===kind);
    button.classList.toggle('bad',blocked);
    button.title=v.buildable[house]??'可以放置';
  });
  const statusNode=el('build-status');
  statusNode.className='build-status'+(reason?' bad':'');
  display('build-status',reason??`${HOUSES[kind].name} · 朝向 ${field.blueprintRot}° · Q/E 旋转 · 左键建造`);
}
function updateSpectate(v:View,p:NonNullable<ReturnType<typeof me>>){
  if(p.hp>0||v.phase!=='battle'||!field){setSpectateBar(false);return;}
  const follow=field.follow(v);
  const mates=v.players.filter(q=>q.team===p.team&&q.hp>0);
  setSpectateBar(true);
  display('spectate-label',mates.length
    ?`正在观战 · ${follow.name}　生命 ${Math.ceil(follow.hp)}`
    :'已淘汰 · 等待比赛结束');
  el<HTMLButtonElement>('spectate-prev').disabled=mates.length<2;
  el<HTMLButtonElement>('spectate-next').disabled=mates.length<2;
  setQuest('SPECTATE','正在观战',mates.length?`${follow.name} · 生命 ${Math.ceil(follow.hp)} · Q/E 切换`:'等待比赛结束');
}
function updateHints(){
  if(!view||!active())return;
  const v=view,p=me()!,now=v.now+Math.min(1500,performance.now()-lastViewAt);
  el('chart').classList.toggle('urgent',v.phase==='prepare'&&v.deadline-now<5000);
  const seconds=(deadline:number)=>Math.max(0,Math.ceil((deadline-now)/1000))+' 秒';
  let clock='',interaction='';
  updateCombatHud(v,p);
  updateBuildHud(v);
  updateSpectate(v,p);
  if(v.phase==='prepare'){
    clock='选点剩余 '+seconds(v.deadline);
    display('phase-label',`空中集结舱　/　${v.theater.label}`);
    if(pickPending)setQuest('PREPARE / DROP','选择出生点','确认中…');
    else if(v.pick)setQuest('PREPARE / DROP','落点已确认','全员确认后可提前进入 3 秒倒计时');
    else setQuest('PREPARE / DROP','选择出生点','倒计时结束后随机部署 · 点击地图确认落点');
    display('map-status',clock+'　·　'+v.theater.label+'　·　'+(v.pick?'落点已确认，可重新选择':'点击地图或地点选择落点'));
    setZoneGuide('');el('zone-mark').classList.add('hidden');setBuildHud(false);
  }else if(v.zone){
    const z=v.zone;
    const gap=zoneGap(p,z.current);
    const outside=gap>0;
    display('phase-label',(outside?'圈外 · ':'')+(z.finale?'决赛圈移动':'安全区 '+(z.index+1)+' / 5'));
    clock=z.finale?'决赛移动 '+seconds(z.end):now<z.warnEnd?'预警 '+seconds(z.warnEnd):now<z.end?'收缩 '+seconds(z.end):'决赛圈';
    if(now<z.warnEnd&&warnedZone!==z.index){
      warnedZone=z.index;
      showQuestBanner('ZONE '+(z.index+1),'安全区预警','下一圈已标出 · 白色实线为当前边界');
      setQuest('ZONE / WARN','安全区预警','下一圈已在地图标出 · 关注收缩倒计时');
    }
    if(p.hp<=0){
      interaction='';setZoneGuide('');el('zone-mark').classList.add('hidden');
    }else if(field?.blueprint){
      interaction='';
      updateZoneMark(v,p,outside);
      if(outside)setQuest('ZONE / MOVE','离开毒圈',`安全区还有 ${Math.round(gap)} 米`);
    }else if(lootBusy){
      interaction='搜索中…';
      updateZoneMark(v,p,outside);
    }else if(v.motto){
      interaction='<span class="key">F</span> 摸一摸校徽背面';
      updateZoneMark(v,p,outside);
    }else if(v.lootable){
      interaction=`<span class="key">F</span> ${v.lootable.drop?'拾取 '+slotLabel(v.lootable.drop):'搜索 '+v.lootable.grade+' 级物资箱'}`;
      updateZoneMark(v,p,outside);
      if(outside)setQuest('ZONE / MOVE','离开毒圈',`安全区还有 ${Math.round(gap)} 米`);
      else if(warnedZone!==z.index)setQuest('BATTLE / LOOT','搜索物资',v.lootable.drop?'地面有可拾取物品':`可搜索 ${v.lootable.grade} 级物资箱`);
    }else{
      updateZoneMark(v,p,outside);
      if(outside)setQuest('ZONE / MOVE','离开毒圈',`安全区还有 ${Math.round(gap)} 米`);
      else if(now>=z.warnEnd&&now<z.end)setQuest('ZONE / SHRINK','安全区收缩中','跟着圈线转移，不要停在圈外');
      else if(warnedZone!==z.index)setQuest('BATTLE / FIGHT','争夺安全区','搜箱补给，留意队友与下一圈');
    }
    display('map-status',clock+'　·　白色实线为当前边界，绿色虚线为预告边界');
  }else if(v.phase==='battle'){
    display('phase-label','搜刮阶段');
    clock=v.zoneAt?'毒圈 '+seconds(v.zoneAt):'毒圈即将出现';
    if(p.hp>0&&!field?.blueprint&&!lootBusy){
      if(v.motto)interaction='<span class="key">F</span> 摸一摸校徽背面';
      else if(v.lootable)interaction=`<span class="key">F</span> ${v.lootable.drop?'拾取 '+slotLabel(v.lootable.drop):'搜索 '+v.lootable.grade+' 级物资箱'}`;
      setQuest('BATTLE / LOOT','落地搜刮',v.zoneAt?`毒圈将在 ${seconds(v.zoneAt)} 后出现`:'抓紧搜箱与转移');
    }
    display('map-status',clock+'　·　全校区物资已开放 · 毒圈尚未出现');
    setZoneGuide('');el('zone-mark').classList.add('hidden');
  }
  if(v.phase==='battle'&&p.hp>0&&!field?.blueprint&&v.station.nearby){
    if(mounted(v))interaction='<span class="key">左键</span> 连发　<span class="key">F</span> 离开加特林';
    else if(v.station.owner===null)interaction='<span class="key">F</span> 使用加特林'+(v.lootable?'　<span class="key">C</span> 拾取':'');
    else if(!v.lootable)interaction='加特林已被占用';
  }
  if(!controls()&&!mapOpen&&p.hp>0&&!interaction&&!field?.blueprint)interaction='点击场景控制视角';
  setInteraction(interaction);display('clock',clock);
  drawMap(minimap,v,undefined,{heading:field?.yaw??p.yaw});
}
let lastPredictionFrame=0;
function predictLoop(time:number){
  predictRaf=requestAnimationFrame(predictLoop);
  playShots(time);
  if(field&&view?.phase==='battle')compass.update(field.camera.rotation.y,field.camera.position);
  const dt=Math.min(.05,Math.max(0,time-lastPredictionFrame)/1000);
  lastPredictionFrame=time;
  if(!field||!view||view.phase!=='battle'||!me()?.hp||!controls())return;
  const input={
    forward:Number(keys.has('KeyW'))-Number(keys.has('KeyS')),
    side:Number(keys.has('KeyD'))-Number(keys.has('KeyA')),
    sprint:keys.has('ShiftLeft')||keys.has('ShiftRight'),
  };
  if(!mounted(view))field.stepPredict(dt,input);
  updateHandling(view);
}
setInterval(updateHints,200);
predictRaf=requestAnimationFrame(predictLoop);
window.addEventListener('pagehide',()=>{release();cancelAnimationFrame(predictRaf);});
el<HTMLFormElement>('access').onsubmit=async event=>{
  event.preventDefault();const mode=((event as SubmitEvent).submitter as HTMLButtonElement)?.value??'create';
  if(mode==='join'&&!/^[A-Z2-9]{6}$/i.test(code.value.trim())){status('请输入六位房间码');code.focus();return;}
  const buttons=el('entry').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  try{
    status('正在载入校园…',0);await loadField();
    const result=await post<{token:string;view:View}>(mode,{name:nickname.value.trim(),code:code.value},'');
    localStorage.setItem('minghu-royale-name',nickname.value.trim());
    token=result.token;sessionStorage.setItem(key,token);status('');render(result.view);schedule(0);
  }catch(e){status(e instanceof Error?e.message:'房间连接失败');}
  finally{buttons.forEach(b=>b.disabled=false);}
};
el('start-match').onclick=()=>enqueue({type:'start'});
el('again').onclick=()=>enqueue({type:'lobby'});
el('ready-again').onclick=()=>enqueue({type:'ready'});
el('enter-battle').onclick=()=>enterBattle();
el('prep-lock').onclick=()=>{wantLock=true;status('部署后将自动接管视角');};
el('follow-mate').onclick=()=>{
  if(!view||view.phase!=='prepare')return;
  const target=view.players.find(p=>p.id!==view!.self&&p.team===me()!.team&&p.pick);
  if(!target?.pick){status('暂无队友落点可跟随');return;}
  submitPick(target.pick.x,target.pick.z);
};
el('toggle-ready').onclick=()=>enqueue({type:'ready'});
el('invite').onclick=async()=>{
  const link=new URL('./royale.html',location.href);
  link.searchParams.set('room',view!.code);
  try{await navigator.clipboard.writeText(link.href);status('邀请链接已复制');}
  catch{window.prompt('复制邀请链接',link.href);}
};
el('copy-code').onclick=async()=>{
  const text=el('room-code').textContent?.trim()??'';
  try{await navigator.clipboard.writeText(text);status('房间码已复制');}
  catch{
    const box=document.createElement('textarea');box.value=text;document.body.append(box);box.select();
    document.execCommand('copy');box.remove();status('房间码已复制');
  }
};
el('help-open').onclick=()=>helpVisible(true);
el('help-close').onclick=()=>helpVisible(false);
el('spectate-prev').onclick=()=>{field?.cycleSpectate(-1);updateHints();};
el('spectate-next').onclick=()=>{field?.cycleSpectate(1);updateHints();};
team.onchange=()=>enqueue({type:'team',team:Number(team.value)});
document.querySelectorAll<HTMLButtonElement>('.leave').forEach(b=>b.onclick=()=>{
  if(active()){unlock();leaveDialog.showModal();}else void leave();
});
el('confirm-leave').onclick=()=>{void leave();};
async function leave(){
  try{await post('leave',{});reset();status('已离开房间');}
  catch(e){if(e instanceof RequestError&&e.status===401)reset();else status('离开失败，请重试');}
}

function nearby(v:View){
  const drop=v.lootable!.drop;
  if(drop)return '地面物品\n'+slotLabel(drop)+(drop.kind==='item'?' ×'+drop.count:'');
  const grade=v.lootable!.grade,items=SUPPLIES[grade];
  return [grade+' 级物资箱',ARMS[items.weapon].name,items.meds?'医疗 ×'+items.meds:'',items.wood?'建材 ×'+items.wood:'',
    items.burger?'汉堡 ×'+items.burger:'',items.chicken?'炸鸡 ×'+items.chicken:'',v.bag.every(Boolean)?'背包已满':''].filter(Boolean).join('\n');
}
function describe(slot:BagSlot):Gear{
  if(slot.kind==='item'){
    const item=CONSUMABLES[slot.id];
    return {kind:'补给',name:item.name,detail:'× '+slot.count+'　'+(item.heal?'生命 +'+item.heal:'提升体力上限')};
  }
  return {kind:'装备',name:slotLabel(slot),locked:slot.id==='knife',
    detail:ARMS[slot.id].capacity?slot.clip+' / '+slot.reserve:'近战装备'};
}
function packData(v:View){
  const near=(v.nearby??[]).map(c=>{
    if(c.drop)return {id:c.id,...describe(c.drop)};
    const bundle=SUPPLIES[c.grade];
    const detail=[ARMS[bundle.weapon].name,bundle.meds?'医疗 ×'+bundle.meds:'',bundle.wood?'建材 ×'+bundle.wood:''].filter(Boolean).join(' · ');
    return {id:c.id,name:c.grade+' 级物资箱',kind:'物资箱' as const,detail};
  });
  return {slots:v.bag.map(slot=>slot?describe(slot):null),near,hand:v.hand,health:me()!.hp,
    reserve:'建材　'+v.wood+'\n医疗　'+v.meds};
}
el('pack-open').onclick=()=>{
  if(!view||view.phase!=='battle'||mounted()||!me()?.hp||mapOpen||!el('help').hidden)return;
  unlock();inventory.open(packData(view));pack.showModal();
};
pack.onclose=()=>{if(view?.phase==='battle'&&me()?.hp)enterBattle();};
el('show-map').onclick=()=>mapVisible(true);el('close-map').onclick=()=>{
  if(view?.phase==='battle')enterBattle();
  else mapVisible(false);
};
let lastClick=0;
chart.onclick=e=>{
  const point=mapPoint(chart,e);
  const now=performance.now();
  const dbl=now-lastClick<320;lastClick=now;
  if(view?.phase==='prepare'&&!dbl){submitPick(point.x,point.z);return;}
  if((view?.phase==='prepare'||view?.phase==='battle')&&dbl){
    enqueue({type:'ping',x:point.x,z:point.z,y:me()?.y??0,danger:true});return;
  }
  if(view?.phase==='battle'||view?.phase==='prepare'){
    if(now-lastPingAt<250)return;lastPingAt=now;
    enqueue({type:'ping',x:point.x,z:point.z,y:me()?.y??0,danger:false});
  }
};
function refreshSites(){
  const root=el('sites');root.replaceChildren();
  const list=view?.theater?.sites??SITES;
  for(const site of list){
    const button=document.createElement('button');button.style.borderLeft='4px solid '+COLORS[site.grade];
    button.textContent=site.grade+'　'+site.name;
    button.onclick=()=>{
      mapFocus=site;drawMap(chart,view,site,{heading:field?.yaw});
      if(view?.phase==='prepare')submitPick(site.x,site.z);
    };
    root.append(button);
  }
}
refreshSites();
window.addEventListener('keydown',e=>{
  if(leaveDialog.open)return;
  if(pack.open){inventory.key(e);return;}
  if(e.code==='Tab'&&view?.phase==='battle'&&me()?.hp&&!mapOpen&&el('help').hidden){
    e.preventDefault();if(!e.repeat)el('pack-open').click();return;
  }
  if(e.code==='Escape'&&!el('help').hidden){e.preventDefault();helpVisible(false);return;}
  if(!active()||!el('help').hidden)return;
  if(e.code==='KeyM'||(e.code==='Escape'&&mapOpen)){
    e.preventDefault();
    if(!e.repeat){
      if(mapOpen&&view?.phase==='battle')enterBattle();
      else mapVisible(!mapOpen);
    }
    return;
  }
  const mine=me();
  if(mine&&mine.hp<=0&&view?.phase==='battle'&&!e.repeat){
    if(e.code==='KeyQ'){e.preventDefault();field?.cycleSpectate(-1);updateHints();return;}
    if(e.code==='KeyE'||e.code==='Space'){e.preventDefault();field?.cycleSpectate(1);updateHints();return;}
  }
  if(!controls()||!mine?.hp)return;
  if(view?.phase==='battle'&&e.code==='KeyF'&&!e.repeat&&view.station.nearby&&!field?.blueprint&&(mounted(view)||view.station.owner===null)){
    release();enqueue({type:mounted(view)?'dismount':'mount'});return;
  }
  if(mounted())return;
  keys.add(e.code);if(e.code==='Space')e.preventDefault();
  if(e.repeat||view?.phase!=='battle')return;
  if(e.code==='KeyT'&&field?.aiming&&currentWeapon()==='awp')status(`瞄准镜 ${field.toggleScopeZoom()}×`);
  if(e.code==='Space'){field?.localJump();enqueue({type:'jump'});}
  if(e.code==='KeyG')enqueue({type:'drop',slot:gunInput(view).hand});
  if(e.code==='KeyF'||e.code==='KeyC'){
    if(e.code==='KeyF'&&view.motto)enqueue({type:'motto'});
    else if(view.lootable){
      lootBusy=!view.lootable.drop;setInteraction('拾取中…');
      enqueue({type:'loot',cacheId:view.lootable.id});
    }
  }
  if(e.code==='KeyR'&&!field?.blueprint)requestReload(view);
  if(e.code==='KeyB'&&field){field.blueprint=field.blueprint?null:'shelter';firing=false;updateHints();}
  if(field?.blueprint&&(e.code==='KeyQ'||e.code==='KeyE')){field.turnBlueprint(e.code==='KeyQ'?-1:1);updateHints();}
  if(field?.blueprint&&/^Digit[123]$/.test(e.code)){field.blueprint=houses[Number(e.code.at(-1))-1];updateHints();}
  else if(/^Digit[1-5]$/.test(e.code)){
    const slot=Number(e.code.at(-1))-1;
    if(view.bag[slot]&&slot!==gunInput(view).hand){firing=false;chargeAt=0;if(field)field.aiming=false;}
    enqueue({type:'equip',slot});
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',release);
document.addEventListener('pointerlockchange',()=>{lookInput.reset();if(!document.pointerLockElement)release();});
el('world').addEventListener('mousedown',async e=>{
  if(!active()||mapOpen||!el('help').hidden||!field)return;
  if(!controls()){
    field.sound.init();
    try{await field.renderer.domElement.requestPointerLock();}
    catch{aimFallback=true;status('右键拖动观察，左键射击');}
    return;
  }
  if(mounted()){
    if(e.button===0){firing=true;enqueue({type:'stationShot'});}
    if(e.button===2)dragging=true;
    return;
  }
  if(e.button===2){
    if(view?.phase==='battle'&&me()?.hp&&currentWeapon()==='katana'&&!field.blueprint){
      field.localShot('katana');enqueue({type:'dash'});
      return;
    }
    dragging=true;field.aiming=true;return;
  }
  if(e.button!==0||view?.phase!=='battle'||!me()?.hp)return;
  const pending=gunInput(view),hand=pending.hand,held=view.bag[hand];
  if(field.blueprint){
    const anchor=field.ghostAnchor();
    enqueue({type:'build',kind:field.blueprint,x:anchor?.x,z:anchor?.z,yaw:anchor?.yaw,rot:anchor?.rot});
  }else if(held?.kind==='item'){
    enqueue({type:'trigger',slot:hand});
  }else if(held?.kind==='weapon'&&held.id==='katana'){
    chargeAt=performance.now();
  }else{
    pullTrigger(pending);
  }
});
window.addEventListener('mouseup',e=>{
  if(e.button===0){
    if(chargeAt&&view?.phase==='battle'&&me()?.hp&&currentWeapon()==='katana'&&!field?.blueprint){
      const charged=performance.now()-chargeAt>=BLADE_CHARGE_MS;
      field?.localShot('katana');
      enqueue({type:charged?'blade':'trigger'});
    }
    chargeAt=0;firing=false;
    if(token&&!inFlight)schedule(0);
  }
  if(e.button===2){dragging=false;if(field)field.aiming=false;}
});
window.addEventListener('contextmenu',e=>{if(active())e.preventDefault();});
window.addEventListener('mousemove',e=>{
  if(!field||!controls()||(!document.pointerLockElement&&!dragging))return;
  const movement=lookInput.sample(e.movementX,e.movementY);
  if(!movement)return;
  const scale=.002*field.lookScale();
  field.yaw=(field.yaw-movement.x*scale)%(Math.PI*2);
  field.pitch=Math.max(-1.48,Math.min(1.48,field.pitch-movement.y*scale));
});
if(token){
  show('entry',false);status('正在恢复房间…',0);
  loadField().then(()=>{status('');schedule(0);}).catch(()=>{reset();status('校园载入失败，请重试');});
}
