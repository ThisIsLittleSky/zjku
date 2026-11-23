import {CHAPTERS} from './script.ts';
import type {ChapterDef, Host, StepDef} from './types.ts';

/**
 * 章节状态机。它只认识「步骤类型」和「条件」，地点全部来自 script.ts。
 *
 * 完成规则：
 *  reach    走进半径即过（路点）
 *  talk     在半径内按 F
 *  pickup   物品进背包即过
 *  clear    步骤刷的敌人全灭
 *  qte      小游戏回调成功
 *  install  按住 F 累计 seconds
 *  defend   在半径内待满 seconds
 *  extract  在半径内按 F
 */
export class Campaign {
 /** 章节状态迁移记录，排查「战役莫名回到第一章」用。 */
 trace:string[]=[];
 chapter=0;
 stepIndex=0;
 active=false;
 done=false;
 notes:{chapter:number;text:string}[]=[];
 private time=0;
 private stepTime=0;
 private install=0;
 private qteBusy=false;
 private qteDone=false;
 private stepEnemies=0;
 private fired=false;
 /** 本步骤的台词是否已经开口：talk/interact/qte 要等玩家真的交互才说话。 */
 private said=false;
 private legacyFireCompleted=false;
 private generation=0;
 /** 每次进入新步骤 +1：主循环用它判断「任务换了」，做横幅、载具、常驻 NPC 的切换。 */
 stepToken=0;
 chapterToken=0;

 private host:Host;

 constructor(host:Host){this.host=host;}

 get chapterDef():ChapterDef{return CHAPTERS[Math.min(this.chapter,CHAPTERS.length-1)];}
 get stepDef():StepDef{const c=this.chapterDef;return c.steps[Math.min(this.stepIndex,c.steps.length-1)];}
 get totalSteps(){return CHAPTERS.reduce((n,c)=>n+c.steps.length,0);}
 get stepNumber(){let n=0;for(let i=0;i<this.chapter;i++)n+=CHAPTERS[i].steps.length;return n+this.stepIndex+1;}
 get stepProgressSeconds(){return this.install;}

 start(){
  this.trace.push('start');
  this.chapter=0;this.stepIndex=0;this.notes=[];this.active=true;this.done=false;this.time=0;
  this.enterChapter(0);
 }
 /** 死亡/失败：回到本章开头，不扣章节进度。 */
 restartChapter(){
  this.generation++;this.host.cancelQte();this.stepIndex=0;this.stepTime=0;this.install=0;this.qteBusy=false;this.qteDone=false;this.fired=false;
  this.enterStep();
 }
 enterChapter(index:number){
  this.trace.push('enter:'+index);
  this.chapter=Math.max(0,Math.min(index,CHAPTERS.length-1));
  this.stepIndex=0;
  this.chapterToken++;
  this.legacyFireCompleted=false;
  // 直接跳章（QA、读档、死亡重来）也要把状态机点着，否则 update 会一直早退
  this.active=true;this.done=false;
  const ch=this.chapterDef;
  this.host.chapterCard(ch);
  this.host.journalNote(ch.index,ch.note);
  this.notes.push({chapter:ch.index,text:ch.note});
  this.enterStep();
 }
 private enterStep(){
  const step=this.stepDef;
  this.stepToken++;
  this.generation++;
  this.stepTime=0;this.install=0;this.qteBusy=false;this.qteDone=false;this.fired=false;this.said=false;
  this.host.objective(step.title,step.hint,this.progress());
  // 台词分两种时机，不能一律在进步骤的瞬间播：
  //  - enter：抵达目标后播放（走进圈、站上楼顶）—— 话没说完不推进，免得下一句把它顶掉；
  //  - interact：必须玩家按 F 才开口（老师、宿管、石虎雕像），不然开着车路过就听见了。
  this.stepEnemies=0;
  if(step.enemies?.length)this.host.spawnEnemies(step);
  if(step.enemies)this.stepEnemies=step.enemies.reduce((n,g)=>n+g.count,0);
  // 只有 pickup 步骤在进入时就摆好东西（那是一开始就躺在现场的道具）；
  // 其余步骤的 drops 一律等完成时再落地——不然学长的 AWP 会在你答题之前就躺在地上了。
  if(step.kind==='pickup'&&step.drops?.length)this.host.spawnDrops(step);
  // 小游戏不再自动弹出：心肺复苏/QTE 一律由玩家走到位、对准目标、按 F 才开始。
 }
 private beginQte(){
  const step=this.stepDef;
  if(!step.qte||this.qteBusy)return;
  // QTE 的台词也在动手这一刻才播（学长出题、宿管喊救火），不在进步骤时抢跑。
  if(step.speech&&!this.said){
   const token=this.stepToken;
   this.said=true;
   this.host.say(step.speech,()=>{if(this.stepToken===token)this.startQteNow();});
   return;
  }
  this.startQteNow();
 }
 private startQteNow(){
  const step=this.stepDef;
  if(!step.qte||this.qteBusy)return;
  this.qteBusy=true;
  const generation=this.generation;
  this.host.startQte(step.qte,step,ok=>{
   if(generation!==this.generation)return;
   this.qteBusy=false;
   if(ok){this.qteDone=true;this.complete();}
   else this.host.toast('没过，按 F 再来一次。');
  });
 }
 /** HUD 用的进度文本。 */
 progress(){
  const step=this.stepDef;
  if(step.kind==='clear'){const left=this.host.remainingEnemies();return `剩余 ${Math.max(0,left)}`;}
  if(step.kind==='defend')return `守点 ${Math.max(0,Math.ceil((step.seconds??0)-this.install))}s`;
  if(step.kind==='install')return `${Math.round(Math.min(1,this.install/(step.seconds??3))*100)}%`;
  if(step.kind==='aed')return '准星对准目标';
  if(step.window)return `限时 ${Math.max(0,Math.ceil(step.window-this.stepTime))}s`;
  return '';
 }
 update(dt:number){
  if(!this.active||this.done)return;
  this.time+=dt;this.stepTime+=dt;
  const step=this.stepDef;
  const p=this.host.playerPos();
  const inside=this.inside(step,p);
  // 话没说完不推进：否则一进圈就 complete，下一格的台词立刻把上一句顶掉。
  if(this.host.isTalking())return;

  // enter 台词要等玩家真的抵达目标再播；进入一个新任务步骤时不能在远处抢先开口。
  const speechOnEnter=step.speechWhen?step.speechWhen==='enter':(['reach','narrative','defend','clear','install'].includes(step.kind));
  if(step.speech&&!this.said&&speechOnEnter&&inside){
   const token=this.stepToken;
   this.said=true;
   this.host.say(step.speech,()=>{
    if(this.stepToken!==token)return;
    if(step.kind==='reach'||step.kind==='narrative')this.complete();
   });
   return;
  }

  if(step.kind==='reach'&&inside){if(step.speech&&step.speechWhen==='interact'&&!this.said)return;this.complete();return;}
  if(step.kind==='clear'&&this.host.remainingEnemies()<=0&&this.stepEnemies>0){
   // 敌人全灭后还要回到点位确认，避免"隔着 200 米自动过关"
   if(inside)this.host.objective(step.title,'回点位确认 · 按 F',this.progress());
   return;
  }
  if(step.kind==='pickup')return; // 由背包回调 completePickup
  if(step.kind==='defend'){
   if(inside)this.install+=dt;
   if(this.install>=(step.seconds??60))this.complete();
   else if(inside)this.host.objective(step.title,step.hint,`守点 ${Math.max(0,Math.ceil((step.seconds??60)-this.install))}s`);
   return;
  }
  if(step.window&&this.stepTime>step.window&&!this.fired){
   this.fired=true;
   if(step.optional){this.host.toast('支线窗口关闭。');this.skip();return;}
   this.generation++;this.qteBusy=false;this.host.cancelQte();this.stepTime=0;this.fired=false;
   this.host.toast('时间到了，目标尚未完成。可以重新尝试，不会丢失主线进度。');
   if(step.kind==='clear')this.restartCurrentStep();
  }
 }
 /** 判定是否站在步骤点位：水平半径 + 可选的垂直门槛（防止在楼下就把"爬上楼顶"过了）。 */
 private inside(step:StepDef,p:{x:number;y:number;z:number}){
  if(Math.hypot(p.x-step.x,p.z-step.z)>(step.radius??5))return false;
  if(step.y!==undefined&&Math.abs(p.y-step.y)>3.2)return false;
  return true;
 }
 /** 按住 F：只有 install 用得到。 */
 hold(dt:number){
  if(!this.active||this.done)return;
  const step=this.stepDef;
  if(step.kind!=='install'||this.host.isTalking())return;
  if(!this.inside(step,this.host.playerPos())){this.install=0;this.host.installProgress(0);return;}
  if(this.host.canInstall?.(step)===false){this.install=0;this.host.installProgress(0);return;}
  if(step.id==='plant'&&!this.host.hasItem('c4')){this.host.installProgress(0);this.host.toast('需要先取得 C4。');return;}
  this.install+=dt;
  this.host.installProgress(Math.min(1,this.install/(step.seconds??3)));
  if(this.install>=(step.seconds??3)){
   if(step.id==='plant'&&!this.host.consumeItem('c4')){this.install=0;this.host.installProgress(0);this.host.toast('需要先取得 C4。');return;}
   if(step.id==='plant')this.host.plantC4();
   this.host.installProgress(0);this.complete();
  }
 }
 releaseHold(){
  if(this.stepDef.kind==='install'&&this.install>0){this.install=0;this.host.installProgress(0);}
 }
 /** F 键：只对需要确认的步骤生效，返回 true 表示这次 F 被战役吃掉了。 */
 interact(){
  if(!this.active||this.done)return false;
  const step=this.stepDef;
  if(!this.active||this.done)return false;
  if(!this.inside(step,this.host.playerPos()))return false;
  if(step.kind==='extract'&&this.host.extractReady?.(step)===false){
   this.host.toast('C4 还在倒计时；确认信号源被摧毁后再登机。');
   return true;
  }
  if(step.npc&&!this.host.hasLiveNpc(step.npc)){
   this.host.toast('目标人物已倒下，当前章节将从头重来。');
   return true;
  }
  if(step.npc&&!this.host.npcInteractable(step)){
   this.host.toast('走到人物面前，确保没有墙体遮挡后再交谈。');
   return true;
  }
  if(step.id==='statue'&&!this.host.npcInteractable(step)){
   this.host.toast('走到石虎前并面向它，再按 F。');
   return true;
  }
  if(step.kind==='qte'&&this.qteBusy){this.host.toast('小游戏正在进行。');return true;}
  if(step.id==='signal'){
   // 信号棒：必须先点燃（主循环会顺手把直升机叫来），点不着就不给过。
   if(!this.host.flareSignal())return true;
   if(step.speech&&!this.said){
    const token=this.stepToken;this.said=true;
    this.host.say(step.speech,()=>{if(this.stepToken===token)this.complete();});
    return true;
   }
   this.complete();return true;
  }
  // 需要交互的台词在这里才开口；说完再结算这一步。
  if((step.kind==='talk'||step.kind==='interact'||step.kind==='extract'||step.speechWhen==='interact')&&step.speech&&!this.said){
   const token=this.stepToken;
   this.said=true;
   this.host.say(step.speech,()=>{if(this.stepToken===token)this.complete();});
   return true;
  }
  if(step.kind==='talk'||step.kind==='reach'||step.kind==='extract'||step.kind==='interact'){this.complete();return true;}
  if(step.kind==='clear'){
   // 确认前必须真打完了：不然跑过去按 F 就算过关
   if(this.host.remainingEnemies()>0){this.host.toast('区域内还有敌人。');return true;}
   this.complete();return true;
  }
  if(step.kind==='qte'&&!this.qteBusy){this.beginQte();return true;}
  if(step.kind==='aed')return true; // 由主循环的 AED 三段流程调用 finishAed()
  return false;
 }
 /** AED 三段（贴片 → 插头 → 绿键）全部做完时由主循环调用。 */
 finishAed(){
  if(this.stepDef.kind==='aed')this.complete();
 }
 /** 背包拿到物品时调用。 */
 completePickup(item:string){
  const step=this.stepDef;
  const matches=step.pickupAtSite
   ?this.inside(step,this.host.playerPos())&&step.drops?.some(drop=>drop.item===item)
   :step.item===item;
  if(step.kind==='pickup'&&matches){
   if(step.speech&&!this.said){
    const token=this.stepToken;
    this.said=true;
    this.host.say(step.speech,()=>{if(this.stepToken===token)this.complete();});
    return;
   }
   this.complete();
  }
 }
 qteFinished(ok:boolean){
  this.qteBusy=false;
  if(ok)this.qteDone=true;
  if(ok)this.complete();else this.host.toast('失败，可以再来一次。');
 }
 cancelQte(){if(!this.qteBusy)return;this.qteBusy=false;this.generation++;this.host.toast('小游戏已退出，按 F 可以重来。');}
 private restartCurrentStep(){this.generation++;this.qteBusy=false;this.install=0;this.stepTime=0;this.fired=false;this.stepToken++;this.host.spawnEnemies(this.stepDef);this.stepEnemies=(this.stepDef.enemies??[]).reduce((n,g)=>n+g.count,0);}
 canSkipOptional(){return this.stepDef.optional===true;}
 private complete(quietReward=false){
  const step=this.stepDef,ch=this.chapterDef;
  // 步骤完成时才把这一格的战利品摆到地上，玩家自己走过去捡。
  if(step.kind!=='pickup'&&step.drops?.length)this.host.spawnDrops(step);
  if(!quietReward)this.host.giveReward(step.reward,step);
  this.host.stepCompleted(step);
  if(step.flag)this.host.toast(`记录：${step.title} 完成`);
  this.install=0;
  const last=this.stepIndex>=ch.steps.length-1;
  if(last){
   this.host.chapterDone(ch);
   if(this.chapter>=CHAPTERS.length-1){this.done=true;this.host.allDone();return;}
   this.enterChapter(this.chapter+1);
   return;
  }
  if(step.id==='food'&&this.legacyFireCompleted){
   this.stepIndex=ch.steps.findIndex(s=>s.id==='quiz');this.legacyFireCompleted=false;
  }else this.stepIndex++;
  this.enterStep();
 }
 /** 跳过支线。 */
 skip(){
  if(!this.canSkipOptional())return;
  const ch=this.chapterDef;
  if(this.stepIndex>=ch.steps.length-1){this.enterChapter(this.chapter+1);return;}
  this.stepIndex++;this.enterStep();
 }
 /** 存档用。 */
 snapshot(){return {chapter:this.chapter,step:this.stepIndex,stepId:this.stepDef.id,legacyFireCompleted:this.legacyFireCompleted,notes:this.notes.slice(),time:this.time,stepTime:this.stepTime,install:this.install};}
 restore(data:{chapter:number;step:number;stepId?:string;legacyFireCompleted?:boolean;notes?:{chapter:number;text:string}[];time?:number;stepTime?:number;install?:number}|undefined){
  this.trace.push('restore:'+(data?.chapter??-1));
  if(!data)return false;
  this.chapter=Math.max(0,Math.min(data.chapter,CHAPTERS.length-1));
  this.stepIndex=Math.max(0,Math.min(data.step,this.chapterDef.steps.length-1));
  if(data.stepId){
   const index=this.chapterDef.steps.findIndex(step=>step.id===data.stepId);
   if(index>=0)this.stepIndex=index;
  }
  this.legacyFireCompleted=!!data.legacyFireCompleted;
  this.notes=Array.isArray(data.notes)?data.notes.slice():[];
  this.active=true;this.done=false;
  this.enterStep();
  this.time=Math.max(0,data.time??0);this.stepTime=Math.max(0,data.stepTime??0);this.install=Math.max(0,Math.min(data.install??0,this.stepDef.seconds??0));
  return true;
 }
}
