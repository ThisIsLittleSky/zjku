import fs from 'node:fs';

const file = 'D:/My_Project/张家口学院/last-light/src/main.ts';
let text = fs.readFileSync(file, 'utf8');

const anchor = 'patrolInfo:()=>({groups:this.patrols.length,';
if (!text.includes(anchor)) throw new Error('anchor missing');

const hooks = `droneInfo:()=>{const eye=this.firstPersonEye;return this.drones.filter(d=>d.health>0&&d.mesh.visible).map(d=>({kind:d.kind,ally:!!d.ally,melee:!!d.melee,x:+d.mesh.position.x.toFixed(2),z:+d.mesh.position.z.toFixed(2),dist:+Math.hypot(d.mesh.position.x-eye.x,d.mesh.position.z-eye.z).toFixed(2)}));},markerInfo:()=>({count:document.querySelectorAll('.objective-marker').length,left:document.getElementById('objective-marker')?.style.left??null,visible:getComputedStyle(document.getElementById('objective-marker')).display}),`;

text = text.replace(anchor, hooks + anchor);
fs.writeFileSync(file, text, 'utf8');
console.log('QA 钩子 droneInfo/markerInfo 已加');
