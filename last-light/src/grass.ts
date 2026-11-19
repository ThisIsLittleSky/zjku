import * as THREE from 'three';
import type {Campus} from './world.ts';

/** Deterministic random, so repeated loads and QA screenshots line up exactly. */
export function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/** One clock drives every wind-animated surface, so grass and foliage breathe together. */
export function windClock(c: Campus): {value: number} {
  const holder = c.scene.userData as {leafWind?: {value: number}};
  if (!holder.leafWind) holder.leafWind = {value: 0};
  return holder.leafWind;
}

/**
 * Bends instanced blades in the vertex shader. On the CPU this is free: the matrices
 * are authored once, and the gust is a function of the instance's world position.
 */
export function windSway<T extends THREE.Material>(material: T, wind: {value: number}, amplitude: number, rate = 1.3, anchor: 'base' | 'centre' = 'base') {
  // Blades pivot at the ground, leaf cards flutter around their mid-rib; different weights.
  const weight = anchor === 'base' ? 'position.y * position.y' : '(position.y + .5)';
  material.onBeforeCompile = shader => {
    shader.uniforms.leafTime = wind;
    shader.vertexShader = 'uniform float leafTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float windPhase = instanceMatrix[3].x * .41 + instanceMatrix[3].z * .27;
      #else
        float windPhase = 0.0;
      #endif
      float windGust = sin(leafTime * .63 + windPhase * .17) * .5 + .5;
      float windWeight = ${weight};
      transformed.x += sin(leafTime * ${rate.toFixed(2)} + windPhase) * ${amplitude.toFixed(4)} * windWeight * (.4 + windGust);
      transformed.z += cos(leafTime * ${(rate * .77).toFixed(2)} + windPhase * 1.41) * ${(amplitude * .7).toFixed(4)} * windWeight * (.4 + windGust);`,
    );
  };
  // Distinct amplitude/rate pairs need distinct programs; identical ones share a cache entry.
  material.customProgramCacheKey = () => `wind-${amplitude}-${rate}-${anchor}`;
  return material;
}

/**
 * Fine turf: clustered three-blade strokes over broad mottling, so a lawn reads as turf
 * at any distance instead of as a green plate. Drawn on a canvas for one cheap upload.
 */
export function lawnTexture(size = 512): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rnd = seededRandom(9137 + size);
  const S = size / 512;
  ctx.fillStyle = '#455c2b';
  ctx.fillRect(0, 0, size, size);

  // Broad, uneven colour patches first: lawns in the reference are never one flat green.
  const patches = ['#3d5426', '#4d6936', '#57743b', '#374c22', '#618044', '#33451f', '#4a6431'];
  for (let i = 0; i < 38; i++) {
    const x = rnd() * size, y = rnd() * size, r = (24 + rnd() * 88) * S;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, patches[(rnd() * patches.length) | 0]);
    g.addColorStop(1, 'rgba(69,92,43,0)');
    ctx.globalAlpha = .10 + rnd() * .22;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Sun-bleached and shadowed drifts, small enough to survive the 3.6 m tiling.
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size, y = rnd() * size, r = (4 + rnd() * 15) * S;
    const warm = rnd() > .55;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, warm ? 'rgba(158,168,86,.16)' : 'rgba(38,58,30,.20)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Tufts of two or three curved blades: the eye resolves these as grass, not noise.
  const palette = ['#556d33', '#6a8642', '#79964b', '#4a612c', '#88a457', '#5e7a38', '#93ad63'];
  const tufts = Math.round(2900 * S * S);
  ctx.lineCap = 'round';
  for (let i = 0; i < tufts; i++) {
    const x = rnd() * size, y = rnd() * size;
    const blades = 2 + ((rnd() * 2) | 0);
    const len = (3 + rnd() * 8) * S;
    const spread = .16 + rnd() * .3;
    ctx.strokeStyle = palette[(rnd() * palette.length) | 0];
    ctx.globalAlpha = .28 + rnd() * .46;
    ctx.lineWidth = (.6 + rnd() * .9) * S;
    for (let k = 0; k < blades; k++) {
      const a = -Math.PI / 2 + (k - (blades - 1) / 2) * spread + (rnd() - .5) * .2;
      const tipX = x + Math.cos(a) * len, tipY = y + Math.sin(a) * len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * len * .5 + (rnd() - .5) * 2, y + Math.sin(a) * len * .6, tipX, tipY);
      ctx.stroke();
    }
  }
  // Individual short strokes fill the gaps between tufts.
  ctx.globalAlpha = 1;
  for (let i = 0; i < Math.round(21000 * S * S); i++) {
    const x = rnd() * size, y = rnd() * size;
    const len = (1.4 + rnd() * 3.4) * S;
    ctx.strokeStyle = palette[(rnd() * palette.length) | 0];
    ctx.globalAlpha = .18 + rnd() * .4;
    ctx.lineWidth = (.5 + rnd() * .7) * S;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - .5) * 1.8 * S, y - len);
    ctx.stroke();
  }
  // Worn earth and dry stems speckle the turf, breaking up the tiling further.
  ctx.globalAlpha = 1;
  for (let i = 0; i < Math.round(340 * S * S); i++) {
    const x = rnd() * size, y = rnd() * size, r = (.7 + rnd() * 2.4) * S;
    ctx.fillStyle = rnd() > .5 ? 'rgba(126,118,74,.35)' : 'rgba(70,84,44,.34)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (.5 + rnd()), rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // Highlighted tips catch the light in the distance.
  for (let i = 0; i < Math.round(1600 * S * S); i++) {
    const x = rnd() * size, y = rnd() * size;
    ctx.fillStyle = rnd() > .4 ? 'rgba(160,182,104,.22)' : 'rgba(126,152,80,.20)';
    ctx.fillRect(x, y, (1 + rnd()) * S, (1 + rnd()) * S);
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
  /** Paved walks or a plaza cut out of the turf; grass must not sprout through them. */
  holes?: readonly (readonly [number, number, number, number])[];
}

/** Blades are shaded like the ground they grow from: an upward normal reads better than a fin. */
function upNormals(geometry: THREE.BufferGeometry, y = .86) {
  const n = geometry.attributes.position.count;
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) normals[i * 3 + 1] = y;
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}

/** Dark at the root, sunlit at the tip — the single cheapest trick for readable blades. */
function gradient(geometry: THREE.BufferGeometry, stops: readonly number[]) {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, position.getY(i));
    const value = stops.length === 1 ? stops[0] : stops[0] + (stops[1] - stops[0]) * t;
    colors[i * 3] = value * .995;
    colors[i * 3 + 1] = value;
    colors[i * 3 + 2] = value * .94;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** One tapered blade, bent forward in two segments: three triangles, reads as a blade. */
function bladeGeometry(): THREE.BufferGeometry {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5, 0, 0,
    .5, 0, 0,
    .40, .55, .07,
    -.43, .57, .06,
    0, 1, .18,
  ], 3));
  blade.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
  upNormals(blade);
  return gradient(blade, [.62, 1.06]);
}

/** The cheapest possible blade — one triangle — for the thousands of distant tufts. */
function bladeTriangle(): THREE.BufferGeometry {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, 0, 1, 0], 3));
  upNormals(blade);
  return gradient(blade, [.66, 1.05]);
}

/**
 * A whole clump in one card: two dozen blades of different height and lean, alpha-cut.
 * Crossed pairs of these cover a lawn far more convincingly than loose triangles, and a
 * tuft still costs only four triangles.
 */
function tuftTexture(): THREE.Texture {
  const W = 512, H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rnd = seededRandom(2027);
  ctx.clearRect(0, 0, W, H);
  const blades = 46;
  for (let i = 0; i < blades; i++) {
    const rootX = W * (.5 + (rnd() - .5) * .74);
    const rootY = H * (.9 + rnd() * .12);
    const height = H * (.26 + rnd() * .7);
    const lean = ((rootX - W * .5) / W) * 3.2 + (rnd() - .5) * 1.7;
    const tipX = rootX + lean * height * .7;
    const tipY = rootY - height;
    const midX = rootX + lean * height * .22;
    const midY = rootY - height * .62;
    const thickness = 2.1 + rnd() * 3.6;
    const dry = rnd() < .08;
    const dim = .72 + rnd() * .3;
    const grad = ctx.createLinearGradient(rootX, rootY, tipX, tipY);
    // Root in shadow, tip catching the light: a green blade, not a white needle.
    const dark = dry ? 118 : 96, light = dry ? 226 : 208;
    grad.addColorStop(0, `rgba(${Math.round(dark * dim * .92)},${Math.round((dry ? dark + 4 : dark + 14) * dim)},${Math.round(dark * dim * .62)},.97)`);
    grad.addColorStop(.55, `rgba(${Math.round(light * dim * .78)},${Math.round(light * dim * .96)},${Math.round(light * dim * .55)},.98)`);
    grad.addColorStop(1, `rgba(${Math.round(light * dim * (dry ? 1.02 : .96))},${Math.round(light * dim * (dry ? .94 : 1.02))},${Math.round(light * dim * .62)},1)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(rootX - thickness * .5, rootY);
    ctx.quadraticCurveTo(midX - thickness * .34, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX + thickness * .34, midY, rootX + thickness * .5, rootY);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Two crossed cards, base on the ground, sized so the blade texture keeps its aspect. */
function tuftCards(): THREE.BufferGeometry {
  const height = .375;
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (const rot of [0, Math.PI / 2]) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const base = position.length / 3;
    for (const [x, y] of [[-.5, 0], [.5, 0], [-.5, height], [.5, height]]) {
      position.push(x * c, y, x * s);
    }
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return upNormals(geometry, .92);
}

function lawnHas(l: Lawn, x: number, z: number): boolean {
  if (x < l.x - l.w / 2 || x > l.x + l.w / 2 || z < l.z - l.d / 2 || z > l.z + l.d / 2) return false;
  const holes = l.holes;
  if (holes) for (const [hx, hz, hw, hd] of holes) if (Math.abs(x - hx) <= hw / 2 && Math.abs(z - hz) <= hd / 2) return false;
  return true;
}

interface StaticTuft { x: number; z: number; y: number; h: number; w: number; a: number; tint: number; dry: number; }

/**
 * Static turf over the whole of every lawn. Crossed alpha cards carry a full clump each, so
 * one pass at ~50 cm already reads as turf, a second denser pass thickens the kerb line, and
 * scattered tall clumps keep the surface from looking combed. Bucketed into 32 m chunks so
 * the camera can cull the lawns behind it.
 *
 * This is what makes a lawn look like grass beyond arm's reach: the follow-camera carpet in
 * {@link GrassField} only owns the first dozen metres.
 */
export function buildGrassTufts(c: Campus, lawns: readonly Lawn[], step = .5, bladeHeight = .2): number {
  if (!lawns.length) return 0;
  const CHUNK = 32;
  const buckets = new Map<string, StaticTuft[]>();
  const push = (t: StaticTuft) => {
    const key = `${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`;
    let list = buckets.get(key);
    if (!list) buckets.set(key, (list = []));
    list.push(t);
  };
  let total = 0;

  lawns.forEach((l, li) => {
    const rnd = seededRandom(7919 + li * 104729);
    const x0 = l.x - l.w / 2, x1 = l.x + l.w / 2;
    const z0 = l.z - l.d / 2, z1 = l.z + l.d / 2;
    const small = Math.min(l.w, l.d);
    const edgeBand = Math.min(1.6, small * .22);

    const pass = (spacing: number, outer: number, skip: number, widthBias: number, heightBias: number) => {
      const jitter = spacing * .8;
      for (let gx = x0 + spacing * .5; gx <= x1; gx += spacing) {
        for (let gz = z0 + spacing * .5; gz <= z1; gz += spacing) {
          const x = gx + (rnd() - .5) * jitter, z = gz + (rnd() - .5) * jitter;
          if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
          if (!lawnHas(l, x, z)) continue;
          const d = Math.min(x - x0, x1 - x, z - z0, z1 - z);
          if (d > outer) continue;
          // Two-scale clumping: thinner patches keep the carpet from reading as a mesh.
          const clump = Math.sin(x * .37 + z * .21) * .5 + Math.sin(x * .11 - z * .53) * .5;
          if (clump < -.5 && rnd() < .5) continue;
          if (rnd() < skip) continue;
          const trampled = d < .55 ? .78 : 1;
          // Half of the tufts are pushed a few centimetres apart, so no card sits alone.
          const patch = clump > .35 ? 1.14 : 1;
          push({
            x, z, y: l.top + .002,
            h: bladeHeight * (.68 + rnd() * .6) * trampled * heightBias * patch,
            w: (.44 + rnd() * .26) * widthBias * patch * (trampled < 1 ? 1.06 : 1),
            a: rnd() * Math.PI * 2,
            tint: rnd(),
            dry: Math.max(0, Math.min(1, (clump + .55) * .9 + rnd() * .18 - .28)),
          });
          total++;
        }
      }
    };

    // Open lawn: one pass is enough for alpha cards, and it covers every square metre.
    pass(step * 1.15, Infinity, .07, 1, 1);
    // A denser band along the kerb: the silhouette that says "turf", not "green plate".
    pass(step * .78, edgeBand, .03, 1.05, 1.08);
    // Loose tall clumps, like the unmown edges of a real lawn.
    pass(step * 2.4, Infinity, .55, 1.3, 1.42);
  });

  const geometry = tuftCards();
  const material = windSway(new THREE.MeshStandardMaterial({
    map: tuftTexture(),
    alphaTest: .42,
    color: '#ffffff',
    roughness: .95,
    metalness: 0,
    side: THREE.DoubleSide,
  }), windClock(c), .022, 1.05);
  c.snowMaterials.push(material);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const v = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  for (const [key, list] of buckets) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    mesh.name = 'lawn-grass-' + key;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    let i = 0;
    for (const t of list) {
      e.set(0, t.a, 0);
      q.setFromEuler(e);
      v.set(t.x, t.y, t.z);
      s.set(t.w, t.h / .375, t.w);
      m.compose(v, q, s);
      mesh.setMatrixAt(i, m);
      // sRGB hue range: fresh spring green drifting into sun-bleached yellow where it is dry.
      const hue = .278 - t.dry * .05 - t.tint * .014;
      const sat = .30 + t.dry * .06 + t.tint * .12;
      const light = .43 + t.tint * .1 + t.dry * .05;
      color.setHSL(hue, sat, light, THREE.SRGBColorSpace);
      mesh.setColorAt(i, color);
      i++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += .3;
    c.scene.add(mesh);
    // Beyond this range the turf texture supplies the lawn's colour and grain.
    c.registerDetail(mesh, 48);
  }
  return total;
}

interface RingState {
  spacing: number;
  minRadius: number;
  radius: number;
  blades: number;
  height: number;
  width: number;
  mesh: THREE.InstancedMesh;
  max: number;
  templates: Float32Array;
}

const hash = (n: number) => {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  x -= Math.floor(x);
  return x;
};

const VARIATIONS = 256;
// Each template describes one tuft around its origin. The lattice picks templates
// by world cell, so neighbouring camera anchors never rotate blades between frames.
function tuftTemplates(blades: number, width: number, height: number, spacing: number) {
  const matrices = new Float32Array(VARIATIONS * blades * 16);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const offset = new THREE.Vector3(), scale = new THREE.Vector3();
  for (let i = 0; i < VARIATIONS; i++) {
    const h1 = hash(i * 13.7), h2 = hash(i * 19.1), h3 = hash(i * 5.3);
    offset.set((h1 - .5) * spacing * .8, 0, (h2 - .5) * spacing * .8);
    const wide = width * (.017 + hash(h1 * 91.7) * .013);
    for (let k = 0; k < blades; k++) {
      const seed = h1 + k * .37;
      e.set((h3 - .5) * .55, seed * Math.PI * 2, (h2 - .5) * .45);
      scale.set(wide, height * (.55 + h3 * .6) * (.72 + hash(seed * 41.3) * .55), wide);
      m.compose(offset, q.setFromEuler(e), scale);
      m.toArray(matrices, (i * blades + k) * 16);
    }
  }
  return matrices;
}

/**
 * The near carpet: a dense ring of real blades that follows the player, split into a fine
 * inner disc and a coarser outer ring so a dozen metres of ground stay covered for roughly
 * the instance budget the old 7 m disc used.
 */
export class GrassField {
  mesh: THREE.InstancedMesh;
  private lawns: readonly Lawn[];
  private rings: RingState[];
  private anchorX = 1e9;
  private anchorZ = 1e9;
  height: number;

  constructor(c: Campus, lawns: readonly Lawn[], spacing = .12, radius = 12.5, height = .115) {
    this.lawns = lawns;
    this.height = height;
    const innerRadius = Math.min(radius * .42, 5.2);
    const ringSpecs = [
      {spacing, minRadius: 0, radius: innerRadius, blades: 3, height: height, width: 1},
      {spacing: spacing * 2.4, minRadius: innerRadius, radius, blades: 2, height: height * 1.35, width: 1.55},
    ];
    const geometry = bladeGeometry();
    const material = windSway(new THREE.MeshStandardMaterial({
      color: '#ffffff', roughness: .92, metalness: 0, side: THREE.DoubleSide, vertexColors: true,
    }), windClock(c), .022, 1.45);
    c.snowMaterials.push(material);
    this.rings = ringSpecs.map(spec => {
      const max = Math.ceil(Math.PI * (spec.radius * spec.radius - spec.minRadius * spec.minRadius) / (spec.spacing * spec.spacing)) + 96;
      const mesh = new THREE.InstancedMesh(geometry, material, max * spec.blades);
      mesh.name = `lawn-grass-near-${spec.radius.toFixed(1)}`;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const tint = new THREE.Color();
      for (let i = 0; i < max; i++) {
        const t = hash(i * 7.13);
        tint.setHSL(.272 - t * .03, .30 + t * .14, .42 + t * .12, THREE.SRGBColorSpace);
        for (let k = 0; k < spec.blades; k++) mesh.setColorAt(i * spec.blades + k, tint);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = 0;
      c.scene.add(mesh);
      return {...spec, mesh, max, templates: tuftTemplates(spec.blades, spec.width, spec.height, spec.spacing)};
    });
    this.mesh = this.rings[0].mesh;
  }

  /** Refresh the carpet once the player has moved far enough for the rings to slide. */
  update(x: number, z: number, force = false) {
    const dx = x - this.anchorX, dz = z - this.anchorZ;
    if (!force && dx * dx + dz * dz < 1.4) return false;
    this.anchorX = x;
    this.anchorZ = z;
    for (const ring of this.rings) this.fill(ring, x, z);
    return true;
  }

  private fill(ring: RingState, cx: number, cz: number) {
    const sp = ring.spacing, r = ring.radius, r0 = ring.minRadius;
    // Snap the lattice to the world grid: blades stay put as the player walks, instead of
    // sliding along with the anchor and shimmering.
    const gridX = Math.round(cx / sp), gridZ = Math.round(cz / sp);
    const ax = gridX * sp, az = gridZ * sp;
    const output = ring.mesh.instanceMatrix.array;
    let i = 0;
    const fadeStart = r * .84;
    const entry = Math.min(1.1, sp * 2.2);
    outer: for (const l of this.lawns) {
      const x0 = Math.max(l.x - l.w / 2, ax - r), x1 = Math.min(l.x + l.w / 2, ax + r);
      const z0 = Math.max(l.z - l.d / 2, az - r), z1 = Math.min(l.z + l.d / 2, az + r);
      if (x1 <= x0 || z1 <= z0) continue;
      const gi0 = Math.ceil((x0 - ax) / sp), gi1 = Math.floor((x1 - ax) / sp);
      const gj0 = Math.ceil((z0 - az) / sp), gj1 = Math.floor((z1 - az) / sp);
      for (let gi = gi0; gi <= gi1; gi++) {
        for (let gj = gj0; gj <= gj1; gj++) {
          if (i >= ring.max) break outer;
          const bx = ax + gi * sp, bz = az + gj * sp;
          const dist = Math.hypot(bx - cx, bz - cz);
          if (dist > r || dist <= r0) continue;
          if (!lawnHas(l, bx, bz)) continue;
          const distanceFade = dist > fadeStart ? 1 - (dist - fadeStart) / (r - fadeStart) : 1;
          const ringFade = r0 > 0 ? Math.min(1, (dist - r0) / entry) : 1;
          const keep = Math.max(0, Math.min(1, distanceFade * ringFade));
          const gx = gridX + gi, gz = gridZ + gj;
          const mixed = Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663);
          const template = ((mixed ^ (mixed >>> 13)) & (VARIATIONS - 1)) * ring.blades * 16;
          const widthFade = .4 + .6 * keep, heightFade = .35 + .65 * keep;
          for (let k = 0; k < ring.blades; k++) {
            const src = template + k * 16, dst = (i * ring.blades + k) * 16;
            for (let row = 0; row < 3; row++) {
              output[dst + row] = ring.templates[src + row] * widthFade;
              output[dst + 4 + row] = ring.templates[src + 4 + row] * heightFade;
              output[dst + 8 + row] = ring.templates[src + 8 + row] * widthFade;
            }
            output[dst + 12] = bx + ring.templates[src + 12];
            output[dst + 13] = l.top + .002;
            output[dst + 14] = bz + ring.templates[src + 14];
            output[dst + 15] = 1;
          }
          i++;
        }
      }
    }
    // Draw only the populated prefix. Stale tail entries are outside mesh.count.
    ring.mesh.count = i * ring.blades;
    const matrices = ring.mesh.instanceMatrix;
    matrices.clearUpdateRanges();
    if (ring.mesh.count) {
      matrices.addUpdateRange(0, ring.mesh.count * 16);
      matrices.needsUpdate = true;
    }
    ring.mesh.visible = i > 0;
  }
}
