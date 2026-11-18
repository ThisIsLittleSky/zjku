import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import fs from 'node:fs/promises';import crypto from 'node:crypto';
const file='public/models/selected/asuka.glb',manifestPath='public/models/selected/manifest.json';
const manifest=JSON.parse(await fs.readFile(manifestPath,'utf8')),entry=manifest.models.find(m=>m.id==='asuka');
if(entry.simplification){console.log('Asuka already simplified; re-run prepare-delivered-models.py to rebuild from the source.');process.exit(0);}
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),document=await io.read(file);
const count=()=>document.getRoot().listMeshes().reduce((sum,m)=>sum+m.listPrimitives().reduce((n,p)=>n+(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3,0),0);
const before=count();await document.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:.16,error:.003}));
const after=count();await io.write(file,document);const bytes=await fs.readFile(file);
entry.bytes=bytes.length;entry.sha256=crypto.createHash('sha256').update(bytes).digest('hex');entry.simplification={before,after,error:.003};entry.modifications+=' Asuka mesh simplified with meshoptimizer (0.3% error bound); runtime basic humanoid spatial skinning.';
await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');console.log({before,after,MiB:bytes.length/1048576});
