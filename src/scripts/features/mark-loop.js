/**
 * The MESO mark as a living loop: one cube splits into many, the many fly
 * into the mark, the mark holds, then folds back into one cube. Drawn on any
 * <canvas data-mark-loop>; pauses off screen and in hidden tabs.
 */
import { GLYPH } from '../scene/models/parts.js';
import { cl, sm, eio } from '../core/util.js';

const PERIOD = 7000;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// the mark's 48 modules, row by row
const CELLS = [];
GLYPH.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && CELLS.push([c, r])));
const N = CELLS.length;
const PACK = Math.ceil(Math.sqrt(N)); // 7 x 7 block holds all 48
const jit = CELLS.map(() => Math.random());

function draw(ctx, W, t, color) {
  ctx.clearRect(0, 0, W, W);
  const c = W / 10.4, // one module of the mark
    ox = (W - c * 10) / 2,
    oy = (W - c * 9) / 2,
    pc = c * 0.62, // one module when packed into the cube
    po = (W - pc * PACK) / 2;
  // phases (fractions of the loop)
  const split = sm(cl((t - 0.1) / 0.12)); // one cube -> many
  const back = sm(cl((t - 0.8) / 0.18)); // mark -> one cube
  const gap = split * (1 - back) * pc * 0.38;
  const breathe = 1 + Math.sin(Math.min(t / 0.1, 1) * Math.PI) * 0.06 * (1 - split);
  // the solid cube under the packed modules hides the seams while it is "one"
  const solid = 1 - split + back * back;
  if (solid > 0.01) {
    const s = pc * PACK * breathe;
    ctx.globalAlpha = cl(solid);
    ctx.fillStyle = color;
    ctx.fillRect((W - s) / 2, (W - s) / 2, s, s);
    ctx.globalAlpha = 1;
  }
  for (let k = 0; k < N; k++) {
    const [gc, gr] = CELLS[k];
    const pcx = k % PACK,
      pcy = Math.floor(k / PACK);
    // packed spot (spreads out by `gap` when the cube splits)
    const spread = pc + gap;
    const px = W / 2 + (pcx - (PACK - 1) / 2) * spread,
      py = W / 2 + (pcy - (PACK - 1) / 2) * spread;
    // mark spot
    const mx = ox + (gc + 0.5) * c,
      my = oy + (gr + 0.5) * c;
    const go = eio(cl((t - 0.24 - jit[k] * 0.08) / 0.2)) * (1 - eio(cl((back * 1.15 - jit[k] * 0.15) / 1)));
    const x = px + (mx - px) * go,
      y = py + (my - py) * go - Math.sin(go * Math.PI) * c * 0.8 * (jit[k] - 0.3);
    const s = (pc + (c * 1.01 - pc) * go) * breathe;
    const rot = Math.sin(go * Math.PI) * (jit[k] - 0.5) * 1.6 + split * (1 - go) * (jit[k] - 0.5) * 0.5 * (1 - back);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    // a darker lip on the lower edge reads as a block, not a flat square
    const lip = split * (1 - back) * (1 - go);
    if (s > 5 && lip > 0.02) {
      ctx.fillStyle = `rgba(0,0,0,${(0.18 * lip).toFixed(3)})`;
      ctx.fillRect(-s / 2, s / 2 - s * 0.16, s, s * 0.16);
    }
    ctx.restore();
  }
}

export function initMarkLoop() {
  const items = [...document.querySelectorAll('canvas[data-mark-loop]')].map((cv) => ({
    cv,
    ctx: cv.getContext('2d'),
    on: true,
    W: 0,
  }));
  if (!items.length) return;
  const color = '#f1582d';
  const size = (it) => {
    const r = it.cv.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    it.W = Math.max(1, Math.round(r.width * dpr));
    it.cv.width = it.cv.height = it.W;
  };
  items.forEach(size);
  addEventListener('resize', () => items.forEach(size));
  if (reduce) {
    items.forEach((it) => draw(it.ctx, it.W, 0.6, color));
    return;
  }
  const io = new IntersectionObserver((es) =>
    es.forEach((e) => {
      const it = items.find((i) => i.cv === e.target);
      if (it) it.on = e.isIntersecting;
    }),
  );
  items.forEach((it) => io.observe(it.cv));
  const t0 = performance.now();
  let last = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden || now - last < 32) return; // ~30 fps is plenty for this
    last = now;
    const t = ((now - t0) % PERIOD) / PERIOD;
    // the observer already says which are on screen (a hidden one never intersects);
    // asking offsetParent here forced a page layout every frame
    for (const it of items) if (it.on) draw(it.ctx, it.W, t, color);
  };
  requestAnimationFrame(frame);
}
