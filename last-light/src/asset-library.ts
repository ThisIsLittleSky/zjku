import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

const assets = new Map<string, GLTF>();
let pending: Promise<void> | undefined;
export const assetStatus = {ready: false, failed: [] as string[]};
export function loadGameAssets() {
  return pending ??= (async () => {
    const manager=new THREE.LoadingManager();manager.onError=url=>{if(!assetStatus.failed.includes(url))assetStatus.failed.push(url);};
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(['soldier','soldier-tactical','ak','awp','deagle'].map(async id => {
      try {
        const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${id}.glb`);
        gltf.scene.traverse(o => {
          if (o instanceof THREE.Mesh) {
            o.geometry.userData.shared = true;
            o.castShadow = o.receiveShadow = true;
            const materials = Array.isArray(o.material) ? o.material : [o.material];
            materials.forEach(m => { if (m instanceof THREE.MeshStandardMaterial) {
              for (const texture of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap,m.aoMap]) if (texture) texture.anisotropy = 4;
            }});
          }
        });
        assets.set(id, gltf);
      } catch(error) { assetStatus.failed.push(id); console.warn(`Model ${id} failed; using procedural fallback.`, error); }
    }));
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
