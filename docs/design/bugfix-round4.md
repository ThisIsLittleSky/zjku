# 第四轮缺陷修复台账（2026-11-21）

> **历史/已被取代**：本文是 2026-11-21 的修复记录快照；其中状态与验收命令只描述当时，不代表当前代码仍需按原计划实施。现行规则以 [`当前玩法说明`](../campaign/current-gameplay.md) 和代码为准。

本文是 2026-11-21 用户逐条反馈的 28 项缺陷/需求的施工与验证记录，接续
[`bugfix-plan.md`](bugfix-plan.md) 的前三轮（26 + 27 + 36 条）。

行号引用基于 2026-11-21 的 `last-light/src`。

## 总表

| # | 现象 | 落点 | 状态 |
|---|---|---|---|
| 1 | 录取通知书要拿在右下角，手别挡住纸面 | `weapons.ts` `buildLetterModel()`、`equipment.ts` letter 分支 | **已完成**：纸组移到 `.112,-.048,-.098`、缩放 .78，右手改掐右下角，掌心退到纸角外 |
| 2 | 底部按键条要整体水平居中并往下贴 | `style.css` `.bottom-center` | **已完成**：`left:50% / translateX(-50%) / flex-wrap / bottom:12px`，长条在窄屏换行而不是右偏 |
| 3 | 手持急救包/食物时 HUD 显示「空手」 | `main.ts` `updateHUD()` | **已完成**：`#ammo` 里显示 `held-item` 名称 + 「拿在手上 · 左键使用」 |
| 4 | 通知书不进物品栏，改 X 调出 | `campaign/inventory.ts`、`main.ts` `toggleLetter()` | **已完成**：`letter` 改 `slot:false`，`bag.add('letter')` 返回 -3，X 只切展示姿态 |
| 5 | 滚轮切格要顺手 | `main.ts` `bindUI()` wheel | **已完成**：累积 delta、40 阈值、280 ms 归零；去掉 `locked` 前置条件，弹窗打开时不抢事件 |
| 6 | 知行楼环形礼堂敌人卡墙/穿墙 | `main.ts` `spawnCampaignEnemies()` `advanceDrone()` `freeSpot()` | **已完成**：敌人按 `step.y` 生成；移动后 `buried()` 回退，卡住 1.2 s 传送 |
| 7 | 楼顶老师奖励不该塞背包 | `main.ts` `giveReward()`、`campaign/script.ts` | **已完成**：所有奖励（物品/武器/整堆）铺到地上，玩家按 C 自己捡 |
| 8 | 公园要加教官台词「那边有人晕倒了」 | `campaign/script.ts` ch3 `find` | **已完成** |
| 9 | 伤员悬空 | `main.ts` `spawnCasualty()` | **已完成**：从 y=60 正打取真实地面，实测 `casualtyInfo.at[1] = -0.04` |
| 10 | 东南角实验田的白色围墙 | `details.ts` 地标女儿墙 | **已完成**：`park`/`field` 地标不再生成 1.2 m 女儿墙（这才是那道白墙），田南改绿篱 + 土带 |
| 11 | 实验田奖励被埋 | `main.ts` `dropHeight()` | **已完成**：60 m 正打取顶面，实测田里掉落物 y≈0.07 |
| 12 | 石雕像按 F 才触发虎先锋 | `campaign/types.ts` 新增 `interact`、`script.ts` ch5 `statue` 步骤、`main.ts` 交互提示 | **已完成**：drive → statue(interact) → boss，实测按 F 后 `campaignInfo().id === 'boss'` |
| 13 | 开车视角要高、能看到整车、能自由转 | `main.ts` `update()` 驾驶相机 | **已完成**：+3.25 m 机位、`dist = 7.9·cos(pitch·.62)`、`lookAt` 车身 |
| 14 | AWP 掉地上没模型 | `prop-models.ts` | **已完成**：SkinnedMesh 改用 `SkeletonUtils.clone` |
| 15 | 答题前学长就把枪掉出来；问题顺序 | `campaign/runner.ts`、`quiz.ts` | **已完成**：只有 `pickup` 类在进步骤时铺掉落，其余在 `complete()` 铺；四题固定 Java→git→面向对象→1+1，选项不打乱 |
| 16 | 三号公寓 C 字开口朝西 | `world.ts` 三号公寓补楼、`dorm.ts` `door:'west'` | **已完成**：补楼移到 x=205.8，中庭铺装跟到 173.1，门洞分支镜像 east |
| 17 | 火 + 烟巨卡 | `fire-scene.ts` | **已完成**：全场一盏点光、火焰共享几何/材质、烟 18 + 喷雾 14 上限、去掉逐帧随机 |
| 18 | 灭火奖励该由宿管发、且要落地 | `campaign/script.ts` ch6 `fire`、`civilian.ts`、`main.ts` `giveReward()` | **已完成**：宿管 `dormkeeper` 站到火场，奖品全部落地 |
| 19 | 灭火器要能丢，所有物品都能丢 | `campaign/inventory.ts` | **已完成**：除通知书外全部 `droppable:true` |
| 20 | 保留至真楼楼梯，删掉上/下楼梯任务；大力丸改宿管给 | `campaign/script.ts` ch7 | **已完成**：`stairs`/`go`/`down` 步骤删除，楼梯几何保留，大力丸进灭火奖励 |
| 21 | 部分楼外围一层是虚的、踩下去穿模 | `world.ts` 铺装挖洞、碰撞体 | **已完成**：试验田洞口扩到 z=159.5，铺装与碰撞体同源；`scripts/qa-floor.mjs` 在一号公寓、二号公寓、致真楼、明德楼、宿舍三区等 10 个楼边站位实测，人物高度都停在 0.6–1.4 m，没有掉下去 |
| 22 | 恢复道具满血也能用 | `main.ts` `useItem()` | **已完成**：删掉满血早退 |
| 23 | 皮卡要有钥匙才能开，且能载 6 人 | `main.ts` `drive()` `hasCarKey()` `enterVehicle()` `boardPassengers()` | **已完成**：没钥匙可上车但打不着火，提示按有无钥匙分两种；`VEHICLE_SEATS=6`，上车时 8 m 内活着的 NPC 自动进车斗，按 `vehicleYaw` 摆位、下车原地放下 |
| 24 | 丢弃后保留选中格 | `main.ts` `clearHeldProp()` `holdEmpty()`、`syncSlots()` | **已完成**：丢完只清手持模型，不再强制切枪 |
| 25 | 明德楼楼牌移到东侧 | `mingde-entrance.ts` | **已完成**：`nameX = 10.5`，字牌落在南立面两道竖白带之间 |
| 26 | 拔河重做：5 个学生对拉、红线动态、可击杀减力 | `campaign-props.ts`、`qte.ts`、`civilian.ts`、`main.ts` | **已完成**：绳沿 Z 轴 11 m、只留玩家端地桩，5 名 `puller` 学生，`setTugPull()` 随进度推红布，`tugCrewAlive()` 决定阻力 |
| 27 | 对话完的 NPC 都能杀 | `main.ts` `castShot()` `hurtNpc()` | **已完成**：命中 `userData.npc` 即扣血、播 Death |
| 28 | ESC 窗口要盖住状态栏 | `style.css` `#pause` | **已完成**：`z-index:400` + `position:fixed` |

## 本轮关键实现

1. **`campaign/types.ts` 新增 `interact` 步骤类型**：石虎雕像不能靠走到位触发，必须按 F，
   所以 `runner.interact()` 增加 `step.kind === 'interact'` 的完成分支。
2. **奖励一律落地**：`giveReward(reward, step?)` 把 `items` 按种类聚成堆，逐堆 `spawnPickup`
   摊在步骤坐标附近；`weapons` 同样落地并补备弹。任何「直接塞背包」的写法都已删除。
3. **掉落物高度只认一个函数**：`dropHeight()` 先用 60 m 正打取该列最高面，顶面高于玩家
   2.2 m 就退回腰高射线 → `groundHeightAt` → 顶面。既不掉到屋顶，也不埋进地砖。
4. **拔河数值**：`Qte` 新增 `crew` 与 `onTug`；起始 pull .32，每帧衰减
   `(.018 + .024 × 存活学生数) ×（吃大力丸 × .7）`，每次空格 +.105 / +.08。
   五个学生全在时不吃大力丸也能过，但只剩一次失误余量；杀光学生后几乎白送。
5. **实验田白墙的真正来源**：`details.ts` 会给每个 `LANDMARKS` 地标加 1.2 m 女儿墙，
   `park`/`field` 也被算进去 —— 玩家看到的就是它。现在这两类地标直接跳过。
6. **文件编码**：`world.ts`/`script.ts` 是 CRLF，`dorm.ts` 是 LF；改这些文件不要用
   `Get-Content`/`Set-Content` 整文件重写，会把中文写成乱码。用 `edit` 工具按单行锚点改。

## 验收

```powershell
cd last-light
npx tsc --noEmit                                        # 无输出
node --experimental-strip-types --test tests/*.test.ts   # 31 pass / 0 fail
npm run build                                           # ✓ built
node scripts/qa-verify2.mjs                             # 石虎→Boss、拔河 5 人、答题无提前掉落
node scripts/qa-verify3.mjs                             # 学长/宿管就位、田里掉落物离地高度
node scripts/qa-verify5.mjs                             # 伤员贴地（casualtyInfo.at[1] ≈ 0）
node scripts/field-probe2.mjs                           # 试验田南侧白墙消失
node scripts/qa-shots.mjs                               # 拔河与火场取证截图
```

截图落在 `last-light/artifacts/round4/`。
