(async()=>{
 const g=window.__game;
 g.hold();g.unpause();g.resume();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const out={};
 g.campaignTo(5);
 await wait(300);
 g.campaignStep(1);          // 第 5 章第 2 步：Boss
 await wait(1200);
 const size=g.drones().filter(d=>!d.ally&&d.alive).map(d=>d.p.map(n=>+n.toFixed(1)));
 out.step=g.campaignInfo();
 out.boss=g.boss();
 const bar=document.getElementById('boss-bar');
 out.bar=bar?{hidden:bar.classList.contains('hidden'),name:document.getElementById('boss-name')?.textContent,phase:document.getElementById('boss-phase')?.textContent,fill:document.getElementById('boss-fill')?.style.width}:null;
 out.enemyPositions=size;
 g.hold();
 return JSON.stringify({step:out.step.id,remaining:out.step.remaining,boss:out.boss,bar:out.bar,pos:out.enemyPositions});
})()
