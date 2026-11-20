import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {surface} from './surface.ts';

/**
 * 第一人称手部。
 *
 * 之前 weapons.ts 里的 hand() 只有一个手掌方块 + 四根方块指头 + 一根手指粗的
 * 拇指，拿刀的时候整只手像是贴了一块肥皂。这里换掉：
 *
 *  - 手掌是有厚度和弧度的板件，加鱼际、小鱼际和四个指节鼓包；
 *  - 每根手指三段指骨，用锥形柱 + 关节球拼，按 curl 参数绕着握把外径弯曲；
 *  - 拇指三节，掌心侧外展，压在握把上；
 *  - 指甲、指节护片、手套缝线、袖口罗纹都有独立几何；
 *  - 全部几何按材质合并成一个 BufferGeometry，一只手只有 3 个 draw call。
 *
 * 手部局部坐标系：+Y = 腕到指尖，+X = 拇指侧（左右手镜像），+Z = 手背法线。
 * 握持的物体轴线沿 X 穿过原点，手指从 +Y 侧绕到 -Z 侧包住它。
 */

export interface HandSpec {
  /** -1 = 右手（挂 hand-right），+1 = 左手（挂 hand-left），与旧接口一致 */
  side: number;
  /** 0 = 摊开，1 = 死死攥住 */
  curl?: number;
  /** 手指张开角度（弧度），默认 0.10 */
  spread?: number;
  /** 裸手（皮肤）而不是战术手套 */
  bare?: boolean;
  /** 握把外径，决定指根起始位置，默认 0.016 */
  gripRadius?: number;
  /**
   * 握把轴向：手模型天然握住一根沿本地 X 的圆柱。
   * yaw 把 X 转到目标的握把轴（枪管方向 -Z、竖直握把 +Y 等），
   * roll 再绕刀身/枪管轴转一下，决定拇指压在什么位置。
   */
  yaw?: number;
  roll?: number;
}

const materialCache = new Map<string, THREE.Material>();

function gloveMaterial() {
  let m = materialCache.get('glove') as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: '#1b2226', roughness: .86, metalness: .03,
      bumpMap: surface('cloth'), bumpScale: .0009,
    });
    materialCache.set('glove', m);
  }
  return m;
}

function skinMaterial() {
  let m = materialCache.get('skin') as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: '#b8836a', roughness: .58, metalness: 0,
      bumpMap: surface('cloth'), bumpScale: .0004,
    });
    materialCache.set('skin', m);
  }
  return m;
}

function sleeveMaterial() {
  let m = materialCache.get('sleeve') as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({color: '#2b3a37', roughness: .95, metalness: .02, bumpMap: surface('cloth'), bumpScale: .0012});
    materialCache.set('sleeve', m);
  }
  return m;
}

function trimMaterial() {
  let m = materialCache.get('trim') as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({color: '#0e1416', roughness: .92, metalness: .02});
    materialCache.set('trim', m);
  }
  return m;
}

function nailMaterial() {
  let m = materialCache.get('nail') as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({color: '#c9b3a0', roughness: .38, metalness: 0});
    materialCache.set('nail', m);
  }
  return m;
}

// ---------------------------------------------------------------- geometry kit

const geoCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) { g = make(); g.userData.shared = true; geoCache.set(key, g); }
  return g;
}

const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();

type Bucket = THREE.BufferGeometry[];

function stamp(bucket: Bucket, geo: THREE.BufferGeometry, matrix: THREE.Matrix4) {
  const copy = geo.clone();
  copy.applyMatrix4(matrix);
  bucket.push(copy);
}

/** 一段锥形骨：两端半径不同，端头各补一个球，接缝看不出来。 */
function bone(bucket: Bucket, a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, caps = true) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 1e-5) return;
  dir.multiplyScalar(1 / len);
  _q.setFromUnitVectors(_up, dir);
  const mid = a.clone().addScaledVector(dir, len / 2);
  const key = `c${r1.toFixed(4)}|${r2.toFixed(4)}|${len.toFixed(4)}`;
  const cyl = cached(key, () => new THREE.CylinderGeometry(r2, r1, len, 9, 1, true));
  stamp(bucket, cyl, _m.compose(mid, _q, new THREE.Vector3(1, 1, 1)));
  if (!caps) return;
  for (const [p, r] of [[a, r1], [b, r2]] as const) {
    const sk = `s${r.toFixed(4)}`;
    const sphere = cached(sk, () => new THREE.SphereGeometry(r, 9, 7));
    stamp(bucket, sphere, _m.compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
  }
}

/** 圆角板：给手掌、护甲片用。做法是把立方体的棱按超椭球压一点，四角不再是尖的。 */
function slab(bucket: Bucket, w: number, h: number, d: number, pos: THREE.Vector3, rot = new THREE.Euler(), r = 0.006) {
  const key = `b${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}|${r.toFixed(4)}`;
  const geo = cached(key, () => {
    const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
    const p = g.attributes.position as THREE.BufferAttribute;
    const half = new THREE.Vector3(w / 2, h / 2, d / 2);
    const k = THREE.MathUtils.clamp(r / Math.min(half.x, half.y, half.z), 0, .9) * 1.8;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const nx = v.x / half.x, ny = v.y / half.y, nz = v.z / half.z;
      v.set(
        nx * half.x * (1 - k * Math.abs(ny) * Math.abs(nz)),
        ny * half.y * (1 - k * Math.abs(nx) * Math.abs(nz)),
        nz * half.z * (1 - k * Math.abs(nx) * Math.abs(ny)),
      );
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
  stamp(bucket, geo, _m.compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1)));
}

// ---------------------------------------------------------------- finger table

interface FingerRow {
  x: number;
  /** 指根起点高度 */
  y: number;
  /** 三段指骨长度 */
  len: [number, number, number];
  /** 四档半径：指根到指尖 */
  r: [number, number, number, number];
}

const FINGERS: FingerRow[] = [
  {x: 0.0300, y: 0.0430, len: [0.0430, 0.0270, 0.0205], r: [0.0104, 0.0096, 0.0084, 0.0069]},
  {x: 0.0102, y: 0.0455, len: [0.0465, 0.0300, 0.0215], r: [0.0108, 0.0100, 0.0088, 0.0071]},
  {x: -0.0098, y: 0.0430, len: [0.0435, 0.0285, 0.0205], r: [0.0101, 0.0093, 0.0082, 0.0067]},
  {x: -0.0288, y: 0.0362, len: [0.0345, 0.0215, 0.0170], r: [0.0090, 0.0082, 0.0071, 0.0059]},
];

/**
 * 按 curl 求出手指各节的折角。0 → 略微自然弯曲，1 → 抓紧握把。
 * 中段折得最狠，指尖再补一刀，这个比例和真人攥拳差不多。
 */
function fingerAngles(curl: number) {
  const c = THREE.MathUtils.clamp(curl, 0, 1);
  return [
    THREE.MathUtils.degToRad(14 + 66 * c),
    THREE.MathUtils.degToRad(12 + 78 * c),
    THREE.MathUtils.degToRad(8 + 52 * c),
  ];
}

/**
 * 做一只手。返回的 group 原点就是握把中心，手指绕 -Z 方向包住它。
 * 内部按材质合并几何，一只手最多 3 个 mesh。
 */
export function buildHand(spec: HandSpec): THREE.Group {
  const side = spec.side;                 // -1 = 右手
  const curl = spec.curl ?? 0.8;
  const spread = spec.spread ?? 0.08;
  const gripR = spec.gripRadius ?? 0.016;
  const skin = spec.bare ? skinMaterial() : gloveMaterial();

  const flesh: Bucket = [];
  const cloth: Bucket = [];
  const trim: Bucket = [];
  const nails: Bucket = [];

  const mirror = (x: number) => side < 0 ? -x : x;

  // ---- 手掌：一块带弧度的板，前缘薄后缘厚
  const palmBack = 0.030;
  slab(flesh, 0.086, 0.092, 0.027, new THREE.Vector3(0, -0.004, palmBack), new THREE.Euler(-0.10, 0, 0), 0.011);
  // 鱼际（拇指根肉垫）
  slab(flesh, 0.030, 0.044, 0.024, new THREE.Vector3(mirror(0.030), 0.010, palmBack + 0.002), new THREE.Euler(-0.16, 0, mirror(0.22)), 0.011);
  // 小鱼际
  slab(flesh, 0.024, 0.040, 0.020, new THREE.Vector3(mirror(-0.031), -0.008, palmBack + 0.001), new THREE.Euler(-0.10, 0, mirror(-0.14)), 0.010);
  // 掌根过渡到腕
  bone(flesh, new THREE.Vector3(0, -0.044, palmBack - 0.001), new THREE.Vector3(0, -0.062, palmBack + 0.006), 0.030, 0.027, false);

  // ---- 四个指节鼓包
  for (const f of FINGERS) {
    const r = f.r[0];
    slab(flesh, r * 2.05, 0.024, 0.019, new THREE.Vector3(mirror(f.x), f.y - 0.006, palmBack - 0.006), new THREE.Euler(-0.34, 0, 0), 0.008);
  }

  // ---- 四根手指
  const angles = fingerAngles(curl);
  FINGERS.forEach((f, i) => {
    const base = new THREE.Vector3(mirror(f.x), f.y, palmBack - 0.010 - gripR * 0.15);
    // 指根张开：中指基本朝正上方，食指和小指往两边撇
    const fan = (i - 1.5) * spread * 0.9;
    const dir = new THREE.Vector3(Math.sin(fan), Math.cos(fan), 0).normalize();
    let p = base.clone();
    let radius = f.r[0];
    for (let s = 0; s < 3; s++) {
      // 绕 X 轴屈指：+Y 朝 -Z 折
      const a = angles[s];
      dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), a).normalize();
      const next = p.clone().addScaledVector(dir, f.len[s]);
      const r2 = f.r[s + 1];
      bone(flesh, p, next, radius, r2);
      // 指节缝
      if (s < 2) {
        const joint = cached(`j${(r2 * 1.06).toFixed(4)}`, () => new THREE.TorusGeometry(r2 * 1.06, r2 * 0.19, 6, 10));
        stamp(trim, joint, _m.compose(next, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir), new THREE.Vector3(1, 1, 1)));
      } else if (spec.bare) {
        // 指甲：贴在末节指骨的背面
        const n = cached('nail', () => new THREE.SphereGeometry(1, 8, 6));
        const nm = new THREE.Matrix4().compose(
          next.clone().addScaledVector(dir, -f.len[2] * 0.45),
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
          new THREE.Vector3(r2 * 0.85, f.len[2] * 0.34, r2 * 0.30),
        );
        stamp(nails, n, nm);
      } else {
        // 手套指背的小护片
        slab(trim, r2 * 1.7, f.len[2] * 0.55, r2 * 0.5, next.clone().addScaledVector(dir, -f.len[2] * 0.42).addScaledVector(new THREE.Vector3(0, 0, -1), -r2 * 0.62), new THREE.Euler(angles[2], 0, 0), 0.004);
      }
      p = next;
      radius = r2;
    }
  });

  // ---- 拇指：掌侧外展，三节压在握把上
  const thumbBase = new THREE.Vector3(mirror(0.038), -0.020, palmBack - 0.004);
  const thumbMeta = thumbBase.clone().add(new THREE.Vector3(mirror(0.012), 0.028, -0.014));
  bone(flesh, thumbBase, thumbMeta, 0.0155, 0.0135);
  const thumbDir = new THREE.Vector3(mirror(0.32), 0.72, -0.62).normalize();
  const thumbDir2 = thumbDir.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), angles[0] * 0.45 + 0.20).normalize();
  const thumbMid = thumbMeta.clone().addScaledVector(thumbDir2, 0.030);
  bone(flesh, thumbMeta, thumbMid, 0.0128, 0.0112);
  const thumbDir3 = thumbDir2.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), angles[1] * 0.55 + 0.12).normalize();
  const thumbTip = thumbMid.clone().addScaledVector(thumbDir3, 0.025);
  bone(flesh, thumbMid, thumbTip, 0.0108, 0.0092);
  if (spec.bare) {
    const n = cached('nail', () => new THREE.SphereGeometry(1, 8, 6));
    stamp(nails, n, new THREE.Matrix4().compose(
      thumbTip.clone().addScaledVector(thumbDir3, -0.010),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), thumbDir3),
      new THREE.Vector3(0.0082, 0.0085, 0.0034),
    ));
  }

  // ---- 腕 + 袖口（枢轴在腕关节，方向随后按 reach 转）
  const forearm = new THREE.Group();
  forearm.name = 'forearm';
  const wristJoint = new THREE.Vector3(0, -0.056, palmBack + 0.004);
  forearm.position.copy(wristJoint);
  const wristA = new THREE.Vector3(0, -0.002, 0);
  const wristB = new THREE.Vector3(0, -0.042, 0.008);
  const forearmFlesh: Bucket = [];
  bone(forearmFlesh, wristA, wristB, 0.028, 0.031);
  // 前臂袖管：实心锥形筒一直伸到画面外，避免出现「悬空的一圈弹簧」
  const cuff: Bucket = [];
  const cuffGeo = cached('cuff', () => new THREE.CylinderGeometry(0.040, 0.055, 0.190, 16, 1, false));
  stamp(cuff, cuffGeo, _m.compose(new THREE.Vector3(0, -0.130, 0.010), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
  // 袖口收边：一圈薄环压住管口，不再做那种看着像弹簧的连续罗纹
  const rim = cached('rim', () => new THREE.TorusGeometry(0.0392, 0.0026, 6, 18));
  stamp(trim, rim, _m.compose(new THREE.Vector3(0, -0.046, 0.010), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
  // 手背护甲片（战术手套）
  if (!spec.bare) {
    slab(trim, 0.066, 0.030, 0.008, new THREE.Vector3(0, -0.020, palmBack + 0.016), new THREE.Euler(-0.08, 0, 0), 0.004);
  }

  const group = new THREE.Group();
  const handPart = assemble(flesh, skin);
  handPart.name = 'hand-flesh';
  group.add(handPart);
  if (nails.length) {
    const nailPart = assemble(nails, nailMaterial());
    nailPart.name = 'hand-nails';
    group.add(nailPart);
  }
  if (trim.length) {
    const trimPart = assemble(trim, trimMaterial());
    trimPart.name = 'hand-trim';
    group.add(trimPart);
  }
  const sleevePart = assemble(cuff, sleeveMaterial());
  sleevePart.name = 'hand-sleeve';
  forearm.add(sleevePart);
  const wristPart = assemble(forearmFlesh, skin);
  wristPart.name = 'hand-wrist';
  forearm.add(wristPart);
  if (cloth.length) {
    const clothPart = assemble(cloth, sleeveMaterial());
    clothPart.name = 'hand-cloth';
    forearm.add(clothPart);
  }
  group.add(forearm);

  for (const mesh of group.children) {
    mesh.traverse(o => {
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = false;
    });
  }
  return group;
}

function assemble(bucket: Bucket, material: THREE.Material): THREE.Mesh {
  const merged = bucket.length > 1 ? mergeGeometries(bucket, false) : bucket[0];
  if (!merged) return new THREE.Mesh(new THREE.BufferGeometry(), material);
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = 'hand-part';
  return mesh;
}

/**
 * 挂到武器上：把整只手摆到 grip 位置，前臂沿 reach 方向伸出去。
 * 返回 assembly，名字沿用 hand-right / hand-left，Equipment 靠名字找手。
 */
export function attachHand(parent: THREE.Object3D, spec: HandSpec, grip: THREE.Vector3, reach: THREE.Vector3): THREE.Group {
  const assembly = new THREE.Group();
  assembly.name = spec.side < 0 ? 'hand-right' : 'hand-left';
  parent.add(assembly);
  const hand = buildHand(spec);
  assembly.add(hand);
  assembly.position.copy(grip);
  // 握把轴向：先把本地 X 转到目标握把轴（yaw，绕 Y），再绕武器前后轴滚一下（roll，绕 Z），
  // 顺序是 qy * qr —— 先在手的本地系里滚，再整体偏航，等价于世界系里的 qr * qy。
  const yaw = spec.yaw ?? 0;
  const roll = spec.roll ?? (spec.side < 0 ? 0.10 : -0.10);
  if (yaw || roll) {
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll);
    hand.quaternion.copy(qy.multiply(qr));
  }
  const forearm = hand.getObjectByName('forearm');
  if (forearm && reach.lengthSq() > 1e-8) {
    // forearm 的原点就在腕关节上，转四元数就是绕腕关节转
    const dir = reach.clone().normalize();
    forearm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  }
  return assembly;
}
