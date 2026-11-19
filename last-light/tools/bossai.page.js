(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 g.campaignTo(5);g.campaignStep(1);
 g.teleport(193,52,1.2);
 g.look(0,-0.02);
 const out={seen:new Set(),samples:[]};
 // 站桩 9 秒，每隔 0.25 秒记一次 Boss 状态，看招式是否真的轮转
 for(let i=0;i<36;i++){
  await wait(250);
  const b=g.boss();
  if(!b)continue;
  out.seen.add(b.ai);
  if(i%4===0)out.samples.push([i*.25,b.ai,b.hp]);
  g.health=100;
 }
 out.seen=[...out.seen];
 out.end=g.boss();
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify(out);
})()
