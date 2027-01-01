import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from './vendor/jsm/utils/SkeletonUtils.js';
import { terrainH } from './world.js';
import { makeRifle } from './rifle.js';
import { Rig } from './rig.js';

const loader = new GLTFLoader();
const cache = new Map();

// موديلات حمو مش بنفس مقياس شخصيات الباك — بنظبط طولها هنا
const FIXED_HEIGHT = { 'truffle_man.glb': 1.55, 'malfoy.glb': 1.68 };

// سوكت السلاح: مكان ثابت في مساحة جسم الشخصية (مش محسوب رياضي كل فريم)
// pos: [يمين, فوق, قدام] — rot: [pitch, yaw, roll]
const _AXIS_X = new THREE.Vector3(1, 0, 0);
const _AXIS_Y = new THREE.Vector3(0, 1, 0);
const _AXIS_Z = new THREE.Vector3(0, 0, 1);
const GUN_SOCKET = {
  'truffle_man.glb': { pos: [0.16, 1.02, 0.30], rot: [-0.05, 0.06, 0], s: 1.0 },
  'malfoy.glb':      { pos: [0.18, 1.22, 0.24], rot: [-0.05, 0.06, 0], s: 1.0 },
  default:           { pos: [0.19, 1.22, 0.20], rot: [-0.05, 0.08, 0], s: 1.0 },
};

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

const shadowGeo = new THREE.PlaneGeometry(1.95, 1.95);
shadowGeo.rotateX(-Math.PI / 2);

let nextId = 1;

export class Fighter {
  constructor({ file, gltf, isPlayer, shadowTex, scene, name, tint }) {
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
        o.castShadow = true;
        if (Array.isArray(o.material)) {
          o.material = o.material.map((m) => m.clone());
          o.material.forEach((m) => this.mats.push(m));
        } else {
          o.material = o.material.clone();
          this.mats.push(o.material);
        }
      }
    });
    if (tint) {
      for (const m of this.mats) {
        if (m.color) m.color.offsetHSL(tint, 0.06, 0.02);
      }
    }
    this.model = model;
    this.baseModelY = model ? model.position.y : 0;
    model.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(model);
    this.height = Math.max(0.9, bb.max.y - bb.min.y);
    this.root = new THREE.Group();
    this.root.add(model);
    const box = new THREE.Box3().setFromObject(model);
    this.height = Math.max(0.9, box.max.y - box.min.y);
    scene.add(this.root);
    try {
      this.rig = new Rig(model);
      if (window.__rigs) window.__rigs[file] = this.rig.report();
    } catch (e) { this.rig = null; console.warn('rig fail', file, e && e.message); }
    // سيف اللاعب (مرئي في وضع السيف)
    if (isPlayer) {
      const sword = new THREE.Group();
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.85, roughness: 0.3 });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.022, 0.78), bladeMat);
      blade.position.z = 0.46;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), new THREE.MeshStandardMaterial({ color: 0x9a7a30, metalness: 0.7, roughness: 0.45 }));
      guard.position.z = 0.10;
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.95 }));
      grip.rotation.x = Math.PI / 2; grip.position.z = -0.02;
      sword.add(blade, guard, grip);
      sword.visible = false;
      this.cubeSword = sword;
      sword.userData.rot = { x: 0.1, y: 0, z: -0.55 };
      sword.userData.off = { x: 0.34, y: 0.06, z: 0.1 };
      this.root.add(sword);
      this.swordMesh = sword;
    }


    // ظل بيضاوي تحت الشخصية
    this.shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.95 })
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
    // موديلات من غير كليبات (زي truffle_man و malfoy): حركة إجرائية
    this.rigless = !this.actions.walk && !this.actions.run;
    this.armL = null; this.armR = null;
    if (this.rigless) {
      const findBone = (re) => { let hit = null; this.model.traverse((o) => { if (!hit && o.isBone && re.test(o.name)) hit = o; }); return hit; };
      this.armL = findBone(/(left[_. ]?shoulder|shoulder[_. ]?l|arm1[_. ]?l|left[_. ]?arm)/i);
      this.armR = findBone(/(right[_. ]?shoulder|shoulder[_. ]?r|arm1[_. ]?r|right[_. ]?arm)/i);
      // نزّل الدراعات جنب الجسم: دوّر عظمة الكتف عالميًا لحد ما الدراع يبقى لتحت
      const dropArm = (bone) => {
        if (!bone) return null;
        bone.updateWorldMatrix(true, true);
        const p0 = new THREE.Vector3(); bone.getWorldPosition(p0);
        let far = null, fd = 0;
        bone.traverse((o) => {
          if (o === bone || !o.isBone) return;
          const q = new THREE.Vector3(); o.getWorldPosition(q);
          const d = q.distanceTo(p0);
          if (d > fd) { fd = d; far = q; }
        });
        if (!far || fd < 0.05) return bone.quaternion.clone();
        const dir = far.sub(p0).normalize();
        const target = new THREE.Vector3(0, -1, 0.12).normalize();
        const axis = new THREE.Vector3().crossVectors(dir, target);
        if (axis.length() < 1e-4) return bone.quaternion.clone();
        axis.normalize();
        const ang = Math.acos(Math.max(-1, Math.min(1, dir.dot(target))));
        bone.rotateOnWorldAxis(axis, ang * 0.92);
        return bone.quaternion.clone();
      };
      this.armBaseL = dropArm(this.armL);
      this.armBaseR = dropArm(this.armR);
    }
    this.gait = 0; this.bobY = 0; this.leanX = 0; this.swayZ = 0;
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
      if (o.isBone && !this.handBone && /^(Mao_D|Hand_R|Right_wrist|Hand_R_024)$/i.test(o.name)) this.handBone = o;
    });
    if (!this.handBone) {
      model.traverse((o) => {
        if (o.isBone && /mao|hand|wrist/i.test(o.name)) this.handBone = this.handBone || o;
      });
    }
    this.rifle = makeRifle(0.85);
    this.recoil = 0;
    this.swingT = 0;
    this.swingDur = 0.26;
    // السلاح على سوكت ثابت في جسم الشخصية — بيبان من ورا ومن قدام ومش بيختفي جوه الجسم
    this.socket = GUN_SOCKET[file] || GUN_SOCKET.default;
    this.root.add(this.rifle);
    this.rifle.position.set(this.socket.pos[0], this.socket.pos[1], this.socket.pos[2]);
    this.rifle.rotation.set(this.socket.rot[0], this.socket.rot[1], this.socket.rot[2]);
    this.rifle.scale.setScalar(this.socket.s || 1);
    this._q1 = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._q3 = new THREE.Quaternion();
    this._v1 = new THREE.Vector3();
    this._aimTilt = new THREE.Quaternion();
    this._tiltEuler = new THREE.Euler(-0.10, 0.34, 0);
    this._q4 = new THREE.Quaternion();
    // مزامنة سرعة المشي مع طول الحركة
    this.walkSpeed = 2.2;
    this.runSpeed = 4.6;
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
    if (this.mode === 'sword') { this.swingDur = 0.28; this.swingT = this.swingDur; }
    this.play('attack', 0.07, true, 1.9);
    return true;
  }

  takeDamage(amount, fromPos, kb) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.hitFlash = 0.11;
    this.hitFirst = true;
    this.flinchT = 0.2;
    if (fromPos) {
      const dx = this.pos.x - fromPos.x, dz = this.pos.z - fromPos.z;
      const d = Math.hypot(dx, dz) || 1;
      const imp = (kb != null ? kb : 0.3) * 7;   // المسافة بالمتر × معامل التخميد
      this.vel.x += (dx / d) * imp;
      this.vel.z += (dz / d) * imp;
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
    // لف ناعم للكل (اللاعب والذكاء الاصطناعي)
    if (this.visYaw === undefined) this.visYaw = this.yaw;
    let dyaw = ((this.yaw - this.visYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.visYaw += dyaw * Math.min(1, 13 * dt);
    this.root.rotation.y = this.visYaw;

    // حركة إجرائية للموديلات اللي مالهاش كليبات: بوب + ميل + تمايل
    if (this.rigless && this.model && !(this.rig && this.rig.ok)) {
      const moving = sp > 0.35;
      const amp = moving ? Math.min(1, sp / 3.4) : 0;
      this.gait += dt * (3.2 + sp * 2.6);
      const bobTarget = moving ? Math.abs(Math.sin(this.gait * 2)) * 0.075 * amp : 0;
      const leanTarget = moving ? -0.05 - 0.16 * Math.min(1, sp / 4.4) : 0;
      const swayTarget = moving ? Math.sin(this.gait * 2) * 0.075 * amp : 0;
      const k1 = Math.min(1, dt * 16), k2 = Math.min(1, dt * 9), k3 = Math.min(1, dt * 10);
      this.bobY += (bobTarget - this.bobY) * k1;
      this.leanX += (leanTarget - this.leanX) * k2;
      this.swayZ += (swayTarget - this.swayZ) * k3;
      this.model.position.y = this.baseModelY + this.bobY;
      this.model.rotation.x = this.leanX;
      this.model.rotation.z = this.swayZ;
      // تأرجح الدراعات مع الخطوة
      const sw = Math.sin(this.gait * 2) * 0.5 * amp;
      // الدراعات بتنزل جنب الجسم: دوران حوالين محور الجسم الأمامي
      this._fwd = this._fwd || new THREE.Vector3();
      this._rgt = this._rgt || new THREE.Vector3();
      this._fwd.set(Math.sin(this.visYaw), 0, Math.cos(this.visYaw));
      this._rgt.set(Math.cos(this.visYaw), 0, -Math.sin(this.visYaw));
      if (this.armL && this.armBaseL) {
        this.armL.quaternion.copy(this.armBaseL);
        this.armL.rotateOnWorldAxis(this._rgt, sw);
      }
      if (this.armR && this.armBaseR) {
        this.armR.quaternion.copy(this.armBaseR);
        this.armR.rotateOnWorldAxis(this._rgt, -sw);
      }
    }

    // ارتداد الجسم لورا لحظة الإصابة
    if (this.flinchT > 0) {
      this.flinchT = Math.max(0, this.flinchT - dt);
      const fk = this.flinchT / 0.2;
      const baseX = this.rigless ? this.leanX : 0;
      if (this.model) this.model.rotation.x = baseX + 0.42 * fk;
    }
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
      const k = this.hitFlash / 0.11;
      const a = this.hitFirst ? 1 : k * k;   // أول فريم كامل، بعدها تنازل تربيعي
      this.hitFirst = false;
      for (const m of this.mats) {
        if (m.emissive) m.emissive.setRGB(0.19 * a, 0.012 * a, 0.01 * a);
      }
    } else if (this.hitFlash === 0 && !this._cleared) {
      this._cleared = true;
      for (const m of this.mats) if (m.emissive) m.emissive.setRGB(0, 0, 0);
    }

    this.updateRifle(dt);
    this.updateWeapon(dt);
    if (this.rig && this.rig.ok) {
      this.rig.update(dt, {
        speed: sp,
        aiming: !!this.aiming,
        ads: !!this.ads,
        shootT: this.recoil > 0 ? this.recoil : 0,
        hitT: this.flinchT || 0,
        dead: !this.alive,
      });
    }
    this.mixer.update(dt);
    if (this.rig && this.rig.bones && this.rig.bones.uaR) {
      // IK: الإيد اليمين على المقبض والشمال على مقدمة السلاح (نقاط في مساحة الجسم)
      const b = this.socket || GUN_SOCKET.default;
      const aimK = this.adsMode ? 1 : (this.aiming ? 0.35 : 0);
      const gx = b.pos[0] * (1 - 0.42 * aimK);
      const gy = b.pos[1] + 0.08 * aimK;
      const gz = b.pos[2];
      if (this.mode === 'sword' && this.swordHands) {
        this.rig.ikHands(this.swordHands.r, this.swordHands.l);
      } else {
        this.rig.ikHands(
          new THREE.Vector3(gx, gy, gz),
          new THREE.Vector3(gx * 0.40, gy + 0.03, gz + 0.34)
        );
      }
    }
  }

  // السلاح الملتقط بيتحرك مع الإيد، لكن اتجاهه ثابت مع جسم اللاعب
  updateWeapon(dt) {
    if (this.cubeSword && this.weapon) this.cubeSword.visible = false;
    if (this.mode === 'sword' && this.weapon && this.weapon.isGroup) {
      // السيف بيتشال على الجنب، النصل لتحت-قدام، والإيدين على المقبض
      const sw = this.weapon;
      sw.visible = true;
      if (this.rifle) this.rifle.visible = false;
      // المقبض على جنب الإيد اليمين (متقاس من كتف اليمين)، والنصل لتحت-قدام ٤٥°
      const grip = this._swGrip || (this._swGrip = new THREE.Vector3());
      const sh = this._swSh || (this._swSh = new THREE.Vector3());
      if (this.rig && this.rig.bones && this.rig.bones.uaR) {
        this.rig.bones.uaR.getWorldPosition(sh);
        this.root.worldToLocal(sh);
      } else sh.set(-0.18, 1.38, 0);
      grip.set(sh.x * 0.75, sh.y - 0.15, sh.z + 0.30);
      const dir = this._swDir || (this._swDir = new THREE.Vector3());
      dir.set(Math.sign(sh.x || -1) * 0.80, -0.52, 0.30).normalize();
      if (this._swDirOv) dir.set(this._swDirOv[0], this._swDirOv[1], this._swDirOv[2]).normalize();
      if (this.swingT > 0) {
        const k = 1 - this.swingT / this.swingDur;
        const pitch = -1.15 + k * 2.15;                  // من فوق لتحت
        dir.set(Math.sign(sh.x || -1) * 0.30, 0, 1).normalize().applyAxisAngle(_AXIS_X, pitch);
        dir.applyAxisAngle(_AXIS_Y, 0.30 - k * 0.60);
        dir.normalize();
        grip.y += Math.sin(k * Math.PI) * 0.34;          // الإيد بتطلع مع الضربة
        grip.z += Math.sin(k * Math.PI) * 0.12;
      }
      sw.position.copy(grip);
      // الوش العريض في مستوى عمودي على اتجاه نظر اللاعب: normal الوش = forward (Z المحلي)
      const nrm = this._swN || (this._swN = new THREE.Vector3());
      nrm.set(0, 0, 1).addScaledVector(dir, -dir.z);
      if (nrm.lengthSq() < 1e-4) nrm.set(0, 0, 1);
      nrm.normalize();
      const wax = this._swW || (this._swW = new THREE.Vector3());
      wax.crossVectors(nrm, dir).normalize();
      if (this._swM) this._swM.makeBasis(wax, nrm, dir);
      else this._swM = new THREE.Matrix4().makeBasis(wax, nrm, dir);
      sw.quaternion.setFromRotationMatrix(this._swM);
      this.swordHands = {
        r: grip.clone(),
        l: grip.clone().addScaledVector(dir, 0.17),
      };
      return;
    }
    if (this.mode !== 'sword' && this.weapon && this.weapon.isGroup) this.weapon.visible = false;
    if (this.rifle && this.mode !== 'sword') this.rifle.visible = true;
    const w = this.mode === 'sword' ? (this.weapon || this.swordMesh) : this.weapon;
    if (!w || !this.handBone) return;
    this.handBone.updateWorldMatrix(true, false);
    this.handBone.getWorldPosition(this._v1);
    this.root.worldToLocal(this._v1);
    const o = w.userData.off || { x: 0, y: 0, z: 0 };
    w.position.set(this._v1.x + o.x, this._v1.y + o.y, this._v1.z + o.z);
    // سوينج: السيف يمسح قوس قدام اللاعب
    const b = w.userData.rot || { x: 0, y: 0, z: 0 };
    let sy = 0, sx = 0, sz = 0;
    if (this.swingT > 0) {
      this.swingT = Math.max(0, this.swingT - dt);
      const k = 1 - this.swingT / this.swingDur;
      const a = Math.sin(k * Math.PI);
      sy = (-1.05 + k * 2.1);
      sx = -0.55 * a;
      sz = 0.35 * a;
    }
    w.rotation.set(b.x + sx, b.y + sy, b.z + sz);
  }

  updateRifle(dt) {
    if (!this.rifle) return;
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 6);
    const k = this.recoil / 0.18;
    const b = this.socket || GUN_SOCKET.default;
    // تصويب: البندقية تطلع على الكتف وتتقرب من نص الجسم
    const aimK = this.adsMode ? 1 : (this.aiming ? 0.35 : 0);
    this.rifle.position.set(
      b.pos[0] * (1 - 0.45 * aimK),
      b.pos[1] + 0.10 * aimK - k * 0.012,
      b.pos[2] - k * 0.06
    );
    this.rifle.rotation.set(b.rot[0] + k * 0.16, b.rot[1] * (1 - 0.7 * aimK), b.rot[2]);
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
