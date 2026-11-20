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

 private host:Host;

 constructor(host:Host){this.host=host;}

 get chapterDef():ChapterDef{return CHAPTERS[Math.min(this.chapter,CHAPTERS.length-1)];}
 get stepDef():StepDef{const c=this.chapterDef;return c.steps[Math.min(this.stepIndex,c.steps.length-1)];}
 get totalSteps(){return CHAPTERS.reduce((n,c)=>n+c.steps.length,0);}
 get stepNumber(){let n=0;for(let i=0;i<this.chapter;i++)n+=CHAPTERS[i].steps.length;return n+this.stepIndex+1;}

 start(){
  this.trace.push('start');
  this.chapter=0;this.stepIndex=0;this.notes=[];this.active=true;this.done=false;this.time=0;
  this.enterChapter(0);
 }
 /** 死亡/失败：回到本章开头，不扣章节进度。 */
 restartChapter(){
  this.stepIndex=0;this.install=0;this.qteBusy=false;this.qteDone=false;
  this.enterStep(true);
 }
 enterChapter(index:number){
  this.trace.push('enter:'+index);
  this.chapter=Math.max(0,Math.min(index,CHAPTERS.length-1));
  this.stepIndex=0;
  // 直接跳章（QA、读档、死亡重来）也要把状态机点着，否则 update 会一直早退
  this.active=true;this.done=false;
  const ch=this.chapterDef;
  this.host.chapterCard(ch);
  this.host.journalNote(ch.index,ch.note);
  this.notes.push({chapter:ch.index,text:ch.note});
  this.enterStep();
 }
 private enterStep(fresh=false){
  const ch=this.chapterDef,step=this.stepDef;
  this.stepTime=0;this.install=0;this.qteBusy=false;this.qteDone=false;this.fired=false;
  this.host.objective(step.title,step.hint,this.progress());
  if(step.speech&&!fresh)this.host.say(step.speech);
  this.stepEnemies=0;
  if(step.enemies?.length)this.host.spawnEnemies(step);
  if(step.enemies)this.stepEnemies=step.enemies.reduce((n,g)=>n+g.count,0);
  if(step.drops?.length)this.host.spawnDrops(step);
  if(step.kind==='qte'&&step.qte&&!fresh)this.beginQte();
 }
 private beginQte(){
  const step=this.stepDef;
  if(!step.qte||this.qteBusy)return;
  this.qteBusy=true;
  this.host.startQte(step.qte,step,ok=>{
   this.qteBusy=false;
   if(ok){this.qteDone=true;this.complete();}
   else this.host.toast('没过，按 F 再来一次。');
  });
 }
 /** HUD 用的进度文本。 */
 progress(){
  const step=this.stepDef;
  if(step.kind==='clear'){const left=this.host.remainingEnemies();return `剩余 ${Math.max(0,left)}`;}
  if(step.kind==='defend')return `守点 ${Math.max(0,Math.ceil((step.seconds??0)-this.stepTime))}s`;
  if(step.kind==='install')return `${Math.round(Math.min(1,this.install/(step.seconds??3))*100)}%`;
  if(step.window)return `限时 ${Math.max(0,Math.ceil(step.window-this.stepTime))}s`;
  return '';
 }
 update(dt:number){
  if(!this.active||this.done)return;
  this.time+=dt;this.stepTime+=dt;
  const step=this.stepDef;
  const p=this.host.playerPos();
  const inside=this.inside(step,p);

  if(step.kind==='reach'&&inside){this.complete();return;}
  if(step.kind==='clear'&&this.host.remainingEnemies()<=0&&this.stepEnemies>0){
   // 敌人全灭后还要回到点位确认，避免"隔着 200 米自动过关"
   if(inside)this.host.objective(step.title,'回点位确认 · 按 F',this.progress());
   return;
  }
  if(step.kind==='pickup')return; // 由背包回调 completePickup
  if(step.kind==='defend'){
   if(inside&&this.host.remainingEnemies()>=0)this.install+=dt;
   if(this.install>=(step.seconds??60))this.complete();
   else if(inside)this.host.objective(step.title,step.hint,`守点 ${Math.max(0,Math.ceil((step.seconds??60)-this.install))}s`);
   return;
  }
  if(step.window&&!step.optional&&this.stepTime>step.window&&!this.fired){
   this.fired=true;this.host.toast('时间到，这一项作废。');
   this.complete(true);
  }
  if(step.window&&step.optional&&this.stepTime>step.window&&!this.fired){
   this.fired=true;this.host.toast('支线窗口关闭。');
   this.skip();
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
  if(step.kind!=='install')return;
  if(!this.inside(step,this.host.playerPos()))return;
  this.install+=dt;
  this.host.installProgress(Math.min(1,this.install/(step.seconds??3)));
  if(this.install>=(step.seconds??3)){this.host.installProgress(0);this.complete();}
 }
 /** F 键：只对需要确认的步骤生效，返回 true 表示这次 F 被战役吃掉了。 */
 interact(){
  if(!this.active||this.done)return false;
  const step=this.stepDef;
  if(!this.active||this.done)return false;
  if(!this.inside(step,this.host.playerPos()))return false;
  if(step.kind==='talk'||step.kind==='reach'||step.kind==='extract'){this.complete();return true;}
  if(step.kind==='clear'){
   // 确认前必须真打完了：不然跑过去按 F 就算过关
   if(this.host.remainingEnemies()>0){this.host.toast('区域内还有敌人。');return true;}
   this.complete();return true;
  }
  if(step.kind==='qte'&&!this.qteBusy){this.beginQte();return true;}
  return false;
 }
 /** 背包拿到物品时调用。 */
 completePickup(item:string){
  const step=this.stepDef;
  if(step.kind==='pickup'&&step.item===item)this.complete();
 }
 qteFinished(ok:boolean){
  this.qteBusy=false;
  if(ok)this.qteDone=true;
  if(ok)this.complete();else this.host.toast('失败，可以再来一次。');
 }
 private complete(quietReward=false){
  const step=this.stepDef,ch=this.chapterDef;
  if(!quietReward)this.host.giveReward(step.reward,step);
  if(step.flag)this.host.toast(`记录：${step.title} 完成`);
  this.install=0;
  const last=this.stepIndex>=ch.steps.length-1;
  if(last){
   this.host.chapterDone(ch);
   if(this.chapter>=CHAPTERS.length-1){this.done=true;this.host.allDone();return;}
   this.chapter++;this.stepIndex=0;this.enterStep();
   return;
  }
  this.stepIndex++;this.enterStep();
 }
 /** 跳过支线。 */
 skip(){
  const ch=this.chapterDef;
  if(this.stepIndex>=ch.steps.length-1){this.chapter++;this.stepIndex=0;this.enterStep();return;}
  this.stepIndex++;this.enterStep();
 }
 /** 存档用。 */
 snapshot(){return {chapter:this.chapter,step:this.stepIndex,notes:this.notes.slice(),time:this.time};}
 restore(data:{chapter:number;step:number;notes?:{chapter:number;text:string}[];time?:number}|undefined){
  this.trace.push('restore:'+(data?.chapter??-1));
  if(!data)return false;
  this.chapter=Math.max(0,Math.min(data.chapter,CHAPTERS.length-1));
  this.stepIndex=Math.max(0,Math.min(data.step,this.chapterDef.steps.length-1));
  this.notes=Array.isArray(data.notes)?data.notes.slice():[];
  this.active=true;this.done=false;
  this.enterStep(true);
  return true;
 }
}
