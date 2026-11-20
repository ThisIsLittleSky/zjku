import fs from 'node:fs';

const file = 'D:/My_Project/张家口学院/last-light/tests/campaign.test.ts';
let text = fs.readFileSync(file, 'utf8');
const from = " assert.equal(campaign.stepDef.id,'climb');\r\n rig.moveTo(-50,104,0);";
const to = " assert.equal(campaign.stepDef.id,'climb');\r\n const climb=campaign.stepDef;\r\n rig.moveTo(climb.x,climb.z,0);";
if (!text.includes(from)) throw new Error('anchor 1');
text = text.replace(from, to);
const from2 = ' rig.moveTo(-50,104,9);';
const to2 = ' rig.moveTo(climb.x,climb.z,9);';
if (!text.includes(from2)) throw new Error('anchor 2');
text = text.replace(from2, to2);
fs.writeFileSync(file, text, 'utf8');
console.log('rooftop test 已跟着 climb 坐标走');
