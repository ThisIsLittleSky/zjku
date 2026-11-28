import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import {Campus} from '../world.ts';
import {PlayerAvatar} from '../player-avatar.ts';
import {CHARACTERS,CHARACTER_IDS,type CharacterId} from '../collection.ts';
import {buildWeapon} from '../weapons.ts';
import type {WeaponModel} from '../weapons.ts';
import {magnifiedFov} from '../locomotion.ts';
import {hasAsset,loadAsset} from '../asset-library.ts';
import {Sound} from '../sound.ts';
import {CENTER,COLORS,HOUSES,TEAM_COLORS,houseParts,normRot,type Weapon,type House,type Rot,type View} from './rules.ts';

type Hist={t:number;x:number;y:number;z:number;yaw:number};
type Peer={avatar:PlayerAvatar;character:CharacterId;weapon:Weapon;shots:number;hist:Hist[]};
export type Predict={x:number;y:number;z:number;vy:number;grounded:boolean};
export class Field {
  renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  scene=new T.Scene();camera=new T.PerspectiveCamera(72,1,.035,850);
  sound=new Sound();campus!:Campus;view?:View;
  yaw=0;pitch=-.15;aiming=false;blueprint:House|null=null;blueprintRot:Rot=0;spectateId=0;ghostOk=true;
  predict?:Predict;hardSnap=false;
  private cube=new T.BoxGeometry(1,1,1);
  private glass=new T.MeshPhongMaterial({color:0x99e8df,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide});
  private cabin=new T.Group();private ring:T.Mesh;private ghost:T.Group;
  private actors=new Map<number,Peer>();
  private crates=new Map<number,T.Group>();private houses=new Map<number,T.Group>();
  private materials=new Map<string,T.MeshLambertMaterial>();
  private weapons=new Map<Weapon,WeaponModel>();private held?:WeaponModel;private kick=0;private adsBlend=0;private scopeZoom=4;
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
    if(weapon==='knife')return;
    this.sound.shot(weapon as Parameters<Sound['shot']>[0]);this.kick=weapon==='katana'?.12:.08;
  }
  localJump(){
    if(this.predict?.grounded){this.predict.vy=6.8;this.predict.grounded=false;}
  }
  turnBlueprint(dir:1|-1){
    this.blueprintRot=normRot(this.blueprintRot+dir*90);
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
  private sample(hist:Hist[],at:number){
    if(!hist.length)return null;
    if(at<=hist[0].t)return hist[0];
    const last=hist[hist.length-1];
    if(at>=last.t)return last;
    for(let i=1;i<hist.length;i++){
      const a=hist[i-1],b=hist[i];
      if(at<=b.t){
        const t=(at-a.t)/Math.max(1,b.t-a.t);
        return {t:at,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,yaw:a.yaw+(b.yaw-a.yaw)*t};
      }
    }
    return last;
  }
  sync(v:View){
    const old=this.view;this.view=v;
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
        this.scene.add(avatar.root);a={avatar,character:p.character,weapon:p.weapon,shots:p.shots,hist:[]};this.actors.set(p.id,a);
      }else if(a.weapon!==p.weapon){
        a.avatar.setWeapon(this.peerWeapon(p.weapon));a.weapon=p.weapon;
      }
      a.hist.push({t:v.now,x:p.x,y:p.y,z:p.z,yaw:p.yaw});
      while(a.hist.length>30||(a.hist[0]&&v.now-a.hist[0].t>400))a.hist.shift();
      if(old?.phase!==v.phase||!old.players.some(q=>q.id===p.id))a.avatar.root.position.set(p.x,p.y,p.z);
      if(p.shots>a.shots&&p.weapon!=='knife')this.sound.farShot(Math.hypot(p.x-me.x,p.z-me.z),p.weapon==='awp');
      a.shots=p.shots;
    }
    if(v.zone){
      const c=v.zone.current;this.ring.scale.set(c.r,1,c.r);this.ring.position.set(c.x,55,c.z);
    }
    for(const [id,c] of this.crates)if(!active||!v.caches.some(q=>q.id===id)){c.removeFromParent();this.crates.delete(id);}
    if(active)for(const c of v.caches)if(!this.crates.has(c.id)){
      const g=new T.Group();g.position.set(c.x,c.y,c.z);
      this.box(g,0,.34,0,1.3,.65,.8,'#394c3f');this.box(g,0,.7,0,1.34,.12,.85,COLORS[c.grade]);
      this.box(g,0,1.45,0,.16,1.4,.16,COLORS[c.grade]);this.crates.set(c.id,g);this.scene.add(g);
    }
    for(const [id,h] of this.houses)if(!v.buildings.some(b=>b.id===id)){h.removeFromParent();this.houses.delete(id);}
    for(const b of v.buildings)if(!this.houses.has(b.id)){
      const h=new T.Group();
      houseParts(b).forEach((s,i)=>this.box(h,s.x,s.y,s.z,s.w,s.h,s.d,i?'#997a57':'#526f65'));
      this.scene.add(h);this.houses.set(b.id,h);
    }
    if(old?.phase!==v.phase){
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
      if(!this.weapons.has(me.weapon)){
        const model=me.weapon==='thompson'&&!hasAsset('thompson')?'ak':me.weapon;
        const item=buildWeapon(model);item.root.scale.setScalar(.8);this.camera.add(item.root);this.weapons.set(me.weapon,item);
      }
      this.held=this.weapons.get(me.weapon);
      const previous=old?.players.find(p=>p.id===me.id);
      if(previous&&me.hp<previous.hp-1)this.sound.hurt(previous.hp-me.hp,me.hp);
    }else this.held=undefined;
    for(const item of this.weapons.values())item.root.visible=item===this.held;
  }
  stepPredict(dt:number,input:{forward:number;side:number;sprint:boolean}){
    const p=this.predict;if(!p||!this.view||this.view.phase!=='battle')return;
    const mag=Math.max(1,Math.hypot(input.forward,input.side));
    const speed=(input.sprint?8:5.4)*dt/mag;
    p.x+=(input.side*Math.cos(this.yaw)-input.forward*Math.sin(this.yaw))*speed;
    p.z+=(-input.forward*Math.cos(this.yaw)-input.side*Math.sin(this.yaw))*speed;
    p.vy=Math.max(-40,p.vy-20*dt);
    p.y+=p.vy*dt;
    const me=this.view.players.find(q=>q.id===this.view!.self);
    const floor=(me?.y??p.y);
    if(p.y<=floor){p.y=floor;p.vy=0;p.grounded=true;}
  }
  private frame(time:number){
    const v=this.view;if(!v||v.phase==='lobby'||v.phase==='finished')return;
    const dt=Math.min(.08,(time-(this.last||time))/1000);this.last=time;
    const me=v.players.find(p=>p.id===v.self)!;
    const follow=this.follow(v);
    const blend=1-Math.exp(-18*dt);
    const usePredict=me.hp>0&&v.phase==='battle'&&this.predict&&follow.id===me.id;
    const eye=usePredict
      ?new T.Vector3(this.predict!.x,this.predict!.y+1.52,this.predict!.z)
      :new T.Vector3(follow.x,follow.y+1.52,follow.z);
    if(this.hardSnap){this.camera.position.copy(eye);this.hardSnap=false;}
    else this.camera.position.lerp(eye,blend);
    this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');
    const renderAt=v.now-100;
    for(const p of v.players){
      const a=this.actors.get(p.id);if(!a)continue;
      const g=a.avatar.root;g.visible=p.id!==follow.id;
      const sample=this.sample(a.hist,renderAt)??{x:p.x,y:p.y,z:p.z,yaw:p.yaw,t:v.now};
      const target=new T.Vector3(sample.x,sample.y,sample.z),speed=Math.min(8,g.position.distanceTo(target)*12);
      g.position.lerp(target,blend);g.rotation.y=sample.yaw;
      if(g.visible)a.avatar.update(dt,{
        speed,crouch:false,aim:true,airborne:false,attack:0,reload:0,
        armed:v.phase==='battle'&&p.weapon!=='knife',time:time/1000,
      });
    }
    this.kick=Math.max(0,this.kick-dt*.6);
    const aim=this.aiming&&!!this.held&&!this.blueprint&&me.weapon!=='knife'&&v.phase==='battle'&&me.hp>0;
    this.adsBlend=T.MathUtils.damp(this.adsBlend,aim?1:0,14,dt);
    const scoped=aim&&me.weapon==='awp'&&this.adsBlend>.96;
    const targetFov=aim?(me.weapon==='awp'?magnifiedFov(72,this.scopeZoom):54):72;
    this.camera.fov=T.MathUtils.damp(this.camera.fov,targetFov,aim&&me.weapon==='awp'?14:10,dt);this.camera.updateProjectionMatrix();
    this.scope.classList.toggle('visible',scoped);const scopeLabel=`${this.scopeZoom}× · T 切换倍率`;if(this.scopeLabel.textContent!==scopeLabel)this.scopeLabel.textContent=scopeLabel;
    if(this.reticle)this.reticle.style.opacity=this.adsBlend>.8?'0':'1';
    if(this.held){
      const hip=new T.Vector3(.22,-.22,-.40+this.kick),ads=new T.Vector3(.012,-.185,-.62),adsRotation=new T.Quaternion();
      if(this.held.sights){
        adsRotation.setFromUnitVectors(this.held.sights.front.clone().sub(this.held.sights.rear).normalize(),new T.Vector3(0,0,-1));
        ads.copy(this.held.sights.rear).multiplyScalar(.8).applyQuaternion(adsRotation).negate().add(new T.Vector3(0,0,me.weapon==='deagle'?-.48:-.43));
      }
      const target=hip.lerp(ads,this.adsBlend);
      this.held.root.visible=!this.blueprint&&!(me.weapon==='awp'&&this.adsBlend>.85);
      this.held.root.position.lerp(target,1-Math.exp(-18*dt));
      const euler=new T.Euler().setFromQuaternion(adsRotation);this.held.root.rotation.set(euler.x*this.adsBlend+this.kick,euler.y*this.adsBlend,euler.z*this.adsBlend);
    }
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
