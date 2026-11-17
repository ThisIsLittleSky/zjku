import fs from 'node:fs';
const s = fs.readFileSync('src/ui.ts', 'utf8');
const keys = ['id="select"', 'data-class', 'armor', 'select-card', 'armor-row'];
for (const k of keys) console.log(k, s.indexOf(k));
const i = s.indexOf('id="select"');
if (i >= 0) console.log(s.slice(i - 300, i + 1600));
