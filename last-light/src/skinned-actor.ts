import * as THREE from 'three';
import {copyAsset,boneKey,reachHand} from './asset-library';
import {buildActorWeapon} from './weapons';
import type {ActorLook,ActorPose,ActorRig,Limb} from './actors';

function bindPose(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(root), size=box.getSize(new THREE.Vector3());
  const wrapper=new THREE.Group();wrapper.add(root);wrapper.scale.setScalar(1.8/size.y);
  root.position.x-= (box.min.x+box.max.x)/2;root.position.y-=box.min.y;root.position.z-=(box.min.z+box.max.z)/2;
  wrapper.updateMatrixWorld(true);return wrapper;
}
export function buildSkinnedActor(look: ActorLook): ActorRig | null {
  const driver=copyAsset('soldier'), skin=copyAsset('soldier-tactical');if(!driver||!skin)return null;
  const mixer=new THREE.AnimationMixer(driver.root);
  const reference=mixer.clipAction(driver.clips.find(c=>c.name==='aim_idle')!);reference.play();mixer.update(0);
  const root=new THREE.Group(), model=bindPose(skin.root), source=bindPose(driver.root);
  model.rotation.y=source.rotation.y=Math.PI;
  model.updateMatrixWorld(true);source.updateMatrixWorld(true);
  root.add(model);root.name='licensed-skinned-soldier';
  const sourceBones=new Map<string,THREE.Bone>(), targetBones=new Map<string,THREE.Bone>();
  source.traverse(o=>{if(o instanceof THREE.Bone)sourceBones.set(boneKey(o.name),o);});
  model.traverse(o=>{if(o instanceof THREE.Bone)targetBones.set(boneKey(o.name),o);});
  const rigidHeadParts:THREE.Object3D[]=[];
  model.traverse(o=>{if(o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)){
    const materials=Array.isArray(o.material)?o.material:[o.material];
    if(materials.some(m=>/Headphones|GreenCap|Head|Eye/i.test(m.name)))rigidHeadParts.push(o);
  }});
  rigidHeadParts.forEach(o=>targetBones.get('Head')!.attach(o));
  // The source's headphones use an independent accessory skeleton. Bake their
  // current shape once and attach to the animated head instead of leaving them behind.
  const head=targetBones.get('Head')!;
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
  const links: {source:THREE.Bone;target:THREE.Bone;correction:THREE.Quaternion;parentInverse?:THREE.Quaternion}[]=[];
  // Parent-first traversal is required when converting desired world rotations back to local.
  model.traverse(o=>{if(o instanceof THREE.Bone){const s=sourceBones.get(boneKey(o.name));if(s)links.push({source:s,target:o,correction:s.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(o.getWorldQuaternion(new THREE.Quaternion()))});}});
  // For matching parent-child pairs the common world rotation cancels. Cache
  // the bind-space conversion once; unmatched/accessory hierarchies use world space.
  const linksByTarget=new Map<THREE.Object3D,(typeof links)[number]>(links.map(link=>[link.target,link]));
  for(const link of links){
    const parent=linksByTarget.get(link.target.parent!);
    if(parent && parent.source===link.source.parent)link.parentInverse=parent.correction.clone().invert();
  }
  const hips=targetBones.get('Hips')!, sourceHips=sourceBones.get('Hips')!;
  const restHip=hips.getWorldPosition(new THREE.Vector3()), sourceHip=sourceHips.getWorldPosition(new THREE.Vector3());
  reference.stop();
  const actions=new Map<string,THREE.AnimationAction>();
  driver.clips.forEach(clip=>{const action=mixer.clipAction(clip);if(['death','hit','reload','jump_start','jump_land'].includes(clip.name)){action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;}actions.set(clip.name,action);});
  const limb=(side:string,leg=false):Limb=>({upper:targetBones.get(side+(leg?'UpLeg':'Arm'))! as unknown as THREE.Group,lower:targetBones.get(side+(leg?'Leg':'ForeArm'))! as unknown as THREE.Group,end:targetBones.get(side+(leg?'Foot':'Hand'))! as unknown as THREE.Group});
  const armL=limb('Left'),armR=limb('Right'),legL=limb('Left',true),legR=limb('Right',true);
  const orientGrip=(side:'Left'|'Right',arm:Limb)=>{
    const mid=targetBones.get(`${side}HandMiddle1`),index=targetBones.get(`${side}HandIndex1`),pinky=targetBones.get(`${side}HandPinky1`);if(!mid||!index||!pinky)return;
    const wrist=arm.end.getWorldPosition(new THREE.Vector3());
    const axis=mid.getWorldPosition(new THREE.Vector3()).sub(wrist).normalize(),width=pinky.getWorldPosition(new THREE.Vector3()).sub(index.getWorldPosition(new THREE.Vector3()));width.addScaledVector(axis,-width.dot(axis)).normalize();
    const from=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axis,width,new THREE.Vector3().crossVectors(axis,width)));
    const aimAxis=side==='Right'?new THREE.Vector3(0,-.25,-1).normalize():look.kind==='pistol'?new THREE.Vector3(0,-.2,-1).normalize():new THREE.Vector3(1,0,-.25).normalize();
    const spread=side==='Right'||look.kind==='pistol'?new THREE.Vector3(0,-1,.25):new THREE.Vector3(0,0,1);spread.addScaledVector(aimAxis,-spread.dot(aimAxis)).normalize();
    const to=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(aimAxis,spread,new THREE.Vector3().crossVectors(aimAxis,spread)));
    const desired=weapon.getWorldQuaternion(new THREE.Quaternion()).multiply(to).multiply(from.invert()).multiply(arm.end.getWorldQuaternion(new THREE.Quaternion()));
    arm.end.quaternion.copy(arm.end.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desired));arm.end.updateWorldMatrix(false,true);
  };
  const weapon=buildActorWeapon(look.kind);root.add(weapon);
  const muzzle=new THREE.Object3D();muzzle.position.fromArray(weapon.userData.muzzle??[0,.012,look.kind==='pistol'?-.27:look.kind==='sniper'?-.77:-.675]);weapon.add(muzzle);
  const patch=new THREE.Mesh(new THREE.BoxGeometry(.055,.027,.009),new THREE.MeshStandardMaterial({color:look.ally?'#59c9df':'#bf754c',roughness:.8}));
  root.add(patch);
  let current:THREE.AnimationAction|undefined, state='', hitTimer=0, airTime=0, landTime=0, wasAir=false;
  const worldQ=new THREE.Quaternion(), desired=new THREE.Quaternion();
  const motion={phase:0,crouch:0,aim:0,stride:0};
  const rig:ActorRig={root,body:model,hips:hips as unknown as THREE.Group,chest:targetBones.get('Spine2')! as unknown as THREE.Group,head:targetBones.get('Head')! as unknown as THREE.Group,armL,armR,legL,legR,weapon,muzzle,height:1.8,kind:look.kind,motion,
    skinned:{update(dt:number,pose:ActorPose){
      if(pose.hit>.1)hitTimer=.18;else hitTimer=Math.max(0,hitTimer-dt);
      if(pose.airborne){airTime+=dt;landTime=0;}else{if(wasAir)landTime=.22;airTime=0;landTime=Math.max(0,landTime-dt);}wasAir=!!pose.airborne;
      const stance=pose.aim?'aim':'ready';
      const next=pose.dead>0?'death':pose.airborne?(airTime<.16&&(pose.verticalSpeed??1)>0?'jump_start':'jump_loop'):landTime>0?'jump_land':pose.reload?'reload':hitTimer>0?'hit':pose.crouch?`${stance}_crouch_${pose.speed>.3?'walk':'idle'}`:pose.speed>6?`${stance}_sprint`:pose.speed>3.5?`${stance}_run`:pose.speed>.3?`${stance}_walk`:`${stance}_idle`;
      const action=actions.get(next)??actions.get('idle')!;
      if(next!==state){action.reset().setEffectiveWeight(1).play();if(current)current.crossFadeTo(action,.18,false);current=action;state=next;}
      const locomotion=/walk|run|sprint/.test(next);
      action.timeScale=pose.speed>.3&&locomotion?THREE.MathUtils.clamp(pose.speed/(next.includes('sprint')?6:next.includes('run')?3.5:1.8),.45,1.7):1;
      root.userData.animation=next;
      if(next==='reload'&&pose.reload){action.time=pose.reload*action.getClip().duration;action.timeScale=0;}
      model.position.y=0;
      mixer.update(dt);
      root.getWorldQuaternion(worldQ);
      for(const link of links){
        if(link.parentInverse){
          link.target.quaternion.copy(link.parentInverse).multiply(link.source.quaternion).multiply(link.correction);
        }else{
          link.source.getWorldQuaternion(desired).premultiply(worldQ).multiply(link.correction);
          link.target.parent!.getWorldQuaternion(link.target.quaternion).invert().multiply(desired);
        }
      }
      const hip=sourceHips.getWorldPosition(new THREE.Vector3()).sub(sourceHip).add(restHip);
      // Gameplay owns world translation; clips supply only local posture and vertical motion.
      hip.x=restHip.x;hip.z=restHip.z;
      hips.position.copy(hips.parent!.worldToLocal(root.localToWorld(hip)));
      // Keep the feet on the local floor without forcing the legs into an artificial pose.
      if(pose.dead<=0&&!pose.airborne){const low=Math.min(legL.end.getWorldPosition(new THREE.Vector3()).y,legR.end.getWorldPosition(new THREE.Vector3()).y)-root.getWorldPosition(new THREE.Vector3()).y;
        const correction=THREE.MathUtils.clamp(.085-low,-.18,.18);model.position.y+=correction;}
      const chestPoint=root.worldToLocal(rig.chest.getWorldPosition(new THREE.Vector3()));
      // Place the stock in front of the shoulder, then solve BOTH hands to the
      // authored wrist sockets. Following the wrist first put the receiver in the palm.
      weapon.position.set(look.kind==='pistol'?.06:.12,chestPoint.y+(pose.aim?.26:.12),look.kind==='pistol'?-.47:-.34);
      weapon.rotation.set((pose.aim?0:-.10)-pose.firing*.06,0,(pose.reload??0)>.1?.18:0);
      const blocked=pose.obstruction??0;weapon.position.z+=blocked*.12;weapon.position.y-=blocked*.12;weapon.rotation.x-=blocked*1.05;
      if(pose.dead>0){weapon.position.copy(root.worldToLocal(armR.end.getWorldPosition(new THREE.Vector3())));weapon.rotation.x=-.5;}
      if(pose.dead<=0){for(const [side,arm] of [['R',armR],['L',armL]] as const){
        const grip=weapon.userData.grips?.[side]??[side==='R'?.04:-.04,-.12,side==='R'?.10:look.kind==='pistol'?.07:-.30];
        const wrist=new THREE.Vector3().fromArray(grip);
        // A full-body support hand uses the rear handguard, within arm reach.
        // The dedicated viewmodel's forward C-clamp grip cannot be reused here.
        if(side==='L'&&look.kind!=='pistol')wrist.set(-.07,-.10,-.065);
        if(side==='L'&&pose.reload){const handling=Math.sin(pose.reload*Math.PI);wrist.lerp(new THREE.Vector3(-.06,-.27,-.12),handling);}
        reachHand(arm.upper,arm.lower,arm.end,weapon.localToWorld(wrist));
        orientGrip(side==='R'?'Right':'Left',arm);
      }}
      const lean=pose.lean??0;model.rotation.z=THREE.MathUtils.damp(model.rotation.z,-lean*.13,12,dt);
      patch.position.copy(root.worldToLocal(rig.chest.getWorldPosition(new THREE.Vector3()))).add(new THREE.Vector3(.09,.02,-.13));
      motion.phase+=pose.speed*dt;motion.crouch=pose.crouch?1:0;motion.aim=pose.aim?1:0;
    }}
  };return rig;
}
