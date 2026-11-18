import './style.css';
import './handling.css';
import * as THREE from 'three';
import {Sky} from 'three/addons/objects/Sky.js';
import {Cinematic} from './cinematic';
import {LookInput} from './look-input';
import RAPIER from '@dimforge/rapier3d-compat';
import {Campus,LANDMARKS} from './world';
import {GrassField} from './grass.ts';
import {Equipment,Sound} from './equipment';
import {createUI,$,updateMissionList,renderWeaponSlots,markWeaponSlot} from './ui';
import {OBJECTIVES,WEAPONS,objectiveReady,isSave} from './state';
import {KITS} from './classes';
import {buildActor,animateActor,type ActorRig} from './actors.ts';
import {loadGameAssets,assetStatus} from './asset-library';
import {ImpactFeedback,LandingSpring,surfaceOf,type SurfaceKind} from './feedback';
import {movementProfile,leanIntent,magnifiedFov} from './locomotion';
import {clearance} from './handling-collision';

// Dev-only framing aid: ?menu=x,y,z,tx,ty,tz,fov pins the title shot for QA captures.
const MENU_VIEW=(()=>{const raw=new URLSearchParams(location.search).get('menu');if(!raw)return null;const n=raw.split(',').map(Number);return n.length===7&&n.every(Number.isFinite)?n:null;})();
import type {Mode,Weather,WeaponId,SaveData,ClassId} from './state';

createUI();
const SAVE_KEY='minghu-campaign-v3';
const weatherNames:Record<Weather,string>={sun:'晴天',overcast:'阴天',snow:'雪天',sunset:'金色夕阳',night:'黑夜',rain:'雨天'};
const weatherOrder:Weather[]=['sunset','sun','overcast','rain','snow','night'];
interface Drone {hit:number;mesh:THREE.Group;rig:ActorRig;health:number;home:THREE.Vector3;cooldown:number;phase:number;stage:number;ally:boolean;wave:number;fire:number;dead:number;aimBlend:number;speed:number;}
interface Loot {mesh:THREE.Group;id:string;name:string;collected:boolean;}
interface Effect {mesh:THREE.Object3D;life:number;velocity?:THREE.Vector3;}
interface Arrow {mesh:THREE.Mesh;velocity:THREE.Vector3;life:number;}

class Game {
 renderer:THREE.WebGLRenderer;scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(80,innerWidth/innerHeight,.05,2200);
 physics!:RAPIER.World;campus!:Campus;grass?:GrassField;player!:RAPIER.RigidBody;collider!:RAPIER.Collider;controller!:RAPIER.KinematicCharacterController;
 sky=new Sky();sun=new THREE.DirectionalLight('#fff0ce',3.3);hemi=new THREE.HemisphereLight('#cbdfe5','#7b8063',2.3);snow!:THREE.Points;rain!:THREE.LineSegments;stars!:THREE.Points;
 feedback=new ImpactFeedback(this.scene);landing=new LandingSpring();grounded=false;surface:SurfaceKind='stone';feedbackRay=new THREE.Raycaster();
 motion=movementProfile({moving:false,forward:0,crouch:false,quiet:false,sprint:false,aim:false,lean:false,grounded:true,stamina:100});lean=0;scopeZoom=4;aimActive=false;
 equipment:Equipment;sound=new Sound();clock=new THREE.Clock();ray=new THREE.Raycaster();
 mode:Mode='campaign';selectedMode:Mode='campaign';active=false;paused=true;finished=false;ready=false;locked=false;
 elapsed=0;stage=0;health=100;stamina=100;kills=0;medkits=3;collected=new Set<string>();cinematic:Cinematic;
 weapon:WeaponId='deagle';ammo:Record<string,number>={deagle:7,ak:30,bow:1};reserve:Record<string,number>={deagle:70,ak:150,bow:24};
 keys=new Set<string>();yaw=0;pitch=0;vy=0;speed=new THREE.Vector3();aim=false;firing=false;shotCooldown=0;reloadTime=0;footTime=0;
 weather:Weather='sunset';requestedWeather:Weather='sunset';sensitivity=1;baseFov=80;boardSpeed=0;accumulator=0;simTime=0;autosaveTime=0;uiTime=0;fpsTime=0;frames=0;fps=0;
 drones:Drone[]=[];loot:Loot[]=[];effects:Effect[]=[];arrows:Arrow[]=[];extractMesh!:THREE.Group;extractHold=0;toastTimer=0;damageOpacity=0;hitTime=0;menuTime=0;
 settingsFromPause=false;mapFromPlay=false;lastWeatherStage=-1;previousPosition=new THREE.Vector3(22,1,194);shadowAnchor=new THREE.Vector3(999,999,999);shadowTime=0;eyeHeight=.72;lookInput=new LookInput();locking=false;
 cls:ClassId='assault';armor=0;loadout:WeaponId[]=['ak','deagle','knife'];
 vehicle!:THREE.Group;vehicleBody!:RAPIER.RigidBody;vehicleCollider!:RAPIER.Collider;vehicleSeat=new THREE.Vector3(22,0,186);vehicleHood!:THREE.Mesh;driving=false;vehicleSpeed=0;vehicleYaw=0;
 heli?:THREE.Group;heliStage=0;holdTime=0;waveTimer=0;waveCount=0;
 constructor(){
  this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});this.renderer.domElement.id='world';document.body.prepend(this.renderer.domElement);
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));this.renderer.setSize(innerWidth,innerHeight);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.shadowMap.autoUpdate=false;this.renderer.info.autoReset=false;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;
  this.scene.add(this.camera);this.camera.rotation.order='YXZ';this.equipment=new Equipment(this.camera);this.equipment.setViewLayer(1);this.equipment.root.visible=false;this.sun.layers.enable(1);this.hemi.layers.enable(1);
  this.scene.fog=new THREE.FogExp2('#c6cbbb',.0013);this.sky.scale.setScalar(1800);this.scene.add(this.sky,this.sun,this.hemi);
  this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);Object.assign(this.sun.shadow.camera,{left:-85,right:85,top:85,bottom:-85,near:1,far:350});this.sun.shadow.bias=-.00015;this.sun.shadow.normalBias=.15;this.scene.add(this.sun.target);this.sun.shadow.camera.updateProjectionMatrix();
  this.cinematic=new Cinematic(this.renderer,this.scene,this.camera);
  this.bindUI();
 }
 async init(){
  $('loading-text').textContent='正在载入人物、动作与装备…';await loadGameAssets();
  await RAPIER.init();this.physics=new RAPIER.World({x:0,y:-20,z:0});this.physics.timestep=1/60;this.campus=new Campus(this.scene,this.physics);await this.campus.build();this.grass=new GrassField(this.campus,this.campus.lawns,.11,6.8,.095);this.grass.update(22,194,true);
  this.player=this.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(22,1,194));this.collider=this.physics.createCollider(RAPIER.ColliderDesc.capsule(.5,.35).setFriction(.1),this.player);this.controller=this.physics.createCharacterController(.02);this.controller.enableAutostep(.6,.25,true);this.controller.enableSnapToGround(.35);this.controller.setApplyImpulsesToDynamicBodies(true);this.controller.setCharacterMass(75);
  this.buildSnow();this.buildRain();this.buildStars();this.buildVehicle();this.buildLoot();this.buildDrones();this.setWeather('sunset');$('loading-text').textContent='正在预编译材质与光照…';await this.renderer.compileAsync(this.scene,this.camera);this.ready=true;$('loading').classList.add('hidden');$('start').removeAttribute('disabled');$('start').innerHTML='<b>从南门出发</b><span>↗</span>';this.checkSave();
  if(import.meta.env.DEV&&new URLSearchParams(location.search).has('qa'))this.installQA();
  this.renderer.setAnimationLoop(()=>this.frame());
 }
 bindUI(){
  const choose=(mode:Mode)=>{this.selectedMode=mode;for(const m of ['campaign','explore']){$(`mode-${m}`).classList.toggle('active',m===mode);$(`mode-${m}`).setAttribute('aria-selected',String(m===mode));}$('mode-desc').innerHTML=mode==='campaign'?'目标推进 · 小队支援 · 校园大战场<br>南门集结 → 中央道路 → 通信设施 → 明德楼':'纯校园漫游 · 无武器 · 无任务<br>自由行走，观察建筑，选择天气与光照。';};
  $('mode-campaign').onclick=()=>choose('campaign');$('mode-explore').onclick=()=>choose('explore');
  $('start').onclick=()=>{if(this.selectedMode==='campaign')this.openSelect();else this.start(false);};
  $('continue').onclick=()=>this.start(true);
  document.querySelectorAll<HTMLButtonElement>('[data-class]').forEach(b=>b.onclick=()=>{this.pickClass(b.dataset.class as ClassId);});
  $('settings-open').onclick=()=>this.openSettings(false);$('help-open').onclick=()=>this.openSettings(false);$('pause-settings').onclick=()=>this.openSettings(true);
  $('references-open').onclick=()=>$('references').classList.remove('hidden');
  document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(b=>b.onclick=()=>this.closeOverlay(b.dataset.close!));
  $('resume').onclick=()=>this.resume();$('save').onclick=()=>this.save();$('quit').onclick=()=>this.home();$('ending-home').onclick=()=>this.home();
  $('quality').onchange=()=>this.quality(($('quality') as HTMLSelectElement).value);
  $('weather').onchange=()=>{this.requestedWeather=($('weather') as HTMLSelectElement).value as Weather;this.setWeather(this.requestedWeather);};
  $('sensitivity').oninput=()=>this.sensitivity=Number(($('sensitivity') as HTMLInputElement).value);
  $('volume').oninput=()=>this.sound.setVolume(Number(($('volume') as HTMLInputElement).value));
  $('fov').oninput=()=>this.baseFov=Number(($('fov') as HTMLInputElement).value);

  document.addEventListener('pointerlockchange',()=>{this.locked=document.pointerLockElement===this.renderer.domElement;if(this.locked)this.lookInput.reset();if(!this.locked&&this.active&&!this.paused&&!this.finished&&!this.locking)this.pause();});
  document.addEventListener('pointerlockerror',()=>{if(this.active&&!this.locking){this.pause();this.toast('鼠标捕获失败，请点击“返回校园”重试。');}});
  document.addEventListener('mousemove',e=>{if(!this.locked||this.paused)return;const movement=this.lookInput.sample(e.movementX,e.movementY);if(!movement)return;const f=.002*this.sensitivity*(this.aimActive?(this.weapon==='awp'?1/this.scopeZoom:.65):1);this.yaw-=movement.x*f;this.pitch=THREE.MathUtils.clamp(this.pitch-movement.y*f,-1.48,1.48);});
  window.addEventListener('keydown',e=>this.keyDown(e));window.addEventListener('keyup',e=>this.keys.delete(e.code));
  this.renderer.domElement.addEventListener('mousedown',e=>{if(this.mode==='explore'||!this.active||this.paused||!this.locked)return;if(e.button===0){this.firing=true;this.shoot();}if(e.button===2)this.aim=true;});
  window.addEventListener('mouseup',e=>{if(e.button===0)this.firing=false;if(e.button===2)this.aim=false;});window.addEventListener('contextmenu',e=>e.preventDefault());
  window.addEventListener('blur',()=>{if(this.active&&!this.paused)this.pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.active&&!this.paused)this.pause();});
  window.addEventListener('resize',()=>{this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());});
  window.addEventListener('beforeunload',()=>{if(this.active&&!this.finished)this.save(false);});
 }
 keyDown(e:KeyboardEvent){
  if(!this.active)return;if(['Tab','Space','KeyM','ControlLeft','ControlRight','AltLeft','KeyQ','KeyV'].includes(e.code)||e.ctrlKey)e.preventDefault();
  if(e.repeat){this.keys.add(e.code);return;}
  if(e.code==='Escape'){if(!this.paused)this.pause();else if(!$('settings').classList.contains('hidden'))this.closeOverlay('settings');else if(!$('map').classList.contains('hidden'))this.closeOverlay('map');else if(!$('inventory').classList.contains('hidden'))this.closeOverlay('inventory');return;}
  if(e.code==='KeyM'){if(!$('map').classList.contains('hidden'))this.closeOverlay('map');else if(!this.paused)this.openMap();return;}
  if(e.code==='Tab'&&this.mode==='campaign'){if(!$('inventory').classList.contains('hidden'))this.closeOverlay('inventory');else if(!this.paused)this.openInventory();return;}
  if(this.paused)return;this.keys.add(e.code);
  if(this.mode==='explore'){if(e.code==='KeyP')$('hud').classList.toggle('photo-hidden');if(e.code==='Space'&&this.controller.computedGrounded())this.vy=7;if(e.code==='KeyT'){const next=weatherOrder[(weatherOrder.indexOf(this.weather)+1)%weatherOrder.length];this.requestedWeather=next;this.setWeather(next);($('weather') as HTMLSelectElement).value=next;$('weather-label').textContent=weatherNames[next];this.toast(`天气：${weatherNames[next]}`);}return;}
  const digits=this.loadout.length;if(new RegExp(`^Digit[1-${digits}]$`).test(e.code))this.switchWeapon(this.loadout[Number(e.code.slice(-1))-1]);
  if(e.code==='KeyR')this.reload();if(e.code==='KeyE')this.interact();if(e.code==='KeyH')this.heal();if(e.code==='KeyB'&&this.weapon==='awp')this.scopeZoom=this.scopeZoom===4?8:4;
  if(e.code==='Space'&&this.controller.computedGrounded()){this.vy=7;this.sound.noise(.1,.07,600);}
 }
 async lock(){this.locking=true;try{try{await this.renderer.domElement.requestPointerLock({unadjustedMovement:true});}catch{await this.renderer.domElement.requestPointerLock();}}catch{this.pause();this.toast('请点击“返回校园”以启用鼠标视角。');}finally{this.locking=false;}}
 openSelect(){this.selectedMode='campaign';$('select').classList.remove('hidden');}
 pickClass(id:ClassId){this.cls=id;this.applyKit(id);$('select').classList.add('hidden');this.start(false);}
 applyKit(id:ClassId){
  const kit=KITS[id];this.loadout=[...(kit.primary?[kit.primary]:[]),kit.sidearm,kit.melee];
  this.weapon=this.loadout[0];this.armor=kit.armor;
  this.ammo={deagle:WEAPONS.deagle.capacity,ak:WEAPONS.ak.capacity,awp:WEAPONS.awp.capacity,bow:1};
  this.reserve={deagle:kit.reserve.sidearm,ak:kit.reserve.primary,awp:kit.reserve.primary,bow:0};
  renderWeaponSlots(this.loadout.map(w=>({id:w,name:WEAPONS[w].name})));
 }
 start(load:boolean){
  if(!this.ready)return;let data:SaveData|undefined;
  if(load){try{const v=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(!isSave(v))throw Error();data=v;}catch{this.toast('存档不可用，请重新开始。');return;}}
  this.mode=data?.mode??this.selectedMode;
  if(data)this.applyKit(data.cls);else if(this.mode==='campaign'&&!KITS[this.cls])this.applyKit('assault');else this.applyKit(this.cls);
  this.stage=data?.stage??0;this.elapsed=data?.elapsed??0;this.health=data?.health??100;this.kills=data?.kills??0;this.medkits=data?.medkits??3;this.collected=new Set(data?.looted??[]);this.stamina=100;
  this.armor=data?.armor??this.armor;this.weapon=data?.weapon??this.weapon;if(data){this.ammo={...this.ammo,...data.ammo};this.reserve={...this.reserve,...data.reserve};}
  this.holdTime=0;this.waveCount=0;this.waveTimer=0;this.driving=false;this.vehicleSpeed=0;
  const position=data?.position??{x:22,y:1,z:194};this.previousPosition.set(position.x,position.y,position.z);this.player.setTranslation(position,true);this.player.setNextKinematicTranslation(position);this.yaw=data?.yaw??0;this.pitch=data?.pitch??0;this.vy=0;this.speed.set(0,0,0);this.keys.clear();this.boardSpeed=0;this.extractHold=0;this.shotCooldown=0;this.reloadTime=0;this.autosaveTime=0;this.accumulator=0;this.finished=false;this.active=true;this.damageOpacity=0;this.landing.reset();this.grounded=false;
  for(const l of this.loot){l.collected=this.collected.has(l.id);l.mesh.visible=this.mode==='campaign'&&!l.collected;}
  this.drones.forEach((d,i)=>{d.health=data?.unitHealth[i]??100;d.mesh.position.copy(d.home);d.mesh.visible=this.mode==='campaign'&&d.health>0&&(d.ally||d.stage===this.stage);d.cooldown=2;});
  for(const e of [...this.effects,...this.arrows])this.scene.remove(e.mesh);this.effects=[];this.arrows=[];
  this.vehicle.visible=this.mode==='campaign'&&KITS[this.cls].vehicle;
  this.vehicleBody.setTranslation({x:this.vehicleSeat.x,y:this.vehicleSeat.y+1,z:this.vehicleSeat.z},true);
  if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}this.heliStage=0;
  this.equipment.build(this.weapon);this.equipment.root.visible=this.mode==='campaign';this.setWeather(data?.weather??this.requestedWeather);$('menu').classList.add('hidden');$('hud').classList.remove('hidden','photo-hidden');$('hud').classList.toggle('exploring',this.mode==='explore');$('ending').classList.add('hidden');$('mode-label').textContent=this.mode==='campaign'?`CAMPAIGN / 明湖行动 · ${KITS[this.cls].name}`:'CAMPUS WALK / 纯漫游';this.sound.init();this.updateHUD();this.resume();
  if(this.mode==='campaign')this.toast(`明湖行动：${KITS[this.cls].name} · 从南门进入校园。`);
 }
 resume(){if(this.finished)return;for(const id of ['pause','map','inventory','settings'])$(id).classList.add('hidden');this.paused=false;this.keys.clear();this.firing=false;this.aim=false;this.clock.getDelta();void this.lock();this.sound.init();}
 pause(show=true){this.paused=true;this.keys.clear();this.firing=false;this.aim=false;document.exitPointerLock();if(show)$('pause').classList.remove('hidden');}
 home(){if(this.active&&!this.finished)this.save(false);this.active=false;this.paused=true;this.finished=false;this.driving=false;document.exitPointerLock();this.equipment.root.visible=false;this.vehicle.visible=false;if(this.heli){this.scene.remove(this.heli);this.heli=undefined;}for(const id of ['hud','pause','ending','settings','map','inventory','select'])$(id).classList.add('hidden');$('menu').classList.remove('hidden');$('damage').style.opacity='0';$('frost').style.opacity='0';this.setWeather('sunset');this.checkSave();}
 openSettings(fromPause:boolean){this.settingsFromPause=fromPause;$('settings').classList.remove('hidden');if(fromPause)$('pause').classList.add('hidden');}
 closeOverlay(id:string){$(id).classList.add('hidden');if(id==='settings'&&this.settingsFromPause){$('pause').classList.remove('hidden');this.settingsFromPause=false;}else if(id==='map'||id==='inventory')this.resume();}
 openMap(){this.pause(false);$('map').classList.remove('hidden');$('map').classList.toggle('explore-map',this.mode==='explore');updateMissionList(this.stage);this.drawMap($<HTMLCanvasElement>('full-map'),true);$('map-status').textContent=this.mode==='explore'?'校园导览 · 上北下南 · Esc 返回':`行动阶段 ${this.stage+1}/4 · 击败敌军 ${this.kills}`;}
 openInventory(){if(this.mode==='explore')return;this.pause(false);$('inventory').classList.remove('hidden');$('inventory-grid').innerHTML=this.loadout.map((id,i)=>`<div class="inventory-item">${i+1} / ${WEAPONS[id].name}<small>${WEAPONS[id].capacity?`${this.ammo[id]} / ${this.reserve[id]} AMMO`:'近战装备'}</small></div>`).join('');$('supplies').textContent=`急救包 × ${this.medkits} · 护甲 ${Math.round(this.armor)} · E 使用战地补给箱，H 使用急救包。`;}
 checkSave(){let valid=false;try{valid=isSave(JSON.parse(localStorage.getItem(SAVE_KEY)||'null'));}catch{/* Corrupt saves are ignored. */}$('continue').classList.toggle('hidden',!valid);}
 save(notify=true){if(!this.active||this.finished)return;const p=this.player.translation();const data:SaveData={version:3,mode:this.mode,cls:this.cls,elapsed:this.elapsed,stage:this.stage,health:this.health,armor:this.armor,kills:this.kills,medkits:this.medkits,looted:[...this.collected],unitHealth:this.drones.map(d=>Math.max(0,d.health)),ammo:{...this.ammo},reserve:{...this.reserve},weapon:this.weapon,position:{x:p.x,y:p.y,z:p.z},yaw:this.yaw,pitch:this.pitch,weather:this.weather};try{localStorage.setItem(SAVE_KEY,JSON.stringify(data));if(notify)this.toast(this.mode==='explore'?'游览位置已保存。':'战役进度已保存。');}catch{if(notify)this.toast('无法保存到当前浏览器。');}}
 quality(q:string){const scale=q==='high'?1.5:q==='medium'?1.15:1;this.renderer.setPixelRatio(Math.min(devicePixelRatio,scale));this.renderer.shadowMap.enabled=q!=='low';const size=q==='high'?2048:1024;this.sun.shadow.mapSize.set(size,size);this.cinematic.quality(q);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.renderer.shadowMap.needsUpdate=true;this.renderer.setSize(innerWidth,innerHeight);if(this.snow)this.snow.geometry.setDrawRange(0,q==='high'?4500:q==='medium'?2500:1000);}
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
  const paint=new THREE.MeshStandardMaterial({color:'#8d9a7a',roughness:.55,metalness:.25});
  const dark=new THREE.MeshStandardMaterial({color:'#2b3130',roughness:.75});
  const glass=new THREE.MeshStandardMaterial({color:'#3f5a63',roughness:.2,metalness:.5,transparent:true,opacity:.85});
  const bed=new THREE.Mesh(new THREE.BoxGeometry(2.05,.55,4.5),paint);bed.position.y=.85;bed.castShadow=true;g.add(bed);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(2.0,.85,1.9),paint);cab.position.set(0,1.5,-1.0);cab.castShadow=true;g.add(cab);
  const wind=new THREE.Mesh(new THREE.BoxGeometry(1.86,.6,.06),glass);wind.position.set(0,1.62,-1.96);g.add(wind);
  const rear=new THREE.Mesh(new THREE.BoxGeometry(1.86,.55,.06),glass);rear.position.set(0,1.6,-.06);g.add(rear);
  for(const side of [-1,1]){
   const win=new THREE.Mesh(new THREE.BoxGeometry(.05,.5,1.3),glass);win.position.set(side*.99,1.6,-1.0);g.add(win);
   const stripe=new THREE.Mesh(new THREE.BoxGeometry(.03,.16,4.4),new THREE.MeshStandardMaterial({color:'#d8d3b0'}));stripe.position.set(side*1.03,1.0,0);g.add(stripe);
  }
  const cage=new THREE.Mesh(new THREE.BoxGeometry(1.9,.42,2.2),dark);cage.position.set(0,1.32,1.0);g.add(cage);
  for(const x of [-.86,.86])for(const z of [-1.5,.9,1.9]){
   const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.3,12),dark);
   wheel.rotation.z=Math.PI/2;wheel.position.set(x,.42,z);wheel.castShadow=true;g.add(wheel);
  }
  for(const x of [-.62,.62]){const lamp=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.08),new THREE.MeshStandardMaterial({color:'#ffe9b0',emissive:'#ffcf87',emissiveIntensity:.7}));lamp.position.set(x,.95,-2.26);g.add(lamp);}
  g.position.copy(this.vehicleSeat);g.visible=false;this.scene.add(g);this.vehicle=g;
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.9,.12,.7),paint);hood.position.set(0,-.42,-.62);hood.name='vehicle-hood';hood.visible=false;this.camera.add(hood);this.vehicleHood=hood;
  this.vehicleBody=this.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.vehicleSeat.x,this.vehicleSeat.y+1,this.vehicleSeat.z));
  this.vehicleCollider=this.physics.createCollider(RAPIER.ColliderDesc.cuboid(1.05,.8,2.3),this.vehicleBody);
 }
 buildLoot(){const make=(id:string,name:string,x:number,z:number)=>{const group=new THREE.Group();const body=new THREE.Mesh(new THREE.BoxGeometry(1.5,.7,1),new THREE.MeshStandardMaterial({color:id.startsWith('supply')?'#718476':'#b3aa74',roughness:.65,metalness:.25}));body.position.y=.45;body.castShadow=true;group.add(body);for(const xx of [-.5,.5]){const band=new THREE.Mesh(new THREE.BoxGeometry(.09,.73,1.04),new THREE.MeshStandardMaterial({color:'#374944'}));band.position.set(xx,.45,0);group.add(band);}const lamp=new THREE.Mesh(new THREE.BoxGeometry(.35,.06,.04),new THREE.MeshBasicMaterial({color:'#e4f6ab'}));lamp.position.set(0,.55,.53);group.add(lamp);const ring=new THREE.Mesh(new THREE.RingGeometry(.8,.83,32),new THREE.MeshBasicMaterial({color:'#dce5ad',side:THREE.DoubleSide,transparent:true,opacity:.5}));ring.rotation.x=-Math.PI/2;ring.position.y=.1;group.add(ring);group.position.set(x,0,z);this.scene.add(group);group.visible=false;this.loot.push({mesh:group,id,name,collected:false});};
  for(const [i,x,z] of [[0,-90,48],[1,88,52],[2,-135,-63],[3,142,60],[4,-169,-115],[5,100,-247],[6,-40,-264],[7,211,110]])make(`supply${i}`,'战地补给箱',x,z);
 }
 buildDrones(){
  const armor=new THREE.MeshStandardMaterial({color:'#58615a',roughness:.65,metalness:.3}),black=new THREE.MeshStandardMaterial({color:'#25322f',roughness:.6}),tan=new THREE.MeshStandardMaterial({color:'#898776',roughness:.85});
  const configs:{x:number;z:number;stage:number;ally:boolean}[]=[];
  for(let i=0;i<4;i++)configs.push({x:18+i*2,z:156,stage:0,ally:true});
  for(let stage=1;stage<4;stage++){const q=OBJECTIVES[stage];for(let i=0;i<q.count;i++)configs.push({x:stage===1?-80+(i%6)*9:stage===2?-48+(i%8)*13:-65+(i%8)*12,z:stage===1?98+(i%2)*9:q.z-(Math.floor(i/8)*10)+(i%2?2:8),stage,ally:false});}
  for(let i=0;i<configs.length;i++){const cfg=configs[i],g=new THREE.Group();
   const kind:'rifle'|'sniper'|'pistol'=cfg.ally?'rifle':cfg.stage===3?(i%3===0?'sniper':'pistol'):'rifle';
   const rig=buildActor({ally:cfg.ally,kind,variant:i});
   rig.root.scale.setScalar(.96+((i*37)%9)*.012);
   g.add(rig.root);
   g.position.set(cfg.x,0,cfg.z);g.visible=false;g.traverse(o=>{o.userData.drone=i;});this.scene.add(g);
   this.drones.push({mesh:g,rig,health:100,hit:0,home:g.position.clone(),cooldown:1,phase:i*1.7,stage:cfg.stage,ally:cfg.ally,wave:0,fire:0,dead:0,aimBlend:0,speed:0});
  }
 }
 remaining(){return this.drones.filter(d=>!d.ally&&d.stage===this.stage&&d.health>0).length;}
 switchWeapon(id:WeaponId){if(this.mode==='explore'||this.weapon===id)return;this.weapon=id;this.reloadTime=0;this.equipment.build(id);this.sound.tone(240,.055,.07);if(id==='board')this.toast('单板已装备：雪地上按 Shift 加速滑行，左右移动转向，松开前进减速。');}
 reload(){if(this.mode==='explore')return;const w=WEAPONS[this.weapon];if(this.reloadTime>0||!w.capacity||this.ammo[this.weapon]>=w.capacity||this.reserve[this.weapon]<=0)return;this.reloadTime=w.reload;this.sound.noise(.15,.14,2200);}
 shoot(){if(this.mode==='explore'||this.paused||!this.active||this.finished||this.shotCooldown>0||this.reloadTime>0)return;const w=WEAPONS[this.weapon];
  if(['ak','awp','deagle'].includes(this.weapon)){
    if(this.motion.sprint||this.equipment.obstruction>.58)return;
    const barrel=this.equipment.muzzleWorld.clone().sub(this.camera.position),distance=barrel.length();
    if(clearance(this.camera.position,barrel,distance,this.campus.solids,.035)<distance-.01)return;
  }
  if(w.capacity&&this.ammo[this.weapon]<=0){this.reload();return;}if(w.capacity)this.ammo[this.weapon]--;this.shotCooldown=w.interval;this.equipment.fire();this.sound.shot(this.weapon);
  const direction=new THREE.Vector3();this.camera.getWorldDirection(direction);const origin=this.camera.position.clone();
  if(this.weapon==='bow'){const arrow=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.85,5),new THREE.MeshStandardMaterial({color:'#b6a472'}));arrow.position.copy(origin).addScaledVector(direction,.8);arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);this.scene.add(arrow);this.arrows.push({mesh:arrow,velocity:direction.multiplyScalar(58),life:4});}
  else {if(this.weapon==='ak'&&!this.aimActive){direction.x+=(Math.random()-.5)*.015;direction.y+=(Math.random()-.5)*.015;direction.normalize();}
   if(['ak','awp','deagle'].includes(this.weapon)){
    this.ray.set(origin,direction);this.ray.far=w.range;const hit=this.ray.intersectObjects([...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)],true)[0];
    const aimPoint=hit?.point??origin.clone().addScaledVector(direction,w.range),muzzle=this.equipment.muzzleWorld;
    this.castShot(muzzle,aimPoint.clone().sub(muzzle).normalize(),w.range,w.damage);
   }else this.castShot(origin,direction,w.range,w.damage);}
  if(w.capacity)this.pitch=THREE.MathUtils.clamp(this.pitch+(this.weapon==='deagle'?.018:this.weapon==='ak'?.007:.003),-1.48,1.48);
 }
 castShot(origin:THREE.Vector3,direction:THREE.Vector3,range:number,damage:number){this.ray.set(origin,direction);this.ray.far=range;const targets=[...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)];const hit=this.ray.intersectObjects(targets,true)[0];const end=hit?.point??origin.clone().addScaledVector(direction,Math.min(range,80));if(range>10)this.tracer(origin.clone().add(new THREE.Vector3(0,-.12,0)),end,'#f3d39a',.045);
  if(!hit)return false;this.feedback.emit(hit);this.sound.impact(surfaceOf(hit.object,hit.face?.materialIndex));const index=hit.object.userData.drone;if(index!==undefined){const d=this.drones[index];if(d.ally)return true;d.health-=damage;d.hit=.25;this.hitTime=.13;this.sound.tone(500,.035,.08);if(d.health<=0){this.kills++;d.health=0;d.dead=.001;this.toast(`敌方单位已击败 · ${this.kills}`);this.sound.noise(.4,.4,800);for(let i=0;i<7;i++)this.debris(hit.point);if(this.kills%2===0){this.reserve.ak+=15;this.reserve.deagle+=7;this.toast('战地补给：步枪弹药 +15，手枪弹药 +7');}}}
  const body=hit.object.userData.body as RAPIER.RigidBody|undefined;if(body)body.applyImpulseAtPoint({x:direction.x*45,y:Math.max(8,direction.y*45),z:direction.z*45},{x:hit.point.x,y:hit.point.y,z:hit.point.z},true);return true;
 }
 tracer(a:THREE.Vector3,b:THREE.Vector3,color:string,life=.08){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineBasicMaterial({color,transparent:true,opacity:.8}));this.scene.add(line);this.effects.push({mesh:line,life});}
 impact(p:THREE.Vector3){const m=new THREE.Mesh(new THREE.SphereGeometry(.08,5,5),new THREE.MeshBasicMaterial({color:'#ecd49c'}));m.position.copy(p);this.scene.add(m);this.effects.push({mesh:m,life:.12});}
 debris(p:THREE.Vector3){const m=new THREE.Mesh(new THREE.BoxGeometry(.12,.1,.15),new THREE.MeshStandardMaterial({color:'#6b8074',metalness:.6}));m.position.copy(p);this.scene.add(m);this.effects.push({mesh:m,life:1.7,velocity:new THREE.Vector3((Math.random()-.5)*9,3+Math.random()*4,(Math.random()-.5)*9)});}
 closestLoot(){if(this.mode==='explore')return undefined;const p=this.player.translation();let best:Loot|undefined,dist=3.5;for(const l of this.loot){if(l.collected)continue;const d=Math.hypot(l.mesh.position.x-p.x,l.mesh.position.z-p.z);if(d<dist){best=l;dist=d;}}return best;}
 enterVehicle(){if(!this.vehicle.visible)return;this.driving=true;this.vehicleSpeed=0;this.vehicleYaw=this.yaw;this.aim=false;this.firing=false;this.equipment.root.visible=false;this.vehicleHood.visible=true;this.sound.tone(220,.16,.2,140);this.toast('上车：W/S 油门，A/D 转向，空格刹车，E 下车。');}
 exitVehicle(){this.driving=false;this.vehicleSpeed=0;this.vehicleHood.visible=false;this.equipment.root.visible=this.mode==='campaign';const vp=this.vehicle.position;const side=new THREE.Vector3(Math.cos(this.vehicleYaw),0,-Math.sin(this.vehicleYaw)).multiplyScalar(2.6);const spot={x:vp.x+side.x,y:1.2,z:vp.z+side.z};this.player.setTranslation(spot,true);this.player.setNextKinematicTranslation(spot);this.previousPosition.set(spot.x,spot.y,spot.z);this.toast('下车。');}
 interact(){
  if(this.mode==='explore')return;
  if(this.driving){this.exitVehicle();return;}
  const p=this.player.translation();
  if(this.vehicle.visible&&Math.hypot(p.x-this.vehicle.position.x,p.z-this.vehicle.position.z)<6.2){this.enterVehicle();return;}
  const q=OBJECTIVES[this.stage];const near=Math.hypot(p.x-q.x,p.z-q.z);
  if(q.kind==='reach'&&near<=5){this.advance();return;}
  if(q.kind==='extract'&&this.heli&&Math.hypot(p.x-this.heli.position.x,p.z-this.heli.position.z)<9){this.end(true);return;}
  const l=this.closestLoot();if(!l)return;l.collected=true;l.mesh.visible=false;this.collected.add(l.id);this.reserve.deagle+=28;this.reserve.ak+=90;this.reserve.awp+=5;this.medkits+=2;this.sound.tone(660,.16,.15,880);this.toast('补给完成：弹药与急救包');this.save(false);
 }
 heal(){if(this.mode==='explore')return;if(this.medkits<=0){this.toast('没有急救包，寻找战地补给箱。');return;}if(this.health>=100){this.toast('生命值已满。');return;}this.medkits--;this.health=Math.min(100,this.health+50);this.sound.tone(400,.3,.12,650);this.toast(`使用急救包 · 剩余 ${this.medkits}`);}
 advance(){
  if(this.mode!=='campaign')return;
  if(this.stage>=OBJECTIVES.length-1){this.end(true);return;}
  this.stage++;this.extractHold=0;this.holdTime=0;this.waveCount=0;this.waveTimer=0;this.health=Math.min(100,this.health+35);this.reserve.ak+=90;this.reserve.awp+=10;this.medkits++;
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
  this.elapsed+=dt;this.updateDrones(dt);
  const p=this.player.translation(),q=OBJECTIVES[this.stage];
  const distance=Math.hypot(p.x-q.x,p.z-q.z),clear=this.remaining()===0;
  if(q.kind==='clear'&&clear&&distance<=6&&this.keys.has('KeyE')){this.extractHold+=dt;if(this.extractHold>=3)this.advance();}else this.extractHold=0;
  if(q.kind==='hold'){
   if(clear&&distance<=16)this.holdTime+=dt;else this.holdTime=Math.max(0,this.holdTime-dt*.5);
   this.waveTimer-=dt;
   if(this.waveTimer<=0&&this.waveCount<3){this.waveTimer=24;this.waveCount++;this.spawnWave();}
   if(this.holdTime>=q.seconds)this.advance();
  }
  if(q.kind==='extract'&&this.heli){
   this.heliStage=Math.min(1,this.heliStage+dt*.35);
   const target=new THREE.Vector3(q.x,2.4,q.z+6);
   this.heli.position.lerp(target,1-Math.exp(-dt*this.heliStage));
   const rotor=this.heli.getObjectByName('heli-rotor');if(rotor)rotor.rotation.y+=dt*22;
   this.heli.position.y=Math.max(2.4,this.heli.position.y-dt*1.2);
  }
  if(this.health<=0)this.end(false);
 }
 spawnWave(){
  const alive=this.drones.filter(d=>!d.ally&&d.stage===this.stage&&d.mesh.visible);
  const pool=this.drones.filter(d=>!d.ally&&d.stage===this.stage&&!d.mesh.visible);
  const q=OBJECTIVES[this.stage];
  for(let i=0;i<Math.min(4,pool.length);i++){
   const d=pool[i];const a=(i/4)*Math.PI*2+Math.random();
   d.mesh.position.set(q.x+Math.cos(a)*26,0,q.z+Math.sin(a)*26);
   d.health=100;d.dead=0;d.fire=0;d.rig.root.rotation.x=0;d.mesh.visible=true;d.home.copy(d.mesh.position);d.cooldown=1;
  }
  if(alive.length||pool.length)this.toast(`第 ${this.waveCount} 波敌人从外圈压上来。`);
 }
 updateDrones(dt:number){
  if((this as unknown as {frozen?:boolean}).frozen)return;
  if(this.mode==='explore')return;for(const d of this.drones){if(d.dead<=0)continue;d.dead+=dt;animateActor(d.rig,dt,{speed:0,aim:false,crouch:false,firing:0,hit:0,dead:Math.min(1,d.dead/1.1),t:this.simTime+d.phase});if(d.dead>2.6){d.mesh.visible=false;d.dead=0;}}
  const live=this.drones.filter(d=>d.mesh.visible&&d.health>0),goal=OBJECTIVES[this.stage];
  for(const d of live){d.hit=Math.max(0,d.hit-dt);d.cooldown-=dt;const origin=d.mesh.position.clone().add(new THREE.Vector3(0,1.4,0));let target:Drone|undefined;let targetPosition=this.camera.position;let distance=d.ally?Infinity:origin.distanceTo(targetPosition);
   for(const other of live){if(other.ally===d.ally)continue;const dist=d.mesh.position.distanceTo(other.mesh.position);if(dist<distance){distance=dist;target=other;targetPosition=other.mesh.position.clone().add(new THREE.Vector3(0,1.3,0));}}
   let sees=false;if(distance<65){this.ray.set(origin,targetPosition.clone().sub(origin).normalize());this.ray.far=distance;sees=this.ray.intersectObjects(this.campus.solids,false).length===0;}
   let destination:THREE.Vector3;if(sees)destination=targetPosition.clone();else if(d.ally)destination=new THREE.Vector3(this.camera.position.x+(d.phase%4-2)*2,0,this.camera.position.z-7);else destination=d.home.clone().add(new THREE.Vector3(Math.sin(this.simTime*.35+d.phase)*5,0,Math.cos(this.simTime*.3+d.phase)*3));
   const delta=destination.clone().sub(d.mesh.position).setY(0),moving=delta.length()>(sees?12:3);if(moving){const dir=delta.normalize();this.ray.set(origin,dir);this.ray.far=2;const blocked=this.ray.intersectObjects(this.campus.solids,false).length>0;if(blocked)dir.set(-dir.z,0,dir.x);this.ray.set(origin,dir);if(!this.ray.intersectObjects(this.campus.solids,false).length)d.mesh.position.addScaledVector(dir,dt*(d.ally?3.6:2.2));}
   d.mesh.lookAt(destination.x,0,destination.z);d.mesh.rotateY(Math.PI);d.speed=THREE.MathUtils.damp(d.speed,moving?(d.ally?3.6:2.4):0,6,dt);d.aimBlend=THREE.MathUtils.damp(d.aimBlend,sees&&distance<58?1:0,5,dt);d.fire=Math.max(0,d.fire-dt*5);
    if(this.simTime>=(d.mesh.userData.nextGunProbe??0)){d.mesh.userData.nextGunProbe=this.simTime+.12+(d.phase%1)*.04;d.mesh.userData.gunRoom=clearance(d.mesh.position.clone().add(new THREE.Vector3(0,!moving&&sees?1.08:1.45,0)),new THREE.Vector3(0,0,-1).applyQuaternion(d.mesh.quaternion),1.2,this.campus.solids,.06);}
    const gunRoom=d.mesh.userData.gunRoom??1.2;
   animateActor(d.rig,dt,{speed:d.speed,aim:d.aimBlend>.5,crouch:!moving&&sees,firing:d.fire,hit:d.hit,dead:d.dead,t:this.simTime+d.phase,obstruction:1-THREE.MathUtils.smoothstep(gunRoom,.4,1.2)});
    if(sees&&gunRoom>.75&&distance<58&&d.cooldown<=0){d.fire=.22;d.cooldown=(d.ally?.6:1.2)+Math.random()*.8;this.tracer(d.rig.muzzle.getWorldPosition(new THREE.Vector3()),targetPosition.clone(),'#e4b37a',.09);if(target){target.health-=d.ally?9:6;if(target.health<=0){target.health=0;target.dead=.001;for(let j=0;j<3;j++)this.debris(target.mesh.position.clone().add(new THREE.Vector3(0,1.2,0)));}}else if(!d.ally&&Math.random()>.55){this.damage(6,true);}if(distance<25)this.sound.tone(110,.045,.025,55);}
  }
 }
 damage(amount:number,armorFirst=true){
  if(this.mode!=='campaign')return;
  let rest=amount;
  if(armorFirst&&this.armor>0){const soak=Math.min(this.armor,rest*(this.armor>=60?.7:.45));this.armor=Math.max(0,this.armor-soak);rest-=soak;}
  this.health=Math.max(0,this.health-rest);this.damageOpacity=Math.max(this.damageOpacity,.35);
  if(rest>0)this.sound.tone(90,.08,.05,50);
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
  const forward=Number(this.keys.has('KeyW'))-Number(this.keys.has('KeyS'));const strafe=Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA'));const moving=forward!==0||strafe!==0;const crouch=this.keys.has('KeyC');
  this.motion=movementProfile({moving,forward,crouch,quiet:this.keys.has('ControlLeft')||this.keys.has('ControlRight')||this.keys.has('AltLeft'),sprint:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'),aim:this.aim,lean:this.keys.has('KeyQ')||this.keys.has('KeyV'),grounded:this.grounded,stamina:this.stamina});
  const sprint=this.motion.sprint;this.stamina=this.mode==='explore'?100:THREE.MathUtils.clamp(this.stamina+dt*(sprint?-14:20),0,100);let speed=this.motion.speed;
  const boarding=this.mode==='campaign'&&this.weapon==='board'&&this.weather==='snow'&&!crouch;if(boarding){this.boardSpeed=THREE.MathUtils.damp(this.boardSpeed,forward>0?(sprint?16:11):0,forward>0?1.2:3,dt);speed=this.boardSpeed;}else this.boardSpeed=0;
  const direction=new THREE.Vector3(strafe,0,-forward);if(direction.lengthSq()>0)direction.normalize().applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);const blend=1-Math.exp(-dt*(boarding?4:14));this.speed.lerp(direction.multiplyScalar(speed),blend);
  this.vy=Math.max(this.vy-20*dt,-32);this.controller.computeColliderMovement(this.collider,{x:this.speed.x*dt,y:this.vy*dt,z:this.speed.z*dt},undefined,undefined,c=>c.handle!==this.collider.handle);const move=this.controller.computedMovement();const p=this.player.translation();this.player.setNextKinematicTranslation({x:p.x+move.x,y:p.y+move.y,z:p.z+move.z});const grounded=this.controller.computedGrounded();if(grounded&&!this.grounded&&this.vy < -2){this.landing.kick(-this.vy);this.surface=this.groundSurface();this.sound.foot(this.surface,Math.min(1.8,-this.vy/5));}this.grounded=grounded;if(grounded&&this.vy<0)this.vy=-1;
  this.previousPosition.copy(this.player.translation());this.physics.step();this.campus.update();const next=this.player.translation();if(next.y< -10){this.player.setTranslation({x:22,y:1,z:194},true);this.vy=0;}

  this.footTime-=dt;if(this.speed.length()> .3&&this.controller.computedGrounded()&&this.footTime<=0){this.footTime=this.motion.stepInterval;if(!boarding){this.surface=this.groundSurface();this.sound.foot(this.surface,this.motion.stepWeight);}}
 }
 groundSurface():SurfaceKind {if(this.weather==='snow')return 'snow';const p=this.player.translation();this.feedbackRay.set(new THREE.Vector3(p.x,p.y+.3,p.z),new THREE.Vector3(0,-1,0));this.feedbackRay.far=2;const hit=this.feedbackRay.intersectObjects(this.campus.groundSurfaces,false)[0];return hit?surfaceOf(hit.object,hit.face?.materialIndex):'grass';}
 update(dt:number){this.simTime+=dt;this.accumulator+=dt;while(this.accumulator>=1/60){this.movement(1/60);this.accumulator-=1/60;}
  const position=this.player.translation();this.camera.position.copy(this.previousPosition).lerp(new THREE.Vector3(position.x,position.y,position.z),this.accumulator*60);this.eyeHeight=THREE.MathUtils.damp(this.eyeHeight,this.keys.has('KeyC')?.14:.72,16,dt);this.camera.position.y+=this.eyeHeight+this.landing.update(dt);this.equipment.landing=this.landing.offset;this.feedback.update(dt);this.camera.rotation.set(this.pitch,this.yaw,0);
  const intent=this.driving?0:leanIntent(this.keys.has('KeyQ'),this.keys.has('KeyV'),this.grounded,this.motion.sprint);
  this.lean=THREE.MathUtils.damp(this.lean,intent,12,dt);
  if(Math.abs(this.lean)>.001){const side=new THREE.Vector3(Math.sign(this.lean),0,0).applyAxisAngle(new THREE.Vector3(0,1,0),this.yaw);const room=clearance(this.camera.position,side,Math.abs(this.lean)*.34,this.campus.solids,.12);this.lean=Math.sign(this.lean)*Math.min(Math.abs(this.lean),room/.34);this.camera.position.addScaledVector(side,Math.abs(this.lean)*.34);this.camera.position.y-=Math.abs(this.lean)*.045;this.camera.rotation.z=-this.lean*.14;}
  if(this.driving){const vp=this.vehicle.position;this.camera.position.set(vp.x-Math.sin(this.vehicleYaw)*.18,2.16,vp.z-Math.cos(this.vehicleYaw)*.18);this.camera.rotation.set(this.pitch,this.vehicleYaw,0);}
  if(this.mode==='campaign')this.updateCampaign(dt);
  this.shotCooldown=Math.max(0,this.shotCooldown-dt);if(this.reloadTime>0){this.reloadTime-=dt;if(this.reloadTime<=0){const need=WEAPONS[this.weapon].capacity-this.ammo[this.weapon],amount=Math.min(need,this.reserve[this.weapon]);this.ammo[this.weapon]+=amount;this.reserve[this.weapon]-=amount;this.sound.noise(.06,.1,2000);}}
  if(this.firing&&this.weapon==='ak')this.shoot();
  for(let i=this.arrows.length-1;i>=0;i--){const a=this.arrows[i],old=a.mesh.position.clone();a.velocity.y-=9.81*dt;const step=a.velocity.clone().multiplyScalar(dt);this.ray.set(old,step.clone().normalize());this.ray.far=step.length();const hit=this.ray.intersectObjects([...this.campus.solids,...this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>d.mesh)],true)[0];if(hit){this.castShot(old,step.clone().normalize(),step.length()+.02,WEAPONS.bow.damage);a.life=0;}a.mesh.position.add(step);a.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),a.velocity.clone().normalize());a.life-=dt;if(a.life<=0||a.mesh.position.y<0){this.scene.remove(a.mesh);a.mesh.geometry.dispose();(a.mesh.material as THREE.Material).dispose();this.arrows.splice(i,1);}}
  for(let i=this.effects.length-1;i>=0;i--){const e=this.effects[i];e.life-=dt;if(e.velocity){e.velocity.y-=20*dt;e.mesh.position.addScaledVector(e.velocity,dt);e.mesh.rotation.x+=dt*5;}if(e.life<=0){this.scene.remove(e.mesh);const m=e.mesh as THREE.Mesh;m.geometry.dispose();(m.material as THREE.Material).dispose();this.effects.splice(i,1);}}
  const forward=this.camera.getWorldDirection(new THREE.Vector3()),nearest=clearance(this.camera.position.clone().add(new THREE.Vector3(0,-.08,0).applyQuaternion(this.camera.quaternion)),forward,1.5,this.campus.solids,.10);
  const right=new THREE.Vector3(1,0,0).applyQuaternion(this.camera.quaternion),rightRoom=clearance(this.camera.position,right,.38,this.campus.solids,.10),leftRoom=clearance(this.camera.position,right.clone().negate(),.25,this.campus.solids,.10);
  this.equipment.wallShift=THREE.MathUtils.damp(this.equipment.wallShift,Math.max(0,.30-rightRoom)-Math.max(0,.17-leftRoom),18,dt);
  const barrel=this.equipment.muzzleWorld.clone().sub(this.camera.position),barrelLength=barrel.length();
  const crossed=['ak','awp','deagle'].includes(this.weapon)&&clearance(this.camera.position,barrel,barrelLength,this.campus.solids,.035)<barrelLength-.03;
  this.equipment.obstruction=THREE.MathUtils.damp(this.equipment.obstruction,this.driving?0:Math.max(crossed?.8:0,1-THREE.MathUtils.smoothstep(nearest,.38,this.weapon==='deagle'?.85:1.45)),14,dt);
  const effectiveAim=this.aim&&!this.driving&&this.mode==='campaign'&&this.grounded&&this.equipment.obstruction<.2&&this.reloadTime<=0&&['ak','awp','deagle','bow'].includes(this.weapon);this.aimActive=effectiveAim;
  this.equipment.quiet=this.motion.gait==='quiet';this.equipment.airborne=!this.grounded;this.equipment.verticalSpeed=this.vy;
  const moving=this.speed.length()>.3;this.equipment.update(dt,this.simTime,moving,effectiveAim,this.reloadTime,this.weapon==='board'&&this.weather==='snow',this.motion.sprint,this.speed.length());this.camera.fov=THREE.MathUtils.damp(this.camera.fov,effectiveAim?(this.weapon==='awp'?magnifiedFov(this.baseFov,this.scopeZoom):Math.max(48,this.baseFov-18)):this.baseFov+(this.motion.sprint?5:0),this.weapon==='awp'?14:10,dt);this.camera.updateProjectionMatrix();
  const scoped=this.active&&!this.paused&&!this.driving&&this.weapon==='awp'&&effectiveAim&&this.equipment.adsBlend>.96;
  $('scope-overlay').classList.toggle('hidden',!scoped);$('scope-power').textContent=`${this.scopeZoom}× · B 切换倍率`;
  $('hud').classList.toggle('scoped',scoped);
  $('crosshair').style.opacity=this.equipment.adsBlend>.8||scoped?'0':'1';
  this.autosaveTime+=dt;if(this.autosaveTime>30){this.autosaveTime=0;this.save(false);}this.damageOpacity=Math.max(0,this.damageOpacity-dt*.6);this.hitTime=Math.max(0,this.hitTime-dt);$('damage').style.opacity=String(this.damageOpacity);$('frost').style.opacity='0';$('hitmarker').style.opacity=this.hitTime>0?'1':'0';
  this.uiTime+=dt;if(this.uiTime>.1){this.uiTime=0;this.updateHUD();}
 }
 updateHUD(){const p=this.player.translation();let name='中央道路',best=Infinity;for(const b of LANDMARKS){const d=Math.hypot(b.x-p.x,b.z-p.z);if(d<best){best=d;name=b.name;}}if(p.z>168)name='南门';else if(p.z<-275)name='北侧道路';else if(p.x<-125&&p.z<-127)name='体育场';$('location').textContent=name;
  $('temperature').textContent=this.weather==='sunset'?'18:20':this.weather==='sun'?'14:00':this.weather==='night'?'22:40':this.weather==='rain'?'16:10':'10:30';$('weather-label').textContent=weatherNames[this.weather];$('countdown').textContent=this.mode==='explore'?'M 校园导览 · P 隐藏界面':`单人战役 · ${Math.floor(this.elapsed/60)}:${Math.floor(this.elapsed%60).toString().padStart(2,'0')}`;
  const angle=((THREE.MathUtils.radToDeg(-this.yaw)%360)+360)%360;const cardinal=['N','NE','E','SE','S','SW','W','NW'][Math.round(angle/45)%8];$('heading').textContent=`${Math.round(angle).toString().padStart(3,'0')}° ${cardinal}`;
  for(const [id,n] of [['health',this.health],['warmth',this.armor],['energy',this.stamina]] as const){$(`${id}-value`).textContent=String(Math.max(0,Math.round(n)));$(`${id}-bar`).style.width=`${Math.max(0,n)}%`;}
  $('weapon-label').textContent=WEAPONS[this.weapon].name;$('ammo').innerHTML=WEAPONS[this.weapon].capacity?`${String(this.ammo[this.weapon]).padStart(2,'0')} <small>/ ${this.reserve[this.weapon]}</small>`:`${this.weapon==='board'&&this.weather==='snow'?Math.round(this.boardSpeed*3.6):'—'} <small>${this.weapon==='board'&&this.weather==='snow'?'km/h':'近战'}</small>`;
  $('weapon-slots').querySelectorAll('span').forEach((s,i)=>s.classList.toggle('active',this.loadout[i]===this.weapon));$('crosshair').classList.toggle('aim',this.aimActive);$('reticle-label').textContent=this.reloadTime>0?'正在换弹':this.equipment.obstruction>.58?'枪口受阻':'';
  $('movement-label').textContent=({idle:'',quiet:'静步',walk:'行走',sprint:'奔跑',crouch:'蹲行',air:this.vy>0?'起跳':'腾空'}[this.motion.gait])+(Math.abs(this.lean)>.1?this.lean<0?' · 左探头':' · 右探头':'');
  const q=OBJECTIVES[this.stage];$('quest-count').textContent=`CAMPAIGN / ${this.stage+1} OF ${OBJECTIVES.length}`;$('quest-title').textContent=q.name;
  const dist=Math.round(Math.hypot(q.x-p.x,q.z-p.z));
  let questText=`${q.site} · ${dist} m · 敌军 ${this.remaining()}`;
  if(q.kind==='hold')questText=`${q.site} · 守点 ${Math.min(q.seconds,Math.round(this.holdTime))}/${q.seconds}s · 敌军 ${this.remaining()}`;
  else if(q.kind==='extract')questText=`${q.site} · 直升机已进场，E 登机撤离`;
  $('quest-text').textContent=questText;
  const vec=new THREE.Vector3(q.x,3,q.z),ahead=vec.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()))>0;vec.project(this.camera);const marker=$('objective-marker');marker.classList.toggle('hidden',this.mode==='explore'||!ahead||Math.abs(vec.x)>.9||Math.abs(vec.y)>.8);marker.style.left=`${(vec.x*.5+.5)*innerWidth}px`;marker.style.top=`${(-vec.y*.5+.5)*innerHeight}px`;marker.querySelector('span')!.textContent=`${Math.round(Math.hypot(q.x-p.x,q.z-p.z))} m`;
  let prompt='';
  if(this.mode==='campaign'){
   if(this.driving)prompt='<span class="key">W/S</span> 油门 <span class="key">A/D</span> 转向 <span class="key">E</span> 下车';
   else if(this.vehicle.visible&&Math.hypot(this.vehicle.position.x-p.x,this.vehicle.position.z-p.z)<6.2)prompt='<span class="key">E</span> 上车（皮卡）';
   else{const l=this.closestLoot();if(l)prompt='<span class="key">E</span> 战地补给';
    else if(q.kind==='extract'&&this.heli&&Math.hypot(this.heli.position.x-p.x,this.heli.position.z-p.z)<9)prompt='<span class="key">E</span> 登机撤离';
    else if(dist<=6)prompt=this.remaining()>0?`清理区域内敌军 · 剩余 ${this.remaining()}`:this.stage===0?'<span class="key">E</span> 确认集结':`按住 <span class="key">E</span> 完成目标 ${Math.round(this.extractHold/3*100)}%`;}
  }
  $('interaction').innerHTML=prompt;$('interaction').classList.toggle('hidden',!prompt);this.drawMap($<HTMLCanvasElement>('minimap'),false);
 }
 drawMap(canvas:HTMLCanvasElement,full:boolean){const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#1c302b';ctx.fillRect(0,0,w,h);const px=(x:number)=>(x+245)/490*w,pz=(z:number)=>(z+325)/605*h;
  ctx.strokeStyle='#75847455';ctx.lineWidth=full?10:4;for(const x of [-228,-112,0,112,228]){ctx.beginPath();ctx.moveTo(px(x),pz(-299));ctx.lineTo(px(x),pz(180));ctx.stroke();}for(const z of [166,61,-69,-280]){ctx.beginPath();ctx.moveTo(px(-228),pz(z));ctx.lineTo(px(228),pz(z));ctx.stroke();}
  ctx.fillStyle='#895d4d';ctx.beginPath();ctx.ellipse(px(-169),pz(-206),w*.09,h*.155,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#3e5a43';ctx.fillRect(px(-200),pz(-259),64/490*w,106/605*h);
  for(const b of LANDMARKS){ctx.fillStyle=b.kind==='brick'?'#9b7560':b.kind==='park'?'#5d7f57':b.kind==='field'?'#9b8a5b':'#8f9d8c';ctx.fillRect(px(b.x-b.w/2),pz(b.z-b.d/2),b.w/490*w,b.d/605*h);if(full){ctx.fillStyle='#e4e8cf';ctx.font='12px Microsoft YaHei';ctx.textAlign='center';ctx.fillText(b.name.replace(' · 文法学院','').replace(' · 外语学院','').replace('国际学术交流中心','交流中心'),px(b.x),pz(b.z)+4);}}
  if(this.mode==='campaign')for(let i=0;i<OBJECTIVES.length;i++){const q=OBJECTIVES[i];ctx.fillStyle=i<this.stage?'#83b89a':i===this.stage?'#f1cf91':'#73867b';ctx.beginPath();ctx.arc(px(q.x),pz(q.z),full?7:4,0,Math.PI*2);ctx.fill();}
  const p=this.player.translation();ctx.save();ctx.translate(px(p.x),pz(p.z));ctx.rotate(-this.yaw);ctx.fillStyle='#edf5c3';ctx.beginPath();ctx.moveTo(0,-(full?11:8));ctx.lineTo(full?7:5,full?7:5);ctx.lineTo(0,full?3:2);ctx.lineTo(full?-7:-5,full?7:5);ctx.closePath();ctx.fill();ctx.restore();if(full){ctx.fillStyle='#e4e7cb';ctx.font='13px Microsoft YaHei';ctx.textAlign='center';ctx.fillText('南门 · 张家口学院',w/2,h-13);ctx.fillText('N ↑',w/2,18);ctx.fillText('体育场',px(-169),pz(-206));}
 }
 end(success:boolean){this.finished=true;this.pause(false);$('ending').classList.remove('hidden');$('ending-kicker').textContent=success?'MISSION ACCOMPLISHED':'MISSION FAILED';$('ending-title').textContent=success?'明湖行动完成':'行动中止';$('ending-text').textContent=success?`全部四个目标已完成。行动用时 ${Math.floor(this.elapsed/60)} 分 ${Math.floor(this.elapsed%60)} 秒，击败敌军 ${this.kills} 名。`:`完成阶段 ${this.stage}/4，击败敌军 ${this.kills} 名。可从最近检查点继续战役。`;if(success)try{localStorage.removeItem(SAVE_KEY);}catch{}}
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
  if(this.grass)this.grass.update(this.camera.position.x,this.camera.position.z);
  if(this.snow.visible&&(!this.active||!this.paused)){this.snow.position.set(this.camera.position.x,0,this.camera.position.z);const a=this.snow.geometry.attributes.position.array as Float32Array;for(let i=0;i<a.length;i+=3){a[i]+=(this.weather==='snow'?3.5:1)*dt;a[i+1]-=(3+(i%5))*dt;if(a[i+1]<0)a[i+1]=55;if(a[i]>65)a[i]=-65;}this.snow.geometry.attributes.position.needsUpdate=true;}
  if(this.rain.visible&&(!this.active||!this.paused)){this.rain.position.set(this.camera.position.x,0,this.camera.position.z);const r=this.rain.geometry.attributes.position.array as Float32Array;for(let i=0;i<r.length;i+=6){const fall=(26+(i%9)*1.9)*dt;r[i+1]-=fall;r[i+4]-=fall;r[i]+=2.2*dt;r[i+3]+=2.2*dt;if(r[i+4]<-1){const h=r[i+1]-r[i+4];r[i+1]=46;r[i+4]=46-h;r[i]=(Math.random()-.5)*100;r[i+3]=r[i]+.05;r[i+2]=(Math.random()-.5)*100;r[i+5]=r[i+2];}}this.rain.geometry.attributes.position.needsUpdate=true;}
  if(this.stars.visible)this.stars.rotation.y+=dt*.004;
  if(this.toastTimer>0){this.toastTimer-=dt;if(this.toastTimer<=0)$('toast').classList.add('hidden');}this.frames++;this.fpsTime+=frameDelta;if(this.fpsTime>=.75){this.fps=Math.round(this.frames/this.fpsTime);$('fps').textContent=`${this.fps} FPS · ${this.renderer.info.render.calls} DRAWS`;this.frames=0;this.fpsTime=0;}this.renderer.info.reset();this.cinematic.render();
 }
 installQA(){(window as unknown as {__game:unknown}).__game={scene:this.scene,assetStatus,feedback:()=>({surface:this.surface,impact:this.feedback.lastSurface,landing:this.landing.offset,obstruction:this.equipment.obstruction}),freeze:(v:boolean)=>{(this as unknown as {frozen?:boolean}).frozen=v;},portrait:(i:number,dist=2.6)=>{const d=this.drones[i];const p=d.mesh.position;this.player.setTranslation({x:p.x,y:.55,z:p.z-dist},true);this.player.setNextKinematicTranslation({x:p.x,y:.55,z:p.z-dist});this.yaw=Math.PI;this.pitch=Math.atan2(1.0-1.27,dist);},THREE,drones:()=>this.drones.map(d=>({p:[d.mesh.position.x,d.mesh.position.y,d.mesh.position.z],vis:d.mesh.visible,kids:d.rig.root.children.length,alive:d.health>0,ally:d.ally,stage:d.stage})),view:()=>({pos:this.equipment.root.position.toArray(),rot:[this.equipment.root.rotation.x,this.equipment.root.rotation.y,this.equipment.root.rotation.z],scale:this.equipment.model.scale.x,fov:this.camera.fov,aim:this.aim,weapon:this.weapon,cam:[this.camera.position.x,this.camera.position.y,this.camera.position.z],ids:this.equipment.model.children.map(c=>c.type+':'+c.children.length)}),weapon:(id:WeaponId)=>this.switchWeapon(id),aim:(v:boolean)=>{this.aim=v;},fire:()=>{this.shoot();},interact:()=>this.interact(),resume:()=>this.resume(),jump:(n:number)=>{this.stage=Math.max(0,Math.min(OBJECTIVES.length-1,n));this.holdTime=0;this.waveCount=0;this.waveTimer=0;for(const d of this.drones){d.dead=0;d.health=100;d.fire=0;d.aimBlend=0;d.speed=0;d.rig.root.rotation.x=0;d.mesh.position.copy(d.home);d.mesh.visible=d.ally||d.stage===this.stage;}if(OBJECTIVES[this.stage].kind==='extract')this.spawnHeli();},clear:()=>{for(const d of this.drones)if(!d.ally&&d.stage===this.stage){d.health=0;d.mesh.visible=false;}},state:()=>( {viewYaw:this.camera.rotation.y,requestedYaw:this.yaw,active:this.active,paused:this.paused,mode:this.mode,cls:this.cls,armor:this.armor,driving:this.driving,holdTime:this.holdTime,vehicleVisible:this.vehicle.visible,heli:!!this.heli,elapsed:this.elapsed,health:this.health,weather:this.weather,stage:this.stage,remaining:this.remaining(),weaponVisible:this.equipment.root.visible,visibleUnits:this.drones.filter(d=>d.mesh.visible).length,visibleLoot:this.loot.filter(l=>l.mesh.visible).length,collected:[...this.collected],ammo:{...this.ammo},weapon:this.weapon,kills:this.kills,position:{...this.player.translation()},draws:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,fps:this.fps,finished:this.finished}),teleport:(x:number,z:number,y=1)=>{this.previousPosition.set(x,y,z);this.accumulator=0;this.player.setTranslation({x,y,z},true);this.player.setNextKinematicTranslation({x,y,z});this.camera.position.set(x,y+.72,z);this.speed.set(0,0,0);this.vy=0;},look:(yaw:number,pitch=0)=>{this.yaw=yaw;this.pitch=pitch;this.camera.rotation.set(pitch,yaw,0);},setTime:(seconds:number)=>{this.elapsed=seconds;},damage:(amount:number)=>{this.health-=amount;},aimAtDrone:(i=0)=>{const d=this.drones[i];const p=d.mesh.position.clone().add(new THREE.Vector3(0,1.57,8));this.previousPosition.set(p.x,.85,p.z);this.player.setTranslation({x:p.x,y:.85,z:p.z},true);this.player.setNextKinematicTranslation({x:p.x,y:.85,z:p.z});this.camera.position.copy(p);this.yaw=0;this.pitch=0;this.camera.rotation.set(0,0,0);},impulseTarget:()=>{const t=this.campus.bodies[0];const p=t.body.translation();this.player.setTranslation({x:p.x,y:.9,z:p.z+5},true);this.camera.position.set(p.x,1.62,p.z+5);this.yaw=0;this.pitch=-.16;this.camera.rotation.set(this.pitch,0,0);return {...p};},cratePosition:()=>({...this.campus.bodies[0].body.translation()}),menuCamera:()=>({x:+this.camera.position.x.toFixed(3),y:+this.camera.position.y.toFixed(3),z:+this.camera.position.z.toFixed(3),roll:+this.camera.rotation.z.toFixed(4),fov:+this.camera.fov.toFixed(1)}),clearDrones:()=>this.drones.filter(d=>!d.ally&&d.stage===this.stage).forEach(d=>{d.health=0;d.mesh.visible=false;}),render:()=>this.renderer.render(this.scene,this.camera),
handling:()=>({gait:this.motion.gait,speed:this.speed.length(),stepWeight:this.motion.stepWeight,grounded:this.grounded,vy:this.vy,lean:this.lean,ads:this.equipment.adsBlend,aimActive:this.aimActive,scopeZoom:this.scopeZoom,obstruction:this.equipment.obstruction,muzzle:this.equipment.muzzleWorld.toArray()}),equipment:this.equipment,
probe:(z0:number,z1:number,x0=-400,x1=400)=>{const box=new THREE.Box3();const out:{name:string;min:number[];max:number[]}[]=[];this.scene.traverse((o:unknown)=>{const m=o as THREE.Object3D&{isMesh?:boolean};if(!m.isMesh)return;box.setFromObject(m);if(box.isEmpty()||box.max.y<1)return;if(box.min.z>z1||box.max.z<z0||box.min.x<x0||box.max.x>x1)return;out.push({name:m.name||m.type,min:box.min.toArray().map(v=>+v.toFixed(1)),max:box.max.toArray().map(v=>+v.toFixed(1))});});return out.slice(0,50);}};}
}

try{const game=new Game();game.init().catch(error=>{console.error(error);$('loading-text').textContent='初始化失败，请刷新重试。详情见浏览器控制台。';});}catch(error){console.error(error);$('loading-text').textContent='无法启动 3D 渲染。请使用支持 WebGL2 的 Chrome / Edge，并开启硬件加速。';}
