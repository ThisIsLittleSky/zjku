<div align="center">

# 明湖 · 光影之间

**在浏览器里走进张家口学院明湖校区**

![Three.js](https://img.shields.io/badge/Three.js-r181-202c33?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646cff?logo=vite&logoColor=white)
![Rapier](https://img.shields.io/badge/Rapier-3D-217568)
![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-45833d?logo=nodedotjs&logoColor=white)

[快速开始](#快速开始) · [实机截图](#实机截图) · [多人联机](#多人联机) · [开发与贡献](#开发与贡献) · [文档索引](docs/index.md)

</div>

![傍晚，从张家口学院南门望向明湖校区中轴线](docs/assets/screenshots/south-gate.png)

从南门出发，沿着中央草坪走到明德楼，或飞到看台上空，看看夕阳下的操场。**明湖 · 光影之间** 是一款以校园实景照片为参考搭建的 3D 网页游戏。同一座校园里，你可以自由取景、跟随新生的故事寻找失联的同伴，也可以和朋友开一间对战房。

| 模式 | 从哪里开始 |
| --- | --- |
| [校园参观](docs/project/overview.md#校园参观) | 按 `M` 从 6 条主题路线、36 个取景点中选择目的地。按 `O` 调整镜头、对照实景照片并导出 PNG。 |
| [单人战役](docs/campaign/current-gameplay.md) | 按 `X` 展开录取通知书。从南门报到到操场撤离，在 15 章故事中完成救援、灭火、滑板挑战和守点任务。 |
| [多人大逃杀](docs/design/battle-royale.md) | 2–16 人，最多 4 支队伍。选落点、搜集物资、搭建掩体，争夺最后的安全区。 |

## 快速开始

准备 **Node.js 22.12 或更高版本** 和支持 **WebGL 2** 的浏览器。推荐使用桌面版 Chrome 或 Edge。

```bash
git clone https://github.com/ThisIsLittleSky/zjku.git
cd zjku/last-light
npm ci
npm run dev
```

打开 [本地游戏首页](http://127.0.0.1:5173/)，选择模式即可开始，无需注册游戏账号。单人战役和校园参观分别保存在当前浏览器中。

第一次参观可以试试「新生报到」路线。用 `W A S D` 移动，鼠标转向，`V` 切换视角，双击空格开启或关闭飞行。

## 实机截图

点击图片查看原图。

| 主菜单 · 选择模式 | 单人战役 · 南门报到 |
| :---: | :---: |
| [![三个模式的入口与报到姓名输入框](docs/assets/screenshots/main-menu.png)](docs/assets/screenshots/main-menu.png) | [![在校门前拿起张家口学院录取通知书](docs/assets/screenshots/campaign.png)](docs/assets/screenshots/campaign.png) |
| **校园参观 · 体育场日落** | **多人对战 · 选择落点** |
| [![从跑道西北侧俯瞰足球场和看台](docs/assets/screenshots/stadium.png)](docs/assets/screenshots/stadium.png) | [![战术地图上的队伍落点与校园物资分布](docs/assets/screenshots/multiplayer.png)](docs/assets/screenshots/multiplayer.png) |

## 多人联机

1. 房主启动开发服务器，打开[多人大厅](http://127.0.0.1:5173/royale.html)，输入昵称并创建房间。
2. 同一局域网内的朋友在自己的设备上打开终端显示的 **Network** 地址，进入多人大厅，输入房主提供的六位房间码。
3. 至少两支队伍各有一人时，房主即可开始比赛。准备阶段可以在地图上选点，也可以跟随队友。

仅部署 `dist/` 可以运行单人内容。多人房间还需要同源 Node.js 服务，项目的开发和预览命令都会启动房间接口。详见[联机规则与运行说明](docs/design/battle-royale.md)。

## 开发与贡献

在 `last-light/` 目录中运行以下命令。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行自动化测试 |
| `npm run build` | 检查 TypeScript 类型并生成 `dist/` |
| `npm run preview` | 在本地预览构建结果 |

修改校园场景可以从 [world.ts](last-light/src/world.ts) 入手。战役的[章节剧本](last-light/src/campaign/script.ts)和[任务流程](last-light/src/campaign/runner.ts)分开维护，多人房间的状态与结算见 [room.ts](last-light/server/room.ts)。

欢迎在 [Issues](https://github.com/ThisIsLittleSky/zjku/issues) 报告问题。遇到场景穿模或卡住时，请附上游戏模式、所在地点、复现步骤和截图。提交 Pull Request 时，请说明改动和验证结果，涉及界面的改动可附前后对照图。

## 许可与素材

仓库目前未声明项目代码的开源许可证。校园照片、角色模型和其他第三方资源的来源及使用条件请查阅[素材与许可记录](docs/assets/sources-and-licenses.md)和[战役素材清单](docs/assets/campaign-models.md)。
