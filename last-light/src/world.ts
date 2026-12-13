import * as THREE from 'three';
import {SolidIndex} from './solid-index.ts';
import RAPIER from '@dimforge/rapier3d-compat';
import {buildMingde,buildMottoWall,buildDining,buildSouthGate,buildWhiteAcademic} from './architecture.ts';
import {buildSunkenPlaza,buildMingdeWestBays,buildPlazaSouth} from './sunken-plaza.ts';
import {buildVegetation} from './vegetation.ts';
import {buildCampusDetails} from './details.ts';
import {buildArmory,buildArmorySign} from './armory.ts';
import {buildAdministrationFloor} from './admin-floor.ts';
import {buildCampaignProps} from './campaign-props.ts';
import {buildDormLobbies} from './dorm.ts';
import {buildZhizhen,buildWencui,buildQinmian} from './academic.ts';
import {buildZhixing} from './zhixing.ts';
import {buildSportsVenue} from './sports.ts';
import {buildAxisLandscape} from './landscape.ts';
import {buildGardenPark,buildTestField,buildRoadsideParking} from './grounds.ts';
import {buildLamps} from './lamps.ts';
import {buildGrassTufts,lawnTexture} from './grass.ts';
import type {Lawn} from './grass.ts';

export interface Landmark {name:string;x:number;z:number;w:number;d:number;h:number;kind:'white'|'brick'|'dorm'|'park'|'field'|'parking';}
export const LANDMARKS:Landmark[]=[
 {name:'知行楼',x:-56,z:104,w:72,d:49,h:20,kind:'white'},
 {name:'行政办公楼',x:55,z:103,w:69,d:51,h:20,kind:'white'},
 // The two 国际学术交流中心 plots were never built: a garden park west, a test field east.
 {name:'西区花园',x:-158,z:105,w:64,d:61,h:0,kind:'park'},
 {name:'东区停车场',x:161,z:148.5,w:82,d:20,h:0,kind:'parking'},
 {name:'东区实验田',x:161,z:105,w:67,d:61,h:0,kind:'field'},
 {name:'文萃楼',x:-59,z:1,w:74,d:64,h:23,kind:'brick'},
 {name:'致真楼 A 座 · 文法学院',x:77,z:15,w:33,d:38,h:24,kind:'brick'},
 {name:'致真楼 B 座 · 外语学院',x:37,z:15,w:33,d:38,h:24,kind:'brick'},
 {name:'致真楼 C 座',x:58,z:-28,w:77,d:25,h:24,kind:'brick'},
 {name:'一号公寓 A',x:193,z:19,w:29,d:48,h:22,kind:'dorm'},
 {name:'一号公寓 B',x:152,z:32,w:48,d:22,h:22,kind:'dorm'},
 {name:'一号公寓 C',x:151,z:-22,w:48,d:23,h:22,kind:'dorm'},
 {name:'二号公寓 A',x:-150,z:29,w:66,d:22,h:22,kind:'dorm'},
 {name:'二号公寓 B',x:-150,z:-28,w:66,d:23,h:22,kind:'dorm'},
 {name:'第二食堂 · 食坊',x:-207,z:0,w:29,d:77,h:10,kind:'brick'},
 {name:'第一食堂 · 食苑',x:183,z:-96,w:65,d:39,h:11,kind:'brick'},
 {name:'三号公寓 A',x:180,z:-158,w:65,d:25,h:22,kind:'dorm'},
 {name:'三号公寓 B',x:180,z:-223,w:65,d:25,h:22,kind:'dorm'},
 {name:'明德楼 A',x:-22,z:-140,w:110,d:20,h:25.4,kind:'white'},
 {name:'明德楼 B',x:-30,z:-188,w:128,d:22,h:27.2,kind:'white'},
 {name:'勤勉楼',x:-168,z:-93,w:83,d:26,h:9,kind:'brick'},
];

type Rect=[number,number,number,number];
/** Axis-aligned rectangle difference: returns the part of r that lies outside h. */
function cut(r:Rect,h:Rect):Rect[]{
 const [x0,x1,z0,z1]=r,[hx0,hx1,hz0,hz1]=h;
 if(hx1<=x0||hx0>=x1||hz1<=z0||hz0>=z1)return [r];
 const out:Rect[]=[];
 if(hz0>z0)out.push([x0,x1,z0,hz0]);
 if(hz1<z1)out.push([x0,x1,hz1,z1]);
 const mz0=Math.max(z0,hz0),mz1=Math.min(z1,hz1);
 if(hx0>x0)out.push([x0,hx0,mz0,mz1]);
 if(hx1<x1)out.push([hx1,x1,mz0,mz1]);
 return out.filter(q=>q[1]-q[0]>.6&&q[3]-q[2]>.6);
}

/** Buildings and their collision proxies stay in world space after construction. */
class FixedScenery extends THREE.Group {
 override updateMatrixWorld(force = false) {
  if (force || this.matrixWorldNeedsUpdate) super.updateMatrixWorld(true);
 }
}

export class Campus {
 readonly mottoEmblem=new THREE.Vector3();
 nearMottoEmblem(p:{x:number;y:number;z:number}){
  const emblem=this.mottoEmblem;
  return Math.abs(p.y-emblem.y)<=2.4&&Math.hypot(p.x-emblem.x,p.z-emblem.z)<=3.6;
 }
 scene:THREE.Scene; physics:RAPIER.World; solids:THREE.Object3D[]=[]; groundSurfaces:THREE.Object3D[]=[]; bodies:{mesh:THREE.Object3D;body:RAPIER.RigidBody}[]=[];
 snowMaterials:THREE.MeshStandardMaterial[]=[]; windows!:THREE.InstancedMesh; lamps:THREE.Mesh[]=[]; lawns:Lawn[]=[];
 private boxGeo=new THREE.BoxGeometry(1,1,1); private proxyMaterial=new THREE.MeshBasicMaterial({color:'#000000',visible:false,transparent:true,opacity:0}); private materials=new Map<string,THREE.MeshStandardMaterial>();
 readonly solidIndex=new SolidIndex();
 private diffuseMeshes:{mesh:THREE.Mesh;standard:THREE.MeshStandardMaterial;diffuse:THREE.MeshLambertMaterial}[]=[];
 private prepareDiffuseMaterials(){
  const variants=new Map<THREE.MeshStandardMaterial,THREE.MeshLambertMaterial>();
  for(const mesh of this.scene.children){
   if(!(mesh instanceof THREE.Mesh)||!mesh.visible)continue;
   if(mesh.geometry!==this.boxGeo&&mesh.name!=='campus-ground')continue;
   const mat=mesh.material;
   if(!(mat instanceof THREE.MeshStandardMaterial)||mat.roughness<.75||mat.metalness>0||
      mat.transparent||mat.bumpMap||mat.normalMap||mat.emissive.getHex()!==0)continue;
   let diffuse=variants.get(mat);
   if(!diffuse){
    diffuse=new THREE.MeshLambertMaterial({map:mat.map,side:mat.side,vertexColors:mat.vertexColors});
    diffuse.userData=mat.userData;diffuse.name=mat.name;
    diffuse.color=mat.color; // Rain and snow tint the same surface in either preset.
    variants.set(mat,diffuse);
   }
   this.diffuseMeshes.push({mesh,standard:mat,diffuse});
  }
 }
 useDiffuseSurfaces(enabled:boolean){
  this.integratedSurfaces=enabled;
  for(const {mesh,standard,diffuse} of this.diffuseMeshes)mesh.material=enabled?diffuse:standard;
 }
 private integratedSurfaces=false;
 private detailGroups:{bounds:THREE.Box3;near:THREE.Object3D;far?:THREE.Object3D;distance:number;performanceOnly:boolean}[]=[];
 registerDetail(near:THREE.Object3D,distance:number,far?:THREE.Object3D,performanceOnly=false){
  const bounds=new THREE.Box3().setFromObject(near);
  this.detailGroups.push({near,far,bounds,distance,performanceOnly});
  if(far)far.visible=false;
 }
 updateDetail(camera:THREE.Vector3,zoomScale=1){
  for(const group of this.detailGroups){
   const limit=group.distance*zoomScale*(group.near.visible?1.06:1);
   const nearby=(group.performanceOnly&&!this.integratedSurfaces)||group.bounds.distanceToPoint(camera)<limit;
   group.near.visible=nearby;
   if(group.far)group.far.visible=!nearby;
  }
 }
 private batches=new Map<string,{mat:THREE.Material;items:THREE.Matrix4[];cast?:boolean;receive?:boolean}>();
 constructor(scene:THREE.Scene,physics:RAPIER.World){this.scene=scene;this.physics=physics;}
 mat(color:string,roughness=.8){const key=color+roughness;if(!this.materials.has(key))this.materials.set(key,new THREE.MeshStandardMaterial({color,roughness}));return this.materials.get(key)!;}
 box(x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material,collision=false,shadow=true,rotation=0){
  const mesh=new THREE.Mesh(this.boxGeo,mat);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.y=rotation;mesh.castShadow=shadow;mesh.receiveShadow=true;this.scene.add(mesh);if(y<1&&h<.65&&w>.5&&d>.5)this.groundSurfaces.push(mesh);
  if(collision){this.physics.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setRotation({x:0,y:Math.sin(rotation/2),z:0,w:Math.cos(rotation/2)}));this.solids.push(mesh);}return mesh;
 }
 batch(x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material,ry=0){let b=this.batches.get(mat.uuid);if(!b){b={mat,items:[]};this.batches.set(mat.uuid,b);}b.items.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),ry),new THREE.Vector3(w,h,d)));}
 /** Physics volume plus an invisible bullet-blocking proxy, for props drawn
  *  from shared batches (benches, lamps, bins, racks …). */
 collider(x:number,y:number,z:number,w:number,h:number,d:number,rotation=0){
  this.physics.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setRotation({x:0,y:Math.sin(rotation/2),z:0,w:Math.cos(rotation/2)}));
  return this.blocker(x,y,z,w,h,d,rotation);
 }
 /** Bullet-blocking proxy only, for props whose collider is built elsewhere. */
 blocker(x:number,y:number,z:number,w:number,h:number,d:number,rotation=0){
  const proxy=new THREE.Mesh(this.boxGeo,this.proxyMaterial);
  proxy.position.set(x,y,z);proxy.scale.set(w,h,d);proxy.rotation.y=rotation;
  proxy.castShadow=false;proxy.receiveShadow=false;proxy.visible=false;proxy.name='collider-proxy';
  this.scene.add(proxy);this.solids.push(proxy);return proxy;
 }
 flush(){
  // Retain named collision meshes for ray queries, but draw static box details
  // in shared batches. Dynamic props keep their own mesh and rigid-body transform.
  for(const object of [...this.scene.children]){
   if(!(object instanceof THREE.Mesh)||object.geometry!==this.boxGeo||object.userData.body||Array.isArray(object.material)||!object.visible||object.material.transparent)continue;
   object.updateMatrixWorld(true);
   const key=object.castShadow&&object.receiveShadow?object.material.uuid:object.material.uuid+'/'+object.castShadow+'/'+object.receiveShadow;
   let batch=this.batches.get(key);
   if(!batch){
    batch={mat:object.material,items:[],cast:object.castShadow,receive:object.receiveShadow};
    this.batches.set(key,batch);
   }
   batch.items.push(object.matrixWorld.clone());object.visible=false;object.matrixAutoUpdate=false;
  }
  // Flat colours from Campus.mat share the same shader. Store their colour per
  // instance, while textured and weather-controlled materials keep their identity.
  const flat=new Set<THREE.Material>(this.materials.values());
  for(const material of this.snowMaterials)flat.delete(material);
  const shared=new Map<string,THREE.Material>();
  const cells=new Map<string,{material:THREE.Material;matrices:THREE.Matrix4[];colors:THREE.Color[];cast:boolean;receive:boolean;fine:boolean}>();
  for(const {mat,items,cast=true,receive=true} of this.batches.values()){
   let material=mat;
   const colored=flat.has(mat)&&mat instanceof THREE.MeshStandardMaterial;
   if(colored){
    const key=mat.roughness+','+mat.side;
    if(!shared.has(key)){
     const neutral=mat.clone();neutral.color.set(0xffffff);shared.set(key,neutral);
    }
    material=shared.get(key)!;
   }
   for(const matrix of items){
    const e=matrix.elements;
    // Thin rails, mullions and furniture details occupy a fraction of a pixel at distance.
    // Keep large faces, illuminated details and textured surfaces in the skyline.
    const w=Math.hypot(e[0],e[1],e[2]),h=Math.abs(e[5]),d=Math.hypot(e[8],e[9],e[10]);
    const longest=Math.max(w,h,d),middle=w+h+d-longest-Math.min(w,h,d);
    const fine=colored && longest<12 && (longest<1.6 || middle<.24);
    const region=colored||items.length>=512?Math.floor(e[12]/96)+','+Math.floor(e[14]/96):'all';
    const key=material.uuid+'/'+region+'/'+cast+'/'+receive+'/'+fine;
    let cell=cells.get(key);
    if(!cell){cell={material,matrices:[],colors:[],cast,receive,fine};cells.set(key,cell);}
    cell.matrices.push(matrix);
    if(colored)cell.colors.push(mat.color);
   }
  }
  for(const {material,matrices,colors,cast,receive,fine} of cells.values()){
   const mesh=new THREE.InstancedMesh(this.boxGeo,material,matrices.length);
   matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
   colors.forEach((color,i)=>mesh.setColorAt(i,color));
   mesh.castShadow=cast;mesh.receiveShadow=receive;mesh.matrixAutoUpdate=false;
   mesh.computeBoundingSphere();this.scene.add(mesh);
   if(fine)this.registerDetail(mesh,65,undefined,true);
  }
  this.batches.clear();
 }
 texture(type:'grass'|'pavement'|'road'|'brick'){
  const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d')!;
  const colors={grass:'#79806a',pavement:'#a9aaa1',road:'#646c6c',brick:'#8b4c3d'};ctx.fillStyle=colors[type];ctx.fillRect(0,0,256,256);
  let seed=241;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
  // Give adjoining slabs small warm/cool differences at walking distance.
  if(type==='pavement'){
   const stones=['#a9aaa1','#acada4','#a7aaa2','#aaa99f'];
   for(let y=0;y<256;y+=64)for(let x=0;x<256;x+=64){
    ctx.fillStyle=stones[Math.floor(rnd()*stones.length)];ctx.fillRect(x,y,64,64);
   }
  }
  for(let i=0;i<12000;i++){const k=Math.floor(rnd()*60);ctx.fillStyle=`rgba(${k},${k},${k},${rnd()*(type==='pavement'?.045:.12)})`;ctx.fillRect(rnd()*256,rnd()*256,1+rnd()*2,1+rnd()*2);}
  if(type==='pavement'){ctx.strokeStyle='#8b9088';ctx.lineWidth=1.5;for(let i=0;i<256;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,256);ctx.moveTo(0,i);ctx.lineTo(256,i);ctx.stroke();}}
  if(type==='brick'){ctx.strokeStyle='#a57c67';ctx.lineWidth=2;for(let j=0;j<256;j+=16){ctx.beginPath();ctx.moveTo(0,j);ctx.lineTo(256,j);ctx.stroke();for(let i=(j%32===0?0:16);i<256;i+=32){ctx.beginPath();ctx.moveTo(i,j);ctx.lineTo(i,j+16);ctx.stroke();}}}
  const tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(type==='brick'?4:50,type==='brick'?4:50);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.userData.surface=type==='road'?'asphalt':type==='grass'?'grass':'stone';return tex;
 }
 sign(text:string,x:number,y:number,z:number,width=12,height=1.5,color='#d2ae6b',background='transparent',rotation=0){
  const c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*height/width);const ctx=c.getContext('2d')!;
  if(background!=='transparent'){ctx.fillStyle=background;ctx.fillRect(0,0,c.width,c.height);}ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`600 ${Math.min(c.height*.68,1024/text.length*.88)}px "Microsoft YaHei",sans-serif`;ctx.fillText(text,512,c.height/2);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:t,transparent:true,side:THREE.DoubleSide,depthWrite:false}));m.position.set(x,y,z);m.rotation.y=rotation;this.scene.add(m);return m;
 }
 building(b:Landmark){
  const {x,z,w,d,h,kind}=b;const white=this.mat('#d4d4c7');const roof=this.mat('#969c98');const trim=this.mat('#e5e3d6');
  let wall:THREE.Material=kind==='brick'?new THREE.MeshStandardMaterial({map:this.texture('brick'),roughness:.9}):white;
  // Courtyard buildings retain their open courtyard rather than a single solid box.
  const ring=b.name==='文萃楼'||b.name.startsWith('国际')||b.name==='行政办公楼'||b.name==='知行楼';
  const pieces=ring?[{x:x-w/2+6,z,w:12,d},{x:x+w/2-6,z,w:12,d},{x,z:z-d/2+6,w:w-24,d:12},{x,z:z+d/2-6,w:w-24,d:12}]:[{x,z,w,d}];
  for(const p of pieces){
   const southDoor=b.name==='行政办公楼'&&p.z===z+d/2-6;
   if(southDoor){
    // 行政楼一层门洞：南墙留 6 m 宽的入口，玩家从南侧大台阶穿过门厅进中庭，
    // 武器库和第一章的刀战都在楼内进行。门洞内侧接五级下行台阶，落到中庭地坪。
    const gw=6,seg=(p.w-gw)/2;
    this.box(p.x-(gw/2+seg/2),h/2,p.z,seg,h,p.d,wall,true);
    this.box(p.x+(gw/2+seg/2),h/2,p.z,seg,h,p.d,wall,true);
    this.box(p.x,(3.9+h)/2,p.z,gw,h-3.9,p.d,wall,true);
    // 门洞内侧接四级下行台阶：每级 0.3 m，最高一级比平台低 0.3 m，
    // 这样从平台走下去不会被台阶侧面卡住，从下面也能自动迈上来。
    for(let i=0;i<4;i++){const top=1.2-i*.3;this.box(p.x,top/2,128.2-i*.6,gw-1.2,top,.6,this.mat('#b7b9ae'),true);}
    this.box(p.x,h+.22,p.z,p.w+.6,.45,p.d+.6,trim);
    this.box(p.x,h+.48,p.z,p.w-1,.12,p.d-1,roof);
    continue;
   }
   this.box(p.x,h/2,p.z,p.w,h,p.d,wall,true);this.box(p.x,h+.22,p.z,p.w+.6,.45,p.d+.6,trim);this.box(p.x,h+.48,p.z,p.w-1,.12,p.d-1,roof);}
  this.box(x,.35,z+d/2+2,w+4,.7,4,this.mat('#b3b3a7'),true);
  if(b.name==='知行楼'||b.name==='行政办公楼'){buildWhiteAcademic(this,b);return;}
  const glass=this.mat(kind==='dorm'?'#4e6466':'#38545e',.22);const dark=this.mat('#818c89');
  const step=kind==='dorm'?3.6:kind==='brick'?4.5:2.0;
  for(const side of [-1,1]){
   for(let xx=-w/2+2;xx<w/2-1;xx+=step){
    for(let yy=4;yy<h-2;yy+=3.5){this.batch(x+xx,yy,z+side*(d/2+.025),kind==='dorm'?1.7:kind==='brick'?1.8:1.35,2.25,.08,glass);}
    if(kind==='white')this.batch(x+xx+.88,h/2+.8,z+side*(d/2+.24),.25,h-2,.5,trim);
   }
   for(let zz=-d/2+2;zz<d/2-1;zz+=step){for(let yy=4;yy<h-2;yy+=3.5)this.batch(x+side*(w/2+.025),yy,z+zz,.08,2.25,kind==='white'?1.35:1.7,glass);if(kind==='white')this.batch(x+side*(w/2+.24),h/2+.8,z+zz+.88,.5,h-2,.25,trim);}
   for(let yy=2.4;yy<h;yy+=3.5)this.batch(x,yy,z+side*(d/2+.13),w,.13,.15,dark);
  }
  // Glazed entrance and canopy, visible from the south approach.
  this.box(x,2.1,z+d/2+.15,Math.min(9,w*.3),4.2,.2,glass);
  this.box(x,4.5,z+d/2+2,Math.min(12,w*.4),.3,4,roof);
  this.sign(b.name,x,6,z+d/2+.35,Math.min(w-3,21),1.7,kind==='brick'?'#e0d5b4':'#324a52');
  for(let i=0;i<Math.floor(w/20);i++)this.batch(x-w/3+i*17,h+1,z,3,1.6,3,this.mat('#b1b9b5'));
 }
 road(x:number,z:number,w:number,d:number){const asphalt=this.box(x,-.015,z,w,.07,d,this.mat('#707878'),false,false);asphalt.userData.surface='asphalt';const dash=this.mat('#ddd5ad');if(d>w){for(let zz=z-d/2+4;zz<z+d/2;zz+=12)this.batch(x,.032,zz,.15,.015,4,dash);}else{for(let xx=x-w/2+4;xx<x+w/2;xx+=12)this.batch(xx,.032,z,4,.015,.15,dash);} }
 /** Pedestrian paving: raised slabs that stop at every road, each framed by a granite kerb. */
 pavedDeck(pavement:THREE.MeshStandardMaterial){
  const top=.145,thick=.12,kerb=this.mat('#b3b5aa'),kerbH=.178,kerbW=.34;
  // Granite edging sits 9 mm proud of the tiles: at exactly the same height the
  // two top faces fight for the depth buffer and the kerb flickers as you walk.
  const kerbLift=.009;
  const slab=(x0:number,z0:number,x1:number,z1:number)=>{
   const w=x1-x0,d=z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2;
   // One repeat is a 4 x 4 block of 1.2 m tiles, so repeat = size / 4.8.
   const map=(pavement.map as THREE.Texture).clone();map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(w/4.8,d/4.8);map.needsUpdate=true;
   const deckMat=new THREE.MeshStandardMaterial({map,roughness:.92});this.snowMaterials.push(deckMat);
   this.box(cx,top-thick/2,cz,w,thick,d,deckMat,true,false);
   const ky=top+kerbLift-kerbH/2;
   this.batch(cx,ky,z0+kerbW/2,w,kerbH,kerbW,kerb);
   this.batch(cx,ky,z1-kerbW/2,w,kerbH,kerbW,kerb);
   this.batch(x0+kerbW/2,ky,cz,kerbW,kerbH,d-kerbW*2,kerb);
   this.batch(x1-kerbW/2,ky,cz,kerbW,kerbH,d-kerbW*2,kerb);
  };
  // 13 m road corridors cut the 462 × 492 block into a 3 × 5 grid, plus the western spur.
  const xs=[[-221.5,-118.5],[-105.5,105.5],[118.5,221.5]];
  const zs=[[-306,-286.5],[-273.5,-75.5],[-62.5,54.5],[67.5,159.5],[172.5,186]];
  const spur=([x0,x1,z0,z1]:Rect):Rect[]=>{
   if(x0<=-8.5&&x1>=8.5&&z0<=-212.5&&z1>=-279.5)return [[x0,-8.5,z0,z1],[8.5,x1,z0,z1],[-8.5,-212.5,8.5,z1]];
   return [[x0,x1,z0,z1]];
  };
  // The venue and the two former building plots are grass/soil, not paving.
  const holes:Rect[]=[[-218,-120,-304,-108],[-190,-126,74.5,135.5],[127.5,194.5,74.5,159.5],[-103.4,-78.6,-148.6,-131.4]];
  const carved:Rect[]=[];
  for(const [x0,x1] of xs)for(const [z0,z1] of zs)for(const piece of spur([x0,x1,z0,z1])){
   let pieces:Rect[]=[piece];
   for(const hole of holes)pieces=pieces.flatMap(piece=>cut(piece,hole));
   carved.push(...pieces);
  }
  for(const [x0,x1,z0,z1] of carved)slab(x0,z0,x1,z1);
 }
 async build(){
  const existing=new Set(this.scene.children);
  this.scene.userData.landmarks=LANDMARKS;
  const grassMat=new THREE.MeshStandardMaterial({map:this.texture('grass'),roughness:1});this.snowMaterials.push(grassMat);
  // Ground plane with a rectangular opening where the sunken plaza drops 1.6 m.
  const groundShape=new THREE.Shape();
  groundShape.moveTo(-1100,-1160);groundShape.lineTo(1100,-1160);groundShape.lineTo(1100,1040);groundShape.lineTo(-1100,1040);groundShape.closePath();
  // Shape local +y maps to world -z after the -90° rotation, so the pit sits at +y.
  const pitPath=new THREE.Path();
  pitPath.moveTo(-103.4,131.4);pitPath.lineTo(-78.6,131.4);pitPath.lineTo(-78.6,148.6);pitPath.lineTo(-103.4,148.6);pitPath.closePath();
  groundShape.holes.push(pitPath);
  const groundGeo=new THREE.ShapeGeometry(groundShape);
  const groundMesh=new THREE.Mesh(groundGeo,grassMat);
  groundMesh.rotation.x=-Math.PI/2;groundMesh.position.y=-.05;groundMesh.receiveShadow=true;groundMesh.name='campus-ground';this.scene.add(groundMesh);groundMesh.userData.surface='grass';this.groundSurfaces.push(groundMesh);
  const groundColliders:[[number,number,number,number]][] = [];
  for(const [x0,x1,z0,z1] of [[-1100,-103.4,-1160,1040],[1100,-78.6,-1160,1040],[-103.4,-78.6,-1160,-148.6],[-103.4,-78.6,1040,-131.4]] as [number,number,number,number][]){
   const w=Math.abs(x1-x0),d=Math.abs(z1-z0);
   this.physics.createCollider(RAPIER.ColliderDesc.cuboid(w/2,.25,d/2).setTranslation((x0+x1)/2,-.3,(z0+z1)/2));
  }
  void groundColliders;
  const pavement=new THREE.MeshStandardMaterial({map:this.texture('pavement'),roughness:.92});this.snowMaterials.push(pavement);
  // Brick paving sits one step (14.5 cm) above the asphalt, with a granite kerb all round.
  this.pavedDeck(pavement);
  // Road network from the supplied north-up plan.
  for(const x of [-228,-112,112,228])this.road(x,-60,13,490);
  for(const z of [166,61,-69,-280])this.road(0,z,462,13);
  this.road(0,-246,17,67);
  for(const z of [154,73,-57])for(let i=-4;i<=4;i++)this.batch(i*1.6,.034,z,1,0.02,4,this.mat('#d4d6cc'));
  // Long landscaped axis and lawns between the buildings.
  // 行政楼一层中庭不再是草坪：那条 [55,104,40,23] 由 admin-floor.ts 铺成瓷砖
  // （中庭 45×27 m + 门厅 6×9.65 m，面层同为 0.27 m）。
  const LAWNS:readonly (readonly [number,number,number,number])[]=[[0,105,18,58],[0,20,18,58],[-24,-170,80,24],[47,-54,80,12],[155,2,41,22],[-150,0,45,23],[-46,104,43,22],[-60,2,45,36],[175,-190,64,28],[72,-246,90,36],[-60,-251,87,28]];
  const lawnList:Lawn[]=this.lawns;
  for(const [x,z,w,d] of LAWNS){
   // Per-lawn texture scale keeps the mottling readable instead of one huge smear.
   const lawnMap=lawnTexture();
   lawnMap.wrapS=lawnMap.wrapT=THREE.RepeatWrapping;
   lawnMap.repeat.set(w/3.6,d/3.6);
   lawnMap.needsUpdate=true;
   const lawnMat=new THREE.MeshStandardMaterial({map:lawnMap,roughness:1});lawnMat.userData.surface='grass';
   this.snowMaterials.push(lawnMat);
   this.box(x,.13,z,w,.28,d,lawnMat);
   // 三号公寓中庭铺了地砖：把这块从草坪里挖掉，不然草会顺着砖缝长到广场上。
   if(Math.abs(x-175)<.01&&Math.abs(z+190)<.01)lawnList.push({x,z,w,d,top:.27,holes:[[173.1,-190.5,51.2,40]]});
   // 明德楼 B 的 C4 安装台要保持干净可读，不能被近景草簇盖住。
   else if(Math.abs(x+24)<.01&&Math.abs(z+170)<.01)lawnList.push({x,z,w,d,top:.27,holes:[[-30,-172,4.8,4.8]]});
   else lawnList.push({x,z,w,d,top:.27});
  }
  buildGrassTufts(this,lawnList,.42,.22);
  for(const b of LANDMARKS){
   if(b.name==='知行楼')buildZhixing(this,b);
   else if(b.name.startsWith('致真楼'))buildZhizhen(this,b);
   else if(b.name==='文萃楼')buildWencui(this,b);
   else if(b.name==='勤勉楼')buildQinmian(this,b);
   else if(b.kind==='park')buildGardenPark(this,b.x,b.z,b.w,b.d);
   else if(b.kind==='parking')buildRoadsideParking(this,b.x,b.z,b.w,b.d);
   else if(b.kind==='field')buildTestField(this,b.x,b.z,b.w,b.d);
   else if(!b.name.startsWith('明德楼')&&!b.name.includes('食堂'))this.building(b);
  }
  // 三号公寓的 C 字补楼放在东侧，U 形开口朝西（原来的缺口朝东，与实景相反）。
  {
   const wall=this.mat('#d4d4c7'),roof=this.mat('#969c98'),trim=this.mat('#e5e3d6');
   this.box(205.8,11,-190.5,13.4,22,90,wall,true);
   this.box(205.8,22.22,-190.5,13.9,.45,90.5,trim);
   this.box(205.8,22.48,-190.5,12.4,.12,89.6,roof);
   // 东侧楼的正面朝西：窗户、阳台、雨棚全做在 x≈199.1 这一侧，门脸从西面承接。
   const glass=this.mat('#8fa3ad',.35);
   for(let f=0;f<5;f++)for(let i=-4;i<=4;i++){
    const y=3.2+f*4.2,z=-190.5+i*9.2;
    this.box(199.05,y,z,.12,1.5,2.4,glass,false,false);
    this.box(199.0,y-1.1,z,.5,.16,3.0,trim,false,false);
   }
   for(let i=-4;i<=4;i++){
    this.box(198.9,2.6,-190.5+i*9.2,.9,.16,2.0,trim,true,false);
   }
   const tile3=this.mat('#b0b2a8');
   this.box(173.1,.155,-190.5,51.2,.25,40,tile3,true,false).name='dorm3-courtyard-paving';
  }
  buildMingde(this);
  buildDining(this,'shiyuan');
  buildDining(this,'shifang');
  // Zhixing auditorium: low circular hall inside the courtyard.
  this.track();buildAxisLandscape(this);buildVegetation(this);this.furniture();buildLamps(this);buildCampusDetails(this);this.mountains();
  buildSouthGate(this);
  // 行政楼南侧的秘密武器库（战役第一章要进的那间）
  buildArmory(this);buildArmorySign(this);buildCampaignProps(this);buildDormLobbies(this);
  buildMottoWall(this);
  buildSunkenPlaza(this);
  buildMingdeWestBays(this);
  buildPlazaSouth(this);
  // Low perimeter walls are physical boundaries; the south gate remains open.
  for(const x of [-235,235])this.box(x,1,-60,.6,2,500,this.mat('#9ca49a'),true);
  this.box(0,1,-309,470,2,.6,this.mat('#9ca49a'),true);
  this.physics.createCollider(RAPIER.ColliderDesc.cuboid(245,20,.5).setTranslation(0,10,270));
  for(const x of [-235,235])this.physics.createCollider(RAPIER.ColliderDesc.cuboid(.5,20,44).setTranslation(x,10,226));
  this.flush();
  this.prepareDiffuseMaterials();
  // 中庭/门厅的瓷砖地面（贴图异步载入，所以放在合批之后单独建网格）。
  if(typeof location==='undefined'||!new URLSearchParams(location.search).has('notiles'))await buildAdministrationFloor(this);
  for(const solid of this.solids){
   if(solid.userData.body)this.solidIndex.addDynamic(solid);
   else this.solidIndex.addStatic(solid);
  }
  const fixed=new FixedScenery(), proxies=new THREE.Group();
  fixed.name='campus-fixed-scenery';fixed.matrixAutoUpdate=false;
  proxies.name='campus-collision-proxies';proxies.visible=false;fixed.add(proxies);
  for(const object of [...this.scene.children]){
   if(existing.has(object)||object.userData.body||object.userData.animated)continue;
   const isProxy=!object.visible && object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh) && object.geometry===this.boxGeo;
   (isProxy?proxies:fixed).add(object);
  }
  this.scene.add(fixed);
  fixed.updateMatrixWorld(true);
 }
 track(){
  buildSportsVenue(this);
 }
 furniture(){
  const iron=this.mat('#465552'),wood=this.mat('#8b7454'),light=new THREE.MeshStandardMaterial({color:'#fff2bd',emissive:'#fff0b0',emissiveIntensity:.25});
  for(const x of [-13,13])for(let z=-95;z<160;z+=26){this.batch(x,3,z,.12,6,.12,iron);this.batch(x,6,z,1.4,.15,.5,iron);this.batch(x,5.88,z,1.1,.08,.4,light);this.collider(x,3,z,.36,6,.36);}
  for(const x of [-20,20])for(let z=-50;z<150;z+=35){this.batch(x,.55,z,2.5,.15,.65,wood);this.batch(x,.95,z-.32,2.5,.7,.12,wood);for(const dx of [-.9,.9])this.batch(x+dx,.3,z,.12,.6,.5,iron);this.collider(x,.6,z,2.5,1.2,.7);}
  for(const b of LANDMARKS.filter(b=>b.kind!=='dorm')){const x=b.x+b.w/2+4,z=b.z+b.d/2;this.box(x,.65,z,.65,1.3,.65,this.mat('#485e55'),true);}
  for(const [x,z] of [[30,146],[-89,56],[129,-69],[-110,-82],[76,-90],[-43,146],[19,-54],[85,-260]])this.dynamicCrate(x,z);

 }
 dynamicCrate(x:number,z:number){const mesh=this.box(x,.8,z,1.5,1.5,1.5,this.mat('#a18c60'));const body=this.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,.8,z).setLinearDamping(.35).setAngularDamping(.4));this.physics.createCollider(RAPIER.ColliderDesc.cuboid(.75,.75,.75).setMass(7).setFriction(.7).setRestitution(.15),body);mesh.userData.body=body;mesh.userData.surface='wood';this.bodies.push({mesh,body});this.solids.push(mesh);return mesh;}
 mountains(){
  // Low, continuous distant ridgelines instead of conspicuous pyramid cones.
  const positions:number[]=[],colors:number[]=[],indices:number[]=[],segments=192;
  const rings=[950,1220,1530,1850],palette=['#87968b','#88988f','#97a69e','#a8b3a8'];
  for(let r=0;r<rings.length;r++)for(let i=0;i<=segments;i++){
   const a=i/segments*Math.PI*2;
   const ridge=57+19*Math.sin(a*3+.8)+13*Math.sin(a*7+1.7)+8*Math.sin(a*13-.4)+4*Math.sin(a*29);
   const y=r===0?-18:r===3?8:ridge*(r===1?1:.76);
   positions.push(Math.cos(a)*rings[r],y,Math.sin(a)*rings[r]-50);
   const color=new THREE.Color(palette[r]);colors.push(color.r,color.g,color.b);
   if(r<rings.length-1&&i<segments){const v=r*(segments+1)+i,n=v+segments+1;indices.push(v,v+1,n,v+1,n+1,n);}
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const ridge=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));ridge.name='distant-continuous-ridgeline';this.scene.add(ridge);
 }
 update(){for(const {mesh,body} of this.bodies){const p=body.translation(),q=body.rotation();mesh.position.set(p.x,p.y,p.z);mesh.quaternion.set(q.x,q.y,q.z,q.w);}}
}
