/**
 * FBX → GLB 批量转换（本机没有 Blender，用 FBX2glTF 顶上）。
 *
 * 为什么需要它：Quaternius 的角色包只发 FBX / OBJ / Blend，没有 glTF。
 * .blend 必须有 Blender 才能打开，FBX 可以纯命令行转成 glb（骨骼与动画都保留）。
 *
 * 用法：
 *   node scripts/fbx-to-glb.mjs                 # 扫 models-src/_incoming
 *   node scripts/fbx-to-glb.mjs <目录>           # 扫指定目录
 *   node scripts/fbx-to-glb.mjs <目录> --force   # 已有同名 .glb 也重转
 *
 * 依赖：models-src/_tools/node_modules/fbx2gltf（已随仓库装好，勿提交进 public/）
 * 转换后请用 node scripts/inspect-glb.mjs <目录> 核对三角面/关节/动画段数。
 */
import {spawnSync} from 'node:child_process';
import {existsSync, readdirSync, statSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const CANDIDATES = [
  'models-src/_tools/node_modules/fbx2gltf/bin/Windows_NT/FBX2glTF.exe',
  'models-src/_tools/node_modules/fbx2gltf/bin/Linux/FBX2glTF',
  'models-src/_tools/node_modules/fbx2gltf/bin/Darwin_x64/FBX2glTF',
  'models-src/_tools/node_modules/fbx2gltf/bin/Darwin_arm64/FBX2glTF'
];

const exe = CANDIDATES.map(p => resolve(root, p)).find(p => existsSync(p));
if (!exe) {
  console.error('找不到 FBX2glTF。先执行：');
  console.error('  cd last-light/models-src/_tools && npm install fbx2gltf');
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const target = resolve(root, args.find(a => !a.startsWith('--')) ?? 'models-src/_incoming');

if (!existsSync(target)) {
  console.error(`目录不存在：${target}`);
  process.exit(1);
}

/** @param {string} dir @returns {string[]} */
function findFbx(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...findFbx(full));
    else if (/\.fbx$/i.test(name)) out.push(full);
  }
  return out;
}

const files = findFbx(target);
if (files.length === 0) {
  console.log(`没有找到 .fbx：${target}`);
  console.log('提示：Quaternius 包里把 FBX 那一个压缩包解压到这里即可。');
  process.exit(0);
}

console.log(`FBX2glTF: ${exe}`);
console.log(`扫描目录: ${target}  共 ${files.length} 个 .fbx\n`);

let ok = 0, skipped = 0, failed = 0;
/** @type {string[]} */
const failures = [];

for (const fbx of files) {
  const outBase = join(dirname(fbx), basename(fbx, '.fbx'));
  const glb = `${outBase}.glb`;
  const label = fbx.slice(root.length + 1);
  if (existsSync(glb) && !force) {
    console.log(`跳过（已有 glb） ${label}`);
    skipped++;
    continue;
  }
  const r = spawnSync(exe, [fbx, '-o', outBase, '--binary'], {encoding: 'utf8'});
  const log = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
  if (r.status === 0 && existsSync(glb)) {
    const mb = (statSync(glb).size / 1048576).toFixed(2);
    console.log(`OK   ${label} → ${basename(glb)}  ${mb} MB`);
    ok++;
  } else {
    console.log(`失败 ${label}  (exit ${r.status})`);
    if (log) console.log(log.split('\n').slice(-6).map(l => `      ${l}`).join('\n'));
    failures.push(label);
    failed++;
  }
}

console.log(`\n完成：${ok} 转换 / ${skipped} 跳过 / ${failed} 失败`);
if (failures.length) {
  console.log('失败清单：');
  for (const f of failures) console.log(`  - ${f}`);
  console.log('多半是 FBX 里带了 glTF 表达不了的变换继承（Segment Scale Compensate）或贴图外链，');
  console.log('先用 node scripts/inspect-glb.mjs 看看转出来的 glb，再决定是补贴图还是换一件素材。');
}
console.log('\n下一步：node scripts/inspect-glb.mjs <目录>   核对面数 / 关节 / 动画段数');
