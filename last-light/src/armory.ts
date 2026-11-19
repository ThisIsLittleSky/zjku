import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 行政楼南侧的秘密武器库。设计稿里那间「6 × 5 × 3.2 m 的小房间」：
 * 门朝南，北墙挂枪，角落堆奖杯和奖状——老师说是他的秘密仓库。
 * 位置贴着行政办公楼南墙（楼的 z 到 128.5），门口留 1.6 m 的门洞。
 */
export const ARMORY = {x: 55, z: 132.2, w: 6, d: 5, h: 3.2};

export function buildArmory(c: Campus) {
 const {x, z, w, d, h} = ARMORY;
 const wall = c.mat('#d6cfbd', .86);
 const trim = c.mat('#9a9182', .74);
 const floor = c.mat('#6d685e', .92);
 const steel = c.mat('#4c5150', .45);
 const brass = c.mat('#b08b4a', .5);

 // 地面与天花板
 c.box(x, .06, z, w, .12, d, floor, true, false);
 c.box(x, h - .1, z, w, .2, d, trim, true, false);

 const t = .26;
 // 西 / 东 / 北三面实墙
 c.box(x - w / 2 + t / 2, h / 2, z, t, h, d, wall, true);
 c.box(x + w / 2 - t / 2, h / 2, z, t, h, d, wall, true);
 c.box(x, h / 2, z - d / 2 + t / 2, w, h, t, wall, true);
 // 南墙：中间留 1.6 m 的门洞，上面补门楣
 const gate = 1.6, seg = (w - gate) / 2;
 c.box(x - (gate / 2 + seg / 2), h / 2, z + d / 2 - t / 2, seg, h, t, wall, true);
 c.box(x + (gate / 2 + seg / 2), h / 2, z + d / 2 - t / 2, seg, h, t, wall, true);
 c.box(x, h - (h - 2.35) / 2, z + d / 2 - t / 2, gate, h - 2.35, t, wall, true);

 // 北墙：两排枪架 + 两把沙鹰的挂板 + 弹药箱
 c.box(x, 1.35, z - d / 2 + t + .06, 4.6, .08, .1, steel, false);
 c.box(x, 2.05, z - d / 2 + t + .06, 4.6, .08, .1, steel, false);
 for (const slot of [-1.55, -.95, -.35, .35, .95, 1.55]) {
  c.box(x + slot, 1.72, z - d / 2 + t + .12, .1, .62, .08, steel, false);
 }
 // 沙鹰：两把，横挂在右侧板上
 c.box(x + 1.75, 1.55, z - d / 2 + t + .14, .5, .16, .07, steel, false);
 c.box(x + 1.75, 1.9, z - d / 2 + t + .14, .5, .16, .07, steel, false);

 // 弹药箱（两份 50 发手枪弹的落点就在这儿）
 const crate = c.mat('#5d6142', .8);
 c.box(x - 1.9, .35, z + 1.4, .8, .5, .55, crate, true);
 c.box(x - 1.0, .28, z + 1.5, .7, .4, .5, crate, true);

 // 奖杯架：三层，越往上越旧
 for (let i = 0; i < 3; i++) {
  c.box(x + 2.05, .55 + i * .62, z - .9, 1.4, .06, .4, trim, false);
  for (let k = 0; k < 3; k++) {
   const hh = .2 + ((i + k) % 3) * .05;
   c.box(x + 1.55 + k * .42, .55 + i * .62 + hh / 2 + .03, z - .9, .12, hh, .12, brass, false);
  }
 }
 // 靠北墙的两口长箱，放武士刀
 c.box(x - 2.35, .3, z - 1.5, .5, .6, 1.5, crate, true);

 // 门内的空地留一盏壁灯
 const lamp = new THREE.PointLight('#f4dfae', 6, 9, 2);
 lamp.position.set(x, h - .45, z);
 c.scene.add(lamp);
}

/** 门口那块指示牌：南门来的学生第一眼就能看见「教师专用」。 */
export function buildArmorySign(c: Campus) {
 const {x, z, d} = ARMORY;
 const plate = c.mat('#2f3a38', .7);
 const text = c.mat('#d9c48d', .6);
 c.box(x + 2.4, 1.7, z + d / 2 + .08, 1.5, .5, .06, plate, false);
 c.box(x + 2.4, 1.7, z + d / 2 + .12, 1.2, .12, .02, text, false);
}
