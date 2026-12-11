/**
 * A flat world map in the MESO line style, shown behind the finished mark at
 * the end of the build story: land as faint blocks on the drafting grid, and
 * orange lines that draw out from the Delhi studio to every project city.
 * Drawn on its own canvas under the 3D layer; it only animates while visible.
 */
import { siteData, lite, reducedMotion, screenH } from '../core/util.js';
import { state } from '../core/state.js';

let cv,
  g,
  base,
  land = [],
  W = 0,
  H = 0,
  dpr = 1,
  opacity = 0,
  last = 0,
  baseTheme = null;
const t0 = performance.now();

const proj = (lat, lon, box) => [box.x + ((lon + 180) / 360) * box.w, box.y + ((90 - lat) / 180) * box.h];

function layout() {
  dpr = Math.min(devicePixelRatio || 1, lite ? 1 : 2);
  W = innerWidth;
  H = innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  baseTheme = null;
}

function box() {
  const w = Math.min(W * 0.96, H * 2.1);
  const h = w / 2;
  return { x: (W - w) / 2, y: H * 0.5 - h * 0.52, w, h };
}

function drawBase(light) {
  base = document.createElement('canvas');
  base.width = W * dpr;
  base.height = H * dpr;
  const b = base.getContext('2d');
  b.scale(dpr, dpr);
  const bx = box();
  const cell = Math.max(2, bx.w / 220);
  b.fillStyle = light ? 'rgba(70,50,40,.16)' : 'rgba(255,236,224,.11)';
  for (let i = 0; i < land.length; i += 2) {
    const [x, y] = proj(land[i], land[i + 1], bx);
    b.fillRect(Math.round(x / cell) * cell, Math.round(y / cell) * cell, cell * 0.7, cell * 0.7);
  }
  baseTheme = light;
}

export async function initWorldMap() {
  cv = document.getElementById('wmap');
  if (!cv) return;
  g = cv.getContext('2d');
  try {
    land = await (await fetch('data/land.json')).json();
  } catch {
    land = [];
  }
  layout();
  addEventListener('resize', layout);
}

/** o: 0..1 visibility from the story timeline. */
export function updateWorldMap(o) {
  if (!cv) return;
  if (o !== opacity) {
    opacity = o;
    cv.style.opacity = o.toFixed(3);
  }
  if (o <= 0.001) return;
  const now = performance.now();
  if (now - last < (lite ? 66 : 33)) return;
  last = now;
  const light = state.light;
  if (baseTheme !== light) drawBase(light);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.drawImage(base, 0, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);

  const places = siteData.places || [];
  const home = places.find((p) => p.id === 'delhi') || places[0];
  if (!home) return;
  const bx = box();
  const [hx, hy] = proj(home.lat, home.lon, bx);
  const t = reducedMotion ? 1 : (now - t0) / 1000;
  g.lineWidth = 1.5;
  g.lineCap = 'square';
  places.forEach((p, i) => {
    if (p === home) return;
    const [px, py] = proj(p.lat, p.lon, bx);
    // each route draws out, holds, then fades and starts again (staggered)
    const cyc = reducedMotion ? 0.5 : ((t * 0.22 + i * 0.13) % 1.4) / 1.4;
    const draw = Math.min(1, cyc / 0.45);
    const fade = cyc > 0.8 ? 1 - (cyc - 0.8) / 0.2 : 1;
    // right-angle route, like the mark: across, then down/up
    const mx = hx + (px - hx) * draw;
    const across = Math.min(1, draw * 1.6);
    const down = Math.max(0, (draw - 0.62) / 0.38);
    const ax = hx + (px - hx) * across;
    const ay = hy + (py - hy) * down;
    g.strokeStyle = `rgba(241,88,45,${(0.55 * fade).toFixed(3)})`;
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(ax, hy);
    if (down > 0) g.lineTo(ax, ay);
    g.stroke();
    // the travelling block
    g.fillStyle = `rgba(241,88,45,${(0.9 * fade).toFixed(3)})`;
    g.fillRect((down > 0 ? ax : mx) - 3, (down > 0 ? ay : hy) - 3, 6, 6);
    if (draw >= 1) {
      g.fillRect(px - 4, py - 4, 8, 8);
      g.strokeStyle = `rgba(241,88,45,${(0.35 * fade).toFixed(3)})`;
      const r = 6 + ((cyc - 0.45) / 0.55) * 14;
      g.strokeRect(px - r, py - r, r * 2, r * 2);
    }
  });
  // the studio
  g.fillStyle = '#f1582d';
  g.fillRect(hx - 5, hy - 5, 10, 10);
}
