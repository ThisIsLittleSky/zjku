import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildActor, animateActor, type ActorRig } from './actors.ts';
import { buildWeapon } from './weapons.ts';
import {loadGameAssets} from './asset-library';

if(!new URLSearchParams(location.search).has('procedural'))await loadGameAssets();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#141b1e');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, .05, 60);
const target = new THREE.Vector3(0, 1.05, 0);

const hemi = new THREE.HemisphereLight('#cfe0e6', '#2a2f2a', .55);
scene.add(hemi);
const key = new THREE.DirectionalLight('#fff2dd', 2.4);
key.position.set(-3.4, 5.2, 3.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -6;
key.shadow.camera.right = 6;
key.shadow.camera.top = 6;
key.shadow.camera.bottom = -6;
key.shadow.bias = -.0012;
scene.add(key);
const rim = new THREE.DirectionalLight('#8fc4d8', 1.5);
rim.position.set(4.2, 3.1, -4.4);
scene.add(rim);
const fill = new THREE.DirectionalLight('#b9c9c0', .5);
fill.position.set(0, 1.4, 6);
scene.add(fill);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(7.2, 64),
  new THREE.MeshStandardMaterial({ color: '#2b3134', roughness: .92, metalness: .04 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const looks = [
  { ally: false, kind: 'rifle' as const, variant: 3 },
  { ally: true, kind: 'rifle' as const, variant: 1 },
  { ally: false, kind: 'sniper' as const, variant: 5 },
  { ally: false, kind: 'pistol' as const, variant: 7 }
];
const rigs: ActorRig[] = [];
if(import.meta.env.DEV)Object.assign(window,{__models:{rigs,scene,camera}});
looks.forEach((look, i) => {
  const rig = buildActor(look);
  rig.root.position.set(-2.05 + i * 1.37, 0, 0);
  rig.root.rotation.y = Math.PI + (i % 2 ? .30 : -.30);
  scene.add(rig.root);
  rigs.push(rig);
});

// weapon showcase on plinths in front
const plinth = new THREE.MeshStandardMaterial({ color: '#1d2326', roughness: .7, metalness: .25 });
['ak', 'awp', 'deagle'].forEach((id, i) => {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.24, .26, .12, 28), plinth);
  base.position.set(1.5 + i * 0, .06, 1.35 - i * .95);
  base.castShadow = true;
  base.receiveShadow = true;
  scene.add(base);
  const w = buildWeapon(id as 'ak');
  w.hands.forEach(h => h.removeFromParent());
  w.firstPersonParts?.forEach(h => h.removeFromParent());
  w.root.scale.setScalar(1.35);
  w.root.position.set(base.position.x, .30, base.position.z);
  w.root.rotation.set(0, -.62, 0);
  w.root.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
  scene.add(w.root);
});

let mode = 0,modeTime=0;
const labels = ['待机 IDLE', '行走 WALK', '瞄准射击 AIM / FIRE', '换弹 RELOAD', '阵亡 DOWN','静步 QUIET','奔跑 SPRINT','跳跃 JUMP','蹲行 CROUCH'];
addEventListener('keydown', e => {
  const n = Number(e.key);
  if (n >= 1 && n <= 9){mode = n - 1;modeTime=0;}
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let orbit = .3, dragging = false, lastX = 0;
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', e => {
  if (!dragging) return;
  orbit -= (e.clientX - lastX) * .006;
  lastX = e.clientX;
});

const clock = new THREE.Clock();
let elapsed = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), .05);
  elapsed += dt;
  modeTime+=dt;
  rigs.forEach((rig, i) => {
    const walking = mode === 1||mode===5||mode===6||mode===8;
    const aiming = mode === 2;
    const dead = mode === 4;
    const jumpT=modeTime%1.7,airborne=mode===7&&jumpT<.7;
    rig.root.position.y=airborne?Math.max(0,7*jumpT-10*jumpT*jumpT):0;
    animateActor(rig, dt, {
      t: elapsed + i * .7,
      speed: walking ? mode===5?1.2:mode===6?7:mode===8?1.5:2.4 : 0,
      aim: aiming,
      crouch: mode===8,
      quiet:mode===5,airborne,verticalSpeed:7-jumpT*20,
      firing: aiming && (elapsed * 6) % 1 < .12 ? 1 : 0,
      hit: 0,
      dead: dead ? Math.min(1, modeTime * .8) : 0,
      reload: mode === 3 ? (modeTime % 3) / 3 : 0
    });
  });
  const r = 11.4;
  camera.position.set(Math.sin(orbit) * r * .55, 1.55, Math.cos(orbit) * r * .55 + .2);
  camera.lookAt(target);
  (document.getElementById('stat') as HTMLElement).textContent =
    `${labels[mode]} · 4 单位 · 3 武器`;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
