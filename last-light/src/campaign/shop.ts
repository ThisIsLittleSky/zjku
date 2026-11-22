import type { WeaponId } from '../state.ts';
import type { ItemId } from './types.ts';

export interface ShopEntry {
 id: string;
 name: string;
 price: number;
 kind: 'weapon' | 'item' | 'ammo';
 weapon?: WeaponId;
 item?: ItemId;
 n?: number;
 note?: string;
}

// 勤勉楼的价格表：越靠后越贵，狙击弹单卖很贵，血包便宜——让学生"没钱也能打"。
export const SHOP_ENTRIES: ShopEntry[] = [
 { id: 'cover', name: '折叠掩体', price: 70, kind: 'item', note: '按 B 摆在身前一米，能挡子弹，中弹会掉血' },
 { id: 'medkit', name: '急救包', price: 60, kind: 'item', item: 'medkit', note: '一次回 50 点血，可堆叠' },
 { id: 'ammo-pistol', name: '手枪弹 ×50', price: 40, kind: 'ammo', weapon: 'deagle', n: 50 },
 { id: 'ammo-rifle', name: '步枪弹 ×60', price: 60, kind: 'ammo', weapon: 'ak', n: 60 },
 { id: 'food-burger', name: '汉堡', price: 25, kind: 'item', item: 'food-burger', note: '回 25 点血，占一格' },
 { id: 'thompson', name: '汤普森冲锋枪', price: 320, kind: 'weapon', weapon: 'thompson' },
 { id: 'ak', name: 'AK47', price: 460, kind: 'weapon', weapon: 'ak' },
 { id: 'food-chicken', name: '炸鸡', price: 40, kind: 'item', item: 'food-chicken', note: '回 30 点血，占一格' },
 { id: 'm72', name: 'M72 火箭筒', price: 900, kind: 'weapon', weapon: 'm72' },
 { id: 'awp', name: 'AWP 狙击枪', price: 1100, kind: 'weapon', weapon: 'awp' },
 { id: 'ammo-sniper', name: '狙击弹 ×20', price: 150, kind: 'ammo', weapon: 'awp', n: 20 },
];

export interface ShopHost {
 coins(): number;
 owned(id: string): boolean;
 buy(entry: ShopEntry): boolean;
 toast(message: string): void;
}

/** 商店只做一件事：把 10 行货摆出来，点得动、买得起就买。 */
export function renderShop(el: HTMLElement, host: ShopHost) {
 const rows = SHOP_ENTRIES.map(entry => {
  const owned = host.owned(entry.id);
  const afford = host.coins() >= entry.price;
  const state = owned ? '已持有' : afford ? '购买' : '金币不足';
  return `<button class="shop-row${owned || !afford ? ' dim' : ''}" data-buy="${entry.id}">
   <span class="shop-name">${entry.name}<em>${entry.note ?? ''}</em></span>
   <span class="shop-price">${entry.price} 金</span>
   <span class="shop-state">${state}</span>
  </button>`;
 }).join('');
 el.innerHTML = `<div class="shop-wallet">金币 <b>${host.coins()}</b> · 击杀敌人和答对校园题都能赚</div>${rows}`;
 el.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach(button => {
  button.onclick = () => {
   const entry = SHOP_ENTRIES.find(item => item.id === button.dataset.buy);
   if (!entry) return;
   if (host.owned(entry.id)) { host.toast('这个已经在你身上了。'); return; }
   if (host.coins() < entry.price) { host.toast('金币不够。'); return; }
   if (!host.buy(entry)) return;
   renderShop(el, host);
  };
 });
}
