import * as THREE from 'three';
const ray=new THREE.Raycaster();
/** Sweep a small camera/weapon volume with a center ray and a ring of rays. */
export function clearance(origin:THREE.Vector3,direction:THREE.Vector3,distance:number,solids:THREE.Object3D[],radius=.09){
  const axis=direction.clone().normalize(),up=Math.abs(axis.y)>.9?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0);
  const right=new THREE.Vector3().crossVectors(axis,up).normalize();up.crossVectors(right,axis).normalize();
  let allowed=distance;ray.far=distance+radius;ray.near=0;
  for(const [x,y] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
    ray.set(origin.clone().addScaledVector(right,x*radius).addScaledVector(up,y*radius),axis);
    const hit=ray.intersectObjects(solids,true)[0];if(hit)allowed=Math.min(allowed,Math.max(0,hit.distance-radius));
  }
  return allowed;
}
