import {$} from '../ui.ts';

/**
 * 录取通知书：四态循环 —— 取出（拿在手里）→ 正面 → 背面（每章批注）→ 收起。X 键推进。
 * stage 0 关闭，1 取出，2 正面，3 背面。
 */
export class Journal {
 stage=0;
 name='新生';
 private notes:{chapter:number;text:string}[]=[];
 private stamps=new Set<number>();

 setPlayerName(name:string){this.name=name.trim()||'新生';}

 setNotes(notes:{chapter:number;text:string}[]){
  this.notes=notes.slice();
  for(const n of notes)this.stamps.add(n.chapter);
 }

 addNote(chapter:number,text:string){
  if(this.notes.some(n=>n.chapter===chapter&&n.text===text))return;
  this.notes.push({chapter,text});this.stamps.add(chapter);
  if(this.stage>0)this.render();
 }

 get open(){return this.stage>=2;}
 /** 只把纸拿在手里、还没弹窗的那一态。 */
 get held(){return this.stage===1;}

 /** 返回 true 表示按键被通知书吃掉了。 */
 cycle(){
  this.stage=(this.stage+1)%4;
  if(this.stage<=1){this.reset();return this.stage===1;}
  $('journal').classList.remove('hidden');
  this.render();
  return true;
 }

 close(){
  if(this.stage===0)return;
  this.stage=0;this.reset();
 }

 /** 收起或只是拿在手里：隐藏遮罩并清掉翻面/持纸样式，避免下次带着上一轮的姿态。 */
 private reset(){
  $('journal').classList.add('hidden');
  $('journal').classList.remove('flipped','held');
 }

 private render(){
  const back=this.stage===3;
  $('journal').classList.toggle('held',false);
  $('journal').classList.toggle('flipped',back);
  $('journal-name').textContent=this.name;
  $('journal-side-label').textContent=back?'背面 · 批注':'正面 · 录取通知';
  $('journal-hint').textContent=back?'X 收起 · Esc 关闭':'X 翻到背面 · Esc 关闭';
  $('journal-notes').innerHTML=this.notes.length?this.notes.map(n=>`<li><b>${String(n.chapter).padStart(2,'0')}</b><span>${escapeHtml(n.text)}</span><i class="stamp">明湖</i></li>`).join(''):'<li class="empty"><span>还没有人在这张纸上写字。</span></li>';
 }
}

function escapeHtml(text:string){return text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));}
