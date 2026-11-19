import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 战役专用的几处「场地道具」：拔河绳、加特林底座、C4 点位、商店柱廊、楼顶检修平台。
 * 都用 Campus.box 拼，方便统一减面/换模型；每一处都只做「看起来有这回事」，
 * 真正的交互逻辑在 campaign/script.ts 的步骤里。
 */
export const CAMPAIGN_PROPS = {
 rope: {x: -22, z: -120},
 minigun: {x: -169, z: -206},
 c4: {x: -30, z: -172},
 shop: {x: -168, z: -101},
 roofDeck: {x: 57, z: 30, y: 24.2},
};

export function buildCampaignProps(c: Campus) {
 const rope = c.mat('#c9b48a', .95);
 const post = c.mat('#6b6257', .8);
 const steel = c.mat('#4a4f52', .45);
 const dark = c.mat('#2c2f30', .6);
 const concrete = c.mat('#b0aca3', .9);
 const cloth = c.mat('#7c3b34', .9);

 // ── 明德楼 A 前的拔河绳：两端立柱，中间一条 18 m 的绳子，红布标在中点
 {
  const {x, z} = CAMPAIGN_PROPS.rope;
  for (const dz of [-9, 9]) {
   c.box(x, 1.1, z + dz, .3, 2.2, .3, post, true);
   c.box(x, 2.2, z + dz, .5, .12, .5, steel, false);
  }
  c.box(x, 1.05, z, .12, .12, 18, rope, false);
  c.box(x, 1.12, z, .2, .06, .5, cloth, false);
  // 对面十个人的站位标记（脚下一圈白灰），玩家能直观看出「绳子那头有人」
  for (let i = 0; i < 10; i++) {
   c.box(x + (i % 2 ? .9 : -.9), .03, z + 3 + Math.floor(i / 2) * 1.4, .5, .06, .5, concrete, false);
  }
 }

 // ── 操场中心的加特林底座：六边形台 + 立柱 + 三根枪管示意
 {
  const {x, z} = CAMPAIGN_PROPS.minigun;
  c.box(x, .18, z, 3.2, .36, 3.2, concrete, true);
  c.box(x, .52, z, 1.8, .5, 1.8, steel, true);
  c.box(x, 1.1, z, .5, .8, .5, dark, true);
  for (const dz of [-.22, 0, .22]) c.box(x, 1.62, z + dz, .16, .16, 2.2, dark, false);
  // 弹药箱：加特林「无限备弹」的视觉交代
  c.box(x + 1.5, .35, z + 1.2, .9, .5, .6, dark, true);
  c.box(x - 1.4, .3, z - 1.3, .8, .45, .6, dark, true);
 }

 // ── 明德楼 B 座前的 C4 点位：一小块水泥台 + 黄黑警示条
 {
  const {x, z} = CAMPAIGN_PROPS.c4;
  const warn = c.mat('#c9a227', .8);
  c.box(x, .12, z, 2.4, .24, 2.4, concrete, true);
  c.box(x, .26, z, 2.4, .04, .2, warn, false);
  c.box(x, .26, z - 1.1, 2.4, .04, .2, warn, false);
  c.box(x, .26, z + 1.1, 2.4, .04, .2, warn, false);
 }

 // ── 勤勉楼柱廊里的商店位：四根柱子 + 雨棚 + 三只货箱
 {
  const {x, z} = CAMPAIGN_PROPS.shop;
  for (const dx of [-4.2, -1.4, 1.4, 4.2]) c.box(x + dx, 1.9, z, .46, 3.8, .46, post, true);
  c.box(x, 3.9, z, 10, .22, 3.4, cloth, false);
  c.box(x - 3.4, .4, z + .9, 1.1, .8, .8, dark, true);
  c.box(x, .35, z + .9, .9, .7, .7, dark, true);
  c.box(x + 3.4, .4, z + .9, 1.2, .8, .8, dark, true);
 }

 // ── 至真楼 A/B 楼缝里那部爬梯 + 楼顶检修平台
 {
  const {x, z, y} = CAMPAIGN_PROPS.roofDeck;
  // 楼缝里的垂直爬梯
  for (let i = 0; i < 34; i++) {
   const ry = .6 + i * .72;
   c.box(x, ry, z, .9, .08, .08, steel, false);
  }
  c.box(x - .42, 12.4, z, .1, 24.8, .1, steel, false);
  c.box(x + .42, 12.4, z, .1, 24.8, .1, steel, false);
  // 楼顶平台 3 × 3 m + 一圈栏杆
  c.box(x, y, z, 3.2, .24, 3.2, concrete, true);
  for (const [dx, dz, w, d] of [
   [0, 1.6, 3.2, .1],
   [0, -1.6, 3.2, .1],
   [1.6, 0, .1, 3.2],
   [-1.6, 0, .1, 3.2],
  ]) {
   c.box(x + dx, y + .62, z + dz, w, .06, d, steel, false);
   c.box(x + dx, y + .3, z + dz, w + .02, .06, d + .02, steel, false);
  }
 }

 const light = new THREE.PointLight('#ffe6b8', 3, 8, 2);
 light.position.set(CAMPAIGN_PROPS.shop.x, 3.2, CAMPAIGN_PROPS.shop.z);
 c.scene.add(light);
}
