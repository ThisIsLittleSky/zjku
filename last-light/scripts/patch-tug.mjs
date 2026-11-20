import fs from 'node:fs';

const file = 'D:/My_Project/张家口学院/last-light/src/main.ts';
let text = fs.readFileSync(file, 'utf8');
if (text.includes('setTugVisible')) {
  console.log('already wired');
  process.exit(0);
}

const imp = "import {buildCivilian,warmCivilians,playPose,tickPose} from './civilian.ts';";
if (!text.includes(imp)) throw new Error('import anchor missing');
text = text.replace(imp, imp + "\nimport {setTugVisible} from './campaign-props.ts';");

const call = "if(this.mode==='campaign')this.updateCampaign(dt);";
if (!text.includes(call)) throw new Error('call anchor missing');
const after =
  call +
  "setTugVisible(this.mode==='campaign'&&this.campaign.active&&(this.campaign.stepDef?.id==='tug'||this.campaign.stepDef?.id==='list'));";
text = text.replace(call, after);

fs.writeFileSync(file, text, 'utf8');
console.log('拔河绳开关已接');
