// 把 models-src/_incoming 里验过的素材提升进 public/models/campaign/（c_ 前缀），
// 同时生成 public/models/campaign/manifest.json 与 public/models/licences/<slug>.json。
// 素材本体不改一个字，缩放/落地点交给运行时 src/prop-models.ts。
// 用法：node scripts/promote-campaign-models.mjs [--dry]
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const IN = path.join(ROOT, 'models-src/_incoming');
const OUT = path.join(ROOT, 'public/models/campaign');
const LIC = path.join(ROOT, 'public/models/licences');
const TEX = path.join(ROOT, 'public/textures');
const dry = process.argv.includes('--dry');

// sizeCm：运行时把包围盒最长边归一到这个厘米数；anchor 决定原点（bottom=落在 y=0）
const TABLE = [
  // kind: prop 掉落物 / npc 人物 / arms 第一人称手臂 / env 贴图
  {file:'c_coin.glb', from:'props/coin.glb', kind:'prop', sizeCm:9, anchor:'bottom', use:'击杀掉落的金币'},
  {file:'c_medkit.glb', from:'props/medkit-b.glb', kind:'prop', sizeCm:26, anchor:'bottom', use:'急救包地面建模'},
  {file:'c_burger.glb', from:'props/burger.glb', kind:'prop', sizeCm:14, anchor:'bottom', use:'汉堡'},
  {file:'c_fries.glb', from:'props/fries.glb', kind:'prop', sizeCm:14, anchor:'bottom', use:'薯条'},
  {file:'c_chicken.glb', from:'props/chicken.glb', kind:'prop', sizeCm:16, anchor:'bottom', use:'炸鸡'},
  {file:'c_car_key.glb', from:'props/car-key.glb', kind:'prop', sizeCm:11, anchor:'center', use:'皮卡钥匙'},
  {file:'c_ammo_can.glb', from:'props/ammo-can.glb', kind:'prop', sizeCm:26, anchor:'bottom', use:'弹药盒'},
  {file:'c_bandage.glb', from:'props/bandage.glb', kind:'prop', sizeCm:15, anchor:'center', use:'绷带'},
  {file:'c_rope.glb', from:'props/rope.glb', kind:'prop', sizeCm:100, anchor:'bottom', use:'拔河绳'},
  {file:'c_ammo_box.glb', from:'props/ammo-box.glb', kind:'prop', sizeCm:32, anchor:'bottom', use:'弹药补给箱'},
  {file:'c_crate_military.glb', from:'props/military-crate.glb', kind:'prop', sizeCm:92, anchor:'bottom', use:'军械箱（秘密房间）'},
  {file:'c_crate_wood.glb', from:'props/wooden-crate.glb', kind:'prop', sizeCm:72, anchor:'bottom', use:'木箱（物资摆放）'},

  // NPC：Quaternius「Ultimate Modular Men」8 件里挑了西装配男老师、衬衫配男学生（各 11 段动画，含 Idle/Walk）
  {file:'c_npc_teacher_male.glb', from:'npc/Male_Suit.glb', kind:'npc', sizeCm:178, anchor:'bottom', use:'男老师（西装）',
   name:'Male Suit', author:'Quaternius', license:'CC0 1.0', page:'https://quaternius.com/packs/animatedmen.html'},
  {file:'c_npc_student_male.glb', from:'npc/Male_Shirt.glb', kind:'npc', sizeCm:172, anchor:'bottom', use:'男学生（衬衫）',
   name:'Male Shirt', author:'Quaternius', license:'CC0 1.0', page:'https://quaternius.com/packs/animatedmen.html'},
  {file:'c_npc_teacher_female.glb', from:'npc/teacher-female.glb', kind:'npc', sizeCm:165, anchor:'bottom', use:'女老师'},
  {file:'c_npc_student_female.glb', from:'npc/student-female.glb', kind:'npc', sizeCm:163, anchor:'bottom', use:'女学生'},
  // 写实档备选：Renderpeople 商用级扫描件（各 89 关节；男只有走路循环、女只有待机循环）
  {file:'c_npc_teacher_female_hi.glb', from:'npc/sophia-idle.glb', kind:'npc', sizeCm:165, anchor:'bottom', use:'女老师（写实档）',
   name:'Sophia Animated 003', author:'renderpeople', license:'CC BY 4.0', page:'https://sketchfab.com/3d-models/sophia-animated-003-animated-3d-woman-dc448c3be0e74f96a55fb475a13433cf'},
  {file:'c_npc_student_male_hi.glb', from:'npc/nathan-walking.glb', kind:'npc', sizeCm:175, anchor:'bottom', use:'男学生（写实档）',
   name:'Nathan Animated 003', author:'renderpeople', license:'CC BY 4.0', page:'https://sketchfab.com/3d-models/nathan-animated-003-walking-3d-man-143a2b1ea5eb4385ae90a73657aca3bc'},

  {file:'c_arms_rifle.glb', from:'fp-arms/arms-rifle.glb', kind:'arms', sizeCm:0, anchor:'none', use:'第一人称持枪双手（步枪）'},
  {file:'c_arms_pistol.glb', from:'fp-arms/arms-pistol.glb', kind:'arms', sizeCm:0, anchor:'none', use:'第一人称持枪双手（手枪）'},
  {file:'c_arms_reload.glb', from:'fp-arms/arms-reload.glb', kind:'arms', sizeCm:0, anchor:'none', use:'第一人称换弹手臂（49 关节 / 24 段）'},
  // 第一人称双臂（Rigify 骨架 / 16 段：Idle/Block/Punch_L/Punch_R/Sprint/Equip…），经 Blender 重导已剥离 specGloss
  {file:'c_fp_fists.glb', from:'fp-arms/_clean/fists-2025.glb', kind:'arms', sizeCm:0, anchor:'none', use:'第一人称挥拳与格挡（16 段）',
   name:'Fists (2025) | First Person Animations', author:'见来源页', license:'CC BY 4.0', page:'https://sketchfab.com/3d-models/none-c7e8f959c4094be991b02213d4e66c20'},
  {file:'c_knife_rigged.glb', from:'knife/knife-rigged.glb', kind:'arms', sizeCm:0, anchor:'none', use:'持刀模型（1,532 面 / 4 关节 / 开合动画）',
   name:'[GameReady] Knife [Rigged]', author:'见来源页', license:'CC BY 4.0', page:'https://sketchfab.com/3d-models/none-9614510a2fdf4a89946e720616004985'},
];

const TEXTURES = [
  {file:'tiles139/color.webp', from:'tiles/tiles139-color.webp', name:'Tiles139 Color', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=Tiles139', use:'行政楼室内地砖 底色'},
  {file:'tiles139/normal.webp', from:'tiles/tiles139-normal.webp', name:'Tiles139 Normal', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=Tiles139', use:'行政楼室内地砖 法线'},
  {file:'tiles139/rough.webp', from:'tiles/tiles139-rough.webp', name:'Tiles139 Roughness', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=Tiles139', use:'行政楼室内地砖 粗糙度'},
  // Tiles141：用户 2026-11-20 手动下的 1K PNG 套图，转成 512 WebP 后用（更亮的灰白抛光砖）
  {file:'tiles141/color.webp', from:'tiles/tiles141-color.webp', name:'Tiles141 Color', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=Tiles141', use:'行政楼室内地砖 底色（现用）'},
  {file:'tiles141/normal.webp', from:'tiles/tiles141-normal.webp', name:'Tiles141 Normal', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=Tiles141', use:'行政楼室内地砖 法线（现用）'},
  {file:'tiles141/rough.webp', from:'tiles/tiles141-rough.webp', name:'Tiles141 Roughness', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=Tiles141', use:'行政楼室内地砖 粗糙度（现用）'},
  {file:'paving138/color.webp', from:'tiles/paving138-color.webp', name:'PavingStones138 Color', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=PavingStones138', use:'广场铺装 底色'},
  {file:'paving138/normal.webp', from:'tiles/paving138-normal.webp', name:'PavingStones138 Normal', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=PavingStones138', use:'广场铺装 法线'},
  {file:'paving138/rough.webp', from:'tiles/paving138-rough.webp', name:'PavingStones138 Roughness', license:'CC0 1.0', author:'ambientCG', page:'https://ambientcg.com/view?id=PavingStones138', use:'广场铺装 粗糙度'},
];

const LICENSE_INFO = {
  'CC0 1.0': {label:'CC0 1.0', fullName:'Creative Commons Zero v1.0 Universal', uri:'https://creativecommons.org/publicdomain/zero/1.0/', requirements:'No conditions.'},
  'CC BY 4.0': {label:'CC Attribution', fullName:'Creative Commons Attribution 4.0', uri:'https://creativecommons.org/licenses/by/4.0/', requirements:'Author must be credited. Commercial use allowed.'},
};

const log = JSON.parse(await fs.readFile(path.join(IN, 'fetch-log.json'), 'utf8'));
const byFile = new Map(log.entries.map(e => [e.file.replace(/^models-src\/_incoming\//, ''), e]));

function readGlbStats(buf) {
  let json = null;
  if (buf.readUInt32LE(0) === 0x46546c67) {
    let off = 12;
    while (off < buf.length) {
      const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
      if (type === 0x4e4f534a) { json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8')); break; }
      off += 8 + len + ((4 - (len % 4)) % 4);
    }
  }
  if (!json) return {tris: 0, joints: 0, animations: []};
  let tris = 0;
  for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) {
    const count = p.indices != null ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count;
    tris += Math.floor(count / 3);
  }
  return {
    tris,
    joints: (json.skins ?? []).reduce((a, s) => a + (s.joints?.length ?? 0), 0),
    animations: (json.animations ?? []).map(a => a.name).filter(Boolean),
  };
}

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const manifest = {checked: new Date().toISOString().slice(0, 10), note: 'campaign 素材：几何原样保留，尺寸/原点由 src/prop-models.ts 运行时归一。', assets: [], textures: []};

await fs.mkdir(OUT, {recursive: true});
await fs.mkdir(LIC, {recursive: true});

for (const e of TABLE) {
  const src = path.join(IN, e.from);
  let buf;
  try { buf = await fs.readFile(src); } catch { console.error(`MISS ${e.from}`); continue; }
  const meta = byFile.get(e.from) ?? {};
  const stats = readGlbStats(buf);
  const dest = path.join(OUT, e.file);
  if (!dry) await fs.writeFile(dest, buf);
  const rec = {
    file: e.file, bytes: buf.length, sha256: sha(buf), kind: e.kind,
    sizeCm: e.sizeCm || null, anchor: e.anchor,
    use: e.use,
    sourceFile: e.from,
    source: meta.url ?? null, page: meta.page ?? e.page ?? null,
    author: meta.author ?? e.author ?? null, license: meta.license ?? e.license ?? null,
    ...stats,
  };
  manifest.assets.push(rec);
  // 许可：一物一档，沿用 public/models/licences/*.json 的既有形状
  const lic = LICENSE_INFO[rec.license];
  if (!dry) await fs.writeFile(path.join(LIC, `${e.file.replace(/\.glb$/, '')}.json`), JSON.stringify({
    name: meta.name ?? e.file, author: rec.author, url: rec.page ?? rec.source,
    license: lic ?? {label: rec.license ?? 'unknown', uri: '', fullName: rec.license ?? 'unknown', requirements: ''},
    description: `${e.use}。经 3d-fps / poly.pizza 分发；几何未修改，运行时归一尺寸。`,
  }, null, 2) + '\n');
  console.log(`${dry ? 'would ' : ''}ok  ${e.file.padEnd(28)} ${(buf.length / 1024).toFixed(0).padStart(5)} KB  tris ${String(stats.tris).padStart(6)}  joints ${String(stats.joints).padStart(4)}  ${rec.license ?? '?'}`);
}

for (const t of TEXTURES) {
  const src = path.join(IN, t.from);
  let buf;
  try { buf = await fs.readFile(src); } catch { console.error(`MISS ${t.from}`); continue; }
  const dest = path.join(TEX, t.file);
  if (!dry) { await fs.mkdir(path.dirname(dest), {recursive: true}); await fs.writeFile(dest, buf); }
  manifest.textures.push({file: t.file, bytes: buf.length, sha256: sha(buf), source: t.page, license: t.license, author: t.author, use: t.use});
  console.log(`${dry ? 'would ' : ''}ok  ${t.file.padEnd(28)} ${(buf.length / 1024).toFixed(0).padStart(5)} KB  ${t.license}`);
}

if (!dry) {
  await fs.writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await fs.writeFile(path.join(LIC, 'campaign-atlas.json'), JSON.stringify({
    name: 'Campaign prop / NPC / arms atlas',
    note: '逐件许可见同目录 c_*.json；本文件只是汇总索引。',
    assets: manifest.assets.map(a => ({file: a.file, author: a.author, license: a.license, source: a.page ?? a.source})),
    textures: manifest.textures.map(t => ({file: t.file, author: t.author, license: t.license, source: t.source})),
  }, null, 2) + '\n');
}
console.log(`\n${dry ? '演练' : '落盘'}：${manifest.assets.length} 个模型 / ${manifest.textures.length} 张贴图 → public/models/campaign/`);

// 许可提醒：非 CC0 的必须出现在 credits 页
const needCredit = [...manifest.assets, ...manifest.textures].filter(a => a.license && !/CC0/.test(a.license));
if (needCredit.length) console.log(`\n需要署名（写进 credits.html）：\n${needCredit.map(a => `  ${a.file} — ${a.license} — ${a.author}`).join('\n')}`);
