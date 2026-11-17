import {chromium} from "@playwright/test";
const b=await chromium.launch({headless:true,executablePath:"C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe",args:["--enable-webgl","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:900,height:600}});
await p.goto("http://127.0.0.1:5173/?qa=1");
await p.waitForFunction(()=>document.getElementById("loading")?.classList.contains("hidden"),{timeout:150000});
await p.click("#mode-explore");await p.click("#start");await p.waitForTimeout(900);
const rows=await p.evaluate(()=>{
  const g=window.__game,T=g.THREE,out=[];
  g.scene.traverse(o=>{
    if(!o.isMesh||!o.geometry)return;
    const box=new T.Box3().setFromObject(o);
    if(box.max.z<168||box.min.z>205||box.max.x<-42||box.min.x>42)return;
    const h=box.max.y;
    if(h>.10&&h<.34&&(box.max.x-box.min.x)>1.2&&(box.max.z-box.min.z)>1.2)
      out.push({n:o.name||o.type,y:+h.toFixed(3),x:[+box.min.x.toFixed(1),+box.max.x.toFixed(1)],z:[+box.min.z.toFixed(1),+box.max.z.toFixed(1)]});
  });
  return out.sort((a,b)=>a.y-b.y);
});
for(const r of rows)console.log(JSON.stringify(r));
await b.close();
