import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 拔河绳整套道具（两端立柱 + 绳身 + 中点红布 + 对面十人站位）的引用与开关。
 * 默认隐藏：任务没触发时广场上不该躺着一条绳子；战役推进到第八章
 * （campaign/script.ts 的 CH8「明德楼 A · 拔河」）时由主循环调 setTugVisible(true) 打开。
 */
let tugGroup: THREE.Group | null = null;
let tugOn = false;

/** 显示 / 隐藏整套拔河绳（立柱、绳、红布、站位标记一起）。建好之前调用也安全，只记状态。 */
export function setTugVisible(on: boolean) {
 tugOn = on;
 if (tugGroup) tugGroup.visible = on;
}

/** 探针 / 调试用：拿拔河绳的 group，便于核对位置与可见性。 */
export function getTugGroup() {
 return tugGroup;
}

// QA 探针（scripts/tug-probe.mjs）需要从页面里直接开关，DEV 下挂一份到 window。
// 注意 import.meta.env 在 node 单测里是 undefined，必须用可选链。
if (import.meta.env?.DEV && typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__setTugVisible = setTugVisible;

/**
 * 战役专用的几处「场地道具」：拔河绳、加特林底座、C4 点位、商店柱廊、楼顶检修平台。
 * 都用 Campus.box 拼，方便统一减面/换模型；每一处都只做「看起来有这回事」，
 * 真正的交互逻辑在 campaign/script.ts 的步骤里。
 */
export const CAMPAIGN_PROPS = {
 // 明德楼 A 前铺装广场：楼体南面在 z=-130.5，台阶最下一级到 z=-118，
 // 铺装广场（forecourt apron）从 z=-117.8 铺到 -96（mingde-entrance.ts:107-112），
 // 地面高度取 pavedDeck 顶面 0.145（world.ts）。绳子整体沿世界 X 轴，
 // 与明德楼南立面（沿 X 从 -77 拉到 33）平行，中心落在门厅轴线 -22 上。
 rope: {x: -22, z: -114.5, y: .145},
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
 // 走向沿世界 X 轴，与明德楼 A 的南立面平行；整组挂在同一个 group 里，
 // 默认 visible=false，由 setTugVisible() 统一开关。
 {
  const {x, z, y} = CAMPAIGN_PROPS.rope;
  const g = new THREE.Group();
  g.name = 'campaign-tug-rope';
  const add = (mesh: THREE.Mesh) => {
   g.add(mesh);
   return mesh;
  };
  const HALF = 9; // 绳长 18 m，两端立柱落在绳头
  for (const dx of [-HALF, HALF]) {
   add(c.box(x + dx, y + 1.1, z, .3, 2.2, .3, post, false));
   add(c.box(x + dx, y + 2.26, z, .5, .12, .5, steel, false));
  }
  add(c.box(x, y + 1.05, z, 18, .12, .12, rope, false)); // 绳身：沿 X 的 18 m 长条
  add(c.box(x, y + .84, z, .5, .5, .06, cloth, false)); // 中点红布，垂在绳下
  // 对面十个人的站位标记（脚下一圈白灰），玩家能直观看出「绳子那头有人」
  for (let i = 0; i < 10; i++) {
   add(c.box(x + HALF + 1.2 + Math.floor(i / 2) * 1.4, y + .03, z + (i % 2 ? .9 : -.9), .5, .06, .5, concrete, false));
  }
  g.visible = tugOn;
  c.scene.add(g);
  tugGroup = g;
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
