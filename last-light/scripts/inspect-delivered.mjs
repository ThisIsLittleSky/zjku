import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1500,height:1200}});
await fs.mkdir('artifacts/collection',{recursive:true});
try {
 await page.goto('http://127.0.0.1:5173/preview.html?procedural');
 await page.waitForFunction(()=>window.__models?.rigs.length===4);
 const info=await page.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js');
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  const {RoomEnvironment}=await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');
  document.body.innerHTML='';document.body.style.cssText='margin:0;background:#20292d;display:grid;grid-template-columns:repeat(3,1fr);';
  const renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(500,360);renderer.toneMapping=T.ACESFilmicToneMapping;
  const env=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;const out=[];
  for(const id of ['asuka','2b','furina','miku','knife','butterfly','katana','thompson','m72']){
   const gltf=await new GLTFLoader().loadAsync('/models/selected/'+id+'.glb');
   gltf.scene.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.pose();});gltf.scene.updateMatrixWorld(true);
   const box=new T.Box3().setFromObject(gltf.scene),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
   const parts=[];gltf.scene.traverse(o=>{if(o.isMesh){const b=new T.Box3().setFromObject(o);parts.push({name:o.name,material:Array.isArray(o.material)?o.material.map(m=>m.name):o.material.name,min:b.min.toArray(),max:b.max.toArray()});}});
   const bones=[];gltf.scene.traverse(o=>{if(o.isBone&&/Hips|Pelvis|Spine|Head|Neck|UpperArm|Arm_|arm_|Fore|elbow|wrist|Hand_|leg_|knee|ankle|Thigh|Calf|Foot/.test(o.name))bones.push({name:o.name,pos:o.getWorldPosition(new T.Vector3()).toArray()});});
   out.push({id,min:box.min.toArray(),max:box.max.toArray(),size:size.toArray(),parts,bones});
   const scale=2/Math.max(...size.toArray());const wrap=new T.Group();wrap.add(gltf.scene);gltf.scene.position.sub(center);wrap.scale.setScalar(scale);
   const scene=new T.Scene();scene.background=new T.Color('#293337');scene.environment=env;scene.add(wrap,new T.HemisphereLight(0xffffff,0x777777,2));
   const camera=new T.PerspectiveCamera(38,500/360,.01,100);camera.position.set(.35,.2,3.8);camera.lookAt(0,0,0);renderer.render(scene,camera);
   const div=document.createElement('div');const img=new Image();img.src=renderer.domElement.toDataURL();img.style.width='100%';div.append(img,document.createTextNode(id));document.body.append(div);
  }return out;
 });
 await fs.writeFile('artifacts/collection/source-inspection.json',JSON.stringify(info,null,2));
 await page.screenshot({path:'artifacts/collection/source-models.png',fullPage:true});
 console.log(info.map(m=>({id:m.id,size:m.size,parts:m.parts.length,bones:m.bones.length})));
} finally {await browser.close();}
