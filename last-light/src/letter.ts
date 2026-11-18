import * as THREE from 'three';

/**
 * 录取通知书正面（按 `image/录取通知书.png` 逐元素重绘）。
 *
 * 版面（横向 1.42:1，与实拍一致）：
 *  - 米白卡纸底
 *  - 左上：橙色衬线 ACCEPTANCE LETTER（大字距）
 *  - 中上：深蓝粗体「张家口学院录取通知书」+ 深蓝衬线 ZHANGJIAKOU UNIVERSITY
 *  - 右下：深蓝斜切色块，内含明德楼窗带白线稿与「明德楼 / MING DE BUILDING」
 *  - 左下：一道橙色提笔笔触
 *  - 中下：圆形校徽（弧排校名 + 书本楼宇）
 *
 * 画布 1536×1080，纹理按 SRGB 上屏。
 */
const emblemImage=new Image();
emblemImage.src='/references/emblem.png';

export function letterTexture(){
 const w=1536,h=1080,canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const g=canvas.getContext('2d')!;

 // ---------- 卡纸底 ----------
 g.fillStyle='#f8f7f2';g.fillRect(0,0,w,h);
 for(let i=0;i<2600;i++){
  const x=Math.random()*w,y=Math.random()*h;
  g.fillStyle=`rgba(120,116,104,${.010+Math.random()*.016})`;
  g.fillRect(x,y,1+Math.random()*7,1);
 }

 // ---------- 右下深蓝斜切块 ----------
 const wedgePath=()=>{
  g.beginPath();
  g.moveTo(w,h*.44);g.lineTo(w,h);g.lineTo(w*.298,h);g.closePath();
 };
 const wedge=g.createLinearGradient(w*.28,h*.98,w*.98,h*.42);
 wedge.addColorStop(0,'#123258');wedge.addColorStop(.55,'#173d68');wedge.addColorStop(1,'#1d4877');
 wedgePath();g.fillStyle=wedge;g.fill();

 // 斜块内的明德楼：横向窗带 + 竖向窗棂 + 屋顶线，全部裁在斜块里
 g.save();wedgePath();g.clip();
 g.strokeStyle='rgba(214,229,244,.30)';g.lineCap='butt';
 const bandTop=.50,bandBottom=1.06,rows=7;
 for(let r=0;r<rows;r++){
  const t=r/(rows-1);
  const y=h*(bandTop+(bandBottom-bandTop)*t);
  const x0=w*(.46+.20*t*t);
  g.lineWidth=1.3+t*.9;
  g.beginPath();g.moveTo(x0,y);g.lineTo(w*1.02,y);g.stroke();
  const cols=9+Math.round(t*7);
  g.lineWidth=1.0+t*.7;
  for(let i=0;i<=cols;i++){
   const x=x0+(w*1.02-x0)*(i/cols);
   g.beginPath();g.moveTo(x,y);g.lineTo(x,y-h*(.055+t*.026));g.stroke();
  }
 }
 // 屋顶与山墙的斜线，让线稿像一栋楼
 g.strokeStyle='rgba(214,229,244,.24)';g.lineWidth=2.4;
 g.beginPath();g.moveTo(w*.42,h*.505);g.lineTo(w*.66,h*.455);g.lineTo(w*1.02,h*.395);g.stroke();
 g.beginPath();g.moveTo(w*.335,h*1.02);g.lineTo(w*.335,h*.83);g.lineTo(w*.55,h*.83);g.stroke();
 g.restore();

 // 斜块里的楼名
 g.fillStyle='rgba(240,247,255,.92)';
 g.textAlign='right';
 g.font=`700 ${Math.round(h*.050)}px 'Microsoft YaHei','PingFang SC',sans-serif`;
 g.fillText('明德楼',w*.930,h*.918);
 g.font=`600 ${Math.round(h*.0205)}px 'Times New Roman',serif`;
 g.fillText('MING  DE  BUILDING',w*.930,h*.952);
 g.textAlign='left';

 // ---------- 左下橙色提笔（两头尖、中间粗） ----------
 const stroke=(pts:number[][],wMax:number)=>{
  const spine=new Path2D();
  spine.moveTo(pts[0][0],pts[0][1]);
  spine.bezierCurveTo(pts[1][0],pts[1][1],pts[2][0],pts[2][1],pts[3][0],pts[3][1]);
  // 用多段圆头填充模拟毛笔：沿曲线取样，半径按 sin 包络
  const curve=new THREE.CubicBezierCurve(
   new THREE.Vector2(pts[0][0],pts[0][1]),new THREE.Vector2(pts[1][0],pts[1][1]),
   new THREE.Vector2(pts[2][0],pts[2][1]),new THREE.Vector2(pts[3][0],pts[3][1]));
  g.fillStyle='#bf5c2b';
  const steps=90;
  for(let i=0;i<=steps;i++){
   const t=i/steps,pt=curve.getPoint(t);
   const r=wMax*.5*Math.sin(Math.PI*Math.pow(t,.72))*(.55+.45*Math.sin(Math.PI*t));
   g.beginPath();g.arc(pt.x,pt.y,Math.max(.8,r),0,Math.PI*2);g.fill();
  }
 };
 stroke([[w*.005,h*.845],[w*.075,h*.945],[w*.16,h*.70],[w*.215,h*.845]],h*.085);
 stroke([[w*.205,h*.838],[w*.30,h*.735],[w*.385,h*.775],[w*.455,h*.640]],h*.040);

 // ---------- 标题 ----------
 g.textAlign='left';
 g.textBaseline='alphabetic';
 const spaced=(text:string,x:number,y:number,gap:number)=>{
  let cx=x;
  for(const ch of text){g.fillText(ch,cx,y);cx+=g.measureText(ch).width+gap;}
 };
 g.fillStyle='#bd5730';
 g.font=`600 ${Math.round(h*.052)}px 'Times New Roman',Georgia,serif`;
 spaced('ACCEPTANCE LETTER',w*.095,h*.215,h*.017);

 g.fillStyle='#16375f';
 g.font=`800 ${Math.round(h*.104)}px 'Microsoft YaHei','PingFang SC',sans-serif`;
 g.fillText('张家口学院录取通知书',w*.092,h*.368);

 g.font=`600 ${Math.round(h*.046)}px 'Times New Roman',Georgia,serif`;
 spaced('ZHANGJIAKOU UNIVERSITY',w*.095,h*.464,h*.013);

 // ---------- 校徽 ----------
 // 直接用实拍图抠下来的圆徽（public/references/emblem.png，已做去灰雾与提纯调色）
 const cx=w*.514,cy=h*.680,r=h*.107;
 const stampEmblem=()=>{
  if(!emblemImage.complete||!emblemImage.naturalWidth)return false;
  g.save();
  g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.clip();
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  g.drawImage(emblemImage,cx-r,cy-r,r*2,r*2);
  g.restore();
  return true;
 };
 g.save();
 g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.fillStyle='#fbfbf7';g.fill();
 g.restore();
 stampEmblem();

 const texture=new THREE.CanvasTexture(canvas);
 if(!(emblemImage.complete&&emblemImage.naturalWidth)){
  emblemImage.addEventListener('load',()=>{stampEmblem();texture.needsUpdate=true;},{once:true});
 }
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=8;
 return texture;
}

/**
 * 一张极简环境反射贴图（等距圆柱），单独贴在通知书纸面上，
 * 让覆膜纸有随视角移动的高光，而不影响场景其它材质。
 */
export function paperEnvTexture(){
 const w=512,h=256,canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const g=canvas.getContext('2d')!;
 const sky=g.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,'#dfeaf7');
 sky.addColorStop(.45,'#f6f1e6');
 sky.addColorStop(.52,'#cfc7b6');
 sky.addColorStop(1,'#2b2b28');
 g.fillStyle=sky;g.fillRect(0,0,w,h);
 const sun=g.createRadialGradient(w*.30,h*.20,0,w*.30,h*.20,h*.42);
 sun.addColorStop(0,'#ffffff');
 sun.addColorStop(.18,'rgba(255,250,232,.85)');
 sun.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=sun;g.fillRect(0,0,w,h);
 const tex=new THREE.CanvasTexture(canvas);
 tex.mapping=THREE.EquirectangularReflectionMapping;
 tex.colorSpace=THREE.SRGBColorSpace;
 return tex;
}

/**
 * 覆膜纸的高光条：一张斜向的柔光带，用加色混合叠在纸面上，
 * 做出"纸面反光"的观感（不依赖环境贴图的强度）。
 */
export function glareTexture(){
 const s=256,canvas=document.createElement('canvas');
 canvas.width=s;canvas.height=s;
 const g=canvas.getContext('2d')!;
 g.clearRect(0,0,s,s);
 g.save();
 g.translate(s/2,s/2);g.rotate(-Math.PI*.16);g.translate(-s/2,-s/2);
 const band=g.createLinearGradient(0,-s*.2,0,s*.55);
 band.addColorStop(0,'rgba(255,255,255,0)');
 band.addColorStop(.34,'rgba(255,255,255,.30)');
 band.addColorStop(.5,'rgba(255,255,255,.52)');
 band.addColorStop(.66,'rgba(255,255,255,.30)');
 band.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=band;
 g.fillRect(-s*.4,-s*.2,s*1.9,s*1.2);
 g.restore();
 const spot=g.createRadialGradient(s*.62,s*.30,0,s*.62,s*.30,s*.5);
 spot.addColorStop(0,'rgba(255,255,255,.22)');
 spot.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=spot;g.fillRect(0,0,s,s);
 const tex=new THREE.CanvasTexture(canvas);
 tex.colorSpace=THREE.SRGBColorSpace;
 return tex;
}
