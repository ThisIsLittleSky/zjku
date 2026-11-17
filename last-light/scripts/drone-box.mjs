import {chromium} from "@playwright/test";
const b=await chromium.launch({headless:true,executablePath:"C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe",args:["--enable-webgl","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:1200,height:800}});
p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("http://127.0.0.1:5173/?qa=1");
await p.waitForFunction(()=>document.getElementById("loading")?.classList.contains("hidden"),{timeout:150000});
await p.click("#mode-campaign");await p.click("#start");await p.waitForTimeout(400);
await p.click('[data-class="assault"]');await p.waitForTimeout(1200);
const info=await p.evaluate(()=>{
  const g=window.__game;const d=g.drones()[0];
  const obj=g.scene.children.find(o=>o.position.x===d.p[0]&&Math.abs(o.position.z-d.p[2])<.01);
  const box=new g.THREE.Box3().setFromObject(obj);
  let meshes=0;obj.traverse(o=>{if(o.isMesh)meshes++;});
  return {box:{min:box.min.toArray(),max:box.max.toArray()},meshes,scale:obj.scale.toArray(),vis:obj.visible,childVisible:obj.children.map(c=>[c.type,c.visible,c.children.length])};
});
console.log(JSON.stringify(info));
await b.close();
