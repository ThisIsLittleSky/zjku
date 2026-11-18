import fs from 'node:fs';
const file=process.argv[2], start=Number(process.argv[3]??1),end=Number(process.argv[4]??start+50);
const lines=fs.readFileSync(file,'utf8').split('\n');console.log(lines.slice(start-1,end).map((s,i)=>`${i+start}: ${s}`).join('\n'));
