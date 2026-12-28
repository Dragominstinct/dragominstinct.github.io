// العربية: موديل إجرائي بمادة PBR (دهان معدني + كروم + بلاستيك + زجاج)،
// وتعليق حقيقي بأشعة (Raycast) على حقل ارتفاع الأرض لكل عجلة.
import * as THREE from '../vendor/three.min.js';
import { clamp, lerp, damp, raycastHeightfield, smoothstep } from './util.js';
import { buildCarModel, makePaintMaps } from './car-model.js';
import { mergeByMaterial } from './merge.js';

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
    this.modelRoot = new THREE.Group();
    this.group.add(this.modelRoot);
    this.wheels = [];
    this.wheelBase = [];
    this.ready = false;
    this.scene.add(this.group);
    this.wheelLocal = [
      [TRACK_W / 2, WHEELBASE / 2],
      [-TRACK_W / 2, WHEELBASE / 2],
      [TRACK_W / 2, -WHEELBASE / 2],
      [-TRACK_W / 2, -WHEELBASE / 2],
    ];
  }

  // تركيب موديل glTF حقيقي (فيراري ٤٥٨) — نفس الفيزيا، موديل مختلف
  setModel(root) {
    this.modelRoot.clear();
    root.rotation.y = Math.PI;
    const paint = new THREE.MeshPhysicalMaterial({
      color: 0x0f2f5e, metalness: 0.8, roughness: 0.44,
      clearcoat: 0.85, clearcoatRoughness: 0.3, envMapIntensity: 0.7,
    });
    // زجاج الكابينة: معتم (مش شفاف) — الشفافية كانت بتورّي الفرش/القشرة الحمرا
    // من بعيد فبتتحسب «أحمر على السقف». بقى زجاج غامق لامع.
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x0a1118, metalness: 0.2, roughness: 0.04,
      transmission: 0.25, transparent: true, opacity: 0.9, envMapIntensity: 1.7,
    });
    const gold = new THREE.MeshStandardMaterial({ color: 0x7d838c, metalness: 0.9, roughness: 0.34, envMapIntensity: 0.9 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd7dee6, metalness: 1.0, roughness: 0.22, envMapIntensity: 1.05 });
    const body = root.getObjectByName('body');
    if (body) body.material = paint;
    const gl = root.getObjectByName('glass');
    if (gl) gl.material = glass;
    for (const n of ['rim_fl', 'rim_fr', 'rim_rl', 'rim_rr']) {
      const o = root.getObjectByName(n);
      if (o) o.material = gold;
    }
    // مواد الموديل اللي كانت طالعة بيضا (كربون/أرضية/بلاستيك) — تتغمّق
    const carbon = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.5, roughness: 0.34, envMapIntensity: 1.0 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x26262a, metalness: 0.35, roughness: 0.62 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, metalness: 0.1, roughness: 0.92 });
    for (const n of ['carbon_fibre', 'carbon_fibre_trim', 'steering_carbon']) {
      const o = root.getObjectByName(n);
      if (o) o.material = carbon;
    }
    const leather = new THREE.MeshStandardMaterial({ color: 0x241d17, metalness: 0.05, roughness: 0.78 });
    for (const n of ['leather', 'steering_leather', 'steering_trim', 'carpet', 'trim']) {
      const o = root.getObjectByName(n);
      if (o) o.material = leather;
    }
    for (const n of ['plastic_gray', 'interior_dark', 'interior_light', 'grills', 'wipers', 'nuts', 'nuts_1', 'nuts_2', 'nuts_3']) {
      const o = root.getObjectByName(n);
      if (o) o.material = darkMat;
    }
    for (const n of ['trim', 'chrome', 'metal']) {
      const o = root.getObjectByName(n);
      if (o) o.material = chrome;
    }
    // «brakes» في الموديل ده قشرة حمرا مكرّرة فوق الهيكل ومن جوه الكابينة،
    // وبتطلع خطوط حمرا مقطّعة على السقف والزجاج — بنشيلها (الفوانيس من «lights_red»).
    const brakesShell = root.getObjectByName('brakes');
    if (brakesShell) brakesShell.visible = false;
    // أجزاء مقصود إخفاؤها: setDetail مايرجّعهاش تاني (كان بيرجّع «brakes» في
    // كل تغيير جودة، فالقشرة الحمرا المكرّرة كانت بترجع على السقف بعد ثانيتين)
    // الكابينة جوّاها بيتشال خالص: الفرش/القشرة الحمرا كانت بتبان من الزجاج
    // وبتتحسب «أحمر على السقف» من مسافة اللعب — والزجاج نفسه بيفضل مكانه.
    this._hiddenParts = new Set([
      'brakes', 'glass', 'interior_light', 'interior_dark', 'leather', 'trim', 'carpet',
      'steering_carbon', 'steering_leather', 'steering_trim', 'steering_metal',
      'steering_centre', 'steering_red_lights', 'steering_column',
    ]);
    // قشرة الإضاءة الحمرا في الموديل متكرّرة فوق الهيكل بالظبط (z-fighting):
    // كانت بتطلع خطوط حمرا مقطّعة على السقف والزجاج. بنزحزحها لورا (offset موجب)
    // فالهيكل بيكسب دايمًا على الأسطح المكرّرة، والفوانيس الحقيقية (بارزة) بتفضل باينة.
    root.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m && m.name === 'Taillight_Glass') {
        m.polygonOffset = true;
        m.polygonOffsetFactor = 8;
        m.polygonOffsetUnits = 8;
        m.needsUpdate = true;
      }
    });
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    for (const n of this._hiddenParts) {
      const o = root.getObjectByName(n);
      if (o) o.visible = false;
    }
    const wheelNames = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
    this.wheels = [];
    this.wheelBase = [];
    for (const n of wheelNames) {
      const w = root.getObjectByName(n);
      if (w) { this.wheels.push(w); this.wheelBase.push(w.position.clone()); }
    }
    if (this.wheels[0]) {
      const box = new THREE.Box3().setFromObject(this.wheels[0]);
      const size = new THREE.Vector3();
      box.getSize(size);
      this.wheelRadius = Math.max(size.y, size.z) / 2;
    }
    // الدمج التجريبي للميشات اتفك: كان بيلخبط مكان جزء من جسم العربية
    // (شريحة طايرة فوق السقف). العربية بتترسم ميشاتها الأصلية لحد ما نلاقي دمج آمن.
    this.modelRoot.add(root);
    this.root = root;
    this.ready = true;
    this.setDetail(this.detailHigh !== false);
  }

  // إخفاء الأجزاء الداخلية في المستويات الواطية + ظل مبسّط بدل ظل حقيقي
  setDetail(hi) {
    this.detailHigh = hi;
    if (!this.root) return;
    // الداخلية تفضل ظاهرة في كل المستويات: إخفاؤها كان بيكشف قشرة حمرا مكرّرة
    // جوه الكابينة (شكلها كان بيبان كخطوط حمرا مقطّعة). التوفير بقى في الظل بس.
    const hidden = this._hiddenParts || new Set();
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.visible = !hidden.has(o.name);
      o.castShadow = hi;
    });
    if (!this.blob) this._makeBlobShadow();
  }

  _makeBlobShadow() {
    const s = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: 1,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(2.9, 5.2, 1);
    m.position.set(0, -RIDE + 0.04, 0.1);
    m.renderOrder = 2;
    this.blob = m;
    this.blob.renderOrder = 1;
    this.scene.add(m);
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
    if (hitCount === 0) this.airborne = true;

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
    const above = -err;
    const gvy = this._prevTargetY === undefined ? 0 : (targetY - this._prevTargetY) / Math.max(dt, 1e-4);
    this._prevTargetY = targetY;
    // فوق الأرض أكتر من ٦ سم = في الهوا (قفزة أو منحدر)
    if (above > 0.06) {
      if (!wasAirborne && hitCount > 0) {
        this.velY = Math.max(this.velY, clamp(this._climb || 0, 0, 9) * 0.85);
      }
      this.airborne = true;
    }
    this._climb = damp(this._climb || 0, gvy, 9, dt);
    if (this.airborne || above > 0.02) {
      // جاذبية بس من غير نابض — قوس قفزة حقيقي
      this.velY -= 21.5 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= targetY) {
        const land = Math.abs(this.velY);
        this.pos.y = targetY;
        this.velY = land > 3 ? land * 0.18 : 0;
        if (land > 6) this.impact = Math.min(1, land / 18);
        this.airborne = false;
      }
    } else {
      this.velY += (err * 120 - this.velY * 15) * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y < targetY - 0.4) { this.pos.y = targetY - 0.4; this.velY = 0; }
    }

    // ---------- ظل ناعم على الأرض (بيبان لما العربية تطير) ----------
    if (!this.blob && this.scene) this._makeBlobShadow();
    if (this.blob) {
      const gy = t.heightAt(this.pos.x, this.pos.z);
      this.blob.position.set(this.pos.x, gy + 0.14, this.pos.z);
      this.blob.rotation.set(-Math.PI / 2, 0, this.heading);
      const h = Math.max(0, this.pos.y - RIDE - gy);
      this.blob.material.opacity = clamp(1 - h / 10, 0.42, 1) * 0.92;
      const sc = 1 + h * 0.10;
      this.blob.scale.set(2.9 * sc, 5.2 * sc, 1);
    }

    // ---------- الميل والدحرجة من الأرض + قوى السواقة ----------
    const fY = frontN ? frontY / frontN : avgContact;
    const rY = rearN ? rearY / rearN : avgContact;
    const lY = leftN ? leftY / leftN : avgContact;
    const rYy = rightN ? rightY / rightN : avgContact;
    const terrainPitch = Math.atan2((fY - rY) / 2, WHEELBASE);
    const terrainRoll = Math.atan2((rYy - lY) / 2, TRACK_W);
    const accelPitch = clamp(-accel * 0.0075, -0.075, 0.075);
    const latRoll = clamp(-yawRate * Math.abs(this.speed) * 0.0092, -0.155, 0.155);
    this.pitch = damp(this.pitch, terrainPitch + accelPitch, 8, dt);
    this.roll = damp(this.roll, terrainRoll + latRoll, 7.2, dt);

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
      const base = this.wheelBase[i];
      if (base) {
        const r = this.wheelRadius || 0.34;
        const want = (c.y + r) - this.pos.y;
        const dy = clamp(want - base.y, -0.13, 0.13);
        w.position.set(base.x, base.y + dy, base.z);
      }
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
