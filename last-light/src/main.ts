import {clearVehicleOverlap,createVehicleCollider} from './vehicle-placement.ts';
import {frameVisitor} from './tour-camera';
import {newBelt,advanceBelt,spendRound,clampPitch} from './emplacement.ts';
import {updateEmplacedMinigun,minigunMuzzle,followEmplacement} from './emplaced-minigun.ts';
import {SkateCourse,SKATE_START,SKATE_FLOOR} from './skate-course.ts';
import './style.css';
import './compass.css';
import {Compass} from './compass.ts';
import './campus.css';
import './controls.css';
import {bindSlotWheel,FieldPack,KnockoutFeed,clockText,renderReport,type Gear} from './field-ui';
import {bindTour,TourGuide,Studio} from './visit';
import {stops} from './tour-sites';
import {dragonHitTarget,prepareDragon} from './dragon-hit-target.ts';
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
import {createUI,$,updateMissionList,showQuestBanner,setQuestRemaining} from './ui';
import {OBJECTIVES,WEAPONS,objectiveReady,isSave,isFirearm} from './state';
import {KITS} from './classes';
import {buildActor,animateActor,type ActorRig} from './actors.ts';
import {loadGameAssets,loadAsset,hasAsset,assetStatus,copyAsset} from './asset-library';
import {CHARACTERS,CHARACTER_IDS,isCharacterId,type CharacterId} from './collection';
import {PlayerAvatar} from './player-avatar';
import {dressPickup} from './prop-models.ts';
import {buildHoldModel,buildItemProp} from './hold-models.ts';
import {FireScene} from './fire-scene.ts';
import {buildCivilian,warmCivilians,playPose,tickPose} from './civilian.ts';
import {setTugVisible,setTugPull,setC4Armed,CAMPAIGN_PROPS} from './campaign-props.ts';
import {buildCasualty,type Casualty} from './casualty.ts';
import {Rockets,explosionDamage,ROCKET_RADIUS} from './rocket';
import {ImpactFeedback,LandingSpring,surfaceOf,type SurfaceKind} from './feedback';
import {movementProfile,leanIntent,magnifiedFov} from './locomotion';
import {clearance} from './handling-collision';
import {Campaign} from './campaign/runner.ts';
import {Dialogue} from './campaign/dialogue.ts';
import {Journal} from './campaign/journal.ts';
import {Inventory,ITEMS,SLOTS} from './campaign/inventory.ts';
import {Qte} from './campaign/qte.ts';
import {renderShop,type ShopEntry} from './campaign/shop.ts';
import {playCredits,CREDITS} from './campaign/credits.ts';
import {CHAPTERS,STASHES} from './campaign/script.ts';
import type {Host,ItemId,QteId,Reward,StepDef} from './campaign/types.ts';
import {playChapterCard,setCoins,setObjective,renderSlots,showBoss,updateBoss} from './ui';

// Dev-only framing aid: ?menu=x,y,z,tx,ty,tz,fov pins the title shot for QA captures.
const MENU_VIEW=(()=>{const raw=new URLSearchParams(location.search).get('menu');if(!raw)return null;const n=raw.split(',').map(Number);return n.length===7&&n.every(Number.isFinite)?n:null;})();
import type {Mode,Weather,WeaponId,SaveData,ClassId} from './state';

createUI();
const compass=new Compass($('compass'));
/** 三号公寓西侧楼东立面的三层火点（C 字中庭里抬头就能看见）。 */
/** 三号公寓的火：南楼北面、北楼南面、东楼西面各一团，每面 1/2/3 层，共九团。
 *  坐标贴在内立面上，玩家站在中庭抬头就能看见火从窗户里冒出来；
 *  以前三个点都摆在 x=161.2，离东楼西墙还有三十多米，所以火悬在广场上空飘。 */
const FIRE_POINTS=[
 {x:170,y:1.6,z:-171.6,scale:1.7,face:'z' as const,label:'南楼一层'},{x:181,y:5.4,z:-171.6,scale:1.9,face:'z' as const,label:'南楼二层'},{x:191,y:9.2,z:-171.6,scale:2.1,face:'z' as const,label:'南楼三层'},
 {x:170,y:1.6,z:-209.4,scale:1.7,face:'z' as const,label:'北楼一层'},{x:181,y:5.4,z:-209.4,scale:1.9,face:'z' as const,label:'北楼二层'},{x:191,y:9.2,z:-209.4,scale:2.1,face:'z' as const,label:'北楼三层'},
 {x:197.9,y:1.6,z:-197,scale:1.7,face:'x' as const,label:'东楼一层'},{x:197.9,y:5.4,z:-190.5,scale:1.9,face:'x' as const,label:'东楼二层'},{x:197.9,y:9.2,z:-184,scale:2.1,face:'x' as const,label:'东楼三层'},
];
const SAVE_KEY='minghu-campaign-v3';
const TOUR_KEY='minghu-tour-v1';
function readSave(mode:Mode){
 try{
  const legacy=localStorage.getItem(SAVE_KEY);
  const data=JSON.parse((mode==='explore'?localStorage.getItem(TOUR_KEY)??legacy:legacy)??'null');
  if(isSave(data)&&data.mode===mode)return data;
 }catch{}
}
const CAMPAIGN_KEY='minghu-campaign-v4';
/** 开局随机发一个壳：异次元给学生换了身体，五次里总有一个不是学生。 */
function randomCharacter():CharacterId{
 const pool=CHARACTER_IDS.filter(id=>id!=='soldier');
 return pool[Math.floor(Math.random()*pool.length)]??'soldier';
}
const weatherNames:Record<Weather,string>={sun:'晴天',overcast:'阴天',snow:'雪天',sunset:'金色夕阳',night:'黑夜',rain:'雨天'};
const weatherOrder:Weather[]=['sunset','sun','overcast','rain','snow','night'];
/** 一堆奖励散落时用的落点：黄金角外扩，最近的一件也离中心 0.85 m，彼此不会摞在一起。 */
function scatterSpot(x:number,z:number,index:number){
 const ring=Math.floor(index/5),slot=index%5;
 const radius=.85+ring*.95+(slot%2?.16:0);
 const angle=index*2.399963+ring*.6;
 return {x:x+Math.cos(angle)*radius,z:z+Math.sin(angle)*radius};
}
interface Drone {distant?:DistantActor;poseTime?:number;hit:number;mesh:THREE.Group;hitProxy?:THREE.Group;rig:ActorRig;health:number;home:THREE.Vector3;cooldown:number;phase:number;stage:number;ally:boolean;wave:number;fire:number;dead:number;aimBlend:number;speed:number;stuck:number;pingAt?:number;stepAt?:number;melee?:boolean;kind?:'rifle'|'sniper'|'pistol'|'melee';power?:number;}
interface Loot {mesh:THREE.Group;id:string;name:string;collected:boolean;}
interface Effect {mesh:THREE.Object3D;life:number;velocity?:THREE.Vector3;age?:number;duration?:number;grow?:number;}
interface Arrow {mesh:THREE.Mesh;velocity:THREE.Vector3;life:number;}
type BossMode='idle'|'telegraph'|'leap'|'stagger'|'slam';
interface BossAIState {mode:BossMode;t:number;from:THREE.Vector3;to:THREE.Vector3;phase:number;}
type CampaignUnitSave={kind:'rifle'|'sniper'|'pistol'|'melee';health:number;dead:number;visible:boolean;position:{x:number;y:number;z:number};home:{x:number;y:number;z:number};cooldown:number;fire:number;speed:number;stuck:number;phase:number;aimBlend:number;};
interface CampaignSaveData {
 name?:string;chapter?:number;step?:number;stepId?:string;legacyFireCompleted?:boolean;notes?:{chapter:number;text:string}[];
 bag?:{slots:(ItemId|null)[];counts?:number[];clips?:number[]}|(ItemId|null)[];coins?:number;health?:number;reserve?:Record<string,number>;weapon?:WeaponId;heldSlot?:number;
 position?:{x:number;y:number;z:number};yaw?:number;pitch?:number;elapsed?:number;time?:number;stepTime?:number;install?:number;
 strengthActive?:boolean;flarePlaced?:boolean;flareLit?:boolean;c4Remaining?:number;c4Exploded?:boolean;relicTaken?:boolean;coverCharges?:number;
 vehicleHealth?:number;vehicleDestroyed?:boolean;vehiclePosition?:{x:number;y:number;z:number};vehicleYaw?:number;vehicleChapter?:number;
 covers?:{x:number;z:number;rot:number;hp:number}[];rescuedNpcIds?:string[];npcCasualties?:number;tugDownIds?:string[];
 pickups?:{item:ItemId;x:number;z:number;count:number;clip?:number}[];campaignUnits?:CampaignUnitSave[];
 bossAI?:{mode:BossMode;t:number;from:{x:number;y:number;z:number};to:{x:number;y:number;z:number};phase:number};
 defenseWaves?:number;fireHeat?:number[];
}

class Game {
 private inventory!:FieldPack;
 private feed=new KnockoutFeed($('hud'));
 private tour=new TourGuide();
 private studio?:Studio;
 private menuTarget=0;
 private menuOffset=0;
 private questUntil=0;
 private progress(value:number){
  $<HTMLProgressElement>('loading-progress').value=value;
  $('trivia').textContent=['','校园南门是战役的起点。','校园参观时双击空格，可以从空中看校园。','按 M 打开导览，可选 36 个地点和六条主题路线。','在参观模式按 O 可拍摄无界面的校园照片。'][value];
 }
 private extraPanel(){
  const paused=this.paused;
  this.pause(false);$('pause').classList.add('hidden');
  const back=()=>{if(paused)$('pause').classList.remove('hidden');else this.resume();};
  if(this.mode==='campaign'){
   const log=$<HTMLDialogElement>('logbook');
   $('lines').replaceChildren(...this.dialogue.history.map(line=>{
    const p=document.createElement('p');p.textContent=line.who+'　'+line.text;return p;
   }));
   if(!this.dialogue.history.length)$('lines').textContent='本次旅程还没有对话。';
   log.onclose=back;log.showModal();$('lines').scrollTop=$('lines').scrollHeight;
  }else{
   this.studio=new Studio(this.renderer,this.scene,this.camera);
   this.studio.open(this.weather,(w,hour)=>{this.setWeather(w,hour);$<HTMLSelectElement>('weather').value=w;},this.avatar?.root,()=>{this.studio=undefined;back();});
  }
 }
 private placeVisitor(i:number){
  const site=stops[i];
  this.tour.navigate(-1);
  this.flying=site.altitude>0;
  if(this.flying){this.frontView=false;this.thirdPerson=false;}
  this.yaw=site.yaw;this.pitch=site.pitch;
  this.warp(site.x,site.z,site.altitude||1.25);
 }
 private guideTo(i:number){
  this.tour.navigate(i);
  if(i>=0&&stops[i].altitude&&!this.flying)this.toggleFlight();
 }
 private showStops(){
  this.tour.show(this.physics,this.player.translation(),(i,walk,weather)=>{
   if(walk)this.guideTo(i===this.tour.target?-1:i);
   else{
    this.placeVisitor(i);
    if(weather){
     this.setWeather(weather);
     for(const id of ['climate','weather'])$<HTMLSelectElement>(id).value=weather;
    }
   }
   this.closeOverlay('map');
  },()=>this.drawMap($<HTMLCanvasElement>('full-map'),true));
 }
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(80,innerWidth/innerHeight,.05,2200);
 physics!:RAPIER.World;campus!:Campus;grass?:GrassField;player!:RAPIER.RigidBody;collider!:RAPIER.Collider;controller!:RAPIER.KinematicCharacterController;
 sky=new Sky();sun=new THREE.DirectionalLight('#fff0ce',3.3);hemi=new THREE.HemisphereLight('#cbdfe5','#7b8063',2.3);snow!:THREE.Points;rain!:THREE.LineSegments;stars!:THREE.Points;
 feedback=new ImpactFeedback(this.scene);landing=new LandingSpring();grounded=false;surface:SurfaceKind='stone';feedbackRay=new THREE.Raycaster();
 motion=movementProfile({moving:false,forward:0,crouch:false,quiet:false,sprint:false,aim:false,lean:false,grounded:true,stamina:100});lean=0;scopeZoom=4;aimActive=false;
 character:CharacterId='soldier';avatar?:PlayerAvatar;thirdPerson=false;frontView=false;flying=false;lastSpaceTap=0;ping:THREE.Vector3|null=null;pingMarker?:THREE.Group;pingAt=0;characterLoading=false;characterRequest=0;firstPersonEye=new THREE.Vector3();prone=false;
 rockets=new Rockets(this.scene,p=>this.explode(p,ROCKET_RADIUS,900,180,50));
 equipment:Equipment;sound=new Sound();clock=new THREE.Clock();ray=new THREE.Raycaster();
 mode:Mode='campaign';selectedMode:Mode='campaign';active=false;paused=true;finished=false;ready=false;locked=false;qaHold=false;
 elapsed=0;stage=0;health=100;stamina=100;sprintLocked=false;kills=0;medkits=3;collected=new Set<string>();cinematic:Cinematic;
 weapon:WeaponId='deagle';ammo:Record<string,number>={deagle:7,ak:30,bow:1};reserve:Record<string,number>={deagle:70,ak:150,bow:24};
 keys=new Set<string>();yaw=0;pitch=0;vy=0;speed=new THREE.Vector3();aim=false;firing=false;shotCooldown=0;reloadTime=0;footTime=0;
 weather:Weather='sunset';requestedWeather:Weather='sunset';sensitivity=1;baseFov=80;boardSpeed=0;accumulator=0;simTime=0;autosaveTime=0;uiTime=0;fpsTime=0;frames=0;fps=0;
 drones:Drone[]=[];loot:Loot[]=[];effects:Effect[]=[];arrows:Arrow[]=[];extractMesh!:THREE.Group;extractHold=0;toastTimer=0;damageOpacity=0;shake=0;hitTime=0;hitFrom?:{x:number;z:number;t:number};menuTime=0;lastAmmo=-1;lastQuest=-1;
 settingsFromPause=false;mapFromPlay=false;lastWeatherStage=-1;previousPosition=new THREE.Vector3(22,1,194);shadowAnchor=new THREE.Vector3(999,999,999);shadowTime=0;eyeHeight=.72;lookInput=new LookInput();locking=false;
 cls:ClassId='assault';armor=0;loadout:WeaponId[]=['ak','deagle','knife','letter'];
 starting=false;campaign!:Campaign;dialogue=new Dialogue();journal=new Journal();bag=new Inventory();
 coins=0;playerName='新生';crouch=false;pickups:{mesh:THREE.Group;item:ItemId;count?:number;clip?:number}[]=[];/** 物理查询管线是否已跑过至少一次 step；没跑过时 castRay 一律落空。 */physicsWarm=false;previousWeapon?:WeaponId;
 /** 手上拿着的格子：武器格也记在这里，同型号枪才能各自保留弹匣。耗材左键才用。*/
 heldSlot?:number;heldItem?:ItemId;heldProp?:THREE.Group;sprayTime=0;
 startCount=0;
 /** 操场加特林：200 发弹链、过热 30 s、换弹 4 s，靠射速控制。 */
 skate?:SkateCourse;skateDone?:((ok:boolean)=>void);skateView=false;skateToken=0;
 minigunMounted=false;private station=newBelt();
 static readonly MINIGUN=CAMPAIGN_PROPS.minigun;
 /** 可放置的折叠掩体：挡子弹、挡视线、自身有血量。 */
 covers:{mesh:THREE.Mesh;collider:RAPIER.Collider;hp:number}[]=[];
 coverCharges=2;
 private defenseWaves=0;
 static readonly CAMPAIGN_STAGE=-1;
  /** 当前显示的章节号：跨章时清掉旧对话。 */
  questChapter=-1;
 vehicle!:THREE.Group;vehicleCollider?:RAPIER.Collider;vehicleSeat=new THREE.Vector3(31,0,183.5);vehiclePark=new THREE.Vector3(128,.19,153);vehicleChapter=-1;vehicleHood!:THREE.Mesh;vehicleSmoke!:THREE.Group;vehicleSmokePuffs:THREE.Mesh[]=[];vehicleHealth=1000;vehicleDestroyed=false;driving=false;vehicleSpeed=0;vehicleYaw=0;
 heli?:THREE.Group;flarePlaced=false;placedFlare?:THREE.Mesh;heliStage=0;holdTime=0;waveTimer=0;waveCount=0;flareLit=false;
 c4Remaining=0;c4Exploded=false;private c4Warning=-1;
 rescuedNpcIds=new Set<string>();npcCasualties=0;private tugDownIds=new Set<string>();
 /** 蹲/趴真的把胶囊压低：半高由 applyStance 写进 collider，站着仍是 .35。 */
 stance=.35;maxStamina=100;strengthActive=false;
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
   isTalking:()=>this.dialogue.busy,
   flareSignal:()=>this.flareLit||this.lightFlare(),
   hasItem:item=>this.bag.has(item),
   consumeItem:item=>{const i=this.bag.indexOf(item);if(i<0)return false;this.bag.takeAt(i);this.syncLoadout();this.syncSlots();return true;},
   hasLiveNpc:id=>id==='wounded'?!!this.casualty:this.npcs.some(n=>n.id===id&&!n.dead),
   npcInteractable:step=>this.npcInteractable(step),
   extractReady:step=>step.id!=='board'||(this.c4Remaining>0&&this.heliStage===1),
   canInstall:(step)=>{
    const p=this.player.translation();if(Math.abs(p.y-1)>1.3)return false;
    const target=new THREE.Vector3(step.x,.8,step.z),from=this.firstPersonEye.clone(),delta=target.sub(from),distance=delta.length();
    this.ray.set(from,delta.normalize());this.ray.far=Math.max(0,distance-.4);return this.ray.intersectObjects(this.campus.solids,true).length===0;
   },
   plantC4:()=>this.armC4(),
   cancelQte:()=>{this.closeQte(false);this.fireDone=undefined;},
   playerPos:()=>this.player.translation(),
   say:(lines,onDone)=>this.dialogue.say(lines,onDone),
   spawnEnemies:step=>this.spawnCampaignEnemies(step),
   spawnDrops:step=>this.spawnDrops(step),
   remainingEnemies:()=>this.campaignRemaining(),
   giveReward:(reward)=>this.giveReward(reward),
   journalNote:(chapter,note)=>{this.journal.addNote(chapter,note);},
   chapterCard:chapter=>{this.dialogue.cancel();this.questChapter=chapter.index;this.clearNpcs();
   // 换章会清场：常驻 NPC 也要跟着重新摆一遍，否则「一开始就在」的人只出现一次
   this.residentChapter=-1;this.questToken='';
   // Boss 步所在章节换场时不要把刚生成的 Boss 抹掉（跳章测试踩过这个坑）
   if(!chapter.steps.some(step=>step.boss)){this.bossState=undefined;this.bossAI=undefined;this.tigerParts=undefined;showBoss(false);}playChapterCard(chapter.kicker,chapter.title,chapter.place,chapter.intro);},
   objective:(title,hint,extra)=>{setObjective(title,hint,extra);$('quest-count').textContent=`FIELD OBJECTIVE / ${String(this.campaign.stepNumber).padStart(2,'0')}`;},
   startQte:(id,step,done)=>this.openQte(id,step,done),
   installProgress:fraction=>{$('quest-text').textContent=`安装中 · ${Math.round(fraction*100)}%`;},
   stepCompleted:step=>this.recordCampaignStep(step),
   chapterDone:chapter=>{this.journal.addNote(chapter.index+1,`${chapter.title} · 已经走过。`);this.spawnStashes();this.sound.tone(520,.3,.12,780);},
   allDone:()=>this.end(true),
  };
  return host;
 }
 async init(){
  $('loading-text').textContent='正在载入人物、动作与装备…';await Promise.all([loadGameAssets(),warmCivilians()]);
  let preferred:unknown='soldier';try{preferred=localStorage.getItem('minghu-character')??'soldier';}catch{}
  if(!await this.chooseCharacter(isCharacterId(preferred)?preferred:'soldier'))await this.chooseCharacter('soldier');
  this.progress(2);$('loading-text').textContent='正在建立校园与物理世界…';await RAPIER.init();this.physics=new RAPIER.World({x:0,y:-20,z:0});this.physics.timestep=1/60;this.campus=new Campus(this.scene,this.physics);await this.campus.build();this.grass=new GrassField(this.campus,this.campus.lawns,.12,13.5,.115);this.grass.update(22,194,true);
  this.player=this.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(22,1,194));this.collider=this.physics.createCollider(RAPIER.ColliderDesc.capsule(.5,.35).setFriction(.1),this.player);this.controller=this.physics.createCharacterController(.02);this.controller.enableAutostep(.6,.25,true);this.controller.enableSnapToGround(.35);this.controller.setApplyImpulsesToDynamicBodies(true);this.controller.setCharacterMass(75);
  this.progress(3);$('loading-text').textContent='正在布置场景和天气…';this.buildSnow();this.buildRain();this.buildStars();this.buildVehicle();this.buildLoot();this.buildDrones();
  // 六把枪的模型/贴图提前建一遍：AWP 第一次拾取时要现加载资产，会卡半秒到一秒。
  this.prewarmEquipment();
  this.quality(($('quality') as HTMLSelectElement).value);this.setWeather('sunset');this.progress(4);$('loading-text').textContent='正在预编译材质与光照…';await Promise.race([this.renderer.compileAsync(this.scene,this.camera),new Promise(r=>setTimeout(r,20000))]);this.ready=true;$<HTMLProgressElement>('loading-progress').value=5;$('loading').classList.add('hidden');$('start').removeAttribute('disabled');$('start').innerHTML='<b>从南门出发</b><span>→</span>';this.checkSave();
  if(import.meta.env.DEV&&new URLSearchParams(location.search).has('qa'))this.installQA();
  this.renderer.setAnimationLoop(()=>this.frame());
 }
  /** 点击反馈：按压缩放 + 涟漪扩散，让每个按钮都有“按下去”的手感。 */
 /** 预热所有武器模型：第一次建某把枪会现加载资产，开局先各建一遍，捡枪时不再卡帧。 */
 private prewarmEquipment(){
  const ids:WeaponId[]=['deagle','ak','awp','thompson','katana','knife'];
  for(const id of ids){
   try{this.equipment.build(id);}catch{/* 某把枪建模失败不影响别的 */}
  }
  try{this.equipment.build(this.weapon);}catch{/* 回落到当前武器 */}
 }
 installFeel(){
  document.addEventListener('pointerdown',e=>{
   const target=(e.target as HTMLElement).closest('button, .path, .class-card, .inventory-item, .mission-row') as HTMLElement|null;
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
  bindTour();
  const choose=(mode:Mode)=>{
   this.selectedMode=mode;
   for(const m of ['campaign','explore']){
    $('mode-'+m).classList.toggle('active',m===mode);
    $('mode-'+m).setAttribute('aria-pressed',String(m===mode));
   }
   document.body.dataset.mode=mode;
   $('registration').hidden=mode==='explore';$('tour-options').hidden=mode==='campaign';
   this.menuTarget=mode==='campaign'?0:1;
   this.checkSave();
  };
  document.querySelectorAll<HTMLElement>('.path').forEach((path,i)=>{
   path.onmouseenter=path.onfocus=()=>{this.menuTarget=i;};
   path.onmouseleave=path.onblur=()=>{this.menuTarget=this.selectedMode==='campaign'?0:1;};
  });
  $('fullscreen').onclick=async()=>{
   try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
   catch{this.toast('当前窗口不支持全屏');}
  };
  document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'退出全屏':'全屏';});
  document.addEventListener('click',e=>{
   if((e.target as Element).closest('button')){this.sound.init();this.sound.tone(520,.055,.032,670);}
  });
  $('new-run').onclick=()=>{void this.start(false);};
  $('pause-extra').onclick=()=>this.extraPanel();
  $('pause-guide').onclick=()=>{$('pause').classList.add('hidden');$('guide').classList.remove('hidden');};
  for(const id of ['character-select','character-settings'])$(id).onchange=()=>{const value=($<HTMLSelectElement>(id)).value;if(isCharacterId(value))void this.chooseCharacter(value);};
  $('mode-campaign').onclick=()=>choose('campaign');$('mode-explore').onclick=()=>choose('explore');
  $('start').onclick=()=>{if(readSave(this.selectedMode))$<HTMLDialogElement>('restart').showModal();else void this.start(false);};
  $('continue').onclick=()=>this.start(true);
  document.querySelectorAll<HTMLButtonElement>('[data-class]').forEach(b=>b.onclick=()=>{this.pickClass(b.dataset.class as ClassId);});
  $('settings-open').onclick=()=>this.openSettings(false);$('help-open').onclick=()=>$('guide').classList.remove('hidden');$('pause-settings').onclick=()=>this.openSettings(true);
  $('references-open').onclick=()=>$('references').classList.remove('hidden');
  this.installFeel();$<HTMLCanvasElement>('full-map').addEventListener('click',e=>this.mapClick(e));
  document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(b=>b.onclick=()=>this.closeOverlay(b.dataset.close!));
  $('resume').onclick=()=>this.resume();$('save').onclick=()=>this.save();$('quit').onclick=()=>this.home();$('ending-home').onclick=()=>this.home();
  $('slot-bar').addEventListener('click',e=>{
   const slot=(e.target as Element).closest<HTMLElement>('.slot');
   if(slot?.dataset.slot)this.selectSlot(Number(slot.dataset.slot));
  });
  bindSlotWheel(()=>{
   if(!this.bagAccessible||this.paused||!this.locked||this.activeQte||this.tugMatch||this.skate?.active||this.minigunMounted||this.journal.stage)return;
   return {slots:this.bag.items,hand:this.heldSlot??this.weaponSlot(),select:i=>this.selectSlot(i)};
  });
  this.inventory=new FieldPack($('inventory'),{
   close:()=>this.closeOverlay('inventory'),
   select:(i,quick)=>{
    this.selectSlot(i);
    if(quick&&this.heldItem&&['food','heal'].includes(ITEMS[this.heldItem].kind))this.useHeld();
    this.refreshInventory();
   },
   take:i=>{
    const pick=this.pickups[i];
    if(!pick||!this.pickupReachable(pick.mesh))return;
    this.collectPickup(i);
    if(!this.paused||this.finished){$('inventory').classList.add('hidden');return;}
    this.refreshInventory();
   },
   swap:(a,b)=>{
    if(!this.bag.swap(a,b))return;
    if(this.heldSlot===a)this.heldSlot=b;else if(this.heldSlot===b)this.heldSlot=a;
    this.syncSlots();this.refreshInventory();
   },
   drop:i=>{this.dropActive(i);this.refreshInventory();},
  });
  // 通知书：点纸外空白处即收起，避免整层遮罩把鼠标交互吃掉
  $('journal').addEventListener('click',e=>{if(!this.journal.open)return;if((e.target as HTMLElement).closest('.journal-paper'))return;this.closeLetter();});
  $('quality').onchange=()=>this.quality(($('quality') as HTMLSelectElement).value);
  $('weather').onchange=()=>{const w=$<HTMLSelectElement>('weather').value as Weather;if((this.active?this.mode:this.selectedMode)==='explore')$<HTMLSelectElement>('climate').value=w;else this.requestedWeather=w;this.setWeather(w);};
  $('sensitivity').oninput=()=>this.sensitivity=Number(($('sensitivity') as HTMLInputElement).value);
  $('volume').oninput=()=>this.sound.setVolume(Number(($('volume') as HTMLInputElement).value));
  $('fov').oninput=()=>this.baseFov=Number(($('fov') as HTMLInputElement).value);

  document.addEventListener('pointerlockchange',()=>{this.locked=document.pointerLockElement===this.renderer.domElement;if(this.locked)this.lookInput.reset();if(!this.locked&&this.active&&!this.paused&&!this.finished&&!this.locking&&!this.qaHold)this.pause();});
  document.addEventListener('pointerlockerror',()=>{if(this.active&&!this.locking&&!this.qaHold){this.pause();this.toast('鼠标捕获失败，请点击“返回校园”重试。');}});
  document.addEventListener('mousemove',e=>{if(!this.locked||this.paused)return;const movement=this.lookInput.sample(e.movementX,e.movementY);if(!movement)return;const f=.002*this.sensitivity*(this.aimActive?(this.weapon==='awp'?1/this.scopeZoom:.65):1);this.yaw-=movement.x*f;this.pitch=THREE.MathUtils.clamp(this.pitch-movement.y*f,-1.48,1.48);});
  window.addEventListener('keydown',e=>this.keyDown(e));window.addEventListener('keyup',e=>this.keyUp(e));
  this.renderer.domElement.addEventListener('mousedown',e=>{if(this.skate?.active||this.mode==='explore'||!this.active||this.paused||!this.locked)return;if(this.weapon==='katana'&&!this.minigunMounted&&!this.heldItem){
   if(e.button===0&&this.shotCooldown<=0)this.bladeCharge=this.simTime;
   if(e.button===2&&!this.tugMatch)this.dashWithBlade();
   return;
  }if(e.button===0){this.firing=true;if(this.minigunMounted)return;if(this.heldSlot!==undefined&&this.heldItem){this.useHeld();}else this.shoot();}if(e.button===2&&!this.minigunMounted)this.aim=true;});
  window.addEventListener('mouseup',e=>{if(e.button===0){
   this.firing=false;
   if(this.bladeCharge!==undefined){
    const charged=this.simTime-this.bladeCharge>=.65;this.bladeCharge=undefined;
    if(this.active&&!this.paused&&!this.finished&&this.locked&&this.weapon==='katana'){
     if(charged)this.releaseBladeWave();else this.shoot();
    }
   }
  }if(e.button===2)this.aim=false;});window.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',()=>{if(this.active&&!this.paused&&!this.qaHold)this.pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.active&&!this.paused&&!this.qaHold)this.pause();});
  window.addEventListener('resize',()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());});
  window.addEventListener('beforeunload',()=>{if(this.active&&!this.finished)this.save(false);});
 }
  /** X：通知书三态 —— 正面 → 背面批注 → 收起。*/
 toggleLetter(){
  if(!this.active||this.paused||this.driving)return;
  const stage=this.journal.stage;
  this.journal.cycle();
  if(stage===0){
   if(this.weapon!=='letter')this.previousWeapon=this.weapon;
   this.weapon='letter';this.reloadTime=0;this.aim=false;this.firing=false;
   this.avatar?.setWeapon('letter');this.equipment.build('letter');
   // 参观模式没有随身武器，但通知书要出现在手里，这里直接放行可见。
   this.equipment.root.visible=this.mode==='campaign'||this.weapon==='letter';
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
  if(document.querySelector('dialog[open]'))return;
  if(!$('shop').classList.contains('hidden')){
   if(e.repeat&&e.key==='Enter')e.preventDefault();
   if(e.code==='Tab'){
    e.preventDefault();
    const root=$('shop').inert?$('qte-layer'):$('shop');
    const options=Array.from(root.querySelectorAll<HTMLButtonElement>('button:enabled'));
    const current=options.findIndex(b=>b===document.activeElement);
    const next=e.shiftKey?(current<=0?options.length-1:current-1):(current+1)%options.length;
    options[next]?.focus();
    return;
   }
   if(e.code==='Escape'&&!e.repeat){
    if(this.activeQte?.id==='quiz-shop'){this.closeQte(false);this.returnToShop('已退出答题');}
    else this.closeShop();
   }else if(!e.repeat&&this.activeQte?.id==='quiz-shop')this.activeQte.onKey(e.code,true);
   return;
  }
  if(!$('inventory').classList.contains('hidden')){this.inventory.key(e);return;}
  if(e.code==='Escape'&&!e.repeat){
   for(const id of ['guide','settings','references','select']){
    if(!$(id).classList.contains('hidden')){this.closeOverlay(id);return;}
   }
  }
  if(!this.active||this.finished)return;
  if(this.paused&&['settings','guide'].some(id=>!$(id).classList.contains('hidden')))return;
  if(!this.paused&&!e.repeat&&!this.activeQte&&!this.skate?.active&&!this.tugMatch){
   if(e.code===(this.mode==='campaign'?'KeyJ':'KeyO')){this.extraPanel();return;}
   if(this.mode==='campaign'&&e.code==='KeyH'){
    this.questUntil=this.questUntil>this.simTime?0:Infinity;return;
   }
  }
  if(['Tab','Space','KeyM','ControlLeft','ControlRight','AltLeft','KeyE','KeyQ','KeyV','KeyZ','KeyX'].includes(e.code)||e.ctrlKey)e.preventDefault();
  if(e.repeat){if(!this.minigunMounted)this.keys.add(e.code);return;}
  if(e.code==='Escape'){
   // Esc 是最高层：先结束 QTE，再暂停（暂停会顺手收起通知书），暂停中按 Esc 逐层退回
   if(!this.paused&&this.activeQte){this.closeQte(false);this.campaign.cancelQte();return;}
   if(!this.paused){
    // 参观模式里 Esc 先把通知书收回手里，再按一次才暂停（通知书页脚写的就是 Esc 关闭）。
    if(this.mode==='explore'&&this.journal.stage>0){this.closeLetter();return;}
    this.pause();return;
   }
   if(!$('settings').classList.contains('hidden'))this.closeOverlay('settings');
   else if(!$('map').classList.contains('hidden'))this.closeOverlay('map');
   else if(!$('inventory').classList.contains('hidden'))this.closeOverlay('inventory');
   else if(this.journal.stage>0)this.closeLetter();
   else this.resume();
   return;
  }
  if(e.code==='KeyM'){if(!$('map').classList.contains('hidden'))this.closeOverlay('map');else if(!this.paused)this.openMap();return;}
  if(e.code==='Tab'&&this.mode==='campaign'){if(!$('inventory').classList.contains('hidden'))this.closeOverlay('inventory');else if(!this.paused)this.openInventory();return;}
  if(this.paused)return;
  // 对话里只吃 F / 回车：空格留给跳跃，不然一句话没说完人就蹦起来了。
  if(this.dialogue.busy&&['Enter','KeyF','NumpadEnter'].includes(e.code)){this.dialogue.advance();return;}
  if(this.tugMatch&&e.code==='Space'){this.tugMatch.presses++;return;}
  if(this.tugMatch&&['KeyF','KeyZ','ControlLeft','ControlRight','KeyB'].includes(e.code))return;
  if(this.minigunMounted){if(e.code==='KeyF'&&!e.repeat)this.dismountMinigun();return;}
  this.keys.add(e.code);
  if(this.skate?.active){if(e.code==='KeyF'){this.stopSkate(false);return;}if(e.code==='Space'&&this.grounded)this.vy=5.8;return;}
  if(this.activeQte){
   if(this.activeQte.onKey(e.code,true))return;
  }
  // 参观模式也保留 X：掏出录取通知书（看信不接管武器，只借用 equipment 的展示位）。
  if(this.mode==='explore'&&['KeyB','KeyC','KeyG'].includes(e.code))return;
  if(e.code==='KeyZ'){this.setCrouch(!this.crouch);return;}
  if(e.code==='ControlLeft'||e.code==='ControlRight'){this.setProne(!this.prone);return;}
  if(e.code==='KeyX'){this.toggleLetter();return;}
  if(e.code==='KeyB'){this.placeCover();return;}
  if(this.mode==='explore'&&e.code==='KeyN'){
   const next=this.tour.nextStop;
   if(next>=0)this.guideTo(next);else this.openMap();
   return;
  }
  if(e.code==='KeyV'){this.cycleView();return;}
  if(e.code==='KeyC'){this.pickupNearest();return;}
  if(e.code==='KeyG'){this.dropActive();return;}
  if(this.mode==='explore'){if(e.code==='KeyF'){this.tryRelic();return;}if(e.code==='KeyP')$('hud').classList.toggle('photo-hidden');if(e.code==='Space'){const now=performance.now();if(now-this.lastSpaceTap<330){this.toggleFlight();this.lastSpaceTap=0;return;}this.lastSpaceTap=now;}if(e.code==='Space'&&this.controller.computedGrounded()&&!this.flying)this.vy=7;if(e.code==='KeyT'){const next=weatherOrder[(weatherOrder.indexOf(this.weather)+1)%weatherOrder.length];this.setWeather(next);($('weather') as HTMLSelectElement).value=next;$('weather-label').textContent=weatherNames[next];this.toast(`天气：${weatherNames[next]}`);}return;}
  // 装备格10 格：1  直接选，0 选第 10 格。
  const slot=/^Digit([0-9])$/.exec(e.code);
  if(slot){if(this.mode==='campaign')this.selectSlot(Number(slot[1])===0?9:Number(slot[1])-1);return;}
  if(e.code==='KeyR')this.reload();
  // F：交互（拾取 / 对话 / 上车 / 灭火 / 安装）。
  if(e.code==='KeyF'){this.interact();return;}
  // T：狙击倍率在 4×/8× 之间切换（战役里 T 不再兼职换天气）。
  if(e.code==='KeyT'&&this.weapon==='awp'&&this.aimActive){this.scopeZoom=this.scopeZoom===4?8:4;this.sound.tone(360,.05,.05);this.toast(`瞄准镜 ${this.scopeZoom}×`);return;}
  if(e.code==='Space'&&this.controller.computedGrounded()){this.vy=7;this.sound.noise(.1,.07,600);}
 }
 keyUp(e:KeyboardEvent){
  this.keys.delete(e.code);
  this.activeQte?.onKey(e.code,false);
  if(e.code==='KeyF'&&this.mode==='campaign'){
   if(this.active&&this.campaign.stepDef?.kind==='install'&&this.campaign.stepProgressSeconds>0)this.toast('已中断 · 按住 F 直至完成');
   this.campaign.releaseHold();
  }
 }
 /** 匍匐：Z 切换；空中、驾驶时不可进入，起身时清掉蹲姿。 */
 setProne(value:boolean){
  const next=value&&this.grounded&&!this.driving&&!this.paused;
  if(next===this.prone)return;
  this.prone=next;
  this.applyStance();
  if(next){this.sound.noise(.14,.05,300);this.toast('匍匐前进 · Ctrl 起身');}
  else this.toast('起身');
 }
 /** 蹲下：Z 切换（原来是按住 C，C 现在归拾取）。 */
 setCrouch(value:boolean){
  const next=value&&this.grounded&&!this.driving&&!this.paused&&!this.prone;
  if(next===this.crouch)return;
  this.crouch=next;
  this.applyStance();
  if(next)this.toast('蹲下 · Z 起身');
 }
 /** 蹲/趴要真的矮下去：光把相机压下来只改了视角，人还是站着。
  *  能钻的洞、能过的窗、被打中的体积都不对。这里直接改玩家胶囊的半高，
  *  胶囊中心跟着下移，脚下位置保持不变，所以不会浮空也不会陷进地面。 */
 private stanceHalf(){return this.prone?.08:this.crouch?.26:.35;}
 /** 胶囊半径固定 .5：脚到胶囊中心 = 半径 + 半高，站立时仍是原来的 .85。 */
 footOffset(){return .5+this.stanceHalf();}
 private applyStance(){
  const target=this.stanceHalf();this.stance=target;
  try{(this.collider as unknown as {setHalfHeight:(h:number)=>void}).setHalfHeight(target);}catch{}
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
   for(const select of ['character-select','character-settings'])$<HTMLSelectElement>(select).value=id;
   for(const status of ['character-status','character-settings-status'])$(status).textContent=`${CHARACTERS[id].name} · 参观模式按 V 切换视角。`;
   try{localStorage.setItem('minghu-character',id);}catch{}return true;
  }catch(error){console.error('Character load failed',error);for(const status of ['character-status','character-settings-status'])$(status).textContent='角色载入失败，请重试或选择其他角色。';for(const select of ['character-select','character-settings'])$<HTMLSelectElement>(select).value=this.character;return false;}
  finally{if(request===this.characterRequest){this.characterLoading=false;document.querySelectorAll<HTMLButtonElement>('[data-class]').forEach(b=>b.disabled=false);}}
 }
 get firingMuzzle(){return (this.thirdPerson||this.frontView)&&!this.aim&&this.avatar?this.avatar.muzzle.getWorldPosition(new THREE.Vector3()):this.equipment.muzzleWorld;}
 updateAvatar(dt:number){
  if(this.heldProp)this.heldProp.visible=!this.minigunMounted&&this.active&&this.mode==='campaign'&&!this.finished&&!this.driving&&this.weapon==='fists'&&!this.thirdPerson&&!this.frontView;
  this.firstPersonEye.copy(this.camera.position);const avatar=this.avatar;if(!avatar)return;
  const third=this.thirdPerson&&!this.aim&&!this.driving;
  const front=this.frontView&&!this.thirdPerson&&!this.driving;
  avatar.root.visible=(third||front)&&this.active&&!this.finished;
  if(avatar.root.visible){
   const feet=avatar.root.position;
   if(this.mode==='explore'){
    // Match the camera's physics interpolation, then account for the visible paving above the collider.
    feet.copy(this.previousPosition).lerp(this.player.translation(),this.accumulator*60);
    feet.y-=this.collider.halfHeight()+this.collider.radius();
    if(!this.flying){
     this.feedbackRay.set(new THREE.Vector3(feet.x,feet.y+.48,feet.z),new THREE.Vector3(0,-1,0));
     this.feedbackRay.far=.48;
     const floor=this.feedbackRay.intersectObjects(this.campus.groundSurfaces,false)[0];
     if(floor)feet.y=floor.point.y;
    }
    avatar.root.rotation.y=this.yaw;
    avatar.root.visible=frameVisitor(this.camera,feet,CHARACTERS[avatar.id].height,this.yaw,this.pitch,front,
     this.crouch,this.prone,(...args)=>this.sceneClearance(...args));
   }else{
    const p=this.player.translation();
    feet.set(p.x,p.y-this.footOffset()-(this.prone?.02:0)+(this.skate?.active?.16:0),p.z);
    avatar.root.rotation.y=this.skate?.active?Math.PI:this.yaw+Math.PI;
   }
  }
  if(avatar.root.visible)avatar.update(dt,{speed:this.speed.length(),crouch:this.crouch&&!this.prone,prone:this.prone,aim:this.aim,airborne:!this.grounded,attack:this.shotCooldown/WEAPONS[this.weapon].interval,reload:this.reloadTime>0?1-this.reloadTime/WEAPONS[this.weapon].reload:0,armed:this.mode==='campaign'&&!this.skate?.active,skate:!!this.skate?.active,time:this.simTime});
  this.equipment.root.visible=!this.minigunMounted&&!this.skate?.active&&(this.mode==='campaign'||this.weapon==='letter')&&this.weapon!=='fists'&&!this.driving&&!third&&!front;
  if(this.mode==='campaign'&&third){
   const offset=new THREE.Vector3(this.prone?.35:.55,this.prone?1.15:.35,this.prone?4.6:3.1).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);
   const length=offset.length(),room=this.sceneClearance(this.camera.position,offset,length,.25);
   this.camera.position.addScaledVector(offset.normalize(),Math.max(2.1,room));
   if(room<.6)avatar.root.visible=false;
  }
 }
 private recordElimination(d:Drone,source:string){
  const boss=this.bossState&&this.drones[this.bossState.index]===d;
  const label=boss?this.campaign.stepDef.boss?.name??'首领':d.melee?'近战守卫':'敌方单位';
  this.feed.show(label,source,++this.kills);
  this.sound.tone(290,.14,.09,145);
 }
  explode(point:THREE.Vector3,radius=ROCKET_RADIUS,peak=900,impulse=180,selfDamage?:number){
  this.sound.noise(.65,.8,450,'lowpass');this.sound.tone(60,.5,.45,30);this.impact(point);
   const visible=(target:THREE.Vector3)=>{const delta=target.clone().sub(point),distance=delta.length();if(distance<.1)return true;const direction=delta.normalize();this.ray.set(point.clone().addScaledVector(direction,.08),direction);this.ray.far=Math.max(0,distance-.16);return !this.ray.intersectObjects(this.campus.solidIndex.query(point,target,.12),true).length;};
  for(const d of this.drones){if(d.ally||d.health<=0||!d.mesh.visible)continue;const target=d.mesh.position.clone().add(new THREE.Vector3(0,.9,0)),distance=point.distanceTo(target);if(distance>=radius)continue;const damage=explosionDamage(distance,!visible(target),radius,peak);if(damage<=0)continue;d.health=Math.max(0,d.health-damage);d.hit=.25;this.hitTime=.16;if(d.health===0){d.dead=.001;this.recordElimination(d,'爆炸');}}
   if(this.vehicle.visible&&!this.vehicleDestroyed){const target=this.vehicle.position.clone().add(new THREE.Vector3(0,1,0)),distance=point.distanceTo(target);if(distance<radius&&visible(target))this.damageVehicle(explosionDamage(distance,false,radius,peak));}
   const player=this.firstPersonEye.clone(),distance=point.distanceTo(player);
   const hurtSelf=selfDamage===undefined?explosionDamage(distance,!visible(player),radius,peak)*.5:(distance<radius&&visible(player)?selfDamage:0);
   if(hurtSelf>0){this.health=Math.max(0,this.health-hurtSelf);this.damageOpacity=.5;if(this.health<=0)this.end(false);}
  for(const item of this.campus.bodies){const p=item.body.translation(),delta=new THREE.Vector3(p.x,p.y,p.z).sub(point),distance=delta.length();if(distance<radius&&visible(new THREE.Vector3(p.x,p.y,p.z))){delta.normalize().multiplyScalar((1-distance/radius)*impulse);item.body.applyImpulse({x:delta.x,y:Math.max(8,delta.y),z:delta.z},true);}}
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
  if(!this.thirdPerson&&!this.frontView){this.frontView=true;this.toast('第二人称 · 正面跟随');}
  else if(this.frontView){this.frontView=false;this.thirdPerson=true;this.toast('第三人称 · 背后跟随');}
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
  if(this.mode==='campaign'){this.togglePing(x,z);this.drawMap(canvas,true);return;}
  let nearest=-1,best=16;
  for(const i of this.tour.mapIds){
   const d=Math.hypot((stops[i].x-x)*canvas.width/490,(stops[i].z-z)*canvas.height/605);
   if(d<best){best=d;nearest=i;}
  }
  if(nearest>=0){$('stops').querySelector<HTMLButtonElement>('[data-id="'+nearest+'"]')?.click();return;}
  this.tour.navigate(-1);this.flying=false;this.teleportTo(x,z);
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
  const kit=KITS[id];this.loadout=[...(kit.primary?[kit.primary]:[]),kit.sidearm,kit.melee,...(['butterfly','thompson','m72'] as WeaponId[]).filter(hasAsset)];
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
   const data=JSON.parse(raw) as CampaignSaveData;
   if(typeof data.chapter!=='number')return false;
   if(data.name){this.playerName=data.name;this.journal.setPlayerName(data.name);}
   if(Array.isArray(data.bag))this.bag.load({slots:data.bag});else if(data.bag&&Array.isArray(data.bag.slots))this.bag.load(data.bag);
   if(data.reserve&&typeof data.reserve==='object')this.reserve={...this.reserve,...data.reserve};
   if(data.weapon&&Object.hasOwn(WEAPONS,data.weapon))this.weapon=data.weapon;
   if(Number.isInteger(data.heldSlot)&&data.heldSlot!>=0&&data.heldSlot!<SLOTS)this.heldSlot=data.heldSlot;
   this.coins=data.coins??0;setCoins(this.coins);
   this.strengthActive=!!data.strengthActive;this.maxStamina=this.strengthActive?500:100;
   this.flareLit=!!data.flareLit;this.flarePlaced=!!data.flarePlaced;this.syncPlacedFlare();
   this.c4Remaining=Number.isFinite(data.c4Remaining)?Math.max(0,Math.min(300,data.c4Remaining!)):0;
   this.c4Exploded=false;this.c4Warning=-1;setC4Armed(this.c4Remaining>0&&!this.c4Exploded);
   this.relicTaken=!!data.relicTaken;this.coverCharges=Number.isSafeInteger(data.coverCharges)?Math.max(0,data.coverCharges!):2;
   this.rescuedNpcIds=new Set(Array.isArray(data.rescuedNpcIds)?data.rescuedNpcIds.filter(id=>typeof id==='string'):[]);
   this.npcCasualties=Number.isInteger(data.npcCasualties)?Math.max(0,data.npcCasualties!):0;
   this.tugDownIds=new Set(Array.isArray(data.tugDownIds)?data.tugDownIds.filter(id=>Game.TUG_IDS.includes(id)):[]);
   if(typeof data.health==='number')this.health=data.health;
   if(data.position){
    // 旧商店门口位于南移后的楼内，将这部分存档放回新门前。
    const {x,z}=data.position;
    const pos=data.chapter===11&&Math.abs(x+168)<9&&z>=-91&&z<=-80?{x:-168,y:1,z:-72}:data.position;
    this.player.setTranslation(pos,true);this.player.setNextKinematicTranslation(pos);
   }
   if(typeof data.yaw==='number')this.yaw=data.yaw;
   if(typeof data.pitch==='number')this.pitch=data.pitch;
   this.journal.setNotes(data.notes??[]);
   // 旧第六章按「宿管、灭火、食苑、学长」保存数字下标。
   const legacySupply=data.chapter===6&&!data.stepId;
   const legacyTug=data.chapter===8&&(data.stepId==='lighter'||data.stepId==='tug'||(!data.stepId&&(data.step??0)<2));
   const litSignal=data.chapter===13&&this.flareLit&&(data.stepId==='signal'||(!data.stepId&&!data.step));
   const stepId=litSignal?'defend':legacyTug?'tug':legacySupply?['food','fire','food','quiz'][data.step??0]:data.stepId;
   this.campaign.restore({chapter:data.chapter,step:data.step??0,stepId,legacyFireCompleted:data.legacyFireCompleted||(legacySupply&&data.step===2),notes:data.notes,time:data.time,stepTime:data.stepTime,install:data.install});
   this.vehicleHealth=Number.isFinite(data.vehicleHealth)?THREE.MathUtils.clamp(data.vehicleHealth!,0,1000):1000;
   this.vehicleDestroyed=!!data.vehicleDestroyed||this.vehicleHealth<=0;
   this.vehicleSmoke.visible=!this.vehicleDestroyed&&this.vehicleHealth<=100;
   this.setVehicleWreckAppearance(this.vehicleDestroyed);
   if(data.vehiclePosition&&[data.vehiclePosition.x,data.vehiclePosition.y,data.vehiclePosition.z].every(Number.isFinite)&&Number.isInteger(data.vehicleChapter)&&data.vehicleChapter!>=0){
    this.vehicleChapter=data.vehicleChapter!;this.vehicle.position.copy(data.vehiclePosition);this.vehicleYaw=Number.isFinite(data.vehicleYaw)?data.vehicleYaw!:0;this.vehicle.rotation.y=this.vehicleYaw;
   }
   this.restoreCampaignRuntime(data);
   if(!this.relicTaken)for(const [slot,item] of this.bag.items.entries())if(item==='katana')this.bag.removeAt(slot);
   const waitingForTug=this.campaign.chapter===8&&this.campaign.stepDef.id==='tug';
   if(waitingForTug)for(const [i,item] of this.bag.items.entries())if(item==='lighter')this.bag.takeAt(i);
   // 只和恢复步骤时预先生成的物资逐件配对。相邻的同款购买物都应保留。
   const spawned=this.pickups.slice();
   for(const pick of data.pickups??[]){
    if((waitingForTug&&pick.item==='lighter')||(pick.item==='katana'&&!this.relicTaken)||!Object.hasOwn(ITEMS,pick.item)||!Number.isFinite(pick.x)||!Number.isFinite(pick.z))continue;
    const match=spawned.findIndex(p=>p.item===pick.item&&Math.hypot(p.mesh.position.x-pick.x,p.mesh.position.z-pick.z)<1.2);
    if(match>=0)spawned.splice(match,1);
    else this.spawnPickup(pick.item,pick.x,pick.z,pick.count,pick.clip);
   }
   for(const cover of (data.covers??[]).slice(0,20))if([cover.x,cover.z,cover.rot,cover.hp].every(Number.isFinite))this.addCover(cover.x,cover.z,cover.rot,Math.max(1,cover.hp));
   this.recoverLegacyCampaignItems(data);
   return true;
  }catch{return false;}
 }
 private restoreCampaignRuntime(data:CampaignSaveData){
  if(Array.isArray(data.campaignUnits)){
   let pool=this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE);
   for(let i=0;i<Math.min(256,data.campaignUnits.length);i++){
    const saved=data.campaignUnits[i];
    if(!saved||!['rifle','sniper','pistol','melee'].includes(saved.kind)||![saved.health,saved.dead,saved.cooldown,saved.fire,saved.speed,saved.stuck,saved.phase,saved.aimBlend,saved.position?.x,saved.position?.y,saved.position?.z,saved.home?.x,saved.home?.y,saved.home?.z].every(Number.isFinite))continue;
    let unit=pool[i];
    if(!unit||unit.kind!==saved.kind){unit=this.campaignDrone(i,saved.kind);pool=this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE);}
    unit.health=Math.max(0,saved.health);unit.dead=Math.max(0,saved.dead);unit.mesh.visible=!!saved.visible;
    // 旧夺车存档的守卫守在如今的田地里，沿用新车场生成点并保留伤亡。
    const movedParkingLot=data.chapter===4&&this.campaign.stepDef.id==='clear'&&!data.stepId;
    const movedC4Guards=data.chapter===12&&this.campaign.stepDef.id==='go'&&saved.position.z>-199;
    if(!movedParkingLot&&!movedC4Guards){
     unit.mesh.position.set(saved.position.x,saved.position.y,saved.position.z);
     unit.home.set(saved.home.x,saved.home.y,saved.home.z);
    }
    unit.cooldown=Math.max(0,saved.cooldown);unit.fire=Math.max(0,saved.fire);unit.speed=saved.speed;unit.stuck=Math.max(0,saved.stuck);unit.phase=saved.phase;unit.aimBlend=Math.max(0,Math.min(1,saved.aimBlend));
    if(unit.distant)unit.distant.visible=false;
   }
  }
  if(data.bossAI&&['idle','telegraph','leap','stagger','slam'].includes(data.bossAI.mode)&&[data.bossAI.t,data.bossAI.phase,data.bossAI.from?.x,data.bossAI.from?.y,data.bossAI.from?.z,data.bossAI.to?.x,data.bossAI.to?.y,data.bossAI.to?.z].every(Number.isFinite)){
   this.bossAI={mode:data.bossAI.mode,t:data.bossAI.t,phase:data.bossAI.phase,from:new THREE.Vector3(data.bossAI.from.x,data.bossAI.from.y,data.bossAI.from.z),to:new THREE.Vector3(data.bossAI.to.x,data.bossAI.to.y,data.bossAI.to.z)};
  }
  this.defenseWaves=Number.isInteger(data.defenseWaves)?THREE.MathUtils.clamp(data.defenseWaves!,0,25):Math.min(25,Math.ceil(this.campaign.stepProgressSeconds/4));
  this.pendingFireHeat=Array.isArray(data.fireHeat)?data.fireHeat.slice(0,32).map(v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:1))):undefined;
 }
 /** 老版存档可能已越过关键物资步骤，但当时没有保存地面掉落。读档时补齐必需物资，避免旧进度被新规则锁死。 */
 private recoverLegacyCampaignItems(data:CampaignSaveData){
  const chapter=this.campaign.chapter,step=data.step??0;
  const recover=(item:ItemId)=>{
   if(this.bag.has(item))return;
   const active=this.campaign.stepDef;
   if(active.kind==='pickup'&&active.item===item&&this.pickups.some(p=>p.item===item))return;
   for(let i=this.pickups.length-1;i>=0;i--)if(this.pickups[i].item===item){this.scene.remove(this.pickups[i].mesh);this.pickups.splice(i,1);}
   this.grantItem(item);
  };
  if(chapter>=3&&chapter<=5)recover('key-car');
  if(chapter>=12&&chapter<=13&&this.c4Remaining<=0){
   // 旧版允许起爆后登机。没有有效倒计时的存档从安装步骤重试。
   this.flarePlaced=false;this.flareLit=false;this.syncPlacedFlare();
   this.defenseWaves=0;
   recover('c4');
   if(chapter>12||(chapter===12&&step>=2)){
    this.campaign.restore({chapter:12,step:1,notes:data.notes,time:data.time});
    this.toast('旧存档缺少 C4 起爆记录 · 已恢复到安装步骤');
   }
  }
  if(!this.flareLit&&((chapter===8&&this.campaign.stepDef.id==='list')||(chapter>8&&chapter<=13)))recover('lighter');
  if(chapter>=8&&chapter<=13&&!this.flareLit&&!this.flarePlaced)recover('flare');
  const current=this.campaign.stepDef;
  if(current.kind==='pickup'&&current.item&&this.bag.has(current.item))this.campaign.completePickup(current.item);
 }
 writeCampaignSave(){
  const p=this.player.translation();
  const campaignUnits=this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE).map(d=>({kind:d.kind??'rifle',health:d.health,dead:d.dead,visible:d.mesh.visible,position:{x:d.mesh.position.x,y:d.mesh.position.y,z:d.mesh.position.z},home:{x:d.home.x,y:d.home.y,z:d.home.z},cooldown:d.cooldown,fire:d.fire,speed:d.speed,stuck:d.stuck,phase:d.phase,aimBlend:d.aimBlend}));
  const bossAI=this.bossAI?{mode:this.bossAI.mode,t:this.bossAI.t,from:{x:this.bossAI.from.x,y:this.bossAI.from.y,z:this.bossAI.from.z},to:{x:this.bossAI.to.x,y:this.bossAI.to.y,z:this.bossAI.to.z},phase:this.bossAI.phase}:undefined;
  const vp=this.vehicle.position;
  const data={name:this.playerName,...this.campaign.snapshot(),bag:this.bag.toJSON(),reserve:{...this.reserve},weapon:this.weapon,heldSlot:this.heldSlot,coins:this.coins,health:this.health,position:{x:p.x,y:p.y,z:p.z},yaw:this.yaw,pitch:this.pitch,elapsed:this.elapsed,strengthActive:this.strengthActive,flareLit:this.flareLit,flarePlaced:this.flarePlaced,c4Remaining:this.c4Remaining,c4Exploded:this.c4Exploded,relicTaken:this.relicTaken,coverCharges:this.coverCharges,vehicleHealth:this.vehicleHealth,vehicleDestroyed:this.vehicleDestroyed,vehiclePosition:this.vehicleChapter>=0?{x:vp.x,y:vp.y,z:vp.z}:undefined,vehicleYaw:this.vehicleYaw,vehicleChapter:this.vehicleChapter,covers:this.covers.map(v=>({x:v.mesh.position.x,z:v.mesh.position.z,rot:v.mesh.rotation.y,hp:v.hp})),rescuedNpcIds:[...this.rescuedNpcIds],npcCasualties:this.npcCasualties,tugDownIds:[...this.tugDownIds],pickups:this.pickups.map(v=>({item:v.item,x:v.mesh.position.x,z:v.mesh.position.z,count:v.count??1,clip:v.clip??0})),campaignUnits,bossAI,defenseWaves:this.defenseWaves,fireHeat:this.fire?.snapshot()};
  try{localStorage.setItem(CAMPAIGN_KEY,JSON.stringify(data));}catch{}
 }
 /** 当前开火用的背包格：优先 heldSlot，否则找第一把同型号枪。 */
 weaponSlot(){
  if(this.heldSlot!==undefined){
   const id=this.bag.at(this.heldSlot);
   if(id&&ITEMS[id].weapon===this.weapon)return this.heldSlot;
  }
  return this.bag.items.findIndex(id=>!!id&&ITEMS[id].weapon===this.weapon);
 }
 clipAmmo(){
  const slot=this.weaponSlot();
  if(slot>=0)return this.bag.clipAt(slot);
  return this.ammo[this.weapon]??0;
 }
 setClipAmmo(n:number){
  const slot=this.weaponSlot();
  if(slot>=0)this.bag.setClip(slot,n);
  this.ammo[this.weapon]=Math.max(0,Math.round(n));
 }
 syncLoadout(){
  const weapons=this.bag.items.map(id=>id?ITEMS[id].weapon:undefined).filter((w):w is WeaponId=>!!w);
  this.loadout=[...new Set(weapons),'letter'];
  if(!this.loadout.includes(this.weapon)&&this.weapon!=='fists'){
   this.weapon=weapons[0]??'fists';this.reloadTime=0;
   this.equipment.root.visible=this.weapon!=='fists';
   const slot=this.bag.items.findIndex(id=>!!id&&ITEMS[id].weapon===this.weapon);
   if(slot>=0)this.heldSlot=slot;
   this.avatar?.setWeapon(this.weapon);this.equipment.build(this.weapon);
  }
  const live=this.weaponSlot();
  if(live>=0)this.ammo[this.weapon]=this.bag.clipAt(live);
 }
 syncSlots(){
  const items=this.bag.items;
  // 选中格优先看 heldSlot：拿着急救包时，那一格要亮着，而不是整排都没选中。
  const activeIndex=this.heldSlot!==undefined?this.heldSlot:items.findIndex(id=>!!id&&!!ITEMS[id].weapon&&ITEMS[id].weapon===this.weapon);
  renderSlots(items.map((id,i)=>({name:id?ITEMS[id].name:'',count:this.bag.countAt(i),empty:!id,active:i===activeIndex})));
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
  const blocker=ray.intersectObjects(this.campus.solids,true)[0];
  if(blocker&&blocker.distance+.08<hit.distance)return -1;
  let node:THREE.Object3D|null=hit.object;
  while(node&&!meshes.includes(node as THREE.Group))node=node.parent;
  return node?meshes.indexOf(node as THREE.Group):-1;
 }
 /** C：先捡准星指着的，指不到就捡脚下最近的。 */
 pickupNearest(){
   if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  const p=this.player.translation();let best=this.aimedPickup(),dist=3.6;
  if(best>=0&&!this.pickupReachable(this.pickups[best].mesh,5.2))best=-1;
  if(best>=0)dist=Math.hypot(this.pickups[best].mesh.position.x-p.x,this.pickups[best].mesh.position.z-p.z);
  if(best<0)this.pickups.forEach((pick,i)=>{
   if(!this.pickupReachable(pick.mesh))return;
   const d=Math.hypot(pick.mesh.position.x-p.x,pick.mesh.position.z-p.z);
   if(d<dist){dist=d;best=i;}
  });
  if(best<0){this.toast('附近没有东西可捡。');return;}
  this.collectPickup(best);
 }
 private collectPickup(best:number){
  const pick=this.pickups[best];
  const def=ITEMS[pick.item];
  const n=Math.max(1,pick.count??1);
  if(pick.item==='cover'||def.ammo){
   if(def.ammo){
    this.reserve[def.ammo.id]=(this.reserve[def.ammo.id]??0)+def.ammo.n*n;
    this.toast(`${def.name}${n>1?` ×${n}`:''} · 备弹 ${this.reserve[def.ammo.id]}`);
   }else{
    this.coverCharges+=n;
    this.toast(`折叠掩体 +${n} · 按 B 放置（剩余 ${this.coverCharges}）`);
   }
   this.scene.remove(pick.mesh);this.pickups.splice(best,1);
   this.sound.tone(760,.08,.07,940);
   this.syncSlots();this.campaign.completePickup(pick.item);
   return;
  }
  let slot=-1;
  for(let i=0;i<n;i++){
   slot=this.bag.add(pick.item,{clip:i===0?(pick.clip??0):0});
   if(slot<0)break;
  }
  if(slot<0){this.toast('十个格子都满了 · 按 G 丢掉一件再来。');return;}
  this.scene.remove(pick.mesh);this.pickups.splice(best,1);
  this.sound.tone(680,.1,.09,900);
  this.toast(`拾取：${ITEMS[pick.item].name}`);
  this.syncLoadout();this.syncSlots();this.campaign.completePickup(pick.item);
  const weapon=ITEMS[pick.item].weapon;
  if(weapon){this.heldSlot=slot;this.heldItem=undefined;this.clearHeldProp();this.switchWeapon(weapon);}
 }
 private pickupReachable(mesh:Pick<THREE.Object3D,'position'>,maxDistance=4.2){
  const p=this.player.translation(),from=this.camera.position.clone();
  const target=mesh.position.clone().add(new THREE.Vector3(0,.18,0));
  const delta=target.sub(from),distance=delta.length();
  if(distance>maxDistance||Math.abs(mesh.position.y-(p.y+.2))>2.2)return false;
  const direction=delta.normalize();
  return this.sceneClearance(from,direction,Math.max(0,distance-.12),.06)>=distance-.25;
 }
 /** G：丢掉手上这一格。 */
 private get bagAccessible(){
  return this.mode==='campaign'&&this.active&&!this.finished&&!this.driving&&(!this.paused||!$('inventory').classList.contains('hidden'));
 }
 dropActive(requested?:number){
  if(!this.bagAccessible)return;
  // 手上正拿着东西就丢拿着的；否则丢当前武器那一格
  const index=requested??this.heldSlot??this.weaponSlot();
  if(index<0){this.toast('这一格不能丢。');return;}
  const holding=this.bag.at(index);
  if(!holding||!ITEMS[holding].droppable){this.toast('这一格不能丢。');return;}
  const count=this.bag.countAt(index);
  const clip=this.bag.clipAt(index);
  const id=this.bag.removeAt(index);
  if(!id){this.toast('这一格不能丢。');return;}
  if(this.heldSlot===index){this.heldSlot=undefined;this.heldItem=undefined;this.clearHeldProp();}
  const p=this.player.translation();
  const forward=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw)).multiplyScalar(1.1);
  this.spawnPickup(id,p.x+forward.x,p.z+forward.z,count,ITEMS[id].kind==='weapon'?clip:0);
  this.toast(`丢弃：${ITEMS[id].name}`);
  this.syncLoadout();this.syncSlots();
 }
 spawnPickup(item:ItemId,x:number,z:number,count=1,clip=0){
  const def=ITEMS[item];
  const group=new THREE.Group();
  const color=def.kind==='weapon'?'#8fa89a':def.kind==='food'?'#c79a5a':def.kind==='heal'?'#cfdcc4':def.kind==='ammo'?'#b7c3a3':'#d8c489';
  const body=new THREE.Mesh(new THREE.BoxGeometry(.42,.2,.3),new THREE.MeshStandardMaterial({color,roughness:.55,metalness:.25,emissive:new THREE.Color(color).multiplyScalar(.18)}));
  body.name='pickup-placeholder';
  body.position.y=.16;body.castShadow=true;body.visible=false;group.add(body);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.34,.38,24),new THREE.MeshBasicMaterial({color:'#e6f0cf',side:THREE.DoubleSide,transparent:true,opacity:.55}));
  ring.rotation.x=-Math.PI/2;ring.position.y=.02;group.add(ring);
  // 掉落物要贴着脚下的实际地面：行政楼铺了瓷砖、武器库地板又抬过一次，
  // 写死 y=0 会让东西整个埋进楼板里（看见提示却看不见东西）。
  // 万一落点正好在墙里/楼板里，就按 freeSpot 找一个最近的空地，东西不会「凭空消失」。
  let px=x,pz=z;
  if(this.buried(new THREE.Vector3(x,this.player.translation().y,z))){const spot=this.freeSpot(x,z);px=spot.x;pz=spot.z;}
  const groundY=this.dropHeight(px,pz)+.12;
  group.position.set(px,groundY,pz);
  group.userData.baseY=groundY;
  // 读档时物资在首帧物理 step 之前就生成了，那会儿 Rapier 查询管线还是空的，
  // dropHeight 的射线全部落空、退回 y=0，东西于是陷进楼板。打上标记，等第一帧物理跑完再贴一次地。
  group.userData.needsGroundY=true;
  this.scene.add(group);
  this.pickups.push({mesh:group,item,count:Math.max(1,count),clip:ITEMS[item].kind==='weapon'?Math.max(0,Math.round(clip)):0});
  // 有模型的物品使用实物模型；缺少资源时才显示占位块。
  dressPickup(group,item);
 }
  /**
   * 把「生成时还没跑过物理」的掉落物重新贴一次地。
   * 读档路径（readCampaignSave）在玩家已放好、还没 step 的时候就 spawnPickup，
   * 那时 castRay 拿不到可用的查询管线，dropHeight 只能返回 0，物资会陷进地砖；
   * 这里等 update() 里第一帧 movement() 跑完（物理 step 已刷新管线）再补算一次。
   */
  settlePickups(){
   if(!this.physicsWarm)return;
   for(const pick of this.pickups){
    if(!pick.mesh.userData.needsGroundY)continue;
    const groundY=this.dropHeight(pick.mesh.position.x,pick.mesh.position.z)+.12;
    pick.mesh.userData.baseY=groundY;
    pick.mesh.userData.needsGroundY=false;
    pick.mesh.position.y=groundY;
   }
  }
 spawnDrops(step:StepDef){
  for(const drop of step.drops??[]){
   // 同一件东西地上已经有了就不再刷：小刀这类只该给一次
   const dup=this.pickups.some(p=>p.item===drop.item&&Math.hypot(p.mesh.position.x-drop.x,p.mesh.position.z-drop.z)<2.5);
   if(!dup)this.spawnPickup(drop.item,drop.x,drop.z,drop.count);
  }
 }
 /**
 * 五处储物点：缺的补回来（已经有一件的就不重复刷）。
 * 摆法改成「一圈散落」：按黄金角铺开、间距 ≥1.15 m，不再排成一条挤在一起的队列。
 * 只有「这一关已经走完」的储物点才刷（stash.from 门槛），关卡奖励不提前出现。
 */
 spawnStashes(){
  const chapter=this.campaign?.chapter??0;
  for(const stash of STASHES){
   if((stash.from??0)>chapter)continue;
   const near=this.pickups.filter(p=>Math.hypot(p.mesh.position.x-stash.x,p.mesh.position.z-stash.z)<7).map(p=>p.item);
   const placed=new Map<string,number>();
   stash.items.forEach((item,index)=>{
    const have=near.filter(i=>i===item).length;
    const want=(placed.get(item)??0)+1;
    placed.set(item,want);
    // 已经有同样多的就是重进同一关，不再重复刷；缺几件补几件
    if(have>=want)return;
    const {x,z}=scatterSpot(stash.x,stash.z,index);
    this.spawnPickup(item,x,z);
    near.push(item);
   });
  }
 }
 /** 彻底清场：所有敌人都收掉（连带Boss、待出场队列、巡逻队），死亡重来时不会新旧叠在一起。*/
 resetCampaignField(){
  for(const d of this.drones){
   if(d.stage!==Game.CAMPAIGN_STAGE)continue;
   d.health=0;d.mesh.visible=false;d.dead=0;d.fire=0;d.aimBlend=0;d.speed=0;d.stuck=0;d.cooldown=1.6;d.ally=false;
  }
  this.hiddenSpawns=[];
  this.stepEnemyTotal=0;
  this.bossState=undefined;this.bossAI=undefined;
  if(this.tigerParts){this.tigerParts.root.parent?.remove(this.tigerParts.root);this.tigerParts=undefined;}
  showBoss(false);
  this.clearFire();
 }
 private clearPickupWorld(){
  for(const pick of this.pickups)this.scene.remove(pick.mesh);
  this.pickups.length=0;
 }
 private clearCovers(){
  for(const cover of this.covers){
   this.scene.remove(cover.mesh);this.physics.removeCollider(cover.collider,true);
   const i=this.campus.solids.indexOf(cover.mesh);if(i>=0)this.campus.solids.splice(i,1);
   this.campus.solidIndex.removeDynamic(cover.mesh);
  }
  this.covers.length=0;
 }
 private resetCampaignSession(){
  this.bladeCharge=undefined;this.dashRemaining=0;this.closeQte(false);this.campaign.cancelQte();this.fireDone=undefined;this.dialogue.cancel();
  this.clearFire();this.pendingFireHeat=undefined;this.clearAed();this.clearCasualty();this.clearNpcs();this.clearPickupWorld();this.clearCovers();this.resetCampaignField();
  this.bag.reset();this.coins=0;this.health=100;this.armor=0;
  this.residentChapter=-1;this.questChapter=-1;this.questToken='';this.relicTaken=false;
  this.rescuedNpcIds.clear();this.npcCasualties=0;
  this.tugDownIds.clear();
  this.strengthActive=false;this.maxStamina=100;this.stamina=100;this.flareLit=false;this.flarePlaced=false;this.syncPlacedFlare();
  this.c4Remaining=0;this.c4Exploded=false;this.c4Warning=-1;setC4Armed(false);
  this.coverCharges=2;this.minigunMounted=false;this.station=newBelt();
  document.body.classList.remove('minigun-mounted');document.getElementById('minigun-hud')?.remove();
  this.defenseWaves=0;this.refreshShop=undefined;
  this.firing=false;this.aim=false;this.driving=false;this.vehicleSpeed=0;this.vehicleChapter=-1;
  this.vehicleHealth=1000;this.vehicleDestroyed=false;this.vehicleSmoke.visible=false;this.setVehicleWreckAppearance(false);
  if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}this.heliStage=0;
  if(this.tigerStatue){this.scene.remove(this.tigerStatue);this.tigerStatue=undefined;}
  this.clearSnipeBeacon();setTugVisible(false);
  this.heldSlot=undefined;this.heldItem=undefined;this.clearHeldProp();
  $('qte-layer').classList.add('hidden');$('qte-layer').innerHTML='';$('shop').classList.add('hidden');
 }
 /** 战役敌人：复用drones 池，stage=-1 标记为剧本刷出来的。*/
 spawnCampaignEnemies(step:StepDef){
  this.resetCampaignField();
  this.hiddenSpawns=[];
  this.stepEnemyTotal=(step.enemies??[]).reduce((n,g)=>n+g.count,0);
  let cursor=0;
  for(const group of step.enemies??[]){
   for(let n=0;n<group.count;n++){
    const angle=(n/Math.max(1,group.count))*Math.PI*2;
    const radius=Math.min(group.spread,1.4+(n%4)*2.4);
    const x=group.x+Math.cos(angle)*radius,z=group.z+Math.sin(angle)*radius;
    const drone=this.campaignDrone(cursor++,group.kind);
    // 楼上的敌人要摆到楼上：以前一律 y=0，环形礼堂的楼顶守卫就生成在楼肚子里，
    // 玩家从外面看是「从墙里穿出来」。step.y 给了就站那一层，没给就贴地。
    const spot=this.freeSpot(x,z,step.y??0);
    // 无人机：悬在头顶一点，用四旋翼替掉程序化士兵，玩家抬头就知道该打谁。
    if(group.drone){spot.y+=3.4;this.attachDroneMesh(drone);(drone as unknown as {approach?:boolean}).approach=true;}
    drone.mesh.position.copy(spot);drone.home.copy(spot);
    drone.health=group.kind==='sniper'?90:group.kind==='melee'?110:100;
    drone.dead=0;drone.fire=0;drone.hit=0;drone.speed=0;drone.stuck=0;drone.aimBlend=0;
    drone.mesh.visible=true;drone.cooldown=1.4;
    drone.rig.root.rotation.x=0;
    // 首领不提前登场：先藏起来，玩家开到中庭附近才现身（不然一进第 5 章就看见虎先锋在远处站着）
    if(step.boss&&cursor===1){drone.mesh.visible=false;this.hiddenSpawns.push({d:drone,x:spot.x,z:spot.z});}
    if(step.boss&&cursor===1){
     // Boss：一只，体积更大、血更厚、近战更痛
     drone.health=step.boss.hp;
      drone.mesh.scale.setScalar(/龙/.test(step.boss.name) ? .72 : 2.4);
     drone.power=24;
     drone.cooldown=1.6;
     this.bossState={name:step.boss.name,max:step.boss.hp,index:this.drones.indexOf(drone),phase:0};
     // 名字里带「龙」的会飞：盘旋 → 俯冲 → 尾扫；四足的（石虎）走地面那一套
     this.bossFlying=/龙/.test(step.boss.name);
     drone.mesh.userData.bossType=/虎/.test(step.boss.name)?'tiger':this.bossFlying?'dragon':'humanoid';
     if(drone.mesh.userData.bossType==='tiger'){
      drone.mesh.position.y=this.outdoorFloor(spot.x,spot.z);
      drone.home.y=drone.mesh.position.y;
      this.attachTigerModel(drone);
      this.attachTigerHitProxy(drone);
     }
     if(drone.mesh.userData.bossType==='dragon')this.attachDragonModel(drone);
     this.bossAI={mode:'idle',t:this.bossFlying?2:1.4,from:drone.mesh.position.clone(),to:drone.mesh.position.clone(),phase:1};
    }else{
     drone.mesh.scale.setScalar(1);
    }
   }
  }
  }
  /** 虎先锋使用三个椭球判定，飞龙则按当前姿势检测蒙皮表面。 */
  private attachTigerHitProxy(drone:Drone){
   this.clearBossHitProxy(drone);
   const proxy=new THREE.Group();proxy.name='boss-hit-proxy';
   const geometry=new THREE.SphereGeometry(1,8,6);
   const material=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide});
   const add=(name:string,position:THREE.Vector3,scale:THREE.Vector3,weakpoint=false)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.copy(position);mesh.scale.copy(scale);
    mesh.userData.drone=this.drones.indexOf(drone);if(weakpoint)mesh.userData.bossWeakpoint=true;proxy.add(mesh);
   };
   add('tiger-body-hit-proxy',new THREE.Vector3(0,.95,0),new THREE.Vector3(.9,.68,1.35));
   add('tiger-head-hit-proxy',new THREE.Vector3(0,1.42,-1.05),new THREE.Vector3(.38,.36,.44),true);
   add('tiger-haunch-hit-proxy',new THREE.Vector3(0,.83,.92),new THREE.Vector3(.78,.62,.58));
   drone.mesh.add(proxy);drone.hitProxy=proxy;
  }
  private clearBossHitProxy(drone:Drone){
   const proxy=drone.hitProxy;if(!proxy)return;
   const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
   proxy.traverse(o=>{const mesh=o as THREE.Mesh;if(!mesh.isMesh)return;geometries.add(mesh.geometry);for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(material);});
   proxy.removeFromParent();for(const geometry of geometries)geometry.dispose();for(const material of materials)material.dispose();drone.hitProxy=undefined;
  }
 /** 一号公寓中庭的石虎雕像：跟虎先锋同一个模型，摆成不动的石兽。 */
 private tigerStatue?:THREE.Group;
 buildTigerStatue(){
  if(this.tigerStatue)return;
  const group=new THREE.Group();
  group.position.set(155,this.outdoorFloor(155,2),2);
  group.rotation.y=Math.PI*.15;
  group.name='dorm-tiger-statue';
  this.scene.add(group);
  this.tigerStatue=group;
  // 基座
  const plinth=new THREE.Mesh(new THREE.BoxGeometry(3.4,.62,2.4),new THREE.MeshStandardMaterial({color:'#9d998c',roughness:.95}));
  plinth.position.y=.31;plinth.castShadow=true;plinth.receiveShadow=true;group.add(plinth);
  const put=()=>{
   if(this.tigerStatue!==group)return;
   const copy=copyAsset('tiger_parts');
   if(!copy)return;
   const root=copy.root;
   const size=new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
   root.scale.setScalar(2.5/Math.max(.001,size.y));
   root.position.y+=.62-new THREE.Box3().setFromObject(root,true).min.y;
   root.traverse(o=>{if((o as THREE.Mesh).isMesh)o.userData.statue=true;});
   group.add(root);
  };
  if(hasAsset('tiger_parts'))put();else void loadAsset('tiger_parts').then(ok=>{if(ok)put();});
 }
 /** 虎先锋独立骨架、动作混合器与可碎裂腿部。 */
 private tigerParts?:{root:THREE.Object3D;legR?:THREE.Object3D;mixer:THREE.AnimationMixer;clips:THREE.AnimationClip[];action?:THREE.AnimationAction;state?:string};
 attachTigerModel(drone:Drone){
  const id='tiger_rigged';
  const token=Number(drone.mesh.userData.specialModelToken??0);
  const apply=()=>{
   if(drone.mesh.userData.bossType!=='tiger'||Number(drone.mesh.userData.specialModelToken??0)!==token||drone.mesh.userData.tiger)return;
   const copy=copyAsset(id);
   if(!copy)return;
   const root=copy.root;root.name='tiger-boss-model';
   root.scale.setScalar(.56);
   root.position.y-=new THREE.Box3().setFromObject(root,true).min.y;
   root.traverse(o=>{o.userData.drone=this.drones.indexOf(drone);if(/TigerHead/i.test(o.name))o.userData.bossWeakpoint=true;});
   let legR:THREE.Object3D|undefined;
   root.traverse(o=>{if(o.name.startsWith('TigerLegR'))legR=o;});
   this.tigerParts={root,legR,mixer:new THREE.AnimationMixer(root),clips:copy.clips};
   const head=root.getObjectByName('Head');
   if(head){const proxy=new THREE.Mesh(new THREE.SphereGeometry(.23,8,6),new THREE.MeshBasicMaterial({visible:false}));proxy.name='tiger-head-hit-proxy';proxy.userData.drone=this.drones.indexOf(drone);proxy.userData.bossWeakpoint=true;head.add(proxy);}
   // 程序化士兵藏起来，模型接手
   drone.rig.root.visible=false;
   drone.mesh.add(root);
   drone.mesh.userData.tiger=true;
  };
  if(hasAsset(id))apply();
  // 资产是异步加载的：以前这里写的是 ok && drone.mesh.visible，而 Boss 出场前 mesh 是隐藏的，
  // 回调那一刻条件不成立就永远停在小兵模型上。模型和可见性必须解耦。
  else void loadAsset(id).then(ok=>{if(ok)apply();});
 }
 private dragonFlight?:{mixer:THREE.AnimationMixer;fly:THREE.AnimationAction;dive:THREE.AnimationAction};
 attachDragonModel(drone:Drone){
  this.dragonFlight=undefined;
  if(drone.mesh.getObjectByName('dragon-boss-model'))return;
  const root=new THREE.Group();root.name='dragon-boss-model';
  const scale=new THREE.MeshStandardMaterial({color:'#34443b',roughness:.7,metalness:.12,side:THREE.DoubleSide});
  const wingMat=new THREE.MeshStandardMaterial({color:'#754d3f',roughness:.85,side:THREE.DoubleSide,transparent:true,opacity:.94});
  const eyeMat=new THREE.MeshStandardMaterial({color:'#ff4a24',emissive:'#a52313',emissiveIntensity:2.2,side:THREE.DoubleSide});
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),scale);body.scale.set(.7,.5,1.2);body.position.y=1.05;root.add(body);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.22,.34,.82,10),scale);neck.rotation.x=-Math.PI/2;neck.position.set(0,1.12,-.94);root.add(neck);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.36,14,10),scale);head.name='dragon-weakpoint-head';head.scale.set(.78,.72,1.05);head.position.set(0,1.2,-1.38);head.userData.bossWeakpoint=true;root.add(head);
  for(const side of [-1,1]){
   const eye=new THREE.Mesh(new THREE.SphereGeometry(.065,8,6),eyeMat);eye.position.set(side*.23,1.26,-1.59);eye.userData.bossWeakpoint=true;root.add(eye);
   const horn=new THREE.Mesh(new THREE.ConeGeometry(.11,.42,7),scale);horn.position.set(side*.25,1.5,-1.27);horn.rotation.z=side*-.3;horn.userData.bossWeakpoint=true;root.add(horn);
   const wing=new THREE.Group();wing.name=side<0?'dragon-wing-left':'dragon-wing-right';wing.position.set(side*.45,1.28,.04);wing.scale.x=side;
   const shape=new THREE.Shape();shape.moveTo(0,0);shape.lineTo(1.5,.16);shape.lineTo(1.25,.92);shape.lineTo(.65,.5);shape.lineTo(.25,.8);shape.closePath();
   wing.add(new THREE.Mesh(new THREE.ShapeGeometry(shape),wingMat));
   const spar=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,1.5,6),scale);spar.rotation.z=-Math.PI/2;spar.position.set(.7,.15,0);wing.add(spar);root.add(wing);
  }
  for(let i=0;i<4;i++){const tail=new THREE.Mesh(new THREE.ConeGeometry(.22-i*.04,.58,8),scale);tail.rotation.x=Math.PI/2;tail.position.set(0,.8,1.15+i*.48);root.add(tail);}
  for(const side of [-1,1]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.11,.4,4,7),scale);leg.position.set(side*.36,.58,.42);leg.rotation.x=.45;root.add(leg);}
  root.traverse(o=>{o.userData.drone=this.drones.indexOf(drone);});
  drone.rig.root.visible=false;drone.mesh.add(root);drone.mesh.userData.dragon=true;
  drone.hitProxy=root;
  root.raycast=()=>{root.updateWorldMatrix(true,true);};
  void loadAsset('red_dragon').then(ok=>{
   if(!ok||root.parent!==drone.mesh)return;
   const copy=copyAsset('red_dragon')!;
   const fly=copy.clips.find(c=>c.name.endsWith('|flightTest')),dive=copy.clips.find(c=>c.name.endsWith('|flight_fire'));
   if(!fly||!dive)return;
   this.dragonFlight=prepareDragon(copy.root,fly,dive);
   this.clearBossHitProxy(drone);
   copy.root.name='dragon-boss-model';drone.mesh.add(copy.root);
   drone.hitProxy=dragonHitTarget(copy.root,this.drones.indexOf(drone));
  });
 }
 /** 侦察无人机：四旋翼 + 红色闪灯，替掉程序化士兵（文萃楼狙杀那一场用它）。 */
 private droneModelCache?:THREE.Group;
 attachDroneMesh(drone:Drone){
  const apply=()=>{
   // 无人机池是复用的：上一关挂过的机身不能重复挂第二遍。
   if(drone.mesh.getObjectByName('drone-mesh')){drone.rig.root.visible=false;return;}
   if(!this.droneModelCache){
    const group=new THREE.Group();
    const shell=new THREE.MeshStandardMaterial({color:'#2b3038',roughness:.55,metalness:.35});
    const dark=new THREE.MeshStandardMaterial({color:'#171a1f',roughness:.7,metalness:.2});
    const lamp=new THREE.MeshStandardMaterial({color:'#ff3b30',emissive:'#ff2018',emissiveIntensity:2.4,roughness:.4});
    const body=new THREE.Mesh(new THREE.BoxGeometry(.62,.18,.62),shell);body.castShadow=true;group.add(body);
    const dome=new THREE.Mesh(new THREE.SphereGeometry(.17,12,8),dark);dome.position.y=.11;group.add(dome);
    for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
     const arm=new THREE.Mesh(new THREE.BoxGeometry(.44,.06,.06),dark);
     arm.position.set(sx*.23,.03,sz*.23);arm.rotation.y=Math.atan2(sz,sx);group.add(arm);
     const rotor=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.02,12),dark);
     rotor.position.set(sx*.42,.07,sz*.42);group.add(rotor);
    }
    const light=new THREE.Mesh(new THREE.SphereGeometry(.05,8,6),lamp);light.position.set(0,-.09,0);group.add(light);
    group.name='drone-mesh';
    this.droneModelCache=group;
   }
   drone.rig.root.visible=false;
   const copy=this.droneModelCache.clone(true);
   copy.position.y=.55;
   copy.traverse(o=>{o.userData.drone=this.drones.indexOf(drone);});
   drone.mesh.add(copy);
  };
  apply();
 }
 /** 出场延迟的敌人：远了先站着不动，玩家走进 42 m 才登场。 */
 hiddenSpawns:{d:Drone;x:number;z:number}[]=[];
 bossState?:{name:string;max:number;index:number;phase:number};
 /** Boss 招式状态机：逼近 → 蓄力 → 扑击 → 落空硬直 / 砸地。*/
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
  layer.classList.remove('hidden');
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
   this.storyReport(true);
   try{localStorage.removeItem(CAMPAIGN_KEY);localStorage.removeItem(SAVE_KEY);}catch{}
  }
  /** 商店暂停世界，答题期间保留货架、余额和滚动位置。 */
  private refreshShop?:(message:string)=>void;
  openShop(){
   const step=this.campaign.stepDef,p=this.player.translation();
   if(Math.hypot(p.x-step.x,p.z-step.z)>(step.radius??5)){this.toast('走到勤勉楼柱廊的摊位前再采购。');return;}
   const shop=$('shop');
   this.pause(false);
   shop.inert=false;
   shop.classList.remove('hidden');
   this.refreshShop=renderShop(shop,{
    coins:()=>this.coins,
    buy:entry=>this.buySupply(entry),
    quiz:()=>this.openShopQuiz(),
   });
   shop.focus({preventScroll:true});
  }
  private buySupply(entry:ShopEntry){
   if(this.coins<entry.price||this.campaign.stepDef.id!=='buy'||$('shop').inert||$('shop').classList.contains('hidden'))return false;
   const {item}=entry;
   const pile=entry.kind!=='weapon'&&this.pickups.find(p=>p.item===item&&this.pickupReachable(p.mesh,3));
   if(pile) pile.count=(pile.count??1)+1;
   else{
    const spot=this.shopDropSpot();
    if(!spot)return false;
    this.spawnPickup(item,spot.x,spot.z);
   }
   this.coins-=entry.price;
   setCoins(this.coins);
   return true;
  }
  /** 从身前向两侧找可拾取的空地。附近拥挤时允许重叠，背包里仍能逐件选取。 */
  private shopDropSpot(){
   const p=this.player.translation();
   let fallback:THREE.Vector3|undefined;
   for(const radius of [1.25,2.15]){
    for(let i=0;i<12;i++){
     const angle=this.yaw+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/6;
     const spot=new THREE.Vector3(p.x-Math.sin(angle)*radius,p.y,p.z-Math.cos(angle)*radius);
     if(this.buried(spot))continue;
     spot.y=this.dropHeight(spot.x,spot.z)+.12;
     if(!this.pickupReachable({position:spot},3.4))continue;
     fallback??=spot;
     if(this.pickups.every(({mesh})=>mesh.position.distanceToSquared(spot)>.6))return spot;
    }
   }
   return fallback;
  }
  private openShopQuiz(){
   const layer=$('qte-layer');
   $('shop').inert=true;
   layer.classList.remove('hidden');
   this.activeQte=new Qte(layer,{id:'quiz-shop',onDone:ok=>{
    this.closeQte(false);
    if(ok){this.coins+=25;setCoins(this.coins);}
    this.returnToShop(ok?'答对了　+25 金':'答错了，可以再试一次');
   }});
   layer.querySelector('button')?.focus();
  }
  private returnToShop(message:string){
   $('shop').inert=false;
   this.refreshShop?.(message);
   $('shop').querySelector<HTMLButtonElement>('.shop-quiz')!.focus();
  }
  closeShop(){
   const shop=$('shop');
   if(shop.classList.contains('hidden')||shop.inert)return;
   shop.classList.add('hidden');
   this.refreshShop=undefined;
   this.resume();
   if(this.campaign.stepDef.id==='buy')this.campaign.interact();
  }
  /** Boss 血条只在打得着的时候出现；阶段按 100/50/25 分。 */
  updateBossBar(){
   if(!this.bossState){showBoss(false);return;}
   const drone=this.drones[this.bossState.index];
   if(!drone||drone.health<=0){this.bossTrace.push('clear:'+(!drone?'missing':'dead'));this.bossState=undefined;this.bossAI=undefined;showBoss(false);return;}
   // 还没现身的Boss 先不画血条，位bossState 要留着，否则真打起来血条永远出不来
   if(!drone.mesh.visible){showBoss(false);return;}
   const fraction=Math.max(0,drone.health/this.bossState.max);
   const phase=fraction>.5?1:fraction>.25?2:3;
   const ai=this.bossAI;const moves=['咆哮 · 逼近','扑击 · 落空硬直','碎裂 · 只能砸地'];
   const moveName=!ai?moves[0]:ai.mode==='telegraph'?'蓄力 · 马上要跳':ai.mode==='leap'?'扑击':ai.mode==='stagger'?'落空硬直 · 打背':ai.mode==='slam'?'砸地':moves[Math.min(1,phase-1)];
   showBoss(true,this.bossState.name,phase);
   updateBoss(fraction,phase,moveName);
  }
 private campaignPool=0;
 /** 站桩 NPC：老师、女生、学长、宿管。要说话，也要挨得住打。 */
 npcs:{id:string;group:THREE.Group;rig:ActorRig;phase:number;hp:number;maxHp:number;dead:boolean;x:number;z:number;seat?:number}[]=[];
 npcAt(id:string,x:number,z:number,y?:number,spec?:string){
  let npc=this.npcs.find(n=>n.id===id);
  if(npc){
   npc.group.position.set(x,npc.group.position.y,z);
   return npc;
  }
  const rig=buildCivilian(spec??id);
  const group=new THREE.Group();group.add(rig.root);
  const spot=this.freeSpot(x,z);
  if(y!==undefined)spot.y=y;
  group.position.copy(spot);
  group.traverse(o=>{o.userData.npc=id;});
  this.scene.add(group);
  // 血量和普通敌人一样（100），对话完也能直接打倒
  npc={id,group,rig,phase:Math.random()*6,hp:100,maxHp:100,dead:false,x,z};
  this.npcs.push(npc);
  return npc;
 }
 npcInteractable(step:StepDef){
  if(step.id==='statue'&&this.tigerStatue){
   const from=this.camera.position.clone(),target=this.tigerStatue.position.clone().add(new THREE.Vector3(0,1.25,0));
   const delta=target.sub(from),distance=delta.length();
   if(distance>6.5||Math.abs(delta.y)>3.2)return false;
   const direction=delta.normalize(),facing=this.camera.getWorldDirection(new THREE.Vector3());
   return facing.dot(direction)>.35&&this.sceneClearance(from,direction,distance,.1)>=distance-.25;
  }
  if(!step.npc)return true;
  if(step.npc==='wounded'&&this.casualty){
   const from=this.camera.position.clone(),target=this.casualtyModel!.chest.getWorldPosition(new THREE.Vector3());
   const delta=target.sub(from),distance=delta.length();
   if(distance>6.5||Math.abs(delta.y)>3.2)return false;
   const direction=delta.normalize(),facing=this.camera.getWorldDirection(new THREE.Vector3());
   return facing.dot(direction)>.35&&this.sceneClearance(from,direction,distance,.1)>=distance-.25;
  }
  const npc=this.npcs.find(n=>n.id===step.npc);
  if(!npc||npc.dead)return false;
  const from=this.camera.position.clone();
  const target=npc.group.position.clone().add(new THREE.Vector3(0,1.0,0));
  const delta=target.clone().sub(from),distance=delta.length();
  if(distance>7.2||Math.abs(delta.y)>3.2)return false;
  const direction=delta.normalize(),facing=this.camera.getWorldDirection(new THREE.Vector3());
  return facing.dot(direction)>.35&&this.sceneClearance(from,direction,distance,.1)>=distance-.25;
 }
 private aimsAtCasualty(){
  if(!this.casualty)return false;
  this.casualty.updateMatrixWorld(true);
  const target=this.casualtyModel!.chest.getWorldPosition(new THREE.Vector3());
  const delta=target.sub(this.camera.position),distance=delta.length();
  if(distance>5.2)return false;
  const direction=delta.normalize(),forward=this.camera.getWorldDirection(new THREE.Vector3());
  return forward.dot(direction)>.965&&this.sceneClearance(this.camera.position,direction,distance,.08)>=distance-.16;
 }
 /** 拔河对面站着的五个学生：站在绳子的对面那一端，一人一分力。 */
 private tugMatch?:{pull:number;presses:number;station:{x:number;y:number;z:number};done:(ok:boolean)=>void};
 private advanceTug(dt:number){
  const match=this.tugMatch;if(!match)return;
   // 大力丸只提高奔跑耐力；拔河不检查是否拥有或服用它。
  const crew=this.tugCrewAlive();
  match.pull=THREE.MathUtils.clamp(match.pull+(match.presses-crew*dt)*.085,0,1);
  match.presses=0;setTugPull(match.pull);this.updateTugCrewPose(match.pull);
  if(match.pull>=1||crew===0){this.tugMatch=undefined;setTugPull(1);match.done(true);this.toast('拔河胜利 · 绳边按 C 领取打火机');}
 }
 static readonly TUG_IDS=['puller0','puller1','puller2','puller3','puller4'];
 spawnTugCrew(){
  const {x,z}=CAMPAIGN_PROPS.rope;
  for(let i=0;i<Game.TUG_IDS.length;i++){
   const id=Game.TUG_IDS[i];
   // 绳子改成东西向：对面五个人站在东端，一人一分力。
   const px=x+6.45,pz=z+(i-2)*1.15;
   const npc=this.npcAt(id,px,pz,undefined,'puller');
   // 不复活：提前打掉的拉绳学生就该躺在那儿，人数按实际存活算。
   npc.group.position.set(px,npc.group.position.y,pz);
   if(this.tugDownIds.has(id)&&!npc.dead){npc.hp=0;npc.dead=true;npc.group.visible=true;if(!playPose(npc.rig,['HumanArmature|Man_Death','Armature|Death','HumanArmature|Female_Death']))npc.group.visible=false;}
  }
 }
 tugCrewAlive(){
  return this.npcs.filter(n=>Game.TUG_IDS.includes(n.id)&&!n.dead).length;
 }
 private updateTugCrewPose(pull:number){
  const strain=THREE.MathUtils.clamp((pull-.32)*.14,0,.12);
  for(const npc of this.npcs)if(Game.TUG_IDS.includes(npc.id)&&!npc.dead){
   npc.group.rotation.x=.035+strain+Math.sin(this.simTime*7+npc.phase)*.018;
  }
 }
 /** NPC 吃枪：掉血，打光就按模型自带的倒地动作趴下，尸体会一直留着。 */
 hurtNpc(id:string,damage:number){
  const npc=this.npcs.find(n=>n.id===id);
  if(!npc||npc.dead)return;
  npc.hp-=damage;
  this.hitTime=Math.max(this.hitTime,.12);
  this.sound.tone(420,.03,.05,180);
  if(npc.hp<=0){
   npc.dead=true;
   if(!playPose(npc.rig,['HumanArmature|Man_Death','Armature|Death','HumanArmature|Female_Death']))npc.group.visible=false;
   this.npcCasualties++;this.rescuedNpcIds.delete(id);
   if(Game.TUG_IDS.includes(id))this.tugDownIds.add(id);
   this.toast(`NPC 已倒下 · ${npc.id}`);
   if(!Game.TUG_IDS.includes(id))this.down();
  }else{
   // 命中反馈需要一个带矩阵的物体，只给 point 会在 ImpactFeedback.emit 里直接抛错，
   // 于是每次擦伤都中断这一帧的开火链路——「对话完的 NPC 打不掉」就是这么来的。
   this.feedback.emit({point:npc.group.position.clone().setY(npc.group.position.y+1.2),object:npc.group,face:undefined} as unknown as THREE.Intersection);
  }
 }
 clearNpcs(){
  for(const npc of this.npcs)this.scene.remove(npc.group);
  this.npcs.length=0;
 }
 updateNpcs(dt:number){
  const p=this.player.translation();
  for(const npc of this.npcs){
   if(npc.seat!==undefined){animateActor(npc.rig,dt,{speed:0,aim:false,crouch:false,firing:0,hit:0,dead:0,t:this.simTime+npc.phase});continue;}
   if(npc.dead){tickPose(npc.rig,dt);continue;}
   if(Game.TUG_IDS.includes(npc.id)&&this.campaign.stepDef?.id!=='tug')npc.group.rotation.x=0;
   const dx=p.x-npc.group.position.x,dz=p.z-npc.group.position.z;
   if(dx*dx+dz*dz<400)npc.group.rotation.y=Math.atan2(dx,dz);
   animateActor(npc.rig,dt,{speed:0,aim:false,crouch:false,firing:0,hit:0,dead:0,t:this.simTime+npc.phase});
  }
 }
 /** 某一步的敌人总数：HUD 上「剩余 x/总数」用。 */
 stepEnemyTotal=0;
 /** 延迟出场的敌人：近了才现身。 */
 private questToken='';
 /** 有几号人物「一开始就该在场」的，进章就直接摆好，不用等玩家走到那一步。 */
 revealHiddenSpawns(){
  if(!this.hiddenSpawns.length)return;
  const p=this.player.translation();
  for(const h of this.hiddenSpawns)if(Math.hypot(p.x-h.x,p.z-h.z)<16)h.d.mesh.visible=true;
  this.hiddenSpawns=this.hiddenSpawns.filter(h=>!h.d.mesh.visible);
 }
 /** 有几号人物「一开始就该在场」的，进章就直接摆好，不用等玩家走到那一步。*/
 static readonly RESIDENT_NPCS:Record<number,{id:string;x:number;z:number;y?:number}[]>={
  0:[{id:'teacher',x:53,z:100}],
  1:[{id:'teacher2',x:-41.4,z:104,y:8.28}],
 };
 private residentChapter=-1;
 spawnResidentNpcs(){
  const ch=this.campaign.chapter;
  if(ch===this.residentChapter)return;
  const list=Game.RESIDENT_NPCS[ch]??[];
  if(!list.length){this.residentChapter=ch;return;}
  // 模型还没加载完就先别记账，下一帧再试，人会晚一两帧出现而不是永远不来
  try{for(const npc of list)this.npcAt(npc.id,npc.x,npc.z,npc.y);}catch{return;}
  this.residentChapter=ch;
 }
 /** 任务一换：屏幕正上方弹一条横幅，然后才归到左上角的常驻卡片。 */
 syncQuestCard(){
  const token=`${this.campaign.chapter}:${this.campaign.stepIndex}:${this.campaign.stepToken}`;
  if(token===this.questToken)return;
  this.questToken=token;
  this.questUntil=this.simTime+9;
  const step=this.campaign.stepDef;
  if(!step)return;
  showQuestBanner(`CHAPTER ${String(this.campaign.chapter+1).padStart(2,'0')} / ${step.optional?'支线':'主线'}`,step.title,step.hint);
  const panel=$('quest-panel');
  panel.classList.remove('pop');void panel.offsetWidth;panel.classList.add('pop');
  // 没有敌人的步骤：把上一段留下的敌人彻底清场，"剩余敌人"也归零。
  // 这一步必须排在铺伤员之前：resetCampaignField 会顺手清掉地上的伤员，
  // 先铺后清就会变成「心肺复苏全程看不到人」。
  if(!step.enemies?.length)this.resetCampaignField();
  // 换步骤时把这一段的伤员/AED 摆好，玩家走到跟前按 F 才开始，不再凭空弹窗。
  const rescueSequence=step.id==='cpr'||step.id==='aed'||step.id==='wake';
  if(!rescueSequence)this.clearCasualty();
  else if(!this.casualty)this.spawnCasualty(step.x,step.z);
  if(step.kind==='aed')this.spawnAed(step.x,step.z);
  if(step.id==='wake')this.casualtyModel?.wake();
  if(step.kind!=='aed')this.clearAed();
  // 换章时把上一章没说完的台词清掉（不触发它的回调），否则对话会一直占着 F，
  // 新章节的交互全被当成「翻页」。章内换步不动对话，避免「到站刚开口就没了」。
  if(this.questChapter!==this.campaign.chapter){
   this.questChapter=this.campaign.chapter;
   this.dialogue.cancel();
  }
  // 三号公寓灭火：走到中庭时楼里已经在烧，切出灭火器按住左键喷。
  if(step.kind==='qte'&&step.qte==='fire'){
   this.spawnFireZone();
   if(this.pendingFireHeat){this.fire?.restore(this.pendingFireHeat);this.pendingFireHeat=undefined;}
  }else{this.clearFire();this.pendingFireHeat=undefined;}
  // 楼顶狙无人机：给敌人方向打一道看得见的红烟柱，玩家不用满校园找。
  if(step.id==='snipe')this.spawnSnipeBeacon(-70,-6);else this.clearSnipeBeacon();
  if(this.campaign.chapter===5&&(step.id==='drive'||step.id==='statue'))this.buildTigerStatue();
  else if(this.tigerStatue){this.scene.remove(this.tigerStatue);this.tigerStatue=undefined;}
  // 第 8 章拔河：绳子对面站好五个学生，红线先摆在 32% 的位置
  if(step.id==='tug'){this.spawnTugCrew();setTugPull(.32);}
 }
  /** 楼顶狙无人机：在敌人所在空域打一道半透明红烟柱，省得玩家满校园找目标。 */
  private snipeBeacon?:THREE.Mesh;
  private spawnSnipeBeacon(x:number,z:number){
   this.clearSnipeBeacon();
   const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.4,2.6,80,14,1,true),
    new THREE.MeshBasicMaterial({color:'#ff5a3c',transparent:true,opacity:.15,side:THREE.DoubleSide,depthWrite:false}));
   beam.position.set(x,40,z);beam.name='snipe-beacon';
   this.scene.add(beam);this.snipeBeacon=beam;
  }
  private clearSnipeBeacon(){
   if(!this.snipeBeacon)return;
   this.scene.remove(this.snipeBeacon);
   this.snipeBeacon.geometry.dispose();
   (this.snipeBeacon.material as THREE.Material).dispose();
   this.snipeBeacon=undefined;
  }
  /** AED：机身 + 三处可对准的部位（电极片 / 插头 / 绿键）。 */
 aedGroup?:THREE.Group;
 aedStage=0;
 aedTargets:{pos:THREE.Vector3;label:string}[]=[];
 aedGlow:THREE.Mesh[]=[];
 spawnAed(x:number,z:number){
  this.clearAed();
  const g=new THREE.Group();
  const spot=this.freeSpot(x+2.4,z+.8);
  spot.y=this.outdoorFloor(spot.x,spot.z);
  const body=new THREE.Mesh(new THREE.BoxGeometry(.52,.36,.34),new THREE.MeshStandardMaterial({color:'#e9c33c',roughness:.6}));
  body.position.set(0,.18,0);g.add(body);
  const lid=new THREE.Mesh(new THREE.BoxGeometry(.5,.06,.32),new THREE.MeshStandardMaterial({color:'#2b3230',roughness:.7}));
  lid.position.set(0,.4,0);g.add(lid);
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),new THREE.MeshStandardMaterial({color:'#7ce08a',emissive:'#4bd06a',emissiveIntensity:1.2}));
  lamp.position.set(.16,.3,.19);g.add(lamp);
  g.position.copy(spot);
  g.traverse(o=>{o.userData.aed=true;});
  this.scene.add(g);
  this.aedGroup=g;this.aedStage=0;
  const chest=this.casualty?this.casualtyModel!.chest.getWorldPosition(new THREE.Vector3()):new THREE.Vector3(x,.2,z);
  this.aedTargets=[
   {pos:chest.clone(),label:'把电极片贴到胸口'},
   {pos:g.position.clone().add(new THREE.Vector3(0,.4,0)),label:'把插头插进 AED'},
   {pos:g.position.clone().add(new THREE.Vector3(.16,.3,.19)),label:'按下绿色除颤键'},
  ];
 }
 clearAed(){
  if(this.aedGroup){this.scene.remove(this.aedGroup);this.aedGroup=undefined;}
  this.aedTargets=[];this.aedStage=0;
  for(const ring of this.aedGlow)this.scene.remove(ring);
  this.aedGlow=[];
 }
 /** 准星现在指着 AED 的第几处？-1 表示没指着。 */
 aedAim():number{
  if(!this.aedGroup||!this.aedTargets.length)return -1;
  const origin=this.camera.position;
  const dir=this.camera.getWorldDirection(new THREE.Vector3());
  const p=this.player.translation();
  // 插头和绿键在机身上只隔二十几厘米，锥角必须收紧，否则永远只会命中插头。
  const tol=[.985,.9975,.9975];
  const hits:number[]=[];
  for(let i=0;i<this.aedTargets.length;i++){
   const t=this.aedTargets[i];
   const to=t.pos.clone().sub(origin);
   const dist=to.length();
   if(dist>6)continue;
   if(to.normalize().dot(dir)>=tol[i]&&Math.hypot(t.pos.x-p.x,t.pos.z-p.z)<3.4)hits.push(i);
  }
  // 当前该做的部位优先，玩家照着提示对上去就能推进
  if(hits.includes(this.aedStage))return this.aedStage;
  return hits.length?hits[0]:-1;
 }
 /** 对着电极物插头/绿键按F：顺序对了才往下走，错了只提示不判失败。*/
 tryAed(){
  const i=this.aedAim();
  if(i<0)return false;
  if(i!==this.aedStage){this.toast(this.aedStage===i?`准星对准：${this.aedTargets[i].label}`:`先完成「${this.aedTargets[this.aedStage].label}」`);return true;}
  this.aedStage++;
  this.sound.tone(520+this.aedStage*90,.12,.12,900);
  if(this.aedStage>=3){
   this.toast('除颤完成。');
   this.campaign.finishAed();
   this.clearAed();
  }else this.toast(this.aedTargets[this.aedStage].label);
  return true;
 }

  /** 除颤三处部位各挂一圈脉冲光环：不靠文字提示，眼睛就能找到该对准哪儿。 */
  private spawnAedGlow(){
   for(const t of this.aedTargets){
    const ring=new THREE.Mesh(new THREE.RingGeometry(.085,.14,22),new THREE.MeshBasicMaterial({
     color:'#8df0a0',transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,depthTest:false,
    }));
    ring.position.copy(t.pos);ring.renderOrder=8;
    this.scene.add(ring);this.aedGlow.push(ring);
   }
  }
  /** 每帧把光环贴到镜头平面并呼吸闪烁：当前该做的那个最亮最大，其余暗着当路标。 */
  pulseAed(){
   if(!this.aedGroup){
    if(this.aedGlow.length){for(const ring of this.aedGlow)this.scene.remove(ring);this.aedGlow=[];}
    return;
   }
   if(!this.aedGlow.length&&this.aedTargets.length)this.spawnAedGlow();
   const aim=this.aedAim();
   const pulse=.5+.5*Math.sin(performance.now()/1000*6.5);
   for(let i=0;i<this.aedGlow.length;i++){
    const ring=this.aedGlow[i];
    const hot=i===this.aedStage||i===aim;
    ring.quaternion.copy(this.camera.quaternion);
    ring.scale.setScalar(hot?1+.4*pulse:1);
    const mat=ring.material as THREE.MeshBasicMaterial;
    mat.opacity=hot?.34+.62*pulse:.1;
    mat.color.set(hot?'#8df0a0':'#cfee9f');
   }
  }
 /** 保留旧存档中的校徽奖励领取标记。 */
 relicTaken=false;
 tryRelic(){
  const p=this.player.translation();
  if(!this.campus.nearMottoEmblem(p))return false;
  if(this.mode==='explore'){
   this.sound.tone(520,.4,.16,1040);
   this.toast('校徽背面的小字 · 长夜里也不熄的东西。');return true;
  }
  if(this.relicTaken){this.toast('校徽后面已经空了。');return true;}
  this.relicTaken=true;
  const bladeStored=this.grantItem('katana',p.x,p.z);
  this.reserve.ak+=60;this.reserve.deagle+=21;this.reserve.awp+=10;
  this.sound.tone(520,.4,.16,1040);this.toast('校徽彩蛋 · 龙纹武士刀和备弹已解锁'+(bladeStored?'':' · 背包放不下的物品在脚边，按 C 拾取'));
  this.save(false);
  return true;
 }
 /** 常驻巡逻队用另一个 stage：任务刷怪时不会被清掉，也不计入任务剩余。 */
 static readonly PATROL_STAGE=-2;
 /** 每类敌人的交火距离：近了先退开，远了打不着但会追过来。 */
 static readonly ENGAGE:{[k:string]:{min:number;max:number}}={
  rifle:{min:4.5,max:16},
  pistol:{min:3.25,max:10},
  sniper:{min:9,max:30},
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
  if(existing){existing.kind=kind;existing.melee=kind==='melee';existing.power=undefined;existing.mesh.scale.setScalar(1);existing.mesh.userData.tiger=false;existing.mesh.userData.diveHit=false;existing.rig.root.visible=true;existing.rig.weapon.visible=kind!=='melee';return existing;}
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
 /** 巡逻队：只判断「该不该在场」，不复活人。打光了就是打光了，补给也不重新刷。 */
 updatePatrols(dt:number){
  this.gatePatrols();
  void dt;
 }
 placeCover(){
  if(this.coverCharges<=0){this.toast('没有折叠掩体了，勤勉楼有卖。');return;}
  const dir=new THREE.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  const b=this.player.translation();
  const x=b.x+dir.x*1.9,z=b.z+dir.z*1.9;
  this.addCover(x,z,this.yaw,500);
  this.coverCharges--;
  this.sound.tone(180,.12,.2,90);
  this.toast('掩体摆好了（还能摆 '+this.coverCharges+' 个）。');
 }
 private addCover(x:number,z:number,rot:number,hp:number){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.15,.34),new THREE.MeshStandardMaterial({color:'#6f665a',roughness:.92,metalness:.08}));
  mesh.position.set(x,.6,z);mesh.rotation.y=rot;
  mesh.castShadow=true;mesh.receiveShadow=true;
  this.scene.add(mesh);
  // 进了 solids，敌人视线与玩家射击都会被它挡住
  this.campus.solids.push(mesh);this.campus.solidIndex.addDynamic(mesh);
  const collider=this.physics.createCollider(
   RAPIER.ColliderDesc.cuboid(.85,.575,.17).setTranslation(x,.6,z).setRotation({x:0,y:Math.sin(rot/2),z:0,w:Math.cos(rot/2)}));
  this.covers.push({mesh,collider,hp});
 }
 mountMinigun(){
  this.bladeCharge=undefined;this.firing=false;this.pitch=clampPitch(this.pitch);
  this.minigunMounted=true;this.thirdPerson=false;this.frontView=false;this.aim=false;this.keys.clear();this.speed.set(0,0,0);this.vy=0;
   document.body.classList.add('minigun-mounted');
  const seat={x:Game.MINIGUN.x,y:this.player.translation().y,z:Game.MINIGUN.z};
  this.player.setTranslation(seat,true);this.player.setNextKinematicTranslation(seat);
  this.toastTimer=0;$('toast').classList.add('hidden');
  this.renderMinigunHud();
 }
 dismountMinigun(){
  this.minigunMounted=false;this.firing=false;
   document.body.classList.remove('minigun-mounted');
  const exit={x:Game.MINIGUN.x,y:this.player.translation().y,z:Game.MINIGUN.z+2.6};
  this.player.setTranslation(exit,true);this.player.setNextKinematicTranslation(exit);this.previousPosition.copy(exit);
  const hud=document.getElementById('minigun-hud');if(hud)hud.remove();
  this.toast('下炮。');
 }
 renderMinigunHud(){
  let hud=document.getElementById('minigun-hud');
  if(!hud){
    hud=document.createElement('div');hud.id='minigun-hud';hud.className='minigun-hud';
   document.body.appendChild(hud);
  }
   const lines=['M134 · 左键开火 · F 下炮','弹链 '+this.station.belt+' / 200','枪管温度 '+Math.round(this.station.heat*100)+'%'];
  if(this.station.overheat>0)lines.push('过热 '+Math.ceil(this.station.overheat)+'s');
  if(this.station.reload>0)lines.push('换弹 '+this.station.reload.toFixed(1)+'s');
  hud.innerHTML=lines.join('<br>');
 }
 /** 一发放射：沿炮口与准星方向做实体射线查询；射速由 cooldown 与过热共同限住。 */
 fireMinigun(){
  if(!this.minigunMounted||!spendRound(this.station))return;
  this.sound.noise(.16,.24,1500,'highpass');
  const cp=Math.cos(this.pitch);
  const dir=new THREE.Vector3(-Math.sin(this.yaw)*cp,Math.sin(this.pitch),-Math.cos(this.yaw)*cp).normalize();
  const from=minigunMuzzle(this.scene)??new THREE.Vector3(Game.MINIGUN.x,this.camera.position.y,Game.MINIGUN.z-.82);
  const crosshair=this.camera.position.clone();
  this.ray.set(crosshair,dir);this.ray.far=220;
    const aimHit=this.shotAimHit(crosshair,dir,220);
  const target=aimHit?.point??crosshair.addScaledVector(dir,220);
  this.castShot(from,target.sub(from).normalize(),220,105);
  this.sound.tone(95,.08,.16,45);
 }
 updateMinigun(dt:number){
  const b=this.station,held=this.minigunMounted&&this.firing;
  advanceBelt(b,dt,held);
  updateEmplacedMinigun(this.scene,dt,this.yaw,this.pitch,this.minigunMounted,held&&!b.reload&&!b.overheat,b.heat);
  if(held)this.fireMinigun();
  if(this.minigunMounted)this.renderMinigunHud();
 }
 updateDefendWaves(){
  if(this.campaign.stepDef.kind!=='defend')return;
  const due=Math.min(25,1+Math.floor(this.campaign.stepProgressSeconds/4));
  const entrances=[[-169,-166],[-211,-200],[-127,-248],[-171,-248]];
  while(this.defenseWaves<due){
   const wave=this.defenseWaves++;
   if(wave===0){
    this.armor=Math.max(this.armor,80);
    this.spawnPickup('medkit',Game.MINIGUN.x+2.4,Game.MINIGUN.z+2.2);
    this.spawnPickup('food-burger',Game.MINIGUN.x-2.4,Game.MINIGUN.z+2.2);
   }
   const pool=this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE);
   const kinds=['melee','melee','melee','melee','pistol','pistol','rifle'] as const;
   for(const [i,kind] of kinds.entries()){
    const side=(wave+(wave>=8&&i>=4?1:0)+(wave>=17&&i===6?1:0))%entrances.length;
    const [x,z]=entrances[side];
    const slot=pool.findIndex(d=>!d.mesh.visible&&d.dead===0&&d.kind===kind);
    const d=this.campaignDrone(slot<0?pool.length:slot,kind);
    if(slot<0)pool.push(d);
    const spot=this.freeSpot(x+(i-3)*2.2,z+(i%2?2:-2));
    d.mesh.position.copy(spot);d.home.copy(spot);d.health=70;d.hit=d.dead=d.stuck=d.speed=d.fire=d.aimBlend=0;
    d.mesh.visible=true;d.cooldown=2.5+i*.2;
   }
  }
 }
 private campaignDrone(index:number,kind:'rifle'|'sniper'|'pistol'|'melee'):Drone{
  const existing=this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE)[index];
  if(existing){
   existing.mesh.userData.specialModelToken=Number(existing.mesh.userData.specialModelToken??0)+1;
    this.clearBossHitProxy(existing);
    for(const name of ['tiger-boss-model','dragon-boss-model','drone-mesh']){const extra=existing.mesh.getObjectByName(name);if(extra)existing.mesh.remove(extra);}
   existing.mesh.userData.tiger=false;existing.mesh.userData.dragon=false;existing.mesh.userData.bossType='';
   delete existing.mesh.userData.diveHit;delete existing.mesh.userData.swept;delete existing.mesh.userData.approach;
   if(existing.kind!==kind){
    existing.mesh.remove(existing.rig.root);
    const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(this.campaignPool*5+index)%13});
    existing.rig=rig;rig.root.scale.setScalar(.96+((index*37)%9)*.012);existing.mesh.add(rig.root);
    const id=this.drones.indexOf(existing);rig.root.traverse(o=>{o.userData.drone=id;});
   }
   existing.kind=kind;existing.melee=kind==='melee';existing.power=undefined;existing.mesh.scale.setScalar(1);existing.mesh.rotation.set(0,0,0);
   existing.rig.root.visible=true;existing.rig.weapon.visible=kind!=='melee';if(existing.distant)existing.distant.visible=false;
   return existing;
  }
  const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(this.campaignPool*5+index)%13});
  if(kind==='melee')rig.weapon.visible=false;
  const group=new UnitGroup();rig.root.scale.setScalar(.96+((index*37)%9)*.012);group.add(rig.root);
  group.visible=false;this.scene.add(group);
  const id=this.drones.length;
  group.traverse(o=>{o.userData.drone=id;});
  const drone:Drone={mesh:group,rig,health:100,hit:0,home:group.position.clone(),cooldown:1.5,phase:index*1.7,stage:Game.CAMPAIGN_STAGE,ally:false,wave:0,fire:0,dead:0,aimBlend:0,speed:0,stuck:0,melee:kind==='melee',kind};
  group.userData.specialModelToken=1;
  this.drones.push(drone);this.campaignPool++;
  return drone;
 }
 closestPickup(){
  const p=this.player.translation();let best:{mesh:THREE.Group;item:ItemId}|undefined,dist=3.6;
  for(const pick of this.pickups){
   if(!this.pickupReachable(pick.mesh,3.6))continue;
   const d=Math.hypot(pick.mesh.position.x-p.x,pick.mesh.position.z-p.z);
   if(d<dist){dist=d;best=pick;}
  }
  return best;
 }
 campaignRemaining(){return this.drones.filter(d=>d.stage===Game.CAMPAIGN_STAGE&&!d.ally&&d.health>0&&(d.mesh.visible||this.hiddenSpawns.some(h=>h.d===d))).length;}
 campaignClear(){
  this.resetCampaignField();
 }
 giveReward(reward:Reward|undefined,step?:StepDef){
  if(!reward)return;
  if(reward.coins){this.coins+=reward.coins;setCoins(this.coins);this.toast(`赏金 +${reward.coins}`);}
  if(reward.heal)this.health=Math.min(100,this.health+reward.heal);
  // 奖励一律摆到地上，玩家自己捡：不再往背包里硬塞。
  // 能叠的（急救包/食物）合成一堆，避免一次吐出六十个方块。
  const at=step?{x:step.x,z:step.z}:{x:this.player.translation().x,z:this.player.translation().z};
  let n=0;
  const lay=(item:ItemId,count=1)=>{
   const spot=scatterSpot(at.x,at.z,n++);
   this.spawnPickup(item,spot.x,spot.z,count);
  };
  const piles=new Map<ItemId,number>();
  for(const item of reward.items??[]){
   const def=ITEMS[item];
   if(def.kind==='ammo'&&def.ammo){this.reserve[def.ammo.id]=(this.reserve[def.ammo.id]??0)+def.ammo.n;continue;}
   piles.set(item,(piles.get(item)??0)+1);
  }
  for(const [item,count] of piles)lay(item,count);
  for(const gun of reward.weapons??[]){
   const spot=scatterSpot(at.x,at.z,n++);
   this.spawnPickup(gun.id as ItemId,spot.x,spot.z,1,gun.ammo);
   this.reserve[gun.id]=(this.reserve[gun.id]??0)+gun.reserve;
  }
  for(const box of reward.ammo??[])this.reserve[box.id]=(this.reserve[box.id]??0)+box.n;
  if(piles.size||reward.weapons?.length)this.toast('战利品已经放在地上了 · 按 C 自己捡');
  this.syncLoadout();this.syncSlots();
 }
 /** 小游戏入口：真实现见 campaign/qte.ts。失败的关闭面板，按 F 可以重来。 */
 openQte(id:QteId,step:StepDef,done:(ok:boolean)=>void){
  if(id==='tug'){
   this.spawnTugCrew();
   const {x,y,z}=CAMPAIGN_PROPS.rope;
   const station={x:x-6.4,y:y+.88,z};
   this.tugMatch={pull:.32,presses:0,done,station};
   this.player.setTranslation(station,true);this.player.setNextKinematicTranslation(station);
   this.previousPosition.copy(station);this.keys.clear();this.speed.set(0,0,0);this.vy=0;
   this.driving=false;this.yaw=-Math.PI/2;this.pitch=-.06;
   this.toast('握住绳子了 · 连点空格，把中央红布拉回来');return;
  }
  if(id==='skate'){this.startSkate(done);return;}
  const layer=$('qte-layer');
  this.closeQte(false);
  if(id==='fire'){this.startFire(step,done);return;}
  layer.classList.remove('hidden');
  if(id==='cpr'&&!this.casualty)this.spawnCasualty(step.x,step.z);
  this.activeQte=new Qte(layer,{
   id,
   onDone:ok=>{
    this.closeQte(false);
    done(ok);
   },
  });
  this.toast(`${step.title} · Esc 放弃`);
 }
 /** 关掉小游戏的面板（不触发完成回调）。 */
 closeQte(notifyCampaign=true){
  this.tugMatch=undefined;
  if(this.skate?.active)this.stopSkate(false);
  const canceled=!!this.activeQte;
  if(this.activeQte){this.activeQte.dispose();this.activeQte=undefined;}
  if(canceled&&notifyCampaign)this.campaign.cancelQte();
  const layer=$('qte-layer');
  if(layer){layer.classList.add('hidden');layer.innerHTML='';delete layer.dataset.spraying;}
  // 不在这里删伤员：救完人要看得见人躺在那儿，等换步骤时再清。
 }
 /** 灭火：FireScene 里的三层火，切出灭火器按住左键喷，全灭才算完成。 */
 fire?:FireScene;
 private pendingFireHeat?:number[];
 private fireDone?:((ok:boolean)=>void);
 spawnFireZone(){
  if(!this.fire)this.fire=new FireScene(this.scene);
  this.fire.spawn(FIRE_POINTS.map(p=>({...p})));
  // 火一灭就算过，不需要再按 F：玩家的操作就是「切出灭火器，按住左键喷」。
  this.fireDone=()=>this.campaign.qteFinished(true);
  // 灭火器是宿管放在楼门口的：没捡就刷一个在地上，永远不塞进玩家手里。
  if(!this.bag.has('extinguisher')&&!this.pickups.some(p=>p.item==='extinguisher'&&Math.hypot(p.mesh.position.x-184,p.mesh.position.z+188)<5))this.spawnPickup('extinguisher',184,-188);
  this.toast('三号公寓着火了 · 宿管把灭火器放在楼门口，捡起来按住左键对准火根喷');
 }
 startFire(step:StepDef,done:(ok:boolean)=>void){
  if(!this.fire)this.fire=new FireScene(this.scene);
  if(!this.fire.zones.length)this.fire.spawn(FIRE_POINTS.map(p=>({...p})));
  if(!this.bag.has('extinguisher')&&!this.pickups.some(p=>p.item==='extinguisher'&&Math.hypot(p.mesh.position.x-184,p.mesh.position.z+188)<5))this.spawnPickup('extinguisher',184,-188);
  if(!this.fire.active){done(true);return;}
  this.fireDone=done;
  this.toast(`${step.title} · 对准火根按住左键`);
 }
 clearFire(){
  this.fireDone=undefined;
  if(this.fire)this.fire.clear();
 }
 private updateFire(dt:number){
  const fire=this.fire;
  if(!fire?.zones.length)return;
  fire.update(dt);
  if(this.firing&&this.heldItem==='extinguisher'){
   const dir=new THREE.Vector3(0,0,-1).applyQuaternion(this.camera.quaternion).normalize();
   // 白雾从灭火器喷嘴附近出来，而不是从眼前正中冒。
   const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion);
   const up=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion);
   const origin=this.camera.position.clone().addScaledVector(right,.22).addScaledVector(up,-.26).addScaledVector(dir,.34);
   fire.spray(this.camera.position,dir,dt,26,.94);
   fire.puff(origin,dir,dt,1.4);
   this.sprayTime+=dt;
   if(this.sprayTime>.34){this.sprayTime=0;this.sound.noise(.3,.22,1500);}
  }
  if(this.fireDone&&fire.zones.length&&!fire.active){
   const done=this.fireDone;
   this.fireDone=undefined;
   fire.clear();
   this.toast('三层火全灭了');
   done(true);
  }
 }
 activeQte?:Qte;
 private pendingQte?:()=>void;
 /** 心肺复苏的伤员：躺在任务点旁边的一具人体，QTE 关闭后收起 */
 private casualty?:THREE.Group;
 private casualtyModel?:Casualty;
 private casualtyRig?:ActorRig;
 private casualtyPosed=false;
 /** 某个 XZ 上方的可站立高度：从玩家腰高处往下打一条竖直射线，取最近的实体表面。
  *  以前固定从 y=40 起打，进楼里会先命中天花板/屋面，掉落物就被放在 3.2 m 的屋顶上
  *  （行政楼武器库「物资不显示但能拾取」就是这个）。现在射线起点跟着玩家走。 */
 groundHeightAt(x:number,z:number):number{
  const base=this.player.translation().y+2;
  const ray=new RAPIER.Ray({x,y:base,z},{x:0,y:-1,z:0});
  const hit=this.physics.castRay(ray,base+.6,true);
  return hit?base-hit.timeOfImpact+.01:0;
 }
 /** 掉落物专用贴地高度：只认「玩家这一层」的地面。
  *  曾经的做法是从 60 m 高空正打取这一列最上面的实心面，再用 topY<=py+2.2 兜底。
  *  行政楼东北角武器库（74,93）的顶板顶面正好是 3.2 m，而玩家站在库房地砖上时
  *  py≈1.1、py+2.2=3.3 > 3.2，于是顶板顶面被当成地面——整批沙鹰/武士刀/急救包
  *  全都生成到小屋屋顶上（用户反馈）。顶板、雨棚、二楼楼板都在玩家头顶上方，
  *  正确的起点必须低于它们：从玩家头顶往下打，落到手里的永远是脚下这一层。 */
 dropHeight(x:number,z:number){
  const py=this.player.translation().y;
  // ① 从头顶往下打：天花板/雨棚/屋面在起点以上，射线碰不到，物资只会落在玩家这一层，
  //    也能正确落在箱盖、桌面这类比脚面高一点的东西上。
  const head=py+.6;
  const down=new RAPIER.Ray({x,y:head,z},{x:0,y:-1,z:0});
  const hit=this.physics.castRay(down,Math.max(10,head+2),true);
  // toi≈0 说明起点就在实体里（落点嵌进墙/楼板），这种结果不能当高度用，走下面的兜底。
  if(hit&&hit.timeOfImpact>.05)return head-hit.timeOfImpact+.01;
  // ② 头顶这一列什么都没打到（悬空、深坑）：才退回整列最上面的实心面，
  //    并且必须低于头顶，绝不把物资摆到屋顶上。
  const up=new RAPIER.Ray({x,y:60,z},{x:0,y:-1,z:0});
  const top=this.physics.castRay(up,140,true);
  const topY=top?60-top.timeOfImpact+.01:-1;
  if(topY>=0&&topY<=head)return topY;
  const near=this.groundHeightAt(x,z);
  if(near>.01&&near<=head)return near;
  return Math.max(0,topY>=0&&topY<=head?topY:0);
 }
 private outdoorFloor(x:number,z:number){
  const ray=new RAPIER.Ray({x,y:1.5,z},{x:0,y:-1,z:0});
  const hit=this.physics.castRay(ray,3,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  return hit?1.5-hit.timeOfImpact:0;
 }
 spawnCasualty(x:number,z:number){
  this.clearCasualty();
  // 蒙皮平民模型绕 X 轴放倒后渲染位置会跑，改用专门搭的躺姿人体（见 casualty.ts）
  const model=buildCasualty(0);
  const group=model.group;
  group.position.set(x,this.outdoorFloor(x,z),z);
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
  if(load){try{const v=readSave(this.selectedMode);if(!v)throw Error();data=v;}catch{this.toast('存档不可用，请重新开始。');return;}}
  if(data?.character&&!await this.chooseCharacter(data.character))return;
  if(!this.avatar)void this.chooseCharacter(this.character);
  this.thirdPerson=data?.thirdPerson??false;this.frontView=!this.thirdPerson&&!!data?.frontView;
  this.mode=data?.mode??this.selectedMode;
  this.flying=this.mode==='explore'&&!!data?.flying;this.tour.reset();this.ping=null;
  this.feed.reset();this.dialogue.history.length=0;this.questUntil=this.simTime+9;
  $('hud').classList.remove('still');$('route').hidden=true;$('hold-ring').hidden=true;
  $('pause-extra').textContent=this.mode==='campaign'?'对话回顾　J':'校园取景　O';
  const startWeather=data?.weather??(this.mode==='explore'?$<HTMLSelectElement>('climate').value as Weather:this.requestedWeather);
  if(this.mode==='campaign')this.resetCampaignSession();else this.campaign.active=false;
  if(this.mode==='campaign'){this.thirdPerson=false;this.frontView=false;}
  if(this.mode==='campaign')this.applyEmptyLoadout();else if(data)this.applyKit(data.cls);else this.applyKit(this.cls);
  this.stage=data?.stage??0;this.elapsed=data?.elapsed??0;this.health=data?.health??100;this.kills=data?.kills??0;this.medkits=0;this.collected=new Set(data?.looted??[]);this.stamina=100;
  this.armor=data?.armor??this.armor;this.weapon=data?.weapon??this.weapon;if(data){this.ammo={...this.ammo,...data.ammo};this.reserve={...this.reserve,...data.reserve};}
  if(this.weapon!=='fists'&&!this.loadout.includes(this.weapon))this.weapon=this.loadout[0];
  this.clearBladeWaves();this.rockets.clear();
  this.holdTime=0;this.waveCount=0;this.waveTimer=0;this.driving=false;this.vehicleSpeed=0;
  const position=data?.position??{x:22,y:1,z:194};this.previousPosition.set(position.x,position.y,position.z);this.player.setTranslation(position,true);this.player.setNextKinematicTranslation(position);this.yaw=data?.yaw??0;this.pitch=data?.pitch??0;this.vy=0;this.speed.set(0,0,0);this.keys.clear();this.boardSpeed=0;this.extractHold=0;this.shotCooldown=0;this.reloadTime=0;this.autosaveTime=0;this.accumulator=0;this.finished=false;this.active=true;this.damageOpacity=0;this.landing.reset();this.grounded=false;
  if(this.mode==='explore'&&!data){
   this.placeVisitor(Number($<HTMLSelectElement>('departure').value));
  }
  for(const l of this.loot){l.collected=this.collected.has(l.id);l.mesh.visible=this.mode==='campaign'&&!l.collected;}
  this.drones.forEach((d,i)=>{d.health=data?.unitHealth[i]??100;d.mesh.position.copy(d.home);d.mesh.visible=this.mode==='campaign'&&d.health>0&&(d.ally||d.stage===this.stage);d.cooldown=2;});
  for(const e of [...this.effects,...this.arrows])this.scene.remove(e.mesh);this.effects=[];this.arrows=[];
  this.vehicleChapter=-1;this.hideVehicle();
  if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}this.heliStage=0;
  this.avatar?.setWeapon(this.weapon);this.equipment.build(this.weapon);this.equipment.root.visible=this.mode==='campaign';this.setWeather(startWeather);$<HTMLSelectElement>('weather').value=this.weather;$('menu').classList.add('hidden');$('hud').classList.remove('hidden','photo-hidden');$('hud').classList.toggle('exploring',this.mode==='explore');$('ending').classList.add('hidden');$('mode-label').textContent=this.mode==='campaign'?'CAMPAIGN / 明湖行动 · 新生':`CAMPUS WALK / 纯漫游`;this.sound.init();this.updateHUD();this.resume();
  if(this.mode==='campaign'){
   // 旧存档 / 旧版本可能还留着南门队友：战役统一清掉，不再有友军实体
   for(const d of this.drones)if(d.ally){d.health=0;d.dead=0;d.fire=0;d.aimBlend=0;d.mesh.visible=false;}
   this.readPlayerName();
   if(load&&this.readCampaignSave()){
    this.initPatrols();
   }else{
    this.vehicleHealth=1000;this.vehicleDestroyed=false;this.vehicleChapter=-1;this.vehicleSmoke.visible=false;this.setVehicleWreckAppearance(false);this.vehicle.position.copy(this.vehicleSeat);
    this.bag.reset();this.coins=0;this.journal.setNotes([]);setCoins(0);
    await this.chooseCharacter(randomCharacter());
    this.campaign.start();this.spawnStashes();this.initPatrols();
   }
   this.syncLoadout();this.syncSlots();
   this.toast(load?'已继续 · '+this.campaign.stepDef.title:'明湖行动 · 从南门开始。X 看录取通知书。');
  }
  this.syncVehicle();
 }
 resume(){if(this.finished)return;for(const id of ['pause','map','inventory','settings'])$(id).classList.add('hidden');this.paused=false;this.keys.clear();this.firing=false;this.aim=false;this.clock.getDelta();void this.lock();this.sound.init();}
 pause(show=true){
  this.tour.stopSpeech();
  $('pause-summary').textContent=(this.mode==='campaign'?this.campaign.stepDef.title:$('location').textContent)+'　 /　'+Math.floor(this.elapsed/60)+' 分钟';
  this.bladeCharge=undefined;if(this.journal.stage>0)this.closeLetter();this.paused=true;this.keys.clear();this.firing=false;this.aim=false;document.exitPointerLock();if(show)$('pause').classList.remove('hidden');}
  home(){this.tour.reset();this.clearBladeWaves();this.rockets.clear();this.dialogue.close();this.journal.close();this.pendingQte=undefined;$('qte-layer').classList.add('hidden');$('qte-layer').innerHTML='';showBoss(false);if(this.avatar)this.avatar.root.visible=false;if(this.active&&!this.finished)this.save(false);this.active=false;this.paused=true;this.finished=false;this.driving=false;this.minigunMounted=false;document.body.classList.remove('minigun-mounted');document.getElementById('minigun-hud')?.remove();document.exitPointerLock();this.equipment.root.visible=false;this.hideVehicle();if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}for(const id of ['hud','pause','ending','settings','map','inventory','select'])$(id).classList.add('hidden');$('menu').classList.remove('hidden');$('damage').style.opacity='0';$('frost').style.opacity='0';this.setWeather('sunset');this.checkSave();}
 openSettings(fromPause:boolean){
  $<HTMLSelectElement>('weather').value=this.active?this.weather:this.selectedMode==='explore'?$<HTMLSelectElement>('climate').value:this.requestedWeather;
  this.settingsFromPause=fromPause;$('settings').classList.remove('hidden');if(fromPause)$('pause').classList.add('hidden');}
 closeOverlay(id:string){
  if(id==='map')this.tour.stopSpeech();
  if(id==='guide'&&this.active)$('pause').classList.remove('hidden');if(id==='shop'){this.closeShop();return;}$(id).classList.add('hidden');if(id==='map'&&!['pause','inventory','settings','ending'].some(o=>!$(o).classList.contains('hidden'))){this.resume();return;}if(id==='settings'&&this.settingsFromPause){$('pause').classList.remove('hidden');this.settingsFromPause=false;}else if(id==='map'||id==='inventory')this.resume();}
 openMap(){
  this.pause(false);
  const tour=this.mode==='explore',status=$('map-status');
  $('map').classList.remove('hidden');
  $('map').classList.toggle('explore-map',tour);
  this.drawMap($<HTMLCanvasElement>('full-map'),true);
  $('map-title').textContent=tour?'校园导览':'地图与任务';
  if(tour){
   status.textContent='点编号预览路线　·　点空地自由传送　·　上北下南';
   this.showStops();return;
  }
  const {chapter,stepIndex,stepDef}=this.campaign;
  updateMissionList(chapter,stepIndex);
  status.textContent=`第 ${chapter+1} 章 · ${stepDef.title}\n${stepDef.hint}\n点击地图标记，再点取消 · 上北下南`;
  if(this.campaign.canSkipOptional()){
   const skip=document.createElement('button');
   skip.id='skip-optional';skip.className='secondary';skip.textContent='跳过支线，继续主线';
   skip.onclick=()=>{this.campaign.skip();this.closeOverlay('map');};
   status.append(document.createElement('br'),skip);
  }
  $('mission-list').querySelector('.current')?.scrollIntoView({block:'nearest'});
 }
 openInventory(){
  if(this.mode!=='campaign')return;
  if(this.driving||this.activeQte||this.tugMatch||this.skate?.active||this.minigunMounted){
   this.toast('结束当前操作后再打开背包');return;
  }
  this.pause(false);$('inventory').classList.remove('hidden');
  this.refreshInventory(true);
 }
 private refreshInventory(open=false){
  const p=this.player.translation();
  const slots=this.bag.items.map((id,i):Gear|null=>{
   if(!id)return null;
   const def=ITEMS[id],w=def.weapon,count=this.bag.countAt(i);
   const kind=def.kind==='weapon'?'装备':def.kind==='key'?'任务':def.kind==='tool'?'工具':'补给';
   const detail=w?(WEAPONS[w].capacity?`${this.bag.clipAt(i)} / ${this.reserve[w]??0}`:'近战装备'):
    (count>1?'× '+count+'　':'')+(def.note??(def.heal?'生命 +'+def.heal:''));
   return {name:def.name,kind,detail,locked:!def.droppable};
  });
  const near=this.pickups.flatMap((pick,id)=>{
   if(!this.pickupReachable(pick.mesh))return [];
   const mesh=pick.mesh.position,dist=Math.hypot(mesh.x-p.x,mesh.z-p.z);
   const def=ITEMS[pick.item],count=pick.count??1;
   const kind:Gear['kind']=def.kind==='ammo'?'弹药':def.kind==='key'?'任务':def.kind==='weapon'?'装备':def.kind==='tool'?'工具':'补给';
   return [{id,dist,kind,name:def.name,detail:(count>1?'× '+count+'　':'')+dist.toFixed(1)+' m'}];
  }).sort((a,b)=>a.dist-b.dist);
  const data={slots,near,hand:this.heldSlot??this.weaponSlot(),health:this.health,reserve:`护甲　${Math.round(this.armor)}\n金币　${this.coins}`};
  if(open)this.inventory.open(data);else this.inventory.render(data);
 }
 checkSave(){
  const mode=this.selectedMode,data=readSave(mode),campaign=mode==='campaign';
  $('continue').classList.toggle('hidden',!data);
  $('start').querySelector('b')!.textContent=data?'重新开始':campaign?'从南门出发':'开始参观';
  $('mode-desc').textContent=campaign?'南门报到　 /　单人剧情':'自由探索　 /　地图传送与实景对照';
  if(!data)return;
  let chapter=0,date='',image='';
  try{
   if(campaign)chapter=JSON.parse(localStorage.getItem(CAMPAIGN_KEY)??'{}').chapter??0;
   date=localStorage.getItem(mode+'-date')??'';
   image=localStorage.getItem(mode+'-image')??'';
  }catch{}
  $('save-description').textContent='继续 · '+(campaign?CHAPTERS[chapter]?.title??'战役':'参观');
  $('mode-desc').textContent='上次保存　'+date+'　 /　已游玩 '+Math.floor(data.elapsed/60)+' 分钟';
  $('checkpoint').hidden=!image;
  if(image)$<HTMLImageElement>('checkpoint').src=image;
 }
 private savePreview(){
  try{
   localStorage.setItem(this.mode+'-date',new Date().toLocaleString('zh-CN',{hour12:false}));
   const canvas=document.createElement('canvas');canvas.width=144;canvas.height=81;
   this.cinematic.render(false);
   canvas.getContext('2d')!.drawImage(this.renderer.domElement,0,0,144,81);
   localStorage.setItem(this.mode+'-image',canvas.toDataURL('image/jpeg',.72));
  }catch{/* 缩略图失败不影响存档 */}
 }
 save(notify=true){if(!this.active||this.finished)return;const p=this.player.translation();const data:SaveData={version:3,mode:this.mode,cls:this.cls,character:this.character,thirdPerson:this.thirdPerson,frontView:this.frontView,flying:this.flying,elapsed:this.elapsed,stage:this.stage,health:this.health,armor:this.armor,kills:this.kills,medkits:this.medkits,looted:[...this.collected],unitHealth:this.drones.map(d=>Math.max(0,d.health)),ammo:{...this.ammo},reserve:{...this.reserve},weapon:this.weapon,position:{x:p.x,y:p.y,z:p.z},yaw:this.yaw,pitch:this.pitch,weather:this.weather};try{const legacy=localStorage.getItem(SAVE_KEY);
 if(this.mode==='campaign'&&legacy&&!localStorage.getItem(TOUR_KEY)&&readSave('explore'))localStorage.setItem(TOUR_KEY,legacy);
 localStorage.setItem(this.mode==='campaign'?SAVE_KEY:TOUR_KEY,JSON.stringify(data));if(this.mode==='campaign')this.writeCampaignSave();this.savePreview();if(notify)this.toast(this.mode==='explore'?'游览位置已保存。':'战役进度已保存。');}catch{if(notify)this.toast('无法保存到当前浏览器。');}}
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
 setWeather(weather:Weather,hour=0){this.weather=weather;const values={sun:{elev:42,az:250,turb:2.5,fog:'#b7c5cf',density:.0009,sun:'#fff2dd',power:3.5,sky:'#a3c3e2',ambient:.7},overcast:{elev:35,az:150,turb:15,fog:'#b4c3c6',density:.0023,sun:'#dce7e6',power:.6,sky:'#cbd4d4',ambient:1.15},snow:{elev:20,az:160,turb:20,fog:'#b8cbd2',density:.006,sun:'#d7e7ef',power:.6,sky:'#c4dbe5',ambient:1.2},sunset:{elev:8,az:275,turb:4,fog:'#c8a083',density:.0023,sun:'#ffb365',power:4.6,sky:'#9cafd0',ambient:.85},night:{elev:38,az:60,turb:14,fog:'#0b1420',density:.0034,sun:'#a9c2e0',power:.45,sky:'#243449',ambient:.44},rain:{elev:26,az:200,turb:9,fog:'#6f7c86',density:.0064,sun:'#c9d4d6',power:.55,sky:'#8c99a3',ambient:.95}}[weather];
  if(hour){
   values.elev=hour===12?65:hour===8?24:12;
   values.az=hour===12?180:hour===8?95:265;
  }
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
  const smoke=new THREE.Group();smoke.name='vehicle-damage-smoke';smoke.visible=false;
  const puffGeometry=new THREE.SphereGeometry(1,8,6);
  for(let i=0;i<5;i++){
   const material=new THREE.MeshStandardMaterial({color:i%2?'#454847':'#292f30',transparent:true,opacity:.24,depthWrite:false,roughness:1});
   const puff=new THREE.Mesh(puffGeometry,material);puff.position.set((i%2?-.18:.18),1.9+i*.24,2.25);puff.scale.setScalar(.22+i*.055);puff.userData.smokeOffset=i*.8;smoke.add(puff);this.vehicleSmokePuffs.push(puff);
  }
  g.add(smoke);this.vehicleSmoke=smoke;
  g.traverse(o=>{o.userData.vehicle=true;});
  g.position.copy(this.vehicleSeat);g.visible=false;this.scene.add(g);this.vehicle=g;
  // 第一人称引擎盖：挂在相机上，始终贴着画面下缘
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.9,.10,.95),paint);hood.position.set(0,-.66,-1.55);hood.name='vehicle-hood';hood.visible=false;this.camera.add(hood);this.vehicleHood=hood;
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
 switchWeapon(id:WeaponId){
  this.bladeCharge=undefined;
  if(id!=='fists'&&this.loadout.includes(id)&&this.heldSlot!==undefined){
   const held=this.bag.at(this.heldSlot);
   // 切枪时保留武器格；只清掉手上的耗材/工具。
   if(held&&ITEMS[held].kind!=='weapon'){this.heldSlot=undefined;this.clearHeldProp();}
  }
  if(this.weapon===id){
   if(WEAPONS[id].capacity)this.ammo[id]=this.clipAmmo();
   return;
  }
  if(id!=='fists'&&!this.loadout.includes(id))return;
  if(this.mode==='explore'&&id!=='letter')return;
  if(id!=='letter'&&this.weapon==='letter'&&this.mode==='explore')return;
  this.weapon=id;this.reloadTime=0;this.aim=false;
  if(WEAPONS[id].capacity)this.ammo[id]=this.clipAmmo();
  this.avatar?.setWeapon(id);this.equipment.build(id);this.equipment.root.visible=(this.mode==='campaign'||id==='letter')&&id!=='fists';this.sound.tone(240,.055,.07);
  if(id==='board')this.toast('单板已装备：雪地上按 Shift 加速滑行，左右移动转向，松开前进减速。');
  if(id==='fists')this.toast('空手 · 手上没有武器了。');
 }
 /** 选中十格背包中的一格：枪切枪并记住弹匣格、耗材拿到手上、钥匙格切空手。 */
 selectSlot(index:number){
  if(!this.bagAccessible)return;
  const id=this.bag.at(index);
  // 空格子也照样“选中”：手是空的，但格子高亮留在这里，不会自己跳到别的格。
  if(!id){this.holdEmpty(index);return;}
  if(id==='letter'){this.releaseHeld();this.toggleLetter();return;}
  const def=ITEMS[id];
  // 耗材、钥匙、工具都不再“一切就后用”：先拿到手上，左键才动手。
  if(def&&(def.kind==='heal'||def.kind==='food'||def.kind==='key'||def.kind==='tool')){this.holdItem(index);return;}
  const weapon=def?.weapon;
  if(weapon){
   this.heldItem=undefined;this.clearHeldProp();
   this.heldSlot=index;
   this.switchWeapon(weapon);
   this.syncSlots();
   return;
  }
  this.releaseHeld();this.switchWeapon('fists');
 }
 /** 拿在手上：右手模型换成物件本身，左键才触发使用。*/
 holdItem(index:number){
  const id=this.bag.at(index);
  if(!id)return;
  this.weapon='fists';this.reloadTime=0;this.aim=false;this.firing=false;
  this.avatar?.setWeapon('fists');
  this.equipment.root.visible=false;
  // 顺序不能反：buildHeldProp 开头的 clearHeldProp 会把 heldItem 清空，
  // 先记 id 再建模型的话，手上的东西永远是「未知物品」，左键也用不出来。
  this.buildHeldProp(id);
  this.heldSlot=index;this.heldItem=id;
  const name=ITEMS[id].name;
  if(this.paused)return;
  this.toast(id==='extinguisher'?`${name} · 按住左键持续喷射`:`${name} · 单击左键使用`);
 }
 private buildHeldProp(id:ItemId){
  this.clearHeldProp();
  const group=new THREE.Group();
  group.name='held-item';
  const spray=id==='extinguisher';
  group.position.set(spray?.24:.19,spray?-.30:-.20,spray?-.50:-.44);
  group.rotation.set(spray?.14:-.12,spray?.34:.5,spray?.05:.06);
  const model=buildHoldModel(id);
  if(model){
   const box=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
   const span=Math.max(box.x,box.y,box.z)||.1;
   model.scale.multiplyScalar(.155/span);
   if(spray)model.rotation.set(-.22,0,-.06);
   group.add(model);
  }
  // 只在相机层显示物件本身：手和袖子由角色模型提供，
  // 这里再画一双手就会和武器自带的两只手叠在一起。
  group.traverse(o=>{o.layers.set(1);});
  this.camera.add(group);this.heldProp=group;
 }
 /** 把手上的模型摘掉，但不动选中格：丢完东西还站在这一格上。 */
 private clearHeldProp(){
  if(this.heldProp){
   this.camera.remove(this.heldProp);
   this.heldProp.traverse(o=>{
    const mesh=o as THREE.Mesh;
    if(mesh.isMesh){mesh.geometry?.dispose();const material=mesh.material;if(Array.isArray(material))material.forEach(m=>m.dispose());else material?.dispose();}
   });
   this.heldProp=undefined;
  }
  this.heldItem=undefined;this.sprayTime=0;
 }
 /** 信号棒：操场起降点、身上有打火机才点得着，点燃后引来撤离直升机。 */
 syncPlacedFlare(){
  if(this.placedFlare){this.scene.remove(this.placedFlare);this.placedFlare.geometry.dispose();(this.placedFlare.material as THREE.Material).dispose();this.placedFlare=undefined;}
  if(!this.flarePlaced||this.flareLit)return;
  const m=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.65,12),new THREE.MeshStandardMaterial({color:'#dc6b37'}));
  m.position.set(-173,.48,-206);m.name='placed-signal-flare';this.scene.add(m);this.placedFlare=m;
 }
 lightFlare(){
  if(this.flareLit)return true;
  if(this.c4Remaining<=0){this.toast('先安装 C4，启动倒计时。');return false;}
  const p=this.player.translation();
  if(Math.hypot(p.x+173,p.z+206)>2.5||Math.abs(p.y-1)>2){this.toast('到操场中心机座西侧的信号点操作。');return false;}
  if(!this.flarePlaced){
   const index=this.bag.indexOf('flare');
   if(index<0){this.toast('需要信号棒。');return false;}
   if(this.heldItem!=='flare'){this.toast('先选中信号棒，再按 F 放置。');return false;}
   this.bag.takeAt(index);this.flarePlaced=true;this.releaseHeld();this.syncPlacedFlare();this.syncSlots();this.syncLoadout();
   this.toast('信号棒已放置 · 选中打火机后按 F 点燃');return false;
  }
  const target=new THREE.Vector3(-173,.5,-206).sub(this.firstPersonEye);
  if(this.camera.getWorldDirection(new THREE.Vector3()).dot(target.normalize())<.65){this.toast('面向已经放置的信号棒再点火。');return false;}
  const lighter=this.bag.indexOf('lighter');
  if(lighter<0||this.heldItem!=='lighter'){this.toast('选中打火机后按 F 点燃已放置的信号棒。');return false;}
  this.bag.takeAt(lighter);this.flareLit=true;this.releaseHeld();this.syncPlacedFlare();this.sound.tone(180,.9,.22,90);
  this.toast('信号已点燃 · 100 秒后直升机落地');this.syncLoadout();this.syncSlots();return true;
 }
 /** 选中一个空格子：手空着，但这一格仍然是当前选中格。 */
 holdEmpty(index:number){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  this.heldSlot=index;
  this.clearHeldProp();
  this.weapon='fists';this.reloadTime=0;this.aim=false;this.firing=false;
  this.avatar?.setWeapon('fists');
  this.equipment.root.visible=false;
  this.syncSlots();
 }
 releaseHeld(){
  if(this.heldSlot===undefined&&!this.heldProp)return;
  this.heldSlot=undefined;
  this.clearHeldProp();
  const back=this.loadout.find(id=>id!=='letter'&&id!=='fists')??'fists';
  this.switchWeapon(back);
 }
 /** 左键：手上这格做什么，取决于它是什么。*/
 useHeld(){
  const index=this.heldSlot,id=this.heldItem;
  if(index===undefined||!id)return;
  if(!this.bag.at(index)||this.bag.at(index)!==id){this.releaseHeld();return;}
  const def=ITEMS[id];
  // 大力丸挂在 heal 类上但 heal 是 0：得先拦下来，别被回血分支吃掉。
  if(id==='strength-pill'){
   this.bag.removeAt(index);
   this.strengthActive=true;this.maxStamina=Math.max(this.maxStamina,500);this.stamina=this.maxStamina;
   this.sound.tone(300,.3,.14,520);
   this.toast('大力丸下肚 · 体力上限 500');
   this.syncLoadout();this.syncSlots();
   this.releaseHeld();return;
  }
  if(def.kind==='heal'||def.kind==='food'){
   this.firing=false;
   if(this.useItem(index)&&!this.bag.at(index))this.holdEmpty(index);
   return;
  }
  if(id==='extinguisher'){this.sprayTime=0;this.sound.noise(.4,.35,1400);return;}
  if(id==='flare'||id==='lighter'){this.toast('选中道具后，到操场信号点按 F 操作。');return;}
  if(id==='key-car'){this.toast('皮卡钥匙：走到车边按 F 上车。');return;}
  this.toast(`${def.name} 现在还用不上。`);
 }
 /** 用掉一格里的一个回血品（急救包/ 汉堡 / 炸鸡 / 薯条），叠着的只减数量。*/
 useItem(index:number){
  if(!this.bagAccessible)return false;
  const id=this.bag.at(index);
  if(!id)return false;
  const def=ITEMS[id];
  if(def.kind!=='heal'&&def.kind!=='food'){this.toast(`${def.name} 不能直接使用。`);return false;}
  // 回血品满血也能吃：玩家想清背包、想听个响都随他，不拦。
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
  // 弹药永远不占格：直接进备弹。
  const def=ITEMS[item];
  if(def.kind==='ammo'&&def.ammo){
   this.reserve[def.ammo.id]=(this.reserve[def.ammo.id]??0)+def.ammo.n;
   this.syncLoadout();this.syncSlots();
   return true;
  }
  if(this.bag.add(item)<0){
   const p=this.player.translation();
   this.spawnPickup(item,x??p.x+1,z??p.z+1);
   this.toast(`背包满了 · ${ITEMS[item].name} 掉在脚下`);
   return false;
  }
  this.syncLoadout();this.syncSlots();
  return true;
 }
 reload(){if(this.mode==='explore')return;const w=WEAPONS[this.weapon];const clip=this.clipAmmo();if(this.reloadTime>0||!w.capacity||clip>=w.capacity||(this.reserve[this.weapon]??0)<=0)return;this.reloadTime=w.reload;this.sound.reload(this.weapon==='ak'||this.weapon==='thompson'||this.weapon==='awp'?'rifle':this.weapon==='m72'?'shotgun':'pistol');}
  private shotAimHit(origin:THREE.Vector3,direction:THREE.Vector3,range:number){
   const endpoint=origin.clone().addScaledVector(direction,range),solids=this.campus.solidIndex.query(origin,endpoint,.12);
   const targets=[...solids,...(this.vehicle.visible?[this.vehicle]:[]),...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.hitProxy??d.mesh)];
   this.ray.set(origin,direction);this.ray.far=range;return this.ray.intersectObjects(targets,true)[0];
  }
 shoot(){if(this.minigunMounted||this.skate?.active)return;if(this.mode==='explore'||this.weapon==='letter'||this.paused||!this.active||this.finished||this.shotCooldown>0||this.reloadTime>0)return;const w=WEAPONS[this.weapon];
  if(isFirearm(this.weapon)){
    if(this.motion.sprint||this.equipment.obstruction>.58)return;
    const barrel=this.firingMuzzle.clone().sub(this.firstPersonEye),distance=barrel.length();
    if(this.sceneClearance(this.firstPersonEye,barrel,distance,.035)<distance-.01)return;
  }
  if(w.capacity&&this.clipAmmo()<=0){this.reload();return;}if(w.capacity)this.setClipAmmo(this.clipAmmo()-1);this.shotCooldown=w.interval;this.equipment.fire();this.sound.shot(this.weapon);
  const direction=new THREE.Vector3();this.camera.getWorldDirection(direction);const origin=this.camera.position.clone();
  if(this.weapon==='m72'){
     const hit=this.shotAimHit(origin,direction,w.range);
    const muzzle=this.firingMuzzle,point=hit?.point??origin.clone().addScaledVector(direction,w.range);this.rockets.fire(muzzle,point.sub(muzzle).normalize());
  }else if(this.weapon==='bow'){const arrow=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.85,5),new THREE.MeshStandardMaterial({color:'#b6a472'}));arrow.position.copy(origin).addScaledVector(direction,.8);arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);this.scene.add(arrow);this.arrows.push({mesh:arrow,velocity:direction.multiplyScalar(58),life:4});}
  else {if((this.weapon==='ak'||this.weapon==='thompson')&&!this.aimActive){direction.x+=(Math.random()-.5)*.015;direction.y+=(Math.random()-.5)*.015;direction.normalize();}
   if(isFirearm(this.weapon)){
     const hit=this.shotAimHit(origin,direction,w.range);
    const aimPoint=hit?.point??origin.clone().addScaledVector(direction,w.range),muzzle=this.firingMuzzle;
    this.castShot(muzzle,aimPoint.clone().sub(muzzle).normalize(),w.range,w.damage);
    }else {const hit=this.shotAimHit(origin,direction,100),aimPoint=hit?.point??origin.clone().addScaledVector(direction,100);this.castShot(this.firstPersonEye,aimPoint.sub(this.firstPersonEye).normalize(),w.range,w.damage);}}
  if(w.capacity)this.pitch=THREE.MathUtils.clamp(this.pitch+(this.weapon==='deagle'?.018:this.weapon==='ak'?.007:.003),-1.48,1.48);
 }
 /** 射线与站桩 NPC 的圆柱求交：蒙皮网格的包围球不随动画刷新，缩放/趴下的人经常整枪打空，
  *  这里用躯干圆柱兜一层，保证「对话完也能一枪打掉」。 */
 private npcAlongRay(origin:THREE.Vector3,direction:THREE.Vector3,maxDist:number):{id:string;dist:number}|undefined{
  let best:{id:string;dist:number}|undefined;
  for(const npc of this.npcs){
   if(npc.dead)continue;
   const c=npc.group.position;
   const ox=origin.x-c.x,oz=origin.z-c.z,oy=origin.y-(c.y+1.0);
   const a=direction.x*direction.x+direction.z*direction.z;
   if(a<1e-5)continue;
   const b=2*(ox*direction.x+oz*direction.z);
   const cc=ox*ox+oz*oz-.68*.68;
   const disc=b*b-4*a*cc;
   if(disc<0)continue;
   const root=Math.sqrt(disc);
   const t=(-b-root)/(2*a);
   if(t<0||t>maxDist)continue;
   const y=oy+direction.y*t;
   // 覆盖面从脚到举起手臂的高度：平视时准星略高于头顶也要能命中。
   if(Math.abs(y)>1.3)continue;
   if(!best||t<best.dist)best={id:npc.id,dist:t};
  }
  return best;
 }
 castShot(origin:THREE.Vector3,direction:THREE.Vector3,range:number,damage:number){
   const endpoint=origin.clone().addScaledVector(direction,range);
   const solids=this.campus.solidIndex.query(origin,endpoint,.12);
   const nearRay=(point:THREE.Vector3,radius:number)=>{const along=(point.x-origin.x)*direction.x+(point.y-origin.y)*direction.y+(point.z-origin.z)*direction.z;if(along<0||along>range)return false;const dx=origin.x+direction.x*along-point.x,dy=origin.y+direction.y*along-point.y,dz=origin.z+direction.z*along-point.z;return dx*dx+dy*dy+dz*dz<=radius*radius;};
   const drones=this.drones.filter(d=>{
    if(d.health<=0||!d.mesh.visible)return false;
    const type=d.mesh.userData.bossType as string|undefined;
    if(type==='dragon')return true; // 由随骨骼移动的包围盒筛选，短射线也能命中翼尖。
    const center=d.mesh.position.clone().add(new THREE.Vector3(0,type==='tiger'?2.1:1,0));
    return nearRay(center,type==='tiger'?4.8:1.6);
   });
   const npcGroups=this.npcs.filter(n=>!n.dead&&nearRay(n.group.position.clone().add(new THREE.Vector3(0,1,0)),1.05)).map(n=>n.group);
   this.ray.set(origin,direction);this.ray.far=range;
    const targets=[...solids,...(this.vehicle.visible?[this.vehicle]:[]),...drones.map(d=>d.hitProxy??d.mesh),...npcGroups];
  const hit=this.ray.intersectObjects(targets,true)[0];
   const solidHit=this.ray.intersectObjects(solids,true)[0];
  const npcHit=this.npcAlongRay(origin,direction,Math.min(range,80));
  if(npcHit&&(!solidHit||solidHit.distance>npcHit.dist+.05)&&(!hit||hit.object.userData.npc!==undefined||hit.distance>npcHit.dist+.05)){
   const point=origin.clone().addScaledVector(direction,npcHit.dist);
   const npc=this.npcs.find(n=>n.id===npcHit.id);
   if(npc)this.feedback.emit({point,object:npc.group,distance:npcHit.dist,face:undefined} as unknown as THREE.Intersection);
   this.hurtNpc(npcHit.id,damage);
   if(range>10)this.tracer(origin.clone().add(new THREE.Vector3(0,-.12,0)),point,'#f3d39a',.045);
   return true;
  }
  const end=hit?.point??origin.clone().addScaledVector(direction,Math.min(range,80));if(range>10)this.tracer(origin.clone().add(new THREE.Vector3(0,-.12,0)),end,'#f3d39a',.045);
  const coverHit=this.covers.find(c=>c.mesh===hit?.object);
  if(!hit){return false;}const npcId=hit.object.userData.npc as string|undefined;if(npcId!==undefined){this.feedback.emit(hit);this.hurtNpc(npcId,damage);return true;}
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
   if(hit.object.userData.vehicle){this.damageVehicle(damage);return true;}
  this.feedback.emit(hit);this.sound.impact(surfaceOf(hit.object,hit.face?.materialIndex));const index=hit.object.userData.drone;if(index!==undefined){const d=this.drones[index];if(d.ally||d.health<=0)return true;const weakpoint=!!hit.object.userData.bossWeakpoint;const stagger=this.bossAI?.mode==='stagger'&&this.bossState?.index===index;d.health-=damage*(weakpoint?2:1)*(stagger?2.5:1);d.hit=.25;this.hitTime=.13;this.sound.tone(500,.035,.08);if(weakpoint)this.toast('命中 Boss 头部弱点 · 伤害翻倍');if(d.health<=0){this.recordElimination(d,this.minigunMounted?'固定机位':WEAPONS[this.weapon].name);d.health=0;d.dead=.001;this.sound.noise(.4,.4,800);for(let i=0;i<7;i++)this.debris(hit.point);if(this.mode==='campaign'){this.coins+=35;setCoins(this.coins);}}}
  const body=hit.object.userData.body as RAPIER.RigidBody|undefined;if(body)body.applyImpulseAtPoint({x:direction.x*45,y:Math.max(8,direction.y*45),z:direction.z*45},{x:hit.point.x,y:hit.point.y,z:hit.point.z},true);return true;
 }
 tracer(a:THREE.Vector3,b:THREE.Vector3,color:string,life=.08){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineBasicMaterial({color,transparent:true,opacity:.8}));this.scene.add(line);this.effects.push({mesh:line,life});}
 impact(p:THREE.Vector3){const m=new THREE.Mesh(new THREE.SphereGeometry(.08,5,5),new THREE.MeshBasicMaterial({color:'#ecd49c'}));m.position.copy(p);this.scene.add(m);this.effects.push({mesh:m,life:.12});}
 debris(p:THREE.Vector3){const m=new THREE.Mesh(new THREE.BoxGeometry(.12,.1,.15),new THREE.MeshStandardMaterial({color:'#6b8074',metalness:.6}));m.position.copy(p);this.scene.add(m);this.effects.push({mesh:m,life:1.7,velocity:new THREE.Vector3((Math.random()-.5)*9,3+Math.random()*4,(Math.random()-.5)*9)});}
 closestLoot(){if(this.mode==='explore')return undefined;const p=this.player.translation();let best:Loot|undefined,dist=3.5;for(const l of this.loot){if(l.collected)continue;const d=Math.hypot(l.mesh.position.x-p.x,l.mesh.position.z-p.z);if(d<dist){best=l;dist=d;}}return best;}
 private hideVehicle(){
  this.vehicle.visible=false;
  if(this.vehicleCollider){
   this.physics.removeRigidBody(this.vehicleCollider.parent()!);
   this.vehicleCollider=undefined;
  }
 }
 /** 清场后再创建皮卡实体，在下一次物理更新前处理车位内的玩家。 */
 syncVehicle(){
  if(!this.vehicle)return;
  const show=this.mode==='campaign'
   ?this.campaign.chapter>4||(this.campaign.chapter===4&&this.campaign.stepDef.id==='take')
   :KITS[this.cls].vehicle;
  if(!show){this.hideVehicle();return;}
  if(this.vehicleCollider)return;
  if(this.vehicleChapter<0){
   this.vehicleChapter=this.mode==='campaign'?this.campaign.chapter:-1;
   this.vehicle.position.copy(this.vehiclePark);
   this.vehicleYaw=Math.PI*.5;this.vehicle.rotation.y=this.vehicleYaw;
  }
  this.vehicleCollider=createVehicleCollider(this.physics,this.vehicle.position,this.vehicleYaw);
  if(!this.driving){
   const spot=clearVehicleOverlap(this.physics,this.collider,this.vehicleCollider,this.vehicleYaw);
   if(spot){
    this.player.setTranslation(spot,true);this.player.setNextKinematicTranslation(spot);
    this.previousPosition.copy(spot);this.speed.set(0,0,0);this.vy=0;
   }
  }
  this.vehicle.visible=true;
 }
  private setVehicleWreckAppearance(destroyed:boolean){
   const soot=new THREE.Color('#303434');
   this.vehicle.traverse(o=>{const mesh=o as THREE.Mesh;if(!mesh.isMesh)return;for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(material instanceof THREE.MeshStandardMaterial){
    const saved=material.userData.vehicleOriginal as {color:THREE.Color;emissive:THREE.Color;intensity:number}|undefined;
    if(!saved)material.userData.vehicleOriginal={color:material.color.clone(),emissive:material.emissive.clone(),intensity:material.emissiveIntensity};
    const original=material.userData.vehicleOriginal as {color:THREE.Color;emissive:THREE.Color;intensity:number};
    if(destroyed){material.color.copy(original.color).lerp(soot,.72);material.emissive.set('#1d100b');material.emissiveIntensity=.34;}
    else{material.color.copy(original.color);material.emissive.copy(original.emissive);material.emissiveIntensity=original.intensity;}
   }});
  }
  damageVehicle(amount:number){
   if(!this.vehicle.visible||this.vehicleDestroyed||amount<=0)return;
   const before=this.vehicleHealth;this.vehicleHealth=Math.max(0,before-amount);
   if(before>100&&this.vehicleHealth<=100){this.vehicleSmoke.visible=true;this.toast('皮卡严重受损 · 引擎开始冒烟');}
   if(this.vehicleHealth>0)return;
   this.vehicleDestroyed=true;this.vehicleSpeed=0;this.vehicleSmoke.visible=false;
   this.sound.noise(.72,.75,360,'lowpass');this.sound.tone(58,.48,.4,26);
   const point=this.vehicle.position.clone().add(new THREE.Vector3(0,1,0));
   const blast=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:'#ff8c38',transparent:true,opacity:.88,depthWrite:false}));
   blast.position.copy(point);blast.scale.setScalar(.35);this.scene.add(blast);this.effects.push({mesh:blast,life:.62,age:0,duration:.62,grow:3.4});
   this.explode(point,6.5,190,90,0);
   this.setVehicleWreckAppearance(true);
   if(this.driving)this.exitVehicle();
   this.toast('皮卡爆炸了 · 车辆已报废');
  }
  updateVehicleVisuals(){
   if(this.vehicleSmoke.visible){
    for(const puff of this.vehicleSmokePuffs){const phase=this.simTime*2+puff.userData.smokeOffset;puff.position.y=1.85+(phase%2.2)*.6;puff.position.x=Math.sin(phase*1.7)*.16;puff.scale.setScalar(.22+(phase%2.2)*.16);const material=puff.material as THREE.MeshStandardMaterial;material.opacity=.28*(1-(phase%2.2)/3.4);}
   }
   const panel=document.getElementById('vehicle-hud');
   if(panel){const p=this.player.translation(),near=this.mode==='campaign'&&!this.minigunMounted&&this.vehicle.visible&&Math.hypot(p.x-this.vehicle.position.x,p.z-this.vehicle.position.z)<12;panel.classList.toggle('hidden',!near);const value=document.getElementById('vehicle-health-value'),fill=document.getElementById('vehicle-health-bar');if(value)value.textContent=`${Math.round(this.vehicleHealth)} / 1000`;if(fill)fill.style.width=`${this.vehicleHealth/10}%`;panel.classList.toggle('critical',this.vehicleHealth<=100&&this.vehicleHealth>0);panel.classList.toggle('destroyed',this.vehicleDestroyed);}
  }
  private ramEnemies(from:THREE.Vector3,to:THREE.Vector3){
   if(this.vehicleDestroyed||Math.abs(this.vehicleSpeed)<3)return;
   const travel=Math.hypot(to.x-from.x,to.z-from.z),samples=Math.max(1,Math.ceil(travel/.22));
   for(const d of this.drones){if(d.ally||d.health<=0||!d.mesh.visible)continue;
    let struck=false;
    for(let i=1;i<=samples&&!struck;i++){
     const t=i/samples,x=THREE.MathUtils.lerp(from.x,to.x,t),z=THREE.MathUtils.lerp(from.z,to.z,t),dx=d.mesh.position.x-x,dz=d.mesh.position.z-z;
     const localX=dx*Math.cos(this.vehicleYaw)-dz*Math.sin(this.vehicleYaw),localZ=dx*Math.sin(this.vehicleYaw)+dz*Math.cos(this.vehicleYaw);
     if(d.mesh.position.y<2.1&&Math.abs(localX)<1.65&&Math.abs(localZ)<3.45)struck=true;
    }
    if(!struck)continue;
    d.health=0;d.dead=.001;this.recordElimination(d,'载具');this.coins+=35;setCoins(this.coins);this.sound.noise(.28,.24,180,'lowpass');
    for(let i=0;i<5;i++)this.debris(d.mesh.position.clone().add(new THREE.Vector3(0,1.1,0)));
   }
  }
  enterVehicle(){if(!this.vehicle.visible)return;if(this.vehicleDestroyed){this.toast('皮卡已经报废，无法驾驶。');return;}this.driving=true;this.vehicleSpeed=0;this.vehicleYaw=this.yaw;this.aim=false;this.firing=false;this.equipment.root.visible=false;this.vehicleHood.visible=false;this.yaw=this.vehicleYaw;this.pitch=-.18;this.camera.rotation.set(this.pitch,this.yaw,0);this.sound.tone(220,.16,.2,140);this.boardPassengers();
  this.toast(this.hasCarKey()?'上车：W/S 油门，A/D 转向，空格刹车，F 下车。后排还能坐 6 个人。':'上车了 · 但这车要皮卡钥匙才能开火（打火）。');}
 static readonly VEHICLE_SEATS=6;
 /** 车厢里第 i 个座位的局部坐标（皮卡货箱，站在车斗里）。 */
 static seatOffset(i:number){const col=i%2,row=Math.floor(i/2);return new THREE.Vector3((col-.5)*.78,1.62,1.05-row*.62);}
 /** 上车时把附近还活着的 NPC 招呼到车斗里，最多 6 个。 */
 boardPassengers(){
  const vp=this.vehicle.position;
  const near=this.npcs.filter(n=>!n.dead&&n.seat===undefined&&Math.hypot(n.group.position.x-vp.x,n.group.position.z-vp.z)<8).slice(0,Game.VEHICLE_SEATS);
  near.forEach((n,i)=>{n.seat=i;});
  if(near.length)this.toast(`上车 ${near.length} 人 · 车斗还能坐 ${Game.VEHICLE_SEATS-near.length} 个。`);
  this.syncPassengers();
 }
 releasePassengers(){
  if(!this.npcs.some(n=>n.seat!==undefined))return;
  const vp=this.vehicle.position;
  for(const n of this.npcs){
   if(n.seat===undefined)continue;
   n.seat=undefined;
   n.group.position.set(vp.x+(Math.random()-.5)*4,0,vp.z+(Math.random()-.5)*4+2);
  }
 }
 /** 把坐在车斗里的 NPC 贴到座位上（车动它们跟着动）。 */
 syncPassengers(){const vp=this.vehicle.position,yaw=this.vehicleYaw;for(const n of this.npcs){if(n.seat===undefined)continue;const o=Game.seatOffset(n.seat);const wx=vp.x+o.x*Math.cos(yaw)+o.z*Math.sin(yaw),wz=vp.z-o.x*Math.sin(yaw)+o.z*Math.cos(yaw);n.group.position.set(wx,vp.y+o.y,wz);n.group.rotation.y=yaw+Math.PI;}}
  exitVehicle(){this.releasePassengers();this.driving=false;this.vehicleSpeed=0;this.vehicleHood.visible=false;this.equipment.root.visible=this.mode==='campaign';const vp=this.vehicle.position;const side=new THREE.Vector3(Math.cos(this.vehicleYaw),0,-Math.sin(this.vehicleYaw)).multiplyScalar(2.6);const spot={x:vp.x+side.x,y:1.2,z:vp.z+side.z};this.player.setTranslation(spot,true);this.player.setNextKinematicTranslation(spot);this.previousPosition.set(spot.x,spot.y,spot.z);this.toast('下车。');}
 interact(){
  if(this.mode==='explore')return;
  if(this.skate?.active){this.stopSkate(false);return;}
  if(this.dialogue.busy){this.dialogue.advance();return;}
  if(this.pendingQte){const run=this.pendingQte;this.pendingQte=undefined;run();return;}
  if(this.driving){this.exitVehicle();return;}
  if(this.campaign.stepDef?.kind==='qte'&&this.campaign.stepDef.qte==='cpr'&&!this.aimsAtCasualty()){
   this.toast('准星对准伤员胸口后按 F 开始。');return;
  }
  // 优先完成操场任务，避免附近的车辆抢走交互键。
  if((this.campaign.stepDef.id==='signal'||this.campaign.stepDef.id==='board')&&this.campaign.interact())return;
  const p=this.player.translation();
  if(this.minigunMounted){this.dismountMinigun();return;}
  if(Math.hypot(p.x-Game.MINIGUN.x,p.z-Game.MINIGUN.z)<3.6&&this.campaign.stepDef.kind==='defend'){this.mountMinigun();return;}
  if(this.tryRelic())return;
  if(this.vehicle.visible&&Math.hypot(p.x-this.vehicle.position.x,p.z-this.vehicle.position.z)<6.2){this.enterVehicle();return;}
  // 勤勉楼的老板：F 打开铺子，关店才算采购完
  if(this.campaign.stepDef?.id==='buy'){this.openShop();return;}
  // AED：准星对准电极片 / 插头 / 绿键，再按 F
  if(this.campaign.stepDef?.kind==='aed'&&this.tryAed())return;
  if(this.campaign.interact())return;
  if(this.campaign.stepDef.kind!=='install'&&this.closestPickup()){this.pickupNearest();return;}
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
  void loadAsset('huey').then(ok=>{
   if(!ok||this.heli!==g)return;
   const model=copyAsset('huey')!.root;
   const blades=model.getObjectByName('Rotor');
   if(blades){
    const pivot=new THREE.Group();pivot.position.z=1.22;model.add(pivot);pivot.attach(blades);pivot.name='heli-rotor';
   }
   g.clear();model.position.y=-1.06;g.add(model);
  });
  g.position.set(-169,26,-200);this.scene.add(g);this.heli=g;this.heliStage=0;
  this.toast('直升机正在进场');
 }
 updateCampaign(dt:number){
  this.elapsed+=dt;this.updateC4(dt);if(this.finished)return;
  this.updateDrones(dt);this.updatePatrols(dt);this.updateMinigun(dt);
  this.syncVehicle();this.revealHiddenSpawns();this.syncQuestCard();
  this.updateDefendWaves();
  const def=this.campaign.stepDef;
  const skating=def.qte==='skate';
  if(skating&&!this.skate)this.skate=new SkateCourse(this.scene,this.physics);
  if(this.skate){if(this.skate.active&&this.skateToken!==this.campaign.stepToken)this.stopSkate(false);this.skate.setVisible(skating);}
  if(def&&def.kind==='aed'&&!this.aedGroup)this.spawnAed(def.x,def.z);
  else if(this.aedGroup&&(!def||def.kind!=='aed'))this.clearAed();
  if(this.keys.has('KeyF'))this.campaign.hold(dt);
  this.campaign.update(dt);
  const remaining=this.campaign.flightRemaining;
  if(this.campaign.chapter===13&&(this.campaign.stepDef.id==='board'||(this.campaign.stepDef.kind==='defend'&&remaining<=8))){
   this.spawnHeli();
   const heli=this.heli!;
   const rotor=heli.getObjectByName('heli-rotor');if(rotor)rotor.rotation.y+=dt*24;
   const ground=this.outdoorFloor(heli.position.x,heli.position.z)+1.06;
   heli.position.y=ground+(26-ground)*THREE.MathUtils.smoothstep(remaining,0,8);
   if(!remaining&&this.heliStage!==1){
    this.heliStage=1;
    if(this.minigunMounted)this.dismountMinigun();
    this.toast('直升机已落地 · 起爆前靠近机舱按 F 撤离');
   }
  }
  for(const ring of this.ripples)ring.t+=dt;
  if(this.ripples.some(r=>r.t>1.2))this.ripples=this.ripples.filter(r=>r.t<=1.2);
  const step=this.campaign.stepDef;
  this.spawnResidentNpcs();
  if(step.npc&&step.npc!=='wounded')this.npcAt(step.npc,step.x,step.z,step.y);
  this.updateBossBar();
  this.updateNpcs(dt);
  for(const pick of this.pickups){
   pick.mesh.rotation.y+=dt*.7;
   pick.mesh.position.y=(pick.mesh.userData.baseY??0)+Math.sin(this.simTime*1.8+pick.mesh.position.x*.4)*.05;
  }
  if(this.health<=0)this.down();
 }
 armC4(){
  if(this.c4Exploded||this.c4Remaining>0)return;
  this.c4Remaining=300;this.c4Warning=-1;setC4Armed(true);
  this.toast('C4 已启动 · 5 分钟内必须登机撤离。');
  this.sound.tone(880,.09,.1,440);
 }
 private updateC4(dt:number){
  if(this.c4Remaining<=0||this.c4Exploded)return;
  this.c4Remaining=Math.max(0,this.c4Remaining-dt);
  const seconds=Math.ceil(this.c4Remaining);
  if([60,30,10,5,4,3,2,1].includes(seconds)&&seconds!==this.c4Warning){this.c4Warning=seconds;this.toast(`C4 倒计时 · ${seconds} 秒`);}
  if(this.c4Remaining<1e-8){
   this.c4Remaining=0;this.c4Exploded=true;setC4Armed(false);
   this.dialogue.cancel();
   if(this.minigunMounted)this.dismountMinigun();
   this.explode(new THREE.Vector3(CAMPAIGN_PROPS.c4.x,.8,CAMPAIGN_PROPS.c4.z),6,180,100,0);
   this.end(false);
  }
 }
 private recordCampaignStep(step:StepDef){
  if(step.id==='board'){this.c4Remaining=0;setC4Armed(false);}
  if(!step.npc||!['teacher','rescue','wake','girls','keeper','talk'].includes(step.id))return;
  this.rescuedNpcIds.add(step.npc);
 }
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
  private solidFilter=(c:RAPIER.Collider)=>c.handle!==this.collider.handle;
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
  const bx=pos.x,bz=pos.z;
  pos.x+=bestDir.x*go;pos.z+=bestDir.z*go;
  // 走完再验一次：贴墙绕行偶尔会算到墙里，这里当场退回去，绝不把敌人塞进建筑内部。
  if(this.buried(pos)){pos.x=bx;pos.z=bz;d.stuck+=dt;}
 }
 /**
  * 石虎 / 恶龙的招式。设计稿 §4 Ch.5：
  * 逼近 1.4 s → 咆哮蓄力 0.6 s → 抛物线扑击（落点 4 m 内 40 伤害 + 击退）→ 落空硬直 2.5 s 挨双倍。
  * 半血后取消凝滞、蓄力缩到 0.55 s；四分之一血以后跳不动了，只能原地砸地。
  */
 /**
  * 飞天恶龙：在自己的巡逻区盘旋，不随玩家位移平移。
  * hover 盘旋约 4–5 s（悬在 8 m 左右、以固定速度绕出生区转）→ telegraph 蓄势 → dive 俯冲约 1.1 s（掠过玩家附近后继续飞离，
  * 3 m 内造成伤害）→ sweep 尾扫（落地 1.1 s，8 m 内造成伤害）→ 回到 hover。
  * 血量低于 25 % 时盘旋半径缩到 11 m、高度降到 5.2 m，俯冲间隔缩短。
  */
 updateFlyingBoss(d:Drone,dt:number,phase:number,flat:THREE.Vector3,ai:{mode:'idle'|'telegraph'|'leap'|'stagger'|'slam';t:number;from:THREE.Vector3;to:THREE.Vector3;phase:number}){
  ai.t-=dt;
  const p=this.player.translation();
   const hoverY=phase===3?5.2:8.2;
  if(this.dragonFlight){
   const {mixer,fly,dive}=this.dragonFlight;
   const blend=THREE.MathUtils.damp(dive.getEffectiveWeight(),ai.mode==='leap'||ai.mode==='telegraph'?1:0,9,dt);
   fly.setEffectiveWeight(1-blend);dive.setEffectiveWeight(blend);mixer.update(dt);
  }
  const wingBeat=Math.sin(this.simTime*8)*(phase===3?.56:.42);
  const leftWing=d.mesh.getObjectByName('dragon-wing-left');if(leftWing)leftWing.rotation.z=wingBeat;
  const rightWing=d.mesh.getObjectByName('dragon-wing-right');if(rightWing)rightWing.rotation.z=-wingBeat;
  d.hit=Math.max(0,d.hit-dt);
  switch(ai.mode){
    case 'idle':{
     // 绕初始巡逻区自行盘旋；玩家移动不会拖着它一起平移。
      const a=this.simTime*.27+d.phase,radius=phase===3?11:14;
     const target=new THREE.Vector3(d.home.x+Math.cos(a)*radius,hoverY+Math.sin(this.simTime*1.2+d.phase)*.55,d.home.z+Math.sin(a)*radius);
     const delta=target.sub(d.mesh.position),distance=delta.length(),step=Math.min(distance,4.2*dt);
     if(distance>.001)d.mesh.position.addScaledVector(delta,step/distance);
     d.speed=4.2;d.mesh.lookAt(d.home.x,hoverY,d.home.z);
     if(ai.t<=0){
      ai.from.copy(d.mesh.position);
      const towardPlayer=new THREE.Vector3(flat.x-d.mesh.position.x,0,flat.z-d.mesh.position.z);
      if(towardPlayer.lengthSq()<.001)towardPlayer.set(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),d.mesh.rotation.y);
      ai.to.copy(flat).addScaledVector(towardPlayer.normalize(),5);
      ai.mode='telegraph';ai.t=phase===3?.7:.95;this.sound.tone(120,.4,.25,70,'sawtooth');
     }
    break;
   }
   case 'telegraph':{
    d.speed=0;
    d.mesh.position.y+=Math.sin(this.simTime*22)*.06;
     if(ai.t<=0){ai.mode='leap';ai.t=phase===3?.75:1.15;this.sound.noise(.4,.5,900,'highpass');}
    break;
   }
   case 'leap':{
     const span=phase===3?.75:1.15;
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
      ai.mode='slam';ai.t=1.1;
    }
    break;
   }
   case 'slam':{
    // 落地尾扫
    d.speed=0;
    if(!d.mesh.userData.swept&&Math.hypot(p.x-d.mesh.position.x,p.z-d.mesh.position.z)<8){d.mesh.userData.swept=true;this.damage(18);this.toast('龙尾扫过来了。');}
    if(ai.t<=0){
      ai.mode='idle';ai.t=phase===3?2.8:4.4+Math.sin(this.simTime*.31+d.phase)*.8;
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
 }
 animateTiger(state:string,dt:number,speed=1){
  const tiger=this.tigerParts;if(!tiger)return;
  if(tiger.state!==state){
   const clip=tiger.clips.find(c=>c.name===state||c.name.endsWith('_'+state)||c.name.includes(state));
   if(clip){const next=tiger.mixer.clipAction(clip);next.reset();const loop=state==='walk'||state==='idle';next.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);next.clampWhenFinished=true;next.play();tiger.action?.fadeOut(.15);next.fadeIn(.15);tiger.action=next;tiger.state=state;}
  }
  const span=state==='leap'?1.1:state==='stagger'?2.5:state==='slam'?.7:state==='telegraph'?(this.bossAI?.phase===2?.55:.8):0;
  tiger.action?.setEffectiveTimeScale(span?tiger.action.getClip().duration/span:speed);tiger.mixer.update(dt);
 }
 updateBossAI(d:Drone,dt:number){
  if(!this.bossFlying)this.animateTiger(this.bossAI?.mode==='idle'?(d.speed>.3?'walk':'idle'):this.bossAI!.mode,dt);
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
  if(this.bossFlying){this.updateFlyingBoss(d,dt,phase,flat,ai);return;}
  ai.t-=dt;
  switch(ai.mode){
   case 'idle':{
    const delta=flat.clone().sub(d.mesh.position).setY(0);
    if(delta.length()>3.2)this.advanceDrone(d,delta.normalize(),dt*(phase===1?.55:.8));
    d.speed=THREE.MathUtils.damp(d.speed,phase===1?1.8:2.6,5,dt);
    d.mesh.position.y=this.outdoorFloor(d.mesh.position.x,d.mesh.position.z);
    d.mesh.lookAt(flat.x,d.mesh.position.y,flat.z);d.mesh.rotateY(Math.PI);
    if(ai.t<=0){
     ai.from.copy(d.mesh.position);
     ai.to.copy(flat);ai.to.y=this.outdoorFloor(flat.x,flat.z);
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
    d.mesh.position.y=ai.from.y+Math.abs(shake)*.25;
    if(ai.t<=0){ai.mode='leap';ai.t=1.1;this.sound.noise(.3,.4,320,'lowpass');}
    break;
   }
   case 'leap':{
    const u=1-Math.max(0,ai.t)/1.1;
    const pos=ai.from.clone().lerp(ai.to,u);
    pos.y+=Math.sin(Math.PI*u)*6.2;
    d.mesh.position.copy(pos);
    if(u<1){d.mesh.lookAt(ai.to.x,pos.y,ai.to.z);d.mesh.rotateY(Math.PI);}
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
   if(d.mesh.userData.bossType==='humanoid')animateActor(d.rig,dt,{speed:d.speed,aim:false,crouch:false,firing:0,hit:d.hit,dead:0,t:this.simTime*.4,obstruction:0});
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
  if(this.mode==='explore')return;for(const d of this.drones){if(d.dead<=0)continue;if(d.mesh.userData.tiger)this.animateTiger('death',dt);if(d.distant)d.distant.visible=false;const replaced=['tiger','dragon'].includes(String(d.mesh.userData.bossType))||!!d.mesh.getObjectByName('drone-mesh');d.rig.root.visible=!replaced;d.dead+=dt;if(!replaced)animateActor(d.rig,dt,{speed:0,aim:false,crouch:false,firing:0,hit:0,dead:Math.min(1,d.dead/1.1),t:this.simTime+d.phase});if(d.dead>2.6){d.mesh.visible=false;d.dead=0;}}
  const focalPixels=this.renderer.domElement.height/(2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov)*.5));
  const live=this.drones.filter(d=>d.mesh.visible&&d.health>0),goal=OBJECTIVES[this.stage];
  for(const d of live){d.hit=Math.max(0,d.hit-dt);d.cooldown-=dt;
   if(this.bossAI&&this.bossState&&d===this.drones[this.bossState.index]){if(d.distant)d.distant.visible=false;d.rig.root.visible=!['tiger','dragon'].includes(String(d.mesh.userData.bossType));this.updateBossAI(d,dt);continue;}const origin=d.mesh.position.clone().add(new THREE.Vector3(0,1.4,0));let target:Drone|undefined;let targetPosition=this.camera.position;let distance=d.ally?Infinity:origin.distanceTo(targetPosition);
   for(const other of live){if(other.ally===d.ally)continue;const dist=d.mesh.position.distanceTo(other.mesh.position);if(dist<distance){distance=dist;target=other;targetPosition=other.mesh.position.clone().add(new THREE.Vector3(0,1.3,0));}}
   const reach=Game.engagement(d.kind);let sees=false;const alert=!d.ally&&(this.c4Remaining>0||this.campaign.stepDef.kind==='defend'||this.campaign.stepDef.id==='board');if(distance<(alert?140:reach.max+8)){this.ray.set(origin,targetPosition.clone().sub(origin).normalize());this.ray.far=distance;sees=this.ray.intersectObjects(this.campus.solidIndex.query(origin,this.ray.ray.at(distance,this.queryEnd),.01),false).length===0;}
   let destination:THREE.Vector3;if(sees)destination=targetPosition.clone();else if(alert&&distance<140)destination=targetPosition.clone();else if(d.ally)destination=new THREE.Vector3(this.camera.position.x+(d.phase%4-2)*2,0,this.camera.position.z-7);else destination=d.home.clone().add(new THREE.Vector3(Math.sin(this.simTime*.35+d.phase)*5,0,Math.cos(this.simTime*.3+d.phase)*3));
   // 近战兵：不问视线，直接贴着玩家走
   if(d.melee&&!d.ally)destination=new THREE.Vector3(this.camera.position.x,0,this.camera.position.z);
    // 侦察无人机：不管看不看得见，都一路低空朝楼顶的玩家靠过来，
    // 这样狙击镜里能看见它们由远到近，而不是凭空出现、原地打转。
    if((d as unknown as {approach?:boolean}).approach&&!d.ally){
     const toPlayer=new THREE.Vector3(this.camera.position.x-d.mesh.position.x,0,this.camera.position.z-d.mesh.position.z);
     const gapToPlayer=toPlayer.length();
     if(gapToPlayer>16)destination=d.mesh.position.clone().addScaledVector(toPlayer.normalize(),Math.min(gapToPlayer-16,dt*4.5));
    }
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
    if(d.melee&&!d.ally&&distance<Game.engagement('melee').max&&d.cooldown<=0){d.fire=.3;d.cooldown=1.15;this.damage(d.power??12,true,{x:d.mesh.position.x,z:d.mesh.position.z});this.sound.noise(.22,.12,320);}
    if(!d.melee&&sees&&gunRoom>.75&&distance<reach.max&&distance>reach.min*.6&&d.cooldown<=0){d.fire=.22;d.cooldown=(d.ally?.6:1.7)+Math.random()*.9;
      // 子弹要真走一遍：中间隔着墙就落在墙上，敌人不许穿墙打人。
      const muzzle=d.rig.muzzle.getWorldPosition(new THREE.Vector3());
      const aimDir=targetPosition.clone().sub(muzzle);const aimSpan=Math.max(.01,aimDir.length());
      this.ray.set(muzzle,aimDir.normalize());this.ray.far=aimSpan;
       const blockers=[...this.campus.solidIndex.query(muzzle,this.ray.ray.at(aimSpan,this.queryEnd),.08),...(this.vehicle.visible?[this.vehicle]:[])];
       const blocked=this.ray.intersectObjects(blockers,true)[0];
       if(blocked){this.impact(blocked.point);if(blocked.object.userData.vehicle)this.damageVehicle(d.ally?9:6);}
      this.tracer(muzzle,blocked?blocked.point:targetPosition.clone(),'#e4b37a',.09);
      if(!blocked&&target){target.health-=d.ally?9:6;if(target.health<=0){target.health=0;target.dead=.001;for(let j=0;j<3;j++)this.debris(target.mesh.position.clone().add(new THREE.Vector3(0,1.2,0)));}}else if(!blocked&&!d.ally&&Math.random()>.3)this.damage(6,true,{x:d.mesh.position.x,z:d.mesh.position.z});if(distance<25)this.sound.tone(110,.045,.025,55);
    // 敌人的枪声按距离传过来，同时在小地图上留一圈声纹
    if(!d.ally){this.sound.farShot(distance);const now=this.elapsed;if(!d.pingAt||now-d.pingAt>8){d.pingAt=now;this.ripples.push({x:d.mesh.position.x,z:d.mesh.position.z,t:0,d:distance});if(this.ripples.length>6)this.ripples.shift();}}}
  }
 }
 damage(amount:number,armorFirst=true,from?:{x:number;z:number}){
  if(this.mode!=='campaign')return;
  // 受击方向：HUD 上下左右四个箭头据此亮起来，被打的时候知道该往哪转。
  if(from)this.hitFrom={x:from.x,z:from.z,t:1.25};
  // 炮位减伤四成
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
  const runningToField=this.campaign.stepDef.id==='run'&&this.c4Remaining>0;
  this.toast(this.c4Remaining>0?'你倒下了 · 撤离倒计时继续':'你倒下了 · 本章重来');
  this.sound.tone(70,.9,.22,40);
  this.closeQte(false);this.fireDone=undefined;this.campaign.cancelQte();this.firing=false;
  if(this.driving)this.releasePassengers();
  this.driving=false;this.vehicleSpeed=0;this.vehicleHood.visible=false;this.minigunMounted=false;document.body.classList.remove('minigun-mounted');this.refreshShop=undefined;
  this.vehicleHealth=1000;this.vehicleDestroyed=false;this.vehicleSmoke.visible=false;this.setVehicleWreckAppearance(false);
  const keepFlight=this.campaign.chapter===13&&this.flareLit;
  if(!keepFlight)this.defenseWaves=0;
  this.station=newBelt();
  this.stamina=this.maxStamina;this.sprintLocked=false;this.aim=false;
  $('shop').classList.add('hidden');
  const gunHud=document.getElementById('minigun-hud');if(gunHud)gunHud.remove();
  this.resetCampaignField();
  this.clearNpcs();this.residentChapter=-1;
  // 起爆时间固定。赶往操场途中倒下，从安装点重跑，沿用已消耗的道具和剩余时间。
  if(runningToField)this.campaign.restore(this.campaign.snapshot());
  else if(!keepFlight)this.campaign.restartChapter();
  this.health=100;this.armor=Math.max(this.armor,40);
  const step=runningToField?CAMPAIGN_PROPS.c4:this.campaign.stepDef,spot=this.freeSpot(step.x,step.z+6);
  this.player.setTranslation({x:spot.x,y:1,z:spot.z},true);this.player.setNextKinematicTranslation({x:spot.x,y:1,z:spot.z});
  this.previousPosition.set(spot.x,1,spot.z);
  this.damageOpacity=.9;this.shake=1;
 }
 drive(dt:number){
  if(!this.vehicleCollider){this.driving=false;return;}
  const body=this.vehicleCollider.parent()!;
  // 没钥匙也能坐进驾驶室，但车不动：仪表盘会一直提醒该去找 key-car。
  if(!this.hasCarKey()){this.vehicleSpeed=THREE.MathUtils.damp(this.vehicleSpeed,0,6,dt);this.vehicle.position.y=0;return;}
  const throttle=Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS'));
  const steer=Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA'));
  const brake=this.keys.has('Space');
  const target=throttle>0?17:throttle<0?-7:0;
  this.vehicleSpeed=THREE.MathUtils.damp(this.vehicleSpeed,brake?0:target,brake?7:1.7,dt);
  if(Math.abs(this.vehicleSpeed)>.4)this.vehicleYaw-=steer*dt*1.45*THREE.MathUtils.clamp(Math.abs(this.vehicleSpeed)/5,.18,1)*Math.sign(this.vehicleSpeed);
  body.setRotation({x:0,y:Math.sin(this.vehicleYaw/2),z:0,w:Math.cos(this.vehicleYaw/2)},true);
  const fx=-Math.sin(this.vehicleYaw),fz=-Math.cos(this.vehicleYaw);
  const delta={x:fx*this.vehicleSpeed*dt,y:0,z:fz*this.vehicleSpeed*dt};
  this.controller.computeColliderMovement(this.vehicleCollider,delta,undefined,undefined,c=>c.handle!==this.collider.handle);
  const move=this.controller.computedMovement();
  const blocked=Math.hypot(move.x,move.z)<Math.hypot(delta.x,delta.z)*.35;
  if(blocked)this.vehicleSpeed*=.45;
  const vp=body.translation();
  const next={x:vp.x+move.x,y:1,z:vp.z+move.z};
  this.ramEnemies(this.vehicle.position,new THREE.Vector3(next.x,0,next.z));
  body.setNextKinematicTranslation(next);
  this.vehicle.position.set(next.x,0,next.z);this.vehicle.rotation.y=this.vehicleYaw;
  this.player.setNextKinematicTranslation({x:next.x,y:next.y,z:next.z});
  this.player.setTranslation({x:next.x,y:next.y,z:next.z},true);
  this.previousPosition.set(next.x,next.y,next.z);
  this.physics.step();this.physicsWarm=true;this.campus.update();
  this.footTime=0;
 }
 /** 皮卡钥匙在背包里才点火；只看背包，不要求拿在手上。 */
 hasCarKey(){return this.bag.has('key-car');}
 startSkate(done:(ok:boolean)=>void){
  if(!this.skate)this.skate=new SkateCourse(this.scene,this.physics);
  this.skate.setVisible(true);this.skate.start();this.skateDone=done;this.skateToken=this.campaign.stepToken;
  this.skateView=this.thirdPerson;this.thirdPerson=true;this.frontView=false;this.aim=false;this.firing=false;this.crouch=false;this.prone=false;this.applyStance();this.keys.clear();
  this.controller.disableAutostep();this.controller.disableSnapToGround();this.resetSkatePosition();
  this.toast('已上滑板 · W 加速 / S 刹车 / A D 横向调整 / 空格跳跃 / F 下板');
 }
 resetSkatePosition(){
  this.skate?.progress.reset();
  const p=SKATE_START;
  this.player.setTranslation(p,true);this.player.setNextKinematicTranslation(p);this.previousPosition.set(p.x,p.y,p.z);this.speed.set(0,0,0);this.vy=0;this.yaw=-Math.PI/2;this.pitch=-.2;
  if(this.skate){this.skate.speed=0;this.skate.progress.crossed=false;}
 }
 stopSkate(ok:boolean){
  if(!this.skate?.active)return;
  const done=this.skateDone;this.skateDone=undefined;this.skate.stop();this.thirdPerson=this.skateView;
  this.controller.enableAutostep(.6,.25,true);this.controller.enableSnapToGround(.35);this.speed.set(0,0,0);this.keys.clear();this.firing=false;
  if(this.skateToken===this.campaign.stepToken)done?.(ok);
 }
 skateMovement(dt:number){
  const skate=this.skate!;
  skate.speed=THREE.MathUtils.damp(skate.speed,this.keys.has('KeyS')?0:this.keys.has('KeyW')?3.5:1.5,3,dt);
  this.vy=Math.max(-20,this.vy-20*dt);const p=this.player.translation();
  const side=Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA'));
  this.controller.computeColliderMovement(this.collider,{x:skate.speed*dt,y:this.vy*dt,z:side*2*dt});
  if(skate.hitObstacle(this.controller)){this.resetSkatePosition();this.toast('碰到障碍 · 从起点重来');return;}
  const delta=this.controller.computedMovement();this.grounded=this.controller.computedGrounded();
  const next={x:p.x+delta.x,y:p.y+delta.y,z:p.z+delta.z};
  this.previousPosition.set(p.x,p.y,p.z);this.player.setNextKinematicTranslation(next);this.physics.step();this.campus.update();this.speed.set(skate.speed,0,side*2);
  const before=skate.progress.index;skate.progress.sample(p.x,next.x,next.z,next.y-.85,this.grounded);
  if(this.grounded)this.vy=-1;
  skate.updateBoard(next,this.vy,dt);
  if(skate.progress.index!==before)this.toast(`越障 ${skate.progress.index} / 3`);
  if(next.y<SKATE_FLOOR||Math.abs(next.z+140)>2.35||(skate.speed>1&&delta.x<skate.speed*dt*.15)){this.resetSkatePosition();this.toast('碰到障碍或越界 · 回到起点，提前起跳');return;}
  if(next.x>-83.5){if(skate.progress.index===3)this.stopSkate(true);else{this.resetSkatePosition();this.toast('需要依次起跳越过三个障碍。');}}
 }
 private bladeCharge?:number;
 private dashRemaining=0;
 private dashHeading=new THREE.Vector3();
 private dashWithBlade(){
  if(this.driving||this.dashRemaining>0||this.shotCooldown>0)return;
  this.dashHeading.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  this.dashRemaining=50;this.shotCooldown=.85;this.sound.noise(.2,.22,1600,'highpass');
 }
 private releaseBladeWave(){
  if(this.shotCooldown>0)return;
  this.shotCooldown=.72;this.equipment.fire();this.sound.noise(.36,.35,900,'highpass');
  const origin=this.firstPersonEye.clone();const forward=this.camera.getWorldDirection(new THREE.Vector3());
  const right=new THREE.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw));
  const up=right.clone().cross(forward).normalize();
  const strips=16,vertices=new Float32Array((strips+1)*6),indices:number[]=[],limits:number[]=[];
  for(let i=0;i<=strips;i++){
   const start=origin.clone().addScaledVector(right,(i/strips-.5)*8);
   limits.push(this.sceneClearance(start,forward,42,0));
   if(i<strips){const n=i*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x9eefff,side:THREE.DoubleSide,transparent:true,opacity:.88,depthWrite:false}));
  mesh.frustumCulled=false;mesh.position.copy(origin);this.scene.add(mesh);
  this.bladeWaves.push({mesh,origin,forward,right,up,limits,depth:0,hit:new Set()});
 }
 private bladeWaves:{mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;origin:THREE.Vector3;forward:THREE.Vector3;right:THREE.Vector3;up:THREE.Vector3;limits:number[];depth:number;hit:Set<Drone>}[]=[];
 private clearBladeWaves(){
  for(const {mesh} of this.bladeWaves){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}
  this.bladeWaves=[];this.bladeCharge=undefined;this.dashRemaining=0;
 }
 private updateBladeWaves(dt:number){
  for(let k=this.bladeWaves.length-1;k>=0;k--){
   const wave=this.bladeWaves[k],previous=wave.depth;
   wave.depth+=dt*66;
   const position=wave.mesh.geometry.getAttribute('position');
   for(let i=0;i<wave.limits.length;i++){
    const fraction=i/(wave.limits.length-1)*2-1;
    const front=Math.max(0,wave.depth-1.4*fraction*fraction);
    const tip=wave.right.clone().multiplyScalar(fraction*4).addScaledVector(wave.up,-.23+.16*fraction*fraction);
    const lead=tip.clone().addScaledVector(wave.forward,Math.min(front,wave.limits[i]));
    const tail=tip.addScaledVector(wave.forward,Math.min(Math.max(0,front-.65*(1-fraction*fraction)),wave.limits[i]));
    if(front<wave.limits[i])tail.addScaledVector(wave.up,.13*(1-fraction*fraction));
    position.setXYZ(i*2,lead.x,lead.y,lead.z);position.setXYZ(i*2+1,tail.x,tail.y,tail.z);
   }
   position.needsUpdate=true;
   for(const d of this.drones){
    if(d.ally||!d.mesh.visible||d.health<=0||wave.hit.has(d))continue;
    const offset=d.mesh.position.clone().add(new THREE.Vector3(0,1,0)).sub(wave.origin);
    const side=offset.dot(wave.right),depth=offset.dot(wave.forward);
    if(depth<0||Math.abs(side)>4||Math.abs(offset.dot(wave.up))>2)continue;
    const arrival=depth+1.4*(side/4)**2;
    if(arrival<previous-.7||arrival>wave.depth+.3)continue;
    const start=wave.origin.clone().addScaledVector(wave.right,side);
    if(this.sceneClearance(start,wave.forward,depth,0)<depth-.05)continue;
    wave.hit.add(d);d.health=Math.max(0,d.health-480);d.hit=.25;this.hitTime=.15;
    if(!d.health){d.dead=.001;this.recordElimination(d,'剑气');this.coins+=35;setCoins(this.coins);}
   }
   if(wave.depth>44){wave.mesh.removeFromParent();wave.mesh.geometry.dispose();wave.mesh.material.dispose();this.bladeWaves.splice(k,1);}
  }
 }
 movement(dt:number){
  if(this.dashRemaining>0){
   if(this.weapon!=='katana'||this.tugMatch||this.driving||this.skate?.active||this.minigunMounted)this.dashRemaining=0;
   else{
    const stride=Math.min(this.dashRemaining,85*dt),p=this.player.translation();
    this.controller.computeColliderMovement(this.collider,{x:this.dashHeading.x*stride,y:-.03,z:this.dashHeading.z*stride},undefined,undefined,c=>c.handle!==this.collider.handle);
    const delta=this.controller.computedMovement();
    this.dashRemaining=delta.x*this.dashHeading.x+delta.z*this.dashHeading.z<stride-.03?0:this.dashRemaining-stride;
    this.previousPosition.copy(p);this.player.setNextKinematicTranslation({x:p.x+delta.x,y:p.y+delta.y,z:p.z+delta.z});
    this.physics.step();this.campus.update();return;
   }
  }
  if(this.tugMatch){
   this.player.setNextKinematicTranslation(this.tugMatch.station);this.previousPosition.copy(this.tugMatch.station);
   this.physics.step();this.campus.update();this.advanceTug(dt);return;
  }
  if(this.minigunMounted){
   const p=this.player.translation();
   this.player.setNextKinematicTranslation({x:Game.MINIGUN.x,y:p.y,z:Game.MINIGUN.z});
   this.previousPosition.copy(p);this.physics.step();this.campus.update();return;
  }
  if(this.skate?.active){if(this.skateToken!==this.campaign.stepToken)this.stopSkate(false);else{this.skateMovement(dt);return;}}
  if(this.driving){this.drive(dt);this.syncPassengers();return;}
  const forward=Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS'));const strafe=Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA'));const moving=forward!==0||strafe!==0;const crouch=this.crouch&&!this.prone;
  if(!this.grounded&&this.prone)this.prone=false;
  if(this.flying){this.speed.set(0,0,0);this.flyStep(dt);return;}
 if(this.mode==='campaign'&&this.stamina<=this.maxStamina*.06)this.sprintLocked=true;if(this.sprintLocked&&this.stamina>=this.maxStamina*.22)this.sprintLocked=false;const wantSprint=(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'))&&!this.sprintLocked;this.motion=movementProfile({moving,forward,crouch,prone:this.prone,quiet:this.keys.has('AltLeft'),sprint:wantSprint,aim:this.aim,lean:this.keys.has('KeyE')||this.keys.has('KeyQ'),grounded:this.grounded,stamina:this.stamina});
  const sprint=this.motion.sprint;this.stamina=this.mode==='explore'?100:THREE.MathUtils.clamp(this.stamina+dt*(sprint?-14:20),0,this.maxStamina);let speed=this.motion.speed;
  const boarding=this.mode==='campaign'&&this.weapon==='board'&&this.weather==='snow'&&!crouch&&!this.prone;if(boarding){this.boardSpeed=THREE.MathUtils.damp(this.boardSpeed,forward>0?(sprint?16:11):0,forward>0?1.2:3,dt);speed=this.boardSpeed;}else this.boardSpeed=0;
  const direction=new THREE.Vector3(strafe,0,-forward);if(direction.lengthSq()>0)direction.normalize().applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);const blend=1-Math.exp(-dt*(boarding?4:14));this.speed.lerp(direction.multiplyScalar(speed),blend);
  this.vy=Math.max(this.vy-20*dt,-32);this.controller.computeColliderMovement(this.collider,{x:this.speed.x*dt,y:this.vy*dt,z:this.speed.z*dt},undefined,undefined,c=>c.handle!==this.collider.handle);const move=this.controller.computedMovement();const p=this.player.translation();this.player.setNextKinematicTranslation({x:p.x+move.x,y:p.y+move.y,z:p.z+move.z});const grounded=this.controller.computedGrounded();if(grounded&&!this.grounded&&this.vy < -2){this.landing.kick(-this.vy);this.surface=this.groundSurface();this.sound.foot(this.surface,Math.min(1.8,-this.vy/5));}this.grounded=grounded;if(grounded&&this.vy<0)this.vy=-1;
  this.previousPosition.copy(this.player.translation());this.physics.step();this.physicsWarm=true;this.campus.update();const next=this.player.translation();if(next.y< -10){this.player.setTranslation({x:22,y:1,z:194},true);this.vy=0;}

  this.footTime-=dt;if(this.speed.length()> .3&&this.controller.computedGrounded()&&this.footTime<=0){this.footTime=this.motion.stepInterval;if(!boarding){this.surface=this.groundSurface();this.sound.foot(this.surface,this.motion.stepWeight);}}
 }
 groundSurface():SurfaceKind {if(this.weather==='snow')return 'snow';const p=this.player.translation();this.feedbackRay.set(new THREE.Vector3(p.x,p.y+.3,p.z),new THREE.Vector3(0,-1,0));this.feedbackRay.far=2;const hit=this.feedbackRay.intersectObjects(this.campus.groundSurfaces,false)[0];return hit?surfaceOf(hit.object,hit.face?.materialIndex):'grass';}
 update(dt:number){this.simTime+=dt;this.accumulator+=dt;while(this.accumulator>=1/60){this.movement(1/60);this.accumulator-=1/60;}this.updateVehicleVisuals();
  this.settlePickups();
  const position=this.player.translation();this.camera.position.copy(this.previousPosition).lerp(new THREE.Vector3(position.x,position.y,position.z),this.accumulator*60);this.eyeHeight=THREE.MathUtils.damp(this.eyeHeight,this.prone?-.18:this.crouch?.14:.72,16,dt);this.camera.position.y+=this.eyeHeight+this.landing.update(dt);this.equipment.landing=this.landing.offset;this.feedback.update(dt);this.camera.rotation.set(this.pitch,this.yaw,0);
  if(this.minigunMounted){
   this.pitch=clampPitch(this.pitch);
   followEmplacement(this.camera,this.yaw,this.pitch);
   this.lean=0;
  }
  const intent=this.driving||this.minigunMounted?0:leanIntent(this.keys.has('KeyQ'),this.keys.has('KeyE'),this.grounded,this.motion.sprint);
  this.lean=THREE.MathUtils.damp(this.lean,intent,12,dt);
  if(Math.abs(this.lean)>.001){const side=new THREE.Vector3(Math.sign(this.lean),0,0).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);const room=this.sceneClearance(this.camera.position,side,Math.abs(this.lean)*.34,.12);this.lean=Math.sign(this.lean)*Math.min(Math.abs(this.lean),room/.34);this.camera.position.addScaledVector(side,Math.abs(this.lean)*.34);this.camera.position.y-=Math.abs(this.lean)*.045;this.camera.rotation.z=-this.lean*.14;}
  if(this.driving){
   const vp=this.vehicle.position;
   // 第三人称高机位：车顶/车斗/车尾都露在画面里，鼠标还能绕着车自由看。
   const orbit=THREE.MathUtils.clamp(this.pitch,-1.05,.95);
   const dist=7.9*Math.cos(orbit*.62);
   const camY=Math.max(2.2,4.3+Math.sin(-orbit)*4.2);
   this.camera.position.set(vp.x+Math.sin(this.yaw)*dist,camY,vp.z+Math.cos(this.yaw)*dist);
   // 准星抬到车顶上方：第三人称车后视角里，车身不能挡住十字准星。
   this.camera.lookAt(vp.x,vp.y+3.4,vp.z);
  }
  // 受击镜头：trauma² 衰减，位移 + 旋转一起抖；血量低时再叠一层呼吸式压迫。
  this.shake=Math.max(0,this.shake-dt*2.1);
  const pressure=this.lowHealthPressure();
  if(this.shake>.002&&!this.minigunMounted){
   const t=this.simTime*52,amp=this.shake*this.shake;
   this.camera.position.x+=Math.sin(t*1.7)*amp*.10;
   this.camera.position.y+=Math.sin(t*2.4+.8)*amp*.085;
   this.camera.rotation.z+=Math.sin(t*1.3+.4)*amp*.055;
   this.camera.rotation.x+=Math.sin(t*1.9+1.1)*amp*.03;
  }
  if(pressure>.001&&!this.paused&&!this.driving&&!this.minigunMounted){
   const breath=this.simTime*1.55;
   this.camera.rotation.z+=Math.sin(breath)*pressure*.014;
   this.camera.rotation.x+=Math.sin(breath*.5+.9)*pressure*.009;
   this.camera.position.y+=Math.sin(breath*.82)*pressure*.014;
  }
  if(this.mode==='campaign'){this.updateCampaign(dt);if(this.finished)return;}
  this.updateFire(dt);
  this.pulseAed();setTugVisible(this.mode==='campaign'&&this.campaign.active&&(this.campaign.stepDef?.id==='lighter-prize'||this.campaign.stepDef?.id==='tug'||this.campaign.stepDef?.id==='list'));if(this.activeQte){const q=this.activeQte;q.update(dt);if(q.id==='fire')q.onKey('KeyF',this.keys.has('KeyF'));}
  this.shotCooldown=Math.max(0,this.shotCooldown-dt);if(this.reloadTime>0){this.reloadTime-=dt;if(this.reloadTime<=0){const need=WEAPONS[this.weapon].capacity-this.clipAmmo(),amount=Math.min(need,this.reserve[this.weapon]??0);this.setClipAmmo(this.clipAmmo()+amount);this.reserve[this.weapon]=(this.reserve[this.weapon]??0)-amount;this.sound.reload(this.weapon==='ak'||this.weapon==='thompson'?'rifle':this.weapon==='awp'?'rifle':this.weapon==='m72'?'shotgun':'pistol');}}
  if(!this.minigunMounted&&this.firing&&(this.weapon==='ak'||this.weapon==='thompson'))this.shoot();
   this.updateBladeWaves(dt);this.rockets.update(dt,[...this.campus.solids,...this.campus.groundSurfaces,...(this.vehicle.visible?[this.vehicle]:[]),...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.hitProxy??d.mesh)]);
   for(let i=this.arrows.length-1;i>=0;i--){const a=this.arrows[i],old=a.mesh.position.clone();a.velocity.y-=9.81*dt;const step=a.velocity.clone().multiplyScalar(dt),stepLength=step.length(),stepDirection=step.clone().normalize(),hit=this.shotAimHit(old,stepDirection,stepLength);if(hit){this.castShot(old,stepDirection,stepLength+.02,WEAPONS.bow.damage);a.life=0;}a.mesh.position.add(step);a.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),a.velocity.clone().normalize());a.life-=dt;if(a.life<=0||a.mesh.position.y<0){this.scene.remove(a.mesh);a.mesh.geometry.dispose();(a.mesh.material as THREE.Material).dispose();this.arrows.splice(i,1);}}
   for(let i=this.effects.length-1;i>=0;i--){const e=this.effects[i];e.life-=dt;if(e.velocity){e.velocity.y-=20*dt;e.mesh.position.addScaledVector(e.velocity,dt);e.mesh.rotation.x+=dt*5;}if(e.grow&&e.duration){e.age=(e.age??0)+dt;const t=THREE.MathUtils.clamp(e.age/e.duration,0,1);e.mesh.scale.setScalar(.35+e.grow*t);const material=(e.mesh as THREE.Mesh).material;if(material instanceof THREE.MeshBasicMaterial)material.opacity=.88*(1-t);}if(e.life<=0){this.scene.remove(e.mesh);const m=e.mesh as THREE.Mesh;m.geometry.dispose();(m.material as THREE.Material).dispose();this.effects.splice(i,1);}}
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
  $('scope-overlay').classList.toggle('hidden',!scoped);$('scope-power').textContent=`${this.scopeZoom}× · T 切换倍率`;
  $('hud').classList.toggle('scoped',scoped);
  $('crosshair').style.opacity=this.equipment.adsBlend>.8||scoped?'0':'1';
  this.updateAvatar(dt);
  this.updateNavigation();
  this.autosaveTime+=dt;
  if(this.autosaveTime>30){
   this.autosaveTime=0;
   // 别用已经来不及登机的进度覆盖上一次自动存档。
   const wait=this.flareLit?this.campaign.flightRemaining:100;
   if(!this.c4Remaining||this.c4Remaining>wait+5)this.save(false);
  }
  this.damageOpacity=Math.max(0,this.damageOpacity-dt*.6);this.hitTime=Math.max(0,this.hitTime-dt);$('damage').style.opacity=String(Math.min(.95,Math.max(this.damageOpacity,pressure*.36)));$('frost').style.opacity='0';$('hitmarker').style.opacity=this.hitTime>0?'1':'0';
  this.dialogue.update(dt);
  // 小游戏也要每帧推进：以前没人调 update(dt)，节拍器/火势/红线全是死的时间轴，
  // 按压窗口永远停在原地 —— 这就是「心肺复苏每次都错」的真正原因。
  this.activeQte?.update(dt);
  this.uiTime+=dt;if(this.uiTime>.1){this.uiTime=0;this.updateHUD();}
 }
 private readonly navPoint=new THREE.Vector3();
 private readonly navDirection=new THREE.Vector3();
 private updateNavigation(){
  const cam=this.camera.position,yaw=this.camera.rotation.y;
  const step=this.mode==='campaign'&&this.campaign.active&&!this.campaign.done?this.campaign.stepDef:undefined;
  const fire=step?.qte==='fire'?this.fire?.nearest(cam):undefined;
  const focus=fire?.center??step;
  const marker=$('objective-marker');
  const offset=compass.update(yaw,cam,focus);
  marker.classList.toggle('hidden',!focus);
  if(!focus)return;
  const y=focus.y??3,delta=y-this.player.translation().y;
  const height=focus.y!==undefined&&Math.abs(delta)>3.2?(delta>0?'↑ 上方 · ':'↓ 下方 · '):'';
  const vec=this.navPoint.set(focus.x,y,focus.z);
  const distance=Math.round(vec.distanceTo(cam));
  const forward=this.camera.getWorldDirection(this.navDirection);
  const ahead=(focus.x-cam.x)*forward.x+(y-cam.y)*forward.y+(focus.z-cam.z)*forward.z>0;
  vec.project(this.camera);
  const off=!ahead||Math.abs(vec.x)>.92||Math.abs(vec.y)>.9;
  const sx=off ? (offset>20 ? .9 : offset< -20 ? .1 : .5) : vec.x*.5+.5;
  const sy=off ? .52 : -vec.y*.5+.5;
  marker.classList.toggle('offscreen',off);
  marker.style.left=sx*100+'%';marker.style.top=sy*100+'%';
  const label=marker.querySelector('span')!,text=height+(fire?fire.label+' · ':'')+distance+' m';
  if(label.textContent!==text)label.textContent=text;
 }
 updateHUD(){const p=this.player.translation();let name='中央道路',best=Infinity;for(const b of LANDMARKS){const d=Math.hypot(b.x-p.x,b.z-p.z);if(d<best){best=d;name=b.name;}}if(p.z>168)name='南门';else if(p.z<-275)name='北侧道路';else if(p.x<-125&&p.z<-127)name='体育场';$('location').textContent=name;
  const c4Seconds=Math.ceil(this.c4Remaining);
  const flight=this.campaign.stepDef.kind==='defend'?` · 直升机 ${Math.ceil(this.campaign.flightRemaining)} 秒`:'';
  $('temperature').textContent=this.weather==='sunset'?'18:20':this.weather==='sun'?'14:00':this.weather==='night'?'22:40':this.weather==='rain'?'16:10':'10:30';$('weather-label').textContent=weatherNames[this.weather];$('countdown').textContent=this.mode==='explore'?'M 校园导览 · P 隐藏界面':`单人战役 · ${Math.floor(this.elapsed/60)}:${Math.floor(this.elapsed%60).toString().padStart(2,'0')}${this.c4Remaining>0?` · C4 ${Math.floor(c4Seconds/60)}:${(c4Seconds%60).toString().padStart(2,'0')}`:''}${flight}`;
  for(const [id,n] of [['health',this.health],['warmth',this.armor],['energy',this.stamina]] as const){$(`${id}-value`).textContent=String(Math.max(0,Math.round(n)));$(`${id}-bar`).style.width=`${id==='energy'?Math.max(0,n)/this.maxStamina*100:Math.max(0,n)}%`;}
  // 手上拿着急救包/食物/工具箱时，右下角就写这个物件的名字，不再一律显示“空手”。
  const heldName=this.heldItem?ITEMS[this.heldItem].name:undefined;
  $('weapon-label').textContent=WEAPONS[this.weapon].name;
  const liveClip=this.clipAmmo();
  const mag=heldName?-1:WEAPONS[this.weapon].capacity?liveClip:-1;if(mag!==this.lastAmmo){if(this.lastAmmo>=0&&mag>=0){const box=$('ammo');box.classList.remove('bump');void box.offsetWidth;box.classList.add('bump');}this.lastAmmo=mag;}
 if(WEAPONS[this.weapon].capacity)$('hud').classList.toggle('low-ammo',liveClip<=Math.max(1,Math.round(WEAPONS[this.weapon].capacity*.25))&&this.reloadTime<=0);else $('hud').classList.remove('low-ammo');
 $('hud').classList.toggle('low-health',this.health<=35);$('hud').classList.toggle('hurt-mid',this.health<=65&&this.health>35);$('hud').classList.toggle('hurt-low',this.health<=35);$('hud').classList.toggle('firing',this.firing);$('hud').classList.toggle('reloading',this.reloadTime>0);
 $('ammo').innerHTML=WEAPONS[this.weapon].capacity?`${String(liveClip).padStart(2,'0')} <small>/ ${this.reserve[this.weapon]??0}</small>`:`${this.weapon==='board'&&this.weather==='snow'?Math.round(this.boardSpeed*3.6):'—'} <small>${this.weapon==='board'&&this.weather==='snow'?'km/h':'近战'}</small>`;
  if(heldName)$('ammo').innerHTML=`<span class="held-item">${ITEMS[this.heldItem!].name}</span><small>拿在手上 · 左键使用</small>`;
  const bar=$('slot-bar').querySelectorAll<HTMLElement>('.slot');bar.forEach((el,i)=>{const id=this.bag.items[i];el.classList.toggle('active',i===(this.heldSlot!==undefined?this.heldSlot:this.weaponSlot()));const n=this.bag.countAt(i);const tag=el.querySelector<HTMLElement>('i');if(tag)tag.textContent=n>1?`×${n}`:'';});$('crosshair').classList.toggle('aim',this.aimActive);$('reticle-label').textContent=this.reloadTime>0?(this.weapon==='m72'?'正在更换发射筒':'正在换弹'):!this.minigunMounted&&this.equipment.obstruction>.58?'枪口受阻':'';
  $('movement-label').textContent=this.minigunMounted?'':({idle:'',quiet:'静步',walk:'行走',sprint:'奔跑',crouch:'蹲行',prone:'匍匐',air:this.vy>0?'起跳':'腾空'}[this.motion.gait])+(Math.abs(this.lean)>.1?this.lean<0?' · 左探头':' · 右探头':'');
   const q=OBJECTIVES[this.stage];
   const fire=this.mode==='campaign'&&this.campaign.stepDef.qte==='fire'?this.fire:undefined;
   const fireTarget=fire?.nearest(this.camera.position);
   if(this.mode==='campaign'){
    const step=this.campaign.stepDef;
    const compact=this.simTime>=this.questUntil;
    $('quest-panel').classList.toggle('compact',compact);
    $('quest-count').textContent=`${step.optional?'支线':'主线'}　${this.campaign.chapter+1} / ${CHAPTERS.length}　·　H ${compact?'展开':'收起'}`;
    const hold=step.kind==='install'?this.campaign.stepProgressSeconds/(step.seconds??3):0;
    $('hold-ring').hidden=!hold;
    if(hold)$('hold-ring').style.setProperty('--progress',(hold*360)+'deg');
    $('quest-title').textContent=step.title;
    const progress=this.campaign.progress();
    $('quest-text').innerHTML=`${step.hint}${progress?' · '+progress:''} · <b class="qdist">${Math.round(Math.hypot(step.x-p.x,step.z-p.z))}</b> m`;
    if(this.minigunMounted)$('quest-text').textContent='等待直升机落地 · '+Math.ceil(this.campaign.flightRemaining)+' 秒';
    if(fire&&fireTarget)$('quest-text').textContent=`已扑灭 ${fire.zones.length-fire.burning} / ${fire.zones.length} · ${fireTarget.label} · 剩余火势 ${Math.ceil(fireTarget.heat*100)}%`;
    // 没有敌人的步骤也要报一次，把上一段留下的剩余敌人清干净。
    setQuestRemaining(this.stepEnemyTotal>0?this.campaignRemaining():0,this.stepEnemyTotal);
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
  // 受击方向：四条红边按攻击者的实际方位亮起来，被打转身不会摸不着方向。
  const arrows=$('hit-dir');
  if(arrows){
   if(this.hitFrom)this.hitFrom.t-=.12;
   const active=this.hitFrom&&this.hitFrom.t>0?this.hitFrom:undefined;
   let fc=0,rc=0;
   if(active){
    const dx=active.x-p.x,dz=active.z-p.z,len=Math.hypot(dx,dz)||1;
    const fx=-Math.sin(this.yaw),fz=-Math.cos(this.yaw),rx=Math.cos(this.yaw),rz=-Math.sin(this.yaw);
    fc=(dx*fx+dz*fz)/len;rc=(dx*rx+dz*rz)/len;
   }
   const k=active?Math.min(1,active.t/.55):0;
   const set=(side:string,on:boolean)=>{const el=arrows.querySelector<HTMLElement>(`[data-side=${side}]`);if(el)el.style.opacity=(on?k:0).toFixed(2);};
   set('front',!!active&&fc>.4);set('back',!!active&&fc<-.4);set('right',!!active&&rc>.4);set('left',!!active&&rc<-.4);
  }
  let prompt='';
  if(this.mode==='campaign'){
   const step=this.campaign.stepDef;
   const reach=Math.hypot(step.x-p.x,step.z-p.z)<=(step.radius??5)&&(step.y===undefined||Math.abs(p.y-step.y)<=3.2);
   const talkReady=!!step.npc&&this.npcInteractable(step);
   const statueReady=step.id==='statue'&&this.npcInteractable(step);
   const pick=this.closestPickup();
   if(this.minigunMounted)prompt='';
   else if(!this.driving&&reach&&step.id==='board')prompt='<span class="key">F</span> 登机撤离';
   else if(!this.driving&&step.kind==='defend'&&Math.hypot(Game.MINIGUN.x-p.x,Game.MINIGUN.z-p.z)<3.6)prompt='<span class="key">F</span> 使用加特林';
   else if(this.tugMatch)prompt=`对面 ${this.tugCrewAlive()} 人 · 连点空格拉绳`;
   else if(this.driving)prompt=this.hasCarKey()?'<span class="key">W/S</span> 油门 <span class="key">A/D</span> 转向 <span class="key">空格</span> 刹车 <span class="key">F</span> 下车':'<span class="key">F</span> 下车 · 没有皮卡钥匙，这车打不着火';
   else if(this.vehicle.visible&&Math.hypot(this.vehicle.position.x-p.x,this.vehicle.position.z-p.z)<6.2)prompt=this.vehicleDestroyed?'皮卡已报废':this.hasCarKey()?'<span class="key">F</span> 上车（皮卡 · 可载 6 人）':'<span class="key">F</span> 上车（没有钥匙，只能坐坐）';
   else if(this.campus.nearMottoEmblem(p))prompt=this.relicTaken?'校徽后面空了':'<span class="key">F</span> 摸一摸校徽背面';
   else if(step.kind==='aed'&&this.aedGroup){
    const aim=this.aedAim();
    prompt=aim>=0?`<span class="key">F</span> ${this.aedTargets[aim].label}`:`准星对准「${this.aedTargets[this.aedStage]?.label??'目标'}」再按 F`;
   }
   else if(pick&&step.kind==='pickup')prompt=`<span class="key">F</span> 拾取 ${ITEMS[pick.item].name}`;
   else if(pick&&!(reach&&step.kind==='install'))prompt=`<span class="key">C</span> 拾取 ${ITEMS[pick.item].name}`;
   else if(step.qte==='fire'&&this.fire?.active)prompt=this.heldItem==='extinguisher'?'对准标记火根 · 26 米内按住左键喷射':'拾取灭火器，用数字键装备';
   else if(reach&&step.kind==='install')prompt=step.id==='plant'&&!this.bag.has('c4')?'需要先取得 C4':`按住 <span class="key">F</span> ${step.id==='plant'?'安装 C4':'操作'}`;
   else if(reach&&step.id==='signal')prompt=this.flarePlaced?'<span class="key">F</span> 使用打火机点燃':'<span class="key">F</span> 放置信号棒';
   else if(reach&&step.id==='statue')prompt=statueReady?'<span class="key">F</span> 检查石虎雕像':'走到石虎前并面向它';
   else if(reach&&step.kind==='interact')prompt=`<span class="key">F</span> ${step.title}`;
   else if(reach&&step.kind==='talk'&&step.npc&&!talkReady)prompt='走到人物面前并面向目标';
   else if(reach&&step.kind==='qte'&&step.npc&&!talkReady)prompt='走到人物面前并面向目标';
   else if(talkReady)prompt=step.kind==='qte'?'<span class="key">F</span> 开始':'<span class="key">F</span> 交谈';
   else if(reach&&(step.kind==='qte'||step.kind==='extract'||step.kind==='clear'))prompt=`<span class="key">F</span> ${step.kind==='clear'?`确认（剩余 ${this.campaignRemaining()}）`:step.kind==='qte'?'开始':step.kind==='extract'?(this.heliStage!==1?'等待直升机落地':'登机撤离'):step.title}`;
  }
  if(this.bladeCharge!==undefined)prompt=this.simTime-this.bladeCharge>=.65?'剑气已蓄满 · 松开左键释放':'剑气蓄力中';
  if(this.mode==='explore'&&this.campus.nearMottoEmblem(p))prompt='<span class="key">F</span> 查看校徽背面的刻字';
  if(this.mode==='explore')this.tour.update(this.physics,p,this.yaw,this.flying);
  $('context-keys').textContent=this.minigunMounted||this.dialogue.busy||prompt?'':this.heldItem?'左键 使用　·　Tab 背包':this.elapsed<30?'M 地图　·　Tab 背包　·　Esc 暂停':'';
  $('interaction').innerHTML=prompt;$('interaction').classList.toggle('hidden',!prompt);this.drawMap($<HTMLCanvasElement>('minimap'),false);
 }
 drawMap(canvas:HTMLCanvasElement,full:boolean){const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#1c302b';ctx.fillRect(0,0,w,h);const px=(x:number)=>(x+245)/490*w,pz=(z:number)=>(z+325)/605*h;
  ctx.strokeStyle='#75847455';ctx.lineWidth=full?10:4;for(const x of [-228,-112,0,112,228]){ctx.beginPath();ctx.moveTo(px(x),pz(-299));ctx.lineTo(px(x),pz(180));ctx.stroke();}for(const z of [166,61,-69,-280]){ctx.beginPath();ctx.moveTo(px(-228),pz(z));ctx.lineTo(px(228),pz(z));ctx.stroke();}
  ctx.fillStyle='#895d4d';ctx.beginPath();ctx.ellipse(px(-169),pz(-206),w*.09,h*.155,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#3e5a43';ctx.fillRect(px(-200),pz(-259),64/490*w,106/605*h);
  for(const b of LANDMARKS){ctx.fillStyle=b.kind==='brick'?'#9b7560':b.kind==='park'?'#5d7f57':b.kind==='field'?'#9b8a5b':'#8f9d8c';ctx.fillRect(px(b.x-b.w/2),pz(b.z-b.d/2),b.w/490*w,b.d/605*h);if(full&&this.mode!=='explore'){ctx.fillStyle='#e4e8cf';ctx.font='12px Microsoft YaHei';ctx.textAlign='center';ctx.fillText(b.name.replace(' · 文法学院','').replace(' · 外语学院','').replace('国际学术交流中心','交流中心'),px(b.x),pz(b.z)+4);}}
  for(const ring of this.ripples){
   const k=ring.t/1.2;if(k>1)continue;
   const rr=(Math.min(Math.max(ring.d,0),120)/120*26+18*k)*(full?1.8:1);
   ctx.strokeStyle="rgba(255,255,255,"+((1-k)*.55).toFixed(3)+")";
   ctx.lineWidth=full?3:2;ctx.beginPath();ctx.arc(px(ring.x),pz(ring.z),rr,0,Math.PI*2);ctx.stroke();
  }
  if(this.mode==='campaign'&&this.campaign.active){const q=this.campaign.stepDef;ctx.fillStyle='#f1cf91';ctx.beginPath();ctx.arc(px(q.x),pz(q.z),full?8:5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#f1cf9188';ctx.lineWidth=full?2:1;ctx.beginPath();ctx.arc(px(q.x),pz(q.z),full?14:9,0,Math.PI*2);ctx.stroke();if(full){ctx.fillStyle='#fff0c8';ctx.font='12px Microsoft YaHei';ctx.textAlign='center';ctx.fillText(q.title,px(q.x),pz(q.z)-13);}}
  if(this.ping){const rr=full?9:6;ctx.strokeStyle='#f6c77a';ctx.lineWidth=full?3:2;ctx.beginPath();ctx.moveTo(px(this.ping.x),pz(this.ping.z)-rr);ctx.lineTo(px(this.ping.x)+rr,pz(this.ping.z));ctx.lineTo(px(this.ping.x),pz(this.ping.z)+rr);ctx.lineTo(px(this.ping.x)-rr,pz(this.ping.z));ctx.closePath();ctx.stroke();ctx.fillStyle='#ffe0a6';ctx.beginPath();ctx.arc(px(this.ping.x),pz(this.ping.z),full?3:2,0,Math.PI*2);ctx.fill();}
  if(this.mode==='explore'){
   const tour=this.tour;
   if(full&&tour.line.length){
    const start=this.player.translation();
    ctx.save();ctx.beginPath();ctx.moveTo(px(start.x),pz(start.z));
    for(const point of tour.line)ctx.lineTo(px(point.x),pz(point.z));
    ctx.strokeStyle='#122220';ctx.lineWidth=7;ctx.stroke();
    ctx.strokeStyle='#ffe099';ctx.setLineDash([8,4]);ctx.lineWidth=4;ctx.stroke();ctx.restore();
   }
   for(const i of full?tour.mapIds:tour.target>=0?[tour.target]:[]){
    const site=stops[i],selected=i===tour.selected,visited=tour.visited.has(i);
    ctx.save();ctx.translate(px(site.x),pz(site.z));
    ctx.fillStyle=selected?'#ffdb87':site.altitude?'#c8c2ff':visited?'#75e9c6':'#e2f0e9';
    ctx.strokeStyle='#112823';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,full?(selected?15:12):6,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(full){ctx.fillStyle='#0c2824';ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText(String(i+1),0,5);}
    ctx.restore();
   }
  }
  const p=this.player.translation();ctx.save();ctx.translate(px(p.x),pz(p.z));ctx.rotate(-this.yaw);ctx.fillStyle='#edf5c3';ctx.beginPath();ctx.moveTo(0,-(full?11:8));ctx.lineTo(full?7:5,full?7:5);ctx.lineTo(0,full?3:2);ctx.lineTo(full?-7:-5,full?7:5);ctx.closePath();ctx.fill();ctx.restore();if(full){ctx.fillStyle='#e4e7cb';ctx.font='13px Microsoft YaHei';ctx.textAlign='center';ctx.fillText('南门 · 张家口学院',w/2,h-13);ctx.fillText('N ↑',w/2,18);if(this.mode!=='explore')ctx.fillText('体育场',px(-169),pz(-206));}
 }
 private storyReport(success:boolean){
  const chapter=this.campaign.chapter;
  $('ending-kicker').textContent=success?'明湖行动　/　通关纪念':'明湖行动　/　战役报告';
  $('ending-title').textContent=success?'全章完成':'行动中止';
  $('ending-text').textContent=success?`校园人员伤亡 ${this.npcCasualties} 人。明湖的灯还亮着，下次再来。`:
   this.c4Exploded?`C4 已起爆，未能及时登机。${readSave('campaign')?'可从主菜单继续存档重试。':'尚无可用存档。'}`:
   `${CHAPTERS[chapter]?.title??'明湖校区'} · ${this.campaign.stepDef.title}。${readSave('campaign')?'可以从主菜单继续存档。':'尚无可用存档。'}`;
  renderReport($('story-report'),[['章节',`${success?CHAPTERS.length:chapter+1}/${CHAPTERS.length}`],['淘汰',this.kills],['救援',this.rescuedNpcIds.size],['用时',clockText(this.elapsed)]]);
 }
 end(success:boolean){this.finished=true;this.pause(false);
  // 战役通关先滚屏：末地之诗式的收尾，然后才是成绩单
  if(success&&this.mode==='campaign'){this.rollCredits();return;}
  $('ending').classList.remove('hidden');this.storyReport(success);
 }
 toast(text:string){
  if(!$('inventory').classList.contains('hidden')){this.inventory.notify(text);return;}
  $('toast').textContent=text;$('toast').classList.remove('hidden');this.toastTimer=4;}
 frame(){const frameDelta=this.clock.getDelta(),dt=Math.min(frameDelta,.05);this.menuTime+=dt;if(this.scene.userData.leafWind)this.scene.userData.leafWind.value=this.menuTime;if(this.active&&!this.paused&&!this.finished)this.update(dt);else if(!this.active){
   // Title shot: pulled back far enough to read the whole 张家口学院 name wall,
   // then a slow handheld drift so the still frame never feels frozen.
   const m=MENU_VIEW,base=m?{x:m[0],y:m[1],z:m[2],tx:m[3],ty:m[4],tz:m[5],fov:m[6]}:{x:7,y:2.7,z:216,tx:-6,ty:3.0,tz:178.9,fov:43};
   this.menuOffset=THREE.MathUtils.damp(this.menuOffset,this.menuTarget,3,dt);
   const offset=this.menuOffset;
   base.y+=offset*offset*16;base.tx-=offset*18;base.tz-=offset*76;base.fov+=offset*6;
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
  if(this.toastTimer>0){this.toastTimer-=dt;if(this.toastTimer<=0)$('toast').classList.add('hidden');}this.frames++;this.fpsTime+=frameDelta;if(this.fpsTime>=.75){this.fps=Math.round(this.frames/this.fpsTime);$('fps').textContent=`${this.fps} FPS · ${this.renderer.info.render.calls} DRAWS`;this.frames=0;this.fpsTime=0;}this.renderer.info.reset();if(this.studio)this.studio.render();else this.cinematic.render(this.equipment.root.visible||(this.active&&!this.finished&&!!this.heldProp?.visible));
 }
 installQA(){(window as unknown as {__game:unknown}).__game={scene:this.scene,sound:this.sound,assetStatus,collection:()=>({character:this.character,thirdPerson:this.thirdPerson,avatarVisible:this.avatar?.root.visible,animation:this.avatar?.root.userData.animation,loadout:this.loadout,rockets:{fired:this.rockets.fired,exploded:this.rockets.exploded,active:this.rockets.active}}),character:(id:CharacterId)=>this.chooseCharacter(id),thirdPerson:(v:boolean)=>{this.thirdPerson=v;},rocketTarget:()=>{const p=this.firstPersonEye.clone().add(new THREE.Vector3(0,0,-5));this.explode(p);},feedback:()=>({surface:this.surface,impact:this.feedback.lastSurface,landing:this.landing.offset,obstruction:this.equipment.obstruction}),freeze:(v:boolean)=>{(this as unknown as {frozen?:boolean}).frozen=v;},portrait:(i:number,dist=2.6)=>{const d=this.drones[i];const p=d.mesh.position;this.player.setTranslation({x:p.x,y:.55,z:p.z-dist},true);this.player.setNextKinematicTranslation({x:p.x,y:.55,z:p.z-dist});this.yaw=Math.PI;this.pitch=Math.atan2(1.0-1.27,dist);},THREE,campaignInfo:()=>({chapter:this.campaign.chapter,step:this.campaign.stepIndex,id:this.campaign.stepDef.id,title:this.campaign.stepDef.title,kind:this.campaign.stepDef.kind,x:this.campaign.stepDef.x,z:this.campaign.stepDef.z,radius:this.campaign.stepDef.radius??5,done:this.campaign.done,progress:this.campaign.progress(),bag:this.bag.items,coins:this.coins,remaining:this.campaignRemaining(),stepNumber:this.campaign.stepNumber,journal:this.journal.stage}),campaignSkip:()=>this.campaign.skip(),
  bossModel:()=>({attached:!!this.tigerParts,legs:!!this.tigerParts?.legR,legVisible:this.tigerParts?.legR?.visible??null}),
  cover:()=>({charges:this.coverCharges,live:this.covers.map(c=>Math.round(c.hp))}),
  placeCover:()=>{this.placeCover();return this.covers.length;},
  minigun:()=>({mounted:this.minigunMounted,belt:this.station.belt,heat:+this.station.heat.toFixed(2),overheat:+this.station.overheat.toFixed(1),reload:+this.station.reload.toFixed(1),kills:this.kills}),
  mountGun:()=>{this.mountMinigun();return true;},
  heldInfo:()=>{const box=this.heldProp?new THREE.Box3().setFromObject(this.heldProp):null;const size=box?box.getSize(new THREE.Vector3()):null;return {slot:this.heldSlot??null,item:this.heldItem??null,children:this.heldProp?this.heldProp.children.length:0,size:size?[+size.x.toFixed(2),+size.y.toFixed(2),+size.z.toFixed(2)]:null,weaponHidden:this.equipment.root.visible===false};},rawHeld:()=>({item:this.heldItem??null,slot:this.heldSlot??null,prop:!!this.heldProp,bag:this.bag.items,weapon:this.weapon}),
  fireInfo:()=>({zones:this.fire?.zones.length??0,fraction:this.fire?+this.fire.fraction.toFixed(3):null,burning:this.fire?.burning??0,held:this.heldItem??null,firing:this.firing,paused:this.paused,weapon:this.weapon,heat:this.fire?this.fire.zones.map(z=>+z.heat.toFixed(3)):[],bag:this.bag.items}),
  fireSpray:(x:number,y:number,z:number,dx:number,dy:number,dz:number,dt=.12)=>{if(!this.fire)return null;const origin=new THREE.Vector3(x,y,z);const dir=new THREE.Vector3(dx,dy,dz).normalize();for(let i=0;i<1;i++)this.fire.spray(origin,dir,dt,18,.86);return +this.fire.fraction.toFixed(3);},
  fireSpot:()=>FIRE_POINTS.map(p=>[p.x,p.y,p.z]),fireHold:(v:boolean)=>{this.firing=v;return this.firing;},
  fireGun:(n=1)=>{for(let i=0;i<n;i++){this.station.cooldown=0;this.fireMinigun();}return this.station.belt;},campaignHold:(dt:number)=>this.campaign.hold(dt),campaignTo:(c:number)=>{this.campaign.enterChapter(c);},campaignStep:(s:number)=>{this.campaign.restore({chapter:this.campaign.chapter,step:s});},ready:()=>({ready:this.ready,paused:this.paused,active:this.active,mode:this.mode,weapon:this.weapon,drones:this.drones.filter(d=>d.health>0&&d.mesh.visible).length}),press:(code:string)=>{this.paused=false;this.keys.clear();const ev={code,preventDefault(){},stopPropagation(){}} as unknown as KeyboardEvent;this.keyDown(ev);},killAll:()=>{for(const d of this.drones){if(d.stage===Game.CAMPAIGN_STAGE&&!d.ally&&d.health>0){d.health=0;d.dead=.01;}}},pickups:()=>this.pickups.map(p=>[p.item,+p.mesh.position.x.toFixed(1),+p.mesh.position.z.toFixed(1)]),boss:()=>this.bossState?{...this.bossState,hp:this.drones[this.bossState.index]?.health,ai:this.bossAI?.mode,aiPhase:this.bossAI?.phase}:null,bossTrace:()=>this.bossTrace.slice(),starts:()=>this.startCount,campaignTrace:()=>this.campaign.trace.slice(),bossHp:(v:number)=>{if(this.bossState){const d=this.drones[this.bossState.index];if(d)d.health=v;}},droneInfo:()=>{const eye=this.firstPersonEye;return this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>({kind:d.kind,ally:!!d.ally,melee:!!d.melee,x:+d.mesh.position.x.toFixed(2),z:+d.mesh.position.z.toFixed(2),dist:+Math.hypot(d.mesh.position.x-eye.x,d.mesh.position.z-eye.z).toFixed(2)}));},markerInfo:()=>({count:document.querySelectorAll('.objective-marker').length,left:document.getElementById('objective-marker')?.style.left??null,visible:getComputedStyle(document.getElementById('objective-marker')!).display}),patrolInfo:()=>({groups:this.patrols.length,alive:this.drones.filter(d=>d.stage===Game.PATROL_STAGE&&d.health>0&&d.mesh.visible).length,respawn:this.patrols.map(g=>Math.round(g.respawn))}),stats:()=>({health:this.health,armor:this.armor,kills:this.kills,coins:this.coins,finished:this.finished,elapsed:+this.elapsed.toFixed(1)}),tick:(n=60)=>{for(let i=0;i<n;i++){this.paused=false;this.update(1/60);}},qte:(id:string)=>this.openQte(id as QteId,{id:"qa",title:"QA",hint:"QA",kind:"qte",x:0,z:0},()=>this.toast("qte ok")),qteKey:(code:string,down=true)=>{this.activeQte?.onKey(code,down);},bagInfo:()=>({items:this.bag.items,counts:this.bag.items.map((_,i)=>this.bag.countAt(i)),hud:Array.from(document.querySelectorAll("#slot-bar .slot")).map(el=>el.textContent)}),loadInfo:()=>({weapon:this.weapon,ammo:{...this.ammo},reserve:{...this.reserve},reload:+this.reloadTime.toFixed(2),cooldown:+this.shotCooldown.toFixed(2),active:this.active,paused:this.paused,mode:this.mode,aim:this.aimActive,obstruction:+this.equipment.obstruction.toFixed(2)}),grant:(id:ItemId)=>this.grantItem(id),useSlot:(i:number)=>{this.selectSlot(i);return this.bag.items;},healInfo:()=>({health:this.health,medkits:this.medkits}),hurt:(n=40)=>{this.health=Math.max(1,this.health-n);return this.health;},casualty:(x:number,z:number)=>{this.spawnCasualty(x,z);return !!this.casualty;},stashes:()=>{this.spawnStashes();return this.pickups.length;},casualtyInfo:()=>this.casualtyReport(),casualtyProbe:(x:number,z:number)=>{const spot=this.freeSpot(x,z);const ray=new RAPIER.Ray({x:spot.x,y:40,z:spot.z},{x:0,y:-1,z:0});const hit=this.physics.castRay(ray,120,true);return {spot:spot.toArray().map((n:number)=>+n.toFixed(3)),toi:hit?+hit.timeOfImpact.toFixed(3):null,ground:hit?+(40-hit.timeOfImpact).toFixed(3):null};},casualtyPose:(rx:number,y:number)=>{if(this.casualtyRig){this.casualtyRig.root.rotation.set(rx,0,0);this.casualtyRig.root.position.y=y;}return this.casualtyReport();},casualtyBody:(rx:number)=>{if(this.casualtyRig){this.casualtyRig.body.rotation.set(rx,0,0);}return this.casualtyReport();},casualtyFreeze:()=>{this.casualtyFrozen=true;return true;},npcs:()=>this.npcs.map(n=>[n.id,+n.group.position.x.toFixed(1),+n.group.position.y.toFixed(2),+n.group.position.z.toFixed(1)]),npcInfo:()=>this.npcs.map(n=>({id:n.id,hp:n.hp,dead:n.dead,vis:n.group.visible})),npcSpawn:()=>{this.spawnResidentNpcs();return {resident:this.residentChapter,chapter:this.campaign.chapter,npcs:this.npcs.length};},npcTry:()=>{try{this.npcAt('teacher',53,100);return this.npcs.length;}catch(e){return 'throw:'+(e as Error).message;}},aimAed:()=>{const t=this.aedTargets[this.aedStage];if(!t)return -1;const p=this.player.translation();const eyeY=this.camera.position.y;const dx=t.pos.x-p.x,dz=t.pos.z-p.z;this.yaw=Math.atan2(-dx,-dz);this.pitch=Math.atan2(t.pos.y-eyeY,Math.max(.01,Math.hypot(dx,dz)));this.camera.rotation.set(this.pitch,this.yaw,0);this.camera.updateMatrixWorld(true);return this.aedAim();},aedInfo:()=>({group:!!this.aedGroup,stage:this.aedStage,targets:this.aedTargets.map(t=>[+t.pos.x.toFixed(2),+t.pos.y.toFixed(2),+t.pos.z.toFixed(2)]),aim:this.aedAim(),token:this.questToken}),npcHurt:(id:string,n=999)=>{this.hurtNpc(id,n);return this.npcs.map(x=>({id:x.id,dead:x.dead,vis:x.group.visible}));},pickupInfo:()=>this.pickups.map(p=>[p.item,+p.mesh.position.x.toFixed(1),+p.mesh.position.y.toFixed(2),+p.mesh.position.z.toFixed(1)]),rayHit:(x:number,y:number,z:number,dx:number,dz:number,len=60)=>{const r=new RAPIER.Ray({x,y,z},{x:dx,y:0,z:dz});const h=this.physics.castRay(r,len,true);return h?+h.timeOfImpact.toFixed(2):null;},questBanners:()=>document.querySelectorAll('#quest-banner-stack .quest-banner').length,playerPos:()=>{const p=this.player.translation();return [+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1)];},nearestPickup:()=>{const p=this.player.translation();return this.pickups.map(x=>[x.item,+Math.hypot(x.mesh.position.x-p.x,x.mesh.position.z-p.z).toFixed(2)]);},unpause:()=>{this.paused=false;this.keys.clear();},hold:()=>{this.qaHold=true;this.paused=false;const pz=document.getElementById('pause');pz?.classList.add('hidden');},drones:()=>this.drones.map(d=>({p:[d.mesh.position.x,d.mesh.position.y,d.mesh.position.z],vis:d.mesh.visible,kids:d.rig.root.children.length,alive:d.health>0,ally:d.ally,stage:d.stage,stuck:d.stuck,buried:this.buried(d.mesh.position)})),avatarInfo:()=>{const a=this.avatar;if(!a)return null;const b=new THREE.Box3().setFromObject(a.root);return {pos:a.root.position.toArray().map((n:number)=>+n.toFixed(2)),scale:a.root.scale.toArray(),vis:a.root.visible,min:b.min.toArray().map((n:number)=>+n.toFixed(2)),max:b.max.toArray().map((n:number)=>+n.toFixed(2)),children:a.root.children.length};},viewMode:()=>({mode:this.mode,view:this.frontView?'second':this.thirdPerson?'third':'first',flying:this.flying,ping:this.ping?[this.ping.x,this.ping.z]:null}),ping:(x:number,z:number)=>this.togglePing(x,z),teleportTo:(x:number,z:number)=>this.teleportTo(x,z),view:()=>({pos:this.equipment.root.position.toArray(),rot:[this.equipment.root.rotation.x,this.equipment.root.rotation.y,this.equipment.root.rotation.z],scale:this.equipment.model.scale.x,fov:this.camera.fov,aim:this.aim,weapon:this.weapon,cam:[this.camera.position.x,this.camera.position.y,this.camera.position.z],ids:this.equipment.model.children.map(c=>c.type+':'+c.children.length)}),weapon:(id:WeaponId)=>this.switchWeapon(id),aim:(v:boolean)=>{this.aim=v;},fire:()=>{this.shoot();},interact:()=>this.interact(),resume:()=>this.resume(),jump:(n:number)=>{this.stage=Math.max(0,Math.min(OBJECTIVES.length-1,n));this.holdTime=0;this.waveCount=0;this.waveTimer=0;for(const d of this.drones){d.dead=0;d.health=100;d.fire=0;d.aimBlend=0;d.speed=0;d.rig.root.rotation.x=0;d.mesh.position.copy(d.home);d.mesh.visible=d.ally||d.stage===this.stage;}if(OBJECTIVES[this.stage].kind==='extract')this.spawnHeli();},clear:()=>{for(const d of this.drones)if(!d.ally&&d.stage===this.stage){d.health=0;d.mesh.visible=false;}},state:()=>( {viewYaw:this.camera.rotation.y,requestedYaw:this.yaw,active:this.active,paused:this.paused,mode:this.mode,cls:this.cls,armor:this.armor,driving:this.driving,holdTime:this.holdTime,vehicleVisible:this.vehicle.visible,heli:!!this.heli,elapsed:this.elapsed,health:this.health,weather:this.weather,stage:this.stage,remaining:this.remaining(),weaponVisible:this.equipment.root.visible,visibleUnits:this.drones.filter(d=>d.mesh.visible).length,visibleLoot:this.loot.filter(l=>l.mesh.visible).length,collected:[...this.collected],ammo:{...this.ammo},weapon:this.weapon,kills:this.kills,position:{...this.player.translation()},draws:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,fps:this.fps,finished:this.finished}),teleport:(x:number,z:number,y=1)=>{this.previousPosition.set(x,y,z);this.accumulator=0;this.player.setTranslation({x,y,z},true);this.player.setNextKinematicTranslation({x,y,z});this.camera.position.set(x,y+.72,z);this.speed.set(0,0,0);this.vy=0;},look:(yaw:number,pitch=0)=>{this.yaw=yaw;this.pitch=pitch;this.camera.rotation.set(pitch,yaw,0);},setTime:(seconds:number)=>{this.elapsed=seconds;},damage:(amount:number)=>{this.health-=amount;},aimAtDrone:(i=0)=>{const d=this.drones[i];const p=d.mesh.position.clone().add(new THREE.Vector3(0,1.57,8));this.previousPosition.set(p.x,.85,p.z);this.player.setTranslation({x:p.x,y:.85,z:p.z},true);this.player.setNextKinematicTranslation({x:p.x,y:.85,z:p.z});this.camera.position.copy(p);this.yaw=0;this.pitch=0;this.camera.rotation.set(0,0,0);},impulseTarget:()=>{const t=this.campus.bodies[0];const p=t.body.translation();this.player.setTranslation({x:p.x,y:.9,z:p.z+5},true);this.camera.position.set(p.x,1.62,p.z+5);this.yaw=0;this.pitch=-.16;this.camera.rotation.set(this.pitch,0,0);return {...p};},cratePosition:()=>({...this.campus.bodies[0].body.translation()}),menuCamera:()=>({x:+this.camera.position.x.toFixed(3),y:+this.camera.position.y.toFixed(3),z:+this.camera.position.z.toFixed(3),roll:+this.camera.rotation.z.toFixed(4),fov:+this.camera.fov.toFixed(1)}),clearDrones:()=>this.drones.filter(d=>!d.ally&&d.stage===this.stage).forEach(d=>{d.health=0;d.mesh.visible=false;}),probeBuried:(x:number,z:number)=>this.buried(new THREE.Vector3(x,0,z)),dropTest:(x:number,z:number)=>{const ray=new RAPIER.Ray({x,y:40,z},{x:0,y:-1,z:0});const hit=this.physics.castRay(ray,80,true);return hit?+(40-hit.timeOfImpact).toFixed(2):null;},
 dropProbe:(x:number,z:number)=>{const py=this.player.translation().y;const ray=new RAPIER.Ray({x,y:py+.6,z},{x:0,y:-1,z:0});const hit=this.physics.castRay(ray,12,true);return {py:+py.toFixed(3),head:+(py+.6).toFixed(3),toi:hit?+hit.timeOfImpact.toFixed(3):null,drop:+this.dropHeight(x,z).toFixed(3)};},probeSpot:(x:number,z:number)=>this.freeSpot(x,z).toArray().map(n=>+n.toFixed(2)),render:()=>this.renderer.render(this.scene,this.camera),
handling:()=>({gait:this.motion.gait,speed:this.speed.length(),stepWeight:this.motion.stepWeight,grounded:this.grounded,vy:this.vy,lean:this.lean,ads:this.equipment.adsBlend,aimActive:this.aimActive,scopeZoom:this.scopeZoom,obstruction:this.equipment.obstruction,muzzle:this.equipment.muzzleWorld.toArray()}),equipment:this.equipment,
probe:(z0:number,z1:number,x0=-400,x1=400)=>{const box=new THREE.Box3();const out:{name:string;min:number[];max:number[]}[]=[];this.scene.traverse((o:unknown)=>{const m=o as THREE.Object3D&{isMesh?:boolean};if(!m.isMesh)return;box.setFromObject(m);if(box.isEmpty()||box.max.y<1)return;if(box.min.z>z1||box.max.z<z0||box.min.x<x0||box.max.x>x1)return;out.push({name:m.name||m.type,min:box.min.toArray().map(v=>+v.toFixed(1)),max:box.max.toArray().map(v=>+v.toFixed(1))});});return out.slice(0,50);}};}
}
try{const game=new Game();game.init().catch(error=>{console.error(error);$('loading-text').textContent='初始化失败，请刷新重试。详情见浏览器控制台。';});}catch(error){console.error(error);$('loading-text').textContent='无法启动 3D 渲染。请使用支持 WebGL2 的 Chrome / Edge，并开启硬件加速。';}
