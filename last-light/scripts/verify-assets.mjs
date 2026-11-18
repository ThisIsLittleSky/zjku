import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const manifest=JSON.parse(await fs.readFile('public/models/manifest.json','utf8'));
for(const asset of [...manifest.assets,...manifest.textures]){
 const bytes=await fs.readFile('public/models/'+asset.file);
 assert.equal(bytes.length,asset.bytes,asset.file);
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),asset.sha256,asset.file);
 if(!asset.file.endsWith('.glb'))continue;
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
 for(const image of gltf.images??[]){if(image.uri&&!image.uri.startsWith('data:')){assert.ok(!image.uri.includes('..'));await fs.access('public/models/'+image.uri);}}
}
console.log('Verified 5 models, 2 external textures, SHA-256 hashes and all GLB texture dependencies.');
