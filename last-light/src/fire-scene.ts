import * as THREE from 'three';

/** 九处窗火共享几何与材质，火根标记与任务使用同一份热度。 */
export interface FirePoint{x:number;y:number;z:number;scale?:number;face?:'x'|'z';label?:string;}

interface Zone{
  group:THREE.Group;
  flames:THREE.Mesh[];
  center:THREE.Vector3;
  label:string;
  heat:number;
  seed:number;
}

const flameColors=['#ff9c2e','#ff6a10'];
const SMOKE_MAX=9;
const DOUSE_HEAT=.12;
const SPRAY_MAX=7;
const FLAMES_PER_ZONE=2;

function puffTexture():THREE.Texture{
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d')!;
 const g=ctx.createRadialGradient(32,32,2,32,32,30);
 g.addColorStop(0,'rgba(255,255,255,.95)');
 g.addColorStop(.4,'rgba(255,255,255,.45)');
 g.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}

export class FireScene{
 readonly group=new THREE.Group();
 zones:Zone[]=[];
 private smoke:THREE.Sprite[]=[];
 private smokeAge:number[]=[];
 private sprayPuffs:THREE.Sprite[]=[];
 private sprayAge:number[]=[];
 private sprite?:THREE.Texture;
 private flameGeo?:THREE.ConeGeometry;
 private coreGeo?:THREE.ConeGeometry;
 private flameMats:THREE.MeshBasicMaterial[]=[];
 private coreMat=new THREE.MeshBasicMaterial({color:'#ffdf9a',transparent:true,opacity:.6,blending:THREE.AdditiveBlending,depthWrite:false});
 private scorchGeo?:THREE.CircleGeometry;
 private scorchMat?:THREE.MeshBasicMaterial;
 private scorchMarks:THREE.Group[]=[];
 private markerGeo=new THREE.RingGeometry(.38,.45,20);
 private markerMat=new THREE.MeshBasicMaterial({color:'#ffe096',side:THREE.DoubleSide});
 constructor(private scene:THREE.Scene){
  this.group.name='building-fire';
  this.scene.add(this.group);
 }
 get active(){return this.zones.some(z=>z.heat>0);}
 nearest(eye:THREE.Vector3){
  let best:Zone|undefined,dist=Infinity;
  for(const zone of this.zones){
   if(!zone.heat)continue;
   const d=zone.center.distanceToSquared(eye);
   if(d<dist){dist=d;best=zone;}
  }
  return best;
 }
 get burning(){return this.zones.filter(z=>z.heat>0).length;}
 /** 0 = 全部扑灭，1 = 全是火 */
 get fraction():number{
  if(!this.zones.length)return 0;
  return this.zones.reduce((n,z)=>n+Math.max(0,z.heat),0)/this.zones.length;
 }
 snapshot(){return this.zones.map(zone=>zone.heat);}
 restore(heat:number[]){
  for(let i=0;i<this.zones.length;i++){
   const zone=this.zones[i],value=heat[i];
   if(!Number.isFinite(value))continue;
   zone.heat=Math.max(0,Math.min(1,value));
   if(zone.heat<=DOUSE_HEAT)this.douse(zone);else zone.group.visible=true;
  }
 }
 private texture(){
  if(!this.sprite)this.sprite=puffTexture();
  return this.sprite;
 }
 private sharedMats(){
  if(!this.flameMats.length){
   for(const color of flameColors)this.flameMats.push(new THREE.MeshBasicMaterial({
    color,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,
   }));
  }
  return this.flameMats;
 }
 spawn(points:FirePoint[]){
  this.clear();
  for(let i=0;i<points.length;i++)this.buildZone(points[i],i);
 }
 private buildZone(point:FirePoint,index:number){
  const scale=point.scale??1;
  const group=new THREE.Group();
  group.position.set(point.x,point.y,point.z);
  const flameMats=this.sharedMats();
  this.flameGeo??=new THREE.ConeGeometry(.48,2.4,7,1,true);
  this.coreGeo??=new THREE.ConeGeometry(.28,1.05,6,1,true);
  const flames:THREE.Mesh[]=[];
  for(let i=0;i<FLAMES_PER_ZONE;i++){
   const mesh=new THREE.Mesh(this.flameGeo,flameMats[i%flameMats.length]);
   const h=(1.7+((i*7)%10)/10*1.3)*scale;
   mesh.position.set((((i*3)%10)/10-.5)*1.0*scale,h*.42,(((i*7)%10)/10-.5)*1.0*scale);
   mesh.rotation.z=((i%5)-2)*.06;
   mesh.scale.setScalar(scale);
   mesh.userData.baseScale=scale;
   flames.push(mesh);group.add(mesh);
  }
  const core=new THREE.Mesh(this.coreGeo,this.coreMat);
  core.position.y=.42*scale;core.scale.setScalar(scale);
  core.userData.baseScale=scale;flames.push(core);group.add(core);
  // 黑色焦痕留在窗沿，标出火根；火扑灭后仍可辨认燃烧位置。
  this.scorchGeo??=new THREE.CircleGeometry(.62,20);
  this.scorchMat??=new THREE.MeshBasicMaterial({color:'#2a2119',transparent:true,opacity:.72,side:THREE.DoubleSide,depthWrite:false});
  const mark=new THREE.Group();
  mark.position.set(point.x,point.y,point.z);
  if(point.face==='x')mark.rotation.y=Math.PI/2;
  const scorch=new THREE.Mesh(this.scorchGeo,this.scorchMat);
  scorch.position.set(0,.25*scale,.035);scorch.scale.set(1,.72,1);mark.add(scorch);
  this.group.add(mark);this.scorchMarks.push(mark);
  const marker=new THREE.Mesh(this.markerGeo,this.markerMat);
  marker.position.y=.35*scale;
  if(point.face==='x')marker.rotation.y=Math.PI/2;
  group.add(marker);
  this.group.add(group);
  this.zones.push({group,flames,label:point.label??'火点',center:new THREE.Vector3(point.x,point.y+.35*scale,point.z),heat:1,seed:index*2.7});
 }
 /** 浓烟池：建好就一直复用，只在有火的地方冒。 */
 private ensureSmoke(count:number){
  if(this.smoke.length>=count)return;
  const tex=this.texture();
  for(let i=this.smoke.length;i<count;i++){
   const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:'#6a6660',transparent:true,opacity:0,depthWrite:false,depthTest:true}));
   sprite.visible=false;this.group.add(sprite);this.smoke.push(sprite);this.smokeAge.push(0);
  }
 }
 private ensureSpray(count:number){
  if(this.sprayPuffs.length>=count)return;
  const tex=this.texture();
  for(let i=this.sprayPuffs.length;i<count;i++){
   const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:'#f4f8f6',transparent:true,opacity:0,depthWrite:false}));
   sprite.visible=false;this.scene.add(sprite);this.sprayPuffs.push(sprite);this.sprayAge.push(0);
  }
 }
 /** 灭火器的白雾：从枪口往前推，越远越大越淡，落点贴着火根。 */
 puff(origin:THREE.Vector3,direction:THREE.Vector3,dt:number,strength=1){
  this.ensureSpray(SPRAY_MAX);
  let spawned=0;
  for(let i=0;i<this.sprayPuffs.length&&spawned<2;i++){
   const sprite=this.sprayPuffs[i];
   if(sprite.visible)continue;
   const spread=new THREE.Vector3((Math.random()-.5)*.55,(Math.random()-.5)*.45,(Math.random()-.5)*.55);
   const dir=direction.clone().normalize().add(spread).normalize();
   sprite.position.copy(origin).addScaledVector(dir,1.4+Math.random()*1.8);
   sprite.userData.dir=dir;
   sprite.userData.speed=11+Math.random()*7*strength;
   sprite.scale.setScalar(.95+Math.random()*.7);
   (sprite.material as THREE.SpriteMaterial).opacity=.72;
   sprite.visible=true;this.sprayAge[i]=.55+Math.random()*.25;
   spawned++;
  }
 }
 /** 对着火根喷：返回这一帧被浇掉的量（用于进度）。 */
 spray(origin:THREE.Vector3,direction:THREE.Vector3,_dt:number,range=16,cone=.90){
  const dir=direction.clone().normalize();
  for(const zone of this.zones){
   if(zone.heat<=0)continue;
   const to=zone.center.clone().sub(origin);
   const dist=to.length();
   if(dist>range)continue;
   if(to.normalize().dot(dir)<cone)continue;
   zone.heat=Math.max(0,zone.heat-_dt*.75*(1+range/Math.max(1,dist))*.55);
   if(zone.heat<=DOUSE_HEAT)this.douse(zone);
  }
 }
 private douse(zone:Zone){
  zone.heat=0;
  zone.group.visible=false;
 }
 update(dt:number){
  const now=performance.now()/1000;
  for(const zone of this.zones){
   const heat=Math.max(0,zone.heat);
   if(heat<=0){zone.group.visible=false;continue;}
   zone.group.visible=true;
   const t=now+zone.seed;
   for(let i=0;i<zone.flames.length;i++){
    const flame=zone.flames[i];
    const wobble=1+Math.sin(t*9+i*1.7)*.16;
    const base=(flame.userData.baseScale as number)||1;
    flame.scale.setScalar(base*(.38+.62*heat)*wobble);
    flame.rotation.y+=dt*(.6+i*.12);
   }
  }
  // 浓烟：火灭了就整池熄掉，不再每帧空转
  const burning=this.zones.some(z=>z.heat>0);
  if(!burning){
   for(const sprite of this.smoke)if(sprite.visible)sprite.visible=false;
  }else{
   this.ensureSmoke(SMOKE_MAX);
   for(let i=0;i<this.smoke.length;i++){
    const sprite=this.smoke[i];
    if(!sprite.visible){
     const zone=this.zones[i%Math.max(1,this.zones.length)];
     if(!zone||!zone.heat)continue;
     sprite.position.copy(zone.center).add(new THREE.Vector3((Math.random()-.5)*1.2,-.6,(Math.random()-.5)*1.2));
     sprite.userData.speed=3.6+Math.random()*3.0;
     sprite.userData.drift=(Math.random()-.5)*1.1;
     sprite.scale.setScalar(1.6+Math.random());
     sprite.visible=true;this.smokeAge[i]=1.6+Math.random()*.6;
     (sprite.material as THREE.SpriteMaterial).opacity=.5;
     continue;
    }
    this.smokeAge[i]-=dt;
    sprite.position.y+=(sprite.userData.speed as number)*dt;
    sprite.position.x+=(sprite.userData.drift as number)*dt;
    sprite.scale.multiplyScalar(1+dt*.45);
    (sprite.material as THREE.SpriteMaterial).opacity=Math.max(0,Math.min(.5,this.smokeAge[i]*.2));
    if(this.smokeAge[i]<=0)sprite.visible=false;
   }
  }
  // 白雾
  for(let i=0;i<this.sprayPuffs.length;i++){
   const sprite=this.sprayPuffs[i];
   if(!sprite.visible)continue;
   this.sprayAge[i]-=dt;
   const dir=sprite.userData.dir as THREE.Vector3;
   sprite.position.addScaledVector(dir,(sprite.userData.speed as number)*dt);
   sprite.scale.multiplyScalar(1+dt*1.7);
   const m=sprite.material as THREE.SpriteMaterial;
   m.opacity=Math.max(0,Math.min(.72,this.sprayAge[i]*1.1));
   if(this.sprayAge[i]<=0)sprite.visible=false;
  }
 }
 clear(){
  for(const zone of this.zones)this.group.remove(zone.group);
  this.zones=[];
  for(const mark of this.scorchMarks)this.group.remove(mark);
  this.scorchMarks=[];
  for(const sprite of this.smoke)sprite.visible=false;
  for(const sprite of this.sprayPuffs)sprite.visible=false;
 }
 dispose(){
  this.clear();
  for(const sprite of this.smoke){this.group.remove(sprite);sprite.material.dispose();}
  this.smoke=[];this.smokeAge=[];
  for(const sprite of this.sprayPuffs){this.scene.remove(sprite);sprite.material.dispose();}
  this.sprayPuffs=[];this.sprayAge=[];
  this.markerGeo.dispose();this.markerMat.dispose();
  this.flameGeo?.dispose();this.coreGeo?.dispose();this.scorchGeo?.dispose();
  this.flameMats.forEach(mat=>mat.dispose());this.coreMat.dispose();this.scorchMat?.dispose();this.sprite?.dispose();
  this.scene.remove(this.group);
 }
}
