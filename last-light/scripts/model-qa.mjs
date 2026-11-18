import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--enable-webgl', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await fs.mkdir('artifacts/models', {recursive: true});
try {
  await page.goto('http://127.0.0.1:5173/preview.html?procedural=1');
  await page.waitForSelector('#stat');
  await page.waitForTimeout(1800);
  for (const [key, name] of [['1','idle'], ['2','walk'], ['3','aim'], ['4','reload']]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(650);
    await page.screenshot({path: `artifacts/models/${name}.png`});
  }
  const checks = await page.evaluate(async () => {
    const THREE = await import('/node_modules/three/build/three.module.js');
    const {Equipment} = await import('/src/equipment.ts');
    const {buildActor, animateActor} = await import('/src/actors.ts');
    const camera = new THREE.PerspectiveCamera();
    const eq = new Equipment(camera);
    eq.build('ak');
    const gun = eq.gun;
    const rest = gun.mag.position.clone();
    const pose = {speed: 0, aim: false, crouch: false, firing: 0, hit: 0, dead: 0, t: 0};
    const rig = buildActor({ally: true, kind: 'rifle', variant: 0});
    const foot = new THREE.Vector3();
    for (let i = 0; i < 240; i++) { pose.t = i / 60; animateActor(rig, 1 / 60, pose); }
    rig.root.updateMatrixWorld(true);
    rig.legL.end.getWorldPosition(foot);
    const idleFoot = foot.y;
    const phase = rig.motion.phase;
    pose.crouch = true;
    for (let i = 0; i < 240; i++) animateActor(rig, 1 / 60, pose);
    rig.root.updateMatrixWorld(true); rig.legL.end.getWorldPosition(foot);
    const crouchFoot = foot.y;
    for (let i = 0; i < 180; i++) eq.update(1 / 60, i / 60, false, false, 3 - i / 60, false);
    for (let i = 0; i < 120; i++) eq.update(1 / 60, i / 60, true, false, 0, false, false, 2);
    const magazineError = gun.mag.position.distanceTo(rest);
    const noWalkSprint = eq.sprintBlend < .001;
    eq.fire(); eq.update(1 / 60, 0, false, false, 0, false);
    const scaledFlash = eq.flash.parent === gun.root;
    eq.build('awp'); eq.fire();
    const delayedEject = eq.casings.length === 0;
    for (let i = 0; i < 20; i++) eq.update(1 / 60, i / 60, false, false, 0, false);
    const cycledEject = eq.casings.length === 1;
    eq.build('deagle'); eq.fire(); eq.update(1 / 60, 0, false, false, 0, false);
    const slideMoves = eq.gun.slide.position.z > .01;
    return {handCount: gun.hands.length, idleFoot, crouchFoot, idlePhase: phase, magazineError, noWalkSprint, scaledFlash, delayedEject, cycledEject, slideMoves};
  });
  console.log(JSON.stringify({checks, errors}, null, 2));
  await fs.writeFile('artifacts/models/checks.json', JSON.stringify({checks, errors}, null, 2));
  if (errors.length || checks.handCount !== 2 || Math.abs(checks.idleFoot - .076) > .003 || Math.abs(checks.crouchFoot - .076) > .003 || checks.idlePhase !== 0 || checks.magazineError > .001 || !checks.noWalkSprint || !checks.scaledFlash || !checks.delayedEject || !checks.cycledEject || !checks.slideMoves) throw new Error('Model regression check failed');
} finally { await browser.close(); }
