import * as THREE from 'three';
import {buildWeapon, GUN_DARK, GUN_GLOVE, GUN_SLEEVE, type WeaponModel} from './weapons.ts';
import type {WeaponId} from './state.ts';

export {Sound} from './sound.ts';

/** Small camera-space brass casing that gets thrown out of the ejection port. */
interface Casing {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
}

export class Equipment {
  root = new THREE.Group();
  model = new THREE.Group();
  hands = new THREE.Group();
  id: WeaponId = 'deagle';
  private gun: WeaponModel | null = null;
  private flash: THREE.Mesh;
  private flashCore: THREE.Mesh;
  private smoke: THREE.Mesh;
  private light: THREE.PointLight;
  private casings: Casing[] = [];
  private brass = new THREE.MeshStandardMaterial({color: '#c9a24a', metalness: .95, roughness: .28});
  private recoil = 0;
  private recoilVel = 0;
  private kick = 0;
  private flashTime = 0;
  private smokeTime = 0;
  private reloadTotal = 0;
  private reloadShown = 0;
  private magOffset = 0;
  private boltCycle = 0;
  private sway = new THREE.Vector2();
  private aimBlend = 0;
  private sprintBlend = 0;
  private melee = 0;

  constructor(camera: THREE.Camera) {
    camera.add(this.root);
    this.root.add(this.model);
    this.model.scale.setScalar(.86);
    this.model.add(this.hands);

    const flashMat = new THREE.MeshBasicMaterial({color: '#ffd79a', transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending});
    this.flash = new THREE.Mesh(new THREE.ConeGeometry(.075, .30, 8, 1, true), flashMat);
    this.flash.rotation.x = -Math.PI / 2;
    this.flashCore = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), flashMat.clone());
    this.smoke = new THREE.Mesh(new THREE.SphereGeometry(.10, 10, 8), new THREE.MeshBasicMaterial({color: '#6f6a60', transparent: true, opacity: 0, depthWrite: false}));
    this.flash.visible = false;
    this.flashCore.visible = false;
    this.smoke.visible = false;
    this.root.add(this.flash, this.flashCore, this.smoke);
    this.light = new THREE.PointLight('#ffb968', 0, 6, 2);
    this.root.add(this.light);
    this.build('deagle');
  }

  build(id: WeaponId) {
    this.id = id;
    this.clear(this.model);
    while (this.hands.children.length) this.hands.remove(this.hands.children[0]);
    this.gun = buildWeapon(id);
    this.model.add(this.gun.root);
    this.buildHands(id, this.gun);
    this.root.traverse(o => {
      o.frustumCulled = false;
    });
  }

  private clear(node: THREE.Object3D) {
    for (const child of [...node.children]) {
      if (child === this.hands) continue;
      child.traverse(o => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(m => m.dispose());
        }
      });
      node.remove(child);
    }
  }

  /** Two gloved hands: right on the grip, left on the handguard. */
  private buildHands(id: WeaponId, gun: WeaponModel) {
    const glove = GUN_GLOVE();
    const sleeve = GUN_SLEEVE();
    const gripZ = id === 'awp' ? .02 : id === 'ak' ? .04 : .055;
    const gripY = id === 'awp' ? -.10 : id === 'ak' ? -.10 : -.10;
    const hand = (side: number, x: number, y: number, z: number, tilt: number, reach: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(.086, .11, .115), glove);
      palm.position.z = .01;
      g.add(palm);
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(.016, .026, .092), glove);
        finger.position.set(-.026 + i * .018, .012, -.035);
        finger.rotation.x = -.55;
        g.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(.026, .066, .03), glove);
      thumb.position.set(side * .045, .03, .02);
      thumb.rotation.set(.4, 0, side * .5);
      g.add(thumb);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.095, .095, reach), sleeve);
      arm.position.set(side * .01, -.085, reach / 2 + .02);
      arm.rotation.set(tilt, 0, side * .04);
      g.add(arm);
      this.hands.add(g);
      return g;
    };
    hand(-1, .005, gripY, gripZ, -.18, .16);
    hand(1, -.004, id === 'ak' ? .015 : id === 'awp' ? -.02 : -.07, id === 'ak' ? -.29 : id === 'awp' ? -.24 : gripZ - .02, -.34, .16);
    void gun;
  }

  fire() {
    this.recoil = Math.min(1.35, this.recoil + 1);
    this.kick = Math.min(1, this.kick + .85);
    this.recoilVel += this.id === 'awp' ? 2.6 : this.id === 'ak' ? 1.9 : 1.5;
    if (!['knife', 'mop', 'board', 'bow'].includes(this.id)) {
      this.flashTime = .05;
      this.smokeTime = .34;
      const m = this.gun?.muzzle ?? null;
      if (m) {
        this.flash.position.set(m.position.x, m.position.y, m.position.z - .11);
        this.flashCore.position.copy(m.position);
        this.smoke.position.set(m.position.x, m.position.y + .02, m.position.z - .18);
        this.light.position.set(m.position.x, m.position.y, m.position.z - .2);
      }
      this.flash.rotation.z = Math.random() * Math.PI * 2;
      this.flash.scale.setScalar(.85 + Math.random() * .5);
      this.ejectCasing();
    } else {
      this.melee = 1;
    }
  }

  private ejectCasing() {
    const port = this.gun?.ejection;
    const start = port ? port.position.clone() : new THREE.Vector3(.03, .02, 0);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.008, .0075, .04, 8), this.brass);
    mesh.position.copy(start);
    mesh.rotation.set(0, 0, Math.PI / 2);
    this.model.add(mesh);
    this.casings.push({
      mesh,
      velocity: new THREE.Vector3(.9 + Math.random() * .5, .85 + Math.random() * .5, .35 + Math.random() * .5),
      spin: new THREE.Vector3(8 + Math.random() * 10, 12 + Math.random() * 14, 6 + Math.random() * 8),
      life: 1.1,
    });
  }

  /**
   * @param reloading seconds left on the reload (0 when not reloading)
   */
  update(dt: number, t: number, moving: boolean, aim: boolean, reloading: number, board: boolean) {
    const gun = this.gun;
    if (!gun) return;
    const meleeWeapon = ['knife', 'mop', 'board'].includes(this.id);

    // --- reload bookkeeping: detect a new reload so the animation knows its length
    if (reloading > this.reloadShown && reloading > 0) this.reloadTotal = reloading;
    this.reloadShown = reloading;
    const reloadProgress = reloading > 0 ? THREE.MathUtils.clamp(1 - reloading / Math.max(.001, this.reloadTotal), 0, 1) : 0;

    // --- blends
    const wantAim = aim && !meleeWeapon ? 1 : 0;
    this.aimBlend = THREE.MathUtils.damp(this.aimBlend, wantAim, 14, dt);
    const wantSprint = moving && !aim && !meleeWeapon ? 1 : 0;
    this.sprintBlend = THREE.MathUtils.damp(this.sprintBlend, wantSprint, 8, dt);

    // --- recoil spring
    this.recoilVel -= this.recoilVel * Math.min(1, dt * 26);
    this.recoil += this.recoilVel * dt * -1;
    this.recoil = Math.max(0, this.recoil - dt * 6.5);
    this.melee = Math.max(0, this.melee - dt * 4.2);

    // --- muzzle flash / smoke
    this.flashTime -= dt;
    this.smokeTime -= dt;
    const flashOn = this.flashTime > 0;
    this.flash.visible = flashOn;
    this.flashCore.visible = flashOn;
    this.flash.rotation.z += dt * 30;
    this.light.intensity = flashOn ? 3.2 : 0;
    if (this.smokeTime > 0) {
      const k = 1 - this.smokeTime / .34;
      this.smoke.visible = true;
      this.smoke.scale.setScalar(.5 + k * 1.9);
      (this.smoke.material as THREE.MeshBasicMaterial).opacity = (1 - k) * .22;
      this.smoke.position.z -= dt * .5;
    } else {
      this.smoke.visible = false;
    }

    // --- casings
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      c.velocity.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.velocity, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.y += c.spin.y * dt;
      c.mesh.rotation.z += c.spin.z * dt;
      if (c.life <= 0) {
        this.model.remove(c.mesh);
        c.mesh.geometry.dispose();
        this.casings.splice(i, 1);
      }
    }

    // --- pose targets
    const hip = new THREE.Vector3(board ? -.10 : .245, board && this.id === 'board' ? -.95 : -.285, board ? -.6 : -.86);
    const ads = new THREE.Vector3(board ? 0 : .012, board ? -.95 : -.185, board ? -.6 : -.62);
    const target = hip.lerp(ads, this.aimBlend);
    // idle breathing + sprint sway
    const breath = Math.sin(t * 1.7) * .004 * (1 - this.aimBlend * .7);
    const swayX = Math.sin(t * 1.15) * (.010 + .022 * this.sprintBlend) * (1 - this.aimBlend * .8);
    const swayY = Math.cos(t * 1.7) * (.008 + .020 * this.sprintBlend) * (1 - this.aimBlend * .8);
    const bob = moving ? Math.sin(t * 11.5) * .008 * (1 - this.aimBlend * .85) : 0;
    this.sway.x = THREE.MathUtils.damp(this.sway.x, -swayX * .5, 8, dt);
    this.sway.y = THREE.MathUtils.damp(this.sway.y, -swayY * .5, 8, dt);
    target.x += swayX + breath;
    target.y += swayY + bob;
    target.z += this.recoil * (this.aimBlend > .6 ? .045 : .075);
    if (this.sprintBlend > .01) {
      target.x += .10 * this.sprintBlend;
      target.y -= .10 * this.sprintBlend;
      target.z += .04 * this.sprintBlend;
    }

    // --- reload: dip + roll, mag drop, bolt rack
    let reloadRoll = 0;
    let reloadPitch = 0;
    let reloadY = 0;
    if (reloading > 0) {
      const drop = Math.sin(Math.min(1, reloadProgress * 1.6) * Math.PI);
      reloadRoll = .55 * drop;
      reloadPitch = .30 * drop;
      reloadY = -.12 * drop;
      this.magOffset = reloadProgress < .35 ? reloadProgress / .35 : reloadProgress > .72 ? 1 - (reloadProgress - .72) / .28 : 1;
      if (gun.bolt) this.boltCycle = reloadProgress > .82 ? Math.sin((reloadProgress - .82) / .18 * Math.PI) : 0;
    } else {
      this.magOffset = THREE.MathUtils.damp(this.magOffset, 0, 12, dt);
      this.boltCycle = THREE.MathUtils.damp(this.boltCycle, 0, 14, dt);
    }

    // --- melee swing arc
    const swing = meleeWeapon ? Math.sin(this.melee * Math.PI) : 0;

    // --- apply
    this.root.position.x = THREE.MathUtils.damp(this.root.position.x, target.x, 16, dt);
    this.root.position.y = THREE.MathUtils.damp(this.root.position.y, target.y + reloadY, 16, dt);
    this.root.position.z = THREE.MathUtils.damp(this.root.position.z, target.z, 20, dt);
    this.root.rotation.x = THREE.MathUtils.damp(this.root.rotation.x, -this.recoil * .12 + reloadPitch - swing * .85 + breath * 2, 18, dt);
    this.root.rotation.y = THREE.MathUtils.damp(this.root.rotation.y, this.sway.x * .8 + (this.id === 'board' ? -.25 : .05) + this.aimBlend * .02 - swing * .5, 12, dt);
    this.root.rotation.z = THREE.MathUtils.damp(this.root.rotation.z, -this.sway.y * .6 + reloadRoll + swing * .35, 12, dt);

    // weapon parts
    gun.rear.visible = this.aimBlend < .45;
    if (gun.mag) {
      gun.mag.position.y = -this.magOffset * .16;
      gun.mag.visible = this.magOffset < .96;
    }
    if (gun.bolt) gun.bolt.rotation.z = this.boltCycle * .9;
    if (gun.slide) gun.slide.position.z = this.boltCycle * .035;
    this.bobbing(this.hands, moving, t, this.aimBlend);
    void this.kick;
  }

  private bobbing(node: THREE.Object3D, moving: boolean, t: number, aimBlend: number) {
    const amp = moving ? .012 * (1 - aimBlend * .8) : .002;
    node.position.y = Math.sin(t * 11.5) * amp;
    node.rotation.z = Math.sin(t * 5.6) * amp * .8;
  }
}
