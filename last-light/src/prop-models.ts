import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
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
const loader = new GLTFLoader();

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
  const root = template.clone(true);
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
  if (!spec) return;
  void buildPickupModel(spec).then(model => {
    if (!model || !group.parent) return;
    const placeholder = group.getObjectByName('pickup-placeholder');
    if (placeholder) group.remove(placeholder);
    group.add(model);
  });
}
