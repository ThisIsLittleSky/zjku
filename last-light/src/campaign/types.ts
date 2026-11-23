import type {WeaponId} from '../state.ts';

/** 战役剧本的数据契约。所有章节都只是数据，运行器不认识具体地点。 */

export type StepKind =
 | 'narrative'   // 进章节的演出/对白，按 F 或自动过
 | 'reach'       // 走到某处
 | 'talk'        // 与 NPC 对话
 | 'clear'       // 清场
 | 'pickup'      // 拾取指定物品
 | 'install'     // 按住 F 安装/操作
 | 'qte'         // 小游戏
 | 'defend'      // 守点
 | 'aed'         // AED：三步都要准星对准目标再按 F
 | 'interact'    // 对场景道具按 F（比如宿舍前的石虎雕像）才推进
 | 'extract';    // 登机

export type EnemyKind = 'rifle' | 'sniper' | 'pistol' | 'melee';
export type QteId = 'cpr' | 'aed' | 'tug' | 'skate' | 'fire' | 'minigun' | 'quiz-teacher' | 'quiz-shop';

export type ItemId =
 | 'letter' | 'knife' | 'deagle' | 'katana' | 'ak' | 'awp' | 'thompson' | 'm72' | 'butterfly'
 | 'medkit' | 'food-burger' | 'food-fries' | 'food-chicken'
 | 'key-car' | 'flare' | 'lighter' | 'c4' | 'strength-pill' | 'relic' | 'extinguisher'
 | 'ammo-pistol' | 'ammo-rifle' | 'ammo-sniper' | 'ammo-rocket';

export interface DialogueLine {who:string; text:string; tone?:'npc'|'radio'|'self';}

export interface ItemDef {
  id:ItemId;
  name:string;
  kind:'weapon' | 'key' | 'heal' | 'food' | 'ammo' | 'tool';
  /** 占不占格：弹药类永远不占（自动并格），其余按 true 处理 */
  slot:boolean;
  /** 可直接按 G 丢弃 */
  droppable:boolean;
  weapon?:WeaponId;
  heal?:number;
  /** 弹药类：捡起来直接进备弹 */
  ammo?:{id:WeaponId; n:number};
  note?:string;
}

export interface EnemyGroup {kind:EnemyKind; x:number; z:number; count:number; spread:number; name?:string; hp?:number; drone?:boolean;}

export interface Reward {
  coins?:number;
  heal?:number;
  items?:ItemId[];
  weapons?:{id:WeaponId; ammo:number; reserve:number}[];
  ammo?:{id:WeaponId; n:number}[];
  flag?:string;
}

export interface StepDef {
  id:string;
  title:string;
  hint:string;
  kind:StepKind;
  x:number;
  z:number;
  radius?:number;
  /** 可选：垂直门槛，站得太低（比如在楼下）不算到位 */
  y?:number;
  /** 这一场有 Boss：只有一只，血量按这里给 */
  boss?:{name:string;hp:number};
  /** clear 步骤刷的敌人 */
  enemies?:EnemyGroup[];
  /** install 需要按住的时间 */
  seconds?:number;
  /** talk 步骤的目标 NPC id */
  npc?:string;
  qte?:QteId;
  item?:ItemId;
  pickupAtSite?:boolean;
  /** 完成后掉在地上的东西 */
  drops?:{item:ItemId; x:number; z:number; count?:number}[];
  speech?:DialogueLine[];
  /** 台词时机：enter=到场就播（默认 reach/narrative/defend/clear/install），interact=按 F 或拾取时开口（默认 talk/interact/qte/pickup） */
  speechWhen?:'enter' | 'interact';
  reward?:Reward;
  optional?:boolean;
  /** 支线窗口，超时作废（秒） */
  window?:number;
  /** 完成后置位的旗标 */
  flag?:string;
}

export interface ChapterDef {
  index:number;
  id:string;
  title:string;
  place:string;
  kicker:string;
  intro:string;
  /** 通知书背面的手写批注 */
  note:string;
  steps:StepDef[];
}

export interface Host {
  toast(text:string):void;
  /** 对话是否还在播（不播完不推进步骤，免得下一句把上一句顶掉） */
  isTalking():boolean;
  /** 在操场起降点点燃信号棒：成功返回 true（主循环里顺手把直升机叫来） */
  flareSignal():boolean;
  hasItem(item:ItemId):boolean;
  consumeItem(item:ItemId):boolean;
  hasLiveNpc(id:string):boolean;
  npcInteractable(step:StepDef):boolean;
  extractReady?(step:StepDef):boolean;
  canInstall?(step:StepDef):boolean;
  plantC4():void;
  stepCompleted(step:StepDef):void;
  cancelQte():void;
  playerPos():{x:number;y:number;z:number};
  say(lines:DialogueLine[], onDone?:()=>void):void;
  spawnEnemies(step:StepDef):void;
  spawnDrops(step:StepDef):void;
  remainingEnemies():number;
  giveReward(reward:Reward|undefined, step:StepDef):void;
  journalNote(chapter:number, note:string):void;
  chapterCard(chapter:ChapterDef):void;
  objective(title:string, hint:string, extra?:string):void;
  startQte(id:QteId, step:StepDef, done:(ok:boolean)=>void):void;
  installProgress(fraction:number):void;
  chapterDone(chapter:ChapterDef):void;
  allDone():void;
}
