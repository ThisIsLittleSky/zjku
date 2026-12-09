import assert from 'node:assert/strict';
import test from 'node:test';
import {pendingGunInput,reloadHint} from '../src/royale/gun-input.ts';
import {type Action,type BagSlot} from '../src/royale/rules.ts';

const gun={kind:'weapon',id:'deagle',clip:7,reserve:10} as const;
const bag:BagSlot[]=[gun,{...gun,clip:3},{kind:'weapon',id:'knife',clip:0,reserve:0}];
const input=(...actions:Action[])=>pendingGunInput(bag,0,actions.map(action=>({action})));

test('R gives an immediate reason for a full magazine, missing reserve or a melee slot',()=>{
  assert.equal(reloadHint(input(),gun,7,false),'弹匣已满');
  assert.equal(reloadHint(input(),{...gun,reserve:0},3,false),'没有备弹');
  assert.equal(reloadHint(input({type:'equip',slot:2}),bag[2],0,false),'当前没有可换弹的枪');
  assert.equal(reloadHint(input(),gun,6,false),'');
});

test('a shot before R can open room in the selected magazine before the snapshot arrives',()=>{
  assert.equal(reloadHint(input({type:'trigger',slot:0}),gun,7,false),'');
  const other=input({type:'equip',slot:1},{type:'trigger',slot:1},{type:'equip',slot:0});
  assert.equal(other.hand,0);
  assert.equal(reloadHint(other,gun,7,false),'弹匣已满');
  assert.equal(reloadHint(input({type:'loot'}),gun,7,false),'');
});

test('switching to another gun cancels pending reload state, including a quick round trip',()=>{
  const reload:Action={type:'reload',slot:0};
  assert.equal(reloadHint(input(reload),gun,3,false),'正在换弹');
  assert.equal(reloadHint(input(),gun,3,true),'正在换弹');
  const other=input(reload,{type:'equip',slot:1});
  assert.equal(other.hand,1);
  assert.equal(reloadHint(other,bag[1],3,true),'');
  const back=input(reload,{type:'equip',slot:1},{type:'equip',slot:0});
  assert.equal(reloadHint(back,gun,3,true),'');
  const empty=input(reload,{type:'equip',slot:4});
  assert.equal(reloadHint(empty,gun,3,true),'正在换弹');
});
