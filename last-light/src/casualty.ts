import * as THREE from 'three';

/**
 * 心肺复苏的伤员：一个仰面躺着的低模人体。
 *
 * 为什么不用平民 GLB 转 90°：蒙皮模型绕 X 轴放倒后在 three.js 里渲染位置会跑
 * （骨骼矩阵和网格世界矩阵不再一致），实测只剩几个碎片露在地面上。这里用胶囊
 * 体搭一个专门躺着的模型，姿态、体积、朝向全部可控，面数不到原先的零头。
 */

const SKIN = '#c99a7d';
const HAIR = '#2a2320';
const SHIRT = '#7e2f34';
const PANTS = '#2f3542';
const SHOE = '#1b1d21';

function material(color: string, roughness = .82) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness: .02});
}

/** 沿 -Z 躺着的一段肢体：从 start 拉到 end 的胶囊体。 */
function limb(color: string, from: THREE.Vector3, to: THREE.Vector3, radius: number) {
  const dir = to.clone().sub(from);
  const length = dir.length();
  const geo = new THREE.CapsuleGeometry(radius, Math.max(.01, length - radius * 2), 6, 12);
  const mesh = new THREE.Mesh(geo, material(color));
  mesh.position.copy(from).add(to).multiplyScalar(.5);
  // 胶囊体默认沿 +Y，转到 from→to 方向
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export interface Casualty {
  group: THREE.Group;
  chest: THREE.Mesh;
  /** 每帧推进：只有胸口起伏，别的都不动。 */
  update(dt: number): void;
  /** 完成抢救后缓慢撑起上身，继续留在场景中供玩家交谈。 */
  wake(): void;
}

/**
 * @param facing 躺下后身体朝向（0 表示头朝 -Z、脚贴着原点）
 */
export function buildCasualty(facing = 0): Casualty {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.y = facing;
  group.add(body);

  const torso = new THREE.Group();
  body.add(torso);

  // 躯干：胸口厚、腰细，仰面朝上（+Y 是身体正面）
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(.165, .30, 8, 16), material(SHIRT, .88));
  chest.rotation.x = Math.PI / 2;
  chest.scale.set(1, 1, .72);
  chest.position.set(0, .17, -.52);
  torso.add(chest);
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(.145, .16, 6, 14), material(SHIRT, .88));
  belly.rotation.x = Math.PI / 2;
  belly.scale.set(1, 1, .7);
  belly.position.set(0, .155, -.24);
  torso.add(belly);

  // 脖子 + 头（脸朝上，鼻尖朝 +Y）
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.062, .072, .10, 12), material(SKIN));
  neck.position.set(0, .155, -.78);
  neck.rotation.x = Math.PI / 2;
  torso.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.112, 20, 16), material(SKIN, .68));
  head.scale.set(.92, 1, 1.06);
  head.position.set(0, .16, -.90);
  torso.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.114, 20, 12, 0, Math.PI * 2, 0, Math.PI * .62), material(HAIR, .92));
  hair.rotation.x = -Math.PI / 2;
  hair.position.set(0, .17, -.925);
  hair.scale.set(.94, 1, 1);
  torso.add(hair);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.022, .045, 10), material(SKIN, .7));
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, .262, -.905);
  torso.add(nose);

  // 手臂：上臂贴身、前臂稍微外张，肘部垫在地上
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * .19, .12, -.66);
    const elbow = new THREE.Vector3(side * .27, .10, -.44);
    const hand = new THREE.Vector3(side * .30, .07, -.22);
    body.add(limb(SHIRT, shoulder, elbow, .062));
    body.add(limb(SKIN, elbow, hand, .052));
    const palm = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), material(SKIN, .72));
    palm.scale.set(.8, .55, 1.1);
    palm.position.copy(hand);
    body.add(palm);
  }

  // 腿：大腿微屈，膝盖朝上一点，脚自然外八
  for (const side of [-1, 1]) {
    const hip = new THREE.Vector3(side * .095, .14, .02);
    const knee = new THREE.Vector3(side * .13, .17, .46);
    const ankle = new THREE.Vector3(side * .15, .09, .88);
    body.add(limb(PANTS, hip, knee, .088));
    body.add(limb(PANTS, knee, ankle, .07));
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(.052, .12, 4, 10), material(SHOE, .8));
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1, 1, .78);
    shoe.position.set(side * .155, .062, .99);
    shoe.rotation.y = side * .12;
    body.add(shoe);
  }

  // 一块薄垫子/外套，避免人像直接贴在路面上
  const pad = new THREE.Mesh(new THREE.BoxGeometry(.64, .012, 1.72), material('#4a4f55', .95));
  pad.position.set(0, .006, -.2);
  group.add(pad);

  body.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });

  let t = 0;
  let waking = false;
  let wakeT = 0;
  return {
    group, chest,
    wake() { waking = true; },
    update(dt: number) {
      t += dt;
      if(waking)wakeT=Math.min(1,wakeT+dt*.42);
      // 胸腔起伏：0.35 cm，慢呼吸
      chest.scale.y = 1 + Math.sin(t * 1.35) * .022;
      chest.position.y = .17 + Math.sin(t * 1.35) * .004;
      torso.rotation.x=wakeT*.82;
    },
  };
}
