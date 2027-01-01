import * as THREE from 'three';
import { buildWorld, terrainH, loadSetDressing, loot, updateLoot, blockers, surfaceAt } from './world.js';
import { Fighter, loadCharacter, shuffle } from './fighter.js';
import { Sfx } from './audio.js';
import { CHARACTERS } from './models-manifest.js';

const VERSION = '1.5.5';
const BUILD = '20270101-20';
const OPPONENTS = ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) ? 10 : 14; // ١١ على الأجهزة الضعيفة، ١٥ على غيرها
const PLAYER_SPEED = 4.6;
const PLAYER_DMG = 26;
const PLAYER_RANGE = 2.45;      // السيف
const RIFLE_RANGE = 30;        // الرصاص
const SWORD_ARC = 0.5;
const SWING_DUR = 0.28;         // مدة السوينج
const SWING_HIT_AT = 0.45;      // نسبة السوينج اللي عندها الإصابة
const ZONE = { head: 2.6, body: 1.0, legs: 0.7 };
const SPREAD_BASE = 0.5, SPREAD_PER_SHOT = 0.35, SPREAD_MAX = 4, SPREAD_DECAY = 6;
let spreadDeg = SPREAD_BASE;
let spreadHoldT = 0;
let recoilP = 0, recoilY = 0, recoilPV = 0, recoilYV = 0;         // ٦٠° من كل ناحية
const AIM_ASSIST = 0.5;        // نصف متر مساعدة تصويب
const AI_DMG = 11;             // ضرر طلقة العدو
const AI_SPREAD_LOOSE = 3.0;   // ±٣° أول ما يبدأ
const AI_SPREAD_TIGHT = 1.0;   // ±١° بعد ما يسخّن
const AI_BURST_N = 3;          // ٣ طلقات في الرشقة
const AI_BURST_GAP = 0.12;     // بين كل طلقة
const AI_RANGE_FIRE = 24;      // مسافة الرمي
const AI_RETREAT_HP = 0.3;

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- renderer ---------------- */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;
const FORCE_SHADOWS = /shadows=1/.test(location.search);
const DBG_SWORD = /dbg=sword/.test(location.search);   // للتجربة: الجولة تبدأ بالسيف
const LOW_END = !FORCE_SHADOWS && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);
let pixelRatio = Math.min(window.devicePixelRatio || 1, LOW_END ? 1 : 1.25);
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = !LOW_END;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 420);
camera.position.set(0, 9, 20);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));

/* ---------------- world ---------------- */
const world = buildWorld(scene);
const sfx = new Sfx();

/* ---------------- state ---------------- */
const game = {
  state: 'boot', // boot | menu | countdown | playing | over
  fighters: [],
  player: null,
  props: world.props,
  kills: 0,
  alive: 0,
  t: 0,
  shake: 0,
  roundEndT: -1,
  won: false,
  ads: false,
  placement: 0,
};

const RING = {
  r: 48,
  from: 48,
  to: 48,
  phase: 0,
  hold: 20,
  t: 0,
  dur: 0,
  shrinking: false,
  phases: [
    { hold: 22, to: 48, dur: 0 },
    { hold: 18, to: 34, dur: 14 },
    { hold: 14, to: 24, dur: 12 },
    { hold: 12, to: 16, dur: 10 },
    { hold: 10, to: 9, dur: 9 },
    { hold: 9999, to: 4, dur: 8 },
  ],
  dmg: 3.2,
};

/* ---------------- input ---------------- */
const input = { mx: 0, my: 0, attack: false, camYaw: Math.PI, camPitch: 0.14, dragging: false };
const joyEl = $('#joy');
const knob = $('#joyKnob');
const atkEl = $('#atk');
let joyId = null, joyStart = { x: 0, y: 0 };
let dragId = null, dragPrev = { x: 0, y: 0 };
let autoAlignPause = 0;

function resetJoy() {
  joyId = null;
  input.mx = input.my = 0;
  joyEl.classList.remove('on');
  knob.style.transform = 'translate(0,0)';
}

document.addEventListener('pointerdown', (e) => {
  if (game.state !== 'playing') return;
  const x = e.clientX, y = e.clientY;
  if (e.target.closest('#atk')) return;
  if (x < window.innerWidth * 0.46 && joyId === null) {
    joyId = e.pointerId;
    joyStart = { x, y };
    joyEl.style.left = x - 66 + 'px';
    joyEl.style.top = y - 66 + 'px';
    joyEl.classList.add('on');
  } else if (dragId === null) {
    dragId = e.pointerId;
    dragPrev = { x, y };
    input.dragging = true;
  }
}, { passive: true });

document.addEventListener('pointermove', (e) => {
  if (e.pointerId === joyId) {
    const dx = e.clientX - joyStart.x, dy = e.clientY - joyStart.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 52);
    knob.style.transform = `translate(${(dx / d) * k * 40}px,${(dy / d) * k * 40}px)`;
    input.mx = clamp(dx / 52, -1, 1);
    input.my = clamp(-dy / 52, -1, 1);
  } else if (e.pointerId === dragId) {
    const dx = e.clientX - dragPrev.x, dy = e.clientY - dragPrev.y;
    dragPrev = { x: e.clientX, y: e.clientY };
    input.camYaw -= dx * 0.007;
    input.camPitch = clamp(input.camPitch + dy * 0.003, -0.05, 0.85);
    autoAlignPause = 1.6;
  }
}, { passive: true });

function endPointer(e) {
  if (e.pointerId === joyId) resetJoy();
  if (e.pointerId === dragId) { dragId = null; input.dragging = false; }
}
document.addEventListener('pointerup', endPointer, { passive: true });
document.addEventListener('pointercancel', endPointer, { passive: true });

atkEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  input.attack = true;
  atkEl.classList.add('hit');
  sfx.resume();
}, { passive: false });
atkEl.addEventListener('pointerup', () => { input.attack = false; atkEl.classList.remove('hit'); }, { passive: true });
atkEl.addEventListener('pointerleave', () => { input.attack = false; atkEl.classList.remove('hit'); }, { passive: true });

// كيبورد للتجربة على الكمبيوتر
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') input.attack = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
  if (e.key === ' ') input.attack = false;
});
function applyKeys() {
  let mx = 0, my = 0;
  if (keys['a'] || keys['arrowleft']) mx -= 1;
  if (keys['d'] || keys['arrowright']) mx += 1;
  if (keys['w'] || keys['arrowup']) my += 1;
  if (keys['s'] || keys['arrowdown']) my -= 1;
  if (mx || my) { input.mx = mx; input.my = my; }
  if (keys['q']) input.camYaw += 0.03;
  if (keys['e']) input.camYaw -= 0.03;
}

/* ---------------- combat fx ---------------- */
const sparkGeo = new THREE.SphereGeometry(0.085, 6, 4);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd36e, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
const sparks = [];
for (let i = 0; i < 10; i++) {
  const m = new THREE.Mesh(sparkGeo, sparkMat.clone());
  m.visible = false;
  m.userData.life = 0;
  scene.add(m);
  sparks.push(m);
}
const tracers = [];
// تراسر: قلب رفيع + هالة، مخروطي (عريض عند الفوهة ورفيع عند الآخر)
function initTracers(sc) {
  const coreGeo = new THREE.CylinderGeometry(0.0035, 0.011, 1, 8, 1, true);
  coreGeo.rotateX(Math.PI / 2);
  coreGeo.translate(0, 0, 0.5);
  const haloGeo = new THREE.CylinderGeometry(0.012, 0.03, 1, 8, 1, true);
  haloGeo.rotateX(Math.PI / 2);
  haloGeo.translate(0, 0, 0.5);
  for (let i = 0; i < 30; i++) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({
      color: 0xfff4cf, transparent: true, opacity: 0.85, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    }));
    const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
      color: 0xffb457, transparent: true, opacity: 0.22, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    }));
    grp.add(core, halo);
    grp.visible = false;
    grp.renderOrder = 3;
    grp.userData = { life: 0, core, halo };
    sc.add(grp);
    tracers.push(grp);
  }
}
const _trFrom = new THREE.Vector3(), _trTo = new THREE.Vector3();
function spawnTracer(from, to) {
  // رشقة = ٣ تراسرات رفيعة، كل واحد بانحراف بسيط
  for (let k = 0; k < 3; k++) {
    const t = tracers.find((x) => !x.visible) || tracers[0];
    if (!t) continue;
    t.visible = true;
    // نبدأ التراسر بعد ٠.٤٥ م من المصدر عشان ميبانش وشه للكاميرا
    const dirv = new THREE.Vector3().subVectors(to, from).normalize();
    t.position.copy(from).addScaledVector(dirv, 0.45);
    const jx = (Math.random() - 0.5) * 0.07, jy = (Math.random() - 0.5) * 0.07;
    t.lookAt(to.x + jx, to.y + jy, to.z);
    const d = from.distanceTo(to);
    t.scale.set(1, 1, Math.max(0.4, d));
    t.userData.life = 0.035 + Math.random() * 0.025;
    t.userData.max = t.userData.life;
    t.userData.core.material.opacity = 0.85;
    t.userData.halo.material.opacity = 0.22;
  }
}
function updateTracers(dt) {
  for (const t of tracers) {
    if (!t.visible) continue;
    t.userData.life -= dt;
    if (t.userData.life <= 0) { t.visible = false; continue; }
    const k = t.userData.life / (t.userData.max || 0.05);
    t.userData.core.material.opacity = 0.85 * k;
    t.userData.halo.material.opacity = 0.22 * k;
  }
}

const shotRay = new THREE.Raycaster();
const _sv = new THREE.Vector3(), _sd = new THREE.Vector3();
function castShot(shooter, yaw, spread) {
  if (spread) yaw += ((Math.random() - 0.5) * spread) * Math.PI / 180;
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const ox = shooter.pos.x + dx * 0.45, oz = shooter.pos.z + dz * 0.45;
  const oy = terrainH(shooter.pos.x, shooter.pos.z) + 1.32;
  shotRay.set(_sv.set(ox, oy, oz), _sd.set(dx, 0, dz));
  shotRay.far = RIFLE_RANGE;
  let wallD = RIFLE_RANGE;
  if (blockers.length) {
    const bh = shotRay.intersectObjects(blockers, true);
    if (bh.length) wallD = bh[0].distance;
  }
  let best = null, bestT = Infinity;
  for (const o of game.fighters) {
    if (o === shooter || !o.alive) continue;
    const ex = o.pos.x - ox, ez = o.pos.z - oz;
    const t = ex * dx + ez * dz;
    if (t <= 0 || t > Math.min(wallD, RIFLE_RANGE)) continue;
    const px = ex - dx * t, pz = ez - dz * t;
    if (Math.hypot(px, pz) > AIM_ASSIST + o.radius * 0.4) continue;
    if (t < bestT) { bestT = t; best = o; }
  }
  const reach = best ? bestT : Math.min(wallD, RIFLE_RANGE);
  const hitY = oy + (shooter.aimUp || 0);
  const end = new THREE.Vector3(ox + dx * reach, hitY, oz + dz * reach);
  if (best) end.set(best.pos.x, hitY, best.pos.z);
  return { enemy: best, dist: reach, end, hitY, hitWall: !best && wallD < RIFLE_RANGE };
}

// ترايسر من الفوهة لنهاية الشعاع الحقيقي
function fireTracerTo(shooter, shot) {
  (shooter.rifle || shooter.root).getWorldPosition(_trFrom);
  spawnTracer(_trFrom, shot.end);
  if (!shot.enemy) spawnSpark({ x: shot.end.x, z: shot.end.z }, shot.end.y);
  // لمعة فوهة
  muzzleLight.position.copy(_trFrom);
  muzzleLight.intensity = 2.4;
  muzzleT = 0.05;
}

// ترايسر للذكاء الاصطناعي (بدون شعاع كامل)
function fireTracerAI(f) {
  const shot = castShot(f, f.yaw);
  fireTracerTo(f, shot);
}
let muzzleT = 0;
const muzzleLight = new THREE.PointLight(0xffd08a, 0, 9, 2);

function updateCrosshair() {
  const el = document.getElementById('xhair');
  if (!el) return;
  const open = 2 + spreadDeg * 1.7;
  el.style.setProperty('--sp', open.toFixed(1) + 'px');
  el.style.transform = 'translateY(' + (-(game.player && game.player.aimUp ? game.player.aimUp * 18 : 0)).toFixed(1) + 'px)';
  el.classList.toggle('ads', !!game.ads);
}
// أرقام الضرر الطايرة
const dmgNums = [];
const _dnv = new THREE.Vector3();
function spawnDmgNum(target, amount, crit) {
  const layer = document.getElementById('dmgLayer');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'dmgnum' + (crit ? ' crit' : '');
  el.textContent = String(Math.max(1, Math.round(amount)));
  layer.appendChild(el);
  const feet = terrainH(target.pos.x, target.pos.z);
  dmgNums.push({
    el, life: 0.9, rise: 0,
    pos: new THREE.Vector3(target.pos.x + (Math.random() - 0.5) * 0.35, feet + 1.55, target.pos.z + (Math.random() - 0.5) * 0.35),
  });
  if (dmgNums.length > 14) { const d = dmgNums.shift(); d.el.remove(); }
}
function updateDmgNums(dt) {
  for (let i = dmgNums.length - 1; i >= 0; i--) {
    const d = dmgNums[i];
    d.life -= dt;
    d.rise += dt * 1.15;
    if (d.life <= 0) { d.el.remove(); dmgNums.splice(i, 1); continue; }
    _dnv.copy(d.pos); _dnv.y += d.rise;
    _dnv.project(camera);
    if (_dnv.z > 1) { d.el.style.opacity = '0'; continue; }
    const x = (_dnv.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-_dnv.y * 0.5 + 0.5) * window.innerHeight;
    const k = 1 + (1 - d.life) * 0.25;
    d.el.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + k.toFixed(2) + ')';
    d.el.style.opacity = String(Math.min(1, d.life * 2.2));
  }
}
let hitmarkT = 0;
function flashHitmark(kind) {
  const el = document.getElementById('hitmark');
  if (!el) return;
  el.classList.toggle('kill', kind === 'kill');
  el.classList.toggle('head', kind === 'head');
  el.classList.add('on');
  hitmarkT = kind === 'kill' ? 0.22 : (kind === 'head' ? 0.18 : 0.14);
}

function spawnSpark(pos, yOff) {
  const s = sparks.find((x) => !x.visible) || sparks[0];
  s.position.set(pos.x, yOff != null ? yOff : terrainH(pos.x, pos.z) + 1.15, pos.z);
  s.visible = true;
  s.userData.life = 0.2;
  s.scale.setScalar(1);
}
let dmgDirT = 0;
function showDmgDir(from) {
  const el = document.getElementById('dmgdir');
  const p = game.player;
  if (!el || !p || !from) return;
  const dx = from.x - p.pos.x, dz = from.z - p.pos.z;
  const fx = -Math.sin(input.camYaw), fz = -Math.cos(input.camYaw);
  const rx = Math.cos(input.camYaw), rz = -Math.sin(input.camYaw);
  const sx = dx * rx + dz * rz;
  const sy = dx * fx + dz * fz;
  el.style.transform = 'rotate(' + (Math.atan2(sx, sy) * 180 / Math.PI).toFixed(1) + 'deg)';
  el.classList.add('on');
  dmgDirT = 0.9;
}
function updateDmgDir(dt) {
  if (dmgDirT <= 0) return;
  dmgDirT -= dt;
  if (dmgDirT <= 0) {
    const el = document.getElementById('dmgdir');
    if (el) el.classList.remove('on');
  }
}
function updateHitmark(dt) {
  if (hitmarkT <= 0) return;
  hitmarkT -= dt;
  if (hitmarkT <= 0) {
    const el = document.getElementById('hitmark');
    if (el) el.classList.remove('on');
  }
}

function updateSparks(dt) {
  for (const s of sparks) {
    if (!s.visible) continue;
    s.userData.life -= dt;
    const k = Math.max(0, s.userData.life / 0.2);
    s.scale.setScalar(1 + (1 - k) * 1.7);
    s.material.opacity = k * 0.95;
    if (s.userData.life <= 0) s.visible = false;
  }
}

/* ---------------- HUD ---------------- */
const ui = {
  hud: $('#hud'), alive: $('#alive'), kills: $('#kills'), ringT: $('#ringT'), ringPill: $('#ringPill'),
  hpBar: $('#hpBar'), hpText: $('#hpText'), toast: $('#toast'), vig: $('#vignette'),
  start: $('#screen-start'), end: $('#screen-end'), endTitle: $('#endTitle'), endStats: $('#endStats'),
  loading: $('#loading'), bar: $('#bar'), loadMsg: $('#loadMsg'), countdown: $('#countdown'),
};
let toastT = 0;
function toast(text, time = 1.4) {
  ui.toast.textContent = text;
  ui.toast.classList.add('on');
  toastT = time;
}
function setHudVisible(on) { ui.hud.classList.toggle('on', on); const m = document.getElementById('btnMute'); if (m) m.classList.toggle('on', on); }

/* ---------------- fighters ---------------- */
function clearFighters() {
  for (const f of game.fighters) f.dispose();
  game.fighters = [];
  game.player = null;
}

async function spawnRound() {
  clearFighters();
  // شخصيات حمو: اللاعب بطل بشري، والأعداء خليط من شخصياته + مالفو + تروفيل
  const pool = shuffle(CHARACTERS).filter((n) => n !== 'co_driver_caetano.glb');
  const names = ['co_driver_caetano.glb'];
  for (let i = 0; i < OPPONENTS; i++) names.push(pool[i % pool.length]);
  if (names.length > 3) { names[1] = 'malfoy.glb'; names[2] = 'truffle_man.glb'; }
  let done = 0;
  const gltfs = await Promise.all(names.map((n) =>
    loadCharacter(n).then((g) => { done++; ui.bar.style.width = (done / names.length) * 100 + '%'; return g; })
  ));

  const startAngle = Math.random() * Math.PI * 2;
  for (let i = 0; i < gltfs.length; i++) {
    const isPlayer = i === 0;
    const f = new Fighter({ file: names[i], gltf: gltfs[i], isPlayer, shadowTex: world.shadowTex, scene, tint: isPlayer ? 0 : 0.03 + ((i * 0.19) % 0.8) });
    const a = startAngle + (i / gltfs.length) * Math.PI * 2;
    const rad = isPlayer ? 22 : 22.5;
    f.place(Math.cos(a) * rad, Math.sin(a) * rad, Math.atan2(-Math.cos(a), -Math.sin(a)));
    if (!isPlayer) {
      f.ai = {
        target: null, retarget: rnd(0.5, 2), strafe: Math.random() < 0.5 ? 1 : -1,
        range: rnd(1.7, 2.5), aggr: rnd(0.55, 1), stuck: 0, stuckT: 0,
        state: 'fight', stT: rnd(0.5, 1.5), cover: null, wantCover: Math.random() < 0.6,
        burstLeft: AI_BURST_N, burstT: rnd(0.2, 0.9), bursts: 0, alertT: 0,
        retreating: false, peekSide: 1,
      };
      f.attackCd = rnd(0.3, 1.2);
    } else {
      game.player = f;
      if (DBG_SWORD) { f.mode = 'sword'; f.pendingMode = 'sword'; }
      // السيف الحقيقي في إيد اللاعب من أول الجولة بدل المكعب
      const sw = loot.find((l) => l.name === 'سيف' && l.mesh);
      if (sw) {
        const w = buildSwordModel(sw.mesh, 0);
        f.weapon = w;
        f.root.add(w);
        w.visible = false;
        f.swordMul = sw.mul;
        window.__sword = w.userData.fit;
      }
    }
    game.fighters.push(f);
  }
  // سهم أخضر فوق اللاعب عشان تعرف نفسك
  if (game.player && !game.player.marker) {
    // حلقة رقيقة تحت رجلي اللاعب بدل الكورن اللي كان بيقع على الكروسهير
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.7, 28),
      new THREE.MeshBasicMaterial({ color: 0x66ffa6, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.renderOrder = 3;
    game.player.marker = ring;
    game.player.root.add(ring);
  }
  if (game.player) {
    game.player.mode = 'rifle';
    game.player.swordMul = 1;
    game.player.switchT = 0;
    game.player.swingDur = SWING_DUR;
    game.player.aimUp = 0;
    if (game.player.rifle) game.player.rifle.visible = true;
    if (game.player.swordMesh) game.player.swordMesh.visible = false;
  }
  spreadDeg = SPREAD_BASE; spreadHoldT = 0; recoilP = recoilY = recoilPV = recoilYV = 0;
  game.ads = false;
  syncWButtons();
  game.kills = 0;
  game.alive = game.fighters.length;
  game.won = false;
  game.deathCause = null;
  game.placement = 0;
  game.roundEndT = -1;
  RING.r = RING.from = RING.to = 48;
  RING.phase = 0; RING.hold = RING.phases[0].hold; RING.shrinking = false; RING.t = 0;
  input.camYaw = Math.PI;
  updateHud();
}

function updateHud() {
  ui.alive.textContent = String(game.alive);
  ui.kills.textContent = String(game.kills);
  const p = game.player;
  if (p) {
    const pct = Math.max(0, p.hp) / p.maxHp;
    ui.hpBar.style.width = pct * 100 + '%';
    ui.hpBar.classList.toggle('low', pct < 0.35);
    ui.hpText.textContent = String(Math.max(0, Math.ceil(p.hp)));
  }
}

/* ---------------- targeting / damage ---------------- */
function nearestEnemy(f, maxDist = 999) {
  let best = null, bd = maxDist * maxDist;
  for (const o of game.fighters) {
    if (o === f || !o.alive) continue;
    const dx = o.pos.x - f.pos.x, dz = o.pos.z - f.pos.z;
    // الخصوم بيميلوا يهجموا على اللاعب شوية
    const d2 = (dx * dx + dz * dz) * (o.isPlayer ? 0.55 : 1);
    if (d2 < bd) { bd = d2; best = o; }
  }
  return best;
}

// ضربة قريبة: قوس قصير، من الأقرب للأبعد
function resolveMelee(attacker, dmg, range, arcDot) {
  const fx = Math.sin(attacker.yaw), fz = Math.cos(attacker.yaw);
  const hits = [];
  for (const o of game.fighters) {
    if (o === attacker || !o.alive) continue;
    const dx = o.pos.x - attacker.pos.x, dz = o.pos.z - attacker.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > range + o.radius) continue;
    if ((dx * fx + dz * fz) / (d || 1) < arcDot) continue;
    hits.push({ o, d });
  }
  if (!hits.length) return;
  hits.sort((a, b) => a.d - b.d);
  for (const { o } of hits) {
    const h = clamp(1.25 / Math.max(0.9, o.height || 1.8), 0, 1.2);
    const zone = h >= 0.82 ? 'head' : (h < 0.45 ? 'legs' : 'body');
    applyHit(attacker, o, dmg * (attacker.swordMul || 1) * (attacker.swingPower || 1), 0.4, true, zone);
  }
  checkRoundEnd();
}

// رصاصة: شعاع واحد، أول هدف ياخده
function resolveShot(attacker, yaw, dmg) {
  const shot = castShot(attacker, yaw, attacker === game.player ? spreadDeg * (game.ads ? 0.4 : 1) : 0);
  fireTracerTo(attacker, shot);
  // صوت رصاصة عدت جنب اللاعب
  const pl = game.player;
  if (attacker !== pl && pl && pl.alive) {
    const ax = attacker.pos.x, az = attacker.pos.z;
    const bx = shot.end.x, bz = shot.end.z;
    const vx = bx - ax, vz = bz - az;
    const L = vx * vx + vz * vz || 1;
    let t = ((pl.pos.x - ax) * vx + (pl.pos.z - az) * vz) / L;
    t = clamp(t, 0, 1);
    const px = ax + vx * t, pz = az + vz * t;
    if (Math.hypot(pl.pos.x - px, pl.pos.z - pz) < 2.0) sfx.whizz();
  }
  if (shot.enemy) {
    const falloff = Math.max(0.5, 1 - 0.5 * (shot.dist / RIFLE_RANGE));
    const e = shot.enemy;
    const feet = terrainH(e.pos.x, e.pos.z);
    const h = clamp((shot.hitY - feet) / Math.max(0.9, e.height || 1.8), 0, 1.2);
    const zone = h >= 0.82 ? 'head' : (h < 0.45 ? 'legs' : 'body');
    applyHit(attacker, e, dmg * falloff, zone === 'head' ? 0.2 : 0.15, false, zone);
  }
  checkRoundEnd();
}

function applyHit(attacker, o, dmg, kb, melee, zone) {
  const zm = ZONE[zone] || 1;
  const died = o.takeDamage(dmg * zm, attacker.pos, kb);
  if (attacker.isPlayer) spawnDmgNum(o, dmg * zm, zone === 'head');
  // العدو بيحس بالضربة: يلف على اللي ضربه ويدور على ساتر
  if (!died && o.ai && attacker !== o) {
    o.ai.target = attacker;
    o.ai.retarget = 2.4;
    o.ai.alertT = 1.6;
    o.ai.cover = findCover(o, attacker.pos) || o.ai.cover;
    o.ai.wantCover = true;
  }
  spawnSpark(o.pos);
  if (o.isPlayer) {
    showDmgDir(attacker.pos);
    sfx.hurt();
    game.shake = 0.45;
    ui.vig.classList.add('on');
    setTimeout(() => ui.vig.classList.remove('on'), 140);
  }
  if (attacker.isPlayer) {
    if (died) { sfx.kill(); game.kills++; updateHud(); toast(zone === 'head' ? 'قتلة! هيد شوت' : 'قتلة!'); }
    else if (zone === 'head') sfx.head();
    else sfx.hit();
    flashHitmark(died ? 'kill' : zone);
    game.hitstop = Math.max(game.hitstop || 0, 0.07);
    game.shake = Math.max(game.shake || 0, melee ? 0.3 : 0.2);
  }
  if (died) {
    if (!attacker.isPlayer) sfx.death();
    game.alive--;
    updateHud();
    if (o.isPlayer) onPlayerDeath();
  }
}

function setPlayerMode(p, mode) {
  p.mode = mode;
  if (typeof syncWButtons === 'function') syncWButtons();
  if (p.rifle) p.rifle.visible = mode === 'rifle';
  if (p.swordMesh) p.swordMesh.visible = mode === 'sword';
  sfx.ui();
}
function requestMode(p, mode) {
  if (!p || !p.alive || p.mode === mode || p.switchT > 0) return;
  p.switchT = 0.25;
  p.pendingMode = mode;
}

function onPlayerDeath() {
  if (!game.deathCause) game.deathCause = 'hp';
  game.placement = game.alive + 1;
  if (game.player && game.player.marker) game.player.marker.visible = false;
  setTimeout(() => { if (game.state === 'playing') endRound(false); }, 1500);
}

function checkRoundEnd() {
  if (game.alive <= 1 && game.state === 'playing') {
    const survivor = game.fighters.find((f) => f.alive);
    if (survivor) survivor.celebrate();
    game.won = !!(survivor && survivor.isPlayer);
    setTimeout(() => { if (game.state === 'playing') endRound(game.won); }, game.won ? 900 : 1200);
  }
}

function endRound(won) {
  if (game.state === 'over') return;
  game.state = 'over';
  input.attack = false;
  sfx.ambient(false);
  sfx.wind(false);
  if (won) { sfx.win(); game.placement = 1; } else { sfx.lose(); }
  ui.endTitle.textContent = won ? 'آخر واحد واقف!' : (game.deathCause === 'ring' ? 'خرجت من الميدان' : 'متّ في الميدان');
  ui.endTitle.style.filter = won ? '' : 'grayscale(.35)';
  const secs = Math.max(0, Math.round((performance.now() - (game.roundStartT || performance.now())) / 1000));
  const tstr = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  ui.endStats.innerHTML = `
    <div><b>${won ? '1' : String(game.placement)}</b>المركز</div>
    <div><b>${game.kills}</b>قتلات</div>
    <div><b>${tstr}</b>مدة</div>
    <div><b>${Math.max(0, Math.round((game.player ? game.player.hp : 0)))}</b>صحة</div>`;
  ui.end.classList.remove('hidden');
  setHudVisible(false);
}

/* ---------------- player ---------------- */
let playerSwing = -1;
let stepAcc = 1.15;
function updatePlayer(dt) {
  const p = game.player;
  if (!p || !p.alive) return;
  applyKeys();

  // اتجاه الكاميرا
  const fx = -Math.sin(input.camYaw), fz = -Math.cos(input.camYaw);
  const rx = Math.cos(input.camYaw), rz = -Math.sin(input.camYaw);
  let mx = input.mx, my = input.my;
  const mag = Math.hypot(mx, my);
  let dirX = 0, dirZ = 0;
  if (mag > 0.12) {
    const k = Math.min(1, mag);
    dirX = (fx * my + rx * mx) / (Math.hypot(fx * my + rx * mx, fz * my + rz * mx) || 1);
    dirZ = (fz * my + rz * mx) / (Math.hypot(fx * my + rx * mx, fz * my + rz * mx) || 1);
    dirX *= k; dirZ *= k;
  }

  const spdNow = Math.hypot(p.vel.x, p.vel.z);
  if (spdNow > 1.1) {
    stepAcc += spdNow * dt;
    if (stepAcc > 1.15) { stepAcc = 0; sfx.step(spdNow > 4.2, surfaceAt(p.pos.x, p.pos.z)); }
  } else stepAcc = 1.15;
  const attacking = p.attackWindup > 0;
  const spd = (attacking ? 1.5 : PLAYER_SPEED) * (game.ads ? 0.55 : 1);
  const acc = 1 - Math.exp(-11 * dt);
  p.vel.x += (dirX * spd - p.vel.x) * acc;
  p.vel.z += (dirZ * spd - p.vel.z) * acc;

  if (Math.hypot(dirX, dirZ) > 0.2) {
    const targetYaw = Math.atan2(dirX, dirZ);
    let d = ((targetYaw - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    p.yaw += d * Math.min(1, 14 * dt);
    if (autoAlignPause <= 0) {
      let cd = ((p.yaw + Math.PI - input.camYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      input.camYaw += clamp(cd, -1.6 * dt, 1.6 * dt);
    }
  }

  // تبديل السلاح
  if (p.switchT > 0) {
    p.switchT -= dt;
    if (p.switchT <= 0) { p.switchT = 0; if (p.pendingMode) { setPlayerMode(p, p.pendingMode); p.pendingMode = null; } }
  }
  // ارتفاع التصويب من ميل الكاميرا (فوق = راس، تحت = رجلين)
  p.aimUp = clamp((0.14 - input.camPitch) * 3.2, -0.6, 0.95);
  p.aimYaw = input.camYaw + Math.PI;

  // ضرب
  const canHit = p.attackCd <= 0 && p.switchT <= 0;
  if (input.attack && canHit) {
    if (p.mode === 'sword') {
      const near = nearestEnemy(p, 3.4);
      if (near) {
        const ang = Math.atan2(near.pos.x - p.pos.x, near.pos.z - p.pos.z);
        let d = ((ang - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        if (Math.abs(d) < 1.2) p.yaw += d * Math.min(1, 20 * dt);
      }
      if (p.attack()) {
        p.swingPower = 1 + 0.4 * clamp(Math.hypot(p.vel.x, p.vel.z) / 4.6, 0.35, 1);
        p.swingHit = false;
        sfx.swing();
      }
    } else {
      const near = nearestEnemy(p, 3.4);
      if (near) {
        const ang = Math.atan2(near.pos.x - p.pos.x, near.pos.z - p.pos.z);
        let d = ((ang - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        if (Math.abs(d) < 1.2) p.yaw += d * Math.min(1, 20 * dt);
      }
      if (p.attack()) {
        sfx.shot(); p.shootFx();
        fireTracerTo(p, castShot(p, p.aimYaw, spreadDeg * (game.ads ? 0.4 : 1)));
        p.pendingShot = true;            // الإصابة بتتحسب بعد الـwindup
        recoilPV -= 0.376;               // كعب لفوق ~١.٨°
        recoilYV += (Math.random() - 0.5) * 0.2;
        game.shake = 0.16;
        spreadDeg = Math.min(SPREAD_MAX, spreadDeg + SPREAD_PER_SHOT);
        spreadHoldT = 0.35;
      }
    }
  }
  // طلقة الرصاص: الإصابة بعد الـwindup
  if (p.pendingShot) {
    p.pendingShot = false;
    resolveShot(p, p.aimYaw, PLAYER_DMG);
  }
  // السوينج: الإصابة عند ٤٥٪ من المدة
  if (p.swingT > 0) {
    const before = p.swingT;
    p.swingT = Math.max(0, p.swingT - dt);
    const dur = p.swingDur || SWING_DUR;
    if (!p.swingHit && before / dur > SWING_HIT_AT && p.swingT / dur <= SWING_HIT_AT) {
      p.swingHit = true;
      resolveMelee(p, PLAYER_DMG, PLAYER_RANGE, SWORD_ARC);
    }
  }
  // منع اللاعب من دخول المباني والعوائق
  for (const pr of game.props) {
    const ox = p.pos.x - pr.x, oz = p.pos.z - pr.z;
    const d = Math.hypot(ox, oz) || 0.001;
    const need = pr.r + p.radius * 0.85;
    if (d < need) {
      p.pos.x = pr.x + (ox / d) * need;
      p.pos.z = pr.z + (oz / d) * need;
      p.vel.x *= 0.35; p.vel.z *= 0.35;
    }
  }
  // رجوع التشتيت
  if (spreadHoldT > 0) spreadHoldT -= dt;
  else spreadDeg = Math.max(SPREAD_BASE, spreadDeg - SPREAD_DECAY * dt);
  updateCrosshair();
}

/* ---------------- AI ---------------- */
const tmpV = new THREE.Vector3();

// خط نظر مفتوح؟ (مفيش حاجة ساترة بين الاتنين)
function losClear(f, t) {
  const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z;
  const d = Math.hypot(dx, dz) || 0.001;
  const nx = dx / d, nz = dz / d;
  const oy = terrainH(f.pos.x, f.pos.z) + 1.32;
  shotRay.set(_sv.set(f.pos.x + nx * 0.4, oy, f.pos.z + nz * 0.4), _sd.set(nx, 0, nz));
  shotRay.far = d;
  if (blockers.length) {
    const h = shotRay.intersectObjects(blockers, true);
    if (h.length && h[0].distance < d - 0.8) return false;
  }
  return true;
}

// أقرب ساتر بين العدو واللي بيهدده
function findCover(f, threat) {
  let best = null, bestScore = -1e9;
  for (const p of game.props) {
    const df = Math.hypot(p.x - f.pos.x, p.z - f.pos.z);
    if (df > 10 || df < 1.0) continue;
    const dx = threat.x - p.x, dz = threat.z - p.z;
    const dt2 = Math.hypot(dx, dz) || 1;
    // نقف ورا الساتر بالنسبة للعدو
    const bx = p.x + (dx / dt2) * (p.r + 1.05);
    const bz = p.z + (dz / dt2) * (p.r + 1.05);
    const spot = Math.hypot(bx - f.pos.x, bz - f.pos.z);
    if (spot > 9) continue;
    const score = 14 - spot - df * 0.4;
    if (score > bestScore) { bestScore = score; best = { x: bx, z: bz, r: p.r }; }
  }
  return best;
}

function updateAI(f, dt) {
  if (!f.alive) return;
  const a = f.ai;
  if (a.alertT > 0) a.alertT -= dt;
  a.retarget -= dt;
  if (!a.target || !a.target.alive || a.retarget <= 0) {
    a.target = nearestEnemy(f);
    a.retarget = rnd(1.4, 2.8);
    a.wantCover = Math.random() < 0.55;
    a.cover = null;
  }
  const t = a.target;
  let dx = 0, dz = 0;
  let dist = 999, los = false;
  const lowHp = f.hp < f.maxHp * AI_RETREAT_HP;

  if (t) {
    const tx = t.pos.x - f.pos.x, tz = t.pos.z - f.pos.z;
    dist = Math.hypot(tx, tz) || 0.001;
    los = losClear(f, t);
  }

  a.stT = (a.stT || 0) - dt;
  // تحت الـ٣٠٪ → انسحب للسا تر
  if (lowHp && t && !a.retreating) {
    a.retreating = true;
    a.cover = findCover(f, t.pos) || a.cover;
    a.state = 'cover'; a.stT = rnd(0.7, 1.2);
  }
  if (!lowHp) a.retreating = false;

  // اختيار الحالة
  if (!a.state) a.state = 'fight';
  if (a.state === 'fight') {
    if (t && (a.wantCover || !los) && dist > 3.0) {
      a.cover = a.cover || findCover(f, t.pos);
      if (a.cover) { a.state = 'cover'; a.stT = rnd(0.35, 0.8); }
    }
  }

  let faceX = null, faceZ = null;

  if (a.state === 'cover' && a.cover) {
    const cx = a.cover.x - f.pos.x, cz = a.cover.z - f.pos.z;
    const cd = Math.hypot(cx, cz);
    if (cd > 0.55) { dx += cx / cd; dz += cz / cd; }
    else {
      // وصلت الساتر → ابص واطلق
      a.state = 'peek'; a.stT = rnd(0.85, 1.45);
      a.peekSide = Math.random() < 0.5 ? -1 : 1;
    }
    if (a.stT <= 0) { a.state = 'peek'; a.stT = rnd(0.7, 1.1); }
  } else if (a.state === 'peek' && t) {
    // يطلع من جنب الساتر ويضرب
    const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw);
    const side = a.peekSide || 1;
    dx += -nz * side * 0.55;
    dz += nx * side * 0.55;
    if (los && dist > 2.2) { faceX = t.pos.x; faceZ = t.pos.z; }
    if (a.stT <= 0) {
      a.state = 'cover';
      a.stT = rnd(0.55, 1.15);
      if (!a.cover && t) a.cover = findCover(f, t.pos);
      if (!a.cover) a.state = 'fight';
    }
  } else if (t) {
    // اشتباك عادي: اقرب/ابعد + لف حواليه
    const tx = t.pos.x - f.pos.x, tz = t.pos.z - f.pos.z;
    const nx = tx / dist, nz = tz / dist;
    const want = a.range + (lowHp ? 3.4 : 0);
    let radial = 0;
    if (dist > want + 0.45) radial = 1;
    else if (dist < want - 0.5) radial = -0.95;
    dx += nx * radial;
    dz += nz * radial;
    dx += -nz * a.strafe * 0.85;
    dz += nx * a.strafe * 0.85;
    faceX = t.pos.x; faceZ = t.pos.z;
  }

  // بره الدائرة → ارجع للنص
  const r = Math.hypot(f.pos.x, f.pos.z) || 0.001;
  if (r > RING.r - 2.2) {
    const k = 2.2 + Math.max(0, r - RING.r) * 0.7;
    dx -= (f.pos.x / r) * k;
    dz -= (f.pos.z / r) * k;
  }
  // تباعد
  for (const o of game.fighters) {
    if (o === f || !o.alive) continue;
    const ox = f.pos.x - o.pos.x, oz = f.pos.z - o.pos.z;
    const d2 = ox * ox + oz * oz;
    if (d2 < 2.4 && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      dx += (ox / d) * 1.0;
      dz += (oz / d) * 1.0;
    }
  }
  // تفادي العوائق
  for (const p of game.props) {
    const ox = f.pos.x - p.x, oz = f.pos.z - p.z;
    const d = Math.hypot(ox, oz);
    const need = p.r + 0.95;
    if (d < need && d > 0.001) {
      const k = (need - d) * 2.8;
      dx += (ox / d) * k;
      dz += (oz / d) * k;
    }
  }
  const len = Math.hypot(dx, dz);
  if (len > 0.001) {
    const speed = a.state === 'cover' ? 3.2 : ((t && dist < 3.2) ? 1.8 : 3.2);
    const facc = 1 - Math.exp(-9 * dt);
    f.vel.x += ((dx / len) * speed - f.vel.x) * facc;
    f.vel.z += ((dz / len) * speed - f.vel.z) * facc;
    const targetYaw = Math.atan2(dx, dz);
    let d = ((targetYaw - f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    f.yaw += d * Math.min(1, 12 * dt);
  }
  // وشّه ناحية الهدف
  if (faceX != null) {
    const ang = Math.atan2(faceX - f.pos.x, faceZ - f.pos.z);
    let d = ((ang - f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    f.yaw += clamp(d, -12 * dt, 12 * dt);
  }

  // ---- الضرب ----
  a.burstT = (a.burstT || 0) - dt;
  if (!t) return;
  const inFront = faceX != null;
  // قريب → سيف
  if (dist < 2.35 && f.attackCd <= 0) {
    const ang = Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z);
    let d = ((ang - f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    if (Math.abs(d) < 0.7 && f.attack()) {
      sfx.swing(); f.pendingSwing = 0.17;
    }
  } else if (los && inFront && dist < AI_RANGE_FIRE && dist > 1.9) {
    // رشقات: ٣ طلقات بفاصل ٠.١٢ ثانية
    if (a.burstLeft == null) a.burstLeft = AI_BURST_N;
    if (a.burstT <= 0 && a.burstLeft > 0) {
      const spread = (a.bursts || 0) < 3 ? AI_SPREAD_LOOSE : AI_SPREAD_TIGHT;
      const yaw = f.yaw + ((Math.random() - 0.5) * 2 * spread) * Math.PI / 180;
      resolveShot(f, yaw, AI_DMG);
      f.shootFx && f.shootFx();
      if (f.isPlayer !== true) sfx.shot();
      a.burstLeft--;
      a.burstT = AI_BURST_GAP;
      if (a.burstLeft === 0) {
        a.burstT = rnd(0.55, 0.95);
        a.burstLeft = AI_BURST_N;
        a.bursts = (a.bursts || 0) + 1;
      }
    }
  }
  // لو واقف مكانه — غيّر اتجاه الالتفاف
  if (f.speed < 0.4) {
    a.stuckT += dt;
    if (a.stuckT > 0.7) { a.strafe *= -1; a.stuckT = 0; a.retarget = 0.2; }
  } else a.stuckT = 0;
}

/* ---------------- camera ---------------- */
const camPos = new THREE.Vector3(0, 8, 20);
const camLook = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const camAnchor = new THREE.Vector3();
const camRay = new THREE.Raycaster();
camRay.far = 7;
let camCollide = true;
function updateCamera(dt, menu) {
  if (window.__camOverride) {
    const o = window.__camOverride;
    camera.position.set(o.pos[0], o.pos[1], o.pos[2]);
    camera.lookAt(o.look[0], o.look[1], o.look[2]);
    return;
  }
  if (game.aerial) { camera.position.set(0, 40, 34); camera.lookAt(0, 0, 0); return; }
  if (menu) {
    const a = game.t * 0.14;
    const dist = 15, h = 6.2;
    const tx = Math.cos(a) * dist, tz = Math.sin(a) * dist;
    camPos.lerp(tmpA.set(tx, h, tz), 1 - Math.exp(-3 * dt));
    camLook.lerp(tmpB.set(0, 1.4, 0), 1 - Math.exp(-4 * dt));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    return;
  }
  const p = game.player;
  if (!p) return;
  const py = terrainH(p.pos.x, p.pos.z);
  // كاميرا كتف يمين زي ببجي موبايل: مسافة ٣.٢ م، ارتفاع ١.٥٥ م، إزاحة يمين ٠.٦ م
  const adsK = game.ads ? 1 : 0;
  const dist = 3.6 - 2.1 * adsK;
  const aspK = Math.min(1, Math.max(0.5, camera.aspect / 0.9));
  const shoulder = (0.62 - 0.20 * adsK) * aspK;
  const height = 1.72 + 0.26 * adsK;
  const pitchNow = input.camPitch + recoilP;
  const yawNow = input.camYaw + recoilY;
  const cp = Math.cos(pitchNow), sp = Math.sin(pitchNow);
  const fx = -Math.sin(yawNow), fz = -Math.cos(yawNow);   // قدام
  const rx = Math.cos(yawNow), rz = -Math.sin(yawNow);    // يمين
  const desiredX = p.pos.x - fx * dist * cp + rx * shoulder;
  const desiredZ = p.pos.z - fz * dist * cp + rz * shoulder;
  const desiredY = py + height + dist * sp * 0.55;
  const k = 1 - Math.exp(-14 * dt);
  camPos.lerp(tmpB.set(desiredX, Math.max(desiredY, py + 0.75), desiredZ), k);
  // نقطة النظر: على محور التصويب بالظبط عشان الكروسير في النص يطابق الرصاص
  const aimUpNow = clamp((0.14 - pitchNow) * 3.2, -0.6, 0.95);
  const target = tmpA.set(
    p.pos.x + fx * 10 + rx * shoulder * 0.55,
    py + 1.32 + aimUpNow + (height - 1.32) * 0.15,
    p.pos.z + fz * 10 + rz * shoulder * 0.55
  );
  // تصادم الكاميرا: مفيش حد أدنى — الكاميرا تقرب لحد ٠.٤٥ م من اللاعب
  if (camCollide && blockers.length) {
    let near = -1;
    for (const oy of [0.45, 1.2, 2.3]) {
      tmpB.set(p.pos.x, py + oy, p.pos.z);
      tmpC.subVectors(camPos, tmpB);
      const wantD = tmpC.length();
      if (wantD < 0.25) continue;
      tmpC.multiplyScalar(1 / wantD);
      camRay.set(tmpB, tmpC);
      camRay.far = wantD;
      const hit = camRay.intersectObjects(blockers, true)[0];
      if (hit && hit.distance < wantD - 0.05) {
        const d = Math.max(0.95, hit.distance - 0.24);
        if (near < 0 || d < near) { near = d; camAnchor.copy(tmpB); }
      }
    }
    if (near > 0) {
      tmpC.subVectors(camPos, camAnchor).normalize();
      camPos.copy(camAnchor).addScaledVector(tmpC, near);
    }
    // تفتيش تاني: من الكاميرا للاعب — لو حاجة بينهم، قرّب
    tmpB.set(p.pos.x, py + 1.45, p.pos.z);
    tmpC.subVectors(camPos, tmpB);
    const d2 = tmpC.length();
    if (d2 > 0.3) {
      tmpC.multiplyScalar(1 / d2);
      camRay.set(tmpB, tmpC);
      camRay.far = d2;
      const h2 = camRay.intersectObjects(blockers, true)[0];
      if (h2 && h2.distance < d2 - 0.05) {
        const d = Math.max(0.95, h2.distance - 0.2);
        camPos.copy(tmpB).addScaledVector(tmpC, d);
      }
    }
  }
  // الكاميرا لزقت في اللاعب → اطلع فوق كتفه بدل ما تدخل في وشه
  const backD = Math.hypot(camPos.x - p.pos.x, camPos.z - p.pos.z);
  // مفيش رفع فوق الكتف: لو لسه قريب جدًا بنسيب الكاميرا في نفس الارتفاع
  if (backD < 1.0) camPos.y = Math.min(camPos.y, py + 1.9);
  const gh = terrainH(camPos.x, camPos.z) + 0.65;
  if (camPos.y < gh) camPos.y = gh;
  camLook.lerp(target, 1 - Math.exp(-12 * dt));
  let sx = 0, sy = 0, sz = 0;
  if (game.shake > 0) {
    game.shake = Math.max(0, game.shake - dt * 2.2);
    const m = game.shake * 0.28;
    sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m; sz = (Math.random() - 0.5) * m;
  }
  camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z + sz);
  camera.lookAt(camLook.x + sx * 0.5, camLook.y + sy * 0.5, camLook.z + sz * 0.5);
}

/* ---------------- ring ---------------- */
let ringWarnT = 0;
function updateRing(dt) {
  const ph = RING.phases[RING.phase];
  if (!RING.shrinking) {
    if (RING.phase < RING.phases.length - 1) {
      RING.hold -= dt;
      if (RING.hold <= 0) {
        RING.phase++;
        RING.shrinking = true;
        RING.t = 0;
        RING.from = RING.r;
        RING.to = RING.phases[RING.phase].to;
        RING.dur = RING.phases[RING.phase].dur;
        sfx.ringWarn();
        toast('الدائرة بتقفل!');
      }
    }
  } else {
    RING.t += dt;
    const k = Math.min(1, RING.t / RING.dur);
    RING.r = lerp(RING.from, RING.to, k);
    if (k >= 1) {
      RING.shrinking = false;
      RING.hold = RING.phases[RING.phase].hold;
    }
  }
  world.wall.scale.set(RING.r, 1, RING.r);
  world.line.scale.set(RING.r, 1, RING.r);
  const pulse = 0.85 + Math.sin(game.t * 3) * 0.12;
  world.lineMat.opacity = pulse;

  // ضرر بره الدائرة
  for (const f of game.fighters) {
    if (!f.alive) continue;
    const r = Math.hypot(f.pos.x, f.pos.z);
    if (r > RING.r) {
      f.zoneT = (f.zoneT || 0) + dt;
      if (f.zoneT >= 0.5) {
        f.zoneT = 0;
        const died = f.takeDamage(RING.dmg * 0.5 * (1 + RING.phase * 0.25), null);
        if (f.isPlayer) {
          game.shake = 0.25;
          ui.vig.classList.add('on');
          if (ringWarnT <= 0) { sfx.ringWarn(); ringWarnT = 1.1; }
        }
        if (died) {
          if (f.isPlayer) game.deathCause = 'ring';
          game.alive--;
          updateHud();
          sfx.death();
          if (f.isPlayer) onPlayerDeath();
          checkRoundEnd();
        }
      }
    } else {
      f.zoneT = 0;
      if (f.isPlayer) ui.vig.classList.remove('on');
    }
  }
  if (ringWarnT > 0) ringWarnT -= dt;

  const p = game.player;
  const outside = p && p.alive && Math.hypot(p.pos.x, p.pos.z) > RING.r;
  ui.ringPill.classList.toggle('warn', !!outside);
  if (RING.shrinking) ui.ringT.textContent = 'بتقفل';
  else ui.ringT.textContent = '0:' + String(Math.max(0, Math.ceil(RING.hold))).padStart(2, '0');
}

/* ---------------- round flow ---------------- */
function setState(s) { game.state = s; }

async function newRound() {
  ui.end.classList.add('hidden');
  ui.loading.classList.remove('hidden');
  ui.bar.style.width = '0%';
  ui.loadMsg.textContent = 'بجهّز المقاتلين…';
  setState('boot');
  await spawnRound();
  ui.loading.classList.add('hidden');
  await countdown();
}

function countdown() {
  return new Promise((resolve) => {
    setState('countdown');
    let n = 3;
    const step = () => {
      if (n > 0) {
        ui.countdown.textContent = String(n);
        ui.countdown.classList.remove('go');
        void ui.countdown.offsetWidth;
        ui.countdown.classList.add('go');
        sfx.countdown(false);
        n--;
        setTimeout(step, 700);
      } else {
        ui.countdown.textContent = 'يلا!';
        ui.countdown.classList.remove('go');
        void ui.countdown.offsetWidth;
        ui.countdown.classList.add('go');
        sfx.countdown(true);
        setTimeout(() => {
          setState('playing');
          setHudVisible(true);
          updateHud();
          sfx.ambient(true);
          sfx.wind(true);
          game.roundStartT = performance.now();
          resolve();
        }, 550);
      }
    };
    step();
  });
}

function showMenu() {
  setState('menu');
  ui.start.classList.remove('hidden');
  ui.end.classList.add('hidden');
  setHudVisible(false);
}


/* ---------------- السيف الحقيقي: تصحيح اتجاه النصل من الـbounding box في المشهد ---------------- */
function buildSwordModel(src, flipDeg) {
  const inner = src.clone(true);
  let mesh = null;
  inner.traverse((o) => { if (!mesh && o.isMesh && o.geometry && o.geometry.attributes.position) mesh = o; });
  if (!mesh) return null;
  inner.updateWorldMatrix(true, true);
  // محور النصل = المحور الأساسي لسحابة رؤوس الميش (power iteration على مصفوفة التغاير)
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const mw = mesh.matrixWorld;
  const P = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) P.push(v.fromBufferAttribute(pos, i).clone().applyMatrix4(mw));
  const c = new THREE.Vector3();
  for (const q of P) c.add(q);
  c.multiplyScalar(1 / P.length);
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const q of P) {
    const dx = q.x - c.x, dy = q.y - c.y, dz = q.z - c.z;
    cov[0] += dx * dx; cov[1] += dx * dy; cov[2] += dx * dz;
    cov[3] += dy * dx; cov[4] += dy * dy; cov[5] += dy * dz;
    cov[6] += dz * dx; cov[7] += dz * dy; cov[8] += dz * dz;
  }
  const axis = new THREE.Vector3(1, 0, 0);
  const mul = (m, a) => new THREE.Vector3(
    m[0] * a.x + m[1] * a.y + m[2] * a.z,
    m[3] * a.x + m[4] * a.y + m[5] * a.z,
    m[6] * a.x + m[7] * a.y + m[8] * a.z
  );
  for (let i = 0; i < 40; i++) { axis.copy(mul(cov, axis)).normalize(); }
  // الإشارة: خليها ناحية أبعد رأس (طرف النصل)
  let far = -1, farV = null;
  for (const q of P) { const d = q.distanceToSquared(c); if (d > far) { far = d; farV = q; } }
  if (axis.dot(farV.clone().sub(c)) < 0) axis.negate();
  const bladeDir = axis.clone().normalize();
  const mq = mesh.getWorldQuaternion(new THREE.Quaternion());
  const fix = new THREE.Quaternion().setFromUnitVectors(bladeDir, new THREE.Vector3(0, 0, 1));
  // لفّة حول محور النصل عشان العرض يقع على X والسُمك على Y بالظبط
  g.computeBoundingBox();
  const gsz = g.boundingBox.getSize(new THREE.Vector3());
  const axes = [['x', gsz.x], ['y', gsz.y], ['z', gsz.z]].sort((a, b) => b[1] - a[1]);
  const widGeo = new THREE.Vector3(
    axes[1][0] === 'x' ? 1 : 0,
    axes[1][0] === 'y' ? 1 : 0,
    axes[1][0] === 'z' ? 1 : 0
  ).applyQuaternion(mq).normalize();
  const widF = widGeo.clone().applyQuaternion(fix);
  const roll = -Math.atan2(widF.y, widF.x);
  const alignQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll).multiply(fix);

  const alignG = new THREE.Group();
  alignG.quaternion.copy(alignQ);
  alignG.add(inner);
  const scaleG = new THREE.Group();
  scaleG.add(alignG);
  const w = new THREE.Group();
  w.add(scaleG);
  w.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(scaleG);
  let size = box.getSize(new THREE.Vector3());
  const k = 1.45 / Math.max(size.z, 0.001);      // الطول ١.٤٥ م
  inner.scale.multiplyScalar(k);
  w.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(scaleG);
  size = box.getSize(new THREE.Vector3());
  // مقطع النصل: عرض ~٠.١٤ وسُمك ~٠.٠٥ (مش scale متساوي)
  const sx = Math.min(1, 0.21 / Math.max(size.x, 1e-4));
  const sy = Math.min(1, 0.07 / Math.max(size.y, 1e-4));
  scaleG.scale.set(sx, sy, 1);
  w.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(scaleG);
  // المقبض عند الأصل: توسيط X/Y، وطرف المقبض تحت الأصل بـ 16 سم
  const delta = new THREE.Vector3(
    -(box.min.x + box.max.x) / 2,
    -(box.min.y + box.max.y) / 2,
    -box.min.z - 0.16
  );
  inner.position.add(delta.applyQuaternion(alignQ.clone().invert()));
  w.updateMatrixWorld(true);
  const fb = new THREE.Box3().setFromObject(scaleG);
  const fs = fb.getSize(new THREE.Vector3());
  const wrap = new THREE.Group();
  wrap.rotation.y = (flipDeg || 0) * Math.PI / 180;
  wrap.add(w);
  w.userData.wrap = wrap;
  w.userData.inner = inner;
  w.userData.baseScale = new THREE.Vector3(1, 1, 1);
  w.userData.fit = {
    blade: [+bladeDir.x.toFixed(2), +bladeDir.y.toFixed(2), +bladeDir.z.toFixed(2)],
    k: +k.toFixed(4), len: +fs.z.toFixed(2),
    width: +fs.x.toFixed(3), thick: +fs.y.toFixed(3),
    sx: +sx.toFixed(3), sy: +sy.toFixed(3), roll: +roll.toFixed(2),
  };
  return w;
}

/* ---------------- غنائم ---------------- */
function checkLoot() {
  const p = game.player;
  if (!p || !p.alive) return;
  for (const l of loot) {
    if (l.taken) continue;
    if (Math.hypot(l.pos.x - p.pos.x, l.pos.z - p.pos.z) < 1.6) takeLoot(l);
  }
}

function takeLoot(l) {
  l.taken = true;
  l.holder.visible = false;
  const p = game.player;
  p.swordMul = (p.swordMul || 1) + (l.mul - 1);      // تزوّد ضرر السيف بدل ما تحوّل السلاح
  if (p.weapon && p.weapon.parent) p.weapon.parent.remove(p.weapon);
  const w = buildSwordModel(l.mesh, 0);
  p.weapon = w;
  w.position.set(0, 0, 0);
  p.root.add(w);
  if (p.swordMesh) { p.swordMesh.visible = p.mode === 'sword'; }
  w.visible = false;   // السيف المرئي بقى هو سيف اللاعب
  toast('خدت ' + l.name + '! ضرر السيف أقوى');
  sfx.hit();
}

/* ---------------- loop ---------------- */
let last = performance.now();
let hbT = 0.2;
let fpsAcc = 0, fpsN = 0, fpsCheck = 0, quality = 2;
let fpsAvg = 60;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0005, (now - last) / 1000));
  last = now;
  game.t += dt;

  // قياس الأداء
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) {
    fpsAvg = fpsN / fpsAcc;
    fpsAcc = 0; fpsN = 0;
    if (fpsAvg < 34) {
      fpsCheck++;
      if (fpsCheck >= 2 && pixelRatio > 0.76) {
        pixelRatio = Math.max(0.75, pixelRatio - 0.5);
        renderer.setPixelRatio(pixelRatio);
        fpsCheck = 0;
      }
    } else fpsCheck = 0;
  }

  if (window.__dust) {
    window.__dust.rotation.y += dt * 0.012;
    window.__dust.position.y = Math.sin(game.t * 0.35) * 0.18;
  }
  if (window.__cloudTex) { window.__cloudTex.offset.x += dt * 0.004; window.__cloudTex.offset.y += dt * 0.0022; }
  // ارتداد زنبركي (spring-damper): k=120 c=16
  recoilPV += (-120 * recoilP - 16 * recoilPV) * dt;
  recoilP += recoilPV * dt;
  recoilYV += (-120 * recoilY - 16 * recoilYV) * dt;
  recoilY += recoilYV * dt;
  const wantFov = game.ads ? 45 : 75;
  if (Math.abs(camera.fov - wantFov) > 0.05) {
    camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 20);
    camera.updateProjectionMatrix();
  }
  if (muzzleT > 0) { muzzleT -= dt; if (muzzleT <= 0) muzzleLight.intensity = 0; else muzzleLight.intensity *= 0.7; }
  let dt2 = dt;
  if (game.hitstop > 0) { game.hitstop -= dt; dt2 = dt * 0.06; }   // وقفة لحظة الإصابة
  if (game.state === 'playing') {
    updatePlayer(dt2);
    for (const f of game.fighters) {
      if (!f.isPlayer && f.alive) updateAI(f, dt2);
      if (f.pendingSwing > 0) {
        f.pendingSwing -= dt2;
        if (f.pendingSwing <= 0) {
          f.pendingSwing = -1;
          resolveMelee(f, 13 + f.ai.aggr * 6, 2.2, SWORD_ARC);
        }
      }
      f.update(dt2);
    }
    // تدافع بين اللاعبين
    for (let i = 0; i < game.fighters.length; i++) {
      const a = game.fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < game.fighters.length; j++) {
        const b = game.fighters[j];
        if (!b.alive) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (d < min && d > 0.0001) {
          const push = (min - d) * 0.5;
          a.pos.x -= (dx / d) * push; a.pos.z -= (dz / d) * push;
          b.pos.x += (dx / d) * push; b.pos.z += (dz / d) * push;
        }
      }
    }
    if (game.player && game.player.marker) {
      // الحلقة تحت الرجلين — نبضة خفيفة في الشفافية بس
      game.player.marker.position.y = 0.06;
      game.player.marker.material.opacity = 0.28 + Math.sin(game.t * 2.2) * 0.09;
    }
    updateRing(dt);
    updateLoot(dt, game.t);
    checkLoot();
    updateHud();
    // نبضة قلب لما الصحة تحت
    const pl = game.player;
    if (pl && pl.alive) {
      const pct = pl.hp / pl.maxHp;
      if (pct < 0.35) {
        hbT -= dt;
        if (hbT <= 0) { sfx.heartbeat(pct < 0.18); hbT = 0.55 + pct * 1.3; }
      } else hbT = 0.2;
    }
  } else if (game.state === 'menu' || game.state === 'countdown') {
    for (const f of game.fighters) { f.aiming = f.mode !== 'sword'; f.adsMode = f.isPlayer ? !!game.ads : false; f.update(dt); }
  } else if (game.state === 'over') {
    for (const f of game.fighters) { f.aiming = f.mode !== 'sword'; f.adsMode = f.isPlayer ? !!game.ads : false; f.update(dt); }
    updateRing(dt * 0.35);
  }

  if (autoAlignPause > 0) autoAlignPause -= dt;
  updateSparks(dt);
  updateTracers(dt);
  updateDmgNums(dt);
  updateHitmark(dt);
  updateDmgDir(dt);
  updateCamera(dt, game.state === 'menu');
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) ui.toast.classList.remove('on');
  }
  renderer.render(scene, camera);
}

/* ---------------- boot ---------------- */
async function boot() {
  resize();
  ui.loadMsg.textContent = 'بجهّز الميدان…';
  await loadSetDressing(scene, world.shadowTex);
  await spawnRound();
  ui.loading.classList.add('hidden');
  showMenu();
  requestAnimationFrame(frame);
  // تحميل باقي الشخصيات في الخلفية عشان اللعب أوفلاين والجولات الجاية تبقى أسرع
  setTimeout(prefetchRest, 2500);
}

async function prefetchRest() {
  for (const n of CHARACTERS) {
    try { await fetch('./models/' + n, { cache: 'force-cache' }); } catch (e) {}
  }
}

$('#btnStart').addEventListener('click', () => {
  sfx.resume();
  sfx.ui();
  ui.start.classList.add('hidden');
  countdown();
});
$('#btnAgain').addEventListener('click', () => {
  sfx.ui();
  newRound();
});
$('#btnMenu').addEventListener('click', () => {
  sfx.ui();
  ui.end.classList.add('hidden');
  showMenu();
});

// تشغيل الصوت عند أول لمسة
window.addEventListener('pointerdown', () => sfx.resume(), { once: true });

// أزرار السلاح والتصويب
// كتم الصوت
const btnMute = document.getElementById('btnMute');
let muted = localStorage.getItem('los_mute') === '1';
function syncMute() {
  if (!btnMute) return;
  btnMute.textContent = muted ? '🔇' : '🔊';
  btnMute.classList.toggle('off', muted);
  btnMute.setAttribute('aria-label', muted ? 'تشغيل الصوت' : 'كتم الصوت');
  sfx.setMuted(muted);
}
if (btnMute) btnMute.addEventListener('click', () => {
  muted = !muted;
  localStorage.setItem('los_mute', muted ? '1' : '0');
  syncMute();
  if (!muted) sfx.ui();
});
syncMute();

const btnRifle = document.getElementById('btnRifle');
const btnSword = document.getElementById('btnSword');
const btnAds = document.getElementById('btnAds');
function syncWButtons() {
  const p = game.player;
  if (btnRifle) btnRifle.classList.toggle('on', !p || p.mode !== 'sword');
  if (btnSword) btnSword.classList.toggle('on', !!p && p.mode === 'sword');
  if (btnAds) btnAds.classList.toggle('on', !!game.ads);
}
if (btnRifle) btnRifle.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.resume(); requestMode(game.player, 'rifle'); syncWButtons(); });
if (btnSword) btnSword.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.resume(); requestMode(game.player, 'sword'); syncWButtons(); });
if (btnAds) btnAds.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.resume(); game.ads = !game.ads; syncWButtons(); sfx.ui(); });

// واجهة اختبار
window.__game = {
  THREE,
  aerial: (v) => { game.aerial = !!v; },
  calls: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  camProbe: () => {
    const pl = game.player; if (!pl) return null;
    const from = camera.position.clone();
    const to = new THREE.Vector3(pl.pos.x, terrainH(pl.pos.x, pl.pos.z) + 1.45, pl.pos.z);
    const dir = to.clone().sub(from); const d = dir.length(); dir.normalize();
    const ray = new THREE.Raycaster(from, dir); ray.far = d;
    const h = blockers.length ? ray.intersectObjects(blockers, true)[0] : null;
    return { dist: +d.toFixed(2), blocked: !!(h && h.distance < d - 0.05),
      cam: [+from.x.toFixed(2), +from.y.toFixed(2), +from.z.toFixed(2)] };
  },
  rayTest: () => {
    const pl = game.player; const py = terrainH(pl.pos.x, pl.pos.z);
    const out = [];
    for (const oy of [0.45, 1.2, 2.3]) {
      const from = new THREE.Vector3(pl.pos.x, py + oy, pl.pos.z);
      const dir = camera.position.clone().sub(from);
      const wantD = dir.length(); dir.normalize();
      const r = new THREE.Raycaster(from, dir); r.far = wantD;
      const hits = r.intersectObjects(blockers, true);
      out.push({ oy, wantD: +wantD.toFixed(2), hits: hits.slice(0, 2).map(h => ({ d: +h.distance.toFixed(2), n: h.object.type, name: h.object.name })) });
    }
    return out;
  },
  traceShot: (life) => {
    const pl = game.player; if (!pl) return 0;
    const y = terrainH(pl.pos.x, pl.pos.z) + 1.35;
    const from = new THREE.Vector3(pl.pos.x, y, pl.pos.z);
    const a = input.camYaw + Math.PI;
    const to = new THREE.Vector3(pl.pos.x + Math.sin(a) * 12, y - 0.15, pl.pos.z + Math.cos(a) * 12);
    spawnTracer(from, to);
    let n = 0;
    for (const t of tracers) if (t.visible) { t.userData.life = life || 4; t.userData.max = life || 4; n++; }
    return n;
  },
  teleport: (x, z, yaw) => { const pl = game.player; if (!pl) return; pl.pos.x = x; pl.pos.z = z; if (yaw != null) input.camYaw = yaw; },
  get state() { return game.state; },
  get fps() { return fpsAvg; },
  get alive() { return game.alive; },
  get kills() { return game.kills; },
  get player() { return game.player; },
  get fighters() { return game.fighters; },
  get props() { return game.props; },
  get ring() { return RING; },
  start: () => { ui.start.classList.add('hidden'); countdown(); },
  attack: (v) => { input.attack = v; },
  move: (x, y) => { input.mx = x; input.my = y; },
  camYaw: (v) => { input.camYaw = v; autoAlignPause = 0.6; },
  camYaw: (v) => { input.camYaw = v; },
  killAll: () => {
    for (const f of game.fighters) {
      if (!f.isPlayer && f.alive) { f.takeDamage(999, game.player.pos); game.alive--; }
    }
    updateHud(); checkRoundEnd();
  },
  hurtPlayer: (n) => { game.player.takeDamage(n, null); },
  hurtFrom: (x, z, n) => { showDmgDir({ x, z }); sfx.hurt(); game.shake = 0.45; game.player.takeDamage(n || 8, { x, z }); },
  skipRing: () => { RING.hold = 0.1; },
  warpToNearestEnemy: () => {
    const p = game.player;
    const t = nearestEnemy(p);
    if (!t) return null;
    const a = Math.random() * Math.PI * 2;
    p.pos.set(t.pos.x + Math.cos(a) * 1.6, 0, t.pos.z + Math.sin(a) * 1.6);
    p.yaw = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
    return { enemy: t.file, hp: Math.round(t.hp) };
  },
  enemyHps: () => game.fighters.filter((f) => !f.isPlayer).map((f) => ({ f: f.file.slice(0, 16), hp: Math.round(f.hp), alive: f.alive })),
  version: VERSION + ' / ' + BUILD,
  probe: () => { const p = game.player; const s = castShot(p, p.aimYaw != null ? p.aimYaw : input.camYaw + Math.PI, 0);
    return { enemy: s.enemy ? s.enemy.file.split('/').pop() : null, dist: +s.dist.toFixed(2), hitY: +s.hitY.toFixed(2), aimUp: +(p.aimUp||0).toFixed(2), aimYaw: +(p.aimYaw||0).toFixed(2) }; },
  aim: (up) => { input.camPitch = clamp(0.14 - (up || 0) / 3.2, -0.05, 0.85); },
  mode: (m) => { requestMode(game.player, m); },
  forceMode: (m) => { const p = game.player; if (!p) return; p.switchT = 0; p.mode = m; p.pendingMode = m; syncWButtons(); },
  swRoll: (deg) => { const p = game.player; if (p) p._swRoll = deg * Math.PI / 180; },
  swDir: (x, y, z) => { const p = game.player; if (p) p._swDirOv = [x, y, z]; },
  swordFlip: (deg) => { const w = game.player && game.player.weapon; if (w && w.userData.wrap) w.userData.wrap.rotation.y = (deg || 0) * Math.PI / 180; },
  ads: (v) => { game.ads = !!v; syncWButtons(); },
  dbg: () => ({ mode: game.player && game.player.mode, switchT: game.player && +(game.player.switchT || 0).toFixed(2),
    spread: +spreadDeg.toFixed(2), fov: +camera.fov.toFixed(1), ads: !!game.ads,
    aimUp: +(game.player && game.player.aimUp || 0).toFixed(2), swordMul: +(game.player && game.player.swordMul || 1).toFixed(2),
    recoilP: +recoilP.toFixed(4) }),
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr: pixelRatio, low: LOW_END, fighters: game.fighters.length }),
  shotInfo: (yaw) => { const s = castShot(game.player, yaw != null ? yaw : input.camYaw);
    return { enemy: s.enemy ? s.enemy.file.split('/').pop() : null, dist: +s.dist.toFixed(2), wall: !!s.hitWall,
      end: [+s.end.x.toFixed(1), +s.end.y.toFixed(1), +s.end.z.toFixed(1)] }; },
};
window.__dbg = { game, scene, camera, renderer, world, THREE, RING, loot,
  setCamCollide: (v) => { camCollide = !!v; } };

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}

initTracers(scene);
scene.add(muzzleLight);

/* ---------------- الجو: غبار وظل سحاب ---------------- */
function buildAtmos() {
  // ظل سحاب بيتحرك على الأرض
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) {
    const cx = Math.random() * 256, cy = Math.random() * 256, r = 26 + Math.random() * 54;
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.beginPath(); x.arc(cx, cy, r, 0, 6.283); x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  const cloud = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshBasicMaterial({ color: 0x121a2c, alphaMap: tex, transparent: true, opacity: 0.3, depthWrite: false })
  );
  cloud.rotation.x = -Math.PI / 2;
  cloud.position.y = 0.12;
  cloud.renderOrder = 2;
  scene.add(cloud);
  window.__cloudTex = tex;

  // غبار خفيف
  const N = LOW_END ? 60 : 140;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 70;
    pos[i * 3 + 1] = 0.4 + Math.random() * 4.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xf0e6c8, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
  scene.add(dust);
  window.__dust = dust;
}
buildAtmos();
boot();
