# 项目文档索引

[仓库首页](../README.md)提供实机截图和快速启动步骤。[开发入口](../last-light/README.md)汇总常用命令。维护规则见 [`AGENTS.md`](../AGENTS.md)。

## 文档树

```text
docs/
├── index.md                         文档索引与阅读导航
├── project/
│   └── overview.md                  项目介绍、运行方式、代码结构与性能说明
├── campaign/
│   ├── current-gameplay.md          当前战役玩法与操作规则（以代码为准）
│   ├── gameplay-upgrade-plan-2026-11-24.md  滑板、终章交互与模型动作方案及首轮实施记录
│   ├── design-review-2026-11-22.md   2026-11-22 修复前单人战役评审快照
│   ├── design-history.md            战役重制历史设计稿（仅作讨论记录）
│   └── implementation-plan-history.md  已完成的历史施工计划
├── design/
│   ├── battle-royale.md             多人房间、全校区物资、选点、建造、毒圈与决赛圈
│   ├── battle-royale-gunplay-review.md  大逃杀枪械交互实施记录、修复前对照与双端验收
│   ├── android-inventory.md         安卓 FPS 竞品调研、触屏背包设计与独立演练
│   ├── character-realism.md         人物与装备写实化设计记录
│   ├── bugfix-plan.md               2026-11-20 历史缺陷台账与施工记录
│   ├── bugfix-round4.md             2026-11-21 第四轮历史缺陷台账
│   ├── bugfix-round5.md             2026-11-22 第五轮历史缺陷台账
│   └── selected-models-history.md   候选模型导入前的历史清单
├── reference/
│   └── reference-audit.md            校园参考图片核查与建模依据
├── assets/
│   ├── screenshots/                仓库首页使用的游戏实机截图
│   ├── campaign-models.md            战役素材抓取/验货/落地与许可（现行）
│   └── sources-and-licenses.md       资源来源、授权与项目生成素材说明
└── history/
    ├── campaign-commit-summary.txt  战役重制提交摘要（历史记录）
    └── model-revision.md             按日期记录的模型与场景修订历史
```

## 按任务阅读

- **查看实机画面**见[仓库首页的截图](../README.md#实机截图)。

- **开房与组队比赛**见[明湖生存赛玩法与运行](design/battle-royale.md)，包含局域网加入方式、材料消耗和缩圈时间表。
- **核对大逃杀射击与换弹手感**见[枪械交互评估与实施记录](design/battle-royale-gunplay-review.md)，可查修复前后差异与双端验收场景。

- **体验安卓装备切换**：打开[竞品调研与安卓背包设计](design/android-inventory.md)，可安装独立 APK 或在浏览器体验同一套横屏界面。
- **校园参观与拍照**见[参观操作](project/overview.md#校园参观)，涵盖实景对照、地点传送、飞行和照片导出。
- **首次运行项目**：先看 [`项目概览`](project/overview.md)，再从 [`应用入口`](../last-light/README.md)启动开发服务器。
- **了解或修改单人战役**：看 [`当前玩法`](campaign/current-gameplay.md)；改章节时以 `last-light/src/campaign/script.ts`、`runner.ts` 为准。
- **安排滑板、C4、操场点火与模型动作改造**：看 [`2026-11-24 专项调研与计划`](campaign/gameplay-upgrade-plan-2026-11-24.md)，包含北楼北侧点位、交互顺序、Blender 制作与验收；含首轮实现与待验收差异。
- **评估战役质量与安排优化**：看 [`2026-11-22 全面设计评审`](campaign/design-review-2026-11-22.md)，区分运行复现、代码确认、设计建议与待实机项。
- **查看战役旧方案与施工记录**：看 [`设计历史`](campaign/design-history.md) 和 [`历史施工计划`](campaign/implementation-plan-history.md)，不要将其待办/状态当作现行规则。
- **理解模型风格与素材**：看 [`人物与装备设计`](design/character-realism.md)、[`素材与许可`](assets/sources-and-licenses.md)；候选模型旧清单见 [`历史候选清单`](design/selected-models-history.md)。
- **查校园照片依据**：看 [`参考图核查`](reference/reference-audit.md)。
- **追溯已处理的 bug**：看 [`前三轮历史台账`](design/bugfix-plan.md)、[`第四轮历史台账`](design/bugfix-round4.md) 与 [`第五轮历史台账`](design/bugfix-round5.md)。这些是当时的修复快照；当前玩法以 [`当前战役说明`](campaign/current-gameplay.md) 与现行代码为准。
- **加/换素材**：看 [`战役素材与许可`](assets/campaign-models.md)（抓取脚本、实测面数、命名与署名要求）。
- **追溯历史模型调整**：看 [`模型修订记录`](history/model-revision.md)。
- **查看战役重制提交摘要**：看 [`历史提交摘要`](history/campaign-commit-summary.txt)。

## 文档边界

项目维护的说明、设计、参考和历史记录归入此目录。随模型、依赖或发布内容分发的许可原件和第三方文件继续留在原资源目录；无需将 `node_modules/`、`dist/` 内部文档纳入本索引。
