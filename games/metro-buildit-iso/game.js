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
  VIEW_START: 11,
  VIEW_MIN: 7,
  VIEW_MAX: 26,
};

/* أنواع المباني — كل نوع له تكلفة ووظيفة في الاقتصاد */
const BUILDINGS = {
  res:     { art: 'house',    name: 'سكني',   cost: 120,  homes: 40, happyAdd: 1,  water: 1, power: 1, xp: 10 },
  comm:    { art: 'shop',     name: 'تجاري',  cost: 220,  jobs: 30,  happyAdd: 2,  water: 1, power: 1, xp: 12 },
  ind:     { art: 'factory',  name: 'صناعي',  cost: 180,  jobs: 45,  happyAdd: -1, water: 1, power: 2, xp: 12 },
  road:    { art: 'road',     name: 'طرق',    cost: 60,   happyAdd: 1, water: 0, power: 0, xp: 4 },
  park:    { art: 'park',     name: 'حدائق',  cost: 90,   happyAdd: 4, water: 1, power: 0, xp: 8 },
  service: { art: 'office',   name: 'خدمات',  cost: 300,  happyAdd: 6, water: 1, power: 2, xp: 20 },
  power:   { art: 'power',    name: 'كهرباء', full: 'محطة كهرباء', cost: 480, powerCap: 16, happyAdd: -1, water: 2, xp: 22, lvl: 2 },
  water:   { art: 'water',    name: 'مياه', full: 'برج مياه', cost: 420, waterCap: 34, power: 2, xp: 20, lvl: 2 },
  school:  { art: 'school',   name: 'مدرسة',  cost: 540, service: 'edu',    power: 2, water: 2, xp: 24, lvl: 3 },
  police:  { art: 'police',   name: 'شرطة',   cost: 500, service: 'safety', power: 2, water: 1, xp: 22, lvl: 3 },
  clinic:  { art: 'clinic',   name: 'مستشفى', cost: 660, service: 'health', power: 3, water: 3, xp: 28, lvl: 4 },
  landmark:{ art: 'landmark', name: 'معلم', full: 'معلم المدينة', cost: 1500, happyAdd: 12, power: 4, water: 3, xp: 70, lvl: 5, unique: true },
};

/* صينية البناء على صفحتين: أساسيات المدينة / شبكات وخدمات */
const TRAY_1 = ['res', 'comm', 'ind', 'road', 'park', 'service'];
const TRAY_2 = ['power', 'water', 'school', 'police', 'clinic', 'landmark'];

const BASE_POWER_CAP = 22;
const BASE_WATER_CAP = 52;
const SERVICE_NEED = { edu: 220, health: 320, safety: 260 };
const SERVICE_NAME = { edu: 'مدارس', health: 'مستشفيات', safety: 'شرطة' };

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* ---------- الحالة ---------- */
const state = {
  level: 1, xp: 0,
  pop: 0, happy: 50,
  coins: 500, cash: 10,
  power: 0, powerCap: 18,
  store: 0, storeCap: 90,
  water: 0, waterCap: 46,
  selectedBuild: 'res',
  buildings: [],
  date: { m: 0, y: 2024 },
  claimed: [],
  monthIncome: 0,
  monthPop: 0,
  lastReport: null,
  lastSeason: null,
  lastEventAt: -99,
  eventOpen: false,
};

const GRID = CONFIG.GRID;
const HALF = (GRID - 1) / 2;   // 15.5

/* ---------- الصوت ---------- */
const SND = (function () {
  let ac = null, on = true;
  try { const p = localStorage.getItem('metropol.snd'); if (p === '0') on = false; } catch (e) { }
  function ctx() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) { } }
    return ac;
  }
  function tone(f, t0, dur, type, vol, to) {
    const a = ctx(); if (!a || !on) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
  }
  function knock(vol, hz) {
    const a = ctx(); if (!a || !on) return;
    const n = Math.floor(a.sampleRate * 0.09), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz || 900;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start();
  }
  return {
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem('metropol.snd', on ? '1' : '0'); } catch (e) { } if (on) tone(660, 0, 0.08, 'sine', 0.05); return on; },
    unlock() { ctx(); },
    tap() { tone(620, 0, 0.04, 'sine', 0.03, 520); },
    place() { knock(0.22, 800); tone(330, 0.02, 0.12, 'triangle', 0.05, 392); },
    up() { tone(392, 0, 0.1, 'triangle', 0.05, 523); tone(659, 0.08, 0.14, 'triangle', 0.04); },
    demolish() { knock(0.3, 500); tone(220, 0.02, 0.16, 'sawtooth', 0.035, 140); },
    err() { tone(200, 0, 0.14, 'square', 0.035, 150); },
    coin() { tone(1046, 0, 0.05, 'sine', 0.03); tone(1568, 0.045, 0.07, 'sine', 0.022); },
    level() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.16, 'triangle', 0.045)); },
    month() { tone(880, 0, 0.06, 'sine', 0.02); tone(1174, 0.06, 0.08, 'sine', 0.016); },
    quest() { [659, 880, 1174].forEach((f, i) => tone(f, i * 0.07, 0.12, 'triangle', 0.04)); }
  };
})();
document.addEventListener('pointerdown', () => SND.unlock(), { once: true });

/* ---------- عناصر الصفحة ---------- */
const $ = (id) => document.getElementById(id);
const AR_D = ['\u0660', '\u0661', '\u0662', '\u0663', '\u0664', '\u0665', '\u0666', '\u0667', '\u0668', '\u0669'];
const AD = v => String(v).replace(/[0-9]/g, d => AR_D[+d]);
function adText(root) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const list = []; let n;
  while ((n = w.nextNode())) if (/[0-9]/.test(n.nodeValue)) list.push(n);
  for (const t of list) t.nodeValue = AD(t.nodeValue);
}
const el = {
  toast: $('toast'),
  loading: $('loading-screen'),
};

/* ---------- أهداف المدينة ---------- */
const QUESTS = [
  { id: 'house12', ar: 'وصّل المنازل السكنية لـ١٢', need: 12, of: 'res', reward: 300 },
  { id: 'road14', ar: 'ارسم ١٤ بلاطة طرق', need: 14, of: 'road', reward: 220 },
  { id: 'shop4', ar: 'افتح ٤ متاجر تجارية', need: 4, of: 'comm', reward: 280 },
  { id: 'park4', ar: 'اعمل ٤ حدائق', need: 4, of: 'park', reward: 260 },
  { id: 'happy75', ar: 'خلّي رضا السكان ٧٥٪', need: 75, of: 'happy', reward: 450 },
  { id: 'pop600', ar: 'وصّل السكان لـ٦٠٠', need: 600, of: 'pop', reward: 520 },
  { id: 'lvl3', ar: 'ارفع مستوى المدينة لـ٣', need: 3, of: 'level', reward: 600 },
  { id: 'power1', ar: 'ابنِ محطة كهرباء', need: 1, of: 'power', reward: 400 },
  { id: 'water1', ar: 'ابنِ برج مياه', need: 1, of: 'water', reward: 360 },
  { id: 'school1', ar: 'افتح أول مدرسة', need: 1, of: 'school', reward: 420 },
  { id: 'clinic1', ar: 'افتح مستشفى', need: 1, of: 'clinic', reward: 520 },
  { id: 'jobs200', ar: 'وصّل الوظائف لـ٢٠٠', need: 200, of: 'jobs', reward: 500 },
  { id: 'happy85', ar: 'رضا السكان ٨٥٪', need: 85, of: 'happy', reward: 700 },
  { id: 'pop1500', ar: 'وصّل السكان لـ١٥٠٠', need: 1500, of: 'pop', reward: 900 },
  { id: 'lvl5', ar: 'المدينة توصل مستوى ٥', need: 5, of: 'level', reward: 1200 }
];
function questValue(q) {
  if (q.of === 'happy') return Math.floor(state.happy);
  if (q.of === 'pop') return Math.floor(state.pop);
  if (q.of === 'level') return state.level;
  if (q.of === 'jobs') return Math.floor((STATS && STATS.jobs) || 0);
  return state.buildings.filter(b => b.type === q.of).length;
}
function questDone(q) { return questValue(q) >= q.need; }
function questOpen() { return QUESTS.filter(q => !state.claimed.includes(q.id)); }

/* ---------- الفصول: كل موسم بيغيّر الطلب والدخل ---------- */
const SEASONS = [
  { key: 'winter', name: 'شتا',  months: [11, 0, 1],  power: 1.28, water: 0.86, income: 0.96, ic: 'ic-snow' },
  { key: 'spring', name: 'ربيع', months: [2, 3, 4],   power: 1.00, water: 1.00, income: 1.00, ic: 'ic-tree' },
  { key: 'summer', name: 'صيف',  months: [5, 6, 7],   power: 1.18, water: 1.34, income: 1.04, ic: 'ic-flame' },
  { key: 'autumn', name: 'خريف', months: [8, 9, 10],  power: 0.96, water: 0.94, income: 1.08, ic: 'ic-leaf' }
];
function seasonNow() {
  for (const s of SEASONS) if (s.months.indexOf(state.date.m) >= 0) return s;
  return SEASONS[1];
}

/* ---------- إحصاء المدينة: كل رقم في اللعبة بيتحسب من المباني ---------- */
let STATS = null;

/* المبنى بيتخدم لو جنبه طريق (فوق/تحت/يمين/شمال) */
function hasRoad(gx, gz) {
  return isRoad(gx + 1, gz) || isRoad(gx - 1, gz) || isRoad(gx, gz + 1) || isRoad(gx, gz - 1);
}

function recalc() {
  const s = {
    homes: 0, jobs: 0, roads: 0, total: 0, offRoad: 0,
    count: {}, service: { edu: 0, health: 0, safety: 0 },
    rawPower: 0, rawWater: 0, capPower: BASE_POWER_CAP, capWater: BASE_WATER_CAP,
  };
  for (const b of state.buildings) {
    const d = BUILDINGS[b.type];
    if (!d) continue;
    s.total++;
    if (b.type === 'road') { s.roads++; continue; }
    s.count[b.type] = (s.count[b.type] || 0) + 1;
    const lv = b.lv || 1;
    const lvF = 1 + (lv - 1) * 0.55;
    const access = hasRoad(b.x, b.z);
    if (!access) s.offRoad++;
    const accF = access ? 1 : 0.4;
    if (d.homes) s.homes += d.homes * lvF * accF;
    if (d.jobs) s.jobs += d.jobs * lvF * accF;
    if (d.service) s.service[d.service] += lv;
    s.rawPower += (d.power || 0) * lvF;
    s.rawWater += (d.water || 0) * lvF;
    s.capPower += (d.powerCap || 0) + (lv - 1) * 8;
    s.capWater += (d.waterCap || 0) + (lv - 1) * 16;
  }

  const sea = seasonNow();
  s.season = sea;
  s.powerDemand = Math.round(s.rawPower * sea.power);
  s.waterDemand = Math.round(s.rawWater * sea.water);
  s.powerGap = Math.max(0, s.powerDemand - s.capPower);
  s.waterGap = Math.max(0, s.waterDemand - s.capWater);
  s.powerShort = s.powerDemand > 0 ? Math.min(1, s.powerGap / Math.max(1, s.powerDemand)) : 0;
  s.waterShort = s.waterDemand > 0 ? Math.min(1, s.waterGap / Math.max(1, s.waterDemand)) : 0;

  s.need = {};
  s.cov = {};
  for (const k in SERVICE_NEED) {
    const need = Math.floor(state.pop / SERVICE_NEED[k]);
    s.need[k] = need;
    s.cov[k] = need <= 0 ? 1 : Math.min(1, s.service[k] / need);
  }
  s.serviceAvg = (s.cov.edu + s.cov.health + s.cov.safety) / 3;

  s.workers = state.pop * 0.45;
  s.unemployment = s.workers > 1 ? Math.max(0, (s.workers - s.jobs) / s.workers) : 0;
  const jobsPop = s.jobs / 0.45;
  s.popTarget = Math.min(s.homes, jobsPop) * clamp(0.45 + state.happy / 150, 0.3, 0.96);

  state.power = s.powerDemand;
  state.powerCap = s.capPower;
  state.water = s.waterDemand;
  state.waterCap = s.capWater;
  state.storeCap = 90 + (s.count.comm || 0) * 20;
  STATS = s;
  return s;
}

/* هدف الرضا: حدائق وخدمات ترفعه، مصانع وزحمة ونقص موارد ينزّلوه */
function happyTarget() {
  const s = STATS || recalc();
  let t = 50;
  t += (s.count.park || 0) * 4.5;
  t += (s.count.service || 0) * 4;
  t += (s.count.comm || 0) * 1.2;
  t -= (s.count.ind || 0) * 4;
  t -= (s.count.res || 0) * 0.7;
  t -= s.offRoad * 3;
  for (const b of state.buildings) {
    if (b.type !== 'res') continue;
    for (const o of state.buildings) {
      const d = Math.abs(o.x - b.x) + Math.abs(o.z - b.z);
      if (d > 2) continue;
      if (o.type === 'park') t += 2.2;
      else if (o.type === 'ind') t -= 1.8;
    }
  }
  t += (s.cov.edu - 1) * 8 + (s.cov.health - 1) * 9 + (s.cov.safety - 1) * 6;
  t -= s.powerShort * 26 + s.waterShort * 22;
  t -= s.unemployment * 30;
  if ((s.count.landmark || 0) > 0) t += 6;
  return clamp(t, 5, 100);
}

function incomeMult() { return 0.45 + state.happy / 90; }

/* دخل المدينة في الثانية: مباني موصولة بالطرق، معدّل بالرضا والموسم والخدمات */
function incomeRate() {
  const s = STATS || recalc();
  let base = 0;
  for (const b of state.buildings) {
    if (b.type !== 'res' && b.type !== 'comm' && b.type !== 'ind') continue;
    const lv = b.lv || 1;
    base += 3 * lv * (hasRoad(b.x, b.z) ? 1 : 0.3);
  }
  const tax = incomeMult();
  const season = s.season.income;
  const shortage = (1 - 0.45 * s.powerShort) * (1 - 0.4 * s.waterShort);
  const service = 0.7 + 0.3 * s.serviceAvg;
  return base * tax * season * shortage * service;
}

/* ---------- التنبيهات: اللي المدينة ناقصها دلوقتي ---------- */
function cityAlerts() {
  const s = STATS || recalc();
  const out = [];
  if (s.powerGap > 0) out.push({ k: 'power', ic: 'ic-energy', t: 'نقص كهرباء', d: `الطلب ${AD(s.powerDemand)} والطاقة ${AD(s.capPower)} — ابنِ محطة كهرباء` });
  if (s.waterGap > 0) out.push({ k: 'water', ic: 'ic-fuel', t: 'نقص مياه', d: `الطلب ${AD(s.waterDemand)} والمخزون ${AD(s.capWater)} — ابنِ برج مياه` });
  if (s.unemployment > 0.18) out.push({ k: 'jobs', ic: 'ic-people', t: 'بطالة', d: `${AD(Math.round(s.unemployment * 100))}٪ من القادرين على العمل من غير وظيفة — ابنِ تجاري أو صناعي` });
  if (s.homes < s.pop + 20) out.push({ k: 'homes', ic: 'ic-house', t: 'مساكن مش كفاية', d: 'السكان أكتر من المساكن المتاحة — ابنِ سكني' });
  if (s.cov.edu < 1) out.push({ k: 'edu', ic: 'ic-book', t: 'نقص مدارس', d: `محتاج ${AD(s.need.edu)} مدرسة للسكان الحاليين` });
  if (s.cov.health < 1) out.push({ k: 'health', ic: 'ic-shield', t: 'نقص مستشفيات', d: `محتاج ${AD(s.need.health)} مستشفى للسكان الحاليين` });
  if (s.cov.safety < 1) out.push({ k: 'safety', ic: 'ic-lock', t: 'نقص شرطة', d: `محتاج ${AD(s.need.safety)} مركز شرطة` });
  if (s.offRoad > 0) out.push({ k: 'road', ic: 'ic-road', t: 'مباني من غير طريق', d: `${AD(s.offRoad)} مبنى مش جنبه طريق — دخله ضعيف` });
  return out;
}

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
const anims = [];
function popIn(mesh) {
  const full = mesh.scale.y;
  mesh.scale.y = 0.02;
  anims.push({ mesh, full, t: 0, dur: 420 });
}
function stepAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    const p = Math.min(1, a.t / a.dur);
    const c1 = 1.70158, c3 = c1 + 1;
    const e = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    a.mesh.scale.y = a.full * Math.max(0.02, e);
    if (p >= 1) { a.mesh.scale.y = a.full; anims.splice(i, 1); }
  }
}

function addBuilding(gx, gz, key, lv, animate){
  const d = BUILDINGS[key];
  const mesh = buildingMesh(d.art, gx, gz, roadNeighbors(gx, gz));
  mesh.position.set(gx - HALF, 0, gz - HALF);
  mesh.scale.y = LEVEL_SCALE[lv - 1] || 1;
  if (animate) popIn(mesh);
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

/* ---------- اقتصاد المدينة: بناء / ترقية / هدم ---------- */
/* الهدم بيرجّع نص التمن، والبناء محتاج طريق جنبه عشان يشتغل بكامل قوته. */
const DEMOLISH = { ic: '', name: 'هدم', cost: 0 };

function isUnlocked(key) {
  const d = BUILDINGS[key];
  return !d || !d.lvl || state.level >= d.lvl;
}

function demolishAt(gx, gz) {
  const b = cellAt(gx, gz);
  if (!b) { toast('دوس على مبنى عشان تشيله'); SND.err(); return; }
  const d = BUILDINGS[b.type];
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
  state.coins += refund;
  updateHUD();
  state.pop = Math.min(state.pop, Math.max(0, STATS.homes));
  updateHUD();
  queueSave();
  SND.demolish(); buzz(14);
  toast(`اتشال ${d.full || d.name} · رجعلك ${AD(refund)} عملة`);
}

function buildAt(gx, gz) {
  const trayBox = document.getElementById('buildTray');
  if (trayBox.classList.contains('collapsed')) { toast('اضغط على الخوذة لفتح صينية البناء'); return; }
  if (state.selectedBuild === 'demolish') { demolishAt(gx, gz); return; }
  const key = state.selectedBuild;
  const d = BUILDINGS[key];
  if (!d) return;
  if (!isUnlocked(key)) { toast(`«${d.full || d.name}» بيتفتح عند مستوى ${AD(d.lvl)}`); SND.err(); return; }

  const b = cellAt(gx, gz);
  if (!b) {
    if (d.unique && state.buildings.some(x => x.type === key)) { toast('معلم المدينة واحد بس في المدينة'); SND.err(); return; }
    if (state.coins < d.cost) { toast('العملات مش كفاية — محتاج ' + AD(d.cost)); SND.err(); return; }
    state.coins -= d.cost;
    addBuilding(gx, gz, key, 1, true);
    if (key === 'road') afterRoadChange(); else rebuildGlowLayer();
    state.store = clamp(state.store + 3, 0, state.storeCap);
    addXP(d.xp);
    SND.place(); buzz(10);
    updateHUD();
    if (key !== 'road' && !hasRoad(gx, gz)) {
      toast(`${d.full || d.name} اتحط، بس مفيش طريق جنبه — دخله هيبقى ضعيف`, 2400);
    } else {
      toast(`تم بناء ${d.full || d.name} · رضا السكان ${AD(Math.floor(happyTarget()))}%`);
    }
  } else {
    const lv = b.lv || 1;
    if (lv >= 3) { toast('المبنى في أقصى مستوى'); SND.err(); return; }
    const cost = 100 * lv;
    if (state.coins < cost) { toast(`محتاج ${AD(cost)} عملة للترقية`); SND.err(); return; }
    state.coins -= cost;
    b.lv = lv + 1;
    b.mesh.scale.y = LEVEL_SCALE[b.lv - 1];
    popIn(b.mesh);
    SND.up(); buzz(12);
    addXP(8);
    updateHUD();
    const extra = b.type === 'power' ? ' · طاقة +٨' : b.type === 'water' ? ' · مياه +١٦' : '';
    toast(`المبنى بقى مستوى ${AD(b.lv)}${extra}`);
  }
  updateHUD();
  queueSave();
  buzz(8);
}

function paintRoad(gx, gz) {
  if (occupied(gx, gz)) return;
  const d = BUILDINGS.road;
  if (state.coins < d.cost) { toast('العملات غير كافية!'); return; }
  state.coins -= d.cost;
  addBuilding(gx, gz, 'road', 1);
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
    SND.level(); buzz(24);
    toast(`مبروك! المدينة وصلت مستوى ${state.level} (+100 عملة)`);
  }
  updateHUD();
}

function formatNum(n){ return AD(Math.floor(n).toLocaleString('en-US').replace(/,/g, ' ')); }

/* ---------- HUD ---------- */
function setCap(id, v) {
  const e = document.getElementById(id);
  if (e) e.textContent = AD(v);
}
let RECALCING = false;
function updateHUD() {
  if (!RECALCING) { RECALCING = true; try { recalc(); } finally { RECALCING = false; } }
  const s = STATS;
  document.getElementById('lvlBadge').textContent = AD(state.level);
  document.getElementById('popNum').textContent = formatNum(state.pop);
  document.getElementById('happyNum').textContent = AD(Math.floor(state.happy)) + '%';
  document.getElementById('coinVal').textContent = formatNum(state.coins);
  document.getElementById('cashVal').textContent = AD(Math.floor(state.cash));
  document.getElementById('powerVal').textContent = AD(Math.floor(state.power));
  document.getElementById('storeVal').textContent = AD(Math.floor(state.store));
  document.getElementById('waterVal').textContent = AD(Math.floor(state.water));
  setCap('powerCap', state.powerCap);
  setCap('storeCap', state.storeCap);
  setCap('waterCap', state.waterCap);

  const happyEl = document.getElementById('happyNum');
  if (happyEl) happyEl.classList.toggle('low', state.happy < 40);
  const pv = document.getElementById('powerVal');
  const wv = document.getElementById('waterVal');
  if (pv) pv.classList.toggle('low', s.powerGap > 0);
  if (wv) wv.classList.toggle('low', s.waterGap > 0);

  const dc = document.getElementById('dateChip');
  if (dc) dc.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#${s.season.ic}"/></svg>` +
    `<span>${s.season.name} · ${MONTHS[state.date.m]} <b>${AD(state.date.y)}</b></span>`;

  const chip = document.getElementById('alertChip');
  if (chip) {
    const n = cityAlerts().length;
    chip.hidden = n === 0;
    if (n) chip.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-question"/></svg><span>${AD(n)} تنبيه</span>`;
  }
  syncTray();
}

let toastTimer = 0;
function toast(msg, ms = 1800){
  const t = document.getElementById('toast');
  t.textContent = AD(msg);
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

let viewTarget = CONFIG.VIEW_START;
function setView(size, instant){
  viewTarget = Math.max(CONFIG.VIEW_MIN, Math.min(CONFIG.VIEW_MAX, size));
  if (instant) { viewSize = viewTarget; applyFrustum(); }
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
      onMonth();
    }
    updateTraffic(dt / 1000);
    stepAnims(dt);
    if (Math.abs(viewSize - viewTarget) > 0.02) {
      viewSize += (viewTarget - viewSize) * Math.min(1, dt / 140);
      applyFrustum();
    }
    renderer.render(scene, camera);
  }
}

/* ---------- صينية البناء والخوذة ---------- */
const ICON_OF = {
  res: 'ic-house', comm: 'ic-shop', ind: 'ic-factory', road: 'ic-road', park: 'ic-tree', service: 'ic-service',
  power: 'ic-energy', water: 'ic-fuel', school: 'ic-book', police: 'ic-lock', clinic: 'ic-shield', landmark: 'ic-star'
};
const trayEl = document.getElementById('buildTray');
const hardhat = document.getElementById('btnHardhat');

function buildTray() {
  [['1', TRAY_1], ['2', TRAY_2]].forEach(([p, list]) => {
    const box = document.getElementById('trayPage' + p);
    if (!box) return;
    box.innerHTML = '';
    list.forEach((key) => {
      const d = BUILDINGS[key];
      const b = document.createElement('button');
      b.className = 'build-item';
      b.dataset.build = key;
      b.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#${ICON_OF[key]}"/></svg>` +
        `<small>${d.name}</small><span class="price">${AD(d.cost)}</span>` +
        `<span class="lock"></span>`;
      box.appendChild(b);
    });
  });
}

function syncTray() {
  document.querySelectorAll('#buildTray .build-item[data-build]').forEach((el) => {
    const key = el.dataset.build;
    if (key === 'demolish') return;
    const d = BUILDINGS[key];
    if (!d) return;
    const locked = !isUnlocked(key);
    el.classList.toggle('locked', locked);
    el.classList.toggle('active', state.selectedBuild === key);
    el.classList.toggle('poor', !locked && state.coins < d.cost);
    const lock = el.querySelector('.lock');
    if (lock) lock.textContent = locked ? AD(d.lvl) : '';
  });
}

function setTrayPage(p) {
  document.querySelectorAll('.tray-tab').forEach((t) => t.classList.toggle('active', t.dataset.tray === p));
  const p1 = document.getElementById('trayPage1');
  const p2 = document.getElementById('trayPage2');
  if (p1) p1.hidden = p !== '1';
  if (p2) p2.hidden = p !== '2';
}

function selectBuild(key) {
  state.selectedBuild = key;
  syncTray();
  SND.tap();
  if (key === 'demolish') { toast('دوس على المبنى اللي عايز تشيله ويرجعلك نص تمنه'); return; }
  const d = BUILDINGS[key];
  toast(`اختر مكان على الأرض: ${d.full || d.name} (${AD(d.cost)} عملة)`);
}

trayEl.addEventListener('click', (e) => {
  const tab = e.target.closest('.tray-tab');
  if (tab) { setTrayPage(tab.dataset.tray); SND.tap(); return; }
  const btn = e.target.closest('.build-item');
  if (!btn) return;
  const key = btn.dataset.build;
  if (key === 'demolish') { selectBuild('demolish'); return; }
  if (!isUnlocked(key)) {
    toast(`«${BUILDINGS[key].full || BUILDINGS[key].name}» بيتفتح عند مستوى ${AD(BUILDINGS[key].lvl)}`);
    SND.err();
    return;
  }
  selectBuild(key);
});

hardhat.addEventListener('click', () => {
  const open = trayEl.classList.toggle('collapsed');
  document.body.classList.toggle('tray-open', !open);
  hardhat.classList.toggle('open', !open);
  toast(!open ? 'اختر نوع المبنى ثم اضغط على الأرض' : 'تم إغلاق صينية البناء');
});

buildTray();
setTrayPage('1');

/* ---------- النوافذ ---------- */
const overlay = document.getElementById('overlay');
function syncModalScroll(){
  const modal = document.querySelector('.modal');
  const body = document.getElementById('modalBody');
  if (!modal || !body) return;
  const more = body.scrollHeight - body.clientHeight - body.scrollTop > 6;
  modal.classList.toggle('scrollable', more);
}
function openModal(title, html){
  document.getElementById('modalTitle').textContent = AD(title);
  const body = document.getElementById('modalBody');
  body.innerHTML = html;
  adText(body);
  overlay.classList.add('show');
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  appEl.scrollTop = 0;
  body.scrollTop = 0;
  requestAnimationFrame(syncModalScroll);
}
document.getElementById('modalBody').addEventListener('scroll', syncModalScroll, { passive: true });
function closeModal(){
  overlay.classList.remove('show');
  if (evHandler) { document.getElementById('modalBody').removeEventListener('click', evHandler); evHandler = null; }
  state.eventOpen = false;
}
document.getElementById('modalClose').addEventListener('click', closeModal);
overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

/* ---------- أحداث المدينة: قرارات بتغيّر المدينة ---------- */
const EVENTS = [
  {
    id: 'storm', t: 'عاصفة قوية', b: 'رياح شديدة كسرت أعمدة نور وأسقف في المدينة. السكان مستنيين قرارك.',
    o: [{ label: 'إصلاح فوري', cost: 200, happy: 4, xp: 12 }, { label: 'نستنى لما تعدي', happy: -7, xp: 0 }]
  },
  {
    id: 'investors', t: 'وفد مستثمرين', b: 'وفد عايز يفتح مصانع جديدة، بس طالب تخفيض في الضرايب سنتين.',
    o: [{ label: 'نوافق', cost: 260, happy: 2, xp: 20 }, { label: 'نرفض', happy: 0, xp: 4 }]
  },
  {
    id: 'festival', t: 'مهرجان المدينة', b: 'اقتراح إن المدينة تعمل مهرجان في الحدائق الشهر ده.',
    o: [{ label: 'اعمله', cost: 150, happy: 9, xp: 14 }, { label: 'مش وقته', happy: -3, xp: 0 }]
  },
  {
    id: 'complaint', t: 'شكوى من الزحمة', b: 'سكان الشارع الرئيسي بيشتكوا من الزحمة والعربيات واقفة طول اليوم.',
    o: [{ label: 'ابنِ مخرج جديد', cost: 220, happy: 6, xp: 10 }, { label: 'نتجاهل', happy: -5, xp: 0 }]
  },
  {
    id: 'leak', t: 'تسريب في الشبكة', b: 'في تسريب في ماسورة مياه رئيسية بيسرّب مياه طول الليل.',
    o: [{ label: 'صلّحه حالاً', cost: 180, happy: 3, xp: 8 }, { label: 'نسيبه', happy: -4, xp: 0 }]
  }
];

let evHandler = null;
function openEvent(ev) {
  if (state.eventOpen) return;
  state.eventOpen = true;
  const opts = ev.o.map((o, i) => {
    const cost = o.cost || 0;
    const can = state.coins >= cost;
    return `<button class="sim-btn ${i === 0 ? 'gold' : ''}" data-ev="${i}" ${can ? '' : 'disabled'}>` +
      `${o.label}${cost ? ` · ${AD(cost)} عملة` : ''}</button>`;
  }).join('');
  openModal(ev.t, `<p class="ev-body">${ev.b}</p><div class="ev-opts">${opts}</div>`);
  const body = document.getElementById('modalBody');
  evHandler = (e) => {
    const b = e.target.closest('[data-ev]');
    if (!b) return;
    const o = ev.o[+b.dataset.ev];
    if (o.cost && state.coins < o.cost) return;
    if (o.cost) state.coins -= o.cost;
    state.happy = clamp(state.happy + (o.happy || 0), 5, 100);
    if (o.xp) addXP(o.xp);
    body.removeEventListener('click', evHandler);
    evHandler = null;
    state.eventOpen = false;
    closeModal();
    updateHUD(); queueSave();
    SND.quest(); buzz(16);
    toast(`قرار: ${o.label}`);
  };
  body.addEventListener('click', evHandler);
}

function maybeEvent() {
  const stamp = state.date.y * 12 + state.date.m;
  if (stamp % 4 !== 0) return;
  if (stamp - state.lastEventAt < 3) return;
  state.lastEventAt = stamp;
  const ev = EVENTS[Math.floor(stamp / 4) % EVENTS.length];
  setTimeout(() => openEvent(ev), 700);
}

/* ---------- نظرة عامة / تنبيهات / تقرير ---------- */
function openCityOverview() {
  const s = STATS || recalc();
  const pct = (v) => AD(Math.round(v * 100)) + '٪';
  const rows = [
    ['السكان', formatNum(state.pop), `${AD(Math.round(s.homes))} مسكن`],
    ['الوظائف', AD(Math.round(s.jobs)), s.unemployment > 0.02 ? `بطالة ${pct(s.unemployment)}` : 'كل الناس شغالة'],
    ['الرضا', AD(Math.floor(state.happy)) + '٪', ''],
    ['الكهرباء', `${AD(s.powerDemand)} / ${AD(s.capPower)}`, s.powerGap ? 'ناقصة' : 'مستقرة'],
    ['المياه', `${AD(s.waterDemand)} / ${AD(s.capWater)}`, s.waterGap ? 'ناقصة' : 'مستقرة'],
    ['مدارس', `${AD(s.service.edu)} / ${AD(s.need.edu)}`, ''],
    ['مستشفيات', `${AD(s.service.health)} / ${AD(s.need.health)}`, ''],
    ['شرطة', `${AD(s.service.safety)} / ${AD(s.need.safety)}`, ''],
    ['المباني', AD(s.total), `${AD(s.roads)} بلاطة طريق`],
    ['من غير طريق', AD(s.offRoad), s.offRoad ? 'دخلهم ضعيف' : 'كله موصول'],
    ['دخل الشهر', formatNum(state.monthIncome), `${AD(Math.round(incomeRate()))} في الثانية`],
    ['الموسم', s.season.name, '']
  ];
  openModal('نظرة عامة على المدينة', '<div class="stat-grid">' + rows.map((r) =>
    `<div class="stat-cell"><span class="k">${r[0]}</span><span class="v">${r[1]}</span>` +
    `${r[2] ? `<span class="h">${r[2]}</span>` : ''}</div>`).join('') + '</div>');
}

function openAlerts() {
  const list = cityAlerts();
  if (!list.length) {
    openModal('التنبيهات', '<div class="opt-row"><div>مفيش تنبيهات — المدينة ماشية تمام.</div></div>');
    return;
  }
  openModal('التنبيهات · ' + AD(list.length), list.map((a) =>
    `<div class="alert-row"><span class="a-ic"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#${a.ic}"/></svg></span>` +
    `<div class="a-tx"><b>${a.t}</b><p>${a.d}</p></div></div>`).join(''));
}

function openReport() {
  const s = STATS || recalc();
  const r = state.lastReport;
  const rows = [
    ['دخل الشهر الجاري', formatNum(state.monthIncome)],
    ['معدل الدخل', AD(Math.round(incomeRate())) + ' في الثانية'],
    ['السكان', formatNum(state.pop)],
    ['الرضا', AD(Math.floor(state.happy)) + '٪'],
    ['مباني من غير طريق', AD(s.offRoad)]
  ];
  let html = `<div class="rep-head">${MONTHS[state.date.m]} ${AD(state.date.y)} · ${s.season.name}</div>` +
    '<div class="stat-grid">' + rows.map((x) => `<div class="stat-cell"><span class="k">${x[0]}</span><span class="v">${x[1]}</span></div>`).join('') + '</div>';
  if (r) {
    html += `<div class="rep-head small">تقرير ${MONTHS[r.m]} ${AD(r.y)}</div>` +
      `<div class="opt-row"><span>الدخل</span><b>${formatNum(r.income)}</b></div>` +
      `<div class="opt-row"><span>تغيّر السكان</span><b>${r.popDelta >= 0 ? '+' : '−'}${AD(Math.abs(r.popDelta))}</b></div>` +
      `<div class="opt-row"><span>الرضا وقتها</span><b>${AD(r.happy)}٪</b></div>` +
      `<div class="opt-row"><span>تنبيهات وقتها</span><b>${AD(r.alerts)}</b></div>`;
  } else {
    html += '<div class="opt-row"><div>أول تقرير هيظهر بعد ما يخلص الشهر.</div></div>';
  }
  openModal('التقويم والتقرير', html);
}

document.querySelectorAll('.cyber-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.dataset.social;
    if (k === 'city') { openCityOverview(); return; }
    if (k === 'tasks') { openQuests(); return; }
    const map = {
      road:   ['تخطيط الطرق', 'اختار «طرق» من صينية البناء واسحب على الأرض لرسم طريق. أي مبنى جنبه طريق دخله كامل، واللي من غير طريق دخله ضعيف.'],
      chat:   ['المحادثة العامة', `أهلاً بك أيها العمدة! المدينة فيها ${formatNum(state.pop)} ساكن ورضاهم ${AD(Math.floor(state.happy))}٪.`],
      star:   ['التقييم والنجوم', `سكان المدينة راضون بنسبة ${AD(Math.floor(state.happy))}٪ · ${AD(cityAlerts().length)} تنبيه مفتوح`],
      book:   ['دليل العمدة', '١) ارسم طرق. ٢) ابنِ سكني جنب الطريق. ٣) افتح تجاري وصناعي عشان الوظائف. ٤) راقب الكهرباء والمياه وابنِ محطة وبرج مياه قبل ما ينقصوا. ٥) الخدمات (مدارس، مستشفيات، شرطة) بترفع الرضا.'],
      people: ['الأندية', 'لا توجد أندية نشطة. أنشئ ناديك وادعُ أصدقاءك.']
    };
    const [title, body] = map[k] || ['قائمة', ''];
    openModal(title, `<div class="opt-row"><div>${body}</div></div>`);
  });
});

function openQuests() {
  const rows = QUESTS.map(q => {
    const v = questValue(q), done = v >= q.need, got = state.claimed.includes(q.id);
    const pct = Math.min(100, Math.round(v / q.need * 100));
    return `<div style="background:rgba(255,255,255,.05);border:1px solid rgba(100,181,246,.25);border-radius:10px;padding:5px 7px;display:flex;flex-direction:column;gap:3px">
      <div style="display:flex;justify-content:space-between;gap:6px;font-size:10.5px;font-weight:800;line-height:1.3"><span>${q.ar}</span>
      <span style="color:#90caf9;unicode-bidi:isolate">${AD(Math.min(v, q.need))}/${AD(q.need)}</span></div>
      <div style="height:4px;border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden"><i style="display:block;height:100%;width:${pct}%;background:${got ? '#66bb6a' : done ? '#ffd54f' : '#29b6f6'}"></i></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span style="font-size:9.5px;color:#90caf9">${AD(q.reward)} عملة</span>
        ${got ? '<span class="sim-btn green" style="opacity:.65;padding:2px 9px;font-size:9.5px;line-height:1.5">تم</span>'
      : `<button class="sim-btn ${done ? 'gold' : ''}" style="padding:2px 9px;font-size:9.5px;line-height:1.5" data-quest="${q.id}" ${done ? '' : 'disabled'}>${done ? 'استلام' : 'لسه'}</button>`}
      </div></div>`;
  }).join('');
  const open = questOpen().length, ready = questOpen().filter(questDone).length;
  openModal('مهام المدينة · جاهز ' + ready + '/' + open, `<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">` + rows + `</div>`);
}
document.getElementById('btnClip').addEventListener('click', openQuests);
document.getElementById('modalBody').addEventListener('click', (e) => {
  const b = e.target.closest('[data-quest]'); if (!b) return;
  const q = QUESTS.find(x => x.id === b.dataset.quest);
  if (!q || !questDone(q) || state.claimed.includes(q.id)) return;
  state.claimed.push(q.id);
  state.coins += q.reward;
  addXP(15);
  updateHUD(); queueSave();
  SND.quest(); buzz(18);
  toast(`مهمة خلصت: ${q.ar} (+${q.reward} عملة)`);
  openQuests();
});
function claimReward(v){ state.coins += v; updateHUD(); closeModal(); toast(`حصلت على ${v} عملة!`); }

document.getElementById('btnAddCoin').addEventListener('click', () => { state.coins += 1000; updateHUD(); toast('+1000 عملة'); });
document.getElementById('btnAddCash').addEventListener('click', () => { state.cash += 50; updateHUD(); toast('+50 كاش'); });
document.getElementById('btnPct').addEventListener('click', () => {
  openModal('العرض الخاص', `<div class="opt-row"><span>مضاعفة الإنتاج لمدة ساعة</span>
    <button class="sim-btn gold" onclick="state.cash+=20;updateHUD();closeModal();toast('تم تفعيل العرض!')">تفعيل</button></div>`);
});
document.getElementById('btnGear').addEventListener('click', () => {
  openModal('الإعدادات', `
    <div class="opt-row"><span>المؤثرات الصوتية</span>
      <button class="sim-btn ${SND.on ? 'green' : ''}" id="sndToggle">${SND.on ? 'مفعلة' : 'مقفولة'}</button></div>
    <div class="opt-row"><span>إعادة تعيين المدينة</span>
      <button class="sim-btn" style="background:#c62828" onclick="resetCity()">إعادة</button></div>
  `);
});
document.getElementById('modalBody').addEventListener('click', (e) => {
  if (!e.target.closest('#sndToggle')) return;
  const on = SND.toggle();
  e.target.textContent = on ? 'مفعلة' : 'مقفولة';
  e.target.className = 'sim-btn ' + (on ? 'green' : '');
});
document.getElementById('btnCal').addEventListener('click', () => openReport());
document.getElementById('alertChip').addEventListener('click', () => openAlerts());
document.getElementById('btnMail').addEventListener('click', () => {
  const al = cityAlerts();
  openModal('البريد', al.length
    ? `<div class="opt-row"><div>رسالة من السكان: ${al[0].t} — ${al[0].d}</div></div>`
    : '<div class="opt-row"><div>رسالة من العمدة: المدينة ماشية كويس، كمّل بناء ووسّع الأحياء.</div></div>');
});
document.getElementById('btnShop').addEventListener('click', () => openModal('المتجر', `
  <div class="opt-row"><span>+10 مياه</span>
    <button class="sim-btn gold" onclick="state.water=clamp(state.water+10,0,state.waterCap);updateHUD();toast('تم الشراء')">200 </button></div>
  <div class="opt-row"><span>+5 كهرباء</span>
    <button class="sim-btn gold" onclick="state.power=clamp(state.power+5,0,state.powerCap);updateHUD();toast('تم الشراء')">300 </button></div>
`));
document.getElementById('btnSeason').addEventListener('click', () => toast('موسم 1 نشط'));
document.getElementById('btnClub').addEventListener('click', () => openModal('النادي', `<div class="opt-row"><div>أنشئ ناديك وادعُ أصدقاءك.</div></div>`));
document.getElementById('btnCollapse').addEventListener('click', () => {
  const pod = document.querySelector('.social-pod');
  pod.style.display = pod.style.display === 'none' ? 'flex' : 'none';
});

/* ---------- محرك المدينة: نبضة كل ثانية ---------- */
function simTick() {
  updateHUD();
  const target = happyTarget();
  state.happy += (target - state.happy) * 0.12;
  const popT = STATS.popTarget;
  state.pop += (popT - state.pop) * 0.055;
  if (Math.abs(popT - state.pop) < 0.4) state.pop = popT;
  const inc = incomeRate();
  state.coins += inc;
  state.monthIncome += inc;
  updateHUD();
  dirty = true;
}
setInterval(simTick, 1000);

/* ---------- بداية شهر جديد: تقرير + موسم + حدث ---------- */
function seasonNote(sea) {
  if (sea.key === 'summer') return 'الطلب على المياه بيزيد';
  if (sea.key === 'winter') return 'الطلب على الكهرباء بيزيد';
  if (sea.key === 'autumn') return 'الدخل بيرتفع شوية';
  return 'الجو معتدل';
}

function onMonth() {
  state.lastReport = {
    m: state.date.m, y: state.date.y,
    income: Math.round(state.monthIncome),
    pop: Math.round(state.pop),
    popDelta: Math.round(state.pop - state.monthPop),
    happy: Math.floor(state.happy),
    alerts: cityAlerts().length
  };
  state.monthIncome = 0;
  state.monthPop = state.pop;
  state.date.m += 1;
  if (state.date.m > 11) { state.date.m = 0; state.date.y += 1; }
  SND.month();
  updateHUD();
  dirty = true;
  const next = seasonNow();
  if (next !== state.lastSeason) {
    state.lastSeason = next;
    toast(`دخل ${next.name} — ${seasonNote(next)}`, 2800);
  }
  maybeEvent();
}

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
var SAVE_V = 2;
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
    claimed: state.claimed.slice(0, 40),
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
  if (!d || (d.v !== 1 && d.v !== SAVE_V) || !Array.isArray(d.buildings)) return 0;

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
  if (Array.isArray(d.claimed)) state.claimed = d.claimed.filter(x => typeof x === 'string').slice(0, 40);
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
  state.pop = Math.min(state.pop, Math.max(0, STATS.homes));
  state.monthPop = state.pop;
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

/* ---------- مدينة البداية: أول مرة بس، عشان اللعبة متفتحش على أرض فاضية ---------- */
function seedTown() {
  const plan = [
    ['road', 15, 13], ['road', 15, 14], ['road', 15, 15], ['road', 15, 16], ['road', 15, 17], ['road', 15, 18],
    ['road', 13, 16], ['road', 14, 16], ['road', 16, 16], ['road', 17, 16],
    ['res', 14, 14], ['res', 16, 14], ['res', 14, 15], ['res', 16, 15],
    ['res', 14, 17], ['res', 16, 17], ['res', 13, 15], ['res', 17, 17],
    ['comm', 13, 17], ['comm', 17, 15],
    ['park', 14, 13], ['park', 16, 18],
    ['service', 14, 18],
    ['ind', 18, 16]
  ];
  plan.forEach(p => { if (!occupied(p[1], p[2])) addBuilding(p[1], p[2], p[0], 1, true); });
  state.buildings.forEach(b => { if (b.type === 'road') rebuildRoad(b); });
  state.coins = 620;
  updateHUD();
  state.happy = happyTarget();
  state.pop = Math.round(STATS.popTarget * 0.85);
  state.monthPop = state.pop;
  state.store = 12;
  state.lastSeason = seasonNow();
  target.x = 0.3; target.z = 0.9; setView(11);
  camAngle = Math.PI / 4;
  updateCamera();
  afterRoadChange();
  updateHUD();
  dirty = true; queueSave();
}

/* ---------- البداية ---------- */
function init(){
  renderer.setSize(appEl.clientWidth, appEl.clientHeight, false);
  applyFrustum();
  updateCamera();
  updateHUD();
  const restored = loadSave();
  if (!restored && !state.buildings.length) seedTown();
  requestAnimationFrame(animate);
  setTimeout(() => document.getElementById('loading-screen').classList.add('hidden'), 450);
  setTimeout(() => {
    if (restored) toast(`رجعت مدينتك زي ما سيبتها (${restored} مبنى)`, 2400);
    else toast('مدينتك جاهزة — افتح الخوذة وابنِ، والمهام في أيقونة المهام', 3000);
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
window.__metro = { state, buildAt, demolishAt, paintRoad, screenOf, pickCell, setView, camera, renderer, scene, cars, BUILDINGS, saveNow, snapshot, loadSave, SAVE_KEY, simTick, recalc, incomeRate, cityAlerts, hasRoad, getStats: () => STATS, onMonth, openEvent, EVENTS };
window.state = state;
window.clamp = clamp;
window.updateHUD = updateHUD;
window.toast = toast;
window.closeModal = closeModal;
window.claimReward = claimReward;
