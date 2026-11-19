import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Sky} from 'three/addons/objects/Sky.js';
import type {Weather} from './state';
function clouds(sky:Sky){
 if(sky.material.uniforms.cloudWarmth)return;
 sky.material.uniforms.cloudWarmth={value:0};sky.material.uniforms.cloudCover={value:.6};
 sky.material.fragmentShader=`uniform float cloudWarmth;uniform float cloudCover;
 float chash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float cnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(chash(i),chash(i+vec2(1,0)),f.x),mix(chash(i+vec2(0,1)),chash(i+vec2(1,1)),f.x),f.y);}
 float cfbm(vec2 p){float n=0.,a=.5;for(int i=0;i<5;i++){n+=cnoise(p)*a;p=p*2.03+vec2(3.2,7.1);a*=.5;}return n;}
 `+sky.material.fragmentShader;
 sky.material.fragmentShader=sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );',`
 vec2 cp=direction.xz/max(.12,direction.y+.1)*vec2(1.1,2.5);
 float field=cfbm(cp+vec2(12.2,4.));float mask=smoothstep(.49,.72,field)*smoothstep(.015,.14,direction.y)*cloudCover;mask=clamp(mask,0.,1.);
 vec3 cloudColor=mix(vec3(.8,.88,.98),mix(vec3(.38,.32,.36),vec3(1.5,.78,.35),smoothstep(.5,.72,field)),cloudWarmth);
 vec3 dusk=mix(vec3(1.05,.51,.24),vec3(.17,.31,.54),smoothstep(0.,.62,direction.y));
 retColor=mix(retColor,dusk,cloudWarmth*.37*(1.-sundisk));retColor=mix(retColor,cloudColor,mask);
 gl_FragColor=vec4(retColor,1.);`);sky.material.needsUpdate=true;
}
export class Cinematic {
 viewCamera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.015,8);
 private viewPass:RenderPass;
 private renderer:THREE.WebGLRenderer;
 private scene:THREE.Scene;
 // The main pass updates these authoritative objects and their world transforms.
 // The equipment pass only needs the camera attachment tree and its two lights.
 private equipmentScene=new THREE.Scene();
 private sky?:Sky;
 private direct=false;
 private mainCamera:THREE.PerspectiveCamera;
 composer:EffectComposer;bloom:UnrealBloomPass;grade:ShaderPass;pmrem:THREE.PMREMGenerator;environment?:THREE.WebGLRenderTarget;envScene=new THREE.Scene();envSky=new Sky();
 constructor(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.PerspectiveCamera,equipmentLights:THREE.Light[]){
  this.renderer=renderer;this.scene=scene;
  this.mainCamera=camera;this.viewCamera.layers.set(1);
  this.equipmentScene.matrixWorldAutoUpdate=false;
  this.equipmentScene.children.push(camera,...equipmentLights);
  this.composer=new EffectComposer(renderer);this.composer.addPass(new RenderPass(scene,camera));
  this.viewPass=new RenderPass(this.equipmentScene,this.viewCamera);this.viewPass.clear=false;this.viewPass.clearDepth=true;this.composer.addPass(this.viewPass);
  this.bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth/2,innerHeight/2),.22,.65,1.25);this.composer.addPass(this.bloom);
  this.grade=new ShaderPass({uniforms:{tDiffuse:{value:null},warmth:{value:0},strength:{value:.12}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`uniform sampler2D tDiffuse;uniform float warmth;uniform float strength;varying vec2 vUv;
   void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float lum=dot(c,vec3(.2126,.7152,.0722));c*=mix(vec3(.94,.985,1.045),vec3(1.04,1.,.965),smoothstep(.15,1.5,lum)*warmth);float v=1.-strength*pow(length((vUv-.5)*vec2(1.2,1.)),1.6);gl_FragColor=vec4(c*v,1.);}`});
  this.composer.addPass(this.grade);this.composer.addPass(new OutputPass());this.pmrem=new THREE.PMREMGenerator(renderer);this.envSky.scale.setScalar(1000);this.envScene.add(this.envSky);
 }
 weather(type:Weather,sky:Sky,scene:THREE.Scene){clouds(sky);clouds(this.envSky);sky.material.uniforms.cloudWarmth.value=type==='sunset'?1:0;sky.material.uniforms.cloudCover.value=type==='overcast'?1.4:type==='rain'?1.8:type==='sun'?.8:type==='night'?.7:1.1;this.grade.uniforms.warmth.value=type==='sunset'?1:type==='night'?.04:type==='rain'?.08:.25;this.bloom.strength=type==='sunset'?.27:type==='night'?.5:type==='rain'?.1:.12;for(const key of Object.keys(sky.material.uniforms)){const value=sky.material.uniforms[key].value;this.envSky.material.uniforms[key].value=value?.clone?value.clone():value;}const next=this.pmrem.fromScene(this.envScene,.03,.1,2000);scene.environment=next.texture;scene.environmentIntensity=type==='sunset'?.4:type==='night'?.12:type==='rain'?.34:.45;this.environment?.dispose();this.environment=next;this.sky=sky;this.updateSky();}
 quality(q:string){
  this.direct=q!=='high';
  this.updateSky();
 }
 private updateSky(){
  if(!this.sky||!this.environment)return;
  // The sky is static between weather changes. Reuse its HDR environment on lower tiers.
  this.sky.visible=!this.direct;
  this.scene.background=this.direct?this.environment.texture:null;
 }
 resize(w:number,h:number,pixelRatio:number){this.composer.setPixelRatio(pixelRatio);this.composer.setSize(w,h);this.viewCamera.aspect=w/h;this.viewCamera.updateProjectionMatrix();}
 render(showEquipment:boolean){
  this.viewPass.enabled=showEquipment;
  if(showEquipment){
   this.equipmentScene.environment=this.scene.environment;
   this.equipmentScene.environmentIntensity=this.scene.environmentIntensity;
   this.equipmentScene.fog=this.scene.fog;
   this.mainCamera.getWorldPosition(this.viewCamera.position);
   this.mainCamera.getWorldQuaternion(this.viewCamera.quaternion);
  }
  if(!this.direct){
   this.composer.render();
   return;
  }
  this.renderer.render(this.scene,this.mainCamera);
  if(showEquipment){
   const autoClear=this.renderer.autoClear;
   this.renderer.autoClear=false;
   try{
    this.renderer.clearDepth();
    this.renderer.render(this.equipmentScene,this.viewCamera);
   }finally{
    this.renderer.autoClear=autoClear;
   }
  }
 }
}
