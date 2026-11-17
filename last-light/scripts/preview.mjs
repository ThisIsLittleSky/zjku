import {chromium} from "@playwright/test";
const b=await chromium.launch({headless:true,executablePath:"C:/Users/SKY/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe",args:["--enable-webgl","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:1600,height:1000}});
p.on("pageerror",e=>console.log("ERR",e.message));
p.on("console",m=>{if(m.type()==="error")console.log("CON",m.text());});
await p.goto("http://127.0.0.1:5173/preview.html");
await p.waitForTimeout(4000);
for (const [k,name] of [["1","idle"],["2","walk"],["3","aim"]]) {
  await p.keyboard.press(k); await p.waitForTimeout(1400);
  await p.screenshot({path:`artifacts/actors/preview-${name}.png`});
}
await b.close();
