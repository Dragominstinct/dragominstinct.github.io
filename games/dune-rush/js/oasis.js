// الواحة: مية بمراية حقيقية (Planar Reflections)، ونخيل/عشب/صخور بـ GPU Instancing.
import * as THREE from '../vendor/three.min.js';
import { mulberry32, clamp, smoothstep } from './util.js';

// ---------------- المية ----------------
const WATER_VERT = `
uniform mat4 uTextureMatrix;
varying vec4 vRefl;
varying vec3 vWorld;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vRefl = uTextureMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FRAG = `
precision mediump float;
uniform sampler2D uRefl;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uDistort;
uniform vec3 uCenter;
uniform float uRadius;
varying vec4 vRefl;
varying vec3 vWorld;
varying vec2 vUv;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0,0.0)), f.x),
             mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), f.x), f.y);
}
void main(){
  vec2 p = vWorld.xz * 0.16;
  float w1 = sin(p.x * 1.7 + uTime * 0.9) * 0.5 + 0.5;
  float w2 = noise(p * 1.6 + vec2(uTime * 0.10, -uTime * 0.07));
  float w3 = noise(p * 4.2 - vec2(uTime * 0.16, uTime * 0.11));
  vec2 dist = vec2((w1 - 0.5) * 0.7 + (w2 - 0.5) * 0.9, (w3 - 0.5) * 0.9 + (w2 - 0.5) * 0.4);
  vec2 uv = vRefl.xy / max(vRefl.w, 0.0001) + dist * uDistort;
  vec3 refl = texture2D(uRefl, clamp(uv, 0.001, 0.999)).rgb;

  vec3 viewDir = normalize(cameraPosition - vWorld);
  vec3 nrm = normalize(vec3(dist.x * 0.35, 1.0, dist.y * 0.35));
  float fres = pow(1.0 - clamp(dot(viewDir, nrm), 0.0, 1.0), 2.4);
  fres = mix(0.58, 0.98, fres);

  float sparkle = pow(max(dot(reflect(-viewDir, nrm), normalize(uSunDir)), 0.0), 220.0);
  vec3 base = mix(uDeep, uShallow, clamp(w2 * 0.8 + w3 * 0.2, 0.0, 1.0));
  vec3 col = mix(base, refl, fres) + sparkle * 1.6;
  col = mix(col, vec3(0.55, 0.85, 0.85), 0.10);
  float rr = length(vWorld.xz - uCenter.xz) / uRadius;
  float edge = 1.0 - smoothstep(0.72, 1.0, rr);
  gl_FragColor = vec4(col, mix(0.18, 0.88, edge));
}`;

export class Water {
  constructor(scene, renderer, terrain, preset) {
    this.renderer = renderer;
    this.terrain = terrain;
    this.scene = scene;
    const radius = 41;
    this.radius = radius;
    const geo = new THREE.CircleGeometry(radius, 40);
    geo.rotateX(-Math.PI / 2);
    this.reflSize = preset.reflSize;
    this.rt = new THREE.WebGLRenderTarget(preset.reflSize, preset.reflSize, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType, depthBuffer: true,
    });
    this.textureMatrix = new THREE.Matrix4();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uRefl: { value: this.rt.texture },
        uTextureMatrix: { value: this.textureMatrix },
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.55, 0.62, -0.55).normalize() },
        uDeep: { value: new THREE.Color(0x2a7d84) },
        uShallow: { value: new THREE.Color(0x63c4bc) },
        uDistort: { value: 0.016 },
        uCenter: { value: new THREE.Vector3(terrain.oasis.x, terrain.waterY, terrain.oasis.y) },
        uRadius: { value: radius },
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.set(terrain.oasis.x, terrain.waterY, terrain.oasis.y);
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);

    this.mirrorCam = new THREE.PerspectiveCamera();
    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -terrain.waterY + 0.05);
    this.every = preset.reflEvery;
    this._frame = 0;
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
  }

  setQuality(preset) {
    this.every = preset.reflEvery;
    if (preset.reflSize !== this.reflSize) {
      this.reflSize = preset.reflSize;
      this.rt.setSize(preset.reflSize, preset.reflSize);
    }
  }

  // المراية: كاميرا معكوسة + قص المستوى + رندر لـ render target
  renderReflection(camera, scene) {
    this._frame++;
    if (this.every > 1 && this._frame % this.every !== 0) return;
    const mc = this.mirrorCam;
    const wy = this.terrain.waterY;
    mc.fov = camera.fov; mc.aspect = camera.aspect; mc.near = camera.near; mc.far = camera.far;
    mc.updateProjectionMatrix();
    mc.position.set(camera.position.x, 2 * wy - camera.position.y, camera.position.z);
    camera.getWorldDirection(this._fwd);
    this._up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    mc.up.set(this._up.x, -this._up.y, this._up.z);
    this._tmp.copy(mc.position).add(this._fwd.set(this._fwd.x, -this._fwd.y, this._fwd.z));
    mc.lookAt(this._tmp);
    mc.updateMatrixWorld(true);

    // مصفوفة الإسقاط للانعكاس
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0,
    );
    this.textureMatrix.multiply(mc.projectionMatrix);
    this.textureMatrix.multiply(mc.matrixWorldInverse);

    const prevClip = this.renderer.clippingPlanes;
    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.clippingPlanes = [this.clipPlane];
    this.mesh.visible = false;
    // الأشياء التقيلة مش محتاجة تنعكس في الماية (العربية/البوابات/الصخور/الغبار)
    // — ده بيقلّل نداءات ومثلثات الرندر التاني للنص تقريبًا
    const skip = this.skipList || [];
    const wasVis = skip.map((o) => o.visible);
    for (const o of skip) o.visible = false;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear();
    this.renderer.render(scene, mc);
    this.renderer.setRenderTarget(prevTarget);
    this.renderer.clippingPlanes = prevClip;
    this.mesh.visible = true;
    for (let i = 0; i < skip.length; i++) skip[i].visible = wasVis[i];
  }

  update(dt, time) {
    this.mat.uniforms.uTime.value = time;
  }
}

// ---------------- النخيل/العشب/الصخور بـ Instancing ----------------
function makeFrondGeometry(len = 2.9, width = 0.46) {
  // سعفة حقيقية: عرق وسطي + وريقات على الجنابين (مش مستطيل)
  const segs = 16;
  const pos = [];
  const uvs = [];
  const idx = [];
  const rib = (t) => new THREE.Vector3(t * len, -Math.pow(t, 1.75) * 1.05, 0);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = rib(t);
    const w = 0.032 * (1 - t * 0.65);
    pos.push(p.x, p.y, -w, p.x, p.y, w);
    uvs.push(t, 0.5, t, 0.5);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const p = rib(t);
    const p2 = rib(Math.min(1, t + 0.06));
    const leafLen = width * (0.35 + 1.05 * Math.sin(Math.PI * Math.pow(t, 0.72)));
    for (const s of [-1, 1]) {
      const k = pos.length / 3;
      const tipX = p2.x + 0.10 * leafLen;
      const tipY = p2.y - 0.34 * leafLen;
      const tipZ = s * leafLen;
      pos.push(p.x, p.y, 0, p2.x, p2.y, 0, tipX, tipY, tipZ);
      uvs.push(t, 0.5, t + 0.06, 0.5, t + 0.12, 1);
      idx.push(k, k + 1, k + 2);
      // وريقة معاكسة للكثافة
      const k2 = pos.length / 3;
      pos.push(p2.x, p2.y, 0, p2.x + 0.12 * leafLen, p2.y - 0.5 * leafLen, 0, tipX, tipY, tipZ);
      uvs.push(t, 0.5, t + 0.06, 0.5, t + 0.12, 1);
      idx.push(k2, k2 + 1, k2 + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 64, 64);
  for (let i = 0; i < 22; i++) {
    const bx = 6 + Math.random() * 52;
    const h = 24 + Math.random() * 34;
    const bend = (Math.random() - 0.5) * 16;
    x.strokeStyle = `rgba(${140 + Math.random() * 60 | 0},${150 + Math.random() * 70 | 0},${70 + Math.random() * 40 | 0},0.95)`;
    x.lineWidth = 1.6 + Math.random() * 1.4;
    x.beginPath();
    x.moveTo(bx, 64);
    x.quadraticCurveTo(bx + bend * 0.4, 64 - h * 0.6, bx + bend, 64 - h);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Oasis {
  constructor(scene, terrain, preset) {
    this.scene = scene;
    this.terrain = terrain;
    this.preset = preset;
    const rnd = mulberry32(4242);

    // ---------- جذوع النخيل ----------
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.30, 6.2, 7, 6);
    // انحناء خفيف للجذع
    const tp = trunkGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i);
      const bend = Math.pow((y + 3.1) / 6.2, 2) * 0.55;
      tp.setX(i, tp.getX(i) + bend);
    }
    trunkGeo.computeVertexNormals();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a34, roughness: 0.94, metalness: 0.02 });
    const maxPalms = 34;
    this.trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, maxPalms);
    this.trunkMesh.castShadow = true;
    this.trunkMesh.receiveShadow = true;
    this.trunkMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    // ---------- السعف ----------
    const frondGeo = makeFrondGeometry(2.9, 0.46);
    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x3f6b32, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide,
    });
    const maxFronds = maxPalms * 10;
    this.frondMesh = new THREE.InstancedMesh(frondGeo, frondMat, maxFronds);
    this.frondMesh.castShadow = true;

    // ---------- العشب ----------
    const grassTex = makeGrassTexture();
    const grassGeo = new THREE.PlaneGeometry(1.5, 1.1);
    grassGeo.translate(0, 0.55, 0);
    const g2 = grassGeo.clone();
    g2.rotateY(Math.PI / 2);
    const merged = mergeGeoms([grassGeo, g2]);
    const grassMat = new THREE.MeshStandardMaterial({
      map: grassTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide,
      roughness: 0.9, metalness: 0.0, depthWrite: true,
    });
    const maxGrass = 600;
    this.grassMesh = new THREE.InstancedMesh(merged, grassMat, maxGrass);
    this.grassMesh.receiveShadow = false;

    // ---------- صخور صغيرة (زينة) ----------
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(rp, i);
      const n = 0.72 + 0.5 * Math.abs(Math.sin(v.x * 3.1 + v.y * 2.3 + v.z * 1.7));
      v.multiplyScalar(n);
      rp.setXYZ(i, v.x, v.y * 0.8, v.z);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a7358, roughness: 0.92, metalness: 0.03, flatShading: true });
    const maxRocks = 44;
    this.rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, maxRocks);
    this.rockMesh.castShadow = true;
    this.rockMesh.receiveShadow = true;

    scene.add(this.trunkMesh, this.frondMesh, this.grassMesh, this.rockMesh);

    this.palms = [];
    this._buildInstances(rnd);
    this.setQuality(preset);
  }

  _buildInstances(rnd) {
    const t = this.terrain;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();

    // نخيل حوالين الواحة
    let palmIdx = 0;
    const maxPalms = this.trunkMesh.instanceMatrix.count;
    for (let i = 0; i < maxPalms; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 16 + rnd() * 40;
      const x = t.oasis.x + Math.cos(ang) * rad;
      const z = t.oasis.y + Math.sin(ang) * rad;
      const y = t.heightAt(x, z);
      if (y < t.waterY + 0.4) continue;                 // مش جوه المية
      if (t.roadDist(x, z) < 11) continue;              // مش على المسار
      const scale = 0.8 + rnd() * 0.55;
      const rot = rnd() * Math.PI * 2;
      e.set(0, rot, 0);
      q.setFromEuler(e);
      p.set(x, y - 0.2, z);
      s.set(scale, scale, scale);
      m.compose(p, q, s);
      this.trunkMesh.setMatrixAt(palmIdx, m);
      this.palms.push({ x, y: y - 0.2 + 6.2 * scale, z, scale, rot });
      palmIdx++;
    }
    this.trunkMesh.count = palmIdx;

    // سعف لكل نخلة
    let fi = 0;
    const maxFronds = this.frondMesh.instanceMatrix.count;
    for (const palm of this.palms) {
      const fronds = Math.min(10, Math.floor(this.preset.fronds));
      for (let f = 0; f < fronds && fi < maxFronds; f++) {
        const a = (f / fronds) * Math.PI * 2 + palm.rot;
        const pitch = -0.15 - rnd() * 0.5;
        e.set(pitch, a, 0);
        q.setFromEuler(e);
        p.set(palm.x, palm.y - 0.1, palm.z);
        const sc = palm.scale * (0.85 + rnd() * 0.3);
        s.set(sc, sc, sc);
        m.compose(p, q, s);
        this.frondMesh.setMatrixAt(fi, m);
        fi++;
      }
    }
    this.frondMesh.count = fi;

    // عشب حوالين المية
    let gi = 0;
    const maxGrass = this.grassMesh.instanceMatrix.count;
    for (let i = 0; i < maxGrass; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 8 + rnd() * 44;
      const x = t.oasis.x + Math.cos(ang) * rad;
      const z = t.oasis.y + Math.sin(ang) * rad;
      const y = t.heightAt(x, z);
      if (y < t.waterY + 0.2) continue;
      if (t.roadDist(x, z) < 9) continue;
      e.set(0, rnd() * Math.PI * 2, 0);
      q.setFromEuler(e);
      p.set(x, y - 0.05, z);
      const sc = 0.7 + rnd() * 0.9;
      s.set(sc, sc * (0.8 + rnd() * 0.5), sc);
      m.compose(p, q, s);
      this.grassMesh.setMatrixAt(gi, m);
      gi++;
    }
    this.grassMesh.count = gi;

    // صخور زينة حوالين المسار
    let ri = 0;
    const maxRocks = this.rockMesh.instanceMatrix.count;
    for (let i = 0; i < maxRocks; i++) {
      const tt = rnd();
      const side = rnd() < 0.5 ? -1 : 1;
      const off = side * (11 + rnd() * 16);
      const pt = t.pointAt(tt, off);
      const y = t.heightAt(pt.x, pt.z);
      e.set(rnd() * 0.4, rnd() * Math.PI * 2, rnd() * 0.3);
      q.setFromEuler(e);
      p.set(pt.x, y + 0.2, pt.z);
      const sc = 0.35 + rnd() * 0.75;
      s.set(sc, sc, sc);
      m.compose(p, q, s);
      this.rockMesh.setMatrixAt(ri, m);
      ri++;
    }
    this.rockMesh.count = ri;
    for (const mesh of [this.trunkMesh, this.frondMesh, this.grassMesh, this.rockMesh]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  setQuality(preset) {
    this.preset = preset;
    // كثافة النخيل/العشب بتتغيّر في النص: بنقص عدد الـ instances المرسومة
    const palmTarget = Math.min(this.palms.length, preset.palms);
    this.trunkMesh.count = palmTarget;
    let frondCount = 0;
    for (let i = 0; i < palmTarget; i++) frondCount += Math.min(10, preset.fronds);
    this.frondMesh.count = Math.min(this.frondMesh.instanceMatrix.count, frondCount);
    this.grassMesh.count = Math.min(this.grassMesh.instanceMatrix.count, preset.grass);
  }
}

function mergeGeoms(list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const nor = new Float32Array(total * 3);
  const idx = [];
  let vOff = 0;
  for (const g of list) {
    const gp = g.attributes.position, gu = g.attributes.uv, gn = g.attributes.normal;
    for (let i = 0; i < gp.count; i++) {
      pos[(vOff + i) * 3] = gp.getX(i); pos[(vOff + i) * 3 + 1] = gp.getY(i); pos[(vOff + i) * 3 + 2] = gp.getZ(i);
      if (gu) { uv[(vOff + i) * 2] = gu.getX(i); uv[(vOff + i) * 2 + 1] = gu.getY(i); }
      if (gn) { nor[(vOff + i) * 3] = gn.getX(i); nor[(vOff + i) * 3 + 1] = gn.getY(i); nor[(vOff + i) * 3 + 2] = gn.getZ(i); }
    }
    const gi = g.index;
    if (gi) for (let i = 0; i < gi.count; i++) idx.push(gi.getX(i) + vOff);
    else for (let i = 0; i < gp.count; i++) idx.push(i + vOff);
    vOff += gp.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
