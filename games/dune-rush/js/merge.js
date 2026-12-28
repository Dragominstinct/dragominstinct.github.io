// دمج الميشات الساكنة في جيومتري واحد: نفس الشكل، نداءات رسم أقل.
// (النسخة اللي في three مش موجودة في البيلد المختصر عندنا، فبنعملها هنا.)
import * as THREE from '../vendor/three.min.js';

export function geoOf(mesh, matrix) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

export function mergeGeos(geos) {
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    pos.set(p.array.subarray(0, p.count * 3), o * 3);
    const n = g.attributes.normal;
    if (n) nor.set(n.array.subarray(0, n.count * 3), o * 3);
    const u = g.attributes.uv;
    if (u) uv.set(u.array.subarray(0, u.count * 2), o * 2);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

// يجمع ميشات جوه ref (بمصفوفة مرجعية) حسب المادة، ويرجّع [{mat, geo}]
export function mergeByMaterial(meshes, refInverse) {
  const buckets = new Map();
  for (const m of meshes) {
    if (!m.isMesh || !m.material) continue;
    const key = m.material.uuid;
    let b = buckets.get(key);
    if (!b) { b = { mat: m.material, geos: [] }; buckets.set(key, b); }
    const mat = new THREE.Matrix4().multiplyMatrices(refInverse, m.matrixWorld);
    b.geos.push(geoOf(m, mat));
  }
  const out = [];
  for (const b of buckets.values()) out.push({ mat: b.mat, geo: mergeGeos(b.geos) });
  return out;
}
