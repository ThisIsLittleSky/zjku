// B5 批：#6 物资整齐摆放、#7 关卡奖励通关后才出现、#16 未开启关卡的敌人不出来、#21 南边半途不刷自由敌人。
import {readFileSync, writeFileSync} from 'node:fs';

function edit(file, pairs) {
  const abs = `D:/My_Project/张家口学院/last-light/${file}`;
  let text = readFileSync(abs, 'utf8').replace(/\r\n/g, '\n');
  for (const [label, from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file} 没找到：${label}`);
    text = text.replace(from, to);
  }
  writeFileSync(abs, text.replace(/\n/g, '\r\n'), 'utf8');
  console.log(`${file}: ${pairs.length} 处`);
}

// 1) STASHES 加章节门槛：奖励类物资要等那一关走完才摆出来
edit('src/campaign/script.ts', [
  [
    'stash-type',
    'export interface Stash {label:string; x:number; z:number; items:ItemId[];}',
    '/** from：第几章走完之后这批物资才出现（关卡奖励不该提前躺在广场上）。 */\nexport interface Stash {label:string; x:number; z:number; items:ItemId[]; from?:number;}',
  ],
  ['stash-1', "{label:'行政楼一层 · 武器库（东北角）',x:74,z:93,", "{label:'行政楼一层 · 武器库（东北角）',x:74,z:93,from:1,"],
  ['stash-2', "{label:'西区花园 · 长椅',x:-158,z:118,items:", "{label:'西区花园 · 长椅',x:-158,z:118,from:3,items:"],
  ['stash-3', "{label:'试验田 · 田埂',x:161,z:105,items:", "{label:'试验田 · 田埂',x:161,z:105,from:4,items:"],
  ['stash-4', "{label:'勤勉楼 · 柱廊商店',x:-168,z:-101,items:", "{label:'勤勉楼 · 柱廊商店',x:-168,z:-101,from:11,items:"],
  ['stash-5', "{label:'二号公寓 · 门厅',x:-150,z:47,items:", "{label:'二号公寓 · 门厅',x:-150,z:47,from:10,items:"],
]);

// 2) main.ts：整齐摆放 + 章节门槛 + 巡逻队按章节/距离进出场
edit('src/main.ts', [
  [
    'stash-orderly',
    `  /** 五处储物点：缺的补回来（已有一件的就不重复刷）。 */
  spawnStashes(){
   for(const stash of STASHES){
    const near=this.pickups.filter(p=>Math.hypot(p.mesh.position.x-stash.x,p.mesh.position.z-stash.z)<6).map(p=>p.item);
    for(const item of stash.items){
     if(near.includes(item))continue;
     const angle=Math.random()*Math.PI*2,radius=1+Math.random()*1.6;
     this.spawnPickup(item,stash.x+Math.cos(angle)*radius,stash.z+Math.sin(angle)*radius);
     near.push(item);
    }
   }
  }`,
    `  /**
   * 五处储物点：缺的补回来（已有一件的就不重复刷）。
   * 摆法改成整齐的队列：一行最多四件，横向 0.62 m 一格、两行前后错开，
   * 玩家走过去一眼就能数清有几件，不用在地上乱找。
   * 只有「这一关已经走完」的储物点才刷（from 门槛），关卡奖励不会提前出现。
   */
  spawnStashes(){
   const chapter=this.campaign?.chapter??0;
   for(const stash of STASHES){
    if((stash.from??0)>chapter)continue;
    const near=this.pickups.filter(p=>Math.hypot(p.mesh.position.x-stash.x,p.mesh.position.z-stash.z)<7).map(p=>p.item);
    const rows=Math.ceil(stash.items.length/4);
    stash.items.forEach((item,index)=>{
     if(near.includes(item))return;
     const perRow=Math.min(4,stash.items.length);
     const row=rows>1?Math.floor(index/perRow):0;
     const col=rows>1?index%perRow:index;
     const count=rows>1?(row<rows-1?perRow:stash.items.length-perRow*(rows-1)):stash.items.length;
     const x=stash.x+(col-(count-1)/2)*.62;
     const z=stash.z+(row-(rows-1)/2)*.62;
     this.spawnPickup(item,x,z);
     near.push(item);
    });
   }
  }`,
  ],
  [
    'patrol-table',
    `  private static readonly PATROLS=[
   {x:6,z:126,kind:'rifle' as const,n:2},
   {x:-96,z:62,kind:'pistol' as const,n:3},
   {x:118,z:44,kind:'rifle' as const,n:2},
   {x:64,z:-58,kind:'pistol' as const,n:2},
   {x:-70,z:-104,kind:'rifle' as const,n:3},
   {x:146,z:-34,kind:'melee' as const,n:3},
  ];`,
    `  private static readonly PATROLS=[
   // from：这一章开始之后这队人才在校园里活动（没开到的章节不该有敌人站岗）。
   // 南门到行政楼中间那段（from:1）只在玩家真的走到行政楼附近时才出现。
   {x:6,z:126,kind:'rifle' as const,n:2,from:1,range:52},
   {x:-96,z:62,kind:'pistol' as const,n:3,from:3,range:60},
   {x:118,z:44,kind:'rifle' as const,n:2,from:5,range:60},
   {x:64,z:-58,kind:'pistol' as const,n:2,from:6,range:60},
   {x:-70,z:-104,kind:'rifle' as const,n:3,from:8,range:60},
   {x:146,z:-34,kind:'melee' as const,n:3,from:6,range:60},
  ];`,
  ],
  [
    'patrol-type',
    '  private patrols:{x:number;z:number;kind:\'rifle\'|\'sniper\'|\'pistol\'|\'melee\';ids:number[];respawn:number}[]=[];',
    '  private patrols:{x:number;z:number;kind:\'rifle\'|\'sniper\'|\'pistol\'|\'melee\';ids:number[];respawn:number;from:number;range:number}[]=[];',
  ],
  [
    'patrol-push',
    '    this.patrols.push({x:spec.x,z:spec.z,kind:spec.kind,ids,respawn:0});',
    '    this.patrols.push({x:spec.x,z:spec.z,kind:spec.kind,ids,respawn:0,from:spec.from??0,range:spec.range??60});',
  ],
  [
    'patrol-gate',
    `  private refreshPatrols(){
   for(const group of this.patrols){
    group.ids.forEach((id,i)=>{
     const d=this.drones[id];if(!d)return;
     d.health=group.kind==='sniper'?90:group.kind==='melee'?110:100;
     d.dead=0;d.hit=0;d.fire=0;d.cooldown=1.6;d.speed=0;
     const spot=d.home.clone().add(new THREE.Vector3(i*0+0,(i%2?0.2:-0.2),0));
     d.mesh.position.copy(spot);d.mesh.visible=true;
    });
    group.respawn=0;
   }
  }`,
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
  /** 这队巡逻是否该出现在场上：章节到了 + 玩家在它负责的范围内。 */
  private patrolActive(group:{from:number;range:number;x:number;z:number}){
   if(this.mode!=='campaign')return true;
   if((this.campaign?.chapter??0)<group.from)return false;
   const p=this.player.translation();
   return Math.hypot(p.x-group.x,p.z-group.z)<group.range;
  }
  /** 每帧按章节与距离决定巡逻队进出场，走开就退场，省得校园里到处是站岗的人。 */
  private gatePatrols(){
   for(const group of this.patrols){
    const on=this.patrolActive(group);
    for(const id of group.ids){
     const d=this.drones[id];
     if(!d)continue;
     if(!on&&d.health>0){d.mesh.visible=false;continue;}
     if(on&&d.health>0)d.mesh.visible=true;
    }
   }
  }`,
  ],
  [
    'patrol-update',
    `  updatePatrols(dt:number){
   for(const group of this.patrols){`,
    `  updatePatrols(dt:number){
   this.gatePatrols();
   for(const group of this.patrols){`,
  ],
]);
