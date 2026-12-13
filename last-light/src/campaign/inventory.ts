import type {ItemDef, ItemId} from './types.ts';

/** 十格：1–9 直接切，0 切最后一格。枪、食物、血包、钥匙、工具都算数。 */
export const SLOTS=10;

export const ITEMS:Record<ItemId, ItemDef>={
 /** 录取通知书：不占格子，随时按 X 拿出来看、再按 X 翻面、Esc 收起。 */
 letter:{id:'letter',name:'录取通知书',kind:'key',slot:false,droppable:false,note:'X 拿出来 / 翻面'},
 knife:{id:'knife',name:'教学用开刃刀',kind:'weapon',slot:true,droppable:true,weapon:'knife'},
 deagle:{id:'deagle',name:'沙漠之鹰',kind:'weapon',slot:true,droppable:true,weapon:'deagle'},
 katana:{id:'katana',name:'鬼杀 · 龙纹武士刀',kind:'weapon',slot:true,droppable:true,weapon:'katana'},
 ak:{id:'ak',name:'AK-47',kind:'weapon',slot:true,droppable:true,weapon:'ak'},
 awp:{id:'awp',name:'AWP',kind:'weapon',slot:true,droppable:true,weapon:'awp'},
 thompson:{id:'thompson',name:'汤普森冲锋枪',kind:'weapon',slot:true,droppable:true,weapon:'thompson'},
 m72:{id:'m72',name:'M72 LAW 火箭筒',kind:'weapon',slot:true,droppable:true,weapon:'m72'},
 butterfly:{id:'butterfly',name:'蝴蝶刀',kind:'weapon',slot:true,droppable:true,weapon:'butterfly'},
 medkit:{id:'medkit',name:'急救包',kind:'heal',slot:true,droppable:true,heal:50},
 cover:{id:'cover',name:'折叠掩体',kind:'tool',slot:false,droppable:false,note:'拾取后按 B 放置'},
 'food-burger':{id:'food-burger',name:'汉堡',kind:'food',slot:true,droppable:true,heal:25},
 'food-chicken':{id:'food-chicken',name:'炸鸡',kind:'food',slot:true,droppable:true,heal:30},
 'food-fries':{id:'food-fries',name:'薯条',kind:'food',slot:true,droppable:true,heal:15},
 'key-car':{id:'key-car',name:'皮卡钥匙',kind:'key',slot:true,droppable:false,note:'任务物品；放在背包里才能开车'},
 /** 灭火任务的工具：切到手上、按住左键持续喷射。 */
 extinguisher:{id:'extinguisher',name:'干粉灭火器',kind:'tool',slot:true,droppable:true,note:'按住左键对准火根喷射'},
 flare:{id:'flare',name:'信号棒',kind:'key',slot:true,droppable:false,note:'任务物品；在操场起降点使用'},
 lighter:{id:'lighter',name:'打火机',kind:'key',slot:true,droppable:false,note:'任务物品；用于点燃信号棒'},
 c4:{id:'c4',name:'C4 炸弹',kind:'key',slot:true,droppable:false,note:'任务物品；在明德楼 B 安装'},
 'strength-pill':{id:'strength-pill',name:'大力丸',kind:'heal',slot:true,droppable:true,heal:0,note:'永久提高耐力上限；是否服用不影响拔河'},
 /** 校徽后的隐藏奖励：随时可按 F 取，取一次就够。 */
 'ammo-pistol':{id:'ammo-pistol',name:'手枪弹 50 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'deagle',n:50}},
 'ammo-rifle':{id:'ammo-rifle',name:'步枪弹 60 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'ak',n:60}},
 'ammo-sniper':{id:'ammo-sniper',name:'狙击弹 20 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'awp',n:20}},
 'ammo-rocket':{id:'ammo-rocket',name:'火箭弹 1 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'m72',n:1}},
};

export interface InventorySave {slots:(ItemId|null)[];counts?:number[];clips?:number[];}

/** 能叠的：急救包与所有回血食物。其它东西一格一个；同型号枪各占一格。 */
export function stackable(id:ItemId){
 const kind=ITEMS[id].kind;
 return kind==='heal'||kind==='food';
}

/** 纯逻辑：不碰 DOM、不碰 Three.js，方便单测。 */
export class Inventory {
 private slots:(ItemId|null)[]=Array(SLOTS).fill(null);
 private counts:number[]=Array(SLOTS).fill(0);
 /** 枪械当前弹匣；非枪格保持 0。 */
 private clips:number[]=Array(SLOTS).fill(0);

 swap(a:number,b:number){
  if(![a,b].every(i=>Number.isInteger(i)&&i>=0&&i<SLOTS)||a===b)return false;
  for(const list of [this.slots,this.counts,this.clips]){
   [list[a],list[b]]=[list[b],list[a]];
  }
  return true;
 }
 get items(){return this.slots.slice();}
 at(index:number){return this.slots[index]??null;}
 /** 这一格叠了几个（空格返回 0）。 */
 countAt(index:number){return this.slots[index]?this.counts[index]:0;}
 clipAt(index:number){return this.slots[index]?this.clips[index]:0;}
 setClip(index:number,n:number){
  if(index<0||index>=SLOTS||!this.slots[index])return;
  this.clips[index]=Math.max(0,Math.round(n));
 }
 filled(){return this.slots.filter(Boolean).length;}
 free(){return this.slots.findIndex(s=>s===null);}
 isFull(){return this.free()===-1;}
 has(id:ItemId){return this.slots.includes(id);}
 indexOf(id:ItemId){return this.slots.indexOf(id);}
 count(){return this.slots.filter(Boolean).length;}

 /** 返回落到的格子号，满则 -1；弹药类不占格返回 -2（直接进备弹），
  *  不占格的非弹药物品（录取通知书）返回 -3，由调用方走自己的展示逻辑。
  *  同型号枪、钥匙等各占一格；只有医疗与食物才叠。 */
 add(id:ItemId,opts?:{clip?:number}):number{
  const def=ITEMS[id];
  if(def.kind==='ammo')return -2;
  if(!def.slot)return -3;
  const existing=this.indexOf(id);
  if(existing>=0&&stackable(id)){
   this.counts[existing]++;
   return existing;
  }
  const free=this.free();
  if(free<0)return -1;
  this.slots[free]=id;
  this.counts[free]=1;
  this.clips[free]=def.kind==='weapon'?Math.max(0,Math.round(opts?.clip??0)):0;
  return free;
 }
 removeAt(index:number){
  if(index<0||index>=SLOTS)return null;
  const id=this.slots[index];
  if(!id)return null;
  if(!ITEMS[id].droppable)return null;
  return this.takeAt(index);
 }
 /** 任务结算可以交出不可丢弃物品。手动丢弃仍通过 removeAt。 */
 takeAt(index:number){
  const id=this.at(index);
  if(!id)return null;
  this.slots[index]=null;
  this.counts[index]=0;
  this.clips[index]=0;
  return id;
 }
 /** 用掉一格里的一个：叠着的只减数量，用完才清格。 */
 consume(index:number){
  if(index<0||index>=SLOTS)return null;
  const id=this.slots[index];
  if(!id)return null;
  const def=ITEMS[id];
  if(def.kind!=='heal'&&def.kind!=='food')return null;
  this.counts[index]=Math.max(0,this.counts[index]-1);
  if(this.counts[index]===0){this.slots[index]=null;this.clips[index]=0;}
  return id;
 }
 clear(){this.slots=Array(SLOTS).fill(null);this.counts=Array(SLOTS).fill(0);this.clips=Array(SLOTS).fill(0);}
 toJSON():InventorySave{return {slots:this.slots.slice(),counts:this.counts.slice(),clips:this.clips.slice()};}
 load(data:InventorySave|undefined){
  this.clear();
  const list=data?.slots;
  if(!Array.isArray(list))return;
  for(let i=0;i<SLOTS;i++){
   const id=list[i];
   if(typeof id==='string'&&Object.hasOwn(ITEMS,id)&&ITEMS[id].slot){
    this.slots[i]=id as ItemId;
    const n=data?.counts?.[i];
    this.counts[i]=typeof n==='number'&&n>0?Math.round(n):1;
    const clip=data?.clips?.[i];
    this.clips[i]=ITEMS[id].kind==='weapon'&&typeof clip==='number'&&clip>=0?Math.round(clip):0;
   }
  }
 }
 /** 开局：两手空空，录取通知书在口袋里（按 X 拿出来），不占格。 */
 reset(){this.clear();}
}
