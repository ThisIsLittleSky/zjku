import fs from 'node:fs';
const s = fs.readFileSync('index.html', 'utf8');
for (const k of ['id="select"', 'data-class', 'armor-value', 'select-card', 'mode-label', 'health-value', 'select-grid']) {
  const i = s.indexOf(k);
  console.log(k, i);
  if (i >= 0) console.log('   ', s.slice(Math.max(0, i - 120), i + 260).replace(/\s+/g, ' '));
}
