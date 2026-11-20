import * as THREE from 'three';
import {buildWeapon} from './weapons.ts';
import {captureRest, poseMelee} from './melee-swing.ts';
import type {WeaponId} from './state.ts';

/**
 * 手部 / 近战武器试验台。
 *
 * 只搭一个灰盒子 + 三点光，把 buildWeapon(id) 的结果按第一人称的相机空间摆好，
 * 方便逐帧确认手指有没有真的捏住握把、刀尖朝向对不对、挥砍曲线好不好看。
 * 地址参数：?w=knife&phase=0.3&yaw=0&pitch=0&dist=0.55&view=side
 */

const params = new URLSearchParams(location.search);
const weaponId = (params.get('w') ?? 'knife') as WeaponId;
const dist = Number(params.get('dist') ?? 0.42);
const yaw = Number(params.get('yaw') ?? 0);
const pitch = Number(params.get('pitch') ?? 0);
const yawOffset = Number(params.get('yaw2') ?? 0);
const view = params.get('view') ?? 'fp';
const phase = Number(params.get('phase') ?? 0);

const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#20262b');

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .01, 40);
camera.rotation.order = 'YXZ';

// 三点光 + 一块接收阴影的灰板，构图和游戏里第一人称接近
const key = new THREE.DirectionalLight('#fff3e0', 2.6);
key.position.set(1.2, 1.8, 1.4);
scene.add(key);
const fill = new THREE.DirectionalLight('#9fc4e0', .8);
fill.position.set(-1.6, .6, -.9);
scene.add(fill);
scene.add(new THREE.HemisphereLight('#dfe9f2', '#2a2f33', .55));

const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({color: '#3a444b', roughness: .95}));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.6;
scene.add(floor);

const grid = new THREE.GridHelper(4, 40, '#4a555d', '#333b41');
grid.position.y = -1.59;
scene.add(grid);

// 相机空间的锚点：枪根在右手下方，前臂指向画面外侧下方
const anchor = new THREE.Group();
anchor.position.set(.17, -.16, -.46);
scene.add(anchor);
const model = buildWeapon(weaponId);
model.root.scale.setScalar(.86);
anchor.add(model.root);
// ?nohand=1：把手拿掉，单看武器本体的朝向和比例
if (params.get('nohand')) for (const h of [...model.hands]) h.removeFromParent();

// 近战：把挥砍相位喂给模型里的 melee-swing 组，和 equipment 里跑的是同一条曲线
const swingGroup = model.root.getObjectByName('melee-swing');
const swingRest = swingGroup ? captureRest(swingGroup) : null;
if (phase > 0 && swingGroup && swingRest) poseMelee(swingGroup, swingRest, phase);

const axes = new THREE.AxesHelper(.16);
axes.position.copy(anchor.position);
scene.add(axes);

if (view === 'fp') {
  camera.position.set(0, 0, 0);
  camera.rotation.set(pitch, yaw, 0);
} else if (view === 'side') {
  camera.position.set(anchor.position.x + .55, anchor.position.y + .08, anchor.position.z - .02);
  camera.lookAt(anchor.position);
  camera.rotation.z = .0;
} else {
  camera.position.set(anchor.position.x, anchor.position.y + dist * .55, anchor.position.z + dist);
  camera.lookAt(anchor.position);
}

void yawOffset;

// 调试入口：脚本可以直接读模型包围盒，确认刀朝向与手的位置
(window as unknown as {__lab: unknown}).__lab = {model, anchor, scene, camera, THREE};

const label = document.getElementById('hint')!;
label.textContent = `${weaponId}  phase=${phase}  view=${view}\n手: ${model.hands.map(h => h.name).join(', ') || '（无）'}`;

let frames = 0;
renderer.setAnimationLoop(() => {
  model.tick?.(1 / 60);
  renderer.render(scene, camera);
  if (++frames === 6) (window as unknown as {__ready: boolean}).__ready = true;
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
