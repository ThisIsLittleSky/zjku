import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export const SKATE_FLOOR=-.905;
export const SKATE_START={x:-99,y:SKATE_FLOOR+.98,z:-140};
export const SKATE_GATES=[-95,-91,-87];
/** Ordered, airborne crossings followed by a landing. Walking around never counts. */
export class SkateProgress {
 index=0;crossed=false;
 reset(){this.index=0;this.crossed=false;}
 sample(before:number,after:number,z:number,feet:number,grounded:boolean){
  const gate=SKATE_GATES[this.index];
  if(gate===undefined)return this.index;
  if(before<gate&&after>=gate&&Math.abs(z+140)<2.25&&feet>SKATE_FLOOR+.5&&!grounded)this.crossed=true;
  if(this.crossed&&grounded&&after>gate+.65){this.index++;this.crossed=false;}
  return this.index;
 }
}
export class SkateCourse {
 root=new THREE.Group();board=new THREE.Group();progress=new SkateProgress();
 active=false;speed=0;private wheels:THREE.Mesh[]=[];private colliders:RAPIER.Collider[]=[];
 constructor(scene:THREE.Scene,physics:RAPIER.World){
  this.root.name='world-skate-course';scene.add(this.root);this.root.add(this.board);
  const wood=new THREE.MeshStandardMaterial({color:'#be843d',roughness:.7});
  const grip=new THREE.MeshStandardMaterial({color:'#252b2b',roughness:1});
  const steel=new THREE.MeshStandardMaterial({color:'#aab4bc',metalness:.8,roughness:.3});
  const deck=new THREE.Mesh(new THREE.CapsuleGeometry(.15,.65,4,12),wood);deck.geometry.rotateZ(Math.PI/2);deck.geometry.scale(1,.12,1);this.board.add(deck);
  const top=new THREE.Mesh(new THREE.BoxGeometry(.85,.025,.29),grip);top.position.y=.04;this.board.add(top);
  for(const x of [-.28,.28]){
   const axle=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.42,8),steel);axle.rotation.x=Math.PI/2;axle.position.set(x,-.045,0);this.board.add(axle);
   for(const z of [-.19,.19]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.065,12),wood);wheel.rotation.x=Math.PI/2;wheel.position.set(x,-.06,z);this.board.add(wheel);this.wheels.push(wheel);}
  }
  this.board.position.set(SKATE_START.x,SKATE_FLOOR+.14,SKATE_START.z);
  const obstacle=new THREE.MeshStandardMaterial({color:'#e5a244',roughness:.65});
  for(const [i,x] of SKATE_GATES.entries()){
   const h=.26+i*.06;
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(.22,h,4.8),obstacle);mesh.position.set(x,SKATE_FLOOR+h/2,-140);mesh.castShadow=true;this.root.add(mesh);
   this.colliders.push(physics.createCollider(RAPIER.ColliderDesc.cuboid(.11,h/2,2.4).setTranslation(x,SKATE_FLOOR+h/2,-140)));
  }
  for(const z of [-142.5,-137.5]){const line=new THREE.Mesh(new THREE.BoxGeometry(17,.012,.06),wood);line.position.set(-91,SKATE_FLOOR+.02,z);this.root.add(line);}
 }
 hitObstacle(controller:RAPIER.KinematicCharacterController){
  for(let i=0;i<controller.numComputedCollisions();i++){
   const hit=controller.computedCollision(i)?.collider;
   if(hit&&this.colliders.some(c=>c.handle===hit.handle))return true;
  }
  return false;
 }
 setVisible(on:boolean){this.root.visible=on;for(const c of this.colliders)c.setEnabled(on);}
 start(){this.active=true;this.speed=0;this.progress.reset();}
 stop(){this.active=false;this.speed=0;this.board.position.set(SKATE_START.x,SKATE_FLOOR+.14,SKATE_START.z);this.board.rotation.set(0,0,0);}
 updateBoard(p:{x:number;y:number;z:number},vy:number,dt:number){
  this.board.position.set(p.x,p.y-.71,p.z);this.board.rotation.z=THREE.MathUtils.damp(this.board.rotation.z,THREE.MathUtils.clamp(vy*.035,-.2,.2),14,dt);
  for(const wheel of this.wheels)wheel.rotateY(this.speed*dt/.065);
 }
}
