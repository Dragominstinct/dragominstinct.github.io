import * as THREE from 'three';
import { buildWorld, terrainH, loadSetDressing, loot, updateLoot, blockers } from './world.js';
import { Fighter, loadCharacter, shuffle } from './fighter.js';
import { Sfx } from './audio.js';
import { CHARACTERS } from './models-manifest.js';

const VERSION = '1.3.1';
const BUILD = '20270101-6';
const OPPONENTS = ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) ? 10 : 14; // ١١ على الأجهزة الضعيفة، ١٥ على غيرها
const PLAYER_SPEED = 4.6;
const PLAYER_DMG = 26;
const PLAYER_RANGE = 2.45;      // السيف
const RIFLE_RANGE = 30;        // الرصاص
const SWORD_ARC = 0.5;         // ٦٠° من كل ناحية
const AIM_ASSIST = 0.5;        // نصف متر مساعدة تصويب

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- renderer ---------------- */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const FORCE_SHADOWS = /shadows=1/.test(location.search);
const LOW_END = !FORCE_SHADOWS && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);
let pixelRatio = Math.min(window.devicePixelRatio || 1, LOW_END ? 1 : 1.25);
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = !LOW_END;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 420);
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
const input = { mx: 0, my: 0, attack: false, camYaw: Math.PI, camPitch: 0.30, dragging: false };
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
function initTracers(sc) {
  const geo = new THREE.BoxGeometry(0.03, 0.03, 1);
  geo.translate(0, 0, 0.5);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: 0xfff2c0, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    m.visible = false; m.userData.life = 0; m.renderOrder = 3;
    sc.add(m); tracers.push(m);
  }
}
const _trFrom = new THREE.Vector3(), _trTo = new THREE.Vector3();
function spawnTracer(from, to) {
  const t = tracers.find((x) => !x.visible) || tracers[0];
  t.visible = true;
  t.position.copy(from);
  t.lookAt(to);
  const d = from.distanceTo(to);
  t.scale.set(1, 1, Math.max(0.5, d));
  t.userData.life = 0.06;
  t.material.opacity = 0.95;
}
function updateTracers(dt) {
  for (const t of tracers) {
    if (!t.visible) continue;
    t.userData.life -= dt;
    t.material.opacity = Math.max(0, t.userData.life / 0.06) * 0.95;
    if (t.userData.life <= 0) t.visible = false;
  }
}
// شعاع الضرب: أول حاجة قدامك هي اللي بتاخد الرصاصة (مع مساعدة تصويب صغيرة)
const shotRay = new THREE.Raycaster();
const _sv = new THREE.Vector3(), _sd = new THREE.Vector3();
function castShot(shooter, yaw) {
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
  const end = new THREE.Vector3(ox + dx * reach, oy, oz + dz * reach);
  if (best) end.set(best.pos.x, terrainH(best.pos.x, best.pos.z) + 1.15, best.pos.z);
  return { enemy: best, dist: reach, end, hitWall: !best && wallD < RIFLE_RANGE };
}

// ترايسر من الفوهة لنهاية الشعاع الحقيقي
function fireTracerTo(shooter, shot) {
  (shooter.rifle || shooter.root).getWorldPosition(_trFrom);
  spawnTracer(_trFrom, shot.end);
  if (!shot.enemy) spawnSpark({ x: shot.end.x, z: shot.end.z }, shot.end.y);
  // لمعة فوهة
  muzzleLight.position.copy(_trFrom);
  muzzleLight.intensity = 5.5;
  muzzleT = 0.05;
}

// ترايسر للذكاء الاصطناعي (بدون شعاع كامل)
function fireTracerAI(f) {
  const shot = castShot(f, f.yaw);
  fireTracerTo(f, shot);
}
let muzzleT = 0;
const muzzleLight = new THREE.PointLight(0xffd08a, 0, 9, 2);

let hitmarkT = 0;
function flashHitmark(kill) {
  const el = document.getElementById('hitmark');
  if (!el) return;
  el.classList.toggle('kill', !!kill);
  el.classList.add('on');
  hitmarkT = kill ? 0.22 : 0.14;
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
function setHudVisible(on) { ui.hud.classList.toggle('on', on); }

/* ---------------- fighters ---------------- */
function clearFighters() {
  for (const f of game.fighters) f.dispose();
  game.fighters = [];
  game.player = null;
}

async function spawnRound() {
  clearFighters();
  const names = shuffle(CHARACTERS).slice(0, OPPONENTS + 1);
  // شخصيات حمو: تروفيل + مالفو كأعداء في كل جولة
  if (names.length > 2) { names[1] = 'truffle_man.glb'; names[2] = 'malfoy.glb'; }
  let done = 0;
  const gltfs = await Promise.all(names.map((n) =>
    loadCharacter(n).then((g) => { done++; ui.bar.style.width = (done / names.length) * 100 + '%'; return g; })
  ));

  const startAngle = Math.random() * Math.PI * 2;
  for (let i = 0; i < gltfs.length; i++) {
    const isPlayer = i === 0;
    const f = new Fighter({ file: names[i], gltf: gltfs[i], isPlayer, shadowTex: world.shadowTex, scene });
    const a = startAngle + (i / gltfs.length) * Math.PI * 2;
    const rad = isPlayer ? 22 : 22.5;
    f.place(Math.cos(a) * rad, Math.sin(a) * rad, Math.atan2(-Math.cos(a), -Math.sin(a)));
    if (!isPlayer) {
      f.ai = {
        target: null, retarget: rnd(0.5, 2), strafe: Math.random() < 0.5 ? 1 : -1,
        range: rnd(1.7, 2.5), aggr: rnd(0.55, 1), stuck: 0, stuckT: 0,
      };
      f.attackCd = rnd(0.3, 1.2);
    } else {
      game.player = f;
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
  game.kills = 0;
  game.alive = game.fighters.length;
  game.won = false;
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
  for (const { o } of hits) applyHit(attacker, o, dmg * (attacker.meleeMul || 1), 0.4, true);
  checkRoundEnd();
}

// رصاصة: شعاع واحد، أول هدف ياخده
function resolveShot(attacker, yaw, dmg) {
  const shot = castShot(attacker, yaw);
  fireTracerTo(attacker, shot);
  if (shot.enemy) {
    const falloff = Math.max(0.5, 1 - 0.5 * (shot.dist / RIFLE_RANGE));
    applyHit(attacker, shot.enemy, dmg * falloff, 0.15, false);
  }
  checkRoundEnd();
}

function applyHit(attacker, o, dmg, kb, melee) {
  const died = o.takeDamage(dmg, attacker.pos, kb);
  spawnSpark(o.pos);
  if (o.isPlayer) {
    showDmgDir(attacker.pos);
    sfx.hurt();
    game.shake = 0.45;
    ui.vig.classList.add('on');
    setTimeout(() => ui.vig.classList.remove('on'), 140);
  }
  if (attacker.isPlayer) {
    if (died) { sfx.death(); game.kills++; updateHud(); toast('قتلة!'); }
    else sfx.hit();
    flashHitmark(!!died);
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

function onPlayerDeath() {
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
  if (won) { sfx.win(); game.placement = 1; } else { sfx.lose(); }
  ui.endTitle.textContent = won ? 'آخر واحد واقف!' : 'خرجت من الميدان';
  ui.endTitle.style.filter = won ? '' : 'grayscale(.35)';
  ui.endStats.innerHTML = `
    <div><b>${won ? '1' : String(game.placement)}</b>المركز</div>
    <div><b>${game.kills}</b>قتلات</div>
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
    if (stepAcc > 1.15) { stepAcc = 0; sfx.step(spdNow > 4.2); }
  } else stepAcc = 1.15;
  const attacking = p.attackWindup > 0;
  const spd = attacking ? 1.5 : PLAYER_SPEED;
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

  // ضرب
  if (input.attack && p.attackCd <= 0) {
    const near = nearestEnemy(p, 3.4);
    if (near) {
      const ang = Math.atan2(near.pos.x - p.pos.x, near.pos.z - p.pos.z);
      let d = ((ang - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      if (Math.abs(d) < 1.2) p.yaw += d * Math.min(1, 20 * dt);
    }
    const melee = (p.meleeMul || 1) > 1;
    p.aimYaw = input.camYaw + Math.PI;       // التصويب في اتجاه الكاميرا (قدامها)
    if (p.attack()) {
      sfx.shot(); p.shootFx(); game.shake = 0.16; playerSwing = 0.17;
      if (!melee) fireTracerTo(p, castShot(p, p.aimYaw));   // الترايسر الحقيقي فورًا
    }
  }
  if (playerSwing > 0) {
    playerSwing -= dt;
    if (playerSwing <= 0) {
      playerSwing = -1;
      if ((p.meleeMul || 1) > 1) resolveMelee(p, PLAYER_DMG, PLAYER_RANGE, SWORD_ARC);
      else resolveShot(p, p.aimYaw != null ? p.aimYaw : p.yaw, PLAYER_DMG);
    }
  }
}

/* ---------------- AI ---------------- */
const tmpV = new THREE.Vector3();
function updateAI(f, dt) {
  if (!f.alive) return;
  const a = f.ai;
  a.retarget -= dt;
  if (!a.target || !a.target.alive || a.retarget <= 0) {
    a.target = nearestEnemy(f);
    a.retarget = rnd(1.5, 3.2);
  }
  const t = a.target;
  let dx = 0, dz = 0;
  let dist = 999;
  if (t) {
    const tx = t.pos.x - f.pos.x, tz = t.pos.z - f.pos.z;
    dist = Math.hypot(tx, tz) || 0.001;
    const nx = tx / dist, nz = tz / dist;
    const lowHp = f.hp < 34;
    const want = a.range + (lowHp ? 2.4 : 0);
    let radial = 0;
    if (dist > want + 0.45) radial = 1;
    else if (dist < want - 0.5) radial = -0.95;
    dx += nx * radial;
    dz += nz * radial;
    dx += -nz * a.strafe * 0.85;
    dz += nx * a.strafe * 0.85;
    if (dist < 2.35 && f.attackCd <= 0) {
      const ang = Math.atan2(tx, tz);
      let d = ((ang - f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      f.yaw += clamp(d, -10 * dt, 10 * dt);
      if (f.attack()) { sfx.shot(); f.shootFx(); fireTracerAI(f); f.pendingSwing = 0.17; }
    }
  }
  // بره الدائرة → ارجع للنص
  const r = Math.hypot(f.pos.x, f.pos.z) || 0.001;
  if (r > RING.r - 2.2) {
    const k = 2.0 + Math.max(0, r - RING.r) * 0.6;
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
    const need = p.r + 1.0;
    if (d < need && d > 0.001) {
      const k = (need - d) * 2.6;
      dx += (ox / d) * k;
      dz += (oz / d) * k;
    }
  }
  const len = Math.hypot(dx, dz);
  if (len > 0.001) {
    const speed = (t && dist < 3.2) ? 2.7 : 3.9;
    const facc = 1 - Math.exp(-9 * dt);
    f.vel.x += ((dx / len) * speed - f.vel.x) * facc;
    f.vel.z += ((dz / len) * speed - f.vel.z) * facc;
    const targetYaw = Math.atan2(dx, dz);
    let d = ((targetYaw - f.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    f.yaw += d * Math.min(1, 12 * dt);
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
const camRay = new THREE.Raycaster();
camRay.far = 7;
let camCollide = true;
function updateCamera(dt, menu) {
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
  const target = tmpA.set(p.pos.x, py + 2.05, p.pos.z);
  const dist = 6.0;
  const cp = Math.cos(input.camPitch);
  const desiredX = p.pos.x + Math.sin(input.camYaw) * dist * cp;
  const desiredZ = p.pos.z + Math.cos(input.camYaw) * dist * cp;
  const desiredY = py + 1.5 + dist * Math.sin(input.camPitch) + 0.55;
  const k = 1 - Math.exp(-9 * dt);
  camPos.lerp(tmpB.set(desiredX, Math.max(desiredY, py + 0.9), desiredZ), k);
  // تصادم الكاميرا: لو في صخرة/شجرة بينها وبين اللاعب، قرّبها
  if (camCollide && blockers.length) {
    let near = -1;
    for (const oy of [0.6, 2.3]) {           // من عند الرجلين ومن عند الصدر
      tmpB.set(p.pos.x, py + oy, p.pos.z);
      tmpC.subVectors(camPos, tmpB);
      const wantD = tmpC.length();
      if (wantD < 0.6) continue;
      tmpC.multiplyScalar(1 / wantD);
      camRay.set(tmpB, tmpC);
      camRay.far = wantD;
      const hit = camRay.intersectObjects(blockers, true)[0];
      // العوائق اللازقة في اللاعب بنسيبها (السحب جواها أسوأ من التغطية)
      if (hit && hit.distance > 1.8 && hit.distance < wantD - 0.05) {
        const d = Math.max(1.9, hit.distance - 0.30);
        if (near < 0 || d < near) { near = d; tmpA.copy(tmpB); }
      }
    }
    if (near > 0) {
      tmpC.subVectors(camPos, tmpA).normalize();
      camPos.copy(tmpA).addScaledVector(tmpC, near);
      camPos.y = Math.max(camPos.y, terrainH(camPos.x, camPos.z) + 0.65);
    }
  }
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
  p.meleeMul = l.mul;
  if (p.rifle) p.rifle.visible = false;
  if (p.weapon && p.weapon.parent) p.weapon.parent.remove(p.weapon);
  const w = l.mesh.clone(true);
  w.userData.baseScale = w.scale.clone();
  p.weapon = w;
  w.position.set(0, 0, 0);
  w.rotation.set(l.handRot[0], l.handRot[1], l.handRot[2]);
  w.scale.multiplyScalar(l.handScale);
  w.userData.off = { x: l.handOff[0], y: l.handOff[1], z: l.handOff[2] };
  p.root.add(w);
  toast('خدت ' + l.name + '! ضربتك أقوى');
  sfx.hit();
}

/* ---------------- loop ---------------- */
let last = performance.now();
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
  } else if (game.state === 'menu' || game.state === 'countdown') {
    for (const f of game.fighters) f.update(dt);
  } else if (game.state === 'over') {
    for (const f of game.fighters) f.update(dt);
    updateRing(dt * 0.35);
  }

  if (autoAlignPause > 0) autoAlignPause -= dt;
  updateSparks(dt);
  updateTracers(dt);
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

// واجهة اختبار
window.__game = {
  get state() { return game.state; },
  get fps() { return fpsAvg; },
  get alive() { return game.alive; },
  get kills() { return game.kills; },
  get player() { return game.player; },
  get fighters() { return game.fighters; },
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
