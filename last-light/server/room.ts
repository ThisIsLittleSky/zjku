import {EMPLACEMENT,clampPitch,seatEye,newBelt,advanceBelt,spendRound} from '../src/emplacement.ts';
import {Arena} from './arena.ts';
import {WEAPONS} from '../src/state.ts';
import {ARMS,BAG_SLOTS,BLADE_DASH_RANGE,BLADE_WAVE_DAMAGE,BLADE_WAVE_RANGE,BLADE_WAVE_WIDTH,BOUNDS,CACHE_COUNTS,CONSUMABLES,CENTER,DURATIONS,FINALE_HOLD_MS,FINALE_MOVE_MS,FULL_THEATER,HOUSES,IDLE,LAG_COMP_MS,
  MIN_PREP_MS,MOTTO_MEDKITS,PREP_MS,RADII,SEMI_TRIGGER_BUFFER_MS,STAMINA_DRAIN,STAMINA_MAX,STAMINA_REGEN,SUPPLIES,TEAMS,ZONE_GRACE_MS,distance,emptyBag,fillMagazine,
  holdingItem,isAutomatic,isGun,liveWeapon,medCount,nearMotto,normRot,placeLabel,randomCharacter,
  type Action,type BagSlot,type Building,type Cache,type Circle,type ConsumableId,type DeathCard,type HitEvent,type HurtEvent,
  type Input,type Member,type Phase,type Ping,type Point,type Rot,type ShotEvent,type Theater,type View,type Weapon,type DamageWeapon,type Wound,type Zone} from '../src/royale/rules.ts';

const INPUT_TIMEOUT_MS=400;

function member(id:number,name:string,team:number):Member{
  return {id,name,team,...CENTER,y:200,yaw:0,hp:100,kills:0,shots:0,weapon:'knife',character:randomCharacter(),
    stamina:STAMINA_MAX,maxStamina:STAMINA_MAX,pick:null,ready:false,aim:false,airborne:false,sprinting:false,blocked:false,reload:null,heldItem:null,hand:0};
}
function participant(id:number,name:string,team:number,now:number){
  return {state:member(id,name,team),seen:now,input:{...IDLE},bag:emptyBag(),hand:0,wood:1,
    pick:null as Point|null,notice:'',ack:0,nextShot:0,nextHeal:0,sprintLocked:false,relicTaken:false,
    hits:[] as HitEvent[],hurts:[] as HurtEvent[],wounds:[] as Wound[],death:null as DeathCard|null,
    semiTrigger:null as {at:number;hand:number;aim:Input;seq?:number}|null,
    damageDealt:0,survivalMs:0,hitSeq:0,hurtSeq:0,ready:false,reload:null as Member['reload'],blocked:false};
}
type Player=ReturnType<typeof participant>;
function activeGun(p:Player){
  const slot=p.bag[p.hand];
  return slot?.kind==='weapon'?slot:undefined;
}
function syncWeapon(p:Player){
  p.state.weapon=liveWeapon(p.bag,p.hand);
}
function switchHand(p:Player,slot:number){
  if(p.hand!==slot){p.reload=null;p.semiTrigger=null;p.hand=slot;p.input.fire=false;p.state.aim=false;p.blocked=false;}
  syncWeapon(p);
}
function addItems(bag:(BagSlot|null)[],id:ConsumableId,n:number){
  let left=n;
  for(const slot of bag){
    if(left<=0)break;
    if(slot?.kind==='item'&&slot.id===id){slot.count+=left;left=0;}
  }
  while(left>0){
    const free=bag.findIndex(s=>!s);
    if(free<0)break;
    bag[free]={kind:'item',id,count:left};left=0;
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
  theater:Theater=FULL_THEATER;pings:Ping[]=[];pingId=0;shotSeq=0;shots:ShotEvent[]=[];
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
  private station={owner:null as number|null,yaw:0,pitch:0,lastFire:-Infinity,...newBelt()};
  private returnSpot?:Point;
  private nearStation(p:Player){
    const s=p.state;
    return this.phase==='battle'&&s.hp>0&&Math.abs(s.y-.36)<1.25&&
      Math.hypot(s.x-EMPLACEMENT.x,s.z-EMPLACEMENT.z)<3.6&&
      this.arena!.canReach(s.id,s,EMPLACEMENT);
  }
  private releaseStation(id:number){
    if(this.station.owner!==id)return;
    this.station.owner=null;this.station.lastFire=-Infinity;
    const p=this.players.get(id);
    const spot=this.returnSpot;this.returnSpot=undefined;
    if(!p)return;
    p.input.fire=false;
    if(p.state.hp>0&&this.arena?.actors.has(id)){
      const exit=(spot&&this.arena.landing(spot.x,spot.z,0))??this.arena.landing(EMPLACEMENT.x,EMPLACEMENT.z+2.4,2);
      if(exit){this.arena.reposition(id,exit);Object.assign(p.state,exit);}
    }
  }
  private deployedAt=0;
  private dropId=0;
  private scores=new Map<number,{team:number;rank:number;kills:number}>();
  private recordExit(player:Player){
    if(this.phase!=='battle'&&this.phase!=='prepare')return;
    const team=player.state.team,score=this.scores.get(team);
    if(!score||score.rank)return;
    if([...this.players.values()].some(p=>p!==player&&p.state.team===team&&p.state.hp>0))return;
    score.rank=[...this.scores.values()].filter(t=>!t.rank).length;
  }
  leave(id:number){
    this.releaseStation(id);
    const leaving=this.players.get(id);
    if(leaving)this.recordExit(leaving);
    this.arena?.remove(id);this.players.delete(id);
    if(this.host===id)this.host=this.players.keys().next().value??0;
    this.settle();
  }
  dispose(){this.arena?.world.free();this.arena=undefined;}
  private settle(now=this.lastTick){
    if(this.phase!=='prepare'&&this.phase!=='battle')return;
    const teams=new Set([...this.players.values()].filter(p=>p.state.hp>0).map(p=>p.state.team));
    if(teams.size>1)return;
    for(const p of this.players.values())if(p.state.hp>0)p.survivalMs=this.deployedAt?Math.max(0,now-this.deployedAt):0;
    if(this.station.owner!==null)this.releaseStation(this.station.owner);
    this.phase='finished';this.winner=teams.values().next().value??null;
    if(this.winner!==null)this.scores.get(this.winner)!.rank=1;
  }
  private begin(now:number){
    this.station={owner:null,yaw:0,pitch:0,lastFire:-Infinity,...newBelt()};
    this.scores.clear();
    this.arena=new Arena(this.snapshot);
    this.theater=FULL_THEATER;this.zone=null;this.zoneAt=0;
    this.phase='prepare';this.deadline=now+PREP_MS;this.lastTick=now;
    this.pings=[];this.buildings=[];this.shots=[];
    let i=0;
    for(const p of this.players.values()){
      p.state.x=CENTER.x+(i%4-1.5)*2;p.state.z=CENTER.z+(Math.floor(i/4)-1.5)*2;i++;
      p.pick=null;p.state.pick=null;p.ready=false;p.hits=[];p.hurts=[];p.wounds=[];p.death=null;
      p.bag=emptyBag();p.hand=0;p.wood=1;p.state.hp=100;p.state.kills=0;p.state.shots=0;
      this.scores.set(p.state.team,{team:p.state.team,rank:0,kills:0});p.state.maxStamina=STAMINA_MAX;p.state.stamina=STAMINA_MAX;
      p.sprintLocked=false;p.relicTaken=false;syncWeapon(p);
      p.reload=null;p.semiTrigger=null;p.nextShot=0;p.input={...IDLE};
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
    arena.world.step();this.phase='battle';this.deployedAt=now;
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
  private kill(victim:Player,killer:Player|null,weapon:DamageWeapon|'zone',now:number){
    this.releaseStation(victim.state.id);
    victim.survivalMs=Math.max(0,now-this.deployedAt);
    victim.reload=null;victim.semiTrigger=null;
    const wounds=victim.wounds.slice(-8).map(w=>({source:w.source,amount:Math.round(w.amount)}));
    victim.death={
      killer:killer?killer.state.name:null,
      weapon,
      wounds:wounds.length?wounds:[{source:weapon==='zone'?'安全区':ARMS[weapon]?.name??'伤害',amount:100}],
    };
    this.recordExit(victim);victim.state.hp=0;this.arena?.remove(victim.state.id);
    if(killer){
      const hit=killer.hits.at(-1);
      if(hit?.kind==='elim'&&weapon!=='zone'){hit.target=victim.state.name;hit.method=weapon;}
      killer.state.kills++;this.scores.get(killer.state.team)!.kills++;}
  }
  private noteHit(attacker:Player,elim:boolean,now:number){
    const id=++attacker.hitSeq;
    attacker.hits.push({id,kind:elim?'elim':'hit',at:now});
    if(attacker.hits.length>12)attacker.hits.shift();
  }
  private noteHurt(victim:Player,source:'gun'|'zone',amount:number,from:Point|undefined,weapon:DamageWeapon|'zone'|undefined,now:number){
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
    const operator=this.station.owner===null?undefined:this.players.get(this.station.owner);
    if(operator&&now-operator.seen>3000)this.releaseStation(operator.state.id);
    advanceBelt(this.station,dt,!!operator&&operator.input.fire&&now-operator.seen<=INPUT_TIMEOUT_MS);
    for(const [id,p] of this.players){
      const s=p.state;if(s.hp<=0)continue;
      const input=now-p.seen<=INPUT_TIMEOUT_MS?p.input:{...IDLE,yaw:s.yaw};s.yaw=input.yaw;
      s.airborne=false;s.sprinting=false;
      if(this.phase==='prepare'){
        const v=5*dt/Math.max(1,Math.hypot(input.side,input.forward));
        s.x=CENTER.x+Math.max(-8,Math.min(8,s.x-CENTER.x+(Math.cos(s.yaw)*input.side-Math.sin(s.yaw)*input.forward)*v));
        s.z=CENTER.z+Math.max(-8,Math.min(8,s.z-CENTER.z-(Math.cos(s.yaw)*input.forward+Math.sin(s.yaw)*input.side)*v));
      }else{
        if(s.stamina<=s.maxStamina*.06)p.sprintLocked=true;
        if(p.sprintLocked&&s.stamina>=s.maxStamina*.22)p.sprintLocked=false;
        const moving=Math.hypot(input.forward,input.side)>0;
        const sprint=!!input.sprint&&!!input.forward&&input.forward>0&&moving&&!p.sprintLocked&&s.stamina>1;
        const mounted=this.station.owner===id;
        const drive={...input,sprint};s.sprinting=!mounted&&sprint;
        s.stamina=Math.max(0,Math.min(s.maxStamina,s.stamina+dt*(s.sprinting?-STAMINA_DRAIN:STAMINA_REGEN)));
        if(mounted){
          this.station.yaw=s.yaw;
          if(now-p.seen<=INPUT_TIMEOUT_MS)this.station.pitch=clampPitch(input.pitch);
        }else Object.assign(s,this.arena!.move(id,drive,dt));
        s.airborne=!this.arena!.grounded(id);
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
      for(const p of this.players.values())if(p.state.hp>0){
        if(this.station.owner===p.state.id){
          if(now-p.seen<=INPUT_TIMEOUT_MS&&p.input.fire)this.stationShot(p,now);
          continue;
        }
        this.finishReload(p,now);
        const pending=p.semiTrigger;
        if(pending){
          if(now-pending.at>INPUT_TIMEOUT_MS||pending.hand!==p.hand||p.reload)p.semiTrigger=null;
          else if(now>=p.nextShot){
            p.semiTrigger=null;
            const gun=activeGun(p);
            if(gun&&isGun(gun.id)&&gun.clip>0)this.fire(p,now,pending.seq,pending.aim);
          }
        }
        const slot=activeGun(p),armed=!!slot&&isGun(slot.id);
        p.blocked=armed&&this.arena!.muzzleBlocked(p.state.id,p.state,p.input.yaw,p.input.pitch);
        const fresh=now-p.seen<=INPUT_TIMEOUT_MS;
        p.state.aim=armed&&fresh&&p.input.aim&&!p.state.sprinting&&!p.state.airborne&&!p.reload&&!p.blocked;
        if(slot&&isAutomatic(slot.id)&&fresh&&p.input.fire)this.fire(p,now);
      }
      this.settle(now);
    }
  }
  private finishReload(p:Player,now:number){
    const r=p.reload;if(!r||now<r.end)return;
    const slot=p.bag[r.slot];
    if(slot?.kind==='weapon'&&slot.id===r.weapon)fillMagazine(slot);
    p.reload=null;syncWeapon(p);p.notice='换弹完成';
  }
  private startReload(p:Player,now:number,automatic=false){
    const gun=activeGun(p);if(!gun||!isGun(gun.id))return false;
    if(gun.clip>=ARMS[gun.id].capacity||gun.reserve<=0)return false;
    p.semiTrigger=null;
    p.reload={slot:p.hand,weapon:gun.id,start:now,end:now+WEAPONS[gun.id].reload*1000};
    p.notice=automatic?'空仓，正在换弹':'正在换弹';p.state.aim=false;return true;
  }
  private fire(p:Player,now:number,actionSeq?:number,aim=p.input){
    if(now<p.nextShot||p.reload)return;
    const gun=activeGun(p);
    if(!gun)return;
    const s=p.state,weapon=liveWeapon(p.bag,p.hand),stats=ARMS[weapon];
    if(isGun(weapon)){
      const sprinting=p.input.sprint&&p.input.forward>0&&!p.sprintLocked&&s.stamina>1;
      p.blocked=this.arena!.muzzleBlocked(s.id,s,aim.yaw,aim.pitch);
      if(sprinting||p.blocked)return;
      if(gun.clip<=0){this.startReload(p,now,true);return;}
      gun.clip--;
    }
    p.nextShot=now+stats.delay;s.shots++;
    syncWeapon(p);
    this.resolveHit(p,weapon,now,aim,actionSeq);
  }
  private stationShot(p:Player,now:number){
    const station=this.station;
    if(station.owner!==p.state.id||!spendRound(station))return;
    station.lastFire=now;
    station.yaw=p.input.yaw;station.pitch=clampPitch(p.input.pitch);
    p.state.shots++;
    this.resolveHit(p,'minigun',now,{...p.input,pitch:station.pitch});
  }
  private resolveHit(p:Player,weapon:DamageWeapon,now:number,aim:Input,actionSeq?:number){
    const s=p.state,stats=ARMS[weapon];
    const origin=weapon==='minigun'?seatEye(aim.yaw,aim.pitch):{x:s.x,y:s.y+1.52,z:s.z};
    const rewind=Math.min(LAG_COMP_MS,Math.max(0,now-p.seen));
    const result=this.arena!.aimResult(s.id,s,aim,stats.range,now,rewind,origin),target=result.target;
    const enemy=target===undefined?undefined:this.players.get(target);
    const shot:ShotEvent|undefined=weapon==='minigun'||isGun(weapon)?{id:++this.shotSeq,shooter:s.id,at:now,weapon,slot:weapon==='minigun'?-1:p.hand,origin,impact:result.impact,
      kind:result.blocked?'wall':'miss',normal:result.blocked?result.normal:undefined,actionSeq}:undefined;
    if(shot){this.shots.push(shot);if(this.shots.length>128)this.shots.shift();}
    if(!enemy||enemy.state.team===s.team||enemy.state.hp<=0)return;
    const dmg=stats.damage;
    p.damageDealt+=Math.min(enemy.state.hp,dmg);
    enemy.state.hp=Math.max(0,enemy.state.hp-dmg);
    this.noteHurt(enemy,'gun',dmg,s,weapon,now);
    this.noteHit(p,!enemy.state.hp,now);
    p.notice=enemy.state.hp?'命中':'已淘汰 '+enemy.state.name;
    if(shot)shot.kind=enemy.state.hp?'hit':'elim';
    if(!enemy.state.hp)this.kill(enemy,p,weapon,now);
  }
  private blade(p:Player,now:number){
    if(now<p.nextShot)return;
    if(liveWeapon(p.bag,p.hand)!=='katana'){p.notice='需要手持龙纹武士刀';return;}
    const s=p.state,stats=ARMS.katana;
    p.nextShot=now+stats.delay;s.shots++;
    const yaw=p.input.yaw,fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    let hits=0;
    for(const enemy of this.players.values()){
      if(enemy===p||enemy.state.team===s.team||enemy.state.hp<=0)continue;
      const dx=enemy.state.x-s.x,dz=enemy.state.z-s.z,dy=enemy.state.y-s.y;
      const forward=dx*fx+dz*fz;
      if(forward<=.4||forward>BLADE_WAVE_RANGE||Math.abs(dy)>3.6)continue;
      if(Math.abs(dx*(-fz)+dz*fx)>BLADE_WAVE_WIDTH)continue;
      if(!this.arena!.canReach(s.id,s,enemy.state))continue;
      const dmg=BLADE_WAVE_DAMAGE;
      p.damageDealt+=Math.min(enemy.state.hp,dmg);
      enemy.state.hp=Math.max(0,enemy.state.hp-dmg);
      this.noteHurt(enemy,'gun',dmg,s,'katana',now);
      this.noteHit(p,!enemy.state.hp,now);
      hits++;
      if(!enemy.state.hp)this.kill(enemy,p,'katana',now);
    }
    p.notice=hits?`剑气命中 ${hits}`:'剑气掠过';
    this.settle(now);
  }
  private dash(p:Player,now:number){
    if(now<p.nextShot)return;
    if(liveWeapon(p.bag,p.hand)!=='katana'){p.notice='需要手持龙纹武士刀';return;}
    p.nextShot=now+220;
    const pose=this.arena!.dash(p.state.id,p.input.yaw,BLADE_DASH_RANGE);
    if(pose){Object.assign(p.state,pose);this.arena!.record(p.state.id,pose,now);}
    p.notice='刀意突进';
  }
  act(id:number,action:Action,now:number,seq?:number){
    const p=this.players.get(id)!,s=p.state;
    if(action.type==='lobby'&&this.phase==='finished'&&id===this.host){
      this.dispose();this.deployedAt=0;this.phase='lobby';this.winner=null;this.zone=null;this.zoneAt=0;this.buildings=[];this.caches=[];this.pings=[];
      this.theater=FULL_THEATER;
      for(const [key,old] of this.players)this.players.set(key,{...participant(key,old.state.name,old.state.team,old.seen),ack:old.ack});
      return;
    }
    if(action.type==='ready'&&this.phase==='finished'){p.ready=true;p.notice='已准备再来一局';return;}
    if(this.phase==='lobby'){
      if(action.type==='ready'){p.ready=!p.ready;return;}
      if(action.type==='team'&&Number.isInteger(action.team)&&TEAMS[action.team]){
        if([...this.players.values()].filter(q=>q.state.team===action.team&&q!==p).length>=4){p.notice='该队已满';return;}
        s.team=action.team;p.ready=false;p.notice='';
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
    if(action.type==='mount'){
      if(this.station.owner!==null){p.notice='机位已被占用';return;}
      if(!this.nearStation(p)){p.notice='请靠近操场中央的加特林';return;}
      Object.assign(this.station,{owner:id,yaw:p.input.yaw,pitch:clampPitch(p.input.pitch)});
      const feet={x:EMPLACEMENT.x,y:.38,z:EMPLACEMENT.z};
      if(distance(s,feet)>1.5)this.returnSpot={x:s.x,y:s.y,z:s.z};
      this.arena!.reposition(id,feet);Object.assign(s,feet,{aim:false,sprinting:false,airborne:false});
      p.reload=null;p.semiTrigger=null;p.input.fire=false;p.blocked=false;
      p.notice='已使用加特林 · F 离开';return;
    }
    if(action.type==='dismount'){
      if(this.station.owner===id){this.releaseStation(id);p.notice='已离开加特林';}
      return;
    }
    if(action.type==='stationShot'){
      this.stationShot(p,now);this.settle(now);return;
    }
    if(this.station.owner===id)return;
    this.finishReload(p,now);
    if((action.type==='trigger'||action.type==='reload')&&action.slot!==undefined&&action.slot!==p.hand)return;
    if(action.type==='jump')this.arena!.jump(id);
    if(action.type==='trigger'){
      if(holdingItem(p.bag,p.hand))this.useHeld(p,now);
      else {
        // The first accepted click owns the next shot, even if a second click arrives before the tick.
        if(p.semiTrigger&&now-p.semiTrigger.at<=INPUT_TIMEOUT_MS)return;
        p.semiTrigger=null;
        const aim={...p.input};
        if(typeof action.yaw==='number'&&Number.isFinite(action.yaw))aim.yaw=action.yaw%(2*Math.PI);
        if(typeof action.pitch==='number'&&Number.isFinite(action.pitch))aim.pitch=Math.max(-1.52,Math.min(1.52,action.pitch));
        const gun=activeGun(p),remaining=p.nextShot-now;
        if(gun&&isGun(gun.id)&&!isAutomatic(gun.id)&&gun.clip>0&&!p.reload&&remaining>0&&remaining<=SEMI_TRIGGER_BUFFER_MS){
          p.semiTrigger={at:now,hand:p.hand,aim,seq};
        }else this.fire(p,now,seq,aim);
        this.settle(now);
      }
    }
    if(action.type==='blade')this.blade(p,now);
    if(action.type==='dash')this.dash(p,now);
    if(action.type==='motto')this.claimMotto(p);
    if(action.type==='reload'){
      const gun=activeGun(p);
      if(!gun||!ARMS[gun.id].capacity){p.notice='当前没有可换弹的枪';return;}
      if(p.reload){p.notice='正在换弹';return;}
      if(!this.startReload(p,now)){p.notice=gun.reserve<=0?'没有备弹':gun.clip>=ARMS[gun.id].capacity?'弹匣已满':'无法换弹';return;}
    }
    if(action.type==='drop'||action.type==='consume'){
      const i=action.slot;
      if(!Number.isInteger(i)||i<0||i>=BAG_SLOTS)return;
      const slot=p.bag[i];
      if(!slot){p.notice='当前格为空';return;}
      if(action.type==='consume'){
        if(slot.kind!=='item')return;
        switchHand(p,i);this.useHeld(p,now);return;
      }
      if(slot.id==='knife'){p.notice='初始装备不能丢弃';return;}
      if(s.airborne){p.notice='落地后才能丢弃';return;}
      this.caches.push({id:--this.dropId,grade:'D',x:s.x,y:s.y,z:s.z,drop:slot});
      p.bag[i]=null;
      if(p.hand===i){
        const next=p.bag.findIndex(item=>item?.id==='knife');
        switchHand(p,next<0?i:next);
      }
      p.notice='已丢弃整格';return;
    }
    if(action.type==='swap'){
      const {from,to}=action;
      if(![from,to].every(n=>Number.isInteger(n)&&n>=0&&n<BAG_SLOTS)||from===to||!p.bag[from])return;
      [p.bag[from],p.bag[to]]=[p.bag[to],p.bag[from]];
      if(p.hand===from||p.hand===to)switchHand(p,p.hand===from?to:from);
      p.notice='已整理背包';
      return;
    }
    if(action.type==='equip'&&Number.isInteger(action.slot)&&action.slot>=0&&action.slot<BAG_SLOTS){
      const slot=p.bag[action.slot];
      if(!slot){p.notice='空格子';return;}
      switchHand(p,action.slot);
      p.notice=slot.kind==='item'
        ?`已拿起 ${CONSUMABLES[slot.id].name} · 左键使用`
        :`已装备 ${ARMS[slot.id].name}`;
    }
    if(action.type==='loot'){
      const wanted=typeof action.cacheId==='number'?this.caches.find(c=>c.id===action.cacheId):undefined;
      if(typeof action.cacheId==='number'){
        if(!wanted){p.notice='已被领取';return;}
        if(distance(wanted,p.state)>4||!this.arena!.canReach(p.state.id,p.state,wanted)){
          p.notice='请靠近可见的物资箱';return;
        }
      }
      const c=wanted??this.reachableCaches(p)[0];
      if(!c){p.notice='请靠近可见的物资箱';return;}
      if(c.drop){
        const drop=c.drop;
        if(drop.kind==='item'){
          if(!addItems(p.bag,drop.id,drop.count)){p.notice='背包已满';return;}
        }else{
          const empty=p.bag.indexOf(null);
          if(empty<0){p.notice='背包已满';return;}
          p.bag[empty]={...drop};
        }
        this.caches=this.caches.filter(q=>q!==c);
        p.notice='已领取 '+(drop.kind==='item'?CONSUMABLES[drop.id].name:ARMS[drop.id].name);
        return;
      }
      const pack=SUPPLIES[c.grade];
      const parts:string[]=[];
      const kept=p.bag.filter(slot=>slot?.kind==='weapon').map(slot=>(slot as Extract<BagSlot,{kind:'weapon'}>).id);
      const best=kept.length?kept.reduce((a,b)=>Object.keys(ARMS).indexOf(a)>=Object.keys(ARMS).indexOf(b)?a:b):'knife';
      if(pack.wood){p.wood+=pack.wood;parts.push(`建材 +${pack.wood}`);}
      if(pack.meds){
        const got=addItems(p.bag,'medkit',pack.meds);
        if(got)parts.push(`医疗包 +${got}`);
        else parts.push('医疗包未领取（背包已满）');
      }
      if(pack.burger){
        const got=addItems(p.bag,'food-burger',pack.burger);
        if(got)parts.push(`汉堡 +${got}`);
        else parts.push('汉堡未领取（背包已满）');
      }
      if(pack.chicken){
        const got=addItems(p.bag,'food-chicken',pack.chicken);
        if(got)parts.push(`炸鸡 +${got}`);
        else parts.push('炸鸡未领取（背包已满）');
      }
      if(pack.pillChance>0&&Math.random()<pack.pillChance){
        const got=addItems(p.bag,'strength-pill',1);
        if(got)parts.push('大力丸');
        else parts.push('大力丸未领取（背包已满）');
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
          switchHand(p,loaded.slot);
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
      if(this.caches.some(c=>!c.drop&&Math.abs(c.x-q.x)<plan.w/2+1&&Math.abs(c.z-q.z)<plan.d/2+1&&Math.abs(c.y-q.y)<4)){
        p.notice='落点与物资箱重叠，请换个位置';return;
      }
      const b:Building={...q,id:this.buildings.length+1,kind,owner:id,born:now,rot:rot as Rot};
      this.arena!.construct(b);this.buildings.push(b);p.wood-=plan.cost;p.notice='已建造'+plan.name;
    }
  }
  private reachableCaches(p:Player){
    if(this.phase!=='battle'||p.state.hp<=0||!this.arena)return [];
    const nearby=this.caches.filter(c=>distance(c,p.state)<=4).sort((a,b)=>distance(a,p.state)-distance(b,p.state));
    return nearby.filter(item=>this.arena!.canReach(p.state.id,p.state,item));
  }
  private useHeld(p:Player,now:number){
    const slot=holdingItem(p.bag,p.hand);if(!slot)return;
    const def=CONSUMABLES[slot.id];
    if(slot.id==='strength-pill'){
      slot.count--;if(slot.count<=0)p.bag[p.hand]=null;
      p.state.maxStamina=Math.max(p.state.maxStamina,def.staminaCap??500);
      p.state.stamina=p.state.maxStamina;p.sprintLocked=false;
      syncWeapon(p);p.notice='大力丸下肚 · 体力上限 500';
      return;
    }
    if(now<p.nextHeal){p.notice=`使用冷却剩余 ${Math.ceil((p.nextHeal-now)/1000)} 秒`;return;}
    if(p.state.hp>=100&&def.heal>0){p.notice='生命已满';return;}
    const left=slot.count-1;slot.count=left;if(left<=0)p.bag[p.hand]=null;
    if(def.heal>0)p.state.hp=Math.min(100,p.state.hp+def.heal);
    p.nextHeal=now+1200;syncWeapon(p);
    p.notice=left>0?`已使用 ${def.name} · 还剩 ${left}`:`已使用 ${def.name}`;
  }
  private claimMotto(p:Player){
    if(!nearMotto(p.state)){p.notice='再靠近校徽一些';return;}
    if(p.relicTaken){p.notice='校徽后面已经空了';return;}
    p.relicTaken=true;
    const parts:string[]=[];
    const blade=loadWeapon(p.bag,'katana',0);
    if(blade.added&&blade.slot!==undefined){
      switchHand(p,blade.slot);
      parts.push(ARMS.katana.name);
    }else parts.push(`${ARMS.katana.name}未领取（背包已满）`);
    const med=addItems(p.bag,'medkit',MOTTO_MEDKITS);
    if(med)parts.push(`医疗包 +${med}`);
    else parts.push('医疗包未领取（背包已满）');
    p.notice=`校徽彩蛋 · ${parts.join(' · ')}`;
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
    if(this.caches.some(c=>!c.drop&&Math.abs(c.x-q.x)<plan.w/2+1&&Math.abs(c.z-q.z)<plan.d/2+1&&Math.abs(c.y-q.y)<4)){
      return '落点与物资箱重叠，请换个位置';
    }
    return null;
  }
  private buildable(p:Player){
    return Object.fromEntries((Object.keys(HOUSES) as (keyof typeof HOUSES)[]).map(kind=>[kind,this.buildReason(p,kind)])) as View['buildable'];
  }
  view(id:number,now:number,afterShot=0):View{
    const p=this.players.get(id)!;
    const gun=activeGun(p);
    syncWeapon(p);
    const hits=p.hits.slice(-32);
    const nearby=this.station.owner===id?[]:this.reachableCaches(p);
    const {owner,yaw,pitch,belt,heat,reload,overheat,lastFire}=this.station;
    const hurts=p.hurts.slice(-32);
    const mates=new Set([...this.players.values()].filter(q=>q.state.team===p.state.team).map(q=>q.state.id));
    return {code:this.code,host:this.host,self:id,phase:this.phase,now,
      station:{owner,yaw,pitch,belt,heat,reload,overheat,firing:now-lastFire<130,nearby:owner===id||this.nearStation(p)},
      deadline:this.deadline,winner:this.winner,
      players:[...this.players.values()].map(q=>{
        const shown=liveWeapon(q.bag,q.hand);
        const base=shown===q.state.weapon?{...q.state}:{...q.state,weapon:shown};
        const sharePick=this.phase==='prepare'&&mates.has(q.state.id);
        const held=q.bag[q.hand];
        return {...base,pick:sharePick?q.pick:q.state.id===id?q.pick:null,ready:q.ready,
          hand:q.hand,heldItem:held?.kind==='item'?held.id:null,reload:q.reload,blocked:q.blocked};
      }),zone:this.zone,caches:this.caches,buildings:this.buildings,
      bag:p.bag.map(slot=>slot?{...slot}:null),hand:p.hand,
      wood:p.wood,meds:medCount(p.bag),ammo:gun&&gun.id!=='knife'?gun.clip:0,reserve:gun&&gun.id!=='knife'?gun.reserve:0,
      healAt:p.nextHeal,built:this.buildings.filter(b=>b.owner===id).length,
      stamina:p.state.stamina,maxStamina:p.state.maxStamina,
      pick:p.pick,lootable:nearby[0]??null,nearby,damageDealt:p.damageDealt,
      survivalMs:p.state.hp>0&&this.phase==='battle'?Math.max(0,now-this.deployedAt):p.survivalMs,
      motto:this.phase==='battle'&&p.state.hp>0&&nearMotto(p.state),
      buildable:this.buildable(p),notice:p.notice,ack:p.ack,
      hits,hurts,pings:this.pings.filter(ping=>ping.team===p.state.team||!ping.danger),shots:this.shots.filter(shot=>shot.id>afterShot),nextShot:p.nextShot,
      theater:this.theater,zoneAt:this.zone?0:this.zoneAt,death:p.state.hp<=0?p.death:null,ready:p.ready,
      standings:this.phase==='finished'?[...this.scores.values()].sort((a,b)=>a.rank-b.rank):undefined,
      bufferedTriggerSeq:p.semiTrigger?.seq};
  }
}
