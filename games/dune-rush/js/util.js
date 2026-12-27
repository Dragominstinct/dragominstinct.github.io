// أدوات رياضية وعشوائية — كله مكتوب هنا، مفيش أي مكتبة خارجية.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
};
// دنّبر: تبعية معدّلة بالإطار (frame-rate independent)
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const dampAngle = (a, b, lambda, dt) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-lambda * dt));
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// value noise ثنائي الأبعاد
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export function fbm(x, y, oct = 4, lac = 2.03, gain = 0.5) {
  let s = 0, amp = 1, norm = 0, fx = x, fy = y;
  for (let i = 0; i < oct; i++) {
    s += vnoise(fx, fy) * amp;
    norm += amp;
    amp *= gain;
    fx = fx * lac + 17.3;
    fy = fy * lac - 9.7;
  }
  return s / norm;
}

// تنسيق الوقت بصيغة 00:00.00 بأرقام لاتينية
export function fmtTime(ms) {
  if (!isFinite(ms) || ms < 0) return '—';
  const t = ms / 1000;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const cs = Math.floor((t * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

// raycast حقيقي على حقل الارتفاع: مشي على الشعاع + تنصيف
export function raycastHeightfield(ox, oy, oz, dx, dy, dz, heightAt, maxDist = 6, steps = 12) {
  let prevT = 0;
  let prevDiff = oy - heightAt(ox, oz);
  // لو أصل الشعاع جوّه الأرض أصلًا، يبقى التقاطع عند الصفر
  if (prevDiff <= 0) return { hit: true, t: 0, x: ox, y: heightAt(ox, oz), z: oz };
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * maxDist;
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    const diff = y - heightAt(x, z);
    if (diff <= 0 && prevDiff > 0) {
      // تنصيف للدقة
      let lo = prevT, hi = t;
      for (let k = 0; k < 7; k++) {
        const mid = (lo + hi) * 0.5;
        const my = oy + dy * mid;
        if (my - heightAt(ox + dx * mid, oz + dz * mid) > 0) lo = mid; else hi = mid;
      }
      const hitT = (lo + hi) * 0.5;
      return { hit: true, t: hitT, x: ox + dx * hitT, y: oy + dy * hitT, z: oz + dz * hitT };
    }
    prevT = t;
    prevDiff = diff;
  }
  return { hit: false, t: maxDist };
}
