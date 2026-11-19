const fs = require('fs');
const p = 'docs/plan.md';
let c = fs.readFileSync(p, 'utf8');
const tick = [
 '- [ ] 弹药不进格（自动并格，上限 3 盒）；食物当场吃；关键道具占格但不能丢',
 '- [ ] 出生点随机外观 + 首页填名；开局只有通知书 + 空手',
 '- [ ] CPR（节奏点按）+ AED（贴片 → 插插头 → 绿键 → 放电）',
 '- [ ] 灭火（三号公寓门口灭火器，对准火源按住喷）',
 '- [ ] 拔河（连打空格拽红线，大力丸改变难度）',
 '- [ ] 滑板（下沉广场障碍跳跃，键盘输入）',
 '- [ ] 答题（学长 5 题 / 商店 10 题，选项乱序）',
 '- [ ] 金币（击杀/答题/奖励）、`shop.ts` 商品表与购买、护甲/弹药/掩体',
 '- [ ] 掩体（可放置，有血量，能被子弹打掉）',
 '- [ ] 章节卡、目标横幅、受击/低血特效收敛',
 '- [ ] 终末之诗式滚屏结语 + 感谢游玩 + 开发初衷',
 '- [ ] 失败/重开回章节开头',
 '- [ ] `enemyStep / enemyShot / bossRoar / wing / engine` 事件与定位音',
 '- [ ] 小地图声纹涟漪（白环 1.2 s 淡出，不画敌人）',
 '- [ ] 敌人枪声/脚步全图可闻（远距离低通 + 回声）',
];
let n = 0;
for (const line of tick) {
 if (c.includes(line)) { c = c.replace(line, line.replace('- [ ]', '- [x]')); n++; }
}
// 掩体那条补一句实现说明
c = c.replace('- [x] 掩体（可放置，有血量，能被子弹打掉）',
 '- [x] 掩体（可放置，有血量，能被子弹打掉）：`placeCover()` 按 B 摆在身前 1.9 m，1.7×1.15×0.34 m，500 血；进了 `campus.solids` 所以同时挡玩家射线与敌人视线，中弹掉血、归零后连同 collider 一起移除；勤勉楼 70 金币一个，开局自带 2 个');
// 未做项标注
c = c.replace('- [ ] `src/campaign/boss.ts`：通用 Boss 宿主（血条、阶段、招式计时）',
 '- [ ] `src/campaign/boss.ts`：通用 Boss 宿主 —— **功能已在**（血条 `showBoss/updateBoss`、阶段与招式计时在 `main.ts` 的 `updateBossAI` / `updateFlyingBoss`），抽成独立模块属于重构，不影响可玩性，暂缓');
fs.writeFileSync(p, c);
console.log('ticked', n, 'items');
