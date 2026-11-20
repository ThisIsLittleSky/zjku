// 加几个 QA 钩子，方便探针检查五格背包与金色金币。
import {readFileSync, writeFileSync} from 'node:fs';

const FILE = 'src/main.ts';
let text = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const anchor = 'qteKey:(code:string,down=true)=>{this.activeQte?.onKey(code,down);},';
if (!text.includes(anchor)) throw new Error('anchor miss');
const add =
  'bagInfo:()=>({items:this.bag.items,counts:this.bag.items.map((_,i)=>this.bag.countAt(i)),hud:[...document.querySelectorAll("#slot-bar .slot")].map(el=>el.textContent)}),' +
  'grant:(id:ItemId)=>this.grantItem(id),' +
  'useSlot:(i:number)=>{this.selectSlot(i);return this.bag.items;},' +
  'healInfo:()=>({health:this.health,medkits:this.medkits}),';
text = text.replace(anchor, anchor + add);
writeFileSync(FILE, text.replace(/\n/g, '\r\n'), 'utf8');
console.log('qa hooks ok');
