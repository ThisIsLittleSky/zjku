import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus,Landmark} from './world';
import {buildMingdeSouth} from './mingde-entrance.ts';

// North = -Z. Front normals are explicit so a sign, entrance and its stairs
// share one transform, rather than rotating only the text on a south facade.
export const FRONT = {south:0, west:-Math.PI/2, north:Math.PI, east:Math.PI/2};

export class LocalSite {
 readonly c:Campus;readonly x:number;readonly z:number;readonly angle:number;readonly y0:number;
 constructor(c:Campus,x:number,z:number,angle=0,y0=0){this.c=c;this.x=x;this.z=z;this.angle=angle;this.y0=y0;}
 point(x:number,z:number){return {x:this.x+x*Math.cos(this.angle)+z*Math.sin(this.angle),z:this.z-x*Math.sin(this.angle)+z*Math.cos(this.angle)};}
 box(x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material,collide=false){const p=this.point(x,z);return this.c.box(p.x,y+this.y0,p.z,w,h,d,mat,collide,true,this.angle);}
 batch(x:number,y:number,z:number,w:number,h:number,d:number,mat:THREE.Material){const p=this.point(x,z);this.c.batch(p.x,y+this.y0,p.z,w,h,d,mat,this.angle);}
 sign(text:string,x:number,y:number,z:number,w:number,h:number,color:string){const p=this.point(x,z);return this.c.sign(text,p.x,y+this.y0,p.z,w,h,color,'transparent',this.angle);}
 texture(map:THREE.Texture,x:number,y:number,z:number,w:number,h:number){const p=this.point(x,z);const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map,roughness:.8,polygonOffset:true,polygonOffsetFactor:-1}));mesh.position.set(p.x,y+this.y0,p.z);mesh.rotation.y=this.angle;this.c.scene.add(mesh);return mesh;}
}

function stone(c:Campus,color='#cdd0ca'){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d')!;
 ctx.fillStyle=color;ctx.fillRect(0,0,256,256);ctx.strokeStyle='#87928a35';ctx.lineWidth=1;
 for(let i=0;i<=256;i+=64){ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(256,i);ctx.stroke();}
 for(let y=0;y<256;y+=64){for(let x=(y%128?64:0);x<256;x+=128){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+64);ctx.stroke();}}
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(6,4);tex.anisotropy=8;
 return new THREE.MeshStandardMaterial({color:'#ffffff',map:tex,roughness:.82,bumpMap:tex,bumpScale:.015});
}

const glassCache=new WeakMap<Campus,Map<string,THREE.MeshStandardMaterial>>();
export function glass(c:Campus,color='#426273'){
 let cache=glassCache.get(c);if(!cache){cache=new Map();glassCache.set(c,cache);}
 if(!cache.has(color))cache.set(color,new THREE.MeshStandardMaterial({color,metalness:.48,roughness:.2,envMapIntensity:1.1}));
 return cache.get(color)!;
}

export function railing(s:LocalSite,x:number,z:number,width:number,y=1.1){
 const steel=s.c.mat('#798580',.35);
 const mid=s.point(x,z);
 // At balconies the rail is authored in building coordinates, with the deck just below its lower bar.
 s.c.collider(mid.x,s.y0+y-.5,mid.z,width,1,.08,s.angle);
 s.batch(x,y,z,width,.045,.045,steel);s.batch(x,y-.55,z,width,.035,.035,steel);
 for(let u=-width/2;u<=width/2;u+=1.2)s.batch(x+u,y/2,z,.045,y,.045,steel);
}

export function stairs(s:LocalSite,width:number,frontZ:number,count:number,rise=.15,tread=.4){
 const mat=s.c.mat('#9b9e95');
 for(let i=0;i<count;i++){const h=(i+1)*rise;s.box(0,h/2,frontZ-i*tread,width,h,tread+.03,mat,true);}
}

function rooftop(c:Campus,x:number,z:number,w:number,d:number,h:number){
 const roof=c.mat('#b6beb8'),edge=c.mat('#dedfd4'),equipment=c.mat('#939f9b');
 c.box(x,h+.08,z,w-.3,.16,d-.3,roof);
 for(const side of [-1,1]){c.batch(x,h+.55,z+side*(d/2-.2),w,.9,.35,edge);c.batch(x+side*(w/2-.2),h+.55,z,.35,.9,d,edge);}
 for(let i=0;i<3;i++){const xx=x+(i-1)*w*.27;c.box(xx,h+1.1,z,5.6,2.0,4.2,equipment);c.batch(xx,h+2.15,z,6,.14,4.5,edge);for(let j=0;j<6;j++)c.batch(xx-2+j*.8,h+1.2,z+2.12,.55,.7,.04,c.mat('#4d5c58'));}
}

// Four window bays share one repeating texture. Thick fins, floor bands and
// entrances still have depth; sub-pixel glazing bars use filtered texels.
const curtainGlass = new WeakMap<Campus, THREE.MeshStandardMaterial>();
function glazingStripMaterial(c:Campus) {
 let material = curtainGlass.get(c);
 if (material) return material;
 const canvas = document.createElement('canvas');
 canvas.width = 256; canvas.height = 128;
 const ctx = canvas.getContext('2d')!;
 const tones = ['#3d5b68','#5a7681','#35525d','#4b6b78'];
 tones.forEach((tone, i) => {
  const x = i*64;
  ctx.fillStyle = tone; ctx.fillRect(x,0,64,128);
  ctx.fillStyle = 'rgba(175,199,200,.12)'; ctx.fillRect(x,0,64,49);
  ctx.fillStyle = '#52676b'; ctx.fillRect(x+51,0,2,128);
  ctx.fillStyle = '#768886'; ctx.fillRect(x,73,64,2);
  ctx.fillStyle = '#344948'; ctx.fillRect(x+57,0,7,128);
 });
 const map = new THREE.CanvasTexture(canvas);
 map.wrapS = map.wrapT = THREE.RepeatWrapping;
 map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
 material = new THREE.MeshStandardMaterial({map, metalness:.48, roughness:.22, envMapIntensity:1.1});
 curtainGlass.set(c,material);
 return material;
}

/** Layered curtain wall: glazing is recessed behind projecting stone fins.
 * Local +Z is outward. Instancing keeps thousands of mullions inexpensive. */
export function curtain(s:LocalSite,width:number,height:number,options:{fins?:boolean;ground?:boolean;bands?:boolean}={}){
 const c=s.c,white=c.mat('#d6d9d2'),dark=c.mat('#344948',.42),frame=c.mat('#81918b',.3);
 const groundGlass=glass(c,'#3d5b68');
 const floorH=3.55,base=options.ground===false?0:3.8;
 s.box(0,height/2,-.24,width,height,.35,dark,true);
 if(base){s.box(0,1.8,.02,width-1,3.5,.08,groundGlass);for(let x=-width/2+.7;x<width/2;x+=1.8){s.batch(x,1.8,.1,.065,3.6,.14,frame);}s.batch(0,3.75,.36,width,.45,.8,c.mat('#e1e2d9'));}
 const pitch=.95, positions:number[]=[], uv:number[]=[], indices:number[]=[];
 for(let floor=0,y=base+.22;y<height-1.2;y+=floorH,floor++){
  const ph=Math.min(floorH-.35,height-.7-y);
  const left=-width/2+.8-pitch/2, bays=Math.ceil((width-1.2)/pitch);
  const right=left+bays*pitch, first=positions.length/3, u=floor*.25;
  positions.push(left,y,.07,right,y,.07,left,y+ph,.07,right,y+ph,.07);
  uv.push(u,0,u+bays/4,0,u,1,u+bays/4,1);
  indices.push(first,first+1,first+2,first+2,first+1,first+3);
  s.batch(0,y+ph+.12,.15,width,.3,.4,white);
 }
 if(indices.length){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const glazing=new THREE.Mesh(geometry,glazingStripMaterial(c));
  glazing.position.set(s.x,s.y0,s.z);glazing.rotation.y=s.angle;
  glazing.name='curtain-glazing-strips';glazing.receiveShadow=true;c.scene.add(glazing);
 }
 if(options.fins!==false)for(let x=-width/2+.15;x<=width/2;x+=pitch)s.batch(x,(height+base)/2,.4,.12,height-base,.66,white);
 for(const x of [-width/2,width/2])s.batch(x,height/2,.26,.75,height,.75,white);
 s.batch(0,height-.28,.27,width,.65,.8,white);
 if(options.bands)for(let x=-width/2+24;x<width/2;x+=25)s.batch(x,(height+base)/2,.45,.7,height-base,.8,white);
}

function endElevation(c:Campus,x:number,z:number,depth:number,height:number,angle:number){
 const s=new LocalSite(c,x,z,angle),white=c.mat('#d9dcd3'),grey=c.mat('#59666a'),blue=glass(c,'#517887');
 const inset=depth*.64;
 s.box(0,height/2,0,depth,height,.25,white,true);s.box(0,height/2-.5,.15,inset,height-4,.1,blue);
 for(let y=3.8;y<height-1;y+=3.55){
  s.batch(0,y,.75,inset+1,.85,1.4,grey);
  for(let x=-inset/2+.25;x<inset/2;x+=1.3)s.batch(x,y+1.8,.23,.07,2.6,.12,c.mat('#9baaa8'));
 }
 for(const u of [-inset/2-.2,inset/2+.2])s.batch(u,height/2,.3,.45,height-2,.6,white);
 s.batch(0,1.7,.22,depth-1,3.1,.1,blue);
}

export function buildWhiteAcademic(c:Campus,b:Landmark){
 // 行政办公楼 stands on a raised podium (垫高): the facades start 1.5 m up, the
 // south side gains a broad stair and a switchback stair up to the terrace.
 const raised=b.name==='行政办公楼',lift=raised?1.5:0;
 for(const side of [-1,1]){
  if(raised&&side>0){
   // 南立面中间留出 6 m 宽的一层门洞，幕墙拆成东西两段。
   const seg=(b.w-6)/2,off=3+seg/2;
   for(const sx of [-off,off])curtain(new LocalSite(c,b.x+sx,b.z+b.d/2+.08,0,lift),seg,b.h-lift,{bands:true});
  }else curtain(new LocalSite(c,b.x,b.z+side*(b.d/2+.08),side>0?0:Math.PI,lift),b.w,b.h-lift,{bands:true});
  if(b.name!=='知行楼'||side!==1)curtain(new LocalSite(c,b.x+side*(b.w/2+.08),b.z,side*Math.PI/2,lift),b.d,b.h-lift,{bands:true});
 }
 const s=new LocalSite(c,b.x,b.z+b.d/2,0,lift),stone=c.mat('#c3c5b9');
 // A shaded soffit, bright fascia and paired jambs make the entrance legible from the path.
 s.box(0,4.5,1.5,15,.3,3.5,c.mat('#7a8986'));
 s.batch(0,4.39,3.23,15,.10,.12,c.mat('#364b4b'));
 s.batch(0,4.58,3.25,15,.12,.10,c.mat('#c4c9be'));
 for(const x of [-6.85,6.85])s.batch(x,2.15,.42,.38,4.3,.54,stone);
 s.batch(0,3.83,.37,13.6,.23,.42,c.mat('#475956'));
 for(let x=-6;x<=6;x+=1.5){s.batch(x,2,.22,.09,3.8,.15,c.mat('#869c99'));s.batch(x+.3,1.8,.35,.04,.6,.06,c.mat('#d3d8c9'));}
 if(!raised)stairs(s,18,4.6,4,.15,.45);
 else buildAdministrationPodium(c,b,lift);
 const title=b.name==='知行楼'?'知行楼':'行政办公楼';
 const labelX=b.name==='行政办公楼'?-b.w/2+2.2:b.w/2-7.5;
 // Vertical corner lettering in the gate close-up, not a banner above the door.
 s.box(labelX,b.h/2,.59,3.9,b.h,1.2,stone);
 for(const [i,ch] of Array.from(title).entries())s.sign(ch,labelX,b.h-3-i*1.4,1.21,1.2,1.1,'#c8c3a5').name=b.name==='行政办公楼'?`administration-south-west-sign-${i}`:`zhixing-south-east-sign-${i}`;
 for(let y=.5;y<b.h;y+=.75)s.batch(labelX,y,1.205,3.9,.012,.012,c.mat('#a1aaa1'));
}

/**
 * 行政办公楼的抬高基座：1.5 m 高的石材平台、正中的大台阶，以及东侧一条
 * 折返楼梯（下段向东爬升、转平台、上段折回向西），上到平台后正对门厅。
 */
function buildAdministrationPodium(c:Campus,b:Landmark,lift:number){
 const g=new LocalSite(c,b.x,b.z+b.d/2),granite=c.mat('#9b9e95'),plinth=stone(c,'#cfd2c8'),cap=c.mat('#e0e2d7');
 const podW=b.w-6,podD=8.4;
 g.box(0,lift/2,podD/2+.1,podW,lift,podD,plinth,true).name='administration-podium';
 g.batch(0,lift+.04,podD/2+.1,podW+.4,.09,podD+.2,cap);
 // 正门大台阶：10 级，每级 0.15 m，踏面 0.45 m，宽 20 m，顶部踏面贴住平台边
 const mainW=20,mainX=-6;
 for(let i=0;i<10;i++){
  const h=(i+1)*.15;g.box(mainX,h/2,podD+.05+(9-i)*.45+.225,mainW,h,.48,granite,true).name=`administration-main-step-${i}`;
 }
 // 东侧折返梯：下段自南向北五级到 +0.75 m，转平台，上段折向西五级贴平台边到 +1.5 m
 for(let i=0;i<5;i++){
  const lower=(i+1)*.15,upper=.75+(i+1)*.15;
  g.box(13.2,lower/2,14.0-i*.52-.26,2.4,lower,.52,granite,true).name=`administration-switch-lower-${i}`;
  g.box(9.6-i*.72-.36,upper/2,9.75,.72,upper,2.5,granite,true).name=`administration-switch-upper-${i}`;
  g.box(14.55,(lower+.28)/2,14.0-i*.52-.26,.3,lower+.28,.52,granite,true);
  g.box(9.6-i*.72-.36,(upper+.28)/2,11.15,.72,upper+.28,.3,granite,true);
 }
 g.box(12.0,.375,9.95,4.8,.75,2.9,granite,true).name='administration-switch-landing';
 g.box(12.0,1.05/2,11.6,5.1,1.05,.3,granite,true).name='administration-switch-cheek';
 // 平台边缘的石栏板，在正门台阶与折返梯口断开
 const edge=podD;
 for(const [cx,cw] of [[-23.75,15.5],[5,2],[20.55,21.9]])g.box(cx,lift+.45,edge-.1,cw,.9,.34,cap,true);
}

export function buildMingde(c:Campus){
 const cladding=stone(c,'#d2d5ce'),dark=c.mat('#516062'),glassMat=glass(c);
 const blocks=[{x:-22,z:-140,w:110,d:20,h:25.4},{x:-30,z:-188,w:128,d:22,h:27.2}];
 for(const b of blocks){
  // The white long blocks have a dark recessed base, not red-brick side wings.
  c.box(b.x,b.h/2,b.z,b.w-1,b.h,b.d-1,cladding,true).name=b.z===-140?'mingde-a-main':'mingde-b-main';
  for(const side of [-1,1])curtain(new LocalSite(c,b.x,b.z+side*b.d/2,side===1?0:Math.PI),b.w,b.h,{bands:true});
  endElevation(c,b.x-b.w/2,b.z,b.d,b.h,-Math.PI/2);
  endElevation(c,b.x+b.w/2,b.z,b.d,b.h,Math.PI/2);
  rooftop(c,b.x,b.z,b.w,b.d,b.h);
 }
 // Two-storey low bridge and tall glazed connection; the western courtyard stays open.
 c.box(-58,3.55,-164,9,7.1,28,cladding,true);
 curtain(new LocalSite(c,-62.6,-164,-Math.PI/2),27,7.1,{fins:false});
 c.box(18,11,-164,12,22,28,glassMat,true);
 curtain(new LocalSite(c,11.8,-164,-Math.PI/2),28,22,{fins:false});
 curtain(new LocalSite(c,24.2,-164,Math.PI/2),28,22,{fins:false});
 c.box(18,22.2,-164,12.8,.45,28.5,c.mat('#dadcd4'));
 // Open courtyard paving, lawn panels, west-side low bridge access.
 const court=new LocalSite(c,-85,-164,-Math.PI/2);
 c.box(-73,.1,-164,29,.15,26,c.mat('#b5b6a9'));
 for(const z of [-156,-171]){c.box(-76,.22,z,15,.28,5,c.mat('#708464'));}
 stairs(court,14,1,4);
 buildMingdeSouth(c);
 // North entrance signature: broad stone canopy on inverted triangular piers.
 const north=new LocalSite(c,-13,-199,Math.PI);
 curtain(north,63,7,{fins:false,ground:false});
 north.box(0,8.25,1.6,68,3.1,1.6,cladding,true);
 for(const u of [-21,5]){
  const shape=new THREE.Shape();shape.moveTo(u-6,6.9);shape.lineTo(u+6,6.9);shape.lineTo(u+.7,.2);shape.lineTo(u-.7,.2);shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:1.4,bevelEnabled:false});const mesh=new THREE.Mesh(geo,cladding);mesh.rotation.y=Math.PI;mesh.position.set(-13,0,-200);mesh.castShadow=mesh.receiveShadow=true;c.scene.add(mesh);c.solids.push(mesh);
  const attrs=geo.attributes.position.array as Float32Array;const indices=geo.index?.array??Uint32Array.from({length:attrs.length/3},(_,i)=>i);c.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(attrs),new Uint32Array(indices)).setTranslation(-13,0,-200).setRotation({x:0,y:1,z:0,w:0}));
 }
 north.sign('明  德  楼',-15,8.65,2.43,10,1.0,'#517191');north.sign('MING DE BUILDING',-15,7.65,2.44,10,.5,'#607c94');
 stairs(north,56,7.5,4,.15,.55);
 buildLakesidePavilion(c);
}

function buildLakesidePavilion(c:Campus){
 const cx=60,cz=-204;
 const footprint=[[-20,-10],[-3,-19],[22,-9],[24,10],[5,21],[-18,12]];
 const metal=stone(c,'#a4afad');
 // Concave profile underneath the cantilever, sampled in height instead of a box.
 const rings=[{y:.25,s:.72},{y:1.1,s:.73},{y:2.3,s:.78},{y:3.7,s:.88},{y:5.0,s:1}];
 const vertices:number[]=[],indices:number[]=[];
 for(const ring of rings)for(const [x,z] of footprint)vertices.push(cx+x*ring.s,ring.y,cz+z*ring.s);
 for(let r=0;r<rings.length-1;r++)for(let i=0;i<footprint.length;i++){const j=(i+1)%footprint.length,a=r*6+i,b=r*6+j,d=(r+1)*6+i,e=(r+1)*6+j;indices.push(a,d,b,b,d,e);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();const lower=new THREE.Mesh(geo,metal);lower.castShadow=lower.receiveShadow=true;c.scene.add(lower);c.solids.push(lower);c.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices)));
 const roofShape=new THREE.Shape(footprint.map(([x,z])=>new THREE.Vector2(x,-z)));const roofGeo=new THREE.ExtrudeGeometry(roofShape,{depth:.45,bevelEnabled:false});const roof=new THREE.Mesh(roofGeo,metal);roof.rotation.x=-Math.PI/2;roof.position.set(cx,10.6,cz);roof.castShadow=roof.receiveShadow=true;c.scene.add(roof);
 for(let i=0;i<footprint.length;i++){
  const a=footprint[i],b=footprint[(i+1)%footprint.length];const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);const angle=Math.atan2(-dz,dx)+Math.PI;const side=new LocalSite(c,cx+(a[0]+b[0])/2,cz+(a[1]+b[1])/2,angle);
  side.box(0,7.8,0,length,5.6,.55,metal,true);
  if(i===1||i===2||i===4){side.box(0,7.8,.3,length-4,2.7,.08,glass(c,'#617f87'));for(let x=-length/2+2;x<length/2-1;x+=1.5)side.batch(x,7.8,.43,.08,2.85,.12,c.mat('#354b50'));side.batch(0,7.1,.43,length-4,.07,.1,c.mat('#354b50'));}
  else side.box(0,7.6,.3,length-5,.6,.09,glass(c));
  for(let x=-length/2+1;x<length/2;x+=1.5)side.batch(x,7.8,.29,.025,5.55,.015,c.mat('#647572'));
 }
 // Shallow ornamental water and a timber boardwalk, clear of the eastern road.
 const water=new THREE.Mesh(new THREE.PlaneGeometry(63,66,40,40),new THREE.MeshStandardMaterial({color:'#718f8b',metalness:.55,roughness:.18,envMapIntensity:1.2,transparent:true,opacity:.88}));water.rotation.x=-Math.PI/2;water.position.set(69,.12,-207);water.receiveShadow=true;c.scene.add(water);
 const pos=water.geometry.attributes.position;for(let i=0;i<pos.count;i++)pos.setZ(i,Math.sin(pos.getX(i)*3)*Math.cos(pos.getY(i)*2)*.025);water.geometry.computeVertexNormals();
 for(const side of [-1,1]){c.box(69,.22,-207+side*34,65,.4,1.2,c.mat('#acb5aa'),true);}
 c.box(101,.2,-207,1.2,.4,69,c.mat('#acb5aa'),true);
 for(let z=-240;z<=-173;z+=.45)c.batch(105,.16,z,6,.2,.42,c.mat('#8b8068'));
 c.box(40,.35,-201,6,.5,43,c.mat('#9aa69e'),true);
}

export function buildMottoWall(c:Campus){
 // On the open paving north-east of the sunken plaza: the inscribed face looks
 // west towards the track, so the wall runs north-south.
 const wall=new LocalSite(c,-84,-96,FRONT.west),mat=stone(c,'#bfc8c2');
 wall.box(0,.16,0,31,.3,1.8,c.mat('#8d9891'),true);
 wall.box(2.5,1.28,0,25,2.25,.8,mat,true);wall.batch(0,2.44,0,30.3,.14,.95,c.mat('#d7ddd4'));
 // The small double row of openings to the left of the emblem is visible
 // in the reference; construct actual openings between stone ribs.
 // An open screen wall: a top lintel carried on slim piers, so the north end
 // reads as perforated rather than as a painted grid.
 wall.box(-12.5,2.28,0,5.4,.34,.8,mat,true);
 for(let u=-15.1;u<=-10;u+=.85)wall.box(u,1.16,0,.3,2.05,.8,mat,true);
 const original=new THREE.TextureLoader().load('/references/明德楼西南，校训墙.png');original.colorSpace=THREE.SRGBColorSpace;
 // Preserve the source's complete emblem + calligraphic motto. Facing west the
 // plane's local +X runs south on screen, so the source reads left-to-right as
 // authored and needs no u mirroring—unlike the north-facing original build.
 original.repeat.set(540/1184,70/884);original.offset.set(560/1184,.1516);
 const face=wall.texture(original,2.5,1.38,.411,22.1,2.15);
 face.name='motto-west-face';
 // The emblem is centered at source pixel 586 in the 560..1100 texture crop.
 face.localToWorld(c.mottoEmblem.set(((586-560)/540-.5)*22.1,0,0));

 for(let x=-9.8;x<15;x+=1.2)wall.batch(x,1.3,.407,.014,2.1,.01,c.mat('#919e97'));
}

export function buildDining(c:Campus,which:'shiyuan'|'shifang'){
 const isYuan=which==='shiyuan';
 // Local +Z always faces the front. Rotating the whole authored building also
 // rotates its doors, entry steps, roof details and signs consistently.
 const s=new LocalSite(c,isYuan?183:-207,isYuan?-96:0,isYuan?FRONT.west:FRONT.north);
 const w=isYuan?39:29,d=isYuan?65:77,h=isYuan?11:13;
 const brickMap=c.texture('brick');brickMap.repeat.set(w/8,h/4);const brick=new THREE.MeshStandardMaterial({map:brickMap,color:'#a3776c',roughness:.88,bumpMap:brickMap,bumpScale:.035});
 const blue=glass(c,'#3c5d63'),dark=c.mat('#303e40'),white=c.mat('#d8d9ce');
 s.box(0,h/2,0,w,h,d,brick,true);s.box(0,h+.2,0,w+.6,.4,d+.6,white);
 for(const side of [-1,1]){
  for(let z=-d/2+3;z<d/2-1;z+=3.8)for(let y=2.0;y<h-1;y+=3.9){s.batch(side*(w/2+.03),y,z,.08,2.1,1.6,blue);s.batch(side*(w/2+.12),y-1.1,z,.26,.13,1.9,c.mat('#9b9c91'));}
  for(let y=2;y<h-1;y+=3.9)for(let x=-w/2+3;x<w/2-1;x+=3.8)s.batch(x,y,-d/2-.035,1.65,2.1,.08,blue);
 }
 const front=d/2;
 if(isYuan){
  // Deep west entrance with the conspicuous red vertical screen.
  s.box(4,4.8,front+.025,w*.62,8.1,.08,dark);
  for(let y=2.2;y<9;y+=4.1)for(let x=-7;x<16;x+=2.5){s.batch(x,y,front+.07,2.3,3.4,.08,blue);s.batch(x,y,front+.16,.07,3.4,.1,c.mat('#7d9490'));}
  s.box(4,5.0,front+1.7,w*.62,.25,3.4,c.mat('#7b8076'));
  railing(s,4,front+3.3,w*.62,5.95);
  const red=c.mat('#b32949',.5);
  for(let i=0;i<9;i++){const x=-3.6+i*2.1;s.batch(x,5.6,front+3.1,.38,11.2,.65,red);s.batch(x,11.25,front+2,.38,.18,2.8,red);}
  s.sign('食',-14,9.0,front+.1,2.4,1.45,'#eee7d3').name='shiyuan-west-sign';s.sign('苑',-14,7.2,front+.1,2.4,1.45,'#eee7d3');
  const entry=new LocalSite(c,s.point(3,front+3).x,s.point(3,front+3).z,s.angle);stairs(entry,26,3,4,.15,.45);
  // 东侧（背面）再开一道门：从操场/东区走过来的人不用绕半圈去西门。
  const back=-d/2-.04;
  s.box(6,2.35,back,5.8,4.7,.16,dark);
  s.box(6,2.2,back-.1,4.3,4.15,.06,blue);
  s.box(6,4.95,back-1.15,7.4,.22,2.5,c.mat('#7b8076'));
  for(const ox of [-2.75,2.75])s.batch(6+ox,2.3,back-1.25,.24,4.6,.24,c.mat('#9b9c91'));
  s.batch(6,2.2,back-.16,.1,4.15,.08,c.mat('#7d9490'));
  s.sign('食苑',6,6.05,back-.22,3.4,1.05,'#eee7d3').name='shiyuan-east-sign';
  // Roof solar hot-water collectors: rails, dark panels, tanks and supporting feet.
  for(let z=-d/2+5;z<d/2-3;z+=4.2)for(let x=-w/2+3;x<w/2-2;x+=4.1){s.batch(x,h+.8,z,3.7,.12,2.4,c.mat('#445a64',.25));s.batch(x,h+1.1,z-1.1,3.8,.35,.35,c.mat('#a9b4ae',.35));for(const side of [-1,1])s.batch(x+side*1.4,h+.4,z,.08,.8,2.1,c.mat('#677b77'));}
 }else{
  // Three-storey dining hall: red lower floors and white upper louvers.
  s.box(0,11,front+.08,w,4.0,.22,white);s.box(0,10.7,front+.23,w-2,3.2,.1,blue);
  for(let x=-w/2+.6;x<w/2;x+=1.15)s.batch(x,10.7,front+.55,.28,3.8,.75,white);
  for(const side of [-1,1]){s.box(side*(w/2+.07),11,0,.22,4,d,white);for(let z=-d/2+.5;z<d/2;z+=1.15){s.batch(side*(w/2+.22),10.7,z,.1,3.1,.8,blue);s.batch(side*(w/2+.55),10.7,z+.48,.75,3.8,.25,white);}}
  for(let x=-w/2+3;x<w/2-2;x+=4){s.box(x,2.1,front+.035,2.1,3.8,.08,blue);s.box(x,6,front+.035,1.7,2.3,.08,blue);}
  s.box(2,4.2,front+1.8,19,.24,3.6,c.mat('#9b9d91'));s.sign('食',-10,7.3,front+.18,2,1.2,'#ede4d3').name='shifang-north-sign';s.sign('坊',-10,5.85,front+.18,2,1.2,'#ede4d3');
  const entry=new LocalSite(c,s.point(1,front).x,s.point(1,front).z,s.angle);stairs(entry,25,4.5,5,.15,.5);railing(entry,0,4.7,25,1.1);
  for(let x=-8;x<9;x+=8)for(let z=-24;z<25;z+=16){s.box(x,h+.8,z,4,1.2,3,c.mat('#a3aca3'));s.batch(x,h+1.5,z,4.3,.15,3.3,white);}
 }
}

// Red carved characters on honed white marble. Drawn instead of photo-cropped so
// the calligraphy stays crisp when the title shot sits a few metres from the wall.
function steleFace(char:string){
 const size=512,cv=document.createElement('canvas');cv.width=cv.height=size;const g=cv.getContext('2d')!;
 g.fillStyle='#e9e8de';g.fillRect(0,0,size,size);
 for(let i=0;i<3200;i++){g.fillStyle=`rgba(118,122,110,${Math.random()*.07})`;const r=.6+Math.random()*1.6;g.fillRect(Math.random()*size,Math.random()*size,r,r);}
 g.strokeStyle='rgba(150,154,142,.12)';g.lineWidth=1.1;
 for(let i=0;i<3;i++){g.beginPath();let x=Math.random()*size,y=0;g.moveTo(x,y);for(let k=0;k<6;k++){x+=(Math.random()-.5)*50;y+=size/6;g.lineTo(x,y);}g.stroke();}
 g.textAlign='center';g.textBaseline='middle';
 g.font='700 250px "STXingkai","KaiTi","STKaiti","SimSun",serif';
 g.fillStyle='rgba(92,32,24,.5)';g.fillText(char,size*.5+2,size*.5+6);
 g.fillStyle='#a4382a';g.fillText(char,size*.5,size*.5);
 const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=16;return tex;
}

export function buildSouthGate(c:Campus){
 const s=new LocalSite(c,0,178),light=stone(c,'#e0e3da'),dark=c.mat('#7e8c86'),glassMat=glass(c,'#557d86');
 // Close-up supplied 2026-11-17: five backward-leaning slabs, not upright piers.
 s.box(0,.13,0,34,.25,2.6,c.mat('#9da79c'),true);
 s.box(0,1.44,-.25,33.8,2.88,.72,light,true);
 s.box(0,2.92,-.25,34,.13,.88,c.mat('#e9ece2'));
 // Panel joints and a shadow reveal keep the wall from reading as one grey slab.
 for(let x=-16;x<=16;x+=2.15)s.batch(x,1.44,.115,.035,2.86,.02,c.mat('#aab3a6'));
 s.batch(0,2.05,.115,33.8,.035,.02,c.mat('#aab3a6'));
 s.batch(0,2.74,.115,34,.06,.02,c.mat('#c3ccbe'));
 const chars=['张','家','口','学','院'];
 for(let i=0;i<5;i++){
  const x=(i-2)*6.0,height=3.7,width=3.2,top=2.8,lean=.62;
  const shape=new THREE.Shape();shape.moveTo(-width/2,0);shape.lineTo(width/2,0);shape.lineTo(top/2,height);shape.lineTo(-top/2,height);shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.7,bevelEnabled:false,steps:1});
  const pos=geo.attributes.position;for(let v=0;v<pos.count;v++)pos.setZ(v,pos.getZ(v)-pos.getY(v)*lean/height);geo.computeVertexNormals();
  const slab=new THREE.Mesh(geo,light);slab.position.set(x,.15,178.72);slab.castShadow=slab.receiveShadow=true;slab.name=`gate-leaning-slab-${i}`;c.scene.add(slab);c.solids.push(slab);
  c.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(pos.array),new Uint32Array(geo.index?.array??Array.from({length:pos.count},(_,j)=>j))).setTranslation(x,.15,178.72));
  const face=new THREE.ShapeGeometry(shape,1),fp=face.attributes.position,fuv=face.attributes.uv;
  for(let v=0;v<fp.count;v++){const X=fp.getX(v),Y=fp.getY(v);fuv.setXY(v,(X+width/2)/width,Y/height);fp.setZ(v,-.008-Y*lean/height);}
  face.computeVertexNormals();
  const mesh=new THREE.Mesh(face,new THREE.MeshStandardMaterial({map:steleFace(chars[i]),roughness:.84,side:THREE.DoubleSide}));
  mesh.position.set(x,.15,178.72+ .717);mesh.castShadow=false;mesh.receiveShadow=true;mesh.name=`gate-original-name-${i}`;c.scene.add(mesh);
 }
 // The two actual entry gaps flank the central wall, with glazed guard pavilions.
 for(const side of [-1,1]){
  const x=side*29;
  s.box(x,1.6,-.7,5.4,3.2,5.2,light,true);s.box(x,2,-.7,5.55,1.7,5.35,glassMat);
  s.box(x,3.35,-.7,6,.3,5.9,light);s.box(x,.3,2.6,6,.6,1.2,dark,true);
  for(const u of [-2.5,0,2.5])s.batch(x+u,2.1,2.02,.09,1.65,.12,c.mat('#9fb4ad'));
  for(const z of [-3.2,-.7,1.8])s.batch(x+side*2.78,2.1,z,.12,1.65,.09,c.mat('#9fb4ad'));
  // Grouped upright wall panels step down towards the long perimeter wall.
  for(let j=0;j<3;j++){const px=side*(34+j*2.6);s.box(px,1.6-j*.14,.5,2.2,3.2-j*.28,1.0,light,true);s.batch(px,3.24-j*.28,.5,2.3,.1,1.1,c.mat('#eef0e5'));}
  if(side>0){
   // 东侧：停车场这一段的白色围墙整段去掉（用户要求：站在场地里往南不能再看到白墙），
   // 改成齐腰高的绿篱 + 行道树，围墙只留校门这一头和最东端一小段。
   s.box(80,.85,-.5,76,1.7,.65,c.mat('#b5beb1'),true);s.batch(80,1.75,-.5,76,.15,.85,light);
   s.box(216,.85,-.5,32,1.7,.65,c.mat('#b5beb1'),true);s.batch(216,1.75,-.5,32,.15,.85,light);
   const hx=161,hw=86;
   s.box(hx,.58,-.5,hw,1.16,1.0,c.mat('#4c6b4a'));
   s.box(hx,1.18,-.5,hw*.99,.1,1.04,c.mat('#5d7d55'));
   s.box(hx,.2,-1.15,hw,.4,.28,c.mat('#9aa294'));
   for(let u=120;u<=202;u+=6)s.box(u,1.9,-1.9,.34,3.8,.34,c.mat('#5d5343'));
   c.physics.createCollider(RAPIER.ColliderDesc.cuboid(hw/2,1,0).setTranslation(hx,1,177.5));
  }else{
   const longX=side*137;
   s.box(longX,.85,-.5,190,1.7,.65,c.mat('#b5beb1'),true);s.batch(longX,1.75,-.5,190,.15,.85,light);
  }
  for(let u=46;u<230;u+=12){if(side>0&&u>118&&u<202)continue;s.box(side*u,1,-.5,.7,2,.9,light,true);}
  // Retractable crossed links stay folded beside the clear pedestrian passage.
  s.batch(side*22,.09,-.4,9,.06,.1,c.mat('#485f59'));
  const iron=c.mat('#435552',.3);
  for(let i=0;i<9;i++){
   const xx=side*(24.0+i*.3);s.batch(xx,.94,-.4,.09,1.75,.09,iron);
   for(const turn of [-1,1]){const link=s.box(xx+side*.15,.89,-.32,.045,1.51,.07,iron);link.rotation.z=turn*.2;}
   s.batch(xx,.14,-.4,.22,.19,.22,c.mat('#293c35'));
  }
  for(const z of [-1.5,1.5])s.box(side*18.6,.45,z,.25,.9,.25,c.mat('#758882'),true);
 }
 // External approach plaza and central lawn visible in all nine aerial references.
 const paving=new THREE.MeshStandardMaterial({map:c.texture('pavement'),roughness:.92});c.snowMaterials.push(paving);
 paving.map!.repeat.set(70/4.8,77/4.8);
 c.box(0,.015,218,70,.08,77,paving,false,false);
 c.box(0,.12,225,35,.25,47,c.mat('#73896a'));
 for(const x of [-18.5,18.5])c.box(x,.16,225,1.1,.3,49,c.mat('#b8c1af'));
 for(const z of [200.5,249.5])c.box(0,.16,z,38,.3,1,c.mat('#b8c1af'));
 // Drainage, gate lighting and small signboards; avoid a fabricated giant gate arch.
 for(const x of [-23,23]){
  s.batch(x,.08,6,6,.06,.6,dark);for(let k=0;k<15;k++)s.batch(x-2.8+k*.4,.12,6,.07,.025,.54,c.mat('#283e35'));
  s.box(x,3,-7,.12,6,.12,c.mat('#637c71'));s.batch(x,6,-7,1.3,.12,.5,c.mat('#dce0c9'));
 }
}
