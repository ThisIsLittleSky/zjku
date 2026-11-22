import test from 'node:test';
import assert from 'node:assert/strict';
import {objectiveReady,isSave,OBJECTIVES} from '../src/state.ts';
test('campaign objectives require a cleared zone and player proximity',()=>{
 assert.equal(OBJECTIVES.length,7);
 assert.equal(OBJECTIVES[0].kind,'reach');
 assert.equal(OBJECTIVES[OBJECTIVES.length-1].kind,'extract');
 assert.equal(objectiveReady(1,1,3),false);
 assert.equal(objectiveReady(1,0,30),false);
 assert.equal(objectiveReady(1,0,4),true);
 assert.equal(objectiveReady(OBJECTIVES.length,0,1),false);
});
test('save validation rejects malformed data, invalid gear and out-of-bounds positions',()=>{
 const good={version:3,mode:'campaign',cls:'assault',elapsed:1,stage:0,health:100,armor:100,kills:0,looted:[],unitHealth:Array(38).fill(100),medkits:2,ammo:{deagle:7,ak:30,awp:5},reserve:{deagle:70,ak:150,awp:20},weapon:'ak',position:{x:22,y:1,z:194},yaw:0,pitch:0,weather:'sun'};
 assert.equal(isSave(good),true);
 for(const value of [null,{}, {...good,version:2},{...good,cls:'medic'},{...good,weapon:'unknown'},{...good,position:{x:Infinity,y:0,z:0}},{...good,health:-1},{...good,armor:101},{...good,stage:7},{...good,looted:['made-up-item']},{...good,ammo:{ak:-100}},{...good,unitHealth:Array(513).fill(100)},{...good,unitHealth:[-1]}])assert.equal(isSave(value),false);
});
