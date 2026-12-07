/**
 * Model kit: shared materials, geometry helpers and the "piece" system that
 * lets any model fly apart and assemble on scroll.
 *
 * A model is a function `build(k)` that calls k.add(geometry, material, x, y, z, level, opts)
 * with plan coordinates in metres (0..size). `level` orders assembly (lower lands first).
 * See models/*.js for examples, and docs/ARCHITECTURE.md#3d-models.
 */
import * as THREE from 'three';
import { cl, sm, eio, lite } from '../core/util.js';

export function createMaterials() {
  return {
    cream: new THREE.MeshStandardMaterial({ color: '#eadcc4', roughness: 0.82 }),
    cream2: new THREE.MeshStandardMaterial({ color: '#e2d2b6', roughness: 0.9 }),
    brown: new THREE.MeshStandardMaterial({ color: '#7b4c2e', roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ color: '#8d5a35', roughness: 0.62 }),
    carpet: new THREE.MeshStandardMaterial({ color: '#d3bd98', roughness: 1 }),
    fabric: new THREE.MeshPhysicalMaterial({
      color: '#fff3e2',
      roughness: 0.6,
      transmission: 0,
      transparent: true,
      opacity: 0.62,
      emissive: new THREE.Color('#ffe3bd'),
      emissiveIntensity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    white: new THREE.MeshStandardMaterial({ color: '#f6f2ec', roughness: 0.5 }),
    seat: new THREE.MeshStandardMaterial({ color: '#f2ede6', roughness: 0.65 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#6f8758', roughness: 0.85, flatShading: true }),
    soil: new THREE.MeshStandardMaterial({ color: '#5d4a3c', roughness: 1 }),
    peb: new THREE.MeshStandardMaterial({ color: '#e9e4dc', roughness: 0.6 }),
    glow: new THREE.MeshStandardMaterial({
      color: '#fff6e8',
      emissive: new THREE.Color('#ffd9a6'),
      emissiveIntensity: 0.4,
      roughness: 0.4,
    }),
    acc: new THREE.MeshPhysicalMaterial({ color: '#f1582d', metalness: 0.3, roughness: 0.3, clearcoat: 1 }),
    met: new THREE.MeshStandardMaterial({ color: '#d8ccb8', roughness: 0.35, metalness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2b2a29', roughness: 0.6 }),
    orange: new THREE.MeshStandardMaterial({ color: '#f1582d', roughness: 0.55 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#dfeef2',
      roughness: 0.05,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    screen: new THREE.MeshStandardMaterial({
      color: '#1d2a33',
      emissive: new THREE.Color('#7fb2d0'),
      emissiveIntensity: 0.35,
      roughness: 0.3,
    }),
    sand: new THREE.MeshStandardMaterial({ color: '#c9a77c', roughness: 0.8 }),
    sage: new THREE.MeshStandardMaterial({ color: '#9aa88a', roughness: 0.8 }),
    blush: new THREE.MeshStandardMaterial({ color: '#e7b9a3', roughness: 0.8 }),
  };
}

/* ---------- geometry helpers ---------- */
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const arc = (cx, cz, r, a0, a1, n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });
function resample(pts, step = 0.08) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i],
      [x1, z1] = pts[i + 1],
      L = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/* a wall that follows a curved path with a sculpted top (h) and optional arch underside (b) */
function wall(path, { t = 0.14, h = () => 2.8, b = () => 0, off = 0 } = {}) {
  const p = resample(path),
    n = p.length,
    len = [0];
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = len[n - 1];
  let cx = 0,
    cz = 0;
  p.forEach((q) => {
    cx += q[0];
    cz += q[1];
  });
  cx /= n;
  cz /= n;
  const pos = [],
    idx = [];
  const nrm = (i) => {
    const a = p[Math.max(0, i - 1)],
      c = p[Math.min(n - 1, i + 1)];
    const dx = c[0] - a[0],
      dz = c[1] - a[1],
      l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];
  };
  const O = [],
    I = [];
  for (let i = 0; i < n; i++) {
    const s = len[i] / L,
      [nx, nz] = nrm(i),
      x = p[i][0] + nx * off - cx,
      z = p[i][1] + nz * off - cz,
      hh = h(s),
      bb = Math.min(b(s), hh - 0.05);
    O.push([x + (nx * t) / 2, z + (nz * t) / 2, bb, hh]);
    I.push([x - (nx * t) / 2, z - (nz * t) / 2, bb, hh]);
  }
  const strip = (A, Bv, ta, tb, flip) => {
    const base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      pos.push(A[i][0], A[i][ta], A[i][1], Bv[i][0], Bv[i][tb], Bv[i][1]);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2,
        b2 = a + 1,
        c = a + 2,
        d = a + 3;
      flip ? idx.push(a, c, b2, b2, c, d) : idx.push(a, b2, c, b2, d, c);
    }
  };
  strip(O, O, 2, 3, false);
  strip(I, I, 2, 3, true);
  strip(O, I, 3, 3, true);
  strip(O, I, 2, 2, false);
  const cap = (i, fl) => {
    const base = pos.length / 3;
    pos.push(
      O[i][0],
      O[i][2],
      O[i][1],
      O[i][0],
      O[i][3],
      O[i][1],
      I[i][0],
      I[i][2],
      I[i][1],
      I[i][0],
      I[i][3],
      I[i][1],
    );
    fl
      ? idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
      : idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };
  cap(0, false);
  cap(n - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.c = [cx, cz];
  return g;
}

export const wave = (s, a, b, c) => a + (b - a) * sm(cl(s * c));

/**
 * Create an empty model. Returns the kit passed to a model's build function
 * plus update(p, out) to drive it: p = assemble 0..1, out = dissolve 0..1.
 */
export function createModel(parent, M, { size = 9, scale = 1.9, onLand } = {}) {
  const root = new THREE.Group();
  root.visible = false;
  parent.add(root);
  const inner = new THREE.Group();
  inner.scale.setScalar(scale);
  root.add(inner);
  const pieces = [];
  const half = size / 2;
  let maxLv = 1;

  function add(geo, mat, x, y, z, lv, o = {}) {
    const X = x - half,
      Z = z - half;
    const m = new THREE.Mesh(geo, mat);
    // only pieces big enough to matter cast shadows (each caster is an extra draw)
    geo.boundingBox || geo.computeBoundingBox();
    const sz = geo.boundingBox.getSize(new THREE.Vector3());
    m.castShadow = o.cast !== false && !mat.transparent && Math.max(sz.x, sz.y, sz.z) > 0.35;
    m.receiveShadow = true;
    const r = () => Math.random() - 0.5;
    const P = new THREE.Vector3(X, y, Z);
    const E = P.clone().add(
      new THREE.Vector3(X * 0.45 + r() * 0.8, 1.0 + lv * 0.5 + Math.random() * 0.5, Z * 0.45 + r() * 0.8),
    );
    // dissolve direction: up and outward, like blocks lifting off
    const D = new THREE.Vector3(X * 0.3 + r() * 2, 4 + Math.random() * 6, Z * 0.3 + r() * 2);
    let lm = null;
    if (o.edges && !lite) {
      lm = new THREE.LineBasicMaterial({ color: '#ff8a5f', transparent: true, opacity: 0, depthWrite: false });
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), lm));
    }
    if (o.ry) m.rotation.y = o.ry;
    pieces.push({
      m,
      P,
      E,
      D,
      r0: new THREE.Euler(r() * 0.6, r() * 0.8, r() * 0.6),
      ry: o.ry || 0,
      rx: o.rx || 0,
      rz: o.rz || 0,
      lv,
      dOut: Math.random() * 0.5,
      mOff: Math.random() * 0.45,
      mq: 0,
      lm,
      done: false,
    });
    maxLv = Math.max(maxLv, lv);
    inner.add(m);
    return m;
  }
  function addWall(path, opt, mat, lv) {
    const g = wall(path, opt);
    const [cx, cz] = g.userData.c;
    return add(g, mat, cx, 0, cz, lv);
  }

  /**
   * p: assemble 0..1, out: dissolve 0..1, fade: overall scale-in 0..1.
   * morph 0..1 breaks every piece down in place; the world turns each one
   * into cubes that fly into the MESO mark (see world.js).
   */
  function update(p, out = 0, fade = 1, morph = 0) {
    root.visible = fade > 0.001 && p > 0 && out < 1 && morph < 1;
    if (morph >= 1) for (const pc of pieces) pc.mq = 1;
    if (!root.visible) return;
    const g = sm(cl(fade));
    for (let i = 0; i < pieces.length; i++) {
      const pc = pieces[i];
      pc.mq = morph > 0 ? cl((morph - pc.mOff) / 0.55) : 0;
      if (pc.mq > 0) {
        // the piece breaks down where it stands: it lifts a touch, turns, and
        // shrinks away while its cubes (drawn by the world) burst out of it
        const k = sm(cl(pc.mq / 0.3));
        pc.m.position.copy(pc.P);
        pc.m.position.y += k * 0.25;
        pc.m.rotation.set(pc.rx + k * 0.3, pc.ry + k * 0.5, pc.rz);
        pc.m.scale.setScalar(Math.max(1 - k, 0.0001));
        continue;
      }
      const q = eio(cl((p - (pc.lv / maxLv) * 0.7) / 0.3));
      const o = eio(cl((out - pc.dOut) / 0.5));
      pc.m.position.lerpVectors(pc.E, pc.P, q).addScaledVector(pc.D, o * 0.08);
      pc.m.position.y += (1 - g) * -2;
      const s = 1 - o;
      pc.m.rotation.set(pc.r0.x * (1 - q) + pc.rx, pc.r0.y * (1 - q) + pc.ry + o * 0.4, pc.r0.z * (1 - q) + pc.rz);
      pc.m.scale.setScalar(Math.max(g * s, 0.0001));
      if (pc.lm) {
        pc.lm.opacity = (1 - q) * 0.85 * g + (q > 0.999 ? 0 : 0.1);
        pc.lm.visible = pc.lm.opacity > 0.01; // landed pieces drop their outline draw
      }
      if (q > 0.985 && !pc.done) {
        pc.done = true;
        if (p < 0.99 && onLand) onLand(pc.lv / maxLv);
      }
      if (q < 0.9) pc.done = false;
    }
  }
  const k = { THREE, M, add, addWall, box, arc, wave, wall, root, size };
  /** morph progress of piece i (0..1), for whatever it turns into */
  const mq = (i) => pieces[i]?.mq || 0;
  /** world position of piece i's centre (where its cubes are born) */
  const wpos = (i, v) => {
    const pc = pieces[i];
    pc.m.geometry.boundingBox || pc.m.geometry.computeBoundingBox();
    pc.m.geometry.boundingBox.getCenter(v);
    v.applyEuler(new THREE.Euler(pc.rx, pc.ry, pc.rz)).add(pc.P);
    return inner.localToWorld(v);
  };
  return { k, root, update, mq, wpos, count: () => pieces.length };
}
