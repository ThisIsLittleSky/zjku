import fs from 'node:fs';
const s = fs.readFileSync('src/ui.ts', 'utf8');
const i = s.indexOf('id="pause"');
console.log(s.slice(i - 100, i + 700));
