import * as THREE from 'three';
import {Campus} from './world.ts';

/** Fine turf texture: thousands of short strokes, so a lawn reads as grass even far away. */
export function lawnTexture(size = 512): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#66803f';
  ctx.fillRect(0, 0, size, size);
  const palette = ['#5c7838', '#73914a', '#80a052', '#4f6a30', '#8fae5c', '#6b8a44'];
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const len = 2 + Math.random() * 5;
    ctx.strokeStyle = palette[(Math.random() * palette.length) | 0];
    ctx.globalAlpha = .35 + Math.random() * .45;
    ctx.lineWidth = .8 + Math.random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - .5) * 2.2, y - len);
    ctx.stroke();
  }
  // Broad mottling so the tiling does not read as a repeating pattern.
  for (let i = 0; i < 26; i++) {
    const r = 18 + Math.random() * 44;
    const g = ctx.createRadialGradient(Math.random() * size, Math.random() * size, 1, Math.random() * size, Math.random() * size, r);
    g.addColorStop(0, `rgba(${90 + Math.random() * 40 | 0},${120 + Math.random() * 30 | 0},60,.16)`);
    g.addColorStop(1, 'rgba(90,120,60,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export interface Lawn {
  x: number;
  z: number;
  w: number;
  d: number;
  top: number;
}

/** A single tapered blade: one triangle, so a three-blade tuft costs three triangles. */
function bladeGeometry(): THREE.BufferGeometry {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, 0, 1, 0], 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2));
  blade.computeVertexNormals();
  return blade;
}

function lawnHas(l: Lawn, x: number, z: number): boolean {
  return x >= l.x - l.w / 2 && x <= l.x + l.w / 2 && z >= l.z - l.d / 2 && z <= l.z + l.d / 2;
}

/**
 * Static grass along the edges of every lawn: the silhouette that makes a lawn read as
 * turf rather than a green plate, at almost zero cost (one draw call for the whole campus).
 */
export function buildGrassTufts(c: Campus, lawns: readonly Lawn[], step = .5, bladeHeight = .17) {
  if (!lawns.length) return 0;
  const positions: { x: number; y: number; z: number; s: number; a: number; tint: number; lean: number }[] = [];
  const rand = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
  lawns.forEach((l, li) => {
    const rnd = rand(7919 + li * 104729);
    const x0 = l.x - l.w / 2, z0 = l.z - l.d / 2, x1 = l.x + l.w / 2, z1 = l.z + l.d / 2;
    const band = Math.min(2.6, Math.min(l.w, l.d) / 3);
    for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) {
      const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
      if (edge > band) continue;
      if (rnd() > .82) continue;
      positions.push({ x: x + (rnd() - .5) * .4, y: l.top + .002, z: z + (rnd() - .5) * .4, s: .7 + rnd() * .5, a: rnd() * Math.PI * 2, tint: rnd(), lean: (rnd() - .5) * .5 });
    }
  });
  const count = positions.length;
  const material = new THREE.MeshStandardMaterial({ color: '#8fae5c', roughness: .95, metalness: 0, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(bladeGeometry(), material, count * 3);
  mesh.name = 'lawn-grass-edge'; mesh.castShadow = false; mesh.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const color = new THREE.Color();
  let i = 0;
  for (const p of positions) for (let k = 0; k < 3; k++) {
    e.set(p.lean * .6, (p.a + k * 2.09) % (Math.PI * 2), p.lean * (k - .5));
    q.setFromEuler(e);
    v.set(p.x, p.y, p.z);
    const sc = (.028 + p.s * .014);
    s.set(sc, bladeHeight * p.s, sc);
    m.compose(v, q, s);
    mesh.setMatrixAt(i, m);
    color.setHSL(.22 + p.tint * .035, .33 + p.tint * .15, .32 + p.tint * .1);
    mesh.setColorAt(i, color);
    i++;
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  c.scene.add(mesh);
  return count;
}

const hash = (n: number) => {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  x -= Math.floor(x);
  return x;
};

/**
 * A dense, short carpet of grass that follows the camera. The blades live on a world-aligned
 * grid inside a disc around the player, are only placed where a lawn actually is, and are
 * refreshed once the player has walked a metre — so it stays one draw call at a fixed cost.
 */
export class GrassField {
  mesh: THREE.InstancedMesh;
  private lawnList: readonly Lawn[];
  private spacing: number;
  private radius: number;
  private maxTufts: number;
  private anchorX = 1e9;
  private anchorZ = 1e9;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private color = new THREE.Color();
  private tuftCount = 0;
  height: number;

  constructor(c: Campus, lawns: readonly Lawn[], spacing = .17, radius = 7.5, height = .13) {
    this.lawnList = lawns;
    this.spacing = spacing;
    this.radius = radius;
    this.height = height;
    this.maxTufts = Math.ceil(Math.PI * radius * radius / (spacing * spacing)) + 64;
    const material = new THREE.MeshStandardMaterial({ color: '#93b062', roughness: .92, metalness: 0, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(bladeGeometry(), material, this.maxTufts * 3);
    this.mesh.name = 'lawn-grass-near';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxTufts * 3; i++) this.mesh.setMatrixAt(i, zero);
    const tint = new THREE.Color();
    for (let i = 0; i < this.maxTufts; i++) {
      const t = hash(i * 7.13);
      tint.setHSL(.22 + t * .04, .34 + t * .15, .31 + t * .12);
      for (let k = 0; k < 3; k++) this.mesh.setColorAt(i * 3 + k, tint);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    c.scene.add(this.mesh);
  }

  /** Refresh the carpet when the player has moved far enough for the ring to slide. */
  update(x: number, z: number, force = false) {
    const dx = x - this.anchorX, dz = z - this.anchorZ;
    if (!force && dx * dx + dz * dz < 1) return false;
    this.anchorX = x;
    this.anchorZ = z;
    let i = 0;
    const r = this.radius;
    const sp = this.spacing;
    const fade = .9;
    for (const l of this.lawnList) {
      const x0 = Math.max(l.x - l.w / 2, x - r), x1 = Math.min(l.x + l.w / 2, x + r);
      const z0 = Math.max(l.z - l.d / 2, z - r), z1 = Math.min(l.z + l.d / 2, z + r);
      if (x1 <= x0 || z1 <= z0) continue;
      const gi0 = Math.ceil((x0 - x) / sp), gi1 = Math.floor((x1 - x) / sp);
      const gj0 = Math.ceil((z0 - z) / sp), gj1 = Math.floor((z1 - z) / sp);
      for (let gi = gi0; gi <= gi1 && i < this.maxTufts; gi++) {
        for (let gj = gj0; gj <= gj1 && i < this.maxTufts; gj++) {
          const bx = x + gi * sp, bz = z + gj * sp;
          const dist = Math.hypot(bx - x, bz - z);
          if (dist > r) continue;
          if (!lawnHas(l, bx, bz)) continue;
          const h1 = hash(bx * 13.7 + bz * 71.3), h2 = hash(bz * 19.1 + bx * 3.7), h3 = hash(bx * 5.3 - bz * 11.9);
          const fadeScale = dist > r * fade ? (r - dist) / (r * (1 - fade)) : 1;
          const px = bx + (h1 - .5) * sp * .9, pz = bz + (h2 - .5) * sp * .9;
          const tall = this.height * (.55 + h3 * .55);
          for (let k = 0; k < 3; k++) {
            const seed = h1 + k * .37;
            this.e.set((h3 - .5) * .5, seed * Math.PI * 2, (h2 - .5) * .4);
            this.q.setFromEuler(this.e);
            this.v.set(px, l.top + .002, pz);
            const wide = (.018 + hash(seed * 91.7) * .014) * fadeScale;
            this.s.set(wide, tall * (.7 + hash(seed * 41.3) * .5) * fadeScale, wide);
            this.m.compose(this.v, this.q, this.s);
            this.mesh.setMatrixAt(i * 3 + k, this.m);
          }
          i++;
        }
      }
    }
    // Park the unused tail of the buffer out of sight.
    if (i < this.tuftCount) {
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let j = i * 3; j < this.tuftCount * 3; j++) this.mesh.setMatrixAt(j, zero);
    }
    this.tuftCount = i;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = i > 0;
    return true;
  }
}
