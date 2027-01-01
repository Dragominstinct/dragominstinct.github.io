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
  const geo = new THREE.SphereGeometry(280, 40, 28);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x5b96d4) },
      mid: { value: new THREE.Color(0xbcd2e8) },
      bot: { value: new THREE.Color(0xcfd9c8) },
    },
    vertexShader: `varying float vh; void main(){ vh = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying float vh;
      void main(){
        float t = clamp(vh * 0.5 + 0.5, 0.0, 1.0);
        float up = clamp((t - 0.5) * 2.0, 0.0, 1.0);
        vec3 c = mix(mid, top, pow(up, 1.05));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  scene.add(sky);
}

function buildGround(scene) {
  const g = new THREE.PlaneGeometry(460, 460, 120, 120);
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
    if (n > 0.72) tmp.lerp(cC, (n - 0.72) * 0.8);
    if (y > 1.6) tmp.lerp(cD, clamp((y - 1.6) / 4, 0, 0.85));
    // مسارين ترابيين بيتقاطعوا
    const d1 = Math.abs(z - Math.sin(x * 0.055) * 9);
    const d2 = Math.abs(x - Math.cos(z * 0.05) * 11);
    const path = Math.min(d1, d2);
    if (path < 3.4) tmp.lerp(cB, clamp((3.4 - path) / 3.4, 0, 1) * 0.85);
    const v = 0.92 + Math.random() * 0.16;
    colors[i * 3] = tmp.r * v;
    colors[i * 3 + 1] = tmp.g * v;
    colors[i * 3 + 2] = tmp.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // تيكستشر عشب/تراب
  const tex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#d8dcbc';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 14000; i++) {
      const px = Math.random() * 512, py = Math.random() * 512;
      const r = 0.6 + Math.random() * 1.7;
      const g = 165 + Math.random() * 80;
      x.fillStyle = 'rgba(' + Math.round(g * 0.78) + ',' + Math.round(g) + ',' + Math.round(g * 0.6) + ',' + (0.05 + Math.random() * 0.12) + ')';
      x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill();
    }
    for (let i = 0; i < 1600; i++) {
      const px = Math.random() * 512, py = Math.random() * 512;
      x.strokeStyle = 'rgba(140,160,105,' + (0.18 + Math.random() * 0.25) + ')';
      x.lineWidth = 1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 4, py - 2 - Math.random() * 4); x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(60, 60);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  })();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: tex });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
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
  rocks.castShadow = false;
  blockers.push(rocks);

  // شجر ميت — جزع + تاج
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.26, 3.4, 6);
  trunkGeo.translate(0, 1.7, 0);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3626, flatShading: true });
  // تاج من ٣ طبقات بدل مخروط واحد
  const leafGeo = (() => {
    const tiers = [
      { r: 1.62, h: 2.3, y: 1.75 },
      { r: 1.24, h: 2.0, y: 3.05 },
      { r: 0.82, h: 1.7, y: 4.25 },
    ];
    const parts = tiers.map((t) => {
      const g = new THREE.ConeGeometry(t.r, t.h, 7);
      g.translate(0, t.y + t.h * 0.5, 0);
      return g.toNonIndexed();
    });
    let vc = 0;
    for (const g of parts) vc += g.attributes.position.count;
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3);
    let o = 0;
    for (const g of parts) {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      o += g.attributes.position.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
  })();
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
  leaves.castShadow = false;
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
  crates.castShadow = false;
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
  barrels.castShadow = false;
  blockers.push(barrels);

  // ==== غطاء ميدان: كونتينرات وحواجز خرسانة وحوائط وأكوام صناديق ====
  const coverDefs = [];
  const CONC = [0x9aa3ad, 0x8b95a0, 0xa4adb6];
  const CONT = [0x6f9ab8, 0xb0705f, 0x74a077, 0xb8a06a];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.55;
    const rad = 20 + (i % 3) * 8;
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
    const tx = -Math.sin(a), tz = Math.cos(a);
    coverDefs.push({ type: 'container', x: cx, z: cz, yaw: a + Math.PI / 2, color: CONT[i % CONT.length], r: 3.2 });
    coverDefs.push({ type: 'barrier', x: cx + tx * 5.0, z: cz + tz * 5.0, yaw: a + Math.PI / 2, color: CONC[i % 3], r: 1.4 });
    coverDefs.push({ type: 'barrier', x: cx - tx * 5.0, z: cz - tz * 5.0, yaw: a + Math.PI / 2, color: CONC[(i + 1) % 3], r: 1.4 });
    if (i % 2 === 0) coverDefs.push({ type: 'wall', x: cx + Math.cos(a) * 6.0, z: cz + Math.sin(a) * 6.0, yaw: a + Math.PI / 2, color: CONC[2], r: 3.6 });
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 11 + Math.random() * 28;
    coverDefs.push({ type: 'crates', x: Math.cos(a) * rad, z: Math.sin(a) * rad, yaw: Math.random() * 6.28, r: 1.3 });
  }
  const coverGeos = {
    container: new THREE.BoxGeometry(6.4, 1.75, 2.5),
    barrier: new THREE.BoxGeometry(2.6, 1.05, 0.45),
    wall: new THREE.BoxGeometry(7.6, 1.6, 0.42),
    crates: new THREE.BoxGeometry(1.15, 1.15, 1.15),
  };
  coverGeos.container.translate(0, 0.875, 0);
  coverGeos.barrier.translate(0, 0.525, 0);
  coverGeos.wall.translate(0, 0.8, 0);
  coverGeos.crates.translate(0, 0.575, 0);
  const mkTex = (draw, rep) => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const contTex = mkTex((x) => {
    for (let i = 0; i < 32; i++) {
      const g = 150 + (i % 2 ? -38 : 26);
      x.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';
      x.fillRect(i * 4, 0, 4, 128);
    }
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, 128, 7); x.fillRect(0, 121, 128, 7);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, 7, 128); x.fillRect(121, 0, 7, 128);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(10, 14, 44, 3); x.fillRect(10, 108, 44, 3);
  }, [3, 1]);
  const crateTex = mkTex((x) => {
    x.fillStyle = '#b98b52'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 6; i++) {
      x.fillStyle = 'rgba(90,58,26,' + (0.15 + Math.random() * 0.2) + ')';
      x.fillRect(0, i * 21 + Math.random() * 4, 128, 2 + Math.random() * 3);
    }
    x.strokeStyle = 'rgba(70,44,18,.75)'; x.lineWidth = 6;
    x.strokeRect(3, 3, 122, 122);
    x.fillStyle = 'rgba(60,60,66,.85)';
    x.fillRect(0, 0, 16, 16); x.fillRect(112, 0, 16, 16); x.fillRect(0, 112, 16, 16); x.fillRect(112, 112, 16, 16);
  }, [1, 1]);
  const coverMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const coverMatCont = new THREE.MeshLambertMaterial({ color: 0xffffff, map: contTex });
  const coverMatCrate = new THREE.MeshLambertMaterial({ color: 0xffffff, map: crateTex });
  const byType = {};
  for (const c of coverDefs) (byType[c.type] = byType[c.type] || []).push(c);
  for (const type in byType) {
    const list = byType[type];
    const n = type === 'crates' ? list.length * 3 : list.length;
    const mat = type === 'container' ? coverMatCont : (type === 'crates' ? coverMatCrate : coverMat);
    const mesh = instanced(coverGeos[type], mat, n);
    let k = 0;
    for (const c of list) {
      const y = terrainH(c.x, c.z);
      const copies = type === 'crates' ? 3 : 1;
      for (let j = 0; j < copies; j++) {
        const ox = type === 'crates' ? (j === 0 ? 0 : (Math.random() - 0.5) * 0.9) : 0;
        const oz = type === 'crates' ? (j === 0 ? 0 : (Math.random() - 0.5) * 0.9) : 0;
        const oy = type === 'crates' ? j * 1.15 * (j === 2 ? 0.0 : 1) : 0;
        q.setFromEuler(new THREE.Euler(0, c.yaw + (type === 'crates' ? j * 0.5 : 0), 0));
        v.set(c.x + ox, y + oy, c.z + oz);
        s.set(1, 1, 1);
        m4.compose(v, q, s);
        mesh.setMatrixAt(k, m4);
        mesh.setColorAt(k, col.setHex(c.color != null ? c.color : 0x8a8a7a));
        k++;
      }
      props.push({ x: c.x, z: c.z, r: c.r });
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    blockers.push(mesh);
  }

  // نباتات صغيرة لكسر رتابة الأرض
  // خصلات حشيش: ٦ ورقات مائلة بدل مخروط
  const tuftGeo = (() => {
    const pos = [];
    const N = 6;
    for (let b = 0; b < N; b++) {
      const a = (b / N) * Math.PI * 2 + Math.random() * 0.5;
      const lean = 0.22 + Math.random() * 0.3;
      const h = 0.26 + Math.random() * 0.22;
      const wdt = 0.032;
      const dx = Math.cos(a), dz = Math.sin(a);
      const px = Math.cos(a + Math.PI / 2) * wdt, pz = Math.sin(a + Math.PI / 2) * wdt;
      const tipX = dx * lean * h, tipZ = dz * lean * h;
      pos.push(-px, 0, -pz, px, 0, pz, tipX, h, tipZ);
      pos.push(px, 0, pz, -px, 0, -pz, tipX, h, tipZ);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  })();
  const tuftMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide });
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
  tufts.castShadow = false;
  scene.add(tufts);

  return props;
}


/* ================= الساحة: ورشة + مبنى تاني + بيوت + عربيات + طرق ================= */
export const paths = [];

function segDist(px, pz, s) {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
  const L = dx * dx + dz * dz || 1;
  let t = ((px - s.x1) * dx + (pz - s.z1) * dz) / L;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (s.x1 + dx * t), pz - (s.z1 + dz * t));
}

// نوع الأرضية تحت رجل اللاعب: تراب على الطرق، حشيش في الباقي
export function surfaceAt(x, z) {
  for (const s of paths) if (segDist(x, z, s) < s.w * 0.5 + 0.35) return 'dirt';
  return 'grass';
}

export function buildArena(scene, props, blockers) {
  const boxes = [];   // {x,y,z,w,h,d,yaw,color}
  const add = (x, y, z, w, h, d, yaw, color) => boxes.push({ x, y, z, w, h, d, yaw, color });

  const CONC = 0x9c968a, CONC_D = 0x7d776c, ROOF = 0x9aa0a8, WOOD = 0x8a6a4a,
    WALL1 = 0xbda98c, WALL2 = 0xa89c86, WALL3 = 0xc2b49a, GLASS = 0x2b3644, TRIM = 0x4a4438;

  // ورشة (nfs_garage): قاعة كبيرة بباب قدام واسع + سقف + لافتة
  function garage(cx, cz, yaw) {
    const y = terrainH(cx, cz);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    const W = 11, D = 8, H = 4.8;
    // حيطة ورا + جنبين
    let p = at(0, -D / 2); add(p[0], y + H / 2, p[1], W, H, 0.5, yaw, CONC_D);
    p = at(-W / 2, 0); add(p[0], y + H / 2, p[1], 0.5, H, D, yaw, CONC);
    p = at(W / 2, 0); add(p[0], y + H / 2, p[1], 0.5, H, D, yaw, CONC);
    // واجهة ببابين (عمودين + كوبري فوق)
    p = at(-W / 2 + 1.6, D / 2); add(p[0], y + H / 2, p[1], 3.2, H, 0.5, yaw, CONC);
    p = at(W / 2 - 1.6, D / 2); add(p[0], y + H / 2, p[1], 3.2, H, 0.5, yaw, CONC);
    p = at(0, D / 2); add(p[0], y + H - 0.55, p[1], W - 6.4, 1.1, 0.5, yaw, CONC);
    // سقف + لافتة
    p = at(0, 0); add(p[0], y + H + 0.15, p[1], W + 0.8, 0.35, D + 0.8, yaw, ROOF);
    p = at(0, D / 2 + 0.1); add(p[0], y + H + 0.75, p[1], W * 0.62, 0.9, 0.3, yaw, 0xd9a13a);
    // رفوف جوّه (حواجز تغطي)
    p = at(-2.4, -1.2); add(p[0], y + 0.9, p[1], 3.4, 1.8, 1.0, yaw, WOOD);
    p = at(2.6, -1.4); add(p[0], y + 0.8, p[1], 3.0, 1.6, 1.0, yaw, WOOD);
    props.push({ x: cx, z: cz, r: 7.0 });
    return { cx, cz, yaw, H, W, D };
  }

  // مبنى دورين
  function tower(cx, cz, yaw) {
    const y = terrainH(cx, cz);
    const W = 8.5, D = 7, H = 6.4;
    add(cx, y + H / 2, cz, W, H, D, yaw, WALL2);
    add(cx, y + H + 0.2, cz, W + 0.9, 0.4, D + 0.9, yaw, ROOF);
    // شرايط شبابيك على الواجهتين
    for (let f = 0; f < 2; f++) {
      for (let i = 0; i < 3; i++) {
        const lx = -W / 2 + 1.6 + i * 2.6, ly = y + 1.5 + f * 2.6;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        add(cx + lx * c + (D / 2 + 0.08) * s, ly, cz - lx * s + (D / 2 + 0.08) * c, 1.3, 1.1, 0.2, yaw, GLASS);
        add(cx + lx * c - (D / 2 + 0.08) * s, ly, cz - lx * s - (D / 2 + 0.08) * c, 1.3, 1.1, 0.2, yaw, GLASS);
      }
    }
    // مدخل بارز
    add(cx, y + 1.3, cz + (D / 2 + 0.5), 2.0, 2.6, 1.1, yaw, TRIM);
    props.push({ x: cx, z: cz, r: 6.0 });
    return { cx, cz, yaw };
  }

  // بيت صغير بسقف جمالون
  function house(cx, cz, yaw, col) {
    const y = terrainH(cx, cz);
    const W = 4.6, D = 3.8, H = 3.0;
    add(cx, y + H / 2, cz, W, H, D, yaw, col);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    add(cx + 0.9 * s, y + H + 0.42, cz + 0.9 * c, W + 0.5, 0.22, D * 0.62, yaw, 0x8b4a3a);
    add(cx - 0.9 * s, y + H + 0.42, cz - 0.9 * c, W + 0.5, 0.22, D * 0.62, yaw, 0x7a4234);
    add(cx + (D / 2 + 0.05) * s, y + 1.15, cz + (D / 2 + 0.05) * c, 1.0, 1.9, 0.18, yaw, TRIM);
    props.push({ x: cx, z: cz, r: 3.2 });
  }

  // عربية محطمة: موديل حمو الحقيقي (old_rusty_car_2) بيتحط في الأماكن دي
  const wheels = [];
  function car(cx, cz, yaw, col) {
    carSpots.push({ x: cx, z: cz, yaw, col });
    props.push({ x: cx, z: cz, r: 2.1 });
  }

  garage(-40.0, 13.0, 0.9);
  tower(37.5, -9.0, -1.1);
  // تجمعين سكن
  house(6.0, -41.0, 0.2, WALL1); house(10.4, -44.2, 0.75, WALL3); house(1.8, -44.6, -0.5, WALL2);
  // عربيات على الطرق
  car(2.6, -3.4, 0.5, 0x7d3a34); car(-4.2, 4.0, 1.9, 0x35506b); car(7.4, 3.2, -0.9, 0x6a6a5a);
  car(-6.0, -6.6, 2.6, 0x4a5a44); car(18.0, 2.0, 0.2, 0x8a6a3a);

  // طريق واحد متعرّج — شريط واحد مستمر (ribbon) بحواف ناعمة، مش مضلعات متقاطعة
  const P = [[-1, -30], [2, -21], [-3, -12], [-1.5, -4], [2.5, 4], [1.5, 12], [-3, 20], [0, 29]];
  const HALF = 2.4;                       // نص العرض المرئي (٦ م مع التلاشي)
  const pts = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [x1, z1] = P[i], [x2, z2] = P[i + 1];
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      pts.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  }
  pts.push(P[P.length - 1]);
  const pos = [], uv = [], idx = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const o = pts[Math.max(i - 1, 0)];
    let dx = q[0] - o[0], dz = q[1] - o[1];
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    const nx = -dz, nz = dx;
    if (i > 0) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    for (const sgn of [-1, 1]) {
      const wx = p[0] + nx * HALF * sgn, wz = p[1] + nz * HALF * sgn;
      pos.push(wx, terrainH(wx, wz) + 0.05, wz);
      uv.push(sgn < 0 ? 0 : 1, run / 6);
    }
    if (i < pts.length - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const roadAlpha = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 8;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.34, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.66, 'rgba(255,255,255,0.92)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 8);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  })();
  const roadMat = new THREE.MeshLambertMaterial({
    color: 0xa89a7c, alphaMap: roadAlpha, transparent: true, opacity: 0.85,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });
  const roads = new THREE.Mesh(roadGeo, roadMat);
  roads.receiveShadow = false;
  roads.frustumCulled = false;
  scene.add(roads);
  paths.length = 0;
  for (let i = 0; i < P.length - 1; i++) paths.push({ x1: P[i][0], z1: P[i][1], x2: P[i + 1][0], z2: P[i + 1][1], w: HALF * 2 });

  // كل المباني في draw call واحد (صندوق واحد بمقاسات مختلفة)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const boxMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const mesh = new THREE.InstancedMesh(boxGeo, boxMat, boxes.length);
  const col = new THREE.Color();
  boxes.forEach((b, i) => {
    q.setFromEuler(new THREE.Euler(0, b.yaw, 0));
    v.set(b.x, b.y, b.z); sc.set(b.w, b.h, b.d);
    m4.compose(v, q, sc);
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, col.setHex(b.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  blockers.push(mesh);

  // العجل
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 8);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x22242a });
  const wm = new THREE.InstancedMesh(wheelGeo, wheelMat, wheels.length);
  wheels.forEach((wh, i) => {
    q.setFromEuler(new THREE.Euler(0, wh.yaw, 0));
    v.set(wh.x, wh.y, wh.z); sc.set(1, 1, 1);
    m4.compose(v, q, sc);
    wm.setMatrixAt(i, m4);
  });
  wm.instanceMatrix.needsUpdate = true;
  scene.add(wm);

  return { boxes: boxes.length };
}

export function buildWorld(scene) {
  scene.fog = new THREE.Fog(0x5a6f9e, 34, 140);
  buildSky(scene);

  const hemi = new THREE.HemisphereLight(0xc6d8ff, 0x8a7a58, 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.0);
  sun.position.set(38, 55, -26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.bias = -0.0015;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x8fa8ff, 0.5);
  fill.position.set(-30, 22, 30);
  scene.add(fill);

  buildGround(scene);
  const props = buildProps(scene);
  buildArena(scene, props, blockers);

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
export const carSpots = [];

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
      m.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        o.geometry.computeBoundingBox();
        const bs = o.geometry.boundingBox.getSize(new THREE.Vector3());
        if (bs.y < 0.03) { o.visible = false; return; }
        o.castShadow = false; o.receiveShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mt of mats) {
          if (mt.metalness !== undefined) mt.metalness = Math.min(mt.metalness, 0.55);
          if (mt.roughness !== undefined) mt.roughness = Math.max(0.28, Math.min(0.95, mt.roughness));
          mt.envMapIntensity = 1.0;
          mt.needsUpdate = true;
        }
      });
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

  // عربيات حمو: كلونات من نفس الموديل في أماكن العربيات القديمة
  try {
    const g = await glLoader.loadAsync('./models/old_rusty_car_2.glb');
    for (const sp of carSpots) {
      const m = g.scene.clone(true);
      m.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        // نرمي أي بلاك مدمج في الموديل (ظل مسطح) — بيطلع مستطيل أبيض
        o.geometry.computeBoundingBox();
        const bs = o.geometry.boundingBox.getSize(new THREE.Vector3());
        if (bs.y < 0.03) { o.visible = false; return; }
        o.castShadow = true; o.receiveShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mt of mats) { if (mt.roughness !== undefined) mt.roughness = Math.max(0.4, mt.roughness); }
      });
      fitModel(m, 4.4);
      const y = terrainH(sp.x, sp.z);
      m.position.x = sp.x; m.position.z = sp.z; m.position.y += y;
      m.rotation.y = sp.yaw + Math.PI / 2;
      scene.add(m);
      blockers.push(m);
      const sh = blobShadow(shadowTex, 4.4 * 0.85, 4.4 * 0.55);
      sh.position.set(sp.x, y + 0.04, sp.z);
      sh.rotation.y = sp.yaw;
      scene.add(sh);
    }
  } catch (e) { console.warn('cars failed', e && e.message); }

  for (const def of LOOT_DEF) {
    try {
      const g = await glLoader.loadAsync('./models/' + def.f);
      const m = g.scene;
      // منع أي توهج أحمر قوي من الموديل — الآيتم يبان عادي على الأرض
      m.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mt of mats) {
          if (mt.emissive) { mt.emissiveIntensity = Math.min(mt.emissiveIntensity || 1, 0.3); mt.needsUpdate = true; }
        }
      });
      fitModel(m, def.len);
      const y = terrainH(def.x, def.z);
      const holder = new THREE.Group();
      holder.position.set(def.x, y + 0.12, def.z);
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
      ring.position.y = -0.08;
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
    l.holder.position.y = l.pos.y + 0.12 + Math.sin(t * 1.8) * 0.03;
    l.ring.material.opacity = 0.35 + Math.sin(t * 3) * 0.15;
  }
}
