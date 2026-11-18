import type {ClassId, WeaponId} from './state.ts';

export interface Kit {
 id:ClassId;
 name:string;
 en:string;
 role:string;
 blurb:string;
 loadout:string;
 primary?:WeaponId;
 sidearm:WeaponId;
 melee:WeaponId;
 /** Armour points: 100 = full plate carrier, 0 = soft jacket only. */
 armor:number;
 helmet:boolean;
 vehicle:boolean;
 reserve:{primary:number; sidearm:number};
 accent:string;
}

export const KITS:Record<ClassId, Kit> = {
 assault:{
  id:'assault',name:'突击手',en:'ASSAULT',role:'正面推进',
  blurb:'AK-47 打头阵，防弹衣 + 防弹头盔吃得下一轮扫射；适合清屋和守点。',
  loadout:'AK-47 · 匕首 · 防弹衣 + 防弹头盔',
  primary:'ak',sidearm:'deagle',melee:'knife',armor:100,helmet:true,vehicle:false,
  reserve:{primary:240,sidearm:84},accent:'#c8d6a8',
 },
 sniper:{
  id:'sniper',name:'狙击手',en:'MARKSMAN',role:'远程点名',
  blurb:'AWP 一枪一个，站上屋顶能清空整条轴线；护甲只有软质背心，被近身很危险。',
  loadout:'AWP · 匕首 · 轻便背心',
  primary:'awp',sidearm:'deagle',melee:'knife',armor:25,helmet:false,vehicle:false,
  reserve:{primary:30,sidearm:42},accent:'#b9c6d8',
 },
 driver:{
  id:'driver',name:'汽车兵',en:'DRIVER',role:'机动穿插',
  blurb:'唯一会开车的人：沙漠之鹰 + 一辆皮卡，能绕开火线、把队友和补给一次拉到位。',
  loadout:'沙漠之鹰 · 匕首 · 皮卡（F 上下车）',
  sidearm:'deagle',melee:'knife',armor:45,helmet:false,vehicle:true,
  reserve:{primary:0,sidearm:140},accent:'#d8c3a0',
 },
};

export const CLASS_IDS:readonly ClassId[]=['assault','sniper','driver'];
