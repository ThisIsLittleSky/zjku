import './field-ui.css';

export type Gear={name:string;kind:'装备'|'补给'|'任务'|'工具'|'物资箱'|'弹药';detail:string;locked?:boolean};
type Nearby=Gear&{id:number};
type Loadout={
 slots:(Gear|null)[];near:Nearby[];hand:number;health:number;reserve:string;
};
type Actions={
 select:(index:number,quick:boolean)=>void;take:(id:number)=>void;
 swap:(from:number,to:number)=>void;drop:(index:number)=>void;close:()=>void;
};

const paths:Record<Gear['kind'],string>={
 '装备':'M4 8h24v17H4zM11 8V5h10v3M4 15h24M11 13v5m10-5v5',
 '补给':'M5 5h22v22H5zM16 10v12m-6-6h12',
 '任务':'M8 4h12l5 5v19H8zM19 4v6h6M12 15h9m-9 5h7',
 '工具':'M12 5a8 8 0 0 0-3 13L4 24l4 4 6-7a8 8 0 0 0 10-10l-6 5-4-4 5-6z',
 '物资箱':'M3 10l13-6 13 6v13l-13 6-13-6zM3 10l13 6 13-6M16 16v13M10 7l13 6v5',
 '弹药':'M6 7h5v18H6zM14 7h5v18h-5zM22 7h5v18h-5z',
};
function icon(kind:Gear['kind']){
 return `<svg aria-hidden="true" viewBox="0 0 32 32"><path d="${paths[kind]}"/></svg>`;
}
export function bindSlotWheel(read:()=>{slots:unknown[];hand:number;select:(slot:number)=>void;rotate?:(dir:1|-1)=>void}|undefined){
 let nextAt=0;
 window.addEventListener('wheel',event=>{
  if(!event.deltaY||event.ctrlKey||event.metaKey)return;
  const state=read();if(!state)return;
  event.preventDefault();
  if(performance.now()<nextAt)return;
  nextAt=performance.now()+100;
  const dir=event.deltaY>0?1:-1;
  if(state.rotate){state.rotate(dir);return;}
  const {slots,hand}=state;
  for(let step=1;step<=slots.length;step++){
   const index=((hand<0&&dir<0?0:hand)+dir*step+slots.length)%slots.length;
   if(slots[index]&&index!==hand){state.select(index);return;}
  }
 },{passive:false});
}
const itemKey=(i:number)=>(i+1)%10;
function tile(item:Gear|null,key:string,small:string){
 const button=document.createElement('button');
 button.type='button';button.className='kit-tile';
 button.innerHTML=`<kbd></kbd>${item?icon(item.kind):'<span class="kit-ghost">＋</span>'}<span><b></b><small></small></span>`;
 button.querySelector('kbd')!.textContent=key;
 button.querySelector('b')!.textContent=item?.name??'空位';
 button.querySelector('small')!.textContent=small;
 button.title=item?[item.kind,item.name,item.detail].join(' · '):'空位';
 return button;
}

/** Both modes keep their own gameplay state. The panel only dispatches requests. */
export class FieldPack {
 private data?:Loadout;
 private layout='';
 private zone:HTMLElement;
 private nearby:HTMLElement;
 private selected:HTMLElement;
 private message:HTMLElement;
 private grab=-1;
 private noteTimer=0;
 constructor(private host:HTMLElement,private actions:Actions,online=false){
  const gridId=online?'pack-grid':'inventory-grid';
  host.innerHTML=`<div class="kit-shell">
   <div class="kit-head"><div><small>明湖　/　${online?'生存赛':'单人战役'}</small><h2>物品管理</h2></div>
   <span>${online?'比赛继续计时':'已暂停'}</span><button type="button" class="kit-close">返回　<kbd>Tab</kbd></button></div>
   <main class="kit-columns">
    <section><h3>附近物资 <em></em></h3><div class="kit-near"></div></section>
    <section><h3>随身背包 <em></em></h3><div class="kit-meter"><i></i></div><div id="${gridId}"></div></section>
    <section><h3>当前装备</h3><div class="kit-current"></div><div class="kit-stats"></div></section>
   </main>
   <div class="kit-message" role="status"></div>
   <footer><span>左键　选中 / 拾取</span><span>右键　使用补给 / 装备</span><span>拖动　交换位置</span><span>G　丢弃当前格</span></footer>
  </div>`;
  this.zone=host.querySelector('#'+gridId)!;
  this.nearby=host.querySelector('.kit-near')!;
  this.selected=host.querySelector('.kit-current')!;
  this.message=host.querySelector('.kit-message')!;
  host.querySelector<HTMLButtonElement>('.kit-close')!.onclick=actions.close;
  host.addEventListener('dragend',()=>this.clearDrag());
  host.addEventListener('contextmenu',e=>e.preventDefault());
  this.nearby.ondragover=e=>{if(this.grab>=0)e.preventDefault();};
  this.nearby.ondrop=e=>{
   e.preventDefault();const from=this.grab;this.clearDrag();
   if(from>=0)this.drop(from);
  };
 }
 private clearDrag(){
  this.grab=-1;this.host.classList.remove('dragging');
  this.zone.querySelectorAll('.over').forEach(el=>el.classList.remove('over'));
 }
 notify(text:string){
  this.message.textContent=text;
  clearTimeout(this.noteTimer);
  this.noteTimer=window.setTimeout(()=>this.message.textContent='',2400);
 }
 private drop(i:number){
  const slot=this.data?.slots[i];
  if(!slot||slot.locked){this.notify(slot?'此物品不能丢弃':'当前格为空');return;}
  this.actions.drop(i);
 }
 key(e:KeyboardEvent){
  const i=/^Digit\d$/.test(e.code)?(Number(e.code.at(-1))+9)%10:-1;
  if(i>=0||['KeyF','KeyC','KeyG','Tab','Escape'].includes(e.code)){
   e.preventDefault();
   if(e.repeat||!this.data)return;
   if(e.code==='Tab'||e.code==='Escape'){this.actions.close();return;}
   if(e.code==='KeyG'){this.drop(this.data.hand);return;}
   if(i>=0){
    if(i<this.data.slots.length&&this.data.slots[i])this.actions.select(i,false);
    else this.notify('该位置没有物品');
   }else if(this.data.near.length)this.actions.take(this.data.near[0].id);
   else this.notify('附近没有可拾取物资');
  }
 }
 open(data:Loadout){
  this.layout='';this.message.textContent='';this.clearDrag();this.render(data);
 }
 render(data:Loadout){
  this.data=data;
  const {hand,slots,near}=data;
  this.host.querySelector('.kit-stats')!.textContent='生命　'+Math.ceil(data.health)+'\n'+data.reserve;
  const key=JSON.stringify([hand,slots,near]);
  if(this.grab>=0)return;
  if(this.layout===key)return;
  this.layout=key;
  const count=slots.filter(Boolean).length;
  const [nearCount,used]=Array.from(this.host.querySelectorAll('h3 em'));
  nearCount.textContent=String(near.length);
  used.textContent=(count===slots.length?'已满　':'')+count+' / '+slots.length;
  this.host.querySelector<HTMLElement>('.kit-meter i')!.style.width=count*100/slots.length+'%';
  this.nearby.replaceChildren(...near.map((item,i)=>{
   const b=tile(item,i?'＋':'F',item.detail);
   b.onclick=()=>this.actions.take(item.id);
   b.oncontextmenu=e=>{e.preventDefault();b.click();};return b;
  }));
  if(!near.length)this.nearby.textContent='附近没有可拾取物资';
  this.zone.replaceChildren(...slots.map((slot,i)=>{
   const b=tile(slot,String(itemKey(i)),slot?.detail??'');
   if(slot&&slot.name.match(/炸鸡|汉堡|薯条/)){
    b.querySelector('path')!.setAttribute('d','M4 15a12 9 0 0 1 24 0zM4 19h24M4 23h24l-3 4H7zM12 11l2-1m4 0 2 1');
   }
   b.dataset.slot=String(i);b.classList.toggle('vacant',!slot);
   b.setAttribute('aria-pressed',String(hand===i));b.draggable=!!slot;
   b.onclick=()=>{if(slot)this.actions.select(i,false);};
   b.oncontextmenu=e=>{e.preventDefault();if(slot)this.actions.select(i,true);};
   b.ondragstart=e=>{
    this.grab=i;e.dataTransfer?.setData('application/x-minghu',String(i));this.host.classList.add('dragging');
   };
   b.ondragover=e=>{if(this.grab>=0){e.preventDefault();b.classList.add('over');}};
   b.ondragleave=()=>b.classList.remove('over');
   b.ondrop=e=>{
    e.preventDefault();const from=this.grab;this.clearDrag();
    if(from>=0&&from!==i)this.actions.swap(from,i);
   };
   return b;
  }));
  const active=this.zone.children[hand] as HTMLElement|undefined;
  if(active&&this.zone.scrollHeight>this.zone.clientHeight)active.scrollIntoView({block:'nearest'});
  const current=slots[hand];
  this.selected.replaceChildren();
  if(!current){this.selected.textContent='空手 · 点击背包中的物品选中';return;}
  this.selected.innerHTML=`${icon(current.kind)}<small>第 ${itemKey(hand)} 格　/　${current.kind}</small><h4></h4><p></p>`;
  if(active)this.selected.querySelector('svg')!.replaceWith(active.querySelector('svg')!.cloneNode(true));
  this.selected.querySelector('h4')!.textContent=current.name;
  this.selected.querySelector('p')!.textContent=current.detail;
  if(current.kind==='补给'){
   const use=document.createElement('button');use.textContent='使用一个';
   use.onclick=()=>this.actions.select(hand,true);this.selected.append(use);
  }
  const drop=document.createElement('button');
  drop.textContent=current.locked?'不可丢弃':'丢弃整格　G';drop.disabled=!!current.locked;
  drop.onclick=()=>this.drop(hand);this.selected.append(drop);
 }
}

export function clockText(seconds:number){
 const n=Math.max(0,Math.floor(seconds));
 return [Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
}
export function renderReport(node:HTMLElement,stats:[string,string|number][]){
 const key=JSON.stringify(stats);if(node.dataset.report===key)return;
 node.dataset.report=key;
 node.replaceChildren(...stats.map(([label,value])=>{
  const box=document.createElement('div'),caption=document.createElement('small'),number=document.createElement('b');
  caption.textContent=label;number.textContent=String(value);box.append(caption,number);return box;
 }));
}
export class KnockoutFeed {
 private list=document.createElement('div');
 private banner=document.createElement('div');
 private timer=0;
 constructor(hud:HTMLElement){
  this.list.className='ko-feed';this.banner.className='ko-banner';
  this.banner.setAttribute('role','status');hud.append(this.list,this.banner);
 }
 reset(){this.list.replaceChildren();this.banner.replaceChildren();clearTimeout(this.timer);}
 show(target:string,method:string,total:number){
  const entry=document.createElement('div');
  entry.textContent=method+'　›　'+target;
  this.list.prepend(entry);
  if(this.list.children.length>3)this.list.lastElementChild?.remove();
  window.setTimeout(()=>entry.remove(),5000);
  const name=document.createElement('span'),score=document.createElement('strong');
  name.textContent='你淘汰了 '+target;score.textContent=total+' 淘汰';
  this.banner.replaceChildren(name,score);
  clearTimeout(this.timer);
  this.timer=window.setTimeout(()=>this.banner.replaceChildren(),2100);
 }
}
