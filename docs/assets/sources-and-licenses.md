# 素材来源与许可记录

## 校园导览与主菜单实景

导览和取景面板使用项目提供的校园照片。以下五张从仓库 `image/` 原样复制到 `last-light/public/references/`，用于浏览器运行时加载。

- [行政办公楼](../../image/行政办公楼.png)
- [知行楼南侧](../../image/知行楼南侧.png)
- [操场西北](../../image/操场西北.jpg)
- [食苑西部](../../image/食苑西部.png)
- [一号公寓](../../image/1号公寓.png)

另外复用原有的[南门石墙近景](../../last-light/public/references/南门石墙近景.jpg)、[明德楼南侧](../../last-light/public/references/明德楼南侧.jpg)和[南校门航拍](../../last-light/public/references/航拍南校门5.jpg)。上述记录仅说明素材来源，不新增对外授权。

## 2026-11-18 写实人物与装备

已引入可商用的第三方人物、蒙皮手臂、动画与武器，旧表中“人物/装备全部由代码生成”的说明仅适用于程序备用模型。

完整作者、原作链接、许可与修改说明见[游戏内素材与许可](../../last-light/public/credits.html)。下载文件、SHA-256、逐材质贴图通道及动画名称见[清单](../../last-light/public/models/manifest.json)，原作者平台许可元数据保存在 `last-light/public/models/licences/`。

| 用途 | 作者 / 资源 | 许可 |
| --- | --- | --- |
| 战术服蒙皮人物及 PBR 贴图 | DanlyVostok / Military tactical suit | CC BY 4.0 |
| 动画驱动骨架 | BAMEN / FREE Military Soldier RIGGED | CC BY 4.0 |
| 通用角色动作 | Quaternius / Universal Animation Library 1 & 2 Standard | CC0 |
| 源 GLB 内附加的动作捕捉片段 | Ian Mason、Sebastian Starke、Taku Komura / 100STYLE | CC BY 4.0 |
| AK 几何及替换材质 | taradavies；AetherRadar / Operation Steel Tide | CC0；MIT |
| 狙击枪视觉模型 | ErhanMatur / AWM | CC BY 4.0 |
| 沙漠之鹰 | ELIZION / Desert Eagle | CC BY 4.0 |
| 第一人称手臂及外部 WebP 贴图 | DJMaesen / Fps arms | CC BY 4.0 |
| 第一人称骨架和握持模板 | Cransh / FPS AK-74m animations、FPS animations sniper rifle | CC BY 4.0 |

GLB 分发来源为 cktang88/3d-fps 和 AetherRadar/operation-steel-tide，保留了其此前修改的说明。未复制其游戏源代码或 Fab 限制分发的模板动画。当前换弹/拉栓仍由项目动画逻辑驱动，角色动作使用导入动作片段。AWM 用于既定 AWP 装备槽的视觉表现，游戏数值未因此改变。

约 21.4 MiB 模型与 0.4 MiB 手臂贴图均在本地发布目录，不依赖运行时第三方 CDN。不同材质拥有不同的贴图通道，清单中逐项记录，未声称每个材质均含四张独立贴图。

| 素材 | 来源 | 使用方式 |
| --- | --- | --- |
| 校园图片 | 用户提供的 `image/`，41 张；后续补充南门近景、明德楼南立面近景、明德楼字牌特写、知行楼**东**侧夕阳 | 建模参考；其中南门石墙近景、明德楼南侧、明德楼西南校训墙、航拍南校门、总平面图复制到 `last-light/public/references`，作为实景档案使用。 |
| 南门校名石字面 | 已改为代码生成（`last-light/src/architecture.ts` 的 `steleFace()`） | 云纹白石底 + 噪点/纹脉 + 书法字体朱红单字，逐块石板一张 Canvas；原始书法照片仅作档案，不再参与 UV 采样。 |
| 校徽 | `image/明德楼西南，校训墙.png` | 原图 UV 区域约 (565,681)–(607,732)，保留原始低分辨率图样。 |
| 建筑、植被、花朵、道具，以及备用程序人物和装备 | `last-light/src/` 项目代码生成 | 这些程序资源无第三方模型授权依赖；阔叶和针叶使用原创 DataTexture，花瓣为实例几何；花园与试验田的树木、玉米、向日葵、杂草同为实例几何。默认人物与装备采用本表及发布目录清单中记录的资源。 |
| 球场草坪、跑道橡胶、球网、裸土、草纹 | `last-light/src/` Canvas 生成 | `sports.ts` 的割草条带（18 道）、草叶纤维、球门磨损与球网 alpha 贴图；`grounds.ts` 的草纹与褐色土壤噪声；均为 256/512/1024 画布程序绘制。 |
| 楼名金属字 | `last-light/src/model-details.ts` Canvas 生成 | `metalLettering()` 画 1024×256 金字贴图，透明裁切后作发光金属材质。 |
| 路面、草地、砖墙、雪粒子 | `last-light/src/` Canvas / 几何生成 | 无外部贴图库依赖。 |
| 枪声、脚步、风声、提示音 | `last-light/src/sound.ts` Web Audio 合成 | 未使用外部录音。 |
| Three.js | npm `three`，MIT | 源码包许可证见 `node_modules/three/LICENSE`。 |
| Rapier | npm `@dimforge/rapier3d-compat`，Apache-2.0 | 物理引擎，具体声明见依赖包及对应上游项目。 |
| Vite / TypeScript / Playwright | npm，开发依赖 | 依赖许可证见各包。 |

技术参考：[Three.js 官方文档](https://threejs.org/docs/) · [Rapier JavaScript 官方文档](https://rapier.rs/docs/user_guides/javascript/getting_started_js/)。

## 2026-11-24 新运行资源

- `last-light/public/models/boss/tiger_rigged.glb` 从既有 `tiger_parts.glb` 派生，新增 18 骨骼与七段动画；继承原资源来源和许可状态，不表示许可已核实。生成脚本为 [rig_tiger.py](../../last-light/tools/blender/rig_tiger.py)。
- 滑板与加特林本轮使用项目自制程序几何，分别见 [skate-course.ts](../../last-light/src/skate-course.ts) 与 [emplaced-minigun.ts](../../last-light/src/emplaced-minigun.ts)，未启用待核实的外部滑板/加特林原件。
