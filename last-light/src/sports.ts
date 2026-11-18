import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus} from './world.ts';

/** Pitch and track geometry, authored once so lane markings, turf margins and
 *  goals stay aligned when the venue dimensions change. */
export const VENUE={x:-169,z:-206,outer:47,straight:48,lanes:6,lane:1.7,pitchW:64,pitchL:116,goalLine:53,margin:5};

function canvasTexture(size:number,draw:(ctx:CanvasRenderingContext2D,size:number)=>void){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d')!;draw(ctx,size);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=8;return tex;
}

/** Mown stripes, fibre scatter and goalmouth wear baked into one albedo so the
 *  whole playing surface stays a single draw call. */
function turfAlbedo(){
 return canvasTexture(1024,(ctx,size)=>{
  const bands=18,h=size/bands;
  for(let i=0;i<bands;i++){
   const light=i%2===0,g=ctx.createLinearGradient(0,i*h,0,i*h+h);
   g.addColorStop(0,light?'#4d8238':'#41722f');g.addColorStop(.5,light?'#5a9043':'#4a7c36');g.addColorStop(1,light?'#4d8238':'#41722f');
   ctx.fillStyle=g;ctx.fillRect(0,i*h,size,h+1);
  }
  let seed=9137;const rnd=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};
  for(let i=0;i<130000;i++){
   const x=rnd()*size,y=rnd()*size,len=1.2+rnd()*3.4,lean=(rnd()-.5)*1.8;
   ctx.strokeStyle=rnd()>.46?`rgba(170,208,126,${.05+rnd()*.13})`:`rgba(16,44,16,${.06+rnd()*.16})`;
   ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+lean,y-len);ctx.stroke();
  }
  for(const [cx,cy,rad,alpha] of [[size*.5,h*1.3,size*.11,.18],[size*.5,size-h*1.3,size*.11,.18],[size*.5,size*.5,size*.075,.07]]){
   const g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
   g.addColorStop(0,`rgba(150,136,88,${alpha})`);g.addColorStop(.55,`rgba(122,118,74,${alpha*.45})`);g.addColorStop(1,'rgba(122,118,74,0)');
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,rad,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=.18;ctx.fillStyle='#2c5226';ctx.fillRect(0,0,size*.018,size);ctx.fillRect(size*.982,0,size*.018,size);ctx.globalAlpha=1;
 });
}

function grassTexture(){
 return canvasTexture(512,(ctx,size)=>{
  ctx.fillStyle='#6f8347';ctx.fillRect(0,0,size,size);
  let seed=4471;const rnd=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};
  for(let i=0;i<26000;i++){const v=rnd();ctx.fillStyle=v>.5?`rgba(150,168,96,${.06+rnd()*.16})`:`rgba(52,70,36,${.08+rnd()*.18})`;ctx.fillRect(rnd()*size,rnd()*size,1+rnd()*2.4,1+rnd()*2.4);}
  for(let i=0;i<2400;i++){const x=rnd()*size,y=rnd()*size;ctx.strokeStyle=`rgba(${64+rnd()*40|0},${96+rnd()*44|0},${46+rnd()*24|0},.4)`;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-.5)*2,y-2-rnd()*3);ctx.stroke();}
 });
}

function rubberTexture(){
 return canvasTexture(512,(ctx,size)=>{
  ctx.fillStyle='#a75f4e';ctx.fillRect(0,0,size,size);
  let seed=6121;const rnd=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};
  for(let i=0;i<34000;i++){const v=rnd();ctx.fillStyle=v>.5?`rgba(214,148,124,${.05+rnd()*.14})`:`rgba(58,32,27,${.06+rnd()*.2})`;ctx.fillRect(rnd()*size,rnd()*size,1+rnd()*2,1+rnd()*2);}
  ctx.strokeStyle='rgba(74,44,38,.22)';ctx.lineWidth=1.4;
  for(let i=0;i<size;i+=42){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,size);ctx.stroke();}
 });
}

function fiberMap(){
 return canvasTexture(256,(ctx,size)=>{
  ctx.fillStyle='#7f7f7f';ctx.fillRect(0,0,size,size);
  let seed=1777;const rnd=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646;};
  for(let i=0;i<26000;i++){
   const v=rnd();ctx.strokeStyle=v>.5?`rgba(236,236,236,${.3+rnd()*.5})`:`rgba(28,28,28,${.28+rnd()*.55})`;
   const x=rnd()*size,y=rnd()*size;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-.5)*2.6,y-1.6-rnd()*3.4);ctx.stroke();
  }
 });
}

function capsuleShape(r:number,l:number){
 const shape=new THREE.Shape();
 shape.moveTo(-r,-l);shape.lineTo(-r,l);shape.absarc(0,l,r,Math.PI,0,true);shape.lineTo(r,-l);shape.absarc(0,-l,r,0,Math.PI,true);
 return shape;
}

/** Continuous lane markings as geometry, so the curves no longer break at the
 *  tangent points the way the old offset circles did. */
function laneLoop(radius:number,l:number,y:number){
 const pts:THREE.Vector3[]=[];
 for(let i=0;i<=24;i++)pts.push(new THREE.Vector3(-radius,y,-l+2*l*i/24));
 for(let i=1;i<=48;i++){const a=Math.PI-i/48*Math.PI;pts.push(new THREE.Vector3(Math.cos(a)*radius,y,l+Math.sin(a)*radius));}
 for(let i=1;i<=24;i++)pts.push(new THREE.Vector3(radius,y,l-2*l*i/24));
 for(let i=1;i<=48;i++){const a=-i/48*Math.PI;pts.push(new THREE.Vector3(Math.cos(a)*radius,y,-l+Math.sin(a)*radius));}
 return pts;
}

export function buildSportsVenue(c:Campus,x=VENUE.x,z=VENUE.z){
 const {outer,straight,lanes,lane}=VENUE;
 const map=rubberTexture(),bump=rubberTexture();
 map.repeat.set(.16,.16);bump.repeat.set(.6,.6);
 const rubber=new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:.018,roughness:.94});
 const track=new THREE.Mesh(new THREE.ShapeGeometry(capsuleShape(outer,straight),72),rubber);
 track.rotation.x=-Math.PI/2;track.position.set(x,.09,z);track.receiveShadow=true;track.name='athletics-track';c.scene.add(track);
 // Infield grass inside the kerb, with the fibre turf pitch laid on top of it.
 const inner=outer-lanes*lane-.35;
 const grassMap=grassTexture();grassMap.repeat.set(.4,.4);
 const infield=new THREE.Mesh(new THREE.ShapeGeometry(capsuleShape(inner,straight),72),new THREE.MeshStandardMaterial({map:grassMap,roughness:1}));
 infield.rotation.x=-Math.PI/2;infield.position.set(x,.105,z);infield.receiveShadow=true;infield.name='track-infield-grass';c.scene.add(infield);
 buildFootball(c,x,z);
 // One tall floodlight on the south-west corner (as in the night reference) and a
 // lattice mast on the opposite side, both standing on the grass outside the kerb.
 // A second mast on the east side (daytime reference), plus the lattice mast.
 floodlight(c,x-31,z+40,x,z-14);
 floodlight(c,x+53,z+4,x+4,z-4);
 const kerb=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(laneLoop(inner+.1,straight,.147)),new THREE.LineBasicMaterial({color:'#dfe0d0'}));
 kerb.position.set(x,0,z);
 kerb.name='track-inner-kerb';c.scene.add(kerb);
 for(let i=0;i<=lanes;i++){
  const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(laneLoop(inner+.25+i*lane,straight,.148)),new THREE.LineBasicMaterial({color:'#e8e2ce'}));
  line.name=`track-lane-${i}`;line.position.set(x,0,z);c.scene.add(line);
 }
 const paint=c.mat('#e9e4cf',.7),halfLanes=lanes*lane/2;
 c.batch(x,.147,z+straight,halfLanes*2+.3,.012,.09,paint);
 for(let i=0;i<lanes;i++)c.batch(x-halfLanes+.6+i*lane,.149,z+straight-2.2,.06,.012,4.4,paint);
 c.batch(x-halfLanes-.9,.149,z+straight-2.2,.06,.012,4.4,paint);
 c.batch(x+halfLanes+.9,.149,z+straight-2.2,.06,.012,4.4,paint);
 const signZ=z+straight+inner+9;
 for(const u of [-4.2,4.2])c.box(x+u,1.25,signZ,.14,2.5,.14,c.mat('#4b5d52'),true);
 c.sign('体育场',x,2.4,signZ,10,1.7,'#3f5548');
 return {x,z,inner};
}

export function buildFootball(c:Campus,x:number,z:number){
 const halfW=VENUE.pitchW/2,halfL=VENUE.pitchL/2,g=VENUE.goalLine,y=.132;
 const albedo=turfAlbedo(),fiber=fiberMap();fiber.repeat.set(56,96);
 const turf=new THREE.MeshStandardMaterial({map:albedo,bumpMap:fiber,bumpScale:.09,roughness:.82,metalness:0,envMapIntensity:.5});
 const field=new THREE.Mesh(new THREE.PlaneGeometry(VENUE.pitchW,VENUE.pitchL,1,1),turf);
 field.rotation.x=-Math.PI/2;field.position.set(x,y,z);field.receiveShadow=true;field.name='football-fiber-turf';c.scene.add(field);
 const seam=c.mat('#77855f',.9);
 for(const s of [-1,1]){c.batch(x+s*(halfW-.07),y+.004,z,.12,.01,VENUE.pitchL,seam);c.batch(x,y+.004,z+s*(halfL-.07),VENUE.pitchW,.01,.12,seam);}
 const paint=c.mat('#eef0e0',.62);
 const line=(ax:number,az:number,bx:number,bz:number,width=.12)=>{const dx=bx-ax,dz=bz-az;c.batch(x+(ax+bx)/2,y+.02,z+(az+bz)/2,Math.hypot(dx,dz),.014,width,paint,-Math.atan2(dz,dx));};
 const arc=(cx:number,cz:number,r:number,a:number,b:number,steps=40)=>{for(let i=0;i<steps;i++){const u=a+(b-a)*i/steps,v=a+(b-a)*(i+1)/steps;line(cx+Math.cos(u)*r,cz+Math.sin(u)*r,cx+Math.cos(v)*r,cz+Math.sin(v)*r);}};
 for(const s of [-1,1]){line(-halfW,s*g,halfW,s*g);line(s*halfW,-g,s*halfW,g);}
 // 1 m corner arcs, each pair of angles turning inward from its own touchline.
 for(const [sx,sz] of [[1,1],[-1,1],[1,-1],[-1,-1]]){
  const cx=sx*(halfW-1),cz=sz*(g-1),a0=sx>0?0:Math.PI;
  arc(cx,cz,1,a0,a0+(sx>0?sz*Math.PI/2:-sz*Math.PI/2),12);
 }
 for(const s of [-1,1]){
  for(const [w,d] of [[40.32,16.5],[18.32,5.5]]){
   line(-w/2,s*g,-w/2,s*(g-d));line(w/2,s*g,w/2,s*(g-d));line(-w/2,s*(g-d),w/2,s*(g-d));
  }
  const spot=new THREE.Mesh(new THREE.CircleGeometry(.13,20),paint);spot.rotation.x=-Math.PI/2;spot.position.set(x,y+.02,z+s*(g-11));c.scene.add(spot);
  arc(0,s*(g-11),9.15,s>0?Math.PI*1.18:Math.PI*.18,s>0?Math.PI*1.82:Math.PI*.82,32);
  goal(c,x,z+s*g,s);
 }
 line(-halfW,0,halfW,0);arc(0,0,9.15,0,Math.PI*2,64);
 const centre=new THREE.Mesh(new THREE.CircleGeometry(.13,20),paint);centre.rotation.x=-Math.PI/2;centre.position.set(x,y+.02,z);c.scene.add(centre);
 const poleMat=c.mat('#dfe3d6',.5),flagMat=c.mat('#c2453a',.7);
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const fx=x+sx*(halfW-.3),fz=z+sz*(g-.3);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,1.6,8),poleMat);
  pole.position.set(fx,y+.8,fz);pole.castShadow=true;pole.name=`corner-flag-pole-${sx}${sz}`;c.scene.add(pole);
  const flag=new THREE.Mesh(new THREE.PlaneGeometry(.4,.28),flagMat);
  flag.position.set(fx-sx*.2,y+1.34,fz);c.scene.add(flag);
 }
}

function netTexture(){
 return canvasTexture(96,(ctx,size)=>{
  ctx.clearRect(0,0,size,size);ctx.strokeStyle='rgba(242,246,234,.95)';ctx.lineWidth=2.6;
  for(const p of [0,size/2]){ctx.beginPath();ctx.moveTo(p,0);ctx.lineTo(p,size);ctx.stroke();ctx.beginPath();ctx.moveTo(0,p);ctx.lineTo(size,p);ctx.stroke();}
 });
}

/** Aluminium frame with real mesh net panels: transparent textured quads read
 *  far better than the previous hairline wire cage, and cost two draw calls. */
function goal(c:Campus,x:number,z:number,side:number){
 const frame=new THREE.MeshStandardMaterial({color:'#f1f3ea',roughness:.35,metalness:.32});
 const net=new THREE.MeshStandardMaterial({map:netTexture(),transparent:true,alphaTest:.2,side:THREE.DoubleSide,roughness:.9,color:'#f7f9f1',depthWrite:false});
 const base=.132,h=2.44,back=2.1,shoulder=.85,halfU=3.66,cell=.22;
 const p=(u:number,yy:number,d:number)=>new THREE.Vector3(x+u,yy+base,z+side*d);
 const tube=(a:THREE.Vector3,b:THREE.Vector3,id:string,radius=.065,collide=true)=>{
  const delta=b.clone().sub(a),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize()),mid=a.clone().add(b).multiplyScalar(.5);
  const m=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,delta.length(),14),frame);
  m.position.copy(mid);m.quaternion.copy(q);m.castShadow=m.receiveShadow=true;m.name=id;c.scene.add(m);c.solids.push(m);
  if(collide)c.physics.createCollider(RAPIER.ColliderDesc.cylinder(delta.length()/2,radius).setTranslation(mid.x,mid.y,mid.z).setRotation(q));
 };
 for(const u of [-halfU,halfU]){
  tube(p(u,-.35,0),p(u,h,0),`goal-${side}-post-${u}`,.07);
  tube(p(u,-.3,0),p(u,-.3,back),`goal-${side}-rear-base-${u}`,.05,false);
  tube(p(u,h,shoulder),p(u,-.3,back),`goal-${side}-rear-stanchion-${u}`,.05);
  for(let d=.38;d<shoulder;d+=.38)tube(p(u,h,d),p(u,base,d),`goal-${side}-side-chain-${u}-${d.toFixed(2)}`,.014,false);
 }
 tube(p(-halfU,h,0),p(halfU,h,0),`goal-${side}-crossbar`,.07);
 tube(p(-halfU,h,shoulder),p(halfU,h,shoulder),`goal-${side}-rear-top-bar`,.045,false);
 tube(p(-halfU,-.3,back),p(halfU,-.3,back),`goal-${side}-rear-ground-bar`,.05,false);
 for(const u of [-halfU*2/3,0,halfU*2/3])tube(p(u,h,shoulder),p(u,-.3,back),`goal-${side}-rear-chain-${u}`,.014,false);
 // Net panels built from explicit quads, UVs in net cells so the mesh never stretches.
 const quad=(verts:THREE.Vector3[],name:string,wu:number,wv:number)=>{
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts.flatMap(v=>[v.x,v.y,v.z]),3));
  const u=wu/(cell*2),v=wv/(cell*2);
  geo.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,u,0,u,v,0,v],2));
  geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,net);mesh.name=name;mesh.renderOrder=3;c.scene.add(mesh);return mesh;
 };
 const slope=Math.hypot(back-shoulder,h);
 quad([p(-halfU,h,0),p(halfU,h,0),p(halfU,h,shoulder),p(-halfU,h,shoulder)],`goal-${side}-net-top`,halfU*2,shoulder);
 quad([p(-halfU,h,shoulder),p(halfU,h,shoulder),p(halfU,0,back),p(-halfU,0,back)],`goal-${side}-net-back`,halfU*2,slope);
 quad([p(-halfU,0,0),p(-halfU,h,0),p(-halfU,h,shoulder),p(-halfU,0,back)],`goal-${side}-net-side-a`,back,h);
 quad([p(halfU,h,0),p(halfU,0,0),p(halfU,0,back),p(halfU,h,shoulder)],`goal-${side}-net-side-b`,back,h);
 for(const u of [-halfU,halfU])for(const d of [.06,back-.06])c.batch(x+u,base+.02,z+side*d,.22,.05,.22,c.mat('#cfd4c6',.5));
 return {halfU,h,back};
}

/** Stadium floodlight: tapered mast, hooded 4 x 3 lamp bank and a single
 *  spotlight so the pitch reads as lit even at dusk. */
export function floodlight(c:Campus,x:number,z:number,aimX:number,aimZ:number){
 const steel=c.mat('#c6cbc2',.38),dark=c.mat('#39434a',.5);
 plinth(c,x,z);
 const H=24;
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.17,.36,H,16),steel);
 pole.position.set(x,H/2+.35,z);pole.castShadow=true;pole.name='floodlight-pole';c.scene.add(pole);
 c.physics.createCollider(RAPIER.ColliderDesc.cylinder(H/2,.36).setTranslation(x,H/2+.35,z));
 for(let i=0;i<10;i++)c.batch(x+.30,.35+i*2.0,z,.55,.055,.09,steel);
 const head=new THREE.Group();
 head.position.set(x,H+1.15,z);
 head.rotation.y=Math.atan2(aimX-x,aimZ-z);
 head.rotation.x=-.5;
 const plate=new THREE.Mesh(new THREE.BoxGeometry(3.3,.16,2.0),dark);plate.castShadow=true;plate.position.z=-.12;head.add(plate);
 const hood=new THREE.Mesh(new THREE.BoxGeometry(3.5,.1,1.0),dark);hood.position.set(0,.30,-.55);hood.rotation.x=.42;hood.castShadow=true;head.add(hood);
 const lamp=new THREE.MeshStandardMaterial({color:'#fff3cd',emissive:'#ffe6a6',emissiveIntensity:2.6,roughness:.35,metalness:.1});
 for(let r=0;r<3;r++)for(let col=0;col<4;col++){
  const cell=new THREE.Mesh(new THREE.BoxGeometry(.68,.44,.14),lamp);
  cell.position.set(-1.2+col*.8,-.52+r*.55,.02);head.add(cell);
  const rim=new THREE.Mesh(new THREE.BoxGeometry(.74,.5,.06),dark);
  rim.position.set(-1.2+col*.8,-.52+r*.55,-.07);head.add(rim);
 }
 c.scene.add(head);
 // Soft halo so the lamp reads as switched on against a dusk sky.
 const haloCanvas=document.createElement('canvas');haloCanvas.width=haloCanvas.height=128;
 const halo=haloCanvas.getContext('2d')!;
 const g=halo.createRadialGradient(64,64,2,64,64,62);
 g.addColorStop(0,'rgba(255,244,206,.95)');g.addColorStop(.35,'rgba(255,229,166,.45)');g.addColorStop(1,'rgba(255,225,150,0)');
 halo.fillStyle=g;halo.fillRect(0,0,128,128);
 const haloTexture=new THREE.CanvasTexture(haloCanvas);haloTexture.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:haloTexture,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
 sprite.scale.set(7,7,1);sprite.position.set(x,H+1.5,z);sprite.name='floodlight-halo';c.scene.add(sprite);
 const beams=new THREE.SpotLight('#ffe7b4',6,260,.60,.85,1.15);
 beams.position.set(x,H+1.15,z);beams.target.position.set(aimX,0,aimZ);
 c.scene.add(beams);c.scene.add(beams.target);
 return plinth;}

function plinth(c:Campus,x:number,z:number){
 const base=new THREE.Mesh(new THREE.BoxGeometry(1.7,.55,1.7),c.mat('#9ea396',.85));
 base.position.set(x,.27,z);base.castShadow=base.receiveShadow=true;base.name='floodlight-plinth';c.scene.add(base);
 c.physics.createCollider(RAPIER.ColliderDesc.cuboid(.85,.28,.85).setTranslation(x,.28,z));
 return base;
}


