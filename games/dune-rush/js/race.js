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
      color: 0xd8a94a, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.2,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x241a10, metalness: 0.4, roughness: 0.6 });
    const postGeo = new THREE.CylinderGeometry(0.16, 0.22, 7.4, 8);
    for (let i = 0; i < GATE_COUNT; i++) {
      const t = i / GATE_COUNT;
      const p = this.terrain.pointAt(t, 0);
      const heading = this.terrain.headingAt(t);
      const g = new THREE.Group();
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = heading;
      const half = 6.4;
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, gold);
        post.position.set(s * half, 3.7, 0);
        post.castShadow = true;
        g.add(post);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.5, 8), dark);
        base.position.set(s * half, 0.2, 0);
        g.add(base);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.5, 0.34, 0.3), gold);
      bar.position.set(0, 7.35, 0);
      bar.castShadow = true;
      g.add(bar);
      // ستارة ضوئية للبوابة (بتلمع لما تكون البوابة الجاية)
      const curtainMat = new THREE.MeshBasicMaterial({
        color: 0xffd27a, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false,
      });
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 7), curtainMat);
      curtain.position.set(0, 3.6, 0);
      g.add(curtain);
      this.scene.add(g);
      this.gates.push({ t, pos: new THREE.Vector3(p.x, p.y, p.z), heading, group: g, curtain, idx: i });
    }
    this._setActive(0);
  }

  _setActive(idx) {
    this.gates.forEach((g, i) => {
      const on = i === idx;
      g.curtain.material.opacity = on ? 0.22 : 0.05;
      g.curtain.material.color.setHex(on ? 0x8ce9ff : 0xffd27a);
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
      g.curtain.material.opacity = 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(time * 4));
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
