import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {headingDegrees,targetOffset} from '../src/compass.ts';
import {clearVehicleOverlap,createVehicleCollider} from '../src/vehicle-placement.ts';

test('compass keeps east on the right of north and wraps across 000°',()=>{
 const eye={x:128,z:153},north={x:128,z:123},east={x:161,z:153};
 assert.equal(headingDegrees(-Math.PI/2),90);
 assert.equal(headingDegrees(Math.PI/2),270);
 assert.equal(targetOffset(0,eye,east),90);
 assert.equal(targetOffset(90,eye,east),0);
 assert.equal(targetOffset(135,eye,east),-45);
 assert.equal(targetOffset(359,eye,north),1);
 assert.equal(targetOffset(1,eye,north),-1);
 assert.ok(targetOffset(0,{x:120,z:153},north)>0);
});

test('parking bay is passable before reveal and occupied players get a clear exit',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:-9.81,z:0});
 try{
  world.createCollider(RAPIER.ColliderDesc.cuboid(41,.09,10).setTranslation(161,.1,148.5));
  const yaw=Math.PI/2,base={x:128,y:.19,z:153};
  const previous=createVehicleCollider(world,base,yaw);
  world.step();world.removeRigidBody(previous.parent()!);
  const actor=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(123,1.07,153));
  const player=world.createCollider(RAPIER.ColliderDesc.capsule(.5,.35),actor);
  const controller=world.createCharacterController(.02);
  world.step();
  controller.computeColliderMovement(player,{x:10,y:0,z:0});
  assert.ok(controller.computedMovement().x>9.9);
  const vehicle=createVehicleCollider(world,base,yaw);
  assert.equal(clearVehicleOverlap(world,player,vehicle,yaw),undefined);
  actor.setTranslation({x:128,y:1.07,z:153},true);
  const exit=clearVehicleOverlap(world,player,vehicle,yaw);
  assert.ok(exit&&Math.abs(exit.z-153)>1.65);
  world.createCollider(RAPIER.ColliderDesc.cuboid(.6,1,.6).setTranslation(exit.x,1,exit.z));
  world.step();
  const other=clearVehicleOverlap(world,player,vehicle,yaw);
  assert.ok(other&&(other.z-153)*(exit.z-153)<0);
  actor.setTranslation(other,true);world.step();
  controller.computeColliderMovement(player,{x:0,y:0,z:153-other.z});
  assert.ok(Math.abs(controller.computedMovement().z)<.3);
  controller.computeColliderMovement(player,{x:2,y:0,z:0});
  assert.ok(controller.computedMovement().x>1.9);
 }finally{world.free();}
});
