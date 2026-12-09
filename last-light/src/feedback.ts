import * as THREE from 'three';
export type SurfaceKind = 'stone'|'asphalt'|'grass'|'soil'|'wood'|'metal'|'glass'|'snow'|'fabric';
export function surfaceOf(object:THREE.Object3D,materialIndex=0):SurfaceKind {
  if(object.userData.drone!==undefined)return 'fabric';
  const mesh=object as THREE.Mesh;const m=(Array.isArray(mesh.material)?mesh.material[materialIndex]:mesh.material) as THREE.MeshStandardMaterial|undefined;
  const tag=object.userData.surface??m?.userData.surface??m?.map?.userData.surface;
  if(tag)return tag;
  const name=(object.name+' '+(m?.name??'')).toLowerCase();
  if(/grass|lawn|ground/.test(name))return 'grass';
  if(/wood|crate/.test(name)||object.userData.body)return 'wood';
  if((m?.metalness??0)>.35||/metal|steel|iron/.test(name))return 'metal';
  if(m?.transparent||(m?.roughness??1)<.3)return 'glass';
  return 'stone';
}
/** Exact critically damped landing response, independent of render framerate. */
export class LandingSpring {
  offset=0;velocity=0;
  kick(speed:number){this.velocity-=Math.min(2.4,Math.max(0,speed-2)*.19);}
  update(dt:number){const w=16,a=this.velocity+w*this.offset,e=Math.exp(-w*dt);this.offset=(this.offset+a*dt)*e;this.velocity=(this.velocity-w*a*dt)*e;return this.offset;}
  reset(){this.offset=this.velocity=0;}
}
interface Particle {p:THREE.Vector3;v:THREE.Vector3;life:number;total:number;size:number;color:THREE.Color;}
export class ImpactFeedback {
  private particles:Particle[]=[];
  private mesh:THREE.InstancedMesh;
  private marks:{mesh:THREE.Mesh;life:number}[]=[];
  private dummy=new THREE.Object3D();
  private markGeometry=new THREE.CircleGeometry(.022,12);
  private markMaterial=new THREE.MeshBasicMaterial({color:'#24211d',transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  lastSurface:SurfaceKind='stone';
  private scene:THREE.Scene;
  constructor(scene:THREE.Scene){this.scene=scene;this.mesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial(),96);this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.frustumCulled=false;this.mesh.count=0;scene.add(this.mesh);}
  emit(hit:THREE.Intersection){
    const kind=surfaceOf(hit.object,hit.face?.materialIndex);
    const transform=hit.object.matrixWorld.clone();
    if(hit.object instanceof THREE.InstancedMesh&&hit.instanceId!==undefined){const instance=new THREE.Matrix4();hit.object.getMatrixAt(hit.instanceId,instance);transform.multiply(instance);}
    const normal=(hit.face?.normal.clone()??new THREE.Vector3(0,1,0)).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(transform));
    this.emitAt(hit.point,normal,kind,!hit.object.userData.body);
  }
  emitAt(point:THREE.Vector3,normal:THREE.Vector3,kind:SurfaceKind,leaveMark=true){
    this.lastSurface=kind;
    const color=new THREE.Color(kind==='metal'?'#ffd285':kind==='glass'?'#cce5e8':kind==='wood'?'#9a744b':kind==='grass'||kind==='soil'?'#756a48':kind==='fabric'?'#77796b':'#b5afa2');
    for(let i=0;i<8;i++){
      if(this.particles.length>=96)this.particles.shift();
      const velocity=normal.clone().multiplyScalar(.5+Math.random()*1.6).add(new THREE.Vector3(Math.random()-.5,Math.random()*.8,Math.random()-.5));
      const life=kind==='metal'?.18+Math.random()*.2:.35+Math.random()*.35;
      this.particles.push({p:point.clone().addScaledVector(normal,.015),v:velocity,life,total:life,size:kind==='metal'?.012:.018+Math.random()*.016,color});
    }
    if(kind!=='fabric'&&leaveMark){
      if(this.marks.length>=48)this.scene.remove(this.marks.shift()!.mesh);
      const mark=new THREE.Mesh(this.markGeometry,this.markMaterial);mark.position.copy(point).addScaledVector(normal,.008);mark.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);this.scene.add(mark);this.marks.push({mesh:mark,life:14});
    }
  }
  update(dt:number){
    for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life-=dt;if(p.life<=0){this.particles.splice(i,1);continue;}p.v.y-=4*dt;p.p.addScaledVector(p.v,dt);}
    this.particles.forEach((p,i)=>{this.dummy.position.copy(p.p);this.dummy.scale.setScalar(p.size*(p.life/p.total));this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);this.mesh.setColorAt(i,p.color);});
    this.mesh.count=this.particles.length;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
    for(let i=this.marks.length-1;i>=0;i--){this.marks[i].life-=dt;if(this.marks[i].life<=0){this.scene.remove(this.marks[i].mesh);this.marks.splice(i,1);}}
  }
}
