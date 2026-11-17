from pathlib import Path
import re
root=Path(__file__).resolve().parent.parent
state=root/'src/state.ts'
s=state.read_text(encoding='utf-8')
s=s[:s.index('export const QUESTS')].replace("'mission'", "'campaign'")
s+='''export const OBJECTIVES=[
 {id:'rally',name:'南门集结',site:'南门内侧',x:22,z:150,description:'抵达集结点，按 E 与支援小队确认行动。',count:0},
 {id:'avenue',name:'清理中央道路',site:'知行楼北侧路口',x:0,z:61,description:'击退中央道路的敌方小队，确认路口安全。',count:8},
 {id:'comms',name:'夺取通信设施',site:'中央广场',x:-17,z:-54,description:'消灭守军，靠近终端按住 E 三秒恢复通信。',count:12},
 {id:'mingde',name:'突破明德楼防线',site:'明德楼前广场',x:-22,z:-111,description:'清理最后一道防线，按住 E 三秒确认战役完成。',count:14},
] as const;
export function objectiveReady(stage:number,remaining:number,distance:number){return stage>=0&&stage<OBJECTIVES.length&&remaining===0&&distance<=5;}
export interface SaveData {version:2;mode:Mode;elapsed:number;stage:number;health:number;kills:number;medkits:number;looted:string[];unitHealth:number[];ammo:Record<string,number>;reserve:Record<string,number>;weapon:WeaponId;position:{x:number;y:number;z:number};yaw:number;pitch:number;weather:Weather;}
export function isSave(value:unknown):value is SaveData {
 if(!value||typeof value!=='object')return false;const s=value as SaveData;
 return s.version===2&&['campaign','explore'].includes(s.mode)&&Number.isFinite(s.elapsed)&&s.elapsed>=0&&Number.isInteger(s.stage)&&s.stage>=0&&s.stage<4&&Number.isFinite(s.health)&&s.health>0&&s.health<=100&&Number.isInteger(s.kills)&&s.kills>=0&&Number.isInteger(s.medkits)&&s.medkits>=0&&Array.isArray(s.looted)&&s.looted.every(id=>/^supply\\d+$/.test(id))&&Array.isArray(s.unitHealth)&&s.unitHealth.length===38&&s.unitHealth.every(h=>Number.isFinite(h)&&h>=0&&h<=100)&&!!s.ammo&&!!s.reserve&&['deagle','ak','bow'].every(id=>Number.isInteger(s.ammo[id])&&s.ammo[id]>=0&&s.ammo[id]<=WEAPONS[id as WeaponId].capacity&&Number.isInteger(s.reserve[id])&&s.reserve[id]>=0)&&Object.hasOwn(WEAPONS,s.weapon)&&!!s.position&&[s.position.x,s.position.y,s.position.z,s.yaw,s.pitch].every(Number.isFinite)&&Math.abs(s.position.x)<235&&s.position.z>-310&&s.position.z<271&&s.position.y>=0&&s.position.y<60&&['sun','overcast','snow','sunset'].includes(s.weather);
}
'''
state.write_text(s,encoding='utf-8')
p=root/'src/main.ts';s=p.read_text(encoding='utf-8')
s=s.replace("import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';", "import {Cinematic} from './cinematic';")
s=s.replace('QUESTS,EXTRACTION,WEAPONS,coldTemperature,canExtract,isSave','OBJECTIVES,WEAPONS,objectiveReady,isSave')
s=s.replace("'mission'","'campaign'").replace('mode-mission','mode-campaign').replace('minghu-last-light-v1','minghu-campaign-v2')
s=s.replace('rotors:THREE.Mesh[];', 'rotors:THREE.Mesh[];stage:number;ally:boolean;')
s=s.replace('elapsed=0;dayLength=1440;health=100;warmth=100;energy=100;stamina=100;kills=0;medkits=2;collected=new Set<string>();','elapsed=0;stage=0;health=100;stamina=100;kills=0;medkits=3;collected=new Set<string>();cinematic:Cinematic;')
s=s.replace("requestedWeather:Weather='sun'", "requestedWeather:Weather='sunset'")
s=s.replace('this.scene.add(this.sun.target);','this.scene.add(this.sun.target);this.sun.shadow.camera.updateProjectionMatrix();')
a=s.index('  const pmrem=');b=s.index('  this.bindUI();',a)
s=s[:a]+'  this.cinematic=new Cinematic(this.renderer,this.scene,this.camera);\n'+s[b:]
s=s.replace('this.buildExtraction();','')
def method(name,text):
 global s
 match=re.search(r'^ (?:async )?'+re.escape(name)+r'\(',s,re.M)
 if not match: raise ValueError(name)
 following=re.search(r'^ (?:async )?[A-Za-z]\w*\(',s[match.end():],re.M)
 end=match.end()+following.start() if following else s.index('\n}',match.end())
 s=s[:match.start()]+text.strip('\n')+'\n'+s[end:]

start=s.index('  const choose=');end=s.index("  $('mode-campaign')",start)
s=s[:start]+'''  const choose=(mode:Mode)=>{this.selectedMode=mode;for(const m of ['campaign','explore']){$(`mode-${m}`).classList.toggle('active',m===mode);$(`mode-${m}`).setAttribute('aria-selected',String(m===mode));}$('mode-desc').innerHTML=mode==='campaign'?'目标推进 · 小队支援 · 校园大战场<br>南门集结 → 中央道路 → 通信设施 → 明德楼':'纯校园漫游 · 无武器 · 无任务<br>自由行走，观察建筑，选择天气与光照。';};
'''+s[end:]
a=s.index("  $('weather').onchange=");b=s.index("  $('sensitivity')",a)
s=s[:a]+"  $('weather').onchange=()=>{this.requestedWeather=($('weather') as HTMLSelectElement).value as Weather;this.setWeather(this.requestedWeather);};\n"+s[b:]
s=s.replace("  $('day-length').onchange=()=>choose(this.selectedMode);",'')
s=s.replace('if(!this.active||this.paused||!this.locked)return;',"if(this.mode==='explore'||!this.active||this.paused||!this.locked)return;")
s=s.replace('this.renderer.setSize(innerWidth,innerHeight);});','this.renderer.setSize(innerWidth,innerHeight);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());});')
s=s.replace("if(e.code==='Tab'){", "if(e.code==='Tab'&&this.mode==='campaign'){")
s=s.replace("  if(/^Digit[1-6]$/.test(e.code))", "  if(this.mode==='explore'){if(e.code==='KeyP')$('hud').classList.toggle('photo-hidden');if(e.code==='Space'&&this.controller.computedGrounded())this.vy=7;return;}\n  if(/^Digit[1-6]$/.test(e.code))")
s=s.replace("if(e.code==='KeyT')this.waitForCold();",'')
method('start',''' start(load:boolean){
  if(!this.ready)return;let data:SaveData|undefined;
  if(load){try{const v=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(!isSave(v))throw Error();data=v;}catch{this.toast('存档不可用，请重新开始。');return;}}
  this.mode=data?.mode??this.selectedMode;this.stage=data?.stage??0;this.elapsed=data?.elapsed??0;this.health=data?.health??100;this.kills=data?.kills??0;this.medkits=data?.medkits??3;this.collected=new Set(data?.looted??[]);this.weapon=data?.weapon??'ak';this.ammo=data?.ammo??{deagle:7,ak:30,bow:1};this.reserve=data?.reserve??{deagle:84,ak:240,bow:30};this.stamina=100;
  const position=data?.position??{x:22,y:1,z:194};this.player.setTranslation(position,true);this.player.setNextKinematicTranslation(position);this.yaw=data?.yaw??0;this.pitch=data?.pitch??0;this.vy=0;this.speed.set(0,0,0);this.keys.clear();this.boardSpeed=0;this.extractHold=0;this.shotCooldown=0;this.reloadTime=0;this.autosaveTime=0;this.accumulator=0;this.finished=false;this.active=true;this.damageOpacity=0;
  for(const l of this.loot){l.collected=this.collected.has(l.id);l.mesh.visible=this.mode==='campaign'&&!l.collected;}
  this.drones.forEach((d,i)=>{d.health=data?.unitHealth[i]??100;d.mesh.position.copy(d.home);d.mesh.visible=this.mode==='campaign'&&d.health>0&&(d.ally||d.stage===this.stage);d.cooldown=2;});
  for(const e of [...this.effects,...this.arrows])this.scene.remove(e.mesh);this.effects=[];this.arrows=[];
  this.equipment.build(this.weapon);this.equipment.root.visible=this.mode==='campaign';this.setWeather(data?.weather??this.requestedWeather);$('menu').classList.add('hidden');$('hud').classList.remove('hidden','photo-hidden');$('hud').classList.toggle('exploring',this.mode==='explore');$('ending').classList.add('hidden');$('mode-label').textContent=this.mode==='campaign'?'CAMPAIGN / 明湖行动':'CAMPUS WALK / 纯漫游';this.sound.init();this.updateHUD();this.resume();
  if(this.mode==='campaign')this.toast('明湖行动：到南门内侧集结，与支援小队会合。');
 }
''')
method('openMap',''' openMap(){this.pause(false);$('map').classList.remove('hidden');$('map').classList.toggle('explore-map',this.mode==='explore');updateMissionList(this.stage);this.drawMap($<HTMLCanvasElement>('full-map'),true);$('map-status').textContent=this.mode==='explore'?'校园导览 · 上北下南 · Esc 返回':`行动阶段 ${this.stage+1}/4 · 击败敌军 ${this.kills}`;}
''')
method('openInventory',''' openInventory(){if(this.mode==='explore')return;this.pause(false);$('inventory').classList.remove('hidden');$('inventory-grid').innerHTML=ids.map((id,i)=>`<div class="inventory-item">${i+1} / ${WEAPONS[id].name}<small>${WEAPONS[id].capacity?`${this.ammo[id]} / ${this.reserve[id]} AMMO`:'近战装备'}</small></div>`).join('');$('supplies').textContent=`急救包 × ${this.medkits} · E 使用战地补给箱，H 使用急救包。`;}
''')
method('save',''' save(notify=true){if(!this.active||this.finished)return;const p=this.player.translation();const data:SaveData={version:2,mode:this.mode,elapsed:this.elapsed,stage:this.stage,health:this.health,kills:this.kills,medkits:this.medkits,looted:[...this.collected],unitHealth:this.drones.map(d=>Math.max(0,d.health)),ammo:{...this.ammo},reserve:{...this.reserve},weapon:this.weapon,position:{x:p.x,y:p.y,z:p.z},yaw:this.yaw,pitch:this.pitch,weather:this.weather};try{localStorage.setItem(SAVE_KEY,JSON.stringify(data));if(notify)this.toast(this.mode==='explore'?'游览位置已保存。':'战役进度已保存。');}catch{if(notify)this.toast('无法保存到当前浏览器。');}}
''')
s=s.replace('this.sun.shadow.mapSize.set(size,size);','this.sun.shadow.mapSize.set(size,size);this.cinematic.quality(q);this.cinematic.resize(innerWidth,innerHeight,this.renderer.getPixelRatio());')
a=s.index('const values={sun:');b=s.index('[weather];',a)+len('[weather];')
s=s[:a]+'''const values={sun:{elev:42,az:250,turb:2.5,fog:'#b7c5cf',density:.0009,sun:'#fff2dd',power:3.5,sky:'#a3c3e2',ambient:.7},overcast:{elev:35,az:150,turb:15,fog:'#b4c3c6',density:.0023,sun:'#dce7e6',power:.6,sky:'#cbd4d4',ambient:1.15},snow:{elev:20,az:160,turb:20,fog:'#b8cbd2',density:.006,sun:'#d7e7ef',power:.6,sky:'#c4dbe5',ambient:1.2},sunset:{elev:8,az:275,turb:4,fog:'#c8a083',density:.0023,sun:'#ffb365',power:4.6,sky:'#889cbd',ambient:.42}}[weather];'''+s[b:]
s=s.replace("u.rayleigh.value=weather==='sunset'?2.6:weather==='sun'?2.2:.5", "u.rayleigh.value=weather==='sunset'?3.5:weather==='sun'?2.8:.5")
s=s.replace('fog.density=values.density;','fog.density=values.density;this.renderer.toneMappingExposure=weather===\'sunset\'?.85:.8;this.cinematic.weather(weather,this.sky,this.scene);')
s=s.replace("  QUESTS.forEach(q=>make(q.id,q.name,q.x,q.z));",'  ')
s=s.replace("this.loot.push({mesh:group,id,name,collected:false});","group.visible=false;this.loot.push({mesh:group,id,name,collected:false});")
method('buildDrones',''' buildDrones(){
  const armor=new THREE.MeshStandardMaterial({color:'#58615a',roughness:.65,metalness:.3}),black=new THREE.MeshStandardMaterial({color:'#25322f',roughness:.6}),tan=new THREE.MeshStandardMaterial({color:'#898776',roughness:.85});
  const configs:{x:number;z:number;stage:number;ally:boolean}[]=[];
  for(let i=0;i<4;i++)configs.push({x:18+i*2,z:156,stage:0,ally:true});
  for(let stage=1;stage<4;stage++){const q=OBJECTIVES[stage];for(let i=0;i<q.count;i++)configs.push({x:stage===1?-38+(i%8)*11:stage===2?-48+(i%8)*13:-65+(i%8)*12,z:q.z+(Math.floor(i/8)*11)+(i%2?5:12),stage,ally:false});}
  for(let i=0;i<configs.length;i++){const cfg=configs[i],g=new THREE.Group(),legs:THREE.Mesh[]=[];const badge=new THREE.MeshBasicMaterial({color:cfg.ally?'#70c9d4':'#cd8064'});
   const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:THREE.Material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);g.add(mesh);return mesh;};
   box(0,1.13,0,.47,.58,.29,armor);box(0,1.16,.18,.36,.36,.12,tan);box(0,.81,0,.4,.2,.26,black);box(0,1.17,-.22,.36,.47,.19,tan);
   const head=new THREE.Mesh(new THREE.SphereGeometry(.18,12,10),armor);head.scale.set(1,1.1,.93);head.position.y=1.65;g.add(head);box(0,1.65,.16,.26,.08,.055,black);box(0,1.78,0,.29,.07,.28,armor);box(0,1.4,.164,.12,.045,.03,badge);
   for(const side of [-1,1]){const leg=box(side*.13,.46,0,.17,.65,.18,tan);legs.push(leg);box(side*.13,.12,.04,.19,.18,.29,black);const arm=box(side*.3,1.14,.07,.16,.46,.17,armor);arm.rotation.x=-.6;box(side*.25,.98,.25,.12,.14,.16,black);}
   box(.15,1.09,.39,.09,.12,.55,black);box(.15,1.1,.73,.045,.045,.2,black);
   g.position.set(cfg.x,0,cfg.z);g.visible=false;g.traverse(o=>{o.castShadow=true;o.receiveShadow=true;o.userData.drone=i;});this.scene.add(g);this.drones.push({mesh:g,health:100,home:g.position.clone(),cooldown:1,phase:i*1.7,rotors:legs,stage:cfg.stage,ally:cfg.ally});
  }
 }
''')
method('buildExtraction',''' remaining(){return this.drones.filter(d=>!d.ally&&d.stage===this.stage&&d.health>0).length;}
''')
s=s.replace('if(this.weapon===id)return;',"if(this.mode==='explore'||this.weapon===id)return;")
s=s.replace('reload(){const w=',"reload(){if(this.mode==='explore')return;const w=")
s=s.replace('if(this.paused||!this.active||this.finished||this.shotCooldown',"if(this.mode==='explore'||this.paused||!this.active||this.finished||this.shotCooldown")
s=s.replace('const d=this.drones[index];d.health-=damage;','const d=this.drones[index];if(d.ally)return true;d.health-=damage;')
s=s.replace('巡逻机器人已解除','敌方单位已击败').replace('拾获机器人物资','战地补给').replace('应急补给箱','战地补给箱')
s=s.replace('closestLoot(){const p=',"closestLoot(){if(this.mode==='explore')return undefined;const p=")
method('interact',''' interact(){if(this.mode==='explore')return;const q=OBJECTIVES[this.stage],p=this.player.translation();if(this.stage===0&&Math.hypot(p.x-q.x,p.z-q.z)<=5){this.advance();return;}const l=this.closestLoot();if(!l)return;l.collected=true;l.mesh.visible=false;this.collected.add(l.id);this.reserve.deagle+=28;this.reserve.ak+=90;this.reserve.bow+=8;this.medkits+=2;this.sound.tone(660,.16,.15,880);this.toast('补给完成：弹药与急救包');this.save(false);}
''')
s=s.replace('heal(){if(this.medkits',"heal(){if(this.mode==='explore')return;if(this.medkits")
method('waitForCold',''' advance(){if(this.mode!=='campaign')return;if(this.stage===3){this.end(true);return;}this.stage++;this.extractHold=0;this.health=Math.min(100,this.health+35);this.reserve.ak+=90;this.medkits++;for(const d of this.drones){if(d.ally){d.health=100;d.mesh.visible=true;}else d.mesh.visible=d.stage===this.stage&&d.health>0;}this.toast(`行动更新：${OBJECTIVES[this.stage].name} · 战地补给已补充`);this.sound.tone(460,.3,.15,740);this.save(false);}
''')
method('updateDrones',''' updateDrones(dt:number){
  if(this.mode==='explore')return;const live=this.drones.filter(d=>d.mesh.visible&&d.health>0),goal=OBJECTIVES[this.stage];
  for(const d of live){d.cooldown-=dt;const origin=d.mesh.position.clone().add(new THREE.Vector3(0,1.4,0));let target:Drone|undefined;let targetPosition=this.camera.position;let distance=d.ally?Infinity:origin.distanceTo(targetPosition);
   for(const other of live){if(other.ally===d.ally)continue;const dist=d.mesh.position.distanceTo(other.mesh.position);if(dist<distance){distance=dist;target=other;targetPosition=other.mesh.position.clone().add(new THREE.Vector3(0,1.3,0));}}
   let sees=false;if(distance<65){this.ray.set(origin,targetPosition.clone().sub(origin).normalize());this.ray.far=distance;sees=this.ray.intersectObjects(this.campus.solids,false).length===0;}
   let destination:THREE.Vector3;if(sees)destination=targetPosition.clone();else if(d.ally)destination=new THREE.Vector3(this.camera.position.x+(d.phase%4-2)*2,0,this.camera.position.z-7);else destination=d.home.clone().add(new THREE.Vector3(Math.sin(this.simTime*.35+d.phase)*5,0,Math.cos(this.simTime*.3+d.phase)*3));
   const delta=destination.clone().sub(d.mesh.position).setY(0),moving=delta.length()>(sees?12:3);if(moving){const dir=delta.normalize();this.ray.set(origin,dir);this.ray.far=2;const blocked=this.ray.intersectObjects(this.campus.solids,false).length>0;if(blocked)dir.set(-dir.z,0,dir.x);this.ray.set(origin,dir);if(!this.ray.intersectObjects(this.campus.solids,false).length)d.mesh.position.addScaledVector(dir,dt*(d.ally?3.6:2.2));}
   d.mesh.lookAt(destination.x,0,destination.z);d.rotors.forEach((leg,i)=>leg.rotation.x=moving?Math.sin(this.simTime*9+d.phase+i*Math.PI)*.45:0);
   if(sees&&distance<58&&d.cooldown<=0){d.cooldown=(d.ally?.6:1.2)+Math.random()*.8;this.tracer(origin,targetPosition.clone(),'#e4b37a',.09);if(target){target.health-=d.ally?9:6;if(target.health<=0){target.mesh.visible=false;for(let j=0;j<3;j++)this.debris(target.mesh.position.clone().add(new THREE.Vector3(0,1,0)));}}else if(!d.ally&&Math.random()>.55){this.health-=4;this.damageOpacity=.35;}if(distance<25)this.sound.tone(110,.045,.025,55);}
  }
 }
''')
s=s.replace('this.stamina=THREE.MathUtils.clamp(this.stamina+dt*(sprint?-14:20),0,100);',"this.stamina=this.mode==='explore'?100:THREE.MathUtils.clamp(this.stamina+dt*(sprint?-14:20),0,100);")
s=s.replace("const boarding=this.weapon==='board'", "const boarding=this.mode==='campaign'&&this.weapon==='board'")
a=s.index("  if(this.mode==='campaign'){",s.index(' update(dt:'));b=s.index('  this.shotCooldown=',a)
s=s[:a]+'''  if(this.mode==='campaign'){
   this.elapsed+=dt;this.updateDrones(dt);const p=this.player.translation(),q=OBJECTIVES[this.stage],distance=Math.hypot(p.x-q.x,p.z-q.z);
   if(this.stage>0&&objectiveReady(this.stage,this.remaining(),distance)&&this.keys.has('KeyE')){this.extractHold+=dt;if(this.extractHold>=3)this.advance();}else this.extractHold=0;
   if(this.health<=0)this.end(false);
  }
'''+s[b:]
s=s.replace("$('frost').style.opacity=String(this.mode==='campaign'?(100-this.warmth)*.004:0);", "$('frost').style.opacity='0';")
a=s.index('  const temp=',s.index(' updateHUD'));b=s.index('  const angle=',a)
s=s[:a]+'''  $('temperature').textContent=this.weather==='sunset'?'18:20':this.weather==='sun'?'14:00':'10:30';$('weather-label').textContent=weatherNames[this.weather];$('countdown').textContent=this.mode==='explore'?'M 校园导览 · P 隐藏界面':`单人战役 · ${Math.floor(this.elapsed/60)}:${Math.floor(this.elapsed%60).toString().padStart(2,'0')}`;
'''+s[b:]
s=s.replace("['warmth',this.warmth]", "['warmth',100]")
a=s.index('  const next=QUESTS',s.index(' updateHUD'));b=s.index(' drawMap(',a)
s=s[:a]+'''  const q=OBJECTIVES[this.stage];$('quest-count').textContent=`CAMPAIGN / ${this.stage+1} OF 4`;$('quest-title').textContent=q.name;$('quest-text').textContent=`${q.site} · ${Math.round(Math.hypot(q.x-p.x,q.z-p.z))} m · 敌军 ${this.remaining()}`;
  const vec=new THREE.Vector3(q.x,3,q.z),ahead=vec.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()))>0;vec.project(this.camera);const marker=$('objective-marker');marker.classList.toggle('hidden',this.mode==='explore'||!ahead||Math.abs(vec.x)>.9||Math.abs(vec.y)>.8);marker.style.left=`${(vec.x*.5+.5)*innerWidth}px`;marker.style.top=`${(-vec.y*.5+.5)*innerHeight}px`;marker.querySelector('span')!.textContent=`${Math.round(Math.hypot(q.x-p.x,q.z-p.z))} m`;
  let prompt='';if(this.mode==='campaign'){const l=this.closestLoot();if(l)prompt='<span class="key">E</span> 战地补给';else if(Math.hypot(q.x-p.x,q.z-p.z)<=5)prompt=this.remaining()>0?`清理区域内敌军 · 剩余 ${this.remaining()}`:this.stage===0?'<span class="key">E</span> 确认集结':`按住 <span class="key">E</span> 完成目标 ${Math.round(this.extractHold/3*100)}%`;}
  $('interaction').innerHTML=prompt;$('interaction').classList.toggle('hidden',!prompt);this.drawMap($<HTMLCanvasElement>('minimap'),false);
 }
'''+s[b:]
s=s.replace("else if(p.z<-275)name='北侧撤离营地'", "else if(p.z<-275)name='北侧道路'")
a=s.index("  if(this.mode==='campaign')for(const q of QUESTS)");b=s.index('const p=this.player.translation();ctx.save()',a)
s=s[:a]+'''  if(this.mode==='campaign')for(let i=0;i<OBJECTIVES.length;i++){const q=OBJECTIVES[i];ctx.fillStyle=i<this.stage?'#83b89a':i===this.stage?'#f1cf91':'#73867b';ctx.beginPath();ctx.arc(px(q.x),pz(q.z),full?7:4,0,Math.PI*2);ctx.fill();}
  '''+s[b:]
method('end',''' end(success:boolean){this.finished=true;this.pause(false);$('ending').classList.remove('hidden');$('ending-kicker').textContent=success?'MISSION ACCOMPLISHED':'MISSION FAILED';$('ending-title').textContent=success?'明湖行动完成':'行动中止';$('ending-text').textContent=success?`全部四个目标已完成。行动用时 ${Math.floor(this.elapsed/60)} 分 ${Math.floor(this.elapsed%60)} 秒，击败敌军 ${this.kills} 名。`:`完成阶段 ${this.stage}/4，击败敌军 ${this.kills} 名。可从最近检查点继续战役。`;if(success)try{localStorage.removeItem(SAVE_KEY);}catch{}}
''')
s=s.replace('this.renderer.render(this.scene,this.camera);','this.cinematic.render();')
s=s.replace('weather:this.weather,collected:', 'weather:this.weather,stage:this.stage,remaining:this.remaining(),weaponVisible:this.equipment.root.visible,visibleUnits:this.drones.filter(d=>d.mesh.visible).length,visibleLoot:this.loot.filter(l=>l.mesh.visible).length,collected:')
s=s.replace('clearDrones:()=>this.drones.forEach(d=>{d.health=0;d.mesh.visible=false;})',"clearDrones:()=>this.drones.filter(d=>!d.ally&&d.stage===this.stage).forEach(d=>{d.health=0;d.mesh.visible=false;})")
p.write_text(s,encoding='utf-8')
print('Campaign and exploration rewrite complete')
