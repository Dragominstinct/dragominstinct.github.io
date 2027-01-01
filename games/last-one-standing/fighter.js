import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from './vendor/jsm/utils/SkeletonUtils.js';
import { terrainH } from './world.js';
import { makeRifle } from './rifle.js';

const loader = new GLTFLoader();
const cache = new Map();

// موديلات حمو مش بنفس مقياس شخصيات الباك — بنظبط طولها هنا
const FIXED_HEIGHT = { 'truffle_man.glb': 1.55, 'malfoy.glb': 1.68 };

export function loadCharacter(file) {
  if (cache.has(file)) return Promise.resolve(cache.get(file));
  return loader.loadAsync('./models/' + file).then((g) => {
    const target = FIXED_HEIGHT[file];
    if (target) {
      // مقياس الشخصيات دي مش موثوق من الهندسة (skinned) — بنقيس من العظام
      g.scene.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      let mnY = 1e9, mxY = -1e9, bones = 0;
      g.scene.traverse((o) => {
        if (!o.isBone) return;
        bones++;
        o.getWorldPosition(v);
        if (v.y < mnY) mnY = v.y;
        if (v.y > mxY) mxY = v.y;
      });
      let h = mxY - mnY;
      if (bones < 2 || !(h > 0.05)) {
        const bb = new THREE.Box3().setFromObject(g.scene);
        h = Math.max(0.001, bb.max.y - bb.min.y);
        mnY = bb.min.y;
      } else {
        h *= 1.12; // العظام جوه الجسم
      }
      const k = target / h;
      g.scene.scale.setScalar(k);
      g.scene.position.y = -mnY * k;
      window.__fit = window.__fit || {};
      window.__fit[file] = { bones, h: +h.toFixed(3), k: +k.toFixed(3) };
    }
    cache.set(file, g);
    return g;
  });
}

const ALIASES = {
  idle: ['parado', 'idle-loop', 'idle'],
  walk: ['andar', 'caminar-loop', 'walk'],
  run: ['correr', 'correr-loop', 'run'],
  attack: ['empurrar', 'pina', 'cachetada', 'attack'],
  celebrate: ['comemorar', 'celebrate'],
  wave: ['acenar', 'saludo', 'wave'],
  jump: ['pular', 'saltar', 'jump'],
  hurt: ['danio', 'hurt'],
  die: ['muerte', 'death'],
};

function buildActions(clips) {
  const out = {};
  const names = clips.map((c) => c.name);
  for (const key in ALIASES) {
    for (const alias of ALIASES[key]) {
      const hit = clips.find((c) => c.name.toLowerCase() === alias.toLowerCase());
      if (hit) { out[key] = hit; break; }
    }
  }
  return out;
}

const shadowGeo = new THREE.PlaneGeometry(1.6, 1.6);
shadowGeo.rotateX(-Math.PI / 2);

let nextId = 1;

export class Fighter {
  constructor({ file, gltf, isPlayer, shadowTex, scene, name }) {
    this.id = nextId++;
    this.file = file;
    this.name = name || file.replace('.glb', '');
    this.isPlayer = !!isPlayer;
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.radius = 0.4;
    this.attackCd = 0;
    this.attackWindup = -1;
    this.hitFlash = 0;
    this.deadT = 0;
    this.fadeT = 0;
    this.kills = 0;
    this.ai = null;
    this.scene = scene;
    this.mats = [];

    const model = skeletonClone(gltf.scene);
    model.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.frustumCulled = false;
        if (Array.isArray(o.material)) {
          o.material = o.material.map((m) => m.clone());
          o.material.forEach((m) => this.mats.push(m));
        } else {
          o.material = o.material.clone();
          this.mats.push(o.material);
        }
      }
    });
    this.model = model;
    this.root = new THREE.Group();
    this.root.add(model);
    const box = new THREE.Box3().setFromObject(model);
    this.height = Math.max(1.3, box.max.y - box.min.y);
    scene.add(this.root);

    // ظل بيضاوي تحت الشخصية
    this.shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.8 })
    );
    this.shadow.renderOrder = 1;
    scene.add(this.shadow);

    // الحركات
    this.mixer = new THREE.AnimationMixer(model);
    const clipMap = buildActions(gltf.animations || []);
    this.actions = {};
    for (const k in clipMap) {
      const a = this.mixer.clipAction(clipMap[k]);
      a.enabled = true;
      this.actions[k] = a;
    }
    this.current = null;
    // موديل من غير أنيميشن (زي malfoy): ننزّل الإيدين من وضع T
    if (!this.actions.idle) {
      model.traverse((o) => {
        if (!o.isBone) return;
        const n = o.name || '';
        if (/^Left[ _]arm/i.test(n)) o.rotation.z -= 1.05;
        else if (/^Right[ _]arm/i.test(n)) o.rotation.z += 1.05;
        else if (/^Left[ _]elbow/i.test(n)) o.rotation.z -= 0.22;
        else if (/^Right[ _]elbow/i.test(n)) o.rotation.z += 0.22;
      });
    }
    this.play('idle', 0.01);

    // بندقية في إيد اليمين
    this.handBone = null;
    model.traverse((o) => {
      if (o.isBone && !this.handBone && /^Mao_D$/i.test(o.name)) this.handBone = o;
    });
    if (!this.handBone) {
      model.traverse((o) => {
        if (o.isBone && /mao|hand/i.test(o.name)) this.handBone = this.handBone || o;
      });
    }
    this.rifle = makeRifle(0.85);
    this.recoil = 0;
    if (this.handBone) {
      this.rifle.position.set(0.03, -0.03, 0.03);
      this.handBone.add(this.rifle);
    } else {
      // مفيش عظمة إيد: البندقية تتحط على الجسم نفسه (مش على الموديل عشان مقياسه)
      this.rifle.position.set(0.34, 1.02, 0.3);
      this.rifle.rotation.y = 0.25;
      this.root.add(this.rifle);
    }
    this._q1 = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._q3 = new THREE.Quaternion();
    this._v1 = new THREE.Vector3();
    this._aimTilt = new THREE.Quaternion();
    this._tiltEuler = new THREE.Euler(-0.10, 0.34, 0);
    this._q4 = new THREE.Quaternion();
    // مزامنة سرعة المشي مع طول الحركة
    this.walkSpeed = 1.4;
    this.runSpeed = 3.3;
  }

  play(key, fade = 0.18, once = false, timeScale = 1) {
    const next = this.actions[key];
    if (!next) return;
    if (this.current === next && next.isRunning() && !once) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.timeScale = timeScale;
    next.fadeIn(fade).play();
    if (this.current && this.current !== next) this.current.fadeOut(fade);
    this.current = next;
    this.currentKey = key;
  }

  place(x, z, yaw) {
    this.pos.set(x, 0, z);
    this.yaw = yaw || 0;
    this.root.position.set(x, terrainH(x, z), z);
    this.root.rotation.y = this.yaw;
    this.shadow.position.set(x, terrainH(x, z) + 0.03, z);
  }

  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  attack() {
    if (!this.alive || this.attackCd > 0) return false;
    this.attackCd = this.isPlayer ? 0.55 : 0.95;
    this.attackWindup = 0.17;
    this.play('attack', 0.07, true, 1.9);
    return true;
  }

  takeDamage(amount, fromPos) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hitFlash = 0.22;
    if (fromPos) {
      const dx = this.pos.x - fromPos.x, dz = this.pos.z - fromPos.z;
      const d = Math.hypot(dx, dz) || 1;
      this.vel.x += (dx / d) * 2.4;
      this.vel.z += (dz / d) * 2.4;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
      return true;
    }
    return false;
  }

  die() {
    this.alive = false;
    this.deadT = 0;
    this.vel.set(0, 0, 0);
    if (this.actions.die) {
      this.play('die', 0.1, true, 1);
    } else {
      // وقعة بالكود: الشخصية بتقع على ضهرها
      this.play('idle', 0.1);
      this.fallT = 0;
    }
    if (this.current) this.current.timeScale = 1;
  }

  update(dt) {
    if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);

    if (!this.alive) {
      this.deadT += dt;
      if (!this.actions.die) {
        this.fallT = Math.min(0.5, (this.fallT || 0) + dt);
        const t = this.fallT / 0.5;
        const e = 1 - Math.pow(1 - t, 3);
        this.model.rotation.x = -1.48 * e;
        this.model.position.y = -0.05 * e;
      }
      if (this.deadT > 2.2) {
        this.fadeT += dt;
        const o = Math.max(0, 1 - this.fadeT / 1.1);
        for (const m of this.mats) {
          if (!m.transparent) { m.transparent = true; }
          m.opacity = o;
        }
        this.shadow.material.opacity = 0.8 * o;
        if (o <= 0) {
          this.root.visible = false;
          this.shadow.visible = false;
        }
      }
      this.mixer.update(dt);
      this.root.position.y = terrainH(this.pos.x, this.pos.z);
      return;
    }

    // حركة
    const sp = this.speed;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    // فرملة
    const damp = Math.exp(-7 * dt);
    this.vel.x *= damp;
    this.vel.z *= damp;

    // حدود الميدان
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > 78) {
      this.pos.x *= 78 / r;
      this.pos.z *= 78 / r;
    }

    this.root.position.set(this.pos.x, terrainH(this.pos.x, this.pos.z), this.pos.z);
    this.root.rotation.y = this.yaw;
    this.shadow.position.set(this.pos.x, terrainH(this.pos.x, this.pos.z) + 0.03, this.pos.z);

    // حركة/وقوف
    if (this.attackWindup >= 0) {
      this.attackWindup -= dt;
      if (this.attackWindup < 0) this.attackWindup = -1;
    } else if (sp > 0.35) {
      const key = sp > 2.2 ? 'run' : 'walk';
      const base = key === 'run' ? this.runSpeed : this.walkSpeed;
      if (this.currentKey !== key) this.play(key, 0.14);
      if (this.current) this.current.timeScale = Math.min(1.7, Math.max(0.6, sp / base));
    } else {
      if (this.currentKey !== 'idle') this.play('idle', 0.2);
    }

    // فلاش أحمر عند الإصابة
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      const k = this.hitFlash / 0.22;
      for (const m of this.mats) {
        if (m.emissive) {
          m.emissive.setRGB(0.85 * k, 0.06 * k, 0.04 * k);
        }
      }
    } else if (this.hitFlash === 0 && !this._cleared) {
      this._cleared = true;
    }

    this.updateRifle(dt);
    this.updateWeapon(dt);
    this.mixer.update(dt);
  }

  // السلاح الملتقط بيتحرك مع الإيد، لكن اتجاهه ثابت مع جسم اللاعب
  updateWeapon(dt) {
    const w = this.weapon;
    if (!w || !this.handBone) return;
    this.handBone.updateWorldMatrix(true, false);
    this.handBone.getWorldPosition(this._v1);
    this.root.worldToLocal(this._v1);
    const o = w.userData.off || { x: 0, y: 0, z: 0 };
    w.position.set(this._v1.x + o.x, this._v1.y + o.y, this._v1.z + o.z);
  }

  updateRifle(dt) {
    if (!this.rifle) return;
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 6);
    const k = this.recoil / 0.18;
    this.rifle.position.z = 0.03 - k * 0.055;
    this.rifle.position.y = -0.03 + k * 0.012;
    if (this.handBone) {
      // البندقية تفضل أفقية في اتجاه وش الشخصية مهما اتحركت الإيد
      this.handBone.updateWorldMatrix(true, false);
      this.handBone.getWorldQuaternion(this._q1);
      this.root.getWorldQuaternion(this._q2);
      this._tiltEuler.set(-0.10 + k * 0.10, 0.34 * (1 - k), 0);
      this._aimTilt.setFromEuler(this._tiltEuler);
      this._q2.multiply(this._aimTilt);
      if (k > 0) this._q2.multiply(this._q3.setFromEuler(new THREE.Euler(k * 0.5, 0, 0)));
      this._q3.copy(this._q1).invert().multiply(this._q2);
      this.rifle.quaternion.copy(this._q3);
    }
    const flash = this.rifle.userData.flash;
    if (flash) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        flash.visible = true;
        const fk = Math.min(1, Math.max(0, this.flashT / 0.11));
        flash.material.opacity = fk;
        flash.scale.setScalar(0.42 + (1 - fk) * 0.22);
      } else if (flash.visible) {
        flash.visible = false;
      }
    }
  }

  shootFx() {
    this.recoil = 0.18;
    this.flashT = 0.11;
    if (this.rifle && this.rifle.userData.flash) {
      this.rifle.userData.flash.visible = true;
      this.rifle.userData.flash.material.opacity = 1;
    }
  }

  celebrate() {
    if (!this.alive) return;
    this.vel.set(0, 0, 0);
    this.play('celebrate', 0.15);
  }

  dispose() {
    this.scene.remove(this.root);
    this.scene.remove(this.shadow);
    for (const m of this.mats) m.dispose();
    this.shadow.material.dispose();
  }
}

export function shuffle(a) {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
