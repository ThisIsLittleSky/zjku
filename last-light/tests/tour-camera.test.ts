import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Mesh,PerspectiveCamera,Vector3} from 'three';
import {frameVisitor} from '../src/tour-camera.ts';
import {clearance} from '../src/handling-collision.ts';

const open=(_:Vector3,offset:Vector3)=>offset.length();

test('tour views stay on opposite sides of the player and keep the body in frame',()=>{
  const feet=new Vector3(22,.145,194);
  for(const fov of [65,80,100])for(const yaw of [0,.5,Math.PI,5.25])for(const height of [1.62,1.8]){
    const camera=new PerspectiveCamera(fov,16/9,.05,2000);
    const forward=new Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    for(const front of [true,false])for(const pitch of [-1.48,0,.12,1.48]){
      assert.ok(frameVisitor(camera,feet,height,yaw,pitch,front,false,false,open));
      assert.equal(camera.position.clone().sub(feet).dot(forward)>0,front);
      assert.equal(camera.getWorldDirection(new Vector3()).dot(forward)<0,front);
      assert.ok(camera.position.y>feet.y);
      for(const y of [0,height]){
        const point=feet.clone();point.y+=y;point.project(camera);
        assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1&&point.z<1);
      }
    }
  }
});

test('tour cameras retract before a wall and show the avatar again in open space',()=>{
  const camera=new PerspectiveCamera(80,16/9,.05,2000);
  const wall=new Mesh(new BoxGeometry(4,6,.1));
  for(const front of [true,false]){
    wall.position.z=front?-.55:.55;wall.updateMatrixWorld();
    const visible=frameVisitor(camera,new Vector3(),1.8,0,0,front,false,false,
      (origin,direction,distance,radius)=>clearance(origin,direction,distance,[wall],radius));
    assert.equal(visible,false);
    assert.ok(Math.abs(camera.position.z)<.5);
    assert.equal(frameVisitor(camera,new Vector3(),1.8,0,0,front,false,false,open),true);
    assert.ok(Math.abs(camera.position.z)>1.5);
  }
});
