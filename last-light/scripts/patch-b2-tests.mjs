// 把两个受 B2 影响的单测更新到新语义：急救包/食物可叠加、QTE 回调带 ok。
import {readFileSync, writeFileSync} from 'node:fs';

const FILE = 'tests/campaign.test.ts';
let text = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');

const qteFrom = "startQte:(id,step,done)=>{log.push({kind:'qte',text:id});done();}";
if (!text.includes(qteFrom)) throw new Error('startQte 未命中');
text = text.replace(qteFrom, "startQte:(id,step,done)=>{log.push({kind:'qte',text:id});done(true);}");

const start = text.indexOf("test('inventory holds five items");
const end = text.indexOf("test('weapons carry their own slot");
if (start < 0 || end < 0) throw new Error('背包测试块未命中');

const replacement = `test('inventory stacks heals and food, keeps the letter and refuses overflow',()=>{
 const bag=new Inventory();
 bag.reset();
 assert.equal(SLOTS,5);
 assert.ok(bag.has('letter'));
 const kit=bag.add('medkit');
 assert.ok(kit>=0,'急救包应当放得进去');
 for(let i=0;i<3;i++)assert.equal(bag.add('medkit'),kit,'急救包应当叠在同一格');
 assert.equal(bag.countAt(kit),4,'叠了四个');
 const burger=bag.add('food-burger');
 assert.ok(burger>=0&&burger!==kit,'食物另占一格');
 assert.ok(bag.add('food-burger')>=0);
 assert.equal(bag.countAt(burger),2,'汉堡能叠');
 bag.add('flare');bag.add('lighter');
 assert.equal(bag.add('c4'),-1,'五格满了应当放不进去');
 assert.equal(bag.consume(kit),'medkit');
 assert.equal(bag.countAt(kit),3,'用掉一个只减数量');
 assert.equal(bag.removeAt(burger),'food-burger','丢东西丢掉整叠');
 assert.equal(bag.at(burger),null);
 assert.ok(bag.add('c4')>=0,'腾出来的格子要能用');
});

`;

text = text.slice(0, start) + replacement + text.slice(end);
writeFileSync(FILE, text.replace(/\n/g, '\r\n'), 'utf8');
console.log('tests/campaign.test.ts 已更新');
