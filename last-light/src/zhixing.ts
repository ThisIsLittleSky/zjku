import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus,Landmark} from './world.ts';
import {LocalSite,FRONT,glass,curtain,buildWhiteAcademic,stairs} from './architecture.ts';
import {rampDeck,speckledStone} from './model-details.ts';

/** East reference: two stone wings, open east court, circular hall, rising curved walk. */
export function buildZhixing(c:Campus,b:Landmark){
 const stone=speckledStone('#c6c9bd',10,5),edge=c.mat('#d0d3c7'),dark=c.mat('#3d4b4d'),glazing=glass(c,'#4e6b78');
 const steel=new THREE.MeshStandardMaterial({color:'#bcc5be',metalness:.7,roughness:.3,envMapIntensity:1.1});
 const east=b.x+b.w/2,south=b.z+b.d/2,north=b.z-b.d/2;
 for(const [z,h] of [[north+4.5,20],[south-4.5,18.5]]){
  c.box(b.x,h/2,z,b.w,h,9,stone,true);
  c.batch(b.x,h+.2,z,b.w+.5,.4,9.5,edge);
  c.batch(b.x,h+.46,z,b.w-.6,.12,8.4,c.mat('#a1aaa4'));
  // Horizontal cast-stone courses keep the long wing walls from reading as one slab.
  for(let y=1.6;y<h-.4;y+=1.55)c.batch(b.x,y,z+.5,b.w,.014,.02,c.mat('#a9b0a6'));
 }
 // Solid core closes the west end; the courtyard opens east toward the axis.
 c.box(b.x-b.w/2+4.5,10,b.z,9,20,b.d-18,stone,true);
 buildWhiteAcademic(c,b);
 // --- South wing east end: protruding stone stair tower with a big glazed hall.
 // The glazing sits proud of the stone so the hall reads from the courtyard, not buried in it.
 const tower=new LocalSite(c,east-2.6,south-4.5,FRONT.east);
 tower.box(0,9.25,1.4,12.4,18.5,7.4,stone,true);
 tower.batch(0,18.62,1.4,12.9,.24,8.0,c.mat('#b9bcb0'));
 tower.batch(0,.55,4.9,12.6,1.1,.3,c.mat('#8e948b'));
 for(let y=1.1;y<18.1;y+=1.5)tower.batch(0,y,5.12,12.4,.016,.03,c.mat('#a9b0a6'));
 for(let x=-6;x<=6;x+=3)tower.batch(x,9.2,5.13,.016,18,.03,c.mat('#a1a89f'));
 // Curtain wall in a deep stone reveal: six bays by five rows, lit floors behind.
 tower.box(0,10.4,5.18,9.9,15.2,.2,glazing).name='zhixing-east-glass-hall';
 tower.batch(0,10.4,5.38,10.9,.42,.3,c.mat('#9aa197'));
 for(let x=-5.6;x<=5.6;x+=.8)tower.batch(x,10.4,5.32,.075,15.2,.16,dark);
 for(let y=3.4;y<=18;y+=3.2)tower.batch(0,y,5.32,10.6,.1,.16,dark);
 for(const [x,y] of [[-2.6,8],[-1.2,8],[1.6,8],[-3.4,11.4],[-2,11.4],[2.2,11.4],[-1.2,14.8],[1.4,14.8],[3.2,14.8]])tower.batch(x,y,5.26,1.5,.7,.04,c.mat('#8b999a'));
 for(const y of [5.9,9.1,12.3,15.5])tower.batch(0,y,5.08,9.6,.24,.3,c.mat('#cfd3c8'));
 tower.batch(0,2.6,5.16,10.4,3.4,.08,glass(c,'#3f6472'));
 tower.batch(0,1.15,5.32,10.4,.12,.14,steel);
 // --- North wing east end: cast stone face with one tall glazed slot and deep joints.
 const slotSite=new LocalSite(c,east+.02,north+4.5,FRONT.east);
 slotSite.box(0,10,0,9,20,.9,stone,true);
 slotSite.box(0,19.1,.1,9.1,.36,1.04,edge);
 slotSite.batch(0,.55,.46,9,.02,1.0,c.mat('#8f958c'));
 // Tall vertical slot, off centre, as in the east photograph: dark glass in a steel reveal.
 slotSite.box(1.5,10.4,.54,1.6,16.6,.22,glass(c,'#3c5a67'));
 for(const x of [0.66,2.34])slotSite.batch(x,10.4,.66,.08,16.6,.16,c.mat('#c3c9be'));
 for(let y=2.4;y<18.6;y+=2.2)slotSite.batch(1.5,y,.64,1.6,.05,.14,c.mat('#42545a'));
 // Remaining face: vertical cast-stone grooves every 0.7m, deeper than a flat wall.
 for(let x=-4.2;x<=4.2;x+=.7)slotSite.batch(x,10,.44,.1,19,.1,c.mat('#b8bdb2'));
 for(let y=1.4;y<18.9;y+=1.55)slotSite.batch(-1.3,y,.46,6.4,.014,.05,c.mat('#a7aea3'));
 slotSite.batch(0,1.05,.47,9,.1,.06,c.mat('#7f887e'));
 // --- The east court between the wings: paving, low wall and the circular hall.
 const so=new LocalSite(c,east-3,south-5.1,FRONT.east);
 so.box(0,9.2,0,10.2,18.4,.5,stone,true);
 so.box(2.2,10,.31,2.0,14,.12,glazing);for(let y=3.5;y<17;y+=1.7)so.batch(2.2,y,.4,2.1,.06,.1,dark);

 // Inner courtyard faces stay bare stone with joints and a few deep slots — a full
 // curtain grid spanning the open court read as floating glass (details.ts ring bug).
 for(const [zf,h] of [[north+9,20],[south-9,18.5]]){
  for(let y=1.6;y<h-.4;y+=1.55)c.batch(b.x,y,zf+.03,b.w-.9,.016,.03,c.mat('#a9b0a6'));
  for(let x=-b.w/2+4;x<=b.w/2-4;x+=4.6)c.batch(b.x+x,7.2,zf+.05,1.15,3.0,.1,glass(c,'#3f5a63'));
  c.batch(b.x,h+.16,zf+.45,b.w,.3,1.0,c.mat('#cfd2c6'));
 }

 c.box(east-9,.04,b.z,27,.12,22,c.mat('#a9afa3'),false,false);
 // Low retaining wall that hides the drum's base, as in the east photograph.
 c.box(east-1.2,.85,b.z-4,1.0,1.7,20,c.mat('#b3b6ab'),true);
 c.batch(east-1.2,1.74,b.z-4,1.12,.1,20.2,edge);
 // Brown, vertically ribbed circular auditorium sits behind the courtyard opening.
 const center=new THREE.Vector3(b.x+6,0,b.z),radius=10.2,h=7.6;
 const drum=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,h,96),c.mat('#3f3129'));
 drum.position.copy(center).setY(h/2+.14);drum.name='zhixing-circular-auditorium';drum.castShadow=drum.receiveShadow=true;c.scene.add(drum);c.solids.push(drum);
 c.physics.createCollider(RAPIER.ColliderDesc.cylinder(h/2,radius).setTranslation(center.x,h/2+.14,center.z));
 // 188 narrow ribs with shadow gaps between them: the louvred drum of the photo.
 const ribs=188;
 for(let i=0;i<ribs;i++){
  const a=i/ribs*Math.PI*2;
  c.batch(center.x+Math.cos(a)*(radius+.1),h/2+.2,center.z+Math.sin(a)*(radius+.1),.075,h-.5,.19,c.mat(i%3?'#7a5c45':'#8f6d51'),-a);
 }
 const fascia=new THREE.Mesh(new THREE.CylinderGeometry(radius+.62,radius+.62,.42,96),c.mat('#6c5847'));
 fascia.position.copy(center).setY(h+.34);fascia.castShadow=true;c.scene.add(fascia);
 const roof=new THREE.Mesh(new THREE.CylinderGeometry(radius+.5,radius+.56,.22,96),c.mat('#9a978a'));
 roof.position.copy(center).setY(h+.66);roof.castShadow=true;c.scene.add(roof);
 c.batch(center.x,h+.82,center.z,2.6,.3,2.6,c.mat('#8d8a7d'));
 const entrance=new LocalSite(c,center.x+radius+.15,center.z,FRONT.east);
 entrance.box(0,1.75,.2,5.5,3.25,.18,glazing,true);
 entrance.box(0,3.5,1.6,6.5,.22,3.3,c.mat('#8c9388'));
 for(const x of [-2.6,0,2.6])entrance.batch(x,1.75,.35,.08,3.3,.15,dark);
 stairs(entrance,6,3.2,3,.14,.4);
 // Smooth, rising arc with continuous white parapets and a steel handrail cap.
 const path=Array.from({length:41},(_,i)=>{const a=2.9-i/40*2.55;return new THREE.Vector3(center.x-Math.cos(a)*12.05,.16+i/40*3.25,center.z+Math.sin(a)*12.05);});
 rampDeck(c,'zhixing-east-curved-ramp',path,2.1,speckledStone('#aeb5b0',10,4));
 for(const r of [11.0,13.1])for(let i=0;i<40;i++){
  const a=2.9-(i+.5)/40*2.55,y=.16+(i+.5)/40*3.25,seg=11.0*2.55/40+.04;
  c.box(center.x-Math.cos(a)*r,y+.43,center.z+Math.sin(a)*r,.2,.86,seg,edge,true,true,a);
  c.batch(center.x-Math.cos(a)*r,y+.89,center.z+Math.sin(a)*r,.28,.1,seg,c.mat('#dee0d4'),a);
  c.batch(center.x-Math.cos(a)*r,y+1.03,center.z+Math.sin(a)*r,.09,.06,seg,steel,a);
  if(i%4===0)c.batch(center.x-Math.cos(a)*r,y+.55,center.z+Math.sin(a)*r,.07,.9,.07,steel,a);
 }
 // The upper walk needs somewhere to arrive.
 const end=path[path.length-1];c.box(end.x-1,3.3/2,end.z,3.8,3.3,3.2,stone,true);
 c.batch(end.x-1,3.36,end.z,4.1,.14,3.5,edge);
 // 战役 Ch.2：从坡道顶端接着往上走的 24 级环形踏步，末端接屋面。
 // 每一级都带碰撞，外侧有栏板；屋面本身补一个圆柱碰撞体，人能站上去。
 const stepRise=(8.26-3.41)/24,stepTread=1.12,stepR=12.05;
 for(let i=1;i<=24;i++){
  const a=0.35-i*(stepTread/stepR);
  const y=3.41+i*stepRise;
  const sx=center.x-Math.cos(a)*stepR,sy=center.z+Math.sin(a)*stepR;
  c.box(sx,y-stepRise/2,sy,2.1,stepRise,stepTread+.08,stone,true,true,a);
  const rx=center.x-Math.cos(a)*13.15,rz=center.z+Math.sin(a)*13.15;
  c.box(rx,y+.44,rz,.2,.88,stepTread+.08,edge,true,true,a);
  c.batch(rx,y+.92,rz,.28,.1,stepTread+.08,c.mat('#dee0d4'),a);
  c.batch(rx,y+1.06,rz,.09,.06,stepTread+.08,steel,a);
 }
 // 最后一级到屋面的短桥：跨过半径 12.05 → 10.2 的那一段。
 {
  const a=0.35-24*(stepTread/stepR);
  const bx=center.x-Math.cos(a)*11.15,bz=center.z+Math.sin(a)*11.15;
  c.box(bx,8.17,bz,2.3,.22,1.45,stone,true,true,a);
  c.box(center.x-Math.cos(a)*10.4,8.62,center.z+Math.sin(a)*10.4,1.2,.1,.12,steel,false,true,a);
 }
 // 屋面：视觉上已有的圆盘，这里只补物理面，玩家能站在圆顶上看校园。
 c.physics.createCollider(RAPIER.ColliderDesc.cylinder(.12,radius+.4).setTranslation(center.x,8.14,center.z));
 // East plaza furniture: cross-headed lamp, bollards and a planter kerb.
 const lamp=(lx:number,lz:number)=>{
  c.box(lx,.14,lz,.9,.28,.9,c.mat('#8f958c'),true);
  c.box(lx,4.6,lz,.16,9.2,.16,c.mat('#3c413e'),true);
  c.batch(lx,8.9,lz,2.6,.12,.14,c.mat('#3c413e'));
  c.batch(lx-1.2,8.78,lz,.5,.16,.3,c.mat('#d9dccd'));
  c.batch(lx,8.4,lz,.14,.9,.14,c.mat('#3c413e'));
 };
 lamp(east+6,south+7);lamp(east+9,b.z+12);
 for(let i=0;i<5;i++){const lz=b.z+14-i*4.4;c.box(east+2,.58,lz,.26,1.1,.26,c.mat('#9aa198'),true);c.batch(east+2,1.16,lz,.3,.08,.3,c.mat('#c9cec4'));}
}
