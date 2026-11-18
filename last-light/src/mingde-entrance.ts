import * as THREE from 'three';
import type {Campus} from './world.ts';
import {LocalSite,glass} from './architecture.ts';
import {beam,metalLettering,rampDeck,railAlong,speckledStone} from './model-details.ts';
import {buildTrees,type TreeSpot} from './trees.ts';

const HALF_WIDTH=55;

export function buildMingdeSouth(c:Campus){
 const s=new LocalSite(c,-22,-130),granite=speckledStone('#c4c3b8',20,3),charcoal=speckledStone('#4a5559',12,3),band=speckledStone('#5b6467',16,4);
 const frame=c.mat('#2b3e42',.3),steel=new THREE.MeshStandardMaterial({color:'#c2cac3',metalness:.72,roughness:.26,envMapIntensity:1.15});
 const pane=glass(c,'#51798a');
 const led=new THREE.MeshStandardMaterial({color:'#2f9ec8',emissive:'#34a8d4',emissiveIntensity:.85,roughness:.5});
 // Approach: two flights, a broad middle landing and the door platform.
 for(let i=0;i<5;i++){
  const h=(i+1)*.15;s.box(0,h/2,12-i*.38,48,h,.4,granite,true).name=`mingde-lower-tread-${i}`;
  const upper=.75+(i+1)*.15;s.box(-3,upper/2,6-i*.38,40,upper,.4,granite,true).name=`mingde-upper-tread-${i}`;
 }
 s.box(0,.375,8.35,48,.75,4.3,granite,true).name='mingde-middle-landing';
 s.box(0,.75,2.1,54,1.5,4.75,granite,true).name='mingde-door-landing';
 for(let i=0;i<5;i++)for(const [width,z,y] of [[48,12-i*.38,(i+1)*.15],[40,6-i*.38,.75+(i+1)*.15]]){
  s.batch(width===40?-3:0,y+.006,z+.17,width,.012,.045,c.mat('#d2d1c6'));
 }
 // Paving joints across the landings and nosings on both flights.
 for(let x=-23;x<24;x+=1.2)s.batch(x,.758,8.35,.012,.012,4.2,c.mat('#8e9690'));
 for(let x=-26;x<27;x+=1.35){s.batch(x,1.508,2.15,.012,.012,4.65,c.mat('#8e9690'));s.batch(x,1.508,0,.012,.012,4.2,c.mat('#7f8880'));}
 for(let i=0;i<5;i++){s.batch(0,(i+1)*.15+.005,12-i*.38,48,.012,.02,c.mat('#c9c8bc'));s.batch(-3,.75+(i+1)*.15+.005,6-i*.38,40,.012,.02,c.mat('#c9c8bc'));}
 // Granite plinth and the full-height ground-floor glazing wall.
 s.box(0,1.66,1.0,53.4,.32,1.9,granite,true);
 s.box(0,3.34,.86,52.4,3.36,.2,pane,true).name='mingde-south-glass-doors';
 for(let x=-25.4;x<26;x+=1.55){
  s.batch(x,3.34,1.0,.075,3.36,.16,frame);
  s.batch(x+.775,4.62,1.01,1.55,.1,.16,frame);
  s.batch(x+.775,1.98,1.01,1.55,.09,.16,frame);
  s.batch(x+.775,3.5,1.01,1.55,.055,.16,frame);
 }
 // Blue retro-reflective safety strip, broken into legends like the reference.
 for(const [x,w] of [[-26,18],[1,20],[22,6]])s.batch(x,2.36,1.12,w,.115,.02,led);
 for(let x=-26;x<27;x+=1.55)s.batch(x,2.36,1.14,.075,.13,.02,frame);
 // Curtains and a lit lobby ceiling read through the glass.
 for(const x of [-24,-21.2,-18.4,20.4,23.2])for(let j=0;j<18;j++)s.batch(x+j*.145,3.2,.99,.07,2.6,.02,c.mat(j%2?'#b7b6a2':'#d6d2b5'));
 for(const x of [-19,-8,3,14,24])s.batch(x,4.5,1.06,3.4,.08,.06,new THREE.MeshStandardMaterial({color:'#fdf3d8',emissive:'#f6eccd',emissiveIntensity:.55,roughness:.6}));
 // Six double door bays with stainless frames, pulls and thresholds.
 for(let bay=0;bay<6;bay++){
  const cx=-20.3+bay*6.6;
  s.batch(cx,3.34,1.09,3.1,.02,.02,frame);
  for(const d of [-.78,.78]){s.batch(cx+d,2.86,1.1,.05,2.62,.05,steel);s.batch(cx+d*2,2.86,1.1,.06,2.62,.13,frame);}
  s.batch(cx,1.55,1.12,3.0,.09,.2,steel);
  s.batch(cx,1.5,1.16,3.2,.06,.06,steel);
  for(const d of [-.62,.62])s.batch(cx+d,2.5,1.2,.05,1.15,.07,steel);
  for(const d of [-.62,.62])s.batch(cx+d,2.5,1.28,.05,.06,.16,steel);
 }
 // Canopy: fascia, jointed soffit and downlights over the doors.
 s.box(0,5.19,1.85,55.4,.62,3.7,charcoal).name='mingde-south-deep-canopy';
 s.batch(0,5.5,2.2,55.4,.05,4.5,c.mat('#d8dad0'));
 for(let z=.25;z<4.4;z+=.7)s.batch(0,4.87,z,54.8,.02,.02,c.mat('#697570'));
 for(let x=-27;x<=27;x+=1.35)s.batch(x,4.87,2.2,.015,.02,4.3,c.mat('#697570'));
 for(let x=-25;x<=25;x+=3.4){
  const light=new THREE.Mesh(new THREE.CircleGeometry(.11,14),new THREE.MeshStandardMaterial({color:'#fdf4d9',emissive:'#f8eecb',emissiveIntensity:.7,roughness:.5}));
  light.rotation.x=-Math.PI/2;light.position.set(-22+x,4.86,-130+3.6);c.scene.add(light);
 }
 // Charcoal sign band across the whole south elevation, with granite joints.
 s.box(0,6.95,.58,HALF_WIDTH*2,3.0,.62,band).name='mingde-south-sign-band';
 s.batch(0,5.45,.895,HALF_WIDTH*2,.09,.16,c.mat('#3d4a4d'));
 s.batch(0,8.45,.895,HALF_WIDTH*2,.09,.16,c.mat('#3d4a4d'));
 for(let x=-HALF_WIDTH;x<=HALF_WIDTH;x+=1.62)s.batch(x,6.95,.9,.012,2.9,.012,c.mat('#69737a'));
 s.batch(0,6.95,.9,HALF_WIDTH*2,.012,.012,c.mat('#69737a'));
 for(let x=-HALF_WIDTH;x<=HALF_WIDTH;x+=8.1)s.batch(x,6.95,.905,.05,2.95,.02,c.mat('#4e5b5f'));
 // Brass lettering sits on the east end of the band, not over the doors.
 const nameX=14;
 metalLettering(c,'明 德 楼',nameX,7.62,-129.02,13.2,1.1,'mingde-south-gold-name');
 metalLettering(c,'MING   DE   BUILDING',nameX,6.72,-129.04,12.4,.5,'mingde-south-english-name');
 // Stainless handrails: four bars on both cheek walls of the flights.
 const bar=(x1:number,z1:number,x2:number,z2:number,y1:number,y2:number)=>{
  const n=Math.max(2,Math.round(Math.hypot(x2-x1,z2-z1)/1.5));
  for(let i=0;i<=n;i++){const t=i/n,y=y1+(y2-y1)*t;s.batch(x1+(x2-x1)*t,y+.55,z1+(z2-z1)*t,.06,1.1,.06,steel);}
  for(const lift of [.18,.44,.7,1.06])beam(c,new THREE.Vector3(-22+x1,y1+lift,-130+z1),new THREE.Vector3(-22+x2,y2+lift,-130+z2),.035,steel);
 };
 bar(-24,13.2,-24,5.4,.15,.9);bar(24,13.2,24,5.4,.15,.9);
 bar(-23,7.9,-23,1.6,.9,1.5);bar(23,7.9,23,1.6,.9,1.5);
 // Two sloping flights on the east side, joined by a level turn landing.
 const point=(x:number,y:number,z:number)=>new THREE.Vector3(-22+x,y,-130+z);
 const first=Array.from({length:11},(_,i)=>point(27+i*1.9,.15+i*.06,10));
 const second=Array.from({length:11},(_,i)=>point(46-i*1.9,.75+i*.075,7.3));
 rampDeck(c,'mingde-access-ramp-lower',first,2.15,granite);railAlong(c,first,2.12);
 rampDeck(c,'mingde-access-ramp-upper',second,2.15,granite);railAlong(c,second,2.12);
 // The decks are thin ribbons: carry them on solid granite so they never float.
 const fillUnder=(path:THREE.Vector3[])=>{
  for(let i=0;i<path.length-1;i++){
   const a=path[i],b=path[i+1],h=Math.min(a.y,b.y)-.1;
   if(h<=.02)continue;
   c.box((a.x+b.x)/2,h/2,(a.z+b.z)/2,Math.hypot(b.x-a.x,b.z-a.z)+.08,h,2.15,granite,true);
  }
 };
 fillUnder(first);fillUnder(second);
 // Grade-level landing that ties the lower flight foot to the forecourt apron.
 s.box(25.5,.075,11,11,.15,4.2,granite,true).name='mingde-access-landing-pad';
 s.box(46.7,.375,8.65,2.9,.75,4.85,granite,true);
 s.box(26.4,.75,5.4,3.4,1.5,5.9,granite,true);
 for(const z of [6.22,11.08])s.box(37,.48,z,20,.85,.3,charcoal,true);
 for(const h of [.97,1.21,1.47,1.78])beam(c,point(48.12,h,6.3),point(48.12,h,11),.035,steel);
 for(const z of [6.3,8.65,11])beam(c,point(48.12,.75,z),point(48.12,1.78,z),.05,steel);
 s.box(-25,.74,6.1,.7,1.48,7.6,charcoal,true);s.batch(-25,1.51,6.1,.78,.09,7.8,granite);
 // Stainless bollards framing the approach.
 for(const x of [-17,-11,3,9,15]){s.box(x,1.85,4.4,.16,.7,.16,steel,true);s.batch(x,2.2,4.4,.2,.06,.2,steel);}

 // South forecourt: a paved apron exactly as wide as the lower flight (48 m),
 // with only two narrow planting strips flanking it.
 const apron=48,az0=12.2,az1=34,azc=(az0+az1)/2,adeep=az1-az0;
 for(const sx of [-1,1])s.batch(sx*(apron/2+.16),.19,azc,.32,.1,adeep,granite);
 for(let z=az0+1.2;z<az1;z+=1.2)s.batch(0,.148,z,apron-.1,.012,.035,c.mat('#b9b7ab'));
 for(let x=-apron/2+1.2;x<apron/2;x+=3.6)s.batch(x,.148,azc,.035,.012,adeep-.1,c.mat('#b9b7ab'));

 const strip=(cx:number)=>{
  const sw=8.4,sd=adeep-.4,sy=.145;
  s.box(cx,sy+.12,azc,sw,.24,sd,c.mat('#5c4a36'),true);
  s.batch(cx,sy+.03,azc,sw+.5,.06,sd+.5,granite);
  s.batch(cx,sy+.26,azc,sw-.3,.03,sd-.3,c.mat('#6f8347'));
  const spots:TreeSpot[]=[];
  for(let i=0;i<4;i++){
   const tz=az0+3.2+i*((sd-6)/3),tx=cx+((i%2)?1.1:-1.1),p=s.point(tx,tz);
   spots.push({x:p.x,z:p.z,y:sy+.27,species:'ornamental',s:.8+((i*7)%5)/14,seed:6100+i*97+(cx>0?40:0)});
  }
  buildTrees(c,spots);
 };
 strip(-(apron/2+4.6));
 strip(apron/2+4.6);
}
