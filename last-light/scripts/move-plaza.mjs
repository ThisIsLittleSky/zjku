import fs from 'node:fs';
const p = 'src/world.ts';
let s = fs.readFileSync(p, 'utf8');
const before = s;
s = s.replace("{name:'勤勉楼',x:-164,z:-100,w:83,d:26,h:9,kind:'brick'}", "{name:'勤勉楼',x:-164,z:-150,w:83,d:26,h:9,kind:'brick'}");
s = s.replace('[-84.6,-57.4,-130.6,-112.4]', '[-103.4,-78.6,-148.6,-131.4]');
s = s.replace(
  'pitPath.moveTo(-84.6,112.4);pitPath.lineTo(-57.4,112.4);pitPath.lineTo(-57.4,130.6);pitPath.lineTo(-84.6,130.6);',
  'pitPath.moveTo(-103.4,131.4);pitPath.lineTo(-78.6,131.4);pitPath.lineTo(-78.6,148.6);pitPath.lineTo(-103.4,148.6);'
);
s = s.replace(
  '[[-1100,-84.6,-1160,1040],[1100,-57.4,-1160,1040],[-84.6,-57.4,-1160,-130.6],[-84.6,-57.4,1040,-112.4]]',
  '[[-1100,-103.4,-1160,1040],[1100,-78.6,-1160,1040],[-103.4,-78.6,-1160,-148.6],[-103.4,-78.6,1040,-131.4]]'
);
fs.writeFileSync(p, s);
console.log('changed:', before !== s, 'len', s.length);
