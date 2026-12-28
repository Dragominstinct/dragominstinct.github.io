// المسار المرئي: شريط رمل مدكوك على خط الحلقة + دعامات على الجانبين،
// عشان اللاعب يشوف فين الطريق من أول لحظة بدل ما يشوف رمل مفتوح.
import * as THREE from '../vendor/three.min.js';
import { ROAD_HALF } from './terrain.js';

export class Track {
  constructor(scene, terrain) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    this.group.name = 'trackVisual';
    this._buildRibbon();
    this._buildPosts();
    scene.add(this.group);
  }

  _buildRibbon() {
    const t = this.terrain;
    const N = t.SAMPLES;
    const step = 2;
    const half = ROAD_HALF - 0.9;
    const pos = [];
    const idx = [];
    const rows = Math.floor(N / step);
    for (let k = 0; k < rows; k++) {
      const i = k * step;
      const p = t.track[i];
      const q = t.track[(i + 1) % N];
      const ang = Math.atan2(q.x - p.x, q.z - p.z);
      const cx = Math.cos(ang), cz = -Math.sin(ang);
      for (const s of [-1, 1]) {
        const x = p.x + cx * half * s;
        const z = p.z + cz * half * s;
        pos.push(x, t.heightAt(x, z) + 0.06, z);
      }
      const a = k * 2, b = ((k + 1) % rows) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x9d7c50, roughness: 0.98, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.ribbon = mesh;
  }

  _buildPosts() {
    const t = this.terrain;
    const N = t.SAMPLES;
    const step = 10;
    const off = ROAD_HALF + 0.55;
    const spots = [];
    for (let i = 0; i < N; i += step) {
      const p = t.track[i];
      const q = t.track[(i + 1) % N];
      const ang = Math.atan2(q.x - p.x, q.z - p.z);
      const cx = Math.cos(ang), cz = -Math.sin(ang);
      for (const s of [-1, 1]) {
        const x = p.x + cx * off * s;
        const z = p.z + cz * off * s;
        spots.push([x, t.heightAt(x, z), z]);
      }
    }
    const postGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16);
    postGeo.translate(0, 0.575, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xc2452c, roughness: 0.7, metalness: 0.05 });
    const capGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    capGeo.translate(0, 1.25, 0);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf2e6cd, roughness: 0.8 });
    const posts = new THREE.InstancedMesh(postGeo, postMat, spots.length);
    const caps = new THREE.InstancedMesh(capGeo, capMat, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, y, z], i) => {
      m.makeTranslation(x, y, z);
      posts.setMatrixAt(i, m);
      caps.setMatrixAt(i, m);
    });
    posts.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    posts.castShadow = true;
    caps.castShadow = false;
    posts.frustumCulled = false;
    caps.frustumCulled = false;
    this.group.add(posts, caps);
    this.postCount = spots.length;
  }
}
