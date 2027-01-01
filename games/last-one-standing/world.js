import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ارتفاع الأرض — مسطّحة نسبيًا في نص الساحة وتطلع تلال على الأطراف
export function terrainH(x, z) {
  const d = Math.hypot(x, z);
  const flat = clamp(1 - d / 40, 0, 1);
  let h =
    (Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.8 +
      Math.sin((x + z) * 0.062) * 0.5 +
      Math.cos(x * 0.048 - z * 0.071) * 0.32) * flat;
  const rim = Math.max(0, d - 44);
  h += Math.min(7.5, Math.pow(rim / 26, 2) * 9);
  return h;
}

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.62)');
  grd.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildSky(scene) {
  const geo = new THREE.SphereGeometry(280, 20, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x0a1338) },
      mid: { value: new THREE.Color(0x40598f) },
      bot: { value: new THREE.Color(0xe0904f) },
    },
    vertexShader: `varying float vh; void main(){ vh = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying float vh;
      void main(){
        float t = clamp(vh * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = t > 0.5 ? mix(mid, top, (t - 0.5) * 2.0) : mix(bot, mid, t * 2.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  scene.add(sky);
}

function buildGround(scene) {
  const g = new THREE.PlaneGeometry(170, 170, 60, 60);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, terrainH(p.getX(i), p.getZ(i)));
  }
  const geo = g.toNonIndexed();
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(0x7f9b4e); // عشب ناشف
  const cB = new THREE.Color(0xb4a06a); // رمل
  const cC = new THREE.Color(0x5f7d3c); // عشب غامق
  const cD = new THREE.Color(0x8d8570); // صخر
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = (Math.sin(x * 0.31) * Math.cos(z * 0.27) + Math.sin((x - z) * 0.14)) * 0.5 + 0.5;
    tmp.copy(cA).lerp(cB, clamp(n * 0.9, 0, 1));
    if (n > 0.72) tmp.lerp(cC, (n - 0.72) * 1.6);
    if (y > 1.6) tmp.lerp(cD, clamp((y - 1.6) / 4, 0, 0.85));
    const v = 0.92 + Math.random() * 0.16;
    colors[i * 3] = tmp.r * v;
    colors[i * 3 + 1] = tmp.g * v;
    colors[i * 3 + 2] = tmp.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  scene.add(mesh);
}

function instanced(geo, mat, count) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  return m;
}

function buildProps(scene) {
  const props = []; // {x,z,r,h} للتصادم
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();

  function freeSpot(r, minR = 0, maxR = 60, tries = 30) {
    for (let i = 0; i < tries; i++) {
      const a = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * (maxR - minR) + minR;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      if (rad < 9) continue; // سيب النص فاضي
      let ok = true;
      for (const p of props) {
        if (Math.hypot(p.x - x, p.z - z) < p.r + r + 1.1) { ok = false; break; }
      }
      if (ok) return { x, z };
    }
    return null;
  }

  // صخور
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMat = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: false, color: 0x8b8a86 });
  const rocks = instanced(rockGeo, rockMat, 58);
  let n = 0;
  for (let i = 0; i < 58; i++) {
    const r = 0.55 + Math.random() * 1.15;
    const spot = freeSpot(r);
    if (!spot) continue;
    const h = r * (0.5 + Math.random() * 0.5);
    q.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3));
    v.set(spot.x, terrainH(spot.x, spot.z) + h * 0.35, spot.z);
    s.set(r * (0.8 + Math.random() * 0.5), h, r * (0.8 + Math.random() * 0.5));
    m4.compose(v, q, s);
    rocks.setMatrixAt(n, m4);
    const g = 0.42 + Math.random() * 0.28;
    col.setRGB(g * 1.05, g, g * 0.92);
    rocks.setColorAt(n, col);
    props.push({ x: spot.x, z: spot.z, r: r * 0.85 });
    n++;
  }
  rocks.count = n;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  scene.add(rocks);
  blockers.push(rocks);

  // شجر ميت — جزع + تاج
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 3.1, 5);
  trunkGeo.translate(0, 1.55, 0);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3626, flatShading: true });
  const leafGeo = new THREE.ConeGeometry(1.5, 3.4, 6);
  leafGeo.translate(0, 3.9, 0);
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x2f4a2c, flatShading: true });
  const trunks = instanced(trunkGeo, trunkMat, 30);
  const leaves = instanced(leafGeo, leafMat, 30);
  let tn = 0;
  for (let i = 0; i < 30; i++) {
    const spot = freeSpot(1.0, 12, 62);
    if (!spot) continue;
    const sc = 0.8 + Math.random() * 0.55;
    q.setFromEuler(new THREE.Euler(0, Math.random() * 6.28, 0));
    v.set(spot.x, terrainH(spot.x, spot.z), spot.z);
    s.set(sc, sc * (0.85 + Math.random() * 0.35), sc);
    m4.compose(v, q, s);
    trunks.setMatrixAt(tn, m4);
    leaves.setMatrixAt(tn, m4);
    leaves.setColorAt(tn, col.setRGB(0.55 + Math.random() * 0.4, 0.7 + Math.random() * 0.35, 0.5));
    props.push({ x: spot.x, z: spot.z, r: 0.55 * sc });
    tn++;
  }
  trunks.count = leaves.count = tn;
  trunks.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  scene.add(trunks, leaves);
  blockers.push(trunks, leaves);

  // صناديق
  const crateGeo = new THREE.BoxGeometry(1, 1, 1);
  const crateMat = new THREE.MeshLambertMaterial({ color: 0x9a6f3c, flatShading: true });
  const crates = instanced(crateGeo, crateMat, 26);
  let cn = 0;
  for (let i = 0; i < 26; i++) {
    const spot = freeSpot(0.8, 10, 55);
    if (!spot) continue;
    const sc = 0.75 + Math.random() * 0.5;
    q.setFromEuler(new THREE.Euler(0, Math.random() * 3.14, 0));
    v.set(spot.x, terrainH(spot.x, spot.z) + sc * 0.5, spot.z);
    s.set(sc, sc, sc);
    m4.compose(v, q, s);
    crates.setMatrixAt(cn, m4);
    crates.setColorAt(cn, col.setRGB(0.85 + Math.random() * 0.3, 0.8 + Math.random() * 0.25, 0.6 + Math.random() * 0.2));
    props.push({ x: spot.x, z: spot.z, r: sc * 0.62 });
    cn++;
  }
  crates.count = cn;
  crates.instanceMatrix.needsUpdate = true;
  if (crates.instanceColor) crates.instanceColor.needsUpdate = true;
  scene.add(crates);
  blockers.push(crates);

  // براميل
  const barGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.15, 8);
  const barMat = new THREE.MeshLambertMaterial({ color: 0x6b7f8c, flatShading: true });
  const barrels = instanced(barGeo, barMat, 18);
  let bn = 0;
  for (let i = 0; i < 18; i++) {
    const spot = freeSpot(0.5, 10, 55);
    if (!spot) continue;
    q.setFromEuler(new THREE.Euler(0, Math.random() * 3.14, 0));
    v.set(spot.x, terrainH(spot.x, spot.z) + 0.58, spot.z);
    s.set(1, 1, 1);
    m4.compose(v, q, s);
    barrels.setMatrixAt(bn, m4);
    barrels.setColorAt(bn, col.setRGB(0.7 + Math.random() * 0.5, 0.75 + Math.random() * 0.4, 0.8 + Math.random() * 0.4));
    props.push({ x: spot.x, z: spot.z, r: 0.55 });
    bn++;
  }
  barrels.count = bn;
  barrels.instanceMatrix.needsUpdate = true;
  if (barrels.instanceColor) barrels.instanceColor.needsUpdate = true;
  scene.add(barrels);
  blockers.push(barrels);

  // نباتات صغيرة لكسر رتابة الأرض
  const tuftGeo = new THREE.ConeGeometry(0.13, 0.34, 4);
  tuftGeo.translate(0, 0.17, 0);
  const tuftMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const tufts = instanced(tuftGeo, tuftMat, 420);
  let un = 0;
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * 62;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const sc = 0.55 + Math.random() * 0.7;
    q.setFromEuler(new THREE.Euler(0, Math.random() * 6.28, 0));
    v.set(x, terrainH(x, z), z);
    s.set(sc, sc * (0.7 + Math.random() * 0.8), sc);
    m4.compose(v, q, s);
    tufts.setMatrixAt(un, m4);
    const g2 = 0.45 + Math.random() * 0.5;
    tufts.setColorAt(un, col.setRGB(0.42 * g2 + 0.14, 0.72 * g2 + 0.12, 0.28 * g2));
    un++;
  }
  tufts.count = un;
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  scene.add(tufts);

  return props;
}

export function buildWorld(scene) {
  scene.fog = new THREE.Fog(0x5a6f9e, 58, 148);
  buildSky(scene);

  const hemi = new THREE.HemisphereLight(0xbcd2ff, 0x6d5a3d, 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.1);
  sun.position.set(38, 55, -26);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x7f9bff, 0.55);
  fill.position.set(-30, 22, 30);
  scene.add(fill);

  buildGround(scene);
  const props = buildProps(scene);

  // جدار الدائرة
  const wallGeo = new THREE.CylinderGeometry(1, 1, 30, 80, 1, true);
  const wallMat = new THREE.MeshBasicMaterial({
    color: 0x6fe8ff,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 13;
  wall.scale.set(27, 1, 27);
  wall.frustumCulled = false;
  scene.add(wall);

  const lineGeo = new THREE.RingGeometry(0.982, 1.0, 96);
  lineGeo.rotateX(-Math.PI / 2);
  const lineMat = new THREE.MeshBasicMaterial({
    color: 0x9af0ff,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const line = new THREE.Mesh(lineGeo, lineMat);
  line.position.y = 0.12;
  line.scale.set(27, 1, 27);
  line.frustumCulled = false;
  scene.add(line);

  const shadowTex = shadowTexture();

  return { props, wall, wallMat, line, lineMat, shadowTex, sun };
}


/* ================= موديلات حمو: ديكور وغنائم ================= */
const glLoader = new GLTFLoader();

// ديكور ثابت في الميدان
const DRESSING = [
  { f: 'm725_ambulance.glb',  x: 19.5, z: -11.5, yaw: 0.6,  len: 5.6 },
  { f: 'old_rusty_car_2.glb', x: -16.5, z: 14.5, yaw: -1.05, len: 4.9 },
];

// غنائم على الأرض: تقرب منها تاخدها وتحلّي ضربتك
const LOOT_DEF = [
  { f: 'greatsword.glb', x: 6.2,  z: -5.8, len: 1.45, name: 'سيف',  mul: 1.6, handScale: 0.78, handRot: [0.45, 0, -0.75], handOff: [0.36, -0.05, 0.08] },
  { f: 'lance.glb',      x: -6.8, z: -3.4, len: 2.10, name: 'رمح',  mul: 1.45, handScale: 0.70, handRot: [0.15, 0.15, -0.55], handOff: [0.20, -0.05, 0.05] },
];

export const loot = [];
export const blockers = [];

function fitModel(obj, targetLen) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const k = targetLen / Math.max(size.x, size.z, 0.001);
  obj.scale.setScalar(k);
  obj.position.y = -box.min.y * k;
  return { k, size };
}

function blobShadow(tex, w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.75 }));
  m.renderOrder = 1;
  return m;
}

export async function loadSetDressing(scene, shadowTex) {
  for (const d of DRESSING) {
    try {
      const g = await glLoader.loadAsync('./models/' + d.f);
      const m = g.scene;
      m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; if (o.material) o.material.envMapIntensity = 0.6; } });
      fitModel(m, d.len);
      const y = terrainH(d.x, d.z);
      m.position.x = d.x; m.position.z = d.z; m.position.y += y;
      m.rotation.y = d.yaw;
      scene.add(m);
      blockers.push(m);
      const sh = blobShadow(shadowTex, d.len * 0.9, d.len * 0.62);
      sh.position.set(d.x, y + 0.04, d.z);
      sh.rotation.y = d.yaw;
      scene.add(sh);
    } catch (e) { console.warn('dressing failed', d.f, e); }
  }

  for (const def of LOOT_DEF) {
    try {
      const g = await glLoader.loadAsync('./models/' + def.f);
      const m = g.scene;
      fitModel(m, def.len);
      const y = terrainH(def.x, def.z);
      const holder = new THREE.Group();
      holder.position.set(def.x, y + 0.35, def.z);
      const inner = new THREE.Group();
      inner.add(m);
      m.rotation.z = Math.PI * 0.5;
      m.position.y += 0.0;
      holder.add(inner);
      // هالة تحت السلاح
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.66, 32),
        new THREE.MeshBasicMaterial({ color: 0xffce54, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.3;
      holder.add(ring);
      const sh = blobShadow(shadowTex, 1.1, 1.1);
      sh.position.set(def.x, y + 0.05, def.z);
      scene.add(sh);
      scene.add(holder);
      loot.push({ ...def, mesh: m, holder, inner, ring, taken: false, pos: new THREE.Vector3(def.x, y, def.z) });
    } catch (e) { console.warn('loot failed', def.f, e); }
  }
}

export function updateLoot(dt, t) {
  for (const l of loot) {
    if (l.taken) continue;
    l.inner.rotation.y = t * 0.9;
    l.holder.position.y = l.pos.y + 0.45 + Math.sin(t * 1.8) * 0.06;
    l.ring.material.opacity = 0.35 + Math.sin(t * 3) * 0.15;
  }
}
