import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Rockets,explosionDamage} from '../src/rocket.ts';
import {isSave,WEAPONS} from '../src/state.ts';

test('a fast rocket hits a thin wall once instead of tunneling through it',()=>{
 const scene=new THREE.Scene();const wall=new THREE.Mesh(new THREE.BoxGeometry(10,10,.06));wall.position.z=-2;wall.updateMatrixWorld();
 const impacts:THREE.Vector3[]=[];const rockets=new Rockets(scene,p=>impacts.push(p.clone()));
 rockets.fire(new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,-1));rockets.update(.1,[wall]);
 assert.equal(rockets.active,0);assert.equal(impacts.length,1);assert.ok(Math.abs(impacts[0].z+1.97)<.001);
 rockets.update(.1,[wall]);assert.equal(impacts.length,1);rockets.clear();assert.equal(scene.children.length,0);
});
test('blast damage falls off and does not penetrate cover or extend past its radius',()=>{
 assert.equal(explosionDamage(0),900);assert.ok(explosionDamage(1)>explosionDamage(4));
 assert.equal(explosionDamage(2,true),0);assert.ok(explosionDamage(20)>100);assert.equal(explosionDamage(28),0);assert.equal(explosionDamage(NaN),0);
});
test('new avatar and ammunition fields round-trip while legacy saves remain valid',()=>{
 const legacy={version:3,mode:'campaign',cls:'assault',elapsed:1,stage:0,health:100,armor:100,kills:0,looted:[],unitHealth:Array(38).fill(100),medkits:2,ammo:{deagle:7,ak:30,awp:5},reserve:{deagle:70,ak:150,awp:20},weapon:'ak',position:{x:22,y:1,z:194},yaw:0,pitch:0,weather:'sun'};
 assert.equal(isSave(legacy),true);
 const current={...legacy,character:'furina',thirdPerson:true,weapon:'m72',ammo:{...legacy.ammo,m72:1,thompson:30},reserve:{...legacy.reserve,m72:2,thompson:120}};
 assert.equal(isSave(JSON.parse(JSON.stringify(current))),true);
 const tour={...current,mode:'explore',thirdPerson:false,frontView:true};
 assert.equal(isSave(JSON.parse(JSON.stringify(tour))),true);
 assert.equal(isSave({...tour,frontView:'yes'}),false);
 for(const broken of [{...current,character:'missing'},{...current,thirdPerson:'yes'},{...current,ammo:{...current.ammo,m72:2}},{...current,reserve:{...current.reserve,thompson:-1}},{...current,ammo:legacy.ammo}])assert.equal(isSave(broken),false);
 assert.equal(WEAPONS.m72.capacity,1);
});
