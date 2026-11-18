const fs = require('fs');
const p = 'docs/plan.md';
let c = fs.readFileSync(p, 'utf8');
c = c.replace('| P5–P7 | 待办 |', '| P5 | ✅ 完成（勤勉楼商店 + 击杀给钱 + 校园题给钱） |\n| P6 | ✅ 完成（章节卡 / 通知书批注 / 末地之诗式滚屏 + 感谢游玩） |\n| P7 | ✅ 完成（敌人枪声按距离、敌人脚步、小地图声纹涟漪） |');
c += `
### P5（经济与商店）已完成
- 新增 \`src/campaign/shop.ts\`：\`SHOP_ENTRIES\` 10 行货（急救包 60 / 手枪弹 50 发 40 / 步枪弹 60 发 60 / 汉堡 25 / 炸鸡 40 / 汤普森 320 / AK47 460 / M72 900 / AWP 1100 / 狙击弹 20 发 150），\`renderShop(el,host)\` 只管画和点。
- \`main.ts\` 的 \`openShop()\` 负责真正发货：武器进背包并 \`syncLoadout()\`，弹药直接并进 \`reserve\`，背包满就退款 + 提示「按 G 丢掉一样」。关店时才算采购完成（\`shopWaiting\` → \`campaign.interact()\`），玩家可以在店里耗着。
- **击杀给钱**：每杀一个敌人 \`coins+=35\`（原来只有剧本奖励给钱，商店根本买不起）。
- 校园题给钱在 P4 的 \`quiz-shop\` 里：每题 25，全对 +50。
- 新增单测 \`tests/shop-append.test.ts\`：货架每一行都必须指向真实武器/物品、价格>0、不重名、最贵要比最便宜贵 4 倍以上（防止价签写反）。

### P6（演出与结尾）已完成
- 新增 \`src/campaign/credits.ts\`：\`CREDITS\` 30 行 + \`playCredits(host)\`，一行 1.5 秒、最少 22 秒，CSS \`@keyframes credits-scroll\` 从下往上滚。
- 滚屏内容分四段：故事回顾 → 关卡与「演员」（石虎、飞天恶龙）→ **项目初衷**（一个人加一个助手能不能把一所真实校园做成能跑能打能讲完故事的地图，答案还在写）→ **关于这所学校**（明湖调蓄、长城方向的风、2013 升本、2022 冬奥的雪）→ 「感谢游玩」。
- 通关流程：\`allDone\` → \`end(true)\` → \`rollCredits()\`（先滚屏）→ 滚完或点「跳过」→ \`finishCredits()\` 显示「THANKS FOR PLAYING / 感谢游玩 + 用时与击杀数」，并清掉存档。
- 章节卡、通知书背面批注在 P0/P3 时已接好，不再重复。

### P7（声音）已完成
- \`src/sound.ts\` 新增两个方法：
  - \`farShot(distance, heavy)\`：gain = \`.42/(1+d/7)\`（重型 .6），低通频率按 26/55 m 分三档 2100/1100/620 Hz，26 m 内再叠一层低频推力。
  - \`enemyStep(distance, weight)\`：gain = \`.17*weight/(1+max(0,d-6)/3.5)\`，6 m 外基本听不见。
- \`main.ts\`：敌人开枪时调 \`farShot\`；\`updateDrones\` 开头遍历 16 m 内的敌人，按冷却 \`.55s\`（近战）/ \`.78s\`（持枪）调 \`enemyStep\`。
- **小地图声纹涟漪**（设计稿 §3.12.1）：敌人开枪时往 \`this.ripples\` 塞一圈 \`{x,z,t,d}\`，同一敌人 8 秒只标一次、最多 6 圈；\`drawMap\` 里画白色圆环，起始半径 \`clamp(d,0,120)/120*26\` px、每秒扩 18 px、1.2 秒内 alpha 从 .55 淡到 0；**不画敌人图标、不画朝向**，只告诉你「那边响了一枪」。
`;
fs.writeFileSync(p, c);
console.log('plan updated');
