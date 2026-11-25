import * as THREE from 'three';

export const ROCKET_RADIUS=28;
export function explosionDamage(distance:number,blocked=false,radius=ROCKET_RADIUS,peak=900){
  if(blocked||!Number.isFinite(distance)||distance<0||distance>=radius)return 0;
  return peak*Math.pow(1-distance/radius,1.2);
}
export class Rockets {
  private shots:{mesh:THREE.Mesh;velocity:THREE.Vector3;life:number}[]=[];
  private flashes:{mesh:THREE.Mesh;life:number}[]=[];
  private ray=new THREE.Raycaster();
  fired=0;exploded=0;
  private scene:THREE.Scene;
  private onExplosion:(point:THREE.Vector3)=>void;
  constructor(scene:THREE.Scene,onExplosion:(point:THREE.Vector3)=>void){this.scene=scene;this.onExplosion=onExplosion;}
  get active(){return this.shots.length;}
  fire(origin:THREE.Vector3,direction:THREE.Vector3){
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.025,.04,.30,8),new THREE.MeshStandardMaterial({color:'#bdb69b',metalness:.6,emissive:'#ff7b24',emissiveIntensity:.7}));
    mesh.position.copy(origin);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);this.scene.add(mesh);
    this.shots.push({mesh,velocity:direction.clone().multiplyScalar(48),life:3.8});this.fired++;
  }
  update(dt:number,targets:THREE.Object3D[]){
    for(let i=this.shots.length-1;i>=0;i--){
      const shot=this.shots[i];shot.life-=dt;shot.velocity.y-=2.4*dt;
      const step=shot.velocity.clone().multiplyScalar(dt);this.ray.set(shot.mesh.position,step.clone().normalize());this.ray.far=step.length();
      const hit=this.ray.intersectObjects(targets,true)[0];shot.mesh.position.copy(hit?.point??shot.mesh.position.clone().add(step));
      shot.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),shot.velocity.clone().normalize());
      if(hit||shot.mesh.position.y<.02||shot.life<=0){
        const p=shot.mesh.position.clone();p.y=Math.max(.04,p.y);this.onExplosion(p);this.exploded++;
        const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:'#ffb461',transparent:true,opacity:.8,depthWrite:false}));mesh.position.copy(p);this.scene.add(mesh);this.flashes.push({mesh,life:.65});
        shot.mesh.removeFromParent();shot.mesh.geometry.dispose();(shot.mesh.material as THREE.Material).dispose();this.shots.splice(i,1);
      }
    }
    for(let i=this.flashes.length-1;i>=0;i--){const fx=this.flashes[i];fx.life-=dt;const t=1-fx.life/.65;fx.mesh.scale.setScalar(.2+ROCKET_RADIUS*t);const material=fx.mesh.material as THREE.MeshBasicMaterial;material.opacity=(1-t)*.7;material.color.setHSL(.09,.8,.65-t*.4);if(fx.life<=0){fx.mesh.removeFromParent();fx.mesh.geometry.dispose();material.dispose();this.flashes.splice(i,1);}}
  }
  clear(){for(const item of [...this.shots,...this.flashes]){item.mesh.removeFromParent();item.mesh.geometry.dispose();(item.mesh.material as THREE.Material).dispose();}this.shots=[];this.flashes=[];}
}
