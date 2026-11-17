import {chromium} from "@playwright/test";
const b=await chromium.launch({headless:true,executablePath:"C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe",args:["--enable-webgl","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:1200,height:800}});
p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("http://127.0.0.1:5173/?qa=1");
await p.waitForFunction(()=>document.getElementById("loading")?.classList.contains("hidden"),{timeout:150000});
await p.click("#mode-campaign");await p.click("#start");await p.waitForTimeout(400);
await p.click('[data-class="assault"]');await p.waitForTimeout(1200);
const out=await p.evaluate(()=>{
  const g=window.__game, T=g.THREE; const d=g.drones()[0];
  const obj=g.scene.children.find(o=>Math.abs(o.position.x-d.p[0])<1e-6&&Math.abs(o.position.z-d.p[2])<1e-6);
  const rows=[]; obj.traverse(o=>{ if(o.isMesh){ o.geometry.computeBoundingSphere();
    rows.push({t:o.type,vis:o.visible,op:o.material.opacity,tr:o.material.transparent,lay:o.layers.mask,bs:o.geometry.boundingSphere?.radius,ws:o.getWorldScale(new T.Vector3()).toArray().map(v=>+v.toFixed(3))});
  }});
  return {n:rows.length, sample: rows.slice(0,4), mats:[...new Set(rows.map(r=>r.op))]};
});
console.log(JSON.stringify(out).slice(0,900));
await b.close();
