export type Mode = 'campaign' | 'explore';
export type Weather = 'sun' | 'overcast' | 'snow' | 'sunset' | 'night' | 'rain';
export type ClassId = 'assault' | 'sniper' | 'driver';
import {isCharacterId, type CharacterId} from './collection.ts';
export type WeaponId = 'deagle' | 'ak' | 'awp' | 'knife' | 'bow' | 'mop' | 'board' | 'butterfly' | 'katana' | 'thompson' | 'm72' | 'letter' | 'fists';
export const WEAPONS: Record<WeaponId, {name:string; capacity:number; damage:number; interval:number; range:number; reload:number}> = {
 deagle:{name:'沙漠之鹰',capacity:7,damage:60,interval:.32,range:150,reload:1.5},
 ak:{name:'AK-47',capacity:30,damage:28,interval:.105,range:180,reload:2.1},
 awp:{name:'AWP',capacity:5,damage:165,interval:1.35,range:420,reload:3.1},
 knife:{name:'匕首',capacity:0,damage:70,interval:.45,range:3.2,reload:0},
 bow:{name:'弓箭',capacity:1,damage:95,interval:.9,range:100,reload:1.15},
 mop:{name:'拖把',capacity:0,damage:35,interval:.65,range:4.5,reload:0},
 board:{name:'滑雪单板',capacity:0,damage:45,interval:.8,range:3.7,reload:0},
 butterfly:{name:'蝴蝶刀',capacity:0,damage:55,interval:.32,range:2.8,reload:0},
 katana:{name:'鬼杀 · 龙纹武士刀',capacity:0,damage:105,interval:.72,range:4.2,reload:0},
 thompson:{name:'汤普森冲锋枪',capacity:30,damage:24,interval:.085,range:120,reload:2.35},
 m72:{name:'M72 LAW 火箭筒',capacity:1,damage:180,interval:1.5,range:180,reload:2.8},
 letter:{name:'录取通知书',capacity:0,damage:0,interval:.6,range:0,reload:0},
 fists:{name:'空手',capacity:0,damage:16,interval:.42,range:1.7,reload:0},
};
export function isFirearm(id: WeaponId){return ['ak','awp','deagle','thompson','m72'].includes(id);}
export function isMelee(id: WeaponId){return WEAPONS[id].capacity===0;}
/** Campaign beats. `kind` drives the interaction rule in main.ts:
 *  reach = arrive + E, clear = wipe the zone + hold E, hold = survive inside
 *  the ring for `seconds`, extract = board the helicopter. */
export const OBJECTIVES = [
 {id:'gate',name:'南门进入',site:'南门内侧',x:22,z:150,kind:'reach' as const,seconds:0,count:0,
  description:'从南门进入校园，独自出发。'},
 {id:'broadcast',name:'占领校园广播站',site:'知行楼中庭',x:-56,z:104,kind:'clear' as const,seconds:0,count:6,
  description:'清除中庭守军，启动广播把巡逻队引向北区。'},
 {id:'papers',name:'取回撤离坐标',site:'文萃楼档案室',x:-59,z:1,kind:'clear' as const,seconds:0,count:8,
  description:'档案室有三份校区图，拿到直升机进场坐标。'},
 {id:'field',name:'清理东区停车场',site:'东区停车场',x:161,z:153,kind:'clear' as const,seconds:0,count:5,
  description:'利用车辆与门岗掩护，清除停车场守卫。'},
 {id:'sniper',name:'压制明德楼制高点',site:'明德楼东端',x:14,z:-128,kind:'clear' as const,seconds:0,count:9,
  description:'敌方观察哨占着东端屋顶，清掉他们才能安全穿过中央区。'},
 {id:'hold',name:'操场守点',site:'田径场',x:-169,z:-206,kind:'hold' as const,seconds:100,count:10,
  description:'在跑道中央撑住 100 秒，等直升机进场。'},
 {id:'extract',name:'直升机撤离',site:'田径场',x:-169,z:-206,kind:'extract' as const,seconds:0,count:0,
  description:'登上直升机，离开明湖校区。'},
] as const;
export type Objective = (typeof OBJECTIVES)[number];
export function objectiveReady(stage:number,remaining:number,distance:number){return stage>=0&&stage<OBJECTIVES.length&&remaining===0&&distance<=5;}
export interface SaveData {version:3;mode:Mode;cls:ClassId;character?:CharacterId;thirdPerson?:boolean;frontView?:boolean;flying?:boolean;elapsed:number;stage:number;health:number;armor:number;kills:number;medkits:number;looted:string[];unitHealth:number[];ammo:Record<string,number>;reserve:Record<string,number>;weapon:WeaponId;position:{x:number;y:number;z:number};yaw:number;pitch:number;weather:Weather;}
const CLASSES:readonly ClassId[]=['assault','sniper','driver'];
const AMMO_KEYS:readonly WeaponId[]=['deagle','ak','awp'];
export function isSave(value:unknown):value is SaveData {
 if(!value||typeof value!=='object')return false;const s=value as SaveData;
 const inBounds=!!s.position&&[s.position.x,s.position.y,s.position.z,s.yaw,s.pitch].every(Number.isFinite)&&Math.abs(s.position.x)<235&&s.position.z>-310&&s.position.z<271&&s.position.y>=(s.mode==='explore'?-1:0)&&s.position.y<(s.mode==='explore'&&s.flying===true?500:60);
 const gear=!!s.ammo&&!!s.reserve&&AMMO_KEYS.every(id=>Number.isInteger(s.ammo[id])&&s.ammo[id]>=0&&s.ammo[id]<=WEAPONS[id].capacity&&Number.isInteger(s.reserve[id])&&s.reserve[id]>=0);
 if(s.character!==undefined&&!isCharacterId(s.character)||s.thirdPerson!==undefined&&typeof s.thirdPerson!=='boolean'||s.frontView!==undefined&&typeof s.frontView!=='boolean'||s.flying!==undefined&&typeof s.flying!=='boolean')return false;
 for(const id of ['thompson','m72'] as const){if((s.ammo?.[id]!==undefined||s.reserve?.[id]!==undefined||s.weapon===id)&&(!Number.isInteger(s.ammo?.[id])||s.ammo[id]<0||s.ammo[id]>WEAPONS[id].capacity||!Number.isInteger(s.reserve?.[id])||s.reserve[id]<0))return false;}
 return s.version===3&&['campaign','explore'].includes(s.mode)&&CLASSES.includes(s.cls)&&Number.isFinite(s.elapsed)&&s.elapsed>=0&&Number.isInteger(s.stage)&&s.stage>=0&&s.stage<OBJECTIVES.length&&Number.isFinite(s.health)&&s.health>0&&s.health<=100&&Number.isFinite(s.armor)&&s.armor>=0&&s.armor<=100&&Number.isInteger(s.kills)&&s.kills>=0&&Number.isInteger(s.medkits)&&s.medkits>=0&&Array.isArray(s.looted)&&s.looted.every(id=>/^supply\d+$/.test(id))&&Array.isArray(s.unitHealth)&&s.unitHealth.length<=512&&s.unitHealth.every(h=>Number.isFinite(h)&&h>=0)&&gear&&Object.hasOwn(WEAPONS,s.weapon)&&inBounds&&['sun','overcast','snow','sunset','night','rain'].includes(s.weather);
}
