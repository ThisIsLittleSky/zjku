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
    const box=new T.Box3().setFromObject(o);const h=box.max.y;
    if(h<.14||h>.26)return;
    if(box.max.z<168||box.min.z>205||box.max.x<-42||box.min.x>42)return;
    out.push({id:o.id,parent:o.parent?.type,n:o.name||o.type,
      col:o.material?.color?.getHexString?.(),map:!!o.material?.map,
      y:+h.toFixed(3),x:[+box.min.x.toFixed(1),+box.max.x.toFixed(1)],z:[+box.min.z.toFixed(1),+box.max.z.toFixed(1)],
      verts:o.geometry.attributes.position?.count});
  });
  return out;
});
for(const r of rows)console.log(JSON.stringify(r));
await b.close();
