(async()=>{
 const g=window.__game;
 const trail=[];let last='';
 for(let i=0;i<500;i++){
  const info=g.campaignInfo();
  if(info.done){trail.push('DONE');break;}
  const key=info.chapter+'.'+info.step+'.'+info.id;
  if(key!==last){last=key;trail.push(key+' ['+info.kind+'] '+info.title);}
  if(info.chapter>=13){trail.push('STOP-AT-HOLD');break;}
  g.unpause();g.killAll();
  g.teleportTo(info.x,info.z);
  g.press('KeyC');
  for(let k=0;k<3;k++)g.press('KeyF');
  await new Promise(r=>setTimeout(r,50));
 }
 return JSON.stringify({trail,final:g.campaignInfo()});
})()
