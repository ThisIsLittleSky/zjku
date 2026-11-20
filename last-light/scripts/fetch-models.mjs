// 建模素材抓取器：把清单里的公开素材直接下载到 models-src/_incoming/<分组>/
// 用法：node scripts/fetch-models.mjs [分组前缀...]   （不带参数=全下）
// 只写 _incoming，不动 public/models；处理验收后才加 c_ 前缀搬过去。
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'models-src/_incoming');
const LOG = path.join(OUT, 'fetch-log.json');

const P = 'https://static.poly.pizza/';
const GH = 'https://raw.githubusercontent.com/cktang88/3d-fps/main/public/assets';

// group: 落地分组；file: 落地文件名；src: 直链；page: 出处页；license/author: 入库必填
const CATALOG = [
  // ── 掉落物 / 拾取物 ────────────────────────────────────────────
  {group:'props', file:'coin.glb', src:P+'c4492ad6-e885-486d-b595-22d66dbe95ee.glb', page:'https://poly.pizza/m/QHZtj94fvh', name:'Coins', author:'Quaternius', license:'CC0 1.0', use:'击杀掉落的金币（替换战地补给）'},
  {group:'props', file:'medkit-a.glb', src:P+'41249676-0965-40df-8dd7-eee79dd9e6cf.glb', page:'https://poly.pizza/m/Hp80p6148W', name:'First Aid Kit', author:'Quaternius', license:'CC0 1.0', use:'急救包地面建模 + 物品栏图标参考'},
  {group:'props', file:'medkit-b.glb', src:P+'ac2e0be3-3279-48be-ac2b-d50077b44eab.glb', page:'https://poly.pizza/m/wP00rePSRD', name:'First Aid Kit', author:'Poly by Google', license:'CC0 1.0', use:'急救包备选（更写实）'},
  {group:'props', file:'burger.glb', src:P+'2596c72b-2136-4463-989e-dec5f08267fe.glb', page:'https://poly.pizza/m/fNdEHvI86Hu', name:'Hamburger', author:'jeremy', license:'CC BY 4.0', use:'汉堡回血食物'},
  {group:'props', file:'fries.glb', src:P+'564d4f99-b5c7-4862-8cf0-39a32d5bdb88.glb', page:'https://poly.pizza/m/4hpYt9IW-1k', name:'French fries', author:'Poly by Google', license:'CC BY 4.0', use:'薯条食物'},
  {group:'props', file:'chicken.glb', src:P+'d4aab5cf-b102-4cf8-8f69-931a5e3819da.glb', page:'https://poly.pizza/m/jDL5xaRNO4', name:'KFC chicken', author:'hat_my_guy', license:'CC0 1.0', use:'炸鸡食物'},
  {group:'props', file:'car-key.glb', src:P+'e310256c-8f3b-4443-a94a-129662bf3285.glb', page:'https://poly.pizza/m/K6h20LmA1U', name:'Key With Tag', author:'iPoly3D', license:'CC0 1.0', use:'第 1 章奖励车钥匙'},
  {group:'props', file:'ammo-can.glb', src:P+'d7ce4f77-ddad-4056-bb3e-5712dfcecc8f.glb', page:'https://poly.pizza/m/9xeB2FkEYr', name:'Ammo Can', author:'Poly by Google', license:'CC0 1.0', use:'弹药盒（整齐摆放的补给）'},
  {group:'props', file:'bandage.glb', src:P+'25f579a9-050b-4817-803b-28b021275e01.glb', page:'https://poly.pizza/m/1NDBCuuP_W4', name:'Bandage', author:'Poly by Google', license:'CC BY 4.0', use:'绷带（急救包低配掉落）'},
  {group:'props', file:'rope.glb', src:P+'79c58249-2b9e-41ca-89f5-b7ff4e7a58c5.glb', page:'https://poly.pizza/m/dkNzi6oDQj', name:'Rope', author:'Poly by Google', license:'CC BY 4.0', use:'明德楼拔河绳（替换程序化圆柱）'},
  {group:'props', file:'ammo-box.glb', src:GH+'/models/props/ammo_box/ammo_box.glb', page:'https://github.com/cktang88/3d-fps', name:'ammo_box', author:'Poly Haven', license:'CC0 1.0', use:'物资箱（关卡奖励箱/补给堆）'},
  {group:'props', file:'military-crate.glb', src:GH+'/models/props/old_military_crate/old_military_crate.glb', page:'https://github.com/cktang88/3d-fps', name:'old_military_crate', author:'Poly Haven', license:'CC0 1.0', use:'军械箱（秘密房间/武器台账）'},
  {group:'props', file:'wooden-crate.glb', src:GH+'/models/props/wooden_crate_02/wooden_crate_02.glb', page:'https://github.com/cktang88/3d-fps', name:'wooden_crate_02', author:'Poly Haven', license:'CC0 1.0', use:'木箱（物资整齐摆放）'},

  // ── NPC：男老师/女老师/男学生/女学生 ─────────────────────────
  {group:'npc', file:'teacher-male.glb', src:P+'e599abbe-7d73-488c-9d7e-3ead281e705c.glb', page:'https://poly.pizza/m/JFrLIKqvCH', name:'Business Man (Animated)', author:'Quaternius', license:'CC0 1.0', use:'男老师（有骨骼+待机/行走动画）'},
  {group:'npc', file:'teacher-female.glb', src:P+'cf08b740-dd48-443e-9fde-6d3d54abf119.glb', page:'https://poly.pizza/m/9kF7eTDbhO', name:'Animated Woman', author:'Quaternius', license:'CC0 1.0', use:'女老师（有骨骼+动画）'},
  {group:'npc', file:'student-male.glb', src:P+'aee60164-5021-45ac-896d-37a43c4ffd01.glb', page:'https://poly.pizza/m/22VipRSFWnw', name:'Student', author:'Shuo Liu', license:'CC BY 4.0', use:'男学生（静态，需要绑 Mixamo 骨架）'},
  {group:'npc', file:'student-female.glb', src:P+'51d5abdd-bb87-4b8d-9967-21738ffb8437.glb', page:'https://poly.pizza/m/jpKRgGDxhk', name:'Woman Casual (Animated)', author:'Quaternius', license:'CC0 1.0', use:'女学生（有骨骼+动画）'},

  // ── 行政楼地面瓷砖（PBR 三张）──────────────────────────────
  {group:'tiles', file:'tiles139-color.webp', src:GH+'/textures/Tiles139/Color.webp', page:'https://ambientcg.com/view?id=Tiles139', name:'Tiles139 Color', author:'ambientCG', license:'CC0 1.0', use:'行政楼室内地砖 底色'},
  {group:'tiles', file:'tiles139-normal.webp', src:GH+'/textures/Tiles139/NormalGL.webp', page:'https://ambientcg.com/view?id=Tiles139', name:'Tiles139 Normal', author:'ambientCG', license:'CC0 1.0', use:'行政楼室内地砖 法线'},
  {group:'tiles', file:'tiles139-rough.webp', src:GH+'/textures/Tiles139/Roughness.webp', page:'https://ambientcg.com/view?id=Tiles139', name:'Tiles139 Roughness', author:'ambientCG', license:'CC0 1.0', use:'行政楼室内地砖 粗糙度'},
  {group:'tiles', file:'paving138-color.webp', src:GH+'/textures/PavingStones138/Color.webp', page:'https://ambientcg.com/view?id=PavingStones138', name:'PavingStones138 Color', author:'ambientCG', license:'CC0 1.0', use:'广场/公园铺装 底色'},
  {group:'tiles', file:'paving138-normal.webp', src:GH+'/textures/PavingStones138/NormalGL.webp', page:'https://ambientcg.com/view?id=PavingStones138', name:'PavingStones138 Normal', author:'ambientCG', license:'CC0 1.0', use:'广场/公园铺装 法线'},
  {group:'tiles', file:'paving138-rough.webp', src:GH+'/textures/PavingStones138/Roughness.webp', page:'https://ambientcg.com/view?id=PavingStones138', name:'PavingStones138 Roughness', author:'ambientCG', license:'CC0 1.0', use:'广场/公园铺装 粗糙度'},

  // ── 第一人称手臂（替代 weapons.ts:84 的程序化手）──────────────
  {group:'fp-arms', file:'arms-rifle.glb', src:GH+'/models/weapons/smg45_rifle_arms.glb', page:'https://github.com/cktang88/3d-fps', name:'smg45_rifle_arms', author:'Free FPS Template / O.S.T.', license:'待核（Fab 模板衍生，见 models-src/_incoming/README）', use:'步枪持握双手（蒙皮+动画）'},
  {group:'fp-arms', file:'arms-pistol.glb', src:GH+'/models/weapons/smg45_pistol_service_arms.glb', page:'https://github.com/cktang88/3d-fps', name:'smg45_pistol_service_arms', author:'Free FPS Template / O.S.T.', license:'待核（Fab 模板衍生）', use:'手枪持握双手'},
  {group:'fp-arms', file:'arms-reload.glb', src:GH+'/models/weapons/animated_reload_arms.glb', page:'https://github.com/cktang88/3d-fps', name:'animated_reload_arms', author:'Free FPS Template / O.S.T.', license:'待核（Fab 模板衍生）', use:'换弹手臂（含换弹曲线）'},
  {group:'fp-arms', file:'arms-color.webp', src:GH+'/models/fp/arms_basecolor.webp', page:'https://github.com/cktang88/3d-fps', name:'arms_basecolor', author:'Free FPS Template / O.S.T.', license:'待核（Fab 模板衍生）', use:'手臂皮肤贴图'},
  {group:'fp-arms', file:'arms-normal.webp', src:GH+'/models/fp/arms_normal.webp', page:'https://github.com/cktang88/3d-fps', name:'arms_normal', author:'Free FPS Template / O.S.T.', license:'待核（Fab 模板衍生）', use:'手臂法线贴图'},
];

const filters = process.argv.slice(2);
const jobs = filters.length ? CATALOG.filter(e => filters.some(f => e.group === f || e.file.startsWith(f))) : CATALOG;

async function loadLog() {
  try { return JSON.parse(await fs.readFile(LOG, 'utf8')); } catch { return {updated:null, entries:[]}; }
}

const log = await loadLog();
let ok = 0, skip = 0, bad = 0;

for (const e of jobs) {
  const dir = path.join(OUT, e.group);
  const dest = path.join(dir, e.file);
  await fs.mkdir(dir, {recursive: true});
  try {
    const head = await fs.stat(dest);
    if (head.size > 0) {
      const prev = log.entries.find(x => x.file === path.relative(ROOT, dest).replaceAll('\\', '/'));
      if (prev) { skip++; console.log(`skip  ${e.group}/${e.file} (${head.size} B)`); continue; }
    }
  } catch { /* not there yet */ }

  try {
    const res = await fetch(e.src, {redirect: 'follow', headers: {'User-Agent': 'last-light-asset-fetch/1'}});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 200) throw new Error(`too small (${buf.length} B)`);
    await fs.writeFile(dest, buf);
    const rec = {
      file: path.relative(ROOT, dest).replaceAll('\\', '/'),
      group: e.group, name: e.name, author: e.author, license: e.license,
      source: e.page, url: e.src, use: e.use,
      bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      fetched: new Date().toISOString(),
    };
    log.entries = log.entries.filter(x => x.file !== rec.file).concat(rec);
    ok++;
    console.log(`ok    ${e.group}/${e.file}  ${(buf.length / 1024).toFixed(0)} KB  ${e.license}`);
  } catch (err) {
    bad++;
    console.error(`FAIL  ${e.group}/${e.file}  ${err.message}  ${e.src}`);
  }
}

log.updated = new Date().toISOString();
await fs.writeFile(LOG, JSON.stringify(log, null, 2));
console.log(`\n下载 ${ok} · 跳过 ${skip} · 失败 ${bad} → ${path.relative(ROOT, OUT)}`);
if (bad) process.exitCode = 1;
