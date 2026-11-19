(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 g.teleport(-169,-200.5,1.2);
 g.look(Math.PI,-0.12);
 g.tick(3);
 const out={pos:g.playerPos(),minigun:g.dropTest(-169,-206)};
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify(out);
})()
