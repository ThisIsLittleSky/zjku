import * as THREE from 'three';
import {copyAsset,loadAsset} from './asset-library.ts';
import {clampPitch,seatEye} from './emplacement.ts';
type Mount={yaw:THREE.Group;pitch:THREE.Group;rotor:THREE.Group;muzzle:THREE.Object3D;metal:THREE.MeshStandardMaterial;flash:THREE.Mesh;velocity:number};
const mounts=new WeakMap<THREE.Scene,Mount>();
export function buildEmplacedMinigun(scene:THREE.Scene,x:number,z:number){
 const root=new THREE.Group();root.userData.animated=true;root.name='emplaced-six-barrel-minigun';root.position.set(x,0,z);scene.add(root);
 const dark=new THREE.MeshStandardMaterial({color:'#343d43',metalness:.85,roughness:.38});
 const steel=new THREE.MeshStandardMaterial({color:'#8a949c',metalness:.9,roughness:.26});
 const brass=new THREE.MeshStandardMaterial({color:'#a99350',metalness:.7,roughness:.35});
 const box=(g:THREE.Group,w:number,h:number,d:number,x:number,y:number,z:number,m=dark)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
 const cylinder=(g:THREE.Group,r:number,length:number,x:number,y:number,z:number,m=steel,axis='z')=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,length,24),m);if(axis==='z')o.rotation.x=Math.PI/2;o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
 cylinder(root,.38,.12,0,.44,0,steel,'y');cylinder(root,.15,.62,0,.78,0,dark,'y');
 const yaw=new THREE.Group();yaw.position.y=1.1;root.add(yaw);
 for(const side of [-1,1])box(yaw,.09,.48,.18,side*.36,.12,0,steel);
 const pitch=new THREE.Group();pitch.position.y=.28;yaw.add(pitch);
 cylinder(pitch,.3,.68,0,0,.18,dark);box(pitch,.48,.38,.22,0,0,.57);
 for(const side of [-1,1]){box(pitch,.055,.28,.08,side*.28,-.03,.85);box(pitch,.11,.07,.4,side*.28,.12,.7);}
 const rotor=new THREE.Group();pitch.add(rotor);
 const hot=steel.clone();
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,bx=Math.cos(a)*.18,by=Math.sin(a)*.18;
  cylinder(rotor,.048,1.5,bx,by,-.83,hot);
  const bore=new THREE.Mesh(new THREE.RingGeometry(.025,.049,12),dark);bore.position.set(bx,by,-1.59);bore.rotation.y=Math.PI;rotor.add(bore);
 }
 for(const zz of [-.24,-.9,-1.4]){const collar=new THREE.Mesh(new THREE.TorusGeometry(.235,.045,8,24),dark);collar.position.z=zz;rotor.add(collar);}
 for(let i=0;i<8;i++){const a=i*Math.PI/4;cylinder(pitch,.025,.07,Math.cos(a)*.265,Math.sin(a)*.265,.54,steel);}
 box(root,.8,.65,.6,1.05,.68,.35);box(root,.84,.07,.64,1.05,1.03,.35,steel);
 for(let i=0;i<18;i++){const t=i/17;cylinder(pitch,.032,.23,.3+t*.75,-.1-Math.sin(t*Math.PI)*.4,.22,brass);}
 const muzzle=new THREE.Object3D();muzzle.position.set(0,0,-1.65);pitch.add(muzzle);
 const flash=new THREE.Mesh(new THREE.OctahedronGeometry(.17),new THREE.MeshBasicMaterial({color:0xffdc79,depthWrite:false}));
 flash.scale.z=2.4;flash.position.z=-.23;flash.visible=false;muzzle.add(flash);
 const mount={yaw,pitch,rotor,muzzle,metal:hot,flash,velocity:0};mounts.set(scene,mount);
 if(typeof document!=='undefined')void loadAsset('gatling').then(ok=>{
  if(!ok)return;
  const model=copyAsset('gatling')!.root;
  const body=model.getObjectByName('Body'),barrels=model.getObjectByName('Rotor') as THREE.Mesh;
  if(!body||!barrels){
   model.rotation.y=-Math.PI/2;model.scale.setScalar(1.25);model.position.set(0,.1,0);
   pitch.clear();pitch.add(model,muzzle);muzzle.position.z=-1.25;
   return;
  }
  pitch.clear();rotor.clear();pitch.add(rotor,muzzle);
  // Blender 导出的模型沿 -X 开火，转台局部前方是 -Z。
  for(const part of [body,barrels]){
   part.rotation.y=-Math.PI/2;part.scale.setScalar(1.35);
   part.position.y=.105;
  }
  pitch.add(body);rotor.add(barrels);muzzle.position.z=-1.32;
  const material=Array.isArray(barrels.material)?barrels.material[0]:barrels.material;
  if(material instanceof THREE.MeshStandardMaterial){mount.metal=material.clone();barrels.material=mount.metal;}
 });
 return root;
}
export function updateEmplacedMinigun(scene:THREE.Scene,dt:number,yaw:number,pitch:number,mounted:boolean,firing:boolean,heat:number){
 const gun=mounts.get(scene);
 if(!gun)return;
 if(mounted){gun.yaw.rotation.y=yaw;gun.pitch.rotation.x=clampPitch(pitch);}
 gun.velocity=THREE.MathUtils.damp(gun.velocity,firing?45:0,firing?9:3,dt);gun.rotor.rotation.z+=gun.velocity*dt;
 gun.flash.visible=firing&&Math.sin(gun.rotor.rotation.z*6)>.1;
 gun.metal.emissive.setRGB(heat*.55,heat*.045,0);
}
export function followEmplacement(camera:THREE.Camera,yaw:number,pitch:number){
 const eye=seatEye(yaw,pitch);
 camera.position.set(eye.x,eye.y,eye.z);
 camera.rotation.set(clampPitch(pitch),yaw,0,'YXZ');
 camera.updateMatrixWorld();
}
export function minigunMuzzle(scene:THREE.Scene){return mounts.get(scene)?.muzzle.getWorldPosition(new THREE.Vector3());}
