// 无依赖冒烟测试：开一个 headless Chrome，用 CDP 点开战役首页，检查控制台异常与关键 DOM。
// 用法： node tools/smoke.mjs [url] [--port 9333]
const url=process.argv[2]??'http://127.0.0.1:5173/';
const portArg=process.argv.indexOf('--port');
const port=portArg>0?Number(process.argv[portArg+1]):9333;

const sleep=ms=>new Promise(r=>setTimeout(r,ms));

async function pickTarget(){
 // 复用旧 Chrome 时会有多个 page target，先全部关掉再开一个干净的
 for(let i=0;i<40;i++){
  try{
   const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
   const pages=list.filter(t=>t.type==='page'&&t.webSocketDebuggerUrl);
   if(pages.length){
    for(const page of pages.slice(1)){try{await fetch(`http://127.0.0.1:${port}/json/close/${page.id}`);}catch{}}
    return pages[0];
   }
   const created=await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
   if(created.webSocketDebuggerUrl)return created;
  }catch{}
  await sleep(250);
 }
 throw new Error('CDP 目标未就绪');
}

const target=await pickTarget();
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});

let nextId=1;
const waiting=new Map();
const errors=[];
const consoleErrors=[];
ws.onmessage=event=>{
 const msg=JSON.parse(event.data);
 if(msg.id&&waiting.has(msg.id)){waiting.get(msg.id)(msg);waiting.delete(msg.id);return;}
 if(msg.method==='Runtime.exceptionThrown'){
  const d=msg.params.exceptionDetails;
  errors.push(`${d.exception?.description??d.text??'Uncaught'} @${d.url??''}`);
 }
 if(msg.method==='Runtime.consoleAPICalled'&&msg.params.type==='error'){
  consoleErrors.push(msg.params.args.map(a=>a.value??a.description??a.type).join(' '));
 }
 if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error'){
  consoleErrors.push(msg.params.entry.text);
 }
};
const send=(method,params={})=>new Promise(res=>{
 const id=nextId++;
 waiting.set(id,res);
 ws.send(JSON.stringify({id,method,params}));
});

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Page.navigate',{url});
await sleep(5000);

const evaluate=async(expression,awaitPromise=false)=>{
 const res=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true});
 if(res.result?.exceptionDetails)errors.push(res.result.exceptionDetails.text);
 return res.result?.result?.value;
};

const boot=await evaluate(`JSON.stringify({
 hasGame: typeof window.__game!=='undefined',
 menu: !document.getElementById('menu').classList.contains('hidden'),
 name: !!document.getElementById('player-name'),
 slots: document.querySelectorAll('#slot-bar .slot').length,
 dialogue: !!document.getElementById('dialogue'),
 canvas: !!document.querySelector('canvas')
})`);

// 开局要等模型与音频初始化完成（start() 在 ready 之前会静默返回），所以反复点直到 HUD 出现
let hudReady=false;
for(let i=0;i<40;i++){
 await evaluate(`document.getElementById('start')?.click()`);
 await sleep(1500);
 hudReady=await evaluate(`!document.getElementById('hud').classList.contains('hidden')`);
 if(hudReady)break;
}
console.log('HUD-READY',hudReady);

const running=await evaluate(`JSON.stringify((()=>{
 const g=window.__game;
 const q=(id)=>{const el=document.getElementById(id);return el?el.textContent.trim():null;};
 return {
  hasGame:!!g,
  mode:g?.viewMode?.()?.mode??null,
  hudVisible:!document.getElementById('hud').classList.contains('hidden'),
  quest:q('quest-title'),
  questText:q('quest-text'),
  chapter:q('quest-count'),
  slots:document.querySelectorAll('#slot-bar .slot').length,
  drones:g?.drones?.().length??null,
  weapon:q('weapon-label'),
  alive:(g?.drones?.()??[]).filter(d=>d.alive&&d.vis).length
 };
})())`);

console.log('BOOT   ',boot);
console.log('RUNNING',running);

const info=await evaluate(`JSON.stringify(window.__game?.campaignInfo?.()??null)`);
console.log('CAMPAIGN',info);
await evaluate(`window.__game?.campaignTo?.(1)`);
await sleep(2500);
const chapter2=await evaluate(`JSON.stringify({info:window.__game?.campaignInfo?.()??null,alive:(window.__game?.drones?.()??[]).filter(d=>d.alive&&d.vis).length,quest:document.getElementById('quest-title')?.textContent})`);
console.log('CH.2   ',chapter2);
if(errors.length){console.log('EXCEPTIONS');for(const e of errors.slice(0,12))console.log('  -',e);}
if(consoleErrors.length){console.log('CONSOLE-ERRORS');for(const e of consoleErrors.slice(0,12))console.log('  -',e);}
ws.close();
process.exit(errors.length?1:0);
