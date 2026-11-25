import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {Campus,LANDMARKS} from '../src/world.ts';

// Geometry/physics checks need no WebGL or browser. This intentionally stubs
// only texture authoring, so it does not claim to validate rendered pixels.
const gradient={addColorStop(){}};
const context={fillRect(){},strokeRect(){},clearRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},arcTo(){},ellipse(){},quadraticCurveTo(){},bezierCurveTo(){},roundRect(){},stroke(){},fill(){},save(){},restore(){},translate(){},rotate(){},scale(){},clip(){},setTransform(){},drawImage(){},fillText(){},strokeText(){},measureText:()=>({width:0}),createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,createPattern:()=>null,getImageData:()=>({data:new Uint8ClampedArray(4)}),putImageData(){}};
globalThis.document={createElement:()=>({width:256,height:256,getContext:()=>({...context})})} as unknown as Document;
THREE.TextureLoader.prototype.load=function(){return new THREE.Texture();};
await RAPIER.init();
const scene=new THREE.Scene();
const physics=new RAPIER.World({x:0,y:-20,z:0});
const campus=new Campus(scene,physics);
await campus.build();
scene.updateMatrixWorld(true);
physics.step();

test('motto and Shiyuan face west, Shifang faces north',()=>{
 for(const [name,expected] of [
  ['motto-west-face',new THREE.Vector3(-1,0,0)],
  ['shiyuan-west-sign',new THREE.Vector3(-1,0,0)],
  ['shifang-north-sign',new THREE.Vector3(0,0,-1)],
  ['zhizhen-c-north-door',new THREE.Vector3(0,0,-1)],
 ] as const){
  const node=scene.getObjectByName(name);assert.ok(node,`${name} exists`);
  const actual=new THREE.Vector3(0,0,1).applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion()));
  assert.ok(actual.distanceTo(expected)<1e-6,`${name} orientation`);
 }
 assert.ok(scene.getObjectByName('shiyuan-west-sign')!.position.x<151);
 assert.ok(scene.getObjectByName('shifang-north-sign')!.position.z<-38);
 // The motto wall stands on the open paving north-east of the sunken plaza.
 const motto=scene.getObjectByName('motto-west-face')!.position;
 assert.ok(motto.x<-70&&motto.x>-100,'motto wall sits on the plaza approach');
 assert.ok(motto.z<-85&&motto.z>-110,'motto wall stands beside the sunken plaza');
});

test('motto interaction reaches the emblem from either side of the wall',()=>{
 const face=scene.getObjectByName('motto-west-face')!;
 const emblem=face.localToWorld(new THREE.Vector3(-10,0,0));
 for(const dx of [-2,2])assert.ok(campus.nearMottoEmblem({x:emblem.x+dx,y:1,z:emblem.z}));
 assert.equal(campus.nearMottoEmblem(face.position),false);
 assert.equal(campus.nearMottoEmblem({...emblem,y:12}),false);
});

test('all campus building wings have solid exterior approaches on all four sides',()=>{
 for(const b of LANDMARKS.filter(b=>b.h>0)){
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const depth=dx?b.w:b.d,span=dx?b.d:b.w;
   for(const y of [1.1,b.h*.45]){
    // Sample off-axis so a courtyard entrance may stay open.
    let blocked=0;
    for(const u of [-.4,-.25,-.1,.1,.25,.4]){
     const start={x:b.x+dx*(depth/2+3)+dz*u*span,y,z:b.z+dz*(depth/2+3)+dx*u*span};
     const hit=physics.castRay(new RAPIER.Ray(start,{x:-dx,y:0,z:-dz}),depth/2+3,true);
     if(hit)blocked++;
    }
    assert.ok(blocked>=2,`${b.name} side ${dx},${dz} height ${y}: ${blocked} solid samples`);
   }
  }
 }
});

test('academic entrances have their distinct references and the axis remains open',()=>{
 assert.ok(scene.getObjectByName('wencui-education-sign'));
 assert.ok(scene.getObjectByName('humanities-south-door'));
 assert.ok(scene.getObjectByName('zhizhen-c-north-glass-strip'));
 assert.ok(scene.getObjectByName('zhizhen-c-north-annex'));
 assert.ok(scene.getObjectByName('zhizhen-c-north-sign'));
 assert.ok(scene.getObjectByName('zhizhen-c-north-apron'));
 assert.ok(scene.getObjectByName('qinmian-rear-block'));
 for(const x of [-17,17]){
  const hit=physics.castRay(new RAPIER.Ray({x,y:1.8,z:148},{x:0,y:0,z:-1}),188,true);
  assert.equal(hit,null,`axial walkway x=${x} must not be occupied by a building`);
 }
 // 勤勉楼南移 19 m 让出跑道之后，柱廊前沿从 z=-89.5 挪到 z=-78.5
 const portico=physics.castRay(new RAPIER.Ray({x:-196,y:1.8,z:-78.5},{x:1,y:0,z:0}),65,true);
 assert.equal(portico,null,'Qinmian colonnade should be physically walkable');
});

test('administration lettering is on the west edge of its south elevation',()=>{
 const sign=scene.getObjectByName('administration-south-west-sign-0');assert.ok(sign);
 assert.ok(sign.position.x>20&&sign.position.x<26,'lettering is beside the central axis');
 assert.ok(sign.position.z>128,'lettering lies on the south elevation');
 assert.ok(new THREE.Vector3(0,0,1).applyQuaternion(sign.quaternion).z>.999);
});

test('complete south name wall retains five original faces and two passable entry gaps',()=>{
 for(let i=0;i<5;i++)assert.ok(scene.getObjectByName(`gate-original-name-${i}`));
 const wall=physics.castRay(new RAPIER.Ray({x:0,y:1,z:194},{x:0,y:0,z:-1}),22,true);
 assert.ok(wall,'the central name wall must be solid');
 for(const x of [-22,22]){
  const gap=physics.castRay(new RAPIER.Ray({x,y:1,z:194},{x:0,y:0,z:-1}),30,true);
  assert.equal(gap,null,`entry gap x=${x} should remain walkable`);
 }
});

test('Mingde has parallel main blocks and an accessible western courtyard',()=>{
 assert.ok(scene.getObjectByName('mingde-a-main'));
 assert.ok(scene.getObjectByName('mingde-b-main'));
 const ray=new RAPIER.Ray({x:-100,y:1.8,z:-164},{x:1,y:0,z:0});
 const hit=physics.castRay(ray,50,true);
 assert.ok(hit);
 assert.ok(hit.timeOfImpact>30,'western courtyard must not be sealed by a fabricated wing');
});

test('all architectural and instanced geometry has finite transforms',()=>{
 let meshes=0,instances=0;
 scene.traverse(node=>{
  assert.ok(node.matrixWorld.elements.every(Number.isFinite),node.name||node.type);
  if(node instanceof THREE.Mesh){meshes++;const positions=node.geometry.attributes.position;assert.ok(Array.from(positions.array).every(Number.isFinite));}
  if(node instanceof THREE.InstancedMesh){instances+=node.count;assert.ok(Array.from(node.instanceMatrix.array).every(Number.isFinite));}
 });
 assert.ok(meshes>100);assert.ok(instances>10000);
 console.log(`Geometry audit: ${meshes} mesh objects, ${instances} instanced details.`);
});

test('render batching preserves static bullet occlusion and dynamic props',()=>{
 const ray=new THREE.Raycaster(new THREE.Vector3(0,12,84),new THREE.Vector3(-1,0,0),0,30);
 const hit=ray.intersectObjects(campus.solids,false)[0];
 assert.ok(hit&&hit.distance>19&&hit.distance<21,'Zhixing remains a raycast blocker after batching');
 assert.equal(hit.object.visible,false,'collision proxy is not rendered twice');
 assert.ok(campus.bodies.every(({mesh})=>mesh.visible),'dynamic boxes retain their moving meshes');
});

test('mature crops and the roadside parking occupy separate plots',()=>{
 const deck=scene.getObjectByName('east-parking-deck');
 assert.ok(deck&&scene.getObjectByName('east-parking-booth')&&scene.getObjectByName('east-parking-sign'));
 for(const name of ['field-maize-cobs','field-sunflower-disks','trial-field-distant','east-parking-tires','east-parked-car-2'])assert.ok(scene.getObjectByName(name),name);
 const bounds=new THREE.Box3().setFromObject(deck);
 assert.ok(bounds.min.z>135.5 && bounds.max.z<159.5);
});

test('spatial queries preserve ray distances for campus geometry and moving obstacles',()=>{
 const origin=new THREE.Vector3(),end=new THREE.Vector3();
 const ray=new THREE.Raycaster();
 // Several elevations cross walls, tree limbs, railings and the field perimeter.
 for(const [x,z] of [[21,151],[-17,104],[0,194],[-169,-206],[161,105],[-158,105]]){
  for(let i=0;i<16;i++){
   origin.set(x,1+(i%4)*.8,z);
   const dir=new THREE.Vector3(Math.cos(i*.71),0,Math.sin(i*.71));
   ray.set(origin,dir);ray.far=48;ray.ray.at(ray.far,end);
   const full=ray.intersectObjects(campus.solids,false)[0];
   const indexed=ray.intersectObjects(campus.solidIndex.query(origin,end,.01),false)[0];
   assert.equal(!!indexed,!!full);
   if(full&&indexed)assert.ok(Math.abs(full.distance-indexed.distance)<1e-4);
  }
 }
 const moving=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
 campus.solidIndex.addDynamic(moving);
 moving.position.set(804,1,800);moving.updateMatrixWorld(true);
 origin.set(800,1,800);ray.set(origin,new THREE.Vector3(1,0,0));ray.far=6;ray.ray.at(6,end);
 assert.equal(ray.intersectObjects(campus.solidIndex.query(origin,end,0))[0]?.object,moving);
 campus.solidIndex.removeDynamic(moving);
 assert.equal(ray.intersectObjects(campus.solidIndex.query(origin,end,0)).length,0);
 moving.geometry.dispose();moving.material.dispose();
});

test('integrated trees restore their full canopy for close, magnified and native views',()=>{
 const far=scene.getObjectsByProperty('type','Mesh').find(mesh=>mesh.name.startsWith('vegetation-leaf-clusters-')&&mesh.name.endsWith('-distant'));
 assert.ok(far instanceof THREE.InstancedMesh);
 const near=scene.getObjectByName(far.name.slice(0,-'-distant'.length));
 assert.ok(near instanceof THREE.InstancedMesh && near.count>far.count);
 const bounds=new THREE.Box3().setFromObject(near);
 const position=bounds.getCenter(new THREE.Vector3());
 campus.useDiffuseSurfaces(true);
 campus.updateDetail(position);assert.ok(near.visible&&!far.visible);
 position.x=bounds.max.x+130;
 campus.updateDetail(position);assert.ok(!near.visible&&far.visible);
 campus.updateDetail(position,3);assert.ok(near.visible&&!far.visible);
 campus.useDiffuseSurfaces(false);
 campus.updateDetail(position);assert.ok(near.visible&&!far.visible);
});
