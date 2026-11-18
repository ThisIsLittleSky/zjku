// 通用探针：导航后轮询直到页面主线程可响应（headless 首次编译着色器很慢），
// 然后按顺序执行一串 QA 表达式并打印结果。
const port=process.env.CDP_PORT??9334;
const url=process.argv[2]??'http://127.0.0.1:5173/?qa';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pages=list.filter(t=>t.type==='page'&&t.webSocketDebuggerUrl);
for(const e of pages.slice(1)){try{await fetch(`http://127.0.0.1:${port}/json/close/${e.id}`);}catch{}}
const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=1;const waiting=new Map();const errors=[];
ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}
 if(m.method==='Runtime.exceptionThrown')errors.push((m.params.exceptionDetails.exception?.description??'Uncaught').split('\n')[0]);
 if(m.id&&waiting.has(m.id)){waiting.get(m.id)(m);waiting.delete(m.id);}};
const send=(method,params={},ms=Number(process.env.EVAL_TIMEOUT??90000))=>new Promise((res,rej)=>{
 const i=id++;const tm=setTimeout(()=>{waiting.delete(i);rej(new Error('timeout '+method));},ms);
 waiting.set(i,m=>{clearTimeout(tm);res(m);});ws.send(JSON.stringify({id:i,method,params}));});
const ev=async expression=>{
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(r.result?.exceptionDetails)return 'THROW '+(r.result.exceptionDetails.exception?.description??'').split('\n')[0];
 return r.result?.result?.value;
};
await send('Runtime.enable');await send('Page.enable');
await send('Page.navigate',{url});

let alive=false;
for(let i=0;i<30;i++){
 await sleep(4000);
 try{await ev(`1`);alive=true;break;}catch{}
}
console.log('ALIVE',alive);
if(!alive){console.log('页面主线程无响应');process.exit(2);}

await ev(`document.getElementById('start')?.click()`);
for(let i=0;i<40;i++){
 await sleep(2000);
 await ev(`document.getElementById('start')?.click()`);
 if(await ev(`(()=>{const h=document.getElementById('hud');return !!h&&!h.classList.contains('hidden');})()`))break;
}
await ev(`window.__game.unpause()`);
const steps=process.argv.slice(3);
const fs=await import('node:fs');
for(const raw of steps){
 const code=raw.startsWith('@')?fs.readFileSync(raw.slice(1),'utf8'):raw;
 console.log('>',raw.startsWith('@')?raw:code.slice(0,120));
 console.log(' ',await ev(code));
}
console.log('ERRORS',errors.length,errors.slice(0,4));
process.exit(0);
