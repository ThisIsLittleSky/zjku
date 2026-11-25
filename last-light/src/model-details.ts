import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus} from './world.ts';

export function beam(c:Campus,a:THREE.Vector3,b:THREE.Vector3,thickness:number,material:THREE.Material){
 const mid=a.clone().add(b).multiplyScalar(.5),delta=b.clone().sub(a);
 const mesh=c.box(mid.x,mid.y,mid.z,thickness,delta.length(),thickness,material);
 mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return mesh;
}

/** A continuous deck with the same triangle surface for rendering and physics. */
export function rampDeck(c:Campus,name:string,path:THREE.Vector3[],width:number,material:THREE.Material){
 const vertices:number[]=[],indices:number[]=[];
 path.forEach((p,i)=>{
  const tangent=path[Math.min(path.length-1,i+1)].clone().sub(path[Math.max(0,i-1)]).setY(0).normalize();
  const side=new THREE.Vector3(-tangent.z,0,tangent.x).multiplyScalar(width/2);
  for(const y of [0,-.18])for(const sign of [-1,1])vertices.push(p.x+side.x*sign,p.y+y,p.z+side.z*sign);
  if(i<path.length-1){const v=i*4,n=v+4;indices.push(v,v+1,n,v+1,n+1,n,v+2,n+2,v+3,v+3,n+2,n+3,v,n,v+2,v+2,n,n+2,v+1,v+3,n+1,v+3,n+3,n+1);}
 });
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
 const mesh=new THREE.Mesh(geo,material);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;c.scene.add(mesh);c.solids.push(mesh);
 c.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(vertices),new Uint32Array(indices)));
 return mesh;
}

export function railAlong(c:Campus,path:THREE.Vector3[],width:number){
 const metal=c.mat('#b1bbb5',.24);
 for(const sign of [-1,1]){
  const rail=path.map((p,i)=>{
   const dir=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).setY(0).normalize();
   return p.clone().add(new THREE.Vector3(-dir.z,0,dir.x).multiplyScalar(sign*width/2));
  });
  rail.forEach((p,i)=>{
   beam(c,p,p.clone().add(new THREE.Vector3(0,1.03,0)),.045,metal);
   if(i){
    const a=rail[i-1],b=p;
    const lowA=a.clone(),lowB=b.clone(),highA=a.clone(),highB=b.clone();highA.y+=1.03;highB.y+=1.03;
    const vertices=new Float32Array([...lowA.toArray(),...lowB.toArray(),...highA.toArray(),...highB.toArray()]);
    c.physics.createCollider(RAPIER.ColliderDesc.trimesh(vertices,new Uint32Array([0,1,2,1,3,2])));
   }
   if(i)for(const height of [.22,.46,.72,1.03])beam(c,rail[i-1].clone().add(new THREE.Vector3(0,height,0)),p.clone().add(new THREE.Vector3(0,height,0)),height===1.03?.047:.028,metal);
  });
 }
}

export function speckledStone(color:THREE.ColorRepresentation,repeatX:number,repeatY:number){
 const size=128,data=new Uint8Array(size*size*4);let seed=991;
 for(let i=0;i<size*size;i++){
  seed=seed*16807%2147483647;const value=190+Math.floor(seed/2147483647*63);
  data[i*4]=data[i*4+1]=data[i*4+2]=value;data[i*4+3]=255;
 }
 const map=new THREE.DataTexture(data,size,size);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(repeatX,repeatY);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=8;map.needsUpdate=true;
 return new THREE.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:.012,roughness:.88});
}

export function metalLettering(c:Campus,text:string,x:number,y:number,z:number,w:number,h:number,name:string){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${text.length>10?108:190}px "Microsoft YaHei",sans-serif`;ctx.fillText(text,512,128);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 // Brass letters stay readable under the canopy: a little self-lift instead of pure metal.
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map,color:'#e8cb84',metalness:.4,roughness:.38,emissive:'#422f0d',emissiveIntensity:.85,envMapIntensity:1.3,alphaTest:.5}));
 mesh.position.set(x,y,z);mesh.name=name;mesh.castShadow=true;mesh.customDepthMaterial=new THREE.MeshDepthMaterial({map,alphaTest:.5,depthPacking:THREE.RGBADepthPacking});c.scene.add(mesh);
 return mesh;
}
