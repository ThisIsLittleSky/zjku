'use strict';

// This exercise owns its inventory. It never loads campaign code or a saved game.
const catalog = {
  ak:     { name: 'AK-47',    type: '步枪',     note: '点快捷格可随时切回这把武器。', magazine: 30 },
  deagle: { name: '沙漠之鹰', type: '手枪',     note: '切换武器后，各自保留本次演练的弹量。', magazine: 7 },
  medkit: { name: '急救包',   type: '医疗补给', heal: 50 },
  burger: { name: '汉堡',     type: '食物补给', heal: 25 },
  flare:  { name: '信号棒',   type: '任务物品', locked: true, note: '拿在手上后，在操场信号点放置。' },
  lighter:{ name: '打火机',   type: '任务物品', locked: true, note: '放好信号棒后，可在手持状态下点亮信号。' }
};
const app = document.getElementById('app');
const toast = document.getElementById('toast');
const number = i => String(i + 1).padStart(2, '0');
const art = id => id ? '<img draggable="false" alt="" src="gear/' + id + '.png">' : '<span class="empty-art" aria-hidden="true">—</span>';
const titleOf = cell => cell ? catalog[cell.id].name : '空手';
let state;
let nextUse = 0;
let lastEquipTap;
let toastTimer;

function start() {
  const slots = ['ak','deagle','medkit','burger','flare','lighter',null,null,null,null]
    .map(id => id ? { id, count: id === 'medkit' ? 2 : 1 } : null);
  state = { slots, held: 0, preview: 0, hp: 40, ammo: { ak: 30, deagle: 7 }, signal: 0, screen: 'hud', dialog: '' };
  nextUse = 0;
  lastEquipTap = undefined;
  toast.textContent = '';
  render();
}
function say(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 1800);
}
function head(subtitle, action, label) {
  return '<header><div class="brand"><i class="mark" aria-hidden="true">M</i><div><b>明湖</b><small>LAST LIGHT</small></div></div>' +
    '<span class="context">' + subtitle + '</span><button class="nav" data-action="' + action + '">' + label + '</button></header>';
}
function cell(index, attr) {
  const item = state.slots[index];
  const held = index === state.held;
  const preview = attr === 'slot' && index === state.preview;
  const name = item ? titleOf(item) : '空格';
  const value = item && item.count > 1 ? '×' + item.count : '';
  const flag = held ? '手持' : item && catalog[item.id].locked ? '任务' : '';
  return '<button class="cell' + (held ? ' held' : '') + (preview ? ' preview' : '') + (!item ? ' vacant' : '') +
    '" data-' + attr + '="' + index + '" aria-label="格 ' + number(index) + ' ' + name + ' ' + value + ' ' + flag +
    '" aria-pressed="' + (attr === 'slot' ? preview : held) + '"><span class="celltop"><span>' + number(index) +
    '</span><strong>' + flag + '</strong></span>' + art(item?.id) + '<span class="cellbottom"><b>' + name +
    '</b><em>' + value + '</em></span></button>';
}
function grid(attr) {
  return '<div class="grid">' + state.slots.map((_, i) => cell(i, attr)).join('') + '</div>';
}
function useLabel(item) {
  if (!item) return '空手';
  const def = catalog[item.id];
  if (def.magazine) return state.ammo[item.id] ? '模拟射击' : '补充弹匣';
  if (def.heal) return '使用' + def.name;
  if (item.id === 'lighter') return state.signal === 1 ? '点亮信号' : '需先放置信号棒';
  return '放置信号棒';
}
function hud() {
  const item = state.slots[state.held];
  const objective = ['放置信号棒','用打火机点亮信号','信号已点亮'][state.signal];
  const target = ['从背包取出信号棒，再点「放置」。','切到打火机，再点「点亮信号」。','操场信号点演练完成。'][state.signal];
  let quantity = '空格';
  if (item) quantity = catalog[item.id].magazine ? state.ammo[item.id] + ' 发' : '×' + item.count;
  return head('操场 · 装备演练', 'bag','<i class="pack-icon" aria-hidden="true"></i> 背包') +
    '<div class="hud-body"><section class="goal"><span class="overline">当前任务</span><h1>' + objective + '</h1><p>' + target + '</p></section>' +
    '<div class="map-pin"><i></i><span>操场信号点</span></div>' +
    '<div class="combat-footer"><div class="vitals"><span class="overline">生命值</span><b>' + state.hp + '<small> / 100</small></b>' +
    '<div class="meter"><i style="width:' + state.hp + '%"></i></div></div>' +
    '<div class="belt"><div class="belt-head"><span class="overline">快捷装备</span><span>点格切换</span></div><div class="belt-row">' +
    [0,1,2].map(i => cell(i,'quick-slot')).join('') + '<button class="more" data-action="quick" aria-label="展开全部快捷格"><b>•••</b>全部</button></div></div>' +
    '<div class="use-area"><span>手持 · ' + number(state.held) + '</span><strong>' + titleOf(item) + ' <small>' + quantity + '</small></strong>' +
    '<button class="primary" data-action="use"' + (!item || (item.id === 'lighter' && state.signal !== 1) ? ' disabled' : '') + '>' +
    useLabel(item) + '</button></div></div></div>';
}
function inspect() {
  const i = state.preview;
  const item = state.slots[i];
  const def = item ? catalog[item.id] : null;
  const detail = def?.heal ? '每份恢复 ' + def.heal + ' 点生命。拿到手上后，点「使用' + def.name + '」消耗一份。' :
    def?.note ?? '切到这一格会收起手里的物品，原物品保留在背包。';
  return '<aside class="inspection"><div class="inspect-head"><span class="overline">物品预览</span><span class="slot-tag">SLOT / ' + number(i) + '</span></div>' +
    '<div class="specimen">' + art(item?.id) + (item ? '<span class="quantity">' +
    (def.magazine ? '弹匣 ' + state.ammo[item.id] + ' / ' + def.magazine : '本格 ×' + item.count) + '</span>' : '') +
    '</div><div class="details"><div class="title-row"><h2>' + (def?.name ?? '空格') +
    '</h2><span class="type">' + (def?.type ?? '未占用') + '</span></div><p>' + detail + '</p>' +
    '<div class="transition"><span>手持变化</span><strong>' + titleOf(state.slots[state.held]) + ' › ' + titleOf(item) + '</strong></div>' +
    '<div class="actions"><button data-action="drop" class="secondary" ' + (!item || def.locked ? 'disabled' : '') + '>' +
    (def?.locked ? '任务锁定' : '丢弃') + '</button><button class="primary" data-action="equip">' +
    (i === state.held ? '保持手持' : item ? '拿到手上' : '切为空手') + '</button></div></div></aside>';
}
function bag() {
  const count = state.slots.filter(Boolean).length;
  return head('操场 · 装备演练', 'back','‹ 返回演练') +
    '<div class="pack-body"><section class="storage"><div class="storage-title"><div><span class="overline">FIELD INVENTORY</span><h1>随身背包</h1></div>' +
    '<div class="capacity"><b>' + String(count).padStart(2,'0') + '</b> / 10 格</div></div>' + grid('slot') +
    '<div class="legend"><span><i></i> 当前手持</span><span><i></i> 正在查看</span><button class="text-btn" data-action="reset">重置演练</button></div></section>' +
    inspect() + '</div>';
}
function quick() {
  return head('操场 · 装备演练', 'back','‹ 取消') +
    '<section class="picker"><span class="overline">QUICK SELECT</span><h1>快捷切换</h1><p>点一格拿到手上，立即返回演练。</p>' + grid('pick-slot') + '</section>';
}
function confirmPanel() {
  const reset = state.dialog === 'reset';
  const item = state.slots[state.preview];
  const title = reset ? '重新开始演练？' : '丢弃' + titleOf(item) + ' ×' + item.count + '？';
  return '<div class="scrim"><section class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-title"><span class="overline">' +
    (reset ? '重置演练' : '丢弃整格') + '</span><h2 id="dialog-title">' + title + '</h2><p>' +
    (reset ? '生命值、背包和信号点将恢复到演练初始状态。' : '将清空第 ' + number(state.preview) + ' 格。本次演练中，可通过重置恢复初始物品。') +
    '</p><div class="actions"><button class="secondary" data-action="cancel">取消</button><button class="danger" data-action="' +
    (reset ? 'confirm-reset' : 'confirm-drop') + '">' + (reset ? '重新开始' : '确认丢弃') + '</button></div></section></div>';
}
function render() {
  const { screen, held, hp } = state;
  Object.assign(document.body.dataset, { screen, held, hp });
  if (screen === 'confirm') {
    app.innerHTML = '<div class="under-dialog" inert aria-hidden="true">' + bag() + '</div>' + confirmPanel();
    app.querySelector('[data-action="cancel"]').focus({preventScroll:true});
    return;
  }
  app.innerHTML = screen === 'hud' ? hud() : screen === 'bag' ? bag() : quick();
}
function equip(i, event) {
  if (state.held !== i) nextUse = 0;
  state.held = i;
  state.screen = 'hud';
  lastEquipTap = event.detail ? { x: event.clientX, y: event.clientY, time: performance.now() } : undefined;
  render();
  say('手持 · ' + titleOf(state.slots[i]) + '　/　格 ' + number(i));
}
function use(event) {
  const item = state.slots[state.held];
  if (!item || performance.now() < nextUse) return;
  // A second tap on the closing overlay can land on the HUD action beneath it.
  if (event.detail && lastEquipTap && performance.now() - lastEquipTap.time < 350 &&
      Math.hypot(event.clientX - lastEquipTap.x, event.clientY - lastEquipTap.y) < 8) {
    lastEquipTap = undefined;
    say('已切换 · 再点一次' + useLabel(item));
    return;
  }
  const def = catalog[item.id];
  let message;
  if (def.magazine) {
    const reload = state.ammo[item.id] === 0;
    state.ammo[item.id] = reload ? def.magazine : state.ammo[item.id] - 1;
    message = reload ? '演练弹匣已补充' : '剩余 ' + state.ammo[item.id] + ' 发';
  } else if (def.heal) {
    const before = state.hp;
    state.hp = Math.min(100, state.hp + def.heal);
    item.count -= 1;
    if (item.count === 0) state.slots[state.held] = null;
    message = def.name + ' −1 · 生命 +' + (state.hp - before) + (item.count ? '' : ' · 此格已空');
  } else {
    if (item.id === 'lighter' && state.signal !== 1) return;
    state.signal = item.id === 'flare' ? 1 : 2;
    state.slots[state.held] = null;
    message = state.signal === 1 ? '信号棒已放置 · 切换打火机' : '信号已点亮';
  }
  nextUse = performance.now() + 450;
  render();
  say(message);
}
window.handleBack = function() {
  if (state.screen === 'hud') return false;
  state.screen = state.screen === 'confirm' ? 'bag' : 'hud';
  render();
  return true;
};
app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled || button.closest('.under-dialog')) return;
  const { slot, quickSlot, pickSlot, action } = button.dataset;
  if (slot !== undefined) {
    state.preview = Number(slot);
    render();
    return;
  }
  if (quickSlot !== undefined || pickSlot !== undefined) {
    equip(Number(quickSlot ?? pickSlot), event);
    return;
  }
  switch (action) {
    case 'bag': state.preview = state.held; state.screen = 'bag'; break;
    case 'quick': state.screen = 'quick'; break;
    case 'equip': equip(state.preview, event); return;
    case 'use': use(event); return;
    case 'cancel':
    case 'back': window.handleBack(); return;
    case 'drop':
    case 'reset': state.dialog = action; state.screen = 'confirm'; break;
    case 'confirm-reset': start(); say('演练已重置'); return;
    case 'confirm-drop': {
      const item = state.slots[state.preview];
      if (!item || catalog[item.id].locked) return;
      say('已丢弃 ' + titleOf(item) + ' ×' + item.count);
      state.slots[state.preview] = null;
      state.screen = 'bag';
      break;
    }
    default: return;
  }
  render();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && window.handleBack()) event.preventDefault();
});
start();
