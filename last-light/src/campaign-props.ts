import {EMPLACEMENT} from './emplacement.ts';
import {buildEmplacedMinigun} from './emplaced-minigun.ts';
import * as THREE from 'three';
import type {Campus} from './world.ts';

/**
 * 拔河绳整套道具（玩家端立柱 + 绳身 + 中点红布 + 对面五人站位）的引用与开关。
 * 默认隐藏：任务没触发时广场上不该躺着一条绳子；战役推进到第八章
 * （campaign/script.ts 的 CH8「明德楼 A · 拔河」）时由主循环调 setTugVisible(true) 打开。
 */
let tugGroup: THREE.Group | null = null;
let tugCloth: THREE.Mesh | null = null;
let c4Device: THREE.Group | null = null;
let tugOn = false;

/** 显示 / 隐藏整套拔河绳（立柱、绳、红布、站位标记一起）。建好之前调用也安全，只记状态。 */
export function setTugVisible(on: boolean) {
 tugOn = on;
 if (tugGroup) tugGroup.visible = on;
}

/** 红线位置：0 = 对面一端，1 = 玩家一端。拔河 QTE 每帧调用，红布真的会动。 */
export function setTugPull(pull: number) {
 const p = Math.max(0, Math.min(1, pull));
 if (tugCloth) tugCloth.position.x = CAMPAIGN_PROPS.rope.x + (.5 - p) * 11;
}

/** 安装前台面为空，安装后露出炸弹和闪烁警示灯。 */
export function setC4Armed(on: boolean) {
 if (c4Device) c4Device.visible = on;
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
 rope: {x: -22, z: -120, y: .145},
 minigun: EMPLACEMENT,
 c4: {x: -30, z: -211},
 shop: {x: -168, z: -74},
 roofDeck: {x: 57, z: 30, y: 24.55},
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
  const HALF = 5.5; // 绳长 11 m：沿世界 X 从玩家这头（x-5.5）拉到对面五个人那端（x+5.5）
  // 绳子必须与明德楼南立面平行（东西向），不能竖着顶到楼门口。
  // 玩家这端只留一根矮地桩当绳子起点；对面那端不再立桩，改由五个真人学生对拉。
  add(c.box(x - HALF, y + .55, z, .22, 1.1, .22, post, false));
  add(c.box(x - HALF, y + 1.12, z, .4, .1, .4, steel, false));
  add(c.box(x, y + 1.05, z, HALF * 2, .12, .12, rope, false)); // 绳身：沿 X 的 11 m 长条
  const clothMesh = add(c.box(x, y + .84, z, .06, .5, .5, cloth, false)); // 中点红布，跟着发力往两头滑
  clothMesh.name = 'campaign-tug-cloth';
  tugCloth = clothMesh;
  // 对面五个人沿绳的受力方向排开（脚下一圈白灰），与红线胜利方向一致。
  for (let i = 0; i < 5; i++) {
   add(c.box(x + HALF + 1.0 + i * .72, y + .03, z, .55, .06, .55, concrete, false));
  }
  g.visible = tugOn;
  c.scene.add(g);
  tugGroup = g;
 }

 // ── 操场中心的加特林底座：六边形台 + 立柱 + 三根枪管示意
 {
  const {x, z} = CAMPAIGN_PROPS.minigun;
  c.box(x, .18, z, 3.2, .36, 3.2, concrete, true);
  buildEmplacedMinigun(c.scene,x,z);
  // 弹药箱：加特林「无限备弹」的视觉交代
  c.box(x + 1.5, .35, z + 1.2, .9, .5, .6, dark, true);
  c.box(x - 1.4, .3, z - 1.3, .8, .45, .6, dark, true);
 }

 const signalRing=new THREE.Mesh(new THREE.RingGeometry(.8,1,48),new THREE.MeshBasicMaterial({color:'#ffa548',side:THREE.DoubleSide}));
 signalRing.rotation.x=-Math.PI/2;signalRing.position.set(-173,.17,-206);signalRing.name='signal-placement-ring';c.scene.add(signalRing);

 // ── 明德楼 B 座前的 C4 点位：一小块水泥台 + 黄黑警示条
 {
  const {x, z} = CAMPAIGN_PROPS.c4;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.1,2.5,64),new THREE.MeshBasicMaterial({color:'#ffd56b',side:THREE.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.set(x,.17,z);ring.name='c4-install-guide-ring';c.scene.add(ring);
  const warn = c.mat('#c9a227', .8);
  const blackYellow = c.mat('#292b27', .72);
  c.box(x, .12, z, 2.4, .24, 2.4, concrete, true);
  c.box(x, .26, z, 2.4, .04, .2, warn, false);
  c.box(x, .26, z - 1.1, 2.4, .04, .2, warn, false);
  c.box(x, .26, z + 1.1, 2.4, .04, .2, warn, false);
  const device = new THREE.Group();
  device.name = 'campaign-c4-armed-device';
  const charge = new THREE.Mesh(new THREE.BoxGeometry(.72,.28,.5), blackYellow);
  charge.position.set(x,.54,z);charge.castShadow=true;device.add(charge);
  const display = new THREE.Mesh(new THREE.BoxGeometry(.36,.14,.04), c.mat('#501f1a',.3));
  display.position.set(x,.62,z-.27);device.add(display);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.07,10,8), new THREE.MeshBasicMaterial({color:'#ff352c'}));
  led.position.set(x+.22,.65,z-.3);device.add(led);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.85,6), c.mat('#9c3129'));
  wire.rotation.z=Math.PI/2;wire.position.set(x-.72,.42,z);device.add(wire);
  device.visible=false;c.scene.add(device);c4Device=device;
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

 // ── 至真楼 A/B 楼缝：来回折返的实心楼梯，一路能走到 24.9 m 的楼顶平台
 // 以前这里是一根空心的爬梯（只有横挡没有碰撞），玩家爬不上去也别想交互 ——
 // 现在换成五段折返楼梯，每一级都是实心碰撞盒。
 {
  const {x, z} = CAMPAIGN_PROPS.roofDeck;
  const riser = .142, steps = 33, zA = 22, zB = 30;
  const tread = (zB - zA) / steps;
  let y = .15;
  for (let f = 0; f < 5; f++) {
   const up = f % 2 === 0;
   const lane = up ? x - 1.3 : x + 1.3;
   for (let i = 0; i < steps; i++) {
    const zz = up ? zA + (i + .5) * tread : zB - (i + .5) * tread;
    c.box(lane, y + riser / 2, zz, 1.7, riser, tread + .02, concrete, true);
    c.box(lane+(up?-.89:.89),y+.55,zz,.08,.95,tread+.02,steel,true);
    y += riser;
   }
   // 折返平台：横跨两条梯段，接下一段
   const pz = up ? zB + .8 : zA - .8;
   c.box(x, y + riser / 2, pz, 3.8, riser, 1.7, concrete, true);
   y += riser;
  }
  // 顶层平台（与 roofDeck 同高），外沿一圈栏杆
  c.box(x, y + .12, z + .4, 3.6, .24, 3.6, concrete, true);
  c.box(x, y + .78, z + 2.2, 3.6, .06, .08, steel, true);
  c.box(x + 1.8, y + .78, z + .4, .08, .06, 3.6, steel, true);
  c.box(x - 1.8, y + .78, z + .4, .08, .06, 3.6, steel, true);
 }

const light = new THREE.PointLight('#ffe6b8', 3, 8, 2);
 light.position.set(CAMPAIGN_PROPS.shop.x, 3.2, CAMPAIGN_PROPS.shop.z);
 c.scene.add(light);
}
