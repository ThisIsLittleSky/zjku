import './style.css';
import {DistantActor,UnitGroup} from './distant-actor';
import './handling.css';
import * as THREE from 'three';
import {Sky} from 'three/addons/objects/Sky.js';
import {Cinematic} from './cinematic';
import {LookInput} from './look-input';
import RAPIER from '@dimforge/rapier3d-compat';
import {Campus,LANDMARKS} from './world';
import {GrassField} from './grass.ts';
import {Equipment,Sound} from './equipment';
import {createUI,$,updateMissionList} from './ui';
import {OBJECTIVES,WEAPONS,objectiveReady,isSave,isFirearm} from './state';
import {KITS} from './classes';
import {buildActor,animateActor,type ActorRig} from './actors.ts';
import {loadGameAssets,loadAsset,hasAsset,assetStatus,copyAsset} from './asset-library';
import {CHARACTERS,CHARACTER_IDS,isCharacterId,type CharacterId} from './collection';
import {PlayerAvatar} from './player-avatar';
import {dressPickup} from './prop-models.ts';
import {buildCivilian,warmCivilians,playPose,tickPose} from './civilian.ts';
import {setTugVisible} from './campaign-props.ts';
import {buildCasualty,type Casualty} from './casualty.ts';
import {Rockets,explosionDamage} from './rocket';
import {ImpactFeedback,LandingSpring,surfaceOf,type SurfaceKind} from './feedback';
import {movementProfile,leanIntent,magnifiedFov} from './locomotion';
import {clearance} from './handling-collision';
import {Campaign} from './campaign/runner.ts';
import {Dialogue} from './campaign/dialogue.ts';
import {Journal} from './campaign/journal.ts';
import {Inventory,ITEMS} from './campaign/inventory.ts';
import {Qte} from './campaign/qte.ts';
import {renderShop,SHOP_ENTRIES,type ShopEntry} from './campaign/shop.ts';
import {playCredits,CREDITS} from './campaign/credits.ts';
import {CHAPTERS,STASHES} from './campaign/script.ts';
import type {Host,ItemId,QteId,Reward,StepDef} from './campaign/types.ts';
import {playChapterCard,setCoins,setObjective,renderSlots,showBoss,updateBoss} from './ui';

// Dev-only framing aid: ?menu=x,y,z,tx,ty,tz,fov pins the title shot for QA captures.
const MENU_VIEW=(()=>{const raw=new URLSearchParams(location.search).get('menu');if(!raw)return null;const n=raw.split(',').map(Number);return n.length===7&&n.every(Number.isFinite)?n:null;})();
import type {Mode,Weather,WeaponId,SaveData,ClassId} from './state';

createUI();
const SAVE_KEY='minghu-campaign-v3';
const CAMPAIGN_KEY='minghu-campaign-v4';
/** 开局随机发一个壳：异次元给学生换了身体，五次里总有一个不是学生。 */
function randomCharacter():CharacterId{
 const pool=CHARACTER_IDS.filter(id=>id!=='soldier');
 return pool[Math.floor(Math.random()*pool.length)]??'soldier';
}
const weatherNames:Record<Weather,string>={sun:'晴天',overcast:'阴天',snow:'雪天',sunset:'金色夕阳',night:'黑夜',rain:'雨天'};
const weatherOrder:Weather[]=['sunset','sun','overcast','rain','snow','night'];
interface Drone {distant?:DistantActor;poseTime?:number;hit:number;mesh:THREE.Group;rig:ActorRig;health:number;home:THREE.Vector3;cooldown:number;phase:number;stage:number;ally:boolean;wave:number;fire:number;dead:number;aimBlend:number;speed:number;stuck:number;pingAt?:number;stepAt?:number;melee?:boolean;kind?:'rifle'|'sniper'|'pistol'|'melee';power?:number;}
interface Loot {mesh:THREE.Group;id:string;name:string;collected:boolean;}
interface Effect {mesh:THREE.Object3D;life:number;velocity?:THREE.Vector3;}
interface Arrow {mesh:THREE.Mesh;velocity:THREE.Vector3;life:number;}

class Game {
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(80,innerWidth/innerHeight,.05,2200);
 physics!:RAPIER.World;campus!:Campus;grass?:GrassField;player!:RAPIER.RigidBody;collider!:RAPIER.Collider;controller!:RAPIER.KinematicCharacterController;
 sky=new Sky();sun=new THREE.DirectionalLight('#fff0ce',3.3);hemi=new THREE.HemisphereLight('#cbdfe5','#7b8063',2.3);snow!:THREE.Points;rain!:THREE.LineSegments;stars!:THREE.Points;
 feedback=new ImpactFeedback(this.scene);landing=new LandingSpring();grounded=false;surface:SurfaceKind='stone';feedbackRay=new THREE.Raycaster();
 motion=movementProfile({moving:false,forward:0,crouch:false,quiet:false,sprint:false,aim:false,lean:false,grounded:true,stamina:100});lean=0;scopeZoom=4;aimActive=false;
 character:CharacterId='soldier';avatar?:PlayerAvatar;thirdPerson=false;frontView=false;flying=false;lastSpaceTap=0;markerFocus:THREE.Vector2|undefined;ping:THREE.Vector3|null=null;pingMarker?:THREE.Group;pingAt=0;characterLoading=false;characterRequest=0;firstPersonEye=new THREE.Vector3();prone=false;
 rockets=new Rockets(this.scene,p=>this.explode(p));
 equipment:Equipment;sound=new Sound();clock=new THREE.Clock();ray=new THREE.Raycaster();
 mode:Mode='campaign';selectedMode:Mode='campaign';active=false;paused=true;finished=false;ready=false;locked=false;qaHold=false;
 elapsed=0;stage=0;health=100;stamina=100;kills=0;medkits=3;collected=new Set<string>();cinematic:Cinematic;
 weapon:WeaponId='deagle';ammo:Record<string,number>={deagle:7,ak:30,bow:1};reserve:Record<string,number>={deagle:70,ak:150,bow:24};
 keys=new Set<string>();yaw=0;pitch=0;vy=0;speed=new THREE.Vector3();aim=false;firing=false;shotCooldown=0;reloadTime=0;footTime=0;
 weather:Weather='sunset';requestedWeather:Weather='sunset';sensitivity=1;baseFov=80;boardSpeed=0;accumulator=0;simTime=0;autosaveTime=0;uiTime=0;fpsTime=0;frames=0;fps=0;
 drones:Drone[]=[];loot:Loot[]=[];effects:Effect[]=[];arrows:Arrow[]=[];extractMesh!:THREE.Group;extractHold=0;toastTimer=0;damageOpacity=0;shake=0;hitTime=0;menuTime=0;lastAmmo=-1;lastQuest=-1;
 settingsFromPause=false;mapFromPlay=false;lastWeatherStage=-1;previousPosition=new THREE.Vector3(22,1,194);shadowAnchor=new THREE.Vector3(999,999,999);shadowTime=0;eyeHeight=.72;lookInput=new LookInput();locking=false;
 cls:ClassId='assault';armor=0;loadout:WeaponId[]=['ak','deagle','knife','letter'];
 starting=false;campaign!:Campaign;dialogue=new Dialogue();journal=new Journal();bag=new Inventory();
 coins=0;playerName='新生';crouch=false;pickups:{mesh:THREE.Group;item:ItemId}[]=[];previousWeapon?:WeaponId;
 startCount=0;
 /** 操场加特林：200 发弹链、过热 30 s、换弹 4 s，靠射速控制。 */
 minigunMounted=false;minigunBelt=200;minigunHeat=0;minigunOverheat=0;minigunReloadTime=0;minigunFireCd=0;
 static readonly MINIGUN={x:-169,z:-206};
 /** 可放置的折叠掩体：挡子弹、挡视线、自身有血量。 */
 covers:{mesh:THREE.Mesh;collider:RAPIER.Collider;hp:number}[]=[];
 coverCharges=2;
 private gunWaveTimer=0;private waveIndex=40;
 static readonly CAMPAIGN_STAGE=-1;
 vehicle!:THREE.Group;vehicleBody!:RAPIER.RigidBody;vehicleCollider!:RAPIER.Collider;vehicleSeat=new THREE.Vector3(31,0,183.5);vehicleHood!:THREE.Mesh;driving=false;vehicleSpeed=0;vehicleYaw=0;
 heli?:THREE.Group;heliStage=0;holdTime=0;waveTimer=0;waveCount=0;
 constructor(){
  this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});this.renderer.domElement.id='world';document.body.prepend(this.renderer.domElement);
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));this.renderer.setSize(innerWidth,innerHeight);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.shadowMap.autoUpdate=false;this.renderer.info.autoReset=false;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;
  this.scene.matrixAutoUpdate=false;this.scene.add(this.camera);this.camera.rotation.order='YXZ';this.equipment=new Equipment(this.camera);this.equipment.setViewLayer(1);this.equipment.root.visible=false;this.sun.layers.enable(1);this.hemi.layers.enable(1);
  // 第一人称模型（手、枪、刀）自己的一层补光：贴脸的两点光源只照第 1 层，
  // 否则逆光或室内时手是黑的，皮肤和手套材质都读不出来。
  const viewKey=new THREE.PointLight('#ffe9d2',3.4,2.6,2);viewKey.position.set(.30,.38,.20);this.camera.add(viewKey);
  const viewRim=new THREE.PointLight('#a8c8e6',1.7,2.4,2);viewRim.position.set(-.42,.06,-.30);this.camera.add(viewRim);
  this.scene.fog=new THREE.FogExp2('#c6cbbb',.0013);this.sky.scale.setScalar(1800);this.scene.add(this.sky,this.sun,this.hemi);
  this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);Object.assign(this.sun.shadow.camera,{left:-85,right:85,top:85,bottom:-85,near:1,far:350});this.sun.shadow.bias=-.00015;this.sun.shadow.normalBias=.15;this.scene.add(this.sun.target);this.sun.shadow.camera.updateProjectionMatrix();
  this.cinematic=new Cinematic(this.renderer,this.scene,this.camera,[this.sun,this.hemi]);
  this.campaign=new Campaign(this.makeHost());this.bag.reset();
  this.bindUI();
 }
 /** 战役运行器与引擎之间的窄接口：运行器只通过这里改世界。 */
 makeHost():Host{
  const host:Host={
   toast:text=>this.toast(text),
   playerPos:()=>this.player.translation(),
   say:(lines,onDone)=>this.dialogue.say(lines,onDone),
   spawnEnemies:step=>this.spawnCampaignEnemies(step),
   spawnDrops:step=>this.spawnDrops(step),
   remainingEnemies:()=>this.campaignRemaining(),
   giveReward:(reward)=>this.giveReward(reward),
   journalNote:(chapter,note)=>{this.journal.addNote(chapter,note);},
   chapterCard:chapter=>{this.clearNpcs();
   // Boss 步所在章节换场时不要把刚生成的 Boss 抹掉（跳章测试踩过这个坑）
   if(!chapter.steps.some(step=>step.boss)){this.bossState=undefined;this.bossAI=undefined;this.tigerParts=undefined;showBoss(false);}playChapterCard(chapter.kicker,chapter.title,chapter.place,chapter.intro);},
   objective:(title,hint,extra)=>{setObjective(title,hint,extra);$('quest-count').textContent=`FIELD OBJECTIVE / ${String(this.campaign.stepNumber).padStart(2,'0')}`;},
   startQte:(id,step,done)=>this.openQte(id,step,done),
   installProgress:fraction=>{$('quest-text').textContent=`安装中 · ${Math.round(fraction*100)}%`;},
   chapterDone:chapter=>{this.journal.addNote(chapter.index+1,`${chapter.title} · 已经走过。`);this.spawnStashes();this.sound.tone(520,.3,.12,780);},
   allDone:()=>this.end(true),
  };
  return host;
 }
 async init(){
  $('loading-text').textContent='正在载入人物、动作与装备…';await Promise.all([loadGameAssets(),warmCivilians()]);
  let preferred:unknown='soldier';try{preferred=localStorage.getItem('minghu-character')??'soldier';}catch{}
  if(!await this.chooseCharacter(isCharacterId(preferred)?preferred:'soldier'))await this.chooseCharacter('soldier');
  await RAPIER.init();this.physics=new RAPIER.World({x:0,y:-20,z:0});this.physics.timestep=1/60;this.campus=new Campus(this.scene,this.physics);await this.campus.build();this.grass=new GrassField(this.campus,this.campus.lawns,.12,13.5,.115);this.grass.update(22,194,true);
  this.player=this.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(22,1,194));this.collider=this.physics.createCollider(RAPIER.ColliderDesc.capsule(.5,.35).setFriction(.1),this.player);this.controller=this.physics.createCharacterController(.02);this.controller.enableAutostep(.6,.25,true);this.controller.enableSnapToGround(.35);this.controller.setApplyImpulsesToDynamicBodies(true);this.controller.setCharacterMass(75);
  this.buildSnow();this.buildRain();this.buildStars();this.buildVehicle();this.buildLoot();this.buildDrones();
  this.quality(($('quality') as HTMLSelectElement).value);this.setWeather('sunset');$('loading-text').textContent='正在预编译材质与光照…';await Promise.race([this.renderer.compileAsync(this.scene,this.camera),new Promise(r=>setTimeout(r,20000))]);this.ready=true;$('loading').classList.add('hidden');$('start').removeAttribute('disabled');$('start').innerHTML='<b>从南门出发</b><span>↗</span>';this.checkSave();
  if(import.meta.env.DEV&&new URLSearchParams(location.search).has('qa'))this.installQA();
  this.renderer.setAnimationLoop(()=>this.frame());
 }
 /** 点击反馈：按压缩放 + 涟漪扩散，让每个按钮都有“按下去”的手感。 */
 installFeel(){
  document.addEventListener('pointerdown',e=>{
   const target=(e.target as HTMLElement).closest('button, .class-card, .inventory-item, .mission-row') as HTMLElement|null;
   if(!target)return;
   target.classList.add('pressed');
   const rect=target.getBoundingClientRect(),size=Math.max(rect.width,rect.height)*2.2;
   const dot=document.createElement('span');
   dot.className='ripple';
   dot.style.cssText=`width:${size}px;height:${size}px;left:${e.clientX-rect.left}px;top:${e.clientY-rect.top}px`;
   if(getComputedStyle(target).position==='static')target.style.position='relative';
   target.appendChild(dot);
   dot.addEventListener('animationend',()=>dot.remove());
  },{passive:true});
  const release=()=>document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));
  document.addEventListener('pointerup',release,{passive:true});
  document.addEventListener('pointercancel',release,{passive:true});
 }
 bindUI(){
  const choose=(mode:Mode)=>{this.selectedMode=mode;for(const m of ['campaign','explore']){$(`mode-${m}`).classList.toggle('active',m===mode);$(`mode-${m}`).setAttribute('aria-selected',String(m===mode));}$('mode-desc').innerHTML=mode==='campaign'?'目标推进 · 单人作战 · 校园大战场<br>南门集结 → 中央道路 → 通信设施 → 明德楼':'纯校园漫游 · 无武器 · 无任务<br>自由行走，观察建筑，选择天气与光照。';};
  for(const id of ['character-select','character-settings'])$(id).onchange=()=>{const value=($<HTMLSelectElement>(id)).value;if(isCharacterId(value))void this.chooseCharacter(value);};
  $('mode-campaign').onclick=()=>choose('campaign');$('mode-explore').onclick=()=>choose('explore');
  $('start').onclick=()=>{if(this.selectedMode==='campaign')this.openSelect();else this.start(false);};
  $('continue').onclick=()=>this.start(true);
  document.querySelectorAll<HTMLButtonElement>('[data-class]').forEach(b=>b.onclick=()=>{this.pickClass(b.dataset.class as ClassId);});
  $('settings-open').onclick=()=>this.openSettings(false);$('help-open').onclick=()=>this.openSettings(false);$('pause-settings').onclick=()=>this.openSettings(true);
  $('references-open').onclick=()=>$('references').classList.remove('hidden');
  this.installFeel();$<HTMLCanvasElement>('full-map').addEventListener('click',e=>this.mapClick(e));
  document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(b=>b.onclick=()=>this.closeOverlay(b.dataset.close!));
  $('resume').onclick=()=>this.resume();$('save').onclick=()=>this.save();$('quit').onclick=()=>this.home();$('ending-home').onclick=()=>this.home();
  // 五格背包：点空格切空手，点武器格换枪，点急救包/食物直接吃。HUD 常驻，鼠标解锁时也能点。
  $('slot-bar').addEventListener('click',e=>{const slot=(e.target as HTMLElement).closest<HTMLElement>('.slot');if(!slot?.dataset.slot)return;this.selectSlot(Number(slot.dataset.slot));});
  // Tab 面板同样是五格：点一下就用手上这格
  $('inventory-grid').addEventListener('click',e=>{const cell=(e.target as HTMLElement).closest<HTMLElement>('.inventory-item');if(!cell?.dataset.slot)return;this.selectSlot(Number(cell.dataset.slot));this.openInventory();});
  // 通知书：点纸外空白处即收起，避免整层遮罩把鼠标交互吃掉
  $('journal').addEventListener('click',e=>{if(!this.journal.open)return;if((e.target as HTMLElement).closest('.journal-paper'))return;this.closeLetter();});
  $('quality').onchange=()=>this.quality(($('quality') as HTMLSelectElement).value);
  $('weather').onchange=()=>{this.requestedWeather=($('weather') as HTMLSelectElement).value as Weather;this.setWeather(this.requestedWeather);};
  $('sensitivity').oninput=()=>this.sensitivity=Number(($('sensitivity') as HTMLInputElement).value);
  $('volume').oninput=()=>this.sound.setVolume(Number(($('volume') as HTMLInputElement).value));
  $('fov').oninput=()=>this.baseFov=Number(($('fov') as HTMLInputElement).value);

  document.addEventListener('pointerlockchange',()=>{this.locked=document.pointerLockElement===this.renderer.domElement;if(this.locked)this.lookInput.reset();if(!this.locked&&this.active&&!this.paused&&!this.finished&&!this.locking&&!this.qaHold)this.pause();});
  document.addEventListener('pointerlockerror',()=>{if(this.active&&!this.locking&&!this.qaHold){this.pause();this.toast('鼠标捕获失败，请点击“返回校园”重试。');}});
  document.addEventListener('mousemove',e=>{if(!this.locked||this.paused)return;const movement=this.lookInput.sample(e.movementX,e.movementY);if(!movement)return;const f=.002*this.sensitivity*(this.aimActive?(this.weapon==='awp'?1/this.scopeZoom:.65):1);this.yaw-=movement.x*f;this.pitch=THREE.MathUtils.clamp(this.pitch-movement.y*f,-1.48,1.48);});
  window.addEventListener('keydown',e=>this.keyDown(e));window.addEventListener('keyup',e=>this.keys.delete(e.code));
  this.renderer.domElement.addEventListener('mousedown',e=>{if(this.mode==='explore'||!this.active||this.paused||!this.locked)return;if(e.button===0){this.firing=true;this.shoot();}if(e.button===2)this.aim=true;});
  window.addEventListener('mouseup',e=>{if(e.button===0)this.firing=false;if(e.button===2)this.aim=false;});window.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',()=>{if(this.active&&!this.paused&&!this.qaHold)this.pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.active&&!this.paused&&!this.qaHold)this.pause();});
  window.addEventListener('resize',()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());});
  window.addEventListener('beforeunload',()=>{if(this.active&&!this.finished)this.save(false);});
 }
 /** X：通知书三态 —— 正面 → 背面批注 → 收起。 */
 toggleLetter(){
  if(!this.active||this.paused||this.driving)return;
  const stage=this.journal.stage;
  this.journal.cycle();
  if(stage===0){
   if(this.weapon!=='letter')this.previousWeapon=this.weapon;
   this.weapon='letter';this.reloadTime=0;this.aim=false;this.firing=false;
   this.avatar?.setWeapon('letter');this.equipment.build('letter');this.equipment.root.visible=this.mode==='campaign';
  }else if(this.journal.stage===0){
   this.restoreAfterLetter();
  }else if(this.journal.held){
   this.toast('通知书拿在手里了。按 X 看正面。');
  }
  this.sound.tone(520,.06,.05);
 }
 /** 直接收起通知书（Esc / 点空白处），并把武器状态恢复到看信之前。 */
 closeLetter(){
  if(this.journal.stage===0)return;
  this.journal.close();
  this.restoreAfterLetter();
  this.sound.tone(420,.06,.05);
 }
 private restoreAfterLetter(){
  const back=this.previousWeapon&&(this.previousWeapon==='fists'||this.loadout.includes(this.previousWeapon))?this.previousWeapon:(this.loadout.find(id=>id!=='letter')??'fists');
  this.weapon=back;this.reloadTime=0;this.aim=false;this.firing=false;
  this.avatar?.setWeapon(back);this.equipment.build(back);
  this.equipment.root.visible=this.mode==='campaign'&&back!=='fists';
 }
 keyDown(e:KeyboardEvent){
  if(!this.active)return;if(['Tab','Space','KeyM','ControlLeft','ControlRight','AltLeft','KeyE','KeyQ','KeyV','KeyZ','KeyX'].includes(e.code)||e.ctrlKey)e.preventDefault();
  if(e.repeat){this.keys.add(e.code);return;}
  if(e.code==='Escape'){
   // Esc 是最高层：先结束 QTE，再暂停（暂停会顺手收起通知书），暂停中按 Esc 逐层退回
   if(!this.paused&&this.activeQte){this.closeQte();this.toast('放弃了，按 F 可以重来。');return;}
   if(!this.paused){this.pause();return;}
   if(!$('settings').classList.contains('hidden'))this.closeOverlay('settings');
   else if(!$('map').classList.contains('hidden'))this.closeOverlay('map');
   else if(!$('inventory').classList.contains('hidden'))this.closeOverlay('inventory');
   else if(this.journal.stage>0)this.closeLetter();
   else this.resume();
   return;
  }
  if(e.code==='KeyM'){if(!$('map').classList.contains('hidden'))this.closeOverlay('map');else if(!this.paused)this.openMap();return;}
  if(e.code==='Tab'&&this.mode==='campaign'){if(!$('inventory').classList.contains('hidden'))this.closeOverlay('inventory');else if(!this.paused)this.openInventory();return;}
  if(this.paused)return;this.keys.add(e.code);
  if(this.dialogue.busy&&['Space','Enter','KeyF','NumpadEnter'].includes(e.code)){this.dialogue.advance();return;}
  if(this.activeQte){
   if(this.activeQte.onKey(e.code,true))return;
  }
  if(e.code==='KeyZ'){this.setCrouch(!this.crouch);return;}
  if(e.code==='ControlLeft'||e.code==='ControlRight'){this.setProne(!this.prone);return;}
  if(e.code==='KeyX'){this.toggleLetter();return;}
  if(e.code==='KeyB'){this.placeCover();return;}
  if(e.code==='KeyV'){this.cycleView();return;}
  if(e.code==='KeyC'){this.pickupNearest();return;}
  if(e.code==='KeyG'){this.dropActive();return;}
  if(this.mode==='explore'){if(e.code==='KeyP')$('hud').classList.toggle('photo-hidden');if(e.code==='Space'){const now=performance.now();if(now-this.lastSpaceTap<330){this.toggleFlight();this.lastSpaceTap=0;return;}this.lastSpaceTap=now;}if(e.code==='Space'&&this.controller.computedGrounded()&&!this.flying)this.vy=7;if(e.code==='KeyT'){const next=weatherOrder[(weatherOrder.indexOf(this.weather)+1)%weatherOrder.length];this.requestedWeather=next;this.setWeather(next);($('weather') as HTMLSelectElement).value=next;$('weather-label').textContent=weatherNames[next];this.toast(`天气：${weatherNames[next]}`);}return;}
  if(e.code==='Digit0'){if(this.mode==='campaign')this.switchWeapon('fists');return;}
  const slot=/^Digit([1-5])$/.exec(e.code);if(slot){this.selectSlot(Number(slot[1])-1);return;}
  if(e.code==='KeyR')this.reload();if(e.code==='KeyF')this.interact();if(e.code==='KeyB'&&this.weapon==='awp')this.scopeZoom=this.scopeZoom===4?8:4;
  if(e.code==='Space'&&this.controller.computedGrounded()){this.vy=7;this.sound.noise(.1,.07,600);}
 }
 /** 匍匐：Z 切换；空中、驾驶时不可进入，起身时清掉蹲姿。 */
 setProne(value:boolean){
  const next=value&&this.grounded&&!this.driving&&!this.paused;
  if(next===this.prone)return;
  this.prone=next;
  if(next){this.sound.noise(.14,.05,300);this.toast('匍匐前进 · Ctrl 起身');}
  else this.toast('起身');
 }
 /** 蹲下：Z 切换（原来是按住 C，C 现在归拾取）。 */
 setCrouch(value:boolean){
  const next=value&&this.grounded&&!this.driving&&!this.paused&&!this.prone;
  if(next===this.crouch)return;
  this.crouch=next;
  if(next)this.toast('蹲下 · Z 起身');
 }
 async chooseCharacter(id:CharacterId){
  if(this.avatar&&this.character===id)return true;
  const request=++this.characterRequest;this.characterLoading=true;
  for(const status of ['character-status','character-settings-status'])$(status).textContent=`正在载入${CHARACTERS[id].name}…`;
  document.querySelectorAll<HTMLButtonElement>('[data-class]').forEach(b=>b.disabled=true);
  try{
   if(id!=='soldier'&&!await loadAsset(id))throw new Error('文件载入失败');
   if(request!==this.characterRequest)return false;
   const next=new PlayerAvatar(id);next.setWeapon(this.weapon);next.root.visible=false;
   this.avatar?.dispose();this.avatar=next;this.character=id;this.scene.add(next.root);
   if(!this.active)this.thirdPerson=id!=='soldier';
   for(const select of ['character-select','character-settings'])$<HTMLSelectElement>(select).value=id;
   for(const status of ['character-status','character-settings-status'])$(status).textContent=`${CHARACTERS[id].name} · G 切换视角，按住右键瞄准。`;
   try{localStorage.setItem('minghu-character',id);}catch{}return true;
  }catch(error){console.error('Character load failed',error);for(const status of ['character-status','character-settings-status'])$(status).textContent='角色载入失败，请重试或选择其他角色。';for(const select of ['character-select','character-settings'])$<HTMLSelectElement>(select).value=this.character;return false;}
  finally{if(request===this.characterRequest){this.characterLoading=false;document.querySelectorAll<HTMLButtonElement>('[data-class]').forEach(b=>b.disabled=false);}}
 }
 get firingMuzzle(){return (this.thirdPerson||this.frontView)&&!this.aim&&this.avatar?this.avatar.muzzle.getWorldPosition(new THREE.Vector3()):this.equipment.muzzleWorld;}
 updateAvatar(dt:number){
  this.firstPersonEye.copy(this.camera.position);const avatar=this.avatar;if(!avatar)return;
  const p=this.player.translation();avatar.root.position.set(p.x,p.y-.85-(this.prone?.14:0),p.z);avatar.root.rotation.y=this.yaw+Math.PI;
  const third=this.thirdPerson&&!this.aim&&!this.driving;
  const front=this.frontView&&!this.thirdPerson&&!this.driving;
  avatar.root.visible=(third||front)&&this.active&&!this.finished;
  if(avatar.root.visible)avatar.update(dt,{speed:this.speed.length(),crouch:this.crouch&&!this.prone,prone:this.prone,aim:this.aim,airborne:!this.grounded,attack:this.shotCooldown/WEAPONS[this.weapon].interval,reload:this.reloadTime>0?1-this.reloadTime/WEAPONS[this.weapon].reload:0,armed:this.mode==='campaign',time:this.simTime});
  this.equipment.root.visible=(this.mode==='campaign'||this.weapon==='letter')&&this.weapon!=='fists'&&!this.driving&&!third&&!front;
  if(third){
   const offset=new THREE.Vector3(this.prone?.35:.55,this.prone?1.15:.35,this.prone?4.6:3.1).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);
   const length=offset.length(),room=this.sceneClearance(this.camera.position,offset,length,.25);
   this.camera.position.addScaledVector(offset.normalize(),Math.max(2.1,room));
   if(room<.6)avatar.root.visible=false;
  }
  if(front){
   const eye=new THREE.Vector3(p.x,p.y+(this.prone?.1:.62),p.z);
   const back=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw)).multiplyScalar(this.prone?4.8:4.6);
   back.y=this.prone?.1:.12;
   const room=this.sceneClearance(eye,back,back.length(),.25);
   this.camera.position.copy(eye).addScaledVector(back.clone().normalize(),Math.max(3.6,room));
   this.camera.rotation.set(-this.pitch*.35,this.yaw+Math.PI,0);
   this.equipment.root.visible=false;
  }
 }
 explode(point:THREE.Vector3){
  this.sound.noise(.65,.8,450,'lowpass');this.sound.tone(60,.5,.45,30);this.impact(point);
  const visible=(target:THREE.Vector3)=>{const delta=target.clone().sub(point),distance=delta.length();if(distance<.1)return true;const direction=delta.normalize();this.ray.set(point.clone().addScaledVector(direction,.08),direction);this.ray.far=Math.max(0,distance-.16);return !this.ray.intersectObjects(this.campus.solids,true).length;};
  for(const d of this.drones){if(d.ally||d.health<=0||!d.mesh.visible)continue;const target=d.mesh.position.clone().add(new THREE.Vector3(0,.9,0)),distance=point.distanceTo(target);if(distance>=6)continue;const damage=explosionDamage(distance,!visible(target));if(damage<=0)continue;d.health=Math.max(0,d.health-damage);d.hit=.25;this.hitTime=.16;if(d.health===0){d.dead=.001;this.kills++;this.toast(`爆炸击败敌军 · ${this.kills}`);}}
  const player=this.firstPersonEye.clone();const selfDamage=explosionDamage(point.distanceTo(player),!visible(player))*.5;if(selfDamage>0){this.health=Math.max(0,this.health-selfDamage);this.damageOpacity=.5;if(this.health<=0)this.end(false);}
  for(const item of this.campus.bodies){const p=item.body.translation(),delta=new THREE.Vector3(p.x,p.y,p.z).sub(point),distance=delta.length();if(distance<6&&visible(new THREE.Vector3(p.x,p.y,p.z))){delta.normalize().multiplyScalar((1-distance/6)*100);item.body.applyImpulse({x:delta.x,y:Math.max(8,delta.y),z:delta.z},true);}}
 }
 async lock(){this.locking=true;try{try{await this.renderer.domElement.requestPointerLock({unadjustedMovement:true});}catch{await this.renderer.domElement.requestPointerLock();}}catch{this.pause();this.toast('请点击“返回校园”以启用鼠标视角。');}finally{this.locking=false;}}
 flyStep(dt:number){
  const speed=(this.keys.has('ShiftLeft')?26:11)*dt;
  const forward=new THREE.Vector3(-Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),-Math.cos(this.yaw)*Math.cos(this.pitch));
  const right=new THREE.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw));
  const move=new THREE.Vector3();
  if(this.keys.has('KeyW')||this.keys.has('ArrowUp'))move.add(forward);
  if(this.keys.has('KeyS')||this.keys.has('ArrowDown'))move.sub(forward);
  if(this.keys.has('KeyD')||this.keys.has('ArrowRight'))move.add(right);
  if(this.keys.has('KeyA')||this.keys.has('ArrowLeft'))move.sub(right);
  if(this.keys.has('Space'))move.y+=1;
  if(this.keys.has('ControlLeft')||this.keys.has('ControlRight'))move.y-=1;
  if(move.lengthSq()>0){
   move.normalize().multiplyScalar(speed);
   const p=this.player.translation();
   const nx=p.x+move.x,ny=Math.max(.4,p.y+move.y),nz=p.z+move.z;
   this.player.setNextKinematicTranslation({x:nx,y:ny,z:nz});
   this.previousPosition.set(nx,ny,nz);
   this.physics.step();this.campus.update();
   this.camera.position.set(nx,ny+.72,nz);
  } else {
   const p=this.player.translation();this.previousPosition.set(p.x,p.y,p.z);
  }
  this.speed.set(0,0,0);this.vy=0;this.grounded=false;
 }
 cycleView(){
  if(!this.avatar)void this.chooseCharacter(this.character);
  if(this.mode==='campaign'){if(this.thirdPerson||this.frontView){this.thirdPerson=false;this.frontView=false;this.toast('战役模式仅第一人称');}return;}
  if(!this.thirdPerson&&!this.frontView){this.frontView=true;this.toast('第二人称 · 镜头在你面前');}
  else if(this.frontView){this.frontView=false;this.thirdPerson=true;this.toast('第三人称 · 按住右键进入第一人称瞄准');}
  else {this.thirdPerson=false;this.toast('第一人称');}
 }
 warp(x:number,z:number,y:number){
  this.previousPosition.set(x,y,z);this.accumulator=0;
  this.player.setTranslation({x,y,z},true);this.player.setNextKinematicTranslation({x,y,z});
  this.camera.position.set(x,y+.72,z);this.speed.set(0,0,0);this.vy=0;
 }
 toggleFlight(){
  if(this.mode!=='explore')return;
  this.flying=!this.flying;this.vy=0;this.speed.set(0,0,0);
  this.toast(this.flying?'飞行模式 · WASD 平移，空格上升，Ctrl 下降，Shift 加速':'已结束飞行');
 }
 mapClick(ev:MouseEvent){
  const canvas=$<HTMLCanvasElement>('full-map'),r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const x=(ev.clientX-r.left)/r.width*490-245;
  const z=(ev.clientY-r.top)/r.height*605-325;
  if(x<-244||x>244||z<-324||z>324)return;
  if(this.mode==='campaign')this.togglePing(x,z);else this.teleportTo(x,z);
 }
 togglePing(x:number,z:number){
  if(this.ping){this.ping=null;this.toast('已取消标记 · 再点地图可重新标记');}
  else {this.ping=new THREE.Vector3(x,0,z);this.pingAt=this.simTime;this.toast('已标记集结点 · 再点一次取消');this.sound.tone(680,.08,.06,880,'triangle');}
  this.syncPing();
  this.drawMap($<HTMLCanvasElement>('full-map'),true);
 }
 syncPing(){
  if(this.ping){
   if(!this.pingMarker){
    const group=new THREE.Group();
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,2.6,6),new THREE.MeshBasicMaterial({color:'#f6c77a'}));
    pole.position.y=1.3;
    const ring=new THREE.Mesh(new THREE.RingGeometry(1.5,1.9,28),new THREE.MeshBasicMaterial({color:'#f6c77a',transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.06;
    const head=new THREE.Mesh(new THREE.OctahedronGeometry(.32),new THREE.MeshBasicMaterial({color:'#ffe0a6'}));
    head.position.y=2.75;
    group.add(pole,ring,head);group.name='ping-marker';this.scene.add(group);this.pingMarker=group;
   }
   this.pingMarker.position.copy(this.ping);
   this.pingMarker.visible=true;
  } else if(this.pingMarker)this.pingMarker.visible=false;
 }
 teleportTo(x:number,z:number){
  let y=1.2;
  this.ray.set(new THREE.Vector3(x,60,z),new THREE.Vector3(0,-1,0));this.ray.far=120;
  const grounds=this.ray.intersectObjects(this.campus.groundSurfaces,true);
  if(grounds.length)y=grounds[0].point.y+.45;
  this.warp(x,z,y);
  this.closeOverlay('map');
  this.sound.noise(.18,.1,900,'bandpass');
  this.toast('已传送 · 双击空格可飞行');
 }
 /** 战役不再选职业：直接随机一个壳开打，职业卡只留给漫游。 */
 openSelect(){this.selectedMode='campaign';$('select').classList.add('hidden');void this.start(false);}
 pickClass(id:ClassId){this.cls=id;this.applyKit(id);$('select').classList.add('hidden');this.start(false);}
 applyKit(id:ClassId){
  const kit=KITS[id];this.loadout=[...(kit.primary?[kit.primary]:[]),kit.sidearm,kit.melee,...(['butterfly','katana','thompson','m72'] as WeaponId[]).filter(hasAsset)];
  this.weapon=this.loadout[0];this.armor=kit.armor;
  this.ammo={deagle:WEAPONS.deagle.capacity,ak:WEAPONS.ak.capacity,awp:WEAPONS.awp.capacity,bow:1,thompson:30,m72:1};
  this.reserve={deagle:kit.reserve.sidearm,ak:kit.reserve.primary,awp:kit.reserve.primary,bow:0,thompson:120,m72:3};
 }
 /** 开局：五格里只有录取通知书，手上空着，没有一发子弹。 */
 applyEmptyLoadout(){
  this.loadout=['letter'];this.weapon='fists';this.armor=0;
  this.ammo={deagle:0,ak:0,awp:0,bow:0,thompson:0,m72:0};
  this.reserve={deagle:0,ak:0,awp:0,bow:0,thompson:0,m72:0};
 }
 readPlayerName(){
  const input=$<HTMLInputElement>('player-name');
  const typed=input?.value?.trim();
  this.playerName=typed||this.playerName||'新生';
  this.journal.setPlayerName(this.playerName);
 }
 readCampaignSave(){
  try{
   const raw=localStorage.getItem(CAMPAIGN_KEY);
   if(!raw)return false;
   const data=JSON.parse(raw) as {name?:string;chapter?:number;step?:number;notes?:{chapter:number;text:string}[];bag?:(ItemId|null)[];coins?:number;health?:number;position?:{x:number;y:number;z:number};yaw?:number;pitch?:number;elapsed?:number};
   if(typeof data.chapter!=='number')return false;
   if(data.name){this.playerName=data.name;this.journal.setPlayerName(data.name);}
    if(Array.isArray(data.bag))this.bag.load({slots:data.bag});
   this.coins=data.coins??0;setCoins(this.coins);
   if(typeof data.health==='number')this.health=data.health;
   if(data.position){this.player.setTranslation(data.position,true);this.player.setNextKinematicTranslation(data.position);}
   if(typeof data.yaw==='number')this.yaw=data.yaw;
   if(typeof data.pitch==='number')this.pitch=data.pitch;
   this.journal.setNotes(data.notes??[]);
   this.campaign.restore({chapter:data.chapter,step:data.step??0,notes:data.notes,time:data.elapsed});
   return true;
  }catch{return false;}
 }
 writeCampaignSave(){
  const p=this.player.translation();
  const data={name:this.playerName,...this.campaign.snapshot(),bag:this.bag.toJSON(),coins:this.coins,health:this.health,position:{x:p.x,y:p.y,z:p.z},yaw:this.yaw,pitch:this.pitch,elapsed:this.elapsed};
  try{localStorage.setItem(CAMPAIGN_KEY,JSON.stringify(data));}catch{}
 }
 syncLoadout(){
  const weapons=this.bag.items.map(id=>id?ITEMS[id].weapon:undefined).filter((w):w is WeaponId=>!!w);
  this.loadout=[...new Set(weapons),'letter'];
  if(!this.loadout.includes(this.weapon)&&this.weapon!=='fists'){
   this.weapon=this.loadout[0];this.reloadTime=0;
   this.avatar?.setWeapon(this.weapon);this.equipment.build(this.weapon);
  }
 }
 syncSlots(){
  const items=this.bag.items;
  renderSlots(items.map((id,i)=>({name:id?ITEMS[id].name:'',count:this.bag.countAt(i),empty:!id,active:!!id&&!!ITEMS[id].weapon&&ITEMS[id].weapon===this.weapon})));
  setCoins(this.coins);
 }
 /** 准星指着的那件掉落物（没有就返回 -1）。 */
 aimedPickup(){
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0,0),this.camera);
  ray.far=5.2;
  const meshes=this.pickups.map(p=>p.mesh);
  const hit=ray.intersectObjects(meshes,true)[0];
  if(!hit)return -1;
  let node:THREE.Object3D|null=hit.object;
  while(node&&!meshes.includes(node as THREE.Group))node=node.parent;
  return node?meshes.indexOf(node as THREE.Group):-1;
 }
 /** C：先捡准星指着的，指不到就捡脚下最近的。 */
 pickupNearest(){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  const p=this.player.translation();let best=this.aimedPickup(),dist=3.6;
  if(best>=0)dist=Math.hypot(this.pickups[best].mesh.position.x-p.x,this.pickups[best].mesh.position.z-p.z);
  if(best<0)this.pickups.forEach((pick,i)=>{
   const d=Math.hypot(pick.mesh.position.x-p.x,pick.mesh.position.z-p.z);
   if(d<dist){dist=d;best=i;}
  });
  if(best<0){this.toast('附近没有东西可捡。');return;}
  const pick=this.pickups[best];
  const def=ITEMS[pick.item];
  if(def.kind==='ammo'&&def.ammo){
   this.reserve[def.ammo.id]=(this.reserve[def.ammo.id]??0)+def.ammo.n;
   this.scene.remove(pick.mesh);this.pickups.splice(best,1);
   this.sound.tone(760,.08,.07,940);
   this.toast(`${def.name} · 备弹 ${this.reserve[def.ammo.id]}`);
   this.syncSlots();this.campaign.completePickup(pick.item);
   return;
  }
  const slot=this.bag.add(pick.item);
  if(slot<0){this.toast('五个格子都满了 · 按 G 丢掉一件再来。');return;}
  this.scene.remove(pick.mesh);this.pickups.splice(best,1);
  this.sound.tone(680,.1,.09,900);
  this.toast(`拾取：${ITEMS[pick.item].name}`);
  this.syncLoadout();this.syncSlots();this.campaign.completePickup(pick.item);
  const weapon=ITEMS[pick.item].weapon;
  if(weapon)this.switchWeapon(weapon);
 }
 /** G：丢掉手上这一格。 */
 dropActive(){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  const index=this.bag.items.findIndex(id=>!!id&&!!ITEMS[id].weapon&&ITEMS[id].weapon===this.weapon);
  if(index<0){this.toast('这一格不能丢。');return;}
  const id=this.bag.removeAt(index);
  if(!id){this.toast('关键物品不能丢。');return;}
  const p=this.player.translation();
  const forward=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw)).multiplyScalar(1.1);
  this.spawnPickup(id,p.x+forward.x,p.z+forward.z);
  this.toast(`丢弃：${ITEMS[id].name}`);
  this.syncLoadout();this.syncSlots();
 }
 spawnPickup(item:ItemId,x:number,z:number){
  const def=ITEMS[item];
  const group=new THREE.Group();
  const color=def.kind==='weapon'?'#8fa89a':def.kind==='food'?'#c79a5a':def.kind==='heal'?'#cfdcc4':def.kind==='ammo'?'#b7c3a3':'#d8c489';
  const body=new THREE.Mesh(new THREE.BoxGeometry(.42,.2,.3),new THREE.MeshStandardMaterial({color,roughness:.55,metalness:.25,emissive:new THREE.Color(color).multiplyScalar(.18)}));
  body.name='pickup-placeholder';
  body.position.y=.16;body.castShadow=true;group.add(body);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.34,.38,24),new THREE.MeshBasicMaterial({color:'#e6f0cf',side:THREE.DoubleSide,transparent:true,opacity:.55}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.02;group.add(ring);
  // 掉落物要贴着脚下的实际地面：行政楼铺了瓷砖、武器库地板又抬过一次，
  // 写死 y=0 会让东西整个埋进楼板里（看见提示却看不见东西）。
  const groundY=this.groundHeightAt(x,z);
  group.position.set(x,groundY,z);
  group.userData.baseY=groundY;
  this.scene.add(group);
  this.pickups.push({mesh:group,item});
  // 有建模的物品用真模型顶掉方块；没建模的（武器、信号棒、C4……）保持方块占位
  dressPickup(group,item);
 }
 spawnDrops(step:StepDef){
  for(const drop of step.drops??[]){
   // 同一件东西地上已经有了就不再刷：小刀这类只该给一次
   const dup=this.pickups.some(p=>p.item===drop.item&&Math.hypot(p.mesh.position.x-drop.x,p.mesh.position.z-drop.z)<2.5);
   if(!dup)this.spawnPickup(drop.item,drop.x,drop.z);
  }
 }
 /**
 * 五处储物点：缺的补回来（已经有一件的就不重复刷）。
 * 摆法改成整齐的队列：一行最多四件、横向 0.62 m 一格，多了换下一行，
 * 玩家走过去一眼就能数清有几件，不用在地上乱找。
 * 只有「这一关已经走完」的储物点才刷（stash.from 门槛），关卡奖励不提前出现。
 */
 spawnStashes(){
  const chapter=this.campaign?.chapter??0;
  for(const stash of STASHES){
   if((stash.from??0)>chapter)continue;
   const near=this.pickups.filter(p=>Math.hypot(p.mesh.position.x-stash.x,p.mesh.position.z-stash.z)<7).map(p=>p.item);
   const rows=Math.ceil(stash.items.length/4);
   const placed=new Map<string,number>();
   stash.items.forEach((item,index)=>{
    const have=near.filter(i=>i===item).length;
    const want=(placed.get(item)??0)+1;
    placed.set(item,want);
    // 已经有同样多的就是重进同一关，不再重复刷；缺几件补几件
    if(have>=want)return;
    const row=rows>1?Math.floor(index/4):0;
    const inRow=rows>1?(row<rows-1?4:stash.items.length-4*(rows-1)):stash.items.length;
    const col=rows>1?index%4:index;
    const x=stash.x+(col-(inRow-1)/2)*.62;
    const z=stash.z+(row-(rows-1)/2)*.62;
    this.spawnPickup(item,x,z);
    near.push(item);
   });
  }
 }
 /** 战役敌人：复用 drones 池，stage=-1 标记为剧本刷出来的。 */
 spawnCampaignEnemies(step:StepDef){
  for(const d of this.drones)if(d.stage===Game.CAMPAIGN_STAGE){d.health=0;d.mesh.visible=false;d.dead=0;}
  let cursor=0;
  for(const group of step.enemies??[]){
   for(let n=0;n<group.count;n++){
    const angle=(n/Math.max(1,group.count))*Math.PI*2;
    const radius=Math.min(group.spread,1.4+(n%4)*2.4);
    const x=group.x+Math.cos(angle)*radius,z=group.z+Math.sin(angle)*radius;
    const drone=this.campaignDrone(cursor++,group.kind);
    const spot=this.freeSpot(x,z);
    drone.mesh.position.copy(spot);drone.home.copy(spot);
    drone.health=group.kind==='sniper'?90:group.kind==='melee'?110:100;
    drone.dead=0;drone.fire=0;drone.hit=0;drone.speed=0;drone.stuck=0;drone.aimBlend=0;
    drone.mesh.visible=true;drone.cooldown=1.4;
    drone.rig.root.rotation.x=0;
    if(step.boss&&cursor===1){
     // Boss：一只，体积更大、血更厚、近战更痛
     drone.health=step.boss.hp;
     drone.mesh.scale.setScalar(2.4);
     drone.power=24;
     drone.cooldown=1.6;
     this.bossState={name:step.boss.name,max:step.boss.hp,index:this.drones.indexOf(drone),phase:0};
     // 名字里带「龙」的会飞：盘旋 → 俯冲 → 尾扫；四足的（石虎）走地面那一套
     this.bossFlying=/龙/.test(step.boss.name);
     // 名字带「虎」的用真模型（人形虎将，无骨骼，整体位移演出）
     if(/虎/.test(step.boss.name))this.attachTigerModel(drone);
     this.bossAI={mode:'idle',t:this.bossFlying?2:1.4,from:drone.mesh.position.clone(),to:drone.mesh.position.clone(),phase:1};
    }else{
     drone.mesh.scale.setScalar(1);
    }
   }
  }
 }
 /** 虎先锋的真模型：TigerBody / TigerLegL / TigerLegR（无骨骼，只能整体演）。 */
 private tigerParts?:{root:THREE.Object3D;legR?:THREE.Object3D};
 attachTigerModel(drone:Drone){
  const id='tiger_parts';
  const apply=()=>{
   const copy=copyAsset(id);
   if(!copy)return;
   const root=copy.root;
   root.scale.setScalar(2.05);
   root.position.set(0,0,0);
   root.traverse(o=>{o.userData.drone=this.drones.indexOf(drone);});
   let legR:THREE.Object3D|undefined;
   root.traverse(o=>{if(o.name.startsWith('TigerLegR'))legR=o;});
   this.tigerParts={root,legR};
   // 程序化士兵藏起来，模型接手
   drone.rig.root.visible=false;
   drone.mesh.add(root);
  };
  if(hasAsset(id))apply();
  else void loadAsset(id).then(ok=>{if(ok&&drone.mesh.visible)apply();});
 }
 bossState?:{name:string;max:number;index:number;phase:number};
 /** Boss 招式状态机：逼近 → 蓄力 → 扑击 → 落空硬直 / 砸地。 */
 /** Boss 招式切换记录，QA 用 tick 快进时读它。 */
 bossTrace:string[]=[];
 /** 这一场 Boss 是不是飞行的（恶龙）。 */
 bossFlying=false;
 bossAI?:{mode:'idle'|'telegraph'|'leap'|'stagger'|'slam';t:number;from:THREE.Vector3;to:THREE.Vector3;phase:number};
 /** 小地图声纹：只记「哪儿响了一枪」，不记人。 */
 ripples:{x:number;z:number;t:number;d:number}[]=[];
  /** 通关滚屏 → 成绩单。点「跳过」直接进成绩单。 */
  rollCredits(){
   const layer=$('credits');
   $('credits-skip').onclick=()=>this.finishCredits();
   playCredits($('credits-viewport'),CREDITS);
   const seconds=Math.max(22,CREDITS.length*1.5);
   window.clearTimeout(this.creditsTimer);
   this.creditsTimer=window.setTimeout(()=>this.finishCredits(),seconds*1000+600);
  }
  creditsTimer=0;
  finishCredits(){
   window.clearTimeout(this.creditsTimer);
   $('credits').classList.add('hidden');
   $('credits-viewport').innerHTML='';
   $('ending').classList.remove('hidden');
   $('ending-kicker').textContent='THANKS FOR PLAYING';
   $('ending-title').textContent='感谢游玩';
   $('ending-text').textContent=`完成用时 ${Math.floor(this.elapsed/60)} 分 ${Math.floor(this.elapsed%60)} 秒，击败敌军 ${this.kills} 名。明湖的灯还亮着，下次再来。`;
   try{localStorage.removeItem(CAMPAIGN_KEY);}catch{}
  }
  /** 勤勉楼的铺子：有钱买装备，没钱答校园题（题库在 quiz.ts）。 */
  openShop(){
   const el=$('shop-body');
   $('shop').classList.remove('hidden');
   this.pause(false);
   const host={
    coins:()=>this.coins,
    owned:(id:string)=>{
     const entry=SHOP_ENTRIES.find(e=>e.id===id);
     if(!entry||entry.kind==='ammo')return false;
     return this.bag.has((entry.weapon??entry.item) as ItemId);
    },
    buy:(entry:ShopEntry)=>{
     if(this.coins<entry.price)return false;
     if(entry.kind==='ammo'&&entry.weapon){this.reserve[entry.weapon]+=entry.n??60;}
     else if(entry.kind==='weapon'&&entry.weapon){
      if(this.bag.add(entry.weapon as ItemId)<0){this.toast('背包满了，先按 G 丢掉一样。');return false;}
      this.syncLoadout();
     }else if(entry.id==='cover'){
    this.coverCharges++;this.toast('折叠掩体 +1（按 B 摆）。');
   }else if(entry.item){
      if(this.bag.add(entry.item)<0){this.toast('背包满了，先按 G 丢掉一样。');return false;}
     }
     this.coins-=entry.price;
     this.syncSlots();
     this.toast('买下 ' + entry.name + '。');
     return true;
    },
    toast:(m:string)=>this.toast(m),
   };
   renderShop(el,host);
  }
  /** 关店才算采购完：这样玩家可以在店里耗多久都行。 */
  closeShop(){$('shop').classList.add('hidden');this.resume();if(this.shopWaiting){this.shopWaiting=false;this.campaign.interact();}}
  shopWaiting=false;  /** Boss 血条只在打得着的时候出现；阶段按 100/50/25 分。 */
  updateBossBar(){
   if(!this.bossState){showBoss(false);return;}
   const drone=this.drones[this.bossState.index];
   if(!drone||drone.health<=0||!drone.mesh.visible){this.bossTrace.push('clear:'+(!drone?'missing':drone.health<=0?'dead':'hidden'));this.bossState=undefined;this.bossAI=undefined;showBoss(false);return;}
   const fraction=Math.max(0,drone.health/this.bossState.max);
   const phase=fraction>.5?1:fraction>.25?2:3;
   const ai=this.bossAI;const moves=['咆哮 · 逼近','扑击 · 落空硬直','碎裂 · 只能砸地'];
   const moveName=!ai?moves[0]:ai.mode==='telegraph'?'蓄力 · 马上要跳':ai.mode==='leap'?'扑击':ai.mode==='stagger'?'落空硬直 · 打背':ai.mode==='slam'?'砸地':moves[Math.min(1,phase-1)];
   showBoss(true,this.bossState.name,phase);
   updateBoss(fraction,phase,moveName);
  }
 private campaignPool=0;
 /** 站桩 NPC：老师、女生、学长、宿管。只做「站在那儿说话」这件事，不绑骨不走路。 */
 npcs:{id:string;group:THREE.Group;rig:ActorRig;phase:number}[]=[];
 npcAt(id:string,x:number,z:number){
  let npc=this.npcs.find(n=>n.id===id);
  if(npc){npc.group.position.set(x,npc.group.position.y,z);return npc;}
  const rig=buildCivilian(id);
  const group=new THREE.Group();group.add(rig.root);
  const spot=this.freeSpot(x,z);
  group.position.copy(spot);
  group.traverse(o=>{o.userData.npc=id;});
  this.scene.add(group);
  npc={id,group,rig,phase:Math.random()*6};
  this.npcs.push(npc);
  return npc;
 }
 clearNpcs(){
  for(const npc of this.npcs)this.scene.remove(npc.group);
  this.npcs.length=0;
 }
 updateNpcs(dt:number){
  const p=this.player.translation();
  for(const npc of this.npcs){
   const dx=p.x-npc.group.position.x,dz=p.z-npc.group.position.z;
   if(dx*dx+dz*dz<400)npc.group.rotation.y=Math.atan2(dx,dz);
   animateActor(npc.rig,dt,{speed:0,aim:false,crouch:false,firing:0,hit:0,dead:0,t:this.simTime+npc.phase});
  }
 }
 /** 常驻巡逻队用另一个 stage：任务刷怪时不会被清掉，也不计入任务剩余。 */
 static readonly PATROL_STAGE=-2;
 /** 每类敌人的交火距离：近了先退开，远了打不着但会追过来。 */
 static readonly ENGAGE:{[k:string]:{min:number;max:number}}={
  rifle:{min:9,max:32},
  pistol:{min:6.5,max:20},
  sniper:{min:18,max:60},
  melee:{min:0,max:2.8},
 };
 /** 敌方射程（米）：超出这个距离打不到人，只能追。 */
 static engagement(kind:string|undefined){return Game.ENGAGE[kind??'pistol']??Game.ENGAGE.pistol;}

 private patrols:{x:number;z:number;kind:'rifle'|'sniper'|'pistol'|'melee';ids:number[];respawn:number;from:number;range:number}[]=[];
 private patrolCursor=0;
 /** 校园里几处常驻的持枪巡逻队，都摆在主路和草坪边，离各章目标点留出余量。 */
 private static readonly PATROLS=[
  // from：这一章开始之后这队人才会在校园里活动（没开到的章节不该有人站岗）。
  // range：玩家走进这个半径才入场，走开就退场。
  {x:6,z:126,kind:'rifle' as const,n:2,from:1,range:52},
  {x:-96,z:62,kind:'pistol' as const,n:3,from:3,range:60},
  {x:118,z:44,kind:'rifle' as const,n:2,from:5,range:60},
  {x:64,z:-58,kind:'pistol' as const,n:2,from:6,range:60},
  {x:-70,z:-104,kind:'rifle' as const,n:3,from:8,range:60},
  {x:146,z:-34,kind:'melee' as const,n:3,from:6,range:60},
 ];
 private patrolDrone(index:number,kind:'rifle'|'sniper'|'pistol'|'melee'):Drone{
  const pool=this.drones.filter(d=>d.stage===Game.PATROL_STAGE);
  const existing=pool[index];
  if(existing)return existing;
  const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(index*3+1)%13});
  if(kind==='melee')rig.weapon.visible=false;
  const group=new UnitGroup();rig.root.scale.setScalar(.97);group.add(rig.root);
  group.visible=false;this.scene.add(group);
  const id=this.drones.length;
  group.traverse(o=>{o.userData.drone=id;});
  const drone:Drone={mesh:group,rig,health:100,hit:0,home:group.position.clone(),cooldown:1.6,phase:index*2.1,stage:Game.PATROL_STAGE,ally:false,wave:0,fire:0,dead:0,aimBlend:0,speed:0,stuck:0} as Drone;
  if(kind==='melee'){drone.melee=true;drone.power=10;}
  this.drones.push(drone);
  return drone;
 }
 /** 开局与读档后把巡逻队摆好。 */
 initPatrols(){
  if(!this.patrols.length){
   for(const spec of Game.PATROLS){
    const ids:number[]=[];
    for(let i=0;i<spec.n;i++){
     const d=this.patrolDrone(this.patrolCursor++,spec.kind);
     const spot=this.freeSpot(spec.x+(i-(spec.n-1)/2)*1.8,spec.z+(i%2?1.4:-1.2));
     d.home.copy(spot);d.mesh.position.copy(spot);
     ids.push(this.drones.indexOf(d));
    }
    this.patrols.push({x:spec.x,z:spec.z,kind:spec.kind,ids,respawn:0,from:spec.from??0,range:spec.range??60});
   }
  }
  this.refreshPatrols();
 }
 private refreshPatrols(){
  for(const group of this.patrols){
   group.ids.forEach((id,i)=>{
    const d=this.drones[id];if(!d)return;
    d.health=group.kind==='sniper'?90:group.kind==='melee'?110:100;
    d.dead=0;d.hit=0;d.fire=0;d.cooldown=1.6;d.speed=0;
    const spot=d.home.clone().add(new THREE.Vector3(i*0+0,(i%2?0.2:-0.2),0));
    d.mesh.position.copy(spot);d.mesh.visible=this.patrolActive(group);
   });
   group.respawn=0;
  }
  this.gatePatrols();
 }
 /** 这队巡逻该不该上场：章节到了 + 玩家在它负责的范围里。 */
 private patrolActive(group:{from:number;range:number;x:number;z:number}){
  if(this.mode!=='campaign')return true;
  if((this.campaign?.chapter??0)<group.from)return false;
  const p=this.player.translation();
  return Math.hypot(p.x-group.x,p.z-group.z)<group.range;
 }
 /** 每帧按章节与距离决定巡逻队进出场：没走到的区域不该有自由敌人。 */
 private gatePatrols(){
  for(const group of this.patrols){
   const on=this.patrolActive(group);
   for(const id of group.ids){
    const d=this.drones[id];
    if(!d||d.health<=0)continue;
    d.mesh.visible=on;
   }
  }
 }
 /** 巡逻队被打光后 45 s 补一次；只补人，不刷新的怪。 */
 updatePatrols(dt:number){
  this.gatePatrols();
  for(const group of this.patrols){
   const alive=group.ids.some(id=>{const d=this.drones[id];return d&&d.health>0&&d.mesh.visible;});
   if(alive){group.respawn=0;continue;}
   group.respawn+=dt;
   if(group.respawn>=45)this.refreshPatrols();
  }
 }
 placeCover(){
  if(this.coverCharges<=0){this.toast('没有折叠掩体了，勤勉楼有卖。');return;}
  const dir=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  const b=this.player.translation();
  const x=b.x+dir.x*1.9,z=b.z+dir.z*1.9;
  const rot=this.yaw;
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.15,.34),new THREE.MeshStandardMaterial({color:'#6f665a',roughness:.92,metalness:.08}));
  mesh.position.set(x,.6,z);mesh.rotation.y=rot;
  mesh.castShadow=true;mesh.receiveShadow=true;
  this.scene.add(mesh);
  // 进了 solids，敌人视线与玩家射击都会被它挡住
  this.campus.solids.push(mesh);this.campus.solidIndex.addDynamic(mesh);
  const collider=this.physics.createCollider(
   RAPIER.ColliderDesc.cuboid(.85,.575,.17).setTranslation(x,.6,z).setRotation({x:0,y:Math.sin(rot/2),z:0,w:Math.cos(rot/2)}));
  this.covers.push({mesh,collider,hp:500});
  this.coverCharges--;
  this.sound.tone(180,.12,.2,90);
  this.toast('掩体摆好了（还能摆 '+this.coverCharges+' 个）。');
 }
 mountMinigun(){
  this.minigunMounted=true;this.aim=false;
  this.player.setTranslation({x:Game.MINIGUN.x,y:this.player.translation().y,z:Game.MINIGUN.z+1.4},true);
  this.yaw=0;this.toast('上炮。左键开火，注意过热（30 秒）和弹链（200 发）。');
  this.renderMinigunHud();
 }
 dismountMinigun(){
  this.minigunMounted=false;
  this.player.setTranslation({x:Game.MINIGUN.x,y:this.player.translation().y,z:Game.MINIGUN.z+2.6},true);
  const hud=document.getElementById('minigun-hud');if(hud)hud.remove();
  this.toast('下炮。');
 }
 renderMinigunHud(){
  let hud=document.getElementById('minigun-hud');
  if(!hud){
   hud=document.createElement('div');hud.id='minigun-hud';
   hud.style.cssText='position:fixed;right:38px;bottom:150px;z-index:6;font:600 12px/1.6 ui-monospace,monospace;letter-spacing:.12em;color:#e8dfc8;text-align:right;text-shadow:0 1px 3px #000;pointer-events:none;';
   document.body.appendChild(hud);
  }
  const lines=['M134 · 200 发弹链','弹链 '+this.minigunBelt+' / 200','枪管温度 '+Math.round(this.minigunHeat*100)+'%'];
  if(this.minigunOverheat>0)lines.push('过热 '+Math.ceil(this.minigunOverheat)+'s');
  if(this.minigunReloadTime>0)lines.push('换弹 '+this.minigunReloadTime.toFixed(1)+'s');
  hud.innerHTML=lines.join('<br>');
 }
 /** 一发放射：锥形取最近的敌人，14 点伤害；射速由 cooldown 与过热共同限住。 */
 fireMinigun(){
  if(!this.minigunMounted)return;
  if(this.minigunReloadTime>0||this.minigunOverheat>0||this.minigunBelt<=0)return;
  if(this.minigunFireCd>0)return;
  this.minigunFireCd=.055;this.minigunBelt--;
  this.minigunHeat=Math.min(1,this.minigunHeat+.021);
  this.sound.noise(.16,.24,1500,'highpass');
  const dir=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  const from=new THREE.Vector3(Game.MINIGUN.x,1.5,Game.MINIGUN.z);
  let best:Drone|undefined,bestD=1e9;
  for(const d of this.drones){
   if(d.ally||d.health<=0||!d.mesh.visible)continue;
   const to=d.mesh.position.clone().sub(from).setY(0);
   const dist=to.length();if(dist>140)continue;
   if(to.normalize().dot(dir)<.985)continue;
   if(dist<bestD){bestD=dist;best=d;}
  }
  if(best){
   best.health-=14;best.hit=.2;
   if(best.health<=0){
    best.health=0;best.dead=.001;this.kills++;this.coins+=35;setCoins(this.coins);
    this.sound.noise(.3,.3,700);
   }
  }
  if(this.minigunBelt<=0){this.minigunReloadTime=4;this.toast('弹链打空了，换弹 4 秒。');}
  this.renderMinigunHud();
 }
 updateMinigun(dt:number){
  this.minigunFireCd=Math.max(0,this.minigunFireCd-dt);
  if(this.minigunReloadTime>0){
   this.minigunReloadTime-=dt;
   if(this.minigunReloadTime<=0){this.minigunReloadTime=0;this.minigunBelt=200;this.toast('弹链换好。');this.renderMinigunHud();}
  }
  if(this.minigunOverheat>0){
   this.minigunOverheat-=dt;this.minigunHeat=Math.max(0,this.minigunHeat-dt*.12);
   if(this.minigunOverheat<=0){this.minigunOverheat=0;this.toast('枪管冷却完了。');}
   this.renderMinigunHud();
  }else if(this.minigunMounted){
   if(this.firing)this.fireMinigun();
   else this.minigunHeat=Math.max(0,this.minigunHeat-dt*.16);
   if(this.minigunHeat>=1){this.minigunOverheat=30;this.toast('枪管过热，等 30 秒。');}
   this.renderMinigunHud();
  }
 }
 /** 守点五分钟：每 14 秒从看台后面压上来一波。 */
 updateDefendWaves(dt:number){
  const step=this.campaign.stepDef;
  if(step.kind!=='defend'){this.gunWaveTimer=0;return;}
  this.gunWaveTimer-=dt;
  if(this.gunWaveTimer>0)return;
  // 场上最多同时 8 个，不然会滚成雪球
  if(this.campaignRemaining()>=8){this.gunWaveTimer=6;return;}
  if(this.waveIndex===40){
   // 第一波之前：教官扔来一件防弹背心和两份补给，不然五分钟根本站不住
   this.armor=Math.max(this.armor,80);this.toast('教官：穿上这个，五分钟。');
   this.spawnPickup('medkit',Game.MINIGUN.x+2.4,Game.MINIGUN.z+2.2);
   this.spawnPickup('food-burger',Game.MINIGUN.x-2.4,Game.MINIGUN.z+2.2);
  }
  this.gunWaveTimer=18;
  const spots=[[-169,-166],[-211,-200],[-127,-248],[-171,-248]];
  const spot0=spots[this.waveIndex%spots.length];
  for(let i=0;i<3;i++){
   const kind:'rifle'|'melee'=i===2?'melee':'rifle';
   const d=this.campaignDrone(this.waveIndex++,kind);
   const spot=this.freeSpot(spot0[0]+(i-2)*2.6,spot0[1]+(i%2?2:-1.8));
   d.mesh.position.copy(spot);d.home.copy(spot);
   d.health=70;d.dead=0;d.hit=0;d.cooldown=2.5+Math.random()*1.5;d.mesh.visible=true;
  }
  this.toast('看台后面又上来一波。');
 }
 private campaignDrone(index:number,kind:'rifle'|'sniper'|'pistol'|'melee'):Drone{
  const existing=this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE)[index];
  if(existing)return existing;
  const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(this.campaignPool*5+index)%13});
  if(kind==='melee')rig.weapon.visible=false;
  const group=new UnitGroup();rig.root.scale.setScalar(.96+((index*37)%9)*.012);group.add(rig.root);
  group.visible=false;this.scene.add(group);
  const id=this.drones.length;
  group.traverse(o=>{o.userData.drone=id;});
  const drone:Drone={mesh:group,rig,health:100,hit:0,home:group.position.clone(),cooldown:1.5,phase:index*1.7,stage:Game.CAMPAIGN_STAGE,ally:false,wave:0,fire:0,dead:0,aimBlend:0,speed:0,stuck:0,melee:kind==='melee',kind};
  this.drones.push(drone);this.campaignPool++;
  return drone;
 }
 closestPickup(){
  const p=this.player.translation();let best:{mesh:THREE.Group;item:ItemId}|undefined,dist=3.6;
  for(const pick of this.pickups){
   const d=Math.hypot(pick.mesh.position.x-p.x,pick.mesh.position.z-p.z);
   if(d<dist){dist=d;best=pick;}
  }
  return best;
 }
 campaignRemaining(){return this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE&&!d.ally&&d.health>0&&d.mesh.visible).length;}
 campaignClear(){
  for(const d of this.drones)if(d.stage===Game.CAMPAIGN_STAGE){d.health=0;d.mesh.visible=false;d.dead=0;}
 }
 giveReward(reward:Reward|undefined){
  if(!reward)return;
  if(reward.coins){this.coins+=reward.coins;setCoins(this.coins);this.toast(`赏金 +${reward.coins}`);}
  if(reward.heal)this.health=Math.min(100,this.health+reward.heal);
  for(const item of reward.items??[]){
   const def=ITEMS[item];
   if(def.kind==='ammo'&&def.ammo){this.reserve[def.ammo.id]=(this.reserve[def.ammo.id]??0)+def.ammo.n;continue;}
   if(this.bag.add(item)<0)this.spawnPickup(item,this.player.translation().x+1,this.player.translation().z+1);
  }
  for(const gun of reward.weapons??[]){
   if(this.bag.add(gun.id==='deagle'?'deagle':gun.id==='ak'?'ak':gun.id==='awp'?'awp':gun.id==='m72'?'m72':'thompson')<0)this.toast('背包满了，武器掉在脚下');
   this.ammo[gun.id]=gun.ammo;this.reserve[gun.id]=(this.reserve[gun.id]??0)+gun.reserve;
  }
  for(const box of reward.ammo??[])this.reserve[box.id]=(this.reserve[box.id]??0)+box.n;
  this.syncLoadout();this.syncSlots();
 }
 /** 小游戏入口：真实现见 campaign/qte.ts。失败的关闭面板，按 F 可以重来。 */
 openQte(id:QteId,step:StepDef,done:(ok:boolean)=>void){
  const layer=$('qte-layer');
  this.closeQte();
  layer.classList.remove('hidden');
  const strong=this.bag.has('strength-pill');
  if(id==='cpr')this.spawnCasualty(step.x,step.z);
  this.activeQte=new Qte(layer,{
   id,strong,
   onDone:ok=>{
    this.closeQte();
    done(ok);
   },
  });
  this.toast(`${step.title} · Esc 放弃`);
 }
 /** 关掉小游戏的面板（不触发完成回调）。 */
 closeQte(){
  if(this.activeQte){this.activeQte.dispose();this.activeQte=undefined;}
  const layer=$('qte-layer');
  if(layer){layer.classList.add('hidden');layer.innerHTML='';delete layer.dataset.spraying;}
  this.clearCasualty();
 }
 activeQte?:Qte;
 private pendingQte?:()=>void;
 /** 心肺复苏的伤员：躺在任务点旁边的一具人体，QTE 关闭后收起 */
 private casualty?:THREE.Group;
 private casualtyModel?:Casualty;
 private casualtyRig?:ActorRig;
 private casualtyPosed=false;
 /** 某个 XZ 上方的可站立高度：打一条竖直射线，取最近的实体表面。 */
 groundHeightAt(x:number,z:number):number{
  const ray=new RAPIER.Ray({x,y:40,z},{x:0,y:-1,z:0});
  const hit=this.physics.castRay(ray,80,true);
  return hit?40-hit.timeOfImpact+.01:0;
 }
 spawnCasualty(x:number,z:number){
  this.clearCasualty();
  // 蒙皮平民模型绕 X 轴放倒后渲染位置会跑，改用专门搭的躺姿人体（见 casualty.ts）
  const model=buildCasualty(0);
  const group=model.group;
  const spot=this.freeSpot(x,z+1.2);
  // 贴地：从高处打一条竖直射线，路段有的地方比 y=0 高半米，不然人会埋进路面
  const ray=new RAPIER.Ray({x:spot.x,y:40,z:spot.z},{x:0,y:-1,z:0});
  const hit=this.physics.castRay(ray,80,true);
  if(hit)spot.y=40-hit.timeOfImpact+.005;
  // 视觉路面比物理地面高（很多路段有 20 cm 厚的石板），球员脚下那一层才是真的地面
  spot.y=Math.max(spot.y,this.player.translation().y);
  group.position.copy(spot);
  group.traverse(o=>{o.userData.casualty=true;});
  this.scene.add(group);
  this.casualty=group;
  this.casualtyModel=model;
  let last=performance.now();
  const tick=()=>{
   if(!this.casualty){this.casualtyRaf=0;return;}
   const now=performance.now(),dt=Math.min(.05,(now-last)/1000);
   last=now;
   this.casualtyModel?.update(dt);
   this.casualtyRaf=requestAnimationFrame(tick);
  };
  this.casualtyRaf=requestAnimationFrame(tick);
 } private casualtyRaf=0;
 private casualtyFrozen=false;
 private casualtyReport(){
  const g=this.casualty;
  if(!g)return null;
  const box=new THREE.Box3().setFromObject(g);
  let meshes=0;
  g.traverse(o=>{if((o as THREE.Mesh).isMesh)meshes++;});
  return {
   at:[+g.position.x.toFixed(2),+g.position.y.toFixed(2),+g.position.z.toFixed(2)],
   box:[box.min.toArray().map((n:number)=>+n.toFixed(2)),box.max.toArray().map((n:number)=>+n.toFixed(2))],
   skinned:!!this.casualtyRig?.skinned,meshes,
  };
 }
 clearCasualty(){
  if(this.casualtyRaf)cancelAnimationFrame(this.casualtyRaf),this.casualtyRaf=0;
  if(this.casualty){this.scene.remove(this.casualty);this.casualty=undefined;}
  this.casualtyModel=undefined;
  this.casualtyRig=undefined;
 }

 async start(load:boolean){
  // 连点「开始/继续」会并发跑两遍 start()，后完成的那次会把战役打回第一章
  if(this.starting)return;this.starting=true;
  try{await this.startInner(load);}finally{this.starting=false;}
 }
 async startInner(load:boolean){this.startCount++;
  if(!this.ready||this.characterLoading)return;let data:SaveData|undefined;
  if(load){try{const v=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(!isSave(v))throw Error();data=v;}catch{this.toast('存档不可用，请重新开始。');return;}}
  if(data?.character&&!await this.chooseCharacter(data.character))return;
  if(!this.avatar)void this.chooseCharacter(this.character);
  this.thirdPerson=data?.thirdPerson??this.thirdPerson;this.frontView=false;
  this.mode=data?.mode??this.selectedMode;
  if(this.mode==='campaign'){this.thirdPerson=false;this.frontView=false;}
  if(this.mode==='campaign')this.applyEmptyLoadout();else if(data)this.applyKit(data.cls);else this.applyKit(this.cls);
  this.stage=data?.stage??0;this.elapsed=data?.elapsed??0;this.health=data?.health??100;this.kills=data?.kills??0;this.medkits=0;this.collected=new Set(data?.looted??[]);this.stamina=100;
  this.armor=data?.armor??this.armor;this.weapon=data?.weapon??this.weapon;if(data){this.ammo={...this.ammo,...data.ammo};this.reserve={...this.reserve,...data.reserve};}
  if(this.weapon!=='fists'&&!this.loadout.includes(this.weapon))this.weapon=this.loadout[0];
  this.rockets.clear();
  this.holdTime=0;this.waveCount=0;this.waveTimer=0;this.driving=false;this.vehicleSpeed=0;
  const position=data?.position??{x:22,y:1,z:194};this.previousPosition.set(position.x,position.y,position.z);this.player.setTranslation(position,true);this.player.setNextKinematicTranslation(position);this.yaw=data?.yaw??0;this.pitch=data?.pitch??0;this.vy=0;this.speed.set(0,0,0);this.keys.clear();this.boardSpeed=0;this.extractHold=0;this.shotCooldown=0;this.reloadTime=0;this.autosaveTime=0;this.accumulator=0;this.finished=false;this.active=true;this.damageOpacity=0;this.landing.reset();this.grounded=false;
  for(const l of this.loot){l.collected=this.collected.has(l.id);l.mesh.visible=this.mode==='campaign'&&!l.collected;}
  this.drones.forEach((d,i)=>{d.health=data?.unitHealth[i]??100;d.mesh.position.copy(d.home);d.mesh.visible=this.mode==='campaign'&&d.health>0&&(d.ally||d.stage===this.stage);d.cooldown=2;});
  for(const e of [...this.effects,...this.arrows])this.scene.remove(e.mesh);this.effects=[];this.arrows=[];
  this.vehicle.visible=this.mode==='campaign'&&KITS[this.cls].vehicle;
 // 皮卡只在可见（驾驶兵且战役）时参与碰撞，否则会变成一道看不见的墙
 this.vehicleCollider.setEnabled(this.vehicle.visible);
  this.vehicleBody.setTranslation({x:this.vehicleSeat.x,y:this.vehicleSeat.y+1,z:this.vehicleSeat.z},true);
  if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}this.heliStage=0;
  this.avatar?.setWeapon(this.weapon);this.equipment.build(this.weapon);this.equipment.root.visible=this.mode==='campaign';this.setWeather(data?.weather??this.requestedWeather);$('menu').classList.add('hidden');$('hud').classList.remove('hidden','photo-hidden');$('hud').classList.toggle('exploring',this.mode==='explore');$('ending').classList.add('hidden');$('mode-label').textContent=this.mode==='campaign'?'CAMPAIGN / 明湖行动 · 新生':`CAMPUS WALK / 纯漫游`;this.sound.init();this.updateHUD();this.resume();
  if(this.mode==='campaign'){
   // 旧存档 / 旧版本可能还留着南门队友：战役统一清掉，不再有友军实体
   for(const d of this.drones)if(d.ally){d.health=0;d.dead=0;d.fire=0;d.aimBlend=0;d.mesh.visible=false;}
   this.readPlayerName();
   if(load&&this.readCampaignSave()){
    this.initPatrols();
   }else{
    this.bag.reset();this.coins=0;this.journal.setNotes([]);setCoins(0);
    await this.chooseCharacter(randomCharacter());
    this.campaign.start();this.spawnStashes();this.initPatrols();
   }
   this.syncLoadout();this.syncSlots();
   this.toast('明湖行动 · 从南门开始。X 看录取通知书。');
  }
 }
 resume(){if(this.finished)return;for(const id of ['pause','map','inventory','settings'])$(id).classList.add('hidden');this.paused=false;this.keys.clear();this.firing=false;this.aim=false;this.clock.getDelta();void this.lock();this.sound.init();}
 pause(show=true){if(this.journal.stage>0)this.closeLetter();this.paused=true;this.keys.clear();this.firing=false;this.aim=false;document.exitPointerLock();if(show)$('pause').classList.remove('hidden');}
 home(){this.rockets.clear();this.dialogue.close();this.journal.close();this.pendingQte=undefined;$('qte-layer').classList.add('hidden');$('qte-layer').innerHTML='';showBoss(false);if(this.avatar)this.avatar.root.visible=false;if(this.active&&!this.finished)this.save(false);this.active=false;this.paused=true;this.finished=false;this.driving=false;document.exitPointerLock();this.equipment.root.visible=false;this.vehicle.visible=false;this.vehicleCollider.setEnabled(false);if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}for(const id of ['hud','pause','ending','settings','map','inventory','select'])$(id).classList.add('hidden');$('menu').classList.remove('hidden');$('damage').style.opacity='0';$('frost').style.opacity='0';this.setWeather('sunset');this.checkSave();}
 openSettings(fromPause:boolean){this.settingsFromPause=fromPause;$('settings').classList.remove('hidden');if(fromPause)$('pause').classList.add('hidden');}
 closeOverlay(id:string){
  if(id==='shop'){this.closeShop();return;}$(id).classList.add('hidden');if(id==='map'&&!['pause','inventory','settings','ending'].some(o=>!$(o).classList.contains('hidden'))){this.resume();return;}if(id==='settings'&&this.settingsFromPause){$('pause').classList.remove('hidden');this.settingsFromPause=false;}else if(id==='map'||id==='inventory')this.resume();}
 openMap(){this.pause(false);$('map').classList.remove('hidden');$('map').classList.toggle('explore-map',this.mode==='explore');$('map-status').textContent=this.mode==='explore'?'左键点击地图任意位置传送 · 双击空格飞行':'左键放置集结点，同时只能标记一处，再次点击已标记位置即取消';this.drawMap($<HTMLCanvasElement>('full-map'),true);updateMissionList(this.stage);this.drawMap($<HTMLCanvasElement>('full-map'),true);$('map-status').textContent=this.mode==='explore'?'校园导览 · 上北下南 · Esc 返回':`行动阶段 ${this.stage+1}/4 · 击败敌军 ${this.kills}`;}
 openInventory(){
  if(this.mode==='explore')return;
  this.pause(false);$('inventory').classList.remove('hidden');
  $('inventory-grid').innerHTML=this.bag.items.map((id,i)=>{
   const def=id?ITEMS[id]:undefined;
   const n=this.bag.countAt(i);
   const detail=!def?'空格':def.kind==='weapon'?(def.weapon?`${WEAPONS[def.weapon].name} · ${this.ammo[def.weapon]} / ${this.reserve[def.weapon]}`:'近战装备'):def.kind==='heal'||def.kind==='food'?`回血 ${def.heal??0}${n>1?` · 叠 ${n}`:''}`:def.kind==='key'?(def.note??'任务物品'):def.name;
   return `<button class="inventory-item" data-slot="${i}">${i+1} / ${def?def.name:'空'}<small>${detail}</small></button>`;
  }).join('');
  $('supplies').textContent=`护甲 ${Math.round(this.armor)} · 点一下就用这格：枪换枪，急救包和吃的东西直接回血。`;
 }
 checkSave(){let valid=false;try{valid=isSave(JSON.parse(localStorage.getItem(SAVE_KEY)||'null'));}catch{/* Corrupt saves are ignored. */}$('continue').classList.toggle('hidden',!valid);}
 save(notify=true){if(!this.active||this.finished)return;const p=this.player.translation();const data:SaveData={version:3,mode:this.mode,cls:this.cls,character:this.character,thirdPerson:this.thirdPerson,elapsed:this.elapsed,stage:this.stage,health:this.health,armor:this.armor,kills:this.kills,medkits:this.medkits,looted:[...this.collected],unitHealth:this.drones.map(d=>Math.max(0,d.health)),ammo:{...this.ammo},reserve:{...this.reserve},weapon:this.weapon,position:{x:p.x,y:p.y,z:p.z},yaw:this.yaw,pitch:this.pitch,weather:this.weather};try{localStorage.setItem(SAVE_KEY,JSON.stringify(data));if(this.mode==='campaign')this.writeCampaignSave();if(notify)this.toast(this.mode==='explore'?'游览位置已保存。':'战役进度已保存。');}catch{if(notify)this.toast('无法保存到当前浏览器。');}}
 quality(selection:string){
  const halfResolution=selection==='performance';
  this.integratedGraphics=halfResolution;
  this.campus?.useDiffuseSurfaces(halfResolution);
  const q=halfResolution?'low':selection;
  const scale=halfResolution?.5:q==='high'?1.5:q==='medium'?1.15:1;
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,scale));this.renderer.shadowMap.enabled=q!=='low';const size=q==='high'?2048:1024;this.sun.shadow.mapSize.set(size,size);this.cinematic.quality(q);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.renderer.shadowMap.needsUpdate=true;this.renderer.setSize(innerWidth,innerHeight);if(this.snow)this.snow.geometry.setDrawRange(0,q==='high'?4500:q==='medium'?2500:1000);}
 buildSnow(){const arr=new Float32Array(4500*3);for(let i=0;i<4500;i++){arr[i*3]=(Math.random()-.5)*130;arr[i*3+1]=Math.random()*55;arr[i*3+2]=(Math.random()-.5)*130;}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(arr,3));const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d')!;const g=ctx.createRadialGradient(16,16,1,16,16,15);g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffffffbb');g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.fillRect(0,0,32,32);this.snow=new THREE.Points(geo,new THREE.PointsMaterial({color:'#f1f8fa',size:.17,map:new THREE.CanvasTexture(c),transparent:true,opacity:.8,depthWrite:false}));this.snow.frustumCulled=false;this.scene.add(this.snow);}
  buildRain(){const n=2600;const arr=new Float32Array(n*6);for(let i=0;i<n;i++){const x=(Math.random()-.5)*100,y=Math.random()*46,z=(Math.random()-.5)*100;const len=.55+Math.random()*.55;arr[i*6]=x;arr[i*6+1]=y;arr[i*6+2]=z;arr[i*6+3]=x+.05;arr[i*6+4]=y-len;arr[i*6+5]=z;}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(arr,3));this.rain=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:'#cbdde8',transparent:true,opacity:.34,depthWrite:false}));this.rain.frustumCulled=false;this.rain.visible=false;this.scene.add(this.rain);}
  buildStars(){const n=1600;const arr=new Float32Array(n*3);for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2;const e=Math.acos(Math.random()*.9);const r=430;arr[i*3]=Math.cos(a)*Math.sin(e)*r;arr[i*3+1]=Math.cos(e)*r+14;arr[i*3+2]=Math.sin(a)*Math.sin(e)*r;}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(arr,3));const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d')!;const g=ctx.createRadialGradient(16,16,0,16,16,15);g.addColorStop(0,'#fff');g.addColorStop(.4,'#e8f0ffaa');g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.fillRect(0,0,32,32);this.stars=new THREE.Points(geo,new THREE.PointsMaterial({color:'#dbe8ff',size:2.6,map:new THREE.CanvasTexture(c),transparent:true,opacity:.9,depthWrite:false,fog:false}));this.stars.frustumCulled=false;this.stars.visible=false;this.scene.add(this.stars);}
 setWeather(weather:Weather){this.weather=weather;const values={sun:{elev:42,az:250,turb:2.5,fog:'#b7c5cf',density:.0009,sun:'#fff2dd',power:3.5,sky:'#a3c3e2',ambient:.7},overcast:{elev:35,az:150,turb:15,fog:'#b4c3c6',density:.0023,sun:'#dce7e6',power:.6,sky:'#cbd4d4',ambient:1.15},snow:{elev:20,az:160,turb:20,fog:'#b8cbd2',density:.006,sun:'#d7e7ef',power:.6,sky:'#c4dbe5',ambient:1.2},sunset:{elev:8,az:275,turb:4,fog:'#c8a083',density:.0023,sun:'#ffb365',power:4.6,sky:'#9cafd0',ambient:.85},night:{elev:38,az:60,turb:14,fog:'#0b1420',density:.0034,sun:'#a9c2e0',power:.45,sky:'#243449',ambient:.44},rain:{elev:26,az:200,turb:9,fog:'#6f7c86',density:.0064,sun:'#c9d4d6',power:.55,sky:'#8c99a3',ambient:.95}}[weather];
  const u=this.sky.material.uniforms;u.turbidity.value=values.turb;u.rayleigh.value=weather==='sunset'?3.5:weather==='sun'?2.8:weather==='night'?.22:.5;u.mieCoefficient.value=.006;u.mieDirectionalG.value=.8;const direction=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-values.elev),THREE.MathUtils.degToRad(values.az));u.sunPosition.value.copy(direction);this.sun.userData.direction=direction;this.sun.color.set(values.sun);this.sun.intensity=values.power;this.hemi.color.set(values.sky);this.hemi.intensity=values.ambient;const fog=this.scene.fog as THREE.FogExp2;fog.color.set(values.fog);fog.density=values.density;this.renderer.toneMappingExposure=weather==='sunset'?.85:weather==='night'?.62:weather==='rain'?.74:.8;this.cinematic.weather(weather,this.sky,this.scene);this.renderer.shadowMap.needsUpdate=true;
  if(this.snow)this.snow.visible=weather==='snow';if(this.rain)this.rain.visible=weather==='rain';if(this.stars)this.stars.visible=weather==='night';
  if(this.campus)for(const mat of this.campus.snowMaterials){if(!mat.userData.original)mat.userData.original=mat.color.clone();if(mat.userData.originalRough===undefined)mat.userData.originalRough=mat.roughness;mat.color.copy(mat.userData.original);if(weather==='snow')mat.color.lerp(new THREE.Color('#dbe6e4'),.85);else if(weather==='rain')mat.color.lerp(new THREE.Color('#39434a'),.34);mat.roughness=mat.userData.originalRough*(weather==='rain'?.45:1);}
  if(this.sound.wind)this.sound.wind.gain.setTargetAtTime(weather==='snow'?.6:weather==='rain'?.55:weather==='overcast'?.24:weather==='night'?.16:.12,this.sound.context!.currentTime,.4);
 }
 // Driver-only pickup: a light truck parked inside the south gate.
 buildVehicle(){
  const g=new THREE.Group();
  const paint=new THREE.MeshStandardMaterial({color:'#b6a480',roughness:.46,metalness:.34});
  const dark=new THREE.MeshStandardMaterial({color:'#262b2c',roughness:.78,metalness:.15});
  const glass=new THREE.MeshStandardMaterial({color:'#39525c',roughness:.16,metalness:.55,transparent:true,opacity:.82});
  const chrome=new THREE.MeshStandardMaterial({color:'#c9cdc9',roughness:.28,metalness:.9});
  const add=(geo:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,ry=0,rx=0)=>{
   const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.y=ry;m.rotation.x=rx;m.castShadow=true;g.add(m);return m;
  };
  // 车架 + 车身下缘
  add(new THREE.BoxGeometry(1.86,.26,4.96),dark,0,.74,0);
  // 驾驶室：前后 A/C 柱、车顶
  add(new THREE.BoxGeometry(1.94,.80,1.95),paint,0,1.44,-1.02);
  add(new THREE.BoxGeometry(1.86,.10,1.74),paint,0,1.88,-1.02);
  add(new THREE.BoxGeometry(1.80,.62,.05),glass,0,1.62,-1.99,0,-.10);
  add(new THREE.BoxGeometry(1.80,.54,.05),glass,0,1.60,-.11,0,.08);
  for(const side of [-1,1]){
   add(new THREE.BoxGeometry(.05,.52,1.62),glass,side*.955,1.60,-1.02);
   // 后视镜
   add(new THREE.BoxGeometry(.20,.09,.05),dark,side*1.06,1.52,-1.96);
   add(new THREE.BoxGeometry(.05,.14,.03),dark,side*1.00,1.52,-1.96);
  }
  // 引擎盖 + 前脸
  add(new THREE.BoxGeometry(1.90,.30,1.02),paint,0,1.06,-2.51);
  add(new THREE.BoxGeometry(1.88,.30,.10),dark,0,1.04,-3.01);
  add(new THREE.BoxGeometry(2.02,.20,.26),dark,0,.82,-3.05);
  add(new THREE.BoxGeometry(1.90,.16,.16),chrome,0,1.30,-3.02);
  for(const x of [-.70,.70])add(new THREE.BoxGeometry(.46,.16,.06),new THREE.MeshStandardMaterial({color:'#ffecc4',emissive:'#ffcf87',emissiveIntensity:.85}),x,1.18,-3.04);
  // 后斗：底板 + 三面斗壁
  add(new THREE.BoxGeometry(1.90,.10,2.46),dark,0,.86,1.32);
  add(new THREE.BoxGeometry(1.90,.62,.10),paint,0,1.16,.12);
  add(new THREE.BoxGeometry(1.90,.62,.10),paint,0,1.16,2.54);
  for(const side of [-1,1]){
   add(new THREE.BoxGeometry(.10,.62,2.46),paint,side*.945,1.16,1.32);
   add(new THREE.BoxGeometry(.06,.10,2.46),dark,side*.945,1.50,1.32);
  }
  // 尾灯 + 后杠
  for(const x of [-.78,.78])add(new THREE.BoxGeometry(.18,.24,.06),new THREE.MeshStandardMaterial({color:'#c0392b',emissive:'#8e1b12',emissiveIntensity:.6}),x,1.24,2.60);
  add(new THREE.BoxGeometry(2.02,.18,.20),chrome,0,.84,2.62);
  // 轮组：轮毂 + 轮胎 + 轮眉
  for(const x of [-.95,.95])for(const z of [-1.62,1.52]){
   const tire=new THREE.Mesh(new THREE.CylinderGeometry(.44,.44,.34,14),dark);
   tire.rotation.z=Math.PI/2;tire.position.set(x,.44,z);tire.castShadow=true;g.add(tire);
   const hub=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.36,10),chrome);
   hub.rotation.z=Math.PI/2;hub.position.set(x,.44,z);g.add(hub);
   add(new THREE.BoxGeometry(.12,.20,1.06),dark,x*1.02,1.02,z);
  }
  g.position.copy(this.vehicleSeat);g.visible=false;this.scene.add(g);this.vehicle=g;
  // 第一人称引擎盖：挂在相机上，始终贴着画面下缘
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.9,.10,.95),paint);hood.position.set(0,-.66,-1.55);hood.name='vehicle-hood';hood.visible=false;this.camera.add(hood);this.vehicleHood=hood;
  this.vehicleBody=this.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.vehicleSeat.x,this.vehicleSeat.y+1,this.vehicleSeat.z));
  this.vehicleCollider=this.physics.createCollider(RAPIER.ColliderDesc.cuboid(1.02,.86,2.62),this.vehicleBody);
 }
 buildLoot(){const make=(id:string,name:string,x:number,z:number)=>{const group=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(1.5,.7,1),new THREE.MeshStandardMaterial({color:id.startsWith('supply')?'#718476':'#b3aa74',roughness:.65,metalness:.25}));body.position.y=.45;body.castShadow=true;group.add(body);for(const xx of [-.5,.5]){const band=new THREE.Mesh(new THREE.BoxGeometry(.09,.73,1.04),new THREE.MeshStandardMaterial({color:'#374944'}));band.position.set(xx,.45,0);group.add(band);}const lamp=new THREE.Mesh(new THREE.BoxGeometry(.35,.06,.04),new THREE.MeshBasicMaterial({color:'#e4f6ab'}));lamp.position.set(0,.55,.53);group.add(lamp);const ring=new THREE.Mesh(new THREE.RingGeometry(.8,.83,32),new THREE.MeshBasicMaterial({color:'#dce5ad',side:THREE.DoubleSide,transparent:true,opacity:.5}));ring.rotation.x=-Math.PI/2;ring.position.y=.1;group.add(ring);group.position.set(x,0,z);this.scene.add(group);group.visible=false;this.loot.push({mesh:group,id,name,collected:false});};
  for(const [i,x,z] of [[0,-90,48],[1,88,52],[2,-135,-63],[3,142,60],[4,-169,-115],[5,100,-247],[6,-40,-264],[7,211,110]])make(`supply${i}`,'战地补给箱',x,z);
 }
 buildDrones(){
  const armor=new THREE.MeshStandardMaterial({color:'#58615a',roughness:.65,metalness:.3}),black=new THREE.MeshStandardMaterial({color:'#25322f',roughness:.6}),tan=new THREE.MeshStandardMaterial({color:'#898776',roughness:.85});
  const configs:{x:number;z:number;stage:number}[]=[];
  for(let stage=1;stage<4;stage++){const q=OBJECTIVES[stage];for(let i=0;i<q.count;i++)configs.push({x:stage===1?-80+(i%6)*9:stage===2?-48+(i%8)*13:-65+(i%8)*12,z:stage===1?98+(i%2)*9:q.z-(Math.floor(i/8)*10)+(i%2?2:8),stage});}
  for(let i=0;i<configs.length;i++){const cfg=configs[i],g=new UnitGroup();
   const kind:'rifle'|'sniper'|'pistol'=cfg.stage===3?(i%3===0?'sniper':'pistol'):'rifle';
   const rig=buildActor({ally:false,kind,variant:i});
   rig.root.scale.setScalar(.96+((i*37)%9)*.012);
   g.add(rig.root);
   g.position.copy(this.freeSpot(cfg.x,cfg.z));g.visible=false;g.traverse(o=>{o.userData.drone=i;});this.scene.add(g);
   this.drones.push({mesh:g,rig,health:100,hit:0,home:g.position.clone(),cooldown:1,phase:i*1.7,stage:cfg.stage,ally:false,wave:0,fire:0,dead:0,aimBlend:0,speed:0,stuck:0});
  }
 }
 remaining(){return this.drones.filter(d=>!d.ally&&d.stage===this.stage&&d.health>0).length;}
 switchWeapon(id:WeaponId){if(this.weapon===id)return;if(id!=='fists'&&!this.loadout.includes(id))return;if(this.mode==='explore'&&id!=='letter')return;if(id!=='letter'&&this.weapon==='letter'&&this.mode==='explore')return;this.weapon=id;this.reloadTime=0;this.aim=false;this.avatar?.setWeapon(id);this.equipment.build(id);this.equipment.root.visible=(this.mode==='campaign'||id==='letter')&&id!=='fists';this.sound.tone(240,.055,.07);if(id==='board')this.toast('单板已装备：雪地上按 Shift 加速滑行，左右移动转向，松开前进减速。');if(id==='fists')this.toast('空手 · 手上没有武器了。');}
 /** 选中五格背包中的一格：枪切枪、急救包与食物左键即用、钥匙格切空手。 */
 selectSlot(index:number){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  const id=this.bag.at(index);
  if(id==='letter'){this.toggleLetter();return;}
  const def=id?ITEMS[id]:undefined;
  if(def&&(def.kind==='heal'||def.kind==='food')){this.useItem(index);return;}
  const weapon=def?.weapon;
  if(weapon)this.switchWeapon(weapon);
  else this.switchWeapon('fists');
 }
 /** 用掉一格里的一个回血品（急救包 / 汉堡 / 炸鸡 / 薯条），叠着的只减数量。 */
 useItem(index:number){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return false;
  const id=this.bag.at(index);
  if(!id)return false;
  const def=ITEMS[id];
  if(def.kind!=='heal'&&def.kind!=='food'){this.toast(`${def.name} 不能直接使用。`);return false;}
  if(this.health>=100){this.toast('生命值已满。');return false;}
  const used=this.bag.consume(index);
  if(!used)return false;
  this.health=Math.min(100,this.health+(ITEMS[used].heal??25));
  this.syncLoadout();this.syncSlots();
  const left=this.bag.countAt(index);
  this.sound.tone(420,.22,.1,660);
  this.toast(left>1?`用掉 ${ITEMS[used].name} · 还剩 ${left}`:`用掉 ${ITEMS[used].name}`);
  return true;
 }
 /** 往背包里塞一件：满了就掉在脚下。 */
 grantItem(item:ItemId,x?:number,z?:number){
  if(this.bag.add(item)<0){
   const p=this.player.translation();
   this.spawnPickup(item,x??p.x+1,z??p.z+1);
   this.toast(`背包满了 · ${ITEMS[item].name} 掉在脚下`);
   return false;
  }
  this.syncLoadout();this.syncSlots();
  return true;
 }
 reload(){if(this.mode==='explore')return;const w=WEAPONS[this.weapon];if(this.reloadTime>0||!w.capacity||this.ammo[this.weapon]>=w.capacity||this.reserve[this.weapon]<=0)return;this.reloadTime=w.reload;this.sound.reload(this.weapon==='ak'||this.weapon==='thompson'||this.weapon==='awp'?'rifle':this.weapon==='m72'?'shotgun':'pistol');}
 shoot(){if(this.mode==='explore'||this.weapon==='letter'||this.paused||!this.active||this.finished||this.shotCooldown>0||this.reloadTime>0)return;const w=WEAPONS[this.weapon];
  if(isFirearm(this.weapon)){
    if(this.motion.sprint||this.equipment.obstruction>.58)return;
    const barrel=this.firingMuzzle.clone().sub(this.firstPersonEye),distance=barrel.length();
    if(this.sceneClearance(this.firstPersonEye,barrel,distance,.035)<distance-.01)return;
  }
  if(w.capacity&&this.ammo[this.weapon]<=0){this.reload();return;}if(w.capacity)this.ammo[this.weapon]--;this.shotCooldown=w.interval;this.equipment.fire();this.sound.shot(this.weapon);
  const direction=new THREE.Vector3();this.camera.getWorldDirection(direction);const origin=this.camera.position.clone();
  if(this.weapon==='m72'){
    this.ray.set(origin,direction);this.ray.far=w.range;const hit=this.ray.intersectObjects([...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)],true)[0];
    const muzzle=this.firingMuzzle,point=hit?.point??origin.clone().addScaledVector(direction,w.range);this.rockets.fire(muzzle,point.sub(muzzle).normalize());
  }else if(this.weapon==='bow'){const arrow=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.85,5),new THREE.MeshStandardMaterial({color:'#b6a472'}));arrow.position.copy(origin).addScaledVector(direction,.8);arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);this.scene.add(arrow);this.arrows.push({mesh:arrow,velocity:direction.multiplyScalar(58),life:4});}
  else {if((this.weapon==='ak'||this.weapon==='thompson')&&!this.aimActive){direction.x+=(Math.random()-.5)*.015;direction.y+=(Math.random()-.5)*.015;direction.normalize();}
   if(isFirearm(this.weapon)){
    this.ray.set(origin,direction);this.ray.far=w.range;const hit=this.ray.intersectObjects([...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)],true)[0];
    const aimPoint=hit?.point??origin.clone().addScaledVector(direction,w.range),muzzle=this.firingMuzzle;
    this.castShot(muzzle,aimPoint.clone().sub(muzzle).normalize(),w.range,w.damage);
   }else {this.ray.set(origin,direction);this.ray.far=100;const hit=this.ray.intersectObjects([...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)],true)[0];const aimPoint=hit?.point??origin.clone().addScaledVector(direction,100);this.castShot(this.firstPersonEye,aimPoint.sub(this.firstPersonEye).normalize(),w.range,w.damage);}}
  if(w.capacity)this.pitch=THREE.MathUtils.clamp(this.pitch+(this.weapon==='deagle'?.018:this.weapon==='ak'?.007:.003),-1.48,1.48);
 }
 castShot(origin:THREE.Vector3,direction:THREE.Vector3,range:number,damage:number){this.ray.set(origin,direction);this.ray.far=range;const targets=[...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)];const hit=this.ray.intersectObjects(targets,true)[0];const end=hit?.point??origin.clone().addScaledVector(direction,Math.min(range,80));if(range>10)this.tracer(origin.clone().add(new THREE.Vector3(0,-.12,0)),end,'#f3d39a',.045);
  const coverHit=this.covers.find(c=>c.mesh===hit?.object);
  if(!hit){return false;}
  if(coverHit){
   coverHit.hp-=damage;this.feedback.emit(hit);this.sound.impact('stone');
   if(coverHit.hp<=0){
    this.scene.remove(coverHit.mesh);
    this.physics.removeCollider(coverHit.collider,true);
    this.campus.solids.splice(this.campus.solids.indexOf(coverHit.mesh),1);this.campus.solidIndex.removeDynamic(coverHit.mesh);
    this.covers.splice(this.covers.indexOf(coverHit),1);
    this.toast('掩体被打塌了。');
   }
   return true;
  }
  this.feedback.emit(hit);this.sound.impact(surfaceOf(hit.object,hit.face?.materialIndex));const index=hit.object.userData.drone;if(index!==undefined){const d=this.drones[index];if(d.ally)return true;d.health-=damage*((this.bossAI&&this.bossAI.mode==='stagger'&&this.bossState&&this.bossState.index===index)?2.5:1);d.hit=.25;this.hitTime=.13;this.sound.tone(500,.035,.08);if(d.health<=0){this.kills++;d.health=0;d.dead=.001;this.toast(`敌方单位已击败 · ${this.kills}`);this.sound.noise(.4,.4,800);for(let i=0;i<7;i++)this.debris(hit.point);if(this.mode==='campaign'){this.coins+=35;setCoins(this.coins);}if(this.kills%2===0){this.reserve.ak+=15;this.reserve.deagle+=7;this.toast('战地补给：步枪弹药 +15，手枪弹药 +7');}}}
  const body=hit.object.userData.body as RAPIER.RigidBody|undefined;if(body)body.applyImpulseAtPoint({x:direction.x*45,y:Math.max(8,direction.y*45),z:direction.z*45},{x:hit.point.x,y:hit.point.y,z:hit.point.z},true);return true;
 }
 tracer(a:THREE.Vector3,b:THREE.Vector3,color:string,life=.08){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineBasicMaterial({color,transparent:true,opacity:.8}));this.scene.add(line);this.effects.push({mesh:line,life});}
 impact(p:THREE.Vector3){const m=new THREE.Mesh(new THREE.SphereGeometry(.08,5,5),new THREE.MeshBasicMaterial({color:'#ecd49c'}));m.position.copy(p);this.scene.add(m);this.effects.push({mesh:m,life:.12});}
 debris(p:THREE.Vector3){const m=new THREE.Mesh(new THREE.BoxGeometry(.12,.1,.15),new THREE.MeshStandardMaterial({color:'#6b8074',metalness:.6}));m.position.copy(p);this.scene.add(m);this.effects.push({mesh:m,life:1.7,velocity:new THREE.Vector3((Math.random()-.5)*9,3+Math.random()*4,(Math.random()-.5)*9)});}
 closestLoot(){if(this.mode==='explore')return undefined;const p=this.player.translation();let best:Loot|undefined,dist=3.5;for(const l of this.loot){if(l.collected)continue;const d=Math.hypot(l.mesh.position.x-p.x,l.mesh.position.z-p.z);if(d<dist){best=l;dist=d;}}return best;}
 enterVehicle(){if(!this.vehicle.visible)return;this.driving=true;this.vehicleSpeed=0;this.vehicleYaw=this.yaw;this.aim=false;this.firing=false;this.equipment.root.visible=false;this.vehicleHood.visible=true;this.sound.tone(220,.16,.2,140);this.toast('上车：W/S 油门，A/D 转向，空格刹车，F 下车。');}
 exitVehicle(){this.driving=false;this.vehicleSpeed=0;this.vehicleHood.visible=false;this.equipment.root.visible=this.mode==='campaign';const vp=this.vehicle.position;const side=new THREE.Vector3(Math.cos(this.vehicleYaw),0,-Math.sin(this.vehicleYaw)).multiplyScalar(2.6);const spot={x:vp.x+side.x,y:1.2,z:vp.z+side.z};this.player.setTranslation(spot,true);this.player.setNextKinematicTranslation(spot);this.previousPosition.set(spot.x,spot.y,spot.z);this.toast('下车。');}
 interact(){
  if(this.mode==='explore')return;
  if(this.dialogue.busy){this.dialogue.advance();return;}
  if(this.pendingQte){const run=this.pendingQte;this.pendingQte=undefined;run();return;}
  if(this.driving){this.exitVehicle();return;}
  const p=this.player.translation();
  if(this.vehicle.visible&&Math.hypot(p.x-this.vehicle.position.x,p.z-this.vehicle.position.z)<6.2){this.enterVehicle();return;}
  if(this.minigunMounted){this.dismountMinigun();return;}
  if(Math.hypot(p.x-Game.MINIGUN.x,p.z-Game.MINIGUN.z)<3.6&&this.campaign.chapter===13){this.mountMinigun();return;}
  // 勤勉楼的老板：F 打开铺子，关店才算采购完
  if(this.campaign.stepDef?.id==='buy'){this.shopWaiting=true;this.openShop();return;}
  if(this.campaign.interact())return;
  const l=this.closestLoot();
  if(!l)return;
  l.collected=true;l.mesh.visible=false;this.collected.add(l.id);
  this.reserve.deagle+=14;this.reserve.ak+=30;this.reserve.awp+=5;this.reserve.thompson+=30;this.grantItem('medkit');
  this.sound.tone(660,.16,.15,880);this.toast('搜到一点弹药和一个急救包');
 }
 /** 没有快捷键了：找背包里第一份回血品用掉（左键点格子走的是同一个入口）。 */
 heal(){
  if(this.mode==='explore')return;
  if(this.health>=100){this.toast('生命值已满。');return;}
  const slot=this.bag.items.findIndex(id=>!!id&&(ITEMS[id].kind==='food'||ITEMS[id].kind==='heal'));
  if(slot<0){this.toast('没有吃的了，去食苑或勤勉楼找补给。');return;}
  this.useItem(slot);
 }
 advance(){
  if(this.mode!=='campaign')return;
  if(this.stage>=OBJECTIVES.length-1){this.end(true);return;}
  this.stage++;this.extractHold=0;this.holdTime=0;this.waveCount=0;this.waveTimer=0;this.health=Math.min(100,this.health+35);this.reserve.ak+=90;this.reserve.awp+=10;this.grantItem('medkit');
  for(const d of this.drones){d.dead=0;d.fire=0;d.aimBlend=0;d.speed=0;d.rig.root.rotation.x=0;if(d.ally){d.health=100;d.mesh.visible=true;}else{d.mesh.visible=d.stage===this.stage&&d.health>0;d.mesh.position.copy(d.home);}}
  const q=OBJECTIVES[this.stage];
  if(q.kind==='extract')this.spawnHeli();
  this.toast(`行动更新：${q.name} · 战地补给已补充`);this.sound.tone(460,.3,.15,740);this.save(false);
 }
 spawnHeli(){
  if(this.heli)return;
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.9,3.4,6,10),new THREE.MeshStandardMaterial({color:'#3c4a44',roughness:.6,metalness:.35}));
  body.rotation.z=Math.PI/2;body.castShadow=true;g.add(body);
  const tail=new THREE.Mesh(new THREE.BoxGeometry(4.6,.28,.34),new THREE.MeshStandardMaterial({color:'#33403b'}));tail.position.set(3.4,.35,0);g.add(tail);
  const fin=new THREE.Mesh(new THREE.BoxGeometry(.7,1.0,.12),new THREE.MeshStandardMaterial({color:'#33403b'}));fin.position.set(5.5,.8,0);g.add(fin);
  const rotor=new THREE.Mesh(new THREE.BoxGeometry(11,.06,.42),new THREE.MeshStandardMaterial({color:'#20282a'}));rotor.position.y=1.05;g.add(rotor);
  rotor.name='heli-rotor';
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.5,.9,1.4),new THREE.MeshStandardMaterial({color:'#2c3833',roughness:.2,metalness:.5,transparent:true,opacity:.8}));cabin.position.set(-1.1,.1,0);g.add(cabin);
  for(const z of [-.7,.7]){const skid=new THREE.Mesh(new THREE.BoxGeometry(3.2,.12,.14),new THREE.MeshStandardMaterial({color:'#20282a'}));skid.position.set(0,-1.0,z);g.add(skid);}
  const q=OBJECTIVES[OBJECTIVES.length-1];
  g.position.set(q.x,26,q.z+6);this.scene.add(g);this.heli=g;this.heliStage=0;
  this.toast('直升机进场：到跑道中央登机撤离。');
 }
 updateCampaign(dt:number){
  this.elapsed+=dt;this.updateDrones(dt);this.updatePatrols(dt);this.updateMinigun(dt);this.updateDefendWaves(dt);
  if(this.keys.has('KeyF'))this.campaign.hold(dt);
  this.campaign.update(dt);
  for(const ring of this.ripples)ring.t+=dt;
  if(this.ripples.some(r=>r.t>1.2))this.ripples=this.ripples.filter(r=>r.t<=1.2);
  const step=this.campaign.stepDef;
  if(step.npc)this.npcAt(step.npc,step.x,step.z);
  this.updateBossBar();
  this.updateNpcs(dt);
  this.objectiveTimer-=dt;
  if(this.objectiveTimer<=0){
   this.objectiveTimer=.25;
   setObjective(step.title,step.hint,this.campaign.progress());
  }
  for(const pick of this.pickups){
   pick.mesh.rotation.y+=dt*.7;
   pick.mesh.position.y=(pick.mesh.userData.baseY??0)+Math.sin(this.simTime*1.8+pick.mesh.position.x*.4)*.05;
  }
  if(this.health<=0)this.down();
 }
 objectiveTimer=0;
 spawnWave(){
  const alive=this.drones.filter(d=>!d.ally&&d.stage===this.stage&&d.mesh.visible);
  const pool=this.drones.filter(d=>!d.ally&&d.stage===this.stage&&!d.mesh.visible);
  const q=OBJECTIVES[this.stage];
  for(let i=0;i<Math.min(4,pool.length);i++){
   const d=pool[i];const a=(i/4)*Math.PI*2+Math.random();
   d.mesh.position.copy(this.freeSpot(q.x+Math.cos(a)*26,q.z+Math.sin(a)*26));
   d.health=100;d.dead=0;d.fire=0;d.rig.root.rotation.x=0;d.mesh.visible=true;d.home.copy(d.mesh.position);d.cooldown=1;
  }
  if(alive.length||pool.length)this.toast(`第 ${this.waveCount} 波敌人从外圈压上来。`);
 }
 private probeShape?:RAPIER.Capsule;
 private solidFilter=(c:RAPIER.Collider)=>c.handle!==this.collider.handle&&c.handle!==this.vehicleCollider.handle;
 /** 横向探墙：三档高度各打一条射线，返回最近的墙面距离（地面不参与，射线水平） */
 wallAhead(p:THREE.Vector3,dir:THREE.Vector3,max=3.2){
  let best=max;
  for(const h of [.45,1.05,1.62]){
   const ray=new RAPIER.Ray({x:p.x,y:p.y+h,z:p.z},{x:dir.x,y:0,z:dir.z});
   const hit=this.physics.castRay(ray,max,true,undefined,undefined,undefined,undefined,this.solidFilter);
   if(hit&&hit.timeOfImpact<best)best=hit.timeOfImpact;
  }
  return best;
 }
 /** 用一枚略高于地面的胶囊做重叠测试：碰到任何实体就说明嵌进建筑/道具里了 */
 buried(p:THREE.Vector3){
  const shape=this.probeShape??(this.probeShape=new RAPIER.Capsule(.45,.18));
  let hit=false;
  this.physics.intersectionsWithShape({x:p.x,y:p.y+1.0,z:p.z},{x:0,y:0,z:0,w:1},shape,()=>{hit=true;return false;},undefined,undefined,undefined,undefined,this.solidFilter);
  return hit;
 }
 /** 从非法位置向外找一块站得下人的空地 */
 freeSpot(x:number,z:number,y=0){
  const p=new THREE.Vector3(x,y,z);
  if(!this.buried(p))return p;
  for(let r=.8;r<=44;r+=.8)for(let k=0;k<16;k++){
   const a=k/16*Math.PI*2;p.set(x+Math.cos(a)*r,y,z+Math.sin(a)*r);
   if(!this.buried(p))return p.clone();
  }
  return new THREE.Vector3(x,y,z);
 }
 /** 贴墙推进：直行撞墙就左右试 40°/80°/120°，永远不穿进实体 */
 advanceDrone(d:Drone,dir:THREE.Vector3,dt:number){
  const speed=d.ally?3.6:2.2,step=speed*dt,pos=d.mesh.position;
  if(this.buried(pos)){
   d.stuck+=dt;
   let best:THREE.Vector3|null=null,room=-1;
   for(let k=0;k<16;k++){const a=k/16*Math.PI*2;const cand=new THREE.Vector3(Math.cos(a),0,Math.sin(a));const r=this.wallAhead(pos,cand,3.2);if(r>room){room=r;best=cand;}}
   if(best&&room>.55){const go=Math.min(step,room-.5);pos.x+=best.x*go;pos.z+=best.z*go;}
   if(d.stuck>1.2){pos.copy(this.freeSpot(pos.x,pos.z));d.stuck=0;}
   return;
  }
  d.stuck=0;
  let bestDir:THREE.Vector3|null=null,bestRoom=-1;
  const bias=((d.phase*3.7)%2)<1?1:-1;
  for(const turn of [0,.7*bias,-.7*bias,1.4*bias,-1.4*bias,2.1*bias,-2.1*bias]){
   const cand=turn===0?dir.clone():dir.clone().applyAxisAngle(new THREE.Vector3(0,1,0),turn);
   const room=this.wallAhead(pos,cand)-.5;
   if(room>=step){bestDir=cand;bestRoom=room;break;}
   if(room>bestRoom){bestDir=cand;bestRoom=room;}
  }
  if(!bestDir||bestRoom<=.02)return;
  const go=Math.min(step,bestRoom);
  pos.x+=bestDir.x*go;pos.z+=bestDir.z*go;
 }
 /**
  * 石虎 / 恶龙的招式。设计稿 §4 Ch.5：
  * 逼近 1.4 s → 咆哮蓄力 0.6 s → 抛物线扑击（落点 4 m 内 40 伤害 + 击退）→ 落空硬直 2.5 s 挨双倍。
  * 半血后取消凝滞、蓄力缩到 0.55 s；四分之一血以后跳不动了，只能原地砸地。
  */
 /**
  * 飞天恶龙：不贴地，靠高度差压迫玩家。
  * hover 盘旋 2 s（悬在 14 m 高、绕玩家转）→ dive 俯冲 0.9 s（路过玩家 3 m 内 55 伤害）
  * → sweep 尾扫（落地 1.2 s，8 m 内 30 伤害）→ 回到 hover。
  * 血量低于 25 % 时盘旋高度掉到 6 m、俯冲间隔减半——翅膀受伤，飞不稳了。
  */
 updateFlyingBoss(d:Drone,dt:number,phase:number,flat:THREE.Vector3,ai:{mode:'idle'|'telegraph'|'leap'|'stagger'|'slam';t:number;from:THREE.Vector3;to:THREE.Vector3;phase:number}){
  const p=this.player.translation();
  const hoverY=phase===3?6.5:14;
  d.hit=Math.max(0,d.hit-dt);
  ai.t-=dt;
  switch(ai.mode){
   case 'idle':{
    // 盘旋：绕着玩家画圈，同时慢慢抬高
    const a=this.simTime*.9;
    const target=new THREE.Vector3(flat.x+Math.cos(a)*13,hoverY,flat.z+Math.sin(a)*13);
    d.mesh.position.lerp(target,Math.min(1,dt*1.6));
    d.speed=3;d.mesh.lookAt(flat.x,hoverY,flat.z);
    if(ai.t<=0){ai.from.copy(d.mesh.position);ai.to.copy(flat);ai.mode='telegraph';ai.t=phase===3?.35:.5;this.sound.tone(120,.4,.25,70,'sawtooth');}
    break;
   }
   case 'telegraph':{
    d.speed=0;
    d.mesh.position.y+=Math.sin(this.simTime*22)*.06;
    if(ai.t<=0){ai.mode='leap';ai.t=phase===3?.55:.9;this.sound.noise(.4,.5,900,'highpass');}
    break;
   }
   case 'leap':{
    const span=phase===3?.55:.9;
    const u=1-Math.max(0,ai.t)/span;
    const pos=ai.from.clone().lerp(ai.to,u);
    pos.y=THREE.MathUtils.lerp(ai.from.y,2.4,u);
    d.mesh.position.copy(pos);
    d.mesh.lookAt(ai.to.x,2.4,ai.to.z);
    d.speed=9;
    const near=Math.hypot(p.x-pos.x,p.z-pos.z);
    if(near<3&&!d.mesh.userData.diveHit){d.mesh.userData.diveHit=true;this.damage(32);}
    if(ai.t<=0){
     this.debris(ai.to.clone().setY(.6));this.sound.noise(.5,.5,320,'lowpass');
     ai.mode='slam';ai.t=1.2;
    }
    break;
   }
   case 'slam':{
    // 落地尾扫
    d.speed=0;
    if(!d.mesh.userData.swept&&Math.hypot(p.x-d.mesh.position.x,p.z-d.mesh.position.z)<8){d.mesh.userData.swept=true;this.damage(18);this.toast('龙尾扫过来了。');}
    if(ai.t<=0){
     ai.mode='idle';ai.t=phase===3?1.6:2.6;
     d.mesh.userData.diveHit=false;d.mesh.userData.swept=false;
     ai.from.copy(d.mesh.position);
     this.debris(d.mesh.position.clone().setY(.5));
    }
    break;
   }
   case 'stagger':{
    ai.mode='idle';
    break;
   }
  }
  animateActor(d.rig,dt,{speed:d.speed,aim:false,crouch:false,firing:0,hit:d.hit,dead:0,t:this.simTime*.5,obstruction:0});
 }
 updateBossAI(d:Drone,dt:number){
  const ai=this.bossAI!;
  if(this.bossTrace[this.bossTrace.length-1]!==ai.mode){this.bossTrace.push(ai.mode);if(this.bossTrace.length>60)this.bossTrace.shift();}
  const max=this.bossState?.max??1;
  const fraction=Math.max(0,d.health)/max;
  const phase=fraction>.5?1:fraction>.25?2:3;
  if(phase!==ai.phase){
   ai.phase=phase;
   // 阶段三：扫描件的后腿撑不住（HindLeg 网格要在 Blender 里分离，这里先用整体倾斜 + 碎石演出顶上）
   if(phase===3&&!this.bossFlying){
    if(this.tigerParts?.legR)this.tigerParts.legR.visible=false;
    d.mesh.rotation.z=.09;d.mesh.rotation.x=.05;
    for(let i=0;i<14;i++)this.debris(d.mesh.position.clone().setY(.4));
    this.toast('石虎的后腿撑断了，它只能原地砸地。');
   }
  }
  const p=this.player.translation();
  const flat=new THREE.Vector3(p.x,0,p.z);
  d.hit=Math.max(0,d.hit-dt);
  ai.t-=dt;
  if(this.bossFlying){this.updateFlyingBoss(d,dt,phase,flat,ai);return;}
  switch(ai.mode){
   case 'idle':{
    const delta=flat.clone().sub(d.mesh.position).setY(0);
    if(delta.length()>3.2)this.advanceDrone(d,delta.normalize(),dt*(phase===1?.55:.8));
    d.speed=THREE.MathUtils.damp(d.speed,phase===1?1.8:2.6,5,dt);
    d.mesh.lookAt(flat.x,0,flat.z);d.mesh.rotateY(Math.PI);
    if(ai.t<=0){
     ai.from.copy(d.mesh.position);
     ai.to.copy(flat);
     ai.mode=phase===3?'slam':'telegraph';
     ai.t=phase===3?.7:(phase===2?.55:.8);
     this.sound.tone(phase===3?62:70,.5,.32,phase===3?38:44,'sawtooth');
    }
    break;
   }
   case 'telegraph':{
    d.speed=THREE.MathUtils.damp(d.speed,0,8,dt);
    // 蓄力时整体抖一下，给玩家一个"它要跳了"的读秒
    const shake=Math.sin(this.simTime*34)*.05;
    d.mesh.position.y=Math.max(0,d.mesh.position.y+shake);
    if(ai.t<=0){ai.mode='leap';ai.t=1.1;this.sound.noise(.3,.4,320,'lowpass');}
    break;
   }
   case 'leap':{
    const u=1-Math.max(0,ai.t)/1.1;
    const pos=ai.from.clone().lerp(ai.to,u);
    pos.y=Math.sin(Math.PI*u)*6.2;
    d.mesh.position.copy(pos);
    d.mesh.lookAt(ai.to.x,0,ai.to.z);d.mesh.rotateY(Math.PI);
    d.speed=4;
    if(ai.t<=0){
     d.mesh.position.copy(ai.to);
     const landing=Math.hypot(p.x-ai.to.x,p.z-ai.to.z);
     for(let i=0;i<10;i++)this.debris(ai.to.clone().setY(1));
     this.sound.noise(.5,.55,260,'lowpass');this.sound.tone(48,.4,.4,30);
     if(landing<4.2){
      this.damage(40);
      const push=new THREE.Vector3(p.x-ai.to.x,0,p.z-ai.to.z).normalize().multiplyScalar(6);
      this.player.setTranslation({x:p.x+push.x,y:p.y,z:p.z+push.z},true);
      this.toast('被石虎撞了个正着。');
     }else{
      this.toast('它扑空了 —— 现在打背。');
     }
     ai.mode='stagger';ai.t=2.5;
    }
    break;
   }
   case 'stagger':{
    d.speed=THREE.MathUtils.damp(d.speed,0,10,dt);
    if(ai.t<=0){ai.mode='idle';ai.t=phase===1?1.4:.8;}
    break;
   }
   case 'slam':{
    d.speed=0;
    // 碎裂阶段：后腿撑不住了，整体往下塌一点，每一步都掉渣
    if(d.mesh.scale.y>2.05)d.mesh.scale.y=Math.max(2.05,d.mesh.scale.y-dt*1.2);
    if(Math.random()<dt*2.4)this.debris(d.mesh.position.clone().setY(.5));
    if(ai.t<=0){
     const dist=Math.hypot(p.x-ai.from.x,p.z-ai.from.z);
     for(let i=0;i<14;i++)this.debris(ai.from.clone().setY(.4));
     this.sound.noise(.6,.6,200,'lowpass');this.sound.tone(42,.5,.45,26);
     if(dist<8)this.damage(18);
     ai.mode='idle';ai.t=4.5;
    }
    break;
   }
  }
  animateActor(d.rig,dt,{speed:d.speed,aim:false,crouch:false,firing:0,hit:d.hit,dead:0,t:this.simTime*.4,obstruction:0});
 }
 private integratedGraphics=false;
 private queryEnd=new THREE.Vector3();
 private sceneClearance(origin:THREE.Vector3,direction:THREE.Vector3,distance:number,radius:number){
  this.queryEnd.copy(direction).normalize().multiplyScalar(distance).add(origin);
  const nearby=this.campus.solidIndex.query(origin,this.queryEnd,2*radius);
  return clearance(origin,direction,distance,nearby,radius);
 }
 updateDrones(dt:number){
  // 敌人脚步：16 m 内按距离衰减，近战比持枪的踩得更重
  for(const e of this.drones){
   if(e.ally||e.health<=0||!e.mesh.visible)continue;
   const dist=Math.hypot(e.mesh.position.x-this.camera.position.x,e.mesh.position.z-this.camera.position.z);
   if(dist>16)continue;
   e.stepAt=(e.stepAt??Math.random()*.6)-dt;
   if(e.stepAt<=0){this.sound.enemyStep(dist,e.melee?1.15:.8);e.stepAt=e.melee?.55:.78;}
  }
  if((this as unknown as {frozen?:boolean}).frozen)return;
  if(this.mode==='explore')return;for(const d of this.drones){if(d.dead<=0)continue;if(d.distant)d.distant.visible=false;d.rig.root.visible=true;d.dead+=dt;animateActor(d.rig,dt,{speed:0,aim:false,crouch:false,firing:0,hit:0,dead:Math.min(1,d.dead/1.1),t:this.simTime+d.phase});if(d.dead>2.6){d.mesh.visible=false;d.dead=0;}}
  const focalPixels=this.renderer.domElement.height/(2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov)*.5));
  const live=this.drones.filter(d=>d.mesh.visible&&d.health>0),goal=OBJECTIVES[this.stage];
  for(const d of live){d.hit=Math.max(0,d.hit-dt);d.cooldown-=dt;
   if(this.bossAI&&this.bossState&&d===this.drones[this.bossState.index]){if(d.distant)d.distant.visible=false;d.rig.root.visible=true;this.updateBossAI(d,dt);continue;}const origin=d.mesh.position.clone().add(new THREE.Vector3(0,1.4,0));let target:Drone|undefined;let targetPosition=this.camera.position;let distance=d.ally?Infinity:origin.distanceTo(targetPosition);
   for(const other of live){if(other.ally===d.ally)continue;const dist=d.mesh.position.distanceTo(other.mesh.position);if(dist<distance){distance=dist;target=other;targetPosition=other.mesh.position.clone().add(new THREE.Vector3(0,1.3,0));}}
   const reach=Game.engagement(d.kind);let sees=false;if(distance<reach.max+8){this.ray.set(origin,targetPosition.clone().sub(origin).normalize());this.ray.far=distance;sees=this.ray.intersectObjects(this.campus.solidIndex.query(origin,this.ray.ray.at(distance,this.queryEnd),.01),false).length===0;}
   let destination:THREE.Vector3;if(sees)destination=targetPosition.clone();else if(d.ally)destination=new THREE.Vector3(this.camera.position.x+(d.phase%4-2)*2,0,this.camera.position.z-7);else destination=d.home.clone().add(new THREE.Vector3(Math.sin(this.simTime*.35+d.phase)*5,0,Math.cos(this.simTime*.3+d.phase)*3));
   // 近战兵：不问视线，直接贴着玩家走
   if(d.melee&&!d.ally)destination=new THREE.Vector3(this.camera.position.x,0,this.camera.position.z);
   let moving=false;
   if(d.ally){
    moving=destination.clone().sub(d.mesh.position).setY(0).length()>3;
   }else if(d.melee){
    moving=destination.clone().sub(d.mesh.position).setY(0).length()>1.8;
   }else if(sees){
    const gap=Math.hypot(targetPosition.x-d.mesh.position.x,targetPosition.z-d.mesh.position.z);
    if(gap>reach.max*.86){
     // 跑远了：追，但追到射程内就停
     destination=targetPosition.clone();
     moving=gap>reach.max*.8;
    }else if(gap<reach.min){
     // 贴太近：后退拉开，边退边打
     const away=new THREE.Vector3(d.mesh.position.x-targetPosition.x,0,d.mesh.position.z-targetPosition.z);
     if(away.lengthSq()<1e-4)away.set(1,0,0);
     destination=d.mesh.position.clone().addScaledVector(away.normalize(),3.4);
     moving=true;
    }else{
     // 距离合适：绕着玩家侧移找角度，几个人不会挤成一条线
     const side=((d.phase*7.3)%2)<1?1:-1;
     const around=new THREE.Vector3(-(targetPosition.z-d.mesh.position.z),0,targetPosition.x-d.mesh.position.x);
     if(around.lengthSq()<1e-4)around.set(1,0,0);
     destination=d.mesh.position.clone().addScaledVector(around.normalize().multiplyScalar(side),2.4);
     moving=true;
    }
   }else{
    moving=destination.clone().sub(d.mesh.position).setY(0).length()>3;
   }
   const delta=destination.clone().sub(d.mesh.position).setY(0);
   if(moving)this.advanceDrone(d,delta.clone().normalize(),dt);
   d.mesh.lookAt(destination.x,0,destination.z);d.mesh.rotateY(Math.PI);d.speed=THREE.MathUtils.damp(d.speed,moving?(d.ally?3.6:d.melee?2.6:2.2):0,6,dt);d.aimBlend=THREE.MathUtils.damp(d.aimBlend,sees&&distance<reach.max*1.05?1:0,5,dt);d.fire=Math.max(0,d.fire-dt*5);
    if(this.simTime>=(d.mesh.userData.nextGunProbe??0)){d.mesh.userData.nextGunProbe=this.simTime+.12+(d.phase%1)*.04;d.mesh.userData.gunRoom=this.sceneClearance(d.mesh.position.clone().add(new THREE.Vector3(0,!moving&&sees?1.08:1.45,0)),new THREE.Vector3(0,0,-1).applyQuaternion(d.mesh.quaternion),1.2,.06);}
    const gunRoom=d.mesh.userData.gunRoom??1.2;
   const cameraDistance=d.mesh.position.distanceTo(this.camera.position);
   const pixels=focalPixels*d.rig.height/Math.max(1,cameraDistance);
   const distant=this.integratedGraphics&&pixels<(d.distant?.visible?36:30);
   const entering=distant&&!d.distant?.visible;
   if(distant&&!d.distant){d.distant=new DistantActor(d.ally);d.mesh.add(d.distant);}
   if(d.distant)d.distant.visible=distant;
   d.rig.root.visible=!distant;
   d.poseTime=(d.poseTime??0)+dt;
   if(!distant||entering||d.poseTime>=.075+(d.phase%1)*.025){
    const poseDelta=d.poseTime;d.poseTime=0;
    animateActor(d.rig,poseDelta,{speed:d.speed,aim:d.aimBlend>.5,crouch:!moving&&sees,firing:d.fire,hit:d.hit,dead:d.dead,t:this.simTime+d.phase,obstruction:1-THREE.MathUtils.smoothstep(gunRoom,.4,1.2)});
    if(distant)d.distant!.sync(d.rig);
   }
    if(d.melee&&!d.ally&&distance<2.8&&d.cooldown<=0){d.fire=.3;d.cooldown=1.15;this.damage(d.power??12);this.sound.noise(.22,.12,320);}
    if(!d.melee&&sees&&gunRoom>.75&&distance<reach.max&&distance>reach.min*.6&&d.cooldown<=0){d.fire=.22;d.cooldown=(d.ally?.6:1.7)+Math.random()*.9;this.tracer(d.rig.muzzle.getWorldPosition(new THREE.Vector3()),targetPosition.clone(),'#e4b37a',.09);if(target){target.health-=d.ally?9:6;if(target.health<=0){target.health=0;target.dead=.001;for(let j=0;j<3;j++)this.debris(target.mesh.position.clone().add(new THREE.Vector3(0,1.2,0)));}}else if(!d.ally&&Math.random()>.55){this.damage(6,true);}if(distance<25)this.sound.tone(110,.045,.025,55);
    // 敌人的枪声按距离传过来，同时在小地图上留一圈声纹
    if(!d.ally){this.sound.farShot(distance);const now=this.elapsed;if(!d.pingAt||now-d.pingAt>8){d.pingAt=now;this.ripples.push({x:d.mesh.position.x,z:d.mesh.position.z,t:0,d:distance});if(this.ripples.length>6)this.ripples.shift();}}}
  }
 }
 damage(amount:number,armorFirst=true){
  if(this.mode!=='campaign')return;
  // 趴在炮位上时炮盾挡掉四成——不然守点五分钟根本站不住
  if(this.minigunMounted)amount*=.6;
  let rest=amount;
  if(armorFirst&&this.armor>0){const soak=Math.min(this.armor,rest*(this.armor>=60?.7:.45));this.armor=Math.max(0,this.armor-soak);rest-=soak;}
  if(rest<=0){this.sound.tone(160,.06,.03,120);return;}
  this.health=Math.max(0,this.health-rest);
  // 受击反馈：血量越低，红屏越重、镜头抖得越狠。抖动量给「伤害 / 剩余血量」两个系数。
  const low=1-Math.max(0,this.health)/100;
  this.shake=Math.min(1,this.shake+.16+rest*.014+low*.16);
  this.damageOpacity=Math.max(this.damageOpacity,Math.min(.92,.28+rest*.012+low*.34));
  this.sound.hurt(rest,this.health);
 }
 /** 0..1：生命低于 65% 开始有镜头压迫，35% 以下最重。 */
 lowHealthPressure(){return THREE.MathUtils.clamp((.65-Math.max(0,this.health)/100)/.65,0,1);}
 down(){
  if(this.finished)return;
  this.toast('你倒下了 · 本章重来');
  this.sound.tone(70,.9,.22,40);
  this.campaign.restartChapter();
  this.health=100;this.armor=Math.max(this.armor,40);
  const step=this.campaign.stepDef,spot=this.freeSpot(step.x,step.z+6);
  this.player.setTranslation({x:spot.x,y:1,z:spot.z},true);this.player.setNextKinematicTranslation({x:spot.x,y:1,z:spot.z});
  this.previousPosition.set(spot.x,1,spot.z);
  this.damageOpacity=.9;this.shake=1;
 }
 drive(dt:number){
  const throttle=Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS'));
  const steer=Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA'));
  const brake=this.keys.has('Space');
  const target=throttle>0?17:throttle<0?-7:0;
  this.vehicleSpeed=THREE.MathUtils.damp(this.vehicleSpeed,brake?0:target,brake?7:1.7,dt);
  if(Math.abs(this.vehicleSpeed)>.4)this.vehicleYaw-=steer*dt*1.45*THREE.MathUtils.clamp(Math.abs(this.vehicleSpeed)/5,.18,1)*Math.sign(this.vehicleSpeed);
  const fx=-Math.sin(this.vehicleYaw),fz=-Math.cos(this.vehicleYaw);
  const delta={x:fx*this.vehicleSpeed*dt,y:0,z:fz*this.vehicleSpeed*dt};
  this.controller.computeColliderMovement(this.vehicleCollider,delta,undefined,undefined,c=>c.handle!==this.collider.handle);
  const move=this.controller.computedMovement();
  const blocked=Math.hypot(move.x,move.z)<Math.hypot(delta.x,delta.z)*.35;
  if(blocked)this.vehicleSpeed*=.45;
  const vp=this.vehicleBody.translation();
  const next={x:vp.x+move.x,y:1,z:vp.z+move.z};
  this.vehicleBody.setNextKinematicTranslation(next);
  this.vehicle.position.set(next.x,0,next.z);this.vehicle.rotation.y=this.vehicleYaw;
  this.yaw=this.vehicleYaw;
  this.player.setNextKinematicTranslation({x:next.x,y:next.y,z:next.z});
  this.player.setTranslation({x:next.x,y:next.y,z:next.z},true);
  this.previousPosition.set(next.x,next.y,next.z);
  this.physics.step();this.campus.update();
  this.footTime=0;
 }
 movement(dt:number){
  if(this.driving){this.drive(dt);return;}
  const forward=Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS'));const strafe=Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA'));const moving=forward!==0||strafe!==0;const crouch=this.crouch&&!this.prone;
  if(!this.grounded&&this.prone)this.prone=false;
  if(this.flying){this.speed.set(0,0,0);this.flyStep(dt);return;}
 this.motion=movementProfile({moving,forward,crouch,prone:this.prone,quiet:this.keys.has('AltLeft'),sprint:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'),aim:this.aim,lean:this.keys.has('KeyE')||this.keys.has('KeyQ'),grounded:this.grounded,stamina:this.stamina});
  const sprint=this.motion.sprint;this.stamina=this.mode==='explore'?100:THREE.MathUtils.clamp(this.stamina+dt*(sprint?-14:20),0,100);let speed=this.motion.speed;
  const boarding=this.mode==='campaign'&&this.weapon==='board'&&this.weather==='snow'&&!crouch&&!this.prone;if(boarding){this.boardSpeed=THREE.MathUtils.damp(this.boardSpeed,forward>0?(sprint?16:11):0,forward>0?1.2:3,dt);speed=this.boardSpeed;}else this.boardSpeed=0;
  const direction=new THREE.Vector3(strafe,0,-forward);if(direction.lengthSq()>0)direction.normalize().applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);const blend=1-Math.exp(-dt*(boarding?4:14));this.speed.lerp(direction.multiplyScalar(speed),blend);
  this.vy=Math.max(this.vy-20*dt,-32);this.controller.computeColliderMovement(this.collider,{x:this.speed.x*dt,y:this.vy*dt,z:this.speed.z*dt},undefined,undefined,c=>c.handle!==this.collider.handle);const move=this.controller.computedMovement();const p=this.player.translation();this.player.setNextKinematicTranslation({x:p.x+move.x,y:p.y+move.y,z:p.z+move.z});const grounded=this.controller.computedGrounded();if(grounded&&!this.grounded&&this.vy < -2){this.landing.kick(-this.vy);this.surface=this.groundSurface();this.sound.foot(this.surface,Math.min(1.8,-this.vy/5));}this.grounded=grounded;if(grounded&&this.vy<0)this.vy=-1;
  this.previousPosition.copy(this.player.translation());this.physics.step();this.campus.update();const next=this.player.translation();if(next.y< -10){this.player.setTranslation({x:22,y:1,z:194},true);this.vy=0;}

  this.footTime-=dt;if(this.speed.length()> .3&&this.controller.computedGrounded()&&this.footTime<=0){this.footTime=this.motion.stepInterval;if(!boarding){this.surface=this.groundSurface();this.sound.foot(this.surface,this.motion.stepWeight);}}
 }
 groundSurface():SurfaceKind {if(this.weather==='snow')return 'snow';const p=this.player.translation();this.feedbackRay.set(new THREE.Vector3(p.x,p.y+.3,p.z),new THREE.Vector3(0,-1,0));this.feedbackRay.far=2;const hit=this.feedbackRay.intersectObjects(this.campus.groundSurfaces,false)[0];return hit?surfaceOf(hit.object,hit.face?.materialIndex):'grass';}
 update(dt:number){this.simTime+=dt;this.accumulator+=dt;while(this.accumulator>=1/60){this.movement(1/60);this.accumulator-=1/60;}
  const position=this.player.translation();this.camera.position.copy(this.previousPosition).lerp(new THREE.Vector3(position.x,position.y,position.z),this.accumulator*60);this.eyeHeight=THREE.MathUtils.damp(this.eyeHeight,this.prone?-.62:this.crouch?.14:.72,16,dt);this.camera.position.y+=this.eyeHeight+this.landing.update(dt);this.equipment.landing=this.landing.offset;this.feedback.update(dt);const frontView=this.frontView&&!this.thirdPerson&&!this.driving;this.camera.rotation.set(frontView?-.12-this.pitch*.4:this.pitch,frontView?this.yaw+Math.PI:this.yaw,0);
  const intent=this.driving?0:leanIntent(this.keys.has('KeyQ'),this.keys.has('KeyE'),this.grounded,this.motion.sprint);
  this.lean=THREE.MathUtils.damp(this.lean,intent,12,dt);
  if(Math.abs(this.lean)>.001){const side=new THREE.Vector3(Math.sign(this.lean),0,0).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);const room=this.sceneClearance(this.camera.position,side,Math.abs(this.lean)*.34,.12);this.lean=Math.sign(this.lean)*Math.min(Math.abs(this.lean),room/.34);this.camera.position.addScaledVector(side,Math.abs(this.lean)*.34);this.camera.position.y-=Math.abs(this.lean)*.045;this.camera.rotation.z=-this.lean*.14;}
  if(this.driving){const vp=this.vehicle.position;this.camera.position.set(vp.x-Math.sin(this.vehicleYaw)*.22,2.62,vp.z-Math.cos(this.vehicleYaw)*.22);this.camera.rotation.set(this.pitch-.045,this.vehicleYaw,0);}
  // 受击镜头：trauma² 衰减，位移 + 旋转一起抖；血量低时再叠一层呼吸式压迫。
  this.shake=Math.max(0,this.shake-dt*2.1);
  const pressure=this.lowHealthPressure();
  if(this.shake>.002){
   const t=this.simTime*52,amp=this.shake*this.shake;
   this.camera.position.x+=Math.sin(t*1.7)*amp*.10;
   this.camera.position.y+=Math.sin(t*2.4+.8)*amp*.085;
   this.camera.rotation.z+=Math.sin(t*1.3+.4)*amp*.055;
   this.camera.rotation.x+=Math.sin(t*1.9+1.1)*amp*.03;
  }
  if(pressure>.001&&!this.paused&&!this.driving){
   const breath=this.simTime*1.55;
   this.camera.rotation.z+=Math.sin(breath)*pressure*.014;
   this.camera.rotation.x+=Math.sin(breath*.5+.9)*pressure*.009;
   this.camera.position.y+=Math.sin(breath*.82)*pressure*.014;
  }
  if(this.mode==='campaign')this.updateCampaign(dt);setTugVisible(this.mode==='campaign'&&this.campaign.active&&(this.campaign.stepDef?.id==='tug'||this.campaign.stepDef?.id==='list'));if(this.activeQte){const q=this.activeQte;q.update(dt);if(q.id==='fire')q.onKey('KeyF',this.keys.has('KeyF'));}
  this.shotCooldown=Math.max(0,this.shotCooldown-dt);if(this.reloadTime>0){this.reloadTime-=dt;if(this.reloadTime<=0){const need=WEAPONS[this.weapon].capacity-this.ammo[this.weapon],amount=Math.min(need,this.reserve[this.weapon]);this.ammo[this.weapon]+=amount;this.reserve[this.weapon]-=amount;this.sound.reload(this.weapon==='ak'||this.weapon==='thompson'?'rifle':this.weapon==='awp'?'rifle':this.weapon==='m72'?'shotgun':'pistol');}}
  if(this.firing&&(this.weapon==='ak'||this.weapon==='thompson'))this.shoot();
  this.rockets.update(dt,[...this.campus.solids,...this.campus.groundSurfaces,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)]);
  for(let i=this.arrows.length-1;i>=0;i--){const a=this.arrows[i],old=a.mesh.position.clone();a.velocity.y-=9.81*dt;const step=a.velocity.clone().multiplyScalar(dt);this.ray.set(old,step.clone().normalize());this.ray.far=step.length();const hit=this.ray.intersectObjects([...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)],true)[0];if(hit){this.castShot(old,step.clone().normalize(),step.length()+.02,WEAPONS.bow.damage);a.life=0;}a.mesh.position.add(step);a.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),a.velocity.clone().normalize());a.life-=dt;if(a.life<=0||a.mesh.position.y<0){this.scene.remove(a.mesh);a.mesh.geometry.dispose();(a.mesh.material as THREE.Material).dispose();this.arrows.splice(i,1);}}
  for(let i=this.effects.length-1;i>=0;i--){const e=this.effects[i];e.life-=dt;if(e.velocity){e.velocity.y-=20*dt;e.mesh.position.addScaledVector(e.velocity,dt);e.mesh.rotation.x+=dt*5;}if(e.life<=0){this.scene.remove(e.mesh);const m=e.mesh as THREE.Mesh;m.geometry.dispose();(m.material as THREE.Material).dispose();this.effects.splice(i,1);}}
  if(this.mode==='campaign' || this.weapon==='letter') {
   const forward=this.camera.getWorldDirection(new THREE.Vector3()),nearest=this.sceneClearance(this.camera.position.clone().add(new THREE.Vector3(0,-.08,0).applyQuaternion(this.camera.quaternion)),forward,1.5,.10);
   const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion),rightRoom=this.sceneClearance(this.camera.position,right,.38,.10),leftRoom=this.sceneClearance(this.camera.position,right.clone().negate(),.25,.10);
   this.equipment.wallShift=THREE.MathUtils.damp(this.equipment.wallShift,Math.max(0,.30-rightRoom)-Math.max(0,.17-leftRoom),18,dt);
   const barrel=this.equipment.muzzleWorld.clone().sub(this.camera.position),barrelLength=barrel.length();
   const crossed=isFirearm(this.weapon)&&this.sceneClearance(this.camera.position,barrel,barrelLength,.035)<barrelLength-.03;
   this.equipment.obstruction=THREE.MathUtils.damp(this.equipment.obstruction,this.driving?0:Math.max(crossed?.8:0,1-THREE.MathUtils.smoothstep(nearest,.38,this.weapon==='deagle'?.85:1.45)),14,dt);
  } else {
   this.equipment.wallShift=0;
   this.equipment.obstruction=0;
  }
  const effectiveAim=this.aim&&!this.driving&&this.mode==='campaign'&&this.grounded&&this.equipment.obstruction<.2&&this.reloadTime<=0&&(isFirearm(this.weapon)||this.weapon==='bow');this.aimActive=effectiveAim;
  this.equipment.quiet=this.motion.gait==='quiet';this.equipment.airborne=!this.grounded;this.equipment.verticalSpeed=this.vy;
  const moving=this.speed.length()>.3;this.equipment.update(dt,this.simTime,moving,effectiveAim,this.reloadTime,this.weapon==='board'&&this.weather==='snow',this.motion.sprint,this.speed.length());this.camera.fov=THREE.MathUtils.damp(this.camera.fov,effectiveAim?(this.weapon==='awp'?magnifiedFov(this.baseFov,this.scopeZoom):Math.max(48,this.baseFov-18)):this.baseFov+(this.motion.sprint?5:0)-pressure*9,this.weapon==='awp'?14:10,dt);this.camera.updateProjectionMatrix();
  const scoped=this.active&&!this.paused&&!this.driving&&this.weapon==='awp'&&effectiveAim&&this.equipment.adsBlend>.96;
  $('scope-overlay').classList.toggle('hidden',!scoped);$('scope-power').textContent=`${this.scopeZoom}× · B 切换倍率`;
  $('hud').classList.toggle('scoped',scoped);
  $('crosshair').style.opacity=this.equipment.adsBlend>.8||scoped?'0':'1';
  this.updateAvatar(dt);
  this.autosaveTime+=dt;if(this.autosaveTime>30){this.autosaveTime=0;this.save(false);}this.damageOpacity=Math.max(0,this.damageOpacity-dt*.6);this.hitTime=Math.max(0,this.hitTime-dt);$('damage').style.opacity=String(Math.min(.95,Math.max(this.damageOpacity,pressure*.36)));$('frost').style.opacity='0';$('hitmarker').style.opacity=this.hitTime>0?'1':'0';
  this.dialogue.update(dt);
  this.uiTime+=dt;if(this.uiTime>.1){this.uiTime=0;this.updateHUD();}
 }
 updateHUD(){const p=this.player.translation();let name='中央道路',best=Infinity;for(const b of LANDMARKS){const d=Math.hypot(b.x-p.x,b.z-p.z);if(d<best){best=d;name=b.name;}}if(p.z>168)name='南门';else if(p.z<-275)name='北侧道路';else if(p.x<-125&&p.z<-127)name='体育场';$('location').textContent=name;
  $('temperature').textContent=this.weather==='sunset'?'18:20':this.weather==='sun'?'14:00':this.weather==='night'?'22:40':this.weather==='rain'?'16:10':'10:30';$('weather-label').textContent=weatherNames[this.weather];$('countdown').textContent=this.mode==='explore'?'M 校园导览 · P 隐藏界面':`单人战役 · ${Math.floor(this.elapsed/60)}:${Math.floor(this.elapsed%60).toString().padStart(2,'0')}`;
  const angle=((THREE.MathUtils.radToDeg(-this.yaw)%360)+360)%360;const cardinal=['N','NE','E','SE','S','SW','W','NW'][Math.round(angle/45)%8];$('heading').textContent=`${Math.round(angle).toString().padStart(3,'0')}° ${cardinal}`;
  for(const [id,n] of [['health',this.health],['warmth',this.armor],['energy',this.stamina]] as const){$(`${id}-value`).textContent=String(Math.max(0,Math.round(n)));$(`${id}-bar`).style.width=`${Math.max(0,n)}%`;}
  $('weapon-label').textContent=WEAPONS[this.weapon].name;const mag=WEAPONS[this.weapon].capacity?this.ammo[this.weapon]:-1;if(mag!==this.lastAmmo){if(this.lastAmmo>=0&&mag>=0){const box=$('ammo');box.classList.remove('bump');void box.offsetWidth;box.classList.add('bump');}this.lastAmmo=mag;}
 if(WEAPONS[this.weapon].capacity)$('hud').classList.toggle('low-ammo',this.ammo[this.weapon]<=Math.max(1,Math.round(WEAPONS[this.weapon].capacity*.25))&&this.reloadTime<=0);else $('hud').classList.remove('low-ammo');
 $('hud').classList.toggle('low-health',this.health<=35);$('hud').classList.toggle('hurt-mid',this.health<=65&&this.health>35);$('hud').classList.toggle('hurt-low',this.health<=35);$('hud').classList.toggle('firing',this.firing);$('hud').classList.toggle('reloading',this.reloadTime>0);
 $('ammo').innerHTML=WEAPONS[this.weapon].capacity?`${String(this.ammo[this.weapon]).padStart(2,'0')} <small>/ ${this.reserve[this.weapon]}</small>`:`${this.weapon==='board'&&this.weather==='snow'?Math.round(this.boardSpeed*3.6):'—'} <small>${this.weapon==='board'&&this.weather==='snow'?'km/h':'近战'}</small>`;
  const bar=$('slot-bar').querySelectorAll<HTMLElement>('.slot');bar.forEach((el,i)=>{const id=this.bag.items[i];const d=id?ITEMS[id]:undefined;el.classList.toggle('active',!!d?.weapon&&d.weapon===this.weapon);const n=this.bag.countAt(i);const tag=el.querySelector<HTMLElement>('i');if(tag)tag.textContent=n>1?`×${n}`:'';});$('crosshair').classList.toggle('aim',this.aimActive);$('reticle-label').textContent=this.reloadTime>0?(this.weapon==='m72'?'正在更换发射筒':'正在换弹'):this.equipment.obstruction>.58?'枪口受阻':'';
  $('movement-label').textContent=({idle:'',quiet:'静步',walk:'行走',sprint:'奔跑',crouch:'蹲行',prone:'匍匐',air:this.vy>0?'起跳':'腾空'}[this.motion.gait])+(Math.abs(this.lean)>.1?this.lean<0?' · 左探头':' · 右探头':'');
   const q=OBJECTIVES[this.stage];
   if(this.mode==='campaign'){
    const step=this.campaign.stepDef;
    $('quest-count').textContent=`CHAPTER ${this.campaign.chapter+1}/${CHAPTERS.length} · STEP ${this.campaign.stepNumber}`;
    $('quest-title').textContent=step.title;
    $('quest-text').textContent=`${step.hint} · ${this.campaign.progress()} · ${Math.round(Math.hypot(step.x-p.x,step.z-p.z))} m`;
    const dots=$('quest-dots');
    if(dots.childElementCount!==CHAPTERS.length)dots.innerHTML=CHAPTERS.map(()=>'<i></i>').join('');
    dots.querySelectorAll('i').forEach((dot,i)=>{dot.classList.toggle('done',i<this.campaign.chapter);dot.classList.toggle('now',i===this.campaign.chapter);});
   }else{
    $('quest-count').textContent=`CAMPAIGN / ${this.stage+1} OF ${OBJECTIVES.length}`;
    if(this.lastQuest!==this.stage){this.lastQuest=this.stage;const panel=$('quest-panel');panel.classList.remove('pop');void panel.offsetWidth;panel.classList.add('pop');
     const dots=$('quest-dots');if(dots.childElementCount!==OBJECTIVES.length)dots.innerHTML=OBJECTIVES.map(()=>'<i></i>').join('');
     dots.querySelectorAll('i').forEach((dot,i)=>{dot.classList.toggle('done',i<this.stage);dot.classList.toggle('now',i===this.stage);});}
    $('quest-title').textContent=q.name;
    let questText=`${q.site} · ${Math.round(Math.hypot(q.x-p.x,q.z-p.z))} m · 敌军 ${this.remaining()}`;
    if(q.kind==='hold')questText=`${q.site} · 守点 ${Math.min(q.seconds,Math.round(this.holdTime))}/${q.seconds}s · 敌军 ${this.remaining()}`;
    else if(q.kind==='extract')questText=`${q.site} · 直升机已进场，F 登机撤离`;
    $('quest-text').textContent=questText;
   }
  // 任务指引只认一个点：步骤自身有坐标就用它，没有（质询/过场类步骤 x=z=0）就退回本章目标。
  // 再把这一个点做一次平滑，切换步骤时标记不会在「旧位置 / 新位置」之间闪成两个。
  const stepHasSpot=this.mode!=='campaign'||Math.abs(this.campaign.stepDef.x)>1e-3||Math.abs(this.campaign.stepDef.z)>1e-3;
  const raw=stepHasSpot?{x:this.campaign.stepDef.x,z:this.campaign.stepDef.z}:{x:q.x,z:q.z};
  if(!this.markerFocus)this.markerFocus=new THREE.Vector2(raw.x,raw.z);
  this.markerFocus.lerp(new THREE.Vector2(raw.x,raw.z),.22);
  const focus={x:this.markerFocus.x,z:this.markerFocus.y};
  const vec=new THREE.Vector3(focus.x,3,focus.z),ahead=vec.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()))>0;vec.project(this.camera);
  const marker=$('objective-marker'),off=!ahead||Math.abs(vec.x)>.92||Math.abs(vec.y)>.9;
  const sx=THREE.MathUtils.clamp(vec.x*.5+.5,.06,.94),sy=THREE.MathUtils.clamp(-vec.y*.5+.5,.1,.9);
  marker.classList.toggle('hidden',this.mode==='explore');marker.classList.toggle('offscreen',off&&!ahead||off);
  marker.style.left=`${sx*innerWidth}px`;marker.style.top=`${sy*innerHeight}px`;marker.querySelector('span')!.textContent=`${Math.round(Math.hypot(focus.x-p.x,focus.z-p.z))} m`;
  let prompt='';
  if(this.mode==='campaign'){
   const step=this.campaign.stepDef;
   const reach=Math.hypot(step.x-p.x,step.z-p.z)<=(step.radius??5);
   const pick=this.closestPickup();
   if(this.driving)prompt='<span class="key">W/S</span> 油门 <span class="key">A/D</span> 转向 <span class="key">F</span> 下车';
   else if(this.vehicle.visible&&Math.hypot(this.vehicle.position.x-p.x,this.vehicle.position.z-p.z)<6.2)prompt='<span class="key">F</span> 上车（皮卡）';
   else if(pick)prompt=`<span class="key">C</span> 拾取 ${ITEMS[pick.item].name}`;
   else if(reach&&step.kind==='install')prompt='按住 <span class="key">F</span> 安装';
   else if(reach&&step.kind==='defend')prompt='<span class="key">F</span> 架好加特林守住';
   else if(reach&&(step.kind==='talk'||step.kind==='qte'||step.kind==='extract'||step.kind==='reach'||step.kind==='clear'))prompt=`<span class="key">F</span> ${step.kind==='clear'?`确认（剩余 ${this.campaignRemaining()}）`:step.kind==='talk'?'交谈':step.kind==='qte'?'开始':step.kind==='extract'?'登机撤离':step.title}`;
  }
  $('interaction').innerHTML=prompt;$('interaction').classList.toggle('hidden',!prompt);this.drawMap($<HTMLCanvasElement>('minimap'),false);
 }
 drawMap(canvas:HTMLCanvasElement,full:boolean){const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#1c302b';ctx.fillRect(0,0,w,h);const px=(x:number)=>(x+245)/490*w,pz=(z:number)=>(z+325)/605*h;
  ctx.strokeStyle='#75847455';ctx.lineWidth=full?10:4;for(const x of [-228,-112,0,112,228]){ctx.beginPath();ctx.moveTo(px(x),pz(-299));ctx.lineTo(px(x),pz(180));ctx.stroke();}for(const z of [166,61,-69,-280]){ctx.beginPath();ctx.moveTo(px(-228),pz(z));ctx.lineTo(px(228),pz(z));ctx.stroke();}
  ctx.fillStyle='#895d4d';ctx.beginPath();ctx.ellipse(px(-169),pz(-206),w*.09,h*.155,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#3e5a43';ctx.fillRect(px(-200),pz(-259),64/490*w,106/605*h);
  for(const b of LANDMARKS){ctx.fillStyle=b.kind==='brick'?'#9b7560':b.kind==='park'?'#5d7f57':b.kind==='field'?'#9b8a5b':'#8f9d8c';ctx.fillRect(px(b.x-b.w/2),pz(b.z-b.d/2),b.w/490*w,b.d/605*h);if(full){ctx.fillStyle='#e4e8cf';ctx.font='12px Microsoft YaHei';ctx.textAlign='center';ctx.fillText(b.name.replace(' · 文法学院','').replace(' · 外语学院','').replace('国际学术交流中心','交流中心'),px(b.x),pz(b.z)+4);}}
  for(const ring of this.ripples){
   const k=ring.t/1.2;if(k>1)continue;
   const rr=(Math.min(Math.max(ring.d,0),120)/120*26+18*k)*(full?1.8:1);
   ctx.strokeStyle="rgba(255,255,255,"+((1-k)*.55).toFixed(3)+")";
   ctx.lineWidth=full?3:2;ctx.beginPath();ctx.arc(px(ring.x),pz(ring.z),rr,0,Math.PI*2);ctx.stroke();
  }
  if(this.mode==='campaign')for(let i=0;i<OBJECTIVES.length;i++){const q=OBJECTIVES[i];ctx.fillStyle=i<this.stage?'#83b89a':i===this.stage?'#f1cf91':'#73867b';ctx.beginPath();ctx.arc(px(q.x),pz(q.z),full?7:4,0,Math.PI*2);ctx.fill();}
  if(this.ping){const rr=full?9:6;ctx.strokeStyle='#f6c77a';ctx.lineWidth=full?3:2;ctx.beginPath();ctx.moveTo(px(this.ping.x),pz(this.ping.z)-rr);ctx.lineTo(px(this.ping.x)+rr,pz(this.ping.z));ctx.lineTo(px(this.ping.x),pz(this.ping.z)+rr);ctx.lineTo(px(this.ping.x)-rr,pz(this.ping.z));ctx.closePath();ctx.stroke();ctx.fillStyle='#ffe0a6';ctx.beginPath();ctx.arc(px(this.ping.x),pz(this.ping.z),full?3:2,0,Math.PI*2);ctx.fill();}
  const p=this.player.translation();ctx.save();ctx.translate(px(p.x),pz(p.z));ctx.rotate(-this.yaw);ctx.fillStyle='#edf5c3';ctx.beginPath();ctx.moveTo(0,-(full?11:8));ctx.lineTo(full?7:5,full?7:5);ctx.lineTo(0,full?3:2);ctx.lineTo(full?-7:-5,full?7:5);ctx.closePath();ctx.fill();ctx.restore();if(full){ctx.fillStyle='#e4e7cb';ctx.font='13px Microsoft YaHei';ctx.textAlign='center';ctx.fillText('南门 · 张家口学院',w/2,h-13);ctx.fillText('N ↑',w/2,18);ctx.fillText('体育场',px(-169),pz(-206));}
 }
 end(success:boolean){this.finished=true;this.pause(false);
  // 战役通关先滚屏：末地之诗式的收尾，然后才是成绩单
  if(success&&this.mode==='campaign'){this.rollCredits();return;}
  $('ending').classList.remove('hidden');$('ending-kicker').textContent=success?'MISSION ACCOMPLISHED':'MISSION FAILED';$('ending-title').textContent=success?'明湖行动完成':'行动中止';$('ending-text').textContent=success?`全部四个目标已完成。行动用时 ${Math.floor(this.elapsed/60)} 分 ${Math.floor(this.elapsed%60)} 秒，击败敌军 ${this.kills} 名。`:`完成阶段 ${this.stage}/4，击败敌军 ${this.kills} 名。可从最近检查点继续战役。`;if(success)try{localStorage.removeItem(SAVE_KEY);}catch{}}
 toast(text:string){$('toast').textContent=text;$('toast').classList.remove('hidden');this.toastTimer=4;}
 frame(){const frameDelta=this.clock.getDelta(),dt=Math.min(frameDelta,.05);this.menuTime+=dt;if(this.scene.userData.leafWind)this.scene.userData.leafWind.value=this.menuTime;if(this.active&&!this.paused&&!this.finished)this.update(dt);else if(!this.active){
   // Title shot: pulled back far enough to read the whole 张家口学院 name wall,
   // then a slow handheld drift so the still frame never feels frozen.
   const m=MENU_VIEW,base=m?{x:m[0],y:m[1],z:m[2],tx:m[3],ty:m[4],tz:m[5],fov:m[6]}:{x:7,y:2.7,z:216,tx:-6,ty:3.0,tz:178.9,fov:43};
   const t=this.menuTime;
   const swayX=Math.sin(t*.31)*.62+Math.sin(t*.13+1.7)*.34;
   const swayZ=Math.sin(t*.24+2.1)*.42;
   const bobY=Math.sin(t*.76)*.055+Math.sin(t*1.63+.4)*.018;
   const driftX=Math.sin(t*.19+.8)*.9+Math.sin(t*.41+2.4)*.28;
   const driftY=Math.cos(t*.33)*.16+Math.sin(t*.69+1.2)*.06;
   const roll=Math.sin(t*.27+.5)*.0045+Math.sin(t*1.1)*.0016;
   this.camera.position.set(base.x+swayX,base.y+bobY,base.z+swayZ);
   this.camera.lookAt(base.tx+driftX,base.ty+driftY,base.tz);
   this.camera.rotateZ(roll);
   this.camera.fov=base.fov;
   this.camera.updateProjectionMatrix();
  }
  if(this.sun.userData.direction){this.shadowTime+=dt;const moved=this.shadowAnchor.distanceToSquared(this.camera.position)>1.0;if(moved){this.shadowAnchor.copy(this.camera.position);this.sun.target.position.copy(this.camera.position).setY(0);this.sun.position.copy(this.sun.target.position).addScaledVector(this.sun.userData.direction,180);this.renderer.shadowMap.needsUpdate=true;}if(this.active&&this.mode==='campaign'&&!this.paused&&this.shadowTime>.08){this.renderer.shadowMap.needsUpdate=true;this.shadowTime=0;}}
  this.campus.updateDetail(this.camera.position,.84/Math.tan(THREE.MathUtils.degToRad(this.camera.fov)*.5));
  if(this.grass)this.grass.update(this.camera.position.x,this.camera.position.z);
  if(this.snow.visible&&(!this.active||!this.paused)){this.snow.position.set(this.camera.position.x,0,this.camera.position.z);const a=this.snow.geometry.attributes.position.array as Float32Array;for(let i=0;i<a.length;i+=3){a[i]+=(this.weather==='snow'?3.5:1)*dt;a[i+1]-=(3+(i%5))*dt;if(a[i+1]<0)a[i+1]=55;if(a[i]>65)a[i]=-65;}this.snow.geometry.attributes.position.needsUpdate=true;}
  if(this.rain.visible&&(!this.active||!this.paused)){this.rain.position.set(this.camera.position.x,0,this.camera.position.z);const r=this.rain.geometry.attributes.position.array as Float32Array;for(let i=0;i<r.length;i+=6){const fall=(26+(i%9)*1.9)*dt;r[i+1]-=fall;r[i+4]-=fall;r[i]+=2.2*dt;r[i+3]+=2.2*dt;if(r[i+4]<-1){const h=r[i+1]-r[i+4];r[i+1]=46;r[i+4]=46-h;r[i]=(Math.random()-.5)*100;r[i+3]=r[i]+.05;r[i+2]=(Math.random()-.5)*100;r[i+5]=r[i+2];}}this.rain.geometry.attributes.position.needsUpdate=true;}
  if(this.stars.visible)this.stars.rotation.y+=dt*.004;
  if(this.toastTimer>0){this.toastTimer-=dt;if(this.toastTimer<=0)$('toast').classList.add('hidden');}this.frames++;this.fpsTime+=frameDelta;if(this.fpsTime>=.75){this.fps=Math.round(this.frames/this.fpsTime);$('fps').textContent=`${this.fps} FPS · ${this.renderer.info.render.calls} DRAWS`;this.frames=0;this.fpsTime=0;}this.renderer.info.reset();this.cinematic.render(this.equipment.root.visible);
 }
 installQA(){(window as unknown as {__game:unknown}).__game={scene:this.scene,sound:this.sound,assetStatus,collection:()=>({character:this.character,thirdPerson:this.thirdPerson,avatarVisible:this.avatar?.root.visible,animation:this.avatar?.root.userData.animation,loadout:this.loadout,rockets:{fired:this.rockets.fired,exploded:this.rockets.exploded,active:this.rockets.active}}),character:(id:CharacterId)=>this.chooseCharacter(id),thirdPerson:(v:boolean)=>{this.thirdPerson=v;},rocketTarget:()=>{const p=this.firstPersonEye.clone().add(new THREE.Vector3(0,0,-5));this.explode(p);},feedback:()=>({surface:this.surface,impact:this.feedback.lastSurface,landing:this.landing.offset,obstruction:this.equipment.obstruction}),freeze:(v:boolean)=>{(this as unknown as {frozen?:boolean}).frozen=v;},portrait:(i:number,dist=2.6)=>{const d=this.drones[i];const p=d.mesh.position;this.player.setTranslation({x:p.x,y:.55,z:p.z-dist},true);this.player.setNextKinematicTranslation({x:p.x,y:.55,z:p.z-dist});this.yaw=Math.PI;this.pitch=Math.atan2(1.0-1.27,dist);},THREE,campaignInfo:()=>({chapter:this.campaign.chapter,step:this.campaign.stepIndex,id:this.campaign.stepDef.id,title:this.campaign.stepDef.title,kind:this.campaign.stepDef.kind,x:this.campaign.stepDef.x,z:this.campaign.stepDef.z,radius:this.campaign.stepDef.radius??5,done:this.campaign.done,progress:this.campaign.progress(),bag:this.bag.items,coins:this.coins,remaining:this.campaignRemaining(),stepNumber:this.campaign.stepNumber,journal:this.journal.stage}),campaignSkip:()=>this.campaign.skip(),
  bossModel:()=>({attached:!!this.tigerParts,legs:!!this.tigerParts?.legR,legVisible:this.tigerParts?.legR?.visible??null}),
  cover:()=>({charges:this.coverCharges,live:this.covers.map(c=>Math.round(c.hp))}),
  placeCover:()=>{this.placeCover();return this.covers.length;},
  minigun:()=>({mounted:this.minigunMounted,belt:this.minigunBelt,heat:+this.minigunHeat.toFixed(2),overheat:+this.minigunOverheat.toFixed(1),reload:+this.minigunReloadTime.toFixed(1),kills:this.kills}),
  mountGun:()=>{this.mountMinigun();return true;},
  fireGun:(n=1)=>{for(let i=0;i<n;i++){this.minigunFireCd=0;this.fireMinigun();}return this.minigunBelt;},campaignHold:(dt:number)=>this.campaign.hold(dt),campaignTo:(c:number)=>{this.campaign.enterChapter(c);},campaignStep:(s:number)=>{this.campaign.restore({chapter:this.campaign.chapter,step:s});},ready:()=>({ready:this.ready,paused:this.paused,active:this.active,mode:this.mode,weapon:this.weapon,drones:this.drones.filter(d=>d.health>0&&d.mesh.visible).length}),press:(code:string)=>{this.paused=false;this.keys.clear();const ev={code,preventDefault(){},stopPropagation(){}} as unknown as KeyboardEvent;this.keyDown(ev);},killAll:()=>{for(const d of this.drones){if(d.stage===Game.CAMPAIGN_STAGE&&!d.ally&&d.health>0){d.health=0;d.dead=.01;}}},pickups:()=>this.pickups.map(p=>[p.item,+p.mesh.position.x.toFixed(1),+p.mesh.position.z.toFixed(1)]),boss:()=>this.bossState?{...this.bossState,hp:this.drones[this.bossState.index]?.health,ai:this.bossAI?.mode,aiPhase:this.bossAI?.phase}:null,bossTrace:()=>this.bossTrace.slice(),starts:()=>this.startCount,campaignTrace:()=>this.campaign.trace.slice(),bossHp:(v:number)=>{if(this.bossState){const d=this.drones[this.bossState.index];if(d)d.health=v;}},droneInfo:()=>{const eye=this.firstPersonEye;return this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>({kind:d.kind,ally:!!d.ally,melee:!!d.melee,x:+d.mesh.position.x.toFixed(2),z:+d.mesh.position.z.toFixed(2),dist:+Math.hypot(d.mesh.position.x-eye.x,d.mesh.position.z-eye.z).toFixed(2)}));},markerInfo:()=>({count:document.querySelectorAll('.objective-marker').length,left:document.getElementById('objective-marker')?.style.left??null,visible:getComputedStyle(document.getElementById('objective-marker')!).display}),patrolInfo:()=>({groups:this.patrols.length,alive:this.drones.filter(d=>d.stage===Game.PATROL_STAGE&&d.health>0&&d.mesh.visible).length,respawn:this.patrols.map(g=>Math.round(g.respawn))}),stats:()=>({health:this.health,armor:this.armor,kills:this.kills,coins:this.coins,finished:this.finished,elapsed:+this.elapsed.toFixed(1)}),tick:(n=60)=>{for(let i=0;i<n;i++){this.paused=false;this.update(1/60);}},qte:(id:string)=>this.openQte(id as QteId,{id:"qa",title:"QA",hint:"QA",kind:"qte",x:0,z:0},()=>this.toast("qte ok")),qteKey:(code:string,down=true)=>{this.activeQte?.onKey(code,down);},bagInfo:()=>({items:this.bag.items,counts:this.bag.items.map((_,i)=>this.bag.countAt(i)),hud:Array.from(document.querySelectorAll("#slot-bar .slot")).map(el=>el.textContent)}),grant:(id:ItemId)=>this.grantItem(id),useSlot:(i:number)=>{this.selectSlot(i);return this.bag.items;},healInfo:()=>({health:this.health,medkits:this.medkits}),hurt:(n=40)=>{this.health=Math.max(1,this.health-n);return this.health;},casualty:(x:number,z:number)=>{this.spawnCasualty(x,z);return !!this.casualty;},stashes:()=>{this.spawnStashes();return this.pickups.length;},casualtyInfo:()=>this.casualtyReport(),casualtyProbe:(x:number,z:number)=>{const spot=this.freeSpot(x,z);const ray=new RAPIER.Ray({x:spot.x,y:40,z:spot.z},{x:0,y:-1,z:0});const hit=this.physics.castRay(ray,120,true);return {spot:spot.toArray().map((n:number)=>+n.toFixed(3)),toi:hit?+hit.timeOfImpact.toFixed(3):null,ground:hit?+(40-hit.timeOfImpact).toFixed(3):null};},casualtyPose:(rx:number,y:number)=>{if(this.casualtyRig){this.casualtyRig.root.rotation.set(rx,0,0);this.casualtyRig.root.position.y=y;}return this.casualtyReport();},casualtyBody:(rx:number)=>{if(this.casualtyRig){this.casualtyRig.body.rotation.set(rx,0,0);}return this.casualtyReport();},casualtyFreeze:()=>{this.casualtyFrozen=true;return true;},npcs:()=>this.npcs.map(n=>[n.id,+n.group.position.x.toFixed(1),+n.group.position.y.toFixed(2),+n.group.position.z.toFixed(1)]),playerPos:()=>{const p=this.player.translation();return [+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1)];},nearestPickup:()=>{const p=this.player.translation();return this.pickups.map(x=>[x.item,+Math.hypot(x.mesh.position.x-p.x,x.mesh.position.z-p.z).toFixed(2)]);},unpause:()=>{this.paused=false;this.keys.clear();},hold:()=>{this.qaHold=true;this.paused=false;const pz=document.getElementById('pause');pz?.classList.add('hidden');},drones:()=>this.drones.map(d=>({p:[d.mesh.position.x,d.mesh.position.y,d.mesh.position.z],vis:d.mesh.visible,kids:d.rig.root.children.length,alive:d.health>0,ally:d.ally,stage:d.stage,stuck:d.stuck,buried:this.buried(d.mesh.position)})),avatarInfo:()=>{const a=this.avatar;if(!a)return null;const b=new THREE.Box3().setFromObject(a.root);return {pos:a.root.position.toArray().map((n:number)=>+n.toFixed(2)),scale:a.root.scale.toArray(),vis:a.root.visible,min:b.min.toArray().map((n:number)=>+n.toFixed(2)),max:b.max.toArray().map((n:number)=>+n.toFixed(2)),children:a.root.children.length};},viewMode:()=>({mode:this.mode,view:this.frontView?'second':this.thirdPerson?'third':'first',flying:this.flying,ping:this.ping?[this.ping.x,this.ping.z]:null}),ping:(x:number,z:number)=>this.togglePing(x,z),teleportTo:(x:number,z:number)=>this.teleportTo(x,z),view:()=>({pos:this.equipment.root.position.toArray(),rot:[this.equipment.root.rotation.x,this.equipment.root.rotation.y,this.equipment.root.rotation.z],scale:this.equipment.model.scale.x,fov:this.camera.fov,aim:this.aim,weapon:this.weapon,cam:[this.camera.position.x,this.camera.position.y,this.camera.position.z],ids:this.equipment.model.children.map(c=>c.type+':'+c.children.length)}),weapon:(id:WeaponId)=>this.switchWeapon(id),aim:(v:boolean)=>{this.aim=v;},fire:()=>{this.shoot();},interact:()=>this.interact(),resume:()=>this.resume(),jump:(n:number)=>{this.stage=Math.max(0,Math.min(OBJECTIVES.length-1,n));this.holdTime=0;this.waveCount=0;this.waveTimer=0;for(const d of this.drones){d.dead=0;d.health=100;d.fire=0;d.aimBlend=0;d.speed=0;d.rig.root.rotation.x=0;d.mesh.position.copy(d.home);d.mesh.visible=d.ally||d.stage===this.stage;}if(OBJECTIVES[this.stage].kind==='extract')this.spawnHeli();},clear:()=>{for(const d of this.drones)if(!d.ally&&d.stage===this.stage){d.health=0;d.mesh.visible=false;}},state:()=>( {viewYaw:this.camera.rotation.y,requestedYaw:this.yaw,active:this.active,paused:this.paused,mode:this.mode,cls:this.cls,armor:this.armor,driving:this.driving,holdTime:this.holdTime,vehicleVisible:this.vehicle.visible,heli:!!this.heli,elapsed:this.elapsed,health:this.health,weather:this.weather,stage:this.stage,remaining:this.remaining(),weaponVisible:this.equipment.root.visible,visibleUnits:this.drones.filter(d=>d.mesh.visible).length,visibleLoot:this.loot.filter(l=>l.mesh.visible).length,collected:[...this.collected],ammo:{...this.ammo},weapon:this.weapon,kills:this.kills,position:{...this.player.translation()},draws:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,fps:this.fps,finished:this.finished}),teleport:(x:number,z:number,y=1)=>{this.previousPosition.set(x,y,z);this.accumulator=0;this.player.setTranslation({x,y,z},true);this.player.setNextKinematicTranslation({x,y,z});this.camera.position.set(x,y+.72,z);this.speed.set(0,0,0);this.vy=0;},look:(yaw:number,pitch=0)=>{this.yaw=yaw;this.pitch=pitch;this.camera.rotation.set(pitch,yaw,0);},setTime:(seconds:number)=>{this.elapsed=seconds;},damage:(amount:number)=>{this.health-=amount;},aimAtDrone:(i=0)=>{const d=this.drones[i];const p=d.mesh.position.clone().add(new THREE.Vector3(0,1.57,8));this.previousPosition.set(p.x,.85,p.z);this.player.setTranslation({x:p.x,y:.85,z:p.z},true);this.player.setNextKinematicTranslation({x:p.x,y:.85,z:p.z});this.camera.position.copy(p);this.yaw=0;this.pitch=0;this.camera.rotation.set(0,0,0);},impulseTarget:()=>{const t=this.campus.bodies[0];const p=t.body.translation();this.player.setTranslation({x:p.x,y:.9,z:p.z+5},true);this.camera.position.set(p.x,1.62,p.z+5);this.yaw=0;this.pitch=-.16;this.camera.rotation.set(this.pitch,0,0);return {...p};},cratePosition:()=>({...this.campus.bodies[0].body.translation()}),menuCamera:()=>({x:+this.camera.position.x.toFixed(3),y:+this.camera.position.y.toFixed(3),z:+this.camera.position.z.toFixed(3),roll:+this.camera.rotation.z.toFixed(4),fov:+this.camera.fov.toFixed(1)}),clearDrones:()=>this.drones.filter(d=>!d.ally&&d.stage===this.stage).forEach(d=>{d.health=0;d.mesh.visible=false;}),probeBuried:(x:number,z:number)=>this.buried(new THREE.Vector3(x,0,z)),dropTest:(x:number,z:number)=>{const ray=new RAPIER.Ray({x,y:40,z},{x:0,y:-1,z:0});const hit=this.physics.castRay(ray,80,true);return hit?+(40-hit.timeOfImpact).toFixed(2):null;},probeSpot:(x:number,z:number)=>this.freeSpot(x,z).toArray().map(n=>+n.toFixed(2)),render:()=>this.renderer.render(this.scene,this.camera),
handling:()=>({gait:this.motion.gait,speed:this.speed.length(),stepWeight:this.motion.stepWeight,grounded:this.grounded,vy:this.vy,lean:this.lean,ads:this.equipment.adsBlend,aimActive:this.aimActive,scopeZoom:this.scopeZoom,obstruction:this.equipment.obstruction,muzzle:this.equipment.muzzleWorld.toArray()}),equipment:this.equipment,
probe:(z0:number,z1:number,x0=-400,x1=400)=>{const box=new THREE.Box3();const out:{name:string;min:number[];max:number[]}[]=[];this.scene.traverse((o:unknown)=>{const m=o as THREE.Object3D&{isMesh?:boolean};if(!m.isMesh)return;box.setFromObject(m);if(box.isEmpty()||box.max.y<1)return;if(box.min.z>z1||box.max.z<z0||box.min.x<x0||box.max.x>x1)return;out.push({name:m.name||m.type,min:box.min.toArray().map(v=>+v.toFixed(1)),max:box.max.toArray().map(v=>+v.toFixed(1))});});return out.slice(0,50);}};}
}

try{const game=new Game();game.init().catch(error=>{console.error(error);$('loading-text').textContent='初始化失败，请刷新重试。详情见浏览器控制台。';});}catch(error){console.error(error);$('loading-text').textContent='无法启动 3D 渲染。请使用支持 WebGL2 的 Chrome / Edge，并开启硬件加速。';}
