(async()=>{
 const g=window.__game;
 g.pause=()=>{};g.lock=()=>Promise.resolve();document.exitPointerLock=()=>{};
 g.unpause();g.resume();
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 // 学长问答：开面板，答一题错的，再答对的
 g.qte('quiz-teacher');
 await wait(200);
 const panel=document.querySelector('#qte-panel');
 const q=panel?panel.querySelector('.qte-lead')?.textContent:'';
 const labels=[...document.querySelectorAll('.qte-options button')].map(b=>b.textContent);
 g.qteKey('Space');
 await wait(1600);
 return JSON.stringify({q,labels,stillOpen:!!document.querySelector('#qte-panel')});
})()
