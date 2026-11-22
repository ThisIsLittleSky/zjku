# 26 条缺陷修复施工计划（2026-11-20）

> **历史/已被取代**：本文记录 2026-11-20 的缺陷清单与当时施工状态，不是当前待办或行为承诺。现行战役规则以 [`当前玩法说明`](../campaign/current-gameplay.md) 和代码为准。

本文是 2026-11-20 用户逐条反馈的 26 项缺陷/需求的总台账，保留当时的状态和验收约定。

行号引用基于 2026-11-20 的 `last-light/src`。

## 分批原则

不按用户说的顺序改，按**依赖关系**分批：

1. **B1 建模**——素材先到位，后面三条链路（掉落物、NPC、手部、瓷砖）才有东西可挂。
2. **B2 交互与物品栏**——键位与物品栏是所有拾取/使用逻辑的入口，先定死再改数值。
3. **B3 战斗与 AI**——射击距离、寻路、关卡敌人出场，全部落在 `updateDrones` 一个函数里，一起改。
4. **B4 场景与碰撞**——碰撞箱、频闪、标记、绳子、楼牌，纯几何/材质，互不依赖。
5. **B5 关卡数据与奖励**——`campaign/script.ts` 的坐标、掉落、奖励时机，最后统一调。
6. **B6 验收**——`npm run build` / `npm test` / 探针脚本各跑一遍。

## 总表

| # | 现象 | 归批 | 状态 |
|---|---|---|---|
| 1 | 行政楼内应是瓷砖，不是草地 | B1 | **已完成**（Tiles141 中庭 45×27 m + 门厅，带碰撞） |
| 2 | 取消 H 急救键，改物品栏左键使用；急救包可堆叠 | B2 | **已完成** |
| 3 | 敌人贴脸射击，应保持距离，跑远打不到但会追 | B3 | **已完成**（持枪敌人 10.3 m 外停火/绕圈，跑远追到射程内） |
| 4 | 秘密房间移到行政楼东北角 | B5 | **已完成**（`ARMORY={x:74,z:93}`） |
| 5 | 第 1 关行政楼敌人应空手，不拿枪 | B5 | **已完成**（近战兵武器 `visible=false`） |
| 6 | 物资/枪械/子弹/急救包要整齐摆放 | B5 | **已完成**（2×4 格、0.62 m 间距；枪械也换成真模型） |
| 7 | 关卡奖励只在通关后出现 | B5 | **已完成**（`Stash.from` 门槛） |
| 8 | 男老师/女老师/男学生/女学生不要复用敌人模型 | B1 | **已完成** |
| 9 | 第一人称手部简陋、挥刀动作不精美 | B1 | **已完成** |
| 10 | 右侧按键出现「1234」和「12 3 4 5」两套 | B2 | **已完成**（只剩 `#slot-bar` 一套 1–5） |
| 11 | 物品掉地上只有方块，没有建模 | B1 | **已完成**（含枪械/冷兵器，掉落物贴地不埋楼板） |
| 12 | 西南公园围挡没有碰撞箱，可以穿过去 | B4 | **已完成**（5 个 cuboid，门洞保留） |
| 13 | 任务指引标记偶尔出现两个，一前一后 | B4 | **已完成**（无坐标步骤退回本章目标 + 位置平滑） |
| 14 | 西南公园正中央圆形地板频闪 | B4 | **已完成**（共面在 `grounds.ts` 圆心，已错开 2 cm） |
| 15 | 子弹占格子，应跟枪走，切枪显示弹量 | B2 | **已完成** |
| 16 | 第 2 关任务点换到勤勉楼东侧圆形楼楼顶前，敌人放圆形楼周围 | B5 | **已完成**（指引 `-41.4,104` 楼顶前沿；13 名敌人环绕 r≈10–16 m） |
| 17 | 关卡没开启时敌人不应出现 | B3 | **已完成**（`PATROLS.from/range` + `gatePatrols()`） |
| 18 | 心肺复苏没有人物建模；失败后 F 无响应 | B1 | **已完成** |
| 19 | C 拾取与 F 确认撞车，附近有物品时按 F 无反应 | B2 | **已完成**（F 只走战役交互，C 只拾取） |
| 20 | 多物品时按鼠标指向拾取，而不是最近的 | B2 | **已完成**（准星射线优先） |
| 21 | 南边半途不应生成自由敌人 | B3 | **已完成**（巡逻组带章节门槛与半径） |
| 22 | 敌人寻路要自由不卡墙，多敌分散、保持距离 | B3 | **已完成**（左右分流 + 侧移环绕） |
| 23 | 普通小刀不要重复给，只在行政楼到达时给一次 | B2 | **已完成**（同件 2.5 m 内去重） |
| 24 | 汉堡等回血食物要可叠加 | B2 | **已完成** |
| 25 | 拔河绳任务触发前不出现，且平行于明德楼放在广场 | B4 | **已完成**（默认隐藏，仅 `tug`/`list` 步显示；沿 X 平行立面） |
| 26 | 明德楼楼牌「明德楼」三字西移到房檐对应墙面 | B4 | **已完成**（西移 7.8 m、檐下 0.30 m，另修 mipmap 碎字） |

---

## B1 建模

### #11 掉落物建模 —— 已完成

原实现是 `src/main.ts:485 spawnPickup()` 里临时拼的 42×20×30 cm 方块 + 光圈。现在：

- 新模块 `src/prop-models.ts`：按 `ItemId` 查表拿 GLB，最长边归一到设定厘米数，`anchor:'bottom'`
  的把最低点压到 y=0，模型异步替换占位方块，加载失败静默保留方块。
- 已接进来的物品：急救包、汉堡、薯条、炸鸡、皮卡钥匙、四类弹药盒。
- 素材在 `public/models/campaign/`（`c_medkit.glb` 等），清单见
  [`docs/assets/campaign-models.md`](../assets/campaign-models.md)。
- 未建模的（武器、信号棒、打火机、C4、大力丸、绷带）仍走方块占位，等 `#9` 的武器建模一起做。

**验收**：`npm run build` 通过；进游戏按 G 丢一个急救包/汉堡，地面是模型不是方块；模型悬在光圈上方、不陷进地面。

### #8 NPC 换模型 —— 素材已到位，代码未接

根因：`src/main.ts:643-667` 的 `npcAt/clearNpcs/updateNpcs` 用
`buildActor({ally:true,kind:'pistol',variant:...})` 造 NPC，复用的就是敌人的 soldier 骨架。

已备好四件（`public/models/campaign/`，均带骨骼和自带动画，不必重定向）：

| 角色 | 文件 | 三角面 | 关节 | 动画 |
|---|---|---|---|---|
| 男老师 | `c_npc_teacher_male.glb` | 6,634 | 248 | 24 段（Idle / Walk / …） |
| 女老师 | `c_npc_teacher_female.glb` | 1,908 | 41 | 10 段（Idle / Running / SitIdle / PickUp…） |
| 男学生 | `c_npc_student_male.glb` | 1,852 | 31 | 11 段（Man_Idle / Man_Run / Man_Sitting…） |
| 女学生 | `c_npc_student_female.glb` | 2,776 | 31 | 11 段（Female_Idle / Female_Run / Female_Sitting…） |

改法：`npcAt` 不再走 `buildActor`，改成 `GLTFLoader` + `SkeletonUtils.clone` + 独立 `AnimationMixer`，
播各自的 `*_Idle`，朝向玩家时播 `*_Talking`（没有就用 Idle）。禁用 `weapon` 挂点，NPC 不持枪。

**验收**：第 1 章和老师说话时，面前站的是便装人物而不是士兵；四个角色外观互不相同。

### #9 手部与挥刀 —— 素材已到位，代码未接

根因在 `src/weapons.ts:84-102 hand()`：手掌一个 7.5×9.5×10 cm 的盒子，四根手指各一个盒子，
拇指一个盒子，注释写着「30 cm 外看着像手」。挥刀在 `src/player-avatar.ts:133-135`：
`swing=Math.sin(p.attack*Math.PI)`，一个正弦包络加固定 rotation，没有起手、没有过冲、没有惯性。

已备好（`public/models/campaign/`）：

- `c_arms_rifle.glb` / `c_arms_pistol.glb`——13,704 面，DJMaesen「Fps arms」，**无骨骼的静态持握姿态**，
  正好当持枪手部的视觉替身。
- `c_arms_reload.glb`——24,710 面，49 关节，24 段换弹动画，名字直接对上游戏里的武器
  （`reload_ak74_*`、`reload_awp_*`、`reload_desert_eagle_*`）。

改法分两步：
1. 持枪：`hand()` 保留作兜底，新增「挂 `c_arms_rifle`（步枪/狙）/`c_arms_pistol`（手枪/刀）」的分支，
   按武器 grip 点调整手腕位置。
2. 挥刀：把单段正弦换成三段关键帧——起手（0–0.18 s，手腕外旋 + 抬肘）→ 切入（0.18–0.30 s，加速下劈）→
   收势（0.30–0.55 s，过冲 8° 后回弹）。刀身加运动拖尾（`TubeGeometry` 沿刀尖轨迹）补足「不精美」的观感。

**验收**：`node scripts/realism-qa.mjs` 一帧近景截图，手指有分段、刀光连贯；空手挥拳与持刀下劈轨迹不同。

### #1 行政楼地面瓷砖 —— 素材已到位

用户看到「草地」是因为室内地面直接用了室外草坪/泥地的材质。素材 `public/textures/tiles139/`
（ambientCG **Tiles139**，CC0，color/normal/rough 三张 WebP）。

改法：定位行政楼一层地面的 mesh（`src/architecture.ts` 的行政楼段落，
`buildAdministrationPodium` 及其上层平面；具体 mesh 名待 `#1` 施工时确认），
把材质换成 `MeshStandardMaterial` + 上述三张图，`repeat` 按 0.6 m 一块砖算。

**验收**：进行政楼一层，地面是灰白瓷砖，有反射高光，不再有草。

---

## B2 交互与物品栏

### #2 取消 H 急救键

- `src/main.ts:236` `if(e.code==='KeyH')this.heal();` → 删除。
- `src/main.ts:1136-1137` `heal()` 改成「消耗一格里的急救包」：从 `bag` 找 `medkit`，
  有就 `bag.removeAt(i)`、`health=Math.min(100,health+50)`；没有就 toast。
- 触发入口：物品栏 UI 里对 `kind:'heal'` 的格子绑定左键点击（`src/ui.ts` 的 `renderSlots` 加 `onClick`），
  键盘保留数字键切格 + 单独一个「使用」键（默认 `F`，与 `#19` 一起定案）。
- 文案同步：`src/ui.ts:31`（底部提示）、`src/ui.ts:43`（帮助）、`src/main.ts:964`（物品栏说明）里的「H 使用急救包」全改。

### #10 右侧按键统一 12345

根因：两套槽位同时渲染——`src/ui.ts:59 renderSlots()` 生成 `<b>1..5</b>` 的五个格子，
`src/ui.ts:54 renderWeaponSlots()/markWeaponSlot()` 又画一套武器格。两套都挂在右侧 HUD。

改法：武器格并入物品栏五格（枪本身就是格子里的东西），删掉 `renderWeaponSlots` 的独立分支，
只保留 `renderSlots`；`markWeaponSlot` 改成给对应格子加 `active` 类。
`src/main.ts` 里 `syncSlots()` 与 `syncLoadout()` 的调用点收敛为一处。

**验收**：右侧只有一排 1–5，数字与格子一一对应，切枪时高亮的是那一格。

### #15 子弹不占格，跟枪走

- `src/campaign/inventory.ts:25-28` 四类弹药已经是 `slot:false`，捡起即进 `this.reserve`，这一半已经对。
- 剩下的问题是**看不到弹量**。改法：`src/ui.ts` 的 HUD 在武器名后面挂 `弹匣/备弹`
  （`this.ammo[weapon]` 与 `this.reserve[weapon]`），切枪时同步刷新；物品栏里不再出现弹药格。

### #19/#20 C 与 F 的冲突、鼠标指向拾取

- 冲突根因：`src/main.ts:860 closestPickup()`（F 用）与 `src/main.ts:445 pickupNearest()`（C 用）
  是两套判定。`interact()` 在附近有物品时会把 F 吃掉去做别的，或反过来。
  改法：**F 只做任务交互**（说话、安装、按住、确认），**C 只做拾取**，两套判定互不查询对方；
  `interact()` 开头不再把「附近有物品」当条件。
- 指向拾取：`pickupNearest()` 改成从屏幕中心（准星）发一条射线，
  `raycaster.intersectObjects(pickups.map(p=>p.mesh), true)` 取第一个命中；
  射线打空时退回 2 m 内最近的物品，保底不至于点不到。
- 拾取距离上限从 3.6 m 改为 2.6 m，避免「隔着半间屋就捡了」。

### #23 小刀只给一次

`src/campaign/script.ts` 里小刀出现在多处奖励/掉落。改法：`#23` 施工时全仓 grep `'knife'`，
只保留「第 1 章到达行政楼」那一处 `reward.items`，其余改成 `medkit` 或删掉；
`Inventory.add` 对 `knife` 加「已有就不再加」的短路。

### #24 食物可叠加

`src/campaign/inventory.ts:49`：
```ts
if(this.has(id)&&id!=='medkit'&&ITEMS[id].kind!=='food')return this.indexOf(id);
```
食物已经走堆叠分支，但**格子里的数量没有存**——一格始终等于一件。改法：`Inventory` 的槽位从
`ItemId|null` 变成 `{id:ItemId;n:number}|null`，`add/remove/at` 全部带数量，
`renderSlots` 显示 `名字 ×n`，`heal()` 一次扣 1。`medkit` 也一起吃这个改造（`#2` 要求急救包可堆叠）。

---

## B3 战斗与 AI

全部落在 `src/main.ts:1416 updateDrones()`。

### #3 射击距离

现状（`src/main.ts:1433-1454`）：

- `destination = targetPosition`（玩家坐标）→ 敌人一路走到玩家跟前；
- `moving = delta.length() > (sees?12:3)` → 只有进到 12 m 才停，所以「贴脸」；
- 开火条件 `distance<34`，但 `sees` 是 38 m 视线，跑不掉。

改法：
1. 引入站位环：`standoff = 14`（步枪 16 m、手枪 10 m、狙击 26 m）。
   目标点 = 玩家位置 + 由 `d.phase` 决定的方位角 × `standoff`。
2. `distance < standoff*0.6` 时目标点改为「背离玩家后撤 3 m」，`distance > standoff*1.6` 才前压。
3. 开火上限收到 `distance<32 && distance>1.5`，超过 32 m 只追不打（呼应「跑出一段距离就打不到」）。
4. 近战兵（`d.melee`）保持贴身，这是设计。

### #22 寻路与分散

- 卡墙：`advanceDrone()`（`main.ts:1230`）已经有贴墙试探，但 `destination` 是
  `home + sin 游走`（`main.ts:1433`），会周期性把敌人送回墙里。改法：记录 `lastSeen`
  （最后一次看见玩家的位置），`sees` 丢失后先去 `lastSeen` 再散开，不要回 `home`。
- 分散：多敌时按 `index % 6` 分配方位角（60° 一档），同一角度最多两个，避免挤成一坨。
- 站桩射击：到位后 `moving=false` + `crouch` 已有逻辑，只需让站位环生效即可。

### #17 未开启关卡的敌人不出场

`spawnDrones` 里 `visible` 与 `stage` 的关系（`main.ts:1054` 一带）要统一：
第 2 关的敌人在第 1 章期间必须 `mesh.visible=false`，且不进 `updateDrones` 的 `live` 列表。
现有 `restore()`（`main.ts:938`）用 `d.mesh.visible = this.mode==='campaign' && ...` 重建，
把这条判定抽成 `enemyInPlay(d)` 供两处共用。

### #21 南边半途无自由敌人

巡逻队/自由敌人生成表里去掉南侧路段（x/z 范围待 `#21` 施工时按 `world.ts` 的路网确认）。

### #22 附带：击杀掉金币

`src/main.ts:1099` 无人机击杀还在发弹药：
```ts
if(this.kills%2===0){this.reserve.ak+=15; ... toast('战地补给：步枪弹药 +15')}
```
改成掉金币（`this.coins += 15; setCoins(this.coins)`），并在击杀点生成一枚 `c_coin.glb`
（模型已就位，走 `spawnPickup` 的新管线），走过去自动吸附。HUD 金币改金色（`src/style.css` 的 `.coins`）。

---

## B4 场景与碰撞

### #4 秘密房间移到行政楼东北角

`src/armory.ts:5-7` 注释与几何：现在是行政楼一层**中庭**（x 32.5–77.5 / z 89.5–116.5）。
改法：整体平移到东北角（`x` 取行政楼东半幅，`z` 取北端），机关门朝西；
`world.ts:341` 的「南侧秘密武器库」入口随之移动；`script.ts` 的 `reach` 点（x:55,z:110）跟着改。

### #12 西南公园围挡碰撞箱

`src/grounds.ts:297-310` 的 `fenceLine()` 只画网格（立柱 + 两道横线），没有 collider。
改法：`fenceLine` 里同步 `c.addStaticBox()`（立柱每 3.4 m 一根 + 沿线段一条薄墙），
或给整段加一条 `fixed` 传感器厚壁；门口留出的 `skip` 缺口也要留着。

### #13 任务指引标记重复

`src/main.ts:354 togglePing()` 自己维护 `this.ping`，而任务指引另有一套世界标记。
两个系统都在画「目标点」→ 出现一前一后两个。
改法：任务指引的标记点与手动 ping 用同一个 `syncPing()` 渲染，手动 ping 只改颜色/图标，不再新建对象。

### #14 圆形地板频闪

`src/sunken-plaza.ts`（`SUNKEN` 常量，x:-91,z:-140）下沉广场的地台 `deck` 与地面共面，
两个面在同一高度 → z-fighting 频闪。改法：地台抬高 1–2 mm（`deck:.145 → .1475`），
或给地台材质加 `polygonOffset`。

### #25 拔河绳

`src/campaign-props.ts:25-34`：现在常驻在明德楼 A 前，两端立柱 + 18 m 绳 + 红布中点。
改法：
1. 只在 `tug` 这一步激活时 `visible=true`，触发前后 hide（由 `campaign-props` 暴露 `setTugVisible(bool)`，
   runner 进/出该 step 时切）。
2. 方位改为平行明德楼正面、放在明德楼广场上；绳体换 `c_rope.glb`（CLOTH 材质比圆柱像绳）沿长度重复。
3. 站立标记与绳同向重排。

### #26 明德楼楼牌

`src/mingde-entrance.ts:71`：
```ts
metalLettering(c,'明 德 楼',nameX,7.62,-129.02,13.2,1.1,'mingde-south-gold-name')
```
`nameX` 往西挪到房檐正下方墙面，`y` 从 7.62 降到房檐高度（约 6.2–6.6，按 `buildMingdeWestBays` 的檐口实测），
`z` 贴墙面外 2–3 cm，字距与字号按新宽度重算。

---

## B5 关卡数据与奖励

### #5 第 1 关敌人空手

`src/campaign/script.ts:23-35` 第 1 章（admin，x≈55,z≈114）的敌人配置写的是 `kind:'pistol'` 之类。
改成 `kind:'melee'`，并确保 `actors.ts` 的 melee 变体不挂枪（`buildActor` 的 `weapon` 参数置空）。
这一关玩家的刀战节奏不变。

### #6 物资整齐摆放

现在 `spawnStashes()`（`main.ts:501`）用随机角度 + 随机半径撒物品：
```ts
const angle=Math.random()*Math.PI*2, radius=1+Math.random()*1.6;
```
改成按 `STASHES` 里每个储物点的朝向排成一列/一圈固定间距（0.45 m），
枪械上架（`c_crate_military`/`c_crate_wood` 做桌子/箱子，枪平放其上），弹药与急救包成排。

### #7 关卡奖励只在通关后出现

`script.ts:53` 的 `reward.items`（`['key-car','food-burger','food-burger','medkit']`）现在可能在关卡进行中就生成。
改成 `step.reward` 只在章节 `clear` 完成回调里 `spawnPickup`，且带一次「奖励已生成」的 toast。

### #16 第 2 关任务点与敌人位置

- `script.ts:40` 第 2 章 `zhixing`（知行楼圆顶）→ 换成勤勉楼东侧圆形楼楼顶**前方**（不是楼顶）。
- 该关敌人生成点改为绕圆形楼一圈（半径按楼体实测 + 4 m），不要在楼内或楼顶。

### #18 心肺复苏建模与 F 无响应

- 建模：`src/campaign/qte.ts:35/68/88-107 buildCpr()` 只有 UI 节拍，没有场景人物。
  现成资源够用——`soldier.glb` 自带 `downed`、`prone_idle`、`revive_kneel`、`revived` 四段动画。
  改法：QTE 开始时在任务点（`script.ts:61` x:-158,z:118）放一个「伤员」（soldier 骨架 + `downed`），
  玩家切 `revive_kneel` 跪姿，双手靠 `reachHand()` 压胸；失败播 `revived` 反向 + 伤员抽动。
- F 无响应：`qte.ts:242` `case 'cpr': if(code==='Space'||code==='KeyF')` 只在 QTE 面板拿到键盘时生效；
  失败后 QTE 已关闭，`F` 落回 `interact()`，而 `interact()` 因为 `#19` 的判定短路直接 return。
  改法：`#19` 修好后自动恢复；另外 QTE 失败后给 0.4 s 冷却再允许重开，避免「一直按没反应」的错觉。

---

## B6 验收

每条改完至少跑：

```bash
cd last-light
npm run build          # tsc --noEmit + vite build
npm test               # 14 项单测（campaign / inventory / shop）
node scripts/verify-assets.mjs
node scripts/realism-qa.mjs
node scripts/model-qa.mjs
```

涉及素材的再加 `node scripts/inspect-glb.mjs public/models/campaign`，确认面数/关节数没跑偏。


---

## 本轮修复记录（2026-11-20）

全部 26 条已落地并通过验收。下面只记「改在哪个文件、怎么验」，细节见各批小节。

### 建模与第一人称（B1）

- **#1 瓷砖**：新增 `last-light/src/admin-floor.ts`（Tiles141 6×6 图集、0.8 m 一块），中庭 45×27 m 与门厅各一块，`slab()` 内同时补 cuboid 碰撞；`src/world.ts` 删掉中庭那片草坪。截图 `last-light/artifacts/floor/`。
- **#8 平民**：新增 `last-light/src/civilian.ts`，老师（男/西装、女/写实）、学生（男/女）各用独立 GLB，NPC 不再借用 soldier。
- **#9 手与刀**：新增 `last-light/src/fp-hand.ts`（掌板 + 四指三节 + 拇指 + 指甲 + 袖管锥筒）、`src/melee-swing.ts`（起手/横扫/收势三段曲线）。刀改成程序化战术直刀；`src/collection-weapons.ts` 移除 `'knife'`（此前它抢在 `buildWeapon` 前返回 `selected/knife.glb` 的一体化手臂，这才是"手很简陋"的真凶）。试验台 `last-light/hand-lab.html` + `scripts/hand-lab.mjs`。
- **#11 掉落物建模**：`src/prop-models.ts` 按 ItemId 查表换模型，食物/急救包/钥匙/弹药之外新增 deagle/ak/awp/knife/katana/butterfly/thompson/m72（沿用第一人称 GLB，按真实全长归一）。**掉落物现在按射线求地面高度落地**（`Game.groundHeightAt()`），不再写死 y=0 埋进抬高的瓷砖楼板。
- **#18 心肺复苏**：新增 `src/casualty.ts` 程序化仰卧人体（19 个 mesh、胸口呼吸）。F 卡死的根因是 `campaign/runner.ts` 的 `qteBusy` 在失败分支永不复位，`startQte` 的 done 回调改成 `(ok:boolean)`。

### 交互与物品栏（B2）

- `src/campaign/inventory.ts` 带计数堆叠（heal/food），`countAt/consume` 保留叠数；UI 每格显示 `×N`，点击即用。
- 删 H 键与 `#weapon-slots` 整套（#10 两套编号的根因），只留 1–5 物品栏。
- `aimedPickup()` 用准星射线优先，`C` 只拾取、`F` 只走战役交互（#19/#20）；`spawnDrops` 同件 2.5 m 内去重（#23）。
- 弹药 `slot:false`，切枪时 `#ammo` 直接显示该枪弹量（#15）。

### 战斗 AI（B3）

- `Game.ENGAGE`（rifle 9–32 / pistol 6.5–20 / sniper 18–60 / melee 0–2.8）+ `engagement(kind)`；远追、近退、中距离侧移环绕；`advanceDrone` 的绕障试角按 `d.phase` 左右分流。实测 13 名持枪敌人最近距离 **10.29 m**，无人进入 4 m 内；玩家退到 46 m 外时敌人追到 31 m 仍在射程边缘。
- `PATROLS` 加 `from/range` 与 `gatePatrols()`，未开启章节与超出半径的巡逻敌人 `visible=false` 且不参与结算（#17/#21）。

### 场景与关卡数据（B4/B5）

- `campaign-props.ts` 拔河绳组默认隐藏，`main.ts` 每帧按 `stepDef.id==='tug'|'list'` 开关；绳沿世界 X 轴、落在广场铺装 `y=0.145`（#25）。
- `mingde-entrance.ts` 楼牌 `(6.2, 23.72, -128.85)`，西移 7.8 m、字顶离檐口 0.30 m；顺手关掉金字 mipmap 修掉远处"碎成竖条"（#26）。
- `grounds.ts` 围挡按柱位连续段生成 5 个 cuboid（门洞自然断开）；西区花园圆心圆盘与外圈石缘的共面错开 2 cm（#12/#14）。
- `armory.ts` 房间移到 `(74,93)`（中庭东北角），`script.ts` 的 reach 步与储物点同步；`Stash.from` 控制关卡奖励出现时机；`spawnStashes()` 改成 2×4 格、0.62 m 间距的队列（#4/#6/#7）。
- 第 2 章：交火区改成环绕圆形礼堂的四组敌人（半径 10–16 m），`climb`/`rescue` 指引落到楼顶东侧前沿 `(-41.4,104,8.9)`（#16）。
- `main.ts` 任务标记：步骤坐标缺失时退回本章目标，并对焦点做 `markerFocus.lerp(...,.22)` 平滑，不再出现"一前一后两个"（#13）。

### 顺带修的工程问题

- `vite.config.ts` 的 `server.watch.ignored` 排除 `artifacts/`、`models-src/`、`dist/` 与图片/日志——探针往 `artifacts/` 截图会触发整页热更新，把跑着的 QA 会话（`window.__game`）打断，之前"启动卡在预编译"多半是这个。
- `main.ts` 的 `compileAsync` 加 20 s 兜底（`Promise.race`），显卡忙时不会永远卡在加载页。
- `world.ts` 的 `?notiles` 开关加 `typeof location==='undefined'` 守卫，Node 下的 `tests/architecture.test.ts` 不会再炸。

### 验收命令

```powershell
cd last-light
npx tsc --noEmit                              # 无输出
node --experimental-strip-types --test tests/*.test.ts   # 31 pass / 0 fail
npm run build                                 # ✓ built
node scripts/verify-b.mjs                     # 章节 0/1/2/8 行为采样
node scripts/engage-probe.mjs                 # 交火距离与追击
node scripts/inv-probe.mjs                    # 物品栏 / 堆叠 / 金币
node scripts/loot-probe.mjs                   # 武器库与储物点摆法
node scripts/tug-probe.mjs                    # 拔河绳三态
```

---

# 第二轮修复记录（2026-11-20 晚 · 27 条）

用户在第二轮验收后又逐条报了 27 项，全部在本轮落地。状态以当前代码为准；行号引用基于 2026-11-20 晚的 `last-light/src`。

## 总表

| # | 现象 | 落点 | 状态 |
|---:|---|---|---|
| 1 | 死亡不掉落：角色倒下后不要刷新地上物资 | `main.ts` `down()` | **已完成**（只回本章开头，不重放储物点） |
| 2 | 消灭敌人还掉「战地补给」弹药 | `main.ts` `castShot()` | **已完成**（`kills%2===0` 那段整段删除，只结算金币） |
| 3 | 任务点前后看会出现两个方向相反的点 | `main.ts` `updateHUD()` | **已完成**（按 `bearing/rel` 单点化，背对贴侧边） |
| 4 | 对话时按 F 就行，空格要留给跳跃 | `main.ts` `keyDown()` | **已完成**（对话只吃 `KeyF`/`Enter`，空格不再被吞） |
| 5 | 行政楼东北角房间物资不显示、却能拾取 | `main.ts` `groundHeightAt()` | **已完成**（从玩家高度起射线，不再先打天花板） |
| 6 | 交互按钮放到下边缘正中 | `style.css` `.interaction` | **已完成**（`top:auto;bottom:96px`，窄屏 78px） |
| 7 | 对话完的 NPC 也要能被攻击击杀 | `main.ts` `npcs`/`hurtNpc()` | **已完成**（NPC 有血量、进准星射线 targets、播倒地动画） |
| 8 | 第 2 关去掉知行楼南侧那个点，直接定到圆形楼 | `campaign/script.ts` | **已完成**（approach `x:-50,z:112`） |
| 9 | 左上任务卡加心跳、剩余人数大写、更新先横幅再归位、任务卡向下排列 | `ui.ts`/`style.css`/`main.ts` | **已完成**（`questHeart`、`quest-remain`、`quest-banner-stack`、`syncQuestCard()` 串行） |
| 10 | 敌人开枪要有音效；玩家被击中要标受击方向 | `sound.ts`/`main.ts`/`ui.ts` | **已完成**（`farShot()` 增益重算 + `hit-dir` 四边箭头） |
| 11 | 金币显示在右下物品栏上方，要大 | `ui.ts`/`style.css` | **已完成**（`#coins` 移进 `.bottom-right`，`.coins-big` 26px） |
| 12 | 一个地区的自由敌人清完会自动刷新 | `main.ts` `updatePatrols()` | **已完成**（删掉 45 s 复活，只留出场 gate） |
| 13 | 第 2 关圆顶老师、第 1 关行政楼老师要一开始就在 | `main.ts` `RESIDENT_NPCS` | **已完成**（进章即在场，不等步骤回调） |
| 14 | 有些物品落地消失（被盖住）；奖励不要堆在一起 | `main.ts` `spawnPickup()`/`giveReward()`/`spawnStashes()` | **已完成**（`buried()` 兜底换点 + `scatterSpot()` 黄金角散开） |
| 15 | 一直按 Shift 能「卡冲刺」 | `main.ts` `movement()` | **已完成**（体力 ≤6 锁冲刺、回到 22 才解锁） |
| 16 | 西南公园白色围墙还能穿模 | `grounds.ts` | **已完成**（1.14 m 白色矮墙一圈带碰撞，四边留门） |
| 17 | 心肺复苏体验差、AED 不知怎么按 | `campaign/qte.ts` + `main.ts` | **已完成**（节拍器重做 + AED 三段准星对准 + QTE 时间轴接线） |
| 18 | 敌人子弹与敌人本体不能穿实体 | `main.ts` `updateDrones()` | **已完成**（开火前从枪口打射线，被挡只留弹着点） |
| 19 | 去 1 号公寓要先指引车的位置、车刷在路边、清完敌人才出车 | `script.ts` + `main.ts` `syncVehicle()` | **已完成**（取车点 `(124,105)`；Boss 步隐藏载具，清完再显示） |
| 20 | 1 号公寓只有东侧楼的西侧开门，其他不开 | `dorm.ts` | **已完成**（门厅贴 A 栋西墙、仅东墙 2 m 门洞） |
| 21 | 虎先锋建模不对、出现太早；虎雕像与女生交互搬到三栋楼围出的中庭；中庭草地换地砖 | `main.ts` + `world.ts` | **已完成**（缩放 2.05→.56、42 m 内才现身、`buildTigerStatue()` 立在中庭、`dorm-courtyard-paving` 铺砖） |
| 22 | 食苑的补给拿不到 | `architecture.ts` + `script.ts` | **已完成**（掉落挪到西门外 `(147,-93)`，背面补东侧门面） |
| 23 | 计算机学长要站在「数学与信息科学学院」楼牌前 | `script.ts` | **已完成**（quiz 点 `(47,-43)`，`npc:'senior'`） |
| 24 | 「明德楼」三个字太高，要落到门檐西侧黑墙上 | `mingde-entrance.ts` | **已完成**（`nameY 23.72 → 7.20`，`nameX -34`） |
| 25 | 大屏幕只要一根柱子 | `sunken-plaza.ts` | **已完成**（单柱 + 单脚座） |
| 26 | 校徽前按 F 随时可得神器（隐藏内容没做出来） | `main.ts` `tryRelic()` | **已完成**（`RELIC_SPOT`，3.6 m 内 F 给「神器 · 明湖之眼」+ 武士刀，只给一次） |
| 27 | 勤勉楼吃掉操场南侧跑道 | `world.ts` 等 | **已完成**（LANDMARKS z `-114 → -95`；商店、储物点、柱廊射线同步） |

## 关键根因（比改动本身更值得记）

1. **小游戏时间轴根本没跑**：`main.ts` 里 `activeQte` 只存不更，`Qte.update(dt)` 从未被调用——心肺复苏永远不动、AED 只能靠乱按。修好这一处，`#17` 的一半症状自己消失。
2. **掉落物「被盖住」是射线起点问题**：`groundHeightAt()` 原本从 `y=40` 往下打，室内先命中的是天花板（武器库 3.2 m），物资被钉在天花板上。改成从玩家腰高 `y+2` 起、长度 `base+.6` 之后，室内外都对。
3. **「两个反向的点」是投影镜像**：`sx=clamp(vec.x*.5+.5)` 把背对的目标折到屏幕另一侧，看起来像第二个点。改成按 `rel` 判朝向，背对时同一个标记贴左右侧边。
4. **敌人子弹穿墙**是「看见了就开枪、伤害却不复核射线」：原来只判 `sees` 不做二次遮挡。现在开火前从枪口 `this.ray.set(muzzle,aimDir)` 打一条，`blocked` 时不结算伤害，只留弹着点。
5. **「卡冲刺」是体力与冲刺同帧互斥**：`sprint` 直接取自 Shift，体力刚回一点又立刻消耗，形成抖动。加 `sprintLocked` 迟滞（锁 6 / 解锁 22）。
6. **任务卡堆叠**靠 `questToken` 字符串去重 + 横幅队列（最多 4 条、3 s 淡出），旧卡留在左上，新卡只从正上方飘过。

## 验收

```powershell
cd last-light
npx tsc --noEmit                                        # 无输出
node --experimental-strip-types --test tests/*.test.ts   # 31 pass / 0 fail
npm run build                                           # ✓ built
node scripts/buground-qa.mjs                             # 11 项场景断言（本轮主要回归）
node scripts/minigame-qa.mjs                             # 心肺复苏节拍器 + AED 三段
```

两份报告分别落在 `last-light/artifacts/buground-qa.json`、`last-light/artifacts/minigame-qa.json`。

> 注：`tests/campaign.test.ts` 与 `tests/architecture.test.ts` 跟着新设定同步更新（AED 步骤改走 `finishAed()`、勤勉楼柱廊射线 z 从 -89.5 改到 -78.5），属于按现行实现修测试，不是放宽断言。

## 第三轮：2026-11-21 用户逐条反馈（36 项）

本轮条目来自用户在行政楼刀战打通后的一次集中反馈，按「先整体排查、再逐条改」执行。
状态栏以当前代码为准，验收命令在文末。

| # | 现象 / 需求 | 落在哪 | 状态 |
|---:|---|---|---|
| 1 | 角色死亡后新老敌人叠在一起 | `main.ts` `resetCampaignField()` + `down()` + 换步骤时清场 | **已完成**（重来只刷 6 个刀兵，不是 12 个） |
| 2 | 刀 / 手枪 / 长枪敌人的攻击距离都要比主角少一半 | `Game.ENGAGE` rifle 4.5–16、pistol 3.25–10、sniper 9–30、melee 1.4 | **已完成** |
| 3 | 新任务横幅要从左侧滑到任务栏，起吸引注意的作用 | `style.css` `qbIn`/`qbOut` | **已完成** |
| 4 | 左上角「剩余敌人」再放大 | `style.css` 27 px，hunting 时 31 px | **已完成** |
| 5 | NPC 对话完都能被击杀，血量同普通敌人 | `npcAt()` `hp:100`/`maxHp:100` | **已完成**（`npcHurt('teacher',200)` → dead） |
| 6 | 行政楼东北角小房子里的掉落物被屋顶盖住 | `dropHeight()` 从玩家腰高向下打射线 | **已完成** |
| 7 | 要用的道具别一切就后用，拿到手里再按左键 | `selectSlot`→`holdItem`、`useHeld` | **已完成** |
| 8 | 加入鼠标滚轮切换物品栏 | `bindUI` wheel→`cycleSlot` | **已完成** |
| 9 | 交互提示偏右，要放屏幕正下方正中 | `style.css` `.interaction` 居中 | **已完成**（bottom 96 / center 0） |
| 10 | 知行楼圆顶的老师踏空；走到圆形楼前就该交火 | `y:8.28`、`approach` 由 reach 改成 clear | **已完成** |
| 11 | 任务卡抖动、多任务要依次向下不重叠、整卡心跳 | `qdist` 定宽、`#quest-banner-stack`、`questHeart` | **已完成** |
| 12 | 手拿通知书把正文全挡住 | `weapons.ts` `buildLetterModel` 改成捏右下角 | **已完成** |
| 13 | 切到皮卡钥匙时要显示建模 | `hold-models.ts` `buildCarKey` | **已完成** |
| 14 | 公园急救的人要在圆形广场正中心、不悬空 | `script.ts` 三步 `z:105`；`spawnCasualty` 强制 x/z | **已完成** |
| 15 | AED 三段提示点不明显，要闪烁引导 | `pulseAed()` 三环呼吸 | **已完成** |
| 16 | NPC 奖励的物品掉地上不显示 | 同 #6 | **已完成** |
| 17 | 对话和给奖励之间断开，要连起来 | `runner.ts` `enterStep` speech 回调里 `complete()` | **已完成**（商店 `buy` 除外） |
| 18 | 实验田旁的皮卡出现太早 | `syncVehicle` 只在清完敌人后 own | **已完成** |
| 19 | 实验田敌人穿护栏，干脆去掉白护栏 | `grounds.ts` `buildTestField` 围栏段整段删除 | **已完成** |
| 20 | 实验田掉落物嵌进地里 | `dropHeight` + `scatterSpot` 黄金角 | **已完成** |
| 21 | 一号公寓南侧两栋楼南面不要开门 | `world.ts` `building()` 对 `kind==='dorm'` 跳过南门/雨棚/楼名 | **已完成** |
| 22 | 完成任务还没开车，车就消失了 | `syncVehicle` 只在 `vehicleChapter<0` 时定位 | **已完成** |
| 23 | 虎先锋建模不对 / 提前出场 / 没有大血条 | `attachTigerModel`、`revealHiddenSpawns` 16 m、`updateBossBar` 不再因隐藏清状态 | **已完成** |
| 24 | 一号公寓东侧楼没盖上，三栋要 C 字不能有缝 | `world.ts` A/B/C 转角连廊 | **已完成** |
| 25 | 一号公寓东侧楼梯西面那个立方体 | `dorm.ts` 删 `dorm1-door-canopy`，改门框 + 门板 | **已完成** |
| 26 | 食苑门口奖励 20 炸鸡 / 20 汉堡 / 20 急救包 | `script.ts` `food` 步 reward.items | **已完成** |
| 27 | 计算机学长题目顺序：Java 之父 → Git → 面向对象 → 1+1 | `quiz.ts` `TEACHER_QUESTIONS` | **已完成** |
| 28 | 三号公寓也要 C 字、只西侧楼东面开门、中庭铺地砖 | `world.ts` 补西侧楼 + 地砖、`dorm.ts` 门厅 | **已完成** |
| 29 | 学长奖励不要硬塞，放地上；灭火要大火 + 浓烟 + 白雾 + 按住左键 | `script.ts` AWP/弹药 drops、`fire-scene.ts`、`main.ts` `spray` | **已完成** |
| 30 | 灭火后不回一号公寓，改去致真楼 A/B 楼缝上楼梯 | `script.ts` `stairs` 步、`campaign-props.ts` 折返楼梯 | **已完成** |
| 31 | 狙击 2 倍放大换成 `F` | `keyDown`、`ui.ts` 提示 | **已完成** |
| 32 | `B` 放置掩体要写进底部按键 UI | `ui.ts` `.bottom-center` | **已完成** |
| 33 | 大力丸改任务完给，且要自建模型 | `script.ts` `roof` 步 reward、`hold-models.ts` `buildStrengthPill` | **已完成** |
| 34 | 装备栏改 10 格 | `inventory.ts` `SLOTS=10`、`ui.ts` 10 格 | **已完成** |
| 35 | 皮卡钥匙要能丢弃 | `ITEMS['key-car'].droppable=true`、`dropActive` 认手上那格 | **已完成** |
| 36 | 爬上楼梯不是实体、无法交互 | `campaign-props.ts` 33 级实体台阶 + 折返平台、`roofDeck y 24.55` | **已完成** |

## 本轮新增/改写的关键实现

1. **`hold-models.ts`**：大力丸、干粉灭火器、车钥匙、急救包、汉堡/炸鸡/薯条的持有与地面建模，全部程序化生成，最长边归一到 20 cm，挂 `camera` 的 layer 1。
2. **`fire-scene.ts`**：三号公寓三层火。11 个加色锥体 + 2 个白热核心 + 点光源闪烁、72 个浓烟精灵、48 个白雾精灵；命中点在火根 `point.y+.35*scale`，所以「对准火根喷」才有效。
3. **`dropHeight()`**：先按玩家腰高向下，再退化到地面高度，最后才高空射线——这一类「掉落物被屋顶盖住」的根因全部收敛到这一个函数。
4. **`resetCampaignField()`**：死亡重来、换步骤、清场三处共用，把敌人、Boss 状态、隐藏队列一次性归零。
5. **行尾不统一**：该仓库 `dorm.ts` 是 LF，`world.ts`/`script.ts` 是 CRLF；批量改文件必须 `raw.replace(/\r\n/g,'\n')` 处理后再还原，否则整个文件会被写成一行。

6. **手上的东西有手**：uildHeldProp() 在 15 cm 量级的道具下方补一块手套 + 一段袖口，喷白雾的原点从相机中心挪到喷嘴（右 .22 / 下 .26 / 前 .34），并按相机四元数取右向与上向——这样「拿在手上」和「从喷嘴喷出去」才都能看见。
7. **QA 探针只读真身**：window.__game 是 installQA() 造的字面量对象，直接写 __game.firing = true 只改到探针壳、动不了游戏本体；凡是要改内部状态，都得在 installQA() 里补一条方法（如 ireHold(v)）。

## 验收

```powershell
cd last-light
npx tsc --noEmit                                        # 无输出
node --experimental-strip-types --test tests/*.test.ts   # 31 pass / 0 fail
npm run build                                           # ✓ built
node scripts/buground-qa.mjs                            # 11 项场景断言
node scripts/minigame-qa.mjs                            # CPR + AED 三段
node scripts/fire-qa.mjs                                # 三层火 + 灭火器 + 结算
node scripts/stairs-qa.mjs                              # 折返楼梯逐级升高、顶端可站
node scripts/hud-qa.mjs                                 # 十格槽位、横幅不叠、剩余敌人放大
node scripts/reset-qa.mjs                               # 死亡重来不叠兵、NPC 可击杀、钥匙可丢
```

报告落在 `last-light/artifacts/*-qa.json`，截图在 `last-light/artifacts/shots/`。
