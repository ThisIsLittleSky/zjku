import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});const report={errors:[],checks:[]};page.on('pageerror',e=>report.errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&r.url().includes('/models/'))report.errors.push(`${r.status()} ${r.url()}`);});
await fs.mkdir('artifacts/realism',{recursive:true});
try{
 if(!process.env.GAME_ONLY){
 await page.goto('http://127.0.0.1:5173/preview.html');await page.waitForFunction(()=>window.__models?.rigs.length===4,null,{timeout:60000});
 const models=await page.evaluate(()=>window.__models.rigs.map(r=>{let skins=0,normals=0;r.root.traverse(o=>{if(o.isSkinnedMesh)skins++;if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.normalMap)normals++;}});return {skinned:!!r.skinned,skins,normals};}));
 assert.ok(models.every(m=>m.skinned&&m.skins>0&&m.normals>0));report.models=models;report.checks.push('PBR skinned characters loaded');
 for(const [key,name] of [['1','idle'],['2','walk'],['3','aim'],['4','reload'],['5','death']]){await page.keyboard.press(key);await page.waitForTimeout(900);await page.screenshot({path:`artifacts/realism/${name}.png`});}
 await page.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js'), {Equipment}=await import('/src/equipment.ts'), {RoomEnvironment}=await import('/node_modules/three/examples/jsm/environments/RoomEnvironment.js');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1.44,.02,20),renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(1440,1000);renderer.toneMapping=T.ACESFilmicToneMapping;
  scene.background=new T.Color('#273039');scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;scene.add(camera,new T.HemisphereLight(0xffffff,0x566676,2));
  renderer.domElement.style.cssText='position:fixed;inset:0;z-index:9999';document.body.appendChild(renderer.domElement);
  const eq=new Equipment(camera);window.__fp={scene,camera,renderer,eq,render(){renderer.render(scene,camera);}};
 });
 for(const id of ['ak','awp','deagle']){
  const result=await page.evaluate(id=>{const {eq,render}=window.__fp;eq.build(id);for(let i=0;i<120;i++)eq.update(1/60,i/60,false,false,0,false);render();return {name:eq.gun.root.name,mag:eq.gun.mag.position.toArray(),skins:eq.gun.firstPersonParts?.length};},id);
  assert.equal(result.name,`pbr-${id}`);assert.ok(result.skins>0);await page.screenshot({path:`artifacts/realism/fp-${id}.png`});
  const restored=await page.evaluate(()=>{const {eq,render}=window.__fp;for(let i=0;i<90;i++)eq.update(1/60,i/60,false,false,3-i/60,false);render();return eq.gun.mag.position.toArray();});
  await page.screenshot({path:`artifacts/realism/reload-${id}.png`});assert.notDeepEqual(restored,result.mag);
  const rest=await page.evaluate(()=>{const {eq}=window.__fp;for(let i=0;i<180;i++)eq.update(1/60,i/60,false,false,0,false);return eq.gun.mag.position.toArray();});assert.ok(rest.every((v,i)=>Math.abs(v-result.mag[i])<.001));
 }
 report.checks.push('All three imported weapons, skinned hands and magazine return');
 }
 await page.goto('http://127.0.0.1:5173/?qa=1');await page.waitForFunction(()=>window.__game,null,{timeout:120000});
 assert.deepEqual(await page.evaluate(()=>window.__game.assetStatus.failed),[]);
 await page.click('#start');await page.click('[data-class="assault"]');await page.waitForTimeout(700);
 if(await page.evaluate(()=>window.__game.state().paused))await page.click('#resume');
 await page.evaluate(()=>{window.__game.teleport(234.2,150);window.__game.look(-Math.PI/2,0);});await page.waitForTimeout(900);
 const wall=await page.evaluate(()=>window.__game.feedback());await page.screenshot({path:'artifacts/realism/wall.png'});assert.ok(wall.obstruction>.3,JSON.stringify(wall));
 await page.evaluate(()=>window.__game.fire());await page.waitForTimeout(80);const impact=await page.evaluate(()=>window.__game.feedback());assert.equal(impact.impact,'stone');
 await page.evaluate(()=>{window.__game.teleport(230,150);window.__game.look(-Math.PI/2,0);});await page.waitForTimeout(800);assert.ok((await page.evaluate(()=>window.__game.feedback())).obstruction<.05);
 report.checks.push('Wall retraction enters and recovers; stone impact is classified');
 const landing=await page.evaluate(async()=>{window.__game.teleport(22,150,4);let minimum=0;for(let i=0;i<120;i++){await new Promise(requestAnimationFrame);minimum=Math.min(minimum,window.__game.feedback().landing);}return minimum;});assert.ok(landing<-.005);report.landing=landing;report.checks.push('Actual falling transition produces landing response');
 report.surfaces={};for(const [name,x,z]of [['asphalt',50,166],['stone',22,150],['grass',0,105],['soil',161,105]]){
  await page.evaluate(([x,z])=>window.__game.teleport(x,z),[x,z]);await page.keyboard.down('KeyW');await page.waitForFunction(expected=>window.__game.feedback().surface===expected,name,{timeout:12000});await page.keyboard.up('KeyW');const f=await page.evaluate(()=>window.__game.feedback());report.surfaces[name]=f.surface;assert.equal(f.surface,name);
 }
 report.checks.push('Footstep ground queries distinguish asphalt, stone, grass and soil');
 assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}catch(e){report.failure=e.stack;console.error(e);process.exitCode=1;}finally{await fs.writeFile('artifacts/realism/report.json',JSON.stringify(report,null,2));await browser.close();}
