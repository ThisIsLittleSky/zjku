import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {movementProfile,leanIntent,magnifiedFov} from '../src/locomotion.ts';
import {clearance} from '../src/handling-collision.ts';
const input={moving:true,forward:1,crouch:false,quiet:false,sprint:false,aim:false,lean:false,grounded:true,stamina:100};
test('quiet movement is slower and softer; ADS, leaning and quiet suppress sprint',()=>{
 const walk=movementProfile(input),quiet=movementProfile({...input,quiet:true,sprint:true});
 assert.ok(quiet.speed<walk.speed*.5);assert.ok(quiet.stepWeight<walk.stepWeight*.25);assert.ok(quiet.stepInterval>walk.stepInterval);assert.equal(quiet.sprint,false);
 for(const patch of [{aim:true},{lean:true},{crouch:true},{grounded:false},{forward:-1},{stamina:0}])assert.equal(movementProfile({...input,sprint:true,...patch}).sprint,false);
 assert.equal(movementProfile({...input,sprint:true}).gait,'sprint');
});
test('lean cancels symmetrically and zoom uses optical magnification',()=>{
 assert.equal(leanIntent(true,true,true,false),0);assert.equal(leanIntent(true,false,true,false),-1);assert.equal(leanIntent(false,true,false,false),0);
 for(const base of [65,80,100])for(const zoom of [4,8])assert.ok(Math.abs(Math.tan(base*Math.PI/360)/Math.tan(magnifiedFov(base,zoom)*Math.PI/360)-zoom)<1e-10);
});
test('camera clearance limits lean before a wall and catches off-center obstructions',()=>{
 const wall=new THREE.Mesh(new THREE.BoxGeometry(.1,4,4),new THREE.MeshBasicMaterial());wall.position.x=.4;wall.updateMatrixWorld(true);
 const origin=new THREE.Vector3(0,1.5,0),dir=new THREE.Vector3(1,0,0);
 assert.ok(clearance(origin,dir,.5,[wall],.12)<=.231);assert.equal(clearance(origin,dir.clone().negate(),.5,[wall],.12),.5);
 wall.geometry.dispose();wall.geometry=new THREE.BoxGeometry(.1,.04,.04);wall.position.set(.25,1.6,0);wall.updateMatrixWorld(true);
 assert.ok(clearance(origin,dir,.4,[wall],.1)<.2);wall.geometry.dispose();
});
