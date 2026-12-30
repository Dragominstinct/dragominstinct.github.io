import * as THREE from 'three';

/* =========================================================
   grid detection + cell splitting + silhouette segmentation
   ========================================================= */

export function detectSheet(bitmap){
  // finds thin bright, low-variance separator lines (sheet gutters)
  const s = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(8, Math.round(bitmap.width * s));
  const h = Math.max(8, Math.round(bitmap.height * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;

  const line = (vals) => {
    // vals: array of mean brightness per line, 0 when not a gutter line
    const runs = [];
    let st = -1;
    for (let i = 0; i < vals.length; i++){
      if (vals[i] > 0){ if (st < 0) st = i; }
      else { if (st >= 0){ runs.push([st, i-1]); st = -1; } }
    }
    if (st >= 0) runs.push([st, vals.length-1]);
    const maxThick = Math.max(3, Math.round(vals.length * 0.05));
    return runs
      .filter(r => (r[1]-r[0]+1) <= maxThick && r[0] > 1 && r[1] < vals.length-2)
      .map(r => ((r[0]+r[1]+1)/2) / vals.length);
  };

  const step = 3;
  const colV = new Float32Array(w);
  for (let x = 0; x < w; x++){
    let sum = 0, sum2 = 0, n = 0;
    for (let y = 0; y < h; y += step){
      const i = (y*w + x) * 4;
      const v = (d[i] + d[i+1] + d[i+2]) / 3;
      sum += v; sum2 += v*v; n++;
    }
    const m = sum/n, sd = Math.sqrt(Math.max(0, sum2/n - m*m));
    colV[x] = (m > 200 && sd < 15) ? m : 0;
  }
  const rowV = new Float32Array(h);
  for (let y = 0; y < h; y++){
    let sum = 0, sum2 = 0, n = 0;
    for (let x = 0; x < w; x += step){
      const i = (y*w + x) * 4;
      const v = (d[i] + d[i+1] + d[i+2]) / 3;
      sum += v; sum2 += v*v; n++;
    }
    const m = sum/n, sd = Math.sqrt(Math.max(0, sum2/n - m*m));
    rowV[y] = (m > 200 && sd < 15) ? m : 0;
  }
  return { xs: line(colV), ys: line(rowV) };
}

export function cellCanvas(bitmap, sx, sy, sw, sh, maxSide){
  const s = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(8, Math.round(sw * s));
  const h = Math.max(8, Math.round(sh * s));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
  return c;
}

/* silhouette: flood fill from the border (tolerant of studio gradients),
   then keep the largest blob, fill enclosed holes. */
export function segment(canvas){
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const N = w * h;

  // background reference: median colour of a 6px border ring
  const rs = [], gs = [], bs = [];
  const ring = 6;
  for (let y = 0; y < h; y++){
    for (let x = 0; x < w; x++){
      if (x >= ring && x < w - ring && y >= ring && y < h - ring) continue;
      const i = (y * w + x) * 4;
      rs.push(d[i]); gs.push(d[i+1]); bs.push(d[i+2]);
    }
  }
  const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
  const br = med(rs), bg = med(gs), bb = med(bs);

  const bgLuma = 0.299*br + 0.587*bg + 0.114*bb;
  const darkIsObject = bgLuma > 120;   // bright studio bg: very dark pixels are the object, never bg
  const bgMask = new Uint8Array(N);
  const stack = new Int32Array(N);
  let sp = 0;
  const dist = (i, r, g, b) => {
    const dr = d[i] - r, dg = d[i+1] - g, db = d[i+2] - b;
    return Math.sqrt(dr*dr + dg*dg + db*db);
  };

  const push = (p) => {
    if (bgMask[p]) return;
    const i = p * 4;
    if (darkIsObject){
      const lum = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
      if (lum < 70) return;
    }
    const dBg = dist(i, br, bg, bb);
    let ok = dBg < 58;
    if (!ok && dBg < 130){
      // allow slow gradients: compare with an already-background neighbour
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && bgMask[p-1]) ok = dist(i, d[(p-1)*4], d[(p-1)*4+1], d[(p-1)*4+2]) < 16;
      if (!ok && x < w-1 && bgMask[p+1]) ok = dist(i, d[(p+1)*4], d[(p+1)*4+1], d[(p+1)*4+2]) < 16;
      if (!ok && y > 0 && bgMask[p-w]) ok = dist(i, d[(p-w)*4], d[(p-w)*4+1], d[(p-w)*4+2]) < 16;
      if (!ok && y < h-1 && bgMask[p+w]) ok = dist(i, d[(p+w)*4], d[(p+w)*4+1], d[(p+w)*4+2]) < 16;
    }
    if (!ok) return;
    bgMask[p] = 1;
    stack[sp++] = p;
  };

  for (let x = 0; x < w; x++){ push(x); push((h-1)*w + x); }
  for (let y = 0; y < h; y++){ push(y*w); push(y*w + w-1); }
  while (sp > 0){
    const p = stack[--sp];
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(p-1);
    if (x < w-1) push(p+1);
    if (y > 0) push(p-w);
    if (y < h-1) push(p+w);
  }

  let fg = new Uint8Array(N);
  for (let p = 0; p < N; p++) fg[p] = bgMask[p] ? 0 : 1;

  // keep the largest 4-connected blob
  const label = new Int32Array(N).fill(-1);
  const q = new Int32Array(N);
  let best = -1, bestSize = 0, cur = 0;
  for (let p = 0; p < N; p++){
    if (!fg[p] || label[p] >= 0) continue;
    let head = 0, tail = 0, size = 0;
    q[tail++] = p; label[p] = cur;
    while (head < tail){
      const c = q[head++]; size++;
      const x = c % w, y = (c / w) | 0;
      const nb = [x > 0 ? c-1 : -1, x < w-1 ? c+1 : -1, y > 0 ? c-w : -1, y < h-1 ? c+w : -1];
      for (const n of nb){
        if (n >= 0 && fg[n] && label[n] < 0){ label[n] = cur; q[tail++] = n; }
      }
    }
    if (size > bestSize){ bestSize = size; best = cur; }
    cur++;
  }
  if (best >= 0){
    for (let p = 0; p < N; p++) fg[p] = (label[p] === best) ? 1 : 0;
  }

  // fill enclosed holes: any non-object pixel the border flood fill cannot reach
  // is inside the object -> seal it, so no notch can tunnel through the model
  {
    const outside = new Uint8Array(N);
    let sp2 = 0;
    const pushOut = (p) => { if (outside[p] || fg[p]) return; outside[p] = 1; stack[sp2++] = p; };
    for (let x = 0; x < w; x++){ pushOut(x); pushOut((h-1)*w + x); }
    for (let y = 0; y < h; y++){ pushOut(y*w); pushOut(y*w + w-1); }
    while (sp2 > 0){
      const p = stack[--sp2];
      const x = p % w, y = (p / w) | 0;
      if (x > 0) pushOut(p-1);
      if (x < w-1) pushOut(p+1);
      if (y > 0) pushOut(p-w);
      if (y < h-1) pushOut(p+w);
    }
    let filled = 0;
    for (let p = 0; p < N; p++) if (!fg[p] && !outside[p]){ fg[p] = 1; filled++; }
    if (filled) console.log('hole fill: sealed', filled, 'px');
  }

  // vertical fill: a silhouette of a solid object should not have gaps between
  // the body and the wheels / shadow line (that gap is what cuts the model in half)
  for (let x = 0; x < w; x++){
    let top = -1, bot = -1;
    for (let y = 0; y < h; y++){ if (fg[y*w + x]){ if (top < 0) top = y; bot = y; } }
    if (top >= 0) for (let y = top; y <= bot; y++) fg[y*w + x] = 1;
  }

  // light majority smoothing
  const sm = new Uint8Array(N);
  for (let y = 0; y < h; y++){
    for (let x = 0; x < w; x++){
      let n = 0, t = 0;
      for (let dy = -1; dy <= 1; dy++){
        for (let dx = -1; dx <= 1; dx++){
          const xx = x+dx, yy = y+dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          t++; n += fg[yy*w + xx];
        }
      }
      sm[y*w + x] = (n / t) >= 0.5 ? 1 : 0;
    }
  }
  fg = sm;

  const hx = new Int32Array(w), hy = new Int32Array(h);
  let count = 0;
  for (let y = 0; y < h; y++){
    for (let x = 0; x < w; x++){
      if (!fg[y*w + x]) continue;
      count++; hx[x]++; hy[y]++;
    }
  }
  if (count < 30) return null;
  const quant = (hist, total, frac) => {
    let acc = 0;
    for (let i = 0; i < hist.length; i++){ acc += hist[i]; if (acc >= total * frac) return i; }
    return hist.length - 1;
  };
  const x0 = quant(hx, count, 0.004), x1 = quant(hx, count, 0.996);
  const y0 = quant(hy, count, 0.004), y1 = quant(hy, count, 0.996);
  return {
    mask: fg, w, h, pixels: d,
    bbox: { x0: x0/w, y0: y0/h, x1: (x1+1)/w, y1: (y1+1)/h },
    coverage: count / N
  };
}

/* =========================================================
   visual hull: carve voxels with the silhouettes
   ========================================================= */

const AXIS = { front: 2, back: 2, side: 0, top: 1 };

export function buildHull(views, N, mode){
  const bw = v => (v.bbox.x1 - v.bbox.x0) * v.w;
  const bh = v => Math.max(1, (v.bbox.y1 - v.bbox.y0) * v.h);
  const aspect = v => bw(v) / bh(v);
  const median = a => { if (!a.length) return null; const b = a.slice().sort((p,q)=>p-q); return b[b.length >> 1]; };

  const fronts = views.filter(v => v.axis === 'front' || v.axis === 'back');
  const sides  = views.filter(v => v.axis === 'side');
  const tops   = views.filter(v => v.axis === 'top');

  // width from front/back, length from side, cross-checked with the top view
  let ex = median(fronts.map(aspect));
  let ez = median(sides.map(aspect));
  const ezOverEx = median(tops.map(aspect));       // top view: u = z, v = x
  if (ex == null && ez == null){ ex = 1; ez = ezOverEx || 1; }
  else if (ex == null) ex = ez / (ezOverEx || 1.6);
  else if (ez == null) ez = ezOverEx ? ex * ezOverEx : ex;
  // the top view sees the plan directly, so it is the best width/length reference —
  // but only when it roughly agrees with the front view (a mis-split cell can lie)
  if (ezOverEx && ez){
    const exTop = ez / ezOverEx;
    if (ex == null || (exTop / ex > 0.5 && exTop / ex < 2)) ex = exTop;
    else console.log('top view ignored for width:', exTop.toFixed(2), 'vs front', ex.toFixed(2));
  }
  ex = Math.max(0.2, Math.min(3, ex));
  ez = Math.max(0.2, Math.min(3.2, ez));

  const ext = { x: ex, y: 1, z: ez };
  const m = Math.max(ex, 1, ez);
  ext.x /= m; ext.y /= m; ext.z /= m;

  // which views take part
  let used = views;
  if (mode === 'two'){
    const pick = (arr) => arr[0] || null;
    const a = pick(fronts) || pick(tops);
    const b = pick(sides) || pick(tops.filter(v => v !== a));
    used = [a, b].filter(Boolean);
    if (!used.length) used = views.slice(0, 1);
  }

  const uAxisOf = v => v.axis === 'top' ? 2 : (v.axis === 'side' ? 2 : 0);
  const vAxisOf = v => v.axis === 'top' ? 0 : 1;
  const uaName = i => (i === 0 ? 'x' : i === 1 ? 'y' : 'z');

  const field = new Uint8Array(N*N*N).fill(1);
  const idx = (x,y,z) => (z*N + y)*N + x;

  for (const v of used){
    const ua = uAxisOf(v), va = vAxisOf(v);
    const extU = ext[uaName(ua)], extV = ext[uaName(va)];
    const { mask, w, h, bbox } = v;

    // 2D silhouette sampled on an N x N lattice (u across, v down)
    const m2 = new Uint8Array(N*N);
    for (let j = 0; j < N; j++){
      let vv = 0.5 - ((((j + 0.5)/N - 0.5) * ext[uaName(va)]) / extV);
      if (v.mirrorV) vv = 1 - vv;
      const mv = bbox.y0 + Math.min(1, Math.max(0, vv)) * (bbox.y1 - bbox.y0);
      const my = Math.min(h-1, Math.max(0, (mv * h) | 0));
      for (let i = 0; i < N; i++){
        let u = ((((i + 0.5)/N - 0.5) * ext[uaName(ua)]) / extU) + 0.5;
        if (v.mirrorU) u = 1 - u;
        const mu = bbox.x0 + Math.min(1, Math.max(0, u)) * (bbox.x1 - bbox.x0);
        const mx = Math.min(w-1, Math.max(0, (mu * w) | 0));
        m2[j*N + i] = mask[my*w + mx];
      }
    }

    for (let z = 0; z < N; z++){
      for (let y = 0; y < N; y++){
        for (let x = 0; x < N; x++){
          const k = idx(x,y,z);
          if (!field[k]) continue;
          const ui = ua === 0 ? x : (ua === 1 ? y : z);
          const vi = va === 0 ? x : (va === 1 ? y : z);
          if (!m2[vi*N + ui]) field[k] = 0;
        }
      }
    }
  }

  // 3D closing (dilate then erode): seals tunnels/gaps that run through the body
  {
    const morph = (src, dst, grow) => {
      for (let z = 0; z < N; z++){
        for (let y = 0; y < N; y++){
          for (let x = 0; x < N; x++){
            const k = idx(x,y,z);
            let v = src[k];
            if (grow){
              if (!v && (
                (x > 0 && src[k-1]) || (x < N-1 && src[k+1]) ||
                (y > 0 && src[k-N]) || (y < N-1 && src[k+N]) ||
                (z > 0 && src[k-N*N]) || (z < N-1 && src[k+N*N]))) v = 1;
            } else if (v){
              if ((x === 0 || !src[k-1]) || (x === N-1 || !src[k+1]) ||
                  (y === 0 || !src[k-N]) || (y === N-1 || !src[k+N]) ||
                  (z === 0 || !src[k-N*N]) || (z === N-1 || !src[k+N*N])) v = 0;
            }
            dst[k] = v;
          }
        }
      }
    };
    const buf = new Uint8Array(N*N*N);
    for (let i = 0; i < 2; i++){ morph(field, buf, true); field.set(buf); }
    for (let i = 0; i < 2; i++){ morph(field, buf, false); field.set(buf); }
  }

  // separable 3-tap blur -> smoother isosurface
  const tmp = new Float32Array(N*N*N);
  const blur1 = (src, dst, axis) => {
    for (let z = 0; z < N; z++){
      for (let y = 0; y < N; y++){
        for (let x = 0; x < N; x++){
          let sum = 0, n = 0;
          for (let d = -1; d <= 1; d++){
            const xx = x + (axis===0?d:0), yy = y + (axis===1?d:0), zz = z + (axis===2?d:0);
            if (xx<0||yy<0||zz<0||xx>=N||yy>=N||zz>=N) continue;
            sum += src[idx(xx,yy,zz)]; n++;
          }
          dst[idx(x,y,z)] = sum/n;
        }
      }
    }
  };
  blur1(field, tmp, 0);
  blur1(tmp, field, 1);
  blur1(field, tmp, 2);
  // tmp now holds the blurred field
  const iso = new Float32Array(N*N*N);
  for (let i = 0; i < iso.length; i++) iso[i] = tmp[i] - 0.5;

  return { iso, N, ext, used };
}

/* =========================================================
   surface nets
   ========================================================= */

export function surfaceNets(iso, N, ext){
  const cells = N - 1;
  const cellVert = new Int32Array(cells*cells*cells).fill(-1);
  const pos = [];
  const cidx = (x,y,z) => (z*cells + y)*cells + x;
  const vidx = (x,y,z) => (z*N + y)*N + x;
  const CO = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const EDGE = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const v = new Float32Array(8);

  for (let z = 0; z < cells; z++){
    for (let y = 0; y < cells; y++){
      for (let x = 0; x < cells; x++){
        let mask = 0;
        for (let c = 0; c < 8; c++){
          const o = CO[c];
          v[c] = iso[vidx(x+o[0], y+o[1], z+o[2])];
          if (v[c] > 0) mask |= (1 << c);
        }
        if (mask === 0 || mask === 255) continue;
        let ax = 0, ay = 0, az = 0, n = 0;
        for (const [a, b] of EDGE){
          const va = v[a], vb = v[b];
          if ((va > 0) === (vb > 0)) continue;
          const t = va / (va - vb);
          const oa = CO[a], ob = CO[b];
          ax += oa[0] + (ob[0]-oa[0]) * t;
          ay += oa[1] + (ob[1]-oa[1]) * t;
          az += oa[2] + (ob[2]-oa[2]) * t;
          n++;
        }
        if (!n) continue;
        cellVert[cidx(x,y,z)] = pos.length / 3;
        pos.push(
          ((x + ax/n + 0.5)/N - 0.5) * ext.x,
          ((y + ay/n + 0.5)/N - 0.5) * ext.y,
          ((z + az/n + 0.5)/N - 0.5) * ext.z
        );
      }
    }
  }

  const indices = [];
  const quad = (a,b,c,d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!flip){ indices.push(a,b,c, a,c,d); }
    else { indices.push(a,c,b, a,d,c); }
  };

  for (let z = 1; z < cells; z++){
    for (let y = 1; y < cells; y++){
      for (let x = 1; x < cells; x++){
        const inside = iso[vidx(x,y,z)] > 0;
        // edge along x
        if (x < cells-1 && ((iso[vidx(x+1,y,z)] > 0) !== inside)){
          quad(cellVert[cidx(x,y-1,z-1)], cellVert[cidx(x,y,z-1)],
               cellVert[cidx(x,y,z)],     cellVert[cidx(x,y-1,z)], !inside);
        }
        if (y < cells-1 && ((iso[vidx(x,y+1,z)] > 0) !== inside)){
          quad(cellVert[cidx(x-1,y,z-1)], cellVert[cidx(x-1,y,z)],
               cellVert[cidx(x,y,z)],     cellVert[cidx(x,y,z-1)], !inside);
        }
        if (z < cells-1 && ((iso[vidx(x,y,z+1)] > 0) !== inside)){
          quad(cellVert[cidx(x-1,y-1,z)], cellVert[cidx(x,y-1,z)],
               cellVert[cidx(x,y,z)],     cellVert[cidx(x-1,y,z)], !inside);
        }
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/* =========================================================
   per-vertex colour: project from the best-matching view
   ========================================================= */

export function paintFromViews(geo, views, ext){
  const position = geo.getAttribute('position');
  const normal = geo.getAttribute('normal');
  const n = position.count;
  const colors = new Float32Array(n * 3);

  const uAxisOf = v => v.axis === 'top' ? 2 : (v.axis === 'side' ? 2 : 0);
  const vAxisOf = v => v.axis === 'top' ? 0 : 1;
  const uaName = i => (i === 0 ? 'x' : i === 1 ? 'y' : 'z');

  const byAxis = { front: [], back: [], side: [], top: [] };
  for (const v of views) byAxis[v.axis].push(v);

  const L = new THREE.Vector3(-0.4, 0.7, 0.6).normalize();

  for (let i = 0; i < n; i++){
    const px = position.getX(i), py = position.getY(i), pz = position.getZ(i);
    let nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    let cands;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    if (az >= ax && az >= ay) cands = nz >= 0 ? byAxis.front.concat(byAxis.back) : byAxis.back.concat(byAxis.front);
    else if (ax >= ay) cands = byAxis.side;
    else cands = byAxis.top;
    if (!cands.length) cands = views;

    const v = cands[0];
    const ua = uAxisOf(v), va = vAxisOf(v);
    const extU = ext[uaName(ua)], extV = ext[uaName(va)];
    const p = [px, py, pz];
    let u = (p[ua]/extU) + 0.5;
    let vv = 0.5 - (p[va]/extV);
    if (v.mirrorU) u = 1 - u;
    if (v.mirrorV) vv = 1 - vv;
    u = Math.min(1, Math.max(0, u));
    vv = Math.min(1, Math.max(0, vv));
    const mu = v.bbox.x0 + u * (v.bbox.x1 - v.bbox.x0);
    const mv = v.bbox.y0 + vv * (v.bbox.y1 - v.bbox.y0);
    const sx = Math.min(v.w-1, Math.max(0, (mu * v.w) | 0));
    const sy = Math.min(v.h-1, Math.max(0, (mv * v.h) | 0));
    const k = (sy * v.w + sx) * 4;

    let r = v.pixels[k] / 255, g2 = v.pixels[k+1] / 255, b = v.pixels[k+2] / 255;
    // baked lambert so the mesh reads as 3D in any viewer
    const lam = 0.55 + 0.55 * Math.max(0, nx*L.x + ny*L.y + nz*L.z);
    colors[i*3]   = Math.min(1, r * lam);
    colors[i*3+1] = Math.min(1, g2 * lam);
    colors[i*3+2] = Math.min(1, b * lam);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}
