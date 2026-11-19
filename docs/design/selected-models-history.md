# 本轮选定人物与武器（历史记录）

> **历史状态**：本文记录模型导入前的候选清单与待办事项。后续资源状态以 [`素材来源与许可`](../assets/sources-and-licenses.md)、`last-light/public/models/manifest.json` 和实际文件为准；“模型文件尚未下载/尚未启用”等段落不代表当前项目状态。

2026-11-18：人1、人2、人4、人5、人14、武2、武8、武14。重复的人5仅保留一次，共5个人物、3件武器。

## 当前状态

已核对平台免费可下载标记与 GLB 元数据，已保存来源、作者、许可标签和导入工具。
**模型文件尚未下载，尚未在游戏中启用。** Sketchfab 下载 API 返回 401，需要用户自己的登录会话或 API token。
不能把未验证的骨骼直接接到现有士兵动画，也不能把未校准的刀剑、发射器直接放入第一人称握持位置。

## 下载清单

在对应模型页登录，选择 Download 3D Model → GLB，把文件放进同一个目录并按下列名字保存。
如果下载结果是 ZIP，保留 ZIP 并用同名 `.zip`；工具会从压缩包内读取唯一 GLB，不需要解压。
下载解压后只有 `scene.glb` 的情况，应按表格重命名，避免同名覆盖。

| 选择 | 模型 | 保存文件名 |
| --- | --- | --- |
| 人1 | [明日香 A-Pose](https://sketchfab.com/3d-models/asuka-langley-a-pose-a817da74b4274fd5b6c5c70180dcef2f) | `asuka.glb` |
| 人2 | [雷姆](https://sketchfab.com/3d-models/rem-re-zero-6d6207786efb4cbfa83d7870e8ae509d) | `rem.glb` |
| 人4 | [绫波丽](https://sketchfab.com/3d-models/ayanami-rei-c91af77c611e4928a275ac26f90fc6ac) | `rei.glb` |
| 人5 | [初音未来](https://sketchfab.com/3d-models/hatsune-miku-a25f6548a8684500ac0004559484a4f9) | `miku.glb` |
| 人14 | [芙宁娜](https://sketchfab.com/3d-models/genshin-impact-furina-8270f6dcb8c34f77b586d6c7c39afc27) | `furina.glb` |
| 武2 | [Halo 风格战斗匕首](https://sketchfab.com/3d-models/combat-knife-f27c7bf521cf4663aec9313341f9b63a) | `halo-knife.glb` |
| 武8 | [龙纹武士刀「鬼杀」](https://sketchfab.com/3d-models/dragon-katana-oni-koroshi-778d3dfe4cc549dd93c9bdc5ad78a420) | `oni-katana.glb` |
| 武14 | [GL-06 榴弹发射器](https://sketchfab.com/3d-models/game-ready-pbr-grenade-launcher-gl-06-c06031637904402c85179bfce8b73e28) | `gl06.glb` |

平台标记的 GLB 合计约268.4 MiB，正式接入需检查贴图压缩和按需加载。八项的平台许可标签均为 CC Attribution；具体作者和来源描述保存在 `scripts/selected-models.json`。角色原作权利不能仅凭上传者许可标签确定。

## 本地导入

在 `last-light` 目录执行（路径替换为实际下载目录）：

```powershell
python scripts/import-selected-models.py --from "C:\Users\SKY\Downloads\minghu-models"
```

支持先导入已下载的部分，例如：

```powershell
python scripts/import-selected-models.py --from "C:\Users\SKY\Downloads\minghu-models" --only asuka rem
```

- 不带参数：列出八个下载页面及目标文件名。
- `--dry-run`：只检查文件，不写入项目。
- `--replace`：确认替换已经导入、内容不同的模型；默认拒绝覆盖。
- `--download`：使用当前进程中用户自行配置的 `SKETCHFAB_TOKEN` 通过官方 API 下载。不要把 token 发到聊天或提交进仓库。未配置时直接报错，不会尝试其他登录渠道。

全部待导入输入通过检查后，写入 `public/models/selected/`，同时生成带 SHA-256、作者、来源、许可、骨骼节点、动画和贴图数量的 `manifest.json`。导入状态是 `imported-awaiting-adaptation`，不代表已接入或已完成视觉验证。

## 拿到实物模型后继续

1. 检查五个人物的骨骼、站姿、朝向、贴图及尺寸，决定已有动画能否重定向；缺骨骼的模型需先绑定。
2. 确定角色选择的展示位置，完成预览与游戏角色外观接入。
3. 校准匕首、武士刀、GL-06 的握把、刀刃或枪口位置；武士刀增加近战动作，GL-06 增加抛射物、碰撞和爆炸逻辑。
4. 补充游戏内署名，验证存档、武器切换、加载失败提示和浏览器画面。完成之前不将待导入模型当作可选的可玩装备。
