// الأرض: كثبان من ضوضاء fbm + مسار مستوي (Noise Displacement)،
// وتشويه حي تحت العجل على GPU عبر خريطة تشويه (deform map).
import * as THREE from '../vendor/three.min.js';
import { fbm, vnoise, clamp, lerp, smoothstep, mulberry32 } from './util.js';

export const WORLD = 470;           // مقاس الأرض (متر)
export const ROAD_HALF = 7.6;       // نص عرض المسار
const FIELD_N = 168;                // شبكة حقول المسافة
const DEFORM_RES = 256;             // دقة خريطة التشويه
const DEFORM_SIZE = 74;             // تغطي ٧٤ متر حوالين العربية
const DEFORM_AMT = 0.30;            // أقصى عمق للتشويه (متر)
const TRAIL_RES = 1024;             // خريطة آثار دائمة على كل الخريطة
const TRAIL_AMT = 0.10;             // عمق أثر العجل الدائم (متر)
const WATER_Y = -3.2;
const JUMP_SPOTS = [
  { at: 0.055, w: 12, h: 4.6 },
  { at: 0.305, w: 11, h: 3.9 },
  { at: 0.565, w: 14, h: 5.4 },
];
const OASIS = new THREE.Vector2(0, 0);

export class Terrain {
  constructor(preset) {
    this.preset = preset;
    this.size = WORLD;
    this.half = WORLD / 2;
    this.waterY = WATER_Y;
    this.oasis = OASIS;
    this._tmpN = new THREE.Vector3();

    this._buildTrack();
    this._buildFields();
    this._buildDeformTexture();
    this._buildTrailTexture();
    this._buildGeometry(preset.terrainSegs || 128);
    this._buildMaterial();
  }

  // ---------- المسار: حلقة مغلقة متموّجة ----------
  _buildTrack() {
    const rnd = mulberry32(7);
    const pts = [];
    const N = 11;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = 118 + 30 * Math.sin(a * 2 + 1.1) + 14 * Math.sin(a * 3 - 0.4) + (rnd() - 0.5) * 8;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    this.SAMPLES = 420;
    this.track = [];
    for (let i = 0; i < this.SAMPLES; i++) {
      const t = i / this.SAMPLES;
      const p = this.curve.getPointAt(t);
      this.track.push({ t, x: p.x, z: p.z, y: this._roadY(t) });
    }
    // طول المسار التقريبي
    let len = 0;
    for (let i = 0; i < this.SAMPLES; i++) {
      const a = this.track[i], b = this.track[(i + 1) % this.SAMPLES];
      len += Math.hypot(b.x - a.x, b.z - a.z);
    }
    this.trackLength = len;
  }

  // ارتفاع منسوب المسار على طول الحلقة (متموّج بلطف)
  _roadY(t) {
    return 5.2 + 2.6 * Math.sin(t * Math.PI * 2 * 1.5 + 0.4) + 1.7 * Math.cos(t * Math.PI * 2 * 2.3 + 1.1);
  }

  // ---------- حقول المسافة إلى المسار ----------
  _buildFields() {
    const n = FIELD_N;
    this.fieldN = n;
    this.dist = new Float32Array(n * n);
    this.tNear = new Float32Array(n * n);
    const cell = this.size / (n - 1);
    for (let j = 0; j < n; j++) {
      const z = -this.half + j * cell;
      for (let i = 0; i < n; i++) {
        const x = -this.half + i * cell;
        let best = 1e9, bt = 0;
        for (let k = 0; k < this.SAMPLES; k += 3) {
          const p = this.track[k];
          const dx = p.x - x, dz = p.z - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; bt = p.t; }
        }
        // تنعيم دقيق حوالين أقرب نقطة
        const k0 = Math.round(bt * this.SAMPLES);
        for (let k = k0 - 3; k <= k0 + 3; k++) {
          const p = this.track[(k + this.SAMPLES) % this.SAMPLES];
          const dx = p.x - x, dz = p.z - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; bt = p.t; }
        }
        const idx = j * n + i;
        this.dist[idx] = Math.sqrt(best);
        this.tNear[idx] = bt;
      }
    }
  }

  _sampleField(arr, x, z) {
    const n = this.fieldN;
    const fx = clamp((x + this.half) / this.size, 0, 0.9999) * (n - 1);
    const fz = clamp((z + this.half) / this.size, 0, 0.9999) * (n - 1);
    const i0 = Math.floor(fx), j0 = Math.floor(fz);
    const tx = fx - i0, tz = fz - j0;
    const i1 = Math.min(i0 + 1, n - 1), j1 = Math.min(j0 + 1, n - 1);
    const a = arr[j0 * n + i0], b = arr[j0 * n + i1], c = arr[j1 * n + i0], d = arr[j1 * n + i1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }

  // مسافة النقطة عن مركز المسار (متر)
  roadDist(x, z) { return this._sampleField(this.dist, x, z); }
  onRoad(x, z) { return this.roadDist(x, z) < ROAD_HALF; }

  // ---------- دالة الارتفاع الأساسية ----------
  duneHeight(x, z) {
    const warp = fbm(x * 0.0035 + 5.2, z * 0.0035 - 3.1, 3) * 70;
    const s = (x * 0.72 + z * 0.69) * 0.042 + warp * 0.03;
    const ridge = Math.pow(Math.abs(Math.sin(s)), 1.7);
    let h = ridge * 17;
    h += fbm(x * 0.011 + 2.2, z * 0.011 - 1.4, 4) * 10 - 5;
    h += fbm(x * 0.047 + 9, z * 0.047 - 4, 2) * 1.5;
    return h;
  }

  heightAt(x, z) {
    const dune = this.duneHeight(x, z);
    const d = this.roadDist(x, z);
    const rt = this._sampleField(this.tNear, x, z);
    const ry = this._roadY(rt);
    // تسطيح المسار: ١ على المسار، وصفر بعيد عنه
    const w = 1 - smoothstep(ROAD_HALF * 0.75, ROAD_HALF + 9, d);
    let h = lerp(dune, ry, w * 0.97);
    // حوض الواحة في النص
    const od = Math.hypot(x - OASIS.x, z - OASIS.y);
    const basin = 1 - smoothstep(10, 52, od);
    h = lerp(h, WATER_Y - 4.5, basin * 0.92);
    // تمويج صغير في قاع البحيرة
    h += basin * 0.6 * (fbm(x * 0.09, z * 0.09, 2) - 0.5);
    // قفزات: ٣ مطبات على المسار
    if (w > 0.35) {
      const arc = rt * this.trackLength;
      for (const j of JUMP_SPOTS) {
        const d = Math.abs(arc - j.at * this.trackLength);
        if (d < j.w) {
          const k = 1 - d / j.w;
          h += j.h * k * k * (3 - 2 * k) * w;
        }
      }
    }
    return h;
  }

  normalAt(x, z, out = this._tmpN) {
    const e = 0.6;
    const hL = this.heightAt(x - e, z), hR = this.heightAt(x + e, z);
    const hD = this.heightAt(x, z - e), hU = this.heightAt(x, z + e);
    out.set(hL - hR, 2 * e, hD - hU).normalize();
    return out;
  }

  // ---------- خريطة التشويه (آثار العجل) ----------
  _buildDeformTexture() {
    const n = DEFORM_RES;
    this.deformData = new Uint8Array(n * n);
    const tex = new THREE.DataTexture(this.deformData, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.deformTex = tex;
    this.deformCenter = new THREE.Vector2(0, 0);
    this.deformRect = new THREE.Vector4(0, 0, DEFORM_SIZE, DEFORM_SIZE);
    this._syncDeformRect();
  }

  _buildTrailTexture() {
    const n = TRAIL_RES;
    this.trailData = new Uint8Array(n * n);
    const tex = new THREE.DataTexture(this.trailData, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.trailTex = tex;
    this._trailDirty = false;
    this._trailTimer = 0;
  }

  // بصمة دائمة في خريطة آثار العجل (بتفضل على الأرض طول السباق)
  stampTrail(wx, wz, strength = 1) {
    if (!this.trailData || this.trailEnabled === false) return;
    const n = TRAIL_RES;
    const u = wx / (this.half * 2) + 0.5;
    const v = wz / (this.half * 2) + 0.5;
    if (u < 0.002 || u > 0.998 || v < 0.002 || v > 0.998) return;
    const cx = u * n, cy = v * n;
    const r = 1.6;
    const i0 = Math.max(0, Math.floor(cx - r)), i1 = Math.min(n - 1, Math.ceil(cx + r));
    const j0 = Math.max(0, Math.floor(cy - r)), j1 = Math.min(n - 1, Math.ceil(cy + r));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = i - cx, dy = j - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > 2.6) continue;
        const idx = j * n + i;
        const add = Math.exp(-d2 * 0.9) * 210 * strength;
        const val = this.trailData[idx] + add;
        this.trailData[idx] = val > 255 ? 255 : val;
      }
    }
    this._trailDirty = true;
  }

  _syncDeformRect() {
    this.deformRect.set(
      this.deformCenter.x - DEFORM_SIZE / 2,
      this.deformCenter.y - DEFORM_SIZE / 2,
      DEFORM_SIZE, DEFORM_SIZE,
    );
  }

  clearDeform() {
    this.deformData.fill(0);
    this.deformTex.needsUpdate = true;
  }

  // بصمة عجلة واحدة (gaussian صغيرة) في خريطة التشويه
  stampDeform(wx, wz, strength = 1, radiusTex = 2.2) {
    const n = DEFORM_RES;
    const u = (wx - (this.deformCenter.x - DEFORM_SIZE / 2)) / DEFORM_SIZE;
    const v = (wz - (this.deformCenter.y - DEFORM_SIZE / 2)) / DEFORM_SIZE;
    if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return;
    const cx = u * n, cy = v * n;
    const r = Math.ceil(radiusTex * 1.6);
    const i0 = Math.max(0, Math.floor(cx - r)), i1 = Math.min(n - 1, Math.ceil(cx + r));
    const j0 = Math.max(0, Math.floor(cy - r)), j1 = Math.min(n - 1, Math.ceil(cy + r));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = i - cx, dy = j - cy;
        const d2 = (dx * dx + dy * dy) / (radiusTex * radiusTex);
        if (d2 > 4) continue;
        const add = Math.exp(-d2 * 1.1) * 235 * strength;
        const idx = j * n + i;
        const val = this.deformData[idx] + add;
        this.deformData[idx] = val > 255 ? 255 : val;
      }
    }
    this._deformDirty = true;
    this.stampTrail(wx, wz, strength * 0.85);
  }

  // تحديث مركز خريطة التشويه (بتتزحزح مع العربية، وبتمسح لما تتحرك)
  updateDeform(dt, carPos) {
    const dx = carPos.x - this.deformCenter.x;
    const dz = carPos.z - this.deformCenter.y;
    if (Math.hypot(dx, dz) > DEFORM_SIZE * 0.22) {
      this.deformCenter.set(carPos.x, carPos.z);
      this.clearDeform();
      this._syncDeformRect();
    }
    if (this._deformDirty) {
      this.deformTex.needsUpdate = true;
      this._deformDirty = false;
    }
    this._trailTimer += dt;
    if (this.trailEnabled === false) { this._trailDirty = false; }
    if (this._trailDirty && this._trailTimer > 0.4) {
      this.trailTex.needsUpdate = true;
      this._trailDirty = false;
      this._trailTimer = 0;
    }
  }

  // ---------- الهندسة ----------
  _buildGeometry(segs) {
    this.segs = segs;
    const n = segs + 1;
    const size = this.size;
    const pos = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const col = new Float32Array(n * n * 3);
    const idx = [];
    const c1 = new THREE.Color(0xe4c592);   // رمل فاتح
    const c2 = new THREE.Color(0x9a6f3f);   // رمل غامق
    const c3 = new THREE.Color(0xcdb083);
    const tmp = new THREE.Color();
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -this.half + (i / segs) * size;
        const z = -this.half + (j / segs) * size;
        const y = this.heightAt(x, z);
        const k = j * n + i;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        uv[k * 2] = (x / size) * 38; uv[k * 2 + 1] = (z / size) * 38;
        const t = clamp((y + 6) / 26, 0, 1);
        tmp.copy(c2).lerp(c1, t);
        tmp.lerp(c3, fbm(x * 0.012 + 3, z * 0.012 - 5, 3) * 0.75);
        tmp.multiplyScalar(0.92 + 0.16 * fbm(x * 0.06, z * 0.06, 2));
        const d = this.roadDist(x, z);
        if (d < ROAD_HALF + 2) {
          // المسار أغمق شوية وأكثر تماسك
          tmp.lerp(new THREE.Color(0xb08f60), 0.35 * (1 - smoothstep(ROAD_HALF - 2, ROAD_HALF + 2, d)));
        }
        col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
      }
    }
    for (let j = 0; j < segs; j++) {
      for (let i = 0; i < segs; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, null);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'terrain';
  }

  _buildMaterial() {
    const normalTex = makeSandNormalMap(256);
    normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
    this.sandNormalTex = normalTex;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.97,
      metalness: 0.0,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(0.19, 0.19),
      dithering: true,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDeform = { value: this.deformTex };
      shader.uniforms.uDeformRect = { value: this.deformRect };
      shader.uniforms.uDeformAmt = { value: DEFORM_AMT };
      shader.uniforms.uTrail = { value: this.trailTex };
      shader.uniforms.uTrailAmt = { value: TRAIL_AMT };
      shader.uniforms.uTrailHalf = { value: this.half };
      shader.vertexShader = `
        uniform sampler2D uDeform;
        uniform vec4 uDeformRect;
        uniform float uDeformAmt;
        uniform sampler2D uTrail;
        uniform float uTrailAmt;
        uniform float uTrailHalf;
        varying float vTrail;
      ` + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec2 duv = (position.xz - uDeformRect.xy) / uDeformRect.zw;
         float dAmt = texture2D(uDeform, clamp(duv, 0.001, 0.999)).r;
         vec2 tuv = position.xz / (uTrailHalf * 2.0) + 0.5;
         float tAmt = texture2D(uTrail, clamp(tuv, 0.001, 0.999)).r;
         vTrail = tAmt;
         transformed.y -= dAmt * uDeformAmt + tAmt * uTrailAmt;`,
      );
      shader.fragmentShader = 'varying float vTrail;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         diffuseColor.rgb *= (1.0 - vTrail * 0.30);`,
      );
      this.shader = shader;
    };
    this.material = mat;
    this.mesh.material = mat;
  }

  setRippleScale(v) {
    if (this.sandNormalTex) this.sandNormalTex.repeat.set(v, v);
  }

  // نقاط على المسار لبوابات/صخور
  pointAt(t, offset = 0, out = new THREE.Vector3()) {
    const i = Math.floor(((t % 1) + 1) % 1 * this.SAMPLES) % this.SAMPLES;
    const p = this.track[i];
    const q = this.track[(i + 1) % this.SAMPLES];
    const ang = Math.atan2(q.x - p.x, q.z - p.z);
    out.set(p.x + Math.cos(ang) * offset, p.y, p.z - Math.sin(ang) * offset);
    return out;
  }

  headingAt(t) {
    const i = Math.floor(((t % 1) + 1) % 1 * this.SAMPLES) % this.SAMPLES;
    const p = this.track[i], q = this.track[(i + 1) % this.SAMPLES];
    return Math.atan2(q.x - p.x, q.z - p.z);
  }
}

// خريطة normal إجرائية للرمل: خطوط هوا + تمويج
export function makeSandNormalMap(size = 256) {
  const h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size, v = j / size;
      // تمويج قطري
      const ripple = Math.sin((u * 34 + v * 12 + fbm(u * 5, v * 5, 3) * 6) * Math.PI * 2) * 0.5 + 0.5;
      // خطوط هوا ممتدة في اتجاه الريح
      const wind = fbm(u * 9 + v * 1.5, v * 46, 3);
      h[j * size + i] = ripple * 0.62 + wind * 0.38;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const iL = (i - 1 + size) % size, iR = (i + 1) % size;
      const jU = (j - 1 + size) % size, jD = (j + 1) % size;
      const dx = (h[j * size + iR] - h[j * size + iL]) * strength;
      const dy = (h[jD * size + i] - h[jU * size + i]) * strength;
      const nx = -dx, ny = -dy, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const k = (j * size + i) * 4;
      data[k] = ((nx / len) * 0.5 + 0.5) * 255;
      data[k + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      data[k + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
