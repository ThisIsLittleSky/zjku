import {$} from '../ui.ts';

/** 录取通知书：正面 → 背面（每章批注）→ 收起。X 键三态。 */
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
  if(this.stage===2)this.render();
 }

 get open(){return this.stage>0;}

 /** 返回 true 表示按键被通知书吃掉了。 */
 cycle(){
  this.stage=this.stage>=2?0:this.stage+1;
  if(this.stage===0){$('journal').classList.add('hidden');return false;}
  $('journal').classList.remove('hidden');
  this.render();
  return true;
 }

 close(){
  if(this.stage===0)return;
  this.stage=0;$('journal').classList.add('hidden');
 }

 private render(){
  const back=this.stage===2;
  $('journal').classList.toggle('flipped',back);
  $('journal-name').textContent=this.name;
  $('journal-side-label').textContent=back?'背面 · 批注':'正面 · 录取通知';
  $('journal-hint').textContent=back?'X 收起':'X 翻到背面';
  if(back){
   $('journal-notes').innerHTML=this.notes.length?this.notes.map(n=>`<li><b>${String(n.chapter).padStart(2,'0')}</b><span>${escapeHtml(n.text)}</span><i class="stamp">明湖</i></li>`).join(''):'<li class="empty"><span>还没有人在这张纸上写字。</span></li>';
  }
 }
}

function escapeHtml(text:string){return text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));}
