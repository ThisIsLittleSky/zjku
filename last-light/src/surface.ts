import * as THREE from 'three';

/** Small, deterministic, tileable micro-surface maps; shared by all instances. */
const surfaces = new Map<string, THREE.DataTexture>();
export function surface(kind: 'cloth' | 'steel' | 'wood') {
  const cached = surfaces.get(kind);
  if (cached) return cached;
  const size = 128, data = new Uint8Array(size * size * 4);
  let seed = 173;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 4294967296;
    const grain = kind === 'cloth' ? ((x % 4 < 2) !== (y % 4 < 2) ? 28 : -28)
      : kind === 'wood' ? Math.sin(x * Math.PI / 8 + Math.sin(y * Math.PI / 32) * 1.4) * 36
      : Math.sin(y * Math.PI / 2) * 10;
    const v = Math.round(140 + grain + (noise - .5) * 24);
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  surfaces.set(kind, tex);
  return tex;
}
