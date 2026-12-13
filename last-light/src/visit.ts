import {$} from './ui';
import type {Weather} from './state';
import type {WebGLRenderer, Scene, PerspectiveCamera, Object3D} from 'three';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

import {atSite,categories,nearestSite,routes,stops,type Point} from './tour-sites.ts';
import {distance,pathLength,WalkingMap} from './tour-path.ts';
import type RAPIER from '@dimforge/rapier3d-compat';

const select=(id:string)=>$<HTMLSelectElement>(id);
const input=(id:string)=>$<HTMLInputElement>(id);
const reference=(i:number)=>stops[i].reference?'周边参考 · '+stops[i].reference:'校园实景 · '+stops[i].name;
const options=(values:readonly string[])=>values.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('');
const number=(id:number)=>String(id+1).padStart(2,'0');
type Position=Point & {y:number};

export function bindTour(){
 const departure=select('departure');
 for(const category of categories){
  const group=document.createElement('optgroup');group.label=category;
  stops.forEach((s,i)=>{if(s.category===category)group.append(new Option(s.name,String(i)));});
  departure.append(group);
 }
 for(const id of ['climate','photo-weather'])select(id).innerHTML=select('weather').innerHTML;
 select('climate').value='sun';
 let idle=0;
 const wake=()=>{
  if(!$('hud').classList.contains('exploring'))return;
  $('hud').classList.remove('still');
  clearTimeout(idle);idle=window.setTimeout(()=>$('hud').classList.add('still'),5500);
 };
 window.addEventListener('mousemove',wake);
 window.addEventListener('keydown',wake);
}

export class TourGuide {
 readonly visited=new Set<number>();
 target=-1;
 selected=-1;
 route=0;
 private category=-1;
 private sequence=routes[0].ids;
 private arrived=-1;
 private nearby=-1;
 private spoken=-1;
 private until=0;
 private voice=true;
 private speech?:SpeechSynthesisUtterance;
 private walker?:WalkingMap;
 private lastPlan?:Point;
 private path:Point[]=[];
 private preview:Point[]=[];
 private preset='';
 constructor(){
  try{
   const list:unknown=JSON.parse(localStorage.getItem('minghu-visits')??'[]');
   if(Array.isArray(list))for(const i of list)if(Number.isInteger(i)&&stops[i])this.visited.add(i);
   this.voice=localStorage.getItem('minghu-voice')!=='off';
  }catch{}
 }
 reset(){
  this.stopSpeech();this.navigate(-1);
  this.arrived=this.selected=this.nearby=this.spoken=-1;this.until=0;
  this.preview=[];this.preset='';
  $('route').hidden=true;
 }
 stopSpeech(){
  if(this.speech){this.speech=undefined;window.speechSynthesis.cancel();}
 }
 private get supported(){return !!window.speechSynthesis&&!!window.SpeechSynthesisUtterance;}
 private speak(i:number){
  if(!this.supported)return;
  this.stopSpeech();
  const s=stops[i],speech=new SpeechSynthesisUtterance(s.name+'。'+s.note);
  this.speech=speech;speech.lang='zh-CN';speech.rate=.98;
  speech.volume=input('volume').valueAsNumber;
  speech.onend=()=>{if(this.speech===speech)this.speech=undefined;};
  speech.onerror=()=>{
   if(this.speech!==speech)return;
   this.speech=undefined;
   $('voice-message').textContent='语音暂不可用，请阅读站点介绍';
  };
  window.speechSynthesis.speak(speech);
 }
 navigate(i:number){
  this.target=i;this.path=[];this.lastPlan=undefined;this.preview=[];this.until=0;
  if(i>=0)this.selected=i;
  $('route').hidden=true;
 }
 private next(i:number){
  const index=this.sequence.indexOf(i);
  return index<0?this.sequence[0]:this.sequence[index+1]??-1;
 }
 get nextStop(){return this.arrived<0?-1:this.next(this.arrived);}
 private plan(world:RAPIER.World,p:Point,i:number){
  if(stops[i].altitude)return [stops[i]];
  this.walker??=new WalkingMap(world);
  return this.walker.path(p,stops[i]);
 }
 update(world:RAPIER.World,p:Position,yaw:number,flying:boolean){
  const route=$('route'),now=performance.now();
  const id=stops.findIndex(s=>atSite(s,p));
  if(id>=0){
   $('location').textContent=stops[id].name;
   if(!this.visited.has(id)){
    this.visited.add(id);
    try{localStorage.setItem('minghu-visits',JSON.stringify([...this.visited]));}catch{}
   }
   if(id===this.target||this.target<0&&id!==this.nearby){
    this.navigate(-1);this.arrived=this.selected=id;
    this.until=now+8500;
    if(this.voice&&this.spoken!==id)this.speak(id);
    this.spoken=id;
   }
  }
  this.nearby=id;
  if(this.target<0){
   route.hidden=now>=this.until;
   if(!route.hidden){
    const next=this.nextStop;
    route.textContent='✓ '+stops[this.arrived].name+'　'+(next<0?'路线已完成 · M 换路线':'N 下一站 · '+stops[next].name);
   }
   return;
  }
  route.hidden=false;
  const s=stops[this.target],air=flying||!!s.altitude;
  if(air){this.path=[s];this.lastPlan=undefined;}
  else{
   if(!this.lastPlan||distance(this.lastPlan,p)>7){
    this.path=this.plan(world,p,this.target);this.lastPlan={x:p.x,z:p.z};
   }
   while(this.path.length>1&&distance(p,this.path[0])<2.6&&this.walker?.clear(p,this.path[1]))this.path.shift();
  }
  const turn=this.path[0];
  if(!turn){route.textContent=s.name+'　请先回到开阔路面，或按 M 传送';return;}
  const angle=Math.round((Math.atan2(turn.x-p.x,p.z-turn.z)+yaw)*4/Math.PI);
  const dy=(s.altitude||1)-p.y;
  const hint=air?(s.altitude&&!flying?'双击空格飞行':Math.abs(dy)>(s.altitude?8:2)?(dy>0?'空格上升 ':'Ctrl 下降 ')+Math.round(Math.abs(dy))+' m':'飞行中')
   :this.path.length>1?Math.ceil(distance(p,turn))+' m 至路点':'即将到达';
  route.textContent='↑↗→↘↓↙←↖'[(angle%8+8)%8]+'　'+s.name+'　'+Math.round(pathLength(p,this.path))+' m　·　'+hint;
 }
 get mapIds(){return this.sequence.filter(i=>this.category<0||stops[i].category===categories[this.category]);}
 get line(){return this.preview;}
 show(world:RAPIER.World,p:Position,go:(i:number,walk:boolean,weather?:Weather)=>void,redraw:()=>void){
  const root=$('tour-list');
  root.innerHTML=`
   <div class="tour-head"><div><small>探索进度</small><strong id="tour-count"></strong></div>
    <label class="voice"><input type="checkbox" id="tour-voice">到站讲解</label></div>
   <div class="tour-pickers"><select aria-label="主题路线" id="itinerary">${options(routes.map(r=>r.name))}</select>
    <select aria-label="地点分类" id="tour-category"><option value="-1">全部分类</option>${options(categories)}</select></div>
   <div class="tour-body"><div id="stops"></div><article id="destination"></article></div>`;
  const voice=input('tour-voice');
  voice.checked=this.supported&&this.voice;voice.disabled=!this.supported;
  voice.onchange=()=>{
   this.voice=voice.checked;
   try{localStorage.setItem('minghu-voice',this.voice?'on':'off');}catch{}
   if(!this.voice)this.stopSpeech();else this.speak(this.selected);
  };
  const itinerary=select('itinerary'),category=select('tour-category');
  itinerary.value=String(this.route);
  const preview=(i:number)=>{
   this.selected=i;this.stopSpeech();
   const s=stops[i],next=this.next(i),walking=this.target===i;
   this.preview=this.plan(world,p,i);
   for(const b of Array.from($('stops').querySelectorAll('button')))b.setAttribute('aria-pressed',String(b.dataset.id===String(i)));
   const list=$('stops'),item=list.querySelector<HTMLElement>('[aria-pressed=true]');
   if(item)list.scrollTop=Math.max(0,item.offsetTop-(list.clientHeight-item.offsetHeight)/2);
   const info=s.altitude?'航拍高度 '+s.altitude+' m':this.preview.length?'步行约 '+Math.round(pathLength(p,this.preview))+' m':'暂未找到步行路线';
   $('destination').innerHTML=`
    <a href="/references/${s.photo}" target="_blank" rel="noopener"><img src="/references/${s.photo}" alt="${reference(i)}"><span>${reference(i)} ↗</span></a>
    <div class="tour-meta">${s.category}　/　${info}</div>
    <h3>${s.name}</h3><p>${s.note}</p>
    <div class="tour-tools"><button id="listen" ${this.supported?'':'disabled'}>▶ 试听</button>
     <select id="tour-preset" aria-label="传送取景天气"><option value="">保留天气</option><option value="sun">晴天取景</option><option value="sunset">黄昏取景</option><option value="snow">雪景取景</option></select></div>
    <small id="voice-message" role="status">${this.supported?'':'当前浏览器仅支持文字介绍'}</small>
    <div class="tour-actions"><button class="secondary" id="walk">${walking?'结束导航':s.altitude?'飞行指引':'步行指引'}</button><button id="warp" class="primary">传送取景</button></div>
    <button id="next-stop" ${next<0?'disabled':''}>${next<0?'已是路线最后一站':'下一站　'+stops[next].name+'　→'}</button>`;
   select('tour-preset').value=this.preset;
   select('tour-preset').onchange=()=>this.preset=select('tour-preset').value;
   $('listen').onclick=()=>this.speak(i);
   $('walk').onclick=()=>go(i,true);
   $('warp').onclick=()=>go(i,false,this.preset as Weather||undefined);
   $('next-stop').onclick=()=>{if(next>=0){this.category=-1;render(next);}};
   redraw();
  };
  const render=(preferred:number)=>{
   this.sequence=routes[this.route].ids;
   category.value=String(this.category);
   for(const opt of Array.from(category.options))opt.disabled=opt.value!=='-1'&&!this.sequence.some(i=>stops[i].category===categories[Number(opt.value)]);
   const visible=this.mapIds;
   $('tour-count').textContent=this.visited.size+' / '+stops.length+'　·　当前 '+visible.filter(i=>this.visited.has(i)).length+' / '+visible.length;
   $('stops').replaceChildren();
   for(const i of visible){
    const button=document.createElement('button');
    button.dataset.id=String(i);
    button.innerHTML='<b>'+number(i)+'</b>'+stops[i].name+(this.visited.has(i)?'<i>✓</i>':'');
    button.onclick=()=>preview(i);$('stops').append(button);
   }
   preview(visible.includes(preferred)?preferred:visible.find(i=>!this.visited.has(i))??visible[0]);
  };
  itinerary.onchange=()=>{this.route=Number(itinerary.value);this.category=-1;render(-1);};
  category.onchange=()=>{this.category=Number(category.value);render(-1);};
  if(this.target>=0&&!this.mapIds.includes(this.target)){
   this.category=-1;if(!this.sequence.includes(this.target))this.route=0;
  }
  render(this.target>=0?this.target:this.selected);
 }
}

export class Studio {
 private pipeline?:EffectComposer;
 private bokeh?:BokehPass;
 private draw(){
  const {renderer,scene,camera}=this;
  if(!input('blur').valueAsNumber){renderer.render(scene,camera);return;}
  if(!this.pipeline){
   this.pipeline=new EffectComposer(renderer);this.pipeline.setPixelRatio(1);
   this.bokeh=new BokehPass(scene,camera,{focus:32,aperture:.001,maxblur:.01});
   this.pipeline.addPass(new RenderPass(scene,camera));
   this.pipeline.addPass(this.bokeh);
   this.pipeline.addPass(new OutputPass());
  }
  const uniforms=this.bokeh!.materialBokeh.uniforms;
  uniforms.focus.value=input('focus').valueAsNumber;
  uniforms.maxblur.value=input('blur').valueAsNumber*.0015;
  uniforms.aspect.value=camera.aspect;
  this.pipeline.setSize(renderer.domElement.width,renderer.domElement.height);
  this.pipeline.render();
 }
 constructor(private renderer:WebGLRenderer,private scene:Scene,private camera:PerspectiveCamera){}
 open(weather:Weather,change:(weather:Weather,hour:number)=>void,avatar:Object3D|undefined,done:()=>void){
  const {renderer,camera}=this, canvas=renderer.domElement, dialog=$<HTMLDialogElement>('studio');
  const position=camera.position.clone(),rotation=camera.rotation.clone(),fov=camera.fov,visible=avatar?.visible;
  if(avatar)avatar.visible=false;
  input('zoom').value=String(fov);
  select('photo-weather').value=weather;
  select('hour').value='0';
  $('comparison').hidden=true;
  $('compare').textContent='实景对照';
  $('compare').onclick=()=>{
   const site=nearestSite(camera.position);
   $<HTMLImageElement>('original').src='/references/'+site.photo;
   $('compare-name').textContent=reference(stops.indexOf(site));
   $('comparison').hidden=!$('comparison').hidden;
   $('compare').textContent=$('comparison').hidden?'实景对照':'收起对照';
  };
  dialog.onkeydown=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   const amount=e.shiftKey?2:.4;
   if(e.code==='KeyW'||e.code==='KeyS')camera.translateZ(e.code==='KeyW'?-amount:amount);
   if(e.code==='KeyA'||e.code==='KeyD')camera.translateX(e.code==='KeyA'?-amount:amount);
  };
  document.body.classList.add('shooting');
  dialog.showModal();
  const update=()=>{
   canvas.style.filter='brightness('+input('light').value+') '+select('filter').value;
   camera.fov=input('zoom').valueAsNumber;
   camera.updateProjectionMatrix();
  };
  const nearby=nearestSite(position);
  $('reframe').textContent='恢复机位 · '+nearby.name;
  $('reframe').onclick=()=>{
   camera.position.set(nearby.x,nearby.altitude?nearby.altitude+.72:1.8,nearby.z);
   camera.rotation.set(nearby.pitch,nearby.yaw,0,'YXZ');
   input('zoom').valueAsNumber=nearby.altitude?68:76;
   update();
   if(!$('comparison').hidden){$('comparison').hidden=true;$('compare').click();}
  };
  dialog.oninput=update;
  select('hour').onchange=select('photo-weather').onchange=()=>change(select('photo-weather').value as Weather,Number(select('hour').value));
  dialog.onpointermove=e=>{
   if(e.target!==dialog||!(e.buttons&1))return;
   camera.rotation.y-=e.movementX*.003;
   camera.rotation.x=Math.max(-1.53,Math.min(1.53,camera.rotation.x-e.movementY*.003));
  };
  dialog.onwheel=e=>{
   if(e.target!==dialog)return;
   input('zoom').valueAsNumber+=Math.sign(e.deltaY)*3;update();
  };
  update();
  $('snap').onclick=()=>{
   const ratio=renderer.getPixelRatio(),w=innerWidth,h=innerHeight;
   try{
    const scale=1920/Math.max(w,h);
    renderer.setPixelRatio(scale);
    renderer.setSize(w,h,false);
    this.draw();
    const output=document.createElement('canvas');
    output.width=canvas.width;output.height=canvas.height;
    const ctx=output.getContext('2d')!;
    ctx.filter=canvas.style.filter;ctx.drawImage(canvas,0,0);
    const link=document.createElement('a');
    link.download='明湖-'+Date.now()+'.png';link.href=output.toDataURL();link.click();
   }finally{renderer.setPixelRatio(ratio);renderer.setSize(w,h);}
  };
  dialog.onclose=()=>{
   if(select('hour').value!=='0')change(select('photo-weather').value as Weather,0);
   camera.position.copy(position);
   camera.rotation.copy(rotation);camera.fov=fov;camera.updateProjectionMatrix();
   if(avatar)avatar.visible=!!visible;
   canvas.style.filter='';
   document.body.classList.remove('shooting');
   this.pipeline?.passes.forEach(p=>p.dispose());
   this.pipeline?.dispose();this.pipeline=undefined;this.bokeh=undefined;
   done();
  };
 }
 render(){this.draw();}
}
