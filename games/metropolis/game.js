import * as THREE from 'three';

/* ============================================================
   METROPOLIS — v0.2
   بناء مدينة بلمسة واحدة: اختار مبنى، دوس على الأرض، وابنِ.
   ============================================================ */

/* ---------- الهوية ---------- */
const PALETTE = {
  paper:     0xf2ede4,
  field:     0xefe6d5,
  ground:    0xe3d7c0,
  ink:       0x0e1a24,
  inkSoft:   0x24384a,
  honey:     0xe8a33d,
  teal:      0x2fa8a0,
  brick:     0xd9553f,
  slate:     0x5b6672,
  road:      0x3a4753,
  stone:     0xc9c0b2,
  roof:      0x9e3a26,
  parkDeep:  0x1f8f88,
};

const CONFIG = {
  GRID: 32,
  TILE: 1,
  START_MONEY: 2000,
  MONTH_MS: 5000,
  VIEW_START: 9.5,
  VIEW_MIN: 5.5,
  VIEW_MAX: 20,
  SAVE_KEY: 'metropolis.v1',
};

const BUILDING_TYPES = {
  house:    { name: 'منزل',   icon: 'i-house',    cost: 100, pop: 10, income: 4,  upkeep: 1, color: PALETTE.brick,   road: true,  grows: true },
  shop:     { name: 'متجر',   icon: 'i-shop',     cost: 150, pop: 5,  income: 7,  upkeep: 2, color: PALETTE.honey,   road: true,  grows: true },
  office:   { name: 'مكتب',   icon: 'i-office',   cost: 250, pop: 5,  income: 11,  upkeep: 3, color: PALETTE.inkSoft, road: true,  grows: true },
  factory:  { name: 'مصنع',   icon: 'i-factory',  cost: 300, pop: 0,  income: 16, upkeep: 5, color: PALETTE.slate,   road: true,  dirty: true },
  park:     { name: 'حديقة',  icon: 'i-park',     cost: 80,  pop: 0,  income: 0,  upkeep: 1, color: PALETTE.teal,    green: true },
  mosque:   { name: 'مسجد',   icon: 'i-mosque',   cost: 260, pop: 0,  income: 0,  upkeep: 4, color: PALETTE.teal,    road: true,  civic: { r: 3, happy: 10 } },
  school:   { name: 'مدرسة',  icon: 'i-school',   cost: 320, pop: 0,  income: 0,  upkeep: 6, color: PALETTE.honey,   road: true,  civic: { r: 4, happy: 6 } },
  hospital: { name: 'مستشفى', icon: 'i-hospital', cost: 420, pop: 0,  income: 0,  upkeep: 8, color: PALETTE.brick,   road: true,  civic: { r: 5, happy: 8 } },
  road:     { name: 'طريق',   icon: 'i-road',     cost: 20,  pop: 0,  income: 0,  upkeep: 0, color: PALETTE.road,    roadTile: true }
};
const ORDER = ['house', 'shop', 'office', 'factory', 'park', 'mosque', 'school', 'hospital', 'road'];

/* أهداف المدينة: بتتحقق لوحدها وبتدي مكافأة */
const GOALS = [
  { id: 'b8',     t: '٨ مبانٍ في المدينة',   of: 'buildings', need: 8,   reward: 300 },
  { id: 'p150',   t: 'السكان يوصلوا ١٥٠',    of: 'pop',       need: 150, reward: 500 },
  { id: 'happy75', t: 'الرضا يوصل ٧٥٪',      of: 'happy',     need: 75,  reward: 700 },
  { id: 'lv5',    t: '٥ مبانٍ مستوى ٣',      of: 'lv3',       need: 5,   reward: 900 }
];

const MAX_LV = 3;

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* ---------- الحالة ---------- */
const state = {
  money: CONFIG.START_MONEY,
  buildings: [],
  date: { m: 0, y: 2024 },
  mode: 'idle',          // idle | build | demolish
  selected: null,
  hinted: false,
  speed: 1,              // 0 = موقوف
  goalsClaimed: [],
};

const GRID = CONFIG.GRID;
const HALF = (GRID - 1) / 2;   // 15.5

/* ---------- عناصر الصفحة ---------- */
const $ = (id) => document.getElementById(id);
const el = {
  money: $('money'),
  population: $('population'),
  buildings: $('buildings'),
  date: $('date'),
  buildBtn: $('btn-build'),
  chip: $('sel-chip'),
  chipIcon: document.querySelector('#sel-chip .i'),
  chipName: document.querySelector('#sel-chip .nm'),
  chipCost: document.querySelector('#sel-chip .cost'),
  sheet: $('build-menu'),
  scrim: $('sheet-scrim'),
  items: $('build-items'),
  toast: $('toast'),
  loading: $('loading-screen'),
  confirm: $('confirm-layer'),
  demolish: $('btn-demolish'),
};

/* ---------- Three.js ---------- */
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.paper);

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
let viewSize = CONFIG.VIEW_START;

/* إضاءة دافية على ورق */
scene.add(new THREE.HemisphereLight(0xfff8ea, 0xc9bda7, 0.92));
scene.add(new THREE.AmbientLight(0xffffff, 0.14));
const sun = new THREE.DirectionalLight(0xfff1d6, 1.05);
sun.position.set(-16, 26, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -26;
sun.shadow.camera.right = 26;
sun.shadow.camera.top = 26;
sun.shadow.camera.bottom = -26;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 110;
sun.shadow.bias = -0.0009;
sun.shadow.normalBias = 0.02;
scene.add(sun);

/* الأرض: ورق ممتد + رقعة البناء + شبكة حبر */
const paperField = new THREE.Mesh(
  new THREE.PlaneGeometry(140, 140),
  new THREE.MeshLambertMaterial({ color: PALETTE.field })
);
paperField.rotation.x = -Math.PI / 2;
paperField.position.y = -0.02;
paperField.receiveShadow = true;
scene.add(paperField);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(GRID, GRID),
  new THREE.MeshLambertMaterial({ color: PALETTE.ground })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const gridLines = new THREE.GridHelper(GRID, GRID, PALETTE.ink, PALETTE.ink);
gridLines.position.y = 0.006;
gridLines.material.transparent = true;
gridLines.material.opacity = 0.22;
gridLines.material.depthWrite = false;
scene.add(gridLines);

const plotEdge = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.PlaneGeometry(GRID, GRID)),
  new THREE.LineBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.5 })
);
plotEdge.rotation.x = -Math.PI / 2;
plotEdge.position.y = 0.012;
scene.add(plotEdge);

/* أقواس الزوايا — إحساس المخطط */
const bracketPts = [];
const B = GRID / 2;
const L = 2.4;
[[-B, -B, 1, 1], [B, -B, -1, 1], [-B, B, 1, -1], [B, B, -1, -1]].forEach(([x, z, sx, sz]) => {
  bracketPts.push(x, 0, z, x + sx * L, 0, z);
  bracketPts.push(x, 0, z, x, 0, z + sz * L);
});
const bracketGeo = new THREE.BufferGeometry();
bracketGeo.setAttribute('position', new THREE.Float32BufferAttribute(bracketPts, 3));
const brackets = new THREE.LineSegments(
  bracketGeo,
  new THREE.LineBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.75 })
);
brackets.position.y = 0.014;
scene.add(brackets);

/* مؤشر الخلية */
const indicator = new THREE.Group();
const indFill = new THREE.Mesh(
  new THREE.PlaneGeometry(0.94, 0.94),
  new THREE.MeshBasicMaterial({ color: PALETTE.honey, transparent: true, opacity: 0.45, depthWrite: false })
);
indFill.rotation.x = -Math.PI / 2;
indFill.position.y = 0.02;
indicator.add(indFill);
const indRing = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.94, 0.94)),
  new THREE.LineBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.8 })
);
indRing.rotation.x = -Math.PI / 2;
indRing.position.y = 0.03;
indicator.add(indRing);
indicator.visible = false;
scene.add(indicator);

const buildingGroup = new THREE.Group();
scene.add(buildingGroup);

/* ---------- مواد مشتركة ---------- */
const matCache = new Map();
function mat(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
const edgeMat = new THREE.LineBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.42 });

/* ---------- أشكال المباني ---------- */
function makeBuilding(type, nb, lv) {
  const g = new THREE.Group();
  const level = Math.max(1, Math.min(MAX_LV, lv || 1));
  const n = nb || {};

  const put = (geo, color, y, o = {}) => {
    const m = new THREE.Mesh(geo, mat(color));
    m.position.set(o.x || 0, y, o.z || 0);
    if (o.ry) m.rotation.y = o.ry;
    m.castShadow = o.shadow !== false;
    m.receiveShadow = true;
    if (o.outline !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    g.add(m);
    return m;
  };
  const flat = (geo, color, y, o = {}) => put(geo, color, y, { ...o, outline: false, shadow: false });

  if (type === 'road') {
    /* الطريق بيوصل: الرصيف بيظهر بس على الجنب اللي مفيش فيه طريق */
    flat(new THREE.BoxGeometry(0.98, 0.05, 0.98), PALETTE.road, 0.025);
    const sw = (x, z, w, d) => flat(new THREE.BoxGeometry(w, 0.05, d), PALETTE.stone, 0.05, { x, z });
    if (!n.px) sw(0.44, 0, 0.1, 0.98);
    if (!n.nx) sw(-0.44, 0, 0.1, 0.98);
    if (!n.pz) sw(0, 0.44, 0.98, 0.1);
    if (!n.nz) sw(0, -0.44, 0.98, 0.1);
    const dash = (x, z, w, d) => flat(new THREE.BoxGeometry(w, 0.016, d), PALETTE.honey, 0.058, { x, z });
    const ax = n.px || n.nx;
    const az = n.pz || n.nz;
    if (ax) { dash(-0.33, 0, 0.15, 0.05); dash(0, 0, 0.15, 0.05); dash(0.33, 0, 0.15, 0.05); }
    if (az) { dash(0, -0.33, 0.05, 0.15); dash(0, 0, 0.05, 0.15); dash(0, 0.33, 0.05, 0.15); }
    if (!ax && !az) dash(0, 0, 0.1, 0.1);
    return g;
  }

  if (type === 'park') {
    put(new THREE.BoxGeometry(0.9, 0.06, 0.9), 0x3fbdb4, 0.03);
    put(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 6), PALETTE.ink, 0.18, { outline: false });
    put(new THREE.ConeGeometry(0.3, 0.62, 7), PALETTE.parkDeep, 0.6);
    flat(new THREE.BoxGeometry(0.24, 0.02, 0.08), PALETTE.paper, 0.07, { x: 0.24, z: 0.3 });
  } else if (type === 'house') {
    put(new THREE.BoxGeometry(0.66, 0.78, 0.66), PALETTE.brick, 0.39);
    put(new THREE.ConeGeometry(0.56, 0.34, 4), PALETTE.roof, 0.95, { ry: Math.PI / 4 });
    put(new THREE.BoxGeometry(0.14, 0.26, 0.02), PALETTE.ink, 0.13, { z: 0.34, shadow: false, outline: false });
  } else if (type === 'shop') {
    put(new THREE.BoxGeometry(0.8, 0.6, 0.8), PALETTE.honey, 0.3);
    put(new THREE.BoxGeometry(0.88, 0.06, 0.88), PALETTE.paper, 0.63);
    put(new THREE.BoxGeometry(0.88, 0.05, 0.2), PALETTE.brick, 0.5, { z: 0.44, shadow: false });
  } else if (type === 'office') {
    put(new THREE.BoxGeometry(0.62, 1.6, 0.62), PALETTE.inkSoft, 0.8);
    for (let i = 0; i < 3; i++) {
      put(new THREE.BoxGeometry(0.42, 0.09, 0.02), PALETTE.honey, 0.42 + i * 0.42, { z: 0.32, shadow: false, outline: false });
    }
    put(new THREE.BoxGeometry(0.36, 0.2, 0.36), PALETTE.paper, 1.7);
  } else if (type === 'factory') {
    put(new THREE.BoxGeometry(0.84, 0.62, 0.84), PALETTE.slate, 0.31);
    put(new THREE.BoxGeometry(0.88, 0.08, 0.88), PALETTE.inkSoft, 0.66);
    put(new THREE.CylinderGeometry(0.075, 0.09, 0.6, 8), PALETTE.ink, 0.98, { x: 0.24, z: 0.24 });
  } else if (type === 'mosque') {
    /* مسجد: قبة ومأذنة وساحة */
    put(new THREE.BoxGeometry(0.86, 0.04, 0.86), PALETTE.ground, 0.02);
    put(new THREE.BoxGeometry(0.6, 0.44, 0.54), 0xF6EFE1, 0.26, { x: -0.06 });
    put(new THREE.BoxGeometry(0.64, 0.05, 0.58), PALETTE.honey, 0.5, { x: -0.06 });
    put(new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), PALETTE.teal, 0.52, { x: -0.06 });
    put(new THREE.BoxGeometry(0.03, 0.1, 0.03), PALETTE.honey, 0.78, { x: -0.06 });
    put(new THREE.CylinderGeometry(0.055, 0.07, 0.78, 8), 0xF6EFE1, 0.39, { x: 0.32, z: -0.26 });
    put(new THREE.ConeGeometry(0.08, 0.16, 8), PALETTE.teal, 0.86, { x: 0.32, z: -0.26 });
    put(new THREE.BoxGeometry(0.16, 0.22, 0.02), PALETTE.ink, 0.11, { x: -0.06, z: 0.28, shadow: false, outline: false });
    put(new THREE.BoxGeometry(0.09, 0.12, 0.02), PALETTE.honey, 0.32, { x: 0.16, z: 0.28, shadow: false, outline: false });
    put(new THREE.BoxGeometry(0.09, 0.12, 0.02), PALETTE.honey, 0.32, { x: -0.28, z: 0.28, shadow: false, outline: false });
  } else if (type === 'school') {
    /* مدرسة: مبنى طويل + ساحة + علم */
    put(new THREE.BoxGeometry(0.9, 0.04, 0.9), PALETTE.ground, 0.02);
    put(new THREE.BoxGeometry(0.86, 0.5, 0.44), 0xF6EFE1, 0.27, { z: -0.18 });
    put(new THREE.BoxGeometry(0.9, 0.06, 0.48), PALETTE.honey, 0.55, { z: -0.18 });
    for (const x of [-0.28, -0.06, 0.16, 0.32]) {
      put(new THREE.BoxGeometry(0.1, 0.14, 0.02), PALETTE.ink, 0.32, { x, z: 0.05, shadow: false, outline: false });
    }
    put(new THREE.BoxGeometry(0.16, 0.24, 0.02), PALETTE.ink, 0.12, { x: -0.06, z: 0.05, shadow: false, outline: false });
    flat(new THREE.BoxGeometry(0.62, 0.03, 0.3), PALETTE.stone, 0.05, { z: 0.3 });
    put(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6), PALETTE.ink, 0.26, { x: 0.36, z: 0.32, outline: false });
    put(new THREE.BoxGeometry(0.14, 0.09, 0.012), PALETTE.brick, 0.42, { x: 0.43, z: 0.32, shadow: false, outline: false });
  } else if (type === 'hospital') {
    /* مستشفى: مبنى أبيض وصليب أحمر */
    put(new THREE.BoxGeometry(0.9, 0.04, 0.9), PALETTE.ground, 0.02);
    put(new THREE.BoxGeometry(0.68, 0.66, 0.6), 0xFBF7EF, 0.35, { x: -0.04 });
    put(new THREE.BoxGeometry(0.72, 0.06, 0.64), PALETTE.brick, 0.7, { x: -0.04 });
    put(new THREE.BoxGeometry(0.1, 0.18, 0.1), PALETTE.brick, 0.8, { x: -0.04 });
    put(new THREE.BoxGeometry(0.24, 0.06, 0.06), PALETTE.brick, 0.82, { x: -0.04 });
    for (const x of [-0.24, -0.02, 0.18]) {
      put(new THREE.BoxGeometry(0.11, 0.12, 0.02), PALETTE.ink, 0.46, { x, z: 0.27, shadow: false, outline: false });
    }
    put(new THREE.BoxGeometry(0.18, 0.22, 0.02), PALETTE.ink, 0.11, { x: -0.02, z: 0.27, shadow: false, outline: false });
    flat(new THREE.BoxGeometry(0.26, 0.03, 0.12), PALETTE.paper, 0.3, { x: -0.02, z: 0.34 });
    put(new THREE.BoxGeometry(0.22, 0.1, 0.13), 0xFBF7EF, 0.05, { x: 0.3, z: 0.32 });
    put(new THREE.BoxGeometry(0.08, 0.05, 0.135), PALETTE.brick, 0.07, { x: 0.3, z: 0.32, shadow: false, outline: false });
  }

  if (level > 1) g.scale.y = 1 + (level - 1) * 0.18;
  return g;
}

/* ---------- منطق الأرض ---------- */
function occupied(gx, gz) { return state.buildings.some((b) => b.x === gx && b.z === gz); }
function cellAt(gx, gz) { return state.buildings.find((b) => b.x === gx && b.z === gz); }

function isRoadAt(gx, gz) {
  if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return false;
  const b = cellAt(gx, gz);
  return !!b && b.type === 'road';
}
function roadNeighbors(gx, gz) {
  return { px: isRoadAt(gx + 1, gz), nx: isRoadAt(gx - 1, gz), pz: isRoadAt(gx, gz + 1), nz: isRoadAt(gx, gz - 1) };
}
function hasRoad(gx, gz) {
  const n = roadNeighbors(gx, gz);
  return !!(n.px || n.nx || n.pz || n.nz);
}

function buildMesh(b) {
  const mesh = makeBuilding(b.type, roadNeighbors(b.x, b.z), b.lv || 1);
  mesh.position.set(b.x - HALF, 0, b.z - HALF);
  buildingGroup.add(mesh);
  b.mesh = mesh;
}

function rebuild(b) {
  if (b.mesh) {
    buildingGroup.remove(b.mesh);
    b.mesh.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
  }
  buildMesh(b);
}

/* الطريق وأي جيرانه بيعيدوا رسم نفسهم لما شبكة الطرق تتغيّر */
function refreshRoadsAround(gx, gz) {
  state.buildings.forEach((b) => {
    if (b.type !== 'road') return;
    if (Math.abs(b.x - gx) + Math.abs(b.z - gz) <= 1) rebuild(b);
  });
}

/* ---------- أرقام المدينة ---------- */
function totals() {
  let pop = 0, income = 0, upkeep = 0, lv3 = 0, roads = 0, offRoad = 0;
  for (const b of state.buildings) {
    const d = BUILDING_TYPES[b.type];
    if (!d) continue;
    if (b.type === 'road') { roads++; continue; }
    const lv = b.lv || 1;
    const served = hasRoad(b.x, b.z);
    if (!served) offRoad++;
    if (lv >= MAX_LV) lv3++;
    pop += d.pop * (1 + (lv - 1) * 0.5);
    income += d.income * (1 + (lv - 1) * 0.6) * (served ? 1 : 0.4);
    upkeep += d.upkeep || 0;
  }
  return { pop: Math.round(pop), income, upkeep, net: Math.round(income - upkeep), lv3, roads, offRoad, count: state.buildings.length };
}

/* قيمة الأرض: جنينة وخدمات بترفعها، مصنع جنبها بينزّلها */
function landValue(gx, gz) {
  let v = 0;
  for (const b of state.buildings) {
    const d = BUILDING_TYPES[b.type];
    if (!d) continue;
    const dist = Math.abs(b.x - gx) + Math.abs(b.z - gz);
    if (b.type === 'park' && dist <= 3) v += 2;
    else if (d.dirty && dist <= 2) v -= 3;
    else if (d.civic && dist <= d.civic.r) v += 2;
  }
  return v;
}

function happiness() {
  const t = totals();
  let h = 56;
  for (const b of state.buildings) {
    const d = BUILDING_TYPES[b.type];
    if (!d) continue;
    if (b.type === 'park') h += 3;
    else if (d.civic) h += d.civic.happy * 0.5;
    else if (d.dirty) h -= 3;
  }
  h -= Math.max(0, t.pop / 80 - 1) * 2.5;
  h -= t.offRoad * 2;
  if (state.money < 50) h -= 6;
  return Math.max(5, Math.min(100, h));
}

function placeBuilding(gx, gz, type) {
  const d = BUILDING_TYPES[type];
  if (!d) return false;
  if (occupied(gx, gz)) { toast('المكان ده فيه مبنى بالفعل'); return false; }
  if (state.money < d.cost) { toast('فلوسك مش كفاية'); return false; }
  if (d.road && !d.roadTile && !hasRoad(gx, gz)) {
    toast('لازم طريق جنب المبنى — ارسم طريق الأول', 2200);
    return false;
  }

  state.money -= d.cost;
  const b = { x: gx, z: gz, type, lv: 1, mesh: null };
  state.buildings.push(b);
  buildMesh(b);
  if (type === 'road') refreshRoadsAround(gx, gz);
  updateHUD();
  buzz(8);
  queueSave();
  return true;
}

function demolishAt(gx, gz) {
  const b = cellAt(gx, gz);
  if (!b) { toast('مفيش مبنى هنا'); return false; }
  const d = BUILDING_TYPES[b.type];

  buildingGroup.remove(b.mesh);
  b.mesh.traverse((child) => { if (child.geometry) child.geometry.dispose(); });
  state.buildings.splice(state.buildings.indexOf(b), 1);
  if (b.type === 'road') refreshRoadsAround(gx, gz);

  state.money += Math.floor(d.cost / 2);
  updateHUD();
  buzz(12);
  toast('اتشال، ورجعلك نص تمنه');
  queueSave();
  return true;
}

/* ---------- الواجهة ---------- */
function updateHUD() {
  checkGoals();
  const t = totals();
  el.money.textContent = Math.floor(state.money);
  el.population.textContent = t.pop;
  el.buildings.textContent = t.count;
  const hp = document.getElementById('happy');
  if (hp) hp.textContent = Math.round(happiness()) + '٪';
  const nt = document.getElementById('net');
  if (nt) nt.textContent = (t.net >= 0 ? '+' : '−') + Math.abs(t.net);
  el.date.innerHTML = `${MONTHS[state.date.m]} <b class="num">${state.date.y}</b>`;
  refreshAffordability();
  document.querySelectorAll('#speed-row button').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.speed) === (state.speed || 0));
  });
}

/* الأهداف بتتحقق لوحدها وبتدي مكافأتها على طول */
function checkGoals() {
  const t = totals();
  const vals = { buildings: t.count, pop: t.pop, happy: Math.round(happiness()), lv3: t.lv3 };
  for (const g of GOALS) {
    if (state.goalsClaimed.indexOf(g.id) >= 0) continue;
    if (vals[g.of] >= g.need) {
      state.goalsClaimed.push(g.id);
      state.money += g.reward;
      toast(`هدف خلص: ${g.t} · +${g.reward}`, 2600);
    }
  }
}

function refreshAffordability() {
  el.items.querySelectorAll('.build-item').forEach((item) => {
    const d = BUILDING_TYPES[item.dataset.type];
    item.classList.toggle('poor', state.money < d.cost);
  });
}

/* ---------- نافذة المعلومات ---------- */
function openInfo(title, html) {
  document.getElementById('info-title').textContent = title;
  document.getElementById('info-body').innerHTML = html;
  document.getElementById('info-layer').hidden = false;
}
function closeInfo() {
  document.getElementById('info-layer').hidden = true;
}

function openGoals() {
  const t = totals();
  const vals = { buildings: t.count, pop: t.pop, happy: Math.round(happiness()), lv3: t.lv3 };
  const rows = GOALS.map((g) => {
    const v = Math.min(vals[g.of], g.need);
    const done = state.goalsClaimed.indexOf(g.id) >= 0;
    const pct = Math.round((v / g.need) * 100);
    return `<div class="goal-row">
      <div class="goal-top"><span>${g.t}</span><b>${v}/${g.need}</b></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <span class="goal-reward">${done ? 'خلص' : `مكافأة ${g.reward}`}</span>
    </div>`;
  }).join('');
  openInfo('أهداف المدينة', rows);
}

function openBudget() {
  const t = totals();
  openInfo('ميزانية المدينة', `
    <div class="row"><span>دخل الشهر</span><b>+${t.income}</b></div>
    <div class="row"><span>مصاريف الصيانة</span><b>−${t.upkeep}</b></div>
    <div class="row net"><span>الصافي</span><b>${t.net >= 0 ? '+' : '−'}${Math.abs(t.net)}</b></div>
    <div class="row"><span>الخزنة</span><b>${Math.floor(state.money)}</b></div>
    <div class="row"><span>الرضا</span><b>${Math.round(happiness())}٪</b></div>
    <div class="row"><span>مبانٍ من غير طريق</span><b>${t.offRoad}</b></div>
    <div class="row"><span>مبانٍ مستوى ٣</span><b>${t.lv3}</b></div>
    <div class="row"><span>سرعة الوقت</span><b>${state.speed ? '×' + state.speed : 'موقوف'}</b></div>
  `);
}

function openBuildingInfo(b) {
  const d = BUILDING_TYPES[b.type];
  const lv = b.lv || 1;
  const served = b.type === 'road' ? true : hasRoad(b.x, b.z);
  const growTxt = lv >= MAX_LV ? 'وصل الآخر' : (landValue(b.x, b.z) >= 2 ? 'أيوه، مستني شهر كويس' : 'محتاج جنينة أو خدمة جنبه');
  openInfo(d.name + ' · مستوى ' + lv, `
    <div class="row"><span>الدخل الشهري</span><b>${Math.round(d.income * (1 + (lv - 1) * 0.6))}</b></div>
    <div class="row"><span>الصيانة</span><b>${d.upkeep || 0}</b></div>
    ${d.pop ? `<div class="row"><span>السكان</span><b>${Math.round(d.pop * (1 + (lv - 1) * 0.5))}</b></div>` : ''}
    <div class="row"><span>واصل بطريق</span><b>${served ? 'أيوه' : 'لأ'}</b></div>
    <div class="row"><span>قيمة الأرض</span><b>${landValue(b.x, b.z)}</b></div>
    ${d.grows ? `<div class="row"><span>بيترقّى؟</span><b>${growTxt}</b></div>` : ''}
  `);
}

document.querySelectorAll('#speed-row button').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.speed = Number(btn.dataset.speed) || 0;
    updateHUD();
    toast(state.speed ? `سرعة الوقت ×${state.speed}` : 'الوقت موقوف', 1200);
  });
});
document.getElementById('btn-goals').addEventListener('click', openGoals);
document.getElementById('btn-budget').addEventListener('click', openBudget);
document.getElementById('info-close').addEventListener('click', closeInfo);
document.getElementById('info-layer').addEventListener('click', (e) => {
  if (e.target.id === 'info-layer') closeInfo();
});

let toastTimer = 0;
function toast(msg, ms = 1700) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), ms);
}

function buzz(ms) {
  if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* مش مدعوم */ } }
}

function iconSVG(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ic');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#' + id);
  svg.appendChild(use);
  return svg;
}

function buildMenuUI() {
  el.items.innerHTML = '';
  ORDER.forEach((key) => {
    const d = BUILDING_TYPES[key];
    const item = document.createElement('div');
    item.className = 'build-item';
    item.dataset.type = key;
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');

    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.appendChild(iconSVG(d.icon));

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = d.name;

    const cost = document.createElement('span');
    cost.className = 'cost num';
    cost.textContent = d.cost;

    item.append(icon, name, cost);
    item.addEventListener('click', () => selectType(key));
    el.items.appendChild(item);
  });
}

function openSheet() {
  el.sheet.classList.add('open');
  el.sheet.setAttribute('aria-hidden', 'false');
  el.scrim.hidden = false;
  requestAnimationFrame(() => el.scrim.classList.add('show'));
  syncSelectedUI();
}

function closeSheet() {
  el.sheet.classList.remove('open');
  el.sheet.setAttribute('aria-hidden', 'true');
  el.scrim.classList.remove('show');
  setTimeout(() => { if (!el.sheet.classList.contains('open')) el.scrim.hidden = true; }, 240);
}

function selectType(type) {
  state.selected = type;
  state.mode = 'build';
  el.demolish.classList.remove('active');
  syncSelectedUI();
  closeSheet();
  if (!state.hinted) {
    state.hinted = true;
    setTimeout(() => toast('دوس على أي مكان فاضي في الأرض عشان تبني', 2200), 320);
  }
}

function setDemolishMode() {
  if (state.mode === 'demolish') { cancelMode(); return; }
  state.mode = 'demolish';
  state.selected = null;
  el.demolish.classList.add('active');
  syncSelectedUI();
  closeSheet();
  toast('دوس على المبنى اللي عايز تشيله', 2000);
}

function cancelMode() {
  state.mode = 'idle';
  state.selected = null;
  el.demolish.classList.remove('active');
  indicator.visible = false;
  syncSelectedUI();
}

function syncSelectedUI() {
  const type = state.selected;
  el.items.querySelectorAll('.build-item').forEach((item) => {
    item.classList.toggle('selected', item.dataset.type === type);
  });

  if (type) {
    const d = BUILDING_TYPES[type];
    el.chip.hidden = false;
    el.chipIcon.innerHTML = '';
    el.chipIcon.appendChild(iconSVG(d.icon));
    el.chipName.textContent = d.name;
    el.chipCost.textContent = d.cost;
    el.buildBtn.classList.add('has-type');
    el.buildBtn.querySelector('use').setAttribute('href', '#' + d.icon);
  } else {
    el.chip.hidden = true;
    el.buildBtn.classList.remove('has-type');
    el.buildBtn.querySelector('use').setAttribute('href', '#i-brick');
  }
  if (state.mode === 'demolish') {
    el.buildBtn.classList.remove('has-type');
    el.buildBtn.querySelector('use').setAttribute('href', '#i-trash');
  }
}

/* ---------- الكاميرا ---------- */
let camAngle = Math.PI / 4;
const target = new THREE.Vector3(0, 0, 0);
const CAM_H = 34;
const CAM_Y = 24;

function applyFrustum() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const aspect = w / h;
  let halfW, halfH;
  if (aspect >= 1) { halfH = viewSize / 2; halfW = halfH * aspect; }
  else { halfW = viewSize / 2; halfH = halfW / aspect; }
  camera.left = -halfW;
  camera.right = halfW;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();
}

function updateCamera() {
  camera.position.set(
    target.x + Math.cos(camAngle) * CAM_H,
    CAM_Y,
    target.z + Math.sin(camAngle) * CAM_H
  );
  camera.lookAt(target.x, 0, target.z);
}

function setView(size) {
  viewSize = Math.max(CONFIG.VIEW_MIN, Math.min(CONFIG.VIEW_MAX, size));
  applyFrustum();
}

function clampTarget() {
  const lim = GRID / 2 + 2;
  target.x = Math.max(-lim, Math.min(lim, target.x));
  target.z = Math.max(-lim, Math.min(lim, target.z));
}

function panBy(dx, dy) {
  const s = viewSize / Math.min(window.innerWidth, window.innerHeight);
  const sa = Math.sin(camAngle);
  const ca = Math.cos(camAngle);
  target.x += (-dx * sa - dy * ca) * s;
  target.z += (dx * ca - dy * sa) * s;
  clampTarget();
  updateCamera();
}

/* ---------- لمس ---------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

function pickCell(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return null;
  const gx = Math.round(hitPoint.x + HALF);
  const gz = Math.round(hitPoint.z + HALF);
  if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return null;
  return { gx, gz };
}

function flashCell(gx, gz) {
  indicator.position.set(gx - HALF, 0, gz - HALF);
  indicator.visible = true;
  clearTimeout(flashCell.t);
  flashCell.t = setTimeout(() => { indicator.visible = false; }, 420);
}

function handleTap(x, y) {
  const cell = pickCell(x, y);
  if (!cell) return;
  if (state.mode === 'build' && state.selected) {
    flashCell(cell.gx, cell.gz);
    placeBuilding(cell.gx, cell.gz, state.selected);
  } else if (state.mode === 'demolish') {
    flashCell(cell.gx, cell.gz);
    demolishAt(cell.gx, cell.gz);
  } else {
    const b = cellAt(cell.gx, cell.gz);
    if (b) { openBuildingInfo(b); return; }
    if (!state.hinted) {
      state.hinted = true;
      toast('دوس على زرار البناء تحت، اختار مبنى، وبعدها دوس على الأرض', 2600);
    }
  }
}

const pointers = new Map();
let drag = null;
let pinch = null;

function pinchInfo() {
  const pts = [...pointers.values()];
  const dx = pts[0].x - pts[1].x;
  const dy = pts[0].y - pts[1].y;
  return {
    dist: Math.hypot(dx, dy),
    cx: (pts[0].x + pts[1].x) / 2,
    cy: (pts[0].y + pts[1].y) / 2,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    drag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, t: performance.now() };
  } else if (pointers.size === 2) {
    drag = null;
    pinch = pinchInfo();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size >= 2) {
    const p = pinchInfo();
    if (pinch && p.dist > 0 && pinch.dist > 0) {
      setView(viewSize * (pinch.dist / p.dist));
      panBy(p.cx - pinch.cx, p.cy - pinch.cy);
    }
    pinch = p;
    return;
  }

  if (!drag) return;
  if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 8) drag.moved = true;
  if (drag.moved) {
    panBy(e.clientX - drag.lx, e.clientY - drag.ly);
    drag.lx = e.clientX;
    drag.ly = e.clientY;
  }
});

function endPointer(e, isCancel) {
  const wasTap = !isCancel && drag && !drag.moved && pointers.size === 1 &&
    performance.now() - drag.t < 800;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (wasTap) handleTap(e.clientX, e.clientY);
  if (pointers.size === 0) drag = null;
}

canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  setView(viewSize * (e.deltaY > 0 ? 1.08 : 0.93));
}, { passive: false });

/* ---------- حفظ / تحميل ---------- */
let saveTimer = 0;
function queueSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveGame(false), 700);
}

function saveGame(announce = true) {
  const data = {
    v: 2,
    money: Math.floor(state.money),
    date: state.date,
    speed: state.speed,
    goals: state.goalsClaimed.slice(0, 20),
    buildings: state.buildings.map((b) => ({ x: b.x, z: b.z, t: b.type, lv: b.lv || 1 })),
  };
  try {
    localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(data));
    if (announce) toast('تم الحفظ');
    return true;
  } catch (err) {
    if (announce) toast('مش قادر أحفظ على الجهاز');
    return false;
  }
}

function clearBuildings() {
  state.buildings.forEach((b) => {
    buildingGroup.remove(b.mesh);
    b.mesh.traverse((child) => { if (child.geometry) child.geometry.dispose(); });
  });
  state.buildings = [];
}

function loadGame(announce = true) {
  let raw = null;
  try { raw = localStorage.getItem(CONFIG.SAVE_KEY); } catch (err) { raw = null; }
  if (!raw) { if (announce) toast('مفيش لعبة محفوظة'); return false; }

  let data;
  try { data = JSON.parse(raw); } catch (err) { if (announce) toast('الحفظ بايظ'); return false; }
  if (!data || !Array.isArray(data.buildings)) { if (announce) toast('الحفظ بايظ'); return false; }

  clearBuildings();
  cancelMode();
  state.money = Number.isFinite(data.money) ? data.money : CONFIG.START_MONEY;
  state.date = data.date && Number.isFinite(data.date.m) ? data.date : { m: 0, y: 2024 };
  state.speed = Number.isFinite(data.speed) ? Math.max(0, Math.min(3, data.speed)) : 1;
  state.goalsClaimed = Array.isArray(data.goals) ? data.goals.filter((x) => typeof x === 'string') : [];

  data.buildings.forEach((b) => {
    const d = BUILDING_TYPES[b.t];
    if (!d) return;
    if (b.x < 0 || b.z < 0 || b.x >= GRID || b.z >= GRID) return;
    if (occupied(b.x, b.z)) return;
    const lv = Number.isFinite(b.lv) ? Math.max(1, Math.min(MAX_LV, Math.round(b.lv))) : 1;
    state.buildings.push({ x: b.x, z: b.z, type: b.t, lv, mesh: null });
  });
  /* الطرق بترسم بعد ما كل المباني تتسجل عشان الوصلات تطلع صح */
  state.buildings.forEach(buildMesh);

  updateHUD();
  if (announce) toast('اتحمّلت آخر لعبة محفوظة');
  return true;
}

function resetGame() {
  clearBuildings();
  cancelMode();
  state.money = CONFIG.START_MONEY;
  state.date = { m: 0, y: 2024 };
  state.speed = 1;
  state.goalsClaimed = [];
  monthTimer = 0;
  try { localStorage.removeItem(CONFIG.SAVE_KEY); } catch (err) { /* ignore */ }
  updateHUD();
  toast('لعبة جديدة، ابدأ ابنِ');
}

/* ---------- الاقتصاد ---------- */
let monthTimer = 0;

function monthLength() {
  return CONFIG.MONTH_MS / (state.speed || 1);
}

/* ترقية المباني: بتحصل آخر الشهر لو المبنى واصل بطريق والأرض حواليه كويسة */
function growthPass() {
  let grew = 0;
  for (const b of state.buildings) {
    const d = BUILDING_TYPES[b.type];
    if (!d || !d.grows) continue;
    if ((b.lv || 1) >= MAX_LV) continue;
    if (!hasRoad(b.x, b.z)) continue;
    const lv = b.lv || 1;
    const lvNeed = lv >= 2 ? 4 : 2;
    if (landValue(b.x, b.z) < lvNeed) continue;
    if (Math.random() < 0.62) continue;
    b.lv = (b.lv || 1) + 1;
    rebuild(b);
    grew++;
  }
  return grew;
}

function economyTick(dt) {
  if (!state.speed) return;
  monthTimer += dt;
  if (monthTimer < monthLength()) return;
  monthTimer = 0;

  const t = totals();
  state.money += t.net;
  if (state.money < 0) {
    state.money = 0;
    toast('خزنة المدينة فضيت — قلّل المصاريف', 2600);
  }
  state.date.m += 1;
  if (state.date.m > 11) { state.date.m = 0; state.date.y += 1; }
  const grew = growthPass();
  updateHUD();
  if (t.net !== 0) toast(`الشهر ده: ${t.net >= 0 ? '+' : '−'}${Math.abs(t.net)}`, 1100);
  if (grew) setTimeout(() => toast(`${grew} مبنى اترقّى — المدينة بتكبر`, 2200), 1250);
}

/* ---------- الحلقة ---------- */
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(now - lastTime, 250);
  lastTime = now;
  if (!document.hidden) {
    economyTick(dt);
    renderer.render(scene, camera);
  }
}

/* ---------- ربط الأزرار ---------- */
el.buildBtn.addEventListener('click', () => {
  if (el.sheet.classList.contains('open')) closeSheet();
  else openSheet();
});
$('sheet-close').addEventListener('click', closeSheet);
el.scrim.addEventListener('click', closeSheet);
el.demolish.addEventListener('click', setDemolishMode);
$('chip-cancel').addEventListener('click', cancelMode);

$('btn-rotate').addEventListener('click', () => {
  camAngle += Math.PI / 4;
  updateCamera();
  buzz(6);
});

$('btn-save').addEventListener('click', () => { saveGame(true); buzz(6); });

$('btn-load').addEventListener('click', () => { loadGame(true); buzz(6); });

$('btn-reset').addEventListener('click', () => {
  el.confirm.hidden = false;
});
$('confirm-no').addEventListener('click', () => { el.confirm.hidden = true; });
$('confirm-yes').addEventListener('click', () => {
  el.confirm.hidden = true;
  resetGame();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveGame(false);
});
window.addEventListener('pagehide', () => saveGame(false));

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  applyFrustum();
  updateCamera();
});

document.addEventListener('gesturestart', (e) => e.preventDefault());

/* ---------- البداية ---------- */
function init() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  applyFrustum();
  updateCamera();
  buildMenuUI();
  loadGame(false);
  updateHUD();
  syncSelectedUI();
  requestAnimationFrame(animate);

  setTimeout(() => {
    el.loading.classList.add('hidden');
  }, 500);
  setTimeout(() => {
    if (!state.buildings.length) toast('دوس على زرار البناء تحت وابدأ مدينتك', 2600);
  }, 1400);
}

init();

/* أدوات مساعدة (للاختبار والتصحيح) */
function screenOf(gx, gz) {
  const v = new THREE.Vector3(gx - HALF, 0, gz - HALF).project(camera);
  const r = canvas.getBoundingClientRect();
  return {
    x: ((v.x + 1) / 2) * r.width + r.left,
    y: ((1 - v.y) / 2) * r.height + r.top,
  };
}
window.__metropolis = { state, placeBuilding, demolishAt, saveGame, loadGame, resetGame, setView, screenOf, totals, happiness, landValue, hasRoad, rebuild, growthPass, economyTick, openBuildingInfo, GOALS, BUILDING_TYPES };
