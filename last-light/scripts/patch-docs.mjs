import fs from 'node:fs';

const plan = 'D:/My_Project/张家口学院/docs/design/bugfix-plan.md';
const table = fs.readFileSync('D:/My_Project/张家口学院/docs/_table.md', 'utf8').trimEnd();
let text = fs.readFileSync(plan, 'utf8');

const start = text.indexOf('| # | 现象 | 归批 | 状态 |');
const end = text.indexOf('\n\n---', start);
if (start < 0 || end < 0) throw new Error('table bounds not found');
text = text.slice(0, start) + table + text.slice(end);

const log = `

---

## 本轮修复记录（2026-11-20）

全部 26 条已落地并通过验收。下面只记「改在哪个文件、怎么验」，细节见各批小节。

### 建模与第一人称（B1）

- **#1 瓷砖**：新增 \`last-light/src/admin-floor.ts\`（Tiles141 6×6 图集、0.8 m 一块），中庭 45×27 m 与门厅各一块，\`slab()\` 内同时补 cuboid 碰撞；\`src/world.ts\` 删掉中庭那片草坪。截图 \`last-light/artifacts/floor/\`。
- **#8 平民**：新增 \`last-light/src/civilian.ts\`，老师（男/西装、女/写实）、学生（男/女）各用独立 GLB，NPC 不再借用 soldier。
- **#9 手与刀**：新增 \`last-light/src/fp-hand.ts\`（掌板 + 四指三节 + 拇指 + 指甲 + 袖管锥筒）、\`src/melee-swing.ts\`（起手/横扫/收势三段曲线）。刀改成程序化战术直刀；\`src/collection-weapons.ts\` 移除 \`'knife'\`（此前它抢在 \`buildWeapon\` 前返回 \`selected/knife.glb\` 的一体化手臂，这才是"手很简陋"的真凶）。试验台 \`last-light/hand-lab.html\` + \`scripts/hand-lab.mjs\`。
- **#11 掉落物建模**：\`src/prop-models.ts\` 按 ItemId 查表换模型，食物/急救包/钥匙/弹药之外新增 deagle/ak/awp/knife/katana/butterfly/thompson/m72（沿用第一人称 GLB，按真实全长归一）。**掉落物现在按射线求地面高度落地**（\`Game.groundHeightAt()\`），不再写死 y=0 埋进抬高的瓷砖楼板。
- **#18 心肺复苏**：新增 \`src/casualty.ts\` 程序化仰卧人体（19 个 mesh、胸口呼吸）。F 卡死的根因是 \`campaign/runner.ts\` 的 \`qteBusy\` 在失败分支永不复位，\`startQte\` 的 done 回调改成 \`(ok:boolean)\`。

### 交互与物品栏（B2）

- \`src/campaign/inventory.ts\` 带计数堆叠（heal/food），\`countAt/consume\` 保留叠数；UI 每格显示 \`×N\`，点击即用。
- 删 H 键与 \`#weapon-slots\` 整套（#10 两套编号的根因），只留 1–5 物品栏。
- \`aimedPickup()\` 用准星射线优先，\`C\` 只拾取、\`F\` 只走战役交互（#19/#20）；\`spawnDrops\` 同件 2.5 m 内去重（#23）。
- 弹药 \`slot:false\`，切枪时 \`#ammo\` 直接显示该枪弹量（#15）。

### 战斗 AI（B3）

- \`Game.ENGAGE\`（rifle 9–32 / pistol 6.5–20 / sniper 18–60 / melee 0–2.8）+ \`engagement(kind)\`；远追、近退、中距离侧移环绕；\`advanceDrone\` 的绕障试角按 \`d.phase\` 左右分流。实测 13 名持枪敌人最近距离 **10.29 m**，无人进入 4 m 内；玩家退到 46 m 外时敌人追到 31 m 仍在射程边缘。
- \`PATROLS\` 加 \`from/range\` 与 \`gatePatrols()\`，未开启章节与超出半径的巡逻敌人 \`visible=false\` 且不参与结算（#17/#21）。

### 场景与关卡数据（B4/B5）

- \`campaign-props.ts\` 拔河绳组默认隐藏，\`main.ts\` 每帧按 \`stepDef.id==='tug'|'list'\` 开关；绳沿世界 X 轴、落在广场铺装 \`y=0.145\`（#25）。
- \`mingde-entrance.ts\` 楼牌 \`(6.2, 23.72, -128.85)\`，西移 7.8 m、字顶离檐口 0.30 m；顺手关掉金字 mipmap 修掉远处"碎成竖条"（#26）。
- \`grounds.ts\` 围挡按柱位连续段生成 5 个 cuboid（门洞自然断开）；西区花园圆心圆盘与外圈石缘的共面错开 2 cm（#12/#14）。
- \`armory.ts\` 房间移到 \`(74,93)\`（中庭东北角），\`script.ts\` 的 reach 步与储物点同步；\`Stash.from\` 控制关卡奖励出现时机；\`spawnStashes()\` 改成 2×4 格、0.62 m 间距的队列（#4/#6/#7）。
- 第 2 章：交火区改成环绕圆形礼堂的四组敌人（半径 10–16 m），\`climb\`/\`rescue\` 指引落到楼顶东侧前沿 \`(-41.4,104,8.9)\`（#16）。
- \`main.ts\` 任务标记：步骤坐标缺失时退回本章目标，并对焦点做 \`markerFocus.lerp(...,.22)\` 平滑，不再出现"一前一后两个"（#13）。

### 顺带修的工程问题

- \`vite.config.ts\` 的 \`server.watch.ignored\` 排除 \`artifacts/\`、\`models-src/\`、\`dist/\` 与图片/日志——探针往 \`artifacts/\` 截图会触发整页热更新，把跑着的 QA 会话（\`window.__game\`）打断，之前"启动卡在预编译"多半是这个。
- \`main.ts\` 的 \`compileAsync\` 加 20 s 兜底（\`Promise.race\`），显卡忙时不会永远卡在加载页。
- \`world.ts\` 的 \`?notiles\` 开关加 \`typeof location==='undefined'\` 守卫，Node 下的 \`tests/architecture.test.ts\` 不会再炸。

### 验收命令

\`\`\`powershell
cd last-light
npx tsc --noEmit                              # 无输出
node --experimental-strip-types --test tests/*.test.ts   # 31 pass / 0 fail
npm run build                                 # ✓ built
node scripts/verify-b.mjs                     # 章节 0/1/2/8 行为采样
node scripts/engage-probe.mjs                 # 交火距离与追击
node scripts/inv-probe.mjs                    # 物品栏 / 堆叠 / 金币
node scripts/loot-probe.mjs                   # 武器库与储物点摆法
node scripts/tug-probe.mjs                    # 拔河绳三态
\`\`\`
`;

if (!text.includes('## 本轮修复记录')) text += log;
fs.writeFileSync(plan, text, 'utf8');
fs.unlinkSync('D:/My_Project/张家口学院/docs/_table.md');
console.log('bugfix-plan.md 已更新');
