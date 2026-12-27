// تقطيع الصخر بتقسيم Voronoi حقيقي: كل خلية بتتكوّن بقص متعدد السطوح
// بمستويات المنصف بين نقطة الخلية وباقي النقاط، وبعدها الشظايا بتطير بالفيزياء.
import * as THREE from '../vendor/three.min.js';
import { mulberry32, clamp } from './util.js';

// ---------- قص متعدد سطوح محدّب بمستوى ----------
function clipPolyhedron(faces, plane) {
  const out = [];
  const cutPts = [];
  const EPS = 1e-6;
  const dist = (p) => plane.normal.dot(p) + plane.constant;
  for (const face of faces) {
    const newFace = [];
    for (let i = 0; i < face.length; i++) {
      const a = face[i], b = face[(i + 1) % face.length];
      const da = dist(a), db = dist(b);
      if (da >= -EPS) newFace.push(a);
      if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
        const t = da / (da - db);
        const p = a.clone().lerp(b, t);
        newFace.push(p);
        cutPts.push(p);
      }
    }
    if (newFace.length >= 3) out.push(newFace);
  }
  if (cutPts.length >= 3) {
    // بناء غطاء القطع: ترتيب النقاط حوالين مركزها على مستوى القص
    const center = new THREE.Vector3();
    for (const p of cutPts) center.add(p);
    center.multiplyScalar(1 / cutPts.length);
    const n = plane.normal;
    const u = new THREE.Vector3(1, 0, 0);
    if (Math.abs(n.dot(u)) > 0.9) u.set(0, 0, 1);
    const right = new THREE.Vector3().crossVectors(n, u).normalize();
    const up = new THREE.Vector3().crossVectors(n, right).normalize();
    const uniq = [];
    for (const p of cutPts) {
      if (!uniq.some((q) => q.distanceToSquared(p) < 1e-8)) uniq.push(p);
    }
    uniq.sort((a, b) => {
      const av = a.clone().sub(center), bv = b.clone().sub(center);
      return Math.atan2(av.dot(up), av.dot(right)) - Math.atan2(bv.dot(up), bv.dot(right));
    });
    if (uniq.length >= 3) out.push(uniq);
  }
  return out;
}

function boxFaces(size) {
  const h = size / 2;
  const v = [
    new THREE.Vector3(-h, -h, -h), new THREE.Vector3(h, -h, -h),
    new THREE.Vector3(h, h, -h), new THREE.Vector3(-h, h, -h),
    new THREE.Vector3(-h, -h, h), new THREE.Vector3(h, -h, h),
    new THREE.Vector3(h, h, h), new THREE.Vector3(-h, h, h),
  ];
  return [
    [v[0], v[1], v[2], v[3]],  // خلف
    [v[5], v[4], v[7], v[6]],  // قدام
    [v[4], v[0], v[3], v[7]],  // شمال
    [v[1], v[5], v[6], v[2]],  // يمين
    [v[3], v[2], v[6], v[7]],  // فوق
    [v[4], v[5], v[1], v[0]],  // تحت
  ];
}

function facesToGeometry(faces, jitterFn) {
  const pos = [];
  for (const face of faces) {
    for (let i = 1; i < face.length - 1; i++) {
      const a = face[0], b = face[i], c = face[i + 1];
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (jitterFn) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      jitterFn(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// ---------- صخر قابل للتكسير ----------
const RockShadow = {};

export class BreakableRock {
  constructor(scene, terrain, x, z, radius, seed) {
    this.scene = scene;
    this.terrain = terrain;
    this.pos = new THREE.Vector3(x, terrain.heightAt(x, z) + radius * 0.55, z);
    this.radius = radius;
    this.seed = seed;
    this.broken = false;
    this.shards = [];
    const geo = new THREE.IcosahedronGeometry(radius, 1);
    const rnd = mulberry32(seed);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const n = 0.78 + 0.34 * rnd();
      v.multiplyScalar(n);
      p.setXYZ(i, v.x, v.y * 0.85, v.z);
    }
    geo.computeVertexNormals();
    this.geo = geo;
    this.mat = new THREE.MeshStandardMaterial({ color: 0x8f7a5f, roughness: 0.93, metalness: 0.02, flatShading: true });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = rnd() * Math.PI;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    // ظل تلامس بسيط تحت الصخرة عشان متبقاش معلّقة
    if (!RockShadow.mat) {
      const s = 64;
      const cv = document.createElement('canvas');
      cv.width = cv.height = s;
      const ctx = cv.getContext('2d');
      const gr = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      gr.addColorStop(0, 'rgba(0,0,0,0.5)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, s, s);
      const tex = new THREE.CanvasTexture(cv);
      RockShadow.mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false, opacity: 0.9,
      });
    }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 3.2, radius * 3.2), RockShadow.mat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, terrain.heightAt(x, z) + 0.05, z);
    sh.renderOrder = 1;
    scene.add(sh);
    this.shadow = sh;
  }

  // تقسيم Voronoi لخلايا الصخر
  buildCells(cellCount) {
    const rnd = mulberry32(this.seed + 7);
    const r = this.radius * 0.92;
    const sites = [];
    for (let i = 0; i < cellCount; i++) {
      sites.push(new THREE.Vector3(
        (rnd() - 0.5) * r * 1.7,
        (rnd() - 0.5) * r * 1.4,
        (rnd() - 0.5) * r * 1.7,
      ));
    }
    const cells = [];
    for (let i = 0; i < sites.length; i++) {
      let faces = boxFaces(this.radius * 2.0);
      for (let j = 0; j < sites.length; j++) {
        if (i === j) continue;
        const mid = sites[i].clone().add(sites[j]).multiplyScalar(0.5);
        const n = sites[i].clone().sub(sites[j]).normalize();
        faces = clipPolyhedron(faces, new THREE.Plane(n, -n.dot(mid)));
        if (!faces.length) break;
      }
      if (!faces.length) continue;
      const geo = facesToGeometry(faces);
      geo.computeBoundingSphere();
      const center = geo.boundingSphere ? geo.boundingSphere.center.clone() : new THREE.Vector3();
      geo.translate(-center.x, -center.y, -center.z);
      cells.push({ geo, center });
    }
    return cells;
  }

  shatter(cellCount, impulseDir, impactSpeed = 1) {
    if (this.broken) return [];
    this.broken = true;
    this.mesh.visible = false;
    const cells = this.buildCells(cellCount);
    const rnd = mulberry32(this.seed + 31);
    const out = [];
    for (const cell of cells) {
      const m = new THREE.Mesh(cell.geo, this.mat);
      m.castShadow = true;
      m.position.copy(this.pos).add(cell.center.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.mesh.rotation.y));
      const dir = cell.center.clone().normalize();
      const vel = dir.multiplyScalar((1.4 + rnd() * 2.2) * clamp(impactSpeed, 0.4, 2.2))
        .add(impulseDir.clone().multiplyScalar(2.6 + rnd() * 2.4));
      vel.y += 1.6 + rnd() * 2.4;
      const shard = {
        mesh: m, vel,
        spin: new THREE.Vector3((rnd() - 0.5) * 9, (rnd() - 0.5) * 9, (rnd() - 0.5) * 9),
        life: 0, maxLife: 5.5, settled: false,
      };
      this.scene.add(m);
      this.shards.push(shard);
      out.push(shard);
    }
    return out;
  }

  update(dt) {
    for (const s of this.shards) {
      s.life += dt;
      if (!s.settled) {
        s.vel.y -= 15 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.rotation.x += s.spin.x * dt;
        s.mesh.rotation.y += s.spin.y * dt;
        s.mesh.rotation.z += s.spin.z * dt;
        const gy = this.terrain.heightAt(s.mesh.position.x, s.mesh.position.z) + 0.12;
        if (s.mesh.position.y < gy) {
          s.mesh.position.y = gy;
          s.vel.multiplyScalar(0.32);
          s.vel.y = Math.abs(s.vel.y) * 0.22;
          s.spin.multiplyScalar(0.55);
          if (s.vel.lengthSq() < 0.5) s.settled = true;
        }
      }
      if (s.life > s.maxLife - 1.2) {
        s.mesh.scale.multiplyScalar(1 - dt * 1.6);
      }
    }
    // تنظيف
    if (this.shards.length && this.shards[0].life > this.shards[0].maxLife) {
      const dead = this.shards.shift();
      this.scene.remove(dead.mesh);
      dead.mesh.geometry.dispose();
    }
  }

  reset() {
    for (const s of this.shards) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
    this.shards.length = 0;
    this.broken = false;
    this.mesh.visible = true;
  }
}

export class RockField {
  constructor(scene, terrain, count = 8) {
    this.terrain = terrain;
    this.rocks = [];
    const rnd = mulberry32(777);
    for (let i = 0; i < count; i++) {
      const t = (i / count) + 0.04;
      const side = i % 2 === 0 ? 1 : -1;
      const off = side * (9.5 + rnd() * 3.5);
      const pt = terrain.pointAt(t % 1, off);
      const radius = 0.75 + rnd() * 0.55;
      this.rocks.push(new BreakableRock(scene, terrain, pt.x, pt.z, radius, 100 + i * 13));
    }
  }

  update(dt, car, cells, onBreak) {
    for (const rock of this.rocks) {
      rock.update(dt);
      if (rock.broken) continue;
      const dx = car.pos.x - rock.pos.x;
      const dz = car.pos.z - rock.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < rock.radius + 1.25 && Math.abs(car.speed) > 5) {
        const dir = new THREE.Vector3(dx, 0.35, dz).normalize();
        rock.shatter(cells, dir, Math.abs(car.speed) / 18);
        car.speed *= 0.86;
        car.impact = Math.max(car.impact, 0.5);
        if (onBreak) onBreak(rock);
      }
    }
  }

  reset() { for (const r of this.rocks) r.reset(); }
}
