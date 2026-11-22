# 建筑修订记录

依据用户反馈：校园像最重要；校训墙面西、食苑面西、食坊面北；南门与明德楼需要完整重做。

当前地块状态（2026-11-18 收尾）：20 处地块中，两处"国际学术交流中心"确定为未建 —— 西侧改成花园公园（`西区花园`），东侧改成试验田荒地（`东区试验田`，玉米 + 向日葵）；其余按原设计建造。知行楼的庭院与非建侧立面在**东**面（用户更正：参考照片是东侧）。

## 明德楼

对照 `明德楼南侧2.jpg`、`明德楼西侧2.png`、`明德楼北.png`、`明德楼东北.png` 和九张南门航拍，移除错误的红砖侧翼。

- 两条平行白色主体分别独立建模，南侧 110×20、北侧 128×22 游戏米，尺寸为估算。
- 南北立面分层：玻璃底层、深色背景、独立窗片、金属窗框、突出白色竖格栅、楼层横梁与屋顶女儿墙。
- 东西端面单独处理深色玻璃竖带和外挑灰色横构件。
- 开放西侧庭院、二层连接体与高层玻璃连接体。
- 南侧宽台阶、平台、入口雨篷；北面倒三角支撑及“明德楼 / MING DE BUILDING”标识。
- 东北多边形悬挑低层体块、收分曲面下部、条窗、屋面、浅水景与木栈道。

## 南门

对照 `航拍南校门5.jpg`、`航拍南校门6.jpg`、`航拍南校门7.jpg`，以及本轮用户补充的南门近景：

- 连续石墙 33.8×2.88 游戏米、厚 0.72；五块后倾石板高 3.7 米、面宽 3.2 米、顶宽 2.8 米、后倾 0.62 米、间距 6.0 米（2026-11-18 由 3.72/3.24/0.65/6.5 调整，尺寸仍是视觉估计）。
- 字面从"照片四角 UV 采样"改为程序生成：`steleFace(char)` 画云纹白石底 + 噪点/纹脉，再以书法字体逐字写朱红单字；几何为 ShapeGeometry 梯形正面（顶点随高度后退 slope），材质双面。原始照片仍留在 `public/references/南门石墙近景.jpg` 作档案，不再参与 UV。
- 中央墙两侧保留通行开口，两侧玻璃门卫室、屋顶压边和阶梯式白墙板。
- 延伸围墙、栏杆、地轨、排水沟与灯杆。
- 补充门外入口广场、中间草坪及边缘，不再在原先 z=208 的位置提前截断外部场景。

## 朝向

坐标约定：北为 -Z，西为 -X。不是仅转文字：建筑入口、台阶、立面装饰和标识共同旋转。

- 校训墙：法线 (-1,0,0)，保留原图徽标与书法，补左侧双排镂空。
- 食苑：法线 (-1,0,0)，西侧凹入口、二层平台、九道红色竖构件、屋顶集热阵列；能源物资位置同步移到西门。
- 食坊：法线 (0,0,-1)，北侧多组门、长雨篷与台阶、红砖下部与白色顶部格栅。

## 验证范围

`tests/architecture.test.ts` 在真实 Three.js 场景图和 Rapier 碰撞世界上验证朝向、南门双侧通行、中央墙实体碰撞、明德楼西庭院开放，以及模型与实例矩阵的有限数值。纹理 Canvas 在该测试中被替代，因此这类测试不能证明实际渲染画面达到实景还原要求。

已完成 Chromium / Playwright 浏览器复测，报告与近景截图见 `artifacts/campaign-qa.json`、`artifacts/architecture-qa.json`，本轮近景见 `artifacts/shots/`。此前浏览器验证受阻的状态已解除。测试可证明记录的场景与流程运行结果，不能证明实景精度或所有硬件稳定 60 FPS。

## 学院、柱廊与轴线补充

- 首页采用南门外低机位固定近景，五块校名石板作为前景，取消首页相机自动漂移；导览卡片移到天空区域，避免遮住校名。
- 用户纠正：行政办公楼楼名位于南立面西侧，已移到靠中轴的西端；知行楼楼名保留南立面东端。
- 用户确认：教育学院对应文萃楼。文萃楼保留中庭并独立制作东侧长门厅、长雨篷、玻璃竖带和学院标识。
- 致真 C 座完整入口朝北；门、阶梯与标识共用变换。加入北侧低层玻璃角厅。A/B 座入口分别保留文法学院/外语学院。
- 红砖立面采用分段砖柱与窗洞，窗框退后、窗台外挑；砖缝以世界坐标采样，避免在细柱和长墙上比例失真。
- 勤勉楼独立制作两层深柱廊、底层店面窗门和招牌板、竖向楼名、排水管与台阶。不凭空添加商户名称。
- 知行楼西移 7 游戏米、致真组团东移 12 米，使中轴两侧步道与总平面关系更接近。沿 x=±17 的通行线已做碰撞验证；这不是测绘校准。
- 南门至明德楼补两段园路、树池阵列、路缘、横道、触感铺装、排水口、座椅、花带。树木增加四种冠形与独立针叶纹理。
- 静态方体合并实例绘制，原有碰撞查询对象保留；植被以 70 米区域分组裁剪，风摆范围计入包围球。

## 2026-11-18 立面细化（南门 / 明德楼南面 / 知行楼东面 / 操场）

- 首页机位：取消南门外远景，改为南门校名石特写 —— 相机 (6, 2.15, 194) 看向 (0, 3.3, 178.9)，fov 34；石墙占画面中部，知行楼与红砖组团在墙头之上，夕阳侧光。`?menu=x,y,z,tx,ty,tz,fov` 可在开发环境锁定机位，供 `scripts/shots.mjs` 的 `menuViews` 批量比较。
- 校名石重做：五块石板改为梯形断面向后退坡（lean 0.62），正面改用 Canvas 生成的云纹白石 + 书法朱红单字（"张家口学院"逐字），不再用照片裁剪 UV，近景不再糊；石墙加竖向 2.15m 分缝、水平缝与压顶阴影槽；花带缩小花朵尺寸并提高金黄色比例。
- 明德楼南面：重写 `mingde-entrance.ts` —— 整面 110m 宽的炭灰石字牌带、金色"明 德 楼"与 "MING DE BUILDING"、雨篷净高 4.88/5.5、玻璃门墙含竖梃/横梃/蓝色安全带/暖光筒灯、花岗岩勒脚、四段不锈钢多横杆栏杆、东侧两段无障碍坡道。
- 立面幕墙（`curtain`）：竖鳍间距 1.25→0.95、鳍宽 0.17→0.12、玻璃色压暗到 #35525d~#5a7681，层间白横带加宽，使立面读作"深色玻璃条带 + 细白鳍"，接近实景照片。
- 知行楼东面（用户更正：参考照片是东侧，不是西侧）：整栋镜像——实心核心移到西端、庭院开口改朝东；南翼东端突出石塔内嵌 9.9×15.2 玻璃楼梯厅（玻璃外挑到石框之外，深凹石框、竖梃每 0.8m、横梃每 3.2m、楼板线与不锈钢压条）；北翼东端为石墙 + 一条 16.6m 高竖玻璃槽 + 每 0.7m 的竖向石缝；院内低挡墙、圆柱礼堂 188 根褐肋、弧形坡道（点与护栏旋转一并镜像）加钢扶手、十字路灯与系船柱；`buildWhiteAcademic` 改为让开东侧庭院，楼名移到南立面东段（x≈-27.5）避开石塔。
- 操场：`sports.ts` 全量重写 —— 400m 级跑道（外圈 r47/直道 48）带橡胶颗粒贴图与 8 条车道线、内场草地、64×116 人造草坪（18 道割草条带、13 万根草叶、球门磨损、纤维 bump）、完整球门（门柱/横梁/后支撑/侧链/斜拉/地锚/独立网面）、四角球旗、体育场牌与立柱。跑道尺寸放大后球门不再压在弧线上。
- 截图：`scripts/shots.mjs` 支持 `menuViews`（多机位首页）、`?menu=` 机位覆盖与 `probe` 调试接口；标准视图输出 `artifacts/shots/`。

## 2026-11-18 两处未建地块（西区花园 / 东区试验田）

- 两处"国际学术交流中心"（A 在 (-158,105) 64×61、B 在 (161,105) 67×61）都没有建成，已从 `LANDMARKS` 移除建筑并改为地块：`{name:'西区花园',kind:'park'}`、`{name:'东区试验田',kind:'field'}`，`Landmark.kind` 增加 `'park'|'field'`，小地图用绿色/土黄色块区分。
- 新模块 `src/grounds.ts`：`buildGardenPark(c,cx,cz,w,d)` —— 修剪草坪（自建 256 噪声草纹）、十字步道 + 圆形广场（半径 9.1）、八段修剪绿篱、四组花池（46 株/组，四色花）、四张长椅、木廊架（4 柱 + 7 根横档）、四盏园灯、12 棵低多边形阔叶树、`花园` 标识牌。
- `buildTestField(c,cx,cz,w,d)` —— 裸土场地（自建褐色噪声）、26 块干草/裸土斑块、9 条垄 + 每条两行玉米（约 480 株，茎 + 3 片叶 + 部分雄穗）、34 株向日葵（沿南缘与北缘）、90 丛杂草、四周铁丝围栏（每 3.4m 一根柱、两道铁丝、南侧留门）、两只农具箱与 `试验田` 标识牌。
- `world.ts` 的建造循环改为按 `kind` 分派（`park`→`buildGardenPark`，`field`→`buildTestField`），这两块地不再生成楼体；`vegetation.ts` 仍按 `LANDMARKS` 回避，因此地块内不会有随机行道树。

## 2026-11-18 抬升地砖与人行道红叶树

- 用户反馈：校园里除柏油马路外都是地砖铺装，地砖比柏油路面高出一截；另外要加入照片里那种红叶树。
- `src/world.ts` 新增 `pavedDeck()`：把原来一整块 462×492 的铺装平面拆成 3×5（再按西侧支路切 3 块）的抬升板，顶面 0.145 m，四周 0.34 m 宽花岗岩路缘（顶面与铺装齐平，向下形成台阶立面）；每块板单独克隆铺装贴图，按 1.2 m 砖距设定 repeat（`repeat = 边长/4.8`），近距离能看到砖缝网格。
- `road()` 沥青顶面降到 0.02 m（原来是 0.07，比铺装还高）；车道虚线随之落到 0.032，横道标线 0.034。铺装板带碰撞体，玩家用 `enableAutostep(.6,.25)` 自然迈上 14.5 cm 台阶。
- 其余贴地构件的 y 同步上移：`landscape.ts` 的两条中轴步道（顶面 0.16）、道牙（改成与铺装齐平、向下 0.155 的立面）、树池/花池/排水篦子/盲道砖，`world.ts` 的横道条。
- `src/vegetation.ts` 新增树种 `maple`（红叶树）：树皮 HSL(.10,.05,.60) 灰白，树冠更圆更密（10 组分枝、每组 26 片叶），叶色 HSL(.975~1.035 环绕,.58~.78,.19~.31) 深红；沿 x=±26 与 x=±104 两条步道成排布置，树下压 2 张半透明红褐落叶圆斑（`maple-leaf-litter`）。`scene.userData.treeSpecies` 同步加入 `maple`。

## 2026-11-18 操场西南角灯塔与对侧铁塔

- 参照夜间照片（西南角一根很高的灯杆 + 球场另一侧的格构铁塔）：`src/sports.ts` 新增 `floodlight(c,x,z,aimX,aimZ)` 与 `latticeTower(c,x,z,height)`，在 `buildSportsVenue()` 里调用 `floodlight(c,x-31,z+40,x,z-14)`（世界坐标 -200,-166，场地西南侧铺装上）与 `latticeTower(c,x+52,z+52)`（世界坐标 -117,-154）。
- 灯塔：1.7×0.55×1.7 混凝土基座 + 锥形杆（下半径 0.36 / 上 0.17，高 24 m）+ 10 道爬梯横档；灯头为 3.3×2.0 背板 + 遮光檐 + 4×3 排列的 12 只自发光灯格（emissive #ffe6a6，强度 2.6），整体下倾 0.5 rad 并朝向场地中心；另加 7×7 m 加色发光晕 sprite（`floodlight-halo`）和一盏 `SpotLight`（强度 6、距离 260、角 0.60、衰减 1.15，不打阴影）照亮草皮。
- 铁塔：四边形锥形格构，25 m 高，底部 1.9 m、顶 0.55 m，主肢 + 每 3.1 m 一道横撑 + 交叉斜撑，顶端 1.5×1.5 平台，带整体碰撞体。
- 连带修复：抬升铺装（`pavedDeck`）原本把操场与两处地块一起盖住了（跑道 0.09、草皮 0.132 都低于 0.145）。新增 `type Rect` + `cut(r,h)` 矩形差集，在铺装分块里挖掉三块：场地 `[-218,-120,-304,-108]`、西区花园 `[-190,-126,74.5,135.5]`、东区试验田 `[127.5,194.5,74.5,135.5]`，由 `spur()` 与 `carved` 两步生成最终板料。

## 2026-11-18 至真楼 C 座北侧（新模块 zhizhen-north.ts）

- 参照用户提供的北侧特写照片重做 C 座北立面（原来是通用开窗 + 通用入口 + 西北角玻璃盒）。新模块 `src/zhizhen-north.ts`，导出 `buildZhizhenNorth(c,b)`，由 `academic.ts` 的 `buildZhizhen()` 在 `isC` 时调用并跳过通用北侧 `brickElevation`。
- 立面基准：`LocalSite(c,b.x,b.z,FRONT.north)`，砖墙面 `wall = b.d/2 - 1.4 = 11.1`（避开本体 box 的 d-2.8）。所有构件都放在 `wall + .05~.9` 之间，靠凸出的砖框/门廊制造"凹进"观感（本体是实心 box，无法真正开洞）。
- 组成：入口门廊（10.2 m 宽、砖墩 + 过梁外挑 0.9 m、玻璃门 3.6 m 高、每 1.28 m 一道门框、4 盏筒灯、3 级台阶）→ 全高玻璃竖条（6.4 m 宽、21.6 m 高、竖梃 1.1 m / 横梃 1.2 m、浅色框 `#d8d9cf`、4 块不透明浅格）→ 3 列狭缝窗（0.62×2.5，5 层）→ 砖墙金字"数学与信息科学学院"+ 两行英文（`zhizhen-c-north-sign`）→ 单层玻璃附楼（13.4×4.9×4.2，浅色框 + 1.32 m 砖基座）→ 上层补 4 层开窗避免大面积空砖墙。
- 场地：`paverTexture()` 生成 256 篮纹砖贴图（4 色随机 + 缝线），铺 77+24 × 16 m 的砖铺装雨棚（`zhizhen-c-north-apron`，y .155，重复按 2.6 m 一块）；前一条 1.6 m 宽草带 + 4 株白桦（灰白树皮 + 浅绿冠，`zhizhen-birch`，带碰撞）。
- 测试：`tests/architecture.test.ts` 的断言由 `zhizhen-c-glass-corner` 改为检查 `zhizhen-c-north-glass-strip` / `-annex` / `-sign` / `-apron`。

## 2026-11-18 三种高度的校园路灯（新模块 lamps.ts）

- 参照两张夜间照片（细长发光庭院灯柱、低矮地埋灯与连续暖光带、路口高杆灯）：新增 `src/lamps.ts` 的 `buildLamps(c)`，在 `world.build()` 的 `furniture()` 之后调用，基高统一取抬升铺装顶面 `BASE=.145`。
- A 类 **9 m 高杆路灯**：0.9 m 底座 + 0.2 m 方钢杆（9 m）+ 2.4 m 悬臂 + 1.5×0.62 灯罩，罩下 1.24×0.44 自发光灯面；沿 `x=±119.6`（z 从 -256 到 150，间距 38）与 `z=53.6 / -76.4`（x 从 -196 到 196，间距 44）布置，带 4.5 m 圆柱碰撞。
- B 类 **3.2 m 庭院灯柱**：0.46 m 方座 + 0.13 m 细杆 + `CylinderGeometry(.20,.13,1.5)` 自发光锥形灯体 + 深色灯帽；沿中轴 `x=±15.5`（z -60..150，间距 17.5）以及北侧广场一排（x -52..-58+15.5×7，z≈-96±2.4）。
- C 类 **0.85 m 矮柱灯**：0.17×0.84 铁柱 + 顶部 0.19×0.10 暖光灯槽 + 压顶；沿 `x=±9.4`（z -64..152，间距 8.6）与四角广场点缀，带碰撞。
- D 类 **地埋灯**：半径 .19 的发光圆片贴地 y=.30，沿 `x=±8.6`（间距 11）、`x=±30`（间距 22）与南门广场一排。
- 材质：`warm`（#ffdfa6 / emissive #ffcf87 强度 2.1）用于灯面与灯槽，`soft`（#ffe2b0 / emissive #ffc887 强度 0.95）用于庭院灯体，配合既有 UnrealBloom 在黄昏有明显光晕。
- 实测：`artifacts/lamps/lamp-axis.png`（72 FPS / 944 draws）、`lamp-plaza.png`（85 FPS / 697 draws）、`lamp-road.png`（120 FPS / 288 draws）、`lamp-air.png`（75 FPS / 1084 draws）。

## 2026-11-18 首页机位拉远 + 手持晃动

- 用户要求："首页拉远一些，把张家口学院露出来，并加入晃动动态视角。"
- `src/main.ts` 的 `frame()` 首页分支重写：基准机位改为 `(7, 2.7, 216) → (-6, 3.0, 178.9)`、`fov 43`（原来的 34 只能拍到"口/学"两块石），五块石板"张家口学院"完整入画，左侧 UI 不再压字；`MENU_VIEW`（`?menu=x,y,z,tx,ty,tz,fov`）仍可覆盖基准机位。
- 动态：用 `this.menuTime` 叠加三层慢速正弦与一层微滚转，模拟手持呼吸感——
  `swayX = sin(.31t)*.62 + sin(.13t+1.7)*.34`、`swayZ = sin(.24t+2.1)*.42`、`bobY = sin(.76t)*.055 + sin(1.63t+.4)*.018`；
  注视点漂移 `driftX = sin(.19t+.8)*.9 + sin(.41t+2.4)*.28`、`driftY = cos(.33t)*.16 + sin(.69t+1.2)*.06`；
  最后 `camera.rotateZ(sin(.27t+.5)*.0045 + sin(1.1t)*.0016)` 加 0.25° 以内的滚转。
- `installQA()` 增加 `menuCamera()` 返回相机 x/y/z/roll/fov，配套 `scripts/menu-sway.mjs` 连续采样验证摆动（实测 x 3.55→3.98、y 2.61→2.65、roll 0.0023→0.0052，约 0.9 s 一次采样）。
- 截图：`artifacts/shots/menu.png`（48 FPS / 1359 draws，机位拉远后视野变大，绘制量随之上升）。

## 2026-11-18 草坪：短而密的草 + 只长在草坪上

- 需求（原话）："草要巨密集但是要短小，但是性能要好，全部的草地都要检查，不是草地的地方不要长草"。
- `src/grass.ts` 重写为三层结构：
  1. `lawnTexture(512)`：程序生成草坪贴图（26000 根 2~7 px 短草茎 + 6 色随机 + 26 处大面积斑块），替换原来那块灰绿色噪声贴图——原先远看像水泥地是这块贴图太灰。
  2. `buildGrassTufts(c,lawns,.34,.11)`：静态边缘草（每块草坪靠边 2.6 m 一圈、`.34` 网格），负责草坪轮廓的"毛边"，全校园只有一次绘制调用。
  3. `GrassField`：跟随相机的高密度草毯，世界对齐棋盘格 `spacing=.11`（约 83 丛/㎡），半径 `6.8 m`，叶高 `0.095 m`（矮、剪过草的样子），每丛 3 片叶、叶宽 `.018~.032 m`；离圆心 `0.9r` 外按距离缩到 0，避免出现环状硬边；走满 1 m 才重建一次，未使用的实例矩阵压成 0 缩放。
- 只长在草坪上：`Campus.lawns:Lawn[]` 记录每块草坪的矩形与顶面高度（`world.ts` 里 13 块 + `grounds.ts` 西区花园那块），静态草与跟随草毯都只在这张表内落点，因此铺装、马路、试验田、球场、花池、树池都不会长草。
- 场地：`src/world.ts` 草坪材质改用 `lawnTexture()`，`repeat=(w/4,d/4)`；草坪盒顶面 `y=.27` 作为草根高度（原先草根埋在盒体里，等于只有一半露出来）。
- 验证：`artifacts/grass2/{axis-close,axis-eye,lawn-wide,pave-edge,turfborder,garden,mingde-lawn,field-none}.png`；axis-close 66 FPS / 735 draws、lawn-wide 94 FPS、field-none 117 FPS（试验田确实一棵草都没有）；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 漫游天气：黑夜与下雨

- 需求（原话）："在自由探索里加入黑夜，金色夕阳，下雪，下雨调节功能。"
- `src/state.ts`：`Weather` 扩成 `'sun'|'overcast'|'snow'|'sunset'|'night'|'rain'`，`isSave` 的白名单同步；旧存档仍可读。
- `src/ui.ts`：设置的天气下拉补"黑夜""下雨"两项（现为 晴天 / 阴天 / 雪天 / 金色夕阳 / 黑夜 / 下雨），说明文字改为"漫游中按 T 依次切换"。
- `src/main.ts`：`weatherNames` / `weatherOrder=['sunset','sun','overcast','rain','snow','night']`；`setWeather()` 新增两套参数——night（elev 38、az 60、turb 14、fog #0b1420 @ .0034、sun #a9c2e0 @ .45、hemi #243449 @ .44、exposure .62）、rain（elev 26、az 200、turb 9、fog #6f7c86 @ .0064、sun #c9d4d6 @ .55、hemi #8c99a3 @ .95、exposure .74）；Rayleigh 夜晚降到 .22。
- 新增 `buildRain()`：2600 段 `LineSegments`（每段长 .55~1.1 m、100×46 m 体积、跟随相机、26~42 m/s 下落 + 2.2 m/s 侧风、落地回卷），材质 `#cbdde8` 半透明、不写深度，只有 rain 时可见。
- 新增 `buildStars()`：1600 颗星点球壳（r 430、fog:false），只有 night 时可见并缓慢自转；夜里灯光自发光与 bloom（强度 .5）一起把 LED 灯柱、地埋灯点亮。
- 雨天湿地面：`campus.snowMaterials` 除雪天提亮外，新增"雨天压暗 34% + 粗糙度 ×0.45"，雪天逻辑保持（先恢复原色再按天气插值）。
- 修复：`cinematic.ts` 的云层掩码 `mask` 未钳制，`cloudCover` 1.8 时 `mix()` 权重 >1 导致天空出现青/黄色斑块 → 加 `mask=clamp(mask,0.,1.)`。
- `src/main.ts` 漫游内 `T` 键循环天气并同步下拉与 HUD；HUD 时钟按天气显示 14:00 / 10:30 / 18:20 / 22:40 / 16:10。
- 验证：`scripts/weather-cycle.mjs` 连按 7 次 T 依次得到 sun→overcast→rain→snow→night→sunset→sun，`#weather-label`、`#temperature`、`#weather` 三者同步、无控制台错误；截图 `artifacts/weather/night/{menu,gate,axis,lamp}.png`、`artifacts/weather/rain/{menu,gate,axis,wet}.png`（62~68 FPS）；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 明德楼南侧前广场（只有两条绿化）

- 用户要求（原话）："明德楼南侧面前只有两条绿化，南侧正前面是跟楼梯一样宽的广场"，附两张雪天实拍：宽台阶正前方是整幅石板广场，两侧各一条窄绿化带（行道树 + 路缘）。
- `src/mingde-entrance.ts` 的 `buildMingdeSouth` 末尾新增前广场：以 `LocalSite(-22,-130)` 的局部坐标 `az0=12.2 → az1=34`（世界 z -117.8 → -96）铺 48 m 宽（与下层台阶同宽）的铺装分缝网格，两侧各一条 8.4 m 宽、22 m 长的树池绿化带（0.24 m 高种植土 + 花岗岩压边 + 每带 4 株树，`mingde-forecourt-trunk/crown`，带碰撞）。
- `src/world.ts` 的 `LAWNS` 里原来压在正前方的那块草坪由 `(-36,-98,32,23)` 收成 `(-36,-90,32,12)`，退到广场以南，不再挡住台阶正前方。
- 验证：`artifacts/mingde/{south-air,south-front,south-left}.png`（雪天）；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 下沉广场改到明德楼正西（三面台阶 + 校训墙在南）

- 用户更正（原话）："下沉广场在明德楼正西边，不是西南。下沉广场西边、北边和东边都有台阶可以上去；校训墙在下沉广场南边，明德楼西南，勤勉楼东南。"
- `src/sunken-plaza.ts`：`SUNKEN` 改为 `{x:-91,z:-140,w:24,d:17,depth:1.6,deck:.145}`——正好落在明德楼 A 西墙（x=-77）与 x=-112 主路东缘（-105.5）之间。
- 池体：南面整幅 0.42 m 厚挡墙 `sunken-plaza-wall-south`，北 / 西 / 东三面各由短墙夹一组台阶；`flight(side,span,at,name)` 统一步级（8 级，踏面 0.34 / 踢面 0.2，西东净宽 7.4 m、北侧 9.2 m），每级带浅色鼻线。
- 扶手：`rail(x0,z0,x1,z1,y0,y1)` 按 8 段折线生成三道横杆 + 立柱，沿坡度下降（修复了旧版把 `-a` 传进 shadow 参数导致护栏不旋转的问题）。
- 校训墙：`architecture.ts` 的 `buildMottoWall` 从"明德楼西南、南北向"改为"广场南侧、东西向"，中心 (-91,-128)，`FRONT.north` 让字面朝北（贴图不再镜像，裁切改为 `repeat(540/1184,70/884)`、`offset(560/1184,.1516)` 只取"自强 拼搏 求实 创新"字带）。
- 勤勉楼：`LANDMARKS` 中 z 由 -100 北移到 -150，使校训墙落在其东南（楼南面 z=-137，墙 z=-128；楼东面 x=-122.5，墙 x -116..-84）。
- `buildPlazaSouth` 同步西移：舞台 (-91,-121) 改成开放平台（0.75 m 台面 + 三级台阶 + 四根钢柱托 4 m 高灯桁架，取消原来的高背板，避免挡住广场与校训墙）；道路中心 z=-113、宽 8 m、x -118.5..-64，西端接 x=-112 主路；大屏 (-84,-101) 仍在路南侧，9.6×5.4 m 屏体 + 双柱。
- 世界地面与铺装洞口同步：`pavedDeck()` 的 hole 改 `[-103.4,-78.6,-148.6,-131.4]`，草地 `ShapeGeometry` 的 `pitPath` 改 x -103.4/-78.6、局部 y 131.4/148.6，碰撞四块 cuboid 同步。
- 测试：`tests/architecture.test.ts` 的 `motto-west-face` 朝向断言由 `(-1,0,0)` 改为 `(0,0,-1)`。
- 验证：`artifacts/sunken/{top,top2,nw-air,in-west,in-north,motto,motto2,flight-north,flight-west}.png`；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 明德楼西南角下沉广场（新模块 sunken-plaza.ts）

- 用户要求："下沉广场是一个下沉的广场"，并给出一张从广场中心向明德楼看的照片：左侧竖向鳍片白色石材体块、右角竖向堆叠的深灰凸窗盒、一层通高玻璃、前景大片石板广场、右侧多级台阶与低矮挡墙。
- 新增 `src/sunken-plaza.ts`：`export const SUNKEN={x:-71,z:-122,w:26,d:17,depth:1.6,deck:.145}`，`buildSunkenPlaza(c)` 与 `buildMingdeWestBays(c)`，在 `world.build()` 的 `buildMottoWall()` 之后调用。
- 池底：1.6×3.2 m 花岗岩板（`c.texture('pavement')` 按 6.4 m 重复，色 #cfcec4），带纵横向分缝；标高 -1.455（铺装顶 0.145 − 1.6）。
- 挡墙：三面 1.3 m 高花岗岩墙（`sunken-plaza-wall-north/west/east/south-w/south-e`），顶部 0.19 m 压顶与铺装齐平；南侧留 11 m 宽大台阶（8 级，踏面 0.34 / 踢面 0.2），西侧另有一组 6 m 宽台阶。
- 两侧不锈钢扶手沿坡度分段生成（每段 3 道横杆 + 立柱，随台阶下降），不再是水平"悬空杆"。
- 池内：3 个树池（2.6 m 见方，Icosahedron 树冠）、2 张长椅、3 根发光矮柱灯（emissive #ffc887）、北墙"下沉广场"铭牌。
- 世界地面改造：原来是一整块 2200×2200 草地盒，现在改成带矩形洞的 `ShapeGeometry`（`campus-ground`，注意旋转后局部 +y 对应世界 -z，洞口写在 y=112.4~130.6），碰撞体拆成四块 cuboid，避免池底被草地平面盖住。
- 铺装开洞：`pavedDeck()` 的 `holes` 增加 `[-84.6,-57.4,-130.6,-112.4]`，与池体对齐。
- 明德楼西端：`buildMingdeWestBays` 在 x=-77.4、z=-134.5 处堆叠 4 个 1.1×2.7×4.2 深灰凸窗盒（`mingde-west-bay-0..3`）+ 盒内玻璃与底部深色压条，复现照片里那个"抽屉角楼"。
- 验证：`artifacts/sunken/{rim,hero,hero2,s-air,s-center}.png`（rim 104 FPS/366 draws、hero 82/432）；tsc 0 错、test 11/11、build 成功。
- 事故与修复：中途用 PowerShell `Get-Content -Raw` + `Set-Content` 改 `src/world.ts`，把 UTF-8 中文按 GBK 重写导致全文件乱码；用 `[Text.Encoding]::GetEncoding(936).GetBytes` 还原字节后再按 UTF-8 解码救回，并用 `scripts/fix-world-names.mjs` 补回被截断的 20 处地标名与字符串引号。教训：改源码一律用 edit/write 工具，不用 pwsh 文本管道。

## 2026-11-18 下沉广场南侧：舞台、通操场的路与大屏幕

- 用户要求："下沉广场的南侧有一个舞台，舞台后面有一条路直通操场，这条路向西直通操场，同时这条路的南侧有一个大屏幕"（并给出一张黄昏照：路南侧一块立在双柱上的深色 LED 大屏，路面延伸进远处树影）。
- `src/sunken-plaza.ts` 新增 `buildPlazaSouth(c)`，在 `world.build()` 里排在 `buildMingdeWestBays()` 之后。
- **舞台**：`plaza-stage` 位于 (-71,-104)，14×5.4 m 台面、高 0.75 m，台口朝广场（北）三级台阶（每级 0.25 高 / 0.34 深、宽 6 m）；台面铺深褐木板 `plaza-stage-deck`；背后 3.6 m 深色背板 + 两侧钢翼墙（带碰撞）；顶部 `plaza-stage-truss` 横梁 + 4 只自发光舞台灯（emissive #ffcf87 1.8）。
- **路**：`plaza-stage-road` 中心 z=-94、宽 8 m、从 x=-52 铺到 x=-105.5，路面顶 0.02（沥青），两侧花岗岩路缘与铺装齐平，路面白色虚线每 4 m 一段；西端直接接上 x=-112 的南北向主路，再向北即操场南缘（z=-108）。
- **大屏幕**：中心 (-64,-83.4)，两根 0.62 m 方钢柱高 6.2 m + 1.5 m 见方混凝土基座，屏体 9.6×5.4 m（`plaza-screen-body` 深色箱体 + `plaza-screen-face` 深蓝黑屏面 + `plaza-screen-bezel` 浅色边框 + 底部 `plaza-screen-sill`），屏面朝北正对道路与舞台。
- 草坪调整：原来 x -100…-20 的 `[-60,-98,80,23]` 草坪收成 `[-36,-98,32,23]`（x -52…-20），腾出舞台、道路与大屏的场地，其余草坪不变。
- 验证：`artifacts/sunken/{stage-air,stage-eye,south-air,road-west,screen}.png`（south-air 74 FPS/598 draws、stage-eye 86/730）；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 操场东侧第二根大路灯

- 用户提供白天照片并说明："站在操场南侧向东看也有一个大路灯，还有一些树"。
- `src/sports.ts` 在既有西南角 `floodlight(c,x-31,z+40,x,z-14)` 之外，新增东侧一根：`floodlight(c,x+53,z+4,x+4,z-4)`（世界坐标 -116,-202，立在东直道外的草地上，灯头朝场地中心偏南），与 25 m 格构塔 `latticeTower(c,x+52,z+52)` 一南一北分布在东侧。
- 复用同一套 `floodlight()`：24 m 锥形杆 + 3.3×2.0 灯头（4×3 自发光灯格、下倾 0.5 rad）+ 光晕 sprite + 260 m 距离的聚光灯，因此夜间这根灯同样会照亮草皮。
- 树：东侧草地与广场之间本来已有成排树木（vegetation 中的行道树），照片里的树线可直接对应；试过临时补一排方块树冠，观感反而更差，已撤掉。
- 验证：`artifacts/lamp/{east-mast,east-mast-s,east-mast-s2,east-air}.png`（east-mast-s 92 FPS/534 draws、east-mast-s2 81/768）；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 真草坪不再是一块绿平面（新模块 grass.ts）

- 用户要求："涉及到真草坪的地方，不要太平，要有些草"。人工草皮（操场 `football-fiber-turf`）保持平整，只处理真草坪。
- 新增 `src/grass.ts`：`buildGrassTufts(c, rects, top)` 用 **一个 InstancedMesh** 铺草叶——单叶片是一个三角形（`position=[-.035,0,0, .035,0,0, 0,.32,0]`），每丛 3 片，朝向按黄金角 2.09 rad 旋转、尺寸 0.62~1.22 缩放、颜色 `setHSL(.22+tint*.035, .34+tint*.16, .28+tint*.10)`，`side:DoubleSide`、不投影只接收阴影。
- 分布策略：沿草坪边缘 3.2 m 内以 0.42 m 抖动网格密铺（约 5 片/㎡），内部按 0.24 概率稀疏点缀，兼顾近景质感与总面数。
- 接入：`src/world.ts` 把草坪矩形收成常量 `LAWNS`（13 块，含中轴两条 18×58），逐块用**克隆贴图**、`repeat=(w/3.6,d/3.6)` 生成各自材质（原来共用一张超大幅贴图，看上去一大片均匀色），再 `buildGrassTufts(this,LAWNS)`；`src/grounds.ts` 的 `west-garden-lawn` 也调用 `buildGrassTufts(c,[[cx,cz,w-6,d-6]],.24)`。
- 实测：`artifacts/grass/{axis-lawn,axis-close,mingde-lawn,lawn-close,garden-grass}.png`——axis-close 63 FPS / 976 draws / 1.35M tris，garden-grass 119 FPS / 231 draws / 955k tris，草地视角均只增加 1 个 draw call。
- tsc 0 错、test 11/11、build 成功。

## 2026-11-18 试验田成熟作物与公园写实树

- 用户要求："试验田的作物建模要精细化，都是成熟状态。公园的树太简陋，要写实"。
- 试验田（`src/grounds.ts` 的 `buildTestField`）原来是"细杆 + 3 片扁盒子叶"的示意作物，改为成熟期建模：
  - **玉米**：9 条垄 × 2 行 × 58 株（共 1044 株），株高 2.05~2.60 m；每株 1 根锥形茎（底径 4.2 cm、顶 2.2 cm）、12 片沿茎错开的长披针叶（叶长 0.85~1.30 m，带中脊折角与下垂弧线，`bladeGeometry()` 用 6 段截面构造、尖端收细到 2 cm）、顶部雄穗（1 主穗 + 4 枚分枝小穗）、中上部 1~2 个果穗（外包淡绿苞叶 `field-maize-husks`，穗体 `field-maize-cobs` 露尖）。
  - **向日葵**：30 株，茎高 1.75~2.30 m、粗 1.5 倍；3 片大叶；花盘拆成两件——深褐种子盘 `sunDiscGeo`（半径 0.10 m、16 段）与 24 瓣花瓣环 `sunPetalGeo`（外径 0.235 m），按成熟期"低头"姿态（倾角 0.32~0.54 rad）整体实例化。
  - 全部用新增的 `Batch3` 收集器（`add(pos,euler,scale,color)` → `build()` 生成 `InstancedMesh`），因此几千株作物只多出 9 个 draw call；叶片/茎/穗/花盘各自一本书材质，实例色由 `setColorAt` 提供（注意：实例色会与材质 color 相乘，所以这些材质统一给 `#ffffff`，颜色全部走实例色，否则会整体变暗）。
- 公园树（`buildGardenPark` 里的 `parkTree()`）：从"锥形树干 + 3 个二十面体"改为——
  - 主干为 3.1~4.0 m 的锥形圆柱（底径 0.26、顶 0.15），带轻微倾斜与旋转；
  - 3 根分叉枝（用 `setFromUnitVectors` 让圆柱朝随机方向生长）；
  - 树冠 24 个小冠球在椭球壳上分层排布（`rad` 由正弦拱形控制、外层更扁），单球尺寸 0.46~0.88、纵向压扁 0.82，颜色在 6 色板内做 HSL 抖动，`flatShading` 保留低多边形观感但轮廓碎化。
  - 全园 12 棵树合并为 3 个 `InstancedMesh`（`park-tree-trunks` / `park-tree-limbs` / `park-tree-canopy`）。
- 实测（`artifacts/plots/`）：field-close 120 FPS / 200 draws / 810k tris、field-air 116 / 273 / 1.12M、field-sun 120 / 224 / 803k、park-tree 120 / 197 / 958k、park-air 120 / 208 / 992k；另存 `maize-plant.png`、`sun-plant.png`、`field-row.png` 三张近景。
- tsc 0 错、test 11/11、build 成功。

## 2026-11-18 修复知行楼东侧悬空玻璃与楼框

- 现象（用户反馈）：知行楼东侧庭院上空有一大片悬空的蓝色玻璃网格、白色竖梃和一圈"楼框"。
- 根因：`src/details.ts` 的 `buildCampusDetails()` 对每个地标都补"内部庭院立面"——按 `iw=b.w-24, id=b.d-24` 在建筑轮廓内侧 12 m 处摆一圈 1.5×2.3 的玻璃（`#416774`），并在 `b.h+.75` 高度沿整个 `b.w`/`b.d` 摆压顶与檐口。这套假设原本针对"回字形实心楼"。而 `zhixing.ts` 早已把知行楼改成**两片 9 m 厚的翼楼 + 真实开敞庭院**（翼楼在 z=84 与 z=119.5，庭院 z 88.5~119.5 全是空的），于是那圈玻璃与檐口就悬在 31 m 宽的庭院上空——庭院里侧壁在 z=91.5/116.5，正好是 `b.z ± (id/2-.03)`。
- 另有两处叠加：`zhixing.ts` 里还额外用 `curtain()` 铺了两片 71 m 长、20 m 高的幕墙在庭院内表面（与 `buildWhiteAcademic` 的立面重复），加上 `world.ts:99` 与 `zhixing.ts:21` 都调用 `buildWhiteAcademic`，玻璃网格翻倍。
- 修法：
  1. `src/details.ts` 的跳过列表加入 `知行楼`（与明德楼、食堂、致真楼、文萃楼、勤勉楼一致）——不再给开敞庭院编造环形玻璃和满铺檐口。
  2. 删掉 `zhixing.ts` 里那两片庭院内幕墙，改为轻量细节：每 1.55 m 一道石材水平缝、每 4.6 m 一个 1.15×3.0 的深色窗槽、顶部 0.3×1.0 压顶。
  3. `installQA()` 暴露 `scene`，新增 `scripts/probe-court2.mjs`（遍历 InstancedMesh 的 instanceMatrix，按位置筛庭院内的实例并统计材质色）与 `scripts/probe-flat.mjs`，用于定位这类"合批后看不见名字"的悬空构件。
- 验证：`artifacts/zhixing/{east-front,east-south,east-air,court-top}.png` 庭院已干净（只剩翼楼石墙、圆鼓、弧形坡道与台阶）；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 明德楼楼牌移到东端

- 用户更正："明德楼的楼牌名在东侧，不在中间"。原来 `mingde-entrance.ts` 把"明 德 楼 / MING DE BUILDING"排在 `x=-22`（立面正中、正对大门雨篷上方）。
- 改为 `nameX=14`（立面东端，仍在炭灰色字牌带上）：汉字中心 x=14、宽 13.2、y 7.62；英文中心 x=14、宽 12.4、y 6.72。雨篷（55 m 宽，中心 -22，即 -49.5~5.5）与字牌不再重叠，中间段只剩门樘与玻璃。
- 截图：`artifacts/mingde/{name-east,name-east2,facade-all}.png`。tsc 0 错、test 11/11、build 成功。

## 2026-11-18 移除操场东侧格构铁塔

- 用户看图指出："操场东侧没有那个钢丝塔"。之前按夜景参考在 `sports.ts` 里加的 25 m 四边形格构桅杆（`latticeTower()`，世界坐标 -117,-154）因此整段删除，连带它的 cuboid 碰撞体与 import。
- 现在场地只有一个高杆灯塔体系：西南角 24 m 灯塔（-200,-166，灯头朝场地中心）+ 东直道外第二座灯塔（-116,-202），其余是 9 m 道路灯与 3.2 m 庭院灯柱。
- 复核：`artifacts/lamp/{venue-air,east-mast-s,east-mast-s2,east-edge,east-edge2}.png`，东侧地面已无桁架；tsc 0 错、test 11/11、build 成功。

## 2026-11-18 庭院灯改成线型 LED 灯柱（高 + 迷你）

- 用户发夜间实拍（深色矩形灯柱、上部一道竖长发光缝、地面一小片暖光）并说明："高路灯都是这样的；矮路灯是他的迷你版，只到小腿"。
- `src/lamps.ts` 里原来的 B 类（3.2 m 圆柱发光体 + 钢杆）和 C 类（0.85 m 矮柱灯）合并成一个 `luminaire(x,z,h,s)`：
  - 基座板 `s×1.95` 见方、3 cm 厚（深铁色）；
  - 柱身 `s × h × s` 的深色矩形柱（`#2f383b`，金属度 .5）；
  - 四个面各开一道竖向灯槽：外贴 2 cm 厚的发光条，宽 `s×.34`、高 `h×.50`、中心在 `h×.72`（即上段 47%~97%），材质仍是 `warm`（#ffdfa6 / emissive #ffcf87）；
  - 灯槽四周一圈深色护边（宽 `s×.44`、高 `h×.58`，贴面 1 mm）；
  - 顶部 `s×1.05` 的压顶盖；带圆柱碰撞。
- 尺寸：高杆 `h=3.05, s=.17`（布置不变：`x=±15.5` 每 17.5 m 一根，另加北广场一排 8 根）；矮杆 `h=.62, s=.085`（`x=±9.4` 每 8.6 m + 四角），正好到小腿。
- 9 m 高杆道路灯（带 2.4 m 悬臂）与地埋灯保持不变——那是车行道照明，不是这套人行道灯柱。
- 截图 `artifacts/lamps/{led-post-close,led-post-far,led-bollard}.png`（87 / 83 / 84 FPS，401 / 573 / 441 draws）。tsc 0 错、test 11/11、build 成功。

## 2026-11-18 单人战役：三段职业、载具、守点与直升机撤离

- `src/classes.ts` 新增 `KITS`：突击手（AK-47 + 沙鹰 + 匕首，护甲 100 + 头盔）、狙击手（AWP + 沙鹰 + 匕首，护甲 25 无头盔，AWP 开镜 fov 15）、汽车兵（只有沙鹰 + 匕首，护甲 45，带皮卡 `vehicle:true`）。
- `src/state.ts`：`ClassId`、`SaveData` 升到 `version:3`（新增 `cls` / `armor`），`OBJECTIVES` 扩到 7 段并带 `kind`（reach / clear / hold / extract）；`isSave` 同步校验职业、护甲、7 段 stage。
- `src/ui.ts`：新增 `#select` 选人面板（三张 `class-card`，按 `KITS` 渲染），HUD 中段生命条改为护甲，任务行支持"守点 x/75s"与"直升机已进场"文案；`src/style.css` 补 `.class-grid` / `.class-card` 样式（原先完全缺失，面板是一块白色空块），并修复 `.vital:nth-child(2){display:none}` 把护甲行藏掉的问题。
- `src/main.ts`：
  - `pickClass()` / `applyKit()`：按职业装填 loadout，数字键 1..3 对应 loadout 顺序（原先硬编码 `ids`）。
  - `buildVehicle()`：皮卡（2.05×4.5 车斗 + 驾驶室 + 六轮 + 货箱 + 尾灯），停在 `vehicleSeat=(22,0,186)`，只有汽车兵可见；`enterVehicle()` / `exitVehicle()` 走 E，进车时藏武器、显示车头盖，驾驶视角抬到车顶 2.16 m。
  - `drive()`：W/S 油门（最高 17 / 倒车 -7 m/s）、A/D 转向（随速度缩放）、空格刹车，用 `computeColliderMovement` 对 `vehicleCollider` 做碰撞，撞墙降速。
  - `damage()`：护甲优先吸收（护甲 ≥60 吸收 70%，否则 45%），取代原来直接扣血。
  - `updateCampaign()`：clear 段按住 E 3 秒；hold 段在半径 16 m 内累计 `holdTime`（离开会缓慢回退），每 24 秒刷一波（最多 3 波，从守点外圈 26 m 生成）；extract 段 `spawnHeli()` 生成直升机并下降到跑道上方，按 E 结算。
  - QA：`__game` 增加 `jump(n)` / `clear()` / `interact()` / `resume()` 与 `cls` / `armor` / `driving` / `heli` 字段，供 `scripts/campaign-classes.mjs` 回归。
- 当时的玩法设计稿现归档为 [`docs/campaign/design-history.md`](../campaign/design-history.md)，内容已被 [`当前玩法说明`](../campaign/current-gameplay.md) 与现行战役代码取代。
- 验证：`scripts/campaign-classes.mjs` 跑通选人 → 突击手 → 狙击手 → 汽车兵上车行驶 → 守点计时 → 直升机进场，无控制台错误；tsc 0 错、test 11/11、build 成功。截图 `artifacts/campaign/*.png`。

## 2026-11-18 本轮产物与验证

- 新增截图工具 `scripts/shots.mjs`（配合 `scripts/shots.json`、`scripts/menu-*.json`、`scripts/debug*.json`）：先等 `#loading.hidden`，按需设置天气，进探索模式按 P 隐藏 HUD，再逐机位 `__game.teleport(x,z,y)` + `__game.look(yaw,pitch)` 截图，输出 `artifacts/shots/<name>.png` 与 `report.json`（含 draws / tris / fps）。`menuViews` 分支可一次比较多个首页机位。
- `src/main.ts` 的 `installQA()` 增加 `probe(z0,z1,x0,x1)`，返回包围盒落在区间内的网格名与范围，用于定位异常几何；配套 `scripts/probe.mjs`。
- 标准视图与实测（1600×1000，Chrome，夕阳）：`menu` 96 FPS / 486 draws、`mingde-facade` 114 / 265、`zhixing-east` 275 draws / 108 FPS、`sports-goal` 120 FPS、`west-garden` 114 / 243、`east-field` 119 / 284。
- 校验：`npx tsc --noEmit` 0 错；`npm test` 11/11（含 1468 个 mesh / 145431 实例的有限性审计）；`npm run build` 成功（three 与 physics 分包体积警告属既有）。
- 测试桩：`tests/architecture.test.ts` 的 canvas 桩已补齐 gradient / 路径 / 文本等 40 余个方法，`sports.ts` 的 Canvas 贴图才能在 Node 下跑通。
- 知行楼镜像后两条断言同步调整：`render batching…` 的射线改到北翼 z=84（碰撞体仍在 x≈-20 命中）；`academic entrances…` 的 x=±17 通行线仍为空（石塔收到 x -24.9~-17.5、系船柱移到 -18.1~-17.9）。

## 2026-11-18 人物与武器写实化（第一人称 + AI 士兵）

- 需求（原话）："人物、武器都换成写实风格、任何动作细节要优化，可引入免费开源模型"。
- 新增 `src/weapons.ts`：不再用 box 拼枪，按真枪尺寸用 `RoundedBoxGeometry` 逐件建模。`WeaponModel` 暴露 `root / muzzle / mag / rear / bolt / slide / ejection / sightY / sightZ` 等挂点，AK（机匣 0.30 m、木托木护木、导气管、弯弹匣用 `ExtrudeGeometry` 弧形、前照门）、AWP（贴腮枪托、凹槽枪管、大倍镜+调节钮、拉机柄、两脚架）、沙鹰（钢套筒+防滑纹、外露枪管）、匕首 / 拖把 / 弓 / 滑雪板。`buildActorWeapon('rifle'|'sniper'|'pistol')` 给 AI 士兵用。材质统一走 `GUN_METAL / GUN_DARK / GUN_POLYMER / GUN_WOOD / GUN_OLIVE / GUN_STEEL`。
- 新增 `src/actors.ts`：一名 1.80 m、19 关节的士兵。躯干为锥形胸腔 + 球形肩帽 + 战术背心（弹匣袋三连、臂章、腰带、侧袋）、背包与天线、头盔（球壳 + 帽檐 + NVG 座 + 耳机罩）、面罩与目镜、护膝、作战靴。布料用程序生成的 128 px 迷彩贴图（四色斑块、repeat 2.2）。**双臂用两骨 IK**：手的目标点取自武器的握把与护木，逐帧解算肩→肘→手，所以"手真的握在枪上"，而不是把枪挂在手上。
- `animateActor(rig, dt, {speed, aim, crouch, firing, hit, dead, t, reload})`：走/跑随速度改变步频与摆幅、髋膝联动、躯干反扭与起伏、呼吸、瞄准时抬枪低头、射击后坐（武器 z 突进 + 抬头）、换弹时左手移到弹匣口并侧倾武器、中弹抖动、倒地前扑（`root.rotation.x → -π/2`）。
- `src/equipment.ts` 全量重写（第一人称）：`fire()` 触发后坐弹簧、枪口焰（锥 + 核心球）、烟团、抛壳（黄铜壳带速度与自旋，落地留 0.8 s）；`update()` 做 hip/ADS 双姿态阻尼、呼吸与走位摇摆、冲刺侧倾、换弹分段（弹匣下坠 / 拉机柄 / 套筒后座）、近战弧线；开镜（`aimBlend > 0.45`）隐藏枪托段避免糊脸，并加一盏 0.55 强度的补光灯让夜景与逆光下枪身可读。另新增 `src/sound.ts`（程序合成的枪声、脚步、风声，`Equipment` 转出 `Sound` 兼容旧引用）。
- 反馈与姿态：`hip = (0.245, -0.285, -0.86)`、`ads = (0.012, -0.185, -0.62)`、`model.scale = 0.86`；机瞄时枪身压在准星下方（不建议把准星对齐到屏幕中心——本项目没有后照门环，对齐后机匣会挡住视野）。
- 新增调试页 `preview.html` + `src/preview.ts`：四个单位（步枪/友军/狙击/手枪）+ 三把武器展台，按 `1..5` 切换 待机 / 行走 / 瞄准射击 / 换弹 / 倒地，鼠标拖动转视角。改人物动作先在这里看，比进战役快得多。
- 战役接线：`Drone` 改为持 `rig`，`buildDrones()` 用 `buildActor()`，`updateDrones()` 每帧 `animateActor`，击杀改为"倒地动画 2.6 s 后再隐藏"。同时修了两处玩法侧的问题：`jump()` 之前只改 stage 不刷新单位可见性（导致跳关后中庭敌人不可见），以及一阶段敌人的刷点原本落在知行楼墙体里、现在移到中庭（x -80..-35、z 98..107）。
- 验证：`artifacts/actors/preview-{idle,walk,aim}.png`、`artifacts/real/{ak-hip,ak-ads,awp-hip,deagle,knife}.png`、`artifacts/actors/{foe-front,foe-side,ally-front}.png`；`npx tsc --noEmit` 0 错、`npm test` 11/11、`npm run build` 成功。

## 2026-11-18 校门口"台阶一直在闪"：共面导致 z-fighting

- 现象（原话）："校门口的台阶一直在闪"。走位时校名石底座前的那圈边石边缘出现细密条纹抖动。
- 病因：`src/world.ts` 的 `pavedDeck()` 里铺装板顶面 `top = 0.145`，花岗岩路缘 `kerbH = 0.17`、`ky = top - kerbH/2`，于是**路缘顶面也正好落在 0.145**，且路缘占铺装块外沿 0.34 m，两片大面积的向上水平面完全共面 → 深度缓冲无法稳定判定先后，走动时来回翻转。
- 修复：路缘抬高 9 mm（`kerbLift = 0.009`，`kerbH = 0.178`，`ky = top + kerbLift - kerbH/2`），顶面到 0.154，比砖面高 9 mm；顺带更像真实花岗岩边石（本来也略有高差）。
- 排查工具：`scripts/flat-probe.mjs` / `scripts/flat2.mjs`（遍历场景，筛出顶面高度 0.10~0.34 且横向 > 1.2 m 的网格，打印颜色、纹理、包围盒、顶点数）与 `scripts/gate-probe.mjs`（`__game.probe(z0,z1,x0,x1)`）。
- 假象排除：`Campus.flush()` 会把静态盒体原网格 `visible = false` 并合并进 `InstancedMesh`，两者包围盒相同，用 `Box3` 扫描时会看到"两份"，其实只有一份参与绘制；不要据此判定重复几何。
- 验证：`artifacts/gate/{gate-front,gate-step,gate-side,gate-top}.png`；`npx tsc --noEmit` 0 错。
