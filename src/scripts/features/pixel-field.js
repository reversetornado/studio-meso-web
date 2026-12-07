/**
 * Background "drafting sheet": a faint dot grid on the MESO cell, blocks that
 * light up under the cursor, and one walker that traces a maze path
 * (right-angle turns only, like the mark) and fades. Runs at about 30 fps,
 * pauses when the tab is hidden, and stays a static grid for reduced motion.
 */
import { $, isMobile, reducedMotion } from '../core/util.js';
import { state } from '../core/state.js';

const CELL = 28;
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
    walker = null,
    last = 0,
    lastY = -1,
    dirty = true;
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
    dirty = true;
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
    if (document.hidden || now - last < 33) return;
    last = now;
    const still = !lit.size && !trail.length && (!animate || isMobile);
    if (still && !dirty && scrollY === lastY) return;
    dirty = false;
    lastY = scrollY;

    const light = state.light;
    const or = light ? '232,86,42' : '255,112,67';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const off = (scrollY * 0.15) % CELL;
    g.fillStyle = light ? 'rgba(60,40,30,.12)' : 'rgba(255,240,230,.07)';
    for (let c = 0; c <= cols; c++)
      for (let r = 0; r <= rows + 1; r++) g.fillRect(c * CELL - 1, r * CELL - off - 1, 2, 2);

    for (const [k, v] of lit) {
      const [c, r] = k.split(',').map(Number);
      g.fillStyle = `rgba(${or},${(v * 0.16).toFixed(3)})`;
      g.fillRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6);
      v - 0.04 <= 0 ? lit.delete(k) : lit.set(k, v - 0.04);
    }

    if (isMobile || !animate) return;
    if (!walker || walker.left <= 0) walker = newWalker();
    if (Math.random() < 0.22) {
      const opts = DIRS.filter((d) => d[0] !== -walker.d[0] || d[1] !== -walker.d[1]);
      walker.d = opts[Math.floor(Math.random() * opts.length)];
    }
    const a = [walker.c, walker.r];
    walker.c += walker.d[0];
    walker.r += walker.d[1];
    walker.left--;
    if (walker.c < 0 || walker.r < 0 || walker.c > cols || walker.r > rows) walker.left = 0;
    else trail.push({ a, b: [walker.c, walker.r], v: 1 });

    g.lineWidth = 2;
    g.lineCap = 'square';
    for (let i = trail.length - 1; i >= 0; i--) {
      const s = trail[i];
      g.strokeStyle = `rgba(${or},${(s.v * 0.22).toFixed(3)})`;
      g.beginPath();
      g.moveTo(s.a[0] * CELL, s.a[1] * CELL);
      g.lineTo(s.b[0] * CELL, s.b[1] * CELL);
      g.stroke();
      s.v -= 0.012;
      if (s.v <= 0) trail.splice(i, 1);
    }
    g.fillStyle = `rgba(${or},.5)`;
    g.fillRect(walker.c * CELL - 3, walker.r * CELL - 3, 6, 6);
  }
  requestAnimationFrame(draw);
}
