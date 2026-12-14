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
  START_MONEY: 2000,
  MONTH_MS: 5000,
  VIEW_START: 9.5,
  VIEW_MIN: 5.5,
  VIEW_MAX: 20,
  SAVE_KEY: 'metropolis.v1',
};

const BUILDING_TYPES = {
  house:   { name: 'منزل',  icon: 'i-house',   cost: 100, pop: 10, income: 2,  color: PALETTE.brick },
  shop:    { name: 'متجر',  icon: 'i-shop',    cost: 150, pop: 5,  income: 5,  color: PALETTE.honey },
  office:  { name: 'مكتب',  icon: 'i-office',  cost: 250, pop: 5,  income: 8,  color: PALETTE.inkSoft },
  factory: { name: 'مصنع',  icon: 'i-factory', cost: 300, pop: 0,  income: 15, color: PALETTE.slate },
  park:    { name: 'حديقة', icon: 'i-park',    cost: 80,  pop: 0,  income: 0,  color: PALETTE.teal },
  road:    { name: 'طريق',  icon: 'i-road',    cost: 20,  pop: 0,  income: 0,  color: PALETTE.road },
};
const ORDER = ['house', 'shop', 'office', 'factory', 'park', 'road'];

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* ---------- الحالة ---------- */
const state = {
  money: CONFIG.START_MONEY,
  population: 0,
  buildings: [],
  date: { m: 0, y: 2024 },
  mode: 'idle',          // idle | build | demolish
  selected: null,
  hinted: false,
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
function occupied(gx, gz) {
  return state.buildings.some((b) => b.x === gx && b.z === gz);
}

function placeBuilding(gx, gz, type) {
  const d = BUILDING_TYPES[type];
  if (!d) return false;
  if (occupied(gx, gz)) { toast('المكان ده فيه مبنى بالفعل'); return false; }
  if (state.money < d.cost) { toast('فلوسك مش كفاية'); return false; }

  state.money -= d.cost;
  const mesh = buildingMesh(type, gx, gz, roadNeighbors(gx, gz));
  mesh.position.set(gx - HALF, 0, gz - HALF);
  buildingGroup.add(mesh);
  if (type === 'road') roadKeys.add(cellKey(gx, gz));
  state.buildings.push({ x: gx, z: gz, type, mesh, income: d.income, pop: d.pop });
  state.population += d.pop;
  if (type === 'road' && !paintBatch) { refreshRoadsAround(gx, gz); syncTraffic(); rebuildLamps(); rebuildCurves(); }
  if (!paintBatch) rebuildGlowLayer();
  updateHUD();
  buzz(8);
  queueSave();
  return true;
}

function demolishAt(gx, gz) {
  const i = state.buildings.findIndex((b) => b.x === gx && b.z === gz);
  if (i === -1) { toast('مفيش مبنى هنا'); return false; }
  const b = state.buildings[i];
  const d = BUILDING_TYPES[b.type];

  buildingGroup.remove(b.mesh);
  b.mesh.traverse((child) => { if (child.geometry) child.geometry.dispose(); });

  state.money += Math.floor(d.cost / 2);
  state.population -= d.pop;
  state.buildings.splice(i, 1);
  if (b.type === 'road') { roadKeys.delete(cellKey(b.x, b.z)); refreshRoadsAround(b.x, b.z); }
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  updateHUD();
  buzz(12);
  toast('اتشال، ورجعلك نص تمنه');
  queueSave();
  return true;
}

/* ---------- الواجهة ---------- */
function updateHUD() {
  el.money.textContent = Math.floor(state.money);
  el.population.textContent = state.population;
  el.buildings.textContent = state.buildings.length;
  el.date.innerHTML = `${MONTHS[state.date.m]} <b class="num">${state.date.y}</b>`;
  refreshAffordability();
}

function refreshAffordability() {
  el.items.querySelectorAll('.build-item').forEach((item) => {
    const d = BUILDING_TYPES[item.dataset.type];
    item.classList.toggle('poor', state.money < d.cost);
  });
}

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
  } else if (!state.hinted) {
    state.hinted = true;
    toast('دوس على زرار البناء تحت، اختار مبنى، وبعدها دوس على الأرض', 2600);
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
      panBy(p.cx - pinch.cx, p.cy - pinch.cy);
    }
    pinch = p;
    return;
  }

  if (!drag) return;
  if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 8) drag.moved = true;

  // سحب الطريق: كل خلية بتعدي عليها الفينجر بتتحول لطريق
  if (drag.moved && state.mode === 'build' && state.selected === 'road') {
    if (state.money < BUILDING_TYPES.road.cost) { drag.moved = false; finishPaint(); toast('فلوسك مش كفاية'); return; }
    const cell = pickCell(e.clientX, e.clientY);
    if (cell) {
      const k = cell.gx + ',' + cell.gz;
      if (k !== drag.lastPaint) {
        drag.lastPaint = k;
        paintBatch = true;
        placeBuilding(cell.gx, cell.gz, 'road');
        flashCell(cell.gx, cell.gz);
      }
    }
    drag.lx = e.clientX;
    drag.ly = e.clientY;
    return;
  }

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

/* ---------- حفظ / تحميل ---------- */
let saveTimer = 0;
function queueSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveGame(false), 700);
}

function saveGame(announce = true) {
  const data = {
    v: 1,
    money: Math.floor(state.money),
    date: state.date,
    buildings: state.buildings.map((b) => ({ x: b.x, z: b.z, t: b.type })),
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
  roadKeys.clear();
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  state.population = 0;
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

  data.buildings.forEach((b) => {
    const d = BUILDING_TYPES[b.t];
    if (!d) return;
    if (b.x < 0 || b.z < 0 || b.x >= GRID || b.z >= GRID) return;
    const mesh = buildingMesh(b.t, b.x, b.z, roadNeighbors(b.x, b.z));
    mesh.position.set(b.x - HALF, 0, b.z - HALF);
    buildingGroup.add(mesh);
    if (b.t === 'road') roadKeys.add(cellKey(b.x, b.z));
    state.buildings.push({ x: b.x, z: b.z, type: b.t, mesh, income: d.income, pop: d.pop });
    state.population += d.pop;
  });

  state.buildings.forEach((b) => { if (b.type === 'road') rebuildRoad(b); });
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  updateHUD();
  if (announce) toast('اتحمّلت آخر لعبة محفوظة');
  return true;
}

function resetGame() {
  clearBuildings();
  cancelMode();
  state.money = CONFIG.START_MONEY;
  state.date = { m: 0, y: 2024 };
  try { localStorage.removeItem(CONFIG.SAVE_KEY); } catch (err) { /* ignore */ }
  updateHUD();
  toast('لعبة جديدة، ابدأ ابنِ');
}

/* ---------- الاقتصاد ---------- */
let monthTimer = 0;
function economyTick(dt) {
  monthTimer += dt;
  if (monthTimer < CONFIG.MONTH_MS) return;
  monthTimer = 0;
  const income = state.buildings.reduce((sum, b) => sum + (b.income || 0), 0);
  state.money += income;
  state.date.m += 1;
  if (state.date.m > 11) { state.date.m = 0; state.date.y += 1; }
  updateHUD();
  if (income > 0) toast(`+${income} دخل الشهر`, 1100);
}

/* ---------- الحلقة ---------- */
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(now - lastTime, 250);
  lastTime = now;
  if (!document.hidden) {
    economyTick(dt);
    updateTraffic(dt / 1000);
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
  updateHUD();
  syncSelectedUI();
  loadGame(false);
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
window.__metropolis = { state, placeBuilding, saveGame, loadGame, resetGame, setView, screenOf, syncTraffic, cars, renderer, scene, camera };
