import type {QteId} from './types.ts';
import {TEACHER_QUESTIONS,SHOP_QUESTIONS,pickQuestions,shuffleOptions,type Question} from './quiz.ts';

/**
 * 小游戏。全部自带状态机：mount 时画 DOM，update(dt) 推进，onKey 收键盘。
 * 通过调用 onDone(true)，失败/放弃调用 onDone(false)（放弃由调用方决定要不要算失败）。
 */
export interface QteOptions{
 id:QteId;
 /** 吃了大力丸：拔河省力 */
 strong?:boolean;
 onDone:(ok:boolean)=>void;
}

const TITLES:Record<string,string>={
 cpr:'心肺复苏 · 30 : 2',
 aed:'AED 除颤',
 tug:'拔河 · 把红线拽过来',
 skate:'滑板过障碍',
 fire:'灭火器 · 对准火根',
 minigun:'加特林 · 守住操场',
 'quiz-teacher':'学长的五个问题',
 'quiz-shop':'校园常识 · 答对一题 25 金币',
};

export class Qte{
 readonly id:QteId;
 private el:HTMLElement;
 private options:QteOptions;
 private finished=false;
 private t=0;
 private raf=0;
 private cleanups:(()=>void)[]=[];

 // cpr
 private pressWindow=0;
 private pressBeat=0;
 private hits=0;
 private misses=0;
 // aed
 private aedStep=0;
 // tug
 private pull=0;
 // fire
 private fireFuel=0;
 private fire=1;
 // skate
 private skateIndex=0;
 private skateAir=0;
 // quiz
 private questions:Question[]=[];
 private quizIndex=0;
 private quizRight=0;
 private quizWrong=0;

 constructor(el:HTMLElement,options:QteOptions){
  this.el=el;this.id=options.id;this.options=options;
  el.innerHTML=`<div class="qte-panel" id="qte-panel"><h3>${TITLES[options.id]??options.id}</h3><div id="qte-body"></div><div class="qte-foot"><span id="qte-hint">Esc 放弃</span><span id="qte-meter"></span></div></div>`;
  this.build();
 }

 private body(){return this.el.querySelector('#qte-body') as HTMLElement;}
 private hint(text:string){const n=this.el.querySelector('#qte-hint');if(n)n.textContent=text;}
 private meter(text:string){const n=this.el.querySelector('#qte-meter');if(n)n.textContent=text;}

 private build(){
  switch(this.id){
   case 'cpr':return this.buildCpr();
   case 'aed':return this.buildAed();
   case 'tug':return this.buildTug();
   case 'fire':return this.buildFire();
   case 'skate':return this.buildSkate();
   case 'quiz-teacher':return this.buildQuiz(TEACHER_QUESTIONS,1);
   case 'quiz-shop':return this.buildQuiz(SHOP_QUESTIONS,3);
   case 'minigun':return this.buildMinigun();
   default:return;
  }
 }

 private bar(label:string,fill='0%'){
  this.body().innerHTML=`<p class="qte-lead">${label}</p><div class="qte-track"><i id="qte-fill" style="width:${fill}"></i></div>`;
 }
 private setFill(fraction:number){
  const n=this.el.querySelector('#qte-fill') as HTMLElement|null;
  if(n)n.style.width=`${Math.max(0,Math.min(1,fraction))*100}%`;
 }

 // ————— 心肺复苏：跟着节拍按空格，30 下 —————
 private buildCpr(){
  this.bar('跟着节拍按压胸部 · 每一下都要落在亮点里');
  this.hint('空格 按压 · 缺口太大就失败');
  this.pressBeat=.9;
 }
 private updateCpr(dt:number){
  this.pressBeat-=dt;
  if(this.pressBeat<=0){
   // 没跟上
   this.misses++;
   this.pressBeat=.9;
   if(this.misses>=4)return this.finish(false);
   this.setFill(this.hits/30);
  }
  this.pressWindow=.9-this.pressBeat;
  if(this.pressWindow>.18&&this.pressWindow<.55){/* 命中窗 */}
  this.meter(`${this.hits} / 30`);
 }
 private pressCpr(){
  if(this.pressWindow>=.16&&this.pressWindow<=.62){this.hits++;this.pressBeat=.9;this.setFill(this.hits/30);}
  else {this.misses++;if(this.misses>=4)return this.finish(false);}
  if(this.hits>=30)this.finish(true);
 }

 // ————— AED：贴电极 → 插插头 → 按绿键 —————
 private buildAed(){
  const steps=['把电极片贴在胸口','把插头插进 AED','按下绿色的除颤键'];
  this.body().innerHTML=`<div class="qte-steps">${steps.map((s,i)=>`<div class="qte-step" data-step="${i}">${i+1}. ${s}</div>`).join('')}</div>`;
  this.hint('按 1 / 2 / 3 依次完成');
  this.markAed();
 }
 private markAed(){
  this.el.querySelectorAll('.qte-step').forEach((n,i)=>n.classList.toggle('on',i===this.aedStep));
  this.body().classList.remove('zap');
  this.meter(`${this.aedStep} / 3`);
 }
 private keyAed(digit:number){
  if(digit!==this.aedStep+1){this.finish(false);return;}
  this.aedStep++;
  if(this.aedStep>=3){this.body().classList.add('zap');this.finish(true);return;}
  this.markAed();
 }

 // ————— 拔河：连打空格，红线要过界 —————
 private buildTug(){
  this.bar('连打空格把红线拽过来','4%');
  this.hint('空格 用力 · 松手就退回去');
  this.pull=this.options.strong?.16:.04;
 }
 private updateTug(dt:number){
  this.pull-=dt*(this.options.strong?.055:.085);
  if(this.pull<0)this.pull=0;
  this.setFill(this.pull);
  this.meter(`${Math.round(this.pull*100)}%`);
  if(this.pull>=1)this.finish(true);
 }
 private pressTug(){this.pull=Math.min(1,this.pull+(this.options.strong?.075:.05));this.setFill(this.pull);}

 // ————— 灭火：按住 F 退火，火势自己会涨 —————
 private buildFire(){
  this.bar('对准火根，按住 F 喷','0%');
  this.hint('按住 F 喷射 · 火会自己变大');
  this.fireFuel=0;this.fire=1;
 }
 private updateFire(dt:number){
  const spraying=this.el.dataset.spraying==='1';
  if(spraying)this.fireFuel=Math.min(1,this.fireFuel+dt*.34);
  else this.fireFuel=Math.max(0,this.fireFuel-dt*.05);
  this.fire=Math.max(0,1-this.fireFuel);
  this.setFill(this.fireFuel);
  this.meter(`火势 ${Math.round(this.fire*100)}%`);
  if(this.fireFuel>=1)this.finish(true);
 }
 private holdFire(down:boolean){this.el.dataset.spraying=down?'1':'0';}

 // ————— 滑板：空格起跳，越过三个障碍 —————
 private buildSkate(){
  this.bar('空格起跳越过障碍','0%');
  this.hint('看准障碍过来的时机按空格');
  this.skateIndex=0;this.skateAir=0;
 }
 private updateSkate(dt:number){
  if(this.skateAir>0)this.skateAir=Math.max(0,this.skateAir-dt);
  this.setFill(this.skateIndex/3);
  this.meter(`${this.skateIndex} / 3`);
 }
 private pressSkate(){
  if(this.skateAir>0)return;           // 空中不能再跳
  this.skateAir=.42;
  this.skateIndex++;
  if(this.skateIndex>=3)this.finish(true);
 }

 // ————— 答题：学长 1 题过，商店 3 题拿钱 —————
 private buildQuiz(pool:Question[],need:number){
  const count=this.id==='quiz-teacher'?pool.length:Math.min(3,pool.length);
  this.questions=pickQuestions(pool,count).map(shuffleOptions);
  this.quizNeed=need;
  this.renderQuiz();
 }
 private quizNeed=1;
 private renderQuiz(){
  const q=this.questions[this.quizIndex];
  if(!q)return;
  this.body().innerHTML=`<p class="qte-lead">${q.q}</p><div class="qte-options">${q.options.map((o,i)=>`<button type="button" data-answer="${i}">${String.fromCharCode(65+i)} · ${o}</button>`).join('')}</div>${q.note?`<p class="qte-note">${q.note}</p>`:''}`;
  this.body().querySelectorAll('button[data-answer]').forEach(btn=>{
   const handler=()=>this.answer(Number((btn as HTMLElement).dataset.answer));
   btn.addEventListener('click',handler);
   this.cleanups.push(()=>btn.removeEventListener('click',handler));
  });
  this.hint(this.id==='quiz-shop'?'答错不扣分，可以再来':'答对任意一题就够');
  this.meter(`${this.quizRight} 对 / ${this.quizWrong} 错`);
 }
 private answer(index:number){
  const q=this.questions[this.quizIndex];
  if(!q)return;
  if(index===q.answer){
   this.quizRight++;
   if(this.quizRight>=this.quizNeed)return this.finish(true);
  }else this.quizWrong++;
  this.quizIndex++;
  if(this.quizIndex>=this.questions.length){
   if(this.quizRight>=this.quizNeed)return this.finish(true);
   return this.finish(false);
  }
  this.renderQuiz();
 }

 // ————— 加特林守点：不做小游戏，交给主循环的战斗 —————
 private buildMinigun(){
  this.body().innerHTML='<p class="qte-lead">战斗进行中 · 退回战斗界面</p>';
  this.hint('Esc 取消面板');
  this.finish(true);
 }

 // ————— 通用 —————
 update(dt:number){
  if(this.finished)return;
  this.t+=dt;
  switch(this.id){
   case 'cpr':this.updateCpr(dt);break;
   case 'tug':this.updateTug(dt);break;
   case 'fire':this.updateFire(dt);break;
   case 'skate':this.updateSkate(dt);break;
   default:break;
  }
 }
 /** 返回 true 表示按键被小游戏吃掉了。 */
 onKey(code:string,down:boolean):boolean{
  if(this.finished)return false;
  if(this.id==='fire'&&code==='KeyF'){this.holdFire(down);return true;}
  if(!down)return code==='Space'||code==='KeyF';
  switch(this.id){
   case 'cpr':if(code==='Space'||code==='KeyF'){this.pressCpr();return true;}break;
   case 'aed':if(/^Digit[1-3]$/.test(code)){this.keyAed(Number(code.slice(5)));return true;}break;
   case 'tug':if(code==='Space'){this.pressTug();return true;}break;
   case 'skate':if(code==='Space'){this.pressSkate();return true;}break;
   case 'quiz-teacher':case 'quiz-shop':
    if(/^Digit[1-4]$/.test(code)){this.answer(Number(code.slice(5))-1);return true;}
    break;
   default:break;
  }
  return code==='Space';
 }

 private finish(ok:boolean){
  if(this.finished)return;
  this.finished=true;
  this.dispose();
  this.options.onDone(ok);
 }

 dispose(){
  for(const fn of this.cleanups)fn();
  this.cleanups.length=0;
  this.el.innerHTML='';
  this.el.classList.add('hidden');
 }
}
