import * as THREE from 'three';
import {buildWeapon, type WeaponModel} from './weapons.ts';
import type {WeaponId} from './state.ts';
import {isMelee} from './state.ts';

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
  private shotAge = 10;
  private boltEjected = true;
  private magRest = new THREE.Vector3();
  private boltRest = new THREE.Vector3();
  private gait = 0;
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
  obstruction = 0;
  landing = 0;
  quiet = false;
  airborne = false;
  verticalSpeed = 0;
  wallShift = 0;
  private viewLayer = 0;
  get adsBlend(){return this.aimBlend;}
  get muzzleWorld(){this.root.updateWorldMatrix(true,true);return this.gun?.muzzle.getWorldPosition(new THREE.Vector3())??this.root.getWorldPosition(new THREE.Vector3());}
  setViewLayer(layer:number){this.viewLayer=layer;this.root.traverse(o=>{o.layers.set(layer);if(o instanceof THREE.Mesh)o.castShadow=false;});}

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
    this.aimBlend=this.sprintBlend=0;this.model.visible=true;
    this.casings.forEach(c => { c.mesh.removeFromParent(); c.mesh.geometry.dispose(); });
    this.casings.length = 0;
    this.recoil = this.recoilVel = this.magOffset = this.boltCycle = 0;
    this.reloadShown = this.reloadTotal = this.melee = 0;
    this.flashTime = this.smokeTime = 0;
    this.shotAge = 10; this.boltEjected = true;
    this.flash.visible = this.flashCore.visible = this.smoke.visible = false;
    this.clear(this.model);
    while (this.hands.children.length) this.hands.remove(this.hands.children[0]);
    this.gun = buildWeapon(id);
    this.model.add(this.gun.root);
    this.magRest.copy(this.gun.mag?.position ?? new THREE.Vector3());
    this.boltRest.copy(this.gun.bolt?.position ?? new THREE.Vector3());
    // Attach effects to the same scaled space as the gun barrel.
    this.gun.root.add(this.flash, this.flashCore, this.smoke, this.light);
    this.root.traverse(o => {
      o.frustumCulled = false;
    });
    if(this.viewLayer)this.setViewLayer(this.viewLayer);
  }

  private clear(node: THREE.Object3D) {
    for (const fx of [this.flash, this.flashCore, this.smoke, this.light]) fx.removeFromParent();
    for (const child of [...node.children]) {
      if (child === this.hands) continue;
      child.traverse(o => {
        if (o instanceof THREE.Mesh) {
          if (!o.geometry.userData.shared) o.geometry.dispose();
          // Cached materials also belong to other weapons and AI actors.
        }
      });
      node.remove(child);
    }
  }

  fire() {
    this.recoil = Math.min(1.35, this.recoil + 1);
    this.shotAge = 0;
    this.boltEjected = this.id !== 'awp';
    this.recoilVel += this.id === 'awp' ? 2.6 : this.id === 'ak' ? 1.9 : 1.5;
    if (!isMelee(this.id) && this.id !== 'bow') {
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
      if (this.id !== 'awp' && this.id !== 'm72') this.ejectCasing();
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
    mesh.layers.set(this.viewLayer);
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
  update(dt: number, t: number, moving: boolean, aim: boolean, reloading: number, board: boolean, sprint = false, speed = moving ? 2.4 : 0) {
    const gun = this.gun;
    if (!gun) return;
    const meleeWeapon = isMelee(this.id);

    // --- reload bookkeeping: detect a new reload so the animation knows its length
    if (reloading > this.reloadShown && reloading > 0) this.reloadTotal = reloading;
    this.reloadShown = reloading;
    const reloadProgress = reloading > 0 ? THREE.MathUtils.clamp(1 - reloading / Math.max(.001, this.reloadTotal), 0, 1) : 0;

    // --- blends
    const wantAim = aim && !meleeWeapon && !this.airborne && reloading <= 0 && this.obstruction < .2 ? 1 : 0;
    this.aimBlend = THREE.MathUtils.damp(this.aimBlend, wantAim, 14, dt);
    const wantSprint = sprint && moving && !aim && !this.quiet && !this.airborne && !meleeWeapon && reloading <= 0 ? 1 : 0;
    this.sprintBlend = THREE.MathUtils.damp(this.sprintBlend, wantSprint, 8, dt);

    this.shotAge += dt;
    this.gait += dt * Math.max(0, speed) * 3.6;
    if (!this.boltEjected && this.shotAge > .28) { this.ejectCasing(); this.boltEjected = true; }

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
    // 录取通知书：双手端在胸前正对自己，稍微内倾一点，好读上面的字。
    const letter = this.id === 'letter';
    const hip = letter ? new THREE.Vector3(0, -.055, -.47)
      : new THREE.Vector3(board ? -.10 : .22, board && this.id === 'board' ? -.95 : -.25, board ? -.6 : -.60);
    const adsRotation=new THREE.Quaternion();
    const ads = new THREE.Vector3(board ? 0 : .012, board ? -.95 : -.185, board ? -.6 : -.62);
    if(gun.sights){
      adsRotation.setFromUnitVectors(gun.sights.front.clone().sub(gun.sights.rear).normalize(),new THREE.Vector3(0,0,-1));
      ads.copy(gun.sights.rear).multiplyScalar(this.model.scale.x).applyQuaternion(adsRotation).negate().add(new THREE.Vector3(0,0,this.id==='deagle'?-.48:-.43));
    }
    const adsEuler=new THREE.Euler().setFromQuaternion(adsRotation);
    const target = hip.lerp(ads, this.aimBlend);
    // idle breathing + sprint sway
    const breath = Math.sin(t * 1.7) * .004 * (1 - this.aimBlend);
    const swayX = Math.sin(t * 1.15) * (.010 + .022 * this.sprintBlend) * (1 - this.aimBlend);
    const swayY = Math.cos(t * 1.7) * (.008 + .020 * this.sprintBlend) * (1 - this.aimBlend);
    const bob = moving&&!this.airborne ? Math.sin(this.gait * 2) * .008 * (this.quiet?.22:1) * (1 - this.aimBlend) : 0;
    this.sway.x = THREE.MathUtils.damp(this.sway.x, -swayX * .5, 8, dt);
    this.sway.y = THREE.MathUtils.damp(this.sway.y, -swayY * .5, 8, dt);
    target.x += swayX + breath;
    target.y += swayY + bob;
    target.z += this.recoil * (this.aimBlend > .6 ? .045 : .075);
    target.z += this.obstruction * .18;
    target.y -= this.obstruction * .06;
    target.x -= this.wallShift*(1-this.aimBlend);
    target.y += this.landing * .6;
    if(this.airborne)target.y-=.045;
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
      this.magOffset = THREE.MathUtils.smoothstep(reloadProgress, .15, .38) * (1 - THREE.MathUtils.smoothstep(reloadProgress, .55, .74));
      this.boltCycle = reloadProgress > .82 ? Math.sin((reloadProgress - .82) / .18 * Math.PI) : 0;
    } else {
      this.magOffset = THREE.MathUtils.damp(this.magOffset, 0, 12, dt);
      this.boltCycle = THREE.MathUtils.damp(this.boltCycle, 0, 14, dt);
    }

    // --- melee swing arc
    const swing = meleeWeapon && !letter ? Math.sin(this.melee * Math.PI) : 0;

    // --- apply
    this.root.position.x = THREE.MathUtils.damp(this.root.position.x, target.x, 16, dt);
    this.root.position.y = THREE.MathUtils.damp(this.root.position.y, target.y + reloadY, 16, dt);
    this.root.position.z = THREE.MathUtils.damp(this.root.position.z, target.z, 20, dt);
    this.root.rotation.x = THREE.MathUtils.damp(this.root.rotation.x, adsEuler.x*this.aimBlend-this.recoil * .12 + reloadPitch - swing * .85 + breath * 2 - this.obstruction * .65 + this.landing * .7+(this.airborne?THREE.MathUtils.clamp(this.verticalSpeed*.012,-.08,.08):0) + (letter?-.07:0), 18, dt);
    this.root.rotation.y = THREE.MathUtils.damp(this.root.rotation.y, adsEuler.y*this.aimBlend+(this.sway.x*.8+(this.id==='board'?-.25:letter?0:.025))*(1-this.aimBlend)-swing*.5, 12, dt);
    this.root.rotation.z = THREE.MathUtils.damp(this.root.rotation.z, adsEuler.z*this.aimBlend-this.sway.y*.6*(1-this.aimBlend) + reloadRoll + swing * .35 + (letter?.015:0), 12, dt);
    this.model.visible=!(this.id==='awp'&&this.aimBlend>.96);

    // weapon parts
    gun.rear.visible = true;
    if (gun.mag) {
      gun.mag.position.copy(this.magRest);
      gun.mag.position.y -= this.magOffset * .22;
      gun.mag.position.z += this.magOffset * .045;
      gun.mag.visible = !(reloading > 0 && reloadProgress > .4 && reloadProgress < .52);
    }
    const cycle = this.id === 'awp' && this.shotAge < .8
      ? Math.sin(THREE.MathUtils.clamp((this.shotAge - .16) / .64, 0, 1) * Math.PI) : 0;
    if (gun.bolt) {
      gun.bolt.rotation.z = this.id === 'awp' ? Math.max(cycle, this.boltCycle) * -.9 : 0;
      gun.bolt.position.copy(this.boltRest);
      gun.bolt.position.z += this.id === 'awp' ? Math.max(cycle, this.boltCycle) * .075 : Math.exp(-this.shotAge * 35) * .055 + this.boltCycle * .055;
    }
    if (gun.slide) gun.slide.position.z = Math.exp(-this.shotAge * 32) * .042 + this.boltCycle * .035;
    // Only one hand rig. The supporting hand follows the magazine during reload.
    const left = gun.hands.find(h => h.name === 'hand-left');
    if (left) {
      const reach = reloading > 0 ? THREE.MathUtils.smoothstep(reloadProgress, .03, .15) * (1 - THREE.MathUtils.smoothstep(reloadProgress, .74, .95)) : 0;
      left.position.set(-.035 * reach, (-.09 - this.magOffset * .22) * reach, (this.id === 'deagle' ? .01 : .16) * reach);
      left.rotation.z = -.18 * reach;
    }
    const right = gun.hands.find(h => h.name === 'hand-right');
    if (right) { right.position.set(cycle * .025, cycle * .07, cycle * .06); }
    gun.animate?.(reloadProgress, this.magOffset, cycle);
  }
}
