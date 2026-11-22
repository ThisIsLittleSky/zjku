import * as THREE from 'three';
import {Campus} from './world.ts';
import {speckledStone} from './model-details.ts';
import {buildTrees} from './trees.ts';

/**
 * 明德楼正西侧的下沉广场：一块真正低于铺装 1.05 m 的庭院。
 * 场地四周是一圈五级台阶（每级 0.21 m），四边都能上下，没有挡墙，
 * 从操场那侧、明德楼那侧和南侧的舞台都能直接走下去。
 */
export const SUNKEN={x:-91,z:-140,w:24,d:17,depth:1.05,deck:.145};

const STEP_H=.21,STEP_W=.42,STAIRS=Math.round(1.05/STEP_H);

export function buildSunkenPlaza(c:Campus){
 const {x:cx,z:cz,w,d,depth,deck}=SUNKEN;
 const floorY=deck-depth;
 const halfW=w/2,halfD=d/2;
 const granite=speckledStone('#c9c7bc',18,3);
 const dark=speckledStone('#6e7268',14,4);
 const coping=c.mat('#d8d6ca');
 const steel=new THREE.MeshStandardMaterial({color:'#c3c9c2',metalness:.7,roughness:.28,envMapIntensity:1.1});

 // Basin floor: 1.6 x 3.2 m slabs in running bond.
 const slabMap=c.texture('pavement').clone();
 slabMap.wrapS=slabMap.wrapT=THREE.RepeatWrapping;
 slabMap.repeat.set(w/6.4,d/6.4);
 slabMap.needsUpdate=true;
 const floorMat=new THREE.MeshStandardMaterial({map:slabMap,color:'#cfcec4',roughness:.9});
 c.box(cx,floorY-.06,cz,w,.12,d,floorMat,true,true).name='sunken-plaza-floor';
 for(let z=-halfD+1.6;z<halfD;z+=1.6)c.batch(cx,floorY+.003,cz+z,w-.04,.012,.045,dark);
 for(let x=-halfW+.02;x<halfW;x+=3.2)c.batch(cx+x,floorY+.004,cz,.05,.012,d-.04,dark);

 /**
  * Five concentric step rings, so every side of the courtyard can be climbed.
  * A ring is one frame of four boxes: the corners are covered by the long sides,
  * which keeps the mitre clean however the courtyard is proportioned.
  */
 const ring=(k:number)=>{
  const inset=(STAIRS-1-k)*STEP_W;
  const top=floorY+(k+1)*STEP_H;
  const h=top-floorY;
  const y=floorY+h/2;
  const innerW=w-2*inset,innerD=d-2*inset;
  const long=inset+STEP_W/2;
  c.box(cx,y,cz-halfD+long,innerW,h,STEP_W,granite,true,true).name=`sunken-plaza-step-${k}-north`;
  c.box(cx,y,cz+halfD-long,innerW,h,STEP_W,granite,true,true).name=`sunken-plaza-step-${k}-south`;
  const sideD=innerD-2*STEP_W;
  c.box(cx-halfW+long,y,cz,STEP_W,h,sideD,granite,true,true).name=`sunken-plaza-step-${k}-west`;
  c.box(cx+halfW-long,y,cz,STEP_W,h,sideD,granite,true,true).name=`sunken-plaza-step-${k}-east`;
  // A pale nosing strip on the top ring reads as the rim coping seen in the photos.
  if(k===STAIRS-1)c.batch(cx,deck+.02,cz-halfD+long,innerW,.03,STEP_W+.03,coping);
  if(k===STAIRS-1)c.batch(cx,deck+.02,cz+halfD-long,innerW,.03,STEP_W+.03,coping);
  if(k===STAIRS-1)c.batch(cx-halfW+long,deck+.02,cz,STEP_W+.03,.03,sideD,coping);
  if(k===STAIRS-1)c.batch(cx+halfW-long,deck+.02,cz,STEP_W+.03,.03,sideD,coping);
 };
 for(let k=0;k<STAIRS;k++)ring(k);

 // Two courtyard trees stand in the deepest part, clear of the step rings.
 const innerW=w-2*STAIRS*STEP_W,innerD=d-2*STAIRS*STEP_W;
 if(innerW>5&&innerD>4){
  buildTrees(c,[
   {x:cx-innerW/2+1.1,z:cz+innerD/2-1.1,y:floorY,species:'ornamental',s:.86,seed:8801},
   {x:cx+innerW/2-1.1,z:cz+innerD/2-1.1,y:floorY,species:'ornamental',s:.78,seed:8802,autumn:true}
  ]);
  for(const sx of [-1,1])c.batch(cx+sx*(innerW/2-1.1),floorY+.09,cz+innerD/2-1.1,2.4,.18,2.4,dark);
 }

 const bench=(bx:number,bz:number,ry:number)=>{
  c.box(bx,floorY+.45,bz,2.6,.1,.52,c.mat('#8a6b4a'),true,true,ry).name='sunken-plaza-bench';
  c.box(bx,floorY+.24,bz,2.4,.1,.1,steel,false,true,ry);
  c.box(bx,floorY+.24,bz-.42,2.4,.3,.1,c.mat('#5d5947'),true,true,ry);
 };
 const benchZ=cz+innerD/2-.9;
 bench(cx-2.9,benchZ,0);
 bench(cx+2.9,benchZ,0);
 bench(cx-2.9,cz-innerD/2+.9,Math.PI);
 bench(cx+2.9,cz-innerD/2+.9,Math.PI);

 // Bollard lights sit on the floor beside the inner edge, not on the treads.
 for(const [lx,lz] of [[cx-innerW/2+.5,cz-innerD/2+.5],[cx+innerW/2-.5,cz-innerD/2+.5],[cx-innerW/2+.5,cz+innerD/2-.5],[cx+innerW/2-.5,cz+innerD/2-.5]]){
  c.box(lx,floorY+.55,lz,.16,1.1,.16,steel,true);
  c.box(lx,floorY+1.16,lz,.22,.12,.22,new THREE.MeshStandardMaterial({color:'#ffe2b0',emissive:'#ffc887',emissiveIntensity:1.6}),false,true).name='sunken-plaza-lamp';
 }

 // The name is set into the paving like an incised floor plaque, so it reads from
 // the street instead of hanging in mid air above the sunken floor.
 const plaque=c.sign('下沉广场',cx,floorY+.03,cz+innerD/2-1.6,3.2,.8,'#4a504a','transparent',0);
 plaque.rotation.x=-Math.PI/2;
}

/** 明德楼西端的竖向堆叠凸窗盒：照片里那个深灰"抽屉"角楼。 */
export function buildMingdeWestBays(c:Campus){
 const charcoal=speckledStone('#3f4744',10,3);
 const pane=new THREE.MeshStandardMaterial({color:'#3d5b68',metalness:.5,roughness:.18,envMapIntensity:1.2});
 const faceX=-77.4;
 for(let i=0;i<4;i++){
  const y=6.6+i*3.5;
  c.box(faceX-.55,y,-134.5,1.1,2.7,4.2,charcoal,true,true).name='mingde-west-bay-'+i;
  c.box(faceX-.02,y,-134.5,.06,2.2,3.5,pane,false,true);
 }
 c.box(faceX-.12,4.9,-134.5,.08,0.5,4.6,charcoal,false,true);
}

/**
 * 下沉广场的大屏幕。广场四面都是五级环阶，南侧不再设台子，从四周都能
 * 看见下沉的院子和台阶；校训墙立在广场南侧的开阔铺装上、面向校园主路。
 */
export function buildPlazaSouth(c:Campus){
 const steelDark=new THREE.MeshStandardMaterial({color:'#2d3134',metalness:.4,roughness:.5});
 const fascia=c.mat('#242a2e');

 // 大屏幕：下沉广场南侧，屏面朝东（对着广场与跑道之间的人流）
 const screenMat=new THREE.MeshStandardMaterial({color:'#1b2530',metalness:.35,roughness:.32,envMapIntensity:1.4});
 const frameMat=new THREE.MeshStandardMaterial({color:'#c8ccc4',metalness:.55,roughness:.35});
 const sx=-91.5,sz=-121.5,gh=6.2,gw=9.6,gp=5.4,RY=Math.PI/2;
 const place=(dx:number,dy:number,dz:number,w:number,h:number,d:number,material:THREE.Material,collision=false,shadow=true,name?:string)=>{
  const mesh=c.box(sx+dz,dy,sz-dx,w,h,d,material,collision,shadow,RY);
  if(name)mesh.name=name;
  return mesh;
 };
 // 单柱桅杆：整块屏幕只靠当中一根柱子撑住（以前是左右两根，看着像钢结构门框）
 place(0,gh/2,.55,.78,gh,.78,steelDark,true,true,'plaza-screen-post');
 place(0,.18,.55,1.9,.36,1.9,c.mat('#9e9f95'),true,true,'plaza-screen-foot');
 place(0,gh+.16,-.5,.5,.34,2.6,steelDark,false,true,'plaza-screen-arm');
 place(0,gh+gp/2-.5,.3,gw,gp,.5,fascia,true,true,'plaza-screen-body');
 place(0,gh+gp/2-.5,.02,gw-.5,gp-.5,.1,screenMat,false,true,'plaza-screen-face');
 place(0,gh+gp/2-.5,-.06,gw-.34,gp-.34,.06,frameMat,false,false,'plaza-screen-bezel');
 place(0,gh-.62,.3,gw+.6,.18,.7,frameMat,false,true,'plaza-screen-sill');
}
