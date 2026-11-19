import * as THREE from 'three';
import type {Campus} from './world.ts';

const BASE=.145;

/** Street lighting in three heights, as on the reference night photographs:
 *  tall road masts, slender glowing courtyard posts, low bollards, plus ground
 *  uplights and the continuous warm strip along the axis kerbs. */
export function buildLamps(c:Campus){
 const iron=c.mat('#3f4a4c',.55),steel=c.mat('#b9bdb4',.42),dark=c.mat('#2f383b',.6);
 const warm=new THREE.MeshStandardMaterial({color:'#ffdfa6',emissive:'#ffcf87',emissiveIntensity:2.1,roughness:.42,metalness:.05});
 const soft=new THREE.MeshStandardMaterial({color:'#ffe2b0',emissive:'#ffc887',emissiveIntensity:.95,roughness:.5});

 // A. 9 m road mast with a 2.4 m arm and a hooded luminaire.
 const mast=(x:number,z:number,ry:number)=>{
  const b=BASE;
  c.batch(x,b+.12,z,.9,.24,.9,dark);
  c.batch(x,b+4.5,z,.2,9,.2,steel);
  c.batch(x,b+8.85,z,.16,.14,2.4,steel,ry);
  const hx=x+Math.sin(ry)*1.15,hz=z+Math.cos(ry)*1.15;
  c.batch(hx,b+8.7,hz,1.5,.16,.62,iron,ry);
  c.batch(hx,b+8.58,hz,1.24,.06,.44,warm,ry);
  c.collider(x,b+4.5,z,.42,9,.42);
 };
 for(const x of [-119.6,119.6])for(let z=-256;z<=150;z+=38)mast(x,z,Math.PI/2);
 for(const z of [53.6,-76.4])for(let x=-196;x<=196;x+=44)mast(x,z,0);

 // B/C. Linear LED columns: a slim dark rectangular post with one long luminous
 // slot recessed into each face. The tall one is ~3 m, the short one is the same
 // shape scaled down to calf height (as in the night reference).
 const luminaire=(x:number,z:number,h:number,s:number)=>{
  const b=BASE;
  c.batch(x,b+.015,z,s*1.95,.03,s*1.95,iron);
  c.batch(x,b+h/2,z,s,h,s,dark);
  for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]] as const){
   const off=s*.5+.006;
   const w=nx?s*.02:s*.34,d=nz?s*.02:s*.34;
   c.batch(x+nx*off,b+h*.72,z+nz*off,w,h*.50,d,warm);
   c.batch(x+nx*(s*.5+.001),b+h*.72,z+nz*(s*.5+.001),nx?s*.04:s*.44,h*.58,nz?s*.04:s*.44,dark);
  }
  c.batch(x,b+h+.015,z,s*1.05,.03,s*1.05,iron);
  c.collider(x,b+h/2,z,s*1.15,h,s*1.15);
 };
 const post=(x:number,z:number)=>luminaire(x,z,3.05,.17);
 for(const x of [-15.5,15.5])for(let z=-60;z<=150;z+=17.5)post(x,z);
 for(let i=0;i<8;i++)post(-52+i*15.5,-96+((i%2)?2.4:-2.4));

 const bollard=(x:number,z:number)=>luminaire(x,z,.62,.085);
 for(const x of [-9.4,9.4])for(let z=-64;z<=152;z+=8.6)bollard(x,z);
 for(const b of [[-62,150],[62,150],[-62,-96],[62,-96]])bollard(b[0],b[1]);

 // D. Ground uplights along the lawn kerbs and wall bases.
 const lights:THREE.Matrix4[]=[];
 const uplight=(x:number,z:number)=>lights.push(new THREE.Matrix4().makeRotationX(-Math.PI/2).setPosition(x,.30,z));
 for(const x of [-8.6,8.6])for(let z=-56;z<=146;z+=11)uplight(x,z);
 for(const x of [-30,30])for(let z=-40;z<=140;z+=22)uplight(x,z);
 for(let i=0;i<10;i++)uplight(-58+i*13,132-((i%3)*3));
 const discs=new THREE.InstancedMesh(new THREE.CircleGeometry(.19,10),warm,lights.length);
 lights.forEach((matrix,i)=>discs.setMatrixAt(i,matrix));
 discs.name='ground-uplight';discs.computeBoundingSphere();c.scene.add(discs);
 return {warm,soft};
}
