import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {WeaponId} from './state.ts';
import {surface} from './surface.ts';
import {importedWeapon} from './asset-weapons';
import {collectionWeapon} from './collection-weapons';
import {letterTexture,paperEnvTexture,glareTexture} from './letter.ts';

/**
 * Procedural weapon approximations in metres, with articulated moving parts,
 * built from rounded boxes / lathes so the silhouette holds up in the first
 * person view without any external asset download.
 *
 * Convention: barrel points down -Z, origin sits inside the grip, +Y is up.
 */

export interface WeaponModel {
  root: THREE.Group;
  muzzle: THREE.Object3D;
  mag: THREE.Group | null;
  rear: THREE.Group;
  bolt: THREE.Group | null;
  slide: THREE.Group | null;
  ejection: THREE.Object3D;
  sightY: number;
  sightZ: number;
  sights?: {rear:THREE.Vector3;front:THREE.Vector3};
  reach: number;
  shell: THREE.Vector3;
  hands: THREE.Group[];
  firstPersonParts?: THREE.Object3D[];
  animate?: (reload: number, drop: number, cycle: number) => void;
}

const cache = new Map<string, THREE.Material>();
const mat = (color: string, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
  const key = `${color}|${metalness}|${roughness}|${JSON.stringify(extra)}`;
  let m = cache.get(key);
  if (!m) {
    const micro = surface(metalness > .3 ? 'steel' : color === '#6d4326' ? 'wood' : 'cloth');
    m = new THREE.MeshStandardMaterial({color, metalness, roughness, bumpMap: micro, bumpScale: metalness > .3 ? .00015 : .0006, ...extra});
    cache.set(key, m);
  }
  return m;
};

export const GUN_METAL = () => mat('#4c5458', .55, .42);
export const GUN_DARK = () => mat('#262b2d', .40, .52);
export const GUN_POLYMER = () => mat('#31383a', .10, .74);
export const GUN_WOOD = () => mat('#6d4326', 0, .58);
export const GUN_OLIVE = () => mat('#3d4a35', .18, .62);
export const GUN_STEEL = () => mat('#a8b0b0', .85, .28);
export const GUN_GLOVE = () => mat('#20272a', .05, .88);
export const GUN_SLEEVE = () => mat('#2c3a38', .02, .95);

const boxCache = new Map<string, THREE.BufferGeometry>();
/** Rounded box keyed by size so repeated parts share one geometry. */
function rbox(w: number, h: number, d: number, r = 0.012) {
  const key = `${w}|${h}|${d}|${r}`;
  let g = boxCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.001));
    g.userData.shared = true;
    boxCache.set(key, g);
  }
  return g;
}

function part(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, r = 0.012) {
  const mesh = new THREE.Mesh(rbox(w, h, d, r), m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function tube(parent: THREE.Object3D, r: number, len: number, m: THREE.Material, x = 0, y = 0, z = 0, rz = 0, seg = 14) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg, 1), m);
  mesh.rotation.set(Math.PI / 2, 0, rz);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function hand(parent: THREE.Object3D, side: number, grip: THREE.Vector3, wrap: number, reach: THREE.Vector3) {
  const assembly = new THREE.Group();
  assembly.name = side < 0 ? 'hand-right' : 'hand-left';
  parent.add(assembly);
  parent = assembly;
  // Palm + four curled fingers + thumb: enough to read as a hand at 30 cm.
  const glove = GUN_GLOVE();
  const palm = part(parent, .075, .095, .10, glove, grip.x, grip.y, grip.z, .028);
  palm.rotation.set(-.25, 0, side * .12);
  for (let i = 0; i < 4; i++) {
    const finger = part(parent, .085, .026, .036, glove, grip.x - side * .002, grip.y + .028 - i * .028, grip.z - .045, .012);
    finger.rotation.set(.55 + wrap * .5, 0, 0);
  }
  const thumb = part(parent, .028, .07, .034, glove, grip.x + side * .042, grip.y + .012, grip.z - .01, .012);
  thumb.rotation.set(.9, 0, side * .35);
  const forearm = part(parent, .085, .09, reach.z, GUN_SLEEVE(), grip.x + side * .012, grip.y - .075, grip.z + reach.z / 2 + .04, .03);
  forearm.rotation.set(reach.x, 0, side * .05);
  return assembly;
}

export function buildWeapon(id: WeaponId): WeaponModel {
  const selected=collectionWeapon(id);
  if(selected){
    const grips=selected.root.userData.grips;
    hand(selected.root,-1,new THREE.Vector3().fromArray(grips.R),1,new THREE.Vector3(-.22,0,.40));
    if(id==='thompson'||id==='m72'||id==='katana')hand(selected.root,1,new THREE.Vector3().fromArray(grips.L),.8,new THREE.Vector3(-.27,0,.45));
    selected.hands=selected.root.children.filter(o=>o.name.startsWith('hand-')) as THREE.Group[];
    return selected;
  }
  if(['butterfly','katana','thompson','m72'].includes(id))throw new Error(`Weapon asset not loaded: ${id}`);
  if (id === 'letter') return buildLetterModel();
  const imported = importedWeapon(id);
  if (imported) return imported;
  const root = new THREE.Group();
  const rear = new THREE.Group();
  root.add(rear);
  const muzzle = new THREE.Object3D();
  const ejection = new THREE.Object3D();
  let mag: THREE.Group | null = null;
  let bolt: THREE.Group | null = null;
  let slide: THREE.Group | null = null;
  let sightY = .05;
  let sightZ = -.2;
  let reach = .4;

  if (id === 'ak') {
    // ---- AKM: stamped receiver, wooden furniture, 30-round curved mag.
    part(root, .062, .078, .30, GUN_METAL(), 0, 0, -.10, .008);
    part(root, .052, .026, .30, GUN_METAL(), 0, .052, -.10, .006); // dust cover
    part(root, .04, .014, .20, GUN_DARK(), 0, .068, -.12, .005); // rear sight block
    part(root, .058, .062, .10, GUN_WOOD(), 0, .014, -.27, .01); // lower handguard
    part(root, .05, .045, .085, GUN_WOOD(), 0, .066, -.27, .01); // upper handguard
    part(root, .03, .03, .07, GUN_METAL(), 0, .062, -.36, .005); // gas block
    tube(root, .0125, .46, GUN_METAL(), .002, .055, -.30); // gas tube
    tube(root, .0115, .34, GUN_STEEL(), 0, .012, -.44); // barrel
    part(root, .03, .028, .05, GUN_METAL(), 0, .012, -.60, .004);
    const brake = tube(root, .017, .055, GUN_METAL(), 0, .012, -.645);
    brake.rotation.z = .16;
    part(root, .012, .048, .012, GUN_METAL(), 0, .03, -.565, .004); // front sight post
    part(root, .046, .03, .012, GUN_METAL(), 0, .05, -.565, .006); // sight ears
    part(root, .012, .052, .012, GUN_METAL(), 0, .026, -.585, .004);
    // trigger group
    part(root, .05, .022, .14, GUN_METAL(), 0, -.045, -.06, .006);
    part(root, .012, .034, .012, GUN_DARK(), 0, -.062, -.055, .004).rotation.x = .18;
    part(root, .034, .042, .03, GUN_DARK(), 0, -.062, -.085, .008);
    // pistol grip
    const grip = part(root, .036, .105, .055, GUN_WOOD(), 0, -.088, .015, .012);
    grip.rotation.x = -.30;
    // stock
    part(rear, .036, .028, .12, GUN_WOOD(), 0, .006, .105, .01);
    const stock = part(rear, .04, .085, .20, GUN_WOOD(), 0, -.012, .27, .012);
    stock.rotation.x = -.10;
    part(rear, .042, .112, .022, GUN_DARK(), 0, -.02, .375, .008);
    // selector + charging handle
    part(root, .014, .012, .13, GUN_METAL(), .034, .03, -.10, .004);
    bolt = new THREE.Group();
    part(bolt, .022, .02, .05, GUN_STEEL(), .04, .04, -.02, .006);
    root.add(bolt);
    // curved magazine
    mag = new THREE.Group();
    mag.position.set(0, -.055, -.16);
    const magShape = new THREE.Shape();
    magShape.moveTo(-.019, 0);
    magShape.lineTo(.019, 0);
    magShape.lineTo(.026, -.11);
    magShape.quadraticCurveTo(.03, -.176, .008, -.196);
    magShape.lineTo(-.03, -.16);
    magShape.closePath();
    const magGeo = new THREE.ExtrudeGeometry(magShape, {depth: .036, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 1, steps: 1, curveSegments: 8});
    magGeo.translate(0, 0, -.018);
    const magMesh = new THREE.Mesh(magGeo, GUN_DARK());
    mag.add(magMesh);
    // The curved profile belongs in the Y/Z plane, not across the weapon.
    magMesh.rotation.y = Math.PI / 2;
    part(mag, .042, .014, .042, GUN_METAL(), 0, -.19, 0, .006);
    root.add(mag);
    hand(root, -1, new THREE.Vector3(0, -.105, .03), 1, new THREE.Vector3(-.18, 0, .42));
    hand(root, 1, new THREE.Vector3(.028, .012, -.30), .4, new THREE.Vector3(-.34, 0, .40));
    muzzle.position.set(0, .012, -.675);
    ejection.position.set(.034, .03, -.10);
    sightY = .084;
    sightZ = -.45;
    reach = .42;
  } else if (id === 'awp') {
    // ---- AWP/L96: olive chassis, fluted barrel, big scope, bolt action.
    part(root, .062, .07, .22, GUN_OLIVE(), 0, -.01, -.06, .014);
    part(rear, .05, .09, .30, GUN_OLIVE(), 0, -.055, .12, .02); // buttstock body
    part(root, .046, .05, .16, GUN_OLIVE(), 0, .012, -.20, .016); // forend
    const cheek = part(rear, .044, .03, .16, GUN_DARK(), 0, .038, .12, .012);
    cheek.rotation.x = -.06;
    part(rear, .05, .115, .026, GUN_DARK(), 0, -.055, .272, .01); // recoil pad
    part(root, .034, .10, .052, GUN_OLIVE(), 0, -.088, -.01, .014); // grip
    part(root, .02, .03, .13, GUN_METAL(), 0, -.02, -.055, .006); // trigger housing
    part(root, .011, .032, .011, GUN_STEEL(), 0, -.038, -.05, .004).rotation.x = .2;
    tube(root, .0145, .60, GUN_METAL(), 0, .012, -.42); // barrel
    for (let i = 0; i < 5; i++) part(root, .032, .032, .012, GUN_DARK(), 0, .012, -.24 - i * .035, .01); // fluting bands
    const brake = tube(root, .019, .06, GUN_DARK(), 0, .012, -.735);
    brake.rotation.z = 0;
    part(root, .036, .036, .014, GUN_DARK(), 0, .012, -.708, .006);
    // scope
    tube(root, .024, .26, GUN_DARK(), 0, .086, -.06);
    tube(root, .031, .05, GUN_DARK(), 0, .086, -.20);
    tube(root, .028, .05, GUN_DARK(), 0, .086, .07);
    part(root, .03, .034, .03, GUN_METAL(), 0, .112, -.06, .008); // elevation turret
    part(root, .034, .03, .03, GUN_METAL(), .03, .086, -.06, .008); // windage
    part(root, .016, .03, .022, GUN_METAL(), 0, .066, -.16, .005);
    part(root, .016, .03, .022, GUN_METAL(), 0, .066, .02, .005);
    // bolt handle
    bolt = new THREE.Group();
    bolt.position.set(.03, .022, .03);
    tube(bolt, .006, .07, GUN_STEEL(), 0, 0, 0, 0).rotation.set(0, 0, Math.PI / 2.2);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.012, 10, 8), GUN_STEEL());
    knob.position.set(.032, .026, 0);
    bolt.add(knob);
    root.add(bolt);
    // magazine + bipod
    mag = new THREE.Group();
    part(mag, .05, .07, .08, GUN_DARK(), 0, -.05, -.12, .01);
    root.add(mag);
    for (const s of [-1, 1]) {
      const leg = part(root, .008, .12, .008, GUN_METAL(), s * .022, -.045, -.36, .003);
      leg.rotation.z = s * .42;
    }
    hand(root, -1, new THREE.Vector3(0, -.10, .01), 1, new THREE.Vector3(-.16, 0, .44));
    hand(root, 1, new THREE.Vector3(.022, -.02, -.24), .5, new THREE.Vector3(-.30, 0, .40));
    muzzle.position.set(0, .012, -.77);
    ejection.position.set(.03, .04, .02);
    sightY = .092;
    sightZ = -.25;
    reach = .46;
  } else if (id === 'deagle') {
    // ---- Desert Eagle: big slide, exposed barrel, textured grip.
    slide = new THREE.Group();
    part(slide, .052, .062, .235, GUN_STEEL(), 0, .012, -.055, .008);
    for (let i = 0; i < 7; i++) part(slide, .054, .012, .006, GUN_DARK(), 0, .012, .02 - i * .012, .002);
    part(slide, .03, .012, .05, GUN_STEEL(), 0, .046, -.14, .004);
    part(slide, .008, .014, .01, GUN_DARK(), 0, .055, -.165, .002);
    part(slide, .028, .014, .01, GUN_DARK(), 0, .052, .015, .003);
    root.add(slide);
    part(root, .05, .046, .20, GUN_METAL(), 0, -.02, -.06, .008); // frame
    part(root, .056, .05, .10, GUN_STEEL(), 0, .012, -.19, .01); // barrel shroud
    const bore = tube(root, .017, .06, GUN_DARK(), 0, .012, -.235);
    bore.rotation.z = 0;
    part(root, .04, .115, .062, GUN_POLYMER(), 0, -.085, .035, .014).rotation.x = -.24; // grip
    for (let i = 0; i < 6; i++) part(root, .042, .008, .05, GUN_DARK(), 0, -.045 - i * .017, .038, .003);
    part(root, .03, .022, .05, GUN_METAL(), 0, -.058, -.055, .006); // trigger guard
    part(root, .01, .028, .01, GUN_STEEL(), 0, -.055, -.06, .003).rotation.x = .2;
    mag = new THREE.Group();
    part(mag, .034, .09, .048, GUN_DARK(), 0, -.085, .035, .01);
    root.add(mag);
    hand(root, -1, new THREE.Vector3(0, -.10, .05), 1, new THREE.Vector3(-.22, 0, .40));
    hand(root, 1, new THREE.Vector3(-.03, -.09, .05), .8, new THREE.Vector3(-.20, 0, .40));
    muzzle.position.set(0, .012, -.27);
    ejection.position.set(.028, .03, -.02);
    sightY = .058;
    sightZ = -.18;
    reach = .40;
  } else if (id === 'knife') {
    part(root, .026, .042, .12, GUN_DARK(), 0, 0, .03, .01); // grip
    for (let i = 0; i < 4; i++) part(root, .028, .044, .008, GUN_METAL(), 0, 0, -.01 + i * .026, .003);
    part(root, .05, .012, .018, GUN_STEEL(), 0, .006, -.055, .004); // guard
    const blade = new THREE.Shape();
    blade.moveTo(0, 0);
    blade.lineTo(.11, .008);
    blade.quadraticCurveTo(.14, .012, .15, .026);
    blade.lineTo(.152, .006);
    blade.lineTo(.11, -.012);
    blade.lineTo(0, -.014);
    blade.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(blade, {depth: .006, bevelEnabled: true, bevelSize: .0018, bevelThickness: .0016, bevelSegments: 1, steps: 1});
    bladeGeo.rotateY(-Math.PI / 2);
    bladeGeo.rotateZ(Math.PI / 2);
    bladeGeo.translate(0, .008, -.065);
    root.add(new THREE.Mesh(bladeGeo, GUN_STEEL()));
    hand(root, -1, new THREE.Vector3(0, -.005, .04), 1, new THREE.Vector3(-.25, 0, .40));
    muzzle.position.set(0, 0, -.22);
    ejection.position.set(0, 0, 0);
    sightY = .02;
    sightZ = -.1;
    reach = .40;
  } else if (id === 'mop') {
    tube(root, .017, 1.28, GUN_STEEL(), 0, 0, -.34);
    part(root, .05, .05, .09, GUN_DARK(), 0, 0, .30, .01);
    part(root, .34, .05, .14, GUN_WOOD(), 0, -.02, -.95, .02);
    for (let i = 0; i < 14; i++) part(root, .024, .16, .07, mat('#c8ccb8', 0, 1), (i - 6.5) * .024, -.09, -.96, .008).rotation.x = -.32;
    hand(root, -1, new THREE.Vector3(0, -.01, -.05), 1, new THREE.Vector3(-.2, 0, .40));
    muzzle.position.set(0, 0, -1.0);
    ejection.position.set(0, 0, 0);
    sightY = .02;
    sightZ = -.3;
    reach = .40;
  } else if (id === 'bow') {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -.48, -.12), new THREE.Vector3(.05, 0, -.4), new THREE.Vector3(0, .48, -.12));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, .014, 8, false), GUN_WOOD()));
    const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -.48, -.12), new THREE.Vector3(0, 0, .04), new THREE.Vector3(0, .48, -.12)]), new THREE.LineBasicMaterial({color: '#dcd8c4'}));
    root.add(string);
    part(root, .03, .09, .14, GUN_DARK(), 0, 0, -.02, .01);
    hand(root, -1, new THREE.Vector3(0, -.02, .02), 1, new THREE.Vector3(-.2, 0, .40));
    muzzle.position.set(0, 0, -.42);
    ejection.position.set(0, 0, 0);
    sightY = .02;
    sightZ = -.26;
    reach = .40;
  } else {
    // snowboard
    const board = part(root, .30, .04, 1.15, mat('#b8724c', .05, .42), -.04, 0, -.25, .02);
    board.rotation.z = -.35;
    part(root, .22, .07, .16, GUN_DARK(), -.04, .04, -.06, .012);
    part(root, .22, .07, .16, GUN_DARK(), -.04, .04, -.46, .012);
    hand(root, -1, new THREE.Vector3(-.04, .06, -.20), 1, new THREE.Vector3(-.2, 0, .40));
    muzzle.position.set(0, 0, -.8);
    ejection.position.set(0, 0, 0);
    sightY = .05;
    sightZ = -.4;
    reach = .40;
  }

  root.add(muzzle, ejection);
  if (mag) { mag.name = 'magazine'; mag.userData.rest = mag.position.toArray(); }
  if (['ak', 'awp', 'deagle'].includes(id)) {
    // Recessed bore and a thin annular muzzle edge read as an opening.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(id === 'deagle' ? .012 : .009, .0025, 8, 20), GUN_STEEL());
    ring.position.copy(muzzle.position);
    root.add(ring);
    const bore = new THREE.Mesh(new THREE.CircleGeometry(id === 'deagle' ? .010 : .007, 20), mat('#050606', 0, 1));
    bore.rotation.y = Math.PI;
    bore.position.copy(muzzle.position).add(new THREE.Vector3(0, 0, -.0005));
    root.add(bore);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .002, 8), GUN_STEEL());
      pin.rotation.z = Math.PI / 2;
      pin.position.set(s * (id === 'deagle' ? .027 : .032), -.012, -.04 - i * .045);
      root.add(pin);
    }
  }
  root.traverse(o => {
    o.frustumCulled = false;
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  return {root, muzzle, mag, rear, bolt, slide, ejection, sightY, sightZ, reach, shell: ejection.position.clone(), hands: root.children.filter(o => o.name.startsWith('hand-')) as THREE.Group[]};
}

/**
 * 录取通知书：一张 A4 横版卡纸，正面贴 canvas 纹理，双手托在下方两角。
 * 第一人称的展示姿态交给 Equipment 处理（见 equipment.ts 的 presentBranch）。
 */
function buildLetterModel(): WeaponModel {
 const root=new THREE.Group();
 const rear=new THREE.Group();root.add(rear);
 const W=.340,H=.238;
 // 纸板本体：卡纸偏暖白，略带厚度
 const paper=new THREE.Mesh(new THREE.BoxGeometry(W,H,.007),
  new THREE.MeshPhysicalMaterial({color:'#f3f2ec',roughness:.62,metalness:0,clearcoat:.25,clearcoatRoughness:.5}));
 root.add(paper);
 const face=letterTexture();
 // 正面：覆膜印刷 —— 清漆层带高光，太阳一照就有一道反光
 const front=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
  new THREE.MeshPhysicalMaterial({map:face,roughness:.30,metalness:.04,clearcoat:1,clearcoatRoughness:.14,envMap:paperEnvTexture(),envMapIntensity:.9,specularIntensity:1,specularColor:new THREE.Color('#ffffff'),emissive:new THREE.Color('#ffffff'),emissiveMap:face,emissiveIntensity:.10}));
 front.position.z=.0041;
 root.add(front);
 // 覆膜高光：加色叠加的一条柔光带，随拍摄角度固定在纸面上
 const glare=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
  new THREE.MeshBasicMaterial({map:glareTexture(),transparent:true,opacity:.40,blending:THREE.AdditiveBlending,depthWrite:false}));
 glare.position.z=.0052;
 root.add(glare);
 const back=new THREE.Mesh(new THREE.PlaneGeometry(W,H),
  new THREE.MeshStandardMaterial({color:'#eceadf',roughness:.88,metalness:0}));
 back.position.z=-.0041;back.rotation.y=Math.PI;
 root.add(back);
 // 右手单手持纸：拇指压在下缘偏右，四指在后面
 hand(root,1,new THREE.Vector3(.188,-.158,.012),.2,new THREE.Vector3(.03,.02,.17));
 for(const o of root.children)if(o.name.startsWith('hand-')){
  o.rotation.x=-.42;o.rotation.z=-.18;o.scale.setScalar(.78);
 }
 const muzzle=new THREE.Object3D();muzzle.position.set(0,0,-.2);root.add(muzzle);
 return {root,muzzle,mag:null,rear,bolt:null,slide:null,ejection:new THREE.Object3D(),sightY:.05,sightZ:-.2,reach:.34,shell:new THREE.Vector3(),hands:root.children.filter(o=>o.name.startsWith('hand-')) as THREE.Group[]};
}

/** Shared silhouettes and materials in first and third person. */
export function buildActorWeapon(kind: 'rifle' | 'sniper' | 'pistol'): THREE.Group {
  const model = buildWeapon(kind === 'rifle' ? 'ak' : kind === 'sniper' ? 'awp' : 'deagle');
  model.hands.forEach(h => h.removeFromParent());
  model.firstPersonParts?.forEach(h => h.removeFromParent());
  model.root.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
  return model.root;
}
