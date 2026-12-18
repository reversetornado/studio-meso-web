/**
 * A small interactive pixel scene for the festival card, drawn in MESO blocks:
 * a pine tree and a snowman for Christmas (tap the tree to change the lights,
 * tap the snowman to make him hop), diyas to light for Diwali, a waving flag
 * for national days (India, UAE, Türkiye, Germany, France), kites for
 * Sankranti, a bonfire for Lohri, a lantern and crescent for Eid, colour
 * mounds that splash for Holi, a countdown for New Year, flowers that sprout
 * for harvest festivals.
 */
import { $, reducedMotion } from '../core/util.js';
import { blip } from './audio.js';

const U = 10; // one block, in canvas pixels (canvas is 300 x 340 -> 30 x 34 blocks)
const GW = 30,
  GH = 34;
const C = {
  or: '#f1582d',
  or2: '#ff8a5f',
  dk: '#b93c18',
  y: '#ffd76a',
  g1: '#2f8f4e',
  g2: '#1f6b39',
  g3: '#3fae62',
  br: '#6b3a22',
  w: '#f6f3ef',
  w2: '#d8e6f2',
  k: '#2a1b16',
  r: '#e0242b',
};
const FLAGS = {
  IN: [['#ff9933'], ['#ffffff'], ['#138808']],
  AE: 'AE',
  TR: 'TR',
  DE: [['#1a1a1a'], ['#dd0000'], ['#ffce00']],
  FR: 'FR',
};

export function initScene(S, opts = {}) {
  const cv = opts.canvas || $('#seasonScene'),
    hint = 'hint' in opts ? opts.hint : $('#seasonHint');
  if (!cv) return;
  const x = cv.getContext('2d');
  let run = false,
    t = 0,
    last = 0;
  const P = []; // particles
  const st = {
    lights: 0,
    hop: 0,
    lit: [1, 0, 1, 0, 0],
    kites: [],
    flowers: [],
    splash: [],
    flutter: 0,
    fire: 1,
    lantern: 0,
    smx: 23, // snowman column (drag him around)
  };
  // falling snow that piles up along the ground, a column at a time
  const flakes = [],
    pile = new Float32Array(GW);
  let wind = 0;
  const snowfall = (dt) => {
    if (flakes.length < 70 && Math.random() < 0.9) flakes.push({ x: Math.random() * GW * U, y: -4, v: 26 + Math.random() * 30, w: Math.random() * 6 });
    wind *= 0.96;
    x.fillStyle = C.w;
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.w += dt;
      f.x += (Math.sin(f.w * 1.6) * 8 + wind) * dt;
      f.y += f.v * dt;
      if (f.x < 0) f.x += GW * U;
      if (f.x >= GW * U) f.x -= GW * U;
      const col = Math.min(GW - 1, Math.max(0, (f.x / U) | 0));
      const floor = (GH - 2 - pile[col]) * U;
      if (f.y >= floor) {
        pile[col] = Math.min(6, pile[col] + 0.25);
        // let a big step slide to its neighbours, so the snow settles in drifts
        for (const n of [col - 1, col + 1])
          if (n >= 0 && n < GW && pile[col] - pile[n] > 1.2) ((pile[col] -= 0.25), (pile[n] += 0.25));
        flakes.splice(i, 1);
        continue;
      }
      x.globalAlpha = 0.85;
      x.fillRect(f.x, f.y, 3, 3);
    }
    // the drift itself, in blocks, slowly melting when it gets high
    for (let c = 0; c < GW; c++) {
      if (pile[c] > 3) pile[c] -= dt * 0.03;
      const h = pile[c];
      for (let k = 0; k < Math.floor(h); k++) b(c, GH - 3 - k, (c + k) % 3 ? C.w : C.w2, 0.95);
      const frac = h - Math.floor(h);
      if (frac > 0.15) b(c, GH - 3 - Math.floor(h), C.w, frac);
    }
    x.globalAlpha = 1;
  };
  const ink = () => (document.documentElement.dataset.theme === 'light' ? '#2a1b16' : '#fff3ec');

  const b = (gx, gy, c, a = 1) => {
    x.globalAlpha = a;
    x.fillStyle = c;
    x.fillRect(gx * U + 0.5, gy * U + 0.5, U - 1, U - 1);
  };
  const burst = (px, py, cols, n = 18, up = 1) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        v = 40 + Math.random() * 120;
      P.push({
        x: px,
        y: py,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60 * up,
        l: 1,
        c: cols[i % cols.length],
        s: 3 + Math.random() * 5,
      });
    }
  };
  const ground = (c = C.w2) => {
    for (let i = 0; i < GW; i++) (b(i, GH - 1, c, 0.9), b(i, GH - 2, c, 0.6));
  };

  /* ---------- scenes ---------- */
  const tree = (cx, base) => {
    // star
    const tw = 0.6 + 0.4 * Math.abs(Math.sin(t * 3));
    b(cx, base - 22, C.y, tw);
    b(cx - 1, base - 21, C.y, tw);
    b(cx + 1, base - 21, C.y, tw);
    b(cx, base - 21, C.y);
    b(cx, base - 20, C.y, tw);
    // tiers, each a little wider, in MESO blocks
    const tiers = [
      [1, 3, 5],
      [3, 5, 7],
      [5, 7, 9],
      [7, 9, 11, 13],
    ];
    let y = base - 19;
    tiers.forEach((ws) =>
      ws.forEach((w) => {
        for (let i = 0; i < w; i++) {
          const gx = cx - (w >> 1) + i;
          b(gx, y, (gx + y) % 3 ? C.g1 : C.g2);
        }
        y++;
      }),
    );
    // ornaments and lights
    const orn = [
      [0, -16],
      [-2, -13],
      [2, -12],
      [-3, -9],
      [1, -10],
      [3, -8],
      [-1, -7],
      [-5, -5],
      [4, -5],
      [0, -4],
      [-3, -3],
      [5, -3],
      [2, -2],
      [-6, -3],
    ];
    const pal = [
      [C.or, C.y, C.r],
      [C.y, C.w, C.y],
      [C.or, C.or2, C.dk],
      ['#2fb8ff', '#ff3d8b', C.y],
    ][st.lights % 4];
    orn.forEach(([ox, oy], i) => b(cx + ox, base + oy, pal[i % 3], 0.5 + 0.5 * Math.abs(Math.sin(t * 2.4 + i * 1.3))));
    // a little orange MESO gift and the trunk
    b(cx, base - 1, C.br);
    b(cx, base, C.br);
    b(cx - 1, base, C.br);
    [
      [3, 0],
      [4, 0],
      [3, -1],
      [4, -1],
    ].forEach(([gx, gy]) => b(cx + gx, base + gy, C.or));
    b(cx + 3, base - 2, C.y);
  };
  const snowman = (cx, base) => {
    const h = Math.max(0, Math.sin(st.hop * Math.PI)) * 3;
    const by = base - h;
    const ball = (r, cy) => {
      for (let yy = -r; yy <= r; yy++)
        for (let xx = -r; xx <= r; xx++)
          if (xx * xx + yy * yy <= r * r + 1) b(cx + xx, cy + yy, (xx + yy) % 4 ? C.w : C.w2);
    };
    ball(3, by - 3);
    ball(2, by - 8);
    ball(2, by - 12);
    // face, nose, buttons, scarf, hat
    b(cx - 1, by - 13, C.k);
    b(cx + 1, by - 13, C.k);
    b(cx + 1, by - 12, C.or);
    b(cx + 2, by - 12, C.or);
    b(cx, by - 8, C.k);
    b(cx, by - 6, C.k);
    for (let i = -2; i <= 2; i++) b(cx + i, by - 10, C.or);
    b(cx + 2, by - 9, C.or);
    b(cx + 2, by - 8, C.dk);
    for (let i = -2; i <= 2; i++) b(cx + i, by - 15, C.k);
    for (let i = -1; i <= 1; i++) (b(cx + i, by - 16, C.k), b(cx + i, by - 17, C.k));
    b(cx - 1, by - 16, C.or);
    // stick arms, one waving when he hops
    const wv = st.hop > 0 ? Math.round(Math.sin(t * 20)) : 0;
    b(cx - 3, by - 9, C.br);
    b(cx - 4, by - 10, C.br);
    b(cx + 3, by - 9, C.br);
    b(cx + 4, by - 10 + wv, C.br);
  };
  const diyas = () => {
    const xs = [4, 9, 14, 19, 24];
    xs.forEach((gx, i) => {
      const y = GH - 4;
      [-1, 0, 1].forEach((d) => b(gx + d, y, C.dk));
      [-2, -1, 0, 1, 2].forEach((d) => b(gx + d, y - 1, C.or));
      if (st.lit[i]) {
        const f = Math.sin(t * 12 + i * 2) > 0;
        b(gx, y - 2, C.y);
        b(gx, y - 3, f ? C.y : C.or2, 0.9);
        if (f) b(gx, y - 4, C.or2, 0.6);
      } else b(gx, y - 2, C.k, 0.6);
    });
    // a rangoli of MESO blocks
    const cx = 15,
      cy = 12;
    for (let r = 0; r < 4; r++)
      for (let a = 0; a < 8; a++) {
        const an = (a / 8) * Math.PI * 2 + t * 0.2 * (r % 2 ? 1 : -1);
        b(
          Math.round(cx + Math.cos(an) * r * 2),
          Math.round(cy + Math.sin(an) * r * 2),
          [C.or, C.y, '#ff3d8b', C.or2][r],
        );
      }
  };
  const flag = (code) => {
    const fx = 6,
      fy = 6,
      fw = 18,
      fh = 12;
    for (let i = 0; i < GH - 4 - fy + 1; i++) b(fx - 1, fy + i, ink(), 0.6);
    b(fx - 1, fy - 1, C.y);
    const sp = 3 + st.flutter * 6;
    for (let i = 0; i < fw; i++) {
      const wy = Math.round(Math.sin(t * sp - i * 0.5) * (i / fw) * 1.5);
      for (let j = 0; j < fh; j++) {
        let c = C.or;
        const f = FLAGS[code] || FLAGS.IN;
        if (Array.isArray(f)) c = f[Math.floor((j / fh) * f.length)][0];
        else if (code === 'AE') c = i < 5 ? '#ef3340' : j < 4 ? '#009739' : j < 8 ? '#ffffff' : '#1a1a1a';
        else if (code === 'TR') {
          const dx = i - 6,
            dy = j - 5.5,
            d1 = dx * dx + dy * dy,
            d2 = (dx - 1.2) ** 2 + dy * dy;
          c = d1 < 12 && d2 > 7 ? '#ffffff' : i > 9 && i < 12 && Math.abs(dy) < 1.2 ? '#ffffff' : '#e30a17';
        } else if (code === 'FR') c = i < 6 ? '#0055a4' : i < 12 ? '#ffffff' : '#ef4135';
        if (code === 'IN' && j >= 4 && j < 8 && Math.abs(i - 9) + Math.abs(j - 5.5) < 2.2) c = '#000080';
        b(fx + i, fy + j + wy, c);
      }
    }
    st.flutter *= 0.98;
    ground(C.g1);
  };
  const kites = () => {
    if (st.kites.length < 3)
      st.kites.push({
        x: 4 + st.kites.length * 9,
        y: 6 + st.kites.length * 3,
        c: [C.or, C.y, '#2fb8ff', '#46d37a', '#ff3d8b'][st.kites.length % 5],
      });
    st.kites.forEach((k, i) => {
      const kx = Math.round(k.x + Math.sin(t * 0.8 + i) * 2),
        ky = Math.round(k.y + Math.sin(t * 1.3 + i * 2) * 1.5);
      [
        [0, -2],
        [-1, -1],
        [0, -1],
        [1, -1],
        [-2, 0],
        [-1, 0],
        [0, 0],
        [1, 0],
        [2, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
        [0, 2],
      ].forEach(([dx, dy]) => b(kx + dx, ky + dy, k.c));
      for (let s = 1; s < 8; s++) b(kx + Math.round(Math.sin(t * 2 + s) * 0.6), ky + 2 + s, ink(), 0.25);
      if (k.y > 4 && k.fly) k.y -= 0.05;
    });
    ground(C.g1);
  };
  const bonfire = () => {
    const cx = 15,
      by = GH - 3;
    for (let i = -4; i <= 4; i++) b(cx + i, by + 1, C.br);
    b(cx - 3, by, C.br);
    b(cx + 3, by, C.br);
    const h = 7 * st.fire;
    for (let j = 0; j < h; j++) {
      const w = Math.max(0, Math.round((h - j) / 2 + Math.sin(t * 9 + j) * 0.8));
      for (let i = -w; i <= w; i++)
        b(cx + i, by - j, j < h * 0.35 ? C.y : j < h * 0.7 ? C.or2 : C.or, 0.75 + 0.25 * Math.sin(t * 7 + i + j));
    }
    st.fire += (1 - st.fire) * 0.02;
    if (Math.random() < 0.3)
      P.push({
        x: cx * U + (Math.random() - 0.5) * 40,
        y: (by - h) * U,
        vx: (Math.random() - 0.5) * 20,
        vy: -40 - Math.random() * 40,
        l: 1,
        c: C.y,
        s: 3,
      });
  };
  const lantern = () => {
    // crescent
    for (let yy = -4; yy <= 4; yy++)
      for (let xx = -4; xx <= 4; xx++)
        if (xx * xx + yy * yy <= 17 && (xx - 2) ** 2 + (yy + 1) ** 2 > 12) b(22 + xx, 7 + yy, C.y, 0.9);
    // hanging lantern, swinging
    const sw = Math.round(Math.sin(t * 1.6) * 1.2);
    for (let i = 0; i < 6; i++) b(9 + Math.round((sw * i) / 6), i, ink(), 0.4);
    const lx = 9 + sw,
      ly = 6;
    const glow = 0.6 + 0.4 * Math.sin(t * 4) + st.lantern;
    [
      [0, 0, C.dk],
      [-1, 1, C.or],
      [0, 1, C.or],
      [1, 1, C.or],
      [-2, 2, C.or],
      [-1, 2, C.y],
      [0, 2, C.y],
      [1, 2, C.y],
      [2, 2, C.or],
      [-2, 3, C.or],
      [-1, 3, C.y],
      [0, 3, C.w],
      [1, 3, C.y],
      [2, 3, C.or],
      [-2, 4, C.or],
      [-1, 4, C.y],
      [0, 4, C.y],
      [1, 4, C.y],
      [2, 4, C.or],
      [-1, 5, C.or],
      [0, 5, C.or],
      [1, 5, C.or],
      [0, 6, C.dk],
    ].forEach(([dx, dy, c]) => b(lx + dx, ly + dy, c, c === C.y || c === C.w ? Math.min(1, glow) : 1));
    st.lantern *= 0.95;
    // stars
    for (let i = 0; i < 10; i++) b((i * 7) % GW, (i * 5) % 14, ink(), 0.2 + 0.6 * Math.abs(Math.sin(t + i)));
    ground(C.or);
  };
  const holi = () => {
    const mounds = [
      [5, C.or],
      [11, '#ff3d8b'],
      [17, C.y],
      [23, '#2fb8ff'],
    ];
    mounds.forEach(([cx, c]) => {
      for (let j = 0; j < 4; j++) for (let i = -3 + j; i <= 3 - j; i++) b(cx + i, GH - 3 - j, c);
    });
    st.splash.forEach((s) => {
      s.r += 0.35;
      for (let a = 0; a < 10; a++) {
        const an = (a / 10) * Math.PI * 2;
        b(Math.round(s.x + Math.cos(an) * s.r), Math.round(s.y + Math.sin(an) * s.r), s.c, Math.max(0, 1 - s.r / 8));
      }
    });
    st.splash = st.splash.filter((s) => s.r < 8);
  };
  const newYear = () => {
    const D = {
      0: ['###', '#.#', '#.#', '#.#', '###'],
      1: ['.#.', '##.', '.#.', '.#.', '###'],
      2: ['###', '..#', '###', '#..', '###'],
      7: ['###', '..#', '.#.', '.#.', '.#.'],
      8: ['###', '#.#', '###', '#.#', '###'],
    };
    const yr = String(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0));
    [...yr].forEach((d, k) =>
      (D[d] || D[0]).forEach((row, j) =>
        [...row].forEach(
          (ch, i) =>
            ch === '#' && b(4 + k * 6 + i, 12 + j, k === 3 ? C.or : ink(), k === 3 ? 0.6 + 0.4 * Math.sin(t * 5) : 0.9),
        ),
      ),
    );
    if (Math.random() < 0.02) burst(Math.random() * 300, 40 + Math.random() * 80, [C.or, C.y, C.w, '#ff3d8b'], 24);
  };
  const bloom = () => {
    if (!st.flowers.length)
      [5, 12, 19, 25].forEach((gx) => st.flowers.push({ x: gx, g: 0, c: [C.or, C.y, '#ff3d8b', C.or2][gx % 4] }));
    st.flowers.forEach((f) => {
      f.g = Math.min(1, f.g + 0.01);
      const h = Math.round(4 + f.g * 6);
      for (let j = 0; j < h; j++) b(f.x, GH - 3 - j, C.g1);
      if (f.g > 0.5) b(f.x + 1, GH - 6, C.g3);
      const top = GH - 3 - h;
      [
        [0, -1],
        [-1, 0],
        [1, 0],
        [0, 1],
      ].forEach(([dx, dy]) => b(f.x + dx, top + dy, f.c, f.g));
      b(f.x, top, C.y, f.g);
    });
    ground(C.br);
  };

  const SCENES = {
    snow: () => {
      ground();
      tree(10, GH - 3);
      snowman(Math.round(st.smx), GH - 3);
    },
    diya: diyas,
    flag: () => flag(S.f?.flag || 'IN'),
    kite: kites,
    ember: bonfire,
    moon: lantern,
    colour: holi,
    spark: newYear,
    bloom,
  };
  const HINTS = {
    snow: 'Drag the snowman · tap the tree · scoop the snow',
    diya: 'Tap a diya to light it',
    flag: 'Tap the flag',
    kite: 'Tap the sky to fly a kite',
    ember: 'Tap the fire',
    moon: 'Tap the lantern',
    colour: 'Tap anywhere to throw colour',
    spark: 'Tap for fireworks',
    bloom: 'Tap the ground to grow a flower',
  };

  const frame = (now) => {
    if (!run) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    t += dt;
    if (st.hop > 0) st.hop = Math.max(0, st.hop - dt * 1.6);
    x.clearRect(0, 0, cv.width, cv.height);
    const kind = S.f?.fx || 'snow';
    if (hint && hint._k !== kind) ((hint.textContent = HINTS[kind] || 'Tap the scene'), (hint._k = kind));
    (SCENES[kind] || SCENES.snow)();
    if (kind === 'snow') snowfall(dt);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.vy += 160 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.l -= dt * 0.8;
      if (p.l <= 0) {
        P.splice(i, 1);
        continue;
      }
      x.globalAlpha = p.l;
      x.fillStyle = p.c;
      x.fillRect(p.x, p.y, p.s, p.s);
    }
    x.globalAlpha = 1;
  };

  let drag = null;
  const gridX = (e) => {
    const r = cv.getBoundingClientRect();
    return (((e.clientX - r.left) / r.width) * cv.width) / U;
  };
  cv.addEventListener('pointerdown', (e) => {
    if ((S.f?.fx || 'snow') !== 'snow') return;
    const gx = gridX(e);
    if (Math.abs(gx - st.smx) < 4) {
      drag = { x0: e.clientX, moved: 0 };
      cv.setPointerCapture(e.pointerId);
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag) {
      drag.moved += Math.abs(e.movementX || 0);
      st.smx = Math.max(16, Math.min(GW - 5, gridX(e)));
      e.preventDefault();
    } else if ((S.f?.fx || 'snow') === 'snow') wind = Math.max(-90, Math.min(90, wind + (e.movementX || 0) * 3));
  });
  const endDrag = () => {
    if (drag && drag.moved > 6) cv._noClick = true;
    drag = null;
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  cv.addEventListener('click', (e) => {
    if (cv._noClick) {
      cv._noClick = false;
      return;
    }
    const r = cv.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * cv.width,
      py = ((e.clientY - r.top) / r.height) * cv.height;
    const gx = px / U,
      gy = py / U;
    const kind = S.f?.fx || 'snow';
    if (kind === 'snow') {
      if (gy > GH - 3 - Math.max(...pile) - 1 && Math.abs(gx - st.smx) >= 4) {
        // tap the snow: scoop it up and throw it
        const c = Math.min(GW - 1, Math.max(0, gx | 0));
        pile[c] = Math.max(0, pile[c] - 1.5);
        burst(px, py, [C.w, C.w2], 22);
        blip(523, 0.4, 0.04);
      } else if (Math.abs(gx - st.smx) < 4) {
        st.hop = 1;
        burst(px, py, [C.w, C.w2], 16);
        blip(988, 0.5, 0.04);
      } else {
        st.lights++;
        burst(10 * U, (GH - 25) * U, [C.y, C.or, C.w], 20);
        [659, 784, 988].forEach((f, i) => setTimeout(() => blip(f, 0.5, 0.03), i * 80));
      }
    } else if (kind === 'diya') {
      const i = Math.max(0, Math.min(4, Math.round((gx - 4) / 5)));
      st.lit[i] = 1 - st.lit[i];
      burst(px, py, [C.y, C.or], 10);
      blip(740 + i * 60, 0.5, 0.03);
      if (st.lit.every(Boolean)) burst(150, 150, [C.y, C.or, C.w, '#ff3d8b'], 40);
    } else if (kind === 'flag') {
      st.flutter = 1;
      burst(px, py, [C.or, C.w, C.y], 18);
      blip(784, 0.5, 0.03);
    } else if (kind === 'kite') {
      st.kites.push({
        x: gx,
        y: Math.min(gy, 20),
        c: [C.or, C.y, '#2fb8ff', '#46d37a', '#ff3d8b'][st.kites.length % 5],
        fly: true,
      });
      if (st.kites.length > 7) st.kites.shift();
      blip(880, 0.5, 0.03);
    } else if (kind === 'ember') {
      st.fire = 1.6;
      burst(150, 260, [C.y, C.or, C.or2], 26);
      blip(587, 0.5, 0.03);
    } else if (kind === 'moon') {
      st.lantern = 1;
      burst(px, py, [C.y, C.w], 14);
      blip(988, 0.6, 0.03);
    } else if (kind === 'colour') {
      const c = [C.or, '#ff3d8b', C.y, '#2fb8ff', '#46d37a', '#9b5cff'][(Math.random() * 6) | 0];
      st.splash.push({ x: gx, y: gy, r: 0, c });
      burst(px, py, [c], 22);
      blip(660, 0.4, 0.03);
    } else if (kind === 'spark') {
      burst(px, py, [C.or, C.y, C.w, '#ff3d8b'], 36);
      blip(1047, 0.5, 0.03);
    } else if (kind === 'bloom') {
      st.flowers.push({ x: Math.round(gx), g: 0, c: [C.or, C.y, '#ff3d8b', C.or2][(Math.random() * 4) | 0] });
      if (st.flowers.length > 12) st.flowers.shift();
      blip(784, 0.5, 0.03);
    }
  });

  if (reducedMotion) {
    run = true;
    frame(performance.now());
    run = false;
    return;
  }
  new IntersectionObserver(([e]) => {
    const was = run;
    run = e.isIntersecting;
    if (run && !was) {
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }).observe(cv);
}
