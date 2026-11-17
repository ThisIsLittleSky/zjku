import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {LookInput} from '../src/look-input.ts';
test('normal motion is preserved but pointer-lock recenter spikes are rejected',()=>{
 const input=new LookInput();for(let i=0;i<20;i++)assert.deepEqual(input.sample(7,-2),{x:7,y:-2});
 assert.equal(input.sample(-1600,900),null);assert.deepEqual(input.sample(8,-2),{x:8,y:-2});assert.equal(input.rejected,1);
 input.reset();assert.equal(input.sample(900,0),null);assert.deepEqual(input.sample(12,0),{x:12,y:0});
});
test('YXZ camera quaternion stays continuous through multiple full revolutions',()=>{
 let previous=new THREE.Quaternion();for(let i=0;i<5000;i++){const next=new THREE.Quaternion().setFromEuler(new THREE.Euler(.2,i*.003,0,'YXZ'));if(i)assert.ok(previous.angleTo(next)<.00301);previous=next;}
});
