import * as THREE from 'three';
import {GLTFLoader, type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import type {ActorPose, ActorRig, Limb} from './actors';

/**
 * Campus civilians: teachers and students that stand in the campaign.
 *
 * These used to be spawned with `buildActor({ally:true})`, which reuses the
 * licensed soldier mesh — so every teacher in the game was a masked operator
 * holding a pistol. The models below come from a separate civilian pack and
 * only ever carry an idle / walk cycle, never a weapon.
 */

const BASE = `${import.meta.env.BASE_URL}models/campaign/`;

interface CivilianSpec {
  file: string;
  idle: string;
  walk: string;
  height: number;
  /** Y rotation that makes the model face +Z after import. */
  facing: number;
  tint?: string;
  tintStrength?: number;
}

/** One entry per NPC id used by `src/campaign/script.ts`. */
const SPEC: Record<string, CivilianSpec> = {
  teacher: {file: 'c_npc_teacher_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.78, facing: 0},
  coach: {file: 'c_npc_teacher_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.80, facing: 0, tint: '#5f6b4e', tintStrength: .55},
  clerk: {file: 'c_npc_teacher_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.74, facing: 0, tint: '#6b5a48', tintStrength: .45},
  teacher2: {file: 'c_npc_teacher_female.glb', idle: 'Armature|Idle', walk: 'Armature|Running', height: 1.65, facing: 0},
  girl1: {file: 'c_npc_student_female.glb', idle: 'HumanArmature|Female_Idle', walk: 'HumanArmature|Female_Run', height: 1.63, facing: 0},
  girl2: {file: 'c_npc_student_female.glb', idle: 'HumanArmature|Female_Idle', walk: 'HumanArmature|Female_Run', height: 1.61, facing: 0, tint: '#8b6b78', tintStrength: .4},
  wounded: {file: 'c_npc_student_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.72, facing: 0, tint: '#7a6a5c', tintStrength: .35},
  // 三号公寓的宿管大爷：灭火任务的出题人，也是发奖励的人（奖励摆地上，他自己不过来塞）。
  dormkeeper: {file: 'c_npc_teacher_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.68, facing: 0, tint: '#4e5a63', tintStrength: .62},
  // 致真楼 C 座的计算机学长：答题环节的 NPC，之前没有条目，一直被当成老师渲染。
  senior: {file: 'c_npc_student_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.76, facing: 0, tint: '#3f4a6b', tintStrength: .5},
  // 拔河对面拉着绳子的五个学生：可以被枪打死，打死一个绳子就轻一分。
  puller: {file: 'c_npc_student_male.glb', idle: 'HumanArmature|Man_Idle', walk: 'HumanArmature|Man_Run', height: 1.74, facing: 0, tint: '#5a5340', tintStrength: .45},
};

const loader = new GLTFLoader();
const sources = new Map<string, Promise<GLTF | null>>();

function load(file: string) {
  let request = sources.get(file);
  if (!request) {
    request = loader.loadAsync(BASE + file).catch(error => {
      console.warn(`Civilian model ${file} failed to load.`, error);
      return null;
    });
    sources.set(file, request);
  }
  return request;
}

/** Warm the civilian meshes during the loading screen so NPCs pop in instantly. */
export function warmCivilians() {
  return Promise.all([...new Set(Object.values(SPEC).map(spec => spec.file))].map(load));
}

/** Height-normalised wrapper with feet on y = 0 and the origin at the hips centre. */
function dress(model: THREE.Object3D, spec: CivilianSpec) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const wrapper = new THREE.Group();
  wrapper.add(model);
  if (size.y > 1e-4) wrapper.scale.setScalar(spec.height / size.y);
  model.position.x -= (box.min.x + box.max.x) / 2;
  model.position.z -= (box.min.z + box.max.z) / 2;
  model.position.y -= box.min.y;
  model.rotation.y = spec.facing;
  wrapper.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });
  if (spec.tint) {
    wrapper.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const list = (Array.isArray(o.material) ? o.material : [o.material]).map(material => {
        const next = material.clone() as THREE.MeshStandardMaterial;
        next.color?.lerp(new THREE.Color(spec.tint!), spec.tintStrength ?? .4);
        return next;
      });
      o.material = Array.isArray(o.material) ? list : list[0];
    });
  }
  return wrapper;
}

const stubLimb = () => {
  const upper = new THREE.Group(), lower = new THREE.Group(), end = new THREE.Group();
  return {upper, lower, end} as Limb;
};

/**
 * Build a rig-shaped stand-in immediately, then swap in the real skinned mesh
 * when its GLB finishes loading — NPCs never fall back to the soldier model.
 */
export function buildCivilian(id: string): ActorRig {
  const spec = SPEC[id] ?? SPEC.teacher;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const weapon = new THREE.Group();
  root.add(weapon);
  const muzzle = new THREE.Object3D();
  weapon.add(muzzle);
  const rig: ActorRig = {
    root, body, hips: body, chest: body, head: body,
    armL: stubLimb(), armR: stubLimb(), legL: stubLimb(), legR: stubLimb(),
    weapon, muzzle, height: spec.height, kind: 'pistol',
    motion: {phase: 0, crouch: 0, aim: 0, stride: 0},
  };
  void load(spec.file).then(gltf => {
    if (!gltf) return;
    const model = dress(clone(gltf.scene), spec);
    body.add(model);
    const mixer = new THREE.AnimationMixer(model);
    const find = (name: string) => gltf.animations.find(clip => clip.name === name) ?? null;
    const idleClip = find(spec.idle) ?? gltf.animations[0];
    const walkClip = find(spec.walk) ?? find('HumanArmature|Man_Run') ?? idleClip;
    const idle = mixer.clipAction(idleClip);
    const walk = mixer.clipAction(walkClip);
    idle.play();
    walk.play();
    walk.setEffectiveWeight(0);
    let last = -1;
    rig.skinned = {
      update(dt: number, pose: ActorPose) {
        const moving = THREE.MathUtils.clamp((pose.speed - .15) / 1.2, 0, 1);
        // Only touch the mixer weights when the blend actually changes: these are
        // props that stand around all day, not per-frame animated enemies.
        const key = Math.round(moving * 20);
        if (key !== last) {
          last = key;
          idle.setEffectiveWeight(1 - moving);
          walk.setEffectiveWeight(moving);
        }
        walk.timeScale = THREE.MathUtils.clamp(pose.speed / 2.2, .55, 1.9);
        rig.motion.phase += dt * pose.speed;
        mixer.update(dt);
      },
    };
    rigClips.set(rig, {mixer, find, idle, walk});
  });
  return rig;
}

interface RigClips {
  mixer: THREE.AnimationMixer;
  find: (name: string) => THREE.AnimationClip | null;
  idle: THREE.AnimationAction;
  walk: THREE.AnimationAction;
}
const rigClips = new WeakMap<ActorRig, RigClips>();

/**
 * 让平民播一段一次性动作（倒地、昏迷、坐下……）并停在最后一帧。
 * 心肺复苏的伤员就是用模型自带的 `Man_Death` 躺下，比手动转 90° 靠谱得多。
 */
export function playPose(rig: ActorRig, clips: string[]): boolean {
  const info = rigClips.get(rig);
  if (!info) return false;
  const clip = clips.map(name => info.find(name)).find(Boolean);
  if (!clip) return false;
  info.idle.stop();
  info.walk.stop();
  const action = info.mixer.clipAction(clip);
  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.setEffectiveWeight(1);
  action.play();
  posers.set(rig, info.mixer);
  rig.skinned = {update: dt => { info.mixer.update(dt); }};
  return true;
}

const posers = new WeakMap<ActorRig, THREE.AnimationMixer>();

/** 只推进 mixer，不碰 idle/walk 权重——给躺着的伤员用。 */
export function tickPose(rig: ActorRig, dt: number): boolean {
  const mixer = posers.get(rig);
  if (!mixer) return false;
  mixer.update(dt);
  return true;
}

/** True when this id has a dedicated civilian model (all NPC ids do). */
export function isCivilian(id: string) {
  return id in SPEC;
}
