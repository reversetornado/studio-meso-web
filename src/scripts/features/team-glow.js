/**
 * Pixels that radiate from the real outline of each team cut-out.
 * The outline is traced from the photo's transparency once, then small
 * orange squares are emitted from points on it, travelling outward along the
 * edge normal, with a full-outline pulse every few seconds. They are drawn on
 * a canvas behind the photo, so only the part outside the person shows.
 */
import { $$, lite, reducedMotion } from '../core/util.js';

const PAD = 44;

function trace(img) {
  const w = 120,
    h = Math.round((w * img.naturalHeight) / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  let d;
  try {
    d = x.getImageData(0, 0, w, h).data;
  } catch {
    return [];
  }
  const A = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : d[(j * w + i) * 4 + 3]);
  const pts = [];
  for (let j = 1; j < h * 0.8; j++)
    for (let i = 1; i < w - 1; i++) {
      if (A(i, j) < 128) continue;
      if (A(i + 1, j) >= 128 && A(i - 1, j) >= 128 && A(i, j + 1) >= 128 && A(i, j - 1) >= 128) continue;
      let nx = A(i - 1, j) - A(i + 1, j),
        ny = A(i, j - 1) - A(i, j + 1);
      const l = Math.hypot(nx, ny) || 1;
      pts.push([i / w, j / h, nx / l, ny / l]);
    }
  return pts;
}

class Glow {
  constructor(fig) {
    this.fig = fig;
    this.img = fig.querySelector('img');
    this.cv = document.createElement('canvas');
    this.cv.className = 'mem-glow';
    this.cv.setAttribute('aria-hidden', 'true');
    fig.prepend(this.cv);
    this.x = this.cv.getContext('2d');
    this.P = [];
    this.pts = null;
    this.visible = false;
    this.n = 0;
    // the founder's portrait lives in a page overlay: only run it while that page is open
    this.page = fig.closest('.page');
    this.pulse = Math.random() * 3;
    const ready = () => (this.pts = trace(this.img));
    if (this.img.complete && this.img.naturalWidth) ready();
    else this.img.addEventListener('load', ready, { once: true });
  }
  size() {
    const r = this.fig.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, lite ? 1 : 1.5);
    this.W = r.width + PAD * 2;
    this.H = r.height + PAD * 2;
    this.cv.width = this.W * dpr;
    this.cv.height = this.H * dpr;
    this.x.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  emit(n) {
    const p = this.pts;
    if (!p?.length) return;
    // where the photo sits inside its frame, measured now and then rather
    // than every frame (each measurement forced a page layout)
    if (!this.geo || ++this.n % 90 === 0) {
      const f = this.fig.getBoundingClientRect(),
        r = this.img.getBoundingClientRect();
      this.geo = { ox: r.left - f.left + PAD, oy: r.top - f.top + PAD, width: r.width, height: r.height };
    }
    const { ox, oy } = this.geo,
      r = this.geo;
    for (let k = 0; k < n; k++) {
      const [u, v, nx, ny] = p[(Math.random() * p.length) | 0];
      const sp = 18 + Math.random() * 30;
      this.P.push({
        x: ox + u * r.width + nx * 2,
        y: oy + v * r.height + ny * 2,
        vx: nx * sp,
        vy: ny * sp - 4,
        l: 1,
        s: Math.random() < 0.25 ? 5 : 3,
      });
    }
  }
  step(dt, color) {
    if (!this.W) this.size();
    this.pulse += dt;
    this.emit(lite ? 1 : 2);
    if (this.pulse > 3.2) {
      this.pulse = 0;
      this.emit(lite ? 40 : 90);
    }
    const x = this.x;
    x.clearRect(0, 0, this.W, this.H);
    x.fillStyle = color;
    for (let i = this.P.length - 1; i >= 0; i--) {
      const p = this.P[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.l -= dt * 0.9;
      if (p.l <= 0) {
        this.P.splice(i, 1);
        continue;
      }
      x.globalAlpha = p.l * 0.9;
      x.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    x.globalAlpha = 1;
  }
}

export function initTeamGlow() {
  if (reducedMotion) return;
  const glows = $$('.mem-cut')
    .filter((f) => f.querySelector('img'))
    .map((f) => new Glow(f));
  if (!glows.length) return;
  const io = new IntersectionObserver((es) =>
    es.forEach((e) => {
      const g = glows.find((g) => g.fig === e.target);
      if (g) g.visible = e.isIntersecting;
    }),
  );
  glows.forEach((g) => io.observe(g.fig));
  let lw = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === lw) return; // the phone browser bar moving is not a resize of ours
    lw = innerWidth;
    glows.forEach((g) => ((g.W = 0), (g.geo = null)));
  });
  let last = performance.now();
  // the accent colour is read once and again only when the theme changes:
  // reading it every frame forced a style recalculation each frame
  const readCol = () => getComputedStyle(document.documentElement).getPropertyValue('--or').trim() || '#f1582d';
  let col = readCol();
  new MutationObserver(() => (col = readCol())).observe(document.documentElement, {
    attributeFilter: ['data-theme', 'class'],
  });
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const g of glows) if (g.visible && (!g.page || g.page.classList.contains('show'))) g.step(dt, col);
  };
  requestAnimationFrame(loop);
}
