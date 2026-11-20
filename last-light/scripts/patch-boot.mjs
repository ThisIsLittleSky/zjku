import fs from 'node:fs';

const file = 'D:/My_Project/张家口学院/last-light/src/main.ts';
let text = fs.readFileSync(file, 'utf8');

const from = "await this.renderer.compileAsync(this.scene,this.camera);";
const to = "await Promise.race([this.renderer.compileAsync(this.scene,this.camera),new Promise(r=>setTimeout(r,20000))]);";
if (!text.includes(from)) throw new Error('anchor missing');
text = text.replace(from, to);
fs.writeFileSync(file, text, 'utf8');
console.log('compileAsync 加 20s 兜底');
