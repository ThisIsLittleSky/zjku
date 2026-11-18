import {chromium} from '@playwright/test';import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await fs.mkdir('artifacts/handling',{recursive:true});
try{
await page.goto('http://127.0.0.1:5173/preview.html');await page.waitForFunction(()=>window.__models?.rigs.length===4,null,{timeout:60000});
const states={};for(const [key,name]of [['1','idle'],['2','walk'],['3','aim'],['4','reload'],['6','quiet'],['7','sprint'],['8','jump'],['9','crouch']]){await page.keyboard.press(key);await page.waitForTimeout(key==='8'?300:750);states[name]=await page.evaluate(()=>__models.rigs.map(r=>({clip:r.root.userData.animation,y:r.root.position.y})));await page.screenshot({path:`artifacts/handling/actors-${name}.png`});}
assert.ok(states.sprint.every(s=>s.clip.includes('sprint')));assert.ok(states.quiet.every(s=>s.clip.includes('walk')));assert.ok(states.jump.every(s=>s.clip.startsWith('jump')));
await page.evaluate(async()=>{const T=await import('/node_modules/three/build/three.module.js'),{Equipment}=await import('/src/equipment.ts'),{RoomEnvironment}=await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1.44,.015,20),renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(1440,1000);renderer.toneMapping=T.ACESFilmicToneMapping;scene.background=new T.Color('#273039');scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;scene.add(camera,new T.HemisphereLight(0xffffff,0x566676,2));renderer.domElement.style.cssText='position:fixed;inset:0;z-index:9999';document.body.appendChild(renderer.domElement);window.__fp={T,scene,camera,renderer,eq:new Equipment(camera),render(){renderer.render(scene,camera);}};});
const weapons={};for(const id of ['ak','awp','deagle']){
 weapons[id]={};for(const ads of [false,true]){
 const info=await page.evaluate(({id,ads})=>{const {T,eq,camera,render}=__fp;eq.build(id);for(let i=0;i<240;i++)eq.update(1/60,0,false,ads,0,false);eq.model.visible=true;render();const gun=eq.gun,points={};for(const [key,p]of Object.entries(gun.sights)){points[key]=gun.root.localToWorld(p.clone()).project(camera).toArray();}
 const parts=[];gun.root.traverse(o=>{if(o.isMesh&&/sight|sights|slide|barrel|upper|frame/i.test(o.name)){const b=new T.Box3().setFromObject(o);parts.push({name:o.name,box:[b.min.toArray(),b.max.toArray()]});}});
 return {points,grips:gun.root.userData.grips,parts};},{id,ads});weapons[id][ads?'ads':'hip']=info;
 await page.screenshot({path:`artifacts/handling/${id}-${ads?'ads':'hip'}.png`});if(ads){for(const p of Object.values(info.points)){assert.ok(Math.abs(p[0])<.002&&Math.abs(p[1])<.002,`${id} sight not centered ${p}`);}}
 }
}
assert.deepEqual(errors,[]);await fs.writeFile('artifacts/handling/models.json',JSON.stringify({states,weapons,errors},null,2));console.log('Motion states and sight alignment passed; snapshots written.');
}finally{await browser.close();}
