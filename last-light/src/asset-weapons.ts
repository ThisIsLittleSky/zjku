import * as THREE from 'three';
import {copyAsset} from './asset-library';
import type {WeaponModel} from './weapons';
import type {WeaponId} from './state';

export function importedWeapon(id: WeaponId): WeaponModel | null {
  if(!['ak','awp','deagle'].includes(id))return null;
  const asset=copyAsset(id);if(!asset)return null;
  if(asset.clips.length){const mixer=new THREE.AnimationMixer(asset.root);mixer.clipAction(asset.clips[0]).play();mixer.update(0);}
  const root=new THREE.Group(), visual=new THREE.Group();root.name=`pbr-${id}`;root.add(visual);visual.add(asset.root);
  if(id==='deagle') { visual.scale.setScalar(.011);visual.rotation.y=Math.PI;visual.position.set(0,-.244,-.084); }
  else {
    const grip=asset.root.getObjectByName('GripR')!;asset.root.updateMatrixWorld(true);
    const p=grip.getWorldPosition(new THREE.Vector3()), scale=id==='ak'?.6:.5;
    visual.scale.setScalar(scale);visual.position.copy(new THREE.Vector3(0,-.08,.025).addScaledVector(p,-scale));
  }
  root.updateMatrixWorld(true);
  const regroup=(names:string[],name:string)=>{
    const g=new THREE.Group();g.name=name;root.add(g);
    for(const n of names){const object=asset.root.getObjectByName(n);if(object)g.attach(object);}
    return g;
  };
  const mag=regroup(id==='deagle'?['Magazine_low','MagazineBase_low','BaseInside_low']:['Magazine'],'magazine');
  mag.userData.rest=mag.position.toArray();
  const bolt=regroup(id==='deagle'?[]:['ChargingHandle'],'charging-handle');
  const slide=id==='deagle'?regroup(['Group001'],'slide'):null;
  const rear=new THREE.Group();root.add(rear);
  const muzzle=new THREE.Object3D(),ejection=new THREE.Object3D();
  const sourceMuzzle=asset.root.getObjectByName(id==='ak'?'MuzzleDeviceTip':'MuzzleSocket');
  if(sourceMuzzle)muzzle.position.copy(root.worldToLocal(sourceMuzzle.getWorldPosition(new THREE.Vector3())));
  else muzzle.position.set(0,.013,-.203);
  ejection.position.set(.03,.025,id==='deagle'?-.06:-.08);root.add(muzzle,ejection);
  asset.root.getObjectByName('SpareMagazine')?.removeFromParent();
  if(id==='deagle'){
    const arms=copyAsset('ak');if(arms){const mixer=new THREE.AnimationMixer(arms.root);if(arms.clips[0]){mixer.clipAction(arms.clips[0]).play();mixer.update(0);}const container=new THREE.Group();container.scale.setScalar(.6);root.add(container);
      for(const n of ['FPRig','FPArms']){const o=arms.root.getObjectByName(n);if(o){container.add(o);o.userData.firstPerson=true;}}
    }
  }
  const firstPersonParts:THREE.Object3D[]=[];
  root.traverse(o=>{if(['FPRig','FPArms'].includes(o.name)||o.userData.firstPerson)firstPersonParts.push(o);});
  root.updateMatrixWorld(true);
  const controlData=['L','R'].map(side=>{
    const control=root.getObjectByName(`IK_Hand_Cntrl_${side}`),upper=root.getObjectByName(`UpArm_${side}`),lower=root.getObjectByName(`Forearm_${side}`),hand=root.getObjectByName(`Hand_${side}`);
    if(!control||!upper||!lower||!hand)return null;
    root.updateMatrixWorld(true);
    const a=root.worldToLocal(upper.getWorldPosition(new THREE.Vector3())),b=root.worldToLocal(lower.getWorldPosition(new THREE.Vector3())),c=root.worldToLocal(hand.getWorldPosition(new THREE.Vector3()));
    const wrist=id==='deagle'?new THREE.Vector3(side==='R'?.052:-.045,side==='R'?-.075:-.08,side==='R'?.145:.105):c.clone();
    const l1=.34,l2=b.distanceTo(c);lower.position.multiplyScalar(l1/a.distanceTo(b));
    return {side,control,upper,lower,hand,wrist,l1,l2,dir1:b.clone().sub(a).normalize(),dir2:c.clone().sub(b).normalize(),qu:upper.getWorldQuaternion(new THREE.Quaternion()),ql:lower.getWorldQuaternion(new THREE.Quaternion()),qc:control.quaternion.clone()};
  });
  root.userData.grips=Object.fromEntries(controlData.filter(d=>d!==null).map(d=>[d!.side,d!.wrist.toArray()]));
  const animate=(reload:number,drop:number,cycle:number)=>{
    const handling=THREE.MathUtils.smoothstep(reload,.03,.15)*(1-THREE.MathUtils.smoothstep(reload,.74,.95));
    for(const d of controlData){if(!d)continue;d.control.quaternion.copy(d.qc);
      root.updateWorldMatrix(true,true);
      const target=d.wrist.clone();
      if(d.side==='L')target.lerp(new THREE.Vector3(-.04,-.17-drop*.22,id==='deagle'?.035:-.1),handling);
      else if(id==='awp')target.add(new THREE.Vector3(cycle*.025,cycle*.07,cycle*.06));
      const shoulder=new THREE.Vector3(d.side==='L'?-.24:.24,-.28,.56);
      d.upper.position.copy(d.upper.parent!.worldToLocal(root.localToWorld(shoulder.clone())));
      const axis=target.clone().sub(shoulder),distance=THREE.MathUtils.clamp(axis.length(),.05,d.l1+d.l2-.001);axis.normalize();
      const pole=new THREE.Vector3(d.side==='L'?-.6:.6,-.5,.1);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      const along=(d.l1*d.l1-d.l2*d.l2+distance*distance)/(2*distance);
      const elbow=shoulder.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,d.l1*d.l1-along*along)));
      const rotate=(bone:THREE.Object3D,restDir:THREE.Vector3,restQ:THREE.Quaternion,direction:THREE.Vector3)=>{
        const q=root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromUnitVectors(restDir,direction.normalize())).multiply(restQ);
        bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);
      };
      rotate(d.upper,d.dir1,d.qu,elbow.clone().sub(shoulder));
      rotate(d.lower,d.dir2,d.ql,target.clone().sub(elbow));
      d.control.position.copy(d.control.parent!.worldToLocal(root.localToWorld(target)));
    }
  };
  animate(0,0,0);
  root.traverse(o=>{o.frustumCulled=false;});
  const sightPoint=(name:string,inset:number)=>{const node=asset.root.getObjectByName(name);if(!node)return null;const box=new THREE.Box3().setFromObject(node);return new THREE.Vector3((box.min.x+box.max.x)/2,box.max.y-inset,(box.min.z+box.max.z)/2);};
  const sights=id==='ak'?{rear:sightPoint('RearIronSight',.004)??new THREE.Vector3(0,.04,-.15),front:sightPoint('FrontIronSight',.012)??new THREE.Vector3(0,.04,-.65)}:id==='deagle'?{rear:sightPoint('RearSight_low_Slide_0',.0025)??new THREE.Vector3(0,.042,.026),front:sightPoint('FrontSight_low_Slide_0',.0025)??new THREE.Vector3(0,.042,-.167)}:{rear:new THREE.Vector3(0,.075,-.07),front:new THREE.Vector3(0,.075,-.4)};
  root.userData.sights={rear:sights.rear.toArray(),front:sights.front.toArray()};
  root.userData.muzzle=muzzle.position.toArray();
  return {root,muzzle,ejection,mag,rear,bolt:id==='deagle'?null:bolt,slide,sights,sightY:sights.rear.y,sightZ:sights.rear.z,reach:id==='deagle'?.3:.6,shell:ejection.position.clone(),hands:[],firstPersonParts,animate};
}
