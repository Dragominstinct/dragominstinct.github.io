import * as THREE from 'three';

/* ============================================================
   METROPOLIS — الفن
   بيوت ومباني وطرق وشجر بأسلوب isometric دافي، زي مرجع حمو.
   كل مبنى بيتجمّع في mesh واحد بألوان على الرؤوس = draw call واحد.
   ============================================================ */

export const PALETTE = {
  paper: 0xf2ede4,
  field: 0x86bd55,
  ground: 0x8fc95c,
  ink: 0x0e1a24,
  inkSoft: 0x24384a,
  honey: 0xe8a33d,
  teal: 0x2fa8a0,
  brick: 0xd9553f,
  slate: 0x5b6672,
  road: 0x474d55,
  roof: 0x9e3a26,
  parkDeep: 0x1f8f88,
};

const C = {
  grass: 0x8ec25c,
  grassPlot: 0x93c962,
  grassDark: 0x6ba341,
  hedge: 0x4f8a3c,
  sand: 0xead7a8,
  sandDark: 0xd9c48f,
  sea: 0x3fa7c2,
  seaDeep: 0x2d8ba7,
  foam: 0xe6f6f7,
  asphalt: 0x555c66,
  asphaltAlt: 0x5d646e,
  sidewalk: 0xd9d0bb,
  curb: 0xc3b9a2,
  lane: 0xf2e8c6,
  trunk: 0x7a5232,
  leafA: 0x3f8a45,
  leafB: 0x51a44e,
  leafC: 0x2f7a3c,
  leafD: 0x9cc24a,
  palm: 0x3d8f4a,
  palmDark: 0x2f7a3c,
  glass: 0x2f4a57,
  glassLight: 0x4a6b78,
  lit: 0xffd98a,
  door: 0x6b4630,
  metal: 0x8b9299,
  metalDark: 0x5c646b,
  concrete: 0xbfc3c0,
  water: 0x4fb3c9,
  lamp: 0xffe2a8,
  carRed: 0xd7523f,
  carBlue: 0x3f7fa8,
  carCream: 0xf0e7d2,
  carGreen: 0x4f9a5c,
  carYellow: 0xe8b93f,
};

/* ---------- الثيمات: دافي / مشرق / شمس / ليل ---------- */
const THEMES = {
  warm: {
    sky: 0xd7edf0, glow: false,
    lights: { sun: 0.86, sunColor: 0xfff2d8, sunPos: [-24, 22, 17], hemi: 0.42, hemiSky: 0xd8ecff, hemiGround: 0x6f8f4f, ambient: 0.13 },
    field: { base: '#8ec25c', spots: ['#7fb04f', '#9acb67', '#86bb56', '#74a648'] },
    plot: { base: '#93c962', spots: ['#8bbd58', '#9dd06a', '#86b954'] },
    colors: { asphalt: 0x555c66, asphaltAlt: 0x5d646e, sidewalk: 0xd9d0bb, curb: 0xc3b9a2, lane: 0xf2e8c6, sand: 0xead7a8, sandDark: 0xd9c48f, sea: 0x3fa7c2, foam: 0xe6f6f7, hedge: 0x4f8a3c, trunk: 0x7a5232, leafA: 0x3f8a45, leafB: 0x51a44e, leafC: 0x2f7a3c, palm: 0x3d8f4a, palmDark: 0x2f7a3c, metal: 0x8b9299, metalDark: 0x5c646b, concrete: 0xbfc3c0, lit: 0xffd98a, water: 0x4fb3c9 },
    walls: [0xf6e0ac, 0xf0c98a, 0xe89a5a, 0xd9774a, 0xc75a44, 0xe8b93f, 0xdc9c8a, 0xf7efd8, 0xc8dcc0, 0xa9c6d8, 0xf2b8a0, 0xe6a94a],
    roofs: [0xa8402c, 0xb04a30, 0xc2603c, 0x8f4b32, 0x6d4c34, 0xa8402c, 0xb04a30, 0xc2603c, 0x47684f, 0x4c6b86],
    glass: [0x3f6f86, 0x35607a, 0x4a7f96, 0x2f5568, 0x46808f],
  },
  bright: {
    sky: 0xcfeaf5, glow: false,
    lights: { sun: 1.02, sunColor: 0xfff8e6, sunPos: [-26, 26, 18], hemi: 0.52, hemiSky: 0xe8f6ff, hemiGround: 0x9fbf6e, ambient: 0.17 },
    field: { base: '#8fd457', spots: ['#7cc247', '#a2e26b', '#8ad050', '#74b840'] },
    plot: { base: '#9ade63', spots: ['#92d55a', '#a6e772', '#8bd153'] },
    colors: { asphalt: 0x707781, asphaltAlt: 0x79808a, sidewalk: 0xe8dfc9, curb: 0xd3c9b0, lane: 0xfff7dc, sand: 0xf4e3ba, sandDark: 0xe4d09c, sea: 0x4bbdd9, foam: 0xf2fcfd, hedge: 0x5fa348, trunk: 0x8a5f38, leafA: 0x4aa04f, leafB: 0x62b858, leafC: 0x368f45, palm: 0x4aa456, palmDark: 0x3a8a48, metal: 0x9aa1a8, metalDark: 0x6a727a, concrete: 0xcfd3d0, lit: 0xffd98a, water: 0x5cc4d8 },
    walls: [0xffe9b8, 0xffd18a, 0xff9f5f, 0xef7050, 0xffc94a, 0xf5a893, 0xfff0d2, 0xd4ecca, 0xaed6ec, 0xffc9a8, 0xffb45c],
    roofs: [0xd4502f, 0xe05a33, 0xc9532f, 0xa8552f, 0x8a5a3a, 0x4f8f66, 0x5a86a8, 0xe06a3a],
    glass: [0x3f88a8, 0x3578a0, 0x4a9ac0, 0x2f6a90, 0x53a3b8],
  },
  sunny: {
    sky: 0x79c6ef, glow: false,
    lights: { sun: 1.3, sunColor: 0xf2fbff, sunPos: [-4, 38, 26], hemi: 0.58, hemiSky: 0xd2ecff, hemiGround: 0x9fbf74, ambient: 0.14 },
    field: { base: '#84d24d', spots: ['#74c440', '#98e063', '#7ecd48', '#6cba38'] },
    plot: { base: '#8dd955', spots: ['#84d04d', '#9ce468', '#7cc845'] },
    colors: { asphalt: 0x767d88, asphaltAlt: 0x7f8691, sidewalk: 0xf0e7d0, curb: 0xdcd2b8, lane: 0xfffbe6, sand: 0xfaecc6, sandDark: 0xecd8a4, sea: 0x3fb8e0, foam: 0xf4feff, hedge: 0x63ab46, trunk: 0x8f6236, leafA: 0x4aab4a, leafB: 0x68c65a, leafC: 0x349a42, palm: 0x4cb056, palmDark: 0x3a9a48, metal: 0xa2a9b0, metalDark: 0x707880, concrete: 0xd6dad6, lit: 0xffe09a, water: 0x59cbe4 },
    walls: [0xfff0c2, 0xffd98f, 0xffa763, 0xf5734e, 0xffd24f, 0xffb09a, 0xfffdf4, 0xd8f0cc, 0xb4ddf2, 0xffd0ac, 0xffc069],
    roofs: [0xe0522c, 0xef6134, 0xd4572d, 0xb85a30, 0x94613c, 0x54996c, 0x6290b4, 0xf07540],
    glass: [0x4593b4, 0x3a82ab, 0x50a6cc, 0x336f96, 0x5aafc4],
  },
  night: {
    sky: 0x0c1a28, glow: true,
    lights: { sun: 0.42, sunColor: 0xa8c0e0, sunPos: [-20, 26, 14], hemi: 0.22, hemiSky: 0x33486a, hemiGround: 0x151d26, ambient: 0.11 },
    field: { base: '#1d3a24', spots: ['#17301d', '#254a2c', '#1a3520', '#132a19'] },
    plot: { base: '#21402a', spots: ['#1b3623', '#2a5033', '#1e3a26'] },
    colors: { asphalt: 0x2b323d, asphaltAlt: 0x333a46, sidewalk: 0x4e5865, curb: 0x3d454f, lane: 0xb0a884, sand: 0x6a6150, sandDark: 0x564e40, sea: 0x1b3c54, foam: 0x3a6274, hedge: 0x2e5638, trunk: 0x3a2c22, leafA: 0x2b5c36, leafB: 0x356b3c, leafC: 0x22492c, palm: 0x2e6a3e, palmDark: 0x235231, metal: 0x5e6772, metalDark: 0x3a424c, concrete: 0x757e88, lit: 0xffcf7a, water: 0x27506a },
    walls: [0x8a7a68, 0x9a8068, 0xa88a6a, 0x8e7460, 0x9c8a72, 0xa89070, 0x8c8678, 0x7a8778, 0x70808e, 0x9a7a6a, 0xa68662],
    roofs: [0x7a3a2c, 0x8a4232, 0x944a34, 0x6a3a30, 0x563a30, 0x3e5a48, 0x3e5a72, 0x9a4a36],
    glass: [0x1e2c38, 0x243440, 0x1a2733, 0x2a3a48, 0x22323e],
  },
};

let activeTheme = THEMES.warm;
let GLOW = false;
let LAMP = 1;

export function setLamp(v) { LAMP = Math.max(0.25, Math.min(2.2, Number(v) || 1)); }

/* يفتّح/يعتّم لون بمقدار */
function shade(color, k) {
  const c = new THREE.Color(color);
  return new THREE.Color(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k));
}

export function setTheme(name) {
  activeTheme = THEMES[name] || THEMES.warm;
  /* شبابيك مولعة: بنبنيها دايماً ونسطّع نورها بالليل (مش بنشيلها بالنهار) */
  GLOW = true;
  Object.assign(C, activeTheme.colors);
  WALL.length = 0; WALL.push(...activeTheme.walls);
  ROOF.length = 0; ROOF.push(...activeTheme.roofs);
  GLASS.length = 0; GLASS.push(...activeTheme.glass);
  return activeTheme;
}

export function themeLights() { return activeTheme.lights; }
export function themeSky() { return activeTheme.sky; }
export function themeField() { return activeTheme.field; }
export function themePlot() { return activeTheme.plot; }
export function themeNames() { return Object.keys(THEMES); }

const WALL = [0xf6e0ac, 0xf0c98a, 0xe89a5a, 0xd9774a, 0xc75a44, 0xe8b93f, 0xdc9c8a, 0xf7efd8, 0xc8dcc0, 0xa9c6d8, 0xf2b8a0, 0xe6a94a];
const ROOF = [0xa8402c, 0xb04a30, 0xc2603c, 0x8f4b32, 0x6d4c34, 0xa8402c, 0xb04a30, 0xc2603c, 0x47684f, 0x4c6b86];

/* آخر لون سقف اتختار — buildingMesh بيحفظه على الميش عشان الـLOD يستخدم نفس اللون */
let LAST_ROOF = 0xa8503c;
function pickRoof(i) { LAST_ROOF = pick(ROOF, i); return LAST_ROOF; }
const GLASS = [0x3f6f86, 0x35607a, 0x4a7f96, 0x2f5568, 0x46808f];

/* ---------- عشوائية ثابتة ---------- */
export function hash(x, z, s = 0) {
  let v = Math.imul((x | 0) + 1, 374761393) ^ Math.imul((z | 0) + 1, 668265263) ^ Math.imul((s | 0) + 1, 2246822519);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return (v ^ (v >>> 16)) >>> 0;
}
const pick = (arr, h) => arr[(h >>> 0) % arr.length];

/* ---------- بناء هندسة ملوّنة ---------- */
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

class Builder {
  constructor() {
    this.pos = []; this.nor = []; this.col = [];
    this.gpos = []; this.gnor = []; this.gcol = [];
  }

  geo(g, color, o = {}) {
    return this._add(g, color, o, false);
  }

  glowGeo(g, color, o = {}) {
    return this._add(g, color, o, true);
  }

  _add(g, color, o = {}, glow = false) {
    const src = g.index ? g.toNonIndexed() : g;
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
    _q.setFromEuler(_e);
    _p.set(o.x || 0, o.y || 0, o.z || 0);
    _m4.compose(_p, _q, _one);
    src.applyMatrix4(_m4);
    const p = src.attributes.position.array;
    const n = src.attributes.normal.array;
    const c = new THREE.Color(color);
    const P = glow ? this.gpos : this.pos;
    const N = glow ? this.gnor : this.nor;
    const K = glow ? this.gcol : this.col;
    for (let i = 0; i < p.length; i += 3) {
      P.push(p[i], p[i + 1], p[i + 2]);
      N.push(n[i], n[i + 1], n[i + 2]);
      K.push(c.r, c.g, c.b);
    }
    src.dispose();
    if (src !== g) g.dispose();
    return this;
  }

  box(w, h, d, color, o) { return this.geo(new THREE.BoxGeometry(w, h, d), color, o); }
  glowBox(w, h, d, color, o) { return this.glowGeo(new THREE.BoxGeometry(w, h, d), color, o); }
  arc(r, h, seg, color, o = {}) {
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1, false, o.thetaStart || 0, o.thetaLength || Math.PI / 2);
    return this.geo(g, color, o);
  }
  /* شريط قوس في مستوى XZ بزوايا صريحة */
  band(r0, r1, a0, a1, seg, color, o = {}) {
    const y = o.y || 0;
    const c = new THREE.Color(color);
    const px = (t, r) => Math.cos(t) * r + (o.x || 0);
    const pz = (t, r) => Math.sin(t) * r + (o.z || 0);
    for (let i = 0; i < seg; i++) {
      const t0 = a0 + (a1 - a0) * (i / seg);
      const t1 = a0 + (a1 - a0) * ((i + 1) / seg);
      const A = [px(t0, r0), y, pz(t0, r0)];
      const B = [px(t0, r1), y, pz(t0, r1)];
      const Cc = [px(t1, r1), y, pz(t1, r1)];
      const D = [px(t1, r0), y, pz(t1, r0)];
      [A, Cc, B, A, D, Cc].forEach((v) => {
        this.pos.push(v[0], v[1], v[2]);
        this.nor.push(0, 1, 0);
        this.col.push(c.r, c.g, c.b);
      });
    }
    return this;
  }

  /* حلقة مسطّحة: بتستخدم لركن الطريق المنحني */
  ring(inner, outer, seg, color, o = {}) {
    const g = new THREE.RingGeometry(inner, outer, seg, 1, o.thetaStart || 0, o.thetaLength || Math.PI / 2);
    return this.geo(g, color, { ...o, rx: -Math.PI / 2 });
  }
  glowCyl(rt, rb, h, seg, color, o) { return this.glowGeo(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  cyl(rt, rb, h, seg, color, o) { return this.geo(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  cone(r, h, seg, color, o) { return this.geo(new THREE.ConeGeometry(r, h, seg), color, o); }
  ball(r, color, o) { return this.geo(new THREE.IcosahedronGeometry(r, 0), color, o); }

  gable(w, h, d, color, o = {}) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0);
    sh.lineTo(w / 2, 0);
    sh.lineTo(0, h);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 1 });
    g.translate(0, 0, -d / 2);
    return this.geo(g, color, o);
  }

  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.castShadow = true;
    m.receiveShadow = true;
    if (this.gpos.length) {
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(this.gpos, 3));
      gg.setAttribute('normal', new THREE.Float32BufferAttribute(this.gnor, 3));
      gg.setAttribute('color', new THREE.Float32BufferAttribute(this.gcol, 3));
      gg.computeBoundingSphere();
      const gm = new THREE.Mesh(gg, glowMat);
      gm.castShadow = false;
      gm.receiveShadow = false;
      gm.userData.glow = true;
      m.add(gm);
    }
    return m;
  }
}

const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
export const MAT = { solid: solidMat };

/* ---------- تفاصيل مشتركة ---------- */
function windowsFront(b, list, color = C.glass) {
  list.forEach(([x, y, w = 0.1, h = 0.1]) => b.box(w, h, 0.03, color, { x, y, z: 0.999 }));
}
function winAt(b, x, y, z, ry, w, h, color) {
  if (GLOW) {
    b.winN = (b.winN || 0) + 1;
    const lit = (hash(b.seed || 0, b.winN, 91) % 100) < 34;
    if (lit) b.glowBox(w, h, 0.03, C.lit, { x, y, z, ry });
    else b.box(w, h, 0.03, C.glass, { x, y, z, ry });
  } else b.box(w, h, 0.025, color, { x, y, z, ry });
}

/* نافذة على وشّ: مولعة ولا مطفية، وثابتة لكل مبنى */
function facadeWin(b, x, y, z, ry, w, h, onChance, key) {
  if (GLOW) {
    const lit = (hash(b.seed || 0, key, 55) % 100) < onChance;
    if (lit) b.glowBox(w, h, 0.03, C.lit, { x, y, z, ry });
    else b.box(w, h, 0.03, C.glass, { x, y, z, ry });
  } else b.box(w, h, 0.03, C.trim, { x, y, z, ry });
}

/* زجاج كبير: بيولع بالليل */
function glassBox(b, w, h, d, color, o) {
  if (GLOW) b.glowBox(w, h, d, C.lit, o);
  else b.box(w, h, d, color, o);
}
function hedgeRing(b, inset = 0.46, h = 0.05, color = C.hedge) {
  b.box(0.94, h, 0.04, color, { y: h / 2, z: inset });
  b.box(0.94, h, 0.04, color, { y: h / 2, z: -inset });
  b.box(0.04, h, 0.94, color, { y: h / 2, x: inset });
  b.box(0.04, h, 0.94, color, { y: h / 2, x: -inset });
}

/* ============================================================
   بيوت سكنية — 3 كثافات
   ============================================================ */
function houseCottage(b, h) {
  const wall = pick(WALL, h);
  const roof = pickRoof(h >>> 3);
  const w = 0.56, d = 0.5, bh = 0.46;
  hedgeRing(b, 0.46, 0.055);
  // ساحة خضرا صغيرة
  b.box(0.86, 0.02, 0.86, C.grassPlot, { y: 0.012 });
  b.box(w, bh, d, wall, { y: bh / 2 });
  // سقف جمالون
  b.gable(w + 0.12, 0.28, d + 0.12, roof, { y: bh });
  b.box(0.1, 0.24, 0.1, C.metalDark, { x: 0.15, y: bh + 0.2, z: -0.08 });
  // باب وشبابيك
  b.box(0.13, 0.19, 0.03, C.door, { y: 0.095, z: d / 2 + 0.012 });
  winAt(b, -0.15, 0.26, d / 2 + 0.012, 0, 0.1, 0.1, C.glass);
  winAt(b, 0.16, 0.26, d / 2 + 0.012, 0, 0.1, 0.1, C.glass);
  winAt(b, w / 2 + 0.012, 0.26, 0.02, Math.PI / 2, 0.1, 0.1, C.glass);
  // شجيرة صغيرة في الجنينة
  b.ball(0.07, C.leafB, { x: -0.3, y: 0.09, z: 0.3 });
  b.ball(0.055, C.leafA, { x: 0.3, y: 0.08, z: -0.3 });
}

function houseTown(b, h) {
  const wall = pick(WALL, h);
  const roof = pickRoof((h >>> 5) + 2);
  const w = 0.78, d = 0.66, bh = 0.82;
  const flat = h % 4 === 0;
  b.box(0.96, 0.02, 0.96, C.sidewalk, { y: 0.012 });
  b.box(0.96, 0.022, 0.18, C.grassPlot, { y: 0.013, z: 0.4 });
  b.box(w, bh, d, wall, { y: bh / 2 });
  b.box(w + 0.02, 0.02, d + 0.02, 0x000000, { y: 0.34 });
  if (flat) {
    b.box(w + 0.08, 0.06, d + 0.08, roof, { y: bh + 0.03 });
    b.box(w - 0.06, 0.05, d - 0.06, 0x776b59, { y: bh + 0.075 });
    b.cyl(0.06, 0.06, 0.1, 8, 0xe9dfc4, { x: 0.2, y: bh + 0.14, z: 0.14 });
  } else {
    // سقف قرميد جمالون بحافة
    b.gable(w + 0.16, 0.36, d + 0.16, roof, { y: bh });
    b.box(0.14, 0.24, 0.1, 0xc9b79a, { x: 0.24, y: bh + 0.26, z: -0.18 });
    b.box(0.12, 0.1, 0.03, C.glass, { y: bh + 0.16, z: d / 2 + 0.09 });
  }
  for (const y of [0.22, 0.55]) {
    winAt(b, -0.16, y, d / 2 + 0.012, 0, 0.12, 0.13, C.glass);
    winAt(b, 0.16, y, d / 2 + 0.012, 0, 0.12, 0.13, C.glass);
    winAt(b, w / 2 + 0.012, y, -0.1, Math.PI / 2, 0.13, 0.13, C.glass);
    winAt(b, w / 2 + 0.012, y, 0.14, Math.PI / 2, 0.13, 0.13, C.glass);
  }
  b.box(0.16, 0.24, 0.03, C.door, { y: 0.12, z: d / 2 + 0.012 });
  b.box(0.24, 0.03, 0.1, C.honey, { y: 0.27, z: d / 2 + 0.055 });
  if (h % 3 === 0) b.ball(0.08, C.leafB, { x: -0.34, y: 0.09, z: 0.38 });
}

function houseBlock(b, h) {
  const wall = pick(WALL, h + 3);
  const roof = pickRoof(h >>> 4);
  const w = 0.92, d = 0.8, bh = 1.12;
  b.box(0.98, 0.02, 0.98, C.sidewalk, { y: 0.012 });
  b.box(w, bh, d, wall, { y: bh / 2 });
  // شرفات
  for (const y of [0.34, 0.63]) {
    b.box(0.24, 0.03, 0.09, 0xd9cfb8, { x: -0.16, y, z: d / 2 + 0.045 });
    b.box(0.24, 0.03, 0.09, 0xd9cfb8, { x: 0.16, y, z: d / 2 + 0.045 });
    b.box(0.24, 0.08, 0.02, 0xd9cfb8, { x: -0.16, y: y + 0.05, z: d / 2 + 0.085 });
    b.box(0.24, 0.08, 0.02, 0xd9cfb8, { x: 0.16, y: y + 0.05, z: d / 2 + 0.085 });
  }
  // شبابيك
  for (const y of [0.24, 0.46, 0.68, 0.88]) {
    winAt(b, 0, y, d / 2 + 0.012, 0, 0.12, 0.11, C.glass);
    winAt(b, w / 2 + 0.012, y, 0.08, Math.PI / 2, 0.13, 0.11, C.glass);
    winAt(b, w / 2 + 0.012, y, -0.14, Math.PI / 2, 0.13, 0.11, C.glass);
  }
  // سقف + خزانات + سلالم
  b.box(w + 0.08, 0.07, d + 0.08, roof, { y: bh + 0.035 });
  b.box(0.24, 0.16, 0.2, 0x776b59, { x: -0.2, y: bh + 0.15, z: -0.1 });
  b.cyl(0.07, 0.07, 0.12, 8, 0xe9dfc4, { x: 0.18, y: bh + 0.13, z: 0.14 });
  b.box(0.12, 0.09, 0.1, C.metalDark, { x: 0.02, y: bh + 0.115, z: -0.2 });
  b.box(0.16, 0.24, 0.03, C.door, { y: 0.12, z: d / 2 + 0.012 });
}

function house(b, gx, gz, lv) {
  const h = hash(gx, gz, 1);
  const dc = Math.hypot(gx - 15.5, gz - 15.5) / 16;
  let v;
  if (lv >= 3) v = 2;
  else if (lv === 2) v = h % 3 === 0 ? 1 : 2;
  else if (dc < 0.3) v = h % 4 === 0 ? 1 : 2;
  else if (dc < 0.62) v = h % 3 === 0 ? 0 : 1;
  else v = h % 4 === 0 ? 1 : 0;
  if (v === 0) houseCottage(b, h);
  else if (v === 1) houseTown(b, h);
  else houseBlock(b, h);
}

/* ============================================================
   متجر
   ============================================================ */
function shopKiosk(b, h) {
  const wall = pick(WALL, h + 5);
  const roof = pickRoof(h >>> 3);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  b.box(0.8, 0.38, 0.6, wall, { y: 0.19 });
  // واجهة زجاج
  glassBox(b, 0.56, 0.2, 0.03, C.glassLight, { y: 0.21, z: 0.312 });
  // مظلة مخططة
  const stripe = [0xffffff, C.carRed];
  for (let i = 0; i < 7; i++) {
    b.box(0.13, 0.025, 0.22, stripe[i % 2], { x: -0.39 + i * 0.13, y: 0.41, z: 0.41, rx: -0.12 });
  }
  // لافتة
  b.box(0.6, 0.12, 0.03, C.teal, { y: 0.53, z: 0.312 });
  b.box(0.42, 0.055, 0.035, C.lit, { y: 0.53, z: 0.32 });
  b.box(0.86, 0.05, 0.66, roof, { y: 0.42 });
  // كراتين وسلع برة
  b.box(0.1, 0.08, 0.1, C.carCream, { x: 0.4, y: 0.04, z: 0.34 });
  b.box(0.09, 0.06, 0.09, C.honey, { x: 0.4, y: 0.1, z: 0.34 });
}

function shopTwoFloor(b, h) {
  const wall = pick(WALL, h + 7);
  const roof = pickRoof((h >>> 4) + 1);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  b.box(0.82, 0.72, 0.7, wall, { y: 0.36 });
  // زجاج الدور الأرضي
  glassBox(b, 0.6, 0.3, 0.03, C.glassLight, { y: 0.19, z: 0.362 });
  b.box(0.6, 0.03, 0.1, C.honey, { y: 0.38, z: 0.39 });
  // شبابيك فوق
  for (const x of [-0.2, 0.2]) winAt(b, x, 0.56, 0.362, 0, 0.14, 0.14, C.glass);
  // لافتة على السطح
  b.box(0.5, 0.14, 0.04, C.brick, { y: 0.82, z: 0.26 });
  b.box(0.36, 0.055, 0.045, C.lit, { y: 0.82, z: 0.27 });
  b.box(0.86, 0.06, 0.74, roof, { y: 0.75 });
  b.cyl(0.06, 0.06, 0.12, 8, 0xe9dfc4, { x: -0.26, y: 0.84, z: -0.2 });
}

function shop(b, gx, gz, lv) {
  const h = hash(gx, gz, 2);
  if (lv >= 2) shopTwoFloor(b, h);
  else if (h % 2 === 0) shopKiosk(b, h);
  else shopTwoFloor(b, h);
}

/* ============================================================
   مكتب
   ============================================================ */
function officeTower(b, h) {
  const glass = pick(GLASS, h);
  const trim = pick([0xf3e7cd, 0xe6d6b4, C.carCream], h >> 3);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  b.box(0.8, 0.14, 0.8, trim, { y: 0.07 });
  const bh = 1.55;
  b.box(0.7, bh, 0.7, glass, { y: 0.14 + bh / 2 });
  // شرايط شبابيك
  for (let i = 0; i < 6; i++) {
    const y = 0.3 + i * 0.19;
    b.box(0.72, 0.09, 0.72, trim, { y });
    if (!GLOW) {
      b.box(0.74, 0.02, 0.74, C.lit, { y: y + 0.06 });
    } else {
      const faces = [[0, 0.365, 0], [0.365, 0, Math.PI / 2], [0, -0.365, 0], [-0.365, 0, Math.PI / 2]];
      faces.forEach((f, fi) => {
        for (const s2 of [-1, 1]) {
          const px = f[0] + (f[2] ? 0 : s2 * 0.16);
          const pz = f[1] + (f[2] ? s2 * 0.16 : 0);
          facadeWin(b, px, y + 0.06, pz, f[2], 0.26, 0.06, 34, i * 11 + fi * 3 + (s2 > 0 ? 1 : 0));
        }
      });
    }
  }
  b.box(0.76, 0.06, 0.76, trim, { y: 0.14 + bh + 0.03 });
  b.box(0.34, 0.12, 0.34, C.metalDark, { y: 0.14 + bh + 0.12 });
  b.cyl(0.012, 0.012, 0.3, 6, C.metal, { y: 0.14 + bh + 0.33 });
  b.ball(0.03, C.carRed, { y: 0.14 + bh + 0.48 });
}

function officeTwin(b, h) {
  const glass = pick(GLASS, h + 2);
  const trim = pick([C.concrete, C.carCream], h >>> 2);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  b.box(0.96, 0.12, 0.96, trim, { y: 0.06 });
  const towers = [
    { x: -0.22, z: -0.16, w: 0.44, d: 0.44, h: 1.1 },
    { x: 0.24, z: 0.2, w: 0.4, d: 0.4, h: 1.6 },
  ];
  towers.forEach((t) => {
    b.box(t.w, t.h, t.d, glass, { x: t.x, y: 0.12 + t.h / 2, z: t.z });
    for (let i = 0; i < Math.round(t.h / 0.2); i++) {
      b.box(t.w + 0.02, 0.06, t.d + 0.02, trim, { x: t.x, y: 0.28 + i * 0.2, z: t.z });
    }
    b.box(t.w + 0.04, 0.05, t.d + 0.04, trim, { x: t.x, y: 0.12 + t.h + 0.02, z: t.z });
  });
}

/* برج ناطحة سحاب: قاعدة، ثلاث تراجعات، تاج */
function officeSkyscraper(b, h) {
  const glass = pick(GLASS, h);
  const trim = pick([0xf3e7cd, 0xe6d6b4, C.carCream, 0xd9cfb8], h >>> 3);
  const VAR = h % 4;
  const k = 0.82 + ((h >>> 5) % 40) / 100;          /* ارتفاع متغيّر لكل برج */
  b.box(0.99, 0.03, 0.99, C.sidewalk, { y: 0.014 });
  b.box(0.94, 0.22, 0.94, trim, { y: 0.11 });
  glassBox(b, 0.88, 0.18, 0.88, C.glassLight, { y: 0.11 });
  const tierSets = [
    [{ w: 0.9, h: 0.66 }, { w: 0.76, h: 0.56 }, { w: 0.6, h: 0.48 }],
    [{ w: 0.92, h: 0.5 }, { w: 0.8, h: 0.46 }, { w: 0.66, h: 0.42 }, { w: 0.5, h: 0.38 }],
    [{ w: 0.86, h: 0.9 }, { w: 0.62, h: 0.7 }],
    [{ w: 0.7, h: 0.6 }, { w: 0.62, h: 0.52 }, { w: 0.54, h: 0.46 }, { w: 0.46, h: 0.4 }, { w: 0.36, h: 0.34 }]
  ];
  const tiers = tierSets[VAR].map(function (t) { return { w: t.w, h: t.h * k }; });
  let y = 0.2;
  tiers.forEach((tier) => {
    b.box(tier.w, tier.h, tier.w, glass, { y: y + tier.h / 2 });
    const rows = Math.round(tier.h / 0.19);
    for (let k = 0; k < rows; k++) {
      const yy = y + 0.13 + k * 0.19;
      if (!GLOW) {
        b.box(tier.w + 0.02, 0.05, tier.w + 0.02, trim, { y: yy });
      } else {
        const off = tier.w / 2 + 0.008;
        const faces = [[0, off, 0], [off, 0, Math.PI / 2], [0, -off, 0], [-off, 0, Math.PI / 2]];
        faces.forEach((f, fi) => {
          for (const s2 of [-1, 1]) {
            const px = f[0] + (f[2] ? 0 : s2 * tier.w * 0.24);
            const pz = f[1] + (f[2] ? s2 * tier.w * 0.24 : 0);
            facadeWin(b, px, yy, pz, f[2], tier.w * 0.4, 0.055, 30, k * 13 + fi * 3 + (s2 > 0 ? 1 : 0));
          }
        });
      }
    }
    b.box(tier.w + 0.07, 0.05, tier.w + 0.07, trim, { y: y + tier.h });
    y += tier.h;
  });
  /* السطح: مسطّح بمعدات، أو قبة، أو صاري، أو مروحة */
  if (VAR === 0) {
    if (GLOW) b.glowBox(0.42, 0.06, 0.42, C.lit, { y: y + 0.02 });
    else b.box(0.4, 0.05, 0.4, trim, { y: y + 0.02 });
    b.cyl(0.09, 0.11, 0.16, 12, trim, { y: y + 0.08 });
    b.cyl(0.012, 0.012, 0.42, 6, C.metal, { y: y + 0.42 });
    if (GLOW) b.glowBox(0.05, 0.05, 0.05, 0xff5a3c, { y: y + 0.62 });
    else b.box(0.04, 0.04, 0.04, C.carRed, { y: y + 0.62 });
  } else if (VAR === 1) {
    b.box(0.5, 0.1, 0.5, trim, { y: y + 0.05 });
    b.box(0.26, 0.12, 0.26, C.metalDark, { y: y + 0.14 });
    b.cyl(0.02, 0.02, 0.5, 6, C.metal, { y: y + 0.36 });
    if (GLOW) b.glowBox(0.05, 0.05, 0.05, 0xff5a3c, { y: y + 0.6 });
    else b.box(0.04, 0.04, 0.04, C.carRed, { y: y + 0.6 });
  } else if (VAR === 2) {
    b.cyl(0.26, 0.3, 0.16, 16, trim, { y: y + 0.08 });
    b.cyl(0.14, 0.2, 0.12, 16, C.metalDark, { y: y + 0.2 });
    b.cyl(0.015, 0.015, 0.34, 6, C.metal, { y: y + 0.42 });
  } else {
    b.box(0.56, 0.07, 0.56, C.metalDark, { y: y + 0.035 });
    [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (p) {
      b.box(0.14, 0.1, 0.14, trim, { x: p[0], y: y + 0.12, z: p[1] });
    });
    if (GLOW) b.glowBox(0.3, 0.04, 0.3, C.lit, { y: y + 0.2 });
    else b.box(0.3, 0.04, 0.3, trim, { y: y + 0.2 });
  }
}

/* برج دائري: شكل منحني */
function officeRound(b, h) {
  const glass = pick(GLASS, h + 1);
  const trim = pick([0xf3e7cd, 0xe6d6b4, C.carCream], h >>> 4);
  b.box(0.98, 0.02, 0.98, C.sidewalk, { y: 0.012 });
  b.cyl(0.42, 0.42, 0.16, 18, trim, { y: 0.08 });
  let y = 0.16;
  const tiers = [{ r: 0.34, h: 0.9 }, { r: 0.27, h: 0.7 }];
  tiers.forEach((tier) => {
    b.cyl(tier.r, tier.r, tier.h, 18, glass, { y: y + tier.h / 2 });
    const rows = Math.round(tier.h / 0.2);
    for (let k = 0; k < rows; k++) {
      const yy = y + 0.14 + k * 0.2;
      if (!GLOW) {
        b.cyl(tier.r + 0.01, tier.r + 0.01, 0.05, 18, trim, { y: yy });
      } else {
        for (let wI = 0; wI < 8; wI++) {
          const ang = (wI / 8) * Math.PI * 2;
          facadeWin(b, Math.cos(ang) * tier.r, yy, Math.sin(ang) * tier.r, -ang + Math.PI / 2, 0.16, 0.055, 32, k * 17 + wI);
        }
      }
    }
    b.cyl(tier.r + 0.03, tier.r + 0.03, 0.04, 18, trim, { y: y + tier.h });
    y += tier.h;
  });
  b.cyl(0.06, 0.09, 0.14, 12, trim, { y: y + 0.07 });
  b.cyl(0.01, 0.01, 0.3, 6, C.metal, { y: y + 0.28 });
}

function office(b, gx, gz, lv) {
  const h = hash(gx, gz, 3);
  const dc = Math.hypot(gx - 15.5, gz - 15.5) / 16;
  if (lv >= 3) {
    const r = h % 10;
    if (r === 0 || r === 7) officeRound(b, h);
    else if (r === 3 || r === 8) officeTwin(b, h);
    else officeSkyscraper(b, h);
    return;
  }
  if (lv === 2) { officeTower(b, h); return; }
  if (dc < 0.26) {
    if (h % 4 === 0) officeRound(b, h);
    else officeSkyscraper(b, h);
    return;
  }
  if (dc < 0.45 && h % 5 === 0) { officeSkyscraper(b, h); return; }
  if (h % 2 === 0) officeTower(b, h);
  else officeTwin(b, h);
}

/* ============================================================
   مصنع
   ============================================================ */
function factoryHall(b, h) {
  const wall = pick([C.slate, C.metalDark, 0x8a8f96], h);
  const roof = pick([C.metalDark, C.slate], h >>> 2);
  b.box(0.96, 0.02, 0.96, C.concrete, { y: 0.012 });
  b.box(0.9, 0.46, 0.8, wall, { y: 0.23, z: -0.05 });
  // سقف مسنن
  for (let i = 0; i < 3; i++) {
    b.box(0.9, 0.04, 0.24, roof, { y: 0.49, z: -0.26 + i * 0.24, rx: -0.5 });
    glassBox(b, 0.9, 0.07, 0.03, C.glassLight, { y: 0.49, z: -0.37 + i * 0.24 });
  }
  // مدخنة
  b.cyl(0.07, 0.09, 0.62, 8, C.metalDark, { x: -0.28, y: 0.5, z: -0.2 });
  b.cyl(0.085, 0.085, 0.05, 8, C.carRed, { x: -0.28, y: 0.72, z: -0.2 });
  // خزانات
  b.cyl(0.09, 0.09, 0.18, 10, C.carCream, { x: 0.3, y: 0.12, z: 0.3 });
  b.cyl(0.09, 0.09, 0.18, 10, C.carCream, { x: 0.12, y: 0.12, z: 0.3 });
  // باب
  b.box(0.28, 0.26, 0.03, C.metal, { y: 0.13, z: 0.352 });
}

function factorySilos(b, h) {
  const wall = pick([C.slate, 0x9aa0a6], h + 1);
  b.box(0.96, 0.02, 0.96, C.concrete, { y: 0.012 });
  b.box(0.6, 0.36, 0.5, wall, { x: -0.12, y: 0.18, z: 0.14 });
  b.box(0.64, 0.05, 0.54, C.metalDark, { x: -0.12, y: 0.37, z: 0.14 });
  // صوامع
  const silos = [[0.26, -0.22], [0.26, 0.04], [0.26, 0.3]];
  silos.forEach(([x, z], i) => {
    const hh = 0.5 + i * 0.08;
    b.cyl(0.1, 0.1, hh, 12, C.carCream, { x, y: hh / 2, z });
    b.cone(0.1, 0.12, 12, C.metal, { x, y: hh + 0.06, z });
  });
  // سير ناقل
  b.box(0.5, 0.05, 0.12, C.metalDark, { x: -0.14, y: 0.3, z: -0.28, rz: 0.35 });
}

function factory(b, gx, gz) {
  const h = hash(gx, gz, 4);
  if (h % 2 === 0) factoryHall(b, h);
  else factorySilos(b, h);
}

/* ============================================================
   حديقة
   ============================================================ */
function treeBroad(b, x, z, scale, h) {
  const t = 0.18 * scale;
  b.cyl(0.022 * scale, 0.032 * scale, t, 6, C.trunk, { x, y: t / 2, z });
  const leaf = [C.leafA, C.leafB, C.leafC][h % 3];
  b.ball(0.15 * scale, leaf, { x, y: t + 0.11 * scale, z });
  b.ball(0.11 * scale, leaf === C.leafA ? C.leafB : C.leafA, { x: x + 0.07 * scale, y: t + 0.2 * scale, z: z - 0.03 * scale });
  b.ball(0.09 * scale, C.leafC, { x: x - 0.06 * scale, y: t + 0.19 * scale, z: z + 0.05 * scale });
}

function treePalm(b, x, z, scale, h) {
  const t = 0.42 * scale;
  b.cyl(0.022 * scale, 0.035 * scale, t, 6, C.trunk, { x, y: t / 2, z });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (h % 7) * 0.1;
    b.box(0.2 * scale, 0.02, 0.05 * scale, i % 2 ? C.palm : C.palmDark, {
      x: x + Math.cos(a) * 0.09 * scale,
      y: t + 0.01,
      z: z + Math.sin(a) * 0.09 * scale,
      ry: -a,
      rz: -0.25,
    });
  }
  b.ball(0.03 * scale, C.palmDark, { x, y: t, z });
}

function treeConifer(b, x, z, scale, h) {
  b.cyl(0.02 * scale, 0.03 * scale, 0.1 * scale, 6, C.trunk, { x, y: 0.05 * scale, z });
  b.cone(0.14 * scale, 0.34 * scale, 7, C.leafC, { x, y: 0.26 * scale, z });
}

function parkTile(b, gx, gz) {
  const h = hash(gx, gz, 5);
  b.box(0.99, 0.03, 0.99, C.grassPlot, { y: 0.015 });
  // ممر عشوائي
  if (h % 2 === 0) b.box(0.99, 0.012, 0.13, C.sand, { y: 0.037, z: ((h % 5) - 2) * 0.13 });
  else b.box(0.13, 0.012, 0.99, C.sand, { y: 0.037, x: ((h % 5) - 2) * 0.13 });
  if (h % 6 === 0) {
    const px = ((h >> 3) % 60) / 100 - 0.3;
    const pz = ((h >> 9) % 60) / 100 - 0.3;
    b.cyl(0.21, 0.21, 0.014, 14, C.sandDark, { x: px, y: 0.033, z: pz });
    b.cyl(0.17, 0.17, 0.02, 14, C.water, { x: px, y: 0.042, z: pz });
  }
  if (h % 9 === 0) {
    b.cyl(0.14, 0.14, 0.06, 12, C.concrete, { x: 0.24, y: 0.05, z: 0.26 });
    b.cyl(0.1, 0.1, 0.02, 12, C.water, { x: 0.24, y: 0.09, z: 0.26 });
    b.cyl(0.02, 0.02, 0.16, 6, C.concrete, { x: 0.24, y: 0.16, z: 0.26 });
  }
  if (h % 4 === 0) b.box(0.18, 0.03, 0.07, C.trunk, { x: ((h >> 5) % 40) / 100 - 0.2, y: 0.06, z: 0.34 });
  // شجر بعدد ومواضع مختلفة في كل بلاطة
  const n = 1 + (h % 3);
  for (let i = 0; i < n; i++) {
    const hh = hash(gx, gz, 40 + i);
    const tx = ((hh % 100) / 100 - 0.5) * 0.68;
    const tz = (((hh >> 7) % 100) / 100 - 0.5) * 0.68;
    const sc = 0.95 + ((hh >> 3) % 80) / 100;
    if (hh % 4 === 0) treeConifer(b, tx, tz, sc, hh);
    else treeBroad(b, tx, tz, sc, hh);
  }
}

/* ============================================================
   طريق
   ============================================================ */
function roadTile(b, nb, gx, gz) {
  const h = hash(gx, gz, 6);
  const asphalt = h % 3 === 0 ? C.asphaltAlt : C.asphalt;
  const conns = (nb.px ? 1 : 0) + (nb.nx ? 1 : 0) + (nb.pz ? 1 : 0) + (nb.nz ? 1 : 0);
  const turn = conns === 2 && ((nb.px || nb.nx) && (nb.pz || nb.nz));

  if (turn) {
    /* ركن: أسفلت كامل الخلية + رصيف مستقيم على الحرفين الخارجيين
       + قوس صغير بيلحمهم بدل الزاوية القايمة */
    b.box(0.99, 0.06, 0.99, asphalt, { y: 0.03 });
    const sx = (!nb.px) ? 1 : -1;      /* الحرف الخارجي في x */
    const sz = (!nb.nz) ? -1 : 1;      /* الحرف الخارجي في z */
    const R = 0.35, IN = 0.4;
    const cx = (IN - R) * sx;
    const cz = (-IN + R) * sz;
    const a0 = (sx > 0 ? (sz < 0 ? -Math.PI / 2 : 0) : (sz < 0 ? Math.PI : Math.PI / 2));
    const a1 = a0 + Math.PI / 2;
    /* رصيف مستقيم على الحرفين اللي مش عليهم طريق */
    if (sx > 0) { b.box(0.1, 0.05, 0.99, C.sidewalk, { x: 0.45, y: 0.042 }); b.box(0.06, 0.04, 0.99, C.curb, { x: 0.42, y: 0.09 }); }
    else { b.box(0.1, 0.05, 0.99, C.sidewalk, { x: -0.45, y: 0.042 }); b.box(0.06, 0.04, 0.99, C.curb, { x: -0.42, y: 0.09 }); }
    if (sz < 0) { b.box(0.99, 0.05, 0.1, C.sidewalk, { z: -0.45, y: 0.042 }); b.box(0.99, 0.04, 0.06, C.curb, { z: -0.42, y: 0.09 }); }
    else { b.box(0.99, 0.05, 0.1, C.sidewalk, { z: 0.45, y: 0.042 }); b.box(0.99, 0.04, 0.06, C.curb, { z: 0.42, y: 0.09 }); }
    /* القوس اللي بيلحم الرصيفين */
    b.band(R, R + 0.1, a0, a1, 12, C.sidewalk, { y: 0.055, x: cx, z: cz });
    b.band(R, R + 0.04, a0, a1, 12, C.curb, { y: 0.09, x: cx, z: cz });
    /* الخط المتقطع بيلف مع القوس */
    for (let i = 1; i < 4; i++) {
      const th = a0 + (a1 - a0) * (i / 4);
      b.box(0.17, 0.014, 0.05, C.lane, {
        x: cx + Math.cos(th) * (R + 0.13), y: 0.07, z: cz + Math.sin(th) * (R + 0.13), ry: -(th + Math.PI / 2)
      });
    }
    return;
  }

  b.box(0.99, 0.06, 0.99, asphalt, { y: 0.03 });
  const sw = (x, z, w, d) => {
    b.box(w, 0.085, d, C.sidewalk, { x, y: 0.0425, z });
    b.box(w * 0.9, 0.02, d * 0.9, C.curb, { x, y: 0.09, z });
  };
  if (!nb.px) sw(0.455, 0, 0.09, 0.99);
  if (!nb.nx) sw(-0.455, 0, 0.09, 0.99);
  if (!nb.pz) sw(0, 0.455, 0.99, 0.09);
  if (!nb.nz) sw(0, -0.455, 0.99, 0.09);

  const dash = (x, z, w, d) => b.box(w, 0.014, d, C.lane, { x, y: 0.064, z });
  const alongX = nb.px || nb.nx;
  const alongZ = nb.pz || nb.nz;
  if (alongX && !alongZ) {
    for (const x of [-0.34, 0, 0.34]) dash(x, 0, 0.16, 0.05);
  } else if (alongZ && !alongX) {
    for (const z of [-0.34, 0, 0.34]) dash(0, z, 0.05, 0.16);
  } else if (alongX && alongZ) {
    // تقاطع: خطوط عبور
    dash(0, 0, 0.06, 0.06);
  }

  // عمود نور على الرصيف + بركة نور على الأسفلت
  {
    const lx = nb.px ? 0.4 : -0.4;
    const lz = nb.pz ? 0.4 : -0.4;
    b.cyl(0.012, 0.016, 0.36, 5, C.metalDark, { x: lx, y: 0.18, z: lz });
    // جسم اللمبة في الـ mesh العادي؛ النور نفسه طبقة واحدة للسين كله
    b.box(0.11, 0.04, 0.11, GLOW ? 0x5a554c : 0xe9dfc4, { x: lx, y: 0.37, z: lz });
  }
}

/* ============================================================
   واجهة: مبنى خلية واحدة
   ============================================================ */

/* ============================================================
   أساليب المباني: مصري / أوروبي (والحديث هو الافتراضي)
   كل أسلوب = بالِت + دوال مبانٍ. أسلوب خامس = فن بس، مفيش كود جديد.
   ============================================================ */
const EGYPT_WALL = [0xd8b878, 0xdcbf86, 0xc9a86a, 0xe2c891, 0xc79a5e, 0xd7b487, 0xe8d5ab, 0xbfa273, 0xd2a86a];
const EGYPT_ROOF = [0xb08a58, 0xc29a62, 0x9c7a4c, 0xa8845a, 0xc4a06a, 0x8f7346];
const EURO_WALL = [0xf2ead8, 0xe8dcc4, 0xdfd2b8, 0xf4efe2, 0xd9c9ad, 0xe6d9c2, 0xcfbfa4];
const EURO_ROOF = [0xa8402c, 0xb04a30, 0xc2603c, 0x8f4b32, 0x9c4433, 0x6d4c34];

/* ---------- مصري: سطح مستوي، حواف، نوافذ صغيرة غاطسة، قباب ومشربيات ---------- */
function houseEgyptian(b, gx, gz) {
  const h = hash(gx, gz, 21);
  const wall = pick(WALL, h);
  const roof = pickRoof(h >>> 3);
  const w = 0.86, d = 0.72, bh = 0.6 + (h % 3) * 0.2;
  b.box(0.98, 0.02, 0.98, 0xcbb894, { y: 0.012 });
  b.box(w, bh, d, wall, { y: bh / 2 });
  // حافة السطح
  b.box(w + 0.06, 0.1, d + 0.06, roof, { y: bh + 0.04 });
  b.box(w - 0.1, 0.05, d - 0.1, 0xc4ae86, { y: bh + 0.02 });
  // قبة
  if (h % 4 === 0) {
    b.geo(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof, { x: 0.16, y: bh + 0.08, z: -0.12 });
    b.cyl(0.02, 0.02, 0.08, 5, 0x8f7346, { x: 0.16, y: bh + 0.27, z: -0.12 });
  } else if (h % 3 === 0) {
    b.cyl(0.07, 0.07, 0.12, 8, 0xd9cdb4, { x: -0.22, y: bh + 0.11, z: -0.14 });
  }
  // نوافذ صغيرة غاطسة
  for (const x of [-0.22, 0.22]) {
    b.box(0.12, 0.16, 0.03, 0x5a4a34, { x, y: bh * 0.62, z: d / 2 + 0.005 });
    winAt(b, x, bh * 0.62, d / 2 + 0.018, 0, 0.08, 0.11, C.glass);
  }
  winAt(b, w / 2 + 0.018, bh * 0.62, 0.06, Math.PI / 2, 0.08, 0.12, C.glass);
  // مشربية
  if (h % 3 === 0) {
    b.box(0.32, 0.28, 0.03, 0x7a5a34, { y: bh * 0.58, z: d / 2 + 0.02 });
    for (let i = 0; i < 4; i++) b.box(0.28, 0.02, 0.05, 0x5a4024, { y: bh * 0.58 - 0.09 + i * 0.06, z: d / 2 + 0.03 });
  }
  // باب خشب
  b.box(0.2, 0.3, 0.04, 0x6b4426, { y: 0.15, z: d / 2 + 0.02 });
  b.box(0.24, 0.05, 0.05, 0x8a6a3a, { y: 0.31, z: d / 2 + 0.03 });
}

function shopEgyptian(b, gx, gz) {
  const h = hash(gx, gz, 22);
  const wall = pick(WALL, h);
  const roof = pickRoof(h >>> 4);
  b.box(0.98, 0.02, 0.98, 0xcbb894, { y: 0.012 });
  b.box(0.88, 0.58, 0.74, wall, { y: 0.29 });
  b.box(0.92, 0.09, 0.78, roof, { y: 0.62 });
  b.box(0.84, 0.05, 0.7, 0xc4ae86, { y: 0.57 });
  // مدخل مقوّس
  b.box(0.34, 0.28, 0.04, 0x5a3c22, { y: 0.14, z: 0.382 });
  b.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12, 1, false, 0, Math.PI), 0x5a3c22, { x: 0, y: 0.28, z: 0.382, rx: Math.PI / 2 });
  // مظلة قماش
  b.box(0.62, 0.02, 0.26, h % 2 ? 0xf4efe2 : 0xc2543f, { y: 0.44, z: 0.47, rx: -0.2 });
  // لافتة
  b.box(0.5, 0.1, 0.03, 0x2f6f6a, { y: 0.52, z: 0.382 });
  b.box(0.34, 0.04, 0.035, C.lit, { y: 0.52, z: 0.39 });
  // مشربية صغيرة
  if (h % 3 === 0) {
    b.box(0.26, 0.2, 0.03, 0x7a5a34, { x: 0.3, y: 0.42, z: 0.382 });
    for (let i = 0; i < 3; i++) b.box(0.22, 0.015, 0.045, 0x5a4024, { x: 0.3, y: 0.37 + i * 0.05, z: 0.39 });
  }
}

function officeEgyptian(b, gx, gz) {
  const h = hash(gx, gz, 23);
  const wall = pick(WALL, h);
  const roof = pickRoof(h >>> 3);
  b.box(0.98, 0.02, 0.98, 0xcbb894, { y: 0.012 });
  const bh = 1.15 + (h % 2) * 0.3;
  b.box(0.66, bh, 0.66, wall, { y: bh / 2 });
  b.box(0.72, 0.08, 0.72, roof, { y: bh + 0.04 });
  // شرايط مشربية أفقية
  for (let i = 0; i < 4; i++) {
    const y = 0.24 + i * (bh / 4.4);
    b.box(0.68, 0.1, 0.68, 0x8a6a3a, { y });
    for (let k = -1; k <= 1; k++) {
      winAt(b, k * 0.2, y, 0.345, 0, 0.11, 0.06, C.glass);
      winAt(b, 0.345, y, k * 0.2, Math.PI / 2, 0.11, 0.06, C.glass);
    }
  }
  // قبة صغيرة على السطح
  b.geo(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof, { y: bh + 0.08 });
}

function factoryEgyptian(b, gx, gz) {
  const h = hash(gx, gz, 24);
  const wall = pick([0xc2a878, 0xbfa273, 0xcbb48c], h);
  b.box(0.98, 0.02, 0.98, 0xcbb894, { y: 0.012 });
  b.box(0.92, 0.5, 0.76, wall, { y: 0.25 });
  b.box(0.96, 0.07, 0.8, 0x9c7a4c, { y: 0.53 });
  // فتحات تهوية
  for (let i = 0; i < 3; i++) b.box(0.16, 0.14, 0.03, 0x5a4a34, { x: -0.24 + i * 0.24, y: 0.34, z: 0.382 });
  b.box(0.26, 0.3, 0.03, 0x6b4426, { y: 0.15, z: 0.382 });
  b.cyl(0.06, 0.075, 0.42, 8, 0x9c7a4c, { x: 0.3, y: 0.72, z: -0.2 });
}

/* ---------- أوروبي: سقف قرميد جمالون، عوارض خشب، شبابيك طويلة، مداخن ---------- */
function houseEuropean(b, gx, gz) {
  const h = hash(gx, gz, 31);
  const wall = pick(WALL, h);
  const roof = pickRoof(h >>> 3);
  const w = 0.72, d = 0.62, bh = 0.8;
  b.box(0.96, 0.02, 0.96, 0xd6ccb6, { y: 0.012 });
  b.box(w, bh, d, wall, { y: bh / 2 });
  b.gable(w + 0.16, 0.52, d + 0.16, roof, { y: bh });
  b.box(0.14, 0.34, 0.12, 0x8a4a3a, { x: 0.24, y: bh + 0.42, z: -0.12 });
  const beam = 0x5a3f28;
  b.box(w + 0.02, 0.06, 0.02, beam, { y: bh * 0.58, z: d / 2 + 0.012 });
  b.box(0.05, bh * 0.42, 0.02, beam, { x: -0.19, y: bh * 0.79, z: d / 2 + 0.012 });
  b.box(0.05, bh * 0.42, 0.02, beam, { x: 0.19, y: bh * 0.79, z: d / 2 + 0.012 });
  for (const x of [-0.19, 0.19]) {
    winAt(b, x, bh * 0.52, d / 2 + 0.014, 0, 0.09, 0.28, C.glass);
    b.box(0.03, 0.3, 0.02, 0x7a5a34, { x: x - 0.075, y: bh * 0.52, z: d / 2 + 0.024 });
    b.box(0.03, 0.3, 0.02, 0x7a5a34, { x: x + 0.075, y: bh * 0.52, z: d / 2 + 0.024 });
  }
  b.box(0.17, 0.3, 0.04, 0x5a3f28, { y: 0.15, z: d / 2 + 0.02 });
  b.box(0.22, 0.04, 0.06, 0x8a6a3a, { y: 0.32, z: d / 2 + 0.04 });
}

function shopEuropean(b, gx, gz) {
  const h = hash(gx, gz, 32);
  const wall = pick(WALL, h);
  const roof = pickRoof(h >>> 4);
  b.box(0.98, 0.02, 0.98, 0xd6ccb6, { y: 0.012 });
  b.box(0.84, 0.62, 0.7, wall, { y: 0.31 });
  b.gable(0.96, 0.4, 0.82, roof, { y: 0.62 });
  // واجهة دكان زجاج
  glassBox(b, 0.6, 0.3, 0.03, C.glassLight, { y: 0.19, z: 0.362 });
  b.box(0.66, 0.06, 0.08, 0x2f6f6a, { y: 0.38, z: 0.39 });
  // لافتة معلقة
  b.box(0.03, 0.03, 0.16, 0x5a3f28, { x: 0.42, y: 0.56, z: 0.28 });
  b.box(0.02, 0.14, 0.16, 0xb9563c, { x: 0.42, y: 0.48, z: 0.34 });
  b.box(0.03, 0.28, 0.03, 0x5a3f28, { x: 0.36, y: 0.14, z: 0.36 });
}

function officeEuropean(b, gx, gz) {
  const h = hash(gx, gz, 33);
  const wall = pick([0xe8dcc4, 0xdfd2b8, 0xf2ead8, 0xd9c9ad], h);
  const roof = pickRoof(h >>> 3);
  b.box(0.98, 0.02, 0.98, 0xd6ccb6, { y: 0.012 });
  const bh = 1.25 + (h % 2) * 0.25;
  b.box(0.68, bh, 0.68, wall, { y: bh / 2 });
  // كورنيش
  b.box(0.76, 0.08, 0.76, 0xe8dcc4, { y: bh + 0.04 });
  b.gable(0.78, 0.3, 0.78, roof, { y: bh + 0.08 });
  for (let i = 0; i < 3; i++) {
    const y = 0.28 + i * (bh / 3.2);
    for (const x of [-0.2, 0.2]) winAt(b, x, y, 0.345, 0, 0.1, 0.2, C.glass);
    winAt(b, 0.345, y, 0, Math.PI / 2, 0.12, 0.2, C.glass);
    b.box(0.7, 0.03, 0.7, 0xe8dcc4, { y: y + 0.14 });
  }
}

function factoryEuropean(b, gx, gz) {
  const h = hash(gx, gz, 34);
  b.box(0.98, 0.02, 0.98, 0xd6ccb6, { y: 0.012 });
  b.box(0.9, 0.46, 0.78, 0x9c5a44, { y: 0.23 });
  for (let i = 0; i < 3; i++) {
    b.box(0.9, 0.04, 0.24, 0x6d4c34, { y: 0.49, z: -0.26 + i * 0.24, rx: -0.5 });
    glassBox(b, 0.9, 0.07, 0.03, C.glassLight, { y: 0.49, z: -0.37 + i * 0.24 });
  }
  b.cyl(0.075, 0.09, 0.62, 8, 0x8a4a3a, { x: -0.3, y: 0.5, z: -0.22 });
  b.box(0.24, 0.28, 0.03, 0x5a3f28, { y: 0.14, z: 0.392 });
}

/* الأسلوب = بالِت + مبانٍ */
const STYLES = {
  modern: { wall: null, roof: null, house, shop, office, factory, park: parkTile },
  egyptian: { wall: EGYPT_WALL, roof: EGYPT_ROOF, house: houseEgyptian, shop: shopEgyptian, office: officeEgyptian, factory: factoryEgyptian, park: parkTile },
  european: { wall: EURO_WALL, roof: EURO_ROOF, house: houseEuropean, shop: shopEuropean, office: officeEuropean, factory: factoryEuropean, park: parkTile },
};

let STYLE = 'modern';

export function setStyle(name) { STYLE = (name === 'mixed' || STYLES[name]) ? name : 'modern'; }
export function styleName() { return STYLE; }

function styleAt(gx, gz) {
  if (STYLE === 'mixed') {
    // أحياء: 8×8 لكل أسلوب
    const q = ((Math.floor(gx / 8) + Math.floor(gz / 8)) % 2 + 2) % 2;
    return q === 0 ? STYLES.egyptian : STYLES.european;
  }
  return STYLES[STYLE] || STYLES.modern;
}

/* المبنى بيبص على الشارع اللي جنبه */
function facing(nb) {
  if (!nb) return 0;
  if (nb.nz) return Math.PI;
  if (nb.px) return Math.PI / 2;
  if (nb.nx) return -Math.PI / 2;
  return 0;
}

/* ============================================================
   منحنى متعدد الخلايا (بروتوتايب): طريق بيلف على 3 خلايا
   الأسفلت بيتحرك قوس حوالين الخلية الرابعة الفاضية
   ============================================================ */
export function multiCurveMesh(cells, px, pz, quad, isRoad) {
  const b = new Builder();
  b.seed = hash(px, pz, 29);
  const a0 = quad.a0, a1 = quad.a1;
  /* المقاسات دي مطابقة لمقطع الشارع المستقيم بالحرف:
     أسفلت 0.41 حوالين محور الخلية، رصيف 0.09 بره الأسفلت */
  const R_IN = 0.59, R_OUT = 1.41;   /* حدود الأسفلت من مركز الخلية الفاضية */
  const SW = 0.09, CURB = 0.05;
  /* القوس أعلى بشعرة من المستقيم عشان مايبانش خط فاصل عند نقطة التماس */
  const Y_ROAD = 0.0608, Y_SW = 0.0858, Y_CURB = 0.1008;

  const corner = cells.find((c) => Math.abs(c.x - px) + Math.abs(c.z - pz) === 2);
  for (const c of cells) {
    const dx = c.x - px, dz = c.z - pz;
    const isCorner = Math.abs(dx) + Math.abs(dz) === 2;
    /* الأرضية تحت المنحنى أسفلت زي الشارع المستقيم، فمفيش بلاطة فاتحة في الركن */
    b.box(0.99, 0.02, 0.99, C.asphalt, { x: dx, y: 0.012, z: dz });
  }

  /* القوس نفسه */
  const seg = 30;
  b.band(R_IN, R_OUT, a0, a1, seg, C.asphalt, { y: Y_ROAD });
  b.band(R_IN - SW, R_IN, a0, a1, seg, C.sidewalk, { y: Y_SW });
  b.band(R_IN - CURB, R_IN, a0, a1, seg, C.curb, { y: Y_CURB });
  b.band(R_OUT, R_OUT + SW, a0, a1, seg, C.sidewalk, { y: Y_SW });
  b.band(R_OUT, R_OUT + CURB, a0, a1, seg, C.curb, { y: Y_CURB });
  for (let i = 0; i < 4; i++) {
    const th = a0 + Math.PI / 4 + (i - 1.5) * 0.34;
    b.box(0.16, 0.014, 0.05, C.lane, {
      x: Math.cos(th), y: 0.064, z: Math.sin(th), ry: -(th + Math.PI / 2)
    });
  }

  /* دخول وخروج مستقيم في خليتي الذراع: نفس مقطع الشارع، فالرصيف بيكمل
     من القوس على الطريق المستقيم بدون قطع */
  const sgn = (v) => (v > 0 ? 1 : -1);
  const cdx = corner ? sgn(corner.x - px) : 1;
  const cdz = corner ? sgn(corner.z - pz) : 1;
  for (const c of cells) {
    const dx = c.x - px, dz = c.z - pz;
    if (Math.abs(dx) + Math.abs(dz) !== 1) continue;
    const alongZ = dx !== 0;              /* الذراع في اتجاه x، الشارع بيمشي في z */
    const dir = alongZ ? -cdz : -cdx;     /* بعيد عن خلية الركن */
    const mid = dir * 0.24;               /* من نقطة التماس لحد حرف الخلية (مع تراكب 0.02) */
    const ux = dx, uz = dz;               /* مركز خلية الذراع */
    /* أسفلت */
    b.box(0.82, 0.06, 0.52, C.asphalt, {
      x: alongZ ? ux : ux + mid, y: 0.03, z: alongZ ? uz + mid : uz
    });
    /* رصيفين على الجانبين */
    for (const s of [-1, 1]) {
      const off = s * (R_IN - SW / 2);
      const off2 = s * (R_OUT + SW / 2);
      b.box(alongZ ? SW : 0.52, 0.085, alongZ ? 0.52 : SW, C.sidewalk, {
        x: alongZ ? ux + off : ux + mid, y: 0.0425, z: alongZ ? uz + mid : uz + off
      });
      b.box(alongZ ? SW : 0.52, 0.085, alongZ ? 0.52 : SW, C.sidewalk, {
        x: alongZ ? ux + off2 : ux + mid, y: 0.0425, z: alongZ ? uz + mid : uz + off2
      });
    }
    /* لو الطريق خلص عند الخلية اللي بعدها، رصيف على الحرف */
    const fx = c.x + (alongZ ? 0 : dir), fz = c.z + (alongZ ? dir : 0);
    if (!isRoad || !isRoad(fx, fz)) {
      b.box(alongZ ? 0.99 : SW, 0.085, alongZ ? SW : 0.99, C.sidewalk, {
        x: alongZ ? ux : ux + dir * 0.455, y: 0.0425, z: alongZ ? uz + dir * 0.455 : uz
      });
    }
  }
  return b.build(solidMat);
}

/* ============================================================
   مباني الشبكات والخدمات
   محطة كهرباء / برج مياه / مدرسة / مستشفى / شرطة / معلم المدينة
   ============================================================ */
const CS = {
  cream: 0xf2e8d2,
  red: 0xc8432f,
  blue: 0x2f6fb5,
  green: 0x3f8f5c,
  white: 0xf7f4ec,
  stone: 0xc9c3b4,
  gold: 0xe8b93f,
};

function powerTile(b, gx, gz) {
  const h = hash(gx, gz, 71);
  b.box(0.94, 0.03, 0.94, C.concrete, { y: 0.015 });
  b.box(0.9, 0.012, 0.9, C.metalDark, { y: 0.038 });
  /* مبنى المحطة */
  b.box(0.6, 0.46, 0.5, CS.cream, { x: -0.14, y: 0.27, z: 0.17 });
  b.box(0.64, 0.06, 0.54, C.metalDark, { x: -0.14, y: 0.53, z: 0.17 });
  for (const x of [-0.3, 0.0]) glassBox(b, 0.13, 0.1, 0.03, C.glass, { x, y: 0.34, z: 0.425 });
  b.box(0.1, 0.2, 0.03, C.door, { x: -0.15, y: 0.1, z: 0.425 });
  /* مدخنتان */
  [[0.22, 0.3], [0.22, -0.04]].forEach(([x, z], i) => {
    const hh = 0.86 - i * 0.14;
    b.cyl(0.075, 0.095, hh, 10, CS.cream, { x, y: hh / 2, z });
    b.cyl(0.08, 0.08, 0.05, 10, CS.red, { x, y: hh * 0.74, z });
    b.cyl(0.085, 0.085, 0.035, 10, C.metalDark, { x, y: hh + 0.015, z });
  });
  /* عواميد وأسلاك */
  b.box(0.035, 0.34, 0.035, C.metal, { x: -0.4, y: 0.17, z: -0.34 });
  b.box(0.28, 0.025, 0.025, C.metal, { x: -0.28, y: 0.34, z: -0.34 });
  b.box(0.2, 0.02, 0.02, C.metalDark, { x: -0.2, y: 0.3, z: -0.34, rz: 0.22 });
  /* براميل */
  b.cyl(0.06, 0.06, 0.13, 8, C.carYellow, { x: 0.38, y: 0.065, z: 0.36 });
  if (h % 2 === 0) b.cyl(0.05, 0.05, 0.11, 8, C.carRed, { x: 0.38, y: 0.055, z: 0.22 });
}

function waterTile(b, gx, gz) {
  const h = hash(gx, gz, 72);
  b.box(0.94, 0.03, 0.94, C.sidewalk, { y: 0.015 });
  b.box(0.9, 0.012, 0.9, C.grassPlot, { y: 0.038 });
  /* أربع أرجل */
  const legs = [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]];
  legs.forEach(([x, z]) => b.box(0.05, 0.62, 0.05, C.metalDark, { x, y: 0.31, z }));
  /* خزان */
  b.cyl(0.3, 0.3, 0.26, 16, C.metal, { y: 0.75 });
  b.cyl(0.31, 0.31, 0.04, 16, CS.blue, { y: 0.62 });
  b.cone(0.31, 0.16, 16, C.metalDark, { y: 0.96 });
  b.cyl(0.02, 0.02, 0.1, 6, C.metalDark, { y: 1.08 });
  /* سلم وماسورة */
  b.box(0.03, 0.5, 0.03, C.metal, { x: -0.3, y: 0.28, z: 0.06 });
  b.cyl(0.045, 0.045, 0.5, 8, C.metal, { x: 0.3, y: 0.25, z: -0.12 });
  /* صنبور وشجيرة */
  b.box(0.12, 0.1, 0.12, CS.blue, { x: 0.34, y: 0.05, z: 0.32 });
  if (h % 2) b.ball(0.08, C.leafB, { x: -0.36, y: 0.09, z: 0.34 });
}

function schoolTile(b, gx, gz) {
  const h = hash(gx, gz, 73);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  /* ساحة */
  b.box(0.9, 0.014, 0.34, C.sand, { y: 0.03, z: 0.28 });
  /* مبنى المدرسة */
  b.box(0.82, 0.5, 0.44, CS.cream, { y: 0.27, z: -0.2 });
  b.box(0.86, 0.06, 0.48, CS.red, { y: 0.55, z: -0.2 });
  for (const x of [-0.26, -0.05, 0.16, 0.32]) glassBox(b, 0.1, 0.14, 0.03, C.glass, { x, y: 0.32, z: 0.025 });
  b.box(0.16, 0.24, 0.03, C.door, { x: -0.05, y: 0.12, z: 0.025 });
  /* سارية علم */
  b.cyl(0.012, 0.012, 0.5, 6, C.metalDark, { x: 0.36, y: 0.25, z: 0.36 });
  b.box(0.16, 0.1, 0.012, CS.green, { x: 0.44, y: 0.44, z: 0.36 });
  /* مقاعد وشجر */
  b.box(0.12, 0.03, 0.05, C.trunk, { x: -0.26, y: 0.06, z: 0.28 });
  b.box(0.12, 0.03, 0.05, C.trunk, { x: -0.02, y: 0.06, z: 0.28 });
  treeBroad(b, 0.3, 0.22, 0.9, h);
}

function clinicTile(b, gx, gz) {
  const h = hash(gx, gz, 74);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  b.box(0.7, 0.62, 0.62, CS.white, { x: -0.05, y: 0.33, z: -0.08 });
  b.box(0.74, 0.06, 0.66, C.concrete, { x: -0.05, y: 0.66, z: -0.08 });
  /* صليب على السطح */
  b.box(0.1, 0.16, 0.1, CS.red, { x: -0.05, y: 0.77, z: -0.08 });
  b.box(0.22, 0.05, 0.06, CS.red, { x: -0.05, y: 0.79, z: -0.08 });
  /* شبابيك + مدخل */
  for (const x of [-0.28, -0.05, 0.18]) glassBox(b, 0.11, 0.13, 0.03, C.glass, { x, y: 0.42, z: 0.235 });
  b.box(0.18, 0.2, 0.03, C.glass, { x: -0.05, y: 0.11, z: 0.235 });
  /* مظلة دخول */
  b.box(0.3, 0.03, 0.14, CS.red, { x: -0.05, y: 0.3, z: 0.31 });
  /* عربية إسعاف */
  b.box(0.28, 0.14, 0.15, CS.white, { x: 0.3, y: 0.08, z: 0.34 });
  b.box(0.1, 0.06, 0.155, CS.red, { x: 0.3, y: 0.1, z: 0.34 });
  b.box(0.03, 0.04, 0.16, C.metalDark, { x: 0.24, y: 0.03, z: 0.34 });
  if (h % 2) treeBroad(b, -0.36, 0.34, 0.8, h);
}

function policeTile(b, gx, gz) {
  const h = hash(gx, gz, 75);
  b.box(0.94, 0.02, 0.94, C.sidewalk, { y: 0.012 });
  b.box(0.72, 0.5, 0.58, CS.cream, { x: 0.02, y: 0.27, z: 0.04 });
  b.box(0.76, 0.07, 0.62, CS.blue, { y: 0.55, z: 0.04 });
  for (const x of [-0.22, 0.0, 0.22]) glassBox(b, 0.11, 0.12, 0.03, C.glass, { x, y: 0.36, z: 0.33 });
  b.box(0.16, 0.22, 0.03, C.door, { x: 0.0, y: 0.11, z: 0.33 });
  /* برج إشارة */
  b.box(0.05, 0.55, 0.05, C.metalDark, { x: -0.34, y: 0.28, z: -0.34 });
  b.box(0.16, 0.02, 0.02, C.metalDark, { x: -0.34, y: 0.5, z: -0.34 });
  b.box(0.06, 0.06, 0.06, CS.red, { x: -0.34, y: 0.57, z: -0.34 });
  /* حاجز */
  for (let i = 0; i < 4; i++) b.box(0.06, 0.03, 0.1, i % 2 ? CS.red : CS.white, { x: -0.3 + i * 0.11, y: 0.09, z: 0.38 });
  if (h % 2) b.ball(0.07, C.leafC, { x: 0.36, y: 0.08, z: 0.34 });
}

function landmarkTile(b, gx, gz) {
  b.box(0.94, 0.03, 0.94, C.concrete, { y: 0.015 });
  b.box(0.86, 0.02, 0.86, CS.stone, { y: 0.04 });
  b.cyl(0.26, 0.3, 0.12, 16, CS.stone, { y: 0.1 });
  /* جسم البرج */
  b.cyl(0.13, 0.17, 1.15, 12, CS.cream, { y: 0.68 });
  for (let i = 0; i < 4; i++) b.cyl(0.175, 0.175, 0.03, 12, CS.gold, { y: 0.28 + i * 0.28 });
  /* قمة */
  b.cyl(0.16, 0.13, 0.1, 12, CS.gold, { y: 1.3 });
  b.ball(0.11, CS.gold, { y: 1.44 });
  b.cyl(0.014, 0.014, 0.2, 6, C.metalDark, { y: 1.62 });
  /* إضاءة ليلية */
  if (GLOW) {
    b.glowCyl(0.135, 0.135, 0.02, 12, C.lit, { y: 1.2 });
    b.glowBox(0.9, 0.02, 0.04, C.lit, { y: 0.06, z: 0.42 });
    b.glowBox(0.9, 0.02, 0.04, C.lit, { y: 0.06, z: -0.42 });
  }
  /* نافورة صغيرة على الجناب */
  b.cyl(0.11, 0.11, 0.03, 12, C.water, { x: 0.32, y: 0.05, z: 0.32 });
  b.cyl(0.11, 0.11, 0.03, 12, C.water, { x: -0.32, y: 0.05, z: -0.32 });
}

const SPECIAL = { power: powerTile, water: waterTile, school: schoolTile, clinic: clinicTile, police: policeTile, landmark: landmarkTile };

export function buildingMesh(type, gx, gz, nb, lv) {
  const b = new Builder();
  b.seed = hash(gx, gz, 13);
  const n = nb || {};
  let rot = 0;
  if (type === 'road') {
    roadTile(b, n, gx, gz);
  } else {
    const st = styleAt(gx, gz);
    const wallSave = st.wall ? WALL.slice() : null;
    const roofSave = st.roof ? ROOF.slice() : null;
    if (st.wall) { WALL.length = 0; WALL.push(...st.wall); }
    if (st.roof) { ROOF.length = 0; ROOF.push(...st.roof); }
    const LV3 = { house: house, shop: shop, office: office };
    const fn = (lv >= 3 && LV3[type]) || SPECIAL[type] || st[type] || parkTile;
    fn(b, gx, gz, lv || 1);
    if (wallSave) { WALL.length = 0; WALL.push(...wallSave); }
    if (roofSave) { ROOF.length = 0; ROOF.push(...roofSave); }
    rot = facing(n);
  }
  const mesh = b.build(solidMat);
  if (rot) mesh.rotation.y = rot;
  mesh.userData.roof = LAST_ROOF;
  return mesh;
}

/* ============================================================
   طبقة نور الشوارع: mesh واحد لكل لمبات المدينة
   ============================================================ */
export function lampLocal(nb) {
  const n = nb || {};
  return { x: n.px ? 0.4 : -0.4, z: n.pz ? 0.4 : -0.4 };
}

let lampTex = null;
function lampTexture() {
  if (lampTex) return lampTex;
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,246,220,0.95)');
  grd.addColorStop(0.3, 'rgba(255,229,166,0.6)');
  grd.addColorStop(0.62, 'rgba(255,206,130,0.22)');
  grd.addColorStop(1, 'rgba(255,196,120,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  lampTex = new THREE.CanvasTexture(cv);
  lampTex.minFilter = THREE.LinearFilter;
  lampTex.magFilter = THREE.LinearFilter;
  return lampTex;
}

export function themeGlow() { return GLOW; }

export function buildLampLayer(lamps, strength = 1) {
  const pos = [];
  const uv = [];
  const col = [];
  const k = Math.max(0.25, Math.min(2.2, Number(strength) || 1));
  const quad = (cx, cz, size, tint) => {
    const r = size / 2;
    const corners = [[-r, -r], [r, -r], [r, r], [-r, r]];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const idx = [0, 1, 2, 0, 2, 3];
    for (const i of idx) {
      pos.push(cx + corners[i][0], 0.056, cz + corners[i][1]);
      uv.push(uvs[i][0], uvs[i][1]);
      col.push(tint[0], tint[1], tint[2]);
    }
  };
  for (const l of lamps) {
    quad(l.x, l.z, 1.45, [0.14 * k, 0.105 * k, 0.055 * k]);
    quad(l.x, l.z, 0.38, [0.62 * k, 0.5 * k, 0.3 * k]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({
    map: lampTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}

/* ============================================================
   عربية
   ============================================================ */
/* تفاصيل العربية (زجاج + كشافات) كجيمترى منفصل عشان تتعمل instancing */
export function carDetailGeo() {
  const b = new Builder();
  b.box(0.085, 0.04, 0.09, C.glass, { y: 0.085, z: -0.01 });
  if (GLOW) {
    b.glowBox(0.11, 0.016, 0.03, 0xfff3c8, { y: 0.05, z: 0.085 });
    b.glowBox(0.11, 0.014, 0.02, 0xff5a3c, { y: 0.05, z: -0.085 });
  } else {
    b.box(0.11, 0.014, 0.03, C.lit, { y: 0.05, z: 0.085 });
    b.box(0.11, 0.014, 0.02, C.carRed, { y: 0.05, z: -0.085 });
  }
  const m = b.build(solidMat);
  return { geo: m.geometry, mat: m.material };
}

export function carMesh(color) {
  const b = new Builder();
  b.box(0.1, 0.05, 0.19, color, { y: 0.045 });
  b.box(0.085, 0.04, 0.09, C.glass, { y: 0.085, z: -0.01 });
  if (GLOW) {
    b.glowBox(0.11, 0.016, 0.03, 0xfff3c8, { y: 0.05, z: 0.085 });
    b.glowBox(0.11, 0.014, 0.02, 0xff5a3c, { y: 0.05, z: -0.085 });
  } else {
    b.box(0.11, 0.014, 0.03, C.lit, { y: 0.05, z: 0.085 });
    b.box(0.11, 0.014, 0.02, C.carRed, { y: 0.05, z: -0.085 });
  }
  const m = b.build(solidMat);
  m.castShadow = true;
  return m;
}

/* ============================================================
   البيئة: نجيلة، شط، بحر، طريق ساحلي، شجر
   ============================================================ */
function noiseTexture(base, spots, size, count) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    g.fillStyle = spots[i % spots.length];
    g.globalAlpha = 0.35 + Math.random() * 0.5;
    const r = 1 + Math.random() * 2.6;
    g.fillRect(Math.random() * size, Math.random() * size, r, r);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function buildEnvironment(scene, GRID) {
  const half = GRID / 2;

  /* النجيلة الأساسية */
  const fT = themeField();
  const fieldTex = noiseTexture(fT.base, fT.spots, 128, 1500);
  fieldTex.repeat.set(52, 52);
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 280),
    new THREE.MeshLambertMaterial({ map: fieldTex })
  );
  field.rotation.x = -Math.PI / 2;
  field.position.y = -0.09;
  field.receiveShadow = true;
  scene.add(field);

  /* رقعة المدينة */
  const pT = themePlot();
  const plotTex = noiseTexture(pT.base, pT.spots, 128, 1200);
  plotTex.repeat.set(GRID / 2, GRID / 2);
  const plot = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID, GRID),
    new THREE.MeshLambertMaterial({ map: plotTex })
  );
  plot.rotation.x = -Math.PI / 2;
  plot.position.y = -0.02;
  plot.receiveShadow = true;
  scene.add(plot);

  /* الشط والبحر */
  const beachZ = half + 3.6;
  const beach = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 8.4),
    new THREE.MeshLambertMaterial({ color: C.sand })
  );
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(0, -0.05, beachZ + 4.2);
  beach.receiveShadow = true;
  scene.add(beach);

  const wetSand = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 1.2),
    new THREE.MeshLambertMaterial({ color: C.sandDark })
  );
  wetSand.rotation.x = -Math.PI / 2;
  wetSand.position.set(0, -0.045, beachZ + 8.1);
  scene.add(wetSand);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 140),
    new THREE.MeshLambertMaterial({ color: C.sea })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.06, beachZ + 8.7 + 70);
  scene.add(sea);

  const foam = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 0.5),
    new THREE.MeshLambertMaterial({ color: C.foam })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, -0.04, beachZ + 8.75);
  scene.add(foam);

  for (let i = 1; i <= 3; i++) {
    const wave = new THREE.Mesh(
      new THREE.PlaneGeometry(280, 0.18 + i * 0.1),
      new THREE.MeshLambertMaterial({ color: 0x6cc3d6, transparent: true, opacity: 0.5 })
    );
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(0, -0.03, beachZ + 8.7 + i * 5.5);
    scene.add(wave);
  }

  /* طريق ساحلي + رصيف */
  const coast = new Builder();
  const roadZ = half + 1.6;
  coast.box(280, 0.08, 2.0, C.asphalt, { y: 0.01, z: roadZ });
  coast.box(280, 0.1, 0.34, C.sidewalk, { y: 0.02, z: roadZ - 1.18 });
  coast.box(280, 0.1, 0.34, C.sidewalk, { y: 0.02, z: roadZ + 1.18 });
  for (let x = -140; x < 140; x += 3.4) {
    coast.box(1.6, 0.016, 0.1, C.lane, { x, y: 0.055, z: roadZ });
  }
  scene.add(coast.build(solidMat));

  /* عربيات واقفة على الطريق الساحلي */
  const parked = new Builder();
  const carColors = [C.carRed, C.carBlue, C.carCream, C.carGreen, C.carYellow];
  for (let i = 0; i < 9; i++) {
    const x = -60 + i * 14 + (i % 3) * 2.2;
    const dir = i % 2 ? 1 : -1;
    const zz = roadZ + dir * 0.5;
    const col = carColors[i % carColors.length];
    parked.box(0.1, 0.05, 0.19, col, { x, y: 0.06, z: zz });
    parked.box(0.085, 0.04, 0.09, C.glass, { x, y: 0.1, z: zz - 0.01 });
    parked.box(0.11, 0.014, 0.03, C.lit, { x, y: 0.065, z: zz + 0.085 });
  }
  /* نخيل على الشط */
  for (let i = 0; i < 26; i++) {
    const x = -95 + i * 7.6 + (hash(i, 3, 1) % 30) * 0.1;
    const z = beachZ + 1.2 + (hash(i, 5, 2) % 40) * 0.12;
    treePalm(parked, x, z, 1.5 + (hash(i, 7, 3) % 60) / 100, i);
  }
  /* شمسيات على الشط */
  for (let i = 0; i < 16; i++) {
    const x = -88 + i * 11.4;
    const z = beachZ + 4.4;
    parked.cyl(0.02, 0.02, 0.28, 5, C.metal, { x, y: 0.14, z });
    parked.cone(0.22, 0.1, 7, i % 2 ? C.carRed : C.carCream, { x, y: 0.3, z });
  }
  /* عمود نور */
  for (let i = 0; i < 14; i++) {
    const x = -88 + i * 13;
    const z = roadZ - 1.35;
    parked.cyl(0.022, 0.026, 0.62, 6, C.metalDark, { x, y: 0.31, z });
    parked.box(0.16, 0.03, 0.05, C.metalDark, { x: x + 0.06, y: 0.62, z });
    parked.box(0.08, 0.02, 0.04, C.lamp, { x: x + 0.11, y: 0.6, z });
  }
  scene.add(parked.build(solidMat));

  /* شجر في السهل حوالين المدينة */
  const trees = new Builder();
  for (let i = 0; i < 220; i++) {
    const rx = (hash(i, 1, 11) % 2000) / 1000 - 1;
    const rz = (hash(i, 2, 12) % 2000) / 1000 - 1;
    const x = rx * 105;
    const z = rz * 105;
    if (Math.abs(x) < half + 2.6 && Math.abs(z) < half + 2.6) continue;
    if (z > roadZ - 2.2) continue;
    const scale = 0.8 + (hash(i, 3, 13) % 70) / 100;
    if (hash(i, 4, 14) % 5 === 0) treeConifer(trees, x, z, scale * 1.2, i);
    else treeBroad(trees, x, z, scale, i);
  }
  /* خط شجر على حرف المدينة */
  for (let i = -7; i <= 7; i++) {
    treeBroad(trees, i * 2.3, -half - 1.6, 1.0 + (i % 3) * 0.1, i + 40);
    treeBroad(trees, -half - 1.6, i * 2.3, 0.95 + (i % 2) * 0.15, i + 60);
  }
  scene.add(trees.build(solidMat));
}
