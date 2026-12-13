import {$} from '../ui.ts';
import type {DialogueLine} from './types.ts';

/** 打字机对话框。不暂停世界，但吃掉 F / 空格 / 回车。 */
export class Dialogue {
 private lines:DialogueLine[]=[];
 readonly history:DialogueLine[]=[];
 private index=0;
 private shown=0;
 private hold=0;
 private onDone?:()=>void;

 get busy(){return this.lines.length>0;}

 say(lines:DialogueLine[],onDone?:()=>void){
  if(!lines.length){onDone?.();return;}
  this.lines=lines.slice();
  this.index=0;this.shown=0;this.hold=0;this.onDone=onDone;
  this.render();
  $('dialogue').classList.remove('hidden');
 }

 update(dt:number){
  if(!this.busy)return;
  const line=this.lines[this.index];
  const full=line.text.length;
  if(this.shown<full){
   this.hold+=dt;
   const speed=48;
   const add=Math.max(1,Math.floor(this.hold*speed));
   if(add>0){this.shown=Math.min(full,this.shown+add);this.hold=0;this.render();}
   return;
  }
  this.hold+=dt;
  // 不再自动翻页：一句一句按 F 看完，玩家自己控制节奏。
 }

 /** 返回 true 表示这次按键被对话吃掉了。 */
 advance(){
  if(!this.busy)return false;
  const line=this.lines[this.index];
  if(this.shown<line.text.length){this.shown=line.text.length;this.render();return true;}
  this.index++;this.shown=0;this.hold=0;
  if(this.index>=this.lines.length){this.close();return true;}
  this.render();
  return true;
 }

 close(){
  this.lines=[];this.index=0;this.shown=0;
  $('dialogue').classList.add('hidden');
  const done=this.onDone;this.onDone=undefined;done?.();
 }

 /** 直接丢弃当前台词，不触发回调：换章时用，避免旧台词的回调把新步骤推掉。 */
 cancel(){
  this.lines=[];this.index=0;this.shown=0;this.onDone=undefined;
  $('dialogue').classList.add('hidden');
 }

 private render(){
  const line=this.lines[this.index];
  if(!line)return;
  if(this.shown===0){
   this.history.push(line);
   if(this.history.length>100)this.history.shift();
   $('dialogue-who').dataset.avatar=line.who.slice(0,1);
  }
  $('dialogue-who').textContent=line.who;
  $('dialogue-who').className=`dlg-who tone-${line.tone??'npc'}`;
  $('dialogue-text').textContent=line.text.slice(0,this.shown);
  $('dialogue-next').classList.toggle('ready',this.shown>=line.text.length);
  $('dialogue-count').textContent=`${this.index+1}/${this.lines.length}`;
 }
}
