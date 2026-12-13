import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import {clampPitch} from '../emplacement.ts';
import {followEmplacement,minigunMuzzle,updateEmplacedMinigun} from '../emplaced-minigun.ts';
import {Campus} from '../world.ts';
import {PlayerAvatar} from '../player-avatar.ts';
import {CHARACTERS,CHARACTER_IDS,type CharacterId} from '../collection.ts';
import {Equipment} from '../equipment.ts';
import {ImpactFeedback,surfaceOf} from '../feedback.ts';
import type {SurfaceKind} from '../feedback.ts';
import {buildHoldModel} from '../hold-models.ts';
import {magnifiedFov} from '../locomotion.ts';
import {hasAsset,loadAsset} from '../asset-library.ts';
import {Sound} from '../sound.ts';
import {advanceRenderCursor,estimateServerTime,sampleRemote,type RemoteSample} from './interpolation.ts';
import {CENTER,COLORS,HOUSES,TEAM_COLORS,houseParts,normRot,type Weapon,type House,type Rot,type View,type ConsumableId,type ShotEvent} from './rules.ts';

type Hist=RemoteSample;
type Peer={avatar:PlayerAvatar;character:CharacterId;weapon:Weapon;hist:Hist[];attack:number;reloadStart:number;reloadEnd:number;reloadSlot:number;reloadStage:number;stepTimer:number};
const reloadBeat=(progress:number)=>progress>.84?3:progress>.48?2:progress>.12?1:0;
type Trace={line:T.Line;life:number;total:number};
export type Predict={x:number;y:number;z:number;vy:number;grounded:boolean};
export class Field {
  renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  scene=new T.Scene();camera=new T.PerspectiveCamera(72,1,.035,850);
  sound=new Sound();campus!:Campus;view?:View;
  yaw=0;pitch=-.15;aiming=false;blueprint:House|null=null;blueprintRot:Rot=0;spectateId=0;ghostOk=true;
  blocked=false;sprinting=false;
  predict?:Predict;hardSnap=false;
  private cube=new T.BoxGeometry(1,1,1);
  private glass=new T.MeshPhongMaterial({color:0x99e8df,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide});
  private cabin=new T.Group();private ring:T.Mesh;private ghost:T.Group;
  private actors=new Map<number,Peer>();
  private crates=new Map<number,T.Group>();private houses=new Map<number,T.Group>();
  private materials=new Map<string,T.MeshLambertMaterial>();
  private equipment:Equipment;private impacts:ImpactFeedback;private kick=0;private adsBlend=0;private scopeZoom=4;
  private heldKey='';private itemModel=new T.Group();private itemKind:ConsumableId|null=null;
  private ray=new T.Raycaster();private stepDistance=0;private stepLast?:{x:number;z:number};private reloadStage=0;private localReloadStart=0;private localReloadEnd=0;private moveSpeed=0;private snapshotNow=0;private snapshotWall=0;private remoteRenderAt:number|null=null;
  private traces:Trace[]=[];
  private scope:HTMLDivElement;private scopeLabel:HTMLSpanElement;private reticle:HTMLElement|null;
  private last=0;private detailAt=0;
  constructor(parent:HTMLElement){
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.4));parent.append(this.renderer.domElement);
    this.scope=document.createElement('div');this.scope.className='royale-scope';this.scope.setAttribute('aria-hidden','true');
    this.scope.innerHTML='<svg viewBox="0 0 1000 1000" aria-hidden="true"><path d="M0 500H470 M530 500H1000 M500 0V470 M500 530V1000"/><path class="fine" d="M455 500H545 M500 455V545 M475 580H525 M480 660H520 M485 740H515 M580 488V512 M660 488V512 M740 488V512 M420 488V512 M340 488V512 M260 488V512"/><circle cx="500" cy="500" r="2"/></svg><span></span>';
    parent.append(this.scope);this.scopeLabel=this.scope.querySelector('span')!;this.reticle=document.getElementById('reticle');
    this.scene.background=new T.Color('#b9d5d0');this.scene.fog=new T.FogExp2('#b9d5d0',.0019);
    this.scene.add(new T.HemisphereLight('#fff4d9','#9ca99b',2));
    const sun=new T.DirectionalLight('#fff0cd',2.1);sun.position.set(-90,170,80);this.scene.add(sun,this.camera);
    this.camera.rotation.order='YXZ';
    this.cabin.position.set(CENTER.x,200,CENTER.z);this.scene.add(this.cabin);
    const panel=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
      const mesh=new T.Mesh(this.cube,this.glass);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);this.cabin.add(mesh);
    };
    panel(0,-.1,0,17.5,.2,17.5);panel(0,4.5,0,17.5,.14,17.5);
    for(const sign of [-1,1]){panel(sign*8.6,2.2,0,.14,4.5,17.5);panel(0,2.2,sign*8.6,17.5,4.5,.14);}
    const edge=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(17.3,4.5,17.3)),new T.LineBasicMaterial({color:'#d9fff2'}));
    edge.position.y=2.2;this.cabin.add(edge);
    const grid=new T.GridHelper(17,10,'#85e6d3','#75afa6');grid.position.y=.01;this.cabin.add(grid);
    this.ring=new T.Mesh(new T.CylinderGeometry(1,1,120,100,1,true),
      new T.MeshBasicMaterial({color:'#b779c7',side:T.DoubleSide,transparent:true,opacity:.18,depthWrite:false}));
    this.ghost=new T.Group();
    this.scene.add(this.ring,this.ghost);window.addEventListener('resize',()=>this.resize());this.resize();
    this.equipment=new Equipment(this.camera);this.equipment.root.visible=false;this.impacts=new ImpactFeedback(this.scene);
    this.camera.add(this.itemModel);this.itemModel.visible=false;
  }
  follow(v:View){
    const me=v.players.find(p=>p.id===v.self)!;
    if(me.hp>0){this.spectateId=0;return me;}
    const mates=v.players.filter(p=>p.team===me.team&&p.hp>0);
    if(!mates.length)return me;
    if(!mates.some(p=>p.id===this.spectateId))this.spectateId=mates[0].id;
    return mates.find(p=>p.id===this.spectateId)??mates[0];
  }
  cycleSpectate(dir=1){
    const v=this.view;if(!v)return;
    const me=v.players.find(p=>p.id===v.self)!;
    const mates=v.players.filter(p=>p.team===me.team&&p.hp>0);
    if(mates.length<2)return;
    const i=Math.max(0,mates.findIndex(p=>p.id===this.spectateId));
    this.spectateId=mates[(i+dir+mates.length)%mates.length].id;
    this.hardSnap=true;
  }
  localShot(weapon:Weapon){
    this.equipment.fire();
    this.sound.shot(weapon);this.kick=weapon==='awp'?.035:weapon==='katana'?.012:.018;
  }
  /** Camera sensitivity factor, reduced with the AWP optic. */
  lookScale(){
    if(this.adsBlend<.05)return 1;
    const v=this.view,me=v?.players.find(p=>p.id===v.self),slot=v?.bag[v.hand];
    const weapon=slot?.kind==='weapon'?slot.id:me?.weapon;
    return weapon==='awp'?1/this.scopeZoom:.65;
  }
  shotPitch(){return this.pitch+this.kick;}
  presentShot(shot:ShotEvent){
    const me=this.view?.players.find(p=>p.id===this.view!.self);if(!me)return;
    const ear=this.camera.position;
    const distance=Math.hypot(shot.origin.x-ear.x,shot.origin.y-ear.y,shot.origin.z-ear.z),angle=Math.atan2(shot.origin.x-ear.x,ear.z-shot.origin.z)+this.yaw;
    let muzzle:{x:number;y:number;z:number}=shot.origin;
    if(shot.weapon==='minigun'){
      muzzle=minigunMuzzle(this.scene)??shot.origin;
      if(shot.shooter===me.id){this.sound.noise(.16,.24,1500,'highpass');this.sound.tone(95,.08,.16,45);}
      else this.sound.distantShot('thompson',distance,Math.sin(angle));
    }else if(shot.shooter!==me.id){
      const peer=this.actors.get(shot.shooter);this.sound.distantShot(shot.weapon,distance,Math.sin(angle));
      if(peer){peer.attack=1;peer.avatar.shot();peer.avatar.root.updateWorldMatrix(true,true);muzzle=peer.avatar.muzzle.getWorldPosition(new T.Vector3());}
    }else muzzle=this.equipment.muzzleWorld;
    if(shot.impact){this.renderTrace(muzzle,shot.impact);if(shot.kind==='wall')this.renderImpact(shot.impact,shot.origin,shot.normal);}
  }
  resetCombat(){
    this.equipment.root.visible=false;this.itemModel.visible=false;this.itemKind=null;this.heldKey='';
    this.aiming=false;this.blocked=false;this.sprinting=false;this.kick=this.adsBlend=this.moveSpeed=0;
    this.reloadStage=this.localReloadStart=this.localReloadEnd=this.stepDistance=0;this.stepLast=undefined;
    this.scope.classList.remove('visible');if(this.reticle)this.reticle.style.opacity='1';
  }
  private serverNow(){return estimateServerTime(this.snapshotNow,this.snapshotWall,performance.now());}
  private reloadProgress(start:number,end:number,now=this.serverNow()){return end>start?T.MathUtils.clamp((now-start)/(end-start),0,1):0;}
  private makeItemModel(id:ConsumableId){
    const materials=new Set<T.Material>();
    for(const o of this.itemModel.children)o.traverse(child=>{
      if(!(child instanceof T.Mesh))return;
      if(!child.geometry.userData.shared)child.geometry.dispose();
      for(const mat of Array.isArray(child.material)?child.material:[child.material])materials.add(mat);
    });
    this.itemModel.clear();for(const material of materials)material.dispose();
    const model=buildHoldModel(id);if(!model)return;
    const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3()),span=Math.max(size.x,size.y,size.z)||.1;
    model.scale.multiplyScalar(.155/span);model.position.set(.19,-.20,-.44);model.rotation.set(-.12,.5,.06);this.itemModel.add(model);
  }
  private renderImpact(point:T.Vector3Like,from:T.Vector3Like,fallbackNormal?:T.Vector3Like){
    const start=new T.Vector3(from.x,from.y,from.z),target=new T.Vector3(point.x,point.y,point.z),delta=target.clone().sub(start),distance=delta.length();if(distance<.01)return;
    const blockers=[...this.campus.solidIndex.query(start,target,.3),...this.campus.groundSurfaces,...this.houses.values(),...this.crates.values()];
    this.ray.set(start,delta.normalize());this.ray.near=0;this.ray.far=distance+.3;
    const hit=this.ray.intersectObjects(blockers,true).find(h=>h.point.distanceTo(target)<.4);
    const kind=hit?surfaceOf(hit.object,hit.face?.materialIndex):'stone';
    if(hit)this.impacts.emit(hit);
    else this.impacts.emitAt(target,fallbackNormal?new T.Vector3(fallbackNormal.x,fallbackNormal.y,fallbackNormal.z):delta.normalize().negate(),'stone');
    this.sound.impact(kind,1/(1+this.camera.position.distanceTo(target)/12));
  }
  private renderTrace(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number}){
    const points=[new T.Vector3(from.x,from.y,from.z),new T.Vector3(to.x,to.y,to.z)];
    const geometry=new T.BufferGeometry().setFromPoints(points),material=new T.LineBasicMaterial({color:'#f1d09b',transparent:true,opacity:.58,depthWrite:false});
    const line=new T.Line(geometry,material);line.frustumCulled=false;this.scene.add(line);this.traces.push({line,life:.085,total:.085});
  }
  localJump(){
    if(this.predict?.grounded){this.predict.vy=6.8;this.predict.grounded=false;}
  }
  turnBlueprint(dir:1|-1){
    this.blueprintRot=normRot(this.blueprintRot+dir*90);
  }
  portrait(canvas:HTMLCanvasElement,id:CharacterId){
    const preview=new T.Scene(),avatar=new PlayerAvatar(id);
    const camera=new T.PerspectiveCamera(34,canvas.width/canvas.height,.1,20);
    camera.position.set(.7,1.1,-3.45);camera.lookAt(0,.9,0);
    preview.background=new T.Color('#142b40');
    const key=new T.DirectionalLight(0xfff2d8,2.2);key.position.set(3,4,-4);
    preview.add(key,new T.HemisphereLight(0xeefaff,0xbac8db,1.9),avatar.root);
    avatar.update(.1,{speed:0,crouch:false,aim:false,airborne:false,attack:0,reload:0,armed:false,time:0});
    try{
      const renderer=this.renderer;
      renderer.setSize(canvas.width,canvas.height,false);
      renderer.render(preview,camera);
      canvas.getContext('2d')!.drawImage(renderer.domElement,0,0,canvas.width,canvas.height);
    }finally{avatar.dispose();this.resize();}
  }
  private resize(){this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}
  async init(){
    await R.init();const physics=new R.World({x:0,y:-20,z:0});
    this.campus=new Campus(this.scene,physics);
    const skins=CHARACTER_IDS.filter(id=>id!=='soldier');
    await Promise.all([this.campus.build(),...['ak','deagle','awp','thompson','katana','soldier','soldier-tactical',...skins].map(loadAsset)]);
    this.campus.useDiffuseSurfaces(true);
    physics.free();this.renderer.setAnimationLoop(time=>this.frame(time));
  }
  private peerWeapon(weapon:Weapon){
    if(weapon==='thompson'&&!hasAsset('thompson'))return 'ak';
    if(weapon==='katana'&&!hasAsset('katana'))return 'knife';
    return weapon;
  }
  private mat(color:string){
    if(!this.materials.has(color))this.materials.set(color,new T.MeshLambertMaterial({color}));
    return this.materials.get(color)!;
  }
  private box(group:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,color:string){
    const m=new T.Mesh(this.cube,this.mat(color));m.position.set(x,y,z);m.scale.set(w,h,d);group.add(m);return m;
  }
  private groundSurface():SurfaceKind{
    const p=this.predict;if(!p||!this.campus)return 'grass';
    this.ray.set(new T.Vector3(p.x,p.y+.35,p.z),new T.Vector3(0,-1,0));this.ray.far=1.2;
    const hit=this.ray.intersectObjects(this.campus.groundSurfaces,false)[0];
    return hit?surfaceOf(hit.object,hit.face?.materialIndex):'grass';
  }
  private muzzleObstruction(){
    const start=this.camera.getWorldPosition(new T.Vector3()),direction=new T.Vector3(0,0,-1).applyQuaternion(this.camera.getWorldQuaternion(new T.Quaternion())),end=start.clone().addScaledVector(direction,.82);
    const blockers=[...this.campus.solidIndex.query(start,end,.1),...this.houses.values()];
    this.ray.set(start,direction);this.ray.near=.08;this.ray.far=.82;
    const hit=this.ray.intersectObjects(blockers,true).find(h=>h.object.visible);
    this.equipment.obstruction=hit?T.MathUtils.clamp((.82-hit.distance)/.65,0,1):0;
  }
  sync(v:View){
    const old=this.view;this.view=v;this.snapshotNow=v.now;this.snapshotWall=performance.now();
    if(old?.phase!==v.phase)this.remoteRenderAt=null;
    const me=v.players.find(p=>p.id===v.self)!;
    const active=v.phase==='prepare'||v.phase==='battle';
    this.cabin.visible=v.phase==='prepare';this.ring.visible=v.phase==='battle';
    for(const [id,a] of this.actors)if(!active||!v.players.some(p=>p.id===id&&p.hp>0)){
      a.avatar.dispose();this.actors.delete(id);
    }
    if(active)for(const p of v.players){
      if(p.id===me.id||p.hp<=0)continue;
      let a=this.actors.get(p.id);
      if(!a||a.character!==p.character){
        a?.avatar.dispose();
        const avatar=new PlayerAvatar(p.character);
        avatar.root.position.set(p.x,p.y,p.z);
        avatar.setWeapon(this.peerWeapon(p.weapon));
        const badge=this.box(avatar.root,0,CHARACTERS[p.character].height+.18,0,.26,.09,.26,TEAM_COLORS[p.team]);
        badge.visible=p.team===me.team;
        this.scene.add(avatar.root);a={avatar,character:p.character,weapon:p.weapon,hist:[],attack:0,reloadStart:0,reloadEnd:0,reloadSlot:-1,reloadStage:0,stepTimer:0};this.actors.set(p.id,a);
      }else if(a.weapon!==p.weapon){
        a.avatar.setWeapon(this.peerWeapon(p.weapon));a.weapon=p.weapon;
      }
      if(old?.phase!==v.phase)a.hist.length=0;
      const latest=a.hist[a.hist.length-1];
      if(!latest||v.now>latest.t)a.hist.push({t:v.now,x:p.x,y:p.y,z:p.z,yaw:p.yaw});
      while(a.hist.length>30||(a.hist[0]&&v.now-a.hist[0].t>400))a.hist.shift();
      if(old?.phase!==v.phase||!old.players.some(q=>q.id===p.id))a.avatar.root.position.set(p.x,p.y,p.z);
      const reload=p.reload;
      if(reload&&(reload.start!==a.reloadStart||reload.end!==a.reloadEnd||reload.slot!==a.reloadSlot)){
        a.reloadStart=reload.start;a.reloadEnd=reload.end;a.reloadSlot=reload.slot;
        const progress=this.reloadProgress(reload.start,reload.end);
        a.reloadStage=reloadBeat(progress);
      }
      else if(!reload){a.reloadStart=a.reloadEnd=0;a.reloadSlot=-1;}
    }
    if(v.zone){
      const c=v.zone.current;this.ring.scale.set(c.r,1,c.r);this.ring.position.set(c.x,55,c.z);
    }
    for(const [id,c] of this.crates)if(!active||!v.caches.some(q=>q.id===id)){c.removeFromParent();this.crates.delete(id);}
    if(active)for(const c of v.caches)if(!this.crates.has(c.id)){
      const g=new T.Group();g.position.set(c.x,c.y,c.z);
      if(c.drop){
        this.box(g,0,-.5,0,.52,.31,.44,'#425463');this.box(g,0,-.31,0,.54,.06,.46,'#93e2ff');
        this.crates.set(c.id,g);this.scene.add(g);continue;
      }
      this.box(g,0,.34,0,1.3,.65,.8,'#394c3f');this.box(g,0,.7,0,1.34,.12,.85,COLORS[c.grade]);
      this.box(g,0,1.45,0,.16,1.4,.16,COLORS[c.grade]);this.crates.set(c.id,g);this.scene.add(g);
    }
    for(const [id,h] of this.houses)if(!v.buildings.some(b=>b.id===id)){h.removeFromParent();this.houses.delete(id);}
    for(const b of v.buildings)if(!this.houses.has(b.id)){
      const h=new T.Group();
      houseParts(b).forEach((s,i)=>this.box(h,s.x,s.y,s.z,s.w,s.h,s.d,i?'#997a57':'#526f65'));
      this.scene.add(h);this.houses.set(b.id,h);
    }
    if(old?.phase!==v.phase||(old.station.owner===v.self)!==(v.station.owner===v.self)){
      this.moveSpeed=0;this.sprinting=false;this.kick=this.adsBlend=0;
      this.camera.position.set(me.x,me.y+1.52,me.z);
      this.predict={x:me.x,y:me.y,z:me.z,vy:0,grounded:true};
      this.hardSnap=true;
    }else if(me.hp>0&&this.predict&&v.phase==='battle'){
      const err=Math.hypot(this.predict.x-me.x,this.predict.y-me.y,this.predict.z-me.z);
      if(err>1.2||this.hardSnap){
        this.predict={x:me.x,y:me.y,z:me.z,vy:0,grounded:true};this.hardSnap=false;
      }else{
        this.predict.x+=(me.x-this.predict.x)*.28;
        this.predict.y+=(me.y-this.predict.y)*.28;
        this.predict.z+=(me.z-this.predict.z)*.28;
      }
    }else if(me.hp>0){
      this.predict={x:me.x,y:me.y,z:me.z,vy:0,grounded:true};
    }
    if(v.phase==='battle'&&me.hp>0){
      const slot=v.bag[v.hand],weapon=slot?.kind==='weapon'?slot.id:me.weapon,key=slot?.kind==='item'?`item:${v.hand}:${slot.id}`:`weapon:${v.hand}:${weapon}`;
      if(key!==this.heldKey){
        this.heldKey=key;this.aiming=false;this.reloadStage=0;this.localReloadStart=this.localReloadEnd=0;
        this.sound.tone(240,.055,.07);
        if(slot?.kind==='item'){
          this.itemKind=slot.id;this.makeItemModel(slot.id);this.itemModel.visible=true;this.equipment.root.visible=false;
        }else{
          this.itemModel.visible=false;this.itemKind=null;
          const model=weapon==='thompson'&&!hasAsset('thompson')?'ak':weapon;
          this.equipment.build(model);this.equipment.root.visible=true;
        }
      }
      const previous=old?.players.find(p=>p.id===me.id);
      if(previous&&me.hp<previous.hp-1)this.sound.hurt(previous.hp-me.hp,me.hp);
      if(previous?.airborne&&!me.airborne&&old?.phase==='battle'){
        this.sound.foot(this.groundSurface(),1.2);
        this.stepLast=undefined;this.stepDistance=0;
      }

      if(me.reload&&me.reload.slot===v.hand&&(me.reload.start!==this.localReloadStart||me.reload.end!==this.localReloadEnd)){
        this.localReloadStart=me.reload.start;this.localReloadEnd=me.reload.end;
        const progress=this.reloadProgress(me.reload.start,me.reload.end);
        this.reloadStage=reloadBeat(progress);
      }else if(!me.reload){this.reloadStage=0;this.localReloadStart=this.localReloadEnd=0;}
      this.blocked=!!me.blocked;
    }else{this.equipment.root.visible=false;this.itemModel.visible=false;this.aiming=false;this.scope.classList.remove('visible');}
  }
  stepPredict(dt:number,input:{forward:number;side:number;sprint:boolean}){
    const p=this.predict;if(!p||!this.view||this.view.phase!=='battle')return;
    const mag=Math.max(1,Math.hypot(input.forward,input.side));
    const me=this.view.players.find(q=>q.id===this.view!.self);
    const sprint=input.sprint&&input.forward>0&&!!me&&(me.sprinting||me.stamina>=me.maxStamina*.22);
    const speed=(sprint?8:5.4)*dt/mag;
    p.x+=(input.side*Math.cos(this.yaw)-input.forward*Math.sin(this.yaw))*speed;
    p.z+=(-input.forward*Math.cos(this.yaw)-input.side*Math.sin(this.yaw))*speed;
    this.moveSpeed=Math.hypot(input.forward,input.side)>0?(sprint?8:5.4):0;
    this.sprinting=sprint;
    if(p.grounded){
      if(this.stepLast)this.stepDistance+=Math.hypot(p.x-this.stepLast.x,p.z-this.stepLast.z);
      this.stepLast={x:p.x,z:p.z};
      const stride=sprint?1.05:.72;
      if(this.stepDistance>=stride){this.sound.foot(this.groundSurface(),sprint?1.15:.78);this.stepDistance%=stride;}
    }else this.stepLast=undefined;
    p.vy=Math.max(-40,p.vy-20*dt);
    p.y+=p.vy*dt;
    const floor=(me?.y??p.y);
    if(p.y<=floor){p.y=floor;p.vy=0;p.grounded=true;}
  }
  private frame(time:number){
    const v=this.view;if(!v||v.phase==='lobby'||v.phase==='finished')return;
    const dt=Math.min(.08,(time-(this.last||time))/1000);this.last=time;
    const me=v.players.find(p=>p.id===v.self)!;
    const follow=this.follow(v);
    const station=v.station,mounted=station.owner===me.id,onSeat=station.owner===follow.id;
    if(mounted)this.pitch=clampPitch(this.pitch);
    const yaw=mounted?this.yaw:station.yaw,pitch=mounted?this.pitch:station.pitch;
    updateEmplacedMinigun(this.scene,dt,yaw,pitch,true,station.firing,station.heat);
    const blend=1-Math.exp(-18*dt);
    const usePredict=me.hp>0&&v.phase==='battle'&&this.predict&&follow.id===me.id;
    const eye=usePredict
      ?new T.Vector3(this.predict!.x,this.predict!.y+1.52,this.predict!.z)
      :new T.Vector3(follow.x,follow.y+1.52,follow.z);
    if(this.hardSnap){this.camera.position.copy(eye);this.hardSnap=false;}
    else this.camera.position.lerp(eye,blend);
    this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');
    // Keep a short snapshot buffer (two 50 ms server ticks) so ordinary packet
    // jitter still lands between samples instead of repeatedly snapping to latest.
    this.remoteRenderAt=advanceRenderCursor(this.remoteRenderAt,this.serverNow()-100,v.now);
    const renderAt=this.remoteRenderAt;
    for(const p of v.players){
      const a=this.actors.get(p.id);if(!a)continue;
      const g=a.avatar.root;g.visible=p.id!==follow.id;
      const sample=sampleRemote(a.hist,renderAt)??{x:p.x,y:p.y,z:p.z,yaw:p.yaw,t:v.now};
      const distance=g.position.distanceTo(new T.Vector3(sample.x,sample.y,sample.z));
      const speed=Math.min(8,distance/Math.max(dt,.001));
      g.position.set(sample.x,sample.y,sample.z);g.rotation.y=sample.yaw;

      const now=this.serverNow(),reload=p.reload?this.reloadProgress(p.reload.start,p.reload.end,now):0;
      a.attack=Math.max(0,a.attack-dt*5);
      a.stepTimer+=dt;
      if(g.visible&&speed>.7&&a.stepTimer>(p.sprinting? .38:.52)){this.sound.enemyStep(Math.hypot(p.x-me.x,p.z-me.z),p.sprinting?1.2:.8);a.stepTimer=0;}
      if(g.visible)a.avatar.update(dt,{
        speed,crouch:false,aim:!!p.aim,airborne:!!p.airborne,attack:a.attack,reload,
        armed:p.id!==station.owner&&v.phase==='battle'&&!p.heldItem,time:time/1000,
      });
      if(g.visible&&p.reload){
        const progress=reload,stage=reloadBeat(progress);
        if(stage>a.reloadStage){const gain=.35/(1+Math.max(0,Math.hypot(p.x-me.x,p.z-me.z)-3)/9);if(gain>.025){const kind=p.reload.weapon==='deagle'?'pistol':'rifle';this.sound.reloadStage(kind,stage===1?'out':stage===2?'in':'bolt',gain);}}
        a.reloadStage=stage;
      }else a.reloadStage=0;
    }

    this.muzzleObstruction();this.blocked=!!me.blocked;
    this.equipment.obstruction=Math.max(this.equipment.obstruction,this.blocked?.85:0);
    const activeSlot=v.bag[v.hand],activeWeapon=activeSlot?.kind==='weapon'?activeSlot.id:me.weapon;
    const aim=!mounted&&this.aiming&&activeSlot?.kind==='weapon'&&!this.blueprint&&!this.sprinting&&!this.blocked&&!me.airborne&&!me.reload&&this.equipment.obstruction<.2&&activeWeapon!=='knife'&&v.phase==='battle'&&me.hp>0;
    this.adsBlend=T.MathUtils.damp(this.adsBlend,aim?1:0,14,dt);
    const scoped=aim&&activeWeapon==='awp'&&this.adsBlend>.96&&this.equipment.obstruction<.2;
    const targetFov=aim?(activeWeapon==='awp'?magnifiedFov(72,this.scopeZoom):54):72;
    this.camera.fov=T.MathUtils.damp(this.camera.fov,targetFov,aim&&activeWeapon==='awp'?14:10,dt);this.camera.updateProjectionMatrix();
    this.scope.classList.toggle('visible',scoped);const scopeLabel=`${this.scopeZoom}× · T 切换倍率`;if(this.scopeLabel.textContent!==scopeLabel)this.scopeLabel.textContent=scopeLabel;
    if(this.reticle)this.reticle.style.opacity=this.adsBlend>.8?'0':'1';
    this.equipment.airborne=!!me.airborne;this.equipment.verticalSpeed=this.predict?.vy??0;this.equipment.quiet=false;
    const reload=me.reload?.slot===v.hand?Math.max(0,(me.reload.end-this.serverNow())/1000):0;
    const duration=me.reload?(me.reload.end-me.reload.start)/1000:undefined;
    this.equipment.update(dt,time/1000,this.moveSpeed>.2,aim,reload,false,this.sprinting,this.moveSpeed,duration);
    this.equipment.root.visible=!mounted&&v.phase==='battle'&&me.hp>0&&activeSlot?.kind!=='item'&&!this.blueprint&&!(activeWeapon==='awp'&&this.adsBlend>.85);
    if(this.itemKind)this.itemModel.visible=!mounted&&v.phase==='battle'&&me.hp>0&&!this.blueprint;
    if(me.reload&&reload>0){
      const progress=this.reloadProgress(me.reload.start,me.reload.end);
      const stage=reloadBeat(progress);
      if(stage>this.reloadStage){this.sound.reloadStage(activeWeapon==='deagle'?'pistol':'rifle',stage===1?'out':stage===2?'in':'bolt');this.reloadStage=stage;}
    }
    if(onSeat)followEmplacement(this.camera,yaw,pitch);
    else this.camera.rotation.set(this.pitch+this.kick,this.yaw,0,'YXZ');
    this.kick=Math.max(0,this.kick-dt*.6);
    this.impacts.update(dt);
    for(let i=this.traces.length-1;i>=0;i--){const trace=this.traces[i];trace.life-=dt;(trace.line.material as T.LineBasicMaterial).opacity=.58*Math.max(0,trace.life/trace.total);if(trace.life<=0){trace.line.removeFromParent();trace.line.geometry.dispose();(trace.line.material as T.Material).dispose();this.traces.splice(i,1);}}
    this.ghost.visible=!!this.blueprint&&me.hp>0&&v.phase==='battle';
    if(this.blueprint){
      while(this.ghost.children.length)this.ghost.remove(this.ghost.children[0]);
      const origin=usePredict?this.predict!:me;
      const gx=origin.x-8*Math.sin(this.yaw),gz=origin.z-8*Math.cos(this.yaw),gy=origin.y;
      const draft={id:0,kind:this.blueprint,owner:0,born:0,rot:this.blueprintRot,x:gx,y:gy,z:gz};
      for(const [i,part] of houseParts(draft).entries()){
        const color=this.ghostOk?(i?'#cfe8a8':'#9fcf7a'):'#e88989';
        this.box(this.ghost,part.x,part.y,part.z,part.w,part.h,part.d,color);
      }
      this.ghost.traverse(o=>{
        if(o instanceof T.Mesh&&o.material instanceof T.MeshLambertMaterial){
          o.material=o.material.clone();o.material.wireframe=true;o.material.transparent=true;o.material.opacity=.55;
        }
      });
    }
    if(time-this.detailAt>170){this.campus.updateDetail(this.camera.position);this.detailAt=time;}
    this.renderer.render(this.scene,this.camera);
  }
  toggleScopeZoom(){this.scopeZoom=this.scopeZoom===4?8:4;return this.scopeZoom;}
  ghostAnchor(){
    const origin=this.predict&&this.view?.phase==='battle'?this.predict:this.view?.players.find(p=>p.id===this.view!.self);
    if(!origin)return null;
    return {x:origin.x-8*Math.sin(this.yaw),z:origin.z-8*Math.cos(this.yaw),yaw:this.yaw,rot:this.blueprintRot};
  }
}
