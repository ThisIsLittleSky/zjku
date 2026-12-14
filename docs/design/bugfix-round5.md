# 第五轮缺陷台账（2026-11-22）

> **历史/已被取代**：本文仅保存 2026-11-22 的台账与修复现场；旧状态和验收记录不等于现行行为。请以 [`当前玩法说明`](../campaign/current-gameplay.md) 与代码为准。

本轮台账对应 2026-11-22 提交给开发的口头清单（约 26 组问题），记录「现象 → 根因 → 修法 → 涉及文件」。

## 一、界面与操作

| # | 现象 | 根因 | 修法 | 文件 |
|---:|---|---|---|---|
| 1 | 底部键位条不居中、偏右并压住右下物品栏 | `.bottom-center` 靠 `translateX(-50%)` 居中，但进场动画 `hudRise` 的终态是 `transform:none`，配 `animation-fill-mode:both` 会永久覆盖居中位移 | 键位条改用只淡入的 `hudFade`（不动 transform），并把 `max-width` 收到 `min(56vw,720px)`，1180/900 px 两档再收紧 | `last-light/src/style.css` |
| 2 | 滚轮还能翻背包格 | `bindUI` 的 `wheel` 监听调用 `cycleSlot` | 整段翻格逻辑移除，只保留 `preventDefault()`；键位条与帮助文案同步删掉「滚轮翻格」 | `last-light/src/main.ts`、`last-light/src/ui.ts` |
| 3 | 蹲下后模型实体高度不降 | `setCrouch`/`setProne` 只改布尔，碰撞胶囊始终 `capsule(.5,.35)`，眼高也不变 | 新增 `stanceHalf()`/`footOffset()`/`applyStance()`，用 rapier 的 `Collider.setHalfHeight` 实时收窄胶囊；`updateAvatar` 与眼高阻尼都按 `footOffset()` 计算 | `last-light/src/main.ts` |
| 4 | 通知书正文被手挡住 | 通知书模型自带一只右手（`weapons.ts` 里的 `hand(root,1,...)`）压在纸角 | `Equipment.build('letter')` 里把 `gun.hands` 全部摘掉，只留纸。**（2026-12-14 后续）** 已直接从 `buildLetterModel()` 删掉模型手与手部姿态修正，模型本身不再带手；参观模式也能按 `X` 取出 | `last-light/src/equipment.ts`、`last-light/src/weapons.ts` |
| 5 | 切急救包卡一下、还出现两双手 | `buildHeldProp` 每次新建材质/几何且额外挂手套与袖套，与武器自带握持手重叠；旧物件只从相机移除不释放 | 去掉手套/袖套，只留物件本体；切换前先清理并释放旧几何/材质 | `last-light/src/main.ts` |
| 6 | 拾取 AWP 卡很久 | 首次 `buildWeapon('awp')` 现建模型与贴图，主线程一次性卡住 | `init()` 末尾新增 `prewarmEquipment()`，预建常见武器后再建当前武器 | `last-light/src/main.ts` |
| 7 | 狙击镜倍率提示与实际按键不符 | 倍率切在 `F` 上，HUD 每帧覆盖成「B 切换倍率」 | 倍率切换改 `T`（`F` 只做交互），HUD、帮助面板、`ui.ts` 文案统一为 `T` | `last-light/src/main.ts`、`last-light/src/ui.ts` |
| 8 | 上车后车身挡住准星 | 驾驶第三人称机位偏低，`lookAt` 只抬到 `vp.y+1.15` | `camY` 抬到 `4.3`（最低 2.2），`lookAt` 抬到 `vp.y+3.4` | `last-light/src/main.ts` |

## 二、流程与台词

| # | 现象 | 根因 | 修法 | 文件 |
|---:|---|---|---|---|
| 9 | 行政楼到站，老师话刚出来就消失 | `enterStep` 无条件 `host.say(step.speech)`，下一步紧接着再 `say`，`Dialogue` 直接替换队列 | 新增 `speechWhen?:'enter'|'interact'`：进圈/叙述/守点才进场说，交谈/交互/QTE/拾取等按 `F` 或真进 QTE/真捡到才说；`update()` 在 `host.isTalking()` 时直接返回 | `last-light/src/campaign/{types,runner,script}.ts`、`last-light/src/main.ts` |
| 10 | 领完试验田奖励刚上车就听到胡先锋 | 同上，章节 `speech` 在步骤进场即播 | 同上：虎先锋相关台词绑到「与寝室楼交互」那一步 | `last-light/src/campaign/script.ts` |
| 11 | 刚答完计算机学长题，宿管就喊火 | 同上，`fire` 步的 `speech` 在进场播 | 拆成「宿管交谈（给灭火器）」+「灭火」两步，灭火台词只在宿管说完、玩家靠近火场后开口 | `last-light/src/campaign/script.ts` |
| 12 | 至真楼楼顶任务没完成就发信号棒 | 信号棒挂在 `roof`（到达即完成）的 `drops` 上 | 信号棒移到「打掉侦察无人机」那一步的 `drops`，清完无人机才落地 | `last-light/src/campaign/script.ts` |
| 13 | 对话结束后 NPC 打不掉 | 射线先撞静态几何/骨骼包围体，NPC 命中被吞 | `castShot` 增加 `npcAlongRay()`：NPC 圆柱（半径 .62）与射线求交，并用 `campus.solids` 复核遮挡；命中即 `hurtNpc` | `last-light/src/main.ts` |
| 14 | 拔河到 99% 就是过不去 | `pull` 只在 `updateTug` 衰减之后判 `>=1`，`pressTug` 顶到 1.0 下一帧被拽回 0.997 | `pressTug` 末尾直接 `if(this.pull>=1)this.finish(true);` | `last-light/src/campaign/qte.ts` |
| 15 | 拔河对面 5 人打不死/打死又复活 | `spawnTugCrew` 会把 `dead` 的 NPC 重置回满血可见；`openQte` 先算人数再刷人 | 删掉复活逻辑；只在场上没有拔河学生时才补刷；人数在刷完后统计 | `last-light/src/main.ts` |
| 16 | 提示文字教玩家先开枪打人 | `qte.ts` 的拔河提示写死「（可以先开枪把人打掉）」 | 删除该句 | `last-light/src/campaign/qte.ts` |
| 17 | 拔河绳方向错（南北向） | 绳身沿 Z 轴铺、地桩与红布都在 Z 上 | 绳身改沿 X 轴 11 m，地桩移到 `x-HALF`，红布与站位圈按 X 排布，`setTugPull` 同步改 X 位移 | `last-light/src/campaign-props.ts` |

## 三、奖励、物品与数值

| # | 现象 | 根因 | 修法 | 文件 |
|---:|---|---|---|---|
| 18 | 灭火器又被塞进手里，墙上还写着「灭火器在你手上」 | `spawnFireZone`/`startFire` 直接 `grantItem` + `holdItem` | 改为宿管交谈步把灭火器摆在楼门口（`drops`），进火场只检查背包里有没有、没有就补一个在地上的；台词同步改 | `last-light/src/main.ts`、`last-light/src/campaign/script.ts` |
| 19 | 灭火器/信号棒/C4/大力丸/打火机掉地上没建模 | `PICKUP_MODELS` 没有这些条目，`dressPickup` 直接 return，只剩占位方块 | 新增 `primitivePickup()` 生成红瓶灭火器、信号棒、C4、药瓶、打火机；`install()` 统一替换占位并重新贴地（`baseY - .12`） | `last-light/src/prop-models.ts` |
| 20 | 奖励展示时模型又冒出来（行政楼东北角小屋） | 占位方块一直可见，真模型异步到位后才替换 | 占位块初始 `visible=false`，真模型到位或加载失败才决定显示哪一层 | `last-light/src/main.ts`、`last-light/src/prop-models.ts` |
| 21 | 炮弹子弹占背包格 | `grantItem` 对 `ammo-*` 也走占格分支 | `grantItem` 开头对 `kind==='ammo'` 直接累加 `reserve` 并返回，永不占格 | `last-light/src/main.ts`、`last-light/src/campaign/inventory.ts` |
| 22 | 大力丸只拔河省力，体力还是 100 | 冲刺 `clamp(...,0,100)`，HUD 宽度直接按百分比 | 新增 `maxStamina`（默认 100），吃下大力丸置 500 并回满；冲刺与 HUD 宽度都按 `maxStamina` 折算 | `last-light/src/main.ts` |
| 23 | 试验田战利品埋进土里 | 掉落 y 用 60 m 高空射线取顶面，土台/垄高不一致 | 掉落统一经 `dropHeight` + `install()` 重新按模型最低点贴地；试验田本身也改成了平整停车场 | `last-light/src/main.ts`、`last-light/src/prop-models.ts` |

## 四、场景与关卡布置

| # | 现象 | 根因 | 修法 | 文件 |
|---:|---|---|---|---|
| 24 | 试验田南侧横竖大绿块看不懂 | 那是九条垄（`.18` 高）、26 块干草/土块和远端代理 | `buildTestField` 整段重写为停车场：沥青地坪、路缘石、两排车位白线、两盏场灯、门岗亭、「停车场」标牌；玉米/垄/远端代理/绿篱土带全删 | `last-light/src/grounds.ts` |
| 25 | 知行楼圆楼楼梯卡人 | 敌人生成环半径 34 m 覆盖楼梯口 | 改成圆楼近处四个空地生成点 `(-64,118)`、`(-36,118)`、`(-64,90)`、`(-36,90)`，避开楼梯 | `last-light/src/campaign/script.ts` |
| 26 | 心肺复苏/AED 期间看不到伤员，救完才现身且脚埋地 | 射线从 60 m 高空取面会命中树冠/上层楼板；`syncQuestCard` 先铺伤员，随后 `resetCampaignField()` 又 `clearCasualty()` | 追踪射线改从玩家头顶 +2 m 向下 6 m；`resetCampaignField()` 的调用顺序移到铺伤员之前；`closeQte()` 不再立刻删人 | `last-light/src/main.ts` |
| 27 | 三号公寓地砖上长草 | 中庭草坪没排除铺装区域 | 该草坪加 `holes:[[173.1,-190.5,51.2,40]]` | `last-light/src/world.ts` |
| 28 | 三号公寓东侧楼朝向错、门脸不朝西 | 补楼只有体块，没有西立面；门厅盒落在中庭正中 | 补楼加朝西的 5×9 窗阵、窗台与入口雨棚；门厅从 `(165.5,-190)` 移到 `(195,-190)` 贴东楼西面 | `last-light/src/world.ts`、`last-light/src/dorm.ts` |
| 29 | 中庭地板上有个独立长方体 | 就是上面那个落在中庭中央的门厅盒 | 随门厅迁移一并消失 | `last-light/src/dorm.ts` |
| 30 | 三面楼的火悬空飘着 | 三个火点全挤在 `x=161.2`，离东楼西立面 38 m | `FIRE_POINTS` 改九团：北楼南面 `z=-211.6`、南楼北面 `z=-169.9`（`x=170/181/191`）、东楼西面 `x=199.6`（`z=-197/-190.5/-184`），每面 `y=1.6/5.4/9.2` 三层 | `last-light/src/main.ts` |
| 31 | 虎先锋用小兵模型、石虎雕像不见 | Boss 初始 `mesh.visible=false`，异步资产到货时判 `ok && drone.mesh.visible` 永假；雕像只在 `chapter===5` 的 `syncQuestCard` 里建 | 异步分支改为只要资产加载成功就替换；雕像保持在中庭并随第 5 章建立 | `last-light/src/main.ts` |
| 32 | 楼顶狙杀没有指引、敌人不像敌人 | 原 `snipe` 是可选支线，敌人是普通狙击手 | 改为「打掉逼近的侦察无人机」：`EnemyGroup` 支持 `name`/`drone`/`hp`，无人机加旋翼机身模型并悬空 3.4 m，任务卡给出方位说明；从可选改为必须完成，`window` 放宽到 600 s | `last-light/src/campaign/types.ts`、`last-light/src/main.ts`、`last-light/src/campaign/script.ts` |
| 33 | 信号棒没有特殊使用场景 | 物品只是 `key` 类，没有使用逻辑 | 新增 `lightFlare()`：要有信号棒 + 打火机，且站在操场中央起降点 7 m 内，点燃后 `spawnHeli()`；第 13 章新增 `signal` 交互步衔接守点 | `last-light/src/main.ts`、`last-light/src/campaign/{script,runner,types}.ts` |

## 五、试玩回归里追加修掉的四处

| # | 现象 | 根因 | 修法 | 文件 |
|---:|---|---|---|---|
| 34 | 对话完的 NPC 怎么打都打不掉，血条只掉一次 | `hurtNpc` 擦伤分支只传了 `point`，`ImpactFeedback.emit` 里 `hit.object.matrixWorld` 直接抛错，这一帧的开火链被打断 | 传入真实 `object:npc.group`（并去掉多余的 `face`）；`castShot` 里 NPC 圆柱命中同样传 `object` | `last-light/src/main.ts` |
| 35 | 灭火器切到手上点不着、左键不喷 | `holdItem` 先写 `heldItem`，紧接着 `buildHeldProp` 开头的 `clearHeldProp()` 又把 `heldItem` 置空，手上永远是「未知物品」 | 先建模型再记 `heldSlot/heldItem`，并加注释说明顺序不可反 | `last-light/src/main.ts` |
| 36 | 跨章跳转后旧台词一直占着 F，新步骤按不动 | 换章不再关对话，旧台词留在队列里 | `Dialogue.cancel()` 新增「丢弃不触发回调」；`syncQuestCard` 只在**换章**时取消旧台词，章内换步不动 | `last-light/src/campaign/dialogue.ts`、`last-light/src/main.ts` |
| 37 | 信号棒点着后还得再点一次才过步，第二次却说没有信号棒 | `flareSignal` 每次都要找到 flare 才会成功 | 改成 `flareLit || lightFlare()`：已经点着就直接算成功，台词说完第二次 F 就能进守点 | `last-light/src/main.ts` |

## 验收

```powershell
cd last-light
npx tsc --noEmit -p tsconfig.json   # 类型检查
pnpm test                            # 31 条单元测试
pnpm build                           # 生产构建
node tools/runpage.mjs tools/walkall.page.js   # 15 章全流程无异常
```

- 2026-11-22 自检：`npx tsc --noEmit` 通过；`pnpm test` 31 pass / 0 fail；`pnpm build` 成功（91 modules，仅有 chunk > 500 kB 的既有警告）。
- 实测（headless Chrome + `?qa` 钩子）：15 章 43 步全部走通无异常；九团火 9 区且喷墙可降 `fraction`；拔河连打空格到 100% 立刻结算并推进到 `list`；`Z/Ctrl` 让角色包围盒从 1.8 → 1.66 → 1.48；伤员在 cpr 步就在场上且脚贴地；虎先锋 `tiger_parts` 已挂到 Boss、雕像在场；老师挨两枪（60×2）倒地；信号棒点燃后 `heli=true` 且步骤推进到 `defend`；手持灭火器 `heldItem` 正常。
- 测试同步：`last-light/tests/campaign.test.ts` 的 `fakeHost` 补 `isTalking`/`flareSignal`；`last-light/tests/architecture.test.ts` 里原「玉米与远近代理」用例改为断言停车场构件存在、玉米与远端代理已不存在。
