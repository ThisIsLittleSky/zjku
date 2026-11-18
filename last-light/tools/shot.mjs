import fs from 'node:fs';
const PORT=Number(process.env.CDP_PORT??9334);
const URL=process.argv[2]??'http://127.0.0.1:5173/?qa';
const SHOT=process.env.SHOT??'';
const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page=list.find(t=>t.type==='page');
const ws=new WebSocket(page.webSocketDebuggerUrl);
let id=0;const waiting=new Map();
const send=(method,params={},ms=180000)=>new Promise((res,rej)=>{const mid=++id;waiting.set(mid,{res,rej});ws.send(JSON.stringify({id:mid,method,params}));setTimeout(()=>{if(waiting.has(mid)){waiting.delete(mid);rej(new Error('timeout '+method));}},ms);});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){const w=waiting.get(m.id);waiting.delete(m.id);m.error?w.rej(new Error(JSON.stringify(m.error))):w.res(m.result);}};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:URL});
// 等主线程能应答
for(let i=0;i<200;i++){try{await send('Runtime.evaluate',{expression:'1'},5000);break;}catch{await new Promise(r=>setTimeout(r,1000));}}
const ev=async(expr)=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)return 'EXC '+JSON.stringify(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result?.value;};
// 点开始
for(let i=0;i<120;i++){
 const started=await ev(`(()=>{const h=document.querySelector('#hud');return h?!h.classList.contains('hidden'):false;})()`);
 if(started)break;
 await ev(`(()=>{const b=document.querySelector('#start');if(b&&!b.closest('.hidden'))b.click();return 1;})()`);
 await new Promise(r=>setTimeout(r,500));
}
console.log('HUD started');
const script=process.argv[3]??'';
if(script){
 const code=script.startsWith('@')?fs.readFileSync(script.slice(1),'utf8'):script;
 console.log(typeof code==='string'?await ev(code):'');
}
await new Promise(r=>setTimeout(r,Number(process.env.WAIT??6000)));
if(SHOT){
 const r=await send('Page.captureScreenshot',{format:'png'},120000);
 fs.writeFileSync(SHOT,Buffer.from(r.data,'base64'));
 console.log('shot saved',SHOT);
}
ws.close();
process.exit(0);
