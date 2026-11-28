import {LANDMARKS} from '../world.ts';
import {CENTER,COLORS,SITES,TEAM_COLORS,type Circle,type Site,type View} from './rules.ts';

const extent=540;
export function mapPoint(canvas:HTMLCanvasElement,event:MouseEvent){
  const rect=canvas.getBoundingClientRect();
  return {x:((event.clientX-rect.left)/rect.width-.5)*extent+CENTER.x,
    z:((event.clientY-rect.top)/rect.height-.5)*extent+CENTER.z};
}
export function drawMap(canvas:HTMLCanvasElement,view?:View,focus?:Site,options?:{heading?:number}){
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const side=canvas.width,k=side/extent;
  ctx.setTransform(k,0,0,k,side/2,side/2-CENTER.z*k);
  ctx.fillStyle='#132822';ctx.fillRect(-270,CENTER.z-270,540,540);
  ctx.strokeStyle='#244239';ctx.lineWidth=.6;ctx.beginPath();
  for(let n=-350;n<=350;n+=25){ctx.moveTo(n,-330);ctx.lineTo(n,215);ctx.moveTo(-270,n);ctx.lineTo(270,n);}ctx.stroke();
  ctx.strokeStyle='#506459';ctx.lineWidth=6;ctx.beginPath();
  for(const x of [-228,-112,112,228]){ctx.moveTo(x,-280);ctx.lineTo(x,166);}
  for(const z of [-280,-69,61,166]){ctx.moveTo(-228,z);ctx.lineTo(228,z);}ctx.stroke();
  for(const b of LANDMARKS){
    ctx.fillStyle=b.h?'#485b53':'#304b36';ctx.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
    ctx.strokeStyle='#76847a';ctx.lineWidth=.6;ctx.strokeRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
  }
  ctx.strokeStyle='#997967';ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(-169,-206,43,65,0,0,Math.PI*2);ctx.stroke();
  const sites=view?.theater?.sites??SITES;
  ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  for(const s of sites){
    ctx.beginPath();ctx.fillStyle=COLORS[s.grade];ctx.arc(s.x,s.z,7,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#152620';ctx.fillText(s.grade,s.x,s.z+.5);
  }
  ctx.font='9px sans-serif';ctx.lineWidth=2.6;
  for(const s of sites.filter(s=>s.grade==='S'||s.grade==='A'||s.grade==='B'||s===focus)){
    const left=s.grade==='S'&&s.x===36;ctx.textAlign=left?'right':'left';
    const x=s.x+(left?-9:9);
    ctx.strokeStyle='#162a22';ctx.strokeText(s.name,x,s.z);ctx.fillStyle='#eff2df';ctx.fillText(s.name,x,s.z);
  }
  function ring(c:Circle,color:string,dash:number[]){
    ctx!.beginPath();ctx!.setLineDash(dash);ctx!.strokeStyle=color;ctx!.lineWidth=2;
    ctx!.arc(c.x,c.z,c.r,0,Math.PI*2);ctx!.stroke();ctx!.setLineDash([]);
  }
  if(view?.phase==='prepare'&&view.theater){
    ring({x:CENTER.x,z:CENTER.z,r:view.theater.r},'#9ec4ff',[6,4]);
  }
  if(view?.zone){
    const c=view.zone.current;
    ctx.save();ctx.beginPath();ctx.rect(-270,CENTER.z-270,540,540);ctx.arc(c.x,c.z,c.r,0,Math.PI*2,true);
    ctx.fillStyle='#9c467a45';ctx.fill('evenodd');ctx.restore();
    ring(c,'#f2ebd4',[]);ring(view.zone.target,'#78e9b5',[5,4]);
    if(view.zone.finale){
      ctx.strokeStyle='#78e9b5';ctx.lineWidth=2;ctx.setLineDash([3,3]);
      ctx.beginPath();ctx.moveTo(c.x,c.z);ctx.lineTo(view.zone.target.x,view.zone.target.z);ctx.stroke();ctx.setLineDash([]);
    }
  }
  if(view){
    const me=view.players.find(p=>p.id===view.self)!;
    const heading=typeof options?.heading==='number'?options.heading:me.yaw;
    if(view.phase==='prepare'){
      for(const p of view.players)if(p.team===me.team&&p.pick){
        ring({...p.pick,r:p.id===me.id?11:8},p.id===me.id?'#fff':TEAM_COLORS[p.team],[]);
        ctx.fillStyle=TEAM_COLORS[p.team];ctx.font='8px sans-serif';ctx.textAlign='center';
        ctx.fillText(p.id===me.id?'你':p.name,p.pick.x,p.pick.z-14);
      }
    }
    for(const p of view.players)if(p.hp>0&&p.team===me.team&&(view.phase==='battle'||p===me)){
      if(p===me){
        ctx.save();ctx.translate(p.x,p.z);ctx.rotate(-heading);
        ctx.fillStyle='#edf5c3';ctx.strokeStyle='#143229';ctx.lineWidth=1.2;
        ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,5);ctx.lineTo(0,2);ctx.lineTo(-5,5);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.restore();
      }else{
        ctx.fillStyle=TEAM_COLORS[p.team];ctx.strokeStyle='#143229';ctx.lineWidth=1.5;
        ctx.beginPath();ctx.arc(p.x,p.z,4.5,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
    }
    for(const b of view.buildings){ctx.fillStyle='#e2cfaa';ctx.fillRect(b.x-2,b.z-2,4,4);}
    for(const ping of view.pings??[]){
      ctx.fillStyle=ping.danger?'#e88989':'#e6d28a';
      ctx.beginPath();ctx.moveTo(ping.x,ping.z-7);ctx.lineTo(ping.x+5,ping.z+3);ctx.lineTo(ping.x-5,ping.z+3);ctx.closePath();ctx.fill();
      ctx.fillStyle='#eff2df';ctx.font='8px sans-serif';ctx.textAlign='center';ctx.fillText(ping.label,ping.x,ping.z-12);
    }
    if(view.pick&&view.phase==='prepare')ring({...view.pick,r:11},'#fff',[]);
  }
  if(focus)ring({...focus,r:13},COLORS[focus.grade],[3,2]);
  ctx.textAlign='left';ctx.fillStyle='#d5e4d8';ctx.fillText('↑ 北',-257,CENTER.z-253);
}
