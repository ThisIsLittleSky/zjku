import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const records=[];
for(const [id,path,licences] of [
 ['soldier','characters/soldier.glb',['CC BY 4.0: BAMEN; 100STYLE authors','CC0: Quaternius']],
 ['soldier-tactical','characters/soldier_tac.glb',['CC BY 4.0: DanlyVostok']],
 ['ak','fp/ak47.glb',['CC0: taradavies','MIT: AetherRadar','CC BY 4.0: DJMaesen; Cransh']],
 ['awp','fp/awm.glb',['CC BY 4.0: ErhanMatur; DJMaesen; Cransh']],
 ['deagle','deagle',['CC BY 4.0: ELIZION']]
]){const bytes=await fs.readFile(`public/models/${id}.glb`);const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());records.push({file:`${id}.glb`,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),source:id==='deagle'?'https://raw.githubusercontent.com/AetherRadar/operation-steel-tide/main/assets/models/elizion_desert_eagle/desert_eagle.glb':'https://raw.githubusercontent.com/cktang88/3d-fps/main/public/assets/models/'+path,licences,animations:gltf.animations?.map(a=>a.name)??[],materials:gltf.materials?.map(m=>({name:m.name,baseColor:!!m.pbrMetallicRoughness?.baseColorTexture,metallicRoughness:!!m.pbrMetallicRoughness?.metallicRoughnessTexture,normal:!!m.normalTexture,occlusion:!!m.occlusionTexture})),modified:'Runtime scaling, orientation, rig retargeting, attachment and animation adaptation; upstream GLB modifications credited in credits.html.'});}
const textures=[];
for(const file of ['arms_basecolor.webp','arms_normal.webp']){const b=await fs.readFile('public/models/'+file);textures.push({file,bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex'),source:'https://raw.githubusercontent.com/cktang88/3d-fps/main/public/assets/models/fp/'+file,license:'CC BY 4.0: DJMaesen / Fps arms'});}
await fs.writeFile('public/models/manifest.json',JSON.stringify({checked:'2026-11-18',credits:'../credits.html',assets:records,textures},null,2));
console.log(records.map(r=>`${r.file}: ${(r.bytes/1048576).toFixed(2)} MiB`).join('\n'));
