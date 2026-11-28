import { WEAPONS } from './state';
import {CHAPTERS} from './campaign/script.ts';
import {KITS} from './classes';
import {CHARACTERS, CHARACTER_IDS} from './collection';
export const $ = <T extends HTMLElement = HTMLElement>(id:string)=>document.getElementById(id) as T;
export function createUI(){
 $('app').innerHTML=`
 <section id="menu" class="menu">
  <header class="topline"><div class="brand"><span class="brand-mark">明</span><div>张家口学院 · 明湖校区<small>MINGHU CAMPUS</small></div></div><div class="build-label"><i></i> CAMPUS RECONSTRUCTION</div></header>
  <main class="hero"><div class="eyebrow">A FAMILIAR PLACE. A DIFFERENT PERSPECTIVE.</div><h1>明湖<span>光影之间</span></h1><p class="subtitle">MINGHU · LIGHT & SHADOW</p><p class="intro">夕阳穿过树梢，落在熟悉的建筑上。<br>自由漫步、推进单人战役，或与好友组队争夺安全区。</p>
   <div class="mode-tabs" role="tablist" aria-label="游戏模式"><button id="mode-campaign" class="active" role="tab" aria-selected="true">01 / 单人战役</button><button id="mode-explore" role="tab" aria-selected="false">02 / 纯校园漫游</button><a class="royale-entry" href="./royale.html">03 / 多人大逃杀　创建或加入房间 ↗</a></div>
   <div id="mode-desc" class="mode-desc">目标推进 · 单人作战 · 校园大战场<br>南门集结 → 中央道路 → 通信设施 → 明德楼</div>
   <div class="name-row"><label for="player-name">报到姓名</label><input id="player-name" maxlength="12" placeholder="写下你的名字" autocomplete="off"><span>写在录取通知书上，也写在结尾。</span></div>
   <div class="actions"><button id="start" class="primary" disabled><b>正在构建校园</b><span>↗</span></button><button id="continue" class="secondary hidden">继续存档</button><button id="settings-open" class="icon-button">设置 ↗</button></div>
  </main>
  <aside class="location-card"><div class="eyebrow">YOUR STARTING POINT</div><h3>南门 / SOUTH GATE</h3><div class="small-map"></div><p>沿中央轴线向北<br>知行楼 → 文萃楼 → 明德楼</p><div class="coordinate">ZHANGJIAKOU · MINGHU CAMPUS</div></aside>
  <footer class="menu-foot"><p>基于校园实景资料重建 · 全校室外探索<br><span>W A S D</span> 移动　<span>鼠标</span> 视角　<span>F</span> 交互　<span>M</span> 地图</p><div class="footer-links"><a href="./arsenal.html" target="_blank" rel="noopener" style="color:inherit;font-size:12px">角色与武器 ↗</a><button id="references-open">实景档案 ↗</button><button id="help-open">操作指南 ↗</button><a href="./credits.html" target="_blank" rel="noopener" style="color:inherit;font-size:12px">素材与许可 ↗</a></div></footer>
 </section>
 <section id="select" class="overlay hidden"><div class="panel select-panel"><div class="panel-header"><div><div class="eyebrow">PICK YOUR OPERATOR</div><h2>选择作战单位</h2></div><button data-close="select" class="close">返回 ×</button></div>
  <div class="character-picker"><label for="character-select">角色外观</label><select id="character-select">${CHARACTER_IDS.map(id=>`<option value="${id}">${CHARACTERS[id].name} · ${CHARACTERS[id].detail}</option>`).join('')}</select><a href="./arsenal.html" target="_blank" rel="noopener">查看角色与武器 ↗</a><p id="character-status" role="status">F 切换第一 / 第三人称；外观不改变职业属性。</p></div>
  <div class="class-grid">${Object.values(KITS).map(k=>`<button class="class-card" data-class="${k.id}" style="--accent:${k.accent}"><span class="class-index">${String(Object.values(KITS).indexOf(k)+1).padStart(2,'0')}</span><span class="class-tag">${k.en}${k.id==='assault'?' · 推荐':''}</span><strong>${k.name}</strong><em>${k.role}</em><p>${k.blurb}</p><div class="class-loadout">${k.loadout}</div><div class="class-chain"><span>护甲 ${k.armor}</span><span>${k.helmet?'防弹头盔':'无头盔'}</span><span>${k.vehicle?'有载具':'徒步'}</span></div></button>`).join('')}</div>
  <p class="status-note">单人战役按任务卡推进；按 M 查看当前章节与地图。救火后可自行决定是否去食苑补给、找学长答题；滑板挑战也可跳过。职业影响初始装备和载具能力。</p></div></section>
 <section id="hud" class="hud hidden">
  <div class="hud-top"><div><div class="hud-brand">明湖 / LIGHT & SHADOW</div><div id="location" class="location-label">南门</div><div id="mode-label" class="eyebrow">CAMPAIGN / 明湖行动</div></div><div class="climate"><strong id="temperature">18:20</strong><small id="weather-label">金色夕阳</small><small id="countdown">单人战役</small></div></div>
  <div id="boss-bar" class="boss-bar hidden"><div class="boss-head"><b id="boss-name">虎先锋</b><span id="boss-phase">PHASE 1</span></div><div class="boss-track"><i id="boss-fill"></i><em id="boss-ticks"></em></div><p id="boss-move"></p></div>
  <div class="compass"><div class="ticks">W · · NW · · N · · NE · · E</div><strong id="heading">000° N</strong></div>
  <div id="quest-panel" class="quest-panel"><i class="quest-bar"></i><div class="quest-count" id="quest-count">FIELD OBJECTIVE / 01</div><h3 id="quest-title">南门集结</h3><p id="quest-text">南门内侧 · 独自出发</p><div class="quest-remain" id="quest-remain">剩余敌人 <b>0</b></div><div class="quest-dots" id="quest-dots"></div></div>
  <div id="quest-banner-stack" class="quest-banner-stack"></div>
  <div id="hit-dir" class="hit-dir"><i data-side="front"></i><i data-side="back"></i><i data-side="left"></i><i data-side="right"></i></div>
  <div id="objective-marker" class="objective-marker"><b>◇</b><span></span></div>
   <div id="scope-overlay" class="scope-overlay hidden"><div class="scope-lens"><svg viewBox="0 0 1000 1000" aria-hidden="true"><path d="M0 500H470 M530 500H1000 M500 0V470 M500 530V1000"/><path class="scope-fine" d="M455 500H545 M500 455V545 M475 580H525 M480 660H520 M485 740H515 M580 488V512 M660 488V512 M740 488V512 M420 488V512 M340 488V512 M260 488V512"/><circle cx="500" cy="500" r="2" fill="#ce4b33" stroke="none"/></svg><span id="scope-power">4× · T 切换倍率</span></div></div>
   <div id="crosshair" class="crosshair"></div><div id="hitmarker" class="hitmarker"></div><div id="reticle-label" class="reticle-label"></div><div id="movement-label" class="movement-label"></div><div id="interaction" class="interaction hidden"></div>
  <div class="bottom-left"><div class="minimap-wrap"><span class="mm-n">N</span><canvas id="minimap" width="300" height="300"></canvas></div><div class="vitals"><div class="vital"><div><span>生命</span><span id="health-value">100</span></div><div class="bar"><i id="health-bar"></i></div></div><div class="vital"><div><span>护甲</span><span id="warmth-value">100</span></div><div class="bar"><i id="warmth-bar"></i></div></div><div class="vital"><div><span>体力</span><span id="energy-value">100</span></div><div class="bar"><i id="energy-bar"></i></div></div></div></div>
  <div class="bottom-center"><span class="key">F</span>交互 <span class="key">C</span>拾取 <span class="key">G</span>丢弃 <span class="key">R</span>换弹 <span class="key">1-9/0</span>选格 <span class="key">左键</span>用手上的东西 <span class="key">B</span>掩体 <span class="key">X</span>通知书 <span class="key">M</span>地图 <span class="key">ESC</span>暂停</div>
  <div id="vehicle-hud" class="vehicle-hud hidden"><div><span>皮卡耐久</span><b id="vehicle-health-value">1000 / 1000</b></div><div class="bar"><i id="vehicle-health-bar"></i></div></div>
  <div class="bottom-right"><div id="coins" class="coins-big">金币 0</div><div id="weapon-label" class="weapon-label">沙漠之鹰</div><div id="ammo" class="ammo">07 <small>/ 70</small></div><div id="slot-bar" class="slot-bar">${Array.from({length:10},(_,i)=>`<div class="slot" data-slot="${i}"><b>${i===9?0:i+1}</b><span></span></div>`).join('')}</div></div>
 </section>
 <div id="damage" class="damage-overlay"></div><div id="frost" class="frost-overlay"></div><div id="toast" class="toast hidden"></div><div id="fps" class="fps"></div>
 <section id="dialogue" class="dialogue-layer hidden"><div class="dlg-box"><div class="dlg-top"><span id="dialogue-who" class="dlg-who">教官</span><span id="dialogue-count" class="dlg-count">1/1</span></div><p id="dialogue-text"></p><div class="dlg-foot"><span id="dialogue-next" class="dlg-next">F 继续</span><span class="dlg-note">X 通知书</span></div></div></section>
 <div id="journal" class="journal-layer hidden"><div class="journal-paper"><div class="paper-front"><div class="paper-crest">明</div><h3>录 取 通 知 书</h3><p class="paper-line" id="journal-name">新生</p><p class="paper-line small">张家口学院 · 明湖校区 · 二〇二五级</p><p class="paper-body">兹录取你为我校新生，请于报到日持本通知书至南门内侧集合。</p><div class="paper-seal">张家口学院招生办</div><div class="paper-corner" id="journal-side-label">正面 · 录取通知</div></div><div class="paper-back"><h4>背 面 · 批 注</h4><ul id="journal-notes"></ul></div></div><p class="journal-hint" id="journal-hint">X 翻到背面</p></div>
 <div id="chapter-card" class="chapter-card hidden"><span id="chapter-kicker">CHAPTER 00</span><h2 id="chapter-title">南门 · 报到</h2><p id="chapter-place">南门内侧</p><em id="chapter-intro"></em></div>
 <div id="qte-layer" class="qte-layer hidden"></div>
 <section id="shop" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">SUPPLY POINT</div><h2>勤勉楼 · 补给</h2></div><button data-close="shop" class="close">关闭 ×</button></div><div id="shop-body"></div></div></section>
 <section id="quiz" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">CAMPUS KNOWLEDGE</div><h2 id="quiz-title">答题</h2></div><button data-close="quiz" class="close">放弃 ×</button></div><div id="quiz-body"></div></div></section>
 <section id="settings" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">FIELD CONFIGURATION</div><h2>设置与操作</h2></div><button data-close="settings" class="close">关闭 ×</button></div>
  <div class="setting-grid"><div class="setting"><label for="quality">画质</label><select id="quality"><option value="high">高画质 · 精细阴影</option><option value="medium">均衡 · 性能优先</option><option value="low">流畅 · 低功耗</option><option value="performance" selected>集显性能 · 3D 半分辨率</option></select><p>60 FPS 为目标，取决于显卡和分辨率。右下角显示实际帧率。</p></div><div class="setting"><label for="weather">天气</label><select id="weather"><option value="sun">晴天</option><option value="overcast">阴天</option><option value="snow">雪天</option><option value="sunset" selected>金色夕阳</option><option value="night">黑夜</option><option value="rain">下雨</option></select><p>天气仅改变环境光照；两种模式均可自由切换，漫游中按 T 依次切换。</p></div><div class="setting"><label>纯校园漫游</label><p>不生成敌人、武器、补给箱或任务。<br>WASD 行走，Shift 加速，M 导览，P 隐藏界面。</p></div><div class="setting"><label for="sensitivity">鼠标灵敏度</label><input id="sensitivity" type="range" min="0.3" max="2" step="0.1" value="1"></div><div class="setting"><label for="volume">音量</label><input id="volume" type="range" min="0" max="1" step="0.05" value="0.45"></div><div class="setting"><label for="fov">视野范围</label><input id="fov" type="range" min="65" max="100" step="1" value="80"></div></div>
  <div class="character-picker"><label for="character-settings">角色外观</label><select id="character-settings">${CHARACTER_IDS.map(id=>`<option value="${id}">${CHARACTERS[id].name}</option>`).join('')}</select><p id="character-settings-status" role="status">战役固定第一人称；漫游可用 V 切换视角。</p></div><div class="help-grid"><div>WASD 移动 / Shift 奔跑 / Ctrl 匍匐<br>空格 跳跃 / Z 蹲下 / Q/E 探头<br>左键 攻击/使用物品 / 右键瞄准</div><div>数字键切换装备 / R 换弹 / G 丢弃当前物品 / X 录取通知书<br>F 战役交互 · 1-0 选格 · C 拾取 · 左键用药/喷灭火器<br>T 狙击镜 4× / 8× · B 放置掩体</div><div>M 地图与任务 / Tab 背包<br>漫游模式 P 隐藏界面 · T 换天气<br>Esc 暂停 / 暂停菜单可保存</div></div>
 </div></section>
 <section id="map" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">CAMPUS FIELD MAP</div><h2>明湖行动地图</h2></div><button data-close="map" class="close">返回 / M</button></div><div class="map-grid"><canvas id="full-map" width="640" height="700"></canvas><div><div id="mission-list"></div><p class="status-note">▲ 当前位置　◇ 战役目标（仅战役模式）<br>地图上方为北。建筑尺寸根据图片估算。</p><div id="map-status" class="status-note"></div></div></div></div></section>
 <section id="inventory" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">FIELD INVENTORY</div><h2>装备与物资</h2></div><button data-close="inventory" class="close">返回 / TAB</button></div><div id="inventory-grid" class="inventory-grid"></div><p id="supplies" class="status-note"></p></div></section>
 <section id="references" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">THE REAL PLACE BEHIND THE WORLD</div><h2>实景档案</h2></div><button data-close="references" class="close">关闭 ×</button></div><div class="reference-grid"><div><img src="/references/张家口学院明湖校区平面图.png" alt="用户提供的明湖校区平面图"><p>01 / 校区总平面图 · 道路、建筑组团与南北轴线依据</p></div><div><img src="/references/航拍南校门5.jpg" alt="明湖校区南门实景"><p>02 / 南门航拍 · 校名墙与入口布局</p><img src="/references/南门石墙近景.jpg" alt="用户补充的南门石墙特写"><p>南门近景 · 后倾石板与连续石墙</p><img src="/references/明德楼南侧.jpg" alt="明德楼南侧参考"><p>03 / 明德楼 · 双白色长楼、格栅与庭院</p></div></div><p class="status-note">依据用户提供的 41 张参考图进行程序化建筑重建。保留建筑名称、校名和原图校徽。缺少实测尺寸与部分立面，比例和未见细节为估算；当前版本为可玩的开发原型。</p></div></section>
 <section id="pause" class="overlay hidden"><div class="panel pause-panel"><div class="eyebrow">TAKE A BREATH</div><h2>时间在此刻停下</h2><p class="status-note">当前场景已暂停，可调整设置或保存当前位置。</p><div class="panel-actions"><button id="resume" class="primary"><b>返回校园</b></button><button id="save" class="secondary">保存进度</button><button id="pause-settings" class="secondary">设置与操作</button><button id="quit" class="secondary">返回主菜单</button></div></div></section>
 <section id="ending" class="overlay hidden"><div class="panel ending"><div class="eyebrow" id="ending-kicker">MISSION ACCOMPLISHED</div><h2 id="ending-title">明湖行动完成</h2><p id="ending-text"></p><button id="ending-home" class="primary"><b>返回主菜单</b><span>↗</span></button></div></section>
<section id="credits" class="overlay credits-layer hidden"><div class="credits-viewport" id="credits-viewport"></div><button id="credits-skip" class="credits-skip">跳过 ►</button></section>
 <section id="loading" class="loading"><div class="eyebrow">MINGHU / LAST LIGHT</div><h2>光影之间，走进熟悉的校园。</h2><div class="loadbar"><i></i></div><p id="loading-text">正在建立校园、光照与物理世界…</p></section>`;
}
export function updateMissionList(chapter:number,step:number){$('mission-list').innerHTML=CHAPTERS.map((c,i)=>`<div class="mission-row ${i<chapter?'done':i===chapter?'current':''}"><span class="number">${i<chapter?'✓':String(i+1).padStart(2,'0')}</span>${c.title}<p>${c.place}<br>${c.steps.map((s,j)=>`${i===chapter&&j===step?'▶ ':j<step&&i===chapter?'✓ ':''}${s.title}`).join('<br>')}</p></div>`).join('');}
export function weaponName(id:keyof typeof WEAPONS){return WEAPONS[id].name;}

/** 战役十格背包（HUD 右下角）。 */
export function renderSlots(slots:{name:string;count:number;active:boolean;empty:boolean}[]){
 const bar=$('slot-bar');
 bar.innerHTML=slots.map((s,i)=>`<div class="slot${s.active?' active':''}${s.empty?' empty':''}" data-slot="${i}"><b>${i===9?0:i+1}</b><i class="count">${s.empty||s.count<=1?'':`×${s.count}`}</i><span>${s.empty?'':s.name}</span></div>`).join('');
}
let coinsShown=-1;
export function setCoins(value:number){
 const el=$('coins');
 el.textContent=`金币 ${Math.round(value)}`;
 el.style.color='#f7d48b';el.style.fontWeight='700';
 if(coinsShown>=0&&Math.round(value)!==coinsShown){el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump');}
 coinsShown=Math.round(value);
}
export function setObjective(title:string,hint:string,extra=''){
 $('quest-title').textContent=title;
 $('quest-text').textContent=extra?`${hint} · ${extra}`:hint;
}
/** 任务更新时先弹在屏幕正上方，再归到左上角。切步时立即换成当前目标。 */
export function showQuestBanner(kicker:string,title:string,hint:string){
 const stack=$('quest-banner-stack');
 if(!stack)return;
 const card=document.createElement('div');
 card.className='quest-banner';
 card.innerHTML=`<div class="qb-kicker">${kicker}</div><div class="qb-title">${title}</div><div class="qb-hint">${hint}</div>`;
 stack.replaceChildren(card);
 window.setTimeout(()=>card.classList.add('out'),3000);
 window.setTimeout(()=>card.remove(),3700);
}
/** 剩余敌人：大写数字，玩家一眼能看见还差几个。 */
export function setQuestRemaining(count:number,total:number){
 const node=$('quest-remain');
 if(!node)return;
 node.innerHTML=`剩余敌人 <b>${count}</b><span>/${total}</span>`;
 // 这一步本来就没有敌人：整行收起来，不要留着上一段留下的数字。
 node.classList.toggle('hidden',total<=0);
 node.classList.toggle('clear',count<=0);
 $('quest-panel').classList.toggle('hunting',count>0);
}
export function showBoss(show:boolean,name='',phase=1){
 $('boss-bar').classList.toggle('hidden',!show);
 if(show){$('boss-name').textContent=name;$('boss-phase').textContent=`PHASE ${phase}`;}
}
export function updateBoss(fraction:number,phase:number,move:string){
 $('boss-fill').style.width=`${Math.max(0,Math.min(1,fraction))*100}%`;
 $('boss-phase').textContent=`PHASE ${phase}`;
 $('boss-move').textContent=move;
}
/** 章节卡：淡入 → 停 1.4s → 淡出。 */
export function playChapterCard(kicker:string,title:string,place:string,intro:string){
 const card=$('chapter-card');
 $('chapter-kicker').textContent=kicker;
 $('chapter-title').textContent=title;
 $('chapter-place').textContent=place;
 $('chapter-intro').textContent=intro;
 card.classList.remove('hidden');
 card.classList.remove('in');
 void card.offsetWidth;
 card.classList.add('in');
 window.setTimeout(()=>card.classList.remove('in'),2600);
 window.setTimeout(()=>card.classList.add('hidden'),3400);
}
