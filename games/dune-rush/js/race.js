// السباق: ٨ بوابات على المسار، ٣ لفّات، توقيت، وأفضل لفة محفوظة.
import * as THREE from '../vendor/three.min.js';
import { clamp } from './util.js';

const GATE_COUNT = 8;
const LAPS = 3;

export class Race {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.gates = [];
    this.lap = 1;
    this.nextIdx = 0;
    this.elapsed = 0;
    this.lapStart = 0;
    this.bestLap = parseFloat(localStorage.getItem('duneRush.bestLap') || '0') || 0;
    this.lastLap = 0;
    this.finished = false;
    this.running = false;
    this.storm = 0;
    this._build();
  }

  _build() {
    const gold = new THREE.MeshStandardMaterial({
      color: 0xc79a3f, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.1,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x241a10, metalness: 0.35, roughness: 0.65 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x8ce9ff, transparent: true, opacity: 0.5, depthWrite: false });
    const postGeo = new THREE.BoxGeometry(0.34, 6.2, 0.34);
    const footGeo = new THREE.CylinderGeometry(0.72, 0.95, 0.55, 10);
    for (let i = 0; i < GATE_COUNT; i++) {
      const t = i / GATE_COUNT;
      const p = this.terrain.pointAt(t, 0);
      const heading = this.terrain.headingAt(t);
      const g = new THREE.Group();
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = heading;
      const half = 6.0;
      for (const s of [-1, 1]) {
        const foot = new THREE.Mesh(footGeo, dark);
        foot.position.set(s * half, 0.27, 0);
        foot.receiveShadow = true;
        g.add(foot);
        const post = new THREE.Mesh(postGeo, gold);
        post.position.set(s * half, 3.1 + 0.55, 0);
        post.castShadow = true;
        g.add(post);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.9, 0.5, 0.34), gold);
      bar.position.set(0, 6.35, 0);
      bar.castShadow = true;
      g.add(bar);
      // لافتة البوابة برقمها
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.36), this._bannerMat(i + 1));
      banner.position.set(0, 3.45, 0);
      banner.castShadow = true;
      g.add(banner);
      // نسخة معكوسة على الوش التاني عشان الرقم يقرأ صح من الاتجاهين
      const bannerB = banner.clone();
      bannerB.rotation.y = Math.PI;
      bannerB.position.z = -0.02;
      g.add(bannerB);
      // خط أرضي عند البوابة بدل الستارة الضوئية القديمة
      const lineMat = new THREE.MeshBasicMaterial({
        color: 0x8ce9ff, transparent: true, opacity: 0.35, depthWrite: false,
      });
      const line = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 0.9), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.07, 0);
      g.add(line);
      this.scene.add(g);
      this.gates.push({ t, pos: new THREE.Vector3(p.x, p.y, p.z), heading, group: g, curtain: line, idx: i });
    }
    this._setActive(0);
  }

  // لافتة برقم البوابة (أرقام لاتينية)
  _bannerMat(n) {
    const w = 512, h = 158;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#1a1207';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e6b95c';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#f6d998';
    ctx.font = 'bold 104px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n).padStart(2, '0'), w / 2, h / 2 + 4);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.6, metalness: 0.1, side: THREE.FrontSide,
      emissive: 0x3a2609, emissiveIntensity: 0.85,
    });
  }

  _setActive(idx) {
    this.gates.forEach((g, i) => {
      const on = i === idx;
      g.curtain.material.opacity = on ? 0.55 : 0.18;
      g.curtain.material.color.setHex(on ? 0x8ce9ff : 0xe6b95c);
    });
  }

  get nextGate() { return this.gates[this.nextIdx]; }

  reset() {
    this.lap = 1; this.nextIdx = 0; this.elapsed = 0; this.lapStart = 0;
    this.lastLap = 0; this.finished = false; this.running = false; this.storm = 0;
    this._setActive(0);
  }

  start() { this.running = true; this.elapsed = 0; this.lapStart = 0; this.nextIdx = 0; this.lap = 1; }

  update(dt, car, time) {
    // نبض البوابة الجاية
    const g = this.nextGate;
    if (g) {
      g.curtain.material.opacity = 0.45 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4));
    }
    if (!this.running || this.finished) return null;
    this.elapsed += dt;
    this.storm = clamp(this.elapsed / 165, 0, 1);
    if (!g) return null;
    const dx = car.pos.x - g.pos.x;
    const dz = car.pos.z - g.pos.z;
    if (dx * dx + dz * dz < 8.5 * 8.5) {
      this.nextIdx++;
      if (this.nextIdx >= this.gates.length) {
        // خلص لفة
        this.lastLap = this.elapsed - this.lapStart;
        if (!this.bestLap || this.lastLap < this.bestLap) {
          this.bestLap = this.lastLap;
          localStorage.setItem('duneRush.bestLap', String(this.bestLap));
        }
        this.lapStart = this.elapsed;
        this.nextIdx = 0;
        this.lap++;
        if (this.lap > LAPS) {
          this.finished = true;
          this.running = false;
          return { type: 'finish', total: this.elapsed, lastLap: this.lastLap };
        }
        this._setActive(0);
        return { type: 'lap', lap: this.lap, lastLap: this.lastLap };
      }
      this._setActive(this.nextIdx);
      return { type: 'gate', idx: this.nextIdx };
    }
    return null;
  }

  // اتجاه البوابة الجاية بالنسبة للعربية (للرسالة فوق)
  arrowAngle(car) {
    const g = this.nextGate;
    if (!g) return 0;
    const dx = g.pos.x - car.pos.x;
    const dz = g.pos.z - car.pos.z;
    const world = Math.atan2(dx, dz);
    return world - car.heading;
  }

  distanceToNext(car) {
    const g = this.nextGate;
    if (!g) return 0;
    return Math.hypot(g.pos.x - car.pos.x, g.pos.z - car.pos.z);
  }
}

export { GATE_COUNT, LAPS };
