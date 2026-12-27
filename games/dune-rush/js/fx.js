// المؤثرات: جزيئات رمل على الـGPU، جدار غبار حجمي (raymarch)، برق فراكتالي، وقماش الراية (Verlet).
import * as THREE from '../vendor/three.min.js';
import { clamp, lerp, mulberry32 } from './util.js';

// ============================================================
// 1) جزيئات الرمل — المحاكاة كلها في الـvertex shader على الـGPU
// ============================================================
const PARTICLE_VERT = `
attribute vec3 aVel;
attribute float aBirth;
attribute float aLife;
attribute float aSize;
attribute float aSeed;
uniform float uTime;
uniform float uPixelRatio;
varying float vAlpha;
varying float vSeed;
void main(){
  float age = mod(max(uTime - aBirth, 0.0), aLife);
  float t = age;
  vec3 p = position + aVel * t + vec3(0.0, -4.9, 0.0) * t * t;
  p.x += sin(aSeed * 19.0 + t * 3.1) * 0.45 * t;
  p.z += cos(aSeed * 27.0 + t * 2.6) * 0.45 * t;
  p.y += sin(aSeed * 11.0 + t * 5.0) * 0.12 * t;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float lifeT = clamp(age / aLife, 0.0, 1.0);
  vAlpha = (1.0 - lifeT) * smoothstep(0.0, 0.06, lifeT);
  vSeed = aSeed;
  float dist = max(1.0, -mv.z);
  gl_PointSize = aSize * uPixelRatio * (46.0 / dist) * (1.0 + lifeT * 1.9);
}`;

const PARTICLE_FRAG = `
precision mediump float;
varying float vAlpha;
varying float vSeed;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.06, d) * vAlpha;
  vec3 warm = vec3(0.86, 0.72, 0.50);
  vec3 cool = vec3(0.62, 0.50, 0.36);
  vec3 col = mix(cool, warm, vSeed);
  gl_FragColor = vec4(col, a * 0.85);
}`;

export class SandParticles {
  constructor(scene, maxCount = 4000) {
    this.max = maxCount;
    this.count = maxCount;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(maxCount * 3);
    this.vel = new Float32Array(maxCount * 3);
    this.birth = new Float32Array(maxCount).fill(-1000);
    this.life = new Float32Array(maxCount).fill(1);
    this.size = new Float32Array(maxCount).fill(0.3);
    this.seed = new Float32Array(maxCount);
    const rnd = mulberry32(99);
    for (let i = 0; i < maxCount; i++) this.seed[i] = rnd();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(this.vel, 3));
    g.setAttribute('aBirth', new THREE.BufferAttribute(this.birth, 1));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.geo = g;
    this.cursor = 0;
    this._dirty = false;
  }

  setPixelRatio(r) { this.mat.uniforms.uPixelRatio.value = r; }

  // تقليل/زيادة عدد الجزيئات في النص من غير إعادة بناء
  setCount(n) {
    this.count = Math.min(this.max, Math.max(0, Math.floor(n)));
    this.geo.setDrawRange(0, this.count);
  }

  emit(x, y, z, vx, vy, vz, life = 1.1, size = 0.34) {
    const i = this.cursor % Math.max(1, this.count);
    this.cursor++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.birth[i] = this.mat.uniforms.uTime.value;
    this.life[i] = life;
    this.size[i] = size;
    this._dirty = true;
  }

  update(time) {
    this.mat.uniforms.uTime.value = time;
    if (!this._dirty) return;
    const g = this.geo;
    // تحديث جزئي للنطاقات المتغيّرة (أسرع بكتير من رفع كل الجزيئات)
    const chunk = Math.min(64, this.count);
    const start = Math.max(0, ((this.cursor - chunk) % Math.max(1, this.count)) * 1);
    for (const name of ['position', 'aVel', 'aBirth', 'aLife', 'aSize']) {
      const attr = g.getAttribute(name);
      if (attr.addUpdateRange) {
        attr.clearUpdateRanges();
        const n = name === 'position' || name === 'aVel' ? 3 : 1;
        attr.addUpdateRange(start * n, chunk * n);
      }
      attr.needsUpdate = true;
    }
    this._dirty = false;
  }
}

// ============================================================
// 2) جدار الغبار — حجمي بـ raymarch حقيقي
// ============================================================
const DUST_VERT = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const DUST_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uSteps;
uniform float uDensity;
uniform float uHeight;
uniform vec3 uColorLow;
uniform vec3 uColorHigh;
uniform vec3 uSunDir;

float hash(vec3 p){
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x){
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash(i), n100 = hash(i + vec3(1.0,0.0,0.0));
  float n010 = hash(i + vec3(0.0,1.0,0.0)), n110 = hash(i + vec3(1.0,1.0,0.0));
  float n001 = hash(i + vec3(0.0,0.0,1.0)), n101 = hash(i + vec3(1.0,0.0,1.0));
  float n011 = hash(i + vec3(0.0,1.0,1.0)), n111 = hash(i + vec3(1.0,1.0,1.0));
  float nx00 = mix(n000, n100, f.x), nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x), nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}
float fbm3(vec3 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){
    s += noise3(p) * a;
    p = p * 2.07 + vec3(3.1, 1.7, 5.3);
    a *= 0.5;
  }
  return s;
}

void main(){
  float steps = uSteps;
  float thickness = 46.0;
  vec3 drift = vec3(uTime * 0.9, -uTime * 0.22, uTime * 0.35);
  float acc = 0.0;
  vec3 col = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 40; i++){
    if (float(i) >= steps) break;
    float f = (float(i) + 0.5) / steps;
    // العمق جوّه الجدار
    float d = f * thickness;
    vec3 sp = vec3(vUv.x * 26.0, vUv.y * uHeight * 1.4, d * 0.11) + drift;
    float n = fbm3(sp * 0.55);
    float n2 = fbm3(sp * 1.7 + vec3(11.0, 3.0, 7.0));
    float dens = smoothstep(0.34, 0.92, n * 0.72 + n2 * 0.28);
    // الغبار بيتقلّ فوق (سحاب) وبيخفّ تحت
    dens *= mix(0.35, 1.25, smoothstep(0.0, 0.75, vUv.y));
    dens *= smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.55, 1.0, f));
    float w = dens * (1.0 - acc);
    vec3 c = mix(uColorLow, uColorHigh, clamp(vUv.y * 1.3 + n2 * 0.35, 0.0, 1.0));
    // لمعة الشمس على حواف الغبار
    float sun = pow(clamp(dot(normalize(vec3(vUv.x - 0.5, vUv.y - 0.6, 0.7)), normalize(uSunDir)), 0.0, 1.0), 6.0);
    c += sun * 0.35;
    col += c * w;
    wsum += w;
    acc += w;
    if (acc > 0.985) break;
  }
  float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x)
             * smoothstep(0.0, 0.20, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
  float alpha = clamp(wsum * uDensity, 0.0, 1.0) * edge;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col / max(wsum, 0.0001), alpha);
}`;

export class DustWall {
  constructor(scene) {
    this.width = 620;
    this.height = 190;
    const geo = new THREE.PlaneGeometry(this.width, this.height, 1, 1);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSteps: { value: 24 },
        uDensity: { value: 1.0 },
        uHeight: { value: 1.0 },
        uColorLow: { value: new THREE.Color(0x8a6a45) },
        uColorHigh: { value: new THREE.Color(0xc9a778) },
        uSunDir: { value: new THREE.Vector3(0.6, 0.35, -0.7).normalize() },
      },
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.distance = 300;
    this.dir = new THREE.Vector3(0, 0, -1);
  }

  setSteps(n) { this.mat.uniforms.uSteps.value = n; }
  setDensity(d) { this.mat.uniforms.uDensity.value = d; }

  // الجدار بيقرب مع الوقت + بيتوجّه ناحية الكاميرا
  update(dt, camera, stormProgress = 0, time = 0) {
    this.mat.uniforms.uTime.value = time;
    this.distance = lerp(360, 235, clamp(stormProgress, 0, 1));
    // العاصفة في اتجاه ثابت (شمال-غرب) — مش حيطة حوالين اللاعب
    const dir = this.dir.set(-0.52, 0, -0.85).normalize();
    this.mesh.position.set(dir.x * this.distance, 46 + this.height * 0.16, dir.z * this.distance);
    this.mesh.lookAt(camera.position.x, this.mesh.position.y, camera.position.z);
  }
}

// ============================================================
// 3) البرق — توليد فراكتالي (midpoint displacement) مع تفريعات
// ============================================================
export class Lightning {
  constructor(scene) {
    this.scene = scene;
    this.maxQuads = 900;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.maxQuads * 6 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setDrawRange(0, 0);
    this.geo = geo;
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xe8f2ff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
    this.active = false;
    this.flash = 0;
    this._life = 0;
    this.onThunder = null;
  }

  // تنصيف متكرر: كل قطعة تتقسم لنصين بانحراف عشوائي، ومع كل مستوى الانحراف بيقل
  _bolt(ax, ay, az, bx, by, bz, depth, jitter, out) {
    let pts = [new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)];
    let amp = jitter;
    for (let d = 0; d < depth; d++) {
      const next = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        next.push(a);
        const mid = a.clone().add(b).multiplyScalar(0.5);
        mid.x += (Math.random() - 0.5) * amp;
        mid.z += (Math.random() - 0.5) * amp;
        mid.y += (Math.random() - 0.5) * amp * 0.22;
        next.push(mid);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
      amp *= 0.56;
    }
    for (let i = 0; i < pts.length - 1; i++) out.push(pts[i], pts[i + 1]);
    return pts;
  }

  strike(x, z, groundY, height = 120) {
    const segs = [];
    const topX = x + (Math.random() - 0.5) * 26;
    const topZ = z + (Math.random() - 0.5) * 26;
    const main = this._bolt(topX, groundY + height, topZ, x, groundY, z, 7, 46, segs);
    for (let b = 0; b < 5; b++) {
      const idx = Math.floor(main.length * (0.15 + Math.random() * 0.6));
      const p = main[idx];
      const ex = p.x + (Math.random() - 0.5) * 55;
      const ez = p.z + (Math.random() - 0.5) * 55;
      const ey = p.y - 18 - Math.random() * 40;
      this._bolt(p.x, p.y, p.z, ex, Math.max(groundY, ey), ez, 5, 20, segs);
    }
    // شريط (ribbon) لكل قطعة: مستطيل رفيع متعامد على اتجاه القطعة
    const arr = this.pos;
    let v = 0;
    const dir = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const layers = [{ w: 0.30, o: 0 }, { w: 0.75, o: 1 }, { w: 2.2, o: 2 }];
    for (const L of layers) {
      for (let k = 0; k + 1 < segs.length; k += 2) {
        if (v + 18 > arr.length) break;
        const a = segs[k], b = segs[k + 1];
        dir.copy(b).sub(a);
        if (dir.lengthSq() < 1e-8) continue;
        side.crossVectors(dir, up);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        const taper = 0.55 + 0.45 * Math.sin((k / Math.max(1, segs.length)) * Math.PI);
        side.normalize().multiplyScalar(L.w * 0.5 * taper);
        const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
        const p1x = ax + side.x, p1y = ay + side.y, p1z = az + side.z;
        const p2x = ax - side.x, p2y = ay - side.y, p2z = az - side.z;
        const p3x = bx + side.x, p3y = by + side.y, p3z = bz + side.z;
        const p4x = bx - side.x, p4y = by - side.y, p4z = bz - side.z;
        arr[v++] = p1x; arr[v++] = p1y; arr[v++] = p1z;
        arr[v++] = p2x; arr[v++] = p2y; arr[v++] = p2z;
        arr[v++] = p3x; arr[v++] = p3y; arr[v++] = p3z;
        arr[v++] = p2x; arr[v++] = p2y; arr[v++] = p2z;
        arr[v++] = p4x; arr[v++] = p4y; arr[v++] = p4z;
        arr[v++] = p3x; arr[v++] = p3y; arr[v++] = p3z;
      }
    }
    this.geo.setDrawRange(0, v / 3);
    this.geo.attributes.position.needsUpdate = true;
    this.active = true;
    this._life = 0;
    this.flash = 1;
    if (this.onThunder) this.onThunder();
  }

  update(dt) {
    if (!this.active) return;
    this._life += dt;
    const t = this._life;
    const flick = t < 0.07 ? 1 : t < 0.12 ? 0.2 : t < 0.20 ? 0.85 : t < 0.26 ? 0.35 : 0;
    this.mat.opacity = flick * 0.95;
    this.flash = Math.max(0, this.flash - dt * 5.5);
    if (t > 0.4) {
      this.active = false;
      this.mat.opacity = 0;
      this.geo.setDrawRange(0, 0);
    }
  }
}

// ============================================================
// 4) الراية — محاكاة قماش Verlet حقيقية
// ============================================================
export class Flag {
  constructor(width = 2.4, height = 1.5, cols = 11, rows = 7, texture = null) {
    this.width = width; this.height = height;
    this.cols = cols; this.rows = rows;
    this.n = cols * rows;
    this.pos = new Float32Array(this.n * 3);
    this.prev = new Float32Array(this.n * 3);
    this.pin = new Uint8Array(this.n);
    this.acc = new Float32Array(this.n * 3);
    const g = new THREE.PlaneGeometry(width, height, cols - 1, rows - 1);
    // نحوّل الهندسة لشبكة محلية: x من 0..width (مثبتة عند x=0)، y من -height..0
    const p = g.attributes.position;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const x = (i / (cols - 1)) * width;
        const y = -(j / (rows - 1)) * height;
        p.setXYZ(k, x, y, 0);
        this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = 0;
        this.prev[k * 3] = x; this.prev[k * 3 + 1] = y; this.prev[k * 3 + 2] = 0;
        this.pin[k] = i === 0 ? 1 : 0;
      }
    }
    this.geo = g;
    this.rest = [];
    const addRest = (a, b) => {
      const ax = this.pos[a * 3], ay = this.pos[a * 3 + 1], az = this.pos[a * 3 + 2];
      const bx = this.pos[b * 3], by = this.pos[b * 3 + 1], bz = this.pos[b * 3 + 2];
      this.rest.push(a, b, Math.hypot(bx - ax, by - ay, bz - az));
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        if (i < cols - 1) addRest(k, k + 1);
        if (j < rows - 1) addRest(k, k + cols);
        if (i < cols - 1 && j < rows - 1) addRest(k, k + cols + 1);
        if (i > 0 && j < rows - 1) addRest(k, k + cols - 1);
      }
    }
    const mat = new THREE.MeshStandardMaterial({
      map: texture, side: THREE.DoubleSide, roughness: 0.86, metalness: 0.02,
      color: texture ? 0xffffff : 0xb8342f, envMapIntensity: 0.6,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.iterations = 4;
    this.time = 0;
  }

  setGrid(cols, rows) {
    // تغيير كثافة الشبكة في النص بيتم بإعادة بناء بسيطة
    if (cols === this.cols && rows === this.rows) return;
    const tex = this.mesh.material.map;
    const fresh = new Flag(this.width, this.height, cols, rows, tex);
    fresh.mesh.position.copy(this.mesh.position);
    fresh.mesh.rotation.copy(this.mesh.rotation);
    fresh.mesh.quaternion.copy(this.mesh.quaternion);
    fresh.mesh.scale.copy(this.mesh.scale);
    fresh.iterations = this.iterations;
    fresh.parentScene = this.parentScene;
    if (this.parentScene) this.parentScene.add(fresh.mesh);
    this.mesh.parent && this.mesh.parent.remove(this.mesh);
    Object.assign(this, fresh);
  }

  update(dt, time, windStrength = 1, windDir = new THREE.Vector3(1, 0, 0.2)) {
    this.time = time;
    const sub = Math.min(3, Math.max(1, Math.round(dt / 0.0166)));
    const h = Math.min(dt / sub, 0.033);
    for (let s = 0; s < sub; s++) this._step(h, time + s * h, windStrength, windDir);
    // تحديث الهندسة
    const p = this.geo.attributes.position;
    for (let k = 0; k < this.n; k++) {
      p.setXYZ(k, this.pos[k * 3], this.pos[k * 3 + 1], this.pos[k * 3 + 2]);
    }
    p.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }

  _step(dt, time, windStrength, windDir) {
    const g = -9.8;
    const drag = 0.985;
    const pos = this.pos, prev = this.prev;
    for (let k = 0; k < this.n; k++) {
      if (this.pin[k]) continue;
      const i = k * 3;
      const u = this.pos[i] / this.width;
      const v = -this.pos[i + 1] / this.height;
      // رياح متغيرة على طول القماش
      const gust = 0.62 + 0.38 * Math.sin(time * 2.3 + u * 4.5 + v * 2.1)
        + 0.22 * Math.sin(time * 5.7 - u * 9.0 + v * 5.0);
      const w = windStrength * gust * (0.35 + u * 0.9);
      const ax = windDir.x * w * 7.5;
      const ay = g + windDir.y * w * 1.2 + Math.sin(time * 6.1 + u * 7.0) * 1.6 * w;
      const az = windDir.z * w * 7.5 + Math.cos(time * 4.3 + u * 6.0) * 1.1 * w;
      const vx = (pos[i] - prev[i]) * drag;
      const vy = (pos[i + 1] - prev[i + 1]) * drag;
      const vz = (pos[i + 2] - prev[i + 2]) * drag;
      prev[i] = pos[i]; prev[i + 1] = pos[i + 1]; prev[i + 2] = pos[i + 2];
      pos[i] += vx + ax * dt * dt;
      pos[i + 1] += vy + ay * dt * dt;
      pos[i + 2] += vz + az * dt * dt;
    }
    // قيود المسافة
    for (let it = 0; it < this.iterations; it++) {
      const r = this.rest;
      for (let c = 0; c < r.length; c += 3) {
        const a = r[c] * 3, b = r[c + 1] * 3, restLen = r[c + 2];
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-5;
        const diff = (d - restLen) / d * 0.5;
        const ox = dx * diff, oy = dy * diff, oz = dz * diff;
        if (!this.pin[r[c]]) { pos[a] += ox; pos[a + 1] += oy; pos[a + 2] += oz; }
        if (!this.pin[r[c + 1]]) { pos[b] -= ox; pos[b + 1] -= oy; pos[b + 2] -= oz; }
      }
    }
  }
}

// خامة علم إجرائية (قماش ذهبي/قرمزي مع شعار بسيط)
export function makeFlagTexture(base = '#8f1f1f', accent = '#e6b95c') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const x = c.getContext('2d');
  const grd = x.createLinearGradient(0, 0, 0, 160);
  grd.addColorStop(0, base);
  grd.addColorStop(1, '#5c1414');
  x.fillStyle = grd;
  x.fillRect(0, 0, 256, 160);
  x.strokeStyle = accent;
  x.lineWidth = 8;
  x.strokeRect(8, 8, 240, 144);
  // شعار: شمس + خط كثيب
  x.fillStyle = accent;
  x.beginPath(); x.arc(128, 74, 30, 0, Math.PI * 2); x.fill();
  x.globalAlpha = 0.9;
  x.beginPath();
  x.moveTo(24, 128);
  x.quadraticCurveTo(90, 92, 128, 124);
  x.quadraticCurveTo(170, 152, 232, 116);
  x.lineTo(232, 150); x.lineTo(24, 150); x.closePath(); x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
