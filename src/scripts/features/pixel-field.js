/**
 * Background "drafting sheet": a hairline grid on the MESO cell (fine dots,
 * a fainter major line every five cells, tiny ticks where majors cross),
 * blocks that light up under the cursor, and a few walkers that trace maze
 * paths (right-angle turns only, like the mark) and fade slowly. The grid is
 * drawn once into a pattern tile; only the walkers redraw, at about 30 fps.
 * Pauses when the tab is hidden and stays a static grid for reduced motion.
 */
import { $, lite, reducedMotion } from '../core/util.js';
import { state } from '../core/state.js';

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
    lastY = -1,
    dirty = true,
    dirtyTile = true;
  const lit = new Map(); // "col,row" -> life 0..1
  const trail = [];
  const animate = !reducedMotion;

  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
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
    tile = g.createPattern(c, 'repeat');
    tile.setTransform?.(new DOMMatrix().scale(1 / dpr));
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

  const newWalker = () => ({
    c: Math.floor(Math.random() * cols),
    r: Math.floor(Math.random() * rows),
    d: DIRS[Math.floor(Math.random() * 4)],
    left: 50 + Math.random() * 50,
  });

  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden || now - last < FRAME_MS) return;
    last = now;
    const still = !lit.size && !trail.length && !animate;
    if (still && !dirty && scrollY === lastY) return;
    dirty = false;
    lastY = scrollY;

    const light = state.light;
    const or = light ? '232,86,42' : '255,112,67';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const off = (scrollY * 0.15) % (CELL * MAJOR);
    if (!tile || tileLight !== light || dirtyTile) {
      dirtyTile = false;
      makeTile(light);
    }
    g.save();
    g.translate(0, -off);
    g.fillStyle = tile;
    g.fillRect(0, 0, W, H + CELL * MAJOR);
    g.restore();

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
    g.fillStyle = `rgba(${or},${light ? 0.35 : 0.3})`;
    for (const wk of walkers) g.fillRect(wk.c * CELL - 1.5, wk.r * CELL - 1.5, 3, 3);
  }
  requestAnimationFrame(draw);
}
