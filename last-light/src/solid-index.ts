import * as THREE from 'three';

interface Entry {
  object: THREE.Object3D;
  bounds: THREE.Box3;
  instanceWorld?: THREE.Matrix4;
  visited: number;
}

/** Broad phase for bounded scene queries. Rendering and hit classification keep the original meshes. */
export class SolidIndex {
  private cells = new Map<string, Entry[]>();
  private dynamic = new Set<THREE.Object3D>();
  private results: THREE.Object3D[] = [];
  private proxies: THREE.Mesh[] = [];
  private queryId = 0;
  private size = 16;

  addStatic(object: THREE.Object3D) {
    object.updateWorldMatrix(true, true);
    if (object instanceof THREE.InstancedMesh && !object.children.length) {
      const geometry = object.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      for (let i = 0; i < object.count; i++) {
        const world = new THREE.Matrix4();
        object.getMatrixAt(i, world);
        world.premultiply(object.matrixWorld);
        this.insert({object, instanceWorld:world, bounds:geometry.boundingBox!.clone().applyMatrix4(world), visited:0});
      }
    } else {
      this.insert({object, bounds:new THREE.Box3().setFromObject(object), visited:0});
    }
  }

  addDynamic(object:THREE.Object3D) { this.dynamic.add(object); }
  removeDynamic(object:THREE.Object3D) { this.dynamic.delete(object); }

  private insert(entry:Entry) {
    const {min,max} = entry.bounds;
    if (entry.bounds.isEmpty()) return;
    for (let x=Math.floor(min.x/this.size); x<=Math.floor(max.x/this.size); x++) {
      for (let z=Math.floor(min.z/this.size); z<=Math.floor(max.z/this.size); z++) {
        const key=x+','+z;
        let cell=this.cells.get(key);
        if (!cell) {cell=[];this.cells.set(key,cell);}
        cell.push(entry);
      }
    }
  }

  /** Immediate-use candidates for a segment including clearance offsets and ray end padding. */
  query(origin:THREE.Vector3, end:THREE.Vector3, pad:number) {
    const id=++this.queryId;
    this.results.length=0;
    let count=0;
    const x0=Math.min(origin.x,end.x)-pad, x1=Math.max(origin.x,end.x)+pad;
    const y0=Math.min(origin.y,end.y)-pad, y1=Math.max(origin.y,end.y)+pad;
    const z0=Math.min(origin.z,end.z)-pad, z1=Math.max(origin.z,end.z)+pad;
    for (let x=Math.floor(x0/this.size); x<=Math.floor(x1/this.size); x++) {
      for (let z=Math.floor(z0/this.size); z<=Math.floor(z1/this.size); z++) {
        const cell=this.cells.get(x+','+z);
        if (!cell) continue;
        for (const entry of cell) {
          if (entry.visited===id) continue;
          entry.visited=id;
          const {min,max}=entry.bounds;
          if (max.x<x0||min.x>x1||max.y<y0||min.y>y1||max.z<z0||min.z>z1) continue;
          if (entry.instanceWorld) {
            const source=entry.object as THREE.InstancedMesh;
            let proxy=this.proxies[count];
            if (!proxy) this.proxies[count]=proxy=new THREE.Mesh(source.geometry,source.material);
            count++;
            proxy.geometry=source.geometry;proxy.material=source.material;
            proxy.layers.mask=source.layers.mask;proxy.matrixWorld.copy(entry.instanceWorld);
            this.results.push(proxy);
          } else this.results.push(entry.object);
        }
      }
    }
    for (const object of this.dynamic) this.results.push(object);
    return this.results;
  }
}
