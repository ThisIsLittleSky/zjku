import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {COLLECTION_IDS, COLLECTION_WEAPONS} from './collection.ts';

const assets = new Map<string, GLTF>();
let pending: Promise<void> | undefined;
const requests = new Map<string, Promise<boolean>>();
export const assetStatus = {ready: false, failed: [] as string[]};
/** 少数资产不在 models/ 根目录：虎先锋的模型单独收在 models/boss/ 下。
 *  漏了这张表就会 404 —— 石虎雕像和虎先锋都只剩程序化的占位兵，看起来像「模型没显示」。 */
const SUBFOLDER: Record<string, string> = {red_dragon:'boss/',tiger_parts: 'boss/',tiger_rigged:'boss/'};
export function hasAsset(id: string) { return assets.has(id); }
export function loadAsset(id: string): Promise<boolean> {
  if (assets.has(id)) return Promise.resolve(true);
  const existing = requests.get(id); if (existing) return existing;
  const request = (async () => {
    try {
      const folder = SUBFOLDER[id] ?? ((COLLECTION_IDS as readonly string[]).includes(id) ? 'selected/' : '');
      const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/${folder}${id}.glb`);
      gltf.scene.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.userData.shared = true; o.castShadow = o.receiveShadow = true;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m instanceof THREE.MeshStandardMaterial) for (const t of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap,m.aoMap]) if (t) t.anisotropy=4;
        }
      });
      assets.set(id, gltf);
      assetStatus.failed = assetStatus.failed.filter(x => x !== id);
      return true;
    } catch (error) {
      if (!assetStatus.failed.includes(id)) assetStatus.failed.push(id);
      console.warn(`Model ${id} failed to load.`, error); return false;
    } finally { requests.delete(id); }
  })();
  requests.set(id, request); return request;
}
export function loadGameAssets() {
  return pending ??= (async () => {
    await Promise.all(['soldier','soldier-tactical','ak','awp','deagle','tiger_parts','gatling', ...COLLECTION_WEAPONS].map(loadAsset));
    assetStatus.ready = true;
  })();
}
export function copyAsset(id: string) {
  const data = assets.get(id);
  return data ? {root: clone(data.scene), clips: data.animations} : null;
}
export function boneKey(name: string) { return name.replace(/^mixamorig:?/, '').replace(/_\d+$/, ''); }

/** Rotate an existing two-bone chain onto a world-space target, preserving twist. */
export function reachHand(upper: THREE.Object3D, lower: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3) {
  upper.updateWorldMatrix(true, true);
  const a=upper.getWorldPosition(new THREE.Vector3()), b=lower.getWorldPosition(new THREE.Vector3()), c=hand.getWorldPosition(new THREE.Vector3());
  const l1=a.distanceTo(b), l2=b.distanceTo(c), axis=target.clone().sub(a);
  if(l1<.001||l2<.001||axis.length()<.001)return;
  const distance=THREE.MathUtils.clamp(axis.length(),Math.abs(l1-l2)+.001,l1+l2-.001);axis.normalize();
  const pole=b.clone().sub(a);pole.addScaledVector(axis,-pole.dot(axis));
  if(pole.lengthSq()<1e-8)pole.set(0,-1,0);pole.normalize();
  const along=(l1*l1-l2*l2+distance*distance)/(2*distance);
  const elbow=a.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-along*along)));
  const rotate=(bone:THREE.Object3D, from:THREE.Vector3,to:THREE.Vector3)=>{
    const q=new THREE.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()).multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);
  };
  rotate(upper,b.sub(a),elbow.sub(a));
  const elbowNow=lower.getWorldPosition(new THREE.Vector3());
  rotate(lower,hand.getWorldPosition(new THREE.Vector3()).sub(elbowNow),target.clone().sub(elbowNow));
}

/** Keep the tactical model's separately rigged accessories on its head. */
export function attachSoldierAccessories(model:THREE.Object3D,head:THREE.Bone){
  const rigidHeadParts:THREE.Object3D[]=[];
  model.traverse(o=>{if(o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)){
    const materials=Array.isArray(o.material)?o.material:[o.material];
    if(materials.some(m=>/Headphones|GreenCap|Head|Eye/i.test(m.name)))rigidHeadParts.push(o);
  }});
  rigidHeadParts.forEach(o=>head.attach(o));
  // The source's headphones use an independent accessory skeleton. Bake their
  // current shape once and attach to the animated head instead of leaving them behind.
  const headphones:THREE.SkinnedMesh[]=[];
  model.traverse(o=>{if(o instanceof THREE.SkinnedMesh){const ms=Array.isArray(o.material)?o.material:[o.material];if(ms.some(m=>/Headphones/i.test(m.name)))headphones.push(o);}});
  for(const part of headphones){
    part.skeleton.update();const geometry=part.geometry.clone(), positions=new Float32Array(geometry.attributes.position.count*3),v=new THREE.Vector3();
    for(let i=0;i<geometry.attributes.position.count;i++){part.getVertexPosition(i,v).applyMatrix4(part.matrixWorld);v.toArray(positions,i*3);}
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.computeBoundingBox();
    const shift=head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.075,0)).sub(geometry.boundingBox!.getCenter(new THREE.Vector3()));
    geometry.translate(shift.x,shift.y,shift.z);geometry.applyMatrix4(head.matrixWorld.clone().invert());geometry.computeVertexNormals();
    const accessory=new THREE.Mesh(geometry,part.material);accessory.castShadow=true;head.add(accessory);part.removeFromParent();
  }
}
