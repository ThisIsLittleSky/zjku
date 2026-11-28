import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {Campus} from '../src/world.ts';

export async function buildHeadlessCampus(){
// Geometry/physics checks need no WebGL or browser. This intentionally stubs
// only texture authoring, so it does not claim to validate rendered pixels.
const gradient={addColorStop(){}};
const context={fillRect(){},strokeRect(){},clearRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},arcTo(){},ellipse(){},quadraticCurveTo(){},bezierCurveTo(){},roundRect(){},stroke(){},fill(){},save(){},restore(){},translate(){},rotate(){},scale(){},clip(){},setTransform(){},drawImage(){},fillText(){},strokeText(){},measureText:()=>({width:0}),createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,createPattern:()=>null,getImageData:()=>({data:new Uint8ClampedArray(4)}),putImageData(){}};
globalThis.document={createElement:()=>({width:256,height:256,getContext:()=>({...context})})} as unknown as Document;
THREE.TextureLoader.prototype.load=function(){return new THREE.Texture();};
await RAPIER.init();
const scene=new THREE.Scene();
const physics=new RAPIER.World({x:0,y:-20,z:0});
const campus=new Campus(scene,physics);
await campus.build();
scene.updateMatrixWorld(true);
physics.step();
 return {scene,physics,campus};
}
