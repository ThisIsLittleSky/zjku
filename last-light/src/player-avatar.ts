import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {copyAsset, boneKey, reachHand, attachSoldierAccessories} from './asset-library';
import {CHARACTERS, type CharacterId} from './collection';
import {buildWeapon} from './weapons';
import {isMelee, type WeaponId} from './state';

const prepared=new Map<CharacterId,THREE.Group>();
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const canonical=(name:string)=>{
  const key=boneKey(name).replace(/[^a-z0-9]/gi,'').toLowerCase();
  const aliases:Record<string,string>={pelvis:'hips',bip01pelvis:'hips',bip01spine:'spine',bip01spine1:'spine2',chest:'spine2',bip01head:'head'};
  if(aliases[key])return aliases[key];
  for(const [side,short] of [['left','l'],['right','r']]){
    const terms:Record<string,string>={shoulder:'shoulder',arm:'arm',elbow:'forearm',wrist:'hand',leg:'upleg',knee:'leg',ankle:'foot',toe:'toebase'};
    if(key.startsWith(side)&&terms[key.slice(side.length)]&&['elbow','wrist','ankle','knee','toe'].includes(key.slice(side.length)))return side+terms[key.slice(side.length)];
    const bip:Record<string,string>={clavicle:'shoulder',upperarm:'arm',forearm:'forearm',hand:'hand',thigh:'upleg',calf:'leg',foot:'foot',toe0:'toebase'};
    if(key.startsWith('bip01'+short)&&bip[key.slice(6)])return side+bip[key.slice(6)];
  }
  return key;
};
function bones(root:THREE.Object3D,id?:CharacterId){
  const result=new Map<string,THREE.Bone>();root.traverse(o=>{if(o instanceof THREE.Bone){let key=canonical(o.name);if(id==='furina'&&/^(Left|Right)_leg_/.test(o.name))key=o.name.startsWith('Left')?'leftupleg':'rightupleg';result.set(key,o);}});return result;
}

/** Basic spatial binding for the supplied unrigged T-pose, not a replacement model. */
function bindAsuka(group:THREE.Group,height:number){
  group.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(group), half=bounds.getSize(V()).x/2;
  const definitions:[string,string|null,number[]][]=[
    ['Hips',null,[0,.53,0]],['Spine','Hips',[0,.61,0]],['Spine2','Spine',[0,.74,0]],['Neck','Spine2',[0,.84,0]],['Head','Neck',[0,.89,0]],
  ];
  for(const [side,s] of [['Left',1],['Right',-1]] as const){
    definitions.push([side+'Shoulder','Spine2',[s*.065,.79,0]],[side+'Arm',side+'Shoulder',[s*.11,.79,0]],
      [side+'ForeArm',side+'Arm',[s*half*.58/height,.79,0]],[side+'Hand',side+'ForeArm',[s*half*.88/height,.79,0]],
      [side+'HandEnd',side+'Hand',[s*half/height,.79,0]],
      [side+'UpLeg','Hips',[s*.055,.51,0]],[side+'Leg',side+'UpLeg',[s*.06,.28,.015]],
      [side+'Foot',side+'Leg',[s*.065,.065,0]],[side+'ToeBase',side+'Foot',[s*.065,.025,.07]]);
  }
  const boneList:THREE.Bone[]=[],positions:THREE.Vector3[]=[];
  for(const [name,parent,point] of definitions){const bone=new THREE.Bone();bone.name=name;const absolute=V().fromArray(point).multiplyScalar(height);positions.push(absolute);bone.position.copy(absolute);const p=definitions.findIndex(d=>d[0]===parent);if(p>=0){bone.position.sub(positions[p]);boneList[p].add(bone);}boneList.push(bone);}
  const result=new THREE.Group();result.add(boneList[0]);result.updateMatrixWorld(true);const skeleton=new THREE.Skeleton(boneList);skeleton.calculateInverses();
  const segments=definitions.map(([name],i)=>{const next=definitions.findIndex(d=>d[1]===name);return {i,name,a:positions[i],b:next>=0?positions[next]:positions[i].clone().add(V(0,.07,0))};});
  group.traverse(o=>{if(!(o instanceof THREE.Mesh))return;const geo=o.geometry.clone();geo.applyMatrix4(o.matrixWorld);const p=geo.attributes.position,indices=new Uint16Array(p.count*4),weights=new Float32Array(p.count*4),point=V(),closest=V();
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i);const side=point.x>=0?'Left':'Right';
      const candidates=segments.filter(s=>point.y>height*.84?s.name==='Head'||s.name==='Neck':Math.abs(point.x)>height*.13&&point.y>height*.66?s.name.startsWith(side)&&/Shoulder|Arm|Hand/.test(s.name):point.y<height*.52?s.name.startsWith(side)&&/UpLeg|Leg|Foot|Toe/.test(s.name)||s.name==='Hips':['Hips','Spine','Spine2','Neck'].includes(s.name));
      const distances=candidates.map(s=>{new THREE.Line3(s.a,s.b).closestPointToPoint(point,true,closest);return {index:s.i,weight:1/Math.pow(.015+closest.distanceTo(point),4)};}).sort((a,b)=>b.weight-a.weight).slice(0,4);
      const total=distances.reduce((sum,d)=>sum+d.weight,0);distances.forEach((d,j)=>{indices[i*4+j]=d.index;weights[i*4+j]=d.weight/total;});
    }
    geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));geo.userData.shared=true;
    const mesh=new THREE.SkinnedMesh(geo,o.material);mesh.name='asuka-spatial-skin';result.add(mesh);mesh.bind(skeleton);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
  });return result;
}

function normalise(root:THREE.Object3D,height:number,rotation=V()){
  const oriented=new THREE.Group();oriented.add(root);oriented.rotation.set(rotation.x,rotation.y,rotation.z);oriented.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(oriented),scale=height/box.getSize(V()).y;
  const group=new THREE.Group();group.add(oriented);oriented.scale.setScalar(scale);oriented.position.set(-(box.min.x+box.max.x)*scale/2,-box.min.y*scale,-(box.min.z+box.max.z)*scale/2);group.updateMatrixWorld(true);return group;
}
export function characterModel(id:CharacterId){
  let template=prepared.get(id);
  if(!template){
    const asset=copyAsset(id==='soldier'?'soldier-tactical':id);if(!asset)throw new Error(`Character asset not loaded: ${id}`);
    if(id==='miku'){const props:THREE.Object3D[]=[];asset.root.traverse(o=>{if(o instanceof THREE.Mesh&&(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.name==='tsx_bot205_wp'))props.push(o);});props.forEach(o=>o.removeFromParent());}
    // This GLB uses different bind units at the root. Skeleton.pose() scales its hips
    // by ~10^6, so use its authored idle pose and bind the separate headset first.
    if(id==='soldier'){
      asset.root.updateMatrixWorld(true);
      attachSoldierAccessories(asset.root,bones(asset.root).get('head')!);
    }else asset.root.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.skeleton.pose();});
    template=normalise(asset.root,CHARACTERS[id].height,id==='asuka'?V(0,-Math.PI/2,0):id==='furina'?V(Math.PI/2,0,0):V());
    if(id==='asuka')template=bindAsuka(template,CHARACTERS[id].height);
    template.rotation.y=Math.PI;template.updateMatrixWorld(true);prepared.set(id,template);
  }
  return clone(template) as THREE.Group;
}

export interface PlayerPose {skate?:boolean;speed:number;crouch:boolean;prone?:boolean;aim:boolean;airborne:boolean;attack:number;reload:number;armed:boolean;time:number;sprinting?:boolean;}
export class PlayerAvatar {
  root=new THREE.Group();model:THREE.Group;weapon=new THREE.Group();muzzle=new THREE.Object3D();
  private targetBones:Map<string,THREE.Bone>;
  private links:{key:string;target:THREE.Bone;direction:THREE.Vector3;rest:THREE.Quaternion}[]=[];
  private weaponId:WeaponId='deagle';private owned:THREE.BufferGeometry[]=[];
  private hipsRest:THREE.Vector3;private soleHeight:number;private gait=0;private muzzleFlash?:THREE.Mesh;private flashLeft=0;
  constructor(public id:CharacterId){
    this.model=characterModel(id);this.root.add(this.model);this.root.name=`player-${id}`;
    this.targetBones=bones(this.model,id);
    const next:Record<string,string>={hips:'spine',spine:'spine2',spine1:'spine2',spine2:'head',neck:'head',leftshoulder:'leftarm',rightshoulder:'rightarm',leftarm:'leftforearm',rightarm:'rightforearm',leftforearm:'lefthand',rightforearm:'righthand',leftupleg:'leftleg',rightupleg:'rightleg',leftleg:'leftfoot',rightleg:'rightfoot',leftfoot:'lefttoebase',rightfoot:'righttoebase'};
    this.model.updateMatrixWorld(true);
    this.model.traverse(target=>{
      if(!(target instanceof THREE.Bone))return;const key=[...this.targetBones].find(([,bone])=>bone===target)?.[0];if(!key)return;
      if(!['hips','spine','spine1','spine2','neck','head','leftshoulder','rightshoulder','leftarm','rightarm','leftforearm','rightforearm','lefthand','righthand','leftupleg','rightupleg','leftleg','rightleg','leftfoot','rightfoot'].includes(key))return;
      const child=this.targetBones.get(next[key]);
      const direction=child?child.getWorldPosition(V()).sub(target.getWorldPosition(V())).normalize():V();
      this.links.push({key,target,direction,rest:target.getWorldQuaternion(new THREE.Quaternion())});
    });
    const hip=this.targetBones.get('hips');if(!hip)throw new Error(`${id}: missing hips bone`);
    this.hipsRest=hip.getWorldPosition(V());
    this.soleHeight=Math.min(...['leftfoot','rightfoot'].map(k=>this.targetBones.get(k)?.getWorldPosition(V()).y??.08));
    this.muzzleFlash=new THREE.Mesh(new THREE.SphereGeometry(.075,8,6),new THREE.MeshBasicMaterial({color:'#ffd28b',transparent:true,opacity:.9,depthWrite:false}));
    this.muzzleFlash.visible=false;this.muzzleFlash.frustumCulled=false;
    this.setWeapon('deagle');
  }
  setWeapon(id:WeaponId){
    this.weapon.removeFromParent();this.owned.forEach(g=>g.dispose());this.owned=[];
    const model=buildWeapon(id);model.hands.forEach(h=>h.removeFromParent());model.firstPersonParts?.forEach(h=>h.removeFromParent());
    this.weapon=model.root;this.muzzle=model.muzzle;this.weaponId=id;
    this.weapon.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;if(o!==this.muzzleFlash&&!o.geometry.userData.shared)this.owned.push(o.geometry);}});
    this.root.add(this.weapon);this.weapon.updateWorldMatrix(true,true);
    this.muzzleFlash!.position.copy(this.weapon.worldToLocal(this.muzzle.getWorldPosition(V())));this.weapon.add(this.muzzleFlash!);
  }
  update(dt:number,p:PlayerPose){
    const moving=p.speed>.25&&!p.skate;this.gait+=p.speed*dt*3.7;
    if(p.skate)p={...p,crouch:true};
    if(this.muzzleFlash)this.muzzleFlash.visible=this.flashLeft>0&&p.armed&&!isMelee(this.weaponId);
    this.flashLeft=Math.max(0,this.flashLeft-dt);
    const relaxed=this.id==='soldier'&&!p.armed&&!p.skate&&!p.prone;
    const stride=moving?Math.min(.72,p.speed*.16):0;
    this.model.position.y=0;this.root.updateWorldMatrix(true,true);
    const hip=this.targetBones.get('hips')!,pos=this.hipsRest.clone();
    pos.y+=(p.prone?-.90:p.crouch?-.30:0)+(moving&&!p.airborne?Math.abs(Math.sin(this.gait))*.018:Math.sin(p.time*1.7)*.004);
    hip.position.copy(hip.parent!.worldToLocal(this.root.localToWorld(pos)));this.root.updateWorldMatrix(true,true);
    const world=this.root.getWorldQuaternion(new THREE.Quaternion()),deltas=new Map<string,THREE.Quaternion>();
    for(const link of this.links){
      const side=link.key.startsWith('left')?-1:1;
      const phase=this.gait+(side===1?Math.PI:0),swing=Math.sin(phase)*stride;
      let direction:THREE.Vector3|undefined,delta=new THREE.Quaternion();
      if(/upleg$/.test(link.key)){const angle=p.prone?-Math.PI/2+Math.sin(phase)*.16*(moving?1:.3):p.crouch?.64:p.airborne?.35:swing;direction=V(side*(relaxed?.09:.035),-Math.cos(angle),-Math.sin(angle));}
      else if(/^(left|right)leg$/.test(link.key)){const angle=p.prone?-Math.PI/2-Math.sin(phase)*.12:p.crouch?-.64:p.airborne?-.7:swing-Math.max(0,-Math.sin(phase))*stride*.9;direction=V(0,-Math.cos(angle),-Math.sin(angle));}
      else if(/^(left|right)arm$/.test(link.key)){const angle=p.prone?Math.PI/2-Math.sin(phase)*.14:-swing*.6;direction=V(side*(relaxed?.34:.12),-Math.cos(angle),-Math.sin(angle));}
      else if(/forearm$/.test(link.key)){const angle=p.prone?Math.PI/2-.35:-swing*.6+(relaxed?.32:.16);direction=V(side*.04,-Math.cos(angle),-Math.sin(angle));}
      else if(['spine','spine1','spine2','neck'].includes(link.key))delta.setFromAxisAngle(V(1,0,0),p.prone?-Math.PI/2:p.crouch?-.17:p.aim?-.12:moving?-.035:0);
      else if(/hand$/.test(link.key))delta.copy(deltas.get(link.key.replace('hand','forearm'))??delta);
      if(direction&&link.direction.lengthSq()>.5)delta.setFromUnitVectors(link.direction,direction.normalize());
      deltas.set(link.key,delta);
      const desired=world.clone().multiply(delta).multiply(link.rest);
      link.target.quaternion.copy(link.target.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desired));link.target.updateWorldMatrix(false,true);
    }
    const feet=['leftfoot','rightfoot'].map(k=>this.targetBones.get(k)).filter((b):b is THREE.Bone=>!!b);
    if(feet.length&&!p.airborne&&!p.prone){const low=Math.min(...feet.map(b=>this.root.worldToLocal(b.getWorldPosition(V())).y));this.model.position.y=THREE.MathUtils.clamp(this.soleHeight-low,-.35,.35);this.root.updateWorldMatrix(true,true);}
    const next=p.airborne?'jump':p.prone?'prone':p.crouch?'crouch':moving?p.speed>5?'run':'walk':'idle';
    this.weapon.visible=p.armed;this.root.userData.animation=next;
    if(!p.armed)return;
    const chest=this.targetBones.get('spine2')??hip;const y=this.root.worldToLocal(chest.getWorldPosition(V())).y;
    const melee=isMelee(this.weaponId),swing=melee?Math.sin(p.attack*Math.PI):0;
    const reloadDip=Math.sin(Math.PI*THREE.MathUtils.clamp(p.reload,0,1));
    this.weapon.position.set(.16,y+(melee?-.12:p.aim?.2:.10)-reloadDip*.15,-.28+(p.aim?-.04:0));
    this.weapon.rotation.set((melee?-.1:p.aim?-.02:-.06)-swing*.9-p.attack*.12, -swing*.5,Math.sin(p.reload*Math.PI)*.4+swing*.35+(p.sprinting?.16:0));
    this.root.updateWorldMatrix(true,true);
    for(const [side,key] of [['R','right'],['L','left']] as const){
      if(side==='L'&&melee&&this.weaponId!=='katana')continue;
      const a=this.targetBones.get(key+'arm'),b=this.targetBones.get(key+'forearm'),c=this.targetBones.get(key+'hand');
      if(!a||!b||!c)continue;
      const grip=this.weapon.userData.grips?.[side]??(side==='R'?[.02,-.09,.08]:[-.035,-.08,-.12]);
      reachHand(a,b,c,this.weapon.localToWorld(V().fromArray(grip)));
    }
  }
  shot(){this.flashLeft=.055;}
  dispose(){this.owned.forEach(g=>g.dispose());this.muzzleFlash?.geometry.dispose();(this.muzzleFlash?.material as THREE.Material|undefined)?.dispose();this.root.removeFromParent();}
}
