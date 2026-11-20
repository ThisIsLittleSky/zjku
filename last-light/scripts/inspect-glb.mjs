// 纯 Node 读 GLB 头（不启浏览器、不装依赖）：面数/骨骼/动画/尺寸/贴图。
// 用法：node scripts/inspect-glb.mjs models-src/_incoming/props/*.glb   （.gltf 也吃）
//      node scripts/inspect-glb.mjs --json models-src/_incoming        （递归扫目录、出 JSON）
import fs from 'node:fs/promises';
import path from 'node:path';

function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const total = buf.readUInt32LE(8);
  let off = 12, json = null, bin = null;
  while (off < Math.min(total, buf.length)) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const body = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8'));
    else if (type === 0x004e4942) bin = body;
    off += 8 + len + ((4 - (len % 4)) % 4);
  }
  return {json, bin};
}

function accessorBounds(g, i) {
  const a = g.accessors?.[i];
  if (!a) return null;
  if (a.min && a.max && a.min.length === 3) return {min: a.min, max: a.max};
  return null;
}

// .gltf（Sketchfab 下载包常见：scene.gltf + scene.bin + textures/）是纯 JSON，
// 面数/骨骼/动画/包围盒全在 JSON 的 accessors 里，不需要读 .bin 也能核对。
function readModel(file, buf) {
  if (/\.glb$/i.test(file)) return readGlb(buf);
  return {json: JSON.parse(buf.toString('utf8')), bin: null};
}

function inspect(file, buf) {
  const {json: g, bin} = readModel(file, buf);
  let tris = 0, verts = 0, prims = 0;
  const box = {min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity]};
  const growing = [];
  for (const m of g.meshes ?? []) {
    for (const p of m.primitives ?? []) {
      prims++;
      const count = p.indices != null ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count;
      tris += Math.floor(count / 3);
      verts += g.accessors[p.attributes.POSITION].count;
      const b = accessorBounds(g, p.attributes.POSITION);
      if (b) {
        for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], b.min[k]); box.max[k] = Math.max(box.max[k], b.max[k]); }
      }
    }
    growing.push(m.name ?? '(unnamed)');
  }
  const nodeScale = [];
  for (const n of g.nodes ?? []) {
    if (n.scale && n.scale.some(v => Math.abs(v - 1) > 1e-6)) nodeScale.push(`${n.name ?? '?'}[${n.scale.map(v => +v.toFixed(3)).join(',')}]`);
    if (n.matrix && n.matrix.some((v, i2) => i2 % 5 !== 0 && Math.abs(v) > 1e-6)) nodeScale.push(`${n.name ?? '?'}[matrix]`);
  }
  const anims = (g.animations ?? []).map(a => {
    let dur = 0;
    for (const s of a.samplers ?? []) {
      const acc = g.accessors?.[s.input];
      if (acc?.max?.[0]) dur = Math.max(dur, acc.max[0]);
    }
    return {name: a.name ?? '(unnamed)', duration: +dur.toFixed(3), channels: a.channels?.length ?? 0};
  });
  const skins = (g.skins ?? []).map(s => s.joints?.length ?? 0);
  const boneNames = skins.length ? (g.skins[0].joints ?? []).map(j => g.nodes[j]?.name ?? '?') : [];
  const images = (g.images ?? []).map(i => ({name: i.name ?? i.uri ?? 'embedded', mime: i.mimeType ?? '', bytes: i.bufferView != null ? (g.bufferViews[i.bufferView].byteLength ?? 0) : 0}));
  const size = box.min[0] === Infinity ? null : box.max.map((v, i) => +(v - box.min[i]).toFixed(3));
  return {
    file: path.basename(file), bytes: buf.length, bytesBin: bin?.length ?? 0,
    tris, verts, prims, meshes: growing, materialCount: g.materials?.length ?? 0,
    skinCount: skins.length, jointCount: skins.reduce((a, b) => a + b, 0),
    boneNames: boneNames.slice(0, 12), animCount: anims.length, anims: anims.slice(0, 8),
    accessorBox: size, boxMin: size ? box.min.map(v => +v.toFixed(3)) : null, boxMax: size ? box.max.map(v => +v.toFixed(3)) : null,
    nodeScales: [...new Set(nodeScale)].slice(0, 6),
    images: images.slice(0, 6),
    extensions: [...new Set((g.extensionsUsed ?? []).concat(g.extensionsRequired ?? []))],
  };
}

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const targets = args.filter(a => a !== '--json');

async function walk(p) {
  const st = await fs.stat(p);
  if (st.isDirectory()) {
    const out = [];
    for (const e of await fs.readdir(p)) out.push(...await walk(path.join(p, e)));
    return out;
  }
  return /\.(glb|gltf)$/i.test(p) ? [p] : [];
}

const files = [];
for (const t of targets) files.push(...await walk(t));
if (!files.length) { console.error('no .glb / .gltf found'); process.exit(1); }

const out = [];
for (const f of files) {
  try {
    out.push(inspect(f, await fs.readFile(f)));
  } catch (err) {
    out.push({file: path.basename(f), error: err.message});
  }
}

if (asJson) {
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const r of out) {
    if (r.error) { console.log(`${r.file}: ERROR ${r.error}`); continue; }
    const kb = (r.bytes / 1024).toFixed(0);
    const dims = r.accessorBox ? r.accessorBox.join(' × ') + ' m' : '—';
    const anim = r.animCount ? `${r.animCount} 段[${r.anims.map(a => `${a.name}:${a.duration}s`).join(', ')}]` : '✗';
    const rig = r.jointCount ? `${r.jointCount} 关节` : '✗ 无骨骼';
    console.log(`${r.file}`);
    console.log(`   ${kb} KB · tris ${r.tris.toLocaleString()} · verts ${r.verts.toLocaleString()} · mesh ${r.prims} · mat ${r.materialCount}`);
    console.log(`   骨骼 ${rig} · 动画 ${anim}`);
    console.log(`   包围盒 ${dims} · nodeScale ${r.nodeScales.length ? r.nodeScales.join(' ') : '—'} · ext ${r.extensions.join('|') || '—'}`);
    if (r.boneNames.length) console.log(`   bones ${r.boneNames.join(', ')}`);
  }
}
