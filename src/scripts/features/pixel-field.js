/**
 * Background "drafting sheet": a hairline grid on the MESO cell (fine dots,
 * a fainter major line every five cells, tiny ticks where majors cross),
 * blocks that light up under the cursor, and a few walkers that trace maze
 * paths (right-angle turns only, like the mark) and fade slowly. The grid is
 * drawn once as a CSS background; only the walkers redraw, at 20 to 30 fps.
 * Pauses when the tab is hidden and stays a static grid for reduced motion.
 */
import { $, lite, reducedMotion, screenH } from '../core/util.js';
import { state } from '../core/state.js';
import { GLYPH } from '../scene/models/parts.js';

// the MESO mark's cells: every walker is born out of a faint mark
const MARK = [];
GLYPH.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && MARK.push([c, r])));

const CELL = 20;
const MAJOR = 5; // cells between major lines
const WALKERS = lite ? 1 : 3;
const FRAME_MS = lite ? 50 : 33; // about 20 or 30 fps
const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

export function initPixelField() {
  const cv = $('#px');
  if (!cv) return;
  const g = cv.getContext('2d');
  let W = 0,
    H = 0,
    dpr = 1,
    cols = 0,
    rows = 0,
    walkers = [],
    tile = null,
    tileLight = null,
    last = 0,
    dirty = true,
    dirtyTile = true;
  const lit = new Map(); // "col,row" -> life 0..1
  const trail = [];
  const animate = !reducedMotion;

  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, lite ? 1 : 2);
    W = innerWidth;
    H = screenH();
    cv.width = W * dpr;
    cv.height = H * dpr;
    cols = Math.ceil(W / CELL);
    rows = Math.ceil(H / CELL);
    dirty = dirtyTile = true;
  };
  // one MAJOR x MAJOR tile of the grid, colours by theme
  const makeTile = (light) => {
    const T = CELL * MAJOR;
    const c = document.createElement('canvas');
    c.width = c.height = T * dpr;
    const t = c.getContext('2d');
    t.scale(dpr, dpr);
    const ink = light ? '70,50,40' : '255,240,230';
    t.fillStyle = `rgba(${ink},${light ? 0.09 : 0.055})`;
    for (let x = 0; x < MAJOR; x++) for (let y = 0; y < MAJOR; y++) t.fillRect(x * CELL - 0.5, y * CELL - 0.5, 1, 1);
    t.fillStyle = `rgba(${ink},${light ? 0.035 : 0.022})`;
    t.fillRect(0, 0, T, 0.5);
    t.fillRect(0, 0, 0.5, T);
    t.fillStyle = `rgba(${ink},${light ? 0.16 : 0.1})`;
    t.fillRect(-3, -0.25, 6, 0.5);
    t.fillRect(-0.25, -3, 0.5, 6);
    t.fillRect(T - 3, -0.25, 3, 0.5);
    t.fillRect(-0.25, T - 3, 0.5, 3);
    tileLight = light;
    // the grid never changes while scrolling, so it is a CSS background of
    // the canvas (painted once); the canvas itself only draws the walkers
    cv.style.backgroundImage = `url(${c.toDataURL()})`;
    cv.style.backgroundSize = `${T}px ${T}px`;
    tile = true;
  };
  size();
  addEventListener('resize', size);
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || !animate) return;
      lit.set(`${Math.floor(e.clientX / CELL)},${Math.floor(e.clientY / CELL)}`, 1);
    },
    { passive: true },
  );

  const stamps = []; // faint MESO marks that ripple in where a walker is born
  const newWalker = () => {
    const c = Math.floor(Math.random() * Math.max(1, cols - 10)),
      r = Math.floor(Math.random() * Math.max(1, rows - 9));
    stamps.push({ c, r, t: 0 });
    // the walker leaves from the mark's bottom-right corner, like the logo's tail
    return { c: c + 10, r: r + 8, d: DIRS[Math.floor(Math.random() * 2)], left: 50 + Math.random() * 50, wait: 22 };
  };

  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden || now - last < FRAME_MS) return;
    last = now;
    const still = !lit.size && !trail.length && !stamps.length && !animate;
    if (still && !dirty && state.light === tileLight) return;
    dirty = false;

    const light = state.light;
    const or = light ? '232,86,42' : '255,112,67';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!tile || tileLight !== light || dirtyTile) {
      dirtyTile = false;
      makeTile(light);
    }

    for (const [k, v] of lit) {
      const [c, r] = k.split(',').map(Number);
      g.fillStyle = `rgba(${or},${(v * 0.07).toFixed(3)})`;
      g.fillRect(c * CELL + 4, r * CELL + 4, CELL - 8, CELL - 8);
      v - 0.025 <= 0 ? lit.delete(k) : lit.set(k, v - 0.025);
    }

    if (!animate) return;
    while (walkers.length < WALKERS) walkers.push(newWalker());
    for (let w = 0; w < walkers.length; w++) {
      const wk = walkers[w];
      if (wk.left <= 0) {
        walkers[w] = newWalker();
        continue;
      }
      if (wk.wait > 0) {
        wk.wait--; // let the mark appear first
        continue;
      }
      if (Math.random() < 0.18) {
        const opts = DIRS.filter((d) => d[0] !== -wk.d[0] || d[1] !== -wk.d[1]);
        wk.d = opts[Math.floor(Math.random() * opts.length)];
      }
      const a = [wk.c, wk.r];
      wk.c += wk.d[0];
      wk.r += wk.d[1];
      wk.left--;
      if (wk.c < 0 || wk.r < 0 || wk.c > cols || wk.r > rows) wk.left = 0;
      else trail.push({ a, b: [wk.c, wk.r], v: 1 });
    }

    // hairline trails, fading slowly
    g.lineWidth = 1;
    g.lineCap = 'square';
    const peak = light ? 0.13 : 0.1;
    const line = light ? '70,50,40' : '255,236,224'; // trails in ink, not orange
    for (let i = trail.length - 1; i >= 0; i--) {
      const s = trail[i];
      g.strokeStyle = `rgba(${line},${(s.v * s.v * peak).toFixed(3)})`;
      g.beginPath();
      g.moveTo(s.a[0] * CELL + 0.5, s.a[1] * CELL + 0.5);
      g.lineTo(s.b[0] * CELL + 0.5, s.b[1] * CELL + 0.5);
      g.stroke();
      s.v -= 0.006;
      if (s.v <= 0) trail.splice(i, 1);
    }
    // the marks: cells pop in from the corner, hold, then fade
    const mp = light ? 0.075 : 0.06;
    for (let i = stamps.length - 1; i >= 0; i--) {
      const st = stamps[i];
      st.t += 1;
      for (const [c, r] of MARK) {
        const k = Math.min(1, Math.max(0, (st.t - (c + r) * 0.9) / 6));
        const fade = st.t > 60 ? Math.max(0, 1 - (st.t - 60) / 70) : 1;
        if (k <= 0 || fade <= 0) continue;
        g.fillStyle = `rgba(${or},${(mp * k * fade).toFixed(3)})`;
        const inset = 3 + (1 - k) * 6;
        g.fillRect((st.c + c) * CELL + inset, (st.r + r) * CELL + inset, CELL - inset * 2, CELL - inset * 2);
      }
      if (st.t > 130) stamps.splice(i, 1);
    }
    g.fillStyle = `rgba(${or},${light ? 0.35 : 0.3})`;
    for (const wk of walkers) g.fillRect(wk.c * CELL - 1.5, wk.r * CELL - 1.5, 3, 3);
  }
  requestAnimationFrame(draw);
}
