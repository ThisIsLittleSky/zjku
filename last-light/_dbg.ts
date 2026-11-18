import {CHAPTERS,stepTotal,CHAPTER_COUNT} from './src/campaign/script.ts';
import {Inventory,SLOTS,ITEMS} from './src/campaign/inventory.ts';
console.log('chapters',CHAPTER_COUNT,'steps',stepTotal);
for(const c of CHAPTERS)console.log(c.index,c.id,c.steps.map(s=>s.kind+':'+s.id).join(' '));
const bag=new Inventory();bag.reset();console.log('reset',bag.items);
bag.clear();console.log('clear',bag.items);
console.log('add deagle ->',bag.add('deagle'),bag.items);
console.log('add burger ->',bag.add('burger'),bag.items);
