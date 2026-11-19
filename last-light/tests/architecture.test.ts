import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {Campus} from '../src/world.ts';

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
 const portico=physics.castRay(new RAPIER.Ray({x:-196,y:1.8,z:-89.5},{x:1,y:0,z:0}),65,true);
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

test('field detail follows viewing distance and maize leaves grow inside the field',()=>{
 const leaves=scene.getObjectByName('field-maize-leaves');
 const near=scene.getObjectByName('trial-field-near');
 const far=scene.getObjectByName('trial-field-distant');
 assert.ok(leaves instanceof THREE.InstancedMesh && near && far);
 const bounds=new THREE.Box3().setFromObject(leaves);
 assert.ok(bounds.min.x>120 && bounds.max.x<200 && bounds.min.z>70 && bounds.max.z<140);
 campus.updateDetail(new THREE.Vector3(21,2,194));
 assert.equal(near.visible,false);assert.equal(far.visible,true);
 campus.updateDetail(new THREE.Vector3(161,2,105));
 assert.equal(near.visible,true);assert.equal(far.visible,false);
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
