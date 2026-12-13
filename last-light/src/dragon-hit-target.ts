import * as THREE from 'three';

/** 在挂到有缩放的 Boss 节点之前，先同步克隆骨架和蒙皮的逆绑定矩阵。 */
export function prepareDragon(model:THREE.Object3D,fly:THREE.AnimationClip,dive:THREE.AnimationClip){
 const mixer=new THREE.AnimationMixer(model);
 const pose=(clip:THREE.AnimationClip,weight:number)=>{
  const action=mixer.clipAction(clip).setEffectiveWeight(weight).play();
  // 当前 GLB 的两个动作都是单帧姿势。只混合权重，避免循环时除以零。
  action.paused=clip.duration===0;
  return action;
 };
 const flight={mixer,fly:pose(fly,1),dive:pose(dive,0)};
 mixer.update(0);
 model.updateMatrixWorld(true);
 const span=new THREE.Box3().setFromObject(model,true).getSize(new THREE.Vector3()).x;
 model.scale.multiplyScalar(8/Math.max(.001,span));
 return flight;
}

/** 按骨骼分批筛选，保留原始三角面，避免简化网格吞掉翼膜、尾尖等细节。 */
export function dragonHitTarget(model:THREE.Object3D,drone:number){
 const target=new THREE.Group();
 const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,visible:false});
 const headBones=new Set<THREE.Object3D>();
 model.traverse(o=>{if(o instanceof THREE.Bone && /^head(?:_|$)/i.test(o.name))o.traverse(b=>headBones.add(b));});
 const refresh:(()=>void)[]=[];
 model.traverse(source=>{
  if(!(source instanceof THREE.SkinnedMesh))return;
  const {geometry,skeleton}=source;
  const position=geometry.getAttribute('position');
  const joints=geometry.getAttribute('skinIndex'),weights=geometry.getAttribute('skinWeight');
  const dominant:number[]=[];
  const weakJoint=skeleton.bones.map((bone:THREE.Bone)=>headBones.has(bone));
  for(let i=0;i<position.count;i++){
   let slot=0;
   for(let j=1;j<4;j++)if(weights.getComponent(i,j)>weights.getComponent(i,slot))slot=j;
   dominant.push(joints.getComponent(i,slot));
  }
  const batches=new Map<number,number[]>();
  const index=geometry.index;
  for(let i=0;i<(index?.count??position.count);i+=3){
   const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
   // 头颈交界处按三个顶点的多数归类。前两个不一致时，第三个决定归属。
   const joint=weakJoint[dominant[a]]===weakJoint[dominant[b]]?dominant[a]:dominant[c];
   if(!batches.has(joint))batches.set(joint,[]);
   batches.get(joint)!.push(a,b,c);
  }

  // 顶点在同一次射线查询中只蒙皮一次，结果直接存世界坐标，代理不挂到场景。
  const posed=new THREE.BufferAttribute(new Float64Array(position.count*3),3);
  const ready=new Uint8Array(position.count);
  refresh.push(()=>ready.fill(0));
  const point=new THREE.Vector3(),box=new THREE.Box3();
  for(const [batchJoint,faces] of batches){
   // 每根骨骼都要计入它影响的顶点。归一化权重保证混合后的点仍在联合包围盒内。
   const bounds=new Map<number,THREE.Box3>();
   for(const i of new Set(faces)){
    for(let slot=0;slot<4;slot++){
     if(weights.getComponent(i,slot)===0)continue;
     const joint=joints.getComponent(i,slot);
     if(!bounds.has(joint))bounds.set(joint,new THREE.Box3());
     point.fromBufferAttribute(position,i).applyMatrix4(source.bindMatrix).applyMatrix4(skeleton.boneInverses[joint]);
     bounds.get(joint)!.expandByPoint(point);
    }
   }
   const part=new THREE.BufferGeometry();
   part.setAttribute('position',posed);part.setIndex(faces);
   const world=part.boundingBox=new THREE.Box3(),sphere=part.boundingSphere=new THREE.Sphere();
   const mesh=new THREE.Mesh(part,material);
   mesh.userData.drone=drone;mesh.userData.bossWeakpoint=weakJoint[batchJoint];
   mesh.getVertexPosition=(i,out)=>{
    if(!ready[i]){
     source.getVertexPosition(i,out).applyMatrix4(source.matrixWorld);
     posed.setXYZ(i,out.x,out.y,out.z);ready[i]=1;
    }
    return out.fromBufferAttribute(posed,i);
   };
   target.add(mesh);
   refresh.push(()=>{
    world.makeEmpty();
    for(const [joint,local] of bounds)world.union(box.copy(local).applyMatrix4(skeleton.bones[joint].matrixWorld));
    world.getBoundingSphere(sphere);
   });
  }
 });
 target.raycast=()=>{
  model.updateWorldMatrix(true,false);
  model.updateMatrixWorld(true);
  for(const update of refresh)update();
 };
 return target;
}
