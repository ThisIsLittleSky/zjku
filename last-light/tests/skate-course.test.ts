import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import {SkateCourse,SkateProgress,SKATE_FLOOR,SKATE_START,SKATE_GATES} from '../src/skate-course.ts';

test('skate gates reject walking, bypasses and air crossings without landings',()=>{
 const p=new SkateProgress();
 p.sample(-96,-94,-140,SKATE_FLOOR,true);assert.equal(p.index,0);
 p.sample(-96,-94,-143,SKATE_FLOOR+1,false);assert.equal(p.crossed,false);
 p.sample(-96,-94,-140,SKATE_FLOOR+.7,false);assert.equal(p.index,0);
 p.sample(-94,-93.8,-140,SKATE_FLOOR,true);assert.equal(p.index,1);
 p.sample(-94,-93,-140,SKATE_FLOOR,true);assert.equal(p.index,1);
});
test('real capsule clears all three course obstacles with timed jumps',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:-20,z:0});
 world.createCollider(RAPIER.ColliderDesc.cuboid(12,.1,8).setTranslation(-91,SKATE_FLOOR-.1,-140));
 const course=new SkateCourse(new THREE.Scene(),world);
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(SKATE_START.x,SKATE_START.y,SKATE_START.z));
 const collider=world.createCollider(RAPIER.ColliderDesc.capsule(.5,.35),body);
 const controller=world.createCharacterController(.02);controller.disableAutostep();
 let vy=0,grounded=false;const dt=1/60;const jumped=new Set<number>();
 for(let i=0;i<700;i++){
  const p=body.translation(),gate=SKATE_GATES[course.progress.index];
  if(grounded&&gate!==undefined&&gate-p.x<1.35&&!jumped.has(gate)){vy=5.8;jumped.add(gate);}
  vy=Math.max(-20,vy-20*dt);
  controller.computeColliderMovement(collider,{x:3.5*dt,y:vy*dt,z:0});
  assert.equal(course.hitObstacle(controller),false);
  const d=controller.computedMovement();grounded=controller.computedGrounded();
  const next={x:p.x+d.x,y:p.y+d.y,z:p.z};body.setNextKinematicTranslation(next);world.step();
  course.progress.sample(p.x,next.x,next.z,next.y-.85,grounded);
  if(grounded)vy=-1;
  if(next.x>-83.5)break;
 }
 assert.equal(course.progress.index,3);
 world.free();
});
