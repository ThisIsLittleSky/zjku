const fs = require('fs');
const p = 'docs/plan.md';
let c = fs.readFileSync(p, 'utf8');
const rep = (a, b) => { if (!c.includes(a)) throw new Error('missing: ' + a.slice(0, 40)); c = c.replace(a, b); };

rep('- [ ] 几何改造：知行楼环形楼梯（圆心 -50,104 / r=12.6 / 24 级 / 250°）、至真楼顶检修平台、拔河绳、加特林底座、C4 点位、商店柱廊',
 '- [x] 几何改造：① 知行楼环形踏步（`src/zhixing.ts`，24 级 + 栏板 + 屋面碰撞）② 拔河绳 / 加特林底座 / C4 点位 / 商店柱廊 / 至真楼顶检修平台 + 楼缝爬梯（新增 `src/campaign-props.ts`，`buildCampaignProps()` 在 `world.ts` 里随校园一起构建）。实测射线高度：绳 0.75 m、加特林 1.5 m、C4 台 0.24 m、商店货箱 0.6 m、楼顶平台 24.32 m');

rep('- [ ] 恶龙（Ch.10）：盘旋 → 俯冲 → 尾扫；2600 HP；两阶段',
 '- [x] 恶龙（Ch.10）：`updateFlyingBoss()` —— 悬停 14 m 盘旋 2 s → 蓄力 → 俯冲 0.9 s（掠过 3 m 内 32 伤害）→ 落地尾扫 1.2 s（8 m 内 18 伤害）→ 回盘旋；血 < 25 % 盘旋高度掉到 6.5 m、节奏加快。2600 HP 已接');

rep('| P2 | 🚧 进行中（环形踏步 + 高度门槛 + 行政楼武器库室内已做；宿舍楼室内未做） |',
 '| P2 | 🚧 进行中（环形踏步 / 高度门槛 / 行政楼武器库 / 五处场地道具已做；宿舍楼室内未做） |');
rep('| P3 | 🚧 进行中（石虎招式状态机 + 血条招式名已做；恶龙盘旋/俯冲/尾扫、断腿碎裂演出未做） |',
 '| P3 | 🚧 进行中（石虎 + 恶龙两套招式状态机、血条招式名、碎裂阶段掉渣已做；`HindLeg` 分离断裂要等模型减面） |');

fs.writeFileSync(p, c);
console.log('plan.md updated (props + dragon)');
