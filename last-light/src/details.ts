import * as THREE from 'three';
import type {Campus} from './world';

/** Authored campus furnishing, built from shared instance batches. */
export function buildCampusDetails(c:Campus){
 const steel=c.mat('#4c625d',.4),blue=c.mat('#346477',.45),stone=c.mat('#a5afa5'),paper=c.mat('#e0e2cf'),wood=c.mat('#8c7956');
 // Three blue-framed noticeboards on the central axis, matching the references.
 for(const z of [72,-51])for(let i=-1;i<=1;i++){
  const x=i*3.1;c.box(x,1.8,z,2.7,1.6,.18,blue,true);
  c.batch(x,1.8,z+.11,2.4,1.3,.035,paper);c.batch(x,2.68,z,3.05,.13,.7,blue);
  for(const side of [-1,1])c.batch(x+side*1.04,.8,z,.12,1.6,.2,blue);
  c.sign(i===0?'张家口学院 · 校园导览':i===-1?'校园公告':'文明校园',x,2.27,z+.142,2.1,.26,'#315361');
  for(let row=0;row<5;row++)for(let col=0;col<2;col++)c.batch(x+(col-.5)*1.12,1.12+row*.19,z+.145,.88,.025,.015,c.mat('#a1ada1'));
 }
 // Detailed benches, paving edging and storm drains.
 for(const z of [85,113,140,-40,-84])for(const x of [-13.3,13.3]){
  for(let j=0;j<5;j++){c.batch(x,.53,z+(j-2)*.12,2.35,.07,.1,wood);c.batch(x,.8+j*.1,z-.32,2.35,.07,.1,wood);}
  for(const side of [-1,1]){c.batch(x+side*.87,.27,z,.1,.54,.52,steel);c.batch(x+side*1.12,.77,z,.07,.45,.6,steel);}
  c.collider(x,.62,z,2.35,1.15,.72);
 }
 for(const x of [-9.25,9.25])for(const center of [105,20])for(let z=center-29;z<center+29;z+=1.2)c.batch(x,.18,z,.35,.35,1.15,stone);
 for(const z of [150,76,-54,-80])for(const x of [-100,-16,16,100]){
  c.batch(x,.085,z,1.35,.025,.6,c.mat('#3e5149'));
  for(let i=0;i<10;i++)c.batch(x-.59+i*.13,.105,z,.055,.03,.55,steel);
 }
 // Dual waste bins with lids and front openings.
 for(const [x,z] of [[-13,146],[13,76],[-13,-50],[92,-70],[-103,-94],[105,145]]){
  for(const side of [-1,1]){c.batch(x+side*.36,.55,z,.6,1.1,.55,steel);c.batch(x+side*.36,1.15,z,.65,.12,.6,c.mat(side===1?'#71867a':'#577285'));c.batch(x+side*.36,.91,z+.28,.4,.18,.025,c.mat('#243d33'));}
  c.collider(x,.6,z,1.42,1.22,.62);
 }
 // Bicycle parking: instanced wheel rings, frames, handlebars and seats.
 const wheelMatrices:THREE.Matrix4[]=[];const obj=new THREE.Object3D();
 for(const [bx,bz] of [[-100,42],[100,42],[-100,-80],[130,-59]]){for(let i=0;i<7;i++){
  const x=bx+i*.82,z=bz;
  for(const dz of [-.53,.53]){obj.position.set(x,.36,z+dz);obj.rotation.set(0,Math.PI/2,0);obj.scale.setScalar(1);obj.updateMatrix();wheelMatrices.push(obj.matrix.clone());}
  c.batch(x,.72,z,.055,.055,1.0,c.mat(i%3===0?'#9d7558':'#5e7474'));c.batch(x,.5,z-.25,.055,.55,.055,steel);c.batch(x,.64,z+.43,.055,.7,.055,steel);c.batch(x,.93,z-.22,.22,.07,.25,c.mat('#27382f'));c.batch(x,1.03,z+.43,.43,.05,.055,steel);c.batch(x,.3,z,.06,.06,.65,steel);
 }
 c.collider(bx+2.46,.62,bz,6.6,1.2,1.35);
 }
 const wheels=new THREE.InstancedMesh(new THREE.TorusGeometry(.32,.026,6,18),c.mat('#344238'),wheelMatrices.length);wheelMatrices.forEach((m,i)=>wheels.setMatrixAt(i,m));wheels.castShadow=true;c.scene.add(wheels);
 // Recessed glazing, stone joints, internal courtyard elevations and roof details.
 const glazing=c.mat('#416774',.18),edge=c.mat('#d1d6cb');
 for(const b of (c.scene.userData.landmarks??[]) as {x:number;z:number;w:number;d:number;h:number;kind:string;name:string}[]){
  // 知行楼 has a real open courtyard built by zhixing.ts — no invented ring glazing,
  // no full-footprint parapets floating over the gap between its two wings.
  if(b.kind==='park'||b.kind==='field'||b.kind==='parking')continue;
  if(b.name.startsWith('明德楼')||b.name.includes('食堂')||b.name.startsWith('致真楼')||b.name==='文萃楼'||b.name==='勤勉楼'||b.name==='知行楼')continue;
  for(const side of [-1,1])for(let y=2.4;y<b.h;y+=3.5){c.batch(b.x,y,b.z+side*(b.d/2+.3),b.w,.22,.5,edge);}
  const ring=b.name==='文萃楼'||b.name==='知行楼'||b.name==='行政办公楼'||b.name.startsWith('国际');
  if(ring){const iw=b.w-24,id=b.d-24;for(const side of [-1,1]){
   for(let x=-iw/2+1.5;x<iw/2;x+=2.3)for(let y=3.6;y<b.h-1;y+=3.5)c.batch(b.x+x,y,b.z+side*(id/2-.03),1.5,2.3,.08,glazing);
   for(let z=-id/2+1.5;z<id/2;z+=2.3)for(let y=3.6;y<b.h-1;y+=3.5)c.batch(b.x+side*(iw/2-.03),y,b.z+z,.08,2.3,1.5,glazing);
  }}
  for(let z=-b.d/2+2;z<b.d/2-1;z+=8)c.batch(b.x+b.w/2+.18,b.h/2,b.z+z,.12,b.h,.07,c.mat('#aeb8ad'));
  for(const side of [-1,1]){c.batch(b.x+side*(b.w/2-1.5),b.h+.75,b.z,.15,1.2,b.d-2,edge);c.batch(b.x,b.h+.75,b.z+side*(b.d/2-1.5),b.w-2,1.2,.15,edge);}
 }
}
