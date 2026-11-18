const fs = require('fs');
const p = 'src/main.ts';
let c = fs.readFileSync(p, 'utf8');
const anchor = c.match(/ updateDrones\(dt:number\)\{/);
if (!anchor) { console.log('NO ANCHOR'); process.exit(1); }
const insert = [
  ' updateDrones(dt:number){',
  '  // 敌人脚步：16 m 内按距离衰减，近战比持枪的踩得更重',
  '  for(const e of this.drones){',
  '   if(e.ally||e.health<=0||!e.mesh.visible)continue;',
  '   const dist=Math.hypot(e.mesh.position.x-this.camera.position.x,e.mesh.position.z-this.camera.position.z);',
  '   if(dist>16)continue;',
  '   e.stepAt=(e.stepAt??Math.random()*.6)-dt;',
  '   if(e.stepAt<=0){this.sound.enemyStep(dist,e.melee?1.15:.8);e.stepAt=e.melee?.55:.78;}',
  '  }',
].join('\n');
c = c.replace(/ updateDrones\(dt:number\)\{/, insert);
c = c.replace('stuck:number;pingAt?:number;', 'stuck:number;pingAt?:number;stepAt?:number;');
fs.writeFileSync(p, c);
console.log('steps patched');
