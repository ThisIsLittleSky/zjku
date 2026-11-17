import {chromium} from "@playwright/test";
const b=await chromium.launch({headless:true,executablePath:"C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe",args:["--enable-webgl","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:900,height:600}});
await p.goto("http://127.0.0.1:5173/?qa=1");
await p.waitForFunction(()=>document.getElementById("loading")?.classList.contains("hidden"),{timeout:150000});
await p.click("#mode-explore");await p.click("#start");await p.waitForTimeout(900);
const rows=await p.evaluate(()=>window.__game.probe(168,200,-40,40));
console.log(JSON.stringify(rows.slice(0,60)));
await b.close();
