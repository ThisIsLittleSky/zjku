import type {ItemDef, ItemId} from './types.ts';

/** 五种格子都算数：枪、食物、血包、钥匙、通知书。没有第六格。 */
export const SLOTS=5;

export const ITEMS:Record<ItemId, ItemDef>={
 letter:{id:'letter',name:'录取通知书',kind:'key',slot:true,droppable:false,note:'X 翻面查看批注'},
 knife:{id:'knife',name:'教学用开刃刀',kind:'weapon',slot:true,droppable:true,weapon:'knife'},
 deagle:{id:'deagle',name:'沙漠之鹰',kind:'weapon',slot:true,droppable:true,weapon:'deagle'},
 katana:{id:'katana',name:'鬼杀 · 龙纹武士刀',kind:'weapon',slot:true,droppable:true,weapon:'katana'},
 ak:{id:'ak',name:'AK-47',kind:'weapon',slot:true,droppable:true,weapon:'ak'},
 awp:{id:'awp',name:'AWP',kind:'weapon',slot:true,droppable:true,weapon:'awp'},
 thompson:{id:'thompson',name:'汤普森冲锋枪',kind:'weapon',slot:true,droppable:true,weapon:'thompson'},
 m72:{id:'m72',name:'M72 LAW 火箭筒',kind:'weapon',slot:true,droppable:true,weapon:'m72'},
 butterfly:{id:'butterfly',name:'蝴蝶刀',kind:'weapon',slot:true,droppable:true,weapon:'butterfly'},
 medkit:{id:'medkit',name:'急救包',kind:'heal',slot:true,droppable:true,heal:50},
 'food-burger':{id:'food-burger',name:'汉堡',kind:'food',slot:true,droppable:true,heal:25},
 'food-chicken':{id:'food-chicken',name:'炸鸡',kind:'food',slot:true,droppable:true,heal:30},
 'food-fries':{id:'food-fries',name:'薯条',kind:'food',slot:true,droppable:true,heal:15},
 'key-car':{id:'key-car',name:'皮卡钥匙',kind:'key',slot:true,droppable:false,note:'只有拿着它才打得着火'},
 flare:{id:'flare',name:'信号棒',kind:'key',slot:true,droppable:false},
 lighter:{id:'lighter',name:'打火机',kind:'key',slot:true,droppable:false},
 c4:{id:'c4',name:'C4 炸弹',kind:'key',slot:true,droppable:false},
 'strength-pill':{id:'strength-pill',name:'大力丸',kind:'heal',slot:true,droppable:true,heal:0,note:'永久 +力量 +速度'},
 'ammo-pistol':{id:'ammo-pistol',name:'手枪弹 50 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'deagle',n:50}},
 'ammo-rifle':{id:'ammo-rifle',name:'步枪弹 60 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'ak',n:60}},
 'ammo-sniper':{id:'ammo-sniper',name:'狙击弹 20 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'awp',n:20}},
 'ammo-rocket':{id:'ammo-rocket',name:'火箭弹 1 发',kind:'ammo',slot:false,droppable:false,ammo:{id:'m72',n:1}},
};

export interface InventorySave {slots:(ItemId|null)[];counts?:number[];}

/** 能叠的：急救包与所有回血食物。其它东西一格一个。 */
export function stackable(id:ItemId){
 const kind=ITEMS[id].kind;
 return kind==='heal'||kind==='food';
}

/** 纯逻辑：不碰 DOM、不碰 Three.js，方便单测。 */
export class Inventory {
 private slots:(ItemId|null)[]=Array(SLOTS).fill(null);
 private counts:number[]=Array(SLOTS).fill(0);

 get items(){return this.slots.slice();}
 at(index:number){return this.slots[index]??null;}
 /** 这一格叠了几个（空格返回 0）。 */
 countAt(index:number){return this.slots[index]?this.counts[index]:0;}
 filled(){return this.slots.filter(Boolean).length;}
 free(){return this.slots.findIndex(s=>s===null);}
 isFull(){return this.free()===-1;}
 has(id:ItemId){return this.slots.includes(id);}
 indexOf(id:ItemId){return this.slots.indexOf(id);}
 count(){return this.slots.filter(Boolean).length;}

 /** 返回落到的格子号，满则 -1；弹药类不占格，返回 -2 由调用方直接进备弹。 */
 add(id:ItemId):number{
  if(ITEMS[id].kind==='ammo')return -2;
  const existing=this.indexOf(id);
  if(existing>=0&&stackable(id)){
   this.counts[existing]++;
   return existing;
  }
  if(existing>=0)return existing;
  const free=this.free();
  if(free<0)return -1;
  this.slots[free]=id;
  this.counts[free]=1;
  return free;
 }
 removeAt(index:number){
  if(index<0||index>=SLOTS)return null;
  const id=this.slots[index];
  if(!id)return null;
  if(!ITEMS[id].droppable)return null;
  this.slots[index]=null;
  this.counts[index]=0;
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
  if(this.counts[index]===0)this.slots[index]=null;
  return id;
 }
 clear(){this.slots=Array(SLOTS).fill(null);this.counts=Array(SLOTS).fill(0);}
 toJSON():InventorySave{return {slots:this.slots.slice(),counts:this.counts.slice()};}
 load(data:InventorySave|undefined){
  this.clear();
  const list=data?.slots;
  if(!Array.isArray(list))return;
  for(let i=0;i<SLOTS;i++){
   const id=list[i];
   if(typeof id==='string'&&Object.hasOwn(ITEMS,id)){
    this.slots[i]=id as ItemId;
    const n=data?.counts?.[i];
    this.counts[i]=typeof n==='number'&&n>0?Math.round(n):1;
   }
  }
 }
 /** 开局：只有录取通知书。 */
 reset(){this.clear();this.slots[SLOTS-1]='letter';this.counts[SLOTS-1]=1;}
}
