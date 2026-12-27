import * as THREE from 'three';
import { PALETTE, multiCurveMesh, buildingMesh, buildEnvironment, carMesh, carDetailGeo, hash, setTheme, themeLights, themeSky, setLamp, themeGlow, lampLocal, buildLampLayer, setStyle } from './art.js';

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
const TRAY_3 = ['metro_station', 'metro_line', 'metro_end'];

/* مترو المدينة: أسعار وأرقام النظام */
const METRO = {
  stationCost: 450,
  tileCost: 12,
  catchR: 2,
  jobR: 3,
  walkR: 4,
  ridePerStation: 130,
  fare: 0.0024,
  colors: [0xE8A33D, 0x2FA8A0, 0xD9553F, 0x7E57C2, 0x2E7D32, 0x1E88E5, 0xB8860B]
};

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
  metro: { stations: [], lines: [], seq: 1 },
  metroDraw: null,
};

const GRID = CONFIG.GRID;
const HALF = (GRID - 1) / 2;   // 15.5

/* ============================================================
   الصوت: موسيقى المدينة ومؤثراتها — كلها بتتولد بالكود (WebAudio)
   أربع كوردات، عود ودف وبيس، وهمهمة مدينة. مفيش ملف صوت واحد.
   ============================================================ */
const SND = (function () {
  let ac = null, on = true, master = null, musicBus = null, sfxBus = null, started = false;
  let step = 0, nextTime = 0, timer = 0, mood = 0;
  const BPM = 72, SPB = 60 / BPM;
  try { const p = localStorage.getItem('metropol.snd'); if (p === '0') on = false; } catch (e) { }

  function ctx() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ac = new C();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 3;
      comp.connect(ac.destination);
      master = ac.createGain(); master.gain.value = 0.9; master.connect(comp);
      musicBus = ac.createGain(); musicBus.gain.value = 0.0001; musicBus.connect(master);
      sfxBus = ac.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
    }
    if (ac.state === 'suspended') { try { ac.resume(); } catch (e) { } }
    return ac;
  }
  function hz(root, semi) { return root * Math.pow(2, semi / 12); }

  const PROG = [
    { root: 146.83, ch: [0, 3, 7, 10] },
    { root: 116.54, ch: [0, 4, 7, 11] },
    { root: 174.61, ch: [0, 4, 7, 11] },
    { root: 130.81, ch: [0, 4, 7, 10] }
  ];

  function pad(t, root, ch) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075, t + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + SPB * 4.2);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900 + mood * 140; f.Q.value = 0.6;
    g.connect(f); f.connect(musicBus);
    ch.slice(0, 3).forEach(function (semi, i) {
      const o = ac.createOscillator();
      o.type = i === 2 ? 'sine' : 'triangle';
      o.frequency.value = hz(root, semi + 12 + mood * 2) * (1 + (i - 1) * 0.0015);
      o.connect(g); o.start(t); o.stop(t + SPB * 4.4);
    });
  }
  function pluck(t, f, vol) {
    const o = ac.createOscillator(), g = ac.createGain(), bq = ac.createBiquadFilter();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    bq.type = 'lowpass';
    bq.frequency.setValueAtTime(2600, t);
    bq.frequency.exponentialRampToValueAtTime(700, t + 0.28);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(bq); bq.connect(g); g.connect(musicBus);
    o.start(t); o.stop(t + 0.46);
  }
  function bass(t, f) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.085, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + SPB * 1.6);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + SPB * 1.7);
  }
  function shaker(t, vol) {
    const n = Math.floor(ac.sampleRate * 0.05);
    const buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5200;
    const g = ac.createGain(); g.gain.value = vol || 0.02;
    src.connect(f); f.connect(g); g.connect(musicBus); src.start(t);
  }
  function playStep(t) {
    const bar = Math.floor(step / 8) % 4;
    const s = step % 8;
    const c = PROG[bar];
    if (s === 0) pad(t, c.root, c.ch);
    if (s === 0 || s === 4) bass(t, hz(c.root, 0) / 2);
    pluck(t, hz(c.root, c.ch[(s + bar) % c.ch.length] + 24), s % 2 ? 0.034 : 0.05);
    if (s % 2 === 1) shaker(t, 0.02);
  }
  function tick() {
    if (!ac || !on) return;
    while (nextTime < ac.currentTime + 0.5) { playStep(nextTime); nextTime += SPB / 2; step++; }
  }
  function startMusic() {
    const a = ctx(); if (!a || started || !on) return;
    started = true; step = 0; nextTime = a.currentTime + 0.2;
    musicBus.gain.cancelScheduledValues(a.currentTime);
    musicBus.gain.setValueAtTime(0.0001, a.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(0.5, a.currentTime + 3.5);
    timer = setInterval(tick, 200);
    tick();
  }
  function stopMusic() {
    if (!started) return;
    started = false;
    clearInterval(timer);
    if (ac && musicBus) {
      musicBus.gain.cancelScheduledValues(ac.currentTime);
      musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), ac.currentTime);
      musicBus.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6);
    }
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
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.03);
  }
  function knock(vol, hz2, dur) {
    const a = ctx(); if (!a || !on) return;
    const n = Math.floor(a.sampleRate * (dur || 0.09));
    const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz2 || 900;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(sfxBus); src.start();
  }
  function bell(f, t, vol) {
    [1, 2.01, 3.02].forEach(function (m, i) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime((vol || 0.06) / (i + 1.6), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9 - i * 0.22);
      o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 1);
    });
  }
  function sweep(t, dur, f0, f1, vol) {
    const n = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(sfxBus); src.start(t);
  }

  return {
    get on() { return on; },
    unlock() { ctx(); if (on) startMusic(); },
    pause() { stopMusic(); },
    resume() { if (on) startMusic(); },
    toggle() {
      on = !on;
      try { localStorage.setItem('metropol.snd', on ? '1' : '0'); } catch (e) { }
      if (on) { ctx(); startMusic(); } else { stopMusic(); }
      return on;
    },
    mood(seasonKey) {
      mood = seasonKey === 'winter' ? -1 : seasonKey === 'summer' ? 1 : 0;
    },
    tap() { tone(620, 0, 0.04, 'sine', 0.03, 520); },
    place() { knock(0.2, 800, 0.09); tone(330, 0.02, 0.12, 'triangle', 0.045, 392); },
    up() { tone(392, 0, 0.1, 'triangle', 0.05, 523); tone(659, 0.08, 0.14, 'triangle', 0.04); },
    demolish() { knock(0.28, 420, 0.16); tone(220, 0.02, 0.16, 'sawtooth', 0.03, 140); },
    err() { tone(200, 0, 0.14, 'square', 0.03, 150); },
    coin() { tone(1046, 0, 0.05, 'sine', 0.028); tone(1568, 0.045, 0.07, 'sine', 0.02); },
    level() { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.09, 0.16, 'triangle', 0.045); }); },
    month() { tone(880, 0, 0.06, 'sine', 0.02); tone(1174, 0.06, 0.08, 'sine', 0.016); },
    quest() { [659, 880, 1174].forEach(function (f, i) { tone(f, i * 0.07, 0.12, 'triangle', 0.04); }); },
    station() {
      const a = ctx(); if (!a || !on) return;
      bell(hz(146.83, 24), a.currentTime, 0.07);
      bell(hz(146.83, 31), a.currentTime + 0.26, 0.05);
    },
    rail() { const a = ctx(); if (!a || !on) return; knock(0.08, 2400, 0.045); },
    train() { const a = ctx(); if (!a || !on) return; sweep(a.currentTime, 1.2, 900, 240, 0.045); },
    grow() { const a = ctx(); if (!a || !on) return; [523, 659, 880].forEach(function (f, i) { tone(f, i * 0.06, 0.3, 'sine', 0.03); }); },
    abandon() { const a = ctx(); if (!a || !on) return; tone(196, 0, 0.5, 'sine', 0.028, 120); knock(0.1, 300, 0.2); },
    dbg() { return { state: ac ? ac.state : 'none', started: started, step: step, on: on, mood: mood }; }
  };
})();
document.addEventListener('pointerdown', () => SND.unlock(), { once: true });
document.addEventListener('visibilitychange', function () {
  if (document.hidden) SND.pause(); else SND.resume();
});

/* ---------- عناصر الصفحة ---------- */
const $ = (id) => document.getElementById(id);
const AR_D = ['\u0660', '\u0661', '\u0662', '\u0663', '\u0664', '\u0665', '\u0666', '\u0667', '\u0668', '\u0669'];
/* قاعدة حمو: كل الأرقام لاتينية 0-9 (الأرقام العربية-الهندية بتطلع مربعات فاضية في خطوط كتير) */
const AD = v => String(v);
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
  { id: 'house12', ar: 'وصّل المنازل السكنية لـ12', need: 12, of: 'res', reward: 300 },
  { id: 'road14', ar: 'ارسم 14 بلاطة طرق', need: 14, of: 'road', reward: 220 },
  { id: 'shop4', ar: 'افتح 4 متاجر تجارية', need: 4, of: 'comm', reward: 280 },
  { id: 'park4', ar: 'اعمل 4 حدائق', need: 4, of: 'park', reward: 260 },
  { id: 'happy75', ar: 'خلّي رضا السكان 75%', need: 75, of: 'happy', reward: 450 },
  { id: 'pop600', ar: 'وصّل السكان لـ600', need: 600, of: 'pop', reward: 520 },
  { id: 'lvl3', ar: 'ارفع مستوى المدينة لـ3', need: 3, of: 'level', reward: 600 },
  { id: 'power1', ar: 'ابنِ محطة كهرباء', need: 1, of: 'power', reward: 400 },
  { id: 'water1', ar: 'ابنِ برج مياه', need: 1, of: 'water', reward: 360 },
  { id: 'school1', ar: 'افتح أول مدرسة', need: 1, of: 'school', reward: 420 },
  { id: 'clinic1', ar: 'افتح مستشفى', need: 1, of: 'clinic', reward: 520 },
  { id: 'jobs200', ar: 'وصّل الوظائف لـ200', need: 200, of: 'jobs', reward: 500 },
  { id: 'happy85', ar: 'رضا السكان 85%', need: 85, of: 'happy', reward: 700 },
  { id: 'pop1500', ar: 'وصّل السكان لـ1500', need: 1500, of: 'pop', reward: 900 },
  { id: 'lvl5', ar: 'المدينة توصل مستوى 5', need: 5, of: 'level', reward: 1200 }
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
  metroAccess(s);
  const jobsPop = s.accessJobs / 0.45;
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
  t += (s.metroShare || 0) * 12;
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
  const fares = (s.riders || 0) * METRO.fare;
  return base * tax * season * shortage * service + fares;
}

/* ---------- التنبيهات: اللي المدينة ناقصها دلوقتي ---------- */
function cityAlerts() {
  const s = STATS || recalc();
  const out = [];
  if (s.powerGap > 0) out.push({ k: 'power', ic: 'ic-energy', t: 'نقص كهرباء', d: `الطلب ${AD(s.powerDemand)} والطاقة ${AD(s.capPower)} — ابنِ محطة كهرباء` });
  if (s.waterGap > 0) out.push({ k: 'water', ic: 'ic-fuel', t: 'نقص مياه', d: `الطلب ${AD(s.waterDemand)} والمخزون ${AD(s.capWater)} — ابنِ برج مياه` });
  if (s.unemployment > 0.18) out.push({ k: 'jobs', ic: 'ic-people', t: 'بطالة', d: `${AD(Math.round(s.unemployment * 100))}% من القادرين على العمل من غير وظيفة — ابنِ تجاري أو صناعي` });
  if (s.homes < s.pop + 20) out.push({ k: 'homes', ic: 'ic-house', t: 'مساكن مش كفاية', d: 'السكان أكتر من المساكن المتاحة — ابنِ سكني' });
  if (s.cov.edu < 1) out.push({ k: 'edu', ic: 'ic-book', t: 'نقص مدارس', d: `محتاج ${AD(s.need.edu)} مدرسة للسكان الحاليين` });
  if (s.cov.health < 1) out.push({ k: 'health', ic: 'ic-shield', t: 'نقص مستشفيات', d: `محتاج ${AD(s.need.health)} مستشفى للسكان الحاليين` });
  if (s.cov.safety < 1) out.push({ k: 'safety', ic: 'ic-lock', t: 'نقص شرطة', d: `محتاج ${AD(s.need.safety)} مركز شرطة` });
  if (s.offRoad > 0) out.push({ k: 'road', ic: 'ic-road', t: 'مباني من غير طريق', d: `${AD(s.offRoad)} مبنى مش جنبه طريق — دخله ضعيف` });
  if (s.orphanStations > 0) out.push({ k: 'metro', ic: 'ic-map', t: 'محطات مش على خط', d: `${AD(s.orphanStations)} محطة لسه من غير خط — اوصلها عشان تنقل ركاب` });
  if (s.stations > 0 && s.riders >= s.rideCap && s.rideCap > 0) out.push({ k: 'metro', ic: 'ic-map', t: 'المترو مزدحم', d: `${AD(s.riders)} راكب على ${AD(s.rideCap)} مكان — ابنِ محطات أو خط تاني` });
  if (s.stations === 0 && state.pop > 300) out.push({ k: 'metro', ic: 'ic-map', t: 'مفيش مواصلات', d: `مدينة فيها ${AD(Math.round(state.pop))} ساكن من غير مترو — الوظائف البعيدة مش بتوصل` });
  if (s.stations > 0 && s.metroShare < 0.4 && state.pop > 500) out.push({ k: 'metro', ic: 'ic-map', t: 'المحطات بعيدة عن البيوت', d: `${AD(Math.round((1 - s.metroShare) * 100))}% من السكان مش جنب محطة` });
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
const hemiLight = new THREE.HemisphereLight(LIGHTS.hemiSky, LIGHTS.hemiGround, LIGHTS.hemi * DARK);
scene.add(hemiLight);
const ambLight = new THREE.AmbientLight(0xffffff, LIGHTS.ambient * DARK);
scene.add(ambLight);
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

/* ---------- دورة ليل/نهار ---------- */
const DAY = { t: 0.30, len: 210, f: 1, auto: true };
const _dnSun = LIGHTS.sun * DARK, _dnHemi = LIGHTS.hemi * DARK, _dnAmb = LIGHTS.ambient * DARK;
const _cSkyDay = new THREE.Color(themeSky());
const _cSkyNight = new THREE.Color(0x0b1633);
const _cSunDay = new THREE.Color(LIGHTS.sunColor);
const _cSunWarm = new THREE.Color(0xff9a52);
const _cMix = new THREE.Color();
const _hourParam = parseFloat(new URLSearchParams(location.search).get('hour'));
if (!isNaN(_hourParam)) { DAY.t = (((_hourParam % 24) + 24) % 24) / 24; DAY.auto = false; }

function updateDayNight(dt) {
  if (DAY.auto) DAY.t = (DAY.t + dt / DAY.len) % 1;
  const ang = (DAY.t - 0.25) * Math.PI * 2;
  const alt = Math.sin(ang);
  const dayF = clamp(alt * 1.7 + 0.14, 0, 1);
  const duskF = clamp(1 - Math.abs(alt) * 3.0, 0, 1);
  DAY.f = dayF;
  sun.position.set(Math.cos(ang) * 20, Math.max(4, alt * 30), 14 - Math.cos(ang) * 8);
  sun.intensity = _dnSun * (0.07 + 0.93 * dayF);
  _cMix.copy(_cSunWarm).lerp(_cSunDay, 1 - duskF * 0.75);
  sun.color.copy(_cMix);
  hemiLight.intensity = _dnHemi * (0.24 + 0.76 * dayF);
  ambLight.intensity = _dnAmb * (0.32 + 0.68 * dayF);
  _cMix.copy(_cSkyNight).lerp(_cSkyDay, dayF);
  if (scene.background && scene.background.copy) scene.background.copy(_cMix);
  if (scene.fog && scene.fog.color) scene.fog.color.copy(_cMix);
  const night = 1 - dayF;
  if (glowMesh && glowMesh.material && glowMesh.material.color) glowMesh.material.color.setScalar(0.05 + 1.45 * night);
  if (LOD.lit) LOD.lit.visible = LOD.far && night > 0.25;
  /* بالليل أسقف الـLOD تنوّر شوية عشان المدينة تتقرا */
  if (LOD.roof && LOD.roof.material && LOD.roof.material.color) LOD.roof.material.color.setScalar(0.95 + 1.75 * night);
  if (LOD.mesh && LOD.mesh.material && LOD.mesh.material.color) LOD.mesh.material.color.setScalar(0.95 + 0.55 * night);
  if (winGlowMesh) {
    winGlowMesh.visible = night > 0.25 && !LOD.far;
    winGlowMesh.material.color.setRGB(0.55 + 0.85 * night, 0.44 + 0.72 * night, 0.24 + 0.42 * night);
  }
  if (lampMesh && lampMesh.material && lampMesh.material.color) lampMesh.material.color.setScalar(0.03 + 0.58 * night);
}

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

/* ---------- الجو: ثلج ومطر وتراب وورق بيتحرك مع الفصل ---------- */
const WEATHER = { mesh: null, kind: '', pos: null, speed: 0 };
const WEATHER_OF = {
  winter: { color: 0xffffff, size: 0.14, speed: 1.1, n: 260, opacity: 0.85 },
  spring: { color: 0xa8d8ff, size: 0.09, speed: 6.5, n: 220, opacity: 0.5 },
  summer: { color: 0xffe6b0, size: 0.1, speed: 0.35, n: 120, opacity: 0.4 },
  autumn: { color: 0xd9883a, size: 0.16, speed: 1.7, n: 200, opacity: 0.8 }
};
function buildWeather(kind) {
  if (WEATHER.mesh) { scene.remove(WEATHER.mesh); WEATHER.mesh.geometry.dispose(); WEATHER.mesh = null; }
  const cfg = WEATHER_OF[kind] || WEATHER_OF.spring;
  WEATHER.kind = kind; WEATHER.speed = cfg.speed;
  const n = cfg.n;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * GRID;
    pos[i * 3 + 1] = Math.random() * 13;
    pos[i * 3 + 2] = (Math.random() - 0.5) * GRID;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: cfg.color, size: cfg.size, transparent: true, opacity: cfg.opacity,
    depthWrite: false, sizeAttenuation: true
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  WEATHER.mesh = pts; WEATHER.pos = pos;
}
function updateWeather(dt) {
  if (!WEATHER.mesh) return;
  if (WEATHER.mesh.visible !== PERF.q.weather) WEATHER.mesh.visible = PERF.q.weather;
  if (!PERF.q.weather) return;
  const p = WEATHER.pos, n = p.length / 3;
  const sway = WEATHER.kind === 'autumn' || WEATHER.kind === 'winter' ? Math.sin(performance.now() / 900) * 0.4 : 0;
  for (let i = 0; i < n; i++) {
    p[i * 3 + 1] -= WEATHER.speed * dt;
    p[i * 3] += sway * dt;
    if (p[i * 3 + 1] < 0) {
      p[i * 3 + 1] = 13;
      p[i * 3] = (Math.random() - 0.5) * GRID;
      p[i * 3 + 2] = (Math.random() - 0.5) * GRID;
    }
  }
  WEATHER.mesh.geometry.attributes.position.needsUpdate = true;
}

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

/* طبقة المترو: الأنفاق والمحطات والقطارات */
const metroGroup = new THREE.Group();
scene.add(metroGroup);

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

/* طبقة شبابيك مولعة بالليل: كل شباك في المدينة في InstancedMesh واحد */
let winGlowMesh = null;
const WIN_GLOW = { max: 16000, lit: 0 };

function rebuildWindowGlow() {
  if (winGlowMesh) { scene.remove(winGlowMesh); winGlowMesh.geometry.dispose(); winGlowMesh.material.dispose(); winGlowMesh = null; }
  const geo = new THREE.PlaneGeometry(0.105, 0.125);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, WIN_GLOW.max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.name = 'windowGlow';
  mesh.visible = false;
  const qz = new THREE.Quaternion();
  const qx = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  const v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), mx = new THREE.Matrix4();
  let n = 0;
  for (const b of state.buildings) {
    if (b.type === 'road' || !b.mesh) continue;
    const g = b.mesh.geometry;
    if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    const w = Math.max(0.4, bb.max.x - bb.min.x);
    const d = Math.max(0.4, bb.max.z - bb.min.z);
    const h = Math.max(0.4, bb.max.y);
    if (h < 0.55) continue;
    const seed = ((b.x * 73 + b.z * 131) | 0);
    const cols = Math.max(1, Math.min(4, Math.round(w / 0.22)));
    const rows = Math.max(1, Math.min(9, Math.floor((h - 0.2) / 0.26)));
    const faces = [
      { ax: 'z', sign: 1, off: d / 2 + 0.012, q: qz, span: w },
      { ax: 'x', sign: 1, off: w / 2 + 0.012, q: qx, span: d },
    ];
    for (let fi = 0; fi < faces.length; fi++) {
      const f = faces[fi];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (n >= WIN_GLOW.max) break;
          if (hash(seed, r * 31 + c * 7 + fi * 3, 77) % 100 >= 62) continue;
          const y = 0.22 + r * 0.26;
          if (y > h - 0.10) continue;
          const t = (c + 0.5) / cols - 0.5;
          if (f.ax === 'z') v.set(b.mesh.position.x + t * f.span * 0.86, y, b.mesh.position.z + f.off);
          else v.set(b.mesh.position.x + f.off, y, b.mesh.position.z + t * f.span * 0.86);
          mx.compose(v, f.q, sc);
          mesh.setMatrixAt(n++, mx);
        }
      }
    }
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  WIN_GLOW.lit = n;
  winGlowMesh = mesh;
  scene.add(mesh);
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

/* العربيات بـ InstancedMesh: كل العربيات في نداءين رسم بدل واحد لكل عربية */
const CAR_MAX = 48;
const CAR_BODY_GEO = new THREE.BoxGeometry(0.1, 0.05, 0.19);
CAR_BODY_GEO.translate(0, 0.045, 0);
const CAR_BODY_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.08 });
const carBodyIM = new THREE.InstancedMesh(CAR_BODY_GEO, CAR_BODY_MAT, CAR_MAX);
carBodyIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
carBodyIM.castShadow = true;
carBodyIM.count = 0;
scene.add(carBodyIM);
const _carDet = carDetailGeo();
const carDetailIM = new THREE.InstancedMesh(_carDet.geo, _carDet.mat, CAR_MAX);
carDetailIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
carDetailIM.castShadow = false;
carDetailIM.count = 0;
scene.add(carDetailIM);
const _cm = new THREE.Matrix4();
const _cq = new THREE.Quaternion();
const _cp = new THREE.Vector3();
const _cs = new THREE.Vector3(1, 1, 1);
const _cy = new THREE.Vector3(0, 1, 0);
const _ccol = new THREE.Color();
for (let i = 0; i < CAR_MAX; i++) carBodyIM.setColorAt(i, _ccol.setHex(0xffffff));

function spawnCar(gx, gz) {
  const dirs = [];
  if (isRoad(gx + 1, gz)) dirs.push([1, 0]);
  if (isRoad(gx - 1, gz)) dirs.push([-1, 0]);
  if (isRoad(gx, gz + 1)) dirs.push([0, 1]);
  if (isRoad(gx, gz - 1)) dirs.push([0, -1]);
  if (!dirs.length) return;
  const d = dirs[hash(gx, gz, 21) % dirs.length];
  cars.push({
    gx, gz, dx: d[0], dz: d[1],
    prog: (hash(gx, gz, 24) % 100) / 100,
    speed: 0.5 + (hash(gx, gz, 23) % 30) / 100,
    color: CAR_COLORS[hash(gx, gz, 22) % CAR_COLORS.length],
  });
}

/* ---------- المارة: ناس بتمشي على الرصيف ---------- */
const WALKER_MAX = 46;
const walkers = [];
let walkerBody = null, walkerHead = null;
const WALKER_COLORS = [0x2f4a57, 0x8b3a3a, 0x3f6f4a, 0x6b4a7a, 0xb5762f, 0x35506b, 0x7a6a52, 0x9c4a5a];
const _wm = new THREE.Matrix4();
const _wq = new THREE.Quaternion();
const _wp = new THREE.Vector3();
const _ws = new THREE.Vector3(1, 1, 1);
const _wc = new THREE.Color();

function buildWalkers() {
  if (walkerBody) return;
  const bodyGeo = new THREE.BoxGeometry(0.1, 0.26, 0.1);
  bodyGeo.translate(0, 0.13, 0);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02 });
  walkerBody = new THREE.InstancedMesh(bodyGeo, bodyMat, WALKER_MAX);
  walkerBody.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  walkerBody.castShadow = true;
  walkerBody.count = 0;
  const headGeo = new THREE.SphereGeometry(0.058, 6, 5);
  headGeo.translate(0, 0.31, 0);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xd9a97e, roughness: 0.8 });
  walkerHead = new THREE.InstancedMesh(headGeo, headMat, WALKER_MAX);
  walkerHead.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  walkerHead.count = 0;
  scene.add(walkerBody); scene.add(walkerHead);
}

function spawnWalker(gx, gz) {
  const dirs = [];
  if (isRoad(gx + 1, gz)) dirs.push([1, 0]);
  if (isRoad(gx - 1, gz)) dirs.push([-1, 0]);
  if (isRoad(gx, gz + 1)) dirs.push([0, 1]);
  if (isRoad(gx, gz - 1)) dirs.push([0, -1]);
  if (!dirs.length) return;
  const d = dirs[hash(gx, gz, 41) % dirs.length];
  walkers.push({
    gx: gx, gz: gz, dx: d[0], dz: d[1],
    prog: (hash(gx, gz, 44) % 100) / 100,
    speed: 0.16 + (hash(gx, gz, 43) % 12) / 100,
    side: hash(gx, gz, 45) % 2 ? 1 : -1,
    bob: hash(gx, gz, 46) % 10
  });
}

function syncWalkers() {
  buildWalkers();
  for (let i = walkers.length - 1; i >= 0; i--) {
    if (!isRoad(walkers[i].gx, walkers[i].gz)) walkers.splice(i, 1);
  }
  const roads = state.buildings.filter(function (b) { return b.type === 'road'; });
  const want = Math.min(WALKER_MAX, Math.floor(roads.length / 2 * PERF.q.walkers));
  while (walkers.length > want) walkers.pop();
  let guard = 0;
  while (walkers.length < want && roads.length && guard++ < roads.length * 2) {
    const b = roads[(guard * 7 + 3) % roads.length];
    if (walkers.some(function (w) { return w.gx === b.x && w.gz === b.z; })) continue;
    spawnWalker(b.x, b.z);
  }
}

function updateWalkers(dt) {
  if (!walkerBody) return;
  for (let i = 0; i < walkers.length && i < WALKER_MAX; i++) {
    const w = walkers[i];
    w.prog += w.speed * dt;
    if (w.prog >= 1) {
      w.prog -= 1;
      let nd = null;
      if (isRoad(w.gx + w.dx, w.gz + w.dz)) nd = [w.dx, w.dz];
      else {
        const turns = [[w.dz, w.dx], [-w.dz, -w.dx]].filter(function (t) { return isRoad(w.gx + t[0], w.gz + t[1]); });
        if (turns.length) nd = turns[hash(w.gx, w.gz, 47) % turns.length];
        else if (isRoad(w.gx - w.dx, w.gz - w.dz)) nd = [-w.dx, -w.dz];
      }
      if (!nd) { w.prog = 0.02; continue; }
      w.dx = nd[0]; w.dz = nd[1];
      w.gx += w.dx; w.gz += w.dz;
    }
    const px = (w.gx - HALF) + w.dx * w.prog + w.dz * 0.3 * w.side;
    const pz = (w.gz - HALF) + w.dz * w.prog - w.dx * 0.3 * w.side;
    const bobY = Math.abs(Math.sin((w.prog + w.bob * 0.1) * Math.PI * 4)) * 0.03;
    _wp.set(px, 0.06 + bobY, pz);
    _wq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(w.dx, w.dz));
    _wm.compose(_wp, _wq, _ws);
    walkerBody.setMatrixAt(i, _wm);
    walkerHead.setMatrixAt(i, _wm);
    if (walkerBody.setColorAt) {
      _wc.setHex(WALKER_COLORS[hash(w.gx, w.gz, 48) % WALKER_COLORS.length]);
      walkerBody.setColorAt(i, _wc);
    }
  }
  walkerBody.count = Math.min(walkers.length, WALKER_MAX);
  walkerHead.count = walkerBody.count;
  walkerBody.instanceMatrix.needsUpdate = true;
  walkerHead.instanceMatrix.needsUpdate = true;
  if (walkerBody.instanceColor) walkerBody.instanceColor.needsUpdate = true;
}

function syncTraffic() {
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i];
    if (!isRoad(c.gx, c.gz)) cars.splice(i, 1);
  }
  syncWalkers();
  const roads = state.buildings.filter((b) => b.type === 'road');
  const want = Math.min(34, Math.floor(roads.length / 3 * PERF.q.cars));
  while (cars.length > want) cars.pop();
  let guard = 0;
  while (cars.length < want && roads.length && guard++ < roads.length * 2) {
    const b = roads[(guard * 5 + 1) % roads.length];
    if (cars.some((c) => c.gx === b.x && c.gz === b.z)) continue;
    spawnCar(b.x, b.z);
  }
}

function updateTraffic(dt) {
  let ci = 0;
  /* تباعد العربيات: مفيش عربيتين في نفس الخلية فوق بعض */
  const occ = new Map();
  for (const c of cars) {
    const k = c.gx + ',' + c.gz;
    let e = occ.get(k);
    if (!e) { e = { maxProg: -1, who: null }; occ.set(k, e); }
    if (c.prog > e.maxProg) { e.maxProg = c.prog; e.who = c; }
  }
  for (const c of cars) {
    const ahead = occ.get(c.gx + ',' + c.gz);
    const blocked = ahead && ahead.who && ahead.who !== c && ahead.maxProg - c.prog < 0.3;
    if (!blocked) c.prog += c.speed * dt;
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
    if (ci < CAR_MAX && !occludedCell(c.gx, c.gz)) {
      _cp.set(px, 0.062, pz);
      _cq.setFromAxisAngle(_cy, Math.atan2(c.dx, c.dz));
      _cm.compose(_cp, _cq, _cs);
      carBodyIM.setMatrixAt(ci, _cm);
      carDetailIM.setMatrixAt(ci, _cm);
      carBodyIM.setColorAt(ci, _ccol.setHex(c.color));
      ci++;
    }
  }
  carBodyIM.count = ci;
  carDetailIM.count = ci;
  carBodyIM.instanceMatrix.needsUpdate = true;
  carDetailIM.instanceMatrix.needsUpdate = true;
  if (carBodyIM.instanceColor) carBodyIM.instanceColor.needsUpdate = true;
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
  rebuildWindowGlow();
  rebuildCurves();
  if (LOD.far) rebuildLod();
  updateOcclusion();
  updateHUD();
  queueSave();
}


/* ---------- منطق الأرض ---------- */
function occupied(gx, gz){ return state.buildings.some(b => b.x === gx && b.z === gz); }
function cellAt(gx, gz){ return state.buildings.find(b => b.x === gx && b.z === gz); }

const LEVEL_SCALE = [1, 1.18, 1.45];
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
  const mesh = buildingMesh(d.art, gx, gz, roadNeighbors(gx, gz), lv);
  mesh.position.set(gx - HALF, 0, gz - HALF);
  /* المبنى مبيخرجش عن بلاطته: فراغ بسيط بين الجيران */
  if (key !== 'road') { mesh.scale.x = 0.9; mesh.scale.z = 0.9; }
  mesh.scale.y = (key === 'road') ? 1 : (LEVEL_SCALE[lv - 1] || 1);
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
  rebuildWindowGlow();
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
  if (!b && removeStationAt(gx, gz)) {
    rebuildMetro(); updateHUD(); queueSave();
    SND.demolish(); buzz(12);
    toast('المحطة اتشالت');
    return;
  }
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
  rebuildWindowGlow();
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
  if (state.selectedBuild === 'metro_station') { placeStation(gx, gz); return; }
  if (state.selectedBuild === 'metro_line') { metroLineTap(gx, gz); return; }
  const key = state.selectedBuild;
  const d = BUILDINGS[key];
  if (!d) return;
  if (!isUnlocked(key)) { toast(`«${d.full || d.name}» بيتفتح عند مستوى ${AD(d.lvl)}`); SND.err(); return; }

  const b = cellAt(gx, gz);
  if (!b && stationAt(gx, gz)) { toast('في محطة مترو هنا — اختار خلية فاضية'); SND.err(); return; }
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
    if (b.type !== 'road') {
      buildingGroup.remove(b.mesh);
      const bd = BUILDINGS[b.type] || d;
      const nm = buildingMesh(bd.art, b.x, b.z, roadNeighbors(b.x, b.z), b.lv);
      nm.position.set(b.x - HALF, 0, b.z - HALF);
      nm.scale.x = 0.9; nm.scale.z = 0.9;
      buildingGroup.add(nm);
      b.mesh = nm;
      b.mesh.scale.y = LEVEL_SCALE[b.lv - 1];
      popIn(b.mesh);
    } else {
      b.mesh.scale.y = 1;
    }
    SND.up(); buzz(12);
    addXP(8);
    updateHUD();
    const extra = b.type === 'power' ? ' · طاقة +8' : b.type === 'water' ? ' · مياه +16' : '';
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

/* رقم مختصر للشريط: 1.2 مليون / 840 ألف — عشان مفيش قص */
function shortNum(n){
  n = Math.floor(n);
  const fix = v => AD(v.toFixed(1).replace(/\.0$/, ''));
  if (n >= 1000000000) return '\u2066' + fix(n / 1000000000) + ' مليار\u2069';
  if (n >= 1000000) return '\u2066' + fix(n / 1000000) + ' مليون\u2069';
  if (n >= 100000) {
    const k = Math.round(n / 1000);
    if (k >= 1000) return '\u2066' + fix(n / 1000000) + ' مليون\u2069';
    return '\u2066' + AD(k) + ' ألف\u2069';
  }
  return formatNum(n);
}

/* الأرقام الكبيرة بتتعزل باتجاه LTR عشان الفواصل متتقلبش في العربي */
function formatNum(n){
  return '\u2066' + AD(Math.floor(n).toLocaleString('en-US')) + '\u2069';
}

/* ---------- HUD ---------- */
function setCap(id, v) {
  const e = document.getElementById(id);
  if (e) e.textContent = shortNum(v);
}
let RECALCING = false;
function updateHUD() {
  if (!RECALCING) { RECALCING = true; try { recalc(); } finally { RECALCING = false; } }
  const s = STATS;
  document.getElementById('lvlBadge').textContent = AD(state.level);
  document.getElementById('popNum').textContent = formatNum(state.pop);
  document.getElementById('happyNum').textContent = AD(Math.floor(state.happy)) + '%';
  document.getElementById('coinVal').textContent = shortNum(state.coins);
  document.getElementById('cashVal').textContent = AD(Math.floor(state.cash));
  document.getElementById('powerVal').textContent = shortNum(state.power);
  document.getElementById('storeVal').textContent = shortNum(state.store);
  document.getElementById('waterVal').textContent = shortNum(state.water);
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
    `<span>${MONTHS[state.date.m]} <b>${AD(state.date.y)}</b></span>`;

  /* فقاعات الجانب: مهام جاهزة · الموسم · محطات المترو */
  const ready = questOpen().filter(questDone).length;
  const evs = [
    { id: 'ev1', ic: 'ic-check', txt: ready > 0 ? 'مهام جاهزة' : 'مهام', hot: ready > 0 },
    { id: 'ev2', ic: s.season.ic, txt: s.season.name, hot: false },
    { id: 'ev3', ic: 'ic-map', txt: 'مترو ' + AD(s.stations), html: 'مترو <span class="num">' + AD(s.stations) + '</span>', hot: false }
  ];
  evs.forEach(function (e) {
    const el = document.getElementById(e.id);
    if (!el) return;
    /* اللمعة الدهبي مربوطة بالرقم نفسه: صفر = زرار عادي */
    el.classList.toggle('live', e.hot === true);
    const ic = el.querySelector('.ev-ic');
    if (ic) ic.classList.toggle('gold', e.hot === true);
    const label = el.querySelector('span:last-child');
    if (label && e.html) { if (label.innerHTML !== e.html) label.innerHTML = e.html; }
    else if (label && label.textContent !== e.txt) label.textContent = e.txt;
  });
  const mb = document.getElementById('metroBadge');
  if (mb) { mb.textContent = AD(s.stations); mb.classList.toggle('zero', s.stations === 0); }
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

/* ---------- LOD: مع الزوم بره كل المدينة بتبقى صناديق في نداء رسم واحد ---------- */
const LOD = { on: true, thresh: 19, far: false, mesh: null, roof: null, cap: 1400 };
const LOD_COLORS = {
  res: 0xc2a98d, comm: 0x9db6c9, ind: 0x9b9b8c, park: 0x4f7c3b, service: 0xa9b1b9,
  power: 0x8b9096, water: 0x6f9fc0, school: 0xc9b98a, police: 0x8fa8c8, clinic: 0xbfd0d8, landmark: 0xd8c07a
};
const _lm = new THREE.Matrix4();
const _lp = new THREE.Vector3();
const _lq = new THREE.Quaternion();
const _ls = new THREE.Vector3(1, 1, 1);
const _lc = new THREE.Color();

function buildLodMesh() {
  if (LOD.mesh) return;
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  bodyGeo.translate(0, 0.5, 0);
  const roofGeo = new THREE.BoxGeometry(1, 1, 1);
  roofGeo.translate(0, 0.5, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  LOD.mesh = new THREE.InstancedMesh(bodyGeo, mat, LOD.cap);
  LOD.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  LOD.mesh.castShadow = true;
  LOD.mesh.receiveShadow = true;
  LOD.mesh.count = 0;
  LOD.mesh.visible = false;
  LOD.mesh.frustumCulled = false;
  scene.add(LOD.mesh);
  LOD.roof = new THREE.InstancedMesh(roofGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), LOD.cap);
  LOD.roof.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  LOD.roof.castShadow = true;
  LOD.roof.receiveShadow = true;
  LOD.roof.count = 0;
  LOD.roof.visible = false;
  LOD.roof.frustumCulled = false;
  scene.add(LOD.roof);
  for (let i = 0; i < LOD.cap; i++) {
    LOD.mesh.setColorAt(i, _lc.setHex(0xffffff));
    LOD.roof.setColorAt(i, _lc.setHex(0xffffff));
  }
  /* شريط نوافذ مولعة بيبان في الـLOD بالليل */
  LOD.lit = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffcf7d }), LOD.cap * 2);
  LOD.lit.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  LOD.lit.count = 0;
  LOD.lit.visible = false;
  LOD.lit.frustumCulled = false;
  scene.add(LOD.lit);
}

/* لون الحيطة ولون السقف من جيمترى المبنى نفسه: أكتر لون متكرر (مش متوسط) */
function lodColors(b, h) {
  if (b._lodCol) return b._lodCol;
  const g = b.mesh.geometry;
  const pos = g && g.attributes && g.attributes.position && g.attributes.position.array;
  const col = g && g.attributes && g.attributes.color && g.attributes.color.array;
  if (!pos || !col) { b._lodCol = { wall: 0xb8ab97, roof: 0x9a5a44 }; return b._lodCol; }
  const hist = new Map();
  const add = (v, w) => {
    /* الشبابيك الغامقة كتير جدًا فبتاكل اللون — بنستبعد أي حاجة لمعانها واطي */
    const lum = col[v * 3] * 0.299 + col[v * 3 + 1] * 0.587 + col[v * 3 + 2] * 0.114;
    if (lum < 0.20) return;
    const r = Math.round(col[v * 3] * 12), gg = Math.round(col[v * 3 + 1] * 12), bb = Math.round(col[v * 3 + 2] * 12);
    const k = (r << 8) | (gg << 4) | bb;
    let e = hist.get(k);
    if (!e) { e = { n: 0, w: 0, r: 0, g: 0, b: 0 }; hist.set(k, e); }
    e.n++; e.w += w; e.r += col[v * 3]; e.g += col[v * 3 + 1]; e.b += col[v * 3 + 2];
  };
  const nv = pos.length / 3;
  const cut = h * 0.58;
  const wallH = new Map();
  for (let v = 0; v < nv; v++) {
    const y = pos[v * 3 + 1];
    if (y > cut) add(v, 1);
    else if (y > h * 0.05 && y < h * 0.8) { add(v, 2); }
  }
  let bestWall = null, bestRoof = null;
  hist.forEach(function (e) {
    const c = new THREE.Color(e.r / e.n, e.g / e.n, e.b / e.n);
    if (e.w === e.n) {
      /* السقف: أكتر لون مشبع في الناحية العلوية (السطح القرميدي)، والرمادي بيتجاهل */
      const mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
      const sat = mx > 0.02 ? (mx - mn) / mx : 0;
      if (sat >= 0.18 && mx > 0.10) {
        if (!bestRoof || e.n > bestRoof.n) bestRoof = { n: e.n, c: c, s: sat };
      }
    } else { if (!bestWall || e.n > bestWall.n) bestWall = { n: e.n, c: c }; }
  });
  if (!bestWall) {
    let r = 0, g2 = 0, b2 = 0, n2 = 0;
    for (let v = 0; v < nv; v++) { r += col[v * 3]; g2 += col[v * 3 + 1]; b2 += col[v * 3 + 2]; n2++; }
    bestWall = { c: new THREE.Color(r / n2, g2 / n2, b2 / n2) };
  }
  let roof = null;
  if (b.mesh.userData && b.mesh.userData.roof) roof = new THREE.Color(b.mesh.userData.roof);
  else if (bestRoof) roof = bestRoof.c;
  const wall = bestWall.c.clone().multiplyScalar(1.12);
  /* سقف رمادي أو مش موجود؟ القرميدي هو لون أسطح المدينة، فبنستخدمه */
  if (!roof) roof = new THREE.Color(0xa8503c);
  else {
    const mx = Math.max(roof.r, roof.g, roof.b), mn = Math.min(roof.r, roof.g, roof.b);
    if (mx < 0.02 || (mx - mn) / mx < 0.18) roof = new THREE.Color(0xa8503c);
  }
  b._lodCol = { wall: wall.getHex(), roof: roof.getHex() };
  return b._lodCol;
}

function rebuildLod() {
  buildLodMesh();
  let i = 0, li = 0;
  for (const b of state.buildings) {
    if (b.type === 'road' || !b.mesh || i >= LOD.cap) continue;
    const g = b.mesh.geometry;
    if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    const w = Math.max(0.45, bb.max.x - bb.min.x);
    const d = Math.max(0.45, bb.max.z - bb.min.z);
    const h = Math.max(0.35, bb.max.y);
    const cc = lodColors(b, h);
    _lp.set(b.mesh.position.x, 0, b.mesh.position.z);
    /* الجسم: الحيطة بلونها، ويسيب وشاح علوي للسقف */
    _ls.set(w, h * 0.56, d);
    _lm.compose(_lp, _lq, _ls);
    LOD.mesh.setMatrixAt(i, _lm);
    LOD.mesh.setColorAt(i, _lc.setHex(cc.wall));
    /* السقف: وشاح علوي واضح (28% من الارتفاع) عشان اللون القرميدي يبان من بعيد */
    _lp.y = h * 0.56;
    _ls.set(w * 1.04, Math.max(0.20, h * 0.44), d * 1.04);
    _lm.compose(_lp, _lq, _ls);
    LOD.roof.setMatrixAt(i, _lm);
    LOD.roof.setColorAt(i, _lc.setHex(cc.roof));
    /* شريطين نوافذ مولعة على وش المبنى */
    if (LOD.lit) {
      for (let bi = 0; bi < 2; bi++) {
        _lp.set(b.mesh.position.x, h * (bi ? 0.62 : 0.34), b.mesh.position.z);
        _ls.set(w * 1.05, Math.max(0.05, h * 0.09), d * 1.05);
        _lm.compose(_lp, _lq, _ls);
        LOD.lit.setMatrixAt(li++, _lm);
      }
    }
    i++;
  }
  LOD.mesh.count = i;
  LOD.roof.count = i;
  if (LOD.lit) { LOD.lit.count = li; LOD.lit.instanceMatrix.needsUpdate = true; }
  LOD.mesh.instanceMatrix.needsUpdate = true;
  LOD.roof.instanceMatrix.needsUpdate = true;
  if (LOD.mesh.instanceColor) LOD.mesh.instanceColor.needsUpdate = true;
  if (LOD.roof.instanceColor) LOD.roof.instanceColor.needsUpdate = true;
}

/* ---------- Occlusion culling: مبنى واقف ورا مبنى أطول منه ومش باين ---------- */
const OCC = { on: true, culled: 0, cars: 0 };
function heightOf(b) {
  if (b._h !== undefined) return b._h;
  const g = b.mesh && b.mesh.geometry;
  if (g) { if (!g.boundingBox) g.computeBoundingBox(); b._h = g.boundingBox.max.y; }
  else b._h = 0.5;
  return b._h;
}
function restoreVis() {
  for (const b of state.buildings) if (b.type !== 'road' && b.mesh && !b.mesh.visible) b.mesh.visible = true;
}
function updateOcclusion() {
  /* لما LOD بعيد شغال هو اللي ماسك الظهور — متلمسوش */
  if (LOD.far) { OCC.culled = 0; return; }
  if (!OCC.on) { if (OCC.culled) { restoreVis(); OCC.culled = 0; } return; }
  const ca = Math.cos(camAngle), sa = Math.sin(camAngle);
  /* لازم نظرة قطرية عشان الحساب يبقى دقيق */
  if (Math.abs(ca) < 0.55 || Math.abs(sa) < 0.55) { if (OCC.culled) { restoreVis(); OCC.culled = 0; } return; }
  const sx = ca > 0 ? 1 : -1, sz = sa > 0 ? 1 : -1;
  const hmap = OCC.hmap || (OCC.hmap = new Map());
  hmap.clear();
  for (const b of state.buildings) if (b.type !== 'road' && b.mesh) hmap.set(b.x + ',' + b.z, heightOf(b));
  let culled = 0;
  for (const b of state.buildings) {
    if (b.type === 'road' || !b.mesh) continue;
    const h = heightOf(b);
    let hidden = false;
    for (let i = 1; i <= 3 && !hidden; i++) {
      const hh = hmap.get((b.x + i * sx) + ',' + (b.z + i * sz));
      if (hh !== undefined && hh >= h + i * 0.95) hidden = true;
    }
    b.mesh.visible = !hidden;
    if (hidden) culled++;
  }
  OCC.culled = culled;
}
function occludedCell(gx, gz) {
  if (!OCC.on || LOD.far) return false;
  const ca = Math.cos(camAngle), sa = Math.sin(camAngle);
  if (Math.abs(ca) < 0.55 || Math.abs(sa) < 0.55) return false;
  const sx = ca > 0 ? 1 : -1, sz = sa > 0 ? 1 : -1;
  const hmap = OCC.hmap;
  if (!hmap) return false;
  for (let i = 1; i <= 2; i++) {
    const hh = hmap.get((gx + i * sx) + ',' + (gz + i * sz));
    if (hh !== undefined && hh >= 1.35) return true;
  }
  return false;
}

function updateLOD() {
  if (!LOD.on) { if (LOD.far) setLodFar(false); return; }
  const far = viewSize >= LOD.thresh;
  if (far !== LOD.far) setLodFar(far);
}

function setLodFar(far) {
  LOD.far = far;
  buildLodMesh();
  if (far) rebuildLod();
  LOD.mesh.visible = far;
  if (LOD.roof) LOD.roof.visible = far;
  if (LOD.lit) LOD.lit.visible = far && (1 - DAY.f) > 0.25;
  for (const b of state.buildings) {
    if (b.type !== 'road' && b.mesh) b.mesh.visible = !far;
  }
  PERF.lod = far ? 'far' : 'near';
}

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
/* ---------- قياس الأداء: كل نظام لوحده بـ performance.now ---------- */
const PERF = {
  sys: { month: 0, traffic: 0, walkers: 0, trains: 0, weather: 0, anims: 0, daynight: 0, view: 0, render: 0 },
  acc: { month: 0, traffic: 0, walkers: 0, trains: 0, weather: 0, anims: 0, daynight: 0, view: 0, render: 0 },
  n: 0, avg: 0, worst: 0, cpu: 0, calls: 0, tris: 0,
  hist: [], tier: 'high', drops: [], log: [], frames: 0, enabled: true,
  q: { walkers: 1, cars: 1, weather: true },
  boot: performance.now(), lowSince: 0, highSince: 0, cooldownUntil: 0,
  WARMUP_MS: 3000, WARMUP_FRAMES: 60, LOW_MS: 2500, HIGH_MS: 10000,
  LOW_LIMIT: 16.7, HIGH_LIMIT: 13.0, COOLDOWN_MS: 6000,
  budget: { render: 9.0, shadows: 2.5, traffic: 0.6, walkers: 0.5, trains: 0.3, weather: 0.4, anims: 0.5, daynight: 0.15, view: 0.2, ui: 0.4, spare: 1.0 }
};
function perfTick() {
  const t = {};
  for (const k in PERF.acc) { t[k] = PERF.acc[k] / Math.max(1, PERF.n); PERF.acc[k] = 0; }
  PERF.sys = t;
  PERF.cpu = t.month + t.traffic + t.walkers + t.trains + t.weather + t.anims + t.daynight + t.view + t.render;
  PERF.calls = renderer.info.render.calls;
  PERF.tris = renderer.info.render.triangles;
  PERF.hist.push({ cpu: +PERF.cpu.toFixed(2), calls: PERF.calls, tris: PERF.tris });
  if (PERF.hist.length > 20) PERF.hist.shift();
  PERF.n = 0;
  perfDegrade(performance.now());
}
/* الميزانية اتملت؟ أقل حاجة تأثيرًا تنزل لوحدها — بعد تسخين وتأكيد، وبطلوع كمان */
function perfDegrade(now) {
  if (!PERF.enabled) return;
  /* 1) فترة تسخين: أول 3 ثواني أو أول 60 فريم متتحسبش */
  if (now - PERF.boot < PERF.WARMUP_MS || PERF.frames < PERF.WARMUP_FRAMES) return;
  /* 2) تهدئة بعد أي تغيير عشان مفيش وميض */
  if (now < PERF.cooldownUntil) return;
  const avg = PERF.avg;
  if (avg > PERF.LOW_LIMIT) {
    PERF.highSince = 0;
    if (!PERF.lowSince) PERF.lowSince = now;
    /* 3) التنزيل بعد 2.5 ثانية متصلة واطي */
    if (now - PERF.lowSince >= PERF.LOW_MS) { applyStep(-1, now); PERF.lowSince = now; }
  } else if (avg < PERF.HIGH_LIMIT) {
    PERF.lowSince = 0;
    if (!PERF.highSince) PERF.highSince = now;
    /* 4) الطلوع بعد 10 ثواني متصلة مرتاح */
    if (now - PERF.highSince >= PERF.HIGH_MS) { applyStep(1, now); PERF.highSince = now; }
  } else {
    PERF.lowSince = 0; PERF.highSince = 0;
  }
}

/* سلّم بالترتيب: أول ما ينزل هو أول ما يطلع */
const PERF_LADDER = ['tilt', 'particles', 'shadowSize', 'walkers', 'cars'];
function applyStep(dir, now) {
  if (dir < 0) {
    const next = PERF_LADDER.find(function (k) { return PERF.drops.indexOf(k) < 0; });
    if (!next) return;
    PERF.drops.push(next);
    setFeature(next, false);
  } else {
    if (!PERF.drops.length) return;
    const back = PERF.drops.pop();
    setFeature(back, true);
  }
  PERF.cooldownUntil = now + PERF.COOLDOWN_MS;
  PERF.log.push({ at: Math.round(now - PERF.boot), dir: dir < 0 ? 'down' : 'up', avg: +PERF.avg.toFixed(1) });
  if (PERF.log.length > 20) PERF.log.shift();
}
function setFeature(k, on) {
  if (k === 'tilt') { if (typeof window.__setTilt === 'function') window.__setTilt(on); }
  else if (k === 'particles') { PERF.q.weather = on; if (WEATHER.mesh) WEATHER.mesh.visible = on; }
  else if (k === 'shadowSize') { renderer.shadowMap.enabled = on; scene.traverse(function (o) { if (o.material) o.material.needsUpdate = true; }); }
  else if (k === 'walkers') { PERF.q.walkers = on ? 1 : 0.45; syncWalkers(); }
  else if (k === 'cars') { PERF.q.cars = on ? 1 : 0.6; syncTraffic(); }
}
let monthTimer = 0;
const FPS = { frames: 0, t0: performance.now(), fps: 0, worst: 999, samples: [] };
/* ---------- Tilt-shift: نص الدقة، 9 عينات، ويقفل لوحده لو الفريمات نزلت ---------- */
const TILT = { on: true, strength: 0.9, rt: null, w: 0, h: 0, quad: null, quadCam: null, quadScene: null, cost: 0 };
const _tiltParam = new URLSearchParams(location.search).get('tilt');
if (_tiltParam === '0') TILT.on = false;

function buildTilt() {
  if (TILT.quad) return;
  TILT.rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  TILT.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  TILT.quadScene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: TILT.rt.texture }, uTexel: { value: new THREE.Vector2(1, 1) }, uStrength: { value: TILT.strength } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uStrength; varying vec2 vUv;',
      'void main(){',
      '  float d = abs(vUv.y - 0.5) * 2.0;',
      '  float b = smoothstep(0.30, 1.0, d) * uStrength;',
      '  vec2 o = uTexel * b;',
      '  vec4 c = texture2D(tDiffuse, vUv) * 0.28;',
      '  c += texture2D(tDiffuse, vUv + vec2(0.0, o.y)) * 0.14;',
      '  c += texture2D(tDiffuse, vUv - vec2(0.0, o.y)) * 0.14;',
      '  c += texture2D(tDiffuse, vUv + vec2(o.x, 0.0)) * 0.12;',
      '  c += texture2D(tDiffuse, vUv - vec2(o.x, 0.0)) * 0.12;',
      '  c += texture2D(tDiffuse, vUv + vec2(o.x * 0.7, o.y * 0.7)) * 0.10;',
      '  c += texture2D(tDiffuse, vUv - vec2(o.x * 0.7, o.y * 0.7)) * 0.10;',
      '  c += texture2D(tDiffuse, vUv + vec2(o.x * 0.7, -o.y * 0.7)) * 0.05;',
      '  c += texture2D(tDiffuse, vUv - vec2(o.x * 0.7, -o.y * 0.7)) * 0.05;',
      '  c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c.rgb));',
      '  gl_FragColor = c;',
      '}'
    ].join('\n'),
    depthTest: false, depthWrite: false
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  TILT.quadScene.add(quad);
  TILT.quad = quad;
  TILT.mat = mat;
}

function tiltResize() {
  const c = renderer.domElement;
  const w = Math.max(2, Math.floor(c.width * 0.75));
  const h = Math.max(2, Math.floor(c.height * 0.75));
  if (w === TILT.w && h === TILT.h) return;
  TILT.w = w; TILT.h = h;
  TILT.rt.setSize(w, h);
  if (TILT.mat) TILT.mat.uniforms.uTexel.value.set(1 / w, 1 / h);
}

function renderFrame() {
  if (!TILT.on) { renderer.render(scene, camera); return; }
  buildTilt();
  tiltResize();
  renderer.setRenderTarget(TILT.rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const _t = performance.now();
  renderer.render(TILT.quadScene, TILT.quadCam);
  TILT.cost = TILT.cost ? TILT.cost * 0.9 + (performance.now() - _t) * 0.1 : (performance.now() - _t);
}

function animate(now){
  requestAnimationFrame(animate);
  FPS.frames++;
  if (now - FPS.t0 >= 1000) {
    FPS.fps = Math.round(FPS.frames * 1000 / (now - FPS.t0));
    FPS.frames = 0; FPS.t0 = now;
    FPS.samples.push(FPS.fps);
    if (FPS.samples.length > 30) FPS.samples.shift();
  }
  const dt = Math.min(now - lastTime, 250);
  lastTime = now;
  if (!document.hidden) {
    const _t0 = performance.now();
    let _a = _t0;
    monthTimer += dt;
    if (monthTimer > CONFIG.MONTH_MS) {
      monthTimer = 0;
      onMonth();
    }
    PERF.acc.month += performance.now() - _a; _a = performance.now();
    updateTraffic(dt / 1000);
    PERF.acc.traffic += performance.now() - _a; _a = performance.now();
    updateWalkers(dt / 1000);
    PERF.acc.walkers += performance.now() - _a; _a = performance.now();
    updateMetroTrains(dt / 1000);
    PERF.acc.trains += performance.now() - _a; _a = performance.now();
    updateWeather(dt / 1000);
    PERF.acc.weather += performance.now() - _a; _a = performance.now();
    stepAnims(dt);
    PERF.acc.anims += performance.now() - _a; _a = performance.now();
    updateDayNight(dt / 1000);
    PERF.acc.daynight += performance.now() - _a; _a = performance.now();
    if (Math.abs(viewSize - viewTarget) > 0.02) {
      viewSize += (viewTarget - viewSize) * Math.min(1, dt / 140);
      applyFrustum();
    }
    updateLOD();
    updateOcclusion();
    PERF.acc.view += performance.now() - _a; _a = performance.now();
    renderFrame();
    PERF.acc.render += performance.now() - _a;
    const _frame = performance.now() - _t0;
    PERF.n++;
    PERF.frames++;
    PERF.avg = PERF.avg ? PERF.avg * 0.92 + _frame * 0.08 : _frame;
    PERF.worst = Math.max(PERF.worst, _frame);
    if (PERF.n >= 12) perfTick();
  }
}


/* ============================================================
   مترو المدينة — الخطوط والمحطات والركاب والقطارات
   ============================================================ */
let metroTrains = [];

function stationAt(gx, gz) {
  return state.metro.stations.find(function (s) { return s.x === gx && s.z === gz; }) || null;
}
function stationById(id) {
  return state.metro.stations.find(function (s) { return s.id === id; }) || null;
}
function lineById(id) {
  return state.metro.lines.find(function (l) { return l.id === id; }) || null;
}
function lineStations(l) {
  return l.stations.map(stationById).filter(Boolean);
}

/* مسار على شكل L بين محطتين: كل البلاطات اللي النفق بيمر عليها */
function pathTiles(a, b) {
  const out = [{ x: a.x, z: a.z }];
  let x = a.x, z = a.z;
  while (x !== b.x) { x += Math.sign(b.x - x); out.push({ x: x, z: z }); }
  while (z !== b.z) { z += Math.sign(b.z - z); out.push({ x: x, z: z }); }
  return out;
}
function linePath(l) {
  const st = lineStations(l);
  const tiles = [];
  for (let i = 0; i < st.length - 1; i++) {
    const seg = pathTiles(st[i], st[i + 1]);
    for (let k = (i === 0 ? 0 : 1); k < seg.length; k++) tiles.push(seg[k]);
  }
  return tiles;
}
function lineCost(a, b) {
  return (Math.abs(a.x - b.x) + Math.abs(a.z - b.z)) * METRO.tileCost;
}

/* الوظايف اللي جنب المحطة (مشي) */
function stationJobs(st) {
  let j = 0;
  for (const b of state.buildings) {
    if (b.cond === 'abandoned') continue;
    const d = BUILDINGS[b.type];
    if (!d || !d.jobs) continue;
    if (Math.abs(b.x - st.x) + Math.abs(b.z - st.z) <= 3) {
      j += d.jobs * (1 + ((b.lv || 1) - 1) * 0.55) * (hasRoad(b.x, b.z) ? 1 : 0.4);
    }
  }
  return j;
}

/* المحطات المربوطة ببعض في نفس الشبكة */
function stationComponents() {
  const parent = {};
  function find(id) {
    if (parent[id] === undefined) { parent[id] = id; return id; }
    if (parent[id] !== id) parent[id] = find(parent[id]);
    return parent[id];
  }
  function uni(a, b) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  }
  state.metro.stations.forEach(function (st) { find(st.id); });
  state.metro.lines.forEach(function (l) {
    for (let i = 1; i < l.stations.length; i++) uni(l.stations[i - 1], l.stations[i]);
  });
  const comp = {}, rootOf = {};
  state.metro.stations.forEach(function (st) {
    const r = find(st.id);
    rootOf[st.id] = r;
    if (!comp[r]) comp[r] = [];
    comp[r].push(st);
  });
  return { comp: comp, rootOf: rootOf };
}

/* قلب النظام: كل وظيفة في المدينة، السكان بيوصلوها إزاي؟
   مشي (4 بلاطات) = كاملة · مترو (محطة جنب الشغل وشبكة فيها محطة جنب البيوت) = 90% · عربية = بتقل كل ما المدينة كبرت */
function metroAccess(s) {
  const net = stationComponents();
  const homes = [], jobsB = [];
  for (const b of state.buildings) {
    const d = BUILDINGS[b.type];
    if (!d || b.cond === 'abandoned') continue;
    const lvF = 1 + ((b.lv || 1) - 1) * 0.55;
    const accF = hasRoad(b.x, b.z) ? 1 : 0.4;
    if (d.homes) homes.push({ x: b.x, z: b.z, homes: d.homes * lvF * accF });
    if (d.jobs) jobsB.push({ x: b.x, z: b.z, jobs: d.jobs * lvF * accF });
  }
  const stationHomes = {};
  state.metro.stations.forEach(function (st) {
    let h = 0;
    homes.forEach(function (o) {
      if (Math.abs(o.x - st.x) + Math.abs(o.z - st.z) <= METRO.catchR) h += o.homes;
    });
    stationHomes[st.id] = h;
  });
  const compHomes = {};
  Object.keys(net.comp).forEach(function (root) {
    let h = 0;
    net.comp[root].forEach(function (st) { h += stationHomes[st.id] || 0; });
    compHomes[root] = h;
  });
  const carFactor = clamp(0.55 - state.pop / 6000, 0.22, 0.55);
  let accessJobs = 0, served = 0;
  jobsB.forEach(function (j) {
    let walk = false;
    for (const h of homes) {
      if (Math.abs(h.x - j.x) + Math.abs(h.z - j.z) <= METRO.walkR) { walk = true; break; }
    }
    if (walk) { accessJobs += j.jobs; served += j.jobs; return; }
    let st = null, best = 99;
    for (const cand of state.metro.stations) {
      const dd = Math.abs(cand.x - j.x) + Math.abs(cand.z - j.z);
      if (dd <= METRO.jobR && dd < best) { best = dd; st = cand; }
    }
    if (st && compHomes[net.rootOf[st.id]] > 0) { accessJobs += j.jobs * 0.9; served += j.jobs; return; }
    accessJobs += j.jobs * carFactor;
  });
  let metroHomes = 0;
  homes.forEach(function (h) {
    for (const st of state.metro.stations) {
      if (Math.abs(h.x - st.x) + Math.abs(h.z - st.z) <= METRO.catchR) { metroHomes += h.homes; return; }
    }
  });
  s.accessJobs = Math.round(accessJobs);
  s.servedJobs = Math.round(served);
  s.metroHomes = metroHomes;
  s.metroShare = s.homes > 0 ? clamp(metroHomes / s.homes, 0, 1) : 0;
  s.carFactor = carFactor;
  s.stations = state.metro.stations.length;
  s.lines = state.metro.lines.length;
  s.rideCap = state.metro.stations.length * METRO.ridePerStation;
  s.riders = Math.round(Math.min(state.pop, s.rideCap));
  s.orphanStations = state.metro.stations.filter(function (st) {
    return !state.metro.lines.some(function (l) { return l.stations.indexOf(st.id) >= 0; });
  }).length;
  return s;
}

/* ---------- رسم المترو على الخريطة ---------- */
/* الكوبري المعلّق: عمود + كمرة + خط ملوّن فوقها + قطر بيمشي عليها */
const METRO_BEAM_GEO = new THREE.BoxGeometry(0.62, 0.14, 1.06);
const METRO_BEAM_MAT = new THREE.MeshStandardMaterial({ color: 0xd3ccbc, roughness: 0.8, metalness: 0.05 });
const METRO_LINE_GEO = new THREE.BoxGeometry(0.12, 0.045, 1.06);
const METRO_WALL_GEO = new THREE.BoxGeometry(0.05, 0.15, 1.06);
const METRO_WALL_MAT = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.75, metalness: 0.04 });
const METRO_RAIL_GEO = new THREE.BoxGeometry(0.045, 0.035, 1.06);
const METRO_RAIL_MAT = new THREE.MeshStandardMaterial({ color: 0x59636d, roughness: 0.45, metalness: 0.55 });
const METRO_PILLAR_GEO = new THREE.BoxGeometry(0.17, 1.42, 0.17);
const METRO_PILLAR_MAT = new THREE.MeshStandardMaterial({ color: 0xb8b1a2, roughness: 0.9, metalness: 0.03 });
const METRO_SHADOW_GEO = new THREE.BoxGeometry(0.34, 0.02, 1.0);
const METRO_SHADOW_MAT = new THREE.MeshBasicMaterial({ color: 0x1b2731, transparent: true, opacity: 0.18, depthWrite: false });
const METRO_PLAT_GEO = new THREE.BoxGeometry(0.9, 0.12, 1.26);
const METRO_PLAT_MAT = new THREE.MeshStandardMaterial({ color: 0xe4ddcd, roughness: 0.8, metalness: 0.03 });
const METRO_CANOPY_GEO = new THREE.BoxGeometry(0.92, 0.06, 1.3);
const METRO_CANOPY_MAT = new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: 0.7 });
const METRO_POST_GEO = new THREE.BoxGeometry(0.075, 0.58, 0.075);
const METRO_POST_MAT = new THREE.MeshStandardMaterial({ color: 0x6f7b84, roughness: 0.6, metalness: 0.3 });
const METRO_HOUSE_GEO = new THREE.BoxGeometry(0.78, 0.92, 0.62);
const METRO_HOUSE_MAT = new THREE.MeshStandardMaterial({ color: 0xe8e1d1, roughness: 0.85 });
const METRO_GLASS_GEO = new THREE.BoxGeometry(0.82, 0.34, 0.66);
const METRO_GLASS_MAT = new THREE.MeshStandardMaterial({ color: 0x5f8fa8, roughness: 0.25, metalness: 0.5 });
const METRO_ROOF_GEO = new THREE.BoxGeometry(0.9, 0.1, 0.74);
const METRO_ROOF_MAT = new THREE.MeshStandardMaterial({ color: 0x2b3944, roughness: 0.75 });
const METRO_TRAIN_GEO = new THREE.BoxGeometry(0.46, 0.36, 1.0);
const METRO_CAB_GEO = new THREE.BoxGeometry(0.34, 0.14, 0.66);
const METRO_CAB_MAT = new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: 0.7 });

function lineMat(l) {
  return new THREE.MeshStandardMaterial({ color: l.color, roughness: 0.55, metalness: 0.12 });
}

function rebuildMetro() {
  while (metroGroup.children.length) metroGroup.remove(metroGroup.children[0]);
  metroTrains = [];
  const BEAM_Y = 1.42;

  state.metro.lines.forEach(function (l) {
    const tiles = linePath(l);
    if (tiles.length < 2) return;
    const mat = lineMat(l);
    /* ظل خفيف على الأرض بيوضّح مسار الخط */
    tiles.forEach(function (t) {
      const sh = new THREE.Mesh(METRO_SHADOW_GEO, METRO_SHADOW_MAT);
      sh.position.set(t.x - HALF, 0.02, t.z - HALF);
      metroGroup.add(sh);
    });
    /* الكمرة + الخط الملوّن + الأعمدة */
    for (let k = 1; k < tiles.length; k++) {
      const a = tiles[k - 1], b = tiles[k];
      const cx = (a.x + b.x) / 2 - HALF, cz = (a.z + b.z) / 2 - HALF;
      const along = a.x !== b.x;
      const beam = new THREE.Mesh(METRO_BEAM_GEO, METRO_BEAM_MAT);
      beam.position.set(cx, BEAM_Y, cz);
      beam.castShadow = true; beam.receiveShadow = true;
      if (along) beam.rotation.y = Math.PI / 2;
      metroGroup.add(beam);
      /* حواجز على الحرفين + سكة على السطح + خط ملوّن في النص */
      [-0.29, 0.29].forEach(function (off) {
        const wall = new THREE.Mesh(METRO_WALL_GEO, METRO_WALL_MAT);
        wall.position.set(along ? cx : cx + off, BEAM_Y + 0.14, along ? cz + off : cz);
        wall.rotation.y = along ? Math.PI / 2 : 0;
        wall.castShadow = true;
        metroGroup.add(wall);
      });
      [-0.11, 0.11].forEach(function (off) {
        const rail = new THREE.Mesh(METRO_RAIL_GEO, METRO_RAIL_MAT);
        rail.position.set(along ? cx : cx + off, BEAM_Y + 0.1, along ? cz + off : cz);
        rail.rotation.y = along ? Math.PI / 2 : 0;
        metroGroup.add(rail);
      });
      const line = new THREE.Mesh(METRO_LINE_GEO, mat);
      line.position.set(cx, BEAM_Y + 0.16, cz);
      if (along) line.rotation.y = Math.PI / 2;
      metroGroup.add(line);
      /* العمود بينزل على أرض فاضية بس — مش جوه مبنى ولا محطة */
      if (k % 2 === 1 && !cellAt(a.x, a.z) && !stationAt(a.x, a.z)) {
        const pil = new THREE.Mesh(METRO_PILLAR_GEO, METRO_PILLAR_MAT);
        pil.position.set(a.x - HALF, BEAM_Y / 2, a.z - HALF);
        pil.castShadow = true;
        metroGroup.add(pil);
      }
    }
    const tm = new THREE.Mesh(METRO_TRAIN_GEO, METRO_CAB_MAT);
    tm.castShadow = true;
    const car2 = new THREE.Mesh(METRO_TRAIN_GEO, METRO_CAB_MAT);
    car2.position.z = -1.12;
    car2.castShadow = true;
    const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 1.02), mat);
    stripe2.position.set(0, -0.09, -1.12);
    car2.add(stripe2);
    const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.94), new THREE.MeshStandardMaterial({ color: 0x1b2731, roughness: 0.25, metalness: 0.5 }));
    win2.position.set(0, 0.03, -1.12);
    car2.add(win2);
    tm.add(car2);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 1.02), mat);
    stripe.position.y = -0.09;
    tm.add(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.94), new THREE.MeshStandardMaterial({ color: 0x1b2731, roughness: 0.25, metalness: 0.5 }));
    win.position.y = 0.03;
    tm.add(win);
    const roofBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 0.7 }));
    roofBox.position.y = 0.2;
    tm.add(roofBox);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.05), new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 0.8, roughness: 0.4 }));
    lamp.position.set(0, -0.02, 0.52);
    tm.add(lamp);
    metroGroup.add(tm);
    metroTrains.push({ mesh: tm, path: tiles, s: 0, dir: 1, speed: 2.4 });
  });

  /* المحطات: مبنى في الشارع + رصيف معلّق + مظلّة + لافتة بلون الخط */
  state.metro.stations.forEach(function (st) {
    const g = new THREE.Group();
    const lines = state.metro.lines.filter(function (l) { return l.stations.indexOf(st.id) >= 0; });
    const cols = lines.length ? lines.map(function (l) { return l.color; }) : [0x8a8f96];

    const house = new THREE.Mesh(METRO_HOUSE_GEO, METRO_HOUSE_MAT);
    house.position.set(0, 0.46, -0.32);
    house.castShadow = true; house.receiveShadow = true;
    g.add(house);
    const glass = new THREE.Mesh(METRO_GLASS_GEO, METRO_GLASS_MAT);
    glass.position.set(0, 0.62, -0.32);
    g.add(glass);
    const roof = new THREE.Mesh(METRO_ROOF_GEO, METRO_ROOF_MAT);
    roof.position.set(0, 0.98, -0.32);
    roof.castShadow = true;
    g.add(roof);

    const plat = new THREE.Mesh(METRO_PLAT_GEO, METRO_PLAT_MAT);
    plat.position.set(0, BEAM_Y - 0.02, 0);
    plat.castShadow = true; plat.receiveShadow = true;
    g.add(plat);
    const canopy = new THREE.Mesh(METRO_CANOPY_GEO, METRO_CANOPY_MAT);
    canopy.position.set(0, BEAM_Y + 0.62, 0);
    canopy.castShadow = true;
    g.add(canopy);
    [[-0.42, -0.68], [0.42, -0.68], [-0.42, 0.68], [0.42, 0.68]].forEach(function (p) {
      const post = new THREE.Mesh(METRO_POST_GEO, METRO_POST_MAT);
      post.position.set(p[0], BEAM_Y + 0.29, p[1]);
      g.add(post);
    });
    /* سلّم نازل من الرصيف للشارع */
    const stairMat = new THREE.MeshStandardMaterial({ color: 0xbfb8a8, roughness: 0.85 });
    const stair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 1.25), stairMat);
    stair.position.set(0.62, BEAM_Y * 0.52, 0);
    stair.rotation.z = -0.62;
    stair.castShadow = true;
    g.add(stair);
    const landing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.6), stairMat);
    landing.position.set(0.86, 0.05, 0.42);
    g.add(landing);
    cols.slice(0, 2).forEach(function (c, i) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.13, 0.1), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.2 }));
      sign.position.set(0, BEAM_Y + 0.5 - i * 0.14, 0.68);
      g.add(sign);
    });
    g.position.set(st.x - HALF, 0, st.z - HALF);
    metroGroup.add(g);
  });
}

let metroSfxT = 0;
function updateMetroTrains(dt) {
  metroSfxT += dt;
  if (metroSfxT > 22 && metroTrains.length && !document.hidden) { metroSfxT = 0; SND.train(); }
  for (const t of metroTrains) {
    const len = t.path.length - 1;
    if (len < 1) continue;
    t.s += dt * t.speed * t.dir;
    if (t.s >= len) { t.s = len; t.dir = -1; }
    else if (t.s <= 0) { t.s = 0; t.dir = 1; }
    const i = Math.floor(t.s), f = t.s - i;
    const a = t.path[i], b = t.path[Math.min(i + 1, len)];
    t.mesh.position.set(a.x + (b.x - a.x) * f - HALF, 1.66, a.z + (b.z - a.z) * f - HALF);
    t.mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  }
}

/* ---------- بناء المحطات ومد الخطوط ---------- */
function placeStation(gx, gz) {
  if (occupied(gx, gz)) { toast('في مبنى هنا — المحطة على أرض فاضية'); SND.err(); return; }
  if (stationAt(gx, gz)) { toast('في محطة هنا بالفعل'); SND.err(); return; }
  if (!hasRoad(gx, gz)) { toast('المحطة لازم تكون جنب طريق'); SND.err(); return; }
  if (state.coins < METRO.stationCost) { toast('المحطة بـ' + AD(METRO.stationCost) + ' عملة'); SND.err(); return; }
  state.coins -= METRO.stationCost;
  const st = { id: 'S' + (state.metro.seq++), x: gx, z: gz };
  state.metro.stations.push(st);
  rebuildMetro();
  updateHUD(); queueSave();
  SND.station(); buzz(14);
  toast('محطة جديدة (' + AD(state.metro.stations.length) + ') — دلوقتي اوصلها بخط من «خط»');
}

function metroLineTap(gx, gz) {
  const st = stationAt(gx, gz);
  if (!st) { toast('دوس على محطة مترو عشان تبدأ أو تمد الخط'); SND.err(); return; }
  const draw = state.metroDraw;
  if (!draw) {
    let ln = null;
    for (const l of state.metro.lines) {
      if (l.stations[0] === st.id || l.stations[l.stations.length - 1] === st.id) { ln = l; break; }
    }
    if (ln) {
      state.metroDraw = { line: ln.id, from: st.id };
      toast('بتمد ' + ln.name + ' — دوس على المحطة اللي بعدها');
    } else {
      const id = 'L' + (state.metro.seq++);
      const line = {
        id: id,
        name: 'خط ' + (state.metro.lines.length + 1),
        color: METRO.colors[state.metro.lines.length % METRO.colors.length],
        stations: [st.id]
      };
      state.metro.lines.push(line);
      state.metroDraw = { line: id, from: st.id };
      toast('ابتدى خط جديد — دوس على المحطة اللي بعدها');
    }
    rebuildMetro(); updateHUD(); SND.tap();
    return;
  }
  const line = lineById(draw.line);
  if (!line) { state.metroDraw = null; return; }
  if (draw.from === st.id) { finishLine(); return; }
  if (line.stations.indexOf(st.id) >= 0) { finishLine(); return; }
  const from = stationById(draw.from);
  if (!from) { state.metroDraw = null; return; }
  const cost = lineCost(from, st);
  if (state.coins < cost) { toast('محتاج ' + AD(cost) + ' عملة للمسار'); SND.err(); return; }
  state.coins -= cost;
  line.stations.push(st.id);
  state.metroDraw.from = st.id;
  rebuildMetro(); updateHUD(); queueSave();
  SND.rail(); buzz(10);
  toast(line.name + ': ' + AD(line.stations.length) + ' محطات · ' + AD(cost) + ' عملة');
}

function finishLine() {
  const d = state.metroDraw;
  state.metroDraw = null;
  const line = d ? lineById(d.line) : null;
  if (line && line.stations.length < 2) {
    state.metro.lines = state.metro.lines.filter(function (l) { return l.id !== line.id; });
    toast('الخط اتشال — محتاج محطتين على الأقل');
  } else if (line) {
    toast(line.name + ' جاهز · ' + AD(line.stations.length) + ' محطات · ' + AD(Math.round(STATS.riders)) + ' راكب');
    SND.station(); buzz([12, 40, 12]);
  }
  rebuildMetro(); updateHUD(); queueSave();
}

function removeLine(id) {
  state.metro.lines = state.metro.lines.filter(function (l) { return l.id !== id; });
  if (state.metroDraw && state.metroDraw.line === id) state.metroDraw = null;
  rebuildMetro(); updateHUD(); queueSave();
}

function removeStationAt(gx, gz) {
  const st = stationAt(gx, gz);
  if (!st) return false;
  state.metro.stations = state.metro.stations.filter(function (x) { return x.id !== st.id; });
  state.metro.lines.forEach(function (l) {
    l.stations = l.stations.filter(function (id) { return id !== st.id; });
  });
  state.metro.lines = state.metro.lines.filter(function (l) { return l.stations.length >= 2; });
  if (state.metroDraw && state.metroDraw.from === st.id) state.metroDraw = null;
  return true;
}

/* ---------- لوحة المترو ---------- */
function openMetro() {
  const s = STATS || recalc();
  const pct = function (v) { return AD(Math.round(v * 100)) + '%'; };
  const rows = [
    ['المحطات', AD(s.stations), s.orphanStations ? AD(s.orphanStations) + ' مش على خط' : 'كلها موصولة'],
    ['الخطوط', AD(s.lines), ''],
    ['الركاب', formatNum(s.riders) + ' / ' + formatNum(s.rideCap), s.rideCap && s.riders >= s.rideCap ? 'مزدحم' : 'فيه مكان'],
    ['سكان جنب محطة', pct(s.metroShare), ''],
    ['وظايف موصولة', formatNum(s.accessJobs) + ' / ' + formatNum(s.jobs), 'منها ' + formatNum(s.servedJobs) + ' بمشي أو مترو'],
    ['دخل التذاكر', AD(Math.round(s.riders * METRO.fare * 10) / 10) + ' في الثانية', '']
  ];
  const grid = '<div class="stat-grid">' + rows.map(function (r) {
    return '<div class="stat-cell"><span class="k">' + r[0] + '</span><span class="v">' + r[1] + '</span>' +
      (r[2] ? '<span class="h">' + r[2] + '</span>' : '') + '</div>';
  }).join('') + '</div>';
  const lines = state.metro.lines.map(function (l) {
    const hex = l.color.toString(16).padStart(6, '0');
    return '<div class="opt-row"><span><b style="color:#' + hex + '">■</b> ' + l.name + ' · ' +
      AD(l.stations.length) + ' محطات · ' + AD(linePath(l).length) + ' بلاطة</span>' +
      '<button class="sim-btn" style="padding:3px 9px;font-size:10px" data-delline="' + l.id + '">شطب</button></div>';
  }).join('');
  const hint = '<div class="opt-row"><div style="font-size:10px;line-height:1.5">المترو بيوصّل البيوت بالوظايف البعيدة. ' +
    'من غير مترو العربية بتوصل ' + pct(s.carFactor) + ' بس من الوظايف البعيدة، وكل ما المدينة كبرت النسبة دي بتقل. ' +
    'المحطة بتخدم كل بيت في مسافة ' + AD(METRO.catchR) + ' بلاطة حواليها.</div></div>';
  openModal('مترو المدينة', grid + hint + (lines
    ? '<div class="rep-head small">الخطوط</div>' + lines
    : '<div class="opt-row"><div>مفيش خطوط لسه — من صينية البناء اختار «مترو» وابدأ بمحطة.</div></div>'));
}
document.getElementById('modalBody').addEventListener('click', function (e) {
  const b = e.target.closest('[data-delline]');
  if (!b) return;
  removeLine(b.dataset.delline);
  toast('الخط اتشطب');
  openMetro();
});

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
  const box3 = document.getElementById('trayPage3');
  if (box3) {
    const items = [
      { k: 'metro_station', ic: 'ic-map', nm: 'محطة', pr: AD(METRO.stationCost) },
      { k: 'metro_line', ic: 'ic-road', nm: 'خط', pr: AD(METRO.tileCost) + '/بلاطة' },
      { k: 'metro_end', ic: 'ic-check', nm: 'إنهاء', pr: '' }
    ];
    box3.innerHTML = items.map(function (it) {
      return '<button class="build-item" data-build="' + it.k + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#' + it.ic + '"/></svg>' +
        '<small>' + it.nm + '</small>' + (it.pr ? '<span class="price">' + it.pr + '</span>' : '') + '</button>';
    }).join('');
  }
}

function syncTray() {
  document.querySelectorAll('#trayPage3 .build-item').forEach((el) => {
    el.classList.toggle('active', state.selectedBuild === el.dataset.build);
  });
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
  ['1', '2', '3'].forEach(function (k) {
    const el = document.getElementById('trayPage' + k);
    if (el) el.hidden = k !== p;
  });
}

/* أدوات المترو من الصينية */
function selectMetroTool(key) {
  if (key === 'metro_end') { finishLine(); SND.tap(); return; }
  if (state.metroDraw) finishLine();
  state.selectedBuild = key;
  syncTray();
  SND.tap();
  toast(key === 'metro_station'
    ? 'دوس على أرض فاضية جنب طريق — المحطة ' + AD(METRO.stationCost) + ' عملة'
    : 'دوس على محطة تبدأ خط جديد، وبعدها المحطات واحدة واحدة. «إنهاء» يقفل الخط');
}

function selectBuild(key) {
  if (state.metroDraw) finishLine();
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
  if (key.indexOf('metro_') === 0) { selectMetroTool(key); return; }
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
  const pct = (v) => AD(Math.round(v * 100)) + '%';
  const rows = [
    ['السكان', formatNum(state.pop), `${AD(Math.round(s.homes))} مسكن`],
    ['الوظائف', AD(Math.round(s.jobs)), s.unemployment > 0.02 ? `بطالة ${pct(s.unemployment)}` : 'كل الناس شغالة'],
    ['الرضا', AD(Math.floor(state.happy)) + '%', ''],
    ['الكهرباء', `${AD(s.powerDemand)} / ${AD(s.capPower)}`, s.powerGap ? 'ناقصة' : 'مستقرة'],
    ['المياه', `${AD(s.waterDemand)} / ${AD(s.capWater)}`, s.waterGap ? 'ناقصة' : 'مستقرة'],
    ['مدارس', `${AD(s.service.edu)} / ${AD(s.need.edu)}`, ''],
    ['مستشفيات', `${AD(s.service.health)} / ${AD(s.need.health)}`, ''],
    ['شرطة', `${AD(s.service.safety)} / ${AD(s.need.safety)}`, ''],
    ['المباني', AD(s.total), `${AD(s.roads)} بلاطة طريق`],
    ['من غير طريق', AD(s.offRoad), s.offRoad ? 'دخلهم ضعيف' : 'كله موصول'],
    ['وظايف موصولة', formatNum(s.accessJobs), `من ${formatNum(s.jobs)} وظيفة`],
    ['المترو', AD(s.stations) + ' محطة', AD(s.lines) + ' خط · ' + formatNum(s.riders) + ' راكب'],
    ['دخل الشهر', formatNum(state.monthIncome), `${AD(Math.round(incomeRate()))} في الثانية`],
    ['الموسم', s.season.name, '']
  ];
  const goal = '<div class="rep-head small">هدف المدينة الكبير</div>' + goalRows().map(function (r) {
    const pct = Math.min(100, Math.round(r.p * 100));
    return '<div class="opt-row"><span>' + r.k + '</span><b>' + r.ar + '</b></div>' +
      '<div style="height:5px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden;margin:-3px 0 2px"><i style="display:block;height:100%;width:' + pct + '%;background:' + (pct >= 100 ? '#66bb6a' : '#ffd54f') + '"></i></div>';
  }).join('');
  openModal('نظرة عامة على المدينة', goal + '<div class="stat-grid">' + rows.map((r) =>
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
    ['الرضا', AD(Math.floor(state.happy)) + '%'],
    ['مباني من غير طريق', AD(s.offRoad)]
  ];
  let html = `<div class="rep-head">${MONTHS[state.date.m]} ${AD(state.date.y)} · ${s.season.name}</div>` +
    '<div class="stat-grid">' + rows.map((x) => `<div class="stat-cell"><span class="k">${x[0]}</span><span class="v">${x[1]}</span></div>`).join('') + '</div>';
  if (r) {
    html += `<div class="rep-head small">تقرير ${MONTHS[r.m]} ${AD(r.y)}</div>` +
      `<div class="opt-row"><span>الدخل</span><b>${formatNum(r.income)}</b></div>` +
      `<div class="opt-row"><span>تغيّر السكان</span><b>${r.popDelta >= 0 ? '+' : '−'}${AD(Math.abs(r.popDelta))}</b></div>` +
      `<div class="opt-row"><span>الرضا وقتها</span><b>${AD(r.happy)}%</b></div>` +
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
    if (k === 'star') { openMetro(); return; }
    const map = {
      road:   ['تخطيط الطرق', 'اختار «طرق» من صينية البناء واسحب على الأرض لرسم طريق. أي مبنى جنبه طريق دخله كامل، واللي من غير طريق دخله ضعيف.'],
      chat:   ['المحادثة العامة', `أهلاً بك أيها العمدة! المدينة فيها ${formatNum(state.pop)} ساكن ورضاهم ${AD(Math.floor(state.happy))}%.`],
      star:   ['التقييم والنجوم', `سكان المدينة راضون بنسبة ${AD(Math.floor(state.happy))}% · ${AD(cityAlerts().length)} تنبيه مفتوح`],
      book:   ['دليل العمدة', '1) ارسم طرق. 2) ابنِ سكني جنب الطريق. 3) افتح تجاري وصناعي عشان الوظائف. 4) راقب الكهرباء والمياه وابنِ محطة وبرج مياه قبل ما ينقصوا. 5) الخدمات (مدارس، مستشفيات، شرطة) بترفع الرضا. 6) المدينة مش بتكبر بالبيوت لوحدها: السكان محتاجين يوصلوا للوظايف. من غير مترو العربية بتوصل جزء بس، وكل ما تكبر النسبة بتقل — ابنِ محطات وامد خطوط بينها.'],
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
document.getElementById('ev1').addEventListener('click', openQuests);
document.getElementById('ev2').addEventListener('click', openReport);
document.getElementById('ev3').addEventListener('click', openMetro);
document.getElementById('btnMetro').addEventListener('click', openMetro);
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
document.getElementById('btnClub').addEventListener('click', () => openModal('النادي', `<div class="opt-row"><div>أنشئ ناديك وادعُ أصدقاءك.</div></div>`));
document.getElementById('btnCollapse').addEventListener('click', () => {
  const pod = document.querySelector('.social-pod');
  pod.style.display = pod.style.display === 'none' ? 'flex' : 'none';
});

/* ---------- هدف المدينة الكبير + شاشة النهاية ---------- */
const GOAL = { pop: 4000, happy: 75, share: 0.6, jobs: 1 };
function goalRows() {
  const s = STATS || recalc();
  return [
    { k: 'سكان المدينة', v: state.pop, need: GOAL.pop, ar: AD(Math.floor(state.pop)) + ' / ' + AD(GOAL.pop), p: state.pop / GOAL.pop },
    { k: 'رضا السكان', v: state.happy, need: GOAL.happy, ar: AD(Math.floor(state.happy)) + '% / ' + AD(GOAL.happy) + '%', p: state.happy / GOAL.happy },
    { k: 'سكان جنب مترو', v: s.metroShare, need: GOAL.share, ar: AD(Math.round(s.metroShare * 100)) + '% / ' + AD(GOAL.share * 100) + '%', p: s.metroShare / GOAL.share },
    { k: 'وظايف موصولة', v: s.jobs ? s.accessJobs / s.jobs : 0, need: 1, ar: AD(s.jobs ? Math.round(s.accessJobs / s.jobs * 100) : 0) + '% / 100%', p: s.jobs ? s.accessJobs / s.jobs : 0 }
  ];
}
function goalDone() { return goalRows().every(function (r) { return r.v >= r.need; }); }

function showEndScreen() {
  const s = STATS || recalc();
  const months = (state.date.y - 2024) * 12 + state.date.m + 1;
  const stars = clamp(Math.round(1 + state.happy / 26 + s.metroShare * 1.4), 1, 5);
  document.getElementById('endStars').innerHTML = [0, 1, 2, 3, 4].map(function (i) {
    return '<span class="' + (i < stars ? '' : 'dim') + '">★</span>';
  }).join('');
  const cells = [
    ['شهور اللعب', AD(months)],
    ['سكان', formatNum(state.pop)],
    ['رضا', AD(Math.floor(state.happy)) + '%'],
    ['مباني', AD(s.total)],
    ['محطات', AD(s.stations)],
    ['خطوط', AD(s.lines)],
    ['ركاب', formatNum(s.riders)],
    ['دخل/ثانية', AD(Math.round(incomeRate()))]
  ];
  document.getElementById('endStats').innerHTML = cells.map(function (c) {
    return '<div class="end-cell"><span class="k">' + c[0] + '</span><span class="v">' + c[1] + '</span></div>';
  }).join('');
  document.getElementById('endTitle').textContent = 'مدينتك وصلت للحلم';
  document.getElementById('endSub').textContent = 'خطة المدينة الكبيرة خلصت: سكان، رضا، ومترو بيغطي المدينة.';
  document.getElementById('endScreen').hidden = false;
  state.goalDone = true;
  SND.level(); buzz([20, 60, 20, 60, 40]);
  queueSave();
}
function checkGoal() {
  if (state.goalDone || document.getElementById('endScreen').hidden === false) return;
  if (goalDone()) showEndScreen();
}
document.getElementById('endContinue').addEventListener('click', function () {
  document.getElementById('endScreen').hidden = true;
  toast('كمّل براحتك — المدينة مفتوحة', 2400);
});
document.getElementById('endNew').addEventListener('click', function () {
  if (window.resetCity) window.resetCity();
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
  checkGoal();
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
    SND.mood(next.key);
    buildWeather(next.key);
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
var SAVE_V = 3;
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
    goalDone: !!state.goalDone,
    cam: { a: +camAngle.toFixed(4), v: +viewSize.toFixed(2), x: +target.x.toFixed(2), z: +target.z.toFixed(2) },
    buildings: state.buildings.map(b => ({ x: b.x, z: b.z, t: b.type, lv: b.lv || 1 })),
    metro: {
      stations: state.metro.stations.map(function (st) { return { id: st.id, x: st.x, z: st.z }; }),
      lines: state.metro.lines.map(function (l) { return { id: l.id, name: l.name, color: l.color, stations: l.stations.slice() }; })
    }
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
  if (!d || !(d.v >= 1 && d.v <= SAVE_V) || !Array.isArray(d.buildings)) return 0;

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
  state.goalDone = !!d.goalDone;
  if (d.cam) {
    if (Number.isFinite(d.cam.a)) camAngle = d.cam.a;
    if (Number.isFinite(d.cam.v)) setView(d.cam.v);
    if (Number.isFinite(d.cam.x)) target.x = d.cam.x;
    if (Number.isFinite(d.cam.z)) target.z = d.cam.z;
    clampTarget();
    updateCamera();
  }

  if (d.metro && Array.isArray(d.metro.stations)) {
    state.metro.stations = d.metro.stations.filter(function (x) {
      return x && x.x >= 0 && x.z >= 0 && x.x < GRID && x.z < GRID;
    }).map(function (x) { return { id: String(x.id), x: x.x | 0, z: x.z | 0 }; });
    state.metro.lines = (d.metro.lines || []).filter(function (l) {
      return l && Array.isArray(l.stations);
    }).map(function (l) {
      return {
        id: String(l.id), name: String(l.name || 'خط'),
        color: (typeof l.color === 'number' ? l.color : 0xE8A33D),
        stations: l.stations.filter(function (id) { return state.metro.stations.some(function (st) { return st.id === id; }); })
      };
    }).filter(function (l) { return l.stations.length >= 2; });
    state.metro.seq = state.metro.stations.length + state.metro.lines.length + 1;
  }
  rebuildMetro();
  state.buildings.forEach(function(b){ if (b.type === 'road') rebuildRoad(b); });
  syncTraffic();
  rebuildLamps();
  rebuildGlowLayer();
  rebuildWindowGlow();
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
  /* شبكة: شوارع على 11 و15 و19 في الاتجاهين → 9 بلوكات، والمباني بتطل على الشارع */
  const roads = [];
  [11, 15, 19].forEach(function (line) {
    for (let k = 11; k <= 19; k++) { roads.push(['road', line, k]); roads.push(['road', k, line]); }
  });
  const seen = {};
  roads.forEach(function (r) {
    const key = r[1] + ',' + r[2];
    if (seen[key]) return;
    seen[key] = 1;
    if (!occupied(r[1], r[2])) addBuilding(r[1], r[2], 'road', 1, true);
  });
  /* البلوكات: 3×3 خلايا، بنحط المباني على الأطراف ونسيب نص البلوك فاضي */
  const plan = [];
  for (let bi = 0; bi < 2; bi++) {
    for (let bj = 0; bj < 2; bj++) {
      const x0 = 12 + bi * 4, z0 = 12 + bj * 4;
      const cells = [
        [x0, z0], [x0 + 1, z0], [x0 + 2, z0],
        [x0, z0 + 1], [x0 + 2, z0 + 1],
        [x0, z0 + 2], [x0 + 1, z0 + 2], [x0 + 2, z0 + 2]
      ];
      cells.forEach(function (c, i) {
        let t = 'res';
        const r = (i + bi * 3 + bj * 5) % 8;
        if (r === 3) t = 'comm';
        else if (r === 5) t = 'park';
        else if (r === 7) t = 'service';
        plan.push([t, c[0], c[1]]);
      });
    }
  }
  plan.forEach(function (p) { if (!occupied(p[1], p[2])) addBuilding(p[1], p[2], p[0], 1, true); });
  state.buildings.forEach(function (b) { if (b.type === 'road') rebuildRoad(b); });
  state.coins = 620;
  updateHUD();
  state.happy = happyTarget();
  state.pop = Math.round(STATS.popTarget * 0.85);
  state.monthPop = state.pop;
  state.store = 12;
  state.lastSeason = seasonNow();
  target.x = 0; target.z = 0; setView(12);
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
  rebuildMetro();
  SND.mood(seasonNow().key);
  buildWeather(seasonNow().key);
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
window.__snd = SND;
window.__CONFIG = CONFIG;
window.__perf = PERF;
window.__perfTick = perfTick;
window.__day = DAY;
window.__lod = LOD;
window.__setLod = function (on) { LOD.on = !!on; updateLOD(); };
window.__rebuildLod = rebuildLod;
window.__occ = OCC;
window.__setOcc = function (on) { OCC.on = !!on; updateOcclusion(); };
window.__setTilt = function (on) { TILT.on = !!on; };
window.__tilt = TILT;
window.__setWeather = function (on) { PERF.q.weather = !!on; if (WEATHER.mesh) WEATHER.mesh.visible = !!on; };
window.__perfState = function () {
  return { boot: Math.round(performance.now() - PERF.boot), frames: PERF.frames, avg: +PERF.avg.toFixed(1),
    drops: PERF.drops.slice(), log: PERF.log.slice(), q: Object.assign({}, PERF.q),
    sys: Object.fromEntries(Object.entries(PERF.sys).map(function (e) { return [e[0], +e[1].toFixed(2)]; })),
    warm: (performance.now() - PERF.boot) < PERF.WARMUP_MS || PERF.frames < PERF.WARMUP_FRAMES };
};
window.__walkers = function () { return walkers.length; };
window.__short = shortNum;
window.__focus = function (gx, gz, v) { target.x = gx - HALF; target.z = gz - HALF; setView(v || 9); updateCamera(); };
window.__fps = FPS;
window.__goal = { goalRows, goalDone, showEndScreen };
window.__metro = { state, buildAt, demolishAt, paintRoad, screenOf, pickCell, setView, camera, renderer, scene, cars, BUILDINGS, saveNow, snapshot, loadSave, SAVE_KEY, simTick, recalc, incomeRate, cityAlerts, hasRoad, getStats: () => STATS, onMonth, openEvent, EVENTS,
  METRO, placeStation, metroLineTap, finishLine, removeLine, removeStationAt, rebuildMetro, openMetro, linePath, stationAt, getTrains: () => metroTrains };
window.state = state;
window.clamp = clamp;
window.updateHUD = updateHUD;
window.toast = toast;
window.closeModal = closeModal;
window.claimReward = claimReward;

/* ============================================================
   تكييف الواجهة مع المقاسات الكبيرة + كيبورد وماوس
   ============================================================ */
const UI_SEL = ['#dateChip', '#alertChip', '#compass', '.hud-tl', '.hud-tr', '.side-left', '.side-right', '.dock-bl', '.dock-br'];
function applyUiScale(){
  const w = appEl.clientWidth || window.innerWidth;
  const h = appEl.clientHeight || window.innerHeight;
  const k = Math.max(1, Math.min(1.85, Math.min(w / 900, h / 500)));
  UI_SEL.forEach(function (sel) {
    document.querySelectorAll('#game > ' + sel).forEach(function (el) { el.style.zoom = k; });
  });
  UI_SCALE = k;
}
let UI_SCALE = 1;
applyUiScale();
window.addEventListener('resize', function () { setTimeout(applyUiScale, 40); });

/* آخر مكان للماوس فوق الخريطة — عشان Enter يبني في المكان اللي انت واقف عليه */
let lastHover = null;
canvas.addEventListener('pointermove', function (e) {
  lastHover = { x: e.clientX, y: e.clientY };
}, { passive: true });

function typingInField(){
  const a = document.activeElement;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
}

window.addEventListener('keydown', function (e) {
  if (typingInField()) return;
  const modalOpen = overlay.classList.contains('show');
  const k = e.key;
  const step = e.shiftKey ? 260 : 96;

  if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault();
    const dx = k === 'ArrowLeft' ? step : k === 'ArrowRight' ? -step : 0;
    const dy = k === 'ArrowUp' ? step : k === 'ArrowDown' ? -step : 0;
    panByClient(dx, dy);
    return;
  }
  if (k === '+' || k === '=' || k === 'PageUp') { e.preventDefault(); setView(viewSize * 0.86); return; }
  if (k === '-' || k === '_' || k === 'PageDown') { e.preventDefault(); setView(viewSize * 1.16); return; }

  if (k === 'Escape') {
    if (modalOpen) { closeModal(); return; }
    if (state.selectedBuild) {
      state.selectedBuild = null;
      syncTray();
      toast('اتلغى الاختيار');
      return;
    }
    return;
  }

  if (k === 'Enter') {
    if (modalOpen) {
      const btn = document.querySelector('#modalBody .ev-opt, #modalBody .opt, #modalBody button');
      if (btn) { btn.click(); return; }
      closeModal();
      return;
    }
    if (state.selectedBuild && lastHover) {
      const cell = pickCell(lastHover.x, lastHover.y);
      if (cell) { buildAt(cell.gx, cell.gz); return; }
    }
    const tray = document.getElementById('buildTray');
    if (tray && tray.classList.contains('collapsed')) { tray.classList.remove('collapsed'); SND.tap(); }
    return;
  }

  /* مفاتيح سريعة للأدوات */
  const quick = { r: 'road', h: 'res', c: 'comm', i: 'ind', p: 'park', s: 'service', x: 'demolish' };
  if (!modalOpen && quick[k.toLowerCase()]) { selectBuild(quick[k.toLowerCase()]); return; }
});
