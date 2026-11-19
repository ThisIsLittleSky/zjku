import test from 'node:test';
import assert from 'node:assert/strict';

test('shop entries all point at real weapons or items, and never at nothing', async () => {
 const {SHOP_ENTRIES}=await import('../src/campaign/shop.ts');
 const {WEAPONS}=await import('../src/state.ts');
 const {ITEMS}=await import('../src/campaign/inventory.ts');
 assert.ok(SHOP_ENTRIES.length>=8,'货架上不能只有三样');
 const seen=new Set<string>();
 for(const entry of SHOP_ENTRIES){
  assert.ok(entry.price>0,`${entry.name} 得卖钱`);
  assert.ok(!seen.has(entry.id),`${entry.id} 重复上架了`);
  seen.add(entry.id);
  if(entry.kind==='ammo'){
   assert.ok(entry.weapon&&entry.weapon in WEAPONS,`${entry.name} 的弹药对不上枪`);
   assert.ok((entry.n??0)>0,`${entry.name} 得给发数`);
  }else if(entry.kind==='weapon'){
   assert.ok(entry.weapon&&entry.weapon in WEAPONS,`${entry.name} 不是真枪`);
  }else if(entry.id==='cover'){
   // 折叠掩体是当场摆下去的，不进背包，所以没有 item
   assert.ok(entry.name.includes('掩体'));
  }else{
   assert.ok(entry.item&&ITEMS[entry.item],`${entry.name} 不是真物品`);
  }
 }
 // 最贵的必须贵过最便宜的，免得价签写反
 const prices=SHOP_ENTRIES.map(e=>e.price);
 assert.ok(Math.max(...prices)>Math.min(...prices)*4,'价格梯度太扁了');
});
