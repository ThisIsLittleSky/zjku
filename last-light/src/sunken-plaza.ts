import * as THREE from 'three';
import {Campus} from './world.ts';
import {speckledStone} from './model-details.ts';

/**
 * 明德楼正西侧的下沉广场：一块真正低于铺装 1.6 m 的庭院。
 * 西、北、东三面各有一组台阶上到地面，南面是整幅挡墙，挡墙外侧再往南就是校训墙。
 */
export const SUNKEN={x:-91,z:-140,w:24,d:17,depth:1.6,deck:.145};

const STEP_W=.34,STEP_H=.2,STAIRS=Math.round(1.6/STEP_H);

export function buildSunkenPlaza(c:Campus){
 const {x:cx,z:cz,w,d,depth,deck}=SUNKEN;
 const floorY=deck-depth;
 const halfW=w/2,halfD=d/2;
 const granite=speckledStone('#c9c7bc',18,3);
 const dark=speckledStone('#6e7268',14,4);
 const coping=c.mat('#d8d6ca');
 const steel=new THREE.MeshStandardMaterial({color:'#c3c9c2',metalness:.7,roughness:.28,envMapIntensity:1.1});
 const t=.42;

 // Basin floor: 1.6 x 3.2 m slabs in running bond.
 const slabMap=c.texture('pavement').clone();
 slabMap.wrapS=slabMap.wrapT=THREE.RepeatWrapping;
 slabMap.repeat.set(w/6.4,d/6.4);
 slabMap.needsUpdate=true;
 const floorMat=new THREE.MeshStandardMaterial({map:slabMap,color:'#cfcec4',roughness:.9});
 c.box(cx,floorY-.06,cz,w,.12,d,floorMat,true,true).name='sunken-plaza-floor';
 for(let z=-halfD+1.6;z<halfD;z+=1.6)c.batch(cx,floorY+.003,cz+z,w-.04,.012,.045,dark);
 for(let x=-halfW+.02;x<halfW;x+=3.2)c.batch(cx+x,floorY+.004,cz,.05,.012,d-.04,dark);

 const wallRise=depth+.05;
 const wall=(sx:number,sz:number,ww:number,dd:number,name:string)=>{
  c.box(sx,floorY+wallRise/2,sz,ww,wallRise,dd,granite,true).name=name;
  c.batch(sx,deck+.035,sz,ww+.26,.19,dd+.26,coping);
 };

 // A flight of steps that climbs from the basin floor up to the deck.
 // `side` picks which edge it hugs; the flight always descends inward.
 const flight=(side:'west'|'east'|'north',span:number,at:number,name:string)=>{
  for(let i=0;i<STAIRS;i++){
   const y=floorY+(i+1)*STEP_H-STEP_H/2;
   const drop=i*STEP_W+STEP_W/2;
   if(side==='west'){
    const x=cx-halfW+t+drop;
    c.box(x,y,cz+at,STEP_W,STEP_H,span,granite,true).name=`${name}-${i}`;
    c.batch(x,y+STEP_H/2+.004,cz+at,.05,.014,span,coping);
   }else if(side==='east'){
    const x=cx+halfW-t-drop;
    c.box(x,y,cz+at,STEP_W,STEP_H,span,granite,true).name=`${name}-${i}`;
    c.batch(x,y+STEP_H/2+.004,cz+at,.05,.014,span,coping);
   }else{
    const z=cz-halfD+t+drop;
    c.box(cx+at,y,z,span,STEP_H,STEP_W,granite,true).name=`${name}-${i}`;
    c.batch(cx+at,y+STEP_H/2+.004,z,span,.014,.05,coping);
   }
  }
 };

 // South face is a solid wall; west, north and east all have stairs.
 wall(cx,cz+halfD-t/2,w,t,'sunken-plaza-wall-south');
 flight('west',7.4,0,'sunken-plaza-step-west');
 flight('east',7.4,0,'sunken-plaza-step-east');
 flight('north',9.2,0,'sunken-plaza-step-north');

 // Wall stubs beside each flight, so the coping reads continuously.
 wall(cx-halfW+t/2,cz-halfD+t/2,t,d-2*t,'sunken-plaza-wall-west');
 wall(cx+halfW-t/2,cz-halfD+t/2,t,d-2*t,'sunken-plaza-wall-east');

 // Handrails: two per flight, following the slope.
 const rail=(x0:number,z0:number,x1:number,z1:number,y0:number,y1:number)=>{
  const segs=8;
  for(let i=0;i<segs;i++){
   const a=i/segs,b=(i+1)/segs;
   const ax=x0+(x1-x0)*a,az=z0+(z1-z0)*a,bx=x0+(x1-x0)*b,bz=z0+(z1-z0)*b;
   const ay=y0+(y1-y0)*a,by=y0+(y1-y0)*b;
   const len=Math.hypot(bx-ax,bz-az)+.05;
   const ang=Math.atan2(bx-ax,bz-az);
   for(const lift of [.34,.7,1.04]){
    const bar=c.box((ax+bx)/2,(ay+by)/2+lift,(az+bz)/2,.05,.05,len,steel,false,true,ang);
    bar.name='sunken-plaza-rail';
   }
   c.batch(bx,by+.55,bz,.07,1.1,.07,steel);
  }
 };
 const runX=STAIRS*STEP_W;
 // West and east flights: rails on both sides of each flight.
 for(const side of [-1,1]){
  const xEdge=side<0?cx-halfW+t:cx+halfW-t;
  const xIn=side<0?xEdge+runX:xEdge-runX;
  for(const zz of [-3.7,3.7]){
   rail(xEdge,cz+zz,xIn,cz+zz,deck,floorY);
  }
 }
 // North flight: rails along the two long edges.
 for(const xx of [-4.6,4.6]){
  rail(cx+xx,cz-halfD+t,cx+xx,cz-halfD+t+runX,deck,floorY);
 }

 // Tree pits, benches against the south wall, bollard lights.
 const pit=(px:number,pz:number)=>{
  c.batch(px,floorY+.09,pz,2.4,.18,2.4,dark);
  c.batch(px,floorY+.19,pz,2.0,.06,2.0,c.mat('#5b4a38'));
  const trunk=c.box(px,floorY+2.1,pz,.22,3.6,.22,c.mat('#b9a893'),true);
  trunk.name='sunken-plaza-trunk';
  const crownGeo=new THREE.IcosahedronGeometry(1,1),leaves=c.mat('#7f9350');
  for(let i=0;i<7;i++){
   const a=i*1.1,r=.6+((i*37)%13)/20;
   const crown=new THREE.Mesh(crownGeo,leaves);
   crown.scale.set(.72,.6,.72);
   crown.position.set(px+Math.cos(a)*r,floorY+3.7+((i*29)%11)/18,pz+Math.sin(a)*r);
   crown.castShadow=true;crown.receiveShadow=true;crown.name='sunken-plaza-crown';c.scene.add(crown);
  }
 };
 pit(cx-halfW+4.2,cz+halfD-4.2);
 pit(cx+halfW-4.2,cz+halfD-4.2);

 const bench=(bx:number,bz:number,ry:number)=>{
  c.box(bx,floorY+.45,bz,2.6,.1,.52,c.mat('#8a6b4a'),true,true,ry).name='sunken-plaza-bench';
  c.box(bx,floorY+.24,bz,2.4,.1,.1,steel,false,true,ry);
 };
 bench(cx-2.6,cz+halfD-1.7,0);
 bench(cx+2.6,cz+halfD-1.7,0);

 for(const [lx,lz] of [[cx-halfW+1.6,cz],[cx+halfW-1.6,cz],[cx,cz+halfD-1.6]]){
  c.box(lx,floorY+.55,lz,.16,1.1,.16,steel,true);
  c.box(lx,floorY+1.16,lz,.22,.12,.22,new THREE.MeshStandardMaterial({color:'#ffe2b0',emissive:'#ffc887',emissiveIntensity:1.6}),false,true).name='sunken-plaza-lamp';
 }

 c.sign('下沉广场',cx,floorY+1.2,cz+halfD-t-.06,3.6,.62,'#c9c8bd','transparent',Math.PI);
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
 * 下沉广场南侧的舞台、舞台后直通操场的路，以及路南侧的大屏幕。
 * 校训墙夹在广场南挡墙与舞台之间。
 */
export function buildPlazaSouth(c:Campus){
 const deck=.145;
 const asphalt=new THREE.MeshStandardMaterial({color:'#4a4e52',roughness:.95});
 const kerbMat=c.mat('#b8b6ab');
 const steelDark=new THREE.MeshStandardMaterial({color:'#2d3134',metalness:.4,roughness:.5});
 const fascia=c.mat('#242a2e');

 // 舞台：14 x 5.4 m 台面，高 0.75 m，背板朝南
 const sx=-91,sz=-121,sw=14,sd=5.4,sh=.75;
 c.box(sx,sh/2,sz,sw,sh,sd,speckledStone('#c4c2b6',16,3),true,true).name='plaza-stage';
 c.box(sx,sh+.03,sz,sw-.5,.06,sd-.5,c.mat('#6a5f4c'),true,false).name='plaza-stage-deck';
 for(let i=0;i<3;i++)c.box(sx,sh-(i+1)*.25+.125,sz-sd/2-.34*(i+1),6,.25,.34,kerbMat,true,true).name='plaza-stage-step-'+i;
 // A low open-air platform: four slim posts carry a lighting truss, no back wall,
 // so the motto wall and the sunken plaza stay visible from the road.
 for(const sx2 of [-1,1])for(const sz2 of [-1,1]){
  c.box(sx+sx2*(sw/2-.7),sh+1.95,sz+sz2*(sd/2-.6),.16,3.9,.16,steelDark,true,true).name='plaza-stage-post';
 }
 c.box(sx,sh+4.0,sz+sd/2-.6,sw-.6,.22,.26,steelDark,false,true).name='plaza-stage-truss';
 c.box(sx,sh+4.0,sz-sd/2+.6,sw-.6,.22,.26,steelDark,false,true).name='plaza-stage-truss-front';
 for(const side of [-1,1])c.box(sx+side*(sw/2-.7),sh+4.0,sz,.22,.26,sd-1.2,steelDark,false,true).name='plaza-stage-truss-side';
 for(let i=0;i<4;i++){
  const lx=sx-4.2+i*2.8;
  c.box(lx,sh+3.8,sz+sd/2-.66,.26,.3,.3,steelDark,false,true);
  c.box(lx,sh+3.56,sz+sd/2-.66,.22,.1,.22,new THREE.MeshStandardMaterial({color:'#ffe9c0',emissive:'#ffcf87',emissiveIntensity:1.8}),false,true).name='plaza-stage-light';
 }

 // 路：舞台后方向西直通操场，西端接 x=-112 主路
 const roadZ=-113,roadW=8,roadX0=-118.5,roadX1=-64;
 const rw=roadX1-roadX0,rcx=(roadX0+roadX1)/2;
 c.box(rcx,-.03,roadZ,rw,.1,roadW,asphalt,true,false).name='plaza-stage-road';
 for(const side of [-1,1])c.batch(rcx,deck-.085,roadZ+side*(roadW/2-.17),rw,.17,.34,kerbMat);
 for(let x=roadX0+3;x<roadX1-2;x+=4)c.batch(x,.028,roadZ,1.8,.01,.12,c.mat('#d8d8cc'));

 // 大屏幕：路南侧，两根钢柱 + 9.6 x 5.4 m 屏体
 const gx=-84,gz=-101,gh=6.2,gw=9.6,gp=5.4;
 const screen=new THREE.MeshStandardMaterial({color:'#1b2530',metalness:.35,roughness:.32,envMapIntensity:1.4});
 const frameMat=new THREE.MeshStandardMaterial({color:'#c8ccc4',metalness:.55,roughness:.35});
 for(const side of [-1,1]){
  c.box(gx+side*(gw/2-1.1),gh/2,gz+.55,.62,gh,.62,steelDark,true,true).name='plaza-screen-post';
  c.box(gx+side*(gw/2-1.1),.18,gz+.55,1.5,.36,1.5,c.mat('#9e9f95'),true,true);
 }
 c.box(gx,gh+gp/2-.5,gz+.3,gw,gp,.5,fascia,true,true).name='plaza-screen-body';
 c.box(gx,gh+gp/2-.5,gz+.02,gw-.5,gp-.5,.1,screen,false,true).name='plaza-screen-face';
 c.box(gx,gh+gp/2-.5,gz-.06,gw-.34,gp-.34,.06,frameMat,false,false).name='plaza-screen-bezel';
 c.box(gx,gh-.62,gz+.3,gw+.6,.18,.7,frameMat,false,true).name='plaza-screen-sill';
}
