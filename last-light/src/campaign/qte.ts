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
 /** 拔河对面还站着几个人（每死一个就少一分力） */
 crew?:number;
 /** 拔河时红线位置回调：0 在对面那头，1 在玩家这头 */
 onTug?:(pull:number)=>void;
 onDone:(ok:boolean)=>void;
}

const TITLES:Record<string,string>={
 cpr:'心肺复苏 · 跟随节拍完成 30 次按压',
 aed:'AED 除颤',
 tug:'拔河 · 把红线拽过来',
 skate:'滑板过障碍',
 fire:'灭火器 · 对准火根',
 minigun:'加特林 · 守住操场',
 'quiz-teacher':'学长的四道题',
 'quiz-shop':'明湖行动问答 · 答对一题 25 金币',
};

export class Qte{
 readonly id:QteId;
 private el:HTMLElement;
 private options:QteOptions;
 private finished=false;
 private t=0;
 private raf=0;
 private cleanups:(()=>void)[]=[];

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
 private skateClock=0;
 private skateLane:'left'|'right'='left';
 private tugHeld=false;
 private tugPressedCycle=-1;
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
   case 'quiz-shop':return this.buildQuiz(SHOP_QUESTIONS,1);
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

 // ————— 心肺复苏：跟着节拍器按 30 下，不进窗只是不算，不判失败 —————
 private buildCpr(){
  this.bar('跟随屏幕节拍按下空格或 F · 完成 30 次按压','0%');
  this.body().innerHTML+=`<p class="qte-note">以亮起的节拍提示为准。按早或按晚不计数，可继续跟拍。</p><div class="qte-beat"><i id="qte-beat"></i></div>`;
  this.hint('空格 / F 按压 · Esc 退出');
  this.cprClock=0;this.cprHits=0;this.cprPressedBeat=-1;
 }
 private cprClock=0;
 private cprHits=0;
 private cprPressedBeat=-1;
 private readonly cprStart=20;   // 前 20 下算热身，可以先找节拍
 private cprCycle=.82;
 private updateCpr(dt:number){
  this.cprClock+=dt;
  const beat=Math.floor(this.cprClock/this.cprCycle);
  const phase=this.cprClock-beat*this.cprCycle;
  const dot=this.el.querySelector('#qte-beat') as HTMLElement|null;
  if(dot){
   const near=phase<.34||phase>this.cprCycle-.12;
   dot.style.transform=`scale(${near?1.55:.9})`;
   dot.style.opacity=near?'1':'.35';
  }
  this.setFill(this.cprHits/30);
  this.meter(`${this.cprHits} / 30${this.cprHits<this.cprStart?' · 找节拍':''}`);
  if(this.cprHits>=30)this.finish(true);
 }
 private pressCpr(){
  const beat=Math.floor(this.cprClock/this.cprCycle);
  const phase=this.cprClock-beat*this.cprCycle;
  // 允许在「嗒」前后一点点按：进窗才算一下，同一拍只算一次。
  const inWindow=phase<.34||phase>this.cprCycle-.12;
  if(inWindow&&this.cprPressedBeat!==beat){
   this.cprPressedBeat=beat;
   this.cprHits++;
   this.setFill(this.cprHits/30);
   this.meter(`${this.cprHits} / 30`);
   return;
  }
  // 压偏/压早：只给反馈，不判失败。
  this.meter(`${this.cprHits} / 30 · 跟上节拍`);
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

 // ————— 拔河：对面人数决定回拉速度；绿灯按空格快速发力，长按是慢速替代 —————
 private buildTug(){
  this.tugCrew=Math.max(0,Math.min(5,this.options.crew??5));
  this.bar(this.tugCrew>0?`对面 ${this.tugCrew} 个人在拉 · 看绿灯发力`:'对面没人了 · 看绿灯发力','32%');
  this.body().innerHTML+='<div class="qte-steps"><div class="qte-step on" id="tug-cue">等待发力窗口</div></div><p class="qte-note">绿灯亮时按空格，拉力更强；按住空格也能慢慢拉回红线。</p>';
  this.hint('绿灯时按空格 · 按住可持续发力 · Esc 退出');
  this.pull=.32;
 }
 private tugCrew=5;
 private updateTug(dt:number){
  // 绿灯节拍能快速推进；长按是较慢但可用的替代输入。对面人数越多，红线回退越快。
  const decay=(.01+.015*this.tugCrew)*(this.options.strong?.7:1);
  this.pull=Math.max(0,this.pull-dt*decay);
  if(this.tugHeld)this.pull=Math.min(1,this.pull+dt*.11*(this.options.strong?1.15:1));
  const ready=this.t%1.3<.38;
  const cue=this.el.querySelector('#tug-cue') as HTMLElement|null;
  if(cue){cue.textContent=ready?'发力！现在按空格':'等待发力窗口';cue.classList.toggle('on',ready);}
  this.setFill(this.pull);
  this.meter(this.tugCrew>0?`红线 ${Math.round(this.pull*100)}% · 对面 ${this.tugCrew} 人`:`红线 ${Math.round(this.pull*100)}%`);
  this.options.onTug?.(this.pull);
  if(this.pull>=1)this.finish(true);
 }
 private pressTug(){
  const cycle=Math.floor(this.t/1.3);
  if(cycle===this.tugPressedCycle)return;
  this.tugPressedCycle=cycle;
  const ready=this.t%1.3<.38;
  this.pull=Math.min(1,this.pull+(ready?.18:.035)*(this.options.strong?1.15:1));
  this.setFill(this.pull);
  this.options.onTug?.(this.pull);
  // 拉满就当场结算：以前只在下一帧的衰减之后再判，顶到 100% 会立刻被拽回 99%，
  // 于是永远差一点点过不了。
  if(this.pull>=1)this.finish(true);
 }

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
  this.bar('A/D 选路线 · 障碍亮起时按空格起跳','0%');
  this.body().innerHTML+=`<div class="qte-steps"><div class="qte-step on" id="skate-lane">路线：左</div><div class="qte-step" id="skate-cue">障碍正在接近</div></div><p class="qte-note">每次跳跃前选左或右。落点正确且在起跳窗口内才会通过；失误可重试当前障碍。</p>`;
  this.hint('A / ← 左 · D / → 右 · 空格起跳');
  this.skateIndex=0;this.skateAir=0;this.skateClock=0;this.skateLane='left';
 }
 private updateSkate(dt:number){
  this.skateClock+=dt;
  const phase=this.skateClock%2.2;
  const cue=this.el.querySelector('#skate-cue') as HTMLElement|null;
  const lane=this.el.querySelector('#skate-lane') as HTMLElement|null;
  const ready=phase>=1.05&&phase<=1.55;
  if(cue){cue.textContent=ready?'起跳！':phase<1.05?'障碍正在接近':'窗口已过 · 等下一次';cue.classList.toggle('on',ready);}
  if(lane)lane.textContent=`路线：${this.skateLane==='left'?'左':'右'}`;
  if(this.skateAir>0)this.skateAir=Math.max(0,this.skateAir-dt);
  this.setFill(this.skateIndex/3);
  this.meter(`${this.skateIndex} / 3 · 第 ${this.skateIndex+1} 个障碍`);
 }
 private pressSkate(){
  const phase=this.skateClock%2.2;
  if(this.skateAir>0)return;
  if(phase<1.05||phase>1.55){this.meter(`${this.skateIndex} / 3 · 时机不对，再看起跳提示`);return;}
  const expected=this.skateIndex%2===0?'left':'right';
  if(this.skateLane!==expected){this.meter(`${this.skateIndex} / 3 · 路线错误，重试当前障碍`);return;}
  this.skateAir=.42;this.skateClock=0;this.skateIndex++;
  if(this.skateIndex>=3)this.finish(true);
 }

 // ————— 答题：学长四题答对一题过；商店抽三题，答对一题得奖励 —————
 private buildQuiz(pool:Question[],need:number){
  const count=this.id==='quiz-teacher'?pool.length:Math.min(3,pool.length);
  // 学长的题固定顺序（Java 之父 → git → 面向对象 → 1+1），选项也不打乱：
  // 玩家抱怨「问题顺序不对」，所以这里不再洗牌。
  this.questions=pickQuestions(pool,count,this.id==='quiz-shop').map(q=>this.id==='quiz-shop'?shuffleOptions(q):q);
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
  if(!down){if(this.id==='tug'&&code==='Space')this.tugHeld=false;return code==='Space'||code==='KeyF';}
  switch(this.id){
   case 'cpr':if(code==='Space'||code==='KeyF'){this.pressCpr();return true;}break;
   case 'aed':if(/^Digit[1-3]$/.test(code)){this.keyAed(Number(code.slice(5)));return true;}break;
   case 'tug':if(code==='Space'){if(this.tugHeld)return true;this.tugHeld=true;this.pressTug();return true;}break;
   case 'skate':
    if(code==='KeyA'||code==='ArrowLeft'){this.skateLane='left';return true;}
    if(code==='KeyD'||code==='ArrowRight'){this.skateLane='right';return true;}
    if(code==='Space'){this.pressSkate();return true;}
    break;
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
