import * as THREE from 'three';
import { PALETTE, multiCurveMesh, buildingMesh, buildEnvironment, carMesh, hash, setTheme, themeLights, themeSky, setLamp, themeGlow, lampLocal, buildLampLayer, setStyle } from './art.js';

/* الثيم من الرابط: ?theme=bright */
setTheme(new URLSearchParams(location.search).get('theme') || 'warm');
const QS = new URLSearchParams(location.search);
const LAMP_STRENGTH = Number(QS.get('lamp') || 1.4);
const MERGE_GLOW = QS.get('merge') !== '0';
setLamp(LAMP_STRENGTH);
setStyle(new URLSearchParams(location.search).get('style') || 'modern');
const LIGHTS = themeLights();
/* مفتاح واحد لدرجة العتمة: ?dark=0.6 يفتّح الليل */
const DARK = Math.max(0.2, Math.min(1.6, Number(new URLSearchParams(location.search).get('dark')) || 1));

/* ============================================================
   METROPOLIS — v0.2
   بناء مدينة بلمسة واحدة: اختار مبنى، دوس على الأرض، وابنِ.
   ============================================================ */

/* ---------- الإعدادات ---------- */
const CONFIG = {
  GRID: 32,
  TILE: 1,
  MONTH_MS: 5000,
  VIEW_START: 21,
  VIEW_MIN: 7,
  VIEW_MAX: 26,
};

/* أنواع Metro BuildIt — نفس أرقامه — بأصول METROPOLIS */
const BUILDINGS = {
  res:     { art: 'house',   ic: '🏠', name: 'سكني',   cost: 120, popAdd: 40, happyAdd: 1,  water: 1, power: 1, xp: 10 },
  comm:    { art: 'shop',    ic: '🏪', name: 'تجاري',  cost: 220, popAdd: 0,  happyAdd: 2,  water: 1, power: 1, xp: 12 },
  ind:     { art: 'factory', ic: '🏭', name: 'صناعي',  cost: 180, popAdd: 0,  happyAdd: -1, water: 1, power: 2, xp: 12 },
  road:    { art: 'road',    ic: '🛣️', name: 'طرق',    cost: 60,  popAdd: 5,  happyAdd: 1,  water: 0, power: 0, xp: 4 },
  park:    { art: 'park',    ic: '🌳', name: 'حدائق',  cost: 90,  popAdd: 0,  happyAdd: 4,  water: 1, power: 0, xp: 8 },
  service: { art: 'office',  ic: '🏛️', name: 'خدمات',  cost: 300, popAdd: 0,  happyAdd: 6,  water: 1, power: 2, xp: 20 },
};

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* ---------- الحالة ---------- */
const state = {
  level: 1, xp: 0,
  pop: 0, happy: 50,
  coins: 500, cash: 10,
  power: 0, powerCap: 15,
  store: 0, storeCap: 90,
  water: 0, waterCap: 59,
  selectedBuild: 'res',
  buildings: [],
  date: { m: 0, y: 2024 },
};

const GRID = CONFIG.GRID;
const HALF = (GRID - 1) / 2;   // 15.5

/* ---------- عناصر الصفحة ---------- */
const $ = (id) => document.getElementById(id);
const el = {
  toast: $('toast'),
  loading: $('loading-screen'),
};

/* ---------- Three.js ---------- */
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if ('useLegacyLights' in renderer) renderer.useLegacyLights = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(themeSky());

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
let viewSize = CONFIG.VIEW_START;

/* إضاءة دافية على ورق */
scene.add(new THREE.HemisphereLight(LIGHTS.hemiSky, LIGHTS.hemiGround, LIGHTS.hemi * DARK));
scene.add(new THREE.AmbientLight(0xffffff, LIGHTS.ambient * DARK));
const sun = new THREE.DirectionalLight(LIGHTS.sunColor, LIGHTS.sun * DARK);
sun.position.set(-16, 26, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -24;
sun.shadow.camera.right = 24;
sun.shadow.camera.top = 24;
sun.shadow.camera.bottom = -24;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 110;
sun.shadow.bias = -0.0009;
sun.shadow.normalBias = 0.02;
scene.add(sun);

/* الأرض والبيئة: نجيلة، شط، بحر، طريق ساحلي، شجر */
buildEnvironment(scene, GRID);

const gridLines = new THREE.GridHelper(GRID, GRID, 0x2f5c22, 0x2f5c22);
gridLines.position.y = 0.009;
gridLines.material.transparent = true;
gridLines.material.opacity = 0.09;
gridLines.material.depthWrite = false;
scene.add(gridLines);

const plotEdge = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.PlaneGeometry(GRID, GRID)),
  new THREE.LineBasicMaterial({ color: 0x2f5c22, transparent: true, opacity: 0.3 })
);
plotEdge.rotation.x = -Math.PI / 2;
plotEdge.position.y = 0.015;
scene.add(plotEdge);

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

/* طبقة نور المباني: كل شبابيك المدينة المولعة في mesh واحد */
let glowMesh = null;
const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
const _gv = new THREE.Vector3();

function rebuildGlowLayer() {
  if (glowMesh) {
    scene.remove(glowMesh);
    glowMesh.geometry.dispose();
    glowMesh = null;
  }
  if (!themeGlow() || !MERGE_GLOW) return;
  const pos = [];
  const nor = [];
  const col = [];
  state.buildings.forEach((b) => {
    b.mesh.updateMatrixWorld(true);
    b.mesh.traverse((child) => {
      if (!child.userData || !child.userData.glow) return;
      const g = child.geometry;
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      const c = g.attributes.color.array;
      const m = child.matrixWorld;
      for (let i = 0; i < p.length; i += 3) {
        _gv.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
        pos.push(_gv.x, _gv.y, _gv.z);
      }
      for (let i = 0; i < n.length; i += 3) {
        _gv.set(n[i], n[i + 1], n[i + 2]).transformDirection(m);
        nor.push(_gv.x, _gv.y, _gv.z);
      }
      for (let i = 0; i < c.length; i++) col.push(c[i]);
      child.visible = false;
    });
  });
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  glowMesh = new THREE.Mesh(geo, glowMaterial);
  glowMesh.frustumCulled = false;
  glowMesh.renderOrder = 2;
  glowMesh.name = 'glowLayer';
  scene.add(glowMesh);
}

/* طبقة نور الشوارع: mesh واحد بيتعاد بناؤه لما الطرق تتغيّر */
let lampMesh = null;
function rebuildLamps() {
  if (lampMesh) {
    scene.remove(lampMesh);
    lampMesh.geometry.dispose();
    lampMesh = null;
  }
  if (!themeGlow()) return;
  const lamps = [];
  state.buildings.forEach((b) => {
    if (b.type !== 'road') return;
    const l = lampLocal(roadNeighbors(b.x, b.z));
    lamps.push({ x: b.x - HALF + l.x, z: b.z - HALF + l.z });
  });
  if (!lamps.length) return;
  lampMesh = buildLampLayer(lamps, LAMP_STRENGTH);
  scene.add(lampMesh);
}

/* ---------- الطرق ---------- */
const roadKeys = new Set();
const cellKey = (x, z) => x + ',' + z;

function isRoad(gx, gz) {
  if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return false;
  return roadKeys.has(cellKey(gx, gz));
}

function roadNeighbors(gx, gz) {
  return {
    px: isRoad(gx + 1, gz), nx: isRoad(gx - 1, gz),
    pz: isRoad(gx, gz + 1), nz: isRoad(gx, gz - 1),
  };
}

function rebuildRoad(b) {
  const mesh = buildingMesh('road', b.x, b.z, roadNeighbors(b.x, b.z));
  mesh.position.copy(b.mesh.position);
  buildingGroup.remove(b.mesh);
  b.mesh.geometry.dispose();
  buildingGroup.add(mesh);
  b.mesh = mesh;
}

function refreshRoadsAround(gx, gz) {
  state.buildings.forEach((b) => {
    if (b.type !== 'road') return;
    if (Math.abs(b.x - gx) + Math.abs(b.z - gz) === 1) rebuildRoad(b);
  });
}

/* ---------- عربيات ماشية في الشوارع ---------- */
const cars = [];
const CAR_COLORS = [0xd7523f, 0x3f7fa8, 0xf0e7d2, 0x4f9a5c, 0xe8b93f, 0x8b5a9e, 0x2f4a57];

function spawnCar(gx, gz) {
  const dirs = [];
  if (isRoad(gx + 1, gz)) dirs.push([1, 0]);
  if (isRoad(gx - 1, gz)) dirs.push([-1, 0]);
  if (isRoad(gx, gz + 1)) dirs.push([0, 1]);
  if (isRoad(gx, gz - 1)) dirs.push([0, -1]);
  if (!dirs.length) return;
  const d = dirs[hash(gx, gz, 21) % dirs.length];
  const mesh = carMesh(CAR_COLORS[hash(gx, gz, 22) % CAR_COLORS.length]);
  scene.add(mesh);
  cars.push({
    gx, gz, dx: d[0], dz: d[1],
    prog: (hash(gx, gz, 24) % 100) / 100,
    speed: 0.5 + (hash(gx, gz, 23) % 30) / 100,
    mesh,
  });
}

function syncTraffic() {
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i];
    if (!isRoad(c.gx, c.gz)) {
      scene.remove(c.mesh);
      c.mesh.geometry.dispose();
      cars.splice(i, 1);
    }
  }
  const roads = state.buildings.filter((b) => b.type === 'road');
  const want = Math.min(34, Math.floor(roads.length / 3));
  let guard = 0;
  while (cars.length < want && roads.length && guard++ < roads.length * 2) {
    const b = roads[(guard * 5 + 1) % roads.length];
    if (cars.some((c) => c.gx === b.x && c.gz === b.z)) continue;
    spawnCar(b.x, b.z);
  }
}

function updateTraffic(dt) {
  for (const c of cars) {
    c.prog += c.speed * dt;
    if (c.prog >= 1) {
      c.prog -= 1;
      const ahead = [c.dx, c.dz];
      let nd = null;
      if (isRoad(c.gx + ahead[0], c.gz + ahead[1])) {
        nd = ahead;
      } else {
        const turns = [[c.dz, c.dx], [-c.dz, -c.dx]]
          .filter(([dx, dz]) => isRoad(c.gx + dx, c.gz + dz));
        if (turns.length) nd = turns[hash(c.gx, c.gz, 31) % turns.length];
        else if (isRoad(c.gx - c.dx, c.gz - c.dz)) nd = [-c.dx, -c.dz];
      }
      if (!nd) { c.prog = 0.02; continue; }
      c.dx = nd[0];
      c.dz = nd[1];
      c.gx += c.dx;
      c.gz += c.dz;
    }
    let px = (c.gx - HALF) + c.dx * c.prog + c.dz * 0.17;
    let pz = (c.gz - HALF) + c.dz * c.prog - c.dx * 0.17;
    /* في المنحنى: العربية بتمشي على القوس مش على وتر الخلايا */
    const blk = curveCellMap.get(cellKey(c.gx, c.gz));
    if (blk) {
      const bx = blk.px - HALF;
      const bz = blk.pz - HALF;
      const rx = px - bx;
      const rz = pz - bz;
      const r = Math.hypot(rx, rz) || 1;
      /* العربية بتمشي في حارتها: 1.0 هو محور الشارع، والحراف 0.17 على جنب */
      const s = (c.dz * rx - c.dx * rz) / r;
      const k = (1.0 + 0.17 * s) / r;
      px = bx + rx * k;
      pz = bz + rz * k;
    }
    c.mesh.position.set(px, 0.062, pz);
    c.mesh.rotation.y = Math.atan2(c.dx, c.dz);
  }
}

/* ---------- منحنى متعدد الخلايا (بروتوتايب، مش الافتراضي) ---------- */
const CURVE_MODE = (new URLSearchParams(location.search).get('curve') || 'corner');
const curveLayer = new THREE.Group();
buildingGroup.add(curveLayer);
let curveBlocks = [];
let curveCellMap = new Map();

function computeCurves() {
  curveBlocks = [];
  const claimed = new Set();
  if (CURVE_MODE !== 'multi') return;
  const isRoad = (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID && roadKeys.has(cellKey(x, z));
  for (let x = 0; x < GRID - 1; x++) {
    for (let z = 0; z < GRID - 1; z++) {
      const blk = [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]];
      const roads = blk.filter(([cx, cz]) => isRoad(cx, cz));
      if (roads.length !== 3) continue;
      if (blk.some(([cx, cz]) => claimed.has(cellKey(cx, cz)))) continue;
      const empty = blk.find(([cx, cz]) => !isRoad(cx, cz));
      /* الخلية الفاضية هي مركز القوس */
      const px = empty[0], pz = empty[1];
      let a0 = 0;
      if (px === x + 1 && pz === z + 1) a0 = Math.PI;
      else if (px === x && pz === z + 1) a0 = -Math.PI / 2;
      else if (px === x && pz === z) a0 = 0;
      else a0 = Math.PI / 2;
      roads.forEach(([cx, cz]) => claimed.add(cellKey(cx, cz)));
      curveBlocks.push({ cells: roads.map(([cx, cz]) => ({ x: cx, z: cz })), px, pz, a0, a1: a0 + Math.PI / 2 });
    }
  }
}

function rebuildCurves() {
  while (curveLayer.children.length) {
    const c = curveLayer.children.pop();
    if (c.geometry) c.geometry.dispose();
  }
  state.buildings.forEach((b) => { if (b.type === 'road' && b.mesh) b.mesh.visible = true; });
  computeCurves();
  curveCellMap = new Map();
  curveBlocks.forEach((blk) => {
    blk.cells.forEach((c) => curveCellMap.set(cellKey(c.x, c.z), blk));
  });
  if (!curveBlocks.length) return;
  const byCell = new Map();
  state.buildings.forEach((b) => { if (b.type === 'road') byCell.set(cellKey(b.x, b.z), b); });
  curveBlocks.forEach((blk) => {
    blk.cells.forEach((c) => {
      const b = byCell.get(cellKey(c.x, c.z));
      if (b && b.mesh) b.mesh.visible = false;
    });
    const mesh = multiCurveMesh(blk.cells, blk.px, blk.pz, { a0: blk.a0, a1: blk.a1 },
      (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID && roadKeys.has(cellKey(x, z)));
    mesh.position.set(blk.px - HALF, 0, blk.pz - HALF);
    curveLayer.add(mesh);
  });
}

/* ---------- رسم الطرق بالسحب ---------- */
let paintBatch = false;

function finishPaint() {
  if (!paintBatch) return;
  paintBatch = false;
  state.buildings.forEach((b) => { if (b.type === 'road') rebuildRoad(b); });
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  rebuildCurves();
  updateHUD();
  queueSave();
}


/* ---------- منطق الأرض ---------- */
function occupied(gx, gz){ return state.buildings.some(b => b.x === gx && b.z === gz); }
function cellAt(gx, gz){ return state.buildings.find(b => b.x === gx && b.z === gz); }

const LEVEL_SCALE = [1, 1.34, 1.7];

function addBuilding(gx, gz, key, lv){
  const d = BUILDINGS[key];
  const mesh = buildingMesh(d.art, gx, gz, roadNeighbors(gx, gz));
  mesh.position.set(gx - HALF, 0, gz - HALF);
  mesh.scale.y = LEVEL_SCALE[lv - 1] || 1;
  buildingGroup.add(mesh);
  if (key === 'road') roadKeys.add(cellKey(gx, gz));
  const b = { x: gx, z: gz, type: key, lv, mesh };
  state.buildings.push(b);
  if (key === 'road') refreshRoadsAround(gx, gz);
  return b;
}

function afterRoadChange(){
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  rebuildCurves();
}

/* ---------- اقتصاد Metro BuildIt: بناء / ترقية / هدم ---------- */
/* الهدم: كان مفيش أي طريقة تشيل مبنى اتحط بالغلط، فبقى في الصينية أداة «هدم»
   بترجّع نص التمن وتسحب اللي المبنى ضافه للسكان والرضا والموارد. */
const DEMOLISH = { ic: '🚜', name: 'هدم', cost: 0 };

function demolishAt(gx, gz){
  const b = cellAt(gx, gz);
  if (!b) { toast('🚜 دوس على مبنى عشان تشيله'); return; }
  const d = BUILDINGS[b.type];
  const lv = b.lv || 1;
  const refund = Math.round(d.cost * 0.5);
  buildingGroup.remove(b.mesh);
  state.buildings.splice(state.buildings.indexOf(b), 1);
  if (b.type === 'road') {
    roadKeys.delete(cellKey(gx, gz));
    refreshRoadsAround(gx, gz);
    afterRoadChange();
  } else {
    rebuildGlowLayer();
  }
  // اسحب اللي المبنى ضافه: البناء + كل ترقية
  state.coins += refund;
  state.pop = Math.max(0, state.pop - d.popAdd - 25 * ((lv - 1) * lv / 2));
  state.happy = clamp(state.happy - d.happyAdd - 2 * (lv - 1), 10, 100);
  state.power = clamp(state.power - d.power, 0, state.powerCap);
  state.water = clamp(state.water - d.water, 0, state.waterCap);
  state.store = clamp(state.store - 3, 0, state.storeCap);
  updateHUD();
  queueSave();
  buzz(12);
  toast(`🚜 اتشال ${d.name} · رجعلك ${refund} 🪙`);
}

function buildAt(gx, gz){
  const trayBox = document.getElementById('buildTray');
  if (trayBox.classList.contains('collapsed')) { toast('👷 اضغط على الخوذة لفتح صينية البناء'); return; }
  if (state.selectedBuild === 'demolish') { demolishAt(gx, gz); return; }
  const b = cellAt(gx, gz);
  if (!b) {
    const key = state.selectedBuild;
    const d = BUILDINGS[key];
    if (state.coins < d.cost) { toast('🪙 العملات غير كافية!'); return; }
    state.coins -= d.cost;
    addBuilding(gx, gz, key, 1);
    state.pop += d.popAdd;
    state.happy = clamp(state.happy + d.happyAdd, 10, 100);
    state.power = clamp(state.power + d.power, 0, state.powerCap);
    state.store = clamp(state.store + 3, 0, state.storeCap);
    state.water = clamp(state.water + d.water, 0, state.waterCap);
    if (key === 'road') afterRoadChange(); else rebuildGlowLayer();
    addXP(d.xp);
    toast(`✅ تم بناء ${d.name}`);
  } else {
    const lv = b.lv || 1;
    if (lv >= 3) { toast('⭐ المبنى في أقصى مستوى'); return; }
    const cost = 100 * lv;
    if (state.coins < cost) { toast(`🪙 تحتاج ${cost} عملة للترقية`); return; }
    state.coins -= cost;
    b.lv = lv + 1;
    b.mesh.scale.y = LEVEL_SCALE[b.lv - 1];
    state.pop += 25 * lv;
    state.happy = clamp(state.happy + 2, 0, 100);
    addXP(8);
    toast(`⬆️ تمت الترقية إلى مستوى ${b.lv}`);
  }
  updateHUD();
  queueSave();
  buzz(8);
}

function paintRoad(gx, gz){
  if (occupied(gx, gz)) return;
  const d = BUILDINGS.road;
  if (state.coins < d.cost) { toast('🪙 العملات غير كافية!'); return; }
  state.coins -= d.cost;
  addBuilding(gx, gz, 'road', 1);
  state.pop += d.popAdd;
  state.happy = clamp(state.happy + d.happyAdd, 10, 100);
  state.store = clamp(state.store + 3, 0, state.storeCap);
  addXP(d.xp);
  updateHUD();
  dirty = true;
}

function clamp(v, min, max){ return Math.max(min, Math.min(max, v)); }

/* ---------- المستوى والخبرة ---------- */
function xpNeeded(lvl){ return 40 + (lvl - 1) * 30; }
function addXP(amount){
  state.xp += amount;
  while (state.xp >= xpNeeded(state.level)) {
    state.xp -= xpNeeded(state.level);
    state.level++;
    state.coins += 100;
    toast(`🎉 مبروك! وصلت للمستوى ${state.level} (+100 عملة)`);
  }
  updateHUD();
}

function formatNum(n){ return Math.floor(n).toLocaleString('en-US').replace(/,/g, ' '); }

/* ---------- HUD ---------- */
function updateHUD(){
  document.getElementById('lvlBadge').textContent = state.level;
  document.getElementById('popNum').textContent = formatNum(state.pop);
  document.getElementById('happyNum').textContent = Math.floor(state.happy) + '%';
  document.getElementById('coinVal').textContent = formatNum(state.coins);
  document.getElementById('cashVal').textContent = Math.floor(state.cash);
  document.getElementById('powerVal').textContent = Math.floor(state.power);
  document.getElementById('storeVal').textContent = Math.floor(state.store);
  document.getElementById('waterVal').textContent = Math.floor(state.water);
  const dc = document.getElementById('dateChip');
  if (dc) dc.innerHTML = `${MONTHS[state.date.m]} <b>${state.date.y}</b>`;
}

let toastTimer = 0;
function toast(msg, ms = 1800){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function buzz(ms){ if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

/* ---------- الكاميرا ---------- */
let camAngle = Math.PI / 4;
const target = new THREE.Vector3(0, 0, 0);
const CAM_H = 34;
const CAM_Y = 24;

function applyFrustum(){
  const w = Math.max(1, appEl.clientWidth);
  const h = Math.max(1, appEl.clientHeight);
  const aspect = w / h;
  let halfW, halfH;
  if (aspect >= 1) { halfH = viewSize / 2; halfW = halfH * aspect; }
  else { halfW = viewSize / 2; halfH = halfW / aspect; }
  camera.left = -halfW; camera.right = halfW;
  camera.top = halfH; camera.bottom = -halfH;
  camera.updateProjectionMatrix();
}

function updateCamera(){
  camera.position.set(
    target.x + Math.cos(camAngle) * CAM_H,
    CAM_Y,
    target.z + Math.sin(camAngle) * CAM_H
  );
  camera.lookAt(target.x, 0, target.z);
}

function setView(size){
  viewSize = Math.max(CONFIG.VIEW_MIN, Math.min(CONFIG.VIEW_MAX, size));
  applyFrustum();
}

function clampTarget(){
  const lim = GRID / 2 + 2;
  target.x = Math.max(-lim, Math.min(lim, target.x));
  target.z = Math.max(-lim, Math.min(lim, target.z));
}

function panBy(dx, dy){
  const s = viewSize / Math.min(appEl.clientWidth, appEl.clientHeight);
  const sa = Math.sin(camAngle);
  const ca = Math.cos(camAngle);
  target.x += (-dx * sa - dy * ca) * s;
  target.z += (dx * ca - dy * sa) * s;
  clampTarget();
  updateCamera();
}

/* ---------- اللمس ---------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPoint = new THREE.Vector3();

function toLocal(clientX, clientY){
  const tr = getComputedStyle(appEl).transform;
  if (tr && tr !== 'none') {
    try {
      const p = new DOMMatrix(tr).inverse().transformPoint(new DOMPoint(clientX, clientY));
      return { x: p.x, y: p.y };
    } catch (e) {}
  }
  return { x: clientX, y: clientY };
}

function pickCell(clientX, clientY){
  const p = toLocal(clientX, clientY);
  const w = Math.max(1, appEl.clientWidth), h = Math.max(1, appEl.clientHeight);
  ndc.x = (p.x / w) * 2 - 1;
  ndc.y = -(p.y / h) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return null;
  const gx = Math.round(hitPoint.x + HALF);
  const gz = Math.round(hitPoint.z + HALF);
  if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return null;
  return { gx, gz };
}

function flashCell(gx, gz){
  indicator.position.set(gx - HALF, 0, gz - HALF);
  indicator.visible = true;
  clearTimeout(flashCell.t);
  flashCell.t = setTimeout(() => { indicator.visible = false; }, 420);
}

function handleTap(x, y){
  const cell = pickCell(x, y);
  if (!cell) return;
  flashCell(cell.gx, cell.gz);
  buildAt(cell.gx, cell.gz);
}

const pointers = new Map();
let drag = null;
let pinch = null;

function pinchInfo(){
  const pts = [...pointers.values()];
  const dx = pts[0].x - pts[1].x;
  const dy = pts[0].y - pts[1].y;
  return { dist: Math.hypot(dx, dy), cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
}

function panByClient(dxV, dyV){
  const a = toLocal(0, 0);
  const b = toLocal(dxV, dyV);
  panBy(b.x - a.x, b.y - a.y);
}

canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    drag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, t: performance.now(), lastPaint: '' };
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
      panByClient(p.cx - pinch.cx, p.cy - pinch.cy);
    }
    pinch = p;
    return;
  }

  if (!drag) return;
  if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 8) drag.moved = true;

  const trayOpen = !document.getElementById('buildTray').classList.contains('collapsed');
  if (drag.moved && trayOpen && state.selectedBuild === 'road') {
    const cell = pickCell(e.clientX, e.clientY);
    if (cell) {
      const k = cell.gx + ',' + cell.gz;
      if (k !== drag.lastPaint) {
        drag.lastPaint = k;
        paintBatch = true;
        paintRoad(cell.gx, cell.gz);
        flashCell(cell.gx, cell.gz);
      }
    }
    drag.lx = e.clientX; drag.ly = e.clientY;
    return;
  }

  if (drag.moved) {
    panByClient(e.clientX - drag.lx, e.clientY - drag.ly);
    drag.lx = e.clientX;
    drag.ly = e.clientY;
  }
});

function endPointer(e, isCancel){
  const wasTap = !isCancel && drag && !drag.moved && pointers.size === 1 &&
    performance.now() - drag.t < 800;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (wasTap) handleTap(e.clientX, e.clientY);
  if (pointers.size === 0) {
    finishPaint();
    drag = null;
  }
}

canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  setView(viewSize * (e.deltaY > 0 ? 1.08 : 0.93));
}, { passive: false });

/* ---------- الحلقة ---------- */
let lastTime = performance.now();
let monthTimer = 0;
function animate(now){
  requestAnimationFrame(animate);
  const dt = Math.min(now - lastTime, 250);
  lastTime = now;
  if (!document.hidden) {
    monthTimer += dt;
    if (monthTimer > CONFIG.MONTH_MS) {
      monthTimer = 0;
      state.date.m += 1;
      if (state.date.m > 11) { state.date.m = 0; state.date.y += 1; }
      updateHUD();
      dirty = true;
    }
    updateTraffic(dt / 1000);
    renderer.render(scene, camera);
  }
}

/* ---------- صينية البناء والخوذة ---------- */
const trayEl = document.getElementById('buildTray');
const hardhat = document.getElementById('btnHardhat');
hardhat.addEventListener('click', () => {
  const open = trayEl.classList.toggle('collapsed');
  hardhat.classList.toggle('open', !open);
  toast(!open ? '👷 اختر نوع المبنى ثم اضغط على الأرض' : '🔒 تم إغلاق صينية البناء');
});

document.querySelectorAll('.build-item').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.build-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.selectedBuild = btn.dataset.build;
    if (state.selectedBuild === 'demolish') {
      toast('🚜 دوس على المبنى اللي عايز تشيله ويرجعلك نص تمنه');
      return;
    }
    const d = BUILDINGS[state.selectedBuild];
    toast(`اختر مكان على الأرض: ${d.ic} ${d.name} (${d.cost} 🪙)`);
  });
});

/* ---------- النوافذ ---------- */
const overlay = document.getElementById('overlay');
function openModal(title, html){
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  overlay.classList.add('show');
}
function closeModal(){ overlay.classList.remove('show'); }
document.getElementById('modalClose').addEventListener('click', closeModal);
overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

document.querySelectorAll('.cyber-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.dataset.social;
    const map = {
      road:   ['تخطيط الطرق', 'اختار 🛣️ من صينية البناء، واسحب على الأرض لرسم طريق.'],
      chat:   ['المحادثة العامة', '💬 أهلاً بك أيها العمدة! المدينة تتطور بسرعة.'],
      star:   ['التقييم والنجوم', '⭐ سكان المدينة راضون بنسبة ' + Math.floor(state.happy) + '%'],
      book:   ['دليل العمدة', '📘 اضغط على الخوذة 👷 لفتح صينية البناء، ثم اختر نوع المبنى واضغط على الأرض.'],
      city:   ['نظرة عامة', `👥 السكان: ${formatNum(state.pop)}<br>😊 الرضا: ${Math.floor(state.happy)}%<br>🪙 العملات: ${formatNum(state.coins)}<br>🏗️ المباني: ${state.buildings.length}`],
      people: ['الأندية', '👥 لا توجد أندية نشطة. أنشئ ناديك وادعُ أصدقاءك.'],
      tasks:  ['المهام', '☑️ ابنِ 3 مبانٍ جديدة (+300 🪙)<br>☑️ ارفع مبنى لمستوى 2 (+2% رضا)']
    };
    const [title, body] = map[k] || ['قائمة', ''];
    openModal(title, `<div class="opt-row"><div>${body}</div></div>`);
  });
});

document.getElementById('btnClip').addEventListener('click', () => {
  openModal('سجل المهام', `
    <div class="opt-row"><span>🏠 بناء 3 مبانٍ سكنية</span><button class="sim-btn green" onclick="claimReward(200)">استلام</button></div>
    <div class="opt-row"><span>🛣️ إضافة 2 طرق</span><button class="sim-btn green" onclick="claimReward(100)">استلام</button></div>
  `);
});
function claimReward(v){ state.coins += v; updateHUD(); closeModal(); toast(`🎉 حصلت على ${v} عملة!`); }

document.getElementById('btnAddCoin').addEventListener('click', () => { state.coins += 1000; updateHUD(); toast('🪙 +1000 عملة'); });
document.getElementById('btnAddCash').addEventListener('click', () => { state.cash += 50; updateHUD(); toast('💵 +50 كاش'); });
document.getElementById('btnPct').addEventListener('click', () => {
  openModal('العرض الخاص', `<div class="opt-row"><span>⚡ مضاعفة الإنتاج لمدة ساعة</span>
    <button class="sim-btn gold" onclick="state.cash+=20;updateHUD();closeModal();toast('تم تفعيل العرض!')">تفعيل</button></div>`);
});
document.getElementById('btnGear').addEventListener('click', () => {
  openModal('الإعدادات', `
    <div class="opt-row"><span>🔊 المؤثرات الصوتية</span><span>مفعلة</span></div>
    <div class="opt-row"><span>🔄 إعادة تعيين المدينة</span>
      <button class="sim-btn" style="background:#c62828" onclick="resetCity()">إعادة</button></div>
  `);
});
document.getElementById('btnCal').addEventListener('click', () => openModal('التقويم', `<div class="opt-row"><div>📅 ${MONTHS[state.date.m]} ${state.date.y} — مكافأة الدخول: 100 🪙</div></div>`));
document.getElementById('btnMail').addEventListener('click', () => openModal('البريد', `<div class="opt-row"><div>✉️ رسالة من العمدة: ابدأ ببناء أول منزل لك!</div></div>`));
document.getElementById('btnShop').addEventListener('click', () => openModal('المتجر', `
  <div class="opt-row"><span>💧+10 مياه</span>
    <button class="sim-btn gold" onclick="state.water=clamp(state.water+10,0,state.waterCap);updateHUD();toast('تم الشراء')">200 🪙</button></div>
  <div class="opt-row"><span>⚡+5 كهرباء</span>
    <button class="sim-btn gold" onclick="state.power=clamp(state.power+5,0,state.powerCap);updateHUD();toast('تم الشراء')">300 🪙</button></div>
`));
document.getElementById('btnSeason').addEventListener('click', () => toast('🏆 موسم 1 نشط'));
document.getElementById('btnClub').addEventListener('click', () => openModal('النادي', `<div class="opt-row"><div>🌍 أنشئ ناديك وادعُ أصدقاءك.</div></div>`));
document.getElementById('btnCollapse').addEventListener('click', () => {
  const pod = document.querySelector('.social-pod');
  pod.style.display = pod.style.display === 'none' ? 'flex' : 'none';
});

/* ---------- دخل تلقائي ---------- */
setInterval(() => {
  let income = 0;
  state.buildings.forEach(b => { if (b.type === 'res' || b.type === 'comm' || b.type === 'ind') income += 3 * (b.lv || 1); });
  state.coins += income;
  updateHUD();
  dirty = true;
}, 1000);

/* ---------- الوضع الأفقي ---------- */
const appEl = document.getElementById('app');
function fixOrientation(){
  const w = window.innerWidth, h = window.innerHeight;
  if (h > w) {
    appEl.style.width = h + 'px';
    appEl.style.height = w + 'px';
    appEl.style.transform = `translateX(${w}px) rotate(90deg)`;
  } else {
    appEl.style.width = w + 'px';
    appEl.style.height = h + 'px';
    appEl.style.transform = 'none';
  }
}
function resizeAll(){
  fixOrientation();
  renderer.setSize(appEl.clientWidth, appEl.clientHeight, false);
  applyFrustum();
  updateCamera();
}
fixOrientation();
window.addEventListener('resize', resizeAll);
window.addEventListener('orientationchange', () => setTimeout(resizeAll, 120));

/* ============================================================
   الحفظ التلقائي — مفتاح خاص باللعبة دي لوحدها
   ============================================================ */
var SAVE_KEY = 'metropol.iso';
var SAVE_V = 1;
var dirty = false;
var saveTimer = 0;

function snapshot(){
  return {
    v: SAVE_V,
    at: Date.now(),
    coins: Math.floor(state.coins),
    cash: Math.floor(state.cash),
    level: state.level,
    xp: Math.floor(state.xp),
    pop: Math.floor(state.pop),
    happy: Math.round(state.happy),
    power: Math.floor(state.power),
    store: Math.floor(state.store),
    water: Math.floor(state.water),
    date: { m: state.date.m, y: state.date.y },
    cam: { a: +camAngle.toFixed(4), v: +viewSize.toFixed(2), x: +target.x.toFixed(2), z: +target.z.toFixed(2) },
    buildings: state.buildings.map(b => ({ x: b.x, z: b.z, t: b.type, lv: b.lv || 1 }))
  };
}

function saveNow(){
  if (!dirty) return false;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot()));
    dirty = false;
    return true;
  } catch (e) { return false; }
}

function queueSave(){
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 600);
}

function num(v, dflt){
  return (typeof v === 'number' && isFinite(v)) ? v : dflt;
}

function loadSave(){
  var raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return 0; }
  if (!raw) return 0;
  var d = null;
  try { d = JSON.parse(raw); } catch (e) { return 0; }
  if (!d || d.v !== SAVE_V || !Array.isArray(d.buildings)) return 0;

  var list = d.buildings.filter(function(b){
    return b && BUILDINGS[b.t] && b.x >= 0 && b.z >= 0 && b.x < GRID && b.z < GRID;
  });
  /* الطرق الأول عشان التقاطعات تتحسب صح */
  list.sort(function(a, b){ return (a.t === 'road' ? 0 : 1) - (b.t === 'road' ? 0 : 1); });
  var made = 0;
  list.forEach(function(b){
    if (occupied(b.x, b.z)) return;
    var lv = Math.max(1, Math.min(3, Math.round(num(b.lv, 1))));
    addBuilding(b.x, b.z, b.t, lv);
    made++;
  });

  state.coins = num(d.coins, state.coins);
  state.cash = num(d.cash, state.cash);
  state.level = Math.max(1, Math.round(num(d.level, 1)));
  state.xp = num(d.xp, 0);
  state.pop = num(d.pop, state.pop);
  state.happy = clamp(num(d.happy, 50), 0, 100);
  state.power = clamp(num(d.power, 0), 0, state.powerCap);
  state.store = clamp(num(d.store, 0), 0, state.storeCap);
  state.water = clamp(num(d.water, 0), 0, state.waterCap);
  if (d.date && Number.isFinite(d.date.m) && Number.isFinite(d.date.y)) state.date = { m: Math.max(0, Math.min(11, d.date.m | 0)), y: d.date.y | 0 };
  if (d.cam) {
    if (Number.isFinite(d.cam.a)) camAngle = d.cam.a;
    if (Number.isFinite(d.cam.v)) setView(d.cam.v);
    if (Number.isFinite(d.cam.x)) target.x = d.cam.x;
    if (Number.isFinite(d.cam.z)) target.z = d.cam.z;
    clampTarget();
    updateCamera();
  }

  state.buildings.forEach(function(b){ if (b.type === 'road') rebuildRoad(b); });
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  rebuildCurves();
  updateHUD();
  dirty = false;
  return made;
}

window.resetCity = function(){
  try { localStorage.removeItem('metropol.iso'); } catch (e) {}
  location.reload();
};

/* الحفظ قبل ما الصفحة تتقفل أو تتخفي */
document.addEventListener('visibilitychange', function(){ if (document.hidden) saveNow(); });
window.addEventListener('pagehide', saveNow);
setInterval(function(){ if (dirty) saveNow(); }, 10000);

/* ---------- البداية ---------- */
function init(){
  renderer.setSize(appEl.clientWidth, appEl.clientHeight, false);
  applyFrustum();
  updateCamera();
  updateHUD();
  const restored = loadSave();
  requestAnimationFrame(animate);
  setTimeout(() => document.getElementById('loading-screen').classList.add('hidden'), 450);
  setTimeout(() => {
    if (restored) toast(`↩️ رجعت مدينتك زي ما سيبتها (${restored} مبنى)`, 2400);
    else if (!state.buildings.length) toast('👷 اضغط على الخوذة، اختار مبنى، واضغط على الأرض', 2600);
  }, 1500);
}
init();

/* أدوات مساعدة (للاختبار والتصحيح) */
function screenOf(gx, gz){
  const v = new THREE.Vector3(gx - HALF, 0, gz - HALF).project(camera);
  const w = appEl.clientWidth, h = appEl.clientHeight;
  const lx = ((v.x + 1) / 2) * w;
  const ly = ((1 - v.y) / 2) * h;
  const tr = getComputedStyle(appEl).transform;
  if (tr && tr !== 'none') {
    const p = new DOMMatrix(tr).transformPoint(new DOMPoint(lx, ly));
    return { x: p.x, y: p.y };
  }
  return { x: lx, y: ly };
}
window.__metro = { state, buildAt, demolishAt, paintRoad, screenOf, pickCell, setView, camera, renderer, scene, cars, BUILDINGS, saveNow, snapshot, loadSave, SAVE_KEY };
window.state = state;
window.clamp = clamp;
window.updateHUD = updateHUD;
window.toast = toast;
window.closeModal = closeModal;
window.claimReward = claimReward;
