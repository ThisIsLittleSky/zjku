import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--enable-webgl','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
await fs.mkdir('artifacts/collection',{recursive:true});
try{
 await page.goto('http://127.0.0.1:5173/arsenal.html');
 await page.waitForFunction(()=>window.__collection?.state().ready,null,{timeout:120000});
 const models=[];
 for(const id of ['asuka','2b','furina','miku','knife','butterfly','katana','thompson','m72']){
  await page.evaluate(id=>__collection.select(id),id);await page.waitForFunction(id=>__collection.state().id===id&&__collection.state().ready,id);
  await page.waitForTimeout(300);
  const state=await page.evaluate(()=>{
   const bad=[];__collection.scene.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))bad.push(o.name);});
   const avatar=__collection.avatar();return {...__collection.state(),bad,animation:avatar?.root.userData.animation};
  });assert.deepEqual(state.bad,[]);assert.deepEqual(state.errors,[]);models.push(state);
  await page.screenshot({path:`artifacts/collection/${id}-idle.png`});
  if(state.avatar){
   await page.getByRole('button',{name:'行走',exact:true}).click();await page.waitForTimeout(400);await page.screenshot({path:`artifacts/collection/${id}-walk.png`});
   await page.getByRole('button',{name:'攻击',exact:true}).click();await page.waitForTimeout(200);await page.screenshot({path:`artifacts/collection/${id}-armed.png`});
   await page.getByRole('button',{name:'待机',exact:true}).click();await page.locator('#armed').uncheck();
  }
 }
 assert.deepEqual(errors,[]);await fs.writeFile('artifacts/collection/gallery-report.json',JSON.stringify({models,errors},null,2));console.log('Nine models loaded; matrices finite; snapshots saved.');
}finally{await browser.close();}
