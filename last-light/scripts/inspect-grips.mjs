import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
const page=await browser.newPage({viewport:{width:1200,height:850}});
await page.goto('http://127.0.0.1:5173/preview.html');await page.waitForFunction(()=>window.__models?.rigs.length===4,null,{timeout:60000});
await fs.mkdir('artifacts/handling',{recursive:true});
const data=await page.evaluate(async()=>{
 const T=await import('/node_modules/three/build/three.module.js'),{copyAsset}=await import('/src/asset-library.ts'),{RoomEnvironment}=await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(65,1200/850,.01,20),renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(1200,850);renderer.toneMapping=T.ACESFilmicToneMapping;scene.background=new T.Color('#273039');scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;scene.add(new T.HemisphereLight(0xffffff,0x566676,2));renderer.domElement.style.cssText='position:fixed;inset:0;z-index:9999';document.body.appendChild(renderer.domElement);
 const results={};for(const id of ['ak','awp']){const a=copyAsset(id);if(a.clips.length){const mix=new T.AnimationMixer(a.root);mix.clipAction(a.clips[0]).play();mix.update(0);}a.root.updateMatrixWorld(true);const grip=a.root.getObjectByName('GripR').getWorldPosition(new T.Vector3());const v=new T.Group();v.add(a.root);v.scale.setScalar(id==='ak'?.6:.5);v.position.copy(new T.Vector3(.24,-.36,-.8).addScaledVector(grip,-v.scale.x));scene.add(v);scene.updateMatrixWorld(true);results[id]={nodes:[],clips:a.clips.map(c=>c.name)};a.root.traverse(o=>{if(/Grip|Sight|Scope|Hand|Arm|IK_|Muzzle|Gun_|Magazine|Stock/i.test(o.name))results[id].nodes.push({name:o.name,type:o.type,p:v.worldToLocal(o.getWorldPosition(new T.Vector3())).toArray(),q:o.getWorldQuaternion(new T.Quaternion()).toArray()});});results[id].box=new T.Box3().setFromObject(a.root).getSize(new T.Vector3()).toArray();v.visible=false;window['raw_'+id]=v;}
 window.raw_ak.visible=true;window.rawRender=()=>renderer.render(scene,cam);window.rawRender();results.clips=copyAsset('soldier').clips.map(c=>c.name);return results;
});
await fs.writeFile('artifacts/handling/grips.json',JSON.stringify(data,null,2));await page.screenshot({path:'artifacts/handling/raw-ak.png'});
await page.evaluate(()=>{raw_ak.visible=false;raw_awp.visible=true;rawRender();});await page.screenshot({path:'artifacts/handling/raw-awp.png'});await browser.close();console.log('Wrote raw pose captures and grip transforms');
