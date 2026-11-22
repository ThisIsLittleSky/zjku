import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 宿舍楼门厅：战役里女生就是从这儿走出来的。
 * 一号公寓只开一个门——东侧 A 栋的西墙上（门朝东，正对三栋楼围出来的中庭）；
 * 二号公寓这轮做成实心门厅，四面不开门（用户要求「1 号公寓只有东侧楼的西侧开门，其他都不开门」）。
 * 尺寸 8×6×3.2 m，里面有前台、公告板、两排长椅和几只行李箱——「有人刚跑出去」的那种乱。
 */
export const DORM_LOBBIES = [
 {x: 174.5, z: 12, name: '一号公寓', door: 'east' as const},
 {x: -150, z: 43.2, name: '二号公寓', door: 'none' as const},
 {x: 195, z: -190, name: '三号公寓', door: 'west' as const},
];

export function buildDormLobbies(c: Campus) {
 const wall = c.mat('#cfc6bb', .88);
 const floor = c.mat('#77726a', .9);
 const wood = c.mat('#8a6b4b', .8);
 const paper = c.mat('#e6e0cf', .9);
 const dark = c.mat('#42484a', .6);
 const cloth = c.mat('#5b4a63', .9);

 for (const lobby of DORM_LOBBIES) {
  const {x, z, door} = lobby;
  const w = 8, d = 6, h = 3.2, t = .24;

  c.box(x, .06, z, w, .12, d, floor, true, false);
  c.box(x, h - .1, z, w, .2, d, wall, true, false);

  // 四面墙先都做实，再按 door 字段开门洞
  c.box(x - w / 2 + t / 2, h / 2, z, t, h, d, wall, true);
  c.box(x + w / 2 - t / 2, h / 2, z, t, h, d, wall, true);
  c.box(x, h / 2, z - d / 2 + t / 2, w, h, t, wall, true);
  c.box(x, h / 2, z + d / 2 - t / 2, w, h, t, wall, true);

  if (door === 'east') {
   const gate = 2, seg = (d - gate) / 2;
   c.box(x + w / 2 - t / 2, h / 2, z - (gate / 2 + seg / 2), t, h, seg, wall, true);
   c.box(x + w / 2 - t / 2, h / 2, z + (gate / 2 + seg / 2), t, h, seg, wall, true);
   c.box(x + w / 2 - t / 2, h - (h - 2.3) / 2, z, t, h - 2.3, gate, wall, true);
   // 门口只留门框 + 门槛 + 一扇门板：以前挑出去那块浅色雨棚像凭空多出的立方体，
   // 正好糊在东侧楼梯西面，玩家路过会撞一脸。
   c.box(x + w / 2 - .04, 1.15, z - 1.05, .12, 2.3, .14, c.mat('#8d8578'), true);
   c.box(x + w / 2 - .04, 1.15, z + 1.05, .12, 2.3, .14, c.mat('#8d8578'), true);
   c.box(x + w / 2 - .04, 2.34, z, .12, .16, 2.24, c.mat('#8d8578'), true);
   c.box(x + w / 2 - .1, 1.06, z, .06, 2.1, 1.9, c.mat('#5f5145'), true);
   c.box(x + w / 2 - .06, .02, z, .12, .04, 2.2, c.mat('#b9b2a4'), false, false);
  }

  if (door === 'west') {
   // 西墙中间 2 m 门洞 + 门楣：三号公寓的 C 字开口朝西，出门直接进广场
   const gate = 2, seg = (d - gate) / 2;
   c.box(x - w / 2 + t / 2, h / 2, z - (gate / 2 + seg / 2), t, h, seg, wall, true);
   c.box(x - w / 2 + t / 2, h / 2, z + (gate / 2 + seg / 2), t, h, seg, wall, true);
   c.box(x - w / 2 + t / 2, h - (h - 2.3) / 2, z, t, h - 2.3, gate, wall, true);
   c.box(x - w / 2 + .04, 1.15, z - 1.05, .12, 2.3, .14, c.mat('#8d8578'), true);
   c.box(x - w / 2 + .04, 1.15, z + 1.05, .12, 2.3, .14, c.mat('#8d8578'), true);
   c.box(x - w / 2 + .04, 2.34, z, .12, .16, 2.24, c.mat('#8d8578'), true);
   c.box(x - w / 2 + .1, 1.06, z, .06, 2.1, 1.9, c.mat('#5f5145'), true);
   c.box(x - w / 2 + .06, .02, z, .12, .04, 2.2, c.mat('#b9b2a4'), false, false);
  }

  // 前台 + 公告板 + 两排长椅 + 行李箱
  c.box(x - 2.6, .55, z - 1.6, 2.6, 1.1, .8, wood, true);
  c.box(x - 2.6, 1.18, z - 1.6, 2.8, .08, .95, wood, false);

  c.box(x + 2.2, 1.9, z - d / 2 + t + .04, 2.4, 1.4, .06, wood, false);
  c.box(x + 2.2, 1.9, z - d / 2 + t + .08, 2.1, 1.15, .02, paper, false);

  for (const dz of [.2, 1.5]) {
   c.box(x + 2.5, .42, z + dz, 2.4, .1, .5, wood, true);
   c.box(x + 2.5, .2, z + dz, .12, .4, .4, dark, false);
  }
  for (const [dx, dz, s] of [[-3.2, 1.9, .8], [-2.2, 2.1, .6], [1.2, 2.0, .7]] as const) {
   c.box(x + dx, .22 * s + .12, z + dz, .7 * s, .5 * s, .45 * s, cloth, true);
  }

  const lamp = new THREE.PointLight('#ffe9c4', 5, 8, 2);
  lamp.position.set(x, h - .45, z);
  c.scene.add(lamp);
 }
}
