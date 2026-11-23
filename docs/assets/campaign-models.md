# 战役素材：抓取、验货与落地（2026-11-20）

对应施工计划 [`docs/design/bugfix-plan.md`](../design/bugfix-plan.md) 的 B1 建模批。
本页记录**已经在仓库里的**素材，以及**还需要人工取一回**的可选升级件。

前提：本机没有装 Blender（`Get-Command blender` 为空、`C:\Program Files\Blender Foundation` 不存在），
所以减面/归一**不做离线烘焙**，几何原样入库，尺寸与原点在运行时由
[`last-light/src/prop-models.ts`](../../last-light/src/prop-models.ts) 归一到厘米。
需要真正的减面/拆件时，仓库里已有 `@gltf-transform/*`（`node_modules` 内），走脚本而不是 Blender。

## 四个脚本

| 脚本 | 作用 |
|---|---|
| `last-light/scripts/fetch-models.mjs` | 按清单把公开素材下载到 `models-src/_incoming/<分组>/`，同时写 `fetch-log.json`（含 SHA-256、来源页、许可）。`node scripts/fetch-models.mjs props npc tiles fp-arms` 可只跑某几组 |
| `last-light/scripts/inspect-glb.mjs` | 纯 Node 读 GLB 头：三角面、顶点、mesh 数、骨骼关节、动画名与时长、包围盒、节点缩放、贴图。`node scripts/inspect-glb.mjs <文件或目录>`，加 `--json` 出 JSON |
| `last-light/scripts/promote-campaign-models.mjs` | 把验过的件加 `c_` 前缀写进 `public/models/campaign/`，生成 `campaign/manifest.json` 与 `public/models/licences/c_*.json`（一物一档），并把贴图放到 `public/textures/` |
| `last-light/scripts/fbx-to-glb.mjs` | 扫目录里所有 `.fbx` 转成同名 `.glb`（骨骼+动画保留）。Quaternius / Mixamo 那种只发 FBX 的包靠它进流程；`--force` 可重转 |

全流程可重跑、幂等：

```bash
cd last-light
node scripts/fetch-models.mjs                        # 下载（已存在则跳过）
node scripts/fbx-to-glb.mjs                          # 你手动丢进来的 .fbx 全部转 .glb
node scripts/inspect-glb.mjs models-src/_incoming    # 验货（.glb / .gltf 都吃）
node scripts/promote-campaign-models.mjs             # 落盘 + 写清单
node scripts/inspect-glb.mjs public/models/campaign  # 复核
```

## 已落地：19 个模型 / 6 张贴图

`public/models/campaign/`（`sizeCm` 是运行时归一后的最长边，`bottom` 表示原点在落地面）：

| 文件 | 用途 | 三角面 | 关节/动画 | 最长边 | 许可 | 作者 |
|---|---|---|---|---|---|---|
| `c_coin.glb` | 击杀掉落金币 | 206 | — | 9 cm | CC0 1.0 | Quaternius |
| `c_medkit.glb` | 急救包 | 754 | — | 26 cm | CC0 1.0 | Poly by Google |
| `c_burger.glb` | 汉堡 | 828 | — | 14 cm | CC BY 4.0 | jeremy |
| `c_fries.glb` | 薯条 | 2,084 | — | 14 cm | CC BY 4.0 | Poly by Google |
| `c_chicken.glb` | 炸鸡 | 248 | — | 16 cm | CC0 1.0 | hat_my_guy |
| `c_car_key.glb` | 皮卡钥匙 | 1,574 | — | 11 cm | CC0 1.0 | iPoly3D |
| `c_ammo_can.glb` | 弹药箱 | 10,071 | — | 26 cm | CC0 1.0 | Poly by Google |
| `c_bandage.glb` | 绷带 | 352 | — | 15 cm | CC BY 4.0 | Poly by Google |
| `c_rope.glb` | 拔河绳 | 630 | — | 100 cm | CC BY 4.0 | Poly by Google |
| `c_ammo_box.glb` | 弹药补给箱 | 784 | — | 32 cm | CC0 1.0 | Poly Haven |
| `c_crate_military.glb` | 军械箱 | 2,183 | — | 92 cm | CC0 1.0 | Poly Haven |
| `c_crate_wood.glb` | 木箱 | 1,500 | — | 72 cm | CC0 1.0 | Poly Haven |
| `c_npc_teacher_male.glb` | 男老师 | 6,634 | 248 关节 / 24 段 | 178 cm | CC0 1.0 | Quaternius |
| `c_npc_teacher_female.glb` | 女老师 | 1,908 | 41 / 10 段 | 165 cm | CC0 1.0 | Quaternius |
| `c_npc_student_male.glb` | 男学生 | 1,852 | 31 / 11 段 | 172 cm | CC0 1.0 | Quaternius |
| `c_npc_student_female.glb` | 女学生 | 2,776 | 31 / 11 段 | 163 cm | CC0 1.0 | Quaternius |
| `c_arms_rifle.glb` | 第一人称持枪双手 | 13,704 | 静态姿态 | — | CC BY 4.0 | DJMaesen |
| `c_arms_pistol.glb` | 第一人称持枪双手 | 13,704 | 静态姿态 | — | CC BY 4.0 | DJMaesen |
| `c_arms_reload.glb` | 换弹手臂 | 24,710 | 49 / 24 段（`reload_ak74_*`、`reload_awp_*`、`reload_desert_eagle_*`） | — | CC BY 4.0 | DJMaesen（手臂）；骨架动画来源待核 |

贴图（`public/textures/`，ambientCG，**CC0 1.0**，均为 WebP 三张一套）：

| 目录 | 物料 | 用途 |
|---|---|---|
| `textures/tiles139/` | Tiles139 color / normal / rough | 行政楼室内地砖（`#1`） |
| `textures/paving138/` | PavingStones138 color / normal / rough | 广场铺装，备用 |

### 命名与目录约定

- 一切战役素材加 `c_` 前缀放 `public/models/campaign/`，贴图放 `public/textures/<物料名>/`。
- `campaign/manifest.json` 是唯一台账：`file / bytes / sha256 / kind / sizeCm / anchor / use / source / page / author / license / tris / joints / animations`。
- 许可一件一档：`public/models/licences/c_*.json`，另有 `campaign-atlas.json` 汇总。

### 待办：署名

`credits.html` 目前没有这几件。**CC BY 4.0 的五件必须署名**（CC0 的不强制，但建议一起列）：

```
c_burger.glb          — CC BY 4.0 — jeremy（Poly by Google 平台分发）
c_fries.glb           — CC BY 4.0 — Poly by Google
c_bandage.glb         — CC BY 4.0 — Poly by Google
c_rope.glb            — CC BY 4.0 — Poly by Google
c_arms_rifle.glb      — CC BY 4.0 — DJMaesen「Fps arms」sketchfab.com/3d-models/fps-arms-9452ce4cddde4110a4fd73e555a8e412
c_arms_pistol.glb     — 同上
c_arms_reload.glb     — 同上（手臂网格）；骨架与 24 段换弹动画来源待核
```

## 还需要人工下载的（可选升级，不影响开工）

下面这些**要么需要登录态，要么需要浏览器点同意**，脚本抓不到。都不是当前 26 条的阻塞项。

### 0. 先看格式：什么能直接吃，什么吃不了

| 你下到的 | 能不能用 | 处理方式 |
|---|---|---|
| `.glb`（单文件二进制 glTF） | **最好** | 直接丢进 `models-src/_incoming/<分组>/` |
| `.gltf` + `.bin` + `textures/`（分离式 glTF） | **可以** | 整个文件夹一起丢进去；`inspect-glb.mjs` 已支持 `.gltf` |
| `.fbx` | **可以，需一步转换** | `node scripts/fbx-to-glb.mjs models-src/_incoming/npc`（FBX2glTF 已装好、已实测） |
| `.obj` | 只留网格、**没有骨骼和动画** | 不适合角色，只适合静物 |
| `.blend` | **不行** | 本机没有 Blender（`Get-Command blender` 为空），`.blend` 打不开也转不了 |

`.blend` 实在只有这个版本时的两条绕路：

1. **Quaternius 官网选 FBX**——他们的 pack 页明确写的是「In FBX, OBJ and Blend formats」，
   Drive 文件夹里同样是按格式分开的子目录，取 FBX 那个就行。
2. **Sketchfab 中转**——把 `.blend` 上传到 Sketchfab（免费账号，自动转换）→ 下载 **glTF**。
   等于借它的服务器当转换器。

FBX → GLB 这条链已经在本机跑通（用 three.js 的 Samba Dancing 当样本：55,320 面、104 关节、
1 段 18.167 s 动画、`mixamorig:` 前缀完整保留 → 与项目 `asset-library.ts:46 boneKey()` 的剥前缀逻辑对得上）。
脚本是 `last-light/scripts/fbx-to-glb.mjs`，转换器在 `models-src/_tools/node_modules/fbx2gltf`
（10.5 MB，已装，不进 `public/`）。

### 1. 更精细的第一人称手（想要「真人手」而不是模型手）

- Sketchfab **「Fists (2025) | First Person Animations」**——10,646 面，**16 段第一人称动画**（含出拳/换手），
  CC Attribution：<https://sketchfab.com/3d-models/none-c7e8f959c4094be991b02213d4e66c20>
- Sketchfab **「[GameReady] Knife [Rigged]」**——1,532 面带骨骼短刀，CC 授权：<https://sketchfab.com/3d-models/none-9614510a2fdf4a89946e720616004985>
- 下载方式：Sketchfab 需登录 → Download → **glTF**；包里通常是 `.zip`，解压出 `scene.gltf` + `bin` + `textures`，
  或直接给 `.glb`。丢到 `last-light/models-src/_incoming/fp-arms/` 即可，我照着 `promote-campaign-models.mjs` 加一行就进来。

### 2. 更写实的老师/学生（Sketchfab 有，下面全部是 `downloadable` + CC BY，实测面数）

Sketchfab 的搜索 API 可以匿名查（`https://api.sketchfab.com/v3/search?type=models&downloadable=true&animated=true&q=...`），
但**下载必须登录**，所以这一节是给你点链接用的。API 不返回骨架状态，看页面上的 `Rigged` 标签确认。

**写实档（照片扫描人物，风格最接近"真人"）**

| 模型 | 面数 | 动画 | 作者 / 许可 | 适合 |
|---|---|---|---|---|
| [Nathan Animated 003 – Walking 3D Man](https://sketchfab.com/3d-models/nathan-animated-003-walking-3d-man-143a2b1ea5eb4385ae90a73657aca3bc) | 21,506 | 1 段走路循环（30 fps） | renderpeople / CC BY | 男老师、男学生 |
| [Sophia Animated 003 – Animated 3D Woman](https://sketchfab.com/3d-models/sophia-animated-003-animated-3d-woman-dc448c3be0e74f96a55fb475a13433cf) | 16,475 | 1 段站立待机循环 | renderpeople / CC BY | 女老师、女学生 |

这两件是 Renderpeople 的商用级扫描件被作者免费放出，写实度远高于现有 Quaternius 低模。
代价：只有 1 段循环动画，且面数是现有 NPC 的 3–10 倍。要 Idle + Walk + Talk 三态，
得自己补动画（Mixamo 自动绑定后重定向）或者每态存一份模型切换——**建议先只拿一件男的一件女的试水**。

**游戏档（低模 + 多段动画，接进来最省事）**

| 模型 | 面数 | 动画 | 作者 / 许可 | 适合 |
|---|---|---|---|---|
| [Low poly ordinary man in shirt and pants](https://sketchfab.com/3d-models/low-poly-ordinary-man-in-shirt-and-pants-f658b9e1bb324f2ab1e9f00d7d6b4065) | 3,296 | **11 段** | Agor_ / CC BY | 男老师（衬衫长裤，校园里最像老师的一件） |
| [Bearded man – Low poly animated](https://sketchfab.com/3d-models/bearded-man-low-poly-animated-5718a53d18a142f686b1d9f02a637773) | 3,480 | **10 段** | Agor_ / CC BY | 男学生、门卫 |
| [Casual NPC Woman (Free Low-Poly)](https://sketchfab.com/3d-models/casual-npc-woman-free-low-poly-3d-model-48902da4e3f8494b80e349a3cb819385) | 6,498 | 1 段 | Stas_SayHallo / CC BY | 女学生（**Mixamo 骨架**，重定向最省事） |
| [Business Female_1/2/3/4 – Low Poly Style](https://sketchfab.com/3d-models/business-female-3--low-poly-style-187cc3d5af4341d58615d7201f49ecab) | 1,833–1,873 | 各 1 段 | PolytricityLtd / CC BY | 女老师（职业装，四件换色即可凑一组） |
| [Business Woman – Pacing And Talking On A Phone](https://sketchfab.com/3d-models/business-woman-pacing-and-talking-on-a-phone-309dfbc06d4f4667bc1444208cb5e451) | 8,730 | 1 段（打电话） | walteraraujo / CC BY | 女老师，任务对白场景 |

**下载步骤**：打开页面 → 登录 → `Download 3D Model` → 选 **glTF**（会得到
`scene.gltf` + `scene.bin` + `textures/` 的 zip）→ 解压到 `last-light/models-src/_incoming/npc/`，
文件夹名就是它的角色名。之后：

```bash
cd last-light
node scripts/inspect-glb.mjs models-src/_incoming/npc    # 核对面数 / 关节 / 动画段数
node scripts/promote-campaign-models.mjs                 # 我在 TABLE 里加一行，加 c_ 前缀入库
```

**另一条不用下载的路**：Mixamo（<https://www.mixamo.com>，免费 Adobe 账号）挑 `Brian`（男）/`Erika`（女），
`Download` 选 **FBX Binary + T-pose**，再用 `node scripts/fbx-to-glb.mjs` 转；
同样的骨架和动作库还能直接套到上面任何一件扫描件上。Ready Player Me（<https://readyplayer.me>）
捏人后直接给 `.glb`，也是 Mixamo 骨架。

**Quaternius 官方包**（CC0）：<https://drive.google.com/drive/folders/17LibivOaUidsQhSkcxP3YYvDr0n7wIwu?usp=sharing>
—— 里面 `Animated Men` / `Animated Women` 与本次已入库的四件同源，风格最协调。
**取 FBX 那一份**（他们的 pack 页写明只有 FBX / OBJ / Blend 三种格式，没有 glTF），
解压后用 `node scripts/fbx-to-glb.mjs models-src/_incoming/npc` 一次全转。

### 3. 其它瓷砖花色（`#1` 换风格时）

ambientCG，CC0，页面直接 Download（1K JPG/PNG 三张一套）：

- Tiles139（本次用的，灰白哑光）：<https://ambientcg.com/view?id=Tiles139>
- Tiles141：<https://ambientcg.com/view?id=Tiles141>
- Tiles143：<https://ambientcg.com/view?id=Tiles143>
- Tiles074：<https://ambientcg.com/view?id=Tiles074>

下载的是 `.zip`，解压出 `Color / NormalGL / Roughness` 三张，转成 WebP 丢到 `models-src/_incoming/tiles/`
按现有命名（`tilesXXX-color.webp` 等）就能被 `promote-campaign-models.mjs` 接走。

## 许可红线

- `models-src/_incoming/README.md` 里那 9 件 `needsReview: true`（红龙、夏装女、石虎、写实男、加特林、
  信号棒、C4、灭火器、AED）仍是老账，作者/许可栏空着，**不要**因为这次新增素材就把它们当成已结清。
- 本页新增的件全部有明确许可：CC0（12 件）与 CC BY 4.0（7 件）。CC BY 的七件必须出现在 `credits.html`。

## 2026-11-24 新运行资源

- `last-light/public/models/boss/tiger_rigged.glb` 从既有 `tiger_parts.glb` 派生，新增 18 骨骼与七段动画；继承原资源来源和许可状态，不表示许可已核实。生成脚本为 [rig_tiger.py](../../last-light/tools/blender/rig_tiger.py)。
- 滑板与加特林本轮使用项目自制程序几何，分别见 [skate-course.ts](../../last-light/src/skate-course.ts) 与 [emplaced-minigun.ts](../../last-light/src/emplaced-minigun.ts)，未启用待核实的外部滑板/加特林原件。
