// B2 批：物品栏交互 / 急救包左键使用 / 弹药不进格 / 掉落物按指向拾取 / 小刀不重复给。
// 用正则做替换（缩进按实际文件走），每一条都断言命中，避免静默漏改。
import {readFileSync, writeFileSync} from 'node:fs';

const FILE = 'src/main.ts';
let text = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const hits = [];

function sub(label, pattern, build) {
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'm');
  const found = text.match(re);
  if (!found) throw new Error(`没找到：${label}`);
  text = text.replace(re, (...args) => build(...args));
  hits.push(label);
}

// 1. ui 导入：两套编号里那套「武器栏」整块退场
sub('import-ui', /\{createUI,\$,updateMissionList,renderWeaponSlots,markWeaponSlot\}/, () => '{createUI,$,updateMissionList}');

// 2. 删掉两处 renderWeaponSlots 调用
sub('render-weapon-slots', /\n *renderWeaponSlots\(this\.loadout\.map\(w=>\(\{id:w,name:WEAPONS\[w\]\.name\}\)\)\);/, () => '');
sub('render-weapon-slots-2', /\n *renderWeaponSlots\(this\.loadout\.map\(w=>\(\{id:w,name:WEAPONS\[w\]\.name\}\)\)\);/, () => '');

// 3. 取消 H 急救键
sub('drop-keyh', /if\(e\.code==='KeyF'\)this\.interact\(\);if\(e\.code==='KeyH'\)this\.heal\(\);/, () => "if(e.code==='KeyF')this.interact();");

// 4. syncSlots 带上叠放数量
sub(
  'sync-slots',
  /syncSlots\(\)\{\n *const items=this\.bag\.items;\n *renderSlots\(items\.map\(id=>\(\{name:id\?ITEMS\[id\]\.name:'',empty:!id,active:!!id&&!!ITEMS\[id\]\.weapon&&ITEMS\[id\]\.weapon===this\.weapon\}\)\)\);/,
  () =>
    "syncSlots(){\n  const items=this.bag.items;\n  renderSlots(items.map((id,i)=>({name:id?ITEMS[id].name:'',count:this.bag.countAt(i),empty:!id,active:!!id&&!!ITEMS[id].weapon&&ITEMS[id].weapon===this.weapon})));",
);

// 5. 拾取：准星指着哪件就捡哪件
sub(
  'pickup-target',
  /\/\*\* C：捡起脚下最近的一件东西。 \*\/\n *pickupNearest\(\)\{\n *if\(this\.mode!=='campaign'\|\|!this\.active\|\|this\.paused\|\|this\.driving\)return;\n *const p=this\.player\.translation\(\);let best=-1,dist=3\.6;\n *this\.pickups\.forEach\(\(pick,i\)=>\{\n *const d=Math\.hypot\(pick\.mesh\.position\.x-p\.x,pick\.mesh\.position\.z-p\.z\);\n *if\(d<dist\)\{dist=d;best=i;\}\n *\}\);\n *if\(best<0\)\{this\.toast\('附近没有东西可捡。'\);return;\}\n *const pick=this\.pickups\[best\];/,
  () =>
    `/** 准星指着的那件掉落物（没有就返回 -1）。 */
 aimedPickup(){
  const ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0,0),this.camera);
  ray.far=5.2;
  const meshes=this.pickups.map(p=>p.mesh);
  const hit=ray.intersectObjects(meshes,true)[0];
  if(!hit)return -1;
  let node:THREE.Object3D|null=hit.object;
  while(node&&!meshes.includes(node as THREE.Group))node=node.parent;
  return node?meshes.indexOf(node as THREE.Group):-1;
 }
 /** C：先捡准星指着的，指不到就捡脚下最近的。 */
 pickupNearest(){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  const p=this.player.translation();let best=this.aimedPickup(),dist=3.6;
  if(best>=0)dist=Math.hypot(this.pickups[best].mesh.position.x-p.x,this.pickups[best].mesh.position.z-p.z);
  if(best<0)this.pickups.forEach((pick,i)=>{
   const d=Math.hypot(pick.mesh.position.x-p.x,pick.mesh.position.z-p.z);
   if(d<dist){dist=d;best=i;}
  });
  if(best<0){this.toast('附近没有东西可捡。');return;}
  const pick=this.pickups[best];`,
);

// 6. selectSlot：急救包 / 食物左键直接吃；新增 useItem / grantItem
sub(
  'select-slot',
  /\/\*\* 选中五格背包中的一格：空格、食物、钥匙格都切到空手。 \*\/\n *selectSlot\(index:number\)\{\n *if\(this\.mode!=='campaign'\|\|!this\.active\|\|this\.paused\|\|this\.driving\)return;\n *const id=this\.bag\.at\(index\);\n *if\(id==='letter'\)\{this\.toggleLetter\(\);return;\}\n *const weapon=id\?ITEMS\[id\]\.weapon:undefined;\n *if\(weapon\)this\.switchWeapon\(weapon\);\n *else this\.switchWeapon\('fists'\);\n *\}/,
  () =>
    `/** 选中五格背包中的一格：枪切枪、急救包与食物左键即用、钥匙格切空手。 */
 selectSlot(index:number){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return;
  const id=this.bag.at(index);
  if(id==='letter'){this.toggleLetter();return;}
  const def=id?ITEMS[id]:undefined;
  if(def&&(def.kind==='heal'||def.kind==='food')){this.useItem(index);return;}
  const weapon=def?.weapon;
  if(weapon)this.switchWeapon(weapon);
  else this.switchWeapon('fists');
 }
 /** 用掉一格里的一个回血品（急救包 / 汉堡 / 炸鸡 / 薯条），叠着的只减数量。 */
 useItem(index:number){
  if(this.mode!=='campaign'||!this.active||this.paused||this.driving)return false;
  const id=this.bag.at(index);
  if(!id)return false;
  const def=ITEMS[id];
  if(def.kind!=='heal'&&def.kind!=='food'){this.toast(\`\${def.name} 不能直接使用。\`);return false;}
  if(this.health>=100){this.toast('生命值已满。');return false;}
  const used=this.bag.consume(index);
  if(!used)return false;
  this.health=Math.min(100,this.health+(ITEMS[used].heal??25));
  this.syncLoadout();this.syncSlots();
  const left=this.bag.countAt(index);
  this.sound.tone(420,.22,.1,660);
  this.toast(left>1?\`用掉 \${ITEMS[used].name} · 还剩 \${left}\`:\`用掉 \${ITEMS[used].name}\`);
  return true;
 }
 /** 往背包里塞一件：满了就掉在脚下。 */
 grantItem(item:ItemId,x?:number,z?:number){
  if(this.bag.add(item)<0){
   const p=this.player.translation();
   this.spawnPickup(item,x??p.x+1,z??p.z+1);
   this.toast(\`背包满了 · \${ITEMS[item].name} 掉在脚下\`);
   return false;
  }
  this.syncLoadout();this.syncSlots();
  return true;
 }`,
);

// 7. heal()：改成吃背包里第一份回血品
sub(
  'heal',
  /heal\(\)\{\n *if\(this\.mode==='explore'\)return;\n *if\(this\.health>=100\)\{this\.toast\('生命值已满。'\);return;\}\n *const food=this\.bag\.items\.findIndex\(id=>!!id&&\(ITEMS\[id\]\.kind==='food'\|\|ITEMS\[id\]\.kind==='heal'\)\);\n *if\(food>=0\)\{\n *const id=this\.bag\.removeAt\(food\)!;\n *this\.health=Math\.min\(100,this\.health\+\(ITEMS\[id\]\.heal\?\?25\)\);\n *this\.syncLoadout\(\);this\.syncSlots\(\);\n *this\.sound\.tone\(420,\.22,\.1,660\);this\.toast\(`吃下 \$\{ITEMS\[id\]\.name\}`\);return;\n *\}\n *if\(this\.medkits<=0\)\{this\.toast\('没有吃的了，去食苑或勤勉楼找补给。'\);return;\}\n *this\.medkits--;this\.health=Math\.min\(100,this\.health\+50\);this\.sound\.tone\(400,\.3,\.12,650\);this\.toast\(`使用急救包 · 剩余 \$\{this\.medkits\}`\);\n *\}/,
  () =>
    `/** 没有快捷键了：找背包里第一份回血品用掉（左键点格子走的是同一个入口）。 */
 heal(){
  if(this.mode==='explore')return;
  if(this.health>=100){this.toast('生命值已满。');return;}
  const slot=this.bag.items.findIndex(id=>!!id&&(ITEMS[id].kind==='food'||ITEMS[id].kind==='heal'));
  if(slot<0){this.toast('没有吃的了，去食苑或勤勉楼找补给。');return;}
  this.useItem(slot);
 }`,
);

// 8. 搜刮箱与过场补给：改成塞急救包进背包（可叠）
sub('loot-medkit', /this\.reserve\.thompson\+=30;this\.medkits\+=1;/, () => "this.reserve.thompson+=30;this.grantItem('medkit');");
sub('advance-medkit', /this\.reserve\.ak\+=90;this\.reserve\.awp\+=10;this\.medkits\+\+;/, () => "this.reserve.ak+=90;this.reserve.awp+=10;this.grantItem('medkit');");

// 9. 旧档：medkits 数字不再用
sub('load-medkits', /this\.kills=data\?\.kills\?\?0;this\.medkits=data\?\.medkits\?\?3;/, () => 'this.kills=data?.kills??0;this.medkits=0;');

// 10. Tab 面板：五格 + 数量，点一下就用
sub(
  'open-inventory',
  /openInventory\(\)\{if\(this\.mode==='explore'\)return;this\.pause\(false\);\$\('inventory'\)\.classList\.remove\('hidden'\);.*?\n/,
  () =>
    `openInventory(){
  if(this.mode==='explore')return;
  this.pause(false);$('inventory').classList.remove('hidden');
  $('inventory-grid').innerHTML=this.bag.items.map((id,i)=>{
   const def=id?ITEMS[id]:undefined;
   const n=this.bag.countAt(i);
   const detail=!def?'空格':def.kind==='weapon'?(def.weapon?\`\${WEAPONS[def.weapon].name} · \${this.ammo[def.weapon]} / \${this.reserve[def.weapon]}\`:'近战装备'):def.kind==='heal'||def.kind==='food'?\`回血 \${def.heal??0}\${n>1?\` · 叠 \${n}\`:''}\`:def.kind==='key'?(def.note??'任务物品'):def.name;
   return \`<button class="inventory-item" data-slot="\${i}">\${i+1} / \${def?def.name:'空'}<small>\${detail}</small></button>\`;
  }).join('');
  $('supplies').textContent=\`护甲 \${Math.round(this.armor)} · 点一下就用这格：枪换枪，急救包和吃的东西直接回血。\`;
 }
`,
);

// 11. HUD 每帧：武器栏那套编号去掉，改成五格高亮
sub(
  'hud-weapon-slots',
  /\$\('weapon-slots'\)\.querySelectorAll\('span'\)\.forEach\(\(s,i\)=>s\.classList\.toggle\('active',this\.loadout\[i\]===this\.weapon\)\);/,
  () =>
    `const bar=$('slot-bar').querySelectorAll<HTMLElement>('.slot');bar.forEach((el,i)=>{const id=this.bag.items[i];const d=id?ITEMS[id]:undefined;el.classList.toggle('active',!!d?.weapon&&d.weapon===this.weapon);const n=this.bag.countAt(i);const tag=el.querySelector<HTMLElement>('i');if(tag)tag.textContent=n>1?\`×\${n}\`:'';});`,
);

// 12. 掉落不重复：同一件东西脚下已经有了就不再刷
sub(
  'spawn-drops',
  /spawnDrops\(step:StepDef\)\{\n *for\(const drop of step\.drops\?\?\[\]\)this\.spawnPickup\(drop\.item,drop\.x,drop\.z\);\n *\}/,
  () =>
    `spawnDrops(step:StepDef){
  for(const drop of step.drops??[]){
   // 同一件东西地上已经有了就不再刷：小刀这类只该给一次
   const dup=this.pickups.some(p=>p.item===drop.item&&Math.hypot(p.mesh.position.x-drop.x,p.mesh.position.z-drop.z)<2.5);
   if(!dup)this.spawnPickup(drop.item,drop.x,drop.z);
  }
 }`,
);

writeFileSync(FILE, text.replace(/\n/g, '\r\n'), 'utf8');
console.log(`main.ts 改好 ${hits.length} 处：${hits.join(', ')}`);
