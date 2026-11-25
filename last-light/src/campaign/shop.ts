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
 { id: 'ammo-rocket', name: '火箭弹 ×1', price: 180, kind: 'ammo', weapon: 'm72', n: 1 },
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
 checkout(items: {entry: ShopEntry; quantity: number}[]): boolean;
 toast(message: string): void;
}

/** 商店只收集采购清单；库存与金币都在明确结算时一次性提交。 */
export function renderShop(el: HTMLElement, host: ShopHost) {
 const cart = new Map<string, number>();
 const draw = () => {
  const items = [...cart].map(([id, quantity]) => ({entry: SHOP_ENTRIES.find(entry => entry.id === id)!, quantity}));
  const total = items.reduce((sum, item) => sum + item.entry.price * item.quantity, 0);
  const rows = SHOP_ENTRIES.map(entry => {
   const owned = host.owned(entry.id);
   const quantity = cart.get(entry.id) ?? 0;
   const unique = entry.kind === 'weapon';
   const disabled = owned || (unique && quantity > 0) || total + entry.price > host.coins();
   const state = owned ? '已持有' : unique && quantity > 0 ? '清单中' : total + entry.price > host.coins() ? '金币不足' : '加入清单';
   return `<button class="shop-row${disabled ? ' dim' : ''}" data-add="${entry.id}"${disabled ? ' disabled' : ''}>
    <span class="shop-name">${entry.name}<em>${entry.note ?? ''}</em></span>
    <span class="shop-price">${entry.price} 金</span>
    <span class="shop-state">${quantity ? `清单 ×${quantity}` : state}</span>
   </button>`;
  }).join('');
  const cartRows = items.length ? items.map(({entry, quantity}) => `<div class="shop-cart-row"><span>${entry.name} × ${quantity}</span><button data-remove="${entry.id}" aria-label="从清单移除一件">−</button></div>`).join('') : '<p class="shop-cart-empty">还没有选购商品</p>';
  el.innerHTML = `<div class="shop-wallet">金币 <b>${host.coins()}</b> · 先加入采购清单，再点击结算</div>${rows}<section class="shop-cart"><div class="shop-cart-title">采购清单 <span>${total} 金</span></div>${cartRows}<button class="shop-checkout" data-checkout${total <= host.coins() ? '' : ' disabled'}>结算</button></section>`;
  el.querySelectorAll<HTMLButtonElement>('[data-add]').forEach(button => {
   button.onclick = () => {
    const entry = SHOP_ENTRIES.find(item => item.id === button.dataset.add);
    if (!entry) return;
    if (host.owned(entry.id)) { host.toast('这个已经在你身上了。'); return; }
    if ((cart.get(entry.id) ?? 0) > 0 && entry.kind === 'weapon') return;
    if (total + entry.price > host.coins()) { host.toast('金币不够。'); return; }
    cart.set(entry.id, (cart.get(entry.id) ?? 0) + 1);
    draw();
   };
  });
  el.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(button => {
   button.onclick = () => {
    const id = button.dataset.remove!;
    const quantity = (cart.get(id) ?? 0) - 1;
    if (quantity > 0) cart.set(id, quantity); else cart.delete(id);
    draw();
   };
  });
  el.querySelector<HTMLButtonElement>('[data-checkout]')!.onclick = () => {
   if (host.checkout(items)) { cart.clear(); draw(); }
  };
 };
 draw();
}
