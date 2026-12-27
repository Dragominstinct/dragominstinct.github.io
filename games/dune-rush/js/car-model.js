// موديل العربية: جسم متكوّن من مقاطع عرضية (loft) بنسَب عربية سباق حقيقية،
// وفوقه تفاصيل حقيقية: زجاج، كشافات بعدسات، شبكة بشبائح، مرايا، سبويلر،
// صدامات، ديفيوزر، عوادم، أقراص فرامل وكاليبرات، جنوط ١٠ سبوك، وخطوط أبواب.
import * as THREE from '../vendor/three.min.js';
import { clamp } from './util.js';

const LEN = 4.90;
const Z_REAR = -LEN / 2;
const Z_FRONT = LEN / 2;
const WHEEL_R = 0.35;
const AXLE_Z = 1.46;

// منحنى بمفاتيح ناعمة (smoothstep بين كل مفتاحين)
function keyCurve(keys, s) {
  if (s <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [s0, v0] = keys[i];
    const [s1, v1] = keys[i + 1];
    if (s <= s1) {
      const t = clamp((s - s0) / (s1 - s0 || 1e-6), 0, 1);
      return v0 + (v1 - v0) * (t * t * (3 - 2 * t));
    }
  }
  return keys[keys.length - 1][1];
}

const W_KEYS = [[0, 0.56], [0.05, 0.82], [0.16, 1.02], [0.30, 0.97], [0.46, 0.90], [0.62, 0.94], [0.80, 1.02], [0.92, 0.90], [1, 0.64]];
const BOT_KEYS = [[0, 0.36], [0.07, 0.26], [0.22, 0.23], [0.5, 0.21], [0.78, 0.23], [0.93, 0.29], [1, 0.38]];
const TOP_KEYS = [[0, 0.93], [0.10, 0.97], [0.28, 1.00], [0.44, 0.96], [0.60, 0.91], [0.76, 0.87], [0.90, 0.80], [1, 0.68]];
const EXP_KEYS = [[0, 3.6], [0.5, 3.1], [1, 2.6]];

function sectionParams(s) {
  const z = Z_REAR + s * LEN;
  let w = keyCurve(W_KEYS, s);
  const yb0 = keyCurve(BOT_KEYS, s);
  const yt = keyCurve(TOP_KEYS, s);
  const n = keyCurve(EXP_KEYS, s);
  // خصر (coke bottle)
  w *= 1 - 0.03 * Math.exp(-Math.pow((s - 0.46) / 0.18, 2));
  // قوس العجل: القاع بيطلع فوق العجلة
  let yb = yb0;
  for (const az of [AXLE_Z, -AXLE_Z]) {
    const d = Math.abs(z - az);
    if (d < 0.66) yb += 0.34 * Math.pow(Math.cos((d / 0.66) * Math.PI / 2), 1.4);
  }
  return { z, w, yb, yt, n };
}

// نقطة على مقطع عرضي (superellipse)
function ringPoint(p, theta, out) {
  const cy = (p.yt + p.yb) / 2;
  const hh = (p.yt - p.yb) / 2;
  const c = Math.cos(theta), sn = Math.sin(theta);
  const e = 2 / p.n;
  const x = Math.sign(c) * Math.pow(Math.abs(c), e) * p.w;
  let y = cy + Math.sign(sn) * Math.pow(Math.abs(sn), e) * hh;
  // كتف: تسطيح خفيف أعلى الجنب
  if (sn > 0 && Math.abs(c) > 0.25) y -= 0.018 * Math.pow(Math.abs(c), 1.2);
  out.set(x, y, p.z);
  return out;
}

// بناء سطح loft كامل (مقفول من الطرفين)
function buildLoft(sections, ringCount, sectionFn, opts = {}) {
  const sFrom = opts.sFrom ?? 0;
  const sTo = opts.sTo ?? 1;
  const pos = [];
  const uvs = [];
  const idx = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= sections; i++) {
    const s = sFrom + (sTo - sFrom) * (i / sections);
    const p = sectionFn(s);
    for (let j = 0; j <= ringCount; j++) {
      const th = (j / ringCount) * Math.PI * 2;
      ringPoint(p, th, v);
      pos.push(v.x, v.y, v.z);
      uvs.push(s, j / ringCount);
    }
  }
  const row = ringCount + 1;
  for (let i = 0; i < sections; i++) {
    for (let j = 0; j < ringCount; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  if (opts.caps !== false) {
    // غطاء أمامي وخلفي
    for (const end of [0, 1]) {
      const p = sectionFn(end);
      const ci = pos.length / 3;
      pos.push(0, (p.yt + p.yb) / 2, p.z);
      uvs.push(end, 0.5);
      const base = end === 0 ? 0 : sections * row;
      for (let j = 0; j < ringCount; j++) {
        const a = base + j, b = base + j + 1;
        if (end === 0) idx.push(ci, b, a); else idx.push(ci, a, b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// شريط سطحي (للأبواب/السقف) بين زاويتين
function buildBand(sFrom, sTo, thFrom, thTo, sectionFn, segs = 40, rings = 10) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const s = sFrom + (sTo - sFrom) * (i / segs);
    const p = sectionFn(s);
    for (let j = 0; j <= rings; j++) {
      const th = thFrom + (thTo - thFrom) * (j / rings);
      ringPoint(p, th, v);
      pos.push(v.x, v.y, v.z);
      uvs.push(i / segs, j / rings);
    }
  }
  const row = rings + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rings; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// مقاطع الكابينة (الزجاج)
const GH_ROOF = [[0.30, 0.99], [0.35, 1.20], [0.42, 1.30], [0.52, 1.31], [0.61, 1.24], [0.67, 1.08], [0.705, 1.00]];
const GH_W = [[0.30, 0.60], [0.40, 0.58], [0.55, 0.56], [0.665, 0.52], [0.705, 0.48]];

function ghSection(s) {
  const body = sectionParams(s);
  const roof = keyCurve(GH_ROOF, s);
  const w = body.w * keyCurve(GH_W, s);
  return { z: body.z, w, yb: body.yt - 0.06, yt: roof, n: 2.4 };
}

// عجلة مفصّلة: إطار + جنط ١٠ سبوك + قرص فرامل + كاليبر
function buildWheel(mats, detail = 1) {
  const g = new THREE.Group();
  const seg = detail >= 1 ? 64 : 28;
  // الإطار: lathe على محور Y وبعدين بيلف على محور X
  const prof = [];
  const halfW = 0.155;
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = WHEEL_R * (0.62 + 0.38 * Math.sin(t * Math.PI * 0.5));
    prof.push(new THREE.Vector2(r, -halfW + (i / 10) * halfW * 2 * 0.5));
  }
  // بروفايل مبسّط: جنب الإطار + المداس
  const pts = [];
  pts.push(new THREE.Vector2(0.24, -halfW));
  pts.push(new THREE.Vector2(WHEEL_R - 0.03, -halfW));
  pts.push(new THREE.Vector2(WHEEL_R, -halfW + 0.035));
  pts.push(new THREE.Vector2(WHEEL_R, halfW - 0.035));
  pts.push(new THREE.Vector2(WHEEL_R - 0.03, halfW));
  pts.push(new THREE.Vector2(0.24, halfW));
  const tireGeo = new THREE.LatheGeometry(pts, seg);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.castShadow = true;
  g.add(tire);

  // الجنط: حلقة + ١٠ سبوك + صرة
  const rimGeo = new THREE.CylinderGeometry(0.245, 0.245, halfW * 1.92, seg, 1, true);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.chrome);
  g.add(rim);
  const lipGeo = new THREE.TorusGeometry(0.245, 0.022, 8, seg);
  lipGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, mats.chrome);
    lip.position.x = s * halfW * 0.9;
    g.add(lip);
  }
  const spokeCount = detail >= 1 ? 10 : 6;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.215, 0.032), mats.gold);
    spoke.position.set(halfW * 0.55, Math.cos(a) * 0.125, Math.sin(a) * 0.125);
    spoke.rotation.x = -a;
    spoke.rotation.z = 0.12;
    g.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, halfW * 2.02, 14), mats.chrome);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, halfW * 2.1, 12), mats.gold);
  cap.rotation.z = Math.PI / 2;
  g.add(cap);
  // قرص فرامل + كاليبر
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.022, seg), mats.disc);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = -halfW * 0.25;
  g.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.07), mats.gold);
  caliper.position.set(-halfW * 0.25, 0.15, 0.02);
  g.add(caliper);
  return g;
}

export function buildCarModel(mats, detail = 'high') {
  const group = new THREE.Group();
  const hi = detail === 'high';
  const SECTIONS = hi ? 220 : 64;
  const RING = hi ? 150 : 40;

  // الجسم
  const bodyGeo = buildLoft(SECTIONS, RING, sectionParams);
  const body = new THREE.Mesh(bodyGeo, mats.paint);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // خطوط الأبواب والنصّات (شرايط رفيعة)
  const lineMat = mats.plastic;
  for (const side of [-1, 1]) {
    for (const z of [0.62, -0.72]) {
      const p = sectionParams((z - Z_REAR) / LEN);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.012, p.yt - p.yb - 0.06, 0.014), lineMat);
      line.position.set(side * (p.w - 0.012), (p.yt + p.yb) / 2 - 0.02, z);
      group.add(line);
    }
    // مقبض باب
    const hp = sectionParams((0.35 - Z_REAR) / LEN);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.19), mats.chrome);
    handle.position.set(side * (hp.w - 0.005), hp.yt - 0.18, 0.35);
    group.add(handle);
    // فتحة تهوية على الجنب
    const vp = sectionParams((0.72 - Z_REAR) / LEN);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.10, 0.30), mats.carbon);
    vent.position.set(side * (vp.w - 0.01), vp.yt - 0.34, 0.72);
    group.add(vent);
  }

  // الكابينة (زجاج) + سقف مطلي
  const ghGeo = buildLoft(hi ? 90 : 34, hi ? 110 : 36, ghSection, { sFrom: 0.30, sTo: 0.705 });
  const gh = new THREE.Mesh(ghGeo, mats.glass);
  gh.castShadow = false;
  group.add(gh);
  const roofGeo = buildBand(0.375, 0.625, Math.PI * 0.22, Math.PI * 0.78, (s) => {
    const p = ghSection(s);
    return { z: p.z, w: p.w * 1.012, yb: p.yb, yt: p.yt * 1.006, n: p.n };
  }, hi ? 60 : 24, hi ? 40 : 14);
  const roofPanel = new THREE.Mesh(roofGeo, mats.paint);
  roofPanel.castShadow = true;
  group.add(roofPanel);

  // أعمدة A و C
  for (const side of [-1, 1]) {
    const aP = ghSection(0.315);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.30, 0.10), mats.paint);
    pillar.position.set(side * (aP.w - 0.02), aP.yt - 0.20, aP.z + 0.03);
    pillar.rotation.x = -0.62;
    group.add(pillar);
    const cP = ghSection(0.695);
    const cPil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.12), mats.paint);
    cPil.position.set(side * (cP.w - 0.02), cP.yt - 0.18, cP.z - 0.02);
    cPil.rotation.x = 0.5;
    group.add(cPil);
  }

  // ---------- المقدمة ----------
  const nose = sectionParams(1);
  const noseZ = nose.z;
  // شبكة بشبائح
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.20, 0.06), mats.plastic);
  grille.position.set(0, 0.42, noseZ - 0.02);
  group.add(grille);
  for (let i = 0; i < 7; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.012, 0.02), mats.chrome);
    slat.position.set(0, 0.34 + i * 0.027, noseZ + 0.012);
    group.add(slat);
  }
  // فتحات هواء سفلية
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.13, 0.05), mats.carbon);
    intake.position.set(side * 0.62, 0.30, noseZ - 0.01);
    group.add(intake);
  }
  // سبليتر أمامي
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.028, 0.09), mats.carbon);
  splitter.position.set(0, 0.245, noseZ - 0.02);
  group.add(splitter);

  // كشافات بعدسة
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.09), mats.plastic);
    housing.position.set(side * 0.60, 0.58, noseZ - 0.05);
    group.add(housing);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 12), mats.head);
    lens.scale.set(1, 0.72, 0.5);
    lens.position.set(side * 0.60, 0.58, noseZ + 0.005);
    group.add(lens);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 20), mats.chrome);
    ring.position.set(side * 0.60, 0.58, noseZ + 0.004);
    group.add(ring);
    // شمعة LED صغيرة تحت
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.018, 0.02), mats.head);
    drl.position.set(side * 0.60, 0.50, noseZ - 0.02);
    group.add(drl);
  }
  // شعار ذهبي
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), mats.gold);
  badge.position.set(0, 0.52, noseZ + 0.02);
  group.add(badge);

  // ---------- المؤخرة ----------
  const tail = sectionParams(0);
  const tailZ = tail.z;
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.075, 0.05), mats.tail);
  lightBar.position.set(0, 0.80, tailZ + 0.02);
  group.add(lightBar);
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.05), mats.tail);
    tl.position.set(side * 0.56, 0.70, tailZ + 0.015);
    group.add(tl);
  }
  // ديفيوزر بزعانف
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.045, 0.10), mats.carbon);
  diffuser.position.set(0, 0.25, tailZ + 0.03);
  group.add(diffuser);
  for (let i = 0; i < 5; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.07, 0.09), mats.carbon);
    fin.position.set(-0.44 + i * 0.22, 0.27, tailZ + 0.03);
    group.add(fin);
  }
  // عوادم رباعية
  for (const side of [-1, 1]) {
    for (const dy of [-0.055, 0.055]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.14, 14), mats.chrome);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side * 0.42, 0.30 + dy, tailZ + 0.06);
      group.add(pipe);
    }
  }
  // سبويلر
  const wingY = 0.94;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.028, 0.20), mats.carbon);
  wing.position.set(0, wingY, tailZ + 0.06);
  wing.rotation.x = -0.10;
  wing.castShadow = true;
  group.add(wing);
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.10, 0.20), mats.carbon);
    plate.position.set(side * 0.67, wingY + 0.01, tailZ + 0.06);
    group.add(plate);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.05), mats.carbon);
    strut.position.set(side * 0.44, wingY - 0.10, tailZ + 0.06);
    group.add(strut);
  }

  // ---------- المرايا ----------
  for (const side of [-1, 1]) {
    const p = sectionParams(0.735);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.028, 0.028), mats.carbon);
    arm.position.set(side * (p.w + 0.03), p.yt - 0.10, p.z);
    group.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 0.15), mats.paint);
    mirror.position.set(side * (p.w + 0.085), p.yt - 0.095, p.z);
    mirror.castShadow = true;
    group.add(mirror);
    const glassM = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.06, 0.13), mats.chrome);
    glassM.position.set(side * (p.w + 0.058), p.yt - 0.095, p.z);
    group.add(glassM);
  }

  // الرفارف بقت جزء من الجسم نفسه (القاع بيطلع فوق العجلة في sectionParams)
  for (const side of [-1, 1]) {
    const p = sectionParams((AXLE_Z - Z_REAR) / LEN);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.032, 0.92), mats.carbon);
    lip.position.set(side * (p.w - 0.005), p.yb + 0.02, AXLE_Z);
    group.add(lip);
    const lip2 = lip.clone();
    lip2.position.z = -AXLE_Z;
    group.add(lip2);
  }

  // ---------- العجل ----------
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const w = buildWheel(mats, hi ? 1 : 0.5);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels };
}

export { WHEEL_R as MODEL_WHEEL_R };

// خرائط سطح الدهان: فواصل ألواح + خط الكتف + نويز ناعم — كلها على السطح نفسه
export function makePaintMaps(size = 1024) {
  const W = size, H = size / 2;
  const hf = new Float32Array(W * H);
  const noise = (x, y) => {
    const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const u = i / W, v = j / H;
      // نويز ناعم بيكسر انعكاس الدهان
      let h = 0.5 + (noise(Math.floor(u * 220), Math.floor(v * 110)) - 0.5) * 0.055;
      h += (noise(Math.floor(u * 60), Math.floor(v * 30)) - 0.5) * 0.03;
      // خط الكتف على الجنابين
      for (const vv of [0.115, 0.385, 0.615, 0.885]) {
        const d = Math.abs(v - vv);
        if (d < 0.006) h -= 0.34 * (1 - d / 0.006);
      }
      // فواصل الألواح (على طول العربية): كبوت، شنطة، أبواب
      for (const uu of [0.225, 0.30, 0.545, 0.775, 0.86]) {
        const d = Math.abs(u - uu);
        if (d < 0.0022) h -= 0.5 * (1 - d / 0.0022);
      }
      hf[j * W + i] = h;
    }
  }
  const nd = new Uint8Array(W * H * 4);
  const rd = new Uint8Array(W * H * 4);
  const strength = 3.2;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const iL = (i - 1 + W) % W, iR = (i + 1) % W;
      const jU = (j - 1 + H) % H, jD = (j + 1) % H;
      const dx = (hf[j * W + iR] - hf[j * W + iL]) * strength;
      const dy = (hf[jD * W + i] - hf[jU * W + i]) * strength;
      const len = Math.hypot(-dx, -dy, 1);
      const k = (j * W + i) * 4;
      nd[k] = ((-dx / len) * 0.5 + 0.5) * 255;
      nd[k + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      nd[k + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      nd[k + 3] = 255;
      const rough = 255 - Math.round((0.5 - hf[j * W + i]) * 180);
      rd[k] = rd[k + 1] = rd[k + 2] = Math.max(40, Math.min(255, rough));
      rd[k + 3] = 255;
    }
  }
  const normal = new THREE.DataTexture(nd, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.magFilter = THREE.LinearFilter;
  normal.generateMipmaps = true;
  normal.needsUpdate = true;
  const rough = new THREE.DataTexture(rd, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.minFilter = THREE.LinearMipmapLinearFilter;
  rough.generateMipmaps = true;
  rough.needsUpdate = true;
  return { normal, rough };
}
