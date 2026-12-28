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
const MAX_ENGINE = 11.5;   // قوة الموتور (م/ث²)
const MAX_PITCH = 0.62;    // أقصى ميل مقدمة/مؤخرة (~٣٥°)
const MAX_ROLL = 0.45;     // أقصى ميل جانبي (~٢٦°)
const MAX_CLIMB = 0.62;    // أقصى زاوية تسلّق (~٣٥°)
const MAX_STEER = 0.58;    // أقصى زاوية دركسون
const MAX_LAT_ACC = 11;    // أقصى تسارع جانبي (م/ث²) — بتحكم اتساع اللف مع السرعة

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
    this.throttle = 0;
    this.brakeHold = 0;
    this.pitchBody = 0;
    this.rollBody = 0;
    this.landShake = 0;
    this._n = new THREE.Vector3();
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
    this.throttle = 0; this.brakeHold = 0; this.pitchBody = 0; this.rollBody = 0; this.landShake = 0;
    this._syncTransform();
  }

  get speedKmh() { return Math.abs(this.speed) * 3.6; }

  update(dt, input) {
    const t = this.terrain;
    dt = Math.min(dt, 0.05);
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    const fx = sinH, fz = cosH;                 // اتجاه المقدمة
    const rx = cosH, rz = -sinH;                // اتجاه اليمين

    // ---------- ١) التعليق: كل عجلة تقرأ الأرض لوحدها ----------
    let sumY = 0;
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = this.wheelLocal[i];
      const wx = this.pos.x + lx * cosH + lz * sinH;
      const wz = this.pos.z - lx * sinH + lz * cosH;
      const groundY = t.heightAt(wx, wz);
      const oy = Math.max(this.pos.y, groundY) + RAY_UP;
      const ray = raycastHeightfield(wx, oy, wz, 0, -1, 0, (x, z) => t.heightAt(x, z), RAY_LEN, 16);
      // لو الشعاع ما لقاش الأرض: نستخدم ارتفاع الأرض تحت العجلة نفسها
      // (قبل كده كان بيرجّع «٤ متر تحت العربية» فالميل يتجنّن)
      const contactY = ray.hit ? ray.y : groundY;
      this.wheelContacts[i].set(wx, contactY, wz);
      const restDist = RAY_UP + RIDE + WHEEL_R;
      this.wheelComp[i] = damp(this.wheelComp[i], clamp(restDist - (oy - contactY), -0.22, 0.26), 18, dt);
      sumY += contactY;
    }
    const avgContact = sumY / 4;

    // ---------- ٢) الميل من normal الأرض الحقيقي (مش من ارتفاعات ممكن تكون غلط) ----------
    const n = t.normalAt(this.pos.x, this.pos.z, this._n);
    const slopeUp = clamp(-(n.x * fx + n.z * fz), -1, 1);     // جيب زاوية الصعود في اتجاه الحركة
    const pitchT = clamp(Math.asin(slopeUp), -MAX_PITCH, MAX_PITCH);
    const rollT = clamp(-Math.asin(clamp(n.x * rx + n.z * rz, -1, 1)), -MAX_ROLL, MAX_ROLL);
    this.pitch = damp(this.pitch, pitchT, 9, dt);
    this.roll = damp(this.roll, rollT, 9, dt);

    // ---------- ٣) الأرض اللي تحتها ----------
    const onRoad = t.onRoad(this.pos.x, this.pos.z);
    const waterDepth = t.heightAt(this.pos.x, this.pos.z) - t.waterY;
    const inWater = waterDepth < 0.25 && Math.hypot(this.pos.x - t.oasis.x, this.pos.z - t.oasis.y) < 46;
    this.surface = inWater ? 'water' : onRoad ? 'road' : 'sand';

    // المنحدر الحاد: الجريب بيقل والجاذبية بترجّعها لتحت (مفيش تسلّق حيطة)
    const climbMax = Math.sin(MAX_CLIMB);
    const steep = smoothstep(climbMax * 0.78, climbMax, Math.max(0, slopeUp));
    const grip = (inWater ? 0.55 : onRoad ? 1.0 : 0.88) * (1 - 0.92 * steep);
    const rollResist = inWater ? 2.4 : onRoad ? 0.22 : 0.9;

    // ---------- ٤) البنزين: تدريجي + منحنى قوة ----------
    this.throttle = damp(this.throttle, input.brake ? 0 : 1, 5, dt);
    const maxSpeed = 47 + (input.nitro && this.nitro > 0.02 ? 11 : 0);
    const vRatio = clamp(Math.abs(this.speed) / maxSpeed, 0, 1);
    let accel = this.throttle * MAX_ENGINE * grip * (1 - Math.pow(vRatio, 1.7));
    if (input.nitro && this.nitro > 0.02 && this.speed > 3) {
      accel += 9 * grip * (1 - vRatio * 0.5);
      this.nitroActive = true;
      this.nitro = Math.max(0, this.nitro - dt * 0.34);
    } else {
      this.nitroActive = false;
      this.nitro = Math.min(1, this.nitro + dt * 0.11);
    }
    // الجاذبية على المستوى المماس: طلعة بتبطّأ، نزلة بتسرّع
    accel -= 9.81 * slopeUp * 0.9;
    // مقاومة دحرجة + مقاومة هوا (كانت ٠.٠٥٤ فكانت العربية بتقف عند ٥٠ كم/س)
    if (Math.abs(this.speed) > 0.2) accel -= rollResist * Math.sign(this.speed);
    accel -= 0.0052 * this.speed * Math.abs(this.speed);

    // ---------- ٥) الفرامل: توقف فعلًا وتثبّت، وبعد نص ثانية ترجع لورا ----------
    if (input.brake) {
      const absv = Math.abs(this.speed);
      if (absv > 0.12 && this.brakeHold < 0.001) {
        // كبح حقيقي: يوقف العربية، مش يبطّأها وخلاص
        this.speed -= Math.sign(this.speed) * Math.min(absv, 24 * dt);
        if (Math.abs(this.speed) <= 0.12) this.speed = 0;
      } else {
        this.brakeHold += dt;
        if (this.brakeHold > 0.5) {
          // بعد نص ثانية على الوقوف: رجوع لورا
          this.speed = Math.max(-7, this.speed - 7 * dt);
        } else {
          this.speed = 0;
        }
      }
    } else {
      this.brakeHold = 0;
      this.speed += accel * dt;
    }
    this.speed = clamp(this.speed, -8, maxSpeed);

    // ---------- ٦) اللف: مربوط بالسرعة (مفيش لف وهي واقفة) ----------
    // حد اللف من السرعة: بنحسب أقصى زاوية تخلّي التسارع الجانبي معقول،
    // فكل ما تسرع اللف يبقى أوسع (قبل كده كانت بتلف أسرع وهي مسرعة = spin)
    const vAbs = Math.max(Math.abs(this.speed), 1.2);
    const steerLimit = clamp(Math.atan(MAX_LAT_ACC * WHEELBASE / (vAbs * vAbs)), 0.028, MAX_STEER);
    const targetSteer = clamp(input.steer, -1, 1) * steerLimit;
    this.steer = damp(this.steer, targetSteer, input.steer === 0 ? 7 : 12, dt);
    this.steerVis = damp(this.steerVis, this.steer, 14, dt);
    const handbrake = input.brake && Math.abs(this.speed) > 10;
    let yawRate = 0;
    if (Math.abs(this.speed) > 0.8) {
      yawRate = (this.speed / WHEELBASE) * Math.tan(this.steer) * grip * (handbrake ? 1.35 : 1);
    }
    this.heading += yawRate * dt;
    const slipTarget = clamp(yawRate * Math.abs(this.speed) * 0.05, -0.35, 0.35) * (1 - grip * 0.4);
    this.slip = damp(this.slip, slipTarget, 8, dt);

    // ---------- ٧) الحركة ----------
    this.pos.x += fx * this.speed * dt;
    this.pos.z += fz * this.speed * dt;
    const lim = t.half - 12;
    this.pos.x = clamp(this.pos.x, -lim, lim);
    this.pos.z = clamp(this.pos.z, -lim, lim);

    // ---------- ٨) الارتفاع: التصاق بالأرض من غير اختراق ولا ارتداد ----------
    // متوسط العجل ممكن يطلع أقل من الأرض تحت نص العربية (طريق مقطوع في كثيب)،
    // فبنضمن إن الجسم ما ينزلش تحت الأرض اللي تحته
    const centerY = t.heightAt(this.pos.x, this.pos.z) + RIDE;
    // الجسم بيتمركز على الأرض تحت نصه، والتعليق يعدّل ±٣٠ سم بس.
    // (قبل كده كان متوسط العجل — وعلى وش كثيب حاد العجل الأمامية أعلى من الخلفية
    // بفرق أمتار، فالعربية كانت بتطفو في الهوا فوق المنحدر)
    const targetY = centerY + clamp(avgContact - (centerY - RIDE), -0.30, 0.30);
    const wasAir = this.airborne;
    // «التصاق» بالأرض: فروق صغيرة بتتعالج فورًا بدل ما العربية تطلع طايرة كل مطب
    const stick = 0.45 + Math.abs(this.speed) * 0.018;
    if (this.pos.y <= targetY + 0.002) {
      this.pos.y = targetY;
      if (this.velY < -7) this.impact = Math.min(1, -this.velY / 20);
      this.velY = 0;
      this.airborne = false;
    } else if (this.pos.y - targetY <= stick && this.velY <= 0.5) {
      // الأرض نزلت شوية تحتنا: ننزل معاها بدل ما نطير
      this.pos.y = damp(this.pos.y, targetY, 26, dt);
      this.velY = 0;
      this.airborne = false;
    } else {
      this.airborne = true;
      this.velY -= 22 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= targetY) {
        if (this.velY < -7) this.impact = Math.min(1, -this.velY / 20);
        this.pos.y = targetY;
        this.velY = 0;
        this.airborne = false;
      }
    }
    if (wasAir && !this.airborne && this.impact > 0.2) this.landShake = this.impact;

    // ---------- ٩) ظل ناعم على الأرض ----------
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

    // ---------- ١٠) بصمات العجل ----------
    if (!this.airborne && Math.abs(this.speed) > 1.2) {
      const strength = clamp(Math.abs(this.speed) / 22, 0.15, 1);
      for (let i = 0; i < 4; i++) {
        const c = this.wheelContacts[i];
        t.stampDeform(c.x, c.z, strength * (onRoad ? 0.55 : 1));
      }
    }

    // ---------- ١١) اهتزاز الهيكل الصغير ----------
    const accelPitch = clamp(-accel * 0.004, -0.05, 0.05);
    this.pitchBody = damp(this.pitchBody || 0, accelPitch, 6, dt);
    this.rollBody = damp(this.rollBody || 0, clamp(-yawRate * Math.abs(this.speed) * 0.006, -0.09, 0.09), 7, dt);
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
    g.rotation.x = -(this.pitch + (this.pitchBody || 0));
    g.rotation.z = this.roll + (this.rollBody || 0);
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
