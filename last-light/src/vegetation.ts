import * as THREE from 'three';
import {LANDMARKS, type Campus} from './world.ts';
import {buildTrees, type TreeSpecies, type TreeSpot} from './trees.ts';

/**
 * Places every tree on campus, then dresses the ground around them.
 *
 * The canopy itself lives in `trees.ts`: all species share one instanced kit, so four
 * hundred mature trees cost a handful of draw calls instead of a few thousand.
 */
export function buildVegetation(c: Campus) {
  let seed = 39071;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const range = (a: number, b: number) => a + rnd() * (b - a);
  const spots: TreeSpot[] = [];
  const occupied = (x: number, z: number) => LANDMARKS.some(b => Math.abs(x - b.x) < b.w / 2 + 3.1 && Math.abs(z - b.z) < b.d / 2 + 3.1);
  const add = (x: number, z: number, garden = false, forced?: TreeSpecies) => {
    if (occupied(x, z) || spots.some(p => Math.hypot(p.x - x, p.z - z) < 5)) return;
    // The two south pedestrian approaches and central sightline remain open.
    if (z > 150 && z < 213 && (Math.abs(x) < 33)) return;
    const species: TreeSpecies = forced ?? (Math.abs(x) < 30 ? 'ornamental' : garden ? (spots.length % 4 === 0 ? 'pine' : 'elm') : spots.length % 6 === 0 ? 'poplar' : spots.length % 7 === 0 ? 'pine' : 'elm');
    spots.push({
      x, z, species,
      s: range(.88, 1.22) * (garden ? range(1, 1.25) : species === 'ornamental' ? .85 : 1),
      // One tree in thirteen has already turned, as in the supplied autumn photograph.
      autumn: spots.length % 13 === 0,
      seed: Math.round(x * 131 + z * 977),
    });
  };
  for (const x of [-220, -103, 103, 220]) for (let z = -282; z < 158; z += 15) {
    if ([61, -69].some(road => Math.abs(road - z) < 11)) continue;
    add(x + range(-.65, .65), z + range(-1, 1));
  }
  for (const z of [151, 76, -54, -269]) for (let x = -210; x < 220; x += 17) {
    if (Math.abs(x) < 25 || Math.abs(Math.abs(x) - 112) < 13) continue;
    add(x, z + range(-.6, .6));
  }
  // Smaller trees frame the two long central lawns rather than blocking them.
  for (const z of [81, 100, 119, 138, -8, 11, 30, 49]) for (const x of [-12, 12]) add(x, z);
  for (const x of [-38, 38]) add(x, 157, true);
  // Dense planted bands outside the entrance, with a broad central approach.
  for (let row = 0; row < 4; row++) for (let x = -215; x < 220; x += 13) {
    if (Math.abs(x) < 43) continue;
    add(x + range(-3, 3), 207 + row * 13 + range(-3, 3), true);
  }
  for (let i = 0; i < 65; i++) add(range(-410, 410), range(-430, -343), true);
  // Rows of red maples along the brick walkways, as in the supplied autumn photo.
  for (const x of [-26, 26]) for (let z = -64; z < 152; z += 14) add(x, z + range(-2.5, 2.5), false, 'maple');
  for (const x of [-104, 104]) for (let z = -64; z < 152; z += 19) add(x + range(-2, 2), z + range(-3, 3), false, 'maple');

  // Flowering ornamentals on the entrance lawns: pale blossom against the brick.
  spots.forEach((spot, i) => { if (spot.species === 'ornamental' && i % 5 === 2) spot.bloom = true; });

  buildTrees(c, spots);

  // --- Ground dressing: tree pits, kerbs, timber stakes and maple leaf litter. ---
  const supportMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  const between = (a: THREE.Vector3, b: THREE.Vector3, r: number, arr: THREE.Matrix4[]) => {
    const delta = b.clone().sub(a);
    dummy.position.copy(a).add(b).multiplyScalar(.5);
    dummy.quaternion.setFromUnitVectors(up, delta.clone().normalize());
    dummy.scale.set(r, delta.length(), r);
    dummy.updateMatrix();
    arr.push(dummy.matrix.clone());
  };

  const stone = c.mat('#a3a59b'), soil = c.mat('#625d46');
  const litterMatrices: THREE.Matrix4[] = [];
  const disc = new THREE.Object3D();
  const litterGeometry = new THREE.CircleGeometry(1, 12);
  const litterCanvas = document.createElement('canvas');
  litterCanvas.width = litterCanvas.height = 64;
  const litterCtx = litterCanvas.getContext('2d')!;
  const litterGradient = litterCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  litterGradient.addColorStop(0, 'rgba(104,46,32,.92)');
  litterGradient.addColorStop(.62, 'rgba(112,52,36,.5)');
  litterGradient.addColorStop(1, 'rgba(112,52,36,0)');
  litterCtx.fillStyle = litterGradient;
  litterCtx.fillRect(0, 0, 64, 64);
  const litterTexture = new THREE.CanvasTexture(litterCanvas);
  const litterMaterial = new THREE.MeshStandardMaterial({map: litterTexture, color: '#ffffff', roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2});

  spots.forEach(spot => {
    const s = spot.s ?? 1;
    const pit = spot.species === 'pine' || spot.species === 'maple' ? .24 : .23;
    // Slim physical trunks, not invisible collision volumes around the canopy.
    // Colliders are created centrally inside buildTrees().
    c.batch(spot.x, .11, spot.z, 2.1, .12, 2.1, soil);
    for (const side of [-1, 1]) {
      c.batch(spot.x + side * 1.12, .19, spot.z, .16, .22, 2.4, stone);
      c.batch(spot.x, .19, spot.z + side * 1.12, 2.1, .22, .16, stone);
    }
    // Three timber stakes meet beneath the fork, as in the supplied photographs.
    for (let j = 0; j < 3; j++) {
      const a = j * Math.PI * 2 / 3 + .3;
      between(new THREE.Vector3(spot.x + Math.cos(a) * .95, .15, spot.z + Math.sin(a) * .95), new THREE.Vector3(spot.x + Math.cos(a) * .14, 1.85 * s, spot.z + Math.sin(a) * .14), .038, supportMatrices);
    }
    if (spot.species === 'maple') {
      // Fallen red leaves stain the paving around each maple.
      for (let i = 0; i < 2; i++) {
        disc.rotation.x = -Math.PI / 2;
        disc.scale.setScalar(range(1.05, 1.75) * s);
        disc.position.set(spot.x + range(-.7, .7), .156 + i * .002, spot.z + range(-.7, .7));
        disc.updateMatrix();
        litterMatrices.push(disc.matrix.clone());
      }
    }
    void pit;
  });

  const litter = new THREE.InstancedMesh(litterGeometry, litterMaterial, litterMatrices.length);
  litterMatrices.forEach((matrix, i) => litter.setMatrixAt(i, matrix));
  litter.name = 'maple-leaf-litter';
  litter.receiveShadow = true;
  litter.computeBoundingSphere();
  c.scene.add(litter);

  const supports = new THREE.InstancedMesh(new THREE.CylinderGeometry(.8, 1, 1, 5), c.mat('#988366'), supportMatrices.length);
  supports.name = 'vegetation-tree-supports';
  supportMatrices.forEach((matrix, i) => supports.setMatrixAt(i, matrix));
  supports.castShadow = true;
  supports.receiveShadow = true;
  supports.computeBoundingSphere();
  if (supports.boundingSphere) supports.boundingSphere.radius += .2;
  c.scene.add(supports);
}
