import * as THREE from 'three';

/**
 * 近战挥砍曲线。
 *
 * 三段：起手（wind，把刀抬到自己这一侧）、挥出（slash，沿对角线切过去）、收势。
 * 曲线作用在武器模型里的 'melee-swing' 组上，所以刀始终绕握把转，
 * 而不是像以前那样直接转整个视图模型——那样刀身会甩出画面。
 */

const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
function smooth(t: number, a: number, b: number): number {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}

export interface MeleeFrame {
  /** 起手权重，0 → 1 → 0 */
  wind: number;
  /** 挥出权重，0 → 1 → 略回落 */
  slash: number;
}

export function meleeCurve(p: number): MeleeFrame {
  const t = clamp01(p);
  const wind = smooth(t, 0, .18) * (1 - smooth(t, .18, .40));
  const snap = Math.pow(clamp01((t - .18) / .26), .55);
  const settle = t <= .44 ? 1 : 1 - smooth(t, .44, 1) * 1.02;
  return {wind, slash: clamp01(snap * settle)};
}

/** 记录姿态组的静止变换，挥砍时在它上面叠加旋转和位移。 */
export function captureRest(group: THREE.Object3D): {pos: THREE.Vector3; rot: THREE.Euler} {
  return {pos: group.position.clone(), rot: group.rotation.clone()};
}

export function poseMelee(group: THREE.Object3D, rest: {pos: THREE.Vector3; rot: THREE.Euler}, p: number): void {
  const {wind, slash} = meleeCurve(p);
  group.position.set(
    rest.pos.x + wind * .020 - slash * .058,
    rest.pos.y + wind * .026 - slash * .012,
    rest.pos.z + wind * .022 - slash * .016,
  );
  group.rotation.set(
    rest.rot.x + wind * .18 - slash * .16,
    rest.rot.y - wind * .42 + slash * .85,
    rest.rot.z - wind * .18 + slash * .40,
  );
}
