import * as THREE from 'three';
import { mergeGeometries } from './vendor/jsm/utils/BufferGeometryUtils.js';

// بندقية low-poly: جسم + ماسورة + مخزن + أخمص + قبضة + نيشان
// المحور: الماسورة في اتجاه +Z (نفس اتجاه وش الشخصية)
export function buildRifleGeometry() {
  const parts = [];
  const push = (geo, color, tx, ty, tz, rx, ry, rz) => {
    const g = geo.clone();
    if (rx || ry || rz) {
      g.rotateX(rx || 0);
      g.rotateY(ry || 0);
      g.rotateZ(rz || 0);
    }
    g.translate(tx, ty, tz);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g);
  };

  const METAL = 0x2b3036;
  const DARK = 0x1b1f24;
  const WOOD = 0x6b4526;
  const POLY = 0x3a3f45;

  // جسم البندقية
  push(new THREE.BoxGeometry(0.055, 0.085, 0.30), METAL, 0, 0, 0.16);
  // علبة الظرف
  push(new THREE.BoxGeometry(0.062, 0.05, 0.16), POLY, 0, 0.012, 0.10);
  // ماسورة
  push(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), DARK, 0, 0.012, 0.52, Math.PI / 2, 0, 0);
  // كاتم/فوّهة
  push(new THREE.CylinderGeometry(0.024, 0.024, 0.07, 8), METAL, 0, 0.012, 0.75, Math.PI / 2, 0, 0);
  // مقدمة الخشب حول الماسورة
  push(new THREE.BoxGeometry(0.05, 0.058, 0.20), WOOD, 0, 0.004, 0.36);
  // مخزن (منحرف لتحت)
  push(new THREE.BoxGeometry(0.042, 0.15, 0.075), DARK, 0, -0.095, 0.15, 0.16, 0, 0);
  // قبضة
  push(new THREE.BoxGeometry(0.04, 0.11, 0.055), POLY, 0, -0.075, 0.02, -0.22, 0, 0);
  // أخمص
  push(new THREE.BoxGeometry(0.05, 0.085, 0.22), WOOD, 0, -0.012, -0.13);
  // كتف الأخمص
  push(new THREE.BoxGeometry(0.052, 0.10, 0.03), DARK, 0, -0.02, -0.245);
  // نيشان خلفي
  push(new THREE.BoxGeometry(0.028, 0.03, 0.04), DARK, 0, 0.062, 0.08);
  // نيشان أمامي
  push(new THREE.BoxGeometry(0.014, 0.045, 0.012), DARK, 0, 0.048, 0.62);
  // واقي الزناد
  push(new THREE.BoxGeometry(0.018, 0.012, 0.07), DARK, 0, -0.05, 0.055);
  // حامل الكتف
  push(new THREE.BoxGeometry(0.012, 0.02, 0.30), DARK, 0.032, 0.01, 0.12);

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  parts.forEach((p) => p.dispose());
  return merged;
}

let geoCache = null;
export function getRifleGeometry() {
  if (!geoCache) geoCache = buildRifleGeometry();
  return geoCache;
}

// وميض الفوهة
let flashTex = null;
function flashTexture() {
  if (flashTex) return flashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,235,1)');
  grd.addColorStop(0.35, 'rgba(255,206,90,0.95)');
  grd.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 32, 0, Math.PI * 2);
  g.fill();
  flashTex = new THREE.CanvasTexture(c);
  flashTex.colorSpace = THREE.SRGBColorSpace;
  return flashTex;
}

// إعدادات التثبيت على عظمة الإيد اليمين
export const RIFLE_TUNE = {
  pos: [0, 0, 0],
  rot: [0, 0, 0],
  scale: 1,
};

export function makeRifle(scale = 1) {
  const mesh = new THREE.Mesh(
    getRifleGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  );
  mesh.scale.setScalar(scale);
  mesh.frustumCulled = false;

  const flash = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: flashTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    })
  );
  flash.position.set(0, 0.012, 0.80);
  flash.scale.setScalar(0.42);
  flash.visible = false;
  mesh.add(flash);
  mesh.userData.flash = flash;
  return mesh;
}
