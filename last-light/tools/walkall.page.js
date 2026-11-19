(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 const log=[];
 const say=()=>{for(let i=0;i<6;i++)g.press('Space');};
 for(let ch=0;ch<15;ch++){
  g.campaignTo(ch);
  let steps=0,guard=0;
  while(guard++<40){
   const info=g.campaignInfo();
   if(info.chapter!==ch)break;
   steps++;
   if(info.kind==='install'){
    for(let i=0;i<10&&g.campaignInfo().id===info.id;i++)g.campaignHold(.5);
   }else if(info.kind==='qte'||info.kind==='defend'){
    g.campaignSkip();
   }else{
    g.teleport(info.x,info.z,info.y??0);
    g.killAll();say();g.press('KeyC');g.press('KeyF');g.tick(4);say();g.press('KeyF');g.tick(4);
    if(g.campaignInfo().id===info.id&&g.campaignInfo().kind==='pickup'){g.press('KeyC');g.tick(4);}
   }
   if(g.campaignInfo().id===info.id)g.campaignSkip();
  }
  const after=g.campaignInfo();
  log.push([ch,steps,after.chapter,after.id]);
 }
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify({log,end:g.campaignInfo().chapter,coins:g.campaignInfo().coins,n:g.campaignInfo().stepNumber});
})()
