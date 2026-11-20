// 把 c_fp_fists.glb 换成减骨后的 3.58 MB 版本，并同步 manifest 里的 bytes/sha256/关节数。
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

const root = 'D:/My_Project/张家口学院/last-light';
const src = path.join(root, 'models-src/_incoming/fp-arms/_slim/fists-2025.glb');
const dst = path.join(root, 'public/models/campaign/c_fp_fists.glb');
const manifestPath = path.join(root, 'public/models/campaign/manifest.json');

const buf = fs.readFileSync(src);
fs.writeFileSync(dst, buf);
const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const entry = (manifest.assets ?? []).find(a => a.file === 'c_fp_fists.glb');
if (!entry) throw new Error('manifest 里没有 c_fp_fists.glb');
const before = {bytes: entry.bytes, sha256: entry.sha256, joints: entry.joints};
entry.bytes = buf.length;
entry.sha256 = sha256;
entry.joints = 55;
entry.note = '按顶点权重剪掉 999 根非形变骨后重导（16.68 MB → 3.58 MB），16 段动画全保留';
manifest.checked = new Date().toISOString().slice(0, 10);
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

console.log(JSON.stringify({before, after: {bytes: entry.bytes, sha256, joints: entry.joints}}, null, 1));
