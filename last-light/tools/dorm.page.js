(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 g.campaignTo(5);g.campaignStep(2);
 g.teleport(193,52,1.2);
 g.look(0,0.02);
 g.tick(3);
 const out={pos:g.playerPos(),step:g.campaignInfo().id};
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify(out);
})()
