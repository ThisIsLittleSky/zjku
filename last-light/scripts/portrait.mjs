import {chromium} from "@playwright/test";
const b=await chromium.launch({headless:true,executablePath:"C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe",args:["--enable-webgl","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:1600,height:1000}});
p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("http://127.0.0.1:5173/?qa=1");
await p.waitForFunction(()=>document.getElementById("loading")?.classList.contains("hidden"),{timeout:150000});
await p.click("#mode-campaign");await p.click("#start");await p.waitForTimeout(400);
await p.click('[data-class="assault"]');await p.waitForTimeout(1200);
await p.evaluate(()=>{window.__game.freeze(true);window.__game.jump(1);});
await p.waitForTimeout(1600);
await p.keyboard.down("KeyP");await p.keyboard.up("KeyP");
for (const [i,name] of [[4,"foe-front"],[5,"foe-side"],[0,"ally-front"]]) {
  await p.evaluate(([idx])=>window.__game.portrait(idx,2.9),[i]);
  await p.waitForTimeout(1100);
  await p.screenshot({path:`artifacts/actors/${name}.png`});
}
await b.close();
