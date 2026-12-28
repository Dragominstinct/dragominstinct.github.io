// سباق الكثبان — نقطة التشغيل: المشهد، الحلقة، السباق، والواجهة.
import * as THREE from '../vendor/three.min.js';
import { Terrain } from './terrain.js';
import { Car } from './car.js';
import { Quality, PRESETS, ORDER } from './quality.js';
import { SandParticles, DustWall, Lightning, Flag, makeFlagTexture } from './fx.js';
import { Water, Oasis } from './oasis.js';
import { RockField } from './fracture.js';
import { Scorpion } from './scorpion.js';
import { AudioSys } from './audio.js';
import { Controls } from './controls.js';
import { Race, GATE_COUNT, LAPS } from './race.js';
import { Track } from './track.js';
import { Hud } from './hud.js';
import { clamp, damp, lerp } from './util.js';
import { GLTFLoader, DRACOLoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } from '../vendor/gltfloader.min.js';

const app = document.getElementById('app');
const canvas = document.getElementById('c');
const hud = new Hud();
hud.setLoading(0.05, 'بيتجهّز…');

// ---------- الرسم ----------
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setSize(window.innerWidth, window.innerHeight, false);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdcc39a, 250, 780);
const camera = new THREE.PerspectiveCamera(62, 1.7, 0.4, 900);
let portraitCam = 1;   // ١ في الوضع العرضي، لحد ٢ في الطولي (بيتظبط في resize)
// بلوم (بعد المعالجة) — بيتطفي في الجودة المنخفضة
let composer = null;
let bloomPass = null;
let useBloom = true;
camera.position.set(0, 12, -18);

// ---------- الجودة ----------
const quality = new Quality(renderer, () => {});
const initialLevel = quality.detect();
quality.level = initialLevel;
quality.preset = PRESETS[initialLevel];
quality.apply = applyQuality;
renderer.setPixelRatio(Math.max(1.25, Math.min(window.devicePixelRatio || 1, quality.preset.pixelRatio)));
const preset0 = quality.preset;

// ---------- السما ----------
const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    uTop: { value: new THREE.Color(0x1f63a2) },
    uHorizon: { value: new THREE.Color(0xf2cd94) },
    uSunDir: { value: new THREE.Vector3(0.55, 0.55, -0.62).normalize() },
    uStorm: { value: 0 },
    uStormColor: { value: new THREE.Color(0x8a6a45) },
  },
  vertexShader: `
    varying vec3 vWorld;
    void main(){
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    precision mediump float;
    varying vec3 vWorld;
    uniform vec3 uTop, uHorizon, uSunDir, uStormColor;
    uniform float uStorm;
    void main(){
      vec3 dir = normalize(vWorld - cameraPosition);
      float h = clamp(dir.y, -1.0, 1.0);
      float up = clamp(h, 0.0, 1.0);
      // تدرّج: أزرق فوق، ذهبي عند الأفق، ولمعة قريبة من الشمس
      vec3 col = mix(uHorizon, uTop, pow(up, 0.26));
      float sd = max(dot(dir, normalize(uSunDir)), 0.0);
      // قرص الشمس + هالة واسعة + وهج أفق
      col += vec3(1.0, 0.93, 0.76) * pow(sd, 1400.0) * 9.0;
      col += vec3(1.0, 0.82, 0.55) * pow(sd, 26.0) * 0.55;
      col += vec3(1.0, 0.72, 0.42) * pow(sd, 5.0) * 0.16;
      // شريط حراري عند الأفق
      float band = exp(-abs(h) * 13.0);
      col = mix(col, vec3(0.98, 0.80, 0.55), band * 0.38);
      // تحت الأفق: لون الرمل البعيد
      col = mix(vec3(0.863, 0.765, 0.604), col, smoothstep(-0.10, 0.03, h));
      col = mix(col, uStormColor, uStorm * (0.30 + 0.55 * (1.0 - up)));
      gl_FragColor = vec4(col, 1.0);
    }`,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
});
function makeCloudTexture() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), cc = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (cc * (1 - u) + d * u) * v;
  };
  const fbm = (x, y) => { let s = 0, amp = 1, norm = 0; for (let i = 0; i < 5; i++) { s += noise(x, y) * amp; norm += amp; amp *= 0.5; x *= 2.1; y *= 2.1; } return s / norm; };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const u = i / w, v = j / h;
      const n = fbm(u * 9 + 3.1, v * 16 + 1.7) * 0.65 + fbm(u * 22, v * 30) * 0.35;
      const band = Math.exp(-Math.pow((v - 0.42) / 0.30, 2));
      let a = (n - 0.52) * 3.2 * band;
      a = Math.max(0, Math.min(1, a));
      const k = (j * w + i) * 4;
      img.data[k] = 255; img.data[k + 1] = 250; img.data[k + 2] = 244;
      img.data[k + 3] = Math.round(a * 235);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
const cloudTex = makeCloudTexture();
const cloudMat = new THREE.MeshBasicMaterial({
  map: cloudTex, transparent: true, opacity: 0.55, depthWrite: false,
  side: THREE.BackSide, blending: THREE.NormalBlending, fog: false,
});
const cloudLayer = new THREE.Mesh(new THREE.SphereGeometry(560, 32, 16), cloudMat);
cloudLayer.frustumCulled = false;
scene.add(cloudLayer);

const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 14), skyMat);
sky.frustumCulled = false;
scene.add(sky);

// بيئة PBR من السما نفسها
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 14), skyMat.clone()));
const envRT = pmrem.fromScene(envScene, 0.02);
scene.environment = envRT.texture;

// ---------- الإضاءة ----------
const sun = new THREE.DirectionalLight(0xfff0d0, 3.1);
sun.position.set(60, 92, -52);
sun.castShadow = true;
sun.shadow.mapSize.set(preset0.shadowSize, preset0.shadowSize);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 220;
sun.shadow.camera.left = -70;
sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70;
sun.shadow.camera.bottom = -70;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.04;
scene.add(sun);
scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xa8c8e8, 0x9c7642, 0.34);
scene.add(hemi);
const flashLight = new THREE.AmbientLight(0xcfe0ff, 0);
scene.add(flashLight);

// ---------- العالم ----------
hud.setLoading(0.15);
const terrain = new Terrain(preset0);
scene.add(terrain.mesh);
terrain.setRippleScale(preset0.rippleRepeat);
hud.setLoading(0.35);

const water = new Water(scene, renderer, terrain, preset0);
const oasis = new Oasis(scene, terrain, preset0);
hud.setLoading(0.5);

const car = new Car(scene, terrain);
hud.setLoading(0.55, 'بيحمّل العربية…');
// تحميل موديل العربية الحقيقي (Ferrari 458 — CC BY 4.0، الإسناد في شاشة الكريدت)
try {
  const draco = new DRACOLoader();
  draco.setDecoderPath('./vendor/draco/');
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(draco);
  const gltf = await gltfLoader.loadAsync('./assets/car.glb');
  car.setModel(gltf.scene);
} catch (err) {
  console.warn('car model failed', err);
}
const race = new Race(scene, terrain);
const track = new Track(scene, terrain);
const rocks = new RockField(scene, terrain, 10);
const particles = new SandParticles(scene, 4200);
particles.setCount(preset0.particles);
particles.setPixelRatio(renderer.getPixelRatio());
const dust = new DustWall(scene);
dust.setSteps(preset0.dustSteps);
const lightning = new Lightning(scene);
hud.setLoading(0.68);

// ---------- أعلام القماش ----------
const flagTex = makeFlagTexture('#8f1f1f', '#e6b95c');
const flags = [];
const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, metalness: 0.6, roughness: 0.45 });
const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 4.4, 7);
function addFlag(x, z, rotY, scale = 1) {
  const y = terrain.heightAt(x, z);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.set(x, y + 2.2 * scale, z);
  pole.scale.setScalar(scale);
  pole.castShadow = true;
  scene.add(pole);
  const f = new Flag(2.3 * scale, 1.45 * scale, preset0.flagCols, preset0.flagRows, flagTex);
  f.parentScene = scene;
  f.mesh.position.set(x, y + 4.1 * scale, z);
  f.mesh.rotation.y = rotY;
  f.iterations = preset0.clothIter;
  scene.add(f.mesh);
  flags.push(f);
  return f;
}
// أعلام عند بوابة البداية وبوابة في النص
for (const gt of [0.0, 0.5]) {
  const p = terrain.pointAt(gt, -8.2);
  const h = terrain.headingAt(gt);
  addFlag(p.x, p.z, h + 0.5);
  const p2 = terrain.pointAt(gt, 8.2);
  addFlag(p2.x, p2.z, h - 0.5);
}
// علم كبير عند الواحة
addFlag(terrain.oasis.x + 18, terrain.oasis.y + 6, 0.9, 1.35);

// ---------- عقارب ----------
const scorpions = [];
const scorpSpots = [0.18, 0.62].slice(0, Math.max(1, preset0.scorpions || 2));
for (const t of scorpSpots) {
  const p = terrain.pointAt(t, 13);
  scorpions.push(new Scorpion(scene, terrain, p.x, p.z, 1.5));
}

// ---------- شاشة الوميض ----------
const speedLinesEl = document.getElementById('speedLines');
const flashEl = document.createElement('div');
flashEl.style.cssText = 'position:absolute;inset:0;background:#dfe9ff;opacity:0;pointer-events:none;mix-blend-mode:screen';
app.appendChild(flashEl);

// ---------- الصوت والتحكم ----------
const audio = new AudioSys();
const controls = new Controls(app);

// ---------- الجودة: التطبيق الحيّ ----------
function applyQuality(preset, level) {
  // نفس أرضية الدقة اللي في quality.js: مفيش تنزيل تحت ١.٢٥×
  renderer.setPixelRatio(Math.max(1.25, Math.min(window.devicePixelRatio || 1, preset.pixelRatio)));
  particles.setPixelRatio(renderer.getPixelRatio());
  particles.setCount(preset.particles);
  water.setQuality(preset);
  dust.setSteps(preset.dustSteps);
  oasis.setQuality(preset);
  for (const f of flags) f.iterations = preset.clothIter;
  if (typeof car !== 'undefined' && car.setDetail) car.setDetail(level === 'high' || level === 'ultra');
  useBloom = level !== 'low';
  if (bloomPass) bloomPass.strength = level === 'ultra' ? 0.7 : level === 'high' ? 0.55 : 0.4;
  if (sun.shadow.mapSize.width !== preset.shadowSize) {
    sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  resize();
  hud.setQuality(preset.label, preset.key);
}
applyQuality(preset0, initialLevel);

// كومبوزر البلوم
composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.82);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ---------- مقاس الشاشة ----------
function resize() {
  const w = Math.max(1, app.clientWidth);
  const h = Math.max(1, app.clientHeight);
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  camera.aspect = w / h;
  // في الوضع الطولي بنوسّع الزاوية ونبعّد الكاميرا شوية عشان المسار يبان
  portraitCam = camera.aspect < 1 ? clamp(1 / camera.aspect, 1, 2.0) : 1;
  camera.updateProjectionMatrix();
}
// الوضع الطولي شغال عادي: المقاس بيتبع الشاشة، والكاميرا بتتظبط على النسبة
function updateOrientation() {
  resize();
}
window.addEventListener('resize', updateOrientation);
window.addEventListener('orientationchange', () => setTimeout(updateOrientation, 150));
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => setTimeout(updateOrientation, 80));
updateOrientation();

// ---------- حالة اللعبة ----------
const G = {
  state: 'idle',          // idle | countdown | racing | finished
  countdown: 0,
  lapTime: 0,
  totalTime: 0,
  nextStrike: 6 + Math.random() * 6,
  emitAcc: 0,
  shake: 0,
  shakeOn: true,
  time: 0,
  lastFinish: null,
};

hud.setBest(race.bestLap);
hud.setLoading(0.85);
// سطر بسيط للاعب: الجودة بس، من غير أي أسماء تقنية للريندرر أو الـAPI
const qualityLine = () => `الجودة: ${PRESETS[quality.level].label} · بتتظبط لوحدها حسب جهازك`;
hud.el.autoNote.textContent = qualityLine();

function startPosition() {
  const t = 0.988;
  const p = terrain.pointAt(t, 0);
  return { x: p.x, z: p.z, heading: terrain.headingAt(t) };
}

function resetRace() {
  const sp = startPosition();
  car.reset(sp.x, sp.z, sp.heading);
  race.reset();
  rocks.reset();
  terrain.clearDeform();
  terrain.deformCenter.set(sp.x, sp.z);
  terrain._syncDeformRect();
  G.lapTime = 0;
  G.totalTime = 0;
  G.nextStrike = 5 + Math.random() * 6;
  flashEl.style.opacity = '0';
  // كاميرا ورا العربية فورًا
  const fx = Math.sin(sp.heading), fz = Math.cos(sp.heading);
  camera.position.set(sp.x - fx * 9, car.pos.y + 4.2, sp.z - fz * 9);
  camera.lookAt(sp.x + fx * 6, car.pos.y + 1.2, sp.z + fz * 6);
}

function startCountdown() {
  hud.show(false, 'start');
  hud.show(false, 'finish');
  hud.show(true, 'hud');
  resetRace();
  audio.init();
  G.state = 'countdown';
  G.countdown = 3.35;
  hud.countdown('3');
}

function startRaceNow() {
  G.state = 'racing';
  race.start();
  hud.countdown(null);
  audio.blip(880, 0.18, 0.22);
}

function finishRace(res) {
  G.state = 'finished';
  const isRecord = race.bestLap > 0 && Math.abs(res.lastLap - race.bestLap) < 0.001;
  hud.finish(res.total, race.bestLap, isRecord);
  hud.setBest(race.bestLap);
  audio.finishSound();
}

// ---------- واجهة ----------
document.getElementById('btnStart').addEventListener('click', () => {
  audio.init();
  startCountdown();
});
document.getElementById('btnAgain').addEventListener('click', () => {
  hud.show(false, 'finish');
  startCountdown();
});
document.getElementById('btnHome').addEventListener('click', () => {
  hud.show(false, 'finish');
  hud.show(true, 'start');
  G.state = 'idle';
  resetRace();
});
document.getElementById('btnHowTo').addEventListener('click', () => hud.show(true, 'howTo'));
document.getElementById('btnHowToClose').addEventListener('click', () => hud.show(false, 'howTo'));
document.getElementById('btnSettings').addEventListener('click', () => hud.show(true, 'settings'));
document.getElementById('btnCredits').addEventListener('click', () => hud.show(true, 'credits'));
document.getElementById('btnCreditsStart').addEventListener('click', () => hud.show(true, 'credits'));
document.getElementById('btnCreditsClose').addEventListener('click', () => hud.show(false, 'credits'));
document.getElementById('btnSettingsClose').addEventListener('click', () => hud.show(false, 'settings'));

let muted = false;
document.getElementById('btnSound').addEventListener('click', (e) => {
  muted = !muted;
  audio.setMuted(muted);
  e.currentTarget.textContent = muted ? '🔇' : '🔊';
  document.getElementById('swSound').classList.toggle('on', !muted);
});

for (const opt of document.getElementById('qualityOpts').children) {
  opt.addEventListener('click', () => {
    quality.set(opt.dataset.q, { manual: true });
    hud.el.perfNote.textContent = `${quality.summary()} · مقاس ${Math.round(app.clientWidth)}×${Math.round(app.clientHeight)}`;
  });
}

const swTilt = document.getElementById('swTilt');
swTilt.addEventListener('click', () => {
  const on = !swTilt.classList.contains('on');
  swTilt.classList.toggle('on', on);
  controls.enableTilt(on);
});
const swShake = document.getElementById('swShake');
swShake.addEventListener('click', () => {
  G.shakeOn = !G.shakeOn;
  swShake.classList.toggle('on', G.shakeOn);
});
const swSound = document.getElementById('swSound');
swSound.addEventListener('click', () => {
  muted = !muted;
  audio.setMuted(muted);
  swSound.classList.toggle('on', !muted);
  document.getElementById('btnSound').textContent = muted ? '🔇' : '🔊';
});
const swFps = document.getElementById('swFps');
swFps.addEventListener('click', () => {
  const on = !swFps.classList.contains('on');
  swFps.classList.toggle('on', on);
  hud.el.fpsChip.style.display = on ? 'flex' : 'none';
});
document.getElementById('btnResetBest').addEventListener('click', () => {
  localStorage.removeItem('duneRush.bestLap');
  race.bestLap = 0;
  hud.setBest(0);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) G.paused = true; else G.paused = false;
});

// ---------- الكاميرا ----------
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();
let nitroBlend = 0;
function updateCamera(dt) {
  if (G.freezeCam) return;
  const h = car.heading + car.slip;
  const fx = Math.sin(h), fz = Math.cos(h);
  const speedT = clamp(Math.abs(car.speed) / 46, 0, 1);
  // كاميرا سينمائية وقت النيترو: تقرب وتنزل وتوسّع الزاوية وتميل مع العربية
  nitroBlend = damp(nitroBlend, (car.nitroActive && Math.abs(car.speed) > 16) ? 1 : 0, 2.4, dt);
  const nb = nitroBlend;
  const pB = portraitCam - 1;                      // ٠ في العرضي، لحد ١ في الطولي
  // الطولي: العربية تبقى أقرب وأكبر في الكادر (كانت صغيرة) — من غير ما المسار يختفي
  const dist = (lerp(8.1, 10.2, speedT) - nb * 1.5) * (1 + pB * 0.02);
  const height = (lerp(3.85, 4.75, speedT) - nb * 1.0) * (1 + pB * 0.12);
  const px = -fz, pz = fx;
  const side = clamp(car.slip, -0.4, 0.4) * (2.2 + nb * 1.6);
  camTarget.set(
    car.pos.x - fx * dist + px * side,
    car.pos.y + height,
    car.pos.z - fz * dist + pz * side,
  );
  camera.position.x = damp(camera.position.x, camTarget.x, 6.5, dt);
  camera.position.y = damp(camera.position.y, camTarget.y, 5.5, dt);
  camera.position.z = damp(camera.position.z, camTarget.z, 6.5, dt);
  // اهتزاز
  G.shake = Math.max(0, G.shake - dt * 2.4);
  const sh = G.shakeOn ? G.shake : 0;
  if (sh > 0.001) {
    const a = sh * 0.55;
    camera.position.x += (Math.random() - 0.5) * a;
    camera.position.y += (Math.random() - 0.5) * a;
  }
  camLook.set(
    car.pos.x + fx * 7.5,
    car.pos.y + 1.5 + sh * 0.3,
    car.pos.z + fz * 7.5,
  );
  const bank = -car.roll * (0.35 + nb * 0.55) - car.slip * 0.10 * (0.5 + nb);
  camera.up.set(Math.sin(bank), Math.cos(bank), 0);
  camera.lookAt(camLook);
  const fovT = (57 + speedT * 8 + nb * 11) * (1 + pB * 0.10);
  camera.fov = damp(camera.fov, fovT, 3.2, dt);
  camera.updateProjectionMatrix();
  // الشمس والظل بيتبعوا العربية
  sun.position.set(car.pos.x + 60, car.pos.y + 92, car.pos.z - 52);
  sun.target.position.copy(car.pos);
  sun.target.updateMatrixWorld();
  sky.position.copy(camera.position);
}

// ---------- الجزيئات ----------
function emitSand(dt) {
  const spd = Math.abs(car.speed);
  const surf = car.surface;
  const rate = surf === 'sand' ? 26 + spd * 5.2 : surf === 'water' ? 14 + spd * 3 : 6 + spd * 1.4;
  G.emitAcc += rate * dt;
  const n = Math.min(48, Math.floor(G.emitAcc));
  G.emitAcc -= n;
  for (let i = 0; i < n; i++) {
    const w = Math.floor(Math.random() * 4);
    const c = car.wheelContacts[w];
    const back = -0.7 - Math.random() * 0.8;
    const spread = (Math.random() - 0.5) * 2.4;
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    const vx = fx * car.speed * 0.22 + fz * spread;
    const vz = fz * car.speed * 0.22 - fx * spread;
    particles.emit(
      c.x + (Math.random() - 0.5) * 0.5,
      c.y + 0.08,
      c.z + (Math.random() - 0.5) * 0.5,
      vx, 1.4 + Math.random() * 2.6 + Math.abs(car.speed) * 0.06, vz,
      0.7 + Math.random() * 0.8,
      surf === 'water' ? 0.42 : 0.30 + Math.random() * 0.2,
    );
  }
  // غبار النيترو
  if (car.nitroActive) {
    for (let i = 0; i < 3; i++) {
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      particles.emit(
        car.pos.x - fx * 2.3 + (Math.random() - 0.5) * 0.6,
        car.pos.y + 0.5,
        car.pos.z - fz * 2.3 + (Math.random() - 0.5) * 0.6,
        -fx * 3, 1.2, -fz * 3, 0.5, 0.26,
      );
    }
  }
}

// ---------- الصواعق ----------
function updateLightning(dt) {
  lightning.update(dt);
  if (G.state !== 'racing') return;
  G.nextStrike -= dt;
  if (G.nextStrike <= 0) {
    G.nextStrike = 7 + Math.random() * 9;
    const ang = Math.random() * Math.PI * 2;
    const dist = 70 + Math.random() * 110;
    const x = car.pos.x + Math.cos(ang) * dist;
    const z = car.pos.z + Math.sin(ang) * dist;
    const y = terrain.heightAt(x, z);
    lightning.strike(x, z, y, 110 + Math.random() * 60);
    audio.thunder(1);
  }
  flashEl.style.opacity = String(lightning.flash * 0.45);
  flashLight.intensity = lightning.flash * 1.5;
}

// ---------- الحلقة ----------
let last = performance.now();
let hudTick = 0;
let qTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, Math.max(0.0005, raw));
  if (G.paused) return;
  G.time += dt;

  const input = controls.update();
  car.setBraking(input.brake);

  // عدّ تنازلي
  if (G.state === 'countdown') {
    const prev = Math.ceil(G.countdown);
    G.countdown -= dt;
    const cur = Math.ceil(G.countdown);
    if (cur !== prev && cur > 0) hud.countdown(String(cur));
    if (G.countdown <= 0) startRaceNow();
  }

  if (G.state === 'racing') {
    car.update(dt, input);
    const ev = race.update(dt, car, G.time);
    G.lapTime = race.elapsed - race.lapStart;
    if (ev) {
      if (ev.type === 'gate') audio.gate();
      else if (ev.type === 'lap') { audio.gate(); G.shake = Math.max(G.shake, 0.25); }
      else if (ev.type === 'finish') finishRace(ev);
    }
    emitSand(dt);
  } else if (G.state === 'countdown') {
    car.update(dt, { steer: 0, brake: true, nitro: false });
  } else {
    // شاشة البداية: العربية واقفة
    car.update(dt, { steer: 0, brake: true, nitro: false });
  }

  rocks.update(dt, car, quality.preset.cells, () => {
    audio.crack();
    G.shake = Math.max(G.shake, 0.5);
    for (let i = 0; i < 14; i++) {
      particles.emit(car.pos.x + (Math.random() - 0.5) * 2, car.pos.y + 0.4, car.pos.z + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.8, 0.32);
    }
  });
  for (const s of scorpions) s.update(dt, car);

  terrain.updateDeform(dt, car.pos);
  particles.update(G.time);
  const storm = race.storm;
  skyMat.uniforms.uStorm.value = storm * 0.85;
  cloudLayer.rotation.y = G.time * 0.004;
  cloudLayer.position.copy(camera.position);
  cloudMat.opacity = 0.55 + storm * 0.25;
  dust.setDensity(0.55 + storm * 0.55);
  dust.update(dt, camera, storm, G.time);
  water.update(dt, G.time);
  for (const f of flags) {
    f.update(dt, G.time, 1.0 + storm * 0.7, new THREE.Vector3(1, 0.05, 0.35));
  }
  updateLightning(dt);
  updateCamera(dt);

  // صوت
  audio.update(dt, {
    rpm: car.rpm, speed: car.speed, surface: car.surface, slip: car.slip,
    paused: G.state !== 'racing',
  });

  // جودة تلقائية
  const changed = quality.update(dt);
  if (changed) {
    hud.el.autoNote.textContent = qualityLine();
    hud.el.perfNote.textContent = `${quality.summary()} · مقاس ${Math.round(app.clientWidth)}×${Math.round(app.clientHeight)}`;
    audio.blip(changed === 'down' ? 420 : 720, 0.08, 0.12);
  }

  // رسم: انعكاس الماية ثم المشهد
  water.renderReflection(camera, scene);
  if (useBloom && composer) composer.render();
  else renderer.render(scene, camera);

  // واجهة
  const spdNow = Math.abs(car.speed);
  const sl = clamp((spdNow - 18) / 26, 0, 1) * (car.nitroActive ? 1 : 0.55);
  speedLinesEl.style.opacity = String(sl * 0.55);
  speedLinesEl.style.transform = `scale(${1 + sl * 0.18})`;

  hudTick += dt;
  if (hudTick > 0.08) {
    hudTick = 0;
    hud.update({
      speedKmh: car.speedKmh,
      lap: race.lap,
      lapTime: G.lapTime,
      nitro: car.nitro,
      arrow: race.arrowAngle(car),
      dist: race.distanceToNext(car),
      fps: quality.fps,
    });
  }
}

// قائمة اللي مش بينعكس في الماية (توفير في رندر الانعكاس)
water.skipList = [
  car.group, dust.mesh, particles.points, track.group,
  ...race.gates.map((g) => g.curtain),
  ...scorpions.map((s) => s.group),
  ...rocks.rocks.map((r) => r.mesh),
].filter(Boolean);

// تسجيل الـservice worker عشان اللعبة تفتح أوفلاين
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

resetRace();
hud.setLoading(1);
requestAnimationFrame(frame);

// أدوات اختبار (مش ظاهرة للمستخدم)
window.__game = {
  car, race, quality, hud, terrain, track, renderer, scene, camera, lightning, particles, water, oasis, dust, scorpions, rocks,
  state: G,
  startNow: () => { hud.show(false, 'start'); startCountdown(); },
  forceRace: () => { hud.show(false,'start'); hud.show(false,'finish'); hud.show(false,'settings'); G.state = 'racing'; race.start(); hud.countdown(null); hud.show(true, 'hud'); },
  setQuality: (k) => quality.set(k, { manual: true }),
  snapCamera: () => {
    const h = car.heading + car.slip;
    const fx = Math.sin(h), fz = Math.cos(h);
    camera.position.set(car.pos.x - fx * 8.4, car.pos.y + 4.2, car.pos.z - fz * 8.4);
    camera.lookAt(car.pos.x + fx * 6, car.pos.y + 1.4, car.pos.z + fz * 6);
    camera.fov = 60; camera.updateProjectionMatrix();
  },
  ageParticles: (t) => { particles.mat.uniforms.uTime.value += t; },
  teleportNextGate: () => {
    const g = race.nextGate;
    if (!g) return;
    car.pos.set(g.pos.x, terrain.heightAt(g.pos.x, g.pos.z) + 0.9, g.pos.z);
    car.heading = g.heading;
    car.speed = 0;
  },
  measure: (seconds = 5) => new Promise((resolve) => {
    const t0 = performance.now();
    let frames = 0;
    let worst = 0;
    let lastT = t0;
    function tick() {
      const now = performance.now();
      frames++;
      worst = Math.max(worst, now - lastT);
      lastT = now;
      if (now - t0 < seconds * 1000) requestAnimationFrame(tick);
      else resolve({
        fps: frames / ((now - t0) / 1000),
        frames,
        worstFrameMs: worst,
        level: quality.level,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      });
    }
    requestAnimationFrame(tick);
  }),
};
