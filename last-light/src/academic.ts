import * as THREE from 'three';
import type {Campus,Landmark} from './world.ts';
import {LocalSite,FRONT,glass,stairs,railing} from './architecture.ts';
import {rampDeck,railAlong} from './model-details.ts';
import {buildZhizhenNorth} from './zhizhen-north.ts';

/** World-space brick courses keep the same scale on narrow piers and long walls. */
export function campusBrick(c:Campus,color='#ffffff'){
 const map=c.texture('brick');map.repeat.set(1,1);
 const material=new THREE.MeshStandardMaterial({map,color,roughness:.94});
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 brickPosition; varying vec3 brickNormal;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec4 brickWorld = vec4(transformed, 1.0);
   vec3 brickN = normal;
   #ifdef USE_INSTANCING
    brickWorld = instanceMatrix * brickWorld;
    brickN = mat3(instanceMatrix) * brickN;
   #endif
   brickPosition = (modelMatrix * brickWorld).xyz;
   brickNormal = normalize(mat3(modelMatrix) * brickN);`);
  shader.fragmentShader='varying vec3 brickPosition; varying vec3 brickNormal;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
   `vec2 campusBrickUV = vec2(abs(brickNormal.z) > abs(brickNormal.x) ? brickPosition.x : brickPosition.z, brickPosition.y) * vec2(.38,.82);\n`+
   THREE.ShaderChunk.map_fragment.replaceAll('vMapUv','campusBrickUV'));
 };
 material.customProgramCacheKey=()=> 'campus-brick-world-v1';
 return material;
}

/** Actual masonry between recessed windows, with sills, jambs and metal frames. */
function brickElevation(s:LocalSite,w:number,h:number,brick:THREE.Material,entryWidth=0,ribbon?:number,entryCenter=0){
 const c=s.c,frame=c.mat('#394c50',.38),sill=c.mat('#92796b'),pane=glass(c,'#496872');
 // Match the masonry skin. Leave the authored entrance recess open at ground level.
 const panel=(left:number,right:number,bottom:number,top:number)=>{
  if(right<=left||top<=bottom)return;
  const p=s.point((left+right)/2,0);
  c.collider(p.x,s.y0+(bottom+top)/2,p.z,right-left,top-bottom,.78,s.angle);
 };
 if(entryWidth){
  panel(-w/2,entryCenter-entryWidth/2,0,h);panel(entryCenter+entryWidth/2,w/2,0,h);
  panel(entryCenter-entryWidth/2,entryCenter+entryWidth/2,3.65,h);
 }else panel(-w/2,w/2,0,h);
 const pitch=1.95,count=Math.floor((w-3)/pitch),start=-(count-1)*pitch/2,opening=.9;
 s.batch(0,.375,0,w,.75,.78,c.mat('#726c62'));
 for(let floor=0;floor<Math.floor(h/3.65);floor++){
  const y=.6+floor*3.65;
  if(ribbon===undefined)s.batch(0,y+3.05,0,w,1.2,.9,brick);
  else{
   const left=ribbon-3.1+w/2,right=w/2-ribbon-3.1;
   if(left>0)s.batch(-w/2+left/2,y+3.05,0,left,1.2,.9,brick);
   if(right>0)s.batch(w/2-right/2,y+3.05,0,right,1.2,.9,brick);
  }
  for(let i=0;i<count;i++){
   const x=start+i*pitch;
   if((floor===0&&entryWidth>0&&Math.abs(x-entryCenter)<entryWidth/2+1)||(ribbon!==undefined&&Math.abs(x-ribbon)<3.6))continue;
   s.batch(x,y+1.25,-.38,opening,2.5,.12,pane);
   for(const side of [-1,1])s.batch(x+side*(opening/2+.07),y+1.25,-.25,.08,2.6,.15,frame);
   s.batch(x,y+1.5,-.25,opening,.05,.15,frame);
   s.batch(x,y-.03,.03,1.02,.13,1.05,sill);
   s.batch(x+pitch/2,y+1.25,0,pitch-opening,2.5,.92,brick);
  }
  for(const side of [-1,1])s.batch(side*(w/2-.85),y+1.25,0,1.7,2.5,.95,brick);
 }
 s.batch(0,h-.25,0,w,.65,1.0,brick);
 if(ribbon!==undefined){
  s.box(ribbon,h/2,-.43,5.6,h-1.9,.12,pane);
  for(let x=-2.8;x<=2.8;x+=.93)s.batch(ribbon+x,h/2,-.28,.065,h-1.9,.16,frame);
  for(let y=1;y<h-.7;y+=1.85)s.batch(ribbon,y,-.27,5.65,.065,.18,frame);
  for(const side of [-1,1])s.batch(ribbon+side*3.1,h/2,0,.55,h,.95,brick);
 }
}

/** Paired doors in a deep vestibule; handles, transoms and a soffit are modeled. */
function entrance(s:LocalSite,width:number,brick:THREE.Material,name:string,english:string,id:string){
 const c=s.c,frame=c.mat('#263a3d',.3),steel=c.mat('#a4b1ad',.28),pane=glass(c,'#3e626c');
 const lift=s.y0,ph=lift>0?lift:.75;
 const g=new LocalSite(c,s.x,s.z,s.angle);
 s.box(0,2.25,-1.05,width,3.9,.15,pane,true).name=id;
 // 抬高的门厅平台：与建筑垫高同高，正面若干级台阶上来，前沿一圈金属竖鳍裙板。
 g.box(0,ph/2,-.1,width+2.2,ph,2.4,c.mat('#a8a69a'),true);
 g.batch(0,ph+.03,-.1,width+2.4,.06,2.5,c.mat('#c6c4b7'));
 const stepCount=Math.max(3,Math.round(ph/.15));
 stairs(g,width+1,1.325+(stepCount-1)*.42,stepCount,.15,.42);
 for(let x=-width/2-1;x<=width/2+1.02;x+=.09)g.batch(x,ph/2,1.14,.022,ph,.03,steel);
 s.batch(0,4.35,.1,width+1,.45,3.5,brick);
 s.batch(0,4.08,.12,width,.08,3.35,c.mat('#343e3e'));
 for(const side of [-1,1])s.box(side*(width/2+.35),2.2,-.15,.7,4.4,2.1,brick,true);
 for(let x=-width/2;x<=width/2+.05;x+=1.35){
  s.batch(x,2.25,-.92,.07,3.9,.18,frame);
  if(x<width/2-.3){s.batch(x+.64,3.1,-.91,1.28,.08,.18,frame);s.batch(x+.64,.64,-.91,1.28,.09,.18,steel);s.batch(x+1.1,1.8,-.77,.045,1.0,.06,steel);for(const y of [1.32,2.28])s.batch(x+1.1,y,-.85,.045,.04,.18,steel);}
 }
 s.batch(0,1.55,-.88,width,.035,.04,steel);
 for(const x of [-width*.3,0,width*.3])s.batch(x,4.01,.3,.32,.035,.32,c.mat('#e2dfc9'));

 // Sign to the right of the recessed door, as on the A/C reference photographs.
 if(name){s.batch(width/2+5.1,2.2,.12,9.6,4.1,.8,brick);s.sign(name,width/2+5.1,3.4,.56,8.4,1.08,'#e3dfcd').name=`${id}-sign`;}
 if(english)s.sign(english,width/2+5.1,2.6,.57,8.6,.36,'#e3dfcd');
 // 右侧坡道：由平台标高斜下到地面，栏杆与金属裙板跟着坡度倾斜。
 if(!id.includes('south-door'))return;
 const rampZ=1.7,rampX0=width/2+1.08,rampRun=9.6;
 const ra=g.point(rampX0,rampZ),rb=g.point(rampX0+rampRun,rampZ);
 const bed=[new THREE.Vector3(ra.x,ph,ra.z),new THREE.Vector3(rb.x,0,rb.z)];
 rampDeck(c,`${id}-side-ramp`,bed,1.9,c.mat('#93968d'));
 railAlong(c,bed,1.86);
 for(let i=0;i<=46;i++){
  const t=i/46;g.batch(rampX0+t*rampRun,ph*(1-t)+.4,rampZ+1.02,.022,.8,.03,steel);
 }
 // 平台的裙板：与坡道同一套竖鳍
 for(let x=-width/2-1;x<=rampX0;x+=.09)s.batch(x,ph/2,1.14,.022,ph,.03,steel);
}

function roof(s:LocalSite,w:number,d:number,h:number,brick:THREE.Material){
 const c=s.c,grey=c.mat('#a4aba6');s.batch(0,h+.1,0,w,.2,d,grey);
 for(const side of [-1,1]){s.batch(0,h+.4,side*(d/2-.15),w,.65,.3,brick);s.batch(side*(w/2-.15),h+.4,0,.3,.65,d,brick);}
 for(let x=-w/2+7;x<w/2-2;x+=14){s.batch(x,h+.85,0,4.1,1.5,3.1,grey);s.batch(x,h+1.65,0,4.4,.13,3.3,c.mat('#d0d3cb'));for(let k=0;k<5;k++)s.batch(x-1.6+k*.7,h+.8,1.57,.4,.75,.03,c.mat('#5c6866'));}
}

export function buildZhizhen(c:Campus,b:Landmark){
 const isC=b.name.includes('C 座'),isA=b.name.includes('A 座');
 const angle=isC?FRONT.north:FRONT.south,brick=campusBrick(c),lift=isC?0:.9;
 const site=new LocalSite(c,b.x,b.z,angle,lift);
 // A/B 座整体垫高：0.9 m 石材基座，立面从基座顶起步。
 if(lift>0)c.box(b.x,lift/2,b.z,b.w-1.6,lift,b.d-2.8,c.mat('#8f9189'),true).name=`zhizhen-plinth-${isA?'a':'b'}`;
 site.box(0,b.h/2,0,b.w-1.6,b.h,b.d-2.8,brick,true);
 for(const side of [-1,1]){
  const p=site.point(0,side*b.d/2);
  // C 座北面另有一套专门的做法（玻璃竖条 + 狭缝窗 + 院名牌 + 玻璃附楼），见 zhizhen-north.ts。
  if(!(isC&&side>0))brickElevation(new LocalSite(c,p.x,p.z,angle+(side<0?Math.PI:0),lift),b.w,b.h,brick,side>0?12:0,side>0?b.w*.23:undefined,-b.w*.16);
  const q=site.point(side*b.w/2,0);brickElevation(new LocalSite(c,q.x,q.z,angle+side*Math.PI/2,lift),b.d,b.h,brick);
 }
 if(isC){buildZhizhenNorth(c,b);roof(site,b.w,b.d,b.h,brick);return;}
 const p=site.point(-b.w*.16,b.d/2),entry=new LocalSite(c,p.x,p.z,angle,lift);
 // A/B 座南面沿用通用入口做法。
 entrance(entry,9,brick,isA?'文法学院':'外语学院',isA?'SCHOOL OF HUMANITIES AND LAW':'SCHOOL OF FOREIGN LANGUAGES',isA?'humanities-south-door':'languages-south-door');
 roof(site,b.w,b.d,b.h,brick);
}

export function buildWencui(c:Campus,b:Landmark){
 const brick=campusBrick(c),site=new LocalSite(c,b.x,b.z),{w,d,h}=b;
 // Four wings around an open courtyard, not a solid block.
 for(const side of [-1,1]){
  c.box(b.x+side*(w/2-6),h/2,b.z,9.2,h,d-2.8,brick,true);
  c.box(b.x,h/2,b.z+side*(d/2-6),w-23,h,10.4,brick,true);
  brickElevation(new LocalSite(c,b.x,b.z+side*d/2,side>0?0:Math.PI),w,h,brick);
  brickElevation(new LocalSite(c,b.x+side*w/2,b.z,side*Math.PI/2),d,h,brick,side>0?36:0,side>0?-d/2+8:undefined,3);
  brickElevation(new LocalSite(c,b.x,b.z+side*(d/2-11.2),side>0?Math.PI:0),w-23,h,brick);
  brickElevation(new LocalSite(c,b.x+side*(w/2-11.2),b.z,side<0?Math.PI/2:-Math.PI/2),d-23,h,brick);
 }
 // Long entrance canopy on the east side, facing the landscaped campus axis.
 const east=new LocalSite(c,b.x+w/2,b.z,FRONT.east);
 east.box(3,4.3,1.1,36,.9,4.2,brick);east.batch(3,4.82,1.1,36.3,.12,4.35,c.mat('#7e8b8c'));
 for(const u of [-10,1,12]){
  const p=east.point(u,0),door=new LocalSite(c,p.x,p.z,FRONT.east);
  entrance(door,7.4,brick,'','','wencui-east-door-'+u);
 }
 for(const u of [-15.8,-4.5,6.5,20.4])east.box(u,2.0,.5,.7,4,2.4,brick,true);
 east.sign('文 萃 楼',12,4.4,3.23,7,.65,'#eee6cf');
 east.sign('教育学院',-23,3.0,.53,8,1.0,'#ded9c6').name='wencui-education-sign';
 // Individual roof wings leave the courtyard open from above.
 for(const side of [-1,1]){
  roof(new LocalSite(c,b.x+side*(w/2-6),b.z),12,d,h,brick);
  roof(new LocalSite(c,b.x,b.z+side*(d/2-6)),w-24,12,h,brick);
 }
 site.batch(0,.06,0,w-23,.08,d-23,c.mat('#a7aca0'));
}

export function buildQinmian(c:Campus,b:Landmark){
 const brick=campusBrick(c,'#b5aea6'),steel=c.mat('#87938c'),s=new LocalSite(c,b.x,b.z),{w,d,h}=b;
 // The rear occupied strip leaves a walkable, deep two-storey colonnade.
 s.box(0,h/2,-2.3,w,h,d-4.6,brick,true).name='qinmian-rear-block';
 s.box(0,.3,d/2-1.4,w,.6,4.8,c.mat('#b0ada1'),true);
 for(let x=-w/2+.65;x<=w/2;x+=3.55){
  s.box(x,h/2,d/2,.95,h,1.25,brick,true);
  s.batch(x+1.75,2.1,d/2-3.65,2.5,3.5,.12,glass(c));
  s.batch(x+1.75,6.7,d/2-3.65,2.5,3.4,.12,glass(c));
  s.batch(x+1.75,2.1,d/2-3.53,.065,3.5,.08,steel);
  s.batch(x+1.75,3.9,d/2-2.6,2.5,.25,2.2,c.mat('#8b8c81'));
  for(let yy=5.2;yy<=6;yy+=.4)s.batch(x+1.75,yy,d/2-.45,2.6,.04,.05,steel);
 }
 for(const y of [4.3,h-.45])s.box(0,y,d/2,w,.9,1.3,brick);
 const entry=new LocalSite(c,b.x,b.z+d/2);stairs(entry,w,3.8,4,.15,.48);
 for(const x of [-w/2+1,w/2-1]){const p=s.point(x,d/2-1.1);railing(new LocalSite(c,p.x,p.z,Math.PI/2),0,0,4.5,1.5);}
 s.batch(w/2-.45,6.9,d/2+.69,1.6,4,.16,c.mat('#b4b6a0'));
 for(const [i,ch] of Array.from('勤勉楼').entries())s.sign(ch,w/2-.45,8.2-i*1.15,d/2+.8,1.2,1.0,'#38473d').name=i===0?'qinmian-name':'qinmian-name-'+i;
 // Commercial shutters and sign panels; no invented tenant names.
 for(let x=-w/2+5;x<w/2-6;x+=14){s.batch(x,3.35,d/2-3.4,8.6,.65,.12,c.mat('#bec6b9'));for(let y=.6;y<2.9;y+=.16)s.batch(x,y,d/2-3.46,3.0,.08,.04,c.mat('#7d8c86'));}
 for(let x=-w/2+8;x<w/2;x+=19)s.batch(x,h/2,d/2+.72,.11,h,.13,c.mat('#b1b8a9'));
 roof(s,w,d,h,brick);
}
