(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 g.teleport(-52.5,95.2,6.2);
 g.look(-3.0,-0.18);
 await wait(1500);
 const out={stairPos:g.playerPos(),stairs:[]};
 for(let i=0;i<6;i++){
  const a=0.35-i*4*0.093;
  const x=-50-Math.cos(a)*12.05,z=104+Math.sin(a)*12.05;
  out.stairs.push([+x.toFixed(1),+z.toFixed(1),g.dropTest(x,z)]);
 }
 g.unpause();document.getElementById('pause').classList.add('hidden');
 return JSON.stringify(out);
})()
