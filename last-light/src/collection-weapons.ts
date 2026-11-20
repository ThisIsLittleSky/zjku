import * as THREE from 'three';
import {copyAsset} from './asset-library';
import type {WeaponId} from './state';
import type {WeaponModel} from './weapons';

/** These two downloads contain presentation props in the same mesh as the weapon. */
function removeDisplayProps(root: THREE.Object3D, id: string) {
  if (id !== 'katana' && id !== 'm72') return;
  root.updateMatrixWorld(true);
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry=object.geometry.clone(), position=geometry.attributes.position;
    const indices:number[]=[], p=new THREE.Vector3(), center=new THREE.Vector3();
    const count=geometry.index?.count??position.count;
    for(let i=0;i<count;i+=3){
      const triangle=[0,1,2].map(j=>geometry.index?geometry.index.getX(i+j):i+j);center.set(0,0,0);
      for(const index of triangle)center.add(p.fromBufferAttribute(position,index).applyMatrix4(object.matrixWorld));
      center.multiplyScalar(1/3);
      if(id==='katana'?center.y<0:center.z<.8)indices.push(...triangle);
    }
    geometry.setIndex(indices);geometry.userData.shared=false;
    const bounds=new THREE.Box3();for(const i of indices)bounds.expandByPoint(p.fromBufferAttribute(position,i));
    geometry.boundingBox=bounds;geometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    object.geometry=geometry;object.visible=indices.length>0;
  });
}

export function collectionWeapon(id: WeaponId): WeaponModel | null {
  // 普通小刀改走 weapons.ts 里的程序化刀身 + fp-hand 手部模型：
  // selected/knife.glb 自带的一体化手臂糊成一团，握把和手分不开，挥砍也没法绕握把转。
  if(!['butterfly','katana','thompson','m72'].includes(id))return null;
  const asset=copyAsset(id);if(!asset)return null;
  const root=new THREE.Group(),visual=new THREE.Group(),rear=new THREE.Group();
  root.name=`imported-${id}`;root.add(visual,rear);visual.add(asset.root);
  removeDisplayProps(asset.root,id);
  if(id==='knife')visual.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0,0,-1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,-1,0)));
  else if(id==='butterfly')visual.rotation.x=-3*Math.PI/4;
  else visual.rotation.y=Math.PI/2;
  root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(visual),size=box.getSize(new THREE.Vector3());
  const length=id==='katana'?1.05:id==='knife'?.34:id==='butterfly'?.27:id==='thompson'?.82:.88;
  const scale=length/size.z;visual.scale.setScalar(scale);
  visual.position.set(-(box.min.x+box.max.x)*scale/2,-(box.min.y+box.max.y)*scale/2,(id==='katana'?.19:id==='m72'?.26:id==='thompson'?.31:.11)-box.max.z*scale);
  if(id==='thompson')visual.position.y+=.01;
  if(id==='m72')visual.position.y+=.02;
  root.updateMatrixWorld(true);
  const muzzle=new THREE.Object3D(),ejection=new THREE.Object3D();
  const isGun=id==='thompson'||id==='m72';
  const end=new THREE.Box3().setFromObject(visual);
  muzzle.position.set(0,id==='thompson'?.065:id==='m72'?.02:0,end.min.z);
  ejection.position.set(.035,.035,-.07);root.add(muzzle,ejection);
  let mag:THREE.Group|null=null;
  if(id==='thompson'){
    const drum=asset.root.getObjectByName('defaultMaterial_9');
    if(drum){mag=new THREE.Group();mag.name='magazine';root.add(mag);mag.attach(drum);}
  }
  const grips=id==='katana'?{R:[0,0,.10],L:[0,-.015,.19]}:id==='m72'?{R:[.015,-.09,.015],L:[-.025,-.09,-.28]}:id==='thompson'?{R:[0,-.075,.01],L:[0,-.045,-.23]}:{R:[0,0,.055],L:[-.18,-.09,.08]};
  root.userData.grips=grips;root.userData.muzzle=muzzle.position.toArray();
  const sights=isGun?{rear:new THREE.Vector3(0,id==='m72'?.18:.087,.07),front:new THREE.Vector3(0,id==='m72'?.18:.082,end.min.z+.025)}:undefined;
  root.traverse(o=>{o.frustumCulled=false;});
  return {root,muzzle,ejection,mag,rear,bolt:null,slide:null,sights,sightY:sights?.rear.y??0,sightZ:sights?.rear.z??0,reach:length,shell:ejection.position.clone(),hands:[]};
}
