const fs = require('fs');
const p = 'src/main.ts';
let c = fs.readFileSync(p, 'utf8');

// 1) 声纹字段
c = c.replace(
  ' bossState?:{name:string;max:number;index:number;phase:number};',
  ' bossState?:{name:string;max:number;index:number;phase:number};\n /** 小地图声纹：只记「哪儿响了一枪」，不记人。 */\n ripples:{x:number;z:number;t:number;d:number}[]=[];'
);

// 2) drawMap 里画圈
const drawAt = "  if(this.mode==='campaign')for(let i=0;i<OBJECTIVES.length;i++)";
const ringCode = [
  '  for(const ring of this.ripples){',
  '   const k=ring.t/1.2;if(k>1)continue;',
  '   const rr=(Math.min(Math.max(ring.d,0),120)/120*26+18*k)*(full?1.8:1);',
  '   ctx.strokeStyle="rgba(255,255,255,"+((1-k)*.55).toFixed(3)+")";',
  '   ctx.lineWidth=full?3:2;ctx.beginPath();ctx.arc(px(ring.x),pz(ring.z),rr,0,Math.PI*2);ctx.stroke();',
  '  }',
  drawAt,
].join('\n');
c = c.replace(drawAt, ringCode);

// 3) 每帧推进/清理
c = c.replace(
  '  this.campaign.update(dt);\n',
  '  this.campaign.update(dt);\n  for(const ring of this.ripples)ring.t+=dt;\n  if(this.ripples.some(r=>r.t>1.2))this.ripples=this.ripples.filter(r=>r.t<=1.2);\n'
);

fs.writeFileSync(p, c);
console.log('patched');
