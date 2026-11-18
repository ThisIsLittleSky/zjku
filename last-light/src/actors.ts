import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {buildActorWeapon, GUN_POLYMER} from './weapons.ts';
import {surface} from './surface.ts';
import {buildSkinnedActor} from './skinned-actor';

/**
 * Articulated humans with real gear and two-bone arm IK.
 *
 * The rig is deliberately joint-based (no skinning): every bone is an Object3D
 * so poses stay cheap and readable at 30 m, while the hands are solved onto the
 * weapon grip points every frame, which is what makes the hold look "held"
 * rather than "attached".
 */

export interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
}

export interface ActorRig {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
  weapon: THREE.Group;
  muzzle: THREE.Object3D;
  height: number;
  kind: ActorLook['kind'];
  motion: {phase: number; crouch: number; aim: number; stride: number};
  skinned?: {update(dt: number, pose: ActorPose): void};
}

export interface ActorLook {
  ally: boolean;
  kind: 'rifle' | 'sniper' | 'pistol';
  variant: number;
}

export interface ActorPose {
  speed: number;
  aim: boolean;
  crouch: boolean;
  firing: number;
  hit: number;
  dead: number;
  t: number;
  reload?: number;
  quiet?: boolean;
  airborne?: boolean;
  verticalSpeed?: number;
  lean?: number;
  obstruction?: number;
}

const CAMO = ['#4f574a', '#434c4b', '#57503f', '#48503f'];
const ACCENT_ALLY = '#74c8d2';
const ACCENT_FOE = '#c9825f';
const DOWN = new THREE.Vector3(0, -1, 0);

const cache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, roughness = .8, metalness = .04) {
  const key = `${color}|${roughness}|${metalness}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({color, roughness, metalness});
    cache.set(key, m);
  }
  return m;
}

/** Small procedural camo cloth: mottled four-tone noise, tiled small. */
function camoMat(base: string, alt: string) {
  const key = `camo|${base}|${alt}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const tones = [alt, '#39412f', '#5c6450', '#3b4444'];
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = tones[i % tones.length];
    ctx.globalAlpha = .35 + Math.random() * .35;
    const r = 3 + Math.random() * 9;
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, r, r * (0.5 + Math.random()), Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({map: tex, roughness: .92, metalness: 0, bumpMap: surface('cloth'), bumpScale: .0008});
  cache.set(key, m);
  return m;
}

function rbox(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, r = .02) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2.2)), m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function capsule(parent: THREE.Object3D, radius: number, len: number, m: THREE.Material, y = 0) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 5, 12), m);
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

function group(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

const axisQuat = (dir: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(DOWN, dir.clone().normalize());

/** Tailored limb silhouette with broad muscle masses and small fabric folds. */
function garment(parent: THREE.Object3D, length: number, radii: number[], material: THREE.Material) {
  const points = radii.map((r, i) => new THREE.Vector2(r, -length + i * length / (radii.length - 1)));
  points.unshift(new THREE.Vector2(0, -length));
  points.push(new THREE.Vector2(0, 0));
  const geometry = new THREE.LatheGeometry(points, 16);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), angle = Math.atan2(p.getZ(i), p.getX(i));
    const fold = 1 + .025 * Math.sin(y * 115 + angle * 3) * Math.sin(-y / length * Math.PI);
    p.setXYZ(i, p.getX(i) * fold, y, p.getZ(i) * fold * .88);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material); parent.add(mesh);
  return mesh;
}

export function buildActor(look: ActorLook): ActorRig {
  const imported = buildSkinnedActor(look);
  if (imported) return imported;
  const variant = Math.abs(look.variant) % 4;
  const camo = camoMat(CAMO[variant], CAMO[(variant + 1) % 4]);
  const camoDark = camoMat('#3d4438', '#323a33');
  const rigMat = mat('#3a3f37', .95, .02); // webbing / pouches
  const vest = mat('#31362f', .92, .03);
  const boots = mat('#241f1c', .82, .05);
  const glove = mat('#1f2426', .86, .03);
  const shellMat = mat('#39423c', .72, .12);
  const maskMat = mat('#2b3033', .88, .04);
  const glass = new THREE.MeshStandardMaterial({color: '#0d1a1d', roughness: .16, metalness: .62});
  const accent = mat(look.ally ? ACCENT_ALLY : ACCENT_FOE, .6, .08);

  const root = new THREE.Group();
  const body = group(root);
  const H = 1.80;

  // ---- pelvis & belt -------------------------------------------------------
  const hips = group(body, 0, .955, 0);
  rbox(hips, .275, .165, .195, camo, 0, -.055, 0, .05);
  rbox(hips, .288, .05, .205, rigMat, 0, -.135, 0, .02); // belt
  rbox(hips, .075, .10, .075, rigMat, .13, -.10, -.055, .02);
  rbox(hips, .075, .10, .075, rigMat, -.13, -.10, -.055, .02);
  rbox(hips, .06, .07, .05, rigMat, 0, -.12, -.115, .015); // buckle

  // ---- torso --------------------------------------------------------------
  const chest = group(hips, 0, .055, 0);
  rbox(chest, .255, .17, .18, camo, 0, .03, 0, .035); // abdomen bridges pelvis and rib cage
  // tapered rib cage: wide at the shoulders, narrow at the waist
  const ribGeo = new THREE.CylinderGeometry(.176, .142, .40, 16, 3, false);
  const torso = new THREE.Mesh(ribGeo, camo);
  torso.position.y = .245;
  torso.scale.set(1.06, 1, .68);
  chest.add(torso);
  const chestCap = new THREE.Mesh(new THREE.SphereGeometry(.176, 16, 10, 0, Math.PI * 2, 0, Math.PI * .52), camo);
  chestCap.position.y = .445;
  chestCap.scale.set(1.06, .24, .68);
  chest.add(chestCap);
  rbox(chest, .285, .11, .20, camo, 0, .425, 0, .05); // trapezius
  // plate carrier
  rbox(chest, .30, .285, .165, vest, 0, .255, -.012, .035);
  rbox(chest, .195, .10, .06, rigMat, 0, .335, -.108, .02); // mag pouch row
  for (let i = 0; i < 3; i++) rbox(chest, .052, .088, .05, camoDark, -.064 + i * .064, .18, -.112, .014);
  rbox(chest, .088, .068, .03, accent, .098, .335, -.104, .012); // unit patch
  rbox(chest, .26, .05, .12, rigMat, 0, .095, 0, .02); // waist strap
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    rbox(chest, .043, .009, .008, rigMat, (col - 2) * .052, .21 + row * .037, -.101, .002);
  }
  for (const s of [-1, 1]) {
    rbox(chest, .043, .13, .028, rigMat, s * .11, .42, -.06, .01).rotation.x = -.3;
    rbox(chest, .049, .029, .015, mat('#555a50', .6, .2), s * .11, .38, -.082, .005);
  }
  for (const s of [-1, 1]) rbox(chest, .055, .30, .075, rigMat, s * .088, .30, .105, .02); // pack straps
  // backpack
  rbox(chest, .215, .25, .105, rigMat, 0, .265, .142, .04);
  rbox(chest, .05, .16, .055, camoDark, -.095, .36, .14, .02);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(.005, .004, .32, 6), GUN_POLYMER());
  antenna.position.set(.10, .415, .158);
  antenna.rotation.z = .14;
  chest.add(antenna);
  // side pouches
  rbox(chest, .055, .14, .095, rigMat, .168, .19, .012, .02);
  rbox(chest, .055, .14, .095, rigMat, -.168, .19, .012, .02);

  // ---- neck & head --------------------------------------------------------
  const neck = group(chest, 0, .445, 0);
  capsule(neck, .048, .055, maskMat, .015);
  const head = group(neck, 0, .055, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), maskMat);
  skull.scale.set(.075, .104, .086);
  skull.position.y = .095;
  head.add(skull);
  const jaw = rbox(head, .125, .075, .150, maskMat, 0, .015, -.012, .035);
  jaw.scale.set(1, 1, 1);
  // helmet
  const shell = new THREE.Mesh(new THREE.SphereGeometry(.108, 20, 14, 0, Math.PI * 2, 0, Math.PI * .58), shellMat);
  shell.position.y = .112;
  shell.scale.set(1.02, 1.06, 1.1);
  head.add(shell);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(.112, .115, .022, 20, 1, true), shellMat);
  rim.position.y = .108;
  rim.scale.set(1.02, 1, 1.1);
  head.add(rim);
  rbox(head, .085, .035, .055, rigMat, 0, .168, -.085, .012); // NVG shroud
  const nvg = new THREE.Mesh(new THREE.CylinderGeometry(.024, .028, .055, 12), armMat());
  nvg.rotation.x = Math.PI / 2;
  nvg.position.set(0, .163, -.115);
  head.add(nvg);
  const goggle = new THREE.Mesh(new RoundedBoxGeometry(.135, .048, .045, 2, .018), glass);
  goggle.position.set(0, .128, -.088);
  head.add(goggle);
  // Contoured brow, nose bridge and stitched balaclava seam under the eyewear.
  rbox(head, .025, .046, .036, maskMat, 0, .083, -.091, .012);
  for (const s of [-1, 1]) {
    rbox(head, .018, .09, .012, rigMat, s * .067, .048, -.048, .005).rotation.z = s * .22;
    rbox(head, .012, .026, .12, glove, s * .078, .128, 0, .005);
  }
  rbox(head, .128, .052, .035, maskMat, 0, .055, -.095, .016); // respirator
  for (const s of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .028, 12), rigMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(s * .098, .095, -.005);
    head.add(cup);
  }
  rbox(head, .022, .055, .03, accent, .085, .112, -.055, .008); // helmet patch

  // ---- arms ---------------------------------------------------------------
  const L1 = .285, L2 = .275;
  const arm = (side: number): Limb => {
    const upper = group(chest, side * .203, .372, 0);
    garment(upper, L1, [.044, .05, .061, .069, .061, .042], camo);
    rbox(upper, .098, .085, .105, rigMat, side * .012, -.045, 0, .03); // shoulder pad
    const lower = group(upper, 0, -L1, 0);
    garment(lower, L2, [.032, .036, .045, .053, .052, .044], camo);
    rbox(lower, .082, .055, .086, glove, 0, -L2 + .015, 0, .02); // glove cuff
    const end = group(lower, 0, -L2, 0);
    rbox(end, .062, .085, .052, glove, 0, -.035, 0, .022); // palm
    for (let i = 0; i < 4; i++) rbox(end, .015, .052, .017, glove, -.021 + i * .014, -.10, -.014, .006);
    rbox(end, .017, .04, .018, glove, side * .028, -.075, -.02, .006); // thumb
    return {upper, lower, end};
  };
  const armL = arm(-1);
  const armR = arm(1);

  // ---- legs ---------------------------------------------------------------
  const leg = (side: number): Limb => {
    const thigh = group(hips, side * .092, -.095, 0);
    thigh.rotation.z = side * .035;
    garment(thigh, .425, [.058, .065, .077, .091, .095, .081], camo);
    rbox(thigh, .035, .15, .12, camoDark, side * .078, -.18, .005, .014);
    rbox(thigh, .103, .115, .113, rigMat, 0, -.34, -.028, .03); // kneepad
    capsule(thigh, .058, .03, camoDark, -.42); // knee joint
    const knee = group(thigh, 0, -.425, 0);
    garment(knee, .35, [.043, .048, .063, .07, .063, .057], camo);
    rbox(knee, .086, .10, .098, boots, 0, -.345, -.004, .025); // boot shaft
    const foot = group(knee, 0, -.40, 0);
    rbox(foot, .096, .07, .25, boots, 0, -.028, -.05, .028);
    rbox(foot, .102, .024, .265, mat('#171a1b', .95, .02), 0, -.064, -.052, .012); // sole
    for (let i = 0; i < 4; i++) rbox(foot, .058, .006, .008, rigMat, 0, .008 + i * .006, -.08 + i * .025, .002);
    return {upper: thigh, lower: knee, end: foot};
  };
  const legL = leg(-1);
  const legR = leg(1);

  // ---- weapon -------------------------------------------------------------
  const weapon = buildActorWeapon(look.kind);
  weapon.position.set(.085, .275, -.20);
  chest.add(weapon);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, look.kind === 'sniper' ? .012 : .008, look.kind === 'pistol' ? -.26 : look.kind === 'sniper' ? -.88 : -.64);
  weapon.add(muzzle);

  root.traverse(o => {
    o.castShadow = true;
    o.receiveShadow = true;
  });

  return {root, body, hips, chest, head, armL, armR, legL, legR, weapon, muzzle, height: H, kind: look.kind, motion: {phase: 0, crouch: 0, aim: 0, stride: 0}};
}

function armMat() {
  return mat('#2f3538', .7, .15);
}

/** Two-bone IK: place `limb` so its end reaches `target` (parent space). */
function solveArm(limb: Limb, target: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number) {
  const shoulder = limb.upper.position;
  const toTarget = target.clone().sub(shoulder);
  const dist = THREE.MathUtils.clamp(toTarget.length(), .08, l1 + l2 - .012);
  const axis = toTarget.clone().normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(.0004, l1 * l1 - along * along));
  const side = pole.clone().sub(axis.clone().multiplyScalar(pole.dot(axis)));
  if (side.lengthSq() < 1e-6) side.set(0, -1, .2);
  side.normalize();
  const elbow = shoulder.clone().addScaledVector(axis, along).addScaledVector(side, height);

  const upDir = elbow.clone().sub(shoulder);
  const upperQ = axisQuat(upDir);
  limb.upper.quaternion.copy(upperQ);

  const foreDir = target.clone().sub(elbow);
  const wanted = axisQuat(foreDir);
  limb.lower.quaternion.copy(upperQ.clone().invert().multiply(wanted));
}

const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** Procedural full-body animation. Mutates the rig in place. */
export function animateActor(rig: ActorRig, dt: number, pose: ActorPose) {
  if (rig.skinned) { rig.skinned.update(dt, pose); return; }
  const {speed, aim, crouch, firing, hit, dead, t} = pose;
  const reload = pose.reload ?? 0;
  const handling = THREE.MathUtils.smoothstep(reload, .03, .16) * (1 - THREE.MathUtils.smoothstep(reload, .76, 1));
  const magazineDrop = THREE.MathUtils.smoothstep(reload, .15, .38) * (1 - THREE.MathUtils.smoothstep(reload, .55, .74));
  const magazine = rig.weapon.getObjectByName('magazine');
  if (magazine) {
    magazine.position.fromArray(magazine.userData.rest);
    magazine.position.y -= magazineDrop * .22;
    magazine.visible = !(reload > .4 && reload < .52);
  }
  const run = Math.min(1, speed / 4.6);
  rig.motion.stride = ease(rig.motion.stride, THREE.MathUtils.clamp(speed / 1.4, 0, 1), 8, dt);
  rig.motion.phase += dt * Math.max(0, speed) * 3.4;
  rig.motion.crouch = ease(rig.motion.crouch, crouch ? 1 : 0, 9, dt);
  rig.motion.aim = ease(rig.motion.aim, aim ? 1 : 0, 10, dt);
  const stride = rig.motion.stride;
  const phase = rig.motion.phase;
  const bob = Math.cos(phase * 2) * (.006 + .03 * stride);
  const breath = Math.sin(t * 1.7) * .008;
  const crouchAmt = rig.motion.crouch;
  const aimAmt = rig.motion.aim;
  const kick = firing > 0 ? Math.min(1, firing) : 0;

  const hipsRest = .955 - crouchAmt * .28;
  rig.body.position.y = ease(rig.body.position.y, hipsRest - .955 + bob, 10, dt);

  if (dead > 0) {
    const k = Math.min(1, dead);
    rig.root.rotation.x = ease(rig.root.rotation.x, -Math.PI / 2 * .94 * k, 6, dt);
    rig.root.position.y = -Math.min(.10, k * .10);
    rig.legL.upper.rotation.x = ease(rig.legL.upper.rotation.x, -.42 * k, 6, dt);
    rig.legR.upper.rotation.x = ease(rig.legR.upper.rotation.x, .26 * k, 6, dt);
    rig.legL.lower.rotation.x = ease(rig.legL.lower.rotation.x, .55 * k, 6, dt);
    rig.legR.lower.rotation.x = ease(rig.legR.lower.rotation.x, .2 * k, 6, dt);
    rig.chest.rotation.x = ease(rig.chest.rotation.x, .26 * k, 5, dt);
    rig.head.rotation.x = ease(rig.head.rotation.x, .34 * k, 5, dt);
    rig.weapon.rotation.z = ease(rig.weapon.rotation.z, .7 * k, 5, dt);
    return;
  }

  rig.root.rotation.x = ease(rig.root.rotation.x, 0, 8, dt);
  rig.root.position.y = ease(rig.root.position.y, 0, 8, dt);

  // Foot trajectories: stance stays at floor height, swing clears the ground.
  // Solve sagittal hip/knee angles rather than swinging rigid legs through it.
  const step = (limb: Limb, offset: number) => {
    const p = ((phase + offset) / (Math.PI * 2)) % 1;
    const swingPhase = THREE.MathUtils.clamp((p - .6) / .4, 0, 1);
    const travel = p < .6 ? p / .6 : 1 - (swingPhase * swingPhase * (3 - 2 * swingPhase));
    const z = (travel - .5) * (.25 + run * .2) * stride;
    const y = .076 + Math.sin(swingPhase * Math.PI) * (.055 + run * .05) * stride - .86 - rig.body.position.y;
    const d = THREE.MathUtils.clamp(Math.hypot(y, z), .12, .824);
    const a = Math.atan2(-z, -y) - Math.acos(THREE.MathUtils.clamp((.425 ** 2 + d * d - .4 ** 2) / (2 * .425 * d), -1, 1));
    const k = Math.acos(THREE.MathUtils.clamp((d * d - .425 ** 2 - .4 ** 2) / (2 * .425 * .4), -1, 1));
    limb.upper.rotation.x = a;
    limb.lower.rotation.x = k;
    limb.end.rotation.x = -a - k;
  };
  step(rig.legL, 0); step(rig.legR, Math.PI);
  rig.legL.upper.rotation.z = ease(rig.legL.upper.rotation.z, .03, 8, dt);
  rig.legR.upper.rotation.z = ease(rig.legR.upper.rotation.z, -.03, 8, dt);

  // torso counter-rotation + lean
  rig.hips.rotation.y = ease(rig.hips.rotation.y, -Math.sin(phase) * .06 * stride, 12, dt);
  rig.chest.rotation.y = ease(rig.chest.rotation.y, Math.sin(phase) * .10 * stride, 12, dt);
  rig.chest.rotation.x = ease(rig.chest.rotation.x, .04 * stride - crouchAmt * .16 + breath * .4, 10, dt);
  rig.chest.rotation.z = ease(rig.chest.rotation.z, -Math.sin(phase) * .03 * stride, 10, dt);

  // head: look forward, tilt down when aiming
  rig.head.rotation.x = ease(rig.head.rotation.x, -.04 + aimAmt * .06 - crouchAmt * .1, 8, dt);
  rig.head.rotation.y = ease(rig.head.rotation.y, Math.sin(t * .7) * .05 * (1 - aimAmt), 6, dt);

  // weapon pose
  const wx = .085 + aimAmt * -.03;
  const wy = .275 + aimAmt * .045 + breath * .3;
  const wz = -.20 + aimAmt * -.02 + kick * .035;
  rig.weapon.position.x = ease(rig.weapon.position.x, wx, 12, dt);
  rig.weapon.position.y = ease(rig.weapon.position.y, wy, 12, dt);
  rig.weapon.position.z = ease(rig.weapon.position.z, wz, 16, dt);
  rig.weapon.rotation.x = ease(rig.weapon.rotation.x, -kick * .18 + handling * .22, 14, dt);
  rig.weapon.rotation.y = ease(rig.weapon.rotation.y, aimAmt * -.02, 10, dt);
  rig.weapon.rotation.z = ease(rig.weapon.rotation.z, handling * .35 + hit * .18, 12, dt);
  rig.weapon.updateMatrix();

  // hands onto the weapon
  const toChest = (x: number, y: number, z: number) =>
    new THREE.Vector3(x, y, z).applyMatrix4(rig.weapon.matrix);
  const gripR = toChest(0, -.028, .045);
  const gripL = rig.kind === 'pistol' ? toChest(-.025, -.05, .045) : toChest(0, -.030, -.235);
  const magL = toChest(.012, -.10 - magazineDrop * .22, rig.kind === 'pistol' ? .04 : -.09);
  gripL.lerp(magL, handling);
  rig.armR.upper.position.set(.203, .372, 0);
  rig.armL.upper.position.set(-.203, .372, 0);
  solveArm(rig.armR, gripR, new THREE.Vector3(.9, -.5, .15), .285, .275);
  solveArm(rig.armL, gripL, new THREE.Vector3(-.9, -.45, .2), .285, .275);
  // Cancel forearm orientation at the wrist so palms follow the gun, not the elbow.
  for (const arm of [rig.armR, rig.armL]) {
    arm.end.quaternion.copy(arm.upper.quaternion).multiply(arm.lower.quaternion).invert().multiply(rig.weapon.quaternion);
  }
}
