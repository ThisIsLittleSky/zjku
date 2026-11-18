(async()=>{
 const g=window.__game;
 const out={};
 g.unpause();
 g.teleport(-50,104,10.2);          // 圆顶正上方
 await new Promise(r=>setTimeout(r,1500));
 out.roof=g.playerPos();
 g.teleport(-50,84,10.2);           // 圆顶外 20m 的草地，对照组
 await new Promise(r=>setTimeout(r,1500));
 out.ground=g.playerPos();
 g.teleport(-46.3,92.5,6.0);        // 环形踏步中段（a≈-1.88 附近是末端，取中段试）
 await new Promise(r=>setTimeout(r,1500));
 out.stairA=g.playerPos();
 g.teleport(-61.3,108.1,4.2);       // 坡道顶端平台
 await new Promise(r=>setTimeout(r,1500));
 out.rampTop=g.playerPos();
 return JSON.stringify(out);
})()
