# 素材来源与许可记录

| 素材 | 来源 | 使用方式 |
| --- | --- | --- |
| 校园图片 | 用户提供的 `../image`，41 张；后续补充南门近景、明德楼南立面近景、明德楼字牌特写、知行楼**东**侧夕阳 | 建模参考；其中南门石墙近景、明德楼南侧、明德楼西南校训墙、航拍南校门、总平面图复制到 `public/references`，作为实景档案使用。 |
| 南门校名石字面 | 已改为代码生成（`steleFace()`） | 云纹白石底 + 噪点/纹脉 + 书法字体朱红单字，逐块石板一张 Canvas；原始书法照片仅作档案，不再参与 UV 采样。 |
| 校徽 | `明德楼西南，校训墙.png` | 原图 UV 区域约 (565,681)–(607,732)，保留原始低分辨率图样。 |
| 建筑、植被、花朵、道具、装备、敌我单位 | 本项目代码生成 | 无第三方模型授权依赖。阔叶和针叶使用原创 DataTexture，花瓣为实例几何；花园与试验田的树木、玉米、向日葵、杂草同为实例几何。 |
| 球场草坪、跑道橡胶、球网、裸土、草纹 | 本项目 Canvas 生成 | `sports.ts` 的割草条带（18 道）、草叶纤维、球门磨损与球网 alpha 贴图；`grounds.ts` 的草纹与褐色土壤噪声；均为 256/512/1024 画布程序绘制。 |
| 楼名金属字 | 本项目 Canvas 生成 | `model-details.ts` 的 `metalLettering()` 画 1024×256 金字贴图，透明裁切后作发光金属材质。 |
| 路面、草地、砖墙、雪粒子 | 本项目 Canvas / 几何生成 | 无外部贴图库依赖。 |
| 枪声、脚步、风声、提示音 | 本项目 Web Audio 合成 | 未使用外部录音。 |
| Three.js | npm `three`，MIT | 源码包许可证见 `node_modules/three/LICENSE`。 |
| Rapier | npm `@dimforge/rapier3d-compat`，Apache-2.0 | 物理引擎，具体声明见依赖包及对应上游项目。 |
| Vite / TypeScript / Playwright | npm，开发依赖 | 依赖许可证见各包。 |

技术参考：[Three.js 官方文档](https://threejs.org/docs/) · [Rapier JavaScript 官方文档](https://rapier.rs/docs/user_guides/javascript/getting_started_js/)。
