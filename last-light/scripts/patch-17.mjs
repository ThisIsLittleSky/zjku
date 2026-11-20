import fs from 'node:fs';

const file = 'D:/My_Project/张家口学院/last-light/src/campaign/script.ts';
let text = fs.readFileSync(file, 'utf8');
const before = text;

function swap(from, to) {
  if (!text.includes(from)) throw new Error('anchor missing: ' + from.slice(0, 48));
  text = text.replace(from, to);
}

// #17 第 2 关：交火区按圆形礼堂四周布，指引落到圆顶东侧楼顶前沿。
swap(
  "hint:'知行楼中庭',kind:'clear',x:-50,z:120,radius:30,",
  "hint:'圆形礼堂四周',kind:'clear',x:-50,z:104,radius:34,",
);
swap(
  "enemies:[{kind:'rifle',x:-62,z:112,count:4,spread:10},{kind:'pistol',x:-38,z:112,count:4,spread:9}]},",
  "enemies:[{kind:'rifle',x:-50,z:117,count:4,spread:7},{kind:'rifle',x:-58,z:106,count:3,spread:6},{kind:'pistol',x:-40,z:100,count:3,spread:7},{kind:'pistol',x:-50,z:90,count:3,spread:6}]},",
);
swap(
  "hint:'礼堂西侧 · 钢梯入口',kind:'reach',x:-50,z:104,y:8.9,radius:6,",
  "hint:'圆顶东侧 · 楼顶前沿',kind:'reach',x:-41.4,z:104,y:8.9,radius:5,",
);
swap(
  "hint:'圆顶 · 最高处',kind:'talk',x:-50,z:104,y:8.9,radius:6,npc:'teacher2',",
  "hint:'圆顶东侧 · 楼顶前沿',kind:'talk',x:-41.4,z:104,y:8.9,radius:5,npc:'teacher2',",
);

if (text === before) throw new Error('nothing changed');
fs.writeFileSync(file, text, 'utf8');
console.log('chapter 2 patched');
