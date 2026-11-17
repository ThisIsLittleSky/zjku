import fs from 'node:fs';
const path = 'src/world.ts';
let t = fs.readFileSync(path, 'utf8');
const names = ['知行楼', '行政办公楼', '文萃楼', '勤勉楼', '明德楼', '致真楼', '东区试验田', '西区花园'];
let fixed = 0;
for (const n of names) {
  const re = new RegExp(`'${n}(?=[|;)&\\s])`, 'g');
  t = t.replace(re, () => { fixed++; return `'${n}'`; });
}
fs.writeFileSync(path, t, 'utf8');
console.log('patched', fixed);
