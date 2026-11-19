import * as THREE from 'three';
import type {ActorRig} from './actors';

const ellipsoid = new THREE.SphereGeometry(1,6,4);
const cloth = new THREE.MeshLambertMaterial({color:0xffffff});
const vertical = new THREE.Vector3(0,1,0);

/** One draw for a figure only a few dozen pixels tall. Sample the real pose so
 * crouching, walking and carrying equipment preserve the full rig's silhouette. */
export class DistantActor extends THREE.InstancedMesh {
  private inverse = new THREE.Matrix4();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private pose = new THREE.Object3D();
  private index = 0;

  constructor(ally:boolean){
    super(ellipsoid,cloth,14);
    this.name='distant-actor';this.frustumCulled=false;this.receiveShadow=false;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const colors=['#454b38','#31362b','#a58b69','#555a45','#535742','#444936',
      '#535742','#444936','#4b4f3d','#2d322d','#4b4f3d','#2d322d','#33352f',ally?'#70a9af':'#925f44'];
    colors.forEach((color,i)=>this.setColorAt(i,new THREE.Color(color)));
    this.raycast=()=>{}; // Gameplay queries continue to use the articulated model.
  }

  private point(node:THREE.Object3D,out:THREE.Vector3){
    return node.getWorldPosition(out).applyMatrix4(this.inverse);
  }
  private segment(from:THREE.Object3D,to:THREE.Object3D,width:number,depth:number){
    this.point(from,this.a);this.point(to,this.b);
    this.direction.subVectors(this.b,this.a);
    this.pose.position.copy(this.a).lerp(this.b,.5);
    this.pose.scale.set(width,Math.max(.035,this.direction.length()*.58),depth);
    this.pose.quaternion.setFromUnitVectors(vertical,this.direction.normalize());
    this.write();
  }
  private oval(node:THREE.Object3D,y:number,z:number,w:number,h:number,d:number){
    this.point(node,this.pose.position);
    this.pose.position.y+=y;this.pose.position.z+=z;
    this.pose.scale.set(w,h,d);this.pose.quaternion.identity();this.write();
  }
  private write(){this.pose.updateMatrix();this.setMatrixAt(this.index++,this.pose.matrix);}

  sync(rig:ActorRig){
    this.index=0;
    this.parent!.updateWorldMatrix(true,false);
    this.inverse.copy(this.parent!.matrixWorld).invert();
    this.segment(rig.hips,rig.chest,.23,.15);
    this.oval(rig.chest,-.04,.10,.21,.22,.13);
    this.oval(rig.head,.075,0,.104,.13,.105);
    this.oval(rig.head,.15,0,.121,.088,.117);
    for(const arm of [rig.armL,rig.armR]){
      this.segment(arm.upper,arm.lower,.075,.08);
      this.segment(arm.lower,arm.end,.064,.065);
    }
    for(const leg of [rig.legL,rig.legR]){
      this.segment(leg.upper,leg.lower,.105,.10);
      this.segment(leg.lower,leg.end,.08,.083);
    }
    this.segment(rig.weapon,rig.muzzle,.045,.048);
    this.oval(rig.chest,.015,-.138,.09,.044,.025);
    this.instanceMatrix.needsUpdate=true;
  }
}

/** Dormant units retain their last pose until activated. */
export class UnitGroup extends THREE.Group {
  override updateMatrixWorld(force?:boolean){if(this.visible)super.updateMatrixWorld(force);}
}
