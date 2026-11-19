(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 // 走到武器库门口，看进去
 g.campaignTo(1);g.campaignStep(3);
 g.teleport(55,138,1.2);
 g.look(Math.PI,0);
 await wait(1200);
 const out={info:g.campaignInfo(),armoryFloor:[g.dropTest(55,132),g.dropTest(53,131),g.dropTest(57,133)],doorway:g.dropTest(55,134.6)};
 // 进到屋里
 g.teleport(55,132.5,1.2);
 g.look(Math.PI,-0.05);
 await wait(1500);
 out.inside=g.playerPos();
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify(out);
})()
