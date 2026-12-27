// العربية: موديل إجرائي بمادة PBR (دهان معدني + كروم + بلاستيك + زجاج)،
// وتعليق حقيقي بأشعة (Raycast) على حقل ارتفاع الأرض لكل عجلة.
import * as THREE from '../vendor/three.min.js';
import { clamp, lerp, damp, raycastHeightfield, smoothstep } from './util.js';
import { buildCarModel, makePaintMaps } from './car-model.js';

const WHEEL_R = 0.35;
const WHEELBASE = 2.92;
const TRACK_W = 1.52;
const RIDE = 0.07;   // الموديل أصله عند قاع العربية، فالعربية بتقعد على الأرض + ٧ سم
const RAY_UP = 1.7;     // الشعاع بيبدأ من فوق العربية عشان يلاقي الأرض على الكثبان الحادة
const RAY_LEN = 4.2;

export class Car {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.speed = 0;
    this.steer = 0;
    this.steerVis = 0;
    this.velY = 0;
    this.pitch = 0;
    this.roll = 0;
    this.airborne = false;
    this.slip = 0;
    this.nitro = 1;
    this.nitroActive = false;
    this.surface = 'road';
    this.wheelComp = [0, 0, 0, 0];
    this.wheelContacts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.wheelSpin = 0;
    this.impact = 0;
    this.rpm = 0;
    this._up = new THREE.Vector3(0, 1, 0);
    this._tmp = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._build();
  }

  // ---------- الموديل ----------
  _build() {
    this.group = new THREE.Group();
    this.mats = {
      paint: new THREE.MeshStandardMaterial({ color: 0x1d4a8c, metalness: 0.88, roughness: 0.17, envMapIntensity: 1.7 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd8a94a, metalness: 1.0, roughness: 0.17, envMapIntensity: 1.6 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xe6ecf3, metalness: 1.0, roughness: 0.09, envMapIntensity: 1.8 }),
      plastic: new THREE.MeshStandardMaterial({ color: 0x111318, metalness: 0.2, roughness: 0.78, envMapIntensity: 0.7 }),
      carbon: new THREE.MeshStandardMaterial({ color: 0x191d24, metalness: 0.6, roughness: 0.38, envMapIntensity: 1.0 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x08131c, metalness: 0.75, roughness: 0.03, transparent: true, opacity: 0.78, envMapIntensity: 2.2 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0c, metalness: 0.0, roughness: 0.95 }),
      head: new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff0c0, emissiveIntensity: 1.5, metalness: 0.5, roughness: 0.15 }),
      tail: new THREE.MeshStandardMaterial({ color: 0x3a0508, emissive: 0xff2414, emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 }),
      disc: new THREE.MeshStandardMaterial({ color: 0x6b7078, metalness: 0.9, roughness: 0.45 }),
    };
    this.matTail = this.mats.tail;
    const paintMaps = makePaintMaps(1024);
    this.mats.paint.normalMap = paintMaps.normal;
    this.mats.paint.roughnessMap = paintMaps.rough;
    this.mats.paint.normalScale = new THREE.Vector2(0.55, 0.55);
    this.modelHi = buildCarModel(this.mats, 'high');
    this.modelLo = buildCarModel(this.mats, 'low');
    this.group.add(this.modelHi.group);
    this.group.add(this.modelLo.group);
    this.modelLo.group.visible = false;
    this.wheels = this.modelHi.wheels;
    this.detailHigh = true;
    this.scene.add(this.group);
    // مواضع العجل المحلية [x, z]
    this.wheelLocal = [
      [TRACK_W / 2, WHEELBASE / 2],
      [-TRACK_W / 2, WHEELBASE / 2],
      [TRACK_W / 2, -WHEELBASE / 2],
      [-TRACK_W / 2, -WHEELBASE / 2],
    ];
  }

  // تبديل مستوى تفاصيل الموديل (بيتغيّر مع الجودة من غير إعادة تحميل)
  setDetail(hi) {
    if (hi === this.detailHigh) return;
    this.detailHigh = hi;
    this.modelHi.group.visible = hi;
    this.modelLo.group.visible = !hi;
    this.wheels = hi ? this.modelHi.wheels : this.modelLo.wheels;
  }

  reset(x, z, heading) {
    this.pos.set(x, this.terrain.heightAt(x, z) + RIDE, z);
    this.heading = heading;
    this.speed = 0; this.steer = 0; this.steerVis = 0; this.velY = 0;
    this.pitch = 0; this.roll = 0; this.airborne = false; this.slip = 0;
    this.nitro = 1; this.impact = 0; this.wheelSpin = 0;
    this._syncTransform();
  }

  get speedKmh() { return Math.abs(this.speed) * 3.6; }

  update(dt, input) {
    const t = this.terrain;
    const maxSpeed = 47 * (input.nitro && this.nitro > 0.02 ? 1.24 : 1);

    // ---------- التعليق بأشعة: كل عجلة بتقرأ الأرض لوحدها ----------
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    let sumContactY = 0, hitCount = 0;
    let frontY = 0, rearY = 0, leftY = 0, rightY = 0;
    let frontN = 0, rearN = 0, leftN = 0, rightN = 0;
    const up = this._up;
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = this.wheelLocal[i];
      const wx = this.pos.x + lx * cosH + lz * sinH;
      const wz = this.pos.z - lx * sinH + lz * cosH;
      // أصل الشعاع فوق نقطة التعليق، والاتجاه لتحت
      const oy = this.pos.y + RAY_UP;
      const ray = raycastHeightfield(wx, oy, wz, 0, -1, 0, (x, z) => t.heightAt(x, z), RAY_LEN, 16);
      const contactY = ray.hit ? ray.y : oy - RAY_LEN;
      this.wheelContacts[i].set(wx, contactY, wz);
      const restDist = RAY_UP + RIDE + WHEEL_R;      // مسافة الشعاع وقت الراحة
      const comp = clamp(restDist - (oy - contactY), -0.30, 0.34);
      this.wheelComp[i] = damp(this.wheelComp[i], comp, 18, dt);
      if (ray.hit) {
        hitCount++;
        sumContactY += contactY;
        if (lz > 0) { frontY += contactY; frontN++; } else { rearY += contactY; rearN++; }
        if (lx > 0) { rightY += contactY; rightN++; } else { leftY += contactY; leftN++; }
      } else {
        sumContactY += contactY;
      }
    }
    const avgContact = sumContactY / 4;
    const wasAirborne = this.airborne;
    this.airborne = hitCount === 0;

    // ---------- سواقة ----------
    const onRoad = t.onRoad(this.pos.x, this.pos.z);
    const waterDepth = t.heightAt(this.pos.x, this.pos.z) - t.waterY;
    const inWater = waterDepth < 0.25 && Math.hypot(this.pos.x - t.oasis.x, this.pos.z - t.oasis.y) < 46;
    this.surface = inWater ? 'water' : onRoad ? 'road' : 'sand';

    const grip = inWater ? 0.55 : onRoad ? 1.0 : 0.82;
    const drag = inWater ? 5.2 : onRoad ? 0.0009 : 0.0022;

    // ميل الأرض في اتجاه الحركة
    const ahead = 2.0;
    const hAhead = t.heightAt(this.pos.x + sinH * ahead, this.pos.z + cosH * ahead);
    const hHere = t.heightAt(this.pos.x, this.pos.z);
    const slope = (hAhead - hHere) / ahead; // موجب = طلعة

    const throttle = input.brake ? 0 : 1;
    const engine = 10.6 * (1 - Math.min(1, Math.abs(this.speed) / maxSpeed) * 0.82);
    let accel = throttle * engine * grip;
    if (input.nitro && this.nitro > 0.02 && this.speed > 4) {
      accel += 8.5 * grip;
      this.nitroActive = true;
      this.nitro = Math.max(0, this.nitro - dt * 0.34);
    } else {
      this.nitroActive = false;
      this.nitro = Math.min(1, this.nitro + dt * 0.11);
    }
    if (input.brake) accel -= 17 * Math.sign(this.speed || 1) * (Math.abs(this.speed) > 0.5 ? 1 : 0);
    accel -= 9.81 * slope * 0.55 * grip;              // الجاذبية على المنحدر
    accel -= drag * this.speed * Math.abs(this.speed) * 60;
    if (this.airborne) accel *= 0.15;

    this.speed += accel * dt;
    if (this.speed > maxSpeed) this.speed = damp(this.speed, maxSpeed, 3, dt);
    if (this.speed < -8) this.speed = -8;

    // ---------- التوجيه ----------
    const steerLimit = lerp(0.62, 0.20, clamp(Math.abs(this.speed) / 42, 0, 1));
    const targetSteer = clamp(input.steer, -1, 1) * steerLimit;
    this.steer = damp(this.steer, targetSteer, input.steer === 0 ? 6.5 : 11, dt);
    this.steerVis = damp(this.steerVis, this.steer, 14, dt);

    const handbrake = input.brake && Math.abs(this.speed) > 12;
    const yawGain = handbrake ? 1.55 : 1.0;
    const yawRate = (this.speed / WHEELBASE) * Math.tan(this.steer) * grip * yawGain;
    this.heading += yawRate * dt;
    this.slip = damp(this.slip, clamp(yawRate * Math.abs(this.speed) * 0.055, -0.42, 0.42), 8, dt);

    // ---------- الحركة ----------
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    // حدود العالم
    const lim = t.half - 12;
    this.pos.x = clamp(this.pos.x, -lim, lim);
    this.pos.z = clamp(this.pos.z, -lim, lim);

    // ---------- ارتفاع الجسم: نابض-مخمّد على متوسط نقاط التلامس ----------
    let targetY = avgContact + RIDE;
    if (hitCount === 0) {
      targetY = t.heightAt(this.pos.x, this.pos.z) + RIDE;
    }
    const err = targetY - this.pos.y;
    if (this.airborne || this.pos.y > targetY + 0.12) {
      this.velY -= 21.5 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= targetY) {
        const land = Math.abs(this.velY);
        this.pos.y = targetY;
        this.velY = land > 3 ? land * 0.18 : 0;
        if (land > 6) this.impact = Math.min(1, land / 18);
      }
    } else {
      this.velY += (err * 120 - this.velY * 15) * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y < targetY - 0.4) { this.pos.y = targetY - 0.4; this.velY = 0; }
    }

    // ---------- الميل والدحرجة من الأرض + قوى السواقة ----------
    const fY = frontN ? frontY / frontN : avgContact;
    const rY = rearN ? rearY / rearN : avgContact;
    const lY = leftN ? leftY / leftN : avgContact;
    const rYy = rightN ? rightY / rightN : avgContact;
    const terrainPitch = Math.atan2((fY - rY) / 2, WHEELBASE);
    const terrainRoll = Math.atan2((rYy - lY) / 2, TRACK_W);
    const accelPitch = clamp(-accel * 0.006, -0.06, 0.06);
    const latRoll = clamp(-yawRate * Math.abs(this.speed) * 0.0055, -0.09, 0.09);
    this.pitch = damp(this.pitch, terrainPitch + accelPitch, 9, dt);
    this.roll = damp(this.roll, terrainRoll + latRoll, 9, dt);

    // ---------- بصمات العجل في الرمل (تشويه الكثيب) ----------
    if (!this.airborne && Math.abs(this.speed) > 1.2) {
      const strength = clamp(Math.abs(this.speed) / 22, 0.15, 1);
      for (let i = 0; i < 4; i++) {
        const c = this.wheelContacts[i];
        t.stampDeform(c.x, c.z, strength * (onRoad ? 0.55 : 1));
      }
    }

    this.impact = Math.max(0, this.impact - dt * 2.2);
    this.wheelSpin += (this.speed / WHEEL_R) * dt;
    this.rpm = 0.18 + Math.abs(this.speed) / 50 * 0.82;
    this._syncTransform();
  }

  _syncTransform() {
    const g = this.group;
    g.position.copy(this.pos);
    g.rotation.set(0, 0, 0);
    g.rotation.order = 'YXZ';
    g.rotation.y = this.heading + this.slip;
    g.rotation.x = -this.pitch;
    g.rotation.z = this.roll;
    // العجل: موضع من نقاط التلامس + دوران
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const c = this.wheelContacts[i];
      w.position.set(0, 0, 0);
      const lx = this.wheelLocal[i][0], lz = this.wheelLocal[i][1];
      // موضع العجلة في فضاء الجسم: الراحة = -RIDE، والتغيّر محدود بمشوار التعليق
      const relY = c.y + WHEEL_R - this.pos.y;
      const restY = WHEEL_R - RIDE;
      w.position.set(lx, clamp(relY, restY - 0.13, restY + 0.11), lz);
      w.rotation.set(0, 0, 0);
      w.rotation.order = 'YXZ';
      w.rotation.y = i < 2 ? this.steerVis : 0;
      w.rotation.x = this.wheelSpin;
    }
    if (this.matTail) {
      this.matTail.emissiveIntensity = this._braking ? 3.2 : 0.9;
    }
  }

  setBraking(b) { this._braking = b; }
}
