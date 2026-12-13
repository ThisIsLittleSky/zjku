import {CHARACTER_IDS,type CharacterId} from '../collection.ts';
export type {CharacterId};
export type Point = {x:number; y:number; z:number};
export type Circle = {x:number; z:number; r:number};
export type Grade = 'S'|'A'|'B'|'C'|'D';
export type Gun = 'deagle'|'thompson'|'ak'|'awp';
export type Weapon = Gun|'knife'|'katana';
export type DamageWeapon = Weapon|'minigun';
export type House = 'shelter'|'hut'|'hall';
export type Phase = 'lobby'|'prepare'|'battle'|'finished';
export type Rot = 0|90|180|270;
/** 与战役相同：异次元换壳，默认池不含战术士兵。 */
export function randomCharacter():CharacterId{
  const pool=CHARACTER_IDS.filter(id=>id!=='soldier');
  return pool[Math.floor(Math.random()*pool.length)]??'soldier';
}
export const CENTER = {x:0,z:-58};
export const BOUNDS = {west:-233,east:233,north:-306,south:190};
export const PREP_MS = 30_000;
export const MIN_PREP_MS = 3_000;
/** 部署后毒圈出现前的搜刮缓冲（毫秒）。 */
export const ZONE_GRACE_MS = 30_000;
export const DURATIONS = [90,60,30,15,10];
export const RADII = [355,208,124,68,33,10];
export const FINALE_HOLD_MS = 22_000;
export const FINALE_MOVE_MS = 35_000;
export const LAG_COMP_MS = 100;
export const ACTION_STALE_MS = 800;
export const TEAMS = ['青松','琥珀','海蓝','紫藤'];
export const TEAM_COLORS = ['#70dab1','#ffbb69','#77bdff','#d2a4ff'];
export const COLORS:Record<Grade,string> = {S:'#ffac6d',A:'#d6a6ff',B:'#7bbfff',C:'#96d5a4',D:'#c8cec6'};
export const ARMS = {
  minigun:{name:'加特林',damage:18,range:220,delay:55,capacity:200},
  knife:{name:'匕首',damage:30,range:2.6,delay:570,capacity:0},
  katana:{name:'龙纹武士刀',damage:55,range:4.2,delay:520,capacity:0},
  deagle:{name:'沙鹰',damage:22,range:72,delay:400,capacity:7},
  thompson:{name:'汤姆逊',damage:16,range:85,delay:145,capacity:30},
  ak:{name:'AK-47',damage:27,range:145,delay:205,capacity:30},
  awp:{name:'AWP',damage:75,range:240,delay:1150,capacity:5},
};
/** 校徽彩蛋：龙纹武士刀技能与医疗包数量。 */
export const MOTTO_MEDKITS = 3;
export const BLADE_CHARGE_MS = 650;
export const BLADE_WAVE_DAMAGE = 72;
export const BLADE_WAVE_RANGE = 40;
export const BLADE_WAVE_WIDTH = 4;
export const BLADE_DASH_RANGE = 28;
export type ConsumableId = 'medkit'|'food-burger'|'food-chicken'|'strength-pill';
export const CONSUMABLES:Record<ConsumableId,{name:string;heal:number;staminaCap?:number}> = {
  medkit:{name:'医疗包',heal:40},
  'food-burger':{name:'汉堡',heal:25},
  'food-chicken':{name:'炸鸡',heal:30},
  'strength-pill':{name:'大力丸',heal:0,staminaCap:500},
};
export const SUPPLIES:Record<Grade,{weapon:Weapon;ammo:number;meds:number;wood:number;burger:number;chicken:number;pillChance:number}> = {
  S:{weapon:'awp',ammo:16,meds:2,wood:3,burger:1,chicken:1,pillChance:.28},
  A:{weapon:'ak',ammo:45,meds:2,wood:3,burger:1,chicken:0,pillChance:0},
  B:{weapon:'thompson',ammo:36,meds:1,wood:2,burger:1,chicken:0,pillChance:0},
  C:{weapon:'deagle',ammo:24,meds:1,wood:2,burger:0,chicken:0,pillChance:0},
  D:{weapon:'knife',ammo:10,meds:0,wood:1,burger:0,chicken:0,pillChance:0},
};
/** 校训墙西面校徽（与场景 mottoEmblem 对齐）；不在地图标注。 */
export const MOTTO_EMBLEM = {x:-84.411,y:1.38,z:-103.486};
export const nearMotto=(p:Point)=>Math.abs(p.y-MOTTO_EMBLEM.y)<=2.4&&Math.hypot(p.x-MOTTO_EMBLEM.x,p.z-MOTTO_EMBLEM.z)<=3.6;
/** 大逃杀五格背包：同型号枪各占一格，弹匣与备弹按格独立。 */
export const BAG_SLOTS = 5;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 14;
export const STAMINA_REGEN = 20;
export type BagSlot =
  | {kind:'weapon';id:Weapon;clip:number;reserve:number}
  | {kind:'item';id:ConsumableId;count:number};
export function emptyBag():(BagSlot|null)[]{
  const bag=Array.from({length:BAG_SLOTS},()=>null as BagSlot|null);
  bag[0]={kind:'weapon',id:'knife',clip:0,reserve:0};
  return bag;
}
export function medCount(bag:(BagSlot|null)[]){
  return bag.reduce((n,slot)=>n+(slot?.kind==='item'&&slot.id==='medkit'?slot.count:0),0);
}
export function itemCount(bag:(BagSlot|null)[],id:ConsumableId){
  return bag.reduce((n,slot)=>n+(slot?.kind==='item'&&slot.id===id?slot.count:0),0);
}
export function liveWeapon(bag:(BagSlot|null)[],hand:number):Weapon{
  const slot=bag[hand];
  if(!slot||slot.kind!=='weapon')return 'knife';
  return slot.id;
}
export function isMeleeWeapon(id:Weapon){return ARMS[id].capacity===0;}
export function isGun(id:Weapon):id is Gun{return !isMeleeWeapon(id);}
export function isAutomatic(id:Weapon){return id==='ak'||id==='thompson';}
export const SEMI_TRIGGER_BUFFER_MS=90;
export function holdingItem(bag:(BagSlot|null)[],hand:number){
  const slot=bag[hand];
  return slot?.kind==='item'?slot:undefined;
}
export function fillMagazine(slot:Extract<BagSlot,{kind:'weapon'}>){
  const cap=ARMS[slot.id].capacity;
  if(!cap||slot.clip>=cap||slot.reserve<=0)return false;
  const take=Math.min(cap-slot.clip,slot.reserve);
  slot.clip+=take;slot.reserve-=take;
  return take>0;
}
export const HOUSES = {
  shelter:{name:'敞棚',w:4,d:4,cost:1}, hut:{name:'小屋',w:5,d:5,cost:2},
  hall:{name:'长屋',w:8,d:5,cost:3},
};
export interface Box extends Point {w:number;h:number;d:number}
export interface Building extends Point {id:number;kind:House;owner:number;born:number;rot:Rot}
export function normRot(rot:number):Rot{
  const r=((Math.round(rot/90)*90)%360+360)%360;
  return (r===90||r===180||r===270?r:0) as Rot;
}
function spin(dx:number,dz:number,rot:Rot){
  if(rot===90)return {x:dz,z:-dx};
  if(rot===180)return {x:-dx,z:-dz};
  if(rot===270)return {x:-dz,z:dx};
  return {x:dx,z:dz};
}
export function houseParts(b: Building):Box[] {
  const rot=normRot(b.rot??0), {w,d}=HOUSES[b.kind], h=2.9;
  const box=(ldx:number,ldy:number,ldz:number,lw:number,lh:number,ld:number)=>{
    const p=spin(ldx,ldz,rot);
    const size=spin(lw,ld,rot);
    return {x:b.x+p.x,y:b.y+ldy,z:b.z+p.z,w:Math.abs(size.x),h:lh,d:Math.abs(size.z)};
  };
  const parts=[box(0,h,0,w+.25,.24,d+.25),box(0,h/2,-d/2,w,h,.2)];
  for(const sign of [-1,1]){
    if(b.kind==='shelter') parts.push(box(sign*(w/2-.1),h/2,d/2,.2,h,.2));
    else {
      parts.push(box(sign*w/2,h/2,0,.2,h,d));
      const flank=(w-1.8)/2;
      parts.push(box(sign*(w-flank)/2,h/2,d/2,flank,h,.2));
    }
  }
  return parts;
}
export interface Site {name:string;grade:Grade;x:number;z:number;y:number}
const site=(name:string,grade:Grade,x:number,z:number,y=0):Site=>({name,grade,x,z,y});
export const SITES:Site[]=[
  site('明德楼前广场','S',-27,-108),site('至臻楼 A 顶','S',76,22,25),site('至臻楼 B 顶','S',36,22,25),
  site('行政楼一楼','A',55,104),site('知行楼','A',-46,104),site('行政南坪','A',48,78),site('知行南坪','A',-38,78),
  site('西南角广场','B',-180,150),site('试验田','B',161,105),site('明德西侧','B',-72,-98),site('校训广场','B',18,138),
  site('图书馆前','B',-88,-42),site('喷泉步道','C',6,-18),
  site('西北跑道','C',-190,-206),site('北路','D',-111,-276),site('北门步道','C',4,-251),
  site('公寓北区','D',140,-198),site('食苑路口','C',175,-70),site('勤勉楼东','D',-113,-91),
  site('文萃楼北','C',-58,-55),site('文萃楼东','C',-28,-48),site('食坊路口','D',-200,59),site('东区宿舍','C',154,3),
  site('中央步道','D',10,50),site('步道北口','D',8,12),site('南门','C',22,165),site('东停车场','D',159,150),
  site('北运动场东','D',-109,-206),site('西区花园','C',-156,104),site('东环路','D',225,-125),
  site('操场南口','C',-140,-168),site('公寓南门','D',148,-152),site('石坊路口','C',-18,-148),
  site('勤勉楼西','D',-194,-74),site('食坊东口','D',-165,35),
];
/** 每级物资点开局刷箱数量（多箱点便于搜刮与争夺）。 */
export const CACHE_COUNTS:Record<Grade,number>={S:6,A:5,B:4,C:3,D:3};
/** 地图与物资固定全校区，不随房间人数缩放。 */
export type Theater = {r:number;sites:Site[];label:string};
export const FULL_THEATER:Theater={r:RADII[0],sites:SITES,label:'全校区'};
export function theaterFor(_count=16):Theater{return FULL_THEATER;}
export function placeLabel(p:Point){
  if(p.y>20){
    if(Math.hypot(p.x-76,p.z-22)<20)return '至臻楼 A · 屋顶';
    if(Math.hypot(p.x-36,p.z-22)<20)return '至臻楼 B · 屋顶';
    return '屋顶';
  }
  let best:Site|undefined,dist=Infinity;
  for(const s of SITES){
    const d=Math.hypot(s.x-p.x,s.z-p.z);
    if(d<dist){dist=d;best=s;}
  }
  if(!best||dist>45)return p.y>3?'楼层':'地面';
  const floor=best.y>10?'屋顶':p.y>4?'二楼':'一楼';
  return `${best.name.replace(/顶$/,'')} · ${floor}`.replace(' · 屋顶 · 屋顶',' · 屋顶');
}
export interface Member extends Point {
  id:number;name:string;team:number;hp:number;yaw:number;weapon:Weapon;shots:number;kills:number;
  character:CharacterId;stamina:number;maxStamina:number;pick?:Point|null;ready?:boolean;
  aim:boolean;airborne:boolean;sprinting:boolean;blocked:boolean;reload:{slot:number;weapon:Gun;start:number;end:number}|null;heldItem:ConsumableId|null;hand:number;
}
export interface Cache extends Point {id:number;grade:Grade;drop?:BagSlot}
export interface Zone {
  index:number;from:Circle;target:Circle;current:Circle;warnEnd:number;end:number;
  finale?:boolean;finaleFrom?:Circle;finaleStart?:number;
}
export interface HitEvent {id:number;kind:'hit'|'elim';at:number;target?:string;method?:DamageWeapon}
export interface HurtEvent {id:number;source:'gun'|'zone';dx:number;dz:number;amount:number;at:number;weapon?:DamageWeapon}
export interface DeathCard {
  killer:string|null;weapon:DamageWeapon|'zone'|null;wounds:{source:string;amount:number}[];
}
export interface Ping {id:number;team:number;x:number;y:number;z:number;danger:boolean;label:string;until:number}
export interface Wound {source:string;weapon:DamageWeapon|'zone';amount:number;at:number;from?:Point}
export interface Input {forward:number;side:number;yaw:number;pitch:number;fire:boolean;sprint:boolean;aim:boolean}
export const IDLE:Input={forward:0,side:0,yaw:0,pitch:0,fire:false,sprint:false,aim:false};
export type Action =
  | {type:'start'|'jump'|'lobby'|'ready'|'motto'|'blade'|'dash'}
  | {type:'mount'|'dismount'|'stationShot'}
  | {type:'trigger';slot?:number;yaw?:number;pitch?:number}
  | {type:'reload';slot?:number}
  | {type:'loot';cacheId?:number}
  | {type:'team';team:number}
  | {type:'pick';x:number;z:number}
  | {type:'build';kind:House;x?:number;z?:number;yaw?:number;rot?:Rot}
  | {type:'drop'|'consume';slot:number}
  | {type:'swap';from:number;to:number}
  | {type:'equip';slot:number}
  | {type:'ping';x:number;z:number;y?:number;danger?:boolean};
export interface StationView {
  owner:number|null; yaw:number; pitch:number; firing:boolean; belt:number; heat:number; reload:number; overheat:number; nearby:boolean;
}
export interface View {
  station:StationView;
  code:string;host:number;self:number;phase:Phase;now:number;deadline:number;winner:number|null;
  players:Member[];caches:Cache[];buildings:Building[];zone:Zone|null;
  pick:Point|null;lootable:Cache|null;motto:boolean;bag:(BagSlot|null)[];hand:number;
  ammo:number;reserve:number;wood:number;meds:number;healAt:number;built:number;
  stamina:number;maxStamina:number;
  buildable:Record<House,string|null>;notice:string;ack:number;
  hits:HitEvent[];hurts:HurtEvent[];pings:Ping[];shots:ShotEvent[];nextShot:number;
  nearby?:Cache[];survivalMs?:number;damageDealt?:number;
  standings?:{team:number;rank:number;kills:number}[];
  bufferedTriggerSeq?:number;
  theater:Theater;zoneAt:number;death:DeathCard|null;ready:boolean;
}
export interface ShotEvent {id:number;shooter:number;at:number;weapon:Gun|'minigun';slot:number;origin:Point;impact:Point|null;normal?:Point;kind:'miss'|'wall'|'hit'|'elim';actionSeq?:number}
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
/** 到当前安全区边界的平面距离：正值在圈外，负值在圈内。 */
export const zoneGap=(p:{x:number;z:number},c:Circle)=>Math.hypot(p.x-c.x,p.z-c.z)-c.r;
