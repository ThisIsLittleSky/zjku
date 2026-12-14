import { WEAPONS } from './state';
import {CHAPTERS} from './campaign/script.ts';
import {KITS} from './classes';
import {CHARACTERS, CHARACTER_IDS} from './collection';
export const $ = <T extends HTMLElement = HTMLElement>(id:string)=>document.getElementById(id) as T;
export function createUI(){
 $('app').innerHTML=`
 <section id="menu" class="menu">
  <header class="topline"><div class="brand"><span class="brand-mark">明</span><div>张家口学院 · 明湖校区<small>MINGHU CAMPUS</small></div></div>
   <nav class="tools"><button id="help-open">操作指南</button><button id="settings-open">设置</button><button id="fullscreen">全屏</button></nav>
  </header>
  <main class="launch">
   <div class="eyebrow">MINGHU　/　LIGHT &amp; SHADOW</div>
   <h1>明湖<span>光影之间</span></h1>
   <div class="paths" aria-label="游戏模式">
    <button class="path active" id="mode-campaign" aria-pressed="true"><small>01　/　STORY</small><strong>单人战役</strong><span>从新生报到开始，寻找失联的同伴</span></button>
    <button class="path" id="mode-explore" aria-pressed="false"><small>02　/　EXPLORE</small><strong>校园参观</strong><span>自由漫步、飞行与取景</span></button>
    <a class="path" href="./royale.html"><small>03　/　ONLINE　↗</small><strong>多人大逃杀</strong><span>创建房间或输入房间码加入</span></a>
   </div>
   <div class="launch-row">
    <label id="registration">报到姓名<input id="player-name" maxlength="12" placeholder="写在录取通知书上" autocomplete="off"></label>
    <div id="tour-options" hidden><label>出发地<select id="departure"></select></label><label>天气<select id="climate"></select></label></div>
    <button id="start" class="primary" disabled><b>正在构建校园</b><span>→</span></button>
    <button id="continue" class="secondary hidden"><img id="checkpoint" alt=""><span id="save-description"></span></button>
   </div>
  </main>
  <footer class="menu-foot"><p id="mode-desc">南门报到　 /　单人剧情</p><nav class="tools"><a href="./arsenal.html" target="_blank" rel="noopener">角色展厅 ↗</a><button id="references-open">实景档案</button><a href="./credits.html" target="_blank" rel="noopener">素材与许可 ↗</a></nav></footer>
 </section>
 <section id="select" class="overlay hidden"><div class="panel select-panel"><div class="panel-header"><div><div class="eyebrow">PICK YOUR OPERATOR</div><h2>选择作战单位</h2></div><button data-close="select" class="close">返回 ×</button></div>
  <div class="character-picker"><label for="character-select">角色外观</label><select id="character-select">${CHARACTER_IDS.map(id=>`<option value="${id}">${CHARACTERS[id].name} · ${CHARACTERS[id].detail}</option>`).join('')}</select><a href="./arsenal.html" target="_blank" rel="noopener">查看角色与武器 ↗</a><p id="character-status" role="status">参观模式按 V 切换视角。外观不改变职业属性。</p></div>
  <div class="class-grid">${Object.values(KITS).map(k=>`<button class="class-card" data-class="${k.id}" style="--accent:${k.accent}"><span class="class-index">${String(Object.values(KITS).indexOf(k)+1).padStart(2,'0')}</span><span class="class-tag">${k.en}${k.id==='assault'?' · 推荐':''}</span><strong>${k.name}</strong><em>${k.role}</em><p>${k.blurb}</p><div class="class-loadout">${k.loadout}</div><div class="class-chain"><span>护甲 ${k.armor}</span><span>${k.helmet?'防弹头盔':'无头盔'}</span><span>${k.vehicle?'有载具':'徒步'}</span></div></button>`).join('')}</div>
  <p class="status-note">单人战役按任务卡推进；按 M 查看当前章节与地图。救火后可自行决定是否去食苑补给、找学长答题；滑板挑战也可跳过。职业影响初始装备和载具能力。</p></div></section>
 <section id="hud" class="hud hidden">
  <div class="hud-top"><div><div class="hud-brand">明湖 / LIGHT & SHADOW</div><div id="location" class="location-label">南门</div><div id="mode-label" class="eyebrow">CAMPAIGN / 明湖行动</div></div><div class="climate"><strong id="temperature">18:20</strong><small id="weather-label">金色夕阳</small><small id="countdown">单人战役</small></div></div>
  <div id="boss-bar" class="boss-bar hidden"><div class="boss-head"><b id="boss-name">虎先锋</b><span id="boss-phase">PHASE 1</span></div><div class="boss-track"><i id="boss-fill"></i><em id="boss-ticks"></em></div><p id="boss-move"></p></div>
  <div id="compass" aria-label="指南针"></div>
  <div id="quest-panel" class="quest-panel"><i class="quest-bar"></i><div class="quest-count" id="quest-count">FIELD OBJECTIVE / 01</div><h3 id="quest-title">南门集结</h3><p id="quest-text">南门内侧 · 独自出发</p><div class="quest-remain" id="quest-remain">剩余敌人 <b>0</b></div><div class="quest-dots" id="quest-dots"></div></div>
  <div id="quest-banner-stack" class="quest-banner-stack"></div>
  <div id="hit-dir" class="hit-dir"><i data-side="front"></i><i data-side="back"></i><i data-side="left"></i><i data-side="right"></i></div>
  <div id="objective-marker" class="objective-marker"><b>◇</b><span></span></div>
   <div id="scope-overlay" class="scope-overlay hidden"><div class="scope-lens"><svg viewBox="0 0 1000 1000" aria-hidden="true"><path d="M0 500H470 M530 500H1000 M500 0V470 M500 530V1000"/><path class="scope-fine" d="M455 500H545 M500 455V545 M475 580H525 M480 660H520 M485 740H515 M580 488V512 M660 488V512 M740 488V512 M420 488V512 M340 488V512 M260 488V512"/><circle cx="500" cy="500" r="2" fill="#ce4b33" stroke="none"/></svg><span id="scope-power">4× · T 切换倍率</span></div></div>
   <div id="crosshair" class="crosshair"></div><div id="hitmarker" class="hitmarker"></div><div id="reticle-label" class="reticle-label"></div><div id="movement-label" class="movement-label"></div><div id="interaction" class="interaction hidden"></div>
  <div class="bottom-left"><div class="minimap-wrap"><span class="mm-n">N</span><canvas id="minimap" width="300" height="300"></canvas></div><div class="vitals"><div class="vital"><div><span>生命</span><span id="health-value">100</span></div><div class="bar"><i id="health-bar"></i></div></div><div class="vital"><div><span>护甲</span><span id="warmth-value">100</span></div><div class="bar"><i id="warmth-bar"></i></div></div><div class="vital"><div><span>体力</span><span id="energy-value">100</span></div><div class="bar"><i id="energy-bar"></i></div></div></div></div>
  <div class="bottom-center" id="context-keys"></div>
  <div id="route" hidden></div><div id="tour-dock">M　导览　 /　V　视角　 /　X　录取通知书　 /　双击空格　飞行　 /　T　天气　 /　O　拍照　 /　P　隐藏</div>
  <div id="hold-ring" hidden></div>
  <div id="vehicle-hud" class="vehicle-hud hidden"><div><span>皮卡耐久</span><b id="vehicle-health-value">1000 / 1000</b></div><div class="bar"><i id="vehicle-health-bar"></i></div></div>
  <div class="bottom-right"><div id="coins" class="coins-big">金币 0</div><div id="weapon-label" class="weapon-label">沙漠之鹰</div><div id="ammo" class="ammo">07 <small>/ 70</small></div><div id="slot-bar" class="slot-bar">${Array.from({length:10},(_,i)=>`<div class="slot" data-slot="${i}"><b>${i===9?0:i+1}</b><span></span></div>`).join('')}</div></div>
 </section>
 <div id="damage" class="damage-overlay"></div><div id="frost" class="frost-overlay"></div><div id="toast" class="toast hidden"></div><div id="fps" class="fps"></div>
 <section id="dialogue" class="dialogue-layer hidden"><div class="dlg-box"><div class="dlg-top"><span id="dialogue-who" class="dlg-who">教官</span><span id="dialogue-count" class="dlg-count">1/1</span></div><p id="dialogue-text"></p><div class="dlg-foot"><span id="dialogue-next" class="dlg-next">F 继续</span><span class="dlg-note">J 回顾　 X 通知书</span></div></div></section>
 <div id="journal" class="journal-layer hidden"><div class="journal-paper"><div class="paper-front"><div class="paper-crest">明</div><h3>录 取 通 知 书</h3><p class="paper-line" id="journal-name">新生</p><p class="paper-line small">张家口学院 · 明湖校区 · 二〇二五级</p><p class="paper-body">兹录取你为我校新生，请于报到日持本通知书至南门内侧集合。</p><div class="paper-seal">张家口学院招生办</div><div class="paper-corner" id="journal-side-label">正面 · 录取通知</div></div><div class="paper-back"><h4>背 面 · 批 注</h4><ul id="journal-notes"></ul></div></div><p class="journal-hint" id="journal-hint">X 翻到背面</p></div>
 <div id="chapter-card" class="chapter-card hidden"><span id="chapter-kicker">CHAPTER 00</span><h2 id="chapter-title">南门 · 报到</h2><p id="chapter-place">南门内侧</p><em id="chapter-intro"></em></div>
 <div id="qte-layer" class="qte-layer hidden"></div>
 <section id="shop" class="overlay hidden" role="dialog" aria-modal="true" aria-labelledby="shop-title" tabindex="-1">
  <div class="panel">
   <header class="panel-header">
    <div><div class="eyebrow">SUPPLY POINT</div><h2 id="shop-title">勤勉楼 · 补给站</h2></div>
    <div class="shop-wallet">金币 <b></b></div>
    <button class="shop-quiz">答题赚金币 <b>+25</b></button>
   </header>
   <div id="shop-body"></div>
   <footer class="shop-footer">
    <div><div class="shop-status" role="status"></div><small>离店后按 <kbd>C</kbd> 拾取，或按 <kbd>Tab</kbd> 查看附近物品</small></div>
    <button data-close="shop" class="close">离开商店 <kbd>Esc</kbd></button>
   </footer>
  </div>
 </section>
 <section id="quiz" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">CAMPUS KNOWLEDGE</div><h2 id="quiz-title">答题</h2></div><button data-close="quiz" class="close">放弃 ×</button></div><div id="quiz-body"></div></div></section>
 <section id="settings" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">FIELD CONFIGURATION</div><h2>游戏设置</h2></div><button data-close="settings" class="close">关闭 ×</button></div>
  <div class="setting-grid"><div class="setting"><label for="quality">画质</label><select id="quality"><option value="high">高画质 · 精细阴影</option><option value="medium">均衡 · 性能优先</option><option value="low">流畅 · 低功耗</option><option value="performance" selected>集显性能 · 3D 半分辨率</option></select><p>60 FPS 为目标，取决于显卡和分辨率。右下角显示实际帧率。</p></div><div class="setting"><label for="weather">天气</label><select id="weather"><option value="sun">晴天</option><option value="overcast">阴天</option><option value="snow">雪天</option><option value="sunset" selected>金色夕阳</option><option value="night">黑夜</option><option value="rain">下雨</option></select><p>天气仅改变环境光照；两种模式均可自由切换，漫游中按 T 依次切换。</p></div><div class="setting"><label for="sensitivity">鼠标灵敏度</label><input id="sensitivity" type="range" min="0.3" max="2" step="0.1" value="1"></div><div class="setting"><label for="volume">音量</label><input id="volume" type="range" min="0" max="1" step="0.05" value="0.45"></div><div class="setting"><label for="fov">视野范围</label><input id="fov" type="range" min="65" max="100" step="1" value="80"></div></div>
  <div class="character-picker"><label for="character-settings">角色外观</label><select id="character-settings">${CHARACTER_IDS.map(id=>`<option value="${id}">${CHARACTERS[id].name}</option>`).join('')}</select><p id="character-settings-status" role="status">战役固定第一人称；漫游可用 V 切换视角。</p></div></div></section>
 <section id="guide" class="overlay hidden"><div class="panel"><div class="panel-header"><h2>操作指南</h2><button data-close="guide" class="close">返回 ×</button></div>
 <div class="key-guide">
 <p><b>移动</b>WASD 行走 · 鼠标转向 · Shift 加速 · 空格跳跃 · Esc 暂停</p>
 <p><b>单人战役</b>F 交互、拾取或继续对话 · X 通知书 · H 收展任务 · J 对话回顾 · M 地图与支线</p>
 <p><b>物品</b>C 专门拾取 · Tab 背包 · 数字键或滚轮选格 · G 丢弃整格。背包内左键选中，右键快速使用补给，拖动换位。</p>
 <p><b>校园参观</b>M 导览与传送 · N 下一站 · V 第一人称 / 正面跟随 / 背后跟随 · X 取出录取通知书（连按翻面，Esc 收起） · T 天气 · O 拍照 · P 隐藏界面 · 双击空格切换飞行，空格上升，Ctrl 下降</p>
 <p><b>多人对战</b>在多人大厅创建或加入房间。比赛中按 M 查看地图，Tab 整理背包，Esc 释放鼠标。</p></div>
 </div></section>
 <section id="map" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">CAMPUS FIELD MAP</div><h2 id="map-title">明湖行动地图</h2></div><button data-close="map" class="close">返回 / M</button></div><div class="map-grid"><canvas id="full-map" width="640" height="700"></canvas><div><div id="map-status" class="status-note"></div><div id="tour-list"></div><div id="mission-list"></div></div></div></div></section>
 <section id="inventory" class="overlay hidden" aria-label="物品管理"></section>
 <section id="references" class="overlay hidden"><div class="panel"><div class="panel-header"><div><div class="eyebrow">THE REAL PLACE BEHIND THE WORLD</div><h2>实景档案</h2></div><button data-close="references" class="close">关闭 ×</button></div><div class="reference-grid"><div><img src="/references/张家口学院明湖校区平面图.png" alt="用户提供的明湖校区平面图"><p>01 / 校区总平面图 · 道路、建筑组团与南北轴线依据</p></div><div><img src="/references/航拍南校门5.jpg" alt="明湖校区南门实景"><p>02 / 南门航拍 · 校名墙与入口布局</p><img src="/references/南门石墙近景.jpg" alt="用户补充的南门石墙特写"><p>南门近景 · 后倾石板与连续石墙</p><img src="/references/明德楼南侧.jpg" alt="明德楼南侧参考"><p>03 / 明德楼 · 双白色长楼、格栅与庭院</p></div></div><p class="status-note">依据用户提供的 41 张参考图进行程序化建筑重建。保留建筑名称、校名和原图校徽。缺少实测尺寸与部分立面，比例和未见细节为估算；当前版本为可玩的开发原型。</p></div></section>
 <section id="pause" class="overlay hidden"><div class="panel pause-panel"><div class="eyebrow">TAKE A BREATH</div><h2>时间在此刻停下</h2><p class="status-note"><span id="pause-summary"></span></p><div class="panel-actions"><button id="resume" class="primary"><b>返回校园</b></button><button id="save" class="secondary">保存进度</button><button id="pause-settings" class="secondary">游戏设置</button><button id="pause-guide" class="secondary">操作指南</button><button id="pause-extra" class="secondary"></button><button id="quit" class="secondary">返回主菜单</button></div></div></section>
 <section id="ending" class="overlay hidden"><div class="panel ending"><div class="eyebrow" id="ending-kicker">MISSION ACCOMPLISHED</div><h2 id="ending-title">明湖行动完成</h2><div class="report-grid" id="story-report"></div><p id="ending-text"></p><button id="ending-home" class="primary"><b>返回主菜单</b><span>↗</span></button></div></section>
<section id="credits" class="overlay credits-layer hidden"><div class="credits-viewport" id="credits-viewport"></div><button id="credits-skip" class="credits-skip">跳过 ►</button></section>
 <dialog id="logbook" class="glass"><h2>对话回顾</h2><div id="lines"></div><form method="dialog"><button class="secondary">返回</button></form></dialog>
 <dialog id="restart" class="glass"><h2>重新出发？</h2><p>下次保存将覆盖此模式现有的进度。</p><form method="dialog"><button class="secondary" autofocus>取消</button><button id="new-run" class="primary">确认重新开始</button></form></dialog>
 <dialog id="studio" class="glass">
  <h2>校园取景</h2><p>拖动转向 · 滚轮变焦 · WASD 移动</p>
  <button id="reframe" class="secondary">恢复附近机位</button>
  <button id="compare" class="secondary">实景对照</button>
  <figure id="comparison" hidden><img id="original" alt=""><figcaption id="compare-name"></figcaption></figure>
  <label>光照与天气<select id="photo-weather"></select></label>
  <label>太阳位置<select id="hour"><option value="0">跟随天气</option><option value="8">上午 08:00</option><option value="12">正午 12:00</option><option value="17">傍晚 17:00</option></select></label>
  <label>视野<input id="zoom" type="range" min="25" max="105"></label>
  <label>曝光<input id="light" type="range" min="0.45" max="1.65" value="1" step=".05"></label>
  <label>焦点距离（米）<input id="focus" type="range" min="2" max="180" value="32"></label>
  <label>景深虚化<input id="blur" type="range" min="0" max="10" value="0"></label>
  <label>滤镜<select id="filter"><option value="none">原色</option><option value="sepia(.42) saturate(1.3)">暖调</option><option value="grayscale(1) contrast(1.1)">黑白</option><option value="saturate(.7) hue-rotate(12deg)">冷调</option></select></label>
  <button id="snap" class="primary">保存高清照片</button><form method="dialog"><button class="secondary">返回参观　Esc</button></form>
 </dialog>
 <section id="loading" class="loading"><div class="eyebrow">MINGHU / LAST LIGHT</div><h2>光影之间，走进熟悉的校园。</h2><progress id="loading-progress" max="5" value="1"></progress><small id="trivia">沿校园中轴向北，经过文萃楼就能看到明德楼。</small><p id="loading-text">正在建立校园、光照与物理世界…</p></section>`;
}
export function updateMissionList(chapter:number,step:number){$('mission-list').innerHTML=CHAPTERS.map((c,i)=>`<div class="mission-row ${i<chapter?'done':i===chapter?'current':''}"><span class="number">${i<chapter?'✓':String(i+1).padStart(2,'0')}</span>${c.title} <small>${i<chapter?"已完成":i===chapter?"进行中":"未解锁"}</small><p>${c.place}<br>${c.steps.map((s,j)=>`${i===chapter&&j===step?'▶ ':j<step&&i===chapter?'✓ ':''}${s.optional?'支线 · ':''}${s.title}`).join('<br>')}</p></div>`).join('');}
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
