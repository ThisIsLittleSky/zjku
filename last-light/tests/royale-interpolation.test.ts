import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceRenderCursor,estimateServerTime,sampleRemote,shortestAngleDelta} from '../src/royale/interpolation.ts';

test('server clock advances from the received snapshot on the monotonic timeline',()=>{
  assert.equal(estimateServerTime(1_000_000,250,425),1_000_175);
  assert.equal(estimateServerTime(1_000_000,250,200),1_000_000);
});

test('remote sample interpolates position and takes the shortest yaw path across pi',()=>{
  const a={t:100,x:0,y:1,z:4,yaw:Math.PI-.1};
  const b={t:200,x:10,y:3,z:-2,yaw:-Math.PI+.1};
  const mid=sampleRemote([a,b],150)!;
  assert.deepEqual([mid.x,mid.y,mid.z],[5,2,1]);
  assert.ok(Math.abs(Math.abs(mid.yaw)-Math.PI)<1e-9);
  assert.ok(Math.abs(shortestAngleDelta(a.yaw,b.yaw)-.2)<1e-9);
});

test('remote sample clamps to buffered endpoints and tolerates duplicate timestamps',()=>{
  const a={t:100,x:1,y:0,z:0,yaw:0};
  const b={t:100,x:3,y:0,z:0,yaw:1};
  assert.equal(sampleRemote([a,b],50),a);
  assert.equal(sampleRemote([a,b],150),b);
  assert.equal(sampleRemote([a,b],100)?.x,1);
  assert.equal(sampleRemote([],100),null);
});

test('render cursor is bounded by available snapshots and never rewinds on delayed arrival',()=>{
  assert.equal(advanceRenderCursor(null,1_250,1_200),1_200);
  assert.equal(advanceRenderCursor(1_150,1_180,1_220),1_180);
  assert.equal(advanceRenderCursor(1_180,1_160,1_170),1_180);
  assert.equal(advanceRenderCursor(null,900,950),900);
});
