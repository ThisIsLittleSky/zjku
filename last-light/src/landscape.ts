import * as THREE from 'three';
import type {Campus} from './world.ts';

/** The aerial reference's two axial gardens, pedestrian paving and planted forecourts. */
export function buildAxisLandscape(c:Campus){
 const stone=c.mat('#b5b4a8'),dark=c.mat('#858e85'),soil=c.mat('#5f614a'),grass=c.mat('#788168');
 const pavingMap=c.texture('pavement');pavingMap.repeat.set(6,24);
 const paving=new THREE.MeshStandardMaterial({map:pavingMap,roughness:.96});c.snowMaterials.push(paving);
 for(const x of [-15,15]){
  c.box(x,.12,100,8,.08,105,paving,false,false);
  c.box(x,.12,4,8,.08,95,paving,false,false);
  for(const z of [100,4])for(const side of [-1,1])c.batch(x+side*3.85,.167,z,.18,.025,z===100?105:95,dark);
 }
 // Narrow planting beds between facade aprons and the south road.
 for(const [x,z,w,d] of [[-61,137,54,7],[57,138,48,7],[-61,44,58,5],[67,44,55,5],[-68,-45,51,5],[58,-48,59,4]]){
  c.box(x,.1,z,w,.2,d,grass,false,false);
  for(const side of [-1,1])c.batch(x,.2,z+side*d/2,w+.3,.25,.22,stone);
  for(const side of [-1,1])c.batch(x+side*w/2,.2,z,.22,.25,d,stone);
 }
 // Square stone bands break the paved axis into the same repeated garden bays.
 for(const z of [81,100,119,138,-8,11,30,49])for(const x of [-12,12]){
  c.batch(x,.16,z,3.8,.15,3.8,soil);
  for(const side of [-1,1]){c.batch(x+side*2,.23,z,.18,.25,4.2,stone);c.batch(x,.23,z+side*2,4,.25,.18,stone);}
 }
 // Sidewalk kerbs are interrupted at intersections and the axis crossings.
 for(const z of [166,61,-69])for(const side of [-1,1])for(let x=-225;x<227;x+=1.5){
  if(Math.abs(x)<27||Math.abs(Math.abs(x)-112)<10)continue;
  c.batch(x,-.005,z+side*6.7,1.45,.3,.28,stone);
 }
 for(const x of [-112,112])for(const side of [-1,1])for(let z=-282;z<160;z+=1.5){
  if([166,61,-69,-280].some(v=>Math.abs(v-z)<8))continue;
  c.batch(x+side*6.7,-.005,z,.28,.3,1.45,stone);
 }
 for(const z of [166,61,-69])for(const x of [-21,21]){
  for(let k=-3;k<=3;k++)c.batch(x,.15,z+k*1.6,3.4,.015,.75,c.mat('#cdd0bd'));
  for(const side of [-1,1]){c.batch(x,.158,z+side*8,3.8,.06,.7,c.mat('#bcac7f'));for(let i=-5;i<=5;i++)c.batch(x+i*.32,.197,z+side*8,.08,.02,.55,c.mat('#d2c39c'));}
 }
 // Utility lids and linear drain grilles, flush with walking surfaces.
 for(const x of [-17,17])for(const z of [153,91,53,-15,-56,-91]){
  c.batch(x,.151,z,.72,.025,.72,c.mat('#55675d'));
  for(let k=-2;k<=2;k++)c.batch(x+k*.12,.168,z,.04,.015,.59,c.mat('#839084'));
 }
 // Flag mast in the main plaza, outside both pedestrian lanes.
 const mast=new THREE.Mesh(new THREE.CylinderGeometry(.045,.095,12,10),c.mat('#aab8ad',.2));mast.position.set(0,6.3,68);mast.castShadow=true;c.scene.add(mast);
 c.box(0,.24,68,2.7,.42,2.7,stone,true);
 const flag=new THREE.Mesh(new THREE.PlaneGeometry(2.0,1.3,12,6),c.mat('#ad332b'));
 const fp=flag.geometry.attributes.position;for(let i=0;i<fp.count;i++)fp.setZ(i,Math.sin(fp.getX(i)*4+fp.getY(i)*2)*.1);flag.geometry.computeVertexNormals();flag.material.side=THREE.DoubleSide;flag.position.set(1,11.4,68);c.scene.add(flag);
 buildFlowers(c);
}

function buildFlowers(c:Campus){
 let seed=7261;const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
 // A shallow five-lobed cup reads as one flower head from above and from the path.
 const cup=new THREE.BufferGeometry(),vertices=[0,.02,0],indices:number[]=[];
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,r=i%2?.045:.1;
  vertices.push(Math.cos(a)*r,i%2?.006:.026,Math.sin(a)*r);
  indices.push(0,(i+1)%10+1,i+1);
 }
 cup.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));cup.setIndex(indices);cup.computeVertexNormals();
 const petalMat=new THREE.MeshStandardMaterial({roughness:.85,side:THREE.DoubleSide});
 const leafGeo=new THREE.OctahedronGeometry(1),leafMat=c.mat('#567341');
 const beds=[{x:0,z:180.5,w:35,d:1.2},{x:0,z:135,w:16,d:1.0},{x:0,z:75,w:16,d:1.0},{x:0,z:50,w:16,d:.8},{x:0,z:-10,w:16,d:.8},{x:-80,z:139,w:10,d:1.1},{x:78,z:139,w:10,d:1.1}];
 const pose=new THREE.Object3D(),color=new THREE.Color();
 for(const bed of beds){
  c.batch(bed.x,.15,bed.z,bed.w,.17,bed.d,c.mat('#565e42'));
  const count=Math.ceil((bed.w-.12)/.28)*Math.ceil((bed.d-.1)/.3);
  const petals=new THREE.InstancedMesh(cup,petalMat,count);
  const foliage=new THREE.InstancedMesh(leafGeo,leafMat,count*2);
  let i=0;
  for(let x=-bed.w/2+.12;x<bed.w/2;x+=.28)for(let z=-bed.d/2+.1;z<bed.d/2;z+=.3){
   const xx=bed.x+x+(rnd()-.5)*.16,zz=bed.z+z+(rnd()-.5)*.12,h=.18+rnd()*.14;
   c.batch(xx,.16+h/2,zz,.014,h,.014,c.mat('#44663a'));
   color.setHSL(rnd()<.78?.13:.03,.62,.55+rnd()*.16);
   pose.position.set(xx,.16+h,zz);pose.rotation.set(.12,i*2.4,.14);pose.scale.setScalar(1);
   pose.updateMatrix();petals.setMatrixAt(i,pose.matrix);petals.setColorAt(i,color);
   for(let j=0;j<2;j++){
    pose.position.set(xx+(j-.5)*.1,.2+h*.45,zz);pose.rotation.set(.6,j*2,1.1);
    pose.scale.set(.12,.042,.05);pose.updateMatrix();foliage.setMatrixAt(i*2+j,pose.matrix);
   }
   i++;
  }
  petals.count=i;foliage.count=i*2;petals.name='landscape-yellow-and-coral-flowers';
  petals.receiveShadow=foliage.receiveShadow=true;c.scene.add(petals,foliage);
 }
}
