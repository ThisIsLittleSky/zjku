import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {LandingSpring,surfaceOf,ImpactFeedback} from '../src/feedback.ts';

test('landing settles and gives consistent displacement at different frame rates',()=>{
 const sample=(hz:number)=>{const s=new LandingSpring();s.kick(7);let min=0;for(let i=0;i<hz*2;i++){s.update(1/hz);min=Math.min(min,s.offset);}return {min,end:s.offset};};
 const a=sample(30),b=sample(144);assert.ok(a.min<-.01);assert.ok(Math.abs(a.min-b.min)<.002);assert.ok(Math.abs(a.end)<.00001);
 const soft=new LandingSpring();soft.kick(1.5);assert.equal(soft.update(.1),0);
});
test('contact classification respects explicit surfaces and hit material slots',()=>{
 const stone=new THREE.MeshStandardMaterial(),metal=new THREE.MeshStandardMaterial({metalness:.9});
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(),[stone,metal]);assert.equal(surfaceOf(mesh,1),'metal');assert.equal(surfaceOf(mesh,0),'stone');
 mesh.userData.surface='soil';assert.equal(surfaceOf(mesh),'soil');mesh.userData.drone=0;assert.equal(surfaceOf(mesh),'fabric');
});
test('impact particles and marks remain bounded under sustained fire and expire',()=>{
 const scene=new THREE.Scene(),feedback=new ImpactFeedback(scene),wall=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
 const hit={object:wall,point:new THREE.Vector3(),distance:1,face:{a:0,b:1,c:2,normal:new THREE.Vector3(0,0,1),materialIndex:0}};
 for(let i=0;i<200;i++)feedback.emit(hit);
 feedback.update(1/60);assert.ok(scene.children.length<=49);const particles=scene.children.find(o=>o instanceof THREE.InstancedMesh) as THREE.InstancedMesh;assert.ok(particles.count<=96);
 feedback.update(15);assert.equal(particles.count,0);assert.equal(scene.children.length,1);
});
