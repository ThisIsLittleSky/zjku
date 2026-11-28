import {Arena} from './arena.ts';
import {ARMS,BAG_SLOTS,BOUNDS,CACHE_COUNTS,CENTER,DURATIONS,FINALE_HOLD_MS,FINALE_MOVE_MS,FULL_THEATER,HOUSES,IDLE,LAG_COMP_MS,
  MIN_PREP_MS,PREP_MS,RADII,SUPPLIES,TEAMS,ZONE_GRACE_MS,distance,emptyBag,fillMagazine,liveWeapon,medCount,normRot,placeLabel,
  type Action,type BagSlot,type Building,type Cache,type Circle,type DeathCard,type HitEvent,type HurtEvent,
  type Input,type Member,type Phase,type Ping,type Point,type Rot,type Theater,type View,type Weapon,type Wound,type Zone} from '../src/royale/rules.ts';

function member(id:number,name:string,team:number):Member{
  return {id,name,team,...CENTER,y:200,yaw:0,hp:100,kills:0,shots:0,weapon:'knife',pick:null,ready:false};
}
function participant(id:number,name:string,team:number,now:number){
  return {state:member(id,name,team),seen:now,input:{...IDLE},bag:emptyBag(),hand:0,wood:1,
    pick:null as Point|null,notice:'',ack:0,nextShot:0,nextHeal:0,
    hits:[] as HitEvent[],hurts:[] as HurtEvent[],wounds:[] as Wound[],death:null as DeathCard|null,
    hitSeq:0,hurtSeq:0,ready:false};
}
type Player=ReturnType<typeof participant>;
function activeGun(p:Player){
  const slot=p.bag[p.hand];
  return slot?.kind==='weapon'?slot:undefined;
}
function syncWeapon(p:Player){
  p.state.weapon=liveWeapon(p.bag,p.hand);
}
function addMedkits(bag:(BagSlot|null)[],n:number){
  let left=n;
  for(const slot of bag){
    if(left<=0)break;
    if(slot?.kind==='medkit'){slot.count+=left;left=0;}
  }
  while(left>0){
    const free=bag.findIndex(s=>!s);
    if(free<0)break;
    bag[free]={kind:'medkit',count:left};left=0;
  }
  return n-left;
}
function loadWeapon(bag:(BagSlot|null)[],weapon:Weapon,ammo:number){
  if(weapon==='knife'){
    if(!bag.some(s=>s?.kind==='weapon'&&s.id==='knife')){
      const free=bag.findIndex(s=>!s);
      if(free>=0){bag[free]={kind:'weapon',id:'knife',clip:0,reserve:0};return {added:true,clip:0,reserve:0};}
    }
    return {added:false,clip:0,reserve:0};
  }
  const free=bag.findIndex(s=>!s);
  if(free<0)return {added:false,clip:0,reserve:0};
  const cap=ARMS[weapon].capacity;
  const clip=Math.min(cap,ammo);
  const reserve=Math.max(0,ammo-clip);
  bag[free]={kind:'weapon',id:weapon,clip,reserve};
  return {added:true,slot:free,clip,reserve};
}
function feedAmmo(bag:(BagSlot|null)[],weapon:Weapon,ammo:number){
  if(weapon==='knife'||ammo<=0)return 0;
  let left=ammo;
  for(const slot of bag){
    if(left<=0)break;
    if(slot?.kind==='weapon'&&slot.id===weapon){slot.reserve+=left;left=0;}
  }
  return ammo-left;
}
export class Room {
  code:string;host=0;nextId=1;phase:Phase='lobby';deadline=0;winner:number|null=null;
  players=new Map<number,Player>();zone:Zone|null=null;zoneAt=0;buildings:Building[]=[];caches:Cache[]=[];
  arena?:Arena;lastTick:number;snapshot:Uint8Array;
  theater:Theater=FULL_THEATER;pings:Ping[]=[];pingId=0;
  constructor(code:string,snapshot:Uint8Array,now:number){this.code=code;this.snapshot=snapshot;this.lastTick=now;}
  join(name:string,now:number){
    if(this.phase!=='lobby')throw Error('对局已经开始');
    if(this.players.size>=16)throw Error('房间已满');
    const counts=TEAMS.map((_,team)=>[...this.players.values()].filter(p=>p.state.team===team).length);
    const id=this.nextId++;
    this.players.set(id,participant(id,name,counts.indexOf(Math.min(...counts)),now));
    if(!this.host)this.host=id;
    return id;
  }
  leave(id:number){
    this.arena?.remove(id);this.players.delete(id);
    if(this.host===id)this.host=this.players.keys().next().value??0;
    this.settle();
  }
  dispose(){this.arena?.world.free();this.arena=undefined;}
  private settle(){
    if(this.phase!=='prepare'&&this.phase!=='battle')return;
    const teams=new Set([...this.players.values()].filter(p=>p.state.hp>0).map(p=>p.state.team));
    if(teams.size>1)return;
    this.phase='finished';this.winner=teams.values().next().value??null;
  }
  private begin(now:number){
    this.arena=new Arena(this.snapshot);
    this.theater=FULL_THEATER;this.zone=null;this.zoneAt=0;
    this.phase='prepare';this.deadline=now+PREP_MS;this.lastTick=now;
    this.pings=[];this.buildings=[];
    let i=0;
    for(const p of this.players.values()){
      p.state.x=CENTER.x+(i%4-1.5)*2;p.state.z=CENTER.z+(Math.floor(i/4)-1.5)*2;i++;
      p.pick=null;p.state.pick=null;p.ready=false;p.hits=[];p.hurts=[];p.wounds=[];p.death=null;
      p.bag=emptyBag();p.hand=0;p.wood=1;p.state.hp=100;p.state.kills=0;p.state.shots=0;syncWeapon(p);
    }
    this.caches=[];
    for(const site of FULL_THEATER.sites){
      const count=CACHE_COUNTS[site.grade];
      for(let i=0;i<count;i++){
        for(let attempt=0;attempt<40;attempt++){
          const spread=site.y?8:12;
          const atMarker=i===0&&attempt===0;
          const q=this.arena.landing(site.x+(atMarker?0:(Math.random()-.5)*spread*2),site.z+(atMarker?0:(Math.random()-.5)*spread*2),3);
          if(!q||Math.abs(q.y-site.y)>2.4||this.caches.some(c=>distance(c,q)<1.7))continue;
          this.caches.push({...q,id:this.caches.length+1,grade:site.grade});break;
        }
      }
    }
  }
  private maybeSkipPrep(now:number){
    if(this.phase!=='prepare')return;
    if([...this.players.values()].some(p=>!p.pick))return;
    const remain=this.deadline-now;
    if(remain>MIN_PREP_MS)this.deadline=now+MIN_PREP_MS;
  }
  private deploy(now:number){
    const arena=this.arena!;
    const occupied:Point[]=[];
    const roster=[...this.players.values()];
    for(const p of roster){
      const preferred=p.pick??this.caches[Math.floor(Math.random()*this.caches.length)];
      let q:Point|null=null;
      const minGap=preferred&&preferred.y>20?2.2:1.4;
      if(preferred){
        for(let i=0;i<80&&!q;i++){
          const angle=i*2.4,r=i===0?0:Math.sqrt(i)*.8;
          const spot=arena.landing(preferred.x+Math.cos(angle)*r,preferred.z+Math.sin(angle)*r,2);
          if(spot&&occupied.every(other=>distance(other,spot)>minGap))q=spot;
        }
      }
      if(!q)for(let z=148;z>=-38&&!q;z-=2){
        const spot=arena.landing(-17,z,2);
        if(spot&&occupied.every(other=>distance(other,spot)>1.4))q=spot;
      }
      if(!q)throw Error('校园缺少可用落点');
      occupied.push(q);Object.assign(p.state,q);arena.spawn(p.state.id,q);p.input={...IDLE,yaw:p.state.yaw};p.notice='';
      syncWeapon(p);arena.record(p.state.id,q,now);
    }
    arena.world.step();this.phase='battle';
    this.zone=null;this.zoneAt=now+ZONE_GRACE_MS;
  }
  private newZone(index:number,from:Circle,start:number){
    const r=RADII[index+1],limit=from.r-r;
    let target={x:from.x,z:from.z,r};
    for(let i=0;i<80;i++){
      const angle=Math.random()*2*Math.PI,travel=Math.random()**.5*limit*.95;
      const x=from.x+Math.cos(angle)*travel,z=from.z+Math.sin(angle)*travel;
      if(x<BOUNDS.west+12||x>BOUNDS.east-12||z<BOUNDS.north+12||z>BOUNDS.south-12)continue;
      const ground=this.arena!.landing(x,z,0);
      if(!ground||ground.y>1.3)continue;
      target={x,z,r};break;
    }
    const duration=DURATIONS[index]*1000;
    this.zone={index,from,target,current:{...from},warnEnd:start+duration*.6,end:start+duration};
  }
  private startFinale(now:number){
    const z=this.zone!;
    let dest={x:z.current.x,z:z.current.z};
    for(let i=0;i<60;i++){
      const angle=Math.random()*2*Math.PI,travel=8+Math.random()*18;
      const x=z.current.x+Math.cos(angle)*travel,zz=z.current.z+Math.sin(angle)*travel;
      const ground=this.arena!.landing(x,zz,0);
      if(ground&&ground.y<1.3){dest={x,z:zz};break;}
    }
    z.finale=true;z.finaleFrom={...z.current};z.finaleStart=now;
    z.from={...z.current};z.target={...dest,r:z.current.r};z.warnEnd=now;z.end=now+FINALE_MOVE_MS;
  }
  private updateZone(now:number){
    if(!this.zone){
      if(this.zoneAt&&now>=this.zoneAt)this.newZone(0,{...CENTER,r:RADII[0]},this.zoneAt);
      return;
    }
    let z=this.zone;
    while(now>=z.end&&z.index<DURATIONS.length-1){
      this.newZone(z.index+1,z.target,z.end);z=this.zone!;
    }
    if(now>=z.end&&z.index>=DURATIONS.length-1&&!z.finale){
      if(now>=z.end+FINALE_HOLD_MS)this.startFinale(now);
      else {z.current={...z.target};return;}
      z=this.zone!;
    }
    if(z.finale&&z.finaleStart!==undefined){
      const t=Math.max(0,Math.min(1,(now-z.finaleStart)/FINALE_MOVE_MS));
      for(const k of ['x','z','r'] as const)z.current[k]=z.from[k]+(z.target[k]-z.from[k])*t;
      return;
    }
    const t=Math.max(0,Math.min(1,(now-z.warnEnd)/(z.end-z.warnEnd)));
    for(const k of ['x','z','r'] as const)z.current[k]=z.from[k]+(z.target[k]-z.from[k])*t;
  }
  private kill(victim:Player,killer:Player|null,weapon:Weapon|'zone',now:number){
    const wounds=victim.wounds.slice(-8).map(w=>({source:w.source,amount:Math.round(w.amount)}));
    victim.death={
      killer:killer?killer.state.name:null,
      weapon,
      wounds:wounds.length?wounds:[{source:weapon==='zone'?'安全区':ARMS[weapon as Weapon]?.name??'伤害',amount:100}],
    };
    victim.state.hp=0;this.arena?.remove(victim.state.id);
    if(killer)killer.state.kills++;
  }
  private noteHit(attacker:Player,elim:boolean,now:number){
    const id=++attacker.hitSeq;
    attacker.hits.push({id,kind:elim?'elim':'hit',at:now});
    if(attacker.hits.length>12)attacker.hits.shift();
  }
  private noteHurt(victim:Player,source:'gun'|'zone',amount:number,from:Point|undefined,weapon:Weapon|'zone'|undefined,now:number){
    const id=++victim.hurtSeq;
    const dx=from?from.x-victim.state.x:0,dz=from?from.z-victim.state.z:0;
    victim.hurts.push({id,source,dx,dz,amount,at:now,weapon:weapon==='zone'?undefined:weapon});
    if(victim.hurts.length>12)victim.hurts.shift();
    victim.wounds.push({
      source:source==='zone'?'安全区':(weapon&&weapon!=='zone'?ARMS[weapon].name:'枪伤'),
      weapon:weapon??'zone',amount,at:now,from,
    });
    if(victim.wounds.length>16)victim.wounds.shift();
  }
  tick(now:number){
    for(const [id,p] of this.players)if(now-p.seen>45_000)this.leave(id);
    this.pings=this.pings.filter(p=>p.until>now);
    if(this.phase==='prepare'){
      this.maybeSkipPrep(now);
      if(now>=this.deadline)this.deploy(this.deadline);
    }
    if(this.phase!=='prepare'&&this.phase!=='battle'){this.lastTick=now;return;}
    if(this.phase==='battle')this.updateZone(now);
    const dt=Math.min(.1,Math.max(0,now-this.lastTick)/1000);this.lastTick=now;
    for(const [id,p] of this.players){
      const s=p.state;if(s.hp<=0)continue;
      const input=now-p.seen<=400?p.input:{...IDLE,yaw:s.yaw};s.yaw=input.yaw;
      if(this.phase==='prepare'){
        const v=5*dt/Math.max(1,Math.hypot(input.side,input.forward));
        s.x=CENTER.x+Math.max(-8,Math.min(8,s.x-CENTER.x+(Math.cos(s.yaw)*input.side-Math.sin(s.yaw)*input.forward)*v));
        s.z=CENTER.z+Math.max(-8,Math.min(8,s.z-CENTER.z-(Math.cos(s.yaw)*input.forward+Math.sin(s.yaw)*input.side)*v));
      }else{
        Object.assign(s,this.arena!.move(id,input,dt));
        this.arena!.record(id,s,now);
        if(this.zone){
          const circle=this.zone.current;
          if(Math.hypot(s.x-circle.x,s.z-circle.z)>circle.r){
            const dmg=dt*[1,2,4,8,15][Math.min(this.zone.index,4)];
            this.noteHurt(p,'zone',dmg,undefined,'zone',now);
            s.hp=Math.max(0,s.hp-dmg);
            if(!s.hp)this.kill(p,null,'zone',now);
          }
        }
      }
    }
    if(this.phase==='battle'){
      this.arena!.world.step();
      for(const p of this.players.values())if(p.state.hp>0&&p.input.fire&&now-p.seen<=400)this.fire(p,now);
      this.settle();
    }
  }
  private fire(p:Player,now:number){
    if(now<p.nextShot)return;
    const gun=activeGun(p);
    if(gun&&gun.id!=='knife'&&gun.clip<=0){
      if(fillMagazine(gun)){p.notice='已换弹';syncWeapon(p);}
    }
    const s=p.state,weapon=liveWeapon(p.bag,p.hand),stats=ARMS[weapon];
    if(weapon!=='knife'){
      const slot=activeGun(p);
      if(!slot||slot.clip<=0)return;
      slot.clip--;
    }
    p.nextShot=now+stats.delay;s.shots++;
    syncWeapon(p);
    const rewind=Math.min(LAG_COMP_MS,Math.max(0,now-p.seen));
    const target=this.arena!.aim(s.id,s,p.input,stats.range,now,rewind);
    const enemy=target===undefined?undefined:this.players.get(target);
    if(!enemy||enemy.state.team===s.team||enemy.state.hp<=0)return;
    const dmg=stats.damage;
    enemy.state.hp=Math.max(0,enemy.state.hp-dmg);
    this.noteHurt(enemy,'gun',dmg,s,weapon,now);
    this.noteHit(p,!enemy.state.hp,now);
    p.notice=enemy.state.hp?'命中':'已淘汰 '+enemy.state.name;
    if(!enemy.state.hp)this.kill(enemy,p,weapon,now);
  }
  act(id:number,action:Action,now:number){
    const p=this.players.get(id)!,s=p.state;
    if(action.type==='lobby'&&this.phase==='finished'&&id===this.host){
      this.dispose();this.phase='lobby';this.winner=null;this.zone=null;this.zoneAt=0;this.buildings=[];this.caches=[];this.pings=[];
      this.theater=FULL_THEATER;
      for(const [key,old] of this.players)this.players.set(key,{...participant(key,old.state.name,old.state.team,old.seen),ack:old.ack});
      return;
    }
    if(action.type==='ready'&&this.phase==='finished'){p.ready=true;p.notice='已准备再来一局';return;}
    if(this.phase==='lobby'){
      if(action.type==='team'&&Number.isInteger(action.team)&&TEAMS[action.team]){
        if([...this.players.values()].filter(q=>q.state.team===action.team&&q!==p).length>=4){p.notice='该队已满';return;}
        s.team=action.team;p.notice='';
      }
      if(action.type==='start'&&id===this.host){
        if(new Set([...this.players.values()].map(q=>q.state.team)).size<2){p.notice='至少需要两支队伍';return;}
        this.begin(now);
      }
      return;
    }
    if(this.phase==='prepare'&&action.type==='pick'&&now<this.deadline){
      const q=this.arena!.landing(action.x,action.z);
      if(q){p.pick=q;s.pick=q;}
      p.notice=q?'已确认落点':'这里无法安全落地，请选空地或 A/B 楼顶';
      this.maybeSkipPrep(now);
      return;
    }
    if(action.type==='ping'&&(this.phase==='prepare'||this.phase==='battle')){
      const y=action.y??s.y;
      const label=placeLabel({x:action.x,y,z:action.z});
      this.pings.push({
        id:++this.pingId,team:s.team,x:action.x,y,z:action.z,
        danger:!!action.danger,label:(action.danger?'危险 · ':'')+label,
        until:now+(action.danger?8_000:20_000),
      });
      if(this.pings.length>40)this.pings.shift();
      p.notice=action.danger?`危险标记 · ${label}`:`标记 · ${label}`;
      return;
    }
    if(this.phase!=='battle'||s.hp<=0)return;
    if(action.type==='jump')this.arena!.jump(id);
    if(action.type==='trigger'){this.fire(p,now);this.settle();}
    if(action.type==='reload'){
      const gun=activeGun(p);
      if(!gun||gun.id==='knife'){p.notice='当前没有可换弹的枪';return;}
      if(!fillMagazine(gun)){p.notice=gun.reserve<=0?'没有备弹':gun.clip>=ARMS[gun.id].capacity?'弹匣已满':'无法换弹';return;}
      syncWeapon(p);p.notice='已换弹';
    }
    if(action.type==='equip'&&Number.isInteger(action.slot)&&action.slot>=0&&action.slot<BAG_SLOTS){
      const slot=p.bag[action.slot];
      if(!slot){p.notice='空格子';return;}
      if(slot.kind==='medkit'){p.notice='医疗包请按 H 使用';return;}
      p.hand=action.slot;syncWeapon(p);p.notice=`已装备 ${ARMS[slot.id].name}`;
    }
    if(action.type==='heal'){
      const med=p.bag.findIndex(slot=>slot?.kind==='medkit'&&slot.count>0);
      if(med<0){p.notice='没有医疗包';return;}
      if(s.hp>=100){p.notice='生命已满';return;}
      if(now<p.nextHeal){p.notice=`医疗冷却剩余 ${Math.ceil((p.nextHeal-now)/1000)} 秒`;return;}
      const kit=p.bag[med] as Extract<BagSlot,{kind:'medkit'}>;
      kit.count--;if(kit.count<=0)p.bag[med]=null;
      s.hp=Math.min(100,s.hp+40);p.nextHeal=now+3000;p.notice='已使用医疗包';
    }
    if(action.type==='loot'){
      const wanted=typeof action.cacheId==='number'?this.caches.find(c=>c.id===action.cacheId):undefined;
      if(typeof action.cacheId==='number'){
        if(!wanted){p.notice='已被领取';return;}
        if(distance(wanted,p.state)>4||!this.arena!.canReach(p.state.id,p.state,wanted)){
          p.notice='请靠近可见的物资箱';return;
        }
      }
      const c=wanted??this.lootTarget(p);
      if(!c){p.notice='请靠近可见的物资箱';return;}
      const pack=SUPPLIES[c.grade];
      const parts:string[]=[];
      const kept=p.bag.filter(slot=>slot?.kind==='weapon').map(slot=>(slot as Extract<BagSlot,{kind:'weapon'}>).id);
      const best=kept.length?kept.reduce((a,b)=>Object.keys(ARMS).indexOf(a)>=Object.keys(ARMS).indexOf(b)?a:b):'knife';
      if(pack.wood){p.wood+=pack.wood;parts.push(`建材 +${pack.wood}`);}
      if(pack.meds){
        const got=addMedkits(p.bag,pack.meds);
        if(got)parts.push(`医疗包 +${got}`);
        else parts.push('医疗包未领取（背包已满）');
      }
      if(pack.weapon==='knife'){
        const knife=loadWeapon(p.bag,'knife',0);
        if(knife.added)parts.push('匕首');
        if(pack.ammo){
          if(best!=='knife'){
            const n=feedAmmo(p.bag,best,pack.ammo);
            if(n)parts.push(`弹药 +${n}`);
          }else parts.push('弹药未领取（无可装弹枪械）');
        }
      }else{
        const loaded=loadWeapon(p.bag,pack.weapon,pack.ammo);
        if(loaded.added&&loaded.slot!==undefined){
          p.hand=loaded.slot;syncWeapon(p);
          parts.push(`${ARMS[pack.weapon].name} · 弹匣 ${loaded.clip} / 备弹 ${loaded.reserve}`);
        }else{
          const fed=feedAmmo(p.bag,pack.weapon,pack.ammo);
          if(fed)parts.push(`保留 ${ARMS[best].name}，弹药 +${fed}`);
          else if(best!=='knife')parts.push(`保留 ${ARMS[best].name}，未领取 ${ARMS[pack.weapon].name}（背包已满）`);
          else parts.push(`未领取 ${ARMS[pack.weapon].name}（背包已满）`);
        }
      }
      this.caches=this.caches.filter(q=>q!==c);
      p.notice=parts.length?`已领取 ${c.grade} 级物资 · ${parts.join(' · ')}`:`已领取 ${c.grade} 级物资`;
    }
    if(action.type==='build'&&Object.hasOwn(HOUSES,action.kind)){
      const kind=action.kind,rot=normRot(action.rot??0);
      const yaw=typeof action.yaw==='number'?action.yaw:p.input.yaw;
      const reason=this.buildReason(p,kind,yaw,rot,action);
      if(reason){p.notice=reason;return;}
      const q=typeof action.x==='number'&&typeof action.z==='number'
        ?this.arena!.landing(action.x,action.z,1)??this.arena!.plot(s,yaw,kind,rot)
        :this.arena!.plot(s,yaw,kind,rot);
      if(!q){p.notice='前方八米需要平整空地，请避开建筑和玩家';return;}
      const plan=HOUSES[kind];
      if(this.caches.some(c=>Math.abs(c.x-q.x)<plan.w/2+1&&Math.abs(c.z-q.z)<plan.d/2+1&&Math.abs(c.y-q.y)<4)){
        p.notice='落点与物资箱重叠，请换个位置';return;
      }
      const b:Building={...q,id:this.buildings.length+1,kind,owner:id,born:now,rot:rot as Rot};
      this.arena!.construct(b);this.buildings.push(b);p.wood-=plan.cost;p.notice='已建造'+plan.name;
    }
  }
  private lootTarget(p:Player){
    if(this.phase!=='battle'||p.state.hp<=0||!this.arena)return null;
    const nearby=this.caches.filter(c=>distance(c,p.state)<=4).sort((a,b)=>distance(a,p.state)-distance(b,p.state));
    return nearby.find(item=>this.arena!.canReach(p.state.id,p.state,item))??null;
  }
  private buildReason(p:Player,kind:keyof typeof HOUSES,yaw=p.input.yaw,rot:Rot=0,action?:Extract<Action,{type:'build'}>){
    if(this.phase!=='battle'||p.state.hp<=0||!this.arena)return '现在无法建造';
    const plan=HOUSES[kind];
    if(p.wood<plan.cost)return `建材不足（需要 ${plan.cost}，现有 ${p.wood}）`;
    if(this.buildings.filter(b=>b.owner===p.state.id).length>=3)return '每人最多建造三座';
    const q=typeof action?.x==='number'&&typeof action.z==='number'
      ?this.arena.landing(action.x,action.z,1)
      :this.arena.plot(p.state,yaw,kind,rot);
    if(!q)return '前方八米需要平整空地，请避开建筑和玩家';
    if(this.caches.some(c=>Math.abs(c.x-q.x)<plan.w/2+1&&Math.abs(c.z-q.z)<plan.d/2+1&&Math.abs(c.y-q.y)<4)){
      return '落点与物资箱重叠，请换个位置';
    }
    return null;
  }
  private buildable(p:Player){
    return Object.fromEntries((Object.keys(HOUSES) as (keyof typeof HOUSES)[]).map(kind=>[kind,this.buildReason(p,kind)])) as View['buildable'];
  }
  view(id:number,now:number):View{
    const p=this.players.get(id)!;
    const gun=activeGun(p);
    syncWeapon(p);
    const hits=p.hits.splice(0,p.hits.length);
    const hurts=p.hurts.splice(0,p.hurts.length);
    const mates=new Set([...this.players.values()].filter(q=>q.state.team===p.state.team).map(q=>q.state.id));
    return {code:this.code,host:this.host,self:id,phase:this.phase,now,deadline:this.deadline,winner:this.winner,
      players:[...this.players.values()].map(q=>{
        const shown=liveWeapon(q.bag,q.hand);
        const base=shown===q.state.weapon?{...q.state}:{...q.state,weapon:shown};
        const sharePick=this.phase==='prepare'&&mates.has(q.state.id);
        return {...base,pick:sharePick?q.pick:q.state.id===id?q.pick:null,ready:q.ready};
      }),zone:this.zone,caches:this.caches,buildings:this.buildings,
      bag:p.bag.map(slot=>slot?{...slot}:null),hand:p.hand,
      wood:p.wood,meds:medCount(p.bag),ammo:gun&&gun.id!=='knife'?gun.clip:0,reserve:gun&&gun.id!=='knife'?gun.reserve:0,
      healAt:p.nextHeal,built:this.buildings.filter(b=>b.owner===id).length,
      pick:p.pick,lootable:this.lootTarget(p),buildable:this.buildable(p),notice:p.notice,ack:p.ack,
      hits,hurts,pings:this.pings.filter(ping=>ping.team===p.state.team||!ping.danger),
      theater:this.theater,zoneAt:this.zone?0:this.zoneAt,death:p.state.hp<=0?p.death:null,ready:p.ready};
  }
}
