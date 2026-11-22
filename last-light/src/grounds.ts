import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus} from './world.ts';
import {buildGrassTufts} from './grass.ts';
import {buildTrees, type TreeSpot} from './trees.ts';

/** Deterministic scatter so the two unbuilt plots read the same on every load. */
function rng(seed:number){
 let s=seed;return()=>(s=(s*16807)%2147483647,(s-1)/2147483646);
}

/** Local ground textures: the shared campus atlases are too grey for soil and lawn. */
function groundMap(base:string,specks:string[],density=9000){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d')!;
 ctx.fillStyle=base;ctx.fillRect(0,0,256,256);
 let seed=9137;const rnd=()=>(seed=(seed*16807)%2147483647,(seed-1)/2147483646);
 for(let i=0;i<density;i++){
  ctx.fillStyle=specks[Math.floor(rnd()*specks.length)];
  ctx.globalAlpha=.16+rnd()*.34;
  ctx.fillRect(rnd()*256,rnd()*256,1+rnd()*2.4,1+rnd()*2.4);
 }
 ctx.globalAlpha=1;
 const tex=new THREE.CanvasTexture(canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 tex.repeat.set(12,12);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}

/**
 * Collects transforms for one instanced mesh, so hundreds of leaves, petals or
 * canopy clumps still cost a single draw call with full 3D orientation.
 */
class Batch3{
 private items:{p:THREE.Vector3;q:THREE.Quaternion;s:THREE.Vector3;c:THREE.Color|null}[]=[];
 add(p:THREE.Vector3,e:THREE.Euler,s:THREE.Vector3,color?:THREE.Color){
  this.items.push({p,q:new THREE.Quaternion().setFromEuler(e),s,c:color??null});
 }
 get size(){return this.items.length;}
 build(c:Campus,geo:THREE.BufferGeometry,mat:THREE.Material,name:string,shadow=true){
  if(!this.items.length)return null;
  const mesh=new THREE.InstancedMesh(geo,mat,this.items.length);
  const m=new THREE.Matrix4();
  let any=false;
  this.items.forEach((it,i)=>{
   m.compose(it.p,it.q,it.s);mesh.setMatrixAt(i,m);
   if(it.c){mesh.setColorAt(i,it.c);any=true;}
  });
  mesh.instanceMatrix.needsUpdate=true;
  if(any&&mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.name=name;c.scene.add(mesh);
  return mesh;
 }
}

/** A drooping, tapering blade with a raised midrib: 3 vertices per cross-section. */
function bladeGeometry(length=1,width=.16,droop=.45,fold=.035){
 const stops=[[0,.08],[.16,.34],[.38,.5],[.6,.44],[.82,.26],[1,.02]];
 const pos:number[]=[],idx:number[]=[];
 for(const [t,half] of stops){
  const x=t*length,y=-droop*t*t*length,z=half*width;
  pos.push(x,y,z,x,y+fold*(1-t*.6),0,x,y,-z);
 }
 for(let i=0;i<stops.length-1;i++){
  const a=i*3;
  idx.push(a,a+1,a+3, a+1,a+4,a+3, a+1,a+2,a+4, a+2,a+5,a+4);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setIndex(idx);g.computeVertexNormals();
 return g;
}

const stalkGeo=new THREE.CylinderGeometry(.022,.042,1,6);
const tasselGeo=new THREE.CylinderGeometry(.006,.016,1,4);
const cobGeo=new THREE.CylinderGeometry(.052,.045,.3,8);
const leafGeo=bladeGeometry(1,.115,.8,.022);
const sunflowerLeafGeo=bladeGeometry(1,.3,.3,.03);
/** Sunflower head split in two: seed disc and a ring of 24 petals (separate colours). */
const sunDiscGeo=(()=>{
 const pos:number[]=[],seg=16,r=.1;
 for(let i=0;i<seg;i++){
  const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;
  pos.push(0,0,0,Math.cos(a)*r,0,Math.sin(a)*r,Math.cos(b)*r,0,Math.sin(b)*r);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;
})();
const sunPetalGeo=(()=>{
 const pos:number[]=[],petals=24,rIn=.095,rOut=.235,wIn=.022,wOut=.05,y=.008;
 for(let k=0;k<petals;k++){
  const a=k/petals*Math.PI*2,cx=Math.cos(a),cz=Math.sin(a),tx=-cz,tz=cx;
  pos.push(
   cx*rIn+tx*wIn,y,cz*rIn+tz*wIn,
   cx*rIn-tx*wIn,y,cz*rIn-tz*wIn,
   cx*rOut+tx*wOut,y,cz*rOut+tz*wOut,
   cx*rIn-tx*wIn,y,cz*rIn-tz*wIn,
   cx*rOut-tx*wOut,y,cz*rOut-tz*wOut,
   cx*rOut+tx*wOut,y,cz*rOut+tz*wOut);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;
})();
const petalGeo=(()=>{
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,-.03,.19,.02,0,0,0,.03],3));
 g.computeVertexNormals();return g;
})();
const discGeo=new THREE.CylinderGeometry(.23,.2,.055,18);

/**
 * West plot: the 国际学术交流中心 here was never built, so the site is a garden park —
 * crossing paved walks, a round plaza, clipped hedges, flower beds, benches and a pergola.
 */
export function buildGardenPark(c:Campus,cx:number,cz:number,w:number,d:number){
 const rnd=rng(7717);
 const lawn=new THREE.MeshStandardMaterial({map:groundMap('#6f8a4e',['#5d7a42','#82a05c','#587440','#93ac6b'],13000),roughness:1});
 lawn.userData.surface='grass';
 const pave=new THREE.MeshStandardMaterial({map:c.texture('pavement'),roughness:.9});
 const stone=c.mat('#c9c6b8'),curb=c.mat('#b6b3a5'),soil=c.mat('#5b4c3a');
 c.snowMaterials.push(lawn);
 // Lawn base, slightly proud of the campus paving.
 c.box(cx,.1,cz,w-6,.28,d-6,lawn,false,false).name='west-garden-lawn';
 // 白色围墙：四边是一圈 1.1 m 高的实心矮墙（原来只有视觉，玩家能从西南角直接穿出去）。
 // 只在十字步道的四个口子留门，其余全部带碰撞。
 const gardenWall=c.mat('#dedcd2'),gWallH=1.14,gTh=.44,gGap=3.4;
 for(const side of [-1,1]){
  const zEdge=cz+side*(d/2-.22),halfW=w/2-.22;
  for(const dir of [-1,1]){const len=halfW-gGap;c.box(cx+dir*(gGap+len/2),gWallH/2,zEdge,len,gWallH,gTh,gardenWall,true).name='west-garden-wall';}
  const xEdge=cx+side*(w/2-.22),halfD=d/2-.22;
  for(const dir of [-1,1]){const len=halfD-gGap;c.box(xEdge,gWallH/2,cz+dir*(gGap+len/2),gTh,gWallH,len,gardenWall,true).name='west-garden-wall';}
 }
 for(const side of [-1,1]){c.batch(cx+side*(w/2-.22),gWallH+.05,cz,gTh+.12,.12,d-.5,c.mat('#c8c6bb'));c.batch(cx,gWallH+.05,cz+side*(d/2-.22),w-.5,.12,gTh+.12,c.mat('#c8c6bb'));}
 // The crossing walks and the plaza are cut out of the turf, so no blade grows through stone.
 const gardenHoles:readonly (readonly [number,number,number,number])[]=[[cx,cz,5.2,d-10],[cx,cz,w-10,5.2],[cx,cz,15.5,15.5]];
 const gardenLawn={x:cx,z:cz,w:w-6,d:d-6,top:.24,holes:gardenHoles};
 c.lawns.push(gardenLawn);
 buildGrassTufts(c,[gardenLawn],.4,.23);
 // Two crossing walks 5m wide plus a ring around the plaza.
 // 步道顶面抬到 .26（草坪顶面 .24），错开 2cm 消除共面闪烁。
 c.box(cx,.21,cz,5.2,.1,d-10,pave,false,false).name='west-garden-walk-ns';
 c.box(cx,.21,cz,w-10,.1,5.2,pave,false,false).name='west-garden-walk-ew';
 for(const [dx,dz,ww,dd] of [[0,0,w-10,5.6],[0,0,5.6,d-10]])c.batch(cx+dx,.245,cz+dz,ww,.06,dd,curb);
 const plaza=new THREE.Mesh(new THREE.CylinderGeometry(9.1,9.1,.22,48),pave);
 plaza.position.set(cx,.24,cz);plaza.receiveShadow=true;c.scene.add(plaza);plaza.name='west-garden-plaza';
 c.physics.createCollider(RAPIER.ColliderDesc.cylinder(.11,9.1).setTranslation(cx,.24,cz));
 // 石缘顶面 .33，比圆盘顶面（.35）低 2cm：两者原来都停在 .35 上，整块圆盘都在抖（z-fighting）。
 const ring=new THREE.Mesh(new THREE.CylinderGeometry(9.7,9.7,.3,48),c.mat('#b3b0a2'));
 ring.position.set(cx,.18,cz);ring.receiveShadow=true;c.scene.add(ring);ring.name='west-garden-plaza-kerb';
 // Low clipped hedges clip the four lawn quadrants into rooms.
 const hedge=c.mat('#4f6b3f');
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const hx=cx+sx*(w*.26),hz=cz+sz*(d*.26);
  c.box(hx,.55,hz,9,.8,1.5,hedge,true).name='west-garden-hedge';
  c.box(cx+sx*(w*.19),.55,cz+sz*(d*.31),1.5,.8,10,hedge,true);
 }
 // Flower beds: soil strip, stone kerb, dense small blooms.
 const petal=[c.mat('#d0605a'),c.mat('#e2b457'),c.mat('#e8dfc8'),c.mat('#b477a8')];
 const beds:[number,number][]=[[cx-9,cz-9],[cx-9,cz+9],[cx+9,cz-9],[cx+9,cz+9]];
 for(let i=0;i<beds.length;i++){
  const [x1,z1]=beds[i],z2=beds[i][1]+(i%2?1:-1);
  c.box(x1,.28,z1,7,.12,2.2,soil,false,false);
  c.batch(x1,.36,z1,7.2,.12,.18,stone);c.batch(x1,.36,z1+(z2>z1?1.1:-1.1),7.2,.12,.18,stone);
  for(let k=0;k<46;k++){
   const fx=x1-3.2+rnd()*6.4,fz=z1-.9+rnd()*1.8;
   c.batch(fx,.42+rnd()*.12,fz,.1,.1,.1,petal[Math.floor(rnd()*petal.length)]);
   c.batch(fx,.34,fz,.035,.16,.035,c.mat('#4a6b3a'));
  }
 }
 // Benches facing the plaza and a pergola on the north-west corner.
 const wood=c.mat('#8b7454'),iron=c.mat('#465552');
 const bench=(bx:number,bz:number,ry:number)=>{
  c.box(bx,.62,bz,2.4,.14,.62,wood,true,false,ry);
  c.box(bx,.95,bz-.26,2.4,.5,.12,wood,true,false,ry);
  c.batch(bx,.32,bz,2.2,.55,.5,iron);
 };
 bench(cx-11,cz+3.6,0);bench(cx+11,cz-3.6,0);bench(cx-3.6,cz-11,Math.PI/2);bench(cx+3.6,cz+11,Math.PI/2);
 const px=cx-w*.34,pz=cz-d*.32;
 for(const [ox,oz] of [[-2.6,-1.6],[2.6,-1.6],[-2.6,1.6],[2.6,1.6]])c.box(px+ox,1.35,pz+oz,.22,2.7,.22,wood,true);
 for(let i=-3;i<=3;i++)c.batch(px,2.72,pz+i*.85,6.4,.1,.16,wood);
 c.batch(px,2.58,pz,6.6,.1,3.4,c.mat('#7d6a4a'));
 // Path lamps at the four plaza approaches.
 for(const [ox,oz] of [[-7,-7],[7,-7],[-7,7],[7,7]]){
  c.box(cx+ox,.16,cz+oz,.8,.26,.8,c.mat('#8f958c'),true);
  c.box(cx+ox,3.4,cz+oz,.13,6.8,.13,c.mat('#3c413e'),true);
  c.batch(cx+ox,6.72,cz+oz,.9,.14,.5,c.mat('#d9dccd'));
 }
 // Mature park trees: the same instanced kit the avenue trees use, at park scale.
 const parkSpots:TreeSpot[]=[];
 for(let i=0;i<14;i++){
  const a=i/14*Math.PI*2+.2,r=Math.min(w,d)*.4+rnd()*3.2;
  const species=i%5===0?'maple':i%7===3?'ornamental':i%4===1?'elm':'elm';
  parkSpots.push({x:cx+Math.cos(a)*r,z:cz+Math.sin(a)*r,y:.24,species,s:.95+rnd()*.5,seed:4400+i*137,autumn:i===5});
 }
 // A pair framing the plaza, inside the ring of trees.
 parkSpots.push({x:cx-6.5,z:cz-6.5,y:.24,species:'ornamental',s:1.15,seed:9101,bloom:true});
 parkSpots.push({x:cx+6.5,z:cz+6.5,y:.24,species:'ornamental',s:1.05,seed:9102,bloom:true});
 buildTrees(c,parkSpots);
 // A quiet sign so the plot is legible from the avenue.
 c.sign('花园',cx,1.62,cz+d/2-3.4,4.2,1.02,'#3f4b44').name='west-garden-sign';
}

/**
 * East plot: the second 国际学术交流中心 was never built either — the site is a
 * rough experimental field planted with mature maize and sunflowers.
 */
export function buildTestField(c:Campus,cx:number,cz:number,w:number,d:number){
 const rnd=rng(20461);
 const soilMat=new THREE.MeshStandardMaterial({map:groundMap('#8a7454',['#6f5c42','#9c8663','#5f5140','#a8946f'],15000),roughness:1});
 soilMat.userData.surface='soil';
 const ridge=c.mat('#8b7355');
 c.box(cx,.12,cz,w-4,.26,d-4,soilMat,true,false).name='east-field-soil';

 // ---- 成熟玉米 + 向日葵：叶片、雄穗、果穗、花盘都单独建模并实例化 ----
 const farPlants=new Batch3();
 const stalks=new Batch3(),leaves=new Batch3(),tassels=new Batch3(),cobs=new Batch3(),husks=new Batch3();
 const sunStalks=new Batch3(),sunLeaves=new Batch3(),sunDisks=new Batch3(),sunPetals=new Batch3();
 const greenA=new THREE.Color('#6f8f3c'),greenB=new THREE.Color('#8fae4d'),greenC=new THREE.Color('#5a7a33');
 const silkCol=new THREE.Color('#c9a25a');

 const rows=9,rowGap=(d-12)/rows;
 for(let r=0;r<rows;r++){
  const z=cz-d/2+7+r*rowGap;
  c.box(cx,.34,z,w-14,.18,1.5,ridge,true,false);
  for(let lane=0;lane<2;lane++)for(let i=0;i<58;i++){
   const x=cx-w/2+8+i*((w-16)/57)+(lane?.45:0)+rnd()*.18;
   const pz=z+(lane?.5:-.5)+rnd()*.25;
   const h=(2.05+rnd()*.55);           // mature maize, over two metres
   const baseY=.43;
   farPlants.add(new THREE.Vector3(x,baseY,pz),new THREE.Euler(0,i*2.4,0),new THREE.Vector3(1,h,1),greenA);
   stalks.add(new THREE.Vector3(x,baseY+h/2,pz),new THREE.Euler((rnd()-.5)*.06,rnd()*6.28,(rnd()-.5)*.06),new THREE.Vector3(1,h,1),greenC.clone());
   // Long arching leaves up the stalk, alternating sides.
   const nLeaf=12;
   for(let k=0;k<nLeaf;k++){
    const t=.16+k/(nLeaf-1)*.74;
    const a=k*2.4+rnd()*.5;
    const len=(.85+rnd()*.45)*(1.12-t*.3);
    const y=baseY+h*t;
    const pitch=-(.55+rnd()*.62);      // hangs out and down like real maize
    const e=new THREE.Euler(0,a,pitch,'YXZ');
    const off=new THREE.Vector3(x+Math.cos(a)*.05,y,pz+Math.sin(a)*.05);
    const col=(k%3===0?greenA:greenB).clone();
    col.offsetHSL((rnd()-.5)*.02,0,(rnd()-.5)*.08);
    leaves.add(off,e,new THREE.Vector3(len,len*1.15,len),col);
   }
   // Tassel: a slim plume of spikelets at the very top.
   tassels.add(new THREE.Vector3(x,baseY+h+.16,pz),new THREE.Euler(0,rnd()*6.28,0),new THREE.Vector3(1,.42+rnd()*.14,1),silkCol.clone());
   for(let k=0;k<4;k++){
    const a=k*1.6+rnd();
    tassels.add(new THREE.Vector3(x+Math.cos(a)*.06,baseY+h+.05,pz+Math.sin(a)*.06),new THREE.Euler(Math.cos(a)*.35,rnd()*6.28,Math.sin(a)*.35),new THREE.Vector3(.7,.3+rnd()*.1,.7),silkCol.clone());
   }
   // One or two cobs with the husk still wrapped around them.
   for(let k=0;k<(rnd()>.45?2:1);k++){
    const a=rnd()*6.28,y=baseY+h*(.42+rnd()*.16);
    const px2=x+Math.cos(a)*.17,pz2=pz+Math.sin(a)*.17;
    cobs.add(new THREE.Vector3(px2,y,pz2),new THREE.Euler(.55+rnd()*.2,a,0,'YXZ'),new THREE.Vector3(1.15,1.3,1.15),new THREE.Color('#e3c76f'));
    husks.add(new THREE.Vector3(px2,y+.02,pz2),new THREE.Euler(.55,a,0,'YXZ'),new THREE.Vector3(1.20,.86,1.20),greenA.clone());
   }
  }
 }

 // Sunflower bank along the south edge and the east corner: tall stem, big head, nodding.
 for(let i=0;i<30;i++){
  const x=cx-w/2+5+rnd()*(w-10),z=i<21?cz+d/2-6-rnd()*3:cz-d/2+5+rnd()*3;
  const h=1.75+rnd()*.55,baseY=.14;
  sunStalks.add(new THREE.Vector3(x,baseY+h/2,z),new THREE.Euler((rnd()-.5)*.05,rnd()*6.28,(rnd()-.5)*.05),new THREE.Vector3(1.5,h,1.5),greenC.clone());
  for(let k=0;k<3;k++){
   const a=k*2.1+rnd(),t=.35+k*.18,len=.6+rnd()*.35;
   sunLeaves.add(new THREE.Vector3(x,baseY+h*t,z),new THREE.Euler(0,a,-.45-rnd()*.3,'YXZ'),new THREE.Vector3(len,len,len),greenB.clone());
  }
  const nod=.32+rnd()*.22;               // heads hang slightly, as they do when ripe
  const hy=baseY+h,dir=new THREE.Vector3(Math.sin(nod)*.9,Math.cos(nod)*.6,Math.cos(nod)*.9).normalize();
  const head=new THREE.Vector3(x,hy,z).add(dir.clone().multiplyScalar(.03));
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
  sunDisks.add(head,new THREE.Euler().setFromQuaternion(q),new THREE.Vector3(1,1,1),new THREE.Color('#5f3b21').offsetHSL(0,0,(rnd()-.5)*.05));
  sunPetals.add(head,new THREE.Euler().setFromQuaternion(q),new THREE.Vector3(1.05,1,1.05),new THREE.Color('#e8bc4c').offsetHSL((rnd()-.5)*.02,.04,(rnd()-.5)*.05));
 }
 const crops=new THREE.Group();
 crops.name='trial-field-near';
 const parts=[
  stalks.build(c,stalkGeo,c.mat('#ffffff'),'field-maize-stalks'),
  leaves.build(c,leafGeo,new THREE.MeshStandardMaterial({roughness:.85,flatShading:true,side:THREE.DoubleSide}),'field-maize-leaves'),
  tassels.build(c,tasselGeo,c.mat('#ffffff'),'field-maize-tassels'),
  cobs.build(c,cobGeo,c.mat('#ffffff'),'field-maize-cobs'),
  husks.build(c,cobGeo,new THREE.MeshStandardMaterial({roughness:.8,flatShading:true}),'field-maize-husks'),
  sunStalks.build(c,stalkGeo,c.mat('#ffffff'),'field-sunflower-stems'),
  sunLeaves.build(c,sunflowerLeafGeo,new THREE.MeshStandardMaterial({roughness:.85,flatShading:true,side:THREE.DoubleSide}),'field-sunflower-leaves'),
  sunDisks.build(c,sunDiscGeo,new THREE.MeshStandardMaterial({roughness:.85,side:THREE.DoubleSide}),'field-sunflower-disks'),
  sunPetals.build(c,sunPetalGeo,new THREE.MeshStandardMaterial({roughness:.7,side:THREE.DoubleSide,flatShading:true}),'field-sunflower-petals'),
 ];
 for(const mesh of parts)if(mesh)crops.add(mesh);
 c.scene.add(crops);
 // Eight folded leaf silhouettes retain the rows and plant heights at distance.
 const proxy=new THREE.BufferGeometry(),vertices:number[]=[];
 for(let i=0;i<8;i++){
  const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),y=.22+i*.09;
  vertices.push(0,y,0, dx*.33-dz*.13,y+.16,dz*.33+dx*.13, dx*.65,y+.07,dz*.65,
                0,y,0, dx*.65,y+.07,dz*.65, dx*.33+dz*.13,y+.16,dz*.33-dx*.13);
 }
 proxy.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));proxy.computeVertexNormals();
 const far=farPlants.build(c,proxy,new THREE.MeshStandardMaterial({roughness:.9,side:THREE.DoubleSide}),'trial-field-distant',false);
 c.registerDetail(crops,70,far??undefined);

 // Weeds and thistle clumps in the fallow strips between furrows.
 for(let i=0;i<110;i++){
  const x=cx-w/2+4+rnd()*(w-8),z=cz-d/2+4+rnd()*(d-8),h=.3+rnd()*.6;
  c.batch(x,.13+h/2,z,.16,h,.16,c.mat(rnd()>.5?'#6c7a44':'#8a8a52'),rnd()*3);
 }
 // Wire fence: posts every 3.4m, two strands, plus a gate gap on the south side.
 const post=c.mat('#6a6252'),wire=c.mat('#8d8878');
 // 围挡的静态碰撞：整条直线只建一个薄长方体（沿栏杆走向、厚 0.18m、地面以上 1.45m
 // 与柱顶齐平，再往下埋 0.2m 免得从底部钻过）；有门的一侧按门洞切成两段，全场共 5 个 collider。
 const FENCE_TOP=1.45,FENCE_SINK=.2,FENCE_THICK=.18;
 const fenceLine=(x1:number,z1:number,x2:number,z2:number,skip:boolean)=>{
  const len=Math.hypot(x2-x1,z2-z1),n=Math.max(1,Math.round(len/3.4));
  for(let i=0;i<=n;i++){
   const t=i/n;if(skip&&Math.abs(t-.5)<.14)continue;
   c.box(x1+(x2-x1)*t,.72,z1+(z2-z1)*t,.13,1.45,.13,post,false,false);
  }
  // 碰撞体与柱位用同一条 t 序列取连续段，门洞处自然断开。
  const posts=[...Array(n+1).keys()].map(i=>i/n).filter(t=>!(skip&&Math.abs(t-.5)<.14));
  if(!posts.length)return;
  const fenceYaw=Math.atan2(-(z2-z1),x2-x1);
  const solid=(t0:number,t1:number)=>{
   if(t1<=t0)return;
   const ax=x1+(x2-x1)*t0,az=z1+(z2-z1)*t0,bx=x1+(x2-x1)*t1,bz=z1+(z2-z1)*t1;
   const span=Math.hypot(bx-ax,bz-az);if(span<.4)return;
   for(const y of [.62,1.18])c.batch((ax+bx)/2,y,(az+bz)/2,span,.06,.06,wire,fenceYaw);
   c.physics.createCollider(RAPIER.ColliderDesc.cuboid(span/2,(FENCE_TOP+FENCE_SINK)/2,FENCE_THICK/2)
    .setTranslation((ax+bx)/2,(FENCE_TOP-FENCE_SINK)/2,(az+bz)/2)
    .setRotation({x:0,y:Math.sin(fenceYaw/2),z:0,w:Math.cos(fenceYaw/2)}));
  };
  let start=posts[0];
  for(let i=1;i<posts.length;i++){
   if(posts[i]-posts[i-1]>1.5/n){solid(start,posts[i-1]);start=posts[i];}
  }
  solid(start,posts[posts.length-1]);
 };
 fenceLine(cx-w/2+2,cz-d/2+2,cx+w/2-2,cz-d/2+2,false);
 fenceLine(cx-w/2+2,cz+d/2-2,cx+w/2-2,cz+d/2-2,true);
 fenceLine(cx-w/2+2,cz-d/2+2,cx-w/2+2,cz+d/2-2,false);
 fenceLine(cx+w/2-2,cz-d/2+2,cx+w/2-2,cz+d/2-2,false);
 // Field gear: a couple of crates, a water butt and the plot sign.
 c.box(cx+w*.3,.55,cz-d*.34,1.2,.9,1.2,c.mat('#8b7a58'),true);
 c.box(cx+w*.34,.4,cz-d*.28,1.1,.8,.6,c.mat('#7c6c4e'),true);
 c.sign('实验田',cx,1.58,cz+d/2-1.4,4.0,1.0,'#4d4536').name='east-field-sign';
}

/** 公路旁的停车带。预留西侧皮卡位和南侧通行车道。 */
export function buildRoadsideParking(c:Campus,cx:number,cz:number,w:number,d:number){
 const asphalt=c.mat('#505354'),paint=c.mat('#e4e0cf'),rubber=c.mat('#282a2c'),glass=c.mat('#445968');
 c.box(cx,.1,cz,w,.18,d,asphalt,true,false).name='east-parking-deck';
 const bayZ=cz-2.5,bays=22,start=cx-bays*3.4/2;
 for(let i=0;i<=bays;i++)c.batch(start+i*3.4,.20,bayZ,.10,.018,5.6,paint);
 c.batch(cx,.20,bayZ-2.8,bays*3.4,.018,.10,paint);
 const wheels=new Batch3(),hubs=new Batch3();
 const colors=['#adb8bd','#435a71','#b5aca0','#8e5451','#6c7670'];
 for(const [i,bay] of [2,4,5,7,10,12,15,17,18,20].entries()){
  const x=start+(bay+.5)*3.4,z=bayZ+(i%3-1)*.18;
  const coat=c.mat(colors[i%colors.length]),length=i%3===0?4.65:4.2;
  c.box(x,.79,z,1.82,.63,length,coat,true).name='east-parked-car-'+bay;
  c.batch(x,1.32,z-.16,1.54,.57,length*.51,glass);
  c.batch(x,1.62,z-.16,1.48,.09,length*.46,coat);
  for(const side of [-1,1]){
   c.batch(x+side*.77,1.32,z-.1,.06,.55,.12,coat);
   c.batch(x+side*.66,.89,z+length/2,.40,.15,.04,paint);
   c.batch(x+side*.66,.85,z-length/2,.36,.14,.04,c.mat('#a13c37'));
   for(const axle of [-1,1]){
    const rotation=new THREE.Euler(0,0,Math.PI/2);
    wheels.add(new THREE.Vector3(x+side*.86,.51,z+axle*length*.31),rotation,new THREE.Vector3(.32,.22,.32));
    hubs.add(new THREE.Vector3(x+side*.98,.51,z+axle*length*.31),rotation,new THREE.Vector3(.18,.035,.18));
   }
  }
 }
 const cylinder=new THREE.CylinderGeometry(1,1,1,12);
 wheels.build(c,cylinder,rubber,'east-parking-tires');
 hubs.build(c,cylinder,c.mat('#a0a3a5'),'east-parking-hubs');
 c.box(cx+w/2-2,1.38,cz-6,2.3,2.4,2.4,c.mat('#b2aaa0'),true).name='east-parking-booth';
 c.sign('东区停车场',cx+w/2-2,1.8,cz-4.7,2.5,.7,'#374944').name='east-parking-sign';
}
