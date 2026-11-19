(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 g.campaignTo(5);g.campaignStep(1);
 g.teleport(193,54,1.2);
 g.look(0,0.06);
 // 快进到刚起跳那一帧，然后交给真实渲染循环——这样截图能抓到它腾空
 let guard=0;
 while(guard++<900){g.tick(1);const b=g.boss();if(b&&b.ai==='leap')break;}
 const out={boss:g.boss(),trace:g.bossTrace()};
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify(out);
})()
