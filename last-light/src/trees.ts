import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type {Campus} from './world.ts';
import {seededRandom, windClock, windSway} from './grass.ts';

/** The five tree shapes the campus uses: grown from the same instanced kit. */
export type TreeSpecies = 'elm' | 'poplar' | 'pine' | 'maple' | 'ornamental';

export interface TreeSpot {
  x: number;
  z: number;
  species: TreeSpecies;
  /** Overall scale multiplier: 1 is a mature campus tree. */
  s?: number;
  /** Ground height at the trunk; campus paving sits at .13, lawns at .24. */
  y?: number;
  seed?: number;
  /** Red maple, as in the supplied autumn photograph. */
  autumn?: boolean;
  /** Flowering ornamentals get pale blossom instead of leaf green. */
  bloom?: boolean;
  /** Skip leaf cards entirely: used for the bare winter look of dead trees. */
  bare?: boolean;
}

interface Piece {
  matrix: THREE.Matrix4;
  color: THREE.Color;
}

interface Growth {
  species: TreeSpecies;
  height: number;
  radius: number;
  fork: number;
  scaffolds: number;
  spread: number;
  decay: number;
  clusterRadius: number;
  cards: number;
  cardSize: number;
  depth: number;
  /** Extra cards scattered through the crown volume so it reads as mass, not pom-poms. */
  fill: number;
}

/** Silhouette parameters per species: nothing here is photo-derived, only proportions. */
const GROWTH: Record<TreeSpecies, Growth> = {
  // Broad vase: a heavy fork low on the trunk and a wide, open crown.
  elm: {species: 'elm', height: 10.2, radius: .27, fork: .34, scaffolds: 4, spread: .95, decay: .6, clusterRadius: 1.35, cards: 5, cardSize: 1.65, depth: 2, fill: 105},
  // Columnar: branches hug the trunk so the crown climbs instead of spreading.
  poplar: {species: 'poplar', height: 12.4, radius: .24, fork: .22, scaffolds: 5, spread: .34, decay: .7, clusterRadius: .85, cards: 5, cardSize: 1.55, depth: 2, fill: 100},
  // Conifer: rebuilt from tiers rather than recursion, see [pineTiers].
  pine: {species: 'pine', height: 10.6, radius: .26, fork: .2, scaffolds: 0, spread: 0, decay: 0, clusterRadius: .9, cards: 4, cardSize: 1.5, depth: 0, fill: 30},
  // Broad, low and heavily branched: the maple reads as a dome of small leaves.
  maple: {species: 'maple', height: 7.4, radius: .25, fork: .38, scaffolds: 4, spread: 1.05, decay: .6, clusterRadius: 1.1, cards: 5, cardSize: 1.35, depth: 2, fill: 90},
  // Young ornamental: short trunk, wide low crown, fine branching.
  ornamental: {species: 'ornamental', height: 4.9, radius: .16, fork: .3, scaffolds: 3, spread: .9, decay: .58, clusterRadius: .7, cards: 5, cardSize: 1.0, depth: 2, fill: 44},
};

const BARK: Record<TreeSpecies, readonly [number, number, number]> = {
  elm: [.07, .26, .31],
  poplar: [.10, .10, .42],
  pine: [.05, .34, .28],
  maple: [.085, .12, .38],
  ornamental: [.08, .20, .35],
};

const TRUNK_GEOMETRY = new THREE.CylinderGeometry(.78, 1, 1, 7, 1, true);

/**
 * Grows one tree into a shared instance list. Everything is authored on the CPU once;
 * the renderer only ever sees a handful of instanced draws, so four hundred trees of
 * four species cost about as much as forty of the old two-bar ones.
 */
export function buildTrees(c: Campus, spots: readonly TreeSpot[]): void {
  if (!spots.length) return;
  const wood: Piece[] = [], leafy: Piece[] = [], needle: Piece[] = [];
  const leafTexture = clusterTexture('broad');
  const needleTexture = clusterTexture('needle');

  for (const spot of spots) {
    const growth = GROWTH[spot.species];
    const rnd = seededRandom(spot.seed ?? Math.round((spot.x * 73856093) ^ (spot.z * 19349663)) & 0x7fffffff);
    const s = spot.s ?? 1;
    const base = new THREE.Vector3(spot.x, spot.y ?? .13, spot.z);
    // Every tree gets a trunk-sized solid so it stops the player and bullets alike.
    c.physics.createCollider(RAPIER.ColliderDesc.cylinder(1.4 * s, .27 * s).setTranslation(spot.x, (spot.y ?? .13) + 1.4 * s, spot.z));
    const bark = BARK[spot.species];
    const barkColor = () => new THREE.Color().setHSL(bark[0] + (rnd() - .5) * .02, bark[1], bark[2] + (rnd() - .5) * .06, THREE.SRGBColorSpace);
    // One bark tone per tree: segment-by-segment variation reads as banding, not as bark.
    const treeBark = barkColor();
    const gum = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const delta = b.clone().sub(a);
      const length = delta.length() || .01;
      const direction = delta.clone().normalize();
      const matrix = new THREE.Matrix4();
      const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      // Overlap each segment into the one below it: butt joints show up as bright rings.
      const from = a.clone().addScaledVector(direction, -Math.min(length * .12, r * 1.6));
      const to = b.clone().addScaledVector(direction, Math.min(length * .06, r));
      matrix.compose(from.clone().add(to).multiplyScalar(.5), quaternion, new THREE.Vector3(r * 2, from.distanceTo(to), r * 2));
      wood.push({matrix, color: treeBark.clone().offsetHSL(0, 0, (rnd() - .5) * .035)});
    };

    const palette = leafPalette(spot);
    // Height inside the crown drives tone: sunlit top, shaded belly.
    const trunkTop = (spot.y ?? .13) + growth.height * growth.fork * s;
    const leafTone = (at: THREE.Vector3) => {
      const k = Math.min(1, Math.max(0, (at.y - trunkTop) / (growth.height * (1 - growth.fork) * s)));
      return palette().offsetHSL(0, -.04 + k * .06, -.06 + k * .12);
    };
    const crownPoints: THREE.Vector3[] = [];
    const cluster = (center: THREE.Vector3, radius: number, count: number, size: number) => {
      crownPoints.push(center.clone());
      for (let i = 0; i < count; i++) {
        const theta = rnd() * Math.PI * 2;
        const phi = Math.acos(1 - rnd() * 2);
        const shell = Math.cbrt(rnd());
        const offset = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * radius * shell,
          Math.cos(phi) * radius * shell * .78,
          Math.sin(phi) * Math.sin(theta) * radius * shell,
        );
        const spin = new THREE.Euler(rnd() * Math.PI, rnd() * Math.PI * 2, rnd() * .6 - .3);
        const scale = size * (.78 + rnd() * .5);
        const matrix = new THREE.Matrix4().compose(center.clone().add(offset), new THREE.Quaternion().setFromEuler(spin), new THREE.Vector3(scale, scale, scale));
        const at = center.clone().add(offset);
        (spot.species === 'pine' ? needle : leafy).push({matrix, color: leafTone(at)});
      }
    };

    /**
     * Fills the crown volume with extra cards once the skeleton exists. Tips alone leave a
     * tree looking like a row of pom-poms on sticks; this is what makes it read as a mass
     * of leaves with sky showing through only in patches.
     */
    const crownFill = () => {
      if (spot.bare || !crownPoints.length) return;
      const centre = new THREE.Vector3();
      crownPoints.forEach(p => centre.add(p));
      centre.multiplyScalar(1 / crownPoints.length);
      let extent = 0;
      for (const p of crownPoints) extent = Math.max(extent, Math.hypot(p.x - centre.x, p.z - centre.z));
      extent = Math.max(extent * 1.02, growth.cardSize * s);
      const height = Math.max(...crownPoints.map(p => p.y)) - Math.max(centre.y - extent * .5, base.y + growth.height * growth.fork * s * .6);
      for (let i = 0; i < growth.fill; i++) {
        const theta = rnd() * Math.PI * 2;
        const phi = Math.acos(1 - rnd() * 2);
        const shell = .3 + Math.cbrt(rnd()) * .7;
        const offset = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * extent * shell,
          (Math.cos(phi) * .58 + .06) * height * .5 * shell,
          Math.sin(phi) * Math.sin(theta) * extent * shell,
        );
        const spin = new THREE.Euler(rnd() * .8 - .4, rnd() * Math.PI * 2, rnd() * .7 - .35);
        const scale = growth.cardSize * s * (.82 + rnd() * .62);
        const at = centre.clone().add(offset);
        const matrix = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(spin), new THREE.Vector3(scale, scale, scale));
        (spot.species === 'pine' ? needle : leafy).push({matrix, color: leafTone(at)});
      }
    };

    if (spot.species === 'pine') {
      pineTiers(growth, base, s, rnd, gum, cluster, spot);
      crownFill();
      continue;
    }

    // --- Trunk: a chain of slightly wandering segments, tracked so the crown knows it. ---
    const forkY = growth.height * growth.fork * s;
    let cursor = base.clone();
    let heading = new THREE.Vector3((rnd() - .5) * .18, 1, (rnd() - .5) * .18).normalize();
    const trunkPath: THREE.Vector3[] = [base.clone()];
    const segments = 4;
    for (let i = 0; i < segments; i++) {
      const step = forkY / segments;
      const next = cursor.clone().addScaledVector(heading, step);
      gum(cursor, next, growth.radius * s * (1 - i * .14));
      // A knee every so often: real trunks are never surveyor-straight.
      heading.add(new THREE.Vector3((rnd() - .5) * .22, .1, (rnd() - .5) * .22)).normalize();
      cursor = next;
      trunkPath.push(next.clone());
    }
    // Limbs leave the trunk at staggered heights: a single tripod joint reads as a prop.
    const sprout = (i: number) => {
      const k = .34 + (i / Math.max(1, growth.scaffolds)) * .62 + rnd() * .08;
      const idx = Math.min(trunkPath.length - 2, 1 + Math.floor(k * (trunkPath.length - 1)));
      return trunkPath[idx].clone();
    };

    // --- Scaffolds: heavy limbs that carry the crown. -----------------------------
    const scaffoldCount = growth.scaffolds;
    const climb = growth.height * (1 - growth.fork) * s;
    for (let i = 0; i < scaffoldCount; i++) {
      const azimuth = (i / scaffoldCount) * Math.PI * 2 + rnd() * .7;
      const lean = growth.spread * (.42 + rnd() * .5);
      const direction = new THREE.Vector3(Math.cos(azimuth) * Math.sin(lean), Math.cos(lean), Math.sin(azimuth) * Math.sin(lean)).normalize();
      growLimb(sprout(i), direction, climb * (.52 + rnd() * .22), growth.radius * s * .58, growth.depth, growth, rnd, gum, cluster, s);
    }
    if (spot.species === 'elm' || spot.species === 'poplar') {
      // A central leader keeps the crown from reading as an umbrella.
      const leader = new THREE.Vector3((rnd() - .5) * .12, 1, (rnd() - .5) * .12).normalize();
      growLimb(sprout(growth.scaffolds), leader, climb * .92, growth.radius * s * .52, 2, growth, rnd, gum, cluster, s);
    }
    crownFill();
  }

  buildBatches(c, wood, leafy, leafTexture, needle, needleTexture);
  c.scene.userData.treeSpecies = ['elm', 'poplar', 'pine', 'maple', 'ornamental'];
  // QA hook: the placements survive in userData so screenshot scripts can frame a species.
  c.scene.userData.treeSpots = spots.map(spot => ({x: spot.x, z: spot.z, species: spot.species, s: spot.s ?? 1}));
}

function growLimb(
  start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number,
  growth: Growth, rnd: () => number,
  gum: (a: THREE.Vector3, b: THREE.Vector3, r: number) => void,
  cluster: (center: THREE.Vector3, radius: number, count: number, size: number) => void,
  s: number,
) {
  const end = start.clone().addScaledVector(direction, length);
  gum(start, end, radius);
  if (depth <= 0 || radius < .022) {
    cluster(end, growth.clusterRadius * s, growth.cards, growth.cardSize * s);
    return;
  }
  const children = 2 + (rnd() < .4 ? 1 : 0);
  for (let i = 0; i < children; i++) {
    const born = direction.clone();
    born.x += (rnd() - .5) * growth.spread * 1.5;
    born.z += (rnd() - .5) * growth.spread * 1.5;
    born.y += (rnd() - .25) * .35;
    born.normalize();
    growLimb(end, born, length * growth.decay, radius * .6, depth - 1, growth, rnd, gum, cluster, s);
  }
  // Foliage also grows off the elbows, otherwise the crown is a ring of pom-poms.
  if (depth >= growth.depth) cluster(end.clone().lerp(start, -.25), growth.clusterRadius * s * .85, Math.max(2, growth.cards - 1), growth.cardSize * s * .9);
}

/** Conifer: whorls of near-horizontal branches, each carrying a needle fan. */
function pineTiers(
  growth: Growth, base: THREE.Vector3, s: number, rnd: () => number,
  gum: (a: THREE.Vector3, b: THREE.Vector3, r: number) => void,
  cluster: (center: THREE.Vector3, radius: number, count: number, size: number) => void,
  spot: TreeSpot,
) {
  const height = growth.height * s;
  const trunkRadius = growth.radius * s;
  let cursor = base.clone();
  let heading = new THREE.Vector3((rnd() - .5) * .12, 1, (rnd() - .5) * .12).normalize();
  const knots = 5;
  for (let i = 0; i < knots; i++) {
    const next = cursor.clone().addScaledVector(heading, height * .2);
    gum(cursor, next, trunkRadius * (1 - i * .16));
    heading.add(new THREE.Vector3((rnd() - .5) * .1, .06, (rnd() - .5) * .1)).normalize();
    cursor = next;
  }
  // Whorls start low and shrink towards the leader, so the tree reads as a cone.
  const tiers = 8;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const y = base.y + height * (.2 + k * .76);
    const reach = (1 - k * .68) * 2.15 * s;
    const branches = Math.max(4, Math.round(9 - k * 5));
    const spin = t * 1.1;
    for (let b = 0; b < branches; b++) {
      const a = spin + (b / branches) * Math.PI * 2 + rnd() * .4;
      const droop = -.1 - rnd() * .16 + k * .26;
      const from = new THREE.Vector3(base.x + Math.cos(a) * .12 * s, y, base.z + Math.sin(a) * .12 * s);
      const to = new THREE.Vector3(from.x + Math.cos(a) * reach, y + droop * reach * .55, from.z + Math.sin(a) * reach);
      gum(from, to, .055 * s * (1 - k * .5));
      // Needles crowd the whole branch, not just its tip: that is what makes a conifer solid.
      cluster(to, growth.clusterRadius * s * (.7 + k * .28), growth.cards, growth.cardSize * s * (.8 + k * .22));
      if (reach > 1.1 * s) {
        cluster(from.clone().lerp(to, .45), growth.clusterRadius * s * .55, 3, growth.cardSize * s * .74);
        cluster(from.clone().lerp(to, .74), growth.clusterRadius * s * .6, 3, growth.cardSize * s * .82);
      }
    }
  }
  cluster(new THREE.Vector3(base.x, base.y + height, base.z), growth.clusterRadius * s, 3, growth.cardSize * s * .9);
  if (spot.species === 'pine') return;
}

function leafPalette(spot: TreeSpot): () => THREE.Color {
  const rnd = seededRandom(Math.round((spot.x * 2654435761) ^ (spot.z * 40503)) & 0x7fffffff);
  if (spot.bloom) return () => new THREE.Color().setHSL(.93 + rnd() * .05, .16 + rnd() * .12, .74 + rnd() * .09, THREE.SRGBColorSpace);
  if (spot.autumn || spot.species === 'maple') {
    return () => new THREE.Color().setHSL(.015 + rnd() * .045, .58 + rnd() * .18, .26 + rnd() * .09, THREE.SRGBColorSpace);
  }
  if (spot.species === 'pine') return () => new THREE.Color().setHSL(.30 + rnd() * .05, .34 + rnd() * .12, .20 + rnd() * .09, THREE.SRGBColorSpace);
  if (spot.species === 'poplar') return () => new THREE.Color().setHSL(.24 + rnd() * .04, .30 + rnd() * .12, .28 + rnd() * .1, THREE.SRGBColorSpace);
  // Every twelfth tree is already turning: a few gold crowns break up the green.
  const turn = rnd() < .08;
  return () => turn
    ? new THREE.Color().setHSL(.11 + rnd() * .04, .48 + rnd() * .14, .34 + rnd() * .1, THREE.SRGBColorSpace)
    : new THREE.Color().setHSL(.245 + rnd() * .05, .30 + rnd() * .16, .26 + rnd() * .1, THREE.SRGBColorSpace);
}

/** A whole leaf cluster on one card, painted once and tinted per instance. */
function clusterTexture(kind: 'broad' | 'needle'): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rnd = seededRandom(kind === 'needle' ? 9973 : 5501);
  ctx.clearRect(0, 0, size, size);
  const leaf = (x: number, y: number, length: number, width: number, angle: number, tone: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const gradient = ctx.createLinearGradient(0, -length * .5, 0, length * .5);
    const base = Math.round(105 * tone), tip = Math.round(232 * tone);
    gradient.addColorStop(0, `rgb(${base},${Math.round(base * 1.06)},${Math.round(base * .74)})`);
    gradient.addColorStop(.55, `rgb(${Math.round(178 * tone)},${Math.round(188 * tone)},${Math.round(126 * tone)})`);
    gradient.addColorStop(1, `rgb(${tip},${Math.round(tip * 1.01)},${Math.round(tip * .72)})`);
    ctx.fillStyle = gradient;
    // Pointed at both ends, widest a third of the way down: a lanceolate leaf.
    ctx.beginPath();
    ctx.moveTo(0, -length * .5);
    ctx.quadraticCurveTo(width, -length * .16, width * .12, length * .5);
    ctx.quadraticCurveTo(-width, -length * .16, 0, -length * .5);
    ctx.fill();
    ctx.strokeStyle = `rgba(${Math.round(226 * tone)},${Math.round(232 * tone)},${Math.round(168 * tone)},.5)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -length * .48);
    ctx.lineTo(0, length * .46);
    ctx.stroke();
    ctx.restore();
  };
  if (kind === 'needle') {
    // Two fans of needles on a short shoot, seen from the side.
    for (let fan = 0; fan < 3; fan++) {
      const cx = size * (.5 + (rnd() - .5) * .5), cy = size * (.5 + (rnd() - .5) * .42);
      const spin = rnd() * Math.PI * 2;
      for (let i = 0; i < 26; i++) {
        const spread = (i / 26 - .5) * 2.5;
        const length = size * (.12 + rnd() * .2);
        const angle = spin + spread;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        const tone = .7 + rnd() * .5;
        ctx.strokeStyle = `rgba(${Math.round(96 * tone)},${Math.round(140 * tone)},${Math.round(86 * tone)},.95)`;
        ctx.lineWidth = 1.2 + rnd();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(length * .5, -length * .06, length, -length * .1);
        ctx.stroke();
        ctx.restore();
      }
    }
  } else {
    // A rounded clump: leaves on the outside, darker foliage behind to give depth.
    for (let i = 0; i < 34; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * size * .36;
      leaf(size * .5 + Math.cos(a) * r, size * .5 + Math.sin(a) * r, size * (.16 + rnd() * .14), size * (.055 + rnd() * .05), rnd() * Math.PI * 2, .72 + rnd() * .16);
    }
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * size * .39;
      leaf(size * .5 + Math.cos(a) * r, size * .5 + Math.sin(a) * r, size * (.11 + rnd() * .12), size * (.04 + rnd() * .04), rnd() * Math.PI * 2, .9 + rnd() * .28);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Two perpendicular cards: one quad alone vanishes whenever the camera looks along it. */
function crossCards(): THREE.BufferGeometry {
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (const rot of [0, Math.PI / 2]) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const base = position.length / 3;
    for (const [x, y] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) {
      position.push(x * c, y, x * s);
    }
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Bark grain: vertical cracks plus lenticels, tiled around every trunk segment. */
function barkTexture(): THREE.Texture {
  const width = 128, height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rnd = seededRandom(4483);
  ctx.fillStyle = '#b8b1a2';
  ctx.fillRect(0, 0, width, height);
  // Broad tonal columns: bark is never one flat colour.
  for (let i = 0; i < 26; i++) {
    const x = rnd() * width, w = 4 + rnd() * 16;
    ctx.fillStyle = rnd() > .5 ? `rgba(92,84,74,${.18 + rnd() * .22})` : `rgba(198,192,178,${.10 + rnd() * .16})`;
    ctx.fillRect(x, 0, w, height);
  }
  // Cracks run down the grain, wavering a little as they go.
  for (let i = 0; i < 54; i++) {
    let x = rnd() * width;
    const y0 = rnd() * height, length = 24 + rnd() * height * .8;
    ctx.strokeStyle = `rgba(58,52,46,${.22 + rnd() * .34})`;
    ctx.lineWidth = .7 + rnd() * 2.1;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    for (let y = y0; y < y0 + length; y += 8) {
      x += (rnd() - .5) * 3.4;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Lenticels and flecks break up the vertical rhythm.
  for (let i = 0; i < 220; i++) {
    const x = rnd() * width, y = rnd() * height;
    ctx.fillStyle = rnd() > .5 ? 'rgba(46,40,34,.30)' : 'rgba(214,206,188,.22)';
    ctx.fillRect(x, y, 1 + rnd() * 3.4, .8 + rnd() * 1.6);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.4, 1.7);
  texture.anisotropy = 4;
  return texture;
}

function buildBatches(c: Campus, wood: Piece[], leafy: Piece[], leafTexture: THREE.Texture, needle: Piece[], needleTexture: THREE.Texture) {
  const CHUNK = 70;
  const wind = windClock(c);
  const barkMap = barkTexture();
  const barkMaterial = new THREE.MeshStandardMaterial({map: barkMap, bumpMap: barkMap, bumpScale: .03, color: '#ffffff', roughness: .96, metalness: 0});
  const leafMaterial = windSway(new THREE.MeshStandardMaterial({
    map: leafTexture, color: '#ffffff', roughness: .9, metalness: 0, side: THREE.DoubleSide, alphaTest: .4,
  }), wind, .09, .82, 'centre');
  const needleMaterial = windSway(new THREE.MeshStandardMaterial({
    map: needleTexture, color: '#ffffff', roughness: .92, metalness: 0, side: THREE.DoubleSide, alphaTest: .4,
  }), wind, .065, .7, 'centre');
  c.snowMaterials.push(leafMaterial, needleMaterial);

  const geometry = crossCards();
  // Leaf cards need a matching depth material, or their shadows are solid rectangles.
  const depthFor = (source: THREE.Material & {map?: THREE.Texture | null}, amplitude: number, rate: number) => {
    const depth = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking, map: source.map ?? null, alphaTest: .4, side: THREE.DoubleSide});
    return windSway(depth, wind, amplitude, rate, 'centre');
  };
  const leafDepth = depthFor(leafMaterial, .09, .82), needleDepth = depthFor(needleMaterial, .065, .7);

  const emit = (name: string, pieces: Piece[], material: THREE.Material, instancedGeometry: THREE.BufferGeometry, depth?: THREE.Material) => {
    const chunks = new Map<string, Piece[]>();
    for (const piece of pieces) {
      const key = `${Math.floor(piece.matrix.elements[12] / CHUNK)},${Math.floor(piece.matrix.elements[14] / CHUNK)}`;
      let list = chunks.get(key);
      if (!list) chunks.set(key, (list = []));
      list.push(piece);
    }
    for (const [key, list] of chunks) {
      const mesh = new THREE.InstancedMesh(instancedGeometry, material, list.length);
      mesh.name = `${name}-${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      list.forEach((piece, i) => {
        mesh.setMatrixAt(i, piece.matrix);
        mesh.setColorAt(i, piece.color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      if (mesh.boundingSphere) mesh.boundingSphere.radius += .3;
      if (depth) mesh.customDepthMaterial = depth;
      c.scene.add(mesh);
      // Sample the original canopy rather than inventing a second tree shape.
      // Wider cards keep distant crowns filled; the full trunk remains the collision source.
      const scale = new THREE.Vector3();
      const farPieces = depth
        ? list.filter((_, i) => i % 5 === 0)
        : list.filter(piece => scale.setFromMatrixScale(piece.matrix).x >= .15);
      if (farPieces.length < list.length) {
        const far = new THREE.InstancedMesh(instancedGeometry, material, farPieces.length);
        const matrix = new THREE.Matrix4(), enlarge = new THREE.Vector3(1.65, 1.65, 1.65);
        farPieces.forEach((piece, i) => {
          matrix.copy(piece.matrix);
          if (depth) matrix.scale(enlarge);
          far.setMatrixAt(i, matrix);
          far.setColorAt(i, piece.color);
        });
        far.name = mesh.name + '-distant';
        far.receiveShadow = true;
        far.computeBoundingSphere();
        c.scene.add(far);
        c.registerDetail(mesh, 80, far, true);
      }
      // Trunks and limbs stop bullets; the leaf cards stay see-through on purpose.
      if (name === 'vegetation-trunks-and-limbs') c.solids.push(mesh);
    }
  };

  emit('vegetation-trunks-and-limbs', wood, barkMaterial, TRUNK_GEOMETRY);
  emit('vegetation-leaf-clusters', leafy, leafMaterial, geometry, leafDepth);
  emit('vegetation-pine-needles', needle, needleMaterial, geometry, needleDepth);
}
