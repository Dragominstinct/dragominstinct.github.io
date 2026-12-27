// العقرب: ٨ رجلين بحلّ عكسي حقيقي (Inverse Kinematics) — كل رِجل بتتحل بقانون
// الجيوب على مفصلين، والرجل بتثبت على الرمل وتتخطّى لما الجسم يتحرك.
import * as THREE from '../vendor/three.min.js';
import { clamp, lerp, mulberry32 } from './util.js';

const L1 = 0.62;   // الفخذ
const L2 = 0.78;   // الساق

function boneMesh(len, radius, mat) {
  const g = new THREE.CylinderGeometry(radius * 0.78, radius, len, 6, 1);
  g.translate(0, len / 2, 0);      // الأصل عند أول العظمة، الطول على +Y
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

// حلّ مفصلين: بيرجع موضع الركبة واتجاه العظمتين
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
function solveTwoBone(hip, target, l1, l2, kneeOut, upHint = _up) {
  const dir = _v1.copy(target).sub(hip);
  let d = dir.length();
  const maxD = l1 + l2 - 0.001;
  const minD = Math.abs(l1 - l2) + 0.001;
  if (d > maxD) { dir.multiplyScalar(maxD / d); d = maxD; }
  if (d < minD) { dir.multiplyScalar(minD / (d || 1e-5)); d = minD; }
  dir.normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  // عمودي على اتجاه الهدف، في المستوى اللي فيه upHint
  const perp = _v2.copy(upHint).sub(dir.clone().multiplyScalar(upHint.dot(dir)));
  if (perp.lengthSq() < 1e-6) perp.set(0, 0, 1);
  perp.normalize();
  kneeOut.copy(hip).addScaledVector(dir, l1 * cosA).addScaledVector(perp, l1 * sinA);
  return { dir, d };
}

export class Scorpion {
  constructor(scene, terrain, x, z, scale = 1) {
    this.scene = scene;
    this.terrain = terrain;
    this.scale = scale;
    this.home = new THREE.Vector3(x, terrain.heightAt(x, z), z);
    this.pos = this.home.clone();
    this.heading = Math.random() * Math.PI * 2;
    this.vel = 0;
    this.time = Math.random() * 10;
    this.alert = 0;
    this.rnd = mulberry32(Math.floor(x * 13 + z * 7) + 5);
    this.legs = [];
    this.tmp = new THREE.Vector3();

    const shell = new THREE.MeshStandardMaterial({ color: 0x1d1410, roughness: 0.52, metalness: 0.35 });
    const shell2 = new THREE.MeshStandardMaterial({ color: 0x33231a, roughness: 0.6, metalness: 0.25 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xd8a94a, emissive: 0x8a5a12, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.35 });
    this.mats = { shell, shell2, glow };

    this.group = new THREE.Group();
    this.group.scale.setScalar(scale);
    scene.add(this.group);

    // الجسم: رأس-صدر + بطن
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 7), shell);
    body.scale.set(1, 0.55, 1.25);
    this.group.add(body);
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.34, 9, 6), shell2);
    abdomen.position.set(0, 0.02, -0.55);
    abdomen.scale.set(1, 0.6, 1.5);
    this.group.add(abdomen);
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), glow);
    carapace.position.set(0, 0.13, 0.16);
    carapace.scale.set(1, 0.5, 1);
    this.group.add(carapace);

    // الذيل: سلسلة مفاصل + إبرة
    this.tail = [];
    let parent = this.group;
    let anchor = new THREE.Vector3(0, 0.08, -0.72);
    for (let i = 0; i < 4; i++) {
      const seg = boneMesh(0.34 - i * 0.03, 0.10 - i * 0.012, i % 2 ? shell2 : shell);
      seg.position.copy(anchor);
      parent.add(seg);
      this.tail.push(seg);
      anchor = new THREE.Vector3(0, 0.34 - i * 0.03, 0);
      parent = seg;
    }
    const sting = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 6), glow);
    sting.position.set(0, 0.3, 0);
    sting.rotation.x = 0.5;
    parent.add(sting);

    // الكلابات
    this.claws = [];
    for (const s of [-1, 1]) {
      const arm = boneMesh(0.36, 0.07, shell);
      arm.position.set(s * 0.2, 0.04, 0.42);
      arm.rotation.z = -s * 0.9;
      this.group.add(arm);
      const claw = new THREE.Group();
      claw.position.set(s * 0.34, 0, 0.36);
      const upper = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glow);
      upper.scale.set(1.5, 0.6, 1);
      claw.add(upper);
      const pincerA = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 5), shell);
      pincerA.position.set(s * 0.1, 0, 0.16);
      pincerA.rotation.set(0.3, 0, -s * 1.35);
      claw.add(pincerA);
      const pincerB = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 5), shell);
      pincerB.position.set(-s * 0.1, 0, 0.16);
      pincerB.rotation.set(-0.3, 0, s * 1.35);
      claw.add(pincerB);
      this.group.add(claw);
      this.claws.push({ root: claw, a: pincerA, b: pincerB, side: s });
    }

    // الرجلين: ٤ على كل ناحية
    const hips = [
      [0.30, 0.0, 0.30], [0.34, 0.0, 0.08], [0.34, 0.0, -0.14], [0.28, 0.0, -0.34],
    ];
    let idx = 0;
    for (const s of [-1, 1]) {
      for (const h of hips) {
        const hip = new THREE.Vector3(s * h[0], h[1], h[2]);
        const femur = boneMesh(L1, 0.055, shell);
        const tibia = boneMesh(L2, 0.042, shell2);
        this.group.add(femur, tibia);
        // موضع القدم الابتدائي على الأرض
        const rest = new THREE.Vector3(
          this.pos.x + s * (0.95 + Math.abs(h[2]) * 0.5),
          this.pos.y,
          this.pos.z + h[2] * 1.9,
        );
        this.legs.push({
          hip, femur, tibia, side: s,
          foot: rest.clone(),
          target: rest.clone(),
          swing: 0,
          phase: (idx % 2) * Math.PI + (idx > 3 ? 1.1 : 0),
          swingDur: 0.16 + this.rnd() * 0.06,
        });
        idx++;
      }
    }
    this._updateBody(0);
  }

  get bodyWorld() { return this.pos; }

  _updateBody(dt) {
    const g = this.group;
    g.position.copy(this.pos);
    g.rotation.y = this.heading;
    // ميل بسيط على الأرض
    const n = this.terrain.normalAt(this.pos.x, this.pos.z, this.tmp);
    const tilt = clamp(n.x * 0.5, -0.4, 0.4);
    g.rotation.z = tilt;
  }

  update(dt, car) {
    this.time += dt;
    // حركة: بيهرب من العربية لو قربت
    const dx = this.pos.x - car.pos.x;
    const dz = this.pos.z - car.pos.z;
    const distCar = Math.hypot(dx, dz);
    let desiredSpeed = 0.35;
    if (distCar < 16) {
      this.alert = Math.min(1, this.alert + dt * 2.2);
      desiredSpeed = 2.6;
      const away = Math.atan2(dx, dz);
      this.heading = lerp(this.heading, away, 1 - Math.exp(-3.2 * dt));
    } else {
      this.alert = Math.max(0, this.alert - dt * 0.8);
      // تمايل حوالين البيت
      const toHome = Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z);
      const wander = Math.sin(this.time * 0.6) * 1.5;
      this.heading = lerp(this.heading, toHome + wander, 1 - Math.exp(-0.7 * dt));
      if (Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) < 3) desiredSpeed = 0.15;
    }
    this.vel = lerp(this.vel, desiredSpeed, 1 - Math.exp(-4 * dt));
    this.pos.x += Math.sin(this.heading) * this.vel * dt;
    this.pos.z += Math.cos(this.heading) * this.vel * dt;
    this.pos.y = this.terrain.heightAt(this.pos.x, this.pos.z) + 0.30;
    this._updateBody(dt);

    // ---------- IK لكل رِجل ----------
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    for (const leg of this.legs) {
      // موضع الورك في العالم
      const hx = this.pos.x + (leg.hip.x * cosH + leg.hip.z * sinH) * this.scale;
      const hz = this.pos.z + (-leg.hip.x * sinH + leg.hip.z * cosH) * this.scale;
      const hy = this.pos.y + leg.hip.y * this.scale;
      // الهدف: خطوة للأمام مع الحركة
      const stride = 0.55;
      const gait = Math.sin(this.time * (2.2 + this.vel * 2.4) + leg.phase);
      const tx = hx + leg.side * (0.85 * this.scale) + Math.sin(this.heading) * gait * stride * this.scale;
      const tz = hz + leg.hip.z * 1.5 * this.scale + Math.cos(this.heading) * gait * stride * this.scale;
      const ty = this.terrain.heightAt(tx, tz) + 0.02;
      leg.target.set(tx, ty, tz);
      // الرجل بترفع وقت التبديل
      const swingPhase = Math.max(0, gait) * 0.28;
      leg.foot.lerp(leg.target, 1 - Math.exp(-16 * dt));
      const footY = Math.max(leg.foot.y, ty) + swingPhase * this.scale;

      const hipW = new THREE.Vector3(hx, hy, hz);
      const targetW = new THREE.Vector3(leg.foot.x, footY, leg.foot.z);
      const knee = new THREE.Vector3();
      const { dir } = solveTwoBone(hipW, targetW, L1 * this.scale, L2 * this.scale, knee);
      // العظام بتترسم محليّة جوه مجموعة العقرب، فنحوّل للفضاء المحلي
      this._placeBone(leg.femur, hipW, knee);
      this._placeBone(leg.tibia, knee, targetW);
    }

    // الذيل بيتلوى + الكلابات بتفتح وتقفل لما العربية تقرب
    const curl = 0.35 + this.alert * 0.75;
    for (let i = 0; i < this.tail.length; i++) {
      const seg = this.tail[i];
      seg.rotation.x = -curl * (0.5 + i * 0.16) + Math.sin(this.time * 2.4 + i) * 0.06;
    }
    const open = 0.35 + Math.sin(this.time * (3 + this.alert * 8)) * (0.15 + this.alert * 0.35);
    for (const c of this.claws) {
      c.a.rotation.z = -c.side * (1.35 - open * 0.7);
      c.b.rotation.z = c.side * (1.35 - open * 0.7);
      c.root.rotation.x = -0.2 + this.alert * 0.25;
    }
  }

  // تحويل موضعين في العالم لموضع/اتجاه عظمة داخل مجموعة العقرب
  _placeBone(bone, from, to) {
    const localFrom = this.group.worldToLocal(from.clone());
    const localTo = this.group.worldToLocal(to.clone());
    const dir = localTo.clone().sub(localFrom);
    const len = dir.length() || 1e-5;
    dir.normalize();
    bone.position.copy(localFrom);
    bone.quaternion.setFromUnitVectors(_up, dir);
    const baseLen = bone.userData.baseLen || (bone.userData.baseLen = bone.geometry.parameters.height);
    bone.scale.set(1, len / baseLen, 1);
  }

  reset(x, z) {
    this.home.set(x, this.terrain.heightAt(x, z), z);
    this.pos.copy(this.home);
    this.pos.y += 0.3;
    this.alert = 0;
    this.vel = 0;
    for (const leg of this.legs) {
      leg.foot.set(this.pos.x + leg.side * 0.9, this.pos.y, this.pos.z + leg.hip.z * 1.6);
    }
  }
}
