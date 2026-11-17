import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {LANDMARKS, type Campus} from './world.ts';

/** Deterministic, instanced broadleaf trees; no downloaded assets or canvas API. */
export function buildVegetation(c:Campus){
 let seed=39071;
 const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
 const range=(a:number,b:number)=>a+rnd()*(b-a);
 const placements:{x:number;z:number;s:number;garden:boolean;species:'elm'|'poplar'|'pine'|'ornamental'|'maple'}[]=[];
 const occupied=(x:number,z:number)=>LANDMARKS.some(b=>Math.abs(x-b.x)<b.w/2+3.1&&Math.abs(z-b.z)<b.d/2+3.1);
 const add=(x:number,z:number,garden=false,forced?:'maple')=>{
  if(occupied(x,z)||placements.some(p=>Math.hypot(p.x-x,p.z-z)<5))return;
  // The two south pedestrian approaches and central sightline remain open.
  if(z>150&&z<213&&(Math.abs(x)<33))return;
  const species=forced??(Math.abs(x)<30?'ornamental':garden?(placements.length%4===0?'pine':'elm'):placements.length%6===0?'poplar':placements.length%7===0?'pine':'elm');
  placements.push({x,z,s:range(.88,1.22)*(garden?range(1,1.25):species==='ornamental'?.85:1),garden,species});
 };
 for(const x of [-220,-103,103,220])for(let z=-282;z<158;z+=15){
  if([61,-69].some(road=>Math.abs(road-z)<11))continue;
  add(x+range(-.65,.65),z+range(-1,1));
 }
 for(const z of [151,76,-54,-269])for(let x=-210;x<220;x+=17){
  if(Math.abs(x)<25||Math.abs(Math.abs(x)-112)<13)continue;
  add(x,z+range(-.6,.6));
 }
 // Smaller trees frame the two long central lawns rather than blocking them.
 for(const z of [81,100,119,138,-8,11,30,49])for(const x of [-12,12])add(x,z);
 for(const x of [-38,38])add(x,157,true);
 // Dense planted bands outside the entrance, with a broad central approach.
 for(let row=0;row<4;row++)for(let x=-215;x<220;x+=13){
  if(Math.abs(x)<43)continue;
  add(x+range(-3,3),207+row*13+range(-3,3),true);
 }
 for(let i=0;i<65;i++)add(range(-410,410),range(-430,-343),true);
 // Rows of red maples along the brick walkways, as in the supplied autumn photo.
 for(const x of [-26,26])for(let z=-64;z<152;z+=14)add(x, z+range(-2.5,2.5), false, 'maple');
 for(const x of [-104,104])for(let z=-64;z<152;z+=19)add(x+range(-2,2), z+range(-3,3), false, 'maple');

 const woodMatrices:THREE.Matrix4[]=[],woodColors:THREE.Color[]=[];
 const leafMatrices:THREE.Matrix4[]=[],leafColors:THREE.Color[]=[];
 const needleMatrices:THREE.Matrix4[]=[],needleColors:THREE.Color[]=[];
 const supportMatrices:THREE.Matrix4[]=[];
 const dummy=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
 const between=(a:THREE.Vector3,b:THREE.Vector3,r:number,arr:THREE.Matrix4[])=>{
  const delta=b.clone().sub(a);
  dummy.position.copy(a).add(b).multiplyScalar(.5);
  dummy.quaternion.setFromUnitVectors(up,delta.clone().normalize());
  dummy.scale.set(r,delta.length(),r);dummy.updateMatrix();arr.push(dummy.matrix.clone());
 };
 const branch=(a:THREE.Vector3,b:THREE.Vector3,r:number)=>{
  between(a,b,r,woodMatrices);
  woodColors.push(new THREE.Color().setHSL(barkTone[0],barkTone[1],barkTone[2]));
 };
 let barkTone:[number,number,number]=[.085,.18,.34];
 const litterGeo=new THREE.CircleGeometry(1,12);
 const litterCanvas=document.createElement('canvas');litterCanvas.width=litterCanvas.height=64;
 const litterCtx=litterCanvas.getContext('2d')!;
 const litterGrad=litterCtx.createRadialGradient(32,32,2,32,32,31);
 litterGrad.addColorStop(0,'rgba(104,46,32,.92)');litterGrad.addColorStop(.62,'rgba(112,52,36,.5)');litterGrad.addColorStop(1,'rgba(112,52,36,0)');
 litterCtx.fillStyle=litterGrad;litterCtx.fillRect(0,0,64,64);
 const litterTex=new THREE.CanvasTexture(litterCanvas);
 const litterMat=new THREE.MeshStandardMaterial({map:litterTex,color:'#ffffff',roughness:1,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 const stone=c.mat('#a3a59b'),soil=c.mat('#625d46');
 placements.forEach((p,index)=>{
  const s=p.s,base=new THREE.Vector3(p.x,.13,p.z),pine=p.species==='pine',poplar=p.species==='poplar',maple=p.species==='maple';
  // Red maples keep the pale grey-white bark of the reference photo; others stay brown.
  barkTone=maple?[.10,.05,.60]:[.085,.18,.34];
  const fork=base.clone().add(new THREE.Vector3(range(-.14,.14)*s,2.9*s,range(-.14,.14)*s));
  branch(base,fork,.22*s);
  const autumn=index%13===0;
  const crownCount=pine?11:poplar?9:maple?10:8;
  for(let j=0;j<crownCount;j++){
   const a=j/crownCount*Math.PI*2+range(-.32,.32);
   const radius=(pine?2.25*(1-j/crownCount*.78):poplar?range(.6,1.0):maple?range(1.3,2.1):range(1.6,2.6))*s;
   const elbow=fork.clone().add(new THREE.Vector3(Math.cos(a)*radius*.48,range(.8,1.25)*s,Math.sin(a)*radius*.48));
   const tip=base.clone().add(new THREE.Vector3(Math.cos(a)*radius,(pine?3.5+j*.42:poplar?4.8+j*.48:maple?range(3.6,5.6):range(4.8,7.2))*s,Math.sin(a)*radius));
   branch(fork,elbow,.11*s);branch(elbow,tip,.065*s);
   for(let k=0;k<3;k++){
    const angle=a+range(-1.1,1.1);
    const start=elbow.clone().lerp(tip,range(.3,.82));
    const end=start.clone().add(new THREE.Vector3(Math.cos(angle)*range(.35,.8)*s,range(.35,.8)*s,Math.sin(angle)*range(.35,.8)*s));
    branch(start,end,.024*s);
   }
   // Individually oriented leaf sprays expose branches through natural gaps.
   for(let k=0;k<(pine?17:maple?26:21);k++){
    const theta=range(0,Math.PI*2),height=range(-1,1),rad=Math.sqrt(1-height*height)*range(.25,1.15)*s;
    dummy.position.set(tip.x+Math.cos(theta)*rad*(poplar?.62:1),tip.y+height*(poplar?1.5:pine?.4:maple?.85:1.05)*s,tip.z+Math.sin(theta)*rad*(poplar?.62:1));
    dummy.rotation.set(range(-Math.PI,Math.PI),range(0,Math.PI*2),range(0,Math.PI*2));
    const size=range(.9,maple?1.25:1.55)*s;dummy.scale.set(size,size,1);dummy.updateMatrix();(pine?needleMatrices:leafMatrices).push(dummy.matrix.clone());
    (pine?needleColors:leafColors).push(new THREE.Color().setHSL(
     pine?.32:maple?range(.975,1.035)%1:autumn?range(.085,.15):range(.22,.29),
     pine?range(.30,.40):maple?range(.58,.78):autumn?range(.45,.66):range(.25,.47),
     pine?range(.21,.29):maple?range(.19,.31):range(.26,.40)));
   }
  }
  if(!p.garden){
   // Slim physical trunks, not invisible collision volumes around the canopy.
   c.physics.createCollider(RAPIER.ColliderDesc.cylinder(1.4*s,.24*s).setTranslation(p.x,1.4*s,p.z));
   c.batch(p.x,.11,p.z,1.9,.12,1.9,soil);
   for(const side of [-1,1]){
    c.batch(p.x+side*1.02,.19,p.z,.14,.22,2.18,stone);
    c.batch(p.x,.19,p.z+side*1.02,1.9,.22,.14,stone);
   }
   // Three timber stakes meet beneath the fork, as in the supplied photographs.
   for(let j=0;j<3;j++){
    const a=j*Math.PI*2/3+.3;
    between(new THREE.Vector3(p.x+Math.cos(a)*.85,.15,p.z+Math.sin(a)*.85),new THREE.Vector3(p.x+Math.cos(a)*.12,1.65*s,p.z+Math.sin(a)*.12),.035,supportMatrices);
   }
  }
  if(maple){
   // Fallen red leaves stain the paving around each maple.
   for(let i=0;i<2;i++){
    const disc=new THREE.Mesh(litterGeo,litterMat);
    disc.rotation.x=-Math.PI/2;
    disc.scale.setScalar(range(1.05,1.75)*s);
    disc.position.set(p.x+range(-.7,.7),.156+i*.002,p.z+range(-.7,.7));
    disc.receiveShadow=true;disc.name='maple-leaf-litter';c.scene.add(disc);
   }
  }
 });

 const makeBatch=(name:string,geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[],colors?:THREE.Color[])=>{
  // Spatial chunks allow the camera to cull foliage outside the view frustum
  // without any camera-angle-based LOD switching or visible tree popping.
  const chunks=new Map<string,number[]>();
  matrices.forEach((m,i)=>{const key=`${Math.floor(m.elements[12]/70)},${Math.floor(m.elements[14]/70)}`;const list=chunks.get(key)??[];list.push(i);chunks.set(key,list);});
  return [...chunks].map(([key,indices])=>{
   const mesh=new THREE.InstancedMesh(geometry,material,indices.length);mesh.name=name+'-'+key;
   indices.forEach((index,i)=>{mesh.setMatrixAt(i,matrices[index]);if(colors)mesh.setColorAt(i,colors[index]);});
   mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();mesh.boundingSphere!.radius+=.15;c.scene.add(mesh);return mesh;
  });
 };
 makeBatch('vegetation-forked-trunks-and-twigs',new THREE.CylinderGeometry(.65,1,1,7),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),woodMatrices,woodColors);
 makeBatch('vegetation-three-leg-tree-supports',new THREE.CylinderGeometry(.8,1,1,5),c.mat('#988366'),supportMatrices);

 const foliage=new THREE.MeshStandardMaterial({map:leafSprayTexture(),color:0xffffff,roughness:.92,side:THREE.DoubleSide,alphaTest:.42});
 c.snowMaterials.push(foliage);
 const leavesMesh=makeBatch('vegetation-individual-leaf-sprays',new THREE.PlaneGeometry(1,1),foliage,leafMatrices,leafColors);
 const wind={value:0};c.scene.userData.leafWind=wind;
 const animate=(shader:THREE.WebGLProgramParametersWithUniforms)=>{shader.uniforms.leafTime=wind;shader.vertexShader='uniform float leafTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.x += sin(leafTime*1.2+instanceMatrix[3].x*.23+instanceMatrix[3].z*.16)*.07*(position.y+.5);');};
 foliage.onBeforeCompile=animate;
 const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:foliage.map,alphaTest:.42,side:THREE.DoubleSide});depth.onBeforeCompile=animate;leavesMesh.forEach(mesh=>mesh.customDepthMaterial=depth);
 const needles=foliage.clone();needles.map=leafSprayTexture(true);needles.onBeforeCompile=animate;
 const pineMesh=makeBatch('vegetation-layered-pine-needles',new THREE.PlaneGeometry(1,1),needles,needleMatrices,needleColors);
 const pineDepth=depth.clone();pineDepth.map=needles.map;pineDepth.onBeforeCompile=animate;pineMesh.forEach(mesh=>mesh.customDepthMaterial=pineDepth);
 c.snowMaterials.push(needles);c.scene.userData.treeSpecies=['elm','poplar','pine','ornamental'];
}

/** CPU-authored leaf spray texture. DataTexture works with the headless Canvas stub. */
function leafSprayTexture(needle=false){
 const size=128,data=new Uint8Array(size*size*4);
 const leaves=needle?Array.from({length:22},(_,i)=>[64+(i%2?1:-1)*(10+(i%5)*6),12+Math.floor(i/2)*9,2.4,18,(i%2?1:-1)*.75]):[
  [65,18,8,16,-.1],[45,31,9,15,-.8],[80,34,8,15,.8],
  [31,47,8,14,-1.0],[59,46,9,15,-.3],[95,50,9,15,1],
  [38,68,8,15,-.9],[76,66,9,15,.7],[57,83,8,15,-.5],
  [92,87,8,14,.9],[67,105,7,13,.2],
 ];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let alpha=0,shade=0;
  for(const [cx,cy,w,h,a] of leaves){
   const dx=x-cx,dy=y-cy,u=dx*Math.cos(a)-dy*Math.sin(a),v=dx*Math.sin(a)+dy*Math.cos(a);
   const longitudinal=v/h;
   if(Math.abs(longitudinal)>=1)continue;
   // Pointed ends, broad leaf shoulders and a narrow illuminated midrib.
   const halfWidth=w*Math.pow(Math.sin((longitudinal+1)*Math.PI/2),.8);
   const edge=halfWidth-Math.abs(u);
   if(edge<0)continue;
   const coverage=Math.min(1,edge*1.2);
   if(coverage>alpha){alpha=coverage;shade=190+Math.round(40*(1-Math.abs(longitudinal)))+(Math.abs(u)<.8?23:0)+(u>0?10:-8);}
  }
  const i=(y*size+x)*4;data[i]=shade;data[i+1]=Math.min(255,shade+6);data[i+2]=Math.max(0,shade-13);data[i+3]=Math.round(alpha*255);
 }
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);texture.name='original-procedural-broadleaf-spray';
 texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
}
