import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {dragonHitTarget,prepareDragon} from '../src/dragon-hit-target.ts';

// Load the shipped skeleton and triangles without a DOM or GPU.
const bytes=readFileSync(new URL('../public/models/boss/red_dragon.glb',import.meta.url));
const asset=await new GLTFLoader().register(()=>({name:'skipTextures',loadTexture:async()=>null}))
 .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');

function dragon(){
 const model=clone(asset.scene),actor=new THREE.Group();
 const clip=(name:string)=>asset.animations.find(c=>c.name.endsWith('|'+name))!;
 const flight=prepareDragon(model,clip('flightTest'),clip('flight_fire'));
 actor.add(model);actor.scale.setScalar(.72);actor.position.set(-150,8.2,47);
 const target=dragonHitTarget(model,3);
 return {model,actor,flight,target};
}

test('a freshly cloned dragon spans 5.76 m with finite pose times',()=>{
 const {actor,flight}=dragon();
 flight.mixer.update(1/60);
 assert.ok(Number.isFinite(flight.fly.time)&&Number.isFinite(flight.dive.time));
 actor.updateMatrixWorld(true);
 const span=new THREE.Box3().setFromObject(actor,true).getSize(new THREE.Vector3()).x;
 assert.ok(Math.abs(span-5.76)<.001,`wing span ${span}`);
});

test('the dragon hit surface follows the visible skin through flight, blending and diving',()=>{
 const {actor,model,flight,target}=dragon();
 const up=new THREE.Vector3(0,1,0),ray=new THREE.Raycaster();
 const samples=['EyeL_068','chest_043','wingMiddle4L_019','wingMiddle4R_0158','tail13_0111'];
 for(const blend of [0,.5,1]){
  flight.fly.setEffectiveWeight(1-blend);flight.dive.setEffectiveWeight(blend);
  flight.mixer.update(1/60);
  actor.rotation.y=.3+blend;
  actor.updateMatrixWorld(true);
  model.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.computeBoundingSphere();});
  const shift=new THREE.Vector3(3,-1,2);
  const shots=samples.map(name=>{
   const origin=model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()).addScaledVector(up,-6);
   ray.set(origin,up);
   const actual=ray.intersectObject(model,true)[0];
   assert.ok(actual,`reference surface at ${name}`);
   return {name,origin,distance:actual.distance};
  });
  // Move between rendering and the shot, without a renderer to refresh matrices.
  actor.position.add(shift);
  for(const {name,origin,distance} of shots){
   ray.set(origin.add(shift),up);
   const hit=ray.intersectObject(target,true)[0];
   assert.ok(hit&&Math.abs(hit.distance-distance)<.0001,`${name}, blend ${blend}`);
   assert.equal(hit.object.userData.drone,3);
   assert.equal(hit.object.userData.bossWeakpoint,name==='EyeL_068');
  }
 }
});

test('short rays, intervening cover and empty space around the dragon stay clear',()=>{
 const {actor,target}=dragon();
 const from=actor.position.clone().setY(1.6);
 const ray=new THREE.Raycaster(from,new THREE.Vector3(0,1,0),0,1);
 assert.equal(ray.intersectObject(target).length,0);
 ray.far=20;
 assert.ok(ray.intersectObject(target).length);
 const cover=new THREE.Mesh(new THREE.BoxGeometry(1,1,1));
 cover.position.copy(from).y+=2;
 cover.updateMatrixWorld(true);
 assert.equal(ray.intersectObjects([target,cover])[0].object,cover);
 ray.ray.origin.add(new THREE.Vector3(2,0,2));
 assert.equal(ray.intersectObject(target).length,0);
});
