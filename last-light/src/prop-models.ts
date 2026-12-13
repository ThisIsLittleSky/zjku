import * as THREE from 'three';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
import type {ItemId} from './campaign/types.ts';

/**
 * 地面掉落物建模。
 *
 * 之前 spawnPickup 是 42×20×30 的方块加个光环；现在按物品查表换成真正的模型
 * （金币、急救包、汉堡、薯条、炸鸡、皮卡钥匙、弹药盒、绷带……）。
 *
 * 素材在 public/models/campaign/，几何原样未改，尺寸和落地点在这里归一：
 * 最长边缩到 sizeCm，anchor='bottom' 的把最低点压到 y=0，居中到 XZ 原点。
 * 加载失败就静默退回方块，不影响拾取逻辑。
 */

export interface PickupModelSpec {
  file: string;
  /** 归一后最长边多少厘米 */
  sizeCm: number;
  anchor?: 'bottom' | 'center';
  /** 相对站点根的目录，默认掉落物素材目录 */
  base?: string;
}

export const PICKUP_MODELS: Partial<Record<ItemId, PickupModelSpec>> = {
  medkit: {file: 'c_medkit.glb', sizeCm: 26, anchor: 'bottom'},
  'food-burger': {file: 'c_burger.glb', sizeCm: 14, anchor: 'bottom'},
  'food-fries': {file: 'c_fries.glb', sizeCm: 15, anchor: 'bottom'},
  'food-chicken': {file: 'c_chicken.glb', sizeCm: 16, anchor: 'bottom'},
  'key-car': {file: 'c_car_key.glb', sizeCm: 11, anchor: 'center'},
  'ammo-pistol': {file: 'c_ammo_box.glb', sizeCm: 24, anchor: 'bottom'},
  'ammo-rifle': {file: 'c_ammo_can.glb', sizeCm: 26, anchor: 'bottom'},
  'ammo-sniper': {file: 'c_ammo_can.glb', sizeCm: 23, anchor: 'bottom'},
  'ammo-rocket': {file: 'c_ammo_box.glb', sizeCm: 30, anchor: 'bottom'},
  // 枪械与冷兵器用现成的第一人称模型摆到地上，尺寸按真实全长归一。
  deagle: {file: 'deagle.glb', base: 'models/', sizeCm: 27, anchor: 'bottom'},
  ak: {file: 'ak.glb', base: 'models/', sizeCm: 88, anchor: 'bottom'},
  awp: {file: 'awp.glb', base: 'models/', sizeCm: 118, anchor: 'bottom'},
  knife: {file: 'knife.glb', base: 'models/selected/', sizeCm: 26, anchor: 'bottom'},
  katana: {file: 'katana.glb', base: 'models/selected/', sizeCm: 102, anchor: 'bottom'},
  butterfly: {file: 'butterfly.glb', base: 'models/selected/', sizeCm: 24, anchor: 'bottom'},
  thompson: {file: 'thompson.glb', base: 'models/selected/', sizeCm: 81, anchor: 'bottom'},
  m72: {file: 'm72.glb', base: 'models/selected/', sizeCm: 90, anchor: 'bottom'},
};

const ROOT = import.meta.env?.BASE_URL ?? '/';
const templates = new Map<string, THREE.Object3D>();
const inflight = new Map<string, Promise<THREE.Object3D | null>>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function loadTemplate(file: string) {
  const cached = templates.get(file);
  if (cached) return Promise.resolve(cached);
  const running = inflight.get(file);
  if (running) return running;
  const request = loader.loadAsync(`${ROOT}${file}`).then(gltf => {
    const root = gltf.scene;
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = false;
      o.geometry.userData.shared = true;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m instanceof THREE.MeshStandardMaterial) for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (t) t.anisotropy = 4;
      }
    });
    templates.set(file, root);
    return root;
  }).catch(error => {
    console.warn(`掉落物模型 ${file} 载入失败，保留方块占位。`, error);
    return null;
  }).finally(() => { inflight.delete(file); });
  inflight.set(file, request);
  return request;
}

/** 克隆一份已经按 sizeCm 归一、原点对齐到落地面/中心的模型；失败返回 null。 */
export async function buildPickupModel(spec: PickupModelSpec): Promise<THREE.Object3D | null> {
  const path = `${spec.base ?? 'models/campaign/'}${spec.file}`;
  const template = await loadTemplate(path);
  if (!template) return null;
  // AWP 这类带骨骼的 glb：Object3D.clone() 不会重建 SkinnedMesh 的骨架绑定，
  // 蒙皮矩阵全是零矩阵，模型量出来是 0 尺寸、贴图也不出来 —— 地上那把 AWP 就是这么“消失”的。
  // 骨骼模型必须走 SkeletonUtils.clone。
  const root = cloneSkeleton(template);
  if(spec.file==='ak.glb'){
    for(const name of ['FPArms','FPRig','SpareMagazine'])root.getObjectByName(name)?.removeFromParent();
    root.rotation.z=Math.PI/2;
  }
  const holder = new THREE.Group();
  holder.add(root);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z);
  if (!(span > 1e-6)) return null;
  const scale = (spec.sizeCm / 100) / span;
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);
  const scaled = new THREE.Box3().setFromObject(root);
  const center = scaled.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= spec.anchor === 'center' ? center.y : scaled.min.y;
  return holder;
}

/** 把模型挂到掉落物 group 上，替换掉占位方块。同步返回，模型到了再换。 */
export function dressPickup(group: THREE.Group, item: ItemId) {
  const spec = PICKUP_MODELS[item];
  if (!spec) {
   // 灭火器、信号棒、C4、大力丸、打火机没有 glb，但也不能只留一块方盒子：
   // 用几何体拼一个能认出来的东西，落地时同样压到地面。
   const fallback = primitivePickup(item);
   if (fallback) install(group, fallback);
   else revealPlaceholder(group);
   return;
  }
  void buildPickupModel(spec).then(model => {
    if (!model || !group.parent) {revealPlaceholder(group);return;}
    install(group, model);
  });
}

/** 真模型拿不到时才把占位方块露出来，至少地上有个东西能捡。 */
function revealPlaceholder(group: THREE.Group) {
 const placeholder = group.getObjectByName('pickup-placeholder');
 if (placeholder) placeholder.visible = true;
}

/** 换掉占位方块，并把真模型重新压回地面——以前换完仍浮在 +0.12 的占位高度上。 */
function install(group: THREE.Group, model: THREE.Object3D) {
  const placeholder = group.getObjectByName('pickup-placeholder');
  if (placeholder) group.remove(placeholder);
  group.add(model);
  const baseY = group.userData.baseY;
  if (typeof baseY === 'number') group.position.y = baseY - .12;
}

const mat = (color: string, rough = .7, metal = .2) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal});
const propMats = {
  red: mat('#b8332c', .55, .35),
  black: mat('#23262a', .75, .3),
  steel: mat('#8d9498', .45, .8),
  paper: mat('#cbb089', .85, .05),
  amber: mat('#c8862f', .5, .1),
  brass: mat('#b08d3f', .4, .7),
};

/** 没有 glb 的几件关键道具：用几何体拼一个能认出来的样子。 */
function primitivePickup(item: ItemId): THREE.Group | null {
  const g = new THREE.Group();
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, rz = 0) => {
   const o = new THREE.Mesh(geo, m);
   o.position.set(x, y, z); o.rotation.x = rx; o.rotation.z = rz;
   o.castShadow = true; g.add(o); return o;
  };
  if (item === 'cover') {
   for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(.48, .055, .27), propMats.steel, 0, .03 + i * .06);
   for (const x of [-.15, .15]) mesh(new THREE.BoxGeometry(.05, .19, .28), propMats.black, x, .095);
   return g;
  }
  if (item === 'extinguisher') {
   mesh(new THREE.CylinderGeometry(.095, .105, .42, 14), propMats.red, 0, .21, 0);
   mesh(new THREE.CylinderGeometry(.05, .05, .07, 10), propMats.black, 0, .45, 0);
   mesh(new THREE.CylinderGeometry(.014, .014, .26, 8), propMats.black, .12, .32, 0, 0, .35);
   mesh(new THREE.BoxGeometry(.11, .05, .05), propMats.black, .21, .2, 0);
   mesh(new THREE.BoxGeometry(.16, .03, .09), propMats.steel, 0, .48, 0);
   g.scale.setScalar(1.05);
   return g;
  }
  if (item === 'flare') {
   mesh(new THREE.CylinderGeometry(.022, .022, .26, 10), propMats.red, 0, .13, 0);
   mesh(new THREE.CylinderGeometry(.024, .024, .05, 10), propMats.steel, 0, .27, 0);
   mesh(new THREE.CylinderGeometry(.017, .017, .04, 10), propMats.paper, 0, .03, 0);
   return g;
  }
  if (item === 'c4') {
   mesh(new THREE.BoxGeometry(.2, .07, .14), propMats.paper, 0, .035, 0);
   mesh(new THREE.BoxGeometry(.07, .012, .09), propMats.black, 0, .075, 0);
   mesh(new THREE.SphereGeometry(.014, 8, 6), new THREE.MeshBasicMaterial({color: '#ff3b30'}), .07, .08, 0);
   mesh(new THREE.CylinderGeometry(.006, .006, .16, 6), propMats.red, -.08, .06, .03, 0, .9);
   mesh(new THREE.CylinderGeometry(.006, .006, .14, 6), propMats.steel, -.08, .05, -.03, .4, .7);
   return g;
  }
  if (item === 'strength-pill') {
   mesh(new THREE.CylinderGeometry(.05, .045, .14, 12), propMats.amber, 0, .07, 0);
   mesh(new THREE.CylinderGeometry(.052, .052, .035, 12), propMats.black, 0, .155, 0);
   mesh(new THREE.BoxGeometry(.06, .05, .002), propMats.paper, 0, .07, .046);
   return g;
  }
  if (item === 'lighter') {
   mesh(new THREE.BoxGeometry(.045, .075, .018), propMats.brass, 0, .037, 0);
   mesh(new THREE.BoxGeometry(.046, .03, .02), propMats.steel, 0, .09, 0);
   return g;
  }
  return null;
}
