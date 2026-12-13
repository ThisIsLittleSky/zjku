import test from 'node:test';
import assert from 'node:assert/strict';
import {Campaign} from '../src/campaign/runner.ts';
import {CHAPTERS,CHAPTER_COUNT,STASHES,stepTotal} from '../src/campaign/script.ts';
import {Inventory,SLOTS,ITEMS} from '../src/campaign/inventory.ts';
import type {Host,StepDef} from '../src/campaign/types.ts';

/** 一个只记账、不碰 DOM 的 Host，用来跑通状态机。 */
function fakeHost(){
 const log:{kind:string;text:string}[]=[];
 let stance={x:0,y:0,z:0};
 let alive=0;
 const host:Host={
  toast:text=>log.push({kind:'toast',text}),
  playerPos:()=>stance,
  say:(lines,done)=>{log.push({kind:'say',text:lines.map(l=>l.text).join('/')});done?.();},
  // 测试里没有对话层：永远“不在说话”，信号棒永远点得着
  isTalking:()=>false,
  flareSignal:()=>true,
  hasItem:()=>true,
  consumeItem:()=>true,
  hasLiveNpc:()=>true,
  npcInteractable:()=>true,
  plantC4:()=>{},
  stepCompleted:()=>{},
  cancelQte:()=>{},
  spawnEnemies:step=>{alive=(step.enemies??[]).reduce((n,g)=>n+g.count,0);},
  spawnDrops:step=>log.push({kind:'drops',text:String(step.drops?.length??0)}),
  remainingEnemies:()=>alive,
  giveReward:reward=>{if(reward?.items)log.push({kind:'items',text:reward.items.join(',')});},
  journalNote:(chapter,note)=>log.push({kind:'note',text:`${chapter}:${note}`}),
  chapterCard:chapter=>log.push({kind:'chapter',text:chapter.title}),
  objective:title=>log.push({kind:'objective',text:title}),
  startQte:(id,step,done)=>{log.push({kind:'qte',text:id});done(true);},
  installProgress:()=>{},
  chapterDone:chapter=>log.push({kind:'done',text:chapter.title}),
  allDone:()=>log.push({kind:'allDone',text:'ending'}),
 };
 return {host,log,moveTo:(x:number,z:number,y=0)=>{stance={x,y,z};},killAll:()=>{alive=0;},alive:()=>alive};
}

test('north C4 guards must be cleared and blocked installation never consumes the item',()=>{
 const f=fakeHost();let consumed=0,armed=0,clear=false;
 f.host.consumeItem=()=>{consumed++;return true;};f.host.plantC4=()=>{armed++;};f.host.canInstall=()=>clear;
 const c=new Campaign(f.host);c.enterChapter(12);f.moveTo(-30,-211,1);
 c.interact();assert.equal(c.stepDef.id,'go');
 f.killAll();c.interact();assert.equal(c.stepDef.id,'plant');
 c.hold(4);assert.equal(consumed,0);assert.equal(armed,0);
 clear=true;c.hold(1);c.releaseHold();c.hold(2);assert.equal(armed,0);
 c.hold(1.1);assert.equal(armed,1);assert.equal(consumed,1);
 c.hold(10);assert.equal(armed,1);
});

test('ignition starts one continuous flight countdown and landing unlocks boarding',()=>{
 const f=fakeHost();const c=new Campaign(f.host);
 let lit=false,landed=false;
 f.host.flareSignal=()=>lit;
 f.host.extractReady=()=>landed;
 c.enterChapter(13);f.moveTo(-173,-206);
 c.interact();c.update(10);assert.equal(c.stepDef.id,'signal');
 lit=true;c.interact();assert.equal(c.stepDef.id,'defend');assert.equal(c.flightRemaining,100);
 f.moveTo(-130,-190);c.update(42);assert.equal(c.flightRemaining,58);
 const restored=new Campaign(f.host);restored.restore(c.snapshot());
 restored.update(57.99);assert.equal(restored.stepDef.id,'defend');
 restored.update(.01);assert.equal(restored.stepDef.id,'board');
 f.moveTo(-169,-200);restored.interact();assert.equal(restored.stepDef.id,'board');
 landed=true;restored.interact();assert.equal(restored.chapter,14);
 restored.update(.01);assert.equal(restored.done,true);
});

test('removed emblem souvenir frees its old slot without discarding other rewards',()=>{
 const bag=new Inventory();
 bag.load(JSON.parse('{"slots":["relic","katana","flare"]}'));
 assert.equal(bag.at(0),null);assert.equal(bag.at(1),'katana');assert.equal(bag.at(2),'flare');
 assert.equal(Object.hasOwn(ITEMS,'relic'),false);
});

test('every chapter has steps and sits inside the campus bounds',()=>{
 assert.equal(CHAPTER_COUNT,CHAPTERS.length);
 assert.ok(stepTotal()>20,'章节总数太少');
 for(const chapter of CHAPTERS){
  assert.ok(chapter.steps.length>0,`${chapter.title} 没有步骤`);
  for(const step of chapter.steps){
   assert.ok(Math.abs(step.x)<320,`${step.id} x 越界`);
   assert.ok(Math.abs(step.z)<340,`${step.id} z 越界`);
   assert.ok((step.radius??5)>0,`${step.id} 半径非法`);
  }
 }
});

test('the campaign can be walked from the gate to the ending',()=>{
 const rig=fakeHost();
 const campaign=new Campaign(rig.host);
 campaign.start();
 assert.equal(campaign.chapter,0);
 assert.equal(rig.log.filter(l=>l.kind==='chapter').length,1,'开局应播一次章节卡');

 let guard=0;
 while(!campaign.done&&guard++<400){
  const step:StepDef=campaign.stepDef;
  rig.moveTo(step.x,step.z,step.y??0);
  rig.killAll();
  // 需要按住 F 的步骤给足时间；其余靠 interact / 自动判定
  if(step.kind==='install'){for(let i=0;i<80&&!campaign.done;i++)campaign.hold(.1);}
  else if(step.kind==='defend'){for(let i=0;i<700&&!campaign.done;i++)campaign.update(.5);}
  else if(step.kind==='pickup')campaign.completePickup(step.item??step.drops![0].item);
  // AED 的三段（贴片 → 插头 → 绿键）在真机里由主循环的准星判定驱动，这里直接收尾
  else if(step.kind==='aed')campaign.finishAed();
  else campaign.interact();
  campaign.update(.1);
  if(campaign.stepDef===step&&step.kind==='reach')campaign.update(.1);
 }
 assert.ok(campaign.done,'走不到结尾，卡在 '+(campaign.chapter+1)+' 章 '+campaign.stepDef.id);
 assert.equal(rig.log.filter(l=>l.kind==='allDone').length,1);
 assert.equal(campaign.chapter,CHAPTERS.length-1);
});

test('supplies require a local pickup before the keeper, fire and senior',()=>{
 const rig=fakeHost(),campaign=new Campaign(rig.host);
 campaign.enterChapter(6);
 assert.deepEqual(campaign.chapterDef.steps.map(s=>s.id),['food','keeper','fire','quiz']);
 const food=campaign.stepDef;
 campaign.skip();campaign.completePickup('medkit');
 assert.equal(campaign.stepDef.id,'food');
 rig.moveTo(food.x,food.z);campaign.interact();campaign.update(600);
 assert.equal(campaign.stepDef.id,'food');
 campaign.completePickup('food-chicken');
 assert.equal(campaign.stepDef.id,'keeper');
 const saved=campaign.snapshot();
 campaign.restore({...saved,step:0});
 assert.equal(campaign.stepDef.id,'keeper');
 campaign.restore({...saved,stepId:'food',legacyFireCompleted:true});
 campaign.completePickup('medkit');
 assert.equal(campaign.stepDef.id,'quiz');
});

test('tug locks the lighter behind a victory and cannot be skipped',()=>{
 const f=fakeHost(),c=new Campaign(f.host);let finish:((ok:boolean)=>void)|undefined;
 f.host.startQte=(_id,_step,done)=>{finish=done;};
 c.enterChapter(8);f.moveTo(-28,-120);c.skip();assert.equal(c.stepDef.id,'tug');
 c.interact();assert.ok(finish);assert.ok(!f.log.some(e=>e.kind==='drops'&&e.text==='1'));
 finish(false);assert.equal(c.stepDef.id,'tug');
 c.interact();finish(true);assert.equal(c.stepDef.item,'lighter');assert.equal(c.stepDef.drops?.[0].item,'lighter');
});

test('optional challenges wait for the player to skip them',()=>{
 const rig=fakeHost(),campaign=new Campaign(rig.host);
 const chapter=CHAPTERS.find(c=>c.steps.some(s=>s.optional))!;
 const index=chapter.steps.findIndex(s=>s.optional);
 campaign.restore({chapter:chapter.index,step:index});
 const step=campaign.stepDef;
 campaign.update(600);assert.equal(campaign.stepDef,step);
 campaign.skip();assert.notEqual(campaign.stepDef,step);
});

test('inventory stacks heals and food, keeps the letter out of the slots and refuses overflow',()=>{
 const bag=new Inventory();
 bag.reset();
 assert.equal(SLOTS,10);
 // 录取通知书不再是格子里的物品：按 X 随时调出，所以背包里不放它
 assert.equal(bag.has('letter'),false);
 assert.equal(bag.add('letter'),-3,'通知书不占格子');
 assert.equal(bag.items.filter(Boolean).length,0,'重置后十格是空的');
 const kit=bag.add('medkit');
 assert.ok(kit>=0,'急救包应当放得进去');
 for(let i=0;i<3;i++)assert.equal(bag.add('medkit'),kit,'急救包应当叠在同一格');
 assert.equal(bag.countAt(kit),4,'叠了四个');
 const burger=bag.add('food-burger');
 assert.ok(burger>=0&&burger!==kit,'食物另占一格');
 assert.ok(bag.add('food-burger')>=0);
 assert.equal(bag.countAt(burger),2,'汉堡能叠');
 bag.add('flare');bag.add('lighter');
 // 十格背包：把剩下的格子逐个塞满，再放不下的东西才该被拒
 // 用不重复、不叠的武器把剩下的格子占满
 for(const w of ['knife','deagle','awp','ak','m72','thompson'])bag.add(w);
 assert.equal(bag.items.filter(Boolean).length,SLOTS,'十格都占上了');
 assert.equal(bag.add('key-car'),-1,'十格满了应当放不进去');
 assert.equal(bag.consume(kit),'medkit');
 assert.equal(bag.countAt(kit),3,'用掉一个只减数量');
 assert.equal(bag.removeAt(burger),'food-burger','丢东西丢掉整叠');
 assert.equal(bag.at(burger),null);
 assert.ok(bag.add('c4')>=0,'腾出来的格子要能用');
});

test('weapons carry their own slot and food restores health',()=>{
 const bag=new Inventory();
 bag.reset();
 bag.clear();
 assert.equal(bag.add('deagle',{clip:7}),0);
 assert.equal(bag.clipAt(0),7);
 assert.equal(ITEMS.deagle.weapon,'deagle');
 assert.equal(bag.add('deagle',{clip:3}),1,'同型号枪各占一格');
 assert.equal(bag.clipAt(1),3);
 assert.equal(bag.clipAt(0),7,'另一把沙鹰的弹匣互不影响');
 const slot=bag.add('food-burger');
 const eaten=bag.removeAt(slot);
 assert.equal(ITEMS[eaten!].kind,'food');
 assert.ok((ITEMS[eaten!].heal??0)>0);
});

test('ammo never takes a slot and stashes stay inside the map',()=>{
 const bag=new Inventory();
 bag.reset();
 const before=bag.filled();
 assert.equal(bag.add('ammo-pistol'),-2);
 assert.equal(bag.add('ammo-rifle'),-2);
 assert.equal(bag.filled(),before);
 assert.equal(ITEMS['ammo-pistol'].ammo?.n,50);
 assert.equal(ITEMS['ammo-rocket'].ammo?.id,'m72');
 assert.equal(STASHES.length,5);
 for(const stash of STASHES){
  assert.ok(Math.abs(stash.x)<320&&Math.abs(stash.z)<340,`储物点越界：${stash.label}`);
  assert.ok(stash.items.length>0);
  for(const item of stash.items)assert.ok(Object.hasOwn(ITEMS,item),`未知物品：${item}`);
 }
});

test('a rooftop step cannot be cleared from street level',()=>{
 const rig=fakeHost();
 const campaign=new Campaign(rig.host);
 campaign.restore({chapter:2,step:0}); // Ch.2 第三步「沿环形钢梯上到圆顶」带 y=8.9
 for(let guard=0;guard<20&&campaign.chapter===2&&campaign.stepDef.id!=='climb';guard++){
  const step=campaign.stepDef;
  rig.moveTo(step.x,step.z,step.y??0);rig.killAll();
  if(step.kind==='pickup')campaign.completePickup(step.item??'');
  else campaign.interact();
  campaign.update(.1);
 }
 assert.equal(campaign.stepDef.id,'climb');
 const climb=campaign.stepDef;
 rig.moveTo(climb.x,climb.z,0);               // 站在楼底
 campaign.update(.1);
 assert.equal(campaign.stepDef.id,'climb','在楼下不该算到位');
 rig.moveTo(climb.x,climb.z,9);               // 站到圆顶
 campaign.update(.1);
 assert.notEqual(campaign.stepDef.id,'climb','上了圆顶应该过关');
});

test('inventory drag keeps stacked quantities and the selected slot data together',()=>{
 const bag=new Inventory();
 const a=bag.add('medkit'),b=bag.add('food-burger');
 bag.add('medkit');
 assert.equal(bag.swap(a,-1),false);
 assert.equal(bag.swap(a,b),true);
 assert.equal(bag.at(a),'food-burger');
 assert.equal(bag.at(b),'medkit');
 assert.equal(bag.countAt(b),2);
 assert.equal(bag.swap(b,9),true);
 assert.equal(bag.at(b),null);
 assert.equal(bag.countAt(9),2);
});
