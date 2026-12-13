import {ITEMS} from './inventory.ts';
import type {ItemId} from './types.ts';

// 每件商品对应一份地面物品。名称、恢复量和每盒弹数与拾取逻辑共用 ITEMS。
function product(id:ItemId,price:number){
 const def=ITEMS[id];
 const kind=def.kind==='weapon'||def.kind==='ammo'?def.kind:'item';
 return {id,item:def.id,price,kind,name:def.name,weapon:def.weapon??def.ammo?.id,n:def.ammo?.n};
}
export type ShopEntry=ReturnType<typeof product>;
export const SHOP_ENTRIES=[
 product('food-burger',25),product('food-chicken',40),product('medkit',60),product('cover',70),
 product('ammo-pistol',40),product('ammo-rifle',60),product('ammo-sniper',150),product('ammo-rocket',180),
 product('thompson',320),product('ak',460),product('m72',900),product('awp',1100),
];

const sections=[
 {kind:'item',title:'随身补给',icon:'M4 5h16v15H4zM12 9v7m-3.5-3.5h7'},
 {kind:'ammo',title:'弹药补充',icon:'M3 7h18v13H3zM3 11h18M8 7V4h8v3M10 14h4'},
 {kind:'weapon',title:'武器装备',icon:'M12 2 3 6v6q1 6 9 10 8-4 9-10V6zM8 12l3 3 5-6'},
];

function card(entry:ShopEntry){
 const item=ITEMS[entry.id];
 const detail=item.ammo?'拾取后补充备弹':item.heal?`生命 +${item.heal} · 可堆叠`:item.note??'空弹匣 · 占一格';
 return `<button type="button" class="shop-product" data-buy="${entry.id}">
  <span class="shop-label"><strong>${entry.name}</strong><small>${detail}</small></span>
  <span class="shop-offer"><b>${entry.price} <small>金</small></b><span class="shop-action">购买</span></span>
 </button>`;
}

export interface ShopHost {
 coins():number;
 buy(entry:ShopEntry):boolean;
 quiz():void;
}

export function renderShop(shop:HTMLElement,host:ShopHost){
 const el=shop.querySelector<HTMLElement>('#shop-body')!;
 el.innerHTML=sections.map(section=>`<section class="shop-shelf" data-kind="${section.kind}">
  <h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${section.icon}"/></svg>${section.title}</h3>
  ${SHOP_ENTRIES.filter(entry=>entry.kind===section.kind).map(card).join('')}
 </section>`).join('');
 el.scrollTop=0;
 const wallet=shop.querySelector('.shop-wallet b')!;
 const status=shop.querySelector('.shop-status')!;
 const buttons=SHOP_ENTRIES.map(entry=>({
  entry,button:el.querySelector<HTMLButtonElement>(`[data-buy="${entry.id}"]`)!,
 }));
 // 原地更新价签，连购时保留列表滚动位置和键盘焦点。
 const refresh=(message:string)=>{
  const balance=host.coins();
  wallet.textContent=String(balance);
  status.textContent=message;
  for(const {entry,button} of buttons){
   button.disabled=entry.price>balance;
   button.querySelector('.shop-action')!.textContent=button.disabled?'金币不足':'购买';
  }
 };
 let purchased=0;
 for(const {entry,button} of buttons){
  button.onclick=()=>{
   if(!host.buy(entry)){refresh('购买失败，未扣金币');return;}
   purchased++;
   refresh(`${entry.name} 已落地　−${entry.price} 金　·　共购 ${purchased} 件`);
  };
 }
 shop.querySelector<HTMLButtonElement>('.shop-quiz')!.onclick=host.quiz;
 refresh('点击商品立即扣款，物品掉落在身边');
 return refresh;
}
