from pathlib import Path
import re
root=Path(__file__).resolve().parent.parent
p=root/'src/ui.ts';s=p.read_text(encoding='utf-8').replace('QUESTS, WEAPONS','OBJECTIVES, WEAPONS')
for a,b in {
 'AN EXPLORATION & SURVIVAL EXPERIENCE':'A CAMPUS TO EXPLORE · A CAMPAIGN TO PLAY',
 'THE LAST DAY BEFORE THE COLD':'A FAMILIAR PLACE. A DIFFERENT PERSPECTIVE.',
 '最后一束光':'光影之间','MINGHU · LAST LIGHT':'MINGHU · LIGHT & SHADOW','明湖 / LAST LIGHT':'明湖 / LIGHT & SHADOW',
 '你熟悉的校园，最后一个温暖的日子。<br>穿过南门，寻找物资。在寒潮吞没明湖之前，<br>为自己留下一条归途。':'夕阳穿过树梢，落在熟悉的建筑上。<br>在校园里自由漫步，或进入目标推进的单人战役。<br>两种方式，重新走进明湖。',
 'mode-mission':'mode-campaign','01 / 任务模式':'01 / 单人战役','02 / 自由探索':'02 / 纯校园漫游',
 '搜集关键物资 · 抵御失控机器人 · 极寒中撤离<br>一天 = 24 分钟，可在设置中调整':'目标推进 · 小队支援 · 校园大战场<br>南门集结 → 中央道路 → 通信设施 → 明德楼',
 'OPERATION: LAST LIGHT':'CAMPAIGN / 明湖行动','+14°':'18:20','晴天 / 08:00':'金色夕阳','极寒抵达 24:00':'单人战役',
 '找到极寒防护服':'南门集结','知行楼南侧 · 按 E 搜索物资箱':'南门内侧 · 与支援小队会合',
 '<span>体温</span>':'<span>护甲</span>',
 '任务模式中天气随一天变化；极寒到来后锁定暴雪。':'天气仅改变环境光照；两种模式均可自由切换。',
 'E 搜集 / H 使用急救包':'E 战役交互 / H 使用急救包',
 'T 北侧营地等待极寒':'漫游模式 P 隐藏界面',
 '▲ 当前位置　◇ 物资目标　◎ 北侧撤离点':'▲ 当前位置　◇ 战役目标（仅战役模式）',
 '03 / 明德楼 · 白色格栅与红砖翼楼':'03 / 明德楼 · 双白色长楼、格栅与庭院',
 '游戏已暂停，极寒倒计时同步停止。':'当前场景已暂停，可调整设置或保存当前位置。',
 'EXTRACTION COMPLETE':'MISSION ACCOMPLISHED','穿过最后的风雪':'明湖行动完成',
 '让熟悉的校园，再次有了温度。':'光影之间，走进熟悉的校园。',
}.items():s=s.replace(a,b)
s=re.sub(r'<div class="setting"><label for="day-length">.*?</div>', '<div class="setting"><label>纯校园漫游</label><p>不生成敌人、武器、补给箱或任务。<br>WASD 行走，Shift 加速，M 导览，P 隐藏界面。</p></div>',s)
s=s.replace('<option value="sunset">','<option value="sunset" selected>')
s=s[:s.index('export function updateMissionList')]+'''export function updateMissionList(stage:number){$('mission-list').innerHTML=OBJECTIVES.map((q,i)=>`<div class="mission-row ${i<stage?'done':''}"><span class="number">${i<stage?'✓':String(i+1).padStart(2,'0')}</span>${q.name}<p>${q.site}<br>${q.description}</p></div>`).join('');}
'''
p.write_text(s,encoding='utf-8')
p=root/'src/style.css';s=p.read_text(encoding='utf-8');s+='''
/* Exploration is a presentation mode, with no combat HUD or interaction prompts. */
.hud.exploring .quest-panel,.hud.exploring .crosshair,.hud.exploring .hitmarker,.hud.exploring .reticle-label,.hud.exploring .interaction,.hud.exploring .vitals,.hud.exploring .bottom-right,.hud.exploring .bottom-center,.hud.exploring .objective-marker{display:none!important}
.hud.photo-hidden{opacity:0}.explore-map #mission-list{display:none}.explore-map .map-grid{grid-template-columns:1fr 240px}.vital:nth-child(2){display:none}
.hud-top{padding:12px 15px;background:linear-gradient(90deg,#1122219c,transparent 45%,transparent 70%,#11222170);border-radius:3px}.quest-panel{background:linear-gradient(90deg,#152723b8,transparent);padding:12px 15px}.bottom-right{background:linear-gradient(270deg,#152723b8,transparent);padding:15px}.vitals{padding:12px;background:#14272390}.hud.exploring .climate{font-size:11px}.hud.exploring .climate strong{font-size:20px}.menu{background:linear-gradient(90deg,rgba(13,24,24,.88),rgba(13,24,24,.42) 43%,rgba(13,24,24,0) 80%),linear-gradient(0deg,#0e1c1cd0,transparent 35%)}
''';p.write_text(s,encoding='utf-8')
p=root/'index.html';s=p.read_text(encoding='utf-8').replace('明湖 · 最后一束光','明湖 · 光影之间').replace('单人探索、生存与撤离游戏','校园漫游与单人战役').replace('<title>','<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 32 32\'%3E%3Crect width=\'32\' height=\'32\' fill=\'%232a4436\'/%3E%3Ctext x=\'4\' y=\'25\' font-size=\'24\' fill=\'%23e0d8a0\'%3E明%3C/text%3E%3C/svg%3E"><title>');p.write_text(s,encoding='utf-8')
print('UI updated')
