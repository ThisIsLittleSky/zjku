// B5 批第二批：main.ts 的整齐摆放 + 巡逻队章节/距离进出场（用正则锚点，避免空白差异）。
import {readFileSync, writeFileSync} from 'node:fs';

const abs = 'D:/My_Project/张家口学院/last-light/src/main.ts';
let text = readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
let done = 0;

function repl(label, pattern, to) {
  if (!pattern.test(text)) throw new Error(`没匹配到：${label}`);
  text = text.replace(pattern, to);
  done++;
}

// 1) spawnStashes：整齐两行摆法 + 章节门槛
repl(
  'spawnStashes',
  /  \/\*\* 五处储物点[\s\S]*?\n  spawnStashes\(\)\{[\s\S]*?\n  \}\n/,
  `  /**
   * 五处储物点：缺的补回来（已经有一件的就不重复刷）。
   * 摆法改成整齐的队列：一行最多四件、横向 0.62 m 一格，多了换下一行，
   * 玩家走过去一眼就能数清有几件，不用在地上乱找。
   * 只有「这一关已经走完」的储物点才刷（stash.from 门槛），关卡奖励不提前出现。
   */
  spawnStashes(){
   const chapter=this.campaign?.chapter??0;
   for(const stash of STASHES){
    if((stash.from??0)>chapter)continue;
    const near=this.pickups.filter(p=>Math.hypot(p.mesh.position.x-stash.x,p.mesh.position.z-stash.z)<7).map(p=>p.item);
    const rows=Math.ceil(stash.items.length/4);
    stash.items.forEach((item,index)=>{
     if(near.includes(item))return;
     const perRow=4;
     const row=rows>1?Math.floor(index/perRow):0;
     const inRow=rows>1?(row<rows-1?perRow:stash.items.length-perRow*(rows-1)):stash.items.length;
     const col=rows>1?index%perRow:index;
     const x=stash.x+(col-(inRow-1)/2)*.62;
     const z=stash.z+(row-(rows-1)/2)*.62;
     this.spawnPickup(item,x,z);
     near.push(item);
    });
   }
  }
`,
);

// 2) PATROLS 表加 from/range
repl(
  'patrol-table',
  /  private static readonly PATROLS=\[[\s\S]*?\n  \];\n/,
  `  private static readonly PATROLS=[
   // from：这一章开始之后这队人才会在校园里活动（没开到的章节不该有人站岗）。
   // range：玩家走进这个半径才入场，走开就退场。
   {x:6,z:126,kind:'rifle' as const,n:2,from:1,range:52},
   {x:-96,z:62,kind:'pistol' as const,n:3,from:3,range:60},
   {x:118,z:44,kind:'rifle' as const,n:2,from:5,range:60},
   {x:64,z:-58,kind:'pistol' as const,n:2,from:6,range:60},
   {x:-70,z:-104,kind:'rifle' as const,n:3,from:8,range:60},
   {x:146,z:-34,kind:'melee' as const,n:3,from:6,range:60},
  ];
`,
);

// 3) 巡逻组类型加字段
repl(
  'patrol-type',
  /  private patrols:\{[^}]*\}\[\]=\[\];/,
  "  private patrols:{x:number;z:number;kind:'rifle'|'sniper'|'pistol'|'melee';ids:number[];respawn:number;from:number;range:number}[]=[];",
);

// 4) push 带 from/range
repl(
  'patrol-push',
  /    this\.patrols\.push\(\{x:spec\.x,z:spec\.z,kind:spec\.kind,ids,respawn:0\}\);/,
  '    this.patrols.push({x:spec.x,z:spec.z,kind:spec.kind,ids,respawn:0,from:spec.from??0,range:spec.range??60});',
);

// 5) refreshPatrols 里按门禁设可见 + 新增 patrolActive / gatePatrols
repl(
  'refreshPatrols',
  /  private refreshPatrols\(\)\{[\s\S]*?\n  \}\n/,
  `  private refreshPatrols(){
   for(const group of this.patrols){
    group.ids.forEach((id,i)=>{
     const d=this.drones[id];if(!d)return;
     d.health=group.kind==='sniper'?90:group.kind==='melee'?110:100;
     d.dead=0;d.hit=0;d.fire=0;d.cooldown=1.6;d.speed=0;
     const spot=d.home.clone().add(new THREE.Vector3(i*0+0,(i%2?0.2:-0.2),0));
     d.mesh.position.copy(spot);d.mesh.visible=this.patrolActive(group);
    });
    group.respawn=0;
   }
   this.gatePatrols();
  }
  /** 这队巡逻该不该出现在场上：章节到了 + 玩家在它负责的范围里。 */
  private patrolActive(group:{from:number;range:number;x:number;z:number}){
   if(this.mode!=='campaign')return true;
   if((this.campaign?.chapter??0)<group.from)return false;
   const p=this.player.translation();
   return Math.hypot(p.x-group.x,p.z-group.z)<group.range;
  }
  /** 每帧按章节与距离决定巡逻队进出场：没走到的区域不该有自由敌人。 */
  private gatePatrols(){
   for(const group of this.patrols){
    const on=this.patrolActive(group);
    for(const id of group.ids){
     const d=this.drones[id];
     if(!d||d.health<=0)continue;
     d.mesh.visible=on;
    }
   }
  }
`,
);

// 6) updatePatrols 每帧过一遍门禁
repl(
  'updatePatrols',
  /  updatePatrols\(dt:number\)\{\n   for\(const group of this\.patrols\)\{/,
  `  updatePatrols(dt:number){
   this.gatePatrols();
   for(const group of this.patrols){`,
);

writeFileSync(abs, text.replace(/\n/g, '\r\n'), 'utf8');
console.log(`main.ts: ${done} 处`);
