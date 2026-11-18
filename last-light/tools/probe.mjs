// 临时探针：抓开局为什么没走到 #hud 可见。
const url=process.argv[2]??'http://127.0.0.1:5173/?qa';
const port=9333;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pages=list.filter(t=>t.type==='page'&&t.webSocketDebuggerUrl);
for(const extra of pages.slice(1)){try{await fetch(`http://127.0.0.1:${port}/json/close/${extra.id}`);}catch{}}
const target=pages[0];
const ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=1;const waiting=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){waiting.get(m.id)(m);waiting.delete(m.id);}};
const send=(method,params={})=>new Promise(res=>{const i=id++;waiting.set(i,res);ws.send(JSON.stringify({id:i,method,params}));});
const ev=async(expression,awaitPromise=false)=>{
 const r=await send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true});
 if(r.result?.exceptionDetails)return 'THROW: '+(r.result.exceptionDetails.exception?.description??r.result.exceptionDetails.text);
 return r.result?.result?.value;
};
await send('Runtime.enable');await send('Page.enable');
await send('Page.navigate',{url});
await sleep(4000);
console.log('pre ',await ev(`JSON.stringify({menu:!document.getElementById('menu').classList.contains('hidden'),hud:!document.getElementById('hud').classList.contains('hidden'),btn:!!document.getElementById('start')})`));
await ev(`window.__err=null;window.__err2=null;window.onerror=(m,s,l,c,e)=>{window.__err=String((e&&e.stack)||m)+' @'+s+':'+l;};window.onunhandledrejection=(e)=>{window.__err2=String((e.reason&&e.reason.stack)||e.reason);};`);
await ev(`document.getElementById('start').click()`);
for(const t of [1,2,3,5,8,13,21]){
 await sleep(t*1000);
 console.log('+'+(t)+'s',await ev(`JSON.stringify({err:window.__err,rej:window.__err2,menu:!document.getElementById('menu').classList.contains('hidden'),hud:!document.getElementById('hud').classList.contains('hidden'),mode:window.__game?.viewMode?.()?.mode??null})`));
}
ws.close();process.exit(0);
