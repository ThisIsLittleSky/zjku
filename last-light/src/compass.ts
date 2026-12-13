const labels=['N','NE','E','SE','S','SW','W','NW'];
const degrees=180/Math.PI;
const span=180;
type Point={x:number;z:number};

export function headingDegrees(yaw:number){
 return ((-yaw*degrees)%360+360)%360;
}

/** 地图北方为 -Z，偏移角为正表示目标在画面右侧。 */
export function targetOffset(heading:number,eye:Point,target:Point){
 const dx=target.x-eye.x,dz=target.z-eye.z;
 if(dx*dx+dz*dz<.01)return 0;
 return (Math.atan2(dx,-dz)*degrees-heading+900)%360-180;
}

export class Compass {
 private tape=document.createElement('div');
 private mark=document.createElement('div');
 private readout=document.createElement('strong');
 private last=-1;
 constructor(root:HTMLElement){
  root.classList.add('compass');
  const viewport=document.createElement('div');
  viewport.className='compass-window';
  viewport.setAttribute('aria-hidden','true');
  this.tape.className='ticks';
  // 两端各多绘制半圈视野，跨过正北时刻度无缝衔接。
  for(let angle=-span/2;angle<=360+span/2;angle+=5){
   const tick=document.createElement('i');
   tick.style.left=50+100*angle/span+'%';
   if(angle%45===0)tick.textContent=labels[((angle+360)%360)/45];
   if(angle%15===0)tick.className='major';
   this.tape.append(tick);
  }
  viewport.append(this.tape);
  this.mark.className='compass-target';
  this.mark.hidden=true;
  this.mark.setAttribute('aria-label','任务方向');
  this.readout.id='heading';
  root.replaceChildren(viewport,this.mark,this.readout);
 }
 update(yaw:number,eye:Point,target?:Point){
  const heading=headingDegrees(yaw),rounded=Math.round(heading)%360;
  if(this.last!==heading){
   this.tape.style.transform='translateX('+(-100*heading/span)+'%)';
   const text=String(rounded).padStart(3,'0')+'° '+labels[Math.round(heading/45)%8];
   if(this.readout.textContent!==text)this.readout.textContent=text;
   this.last=heading;
  }
  if(!target){
   if(!this.mark.hidden)this.mark.hidden=true;
   return 0;
  }
  if(this.mark.hidden)this.mark.hidden=false;
  const offset=targetOffset(heading,eye,target);
  const x=offset/span*100;
  this.mark.style.transform='translateX('+Math.max(-46,Math.min(46,x))+'%)';
  this.mark.classList.toggle('left',x< -46);
  this.mark.classList.toggle('right',x>46);
  return offset;
 }
}
