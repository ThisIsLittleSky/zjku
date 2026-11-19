import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 宿舍楼门厅：战役里女生就是从这儿走出来的。
 * 一号公寓 A（193,35）和二号公寓 A（-150,55）各一间，门朝南，尺寸 8×6×3.2 m。
 * 里面有前台、公告板、两排长椅和几只行李箱——「有人刚跑出去」的那种乱。
 */
export const DORM_LOBBIES = [
 {x: 193, z: 46.2, name: '一号公寓'},
 {x: -150, z: 43.2, name: '二号公寓'},
] as const;

export function buildDormLobbies(c: Campus) {
 const wall = c.mat('#cfc6bb', .88);
 const floor = c.mat('#77726a', .9);
 const wood = c.mat('#8a6b4b', .8);
 const paper = c.mat('#e6e0cf', .9);
 const dark = c.mat('#42484a', .6);
 const cloth = c.mat('#5b4a63', .9);

 for (const lobby of DORM_LOBBIES) {
  const {x, z} = lobby;
  const w = 8, d = 6, h = 3.2, t = .24;

  c.box(x, .06, z, w, .12, d, floor, true, false);
  c.box(x, h - .1, z, w, .2, d, wall, true, false);

  // 东西两面实墙，北墙通宿舍（做死），南墙中间留 2 m 门洞
  c.box(x - w / 2 + t / 2, h / 2, z, t, h, d, wall, true);
  c.box(x + w / 2 - t / 2, h / 2, z, t, h, d, wall, true);
  c.box(x, h / 2, z - d / 2 + t / 2, w, h, t, wall, true);
  const gate = 2, seg = (w - gate) / 2;
  c.box(x - (gate / 2 + seg / 2), h / 2, z + d / 2 - t / 2, seg, h, t, wall, true);
  c.box(x + (gate / 2 + seg / 2), h / 2, z + d / 2 - t / 2, seg, h, t, wall, true);
  c.box(x, h - (h - 2.3) / 2, z + d / 2 - t / 2, gate, h - 2.3, t, wall, true);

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
