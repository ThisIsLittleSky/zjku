import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js';

/**
 * 折叠刀的真实模型。
 *
 * 素材是 Sketchfab 上的 [GameReady] Knife [Rigged]：1,532 面，4 根骨骼，
 * 带一段 "Opening" 动画（0.467 s）——刀从折叠状态弹开，正好当拔刀动作。
 * 首帧仍旧显示 weapons.ts 里的程序化刀身，模型到了再整体替换。
 */

const BASE = `${import.meta.env?.BASE_URL ?? '/'}models/campaign/`;
const FILE = 'c_knife_rigged.glb';
const loader = new GLTFLoader();

interface KnifeAsset {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
}

let cached: Promise<KnifeAsset | null> | null = null;

function loadKnife(): Promise<KnifeAsset | null> {
  if (cached) return cached;
  cached = loader.loadAsync(`${BASE}${FILE}`).then(gltf => {
    gltf.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = false;
      o.receiveShadow = false;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMapIntensity = 1.1;
          for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (t) t.anisotropy = 4;
        }
      }
    });
    return {scene: gltf.scene, clips: gltf.animations};
  }).catch(error => {
    console.warn('折叠刀模型载入失败，沿用程序化刀身。', error);
    return null;
  });
  return cached;
}

/**
 * 把真实刀模型挂进 placeholder，替换掉程序化占位件。
 * 返回每帧 tick：模型没到时是空函数，到了之后推进骨架动画。
 */
export function dressKnife(placeholder: THREE.Group): (dt: number) => void {
  let mixer: THREE.AnimationMixer | null = null;
  let pending = true;
  void loadKnife().then(asset => {
    if (!asset || !placeholder.parent) return;
    const root = cloneSkinned(asset.scene);
    root.updateMatrixWorld(true);

    // 原模型长轴沿 Y（12.1 m），先归一尺寸再让刀尖朝 -Z
    const raw = new THREE.Box3().setFromObject(root);
    const size = raw.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z) || 1;
    const scale = 0.255 / span;
    const holder = new THREE.Group();
    holder.add(root);
    root.scale.setScalar(scale);
    root.rotation.x = -Math.PI / 2;         // Y → -Z，刀尖朝前
    holder.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    // 手柄大约占全长 40%，把「柄与刀身交界」挪到握把前方一点
    root.position.x -= center.x;
    root.position.z -= center.z - 0.035;
    root.position.y -= box.min.y + 0.014 - 0;
    holder.updateMatrixWorld(true);
    holder.position.set(0, 0, 0.008);

    for (const old of [...placeholder.children]) placeholder.remove(old);
    placeholder.add(holder);

    mixer = new THREE.AnimationMixer(root);
    const open = asset.clips.find(c => /open/i.test(c.name)) ?? asset.clips[0];
    if (open) {
      const action = mixer.clipAction(open);
      action.reset();
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.timeScale = 1.35;
      action.play();
      mixer.update(0.0001);
    }
    pending = false;
  });
  return (dt: number) => {
    if (pending || !mixer) return;
    mixer.update(dt);
  };
}
