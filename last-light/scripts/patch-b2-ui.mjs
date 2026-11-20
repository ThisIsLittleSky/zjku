// B2 批：UI 侧。五格背包只留一套编号（1..5），金币改成金色「金币 N」，去掉 H 急救提示。
import {readFileSync, writeFileSync} from 'node:fs';

const FILE = 'src/ui.ts';
let text = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const hits = [];
function sub(label, from, to) {
  if (!text.includes(from)) throw new Error(`没找到：${label}`);
  text = text.replace(from, to);
  hits.push(label);
}

// 1. 底部提示：H 急救去掉，补上 1-5 选格
sub('bottom-center', '<span class="key">R</span>换弹 <span class="key">H</span>急救 ', '<span class="key">R</span>换弹 <span class="key">1-5</span>选格/用物品 ');

// 2. 帮助文案里那句 H
sub('help-h', 'F 战役交互 / H 使用急救包', 'F 战役交互 · 1-5 选格 / 左键用物品');

// 3. 两套编号：删掉武器栏那套 DOM
sub('weapon-slots-dom', '<div id="weapon-slots" class="weapon-slots"></div>', '');

// 4. 删掉 renderWeaponSlots / markWeaponSlot 的实现
const wsStart = text.indexOf('export function renderWeaponSlots');
if (wsStart < 0) throw new Error('没找到 renderWeaponSlots 实现');
const wsEnd = text.indexOf('\n', text.indexOf('export function markWeaponSlot')) + 1;
text = text.slice(0, wsStart) + text.slice(wsEnd);
hits.push('drop-weapon-slots-api');

// 5. renderSlots：每格带叠放数量
sub(
  'render-slots-sig',
  'export function renderSlots(slots:{name:string;active:boolean;empty:boolean}[])',
  'export function renderSlots(slots:{name:string;count:number;active:boolean;empty:boolean}[])',
);
sub(
  'render-slots-body',
  "bar.innerHTML=slots.map((s,i)=>`<div class=\"slot${s.active?' active':''}${s.empty?' empty':''}\" data-slot=\"${i}\"><b>${i+1}</b><span>${s.empty?'':s.name}</span></div>`).join('');",
  "bar.innerHTML=slots.map((s,i)=>`<div class=\"slot${s.active?' active':''}${s.empty?' empty':''}\" data-slot=\"${i}\"><b>${i+1}</b><i class=\"count\">${s.empty||s.count<=1?'':`×${s.count}`}</i><span>${s.empty?'':s.name}</span></div>`).join('');",
);

// 6. 金币：右下角金色
sub(
  'coins',
  "export function setCoins(value:number){$('coins').textContent=`¥ ${Math.round(value)}`;}",
  "export function setCoins(value:number){const el=$('coins');el.textContent=`金币 ${Math.round(value)}`;el.style.color='#f2c14e';el.style.fontWeight='700';}",
);

writeFileSync(FILE, text.replace(/\n/g, '\r\n'), 'utf8');
console.log(`ui.ts 改好 ${hits.length} 处：${hits.join(', ')}`);
