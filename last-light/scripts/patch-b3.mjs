// B3 批：敌人不再贴脸开火、跑远打不到但会追、多敌分散站位、寻路更自由、第一关空手。
import {readFileSync, writeFileSync} from 'node:fs';

const FILE = 'src/main.ts';
let text = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const hits = [];
function sub(label, from, to) {
  if (!text.includes(from)) throw new Error(`没找到：${label}`);
  text = text.replace(from, to);
  hits.push(label);
}

// 1. 射程与站位表（放在 PATROLS 附近，类里）
const tableAnchor = ' static readonly PATROL_STAGE=-2;';
if (!text.includes(tableAnchor)) throw new Error('PATROL_STAGE 锚点没找到');
const table =
  '\n /** 每类敌人的交火距离：近了先退开，远了打不着但会追过来。 */\n' +
  " static readonly ENGAGE:{[k:string]:{min:number;max:number}}={\n" +
  '  rifle:{min:9,max:32},\n' +
  '  pistol:{min:6.5,max:20},\n' +
  '  sniper:{min:18,max:60},\n' +
  '  melee:{min:0,max:2.8},\n' +
  ' };\n' +
  ' /** 敌方射程（米）：超出这个距离打不到人，只能追。 */\n' +
  " static engagement(kind:string|undefined){return Game.ENGAGE[kind??'pistol']??Game.ENGAGE.pistol;}\n";
text = text.replace(tableAnchor, tableAnchor + table);
hits.push('engage-table');

// 2. 视线判定按各自射程放宽
sub(
  'sight-range',
  "let sees=false;if(distance<38){this.ray.set(origin,targetPosition.clone().sub(origin).normalize());",
  "const reach=Game.engagement(d.kind);let sees=false;if(distance<reach.max+8){this.ray.set(origin,targetPosition.clone().sub(origin).normalize());",
);

// 3. 目的地与是否移动：远追、近退、中间绕着站
sub(
  'standoff',
  `   // 近战兵：不问视线，直接贴着玩家走
   if(d.melee&&!d.ally)destination=new THREE.Vector3(this.camera.position.x,0,this.camera.position.z);
   const delta=destination.clone().sub(d.mesh.position).setY(0),moving=delta.length()>(d.melee?1.8:(sees?12:3));if(moving)this.advanceDrone(d,delta.normalize(),dt);
   d.mesh.lookAt(destination.x,0,destination.z);d.mesh.rotateY(Math.PI);d.speed=THREE.MathUtils.damp(d.speed,moving?(d.ally?3.6:2.4):0,6,dt);d.aimBlend=THREE.MathUtils.damp(d.aimBlend,sees&&distance<32?1:0,5,dt);d.fire=Math.max(0,d.fire-dt*5);`,
  `   // 近战兵：不问视线，直接贴着玩家走
   if(d.melee&&!d.ally)destination=new THREE.Vector3(this.camera.position.x,0,this.camera.position.z);
   let moving=false;
   if(d.ally){
    moving=destination.clone().sub(d.mesh.position).setY(0).length()>3;
   }else if(d.melee){
    moving=destination.clone().sub(d.mesh.position).setY(0).length()>1.8;
   }else if(sees){
    const gap=Math.hypot(targetPosition.x-d.mesh.position.x,targetPosition.z-d.mesh.position.z);
    if(gap>reach.max*.86){
     // 跑远了：追，但追到射程内就停
     destination=targetPosition.clone();
     moving=gap>reach.max*.8;
    }else if(gap<reach.min){
     // 贴太近：后退拉开，边退边打
     const away=new THREE.Vector3(d.mesh.position.x-targetPosition.x,0,d.mesh.position.z-targetPosition.z);
     if(away.lengthSq()<1e-4)away.set(1,0,0);
     destination=d.mesh.position.clone().addScaledVector(away.normalize(),3.4);
     moving=true;
    }else{
     // 距离合适：绕着玩家侧移找角度，几个人不会挤成一条线
     const side=((d.phase*7.3)%2)<1?1:-1;
     const around=new THREE.Vector3(-(targetPosition.z-d.mesh.position.z),0,targetPosition.x-d.mesh.position.x);
     if(around.lengthSq()<1e-4)around.set(1,0,0);
     destination=d.mesh.position.clone().addScaledVector(around.normalize().multiplyScalar(side),2.4);
     moving=true;
    }
   }else{
    moving=destination.clone().sub(d.mesh.position).setY(0).length()>3;
   }
   const delta=destination.clone().sub(d.mesh.position).setY(0);
   if(moving)this.advanceDrone(d,delta.clone().normalize(),dt);
   d.mesh.lookAt(destination.x,0,destination.z);d.mesh.rotateY(Math.PI);d.speed=THREE.MathUtils.damp(d.speed,moving?(d.ally?3.6:d.melee?2.6:2.2):0,6,dt);d.aimBlend=THREE.MathUtils.damp(d.aimBlend,sees&&distance<reach.max*1.05?1:0,5,dt);d.fire=Math.max(0,d.fire-dt*5);`,
);

// 4. 开火距离：射程上限之内才打，贴脸反而打不准
sub(
  'fire-range',
  'if(!d.melee&&sees&&gunRoom>.75&&distance<34&&d.cooldown<=0)',
  'if(!d.melee&&sees&&gunRoom>.75&&distance<reach.max&&distance>reach.min*.6&&d.cooldown<=0)',
);

// 5. 寻路：不同敌人优先绕不同的一侧，少挤在同一个墙角
sub(
  'path-side',
  'for(const turn of [0,.7,-.7,1.4,-1.4,2.1,-2.1]){',
  'const bias=((d.phase*3.7)%2)<1?1:-1;\n  for(const turn of [0,.7*bias,-.7*bias,1.4*bias,-1.4*bias,2.1*bias,-2.1*bias]){',
);

// 6. 第一关（行政楼）近战敌人空手：不生成枪模型
sub(
  'unarmed-1',
  "const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(index*3+1)%13});",
  "const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(index*3+1)%13});\n  if(kind==='melee')rig.weapon.visible=false;",
);
sub(
  'unarmed-2',
  "const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(this.campaignPool*5+index)%13});",
  "const rig=buildActor({ally:false,kind:kind==='melee'?'pistol':kind,variant:(this.campaignPool*5+index)%13});\n  if(kind==='melee')rig.weapon.visible=false;",
);

writeFileSync(FILE, text.replace(/\n/g, '\r\n'), 'utf8');
console.log(`B3 改好 ${hits.length} 处：${hits.join(', ')}`);
