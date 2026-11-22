import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {WeaponId} from './state.ts';
import {surface} from './surface.ts';
import {importedWeapon} from './asset-weapons';
import {collectionWeapon} from './collection-weapons';
import {letterTexture,paperEnvTexture,glareTexture} from './letter.ts';
import {attachHand} from './fp-hand.ts';

/**
 * Procedural weapon approximations in metres, with articulated moving parts,
 * built from rounded boxes / lathes so the silhouette holds up in the first
 * person view without any external asset download.
 *
 * Convention: barrel points down -Z, origin sits inside the grip, +Y is up.
 */

export interface WeaponModel {
  root: THREE.Group;
  muzzle: THREE.Object3D;
  mag: THREE.Group | null;
  rear: THREE.Group;
  bolt: THREE.Group | null;
  slide: THREE.Group | null;
  ejection: THREE.Object3D;
  sightY: number;
  sightZ: number;
  sights?: {rear:THREE.Vector3;front:THREE.Vector3};
  reach: number;
  shell: THREE.Vector3;
  hands: THREE.Group[];
  firstPersonParts?: THREE.Object3D[];
  animate?: (reload: number, drop: number, cycle: number) => void;
  /** 每帧推进的额外动画（外部模型自带动画片段时用） */
  tick?: (dt: number) => void;
}

const cache = new Map<string, THREE.Material>();
const mat = (color: string, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
  const key = `${color}|${metalness}|${roughness}|${JSON.stringify(extra)}`;
  let m = cache.get(key);
  if (!m) {
    const micro = surface(metalness > .3 ? 'steel' : color === '#6d4326' ? 'wood' : 'cloth');
    m = new THREE.MeshStandardMaterial({color, metalness, roughness, bumpMap: micro, bumpScale: metalness > .3 ? .00015 : .0006, ...extra});
    cache.set(key, m);
  }
  return m;
};

export const GUN_METAL = () => mat('#4c5458', .55, .42);
export const GUN_DARK = () => mat('#262b2d', .40, .52);
export const GUN_POLYMER = () => mat('#31383a', .10, .74);
export const GUN_WOOD = () => mat('#6d4326', 0, .58);
export const GUN_OLIVE = () => mat('#3d4a35', .18, .62);
export const GUN_STEEL = () => mat('#a8b0b0', .85, .28);
export const GUN_GLOVE = () => mat('#20272a', .05, .88);
export const GUN_SLEEVE = () => mat('#2c3a38', .02, .95);

const boxCache = new Map<string, THREE.BufferGeometry>();
/** Rounded box keyed by size so repeated parts share one geometry. */
function rbox(w: number, h: number, d: number, r = 0.012) {
  const key = `${w}|${h}|${d}|${r}`;
  let g = boxCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.001));
    g.userData.shared = true;
    boxCache.set(key, g);
  }
  return g;
}

function part(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, r = 0.012) {
  const mesh = new THREE.Mesh(rbox(w, h, d, r), m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function tube(parent: THREE.Object3D, r: number, len: number, m: THREE.Material, x = 0, y = 0, z = 0, rz = 0, seg = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg, 1), m);
  mesh.rotation.set(Math.PI / 2, 0, rz);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** 手可能挂在武器的根上，也可能挂在姿态组里，统一递归找一遍。 */
function collectHands(root: THREE.Object3D): THREE.Group[] {
  const out: THREE.Group[] = [];
  root.traverse(o => { if (o.name === 'hand-right' || o.name === 'hand-left') out.push(o as THREE.Group); });
  return out;
}

function hand(parent: THREE.Object3D, side: number, grip: THREE.Vector3, wrap: number, reach: THREE.Vector3, gripRadius = 0.016, bare = false, orient?: {yaw?: number; roll?: number}) {
  return attachHand(parent, {
    side,
    curl: 0.52 + wrap * 0.36,
    gripRadius,
    bare,
    yaw: orient?.yaw,
    roll: orient?.roll,
  }, grip, reach);
}

/** 握在竖直握把上（手枪握把、刀柄竖起的分支）：本地 X 转成 +Y。 */
const GRIP_VERTICAL = {yaw: 0, roll: -Math.PI / 2};
/** 握在沿枪管方向的握把上（刀柄、枪托、拖把杆）：本地 X 转成 ±Z，拇指压向前。 */
const GRIP_ALONG = {yaw: -Math.PI / 2, roll: 0.26};
/** 双手握长物的护木/前托：镜像的沿轴握把。 */
const GRIP_ALONG_LEFT = {yaw: Math.PI / 2, roll: -0.26};
/** 左手包住同一根竖直握把（手枪双持）：本地 X 转成 +Y。 */
const GRIP_VERTICAL_LEFT = {yaw: 0, roll: Math.PI / 2};

export function buildWeapon(id: WeaponId): WeaponModel {
  if (id === 'fists') {
    // 空手：第一人称摆出双拳护头，拳心相对。
    const empty = new THREE.Group();
    const rear = new THREE.Group(); empty.add(rear);
    hand(empty, -1, new THREE.Vector3(.085, -.055, -.30), 1.15, new THREE.Vector3(-.30, -.34, .30), .028, true);
    hand(empty, 1, new THREE.Vector3(-.075, -.080, -.26), 1.15, new THREE.Vector3(.30, -.34, .30), .028, true);
    empty.traverse(o => { o.frustumCulled = false; });
    return {root:empty,muzzle:new THREE.Object3D(),rear,mag:null,bolt:null,slide:null,ejection:new THREE.Object3D(),sightY:.05,sightZ:-.2,reach:.3,shell:new THREE.Vector3(),hands:collectHands(empty)};
  }
  const selected=collectionWeapon(id);
  if(selected){
    const grips=selected.root.userData.grips;
    const bare=id==='katana'||id==='butterfly';
    const hold=bare?GRIP_ALONG:GRIP_VERTICAL;
    hand(selected.root,-1,new THREE.Vector3().fromArray(grips.R),1,new THREE.Vector3(-.22,0,.40),.015,bare,hold);
    if(id==='thompson'||id==='m72')hand(selected.root,1,new THREE.Vector3().fromArray(grips.L),.8,new THREE.Vector3(-.27,0,.45),.015,bare,GRIP_VERTICAL_LEFT);
    else if(id==='katana')hand(selected.root,1,new THREE.Vector3().fromArray(grips.L),.8,new THREE.Vector3(-.27,0,.45),.015,bare,GRIP_ALONG_LEFT);
    selected.hands=collectHands(selected.root);
    return selected;
  }
  if(['butterfly','katana','thompson','m72'].includes(id))throw new Error(`Weapon asset not loaded: ${id}`);
  if (id === 'letter') return buildLetterModel();
  const imported = importedWeapon(id);
  if (imported) return imported;
  const root = new THREE.Group();
  const rear = new THREE.Group();
  root.add(rear);
  const muzzle = new THREE.Object3D();
  const ejection = new THREE.Object3D();
  let mag: THREE.Group | null = null;
  let bolt: THREE.Group | null = null;
  let slide: THREE.Group | null = null;
  let sightY = .05;
  let sightZ = -.2;
  let reach = .4;
  let tick: ((dt: number) => void) | undefined;

  if (id === 'ak') {
    // ---- AKM: stamped receiver, wooden furniture, 30-round curved mag.
    part(root, .062, .078, .30, GUN_METAL(), 0, 0, -.10, .008);
    part(root, .052, .026, .30, GUN_METAL(), 0, .052, -.10, .006); // dust cover
    part(root, .04, .014, .20, GUN_DARK(), 0, .068, -.12, .005); // rear sight block
    part(root, .058, .062, .10, GUN_WOOD(), 0, .014, -.27, .01); // lower handguard
    part(root, .05, .045, .085, GUN_WOOD(), 0, .066, -.27, .01); // upper handguard
    part(root, .03, .03, .07, GUN_METAL(), 0, .062, -.36, .005); // gas block
    tube(root, .0125, .46, GUN_METAL(), .002, .055, -.30); // gas tube
    tube(root, .0115, .34, GUN_STEEL(), 0, .012, -.44); // barrel
    part(root, .03, .028, .05, GUN_METAL(), 0, .012, -.60, .004);
    const brake = tube(root, .017, .055, GUN_METAL(), 0, .012, -.645);
    brake.rotation.z = .16;
    part(root, .012, .048, .012, GUN_METAL(), 0, .03, -.565, .004); // front sight post
    part(root, .046, .03, .012, GUN_METAL(), 0, .05, -.565, .006); // sight ears
    part(root, .012, .052, .012, GUN_METAL(), 0, .026, -.585, .004);
    // trigger group
    part(root, .05, .022, .14, GUN_METAL(), 0, -.045, -.06, .006);
    part(root, .012, .034, .012, GUN_DARK(), 0, -.062, -.055, .004).rotation.x = .18;
    part(root, .034, .042, .03, GUN_DARK(), 0, -.062, -.085, .008);
    // pistol grip
    const grip = part(root, .036, .105, .055, GUN_WOOD(), 0, -.088, .015, .012);
    grip.rotation.x = -.30;
    // stock
    part(rear, .036, .028, .12, GUN_WOOD(), 0, .006, .105, .01);
    const stock = part(rear, .04, .085, .20, GUN_WOOD(), 0, -.012, .27, .012);
    stock.rotation.x = -.10;
    part(rear, .042, .112, .022, GUN_DARK(), 0, -.02, .375, .008);
    // selector + charging handle
    part(root, .014, .012, .13, GUN_METAL(), .034, .03, -.10, .004);
    bolt = new THREE.Group();
    part(bolt, .022, .02, .05, GUN_STEEL(), .04, .04, -.02, .006);
    root.add(bolt);
    // curved magazine
    mag = new THREE.Group();
    mag.position.set(0, -.055, -.16);
    const magShape = new THREE.Shape();
    magShape.moveTo(-.019, 0);
    magShape.lineTo(.019, 0);
    magShape.lineTo(.026, -.11);
    magShape.quadraticCurveTo(.03, -.176, .008, -.196);
    magShape.lineTo(-.03, -.16);
    magShape.closePath();
    const magGeo = new THREE.ExtrudeGeometry(magShape, {depth: .036, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 1, steps: 1, curveSegments: 8});
    magGeo.translate(0, 0, -.018);
    const magMesh = new THREE.Mesh(magGeo, GUN_DARK());
    mag.add(magMesh);
    // The curved profile belongs in the Y/Z plane, not across the weapon.
    magMesh.rotation.y = Math.PI / 2;
    part(mag, .042, .014, .042, GUN_METAL(), 0, -.19, 0, .006);
    root.add(mag);
    hand(root, -1, new THREE.Vector3(0, -.105, .03), 1, new THREE.Vector3(-.18, 0, .42), .014, false, GRIP_VERTICAL);
    hand(root, 1, new THREE.Vector3(.028, .012, -.30), .4, new THREE.Vector3(-.34, 0, .40), .018, false, GRIP_ALONG_LEFT);
    muzzle.position.set(0, .012, -.675);
    ejection.position.set(.034, .03, -.10);
    sightY = .084;
    sightZ = -.45;
    reach = .42;
  } else if (id === 'awp') {
    // ---- AWP/L96: olive chassis, fluted barrel, big scope, bolt action.
    part(root, .062, .07, .22, GUN_OLIVE(), 0, -.01, -.06, .014);
    part(rear, .05, .09, .30, GUN_OLIVE(), 0, -.055, .12, .02); // buttstock body
    part(root, .046, .05, .16, GUN_OLIVE(), 0, .012, -.20, .016); // forend
    const cheek = part(rear, .044, .03, .16, GUN_DARK(), 0, .038, .12, .012);
    cheek.rotation.x = -.06;
    part(rear, .05, .115, .026, GUN_DARK(), 0, -.055, .272, .01); // recoil pad
    part(root, .034, .10, .052, GUN_OLIVE(), 0, -.088, -.01, .014); // grip
    part(root, .02, .03, .13, GUN_METAL(), 0, -.02, -.055, .006); // trigger housing
    part(root, .011, .032, .011, GUN_STEEL(), 0, -.038, -.05, .004).rotation.x = .2;
    tube(root, .0145, .60, GUN_METAL(), 0, .012, -.42); // barrel
    for (let i = 0; i < 5; i++) part(root, .032, .032, .012, GUN_DARK(), 0, .012, -.24 - i * .035, .01); // fluting bands
    const brake = tube(root, .019, .06, GUN_DARK(), 0, .012, -.735);
    brake.rotation.z = 0;
    part(root, .036, .036, .014, GUN_DARK(), 0, .012, -.708, .006);
    // scope
    tube(root, .024, .26, GUN_DARK(), 0, .086, -.06);
    tube(root, .031, .05, GUN_DARK(), 0, .086, -.20);
    tube(root, .028, .05, GUN_DARK(), 0, .086, .07);
    part(root, .03, .034, .03, GUN_METAL(), 0, .112, -.06, .008); // elevation turret
    part(root, .034, .03, .03, GUN_METAL(), .03, .086, -.06, .008); // windage
    part(root, .016, .03, .022, GUN_METAL(), 0, .066, -.16, .005);
    part(root, .016, .03, .022, GUN_METAL(), 0, .066, .02, .005);
    // bolt handle
    bolt = new THREE.Group();
    bolt.position.set(.03, .022, .03);
    tube(bolt, .006, .07, GUN_STEEL(), 0, 0, 0, 0).rotation.set(0, 0, Math.PI / 2.2);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), GUN_STEEL());
    knob.position.set(.032, .026, 0);
    bolt.add(knob);
    root.add(bolt);
    // magazine + bipod
    mag = new THREE.Group();
    part(mag, .05, .07, .08, GUN_DARK(), 0, -.05, -.12, .01);
    root.add(mag);
    for (const s of [-1, 1]) {
      const leg = part(root, .008, .12, .008, GUN_METAL(), s * .022, -.045, -.36, .003);
      leg.rotation.z = s * .42;
    }
    hand(root, -1, new THREE.Vector3(0, -.10, .01), 1, new THREE.Vector3(-.16, 0, .44), .014, false, GRIP_VERTICAL);
    hand(root, 1, new THREE.Vector3(.022, -.02, -.24), .5, new THREE.Vector3(-.30, 0, .40), .018, false, GRIP_ALONG_LEFT);
    muzzle.position.set(0, .012, -.77);
    ejection.position.set(.03, .04, .02);
    sightY = .092;
    sightZ = -.25;
    reach = .46;
  } else if (id === 'deagle') {
    // ---- Desert Eagle: big slide, exposed barrel, textured grip.
    slide = new THREE.Group();
    part(slide, .052, .062, .235, GUN_STEEL(), 0, .012, -.055, .008);
    for (let i = 0; i < 7; i++) part(slide, .054, .012, .006, GUN_DARK(), 0, .012, .02 - i * .012, .002);
    part(slide, .03, .012, .05, GUN_STEEL(), 0, .046, -.14, .004);
    part(slide, .008, .014, .01, GUN_DARK(), 0, .055, -.165, .002);
    part(slide, .028, .014, .01, GUN_DARK(), 0, .052, .015, .003);
    root.add(slide);
    part(root, .05, .046, .20, GUN_METAL(), 0, -.02, -.06, .008); // frame
    part(root, .056, .05, .10, GUN_STEEL(), 0, .012, -.19, .01); // barrel shroud
    const bore = tube(root, .017, .06, GUN_DARK(), 0, .012, -.235);
    bore.rotation.z = 0;
    part(root, .04, .115, .062, GUN_POLYMER(), 0, -.085, .035, .014).rotation.x = -.24; // grip
    for (let i = 0; i < 6; i++) part(root, .042, .008, .05, GUN_DARK(), 0, -.045 - i * .017, .038, .003);
    part(root, .03, .022, .05, GUN_METAL(), 0, -.058, -.055, .006); // trigger guard
    part(root, .01, .028, .01, GUN_STEEL(), 0, -.055, -.06, .003).rotation.x = .2;
    mag = new THREE.Group();
    part(mag, .034, .09, .048, GUN_DARK(), 0, -.085, .035, .01);
    root.add(mag);
    hand(root, -1, new THREE.Vector3(0, -.10, .05), 1, new THREE.Vector3(-.22, 0, .40), .015, false, GRIP_VERTICAL);
    hand(root, 1, new THREE.Vector3(-.03, -.09, .05), .8, new THREE.Vector3(-.20, 0, .40), .015, false, GRIP_VERTICAL_LEFT);
    muzzle.position.set(0, .012, -.27);
    ejection.position.set(.028, .03, -.02);
    sightY = .058;
    sightZ = -.18;
    reach = .40;
  } else if (id === 'knife') {
    // 战术直刀：柄壳 + 四道指槽 + 护手 + 血槽 + 刀背齿 + 带削刃斜面的刀身。
    // 刀身沿 -Z 展开（刃口在下、刀背在上），全长 0.30 m，和第一人称手部比例对得上。
    const holder = new THREE.Group();
    holder.name = 'knife-body';
    root.add(holder);
    const gripMat = mat('#26221f', .22, .66);
    // 柄壳：椭圆截面拉出来的握把，比方块更像缠了胶的刀柄
    const gripGeo = new THREE.CylinderGeometry(.017, .015, .118, 14, 1, false);
    gripGeo.rotateX(Math.PI / 2);
    gripGeo.scale(1, .92, 1);
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.set(0, -.001, .036);
    holder.add(grip);
    // 四道指槽：绕柄一圈的细环，握上去有指节落点
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.0155, .0022, 6, 16), GUN_DARK());
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0, -.001, -.012 + i * .026);
      ring.scale.set(1, .92, 1);
      holder.add(ring);
    }
    // 柄尾压块 + 挂绳孔
    part(holder, .026, .028, .012, GUN_DARK(), 0, -.001, .096, .005);
    part(holder, .008, .008, .014, GUN_STEEL(), 0, .004, .104, .003);
    // 护手 / 刀枕
    part(holder, .040, .016, .012, GUN_DARK(), 0, .002, -.032, .004);
    part(holder, .030, .024, .014, gripMat, 0, 0, -.044, .009);
    // 刀身侧轮廓（x = 从刀根到刀尖，y = 刀背/刃口高度），挤出成厚度后再转成沿 -Z
    const blade = new THREE.Shape();
    blade.moveTo(0, .017);
    blade.lineTo(.088, .017);
    blade.quadraticCurveTo(.140, .015, .166, .002);
    blade.lineTo(.168, -.004);
    blade.quadraticCurveTo(.120, -.017, .072, -.020);
    blade.lineTo(.020, -.019);
    blade.quadraticCurveTo(0, -.018, 0, -.014);
    blade.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(blade, {depth: .0052, bevelEnabled: true, bevelSize: .0018, bevelThickness: .0012, bevelSegments: 2, steps: 1});
    bladeGeo.translate(0, 0, -.0026);
    bladeGeo.rotateY(Math.PI / 2);   // 形状 +X → 世界 -Z：刀尖朝前
    bladeGeo.translate(0, 0, -.046); // 刀根贴住护手
    const bladeMesh = new THREE.Mesh(bladeGeo, GUN_STEEL());
    bladeMesh.name = 'knife-blade';
    holder.add(bladeMesh);
    // 血槽：刀身中段压出来的一条深色浅槽
    part(holder, .0034, .0075, .092, mat('#4a5254', .85, .3), 0, .006, -.104, .0015);
    // 削刃：刃口一侧拉一条更亮的窄面，侧光下有反光
    part(holder, .0036, .0022, .150, mat('#c9d2d4', .95, .18), 0, -.0185, -.120, .0008);
    // 刀背齿
    for (let i = 0; i < 8; i++) part(holder, .0042, .0038, .005, GUN_STEEL(), 0, .0175, -.058 - i * .008, .001);
    // 静止姿态：整把刀（含手）在画面右下角斜置，刀尖指向前上方，露出刀身而不是被拳头挡住
    const pose = new THREE.Group();
    pose.name = 'melee-swing';
    pose.position.set(.026, -.036, -.028);
    pose.rotation.set(.20, .34, .16);
    pose.add(holder);
    root.add(pose);
    hand(pose, -1, new THREE.Vector3(0, -.002, .030), 1, new THREE.Vector3(.17, -.38, .26), .018, true, GRIP_ALONG);
    muzzle.position.set(0, 0, -.24);
    ejection.position.set(0, 0, 0);
    sightY = .02;
    sightZ = -.1;
    reach = .40;
  } else if (id === 'mop') {
    tube(root, .017, 1.28, GUN_STEEL(), 0, 0, -.34);
    part(root, .05, .05, .09, GUN_DARK(), 0, 0, .30, .01);
    part(root, .34, .05, .14, GUN_WOOD(), 0, -.02, -.95, .02);
    for (let i = 0; i < 14; i++) part(root, .024, .16, .07, mat('#c8ccb8', 0, 1), (i - 6.5) * .024, -.09, -.96, .008).rotation.x = -.32;
    hand(root, -1, new THREE.Vector3(0, -.01, -.05), 1, new THREE.Vector3(-.24, -.08, .42), .028, true, GRIP_ALONG);
    muzzle.position.set(0, 0, -1.0);
    ejection.position.set(0, 0, 0);
    sightY = .02;
    sightZ = -.3;
    reach = .40;
  } else if (id === 'bow') {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -.48, -.12), new THREE.Vector3(.05, 0, -.4), new THREE.Vector3(0, .48, -.12));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, .014, 8, false), GUN_WOOD()));
    const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -.48, -.12), new THREE.Vector3(0, 0, .04), new THREE.Vector3(0, .48, -.12)]), new THREE.LineBasicMaterial({color: '#dcd8c4'}));
    root.add(string);
    part(root, .03, .09, .14, GUN_DARK(), 0, 0, -.02, .01);
    hand(root, -1, new THREE.Vector3(0, -.02, .02), 1, new THREE.Vector3(-.22, -.08, .42), .020, true, GRIP_VERTICAL);
    muzzle.position.set(0, 0, -.42);
    ejection.position.set(0, 0, 0);
    sightY = .02;
    sightZ = -.26;
    reach = .40;
  } else {
    // snowboard
    const board = part(root, .30, .04, 1.15, mat('#b8724c', .05, .42), -.04, 0, -.25, .02);
    board.rotation.z = -.35;
    part(root, .22, .07, .16, GUN_DARK(), -.04, .04, -.06, .012);
    part(root, .22, .07, .16, GUN_DARK(), -.04, .04, -.46, .012);
    hand(root, -1, new THREE.Vector3(-.04, .06, -.20), 1, new THREE.Vector3(-.22, -.06, .42), .030, true, GRIP_ALONG);
    muzzle.position.set(0, 0, -.8);
    ejection.position.set(0, 0, 0);
    sightY = .05;
    sightZ = -.4;
    reach = .40;
  }

  root.add(muzzle, ejection);
  if (mag) { mag.name = 'magazine'; mag.userData.rest = mag.position.toArray(); }
  if (['ak', 'awp', 'deagle'].includes(id)) {
    // Recessed bore and a thin annular muzzle edge read as an opening.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(id === 'deagle' ? .012 : .009, .0025, 8, 20), GUN_STEEL());
    ring.position.copy(muzzle.position);
    root.add(ring);
    const bore = new THREE.Mesh(new THREE.CircleGeometry(id === 'deagle' ? .010 : .007, 20), mat('#050606', 0, 1));
    bore.rotation.y = Math.PI;
    bore.position.copy(muzzle.position).add(new THREE.Vector3(0, 0, -.0005));
    root.add(bore);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .002, 8), GUN_STEEL());
      pin.rotation.z = Math.PI / 2;
      pin.position.set(s * (id === 'deagle' ? .027 : .032), -.012, -.04 - i * .045);
      root.add(pin);
    }
  }
  root.traverse(o => {
    o.frustumCulled = false;
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return {root, muzzle, mag, rear, bolt, slide, ejection, sightY, sightZ, reach, shell: ejection.position.clone(), hands: collectHands(root), tick};
}

/**
 * 录取通知书：一张 A4 横版卡纸，正面贴 canvas 纹理，双手托在下方两角。
 * 第一人称的展示姿态交给 Equipment 处理（见 equipment.ts 的 presentBranch）。
 */
function buildLetterModel(): WeaponModel {
 const root=new THREE.Group();
 const rear=new THREE.Group();root.add(rear);
 const W=.340,H=.238;
  // 纸面单独一个组：整张纸挪到画面右下，只让右手捏住右下角，正文一个字都不挡
 const paperGroup=new THREE.Group();
 paperGroup.position.set(.112,-.048,-.098);
 paperGroup.rotation.set(-.095,.200,-.060);
 paperGroup.scale.setScalar(.78);
 root.add(paperGroup);
  // 卡纸本体：卡纸偏暖白，略带厚度
 const paper=new THREE.Mesh(new THREE.BoxGeometry(W,H,.007),
  new THREE.MeshPhysicalMaterial({color:'#f3f2ec',roughness:.62,metalness:0,clearcoat:.25,clearcoatRoughness:.5}));
 paperGroup.add(paper);
 const face=letterTexture();
  // 正面：覆膜印刷 —— 清漆层带高光，太阳一照就有一道反光
 const front=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
  new THREE.MeshPhysicalMaterial({map:face,roughness:.30,metalness:.04,clearcoat:1,clearcoatRoughness:.14,envMap:paperEnvTexture(),envMapIntensity:.9,specularIntensity:1,specularColor:new THREE.Color('#ffffff'),emissive:new THREE.Color('#ffffff'),emissiveMap:face,emissiveIntensity:.10}));
 front.position.z=.0041;
 paperGroup.add(front);
  // 硬胶高光：加浅色叠加的一条柔光带，随拍摄角度固定在纸面上
 const glare=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
  new THREE.MeshBasicMaterial({map:glareTexture(),transparent:true,opacity:.40,blending:THREE.AdditiveBlending,depthWrite:false}));
 glare.position.z=.0052;
 paperGroup.add(glare);
 const back=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
  new THREE.MeshStandardMaterial({color:'#eceadf',roughness:.88,metalness:0}));
 back.position.z=-.0041;back.rotation.y=Math.PI;
 paperGroup.add(back);
  // 右手单手持纸：只用拇指和食指掐住纸的右下角，掌心、袖口全退到纸角下方
 const Ws=W*.78,Hs=H*.78;
 const cornerX=.112+Ws/2, cornerY=-.048-Hs/2;
 hand(root,1,new THREE.Vector3(cornerX-.020,cornerY-.026,-.132),.2,new THREE.Vector3(.20,-.40,.10));
 for(const o of root.children)if(o.name.startsWith('hand-')){
  // 掌心、袖口整体压到纸面右下角之外，手指只搭在角上
  o.rotation.x=-.60;o.rotation.z=-.05;
  o.scale.setScalar(.58);
 }
 const muzzle=new THREE.Object3D();muzzle.position.set(0,0,-.2);root.add(muzzle);
 return {root,muzzle,mag:null,rear,bolt:null,slide:null,ejection:new THREE.Object3D(),sightY:.05,sightZ:-.2,reach:.34,shell:new THREE.Vector3(),hands:collectHands(root)};
}

/** Shared silhouettes and materials in first and third person. */
export function buildActorWeapon(kind: 'rifle' | 'sniper' | 'pistol'): THREE.Group {
  const model = buildWeapon(kind === 'rifle' ? 'ak' : kind === 'sniper' ? 'awp' : 'deagle');
  model.hands.forEach(h => h.removeFromParent());
  model.firstPersonParts?.forEach(h => h.removeFromParent());
  model.root.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
  return model.root;
}
