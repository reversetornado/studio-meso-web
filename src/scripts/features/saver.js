/**
 * Festive screensaver: the season's scene, full screen and wordless, with
 * snow that drifts and piles up along the bottom, a big clock, and one
 * slow-changing line of food for thought. Opens from the festive card
 * (#seasonFull); Esc, the close button or a double tap leaves.
 */
import { $ } from '../core/util.js';
import { SCENE } from './season.js';

const THOUGHTS = [
  'Good spaces make people slow down.',
  'Every wall is a chance to say something.',
  'Light first. Then everything else.',
  'People remember how a room made them feel.',
  'The best stand on the floor is the one you walk into twice.',
  'Design is the decisions nobody notices.',
  'Small details are where trust is built.',
  'A good brief is half the design.',
  'Make it simple, then make it beautiful.',
  'Space is the quietest salesperson you will ever hire.',
];

let el = null;

function build() {
  el = document.createElement('div');
  el.className = 'saver';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Festive screensaver');
  el.innerHTML = `
    <canvas class="saver-snow" aria-hidden="true"></canvas>
    <div class="saver-clock" aria-live="off"><b></b><span></span></div>
    <p class="saver-thought"></p>
    <canvas class="saver-scene" width="300" height="340" aria-hidden="true"></canvas>
    <button type="button" class="saver-x" aria-label="Close the screensaver">×</button>`;
  document.body.appendChild(el);
  el.querySelector('.saver-x').addEventListener('click', () => close());
  el.addEventListener('dblclick', () => close());
  addEventListener('keydown', (e) => e.key === 'Escape' && el.classList.contains('on') && close());
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && el.classList.contains('on')) close(true);
  });
  import('./scene-fest.js').then((m) => m.initScene(SCENE, { canvas: el.querySelector('.saver-scene'), hint: null }));
}

/* ---------- full-window snow that piles up ---------- */
let raf = 0;
function snow() {
  const cv = el.querySelector('.saver-snow'),
    x = cv.getContext('2d');
  const B = 6; // block size
  let W = 0,
    H = 0,
    cols = 0,
    pile = null;
  const fl = [];
  const size = () => {
    W = cv.width = innerWidth;
    H = cv.height = innerHeight;
    cols = Math.ceil(W / B);
    const old = pile;
    pile = new Float32Array(cols);
    if (old) pile.set(old.subarray(0, Math.min(old.length, cols)));
  };
  size();
  addEventListener('resize', size);
  let last = performance.now(),
    wind = 0;
  el.addEventListener('pointermove', (e) => (wind = Math.max(-120, Math.min(120, wind + (e.movementX || 0) * 2))));
  const frame = (t) => {
    if (!el.classList.contains('on')) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    wind *= 0.97;
    if (fl.length < Math.min(260, W / 5)) fl.push({ x: Math.random() * W, y: -6, v: 30 + Math.random() * 50, s: Math.random() < 0.3 ? 4 : 3, w: Math.random() * 6 });
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#ffffff';
    for (let i = fl.length - 1; i >= 0; i--) {
      const f = fl[i];
      f.w += dt;
      f.x = (f.x + (Math.sin(f.w * 1.3) * 12 + wind) * dt + W) % W;
      f.y += f.v * dt;
      const c = Math.min(cols - 1, (f.x / B) | 0);
      if (f.y >= H - pile[c] * B) {
        pile[c] = Math.min(H / B / 5, pile[c] + 0.9);
        for (const n of [c - 1, c + 1]) if (n >= 0 && n < cols && pile[c] - pile[n] > 1.5) ((pile[c] -= 0.45), (pile[n] += 0.45));
        fl.splice(i, 1);
        continue;
      }
      x.globalAlpha = 0.8;
      x.fillRect(f.x, f.y, f.s, f.s);
    }
    // the drift along the bottom, in blocks, settling slowly
    x.globalAlpha = 0.92;
    for (let c = 0; c < cols; c++) {
      if (pile[c] > H / B / 7) pile[c] -= dt * 0.15;
      const h = Math.floor(pile[c]);
      for (let k = 0; k < h; k++) {
        x.fillStyle = (c + k) % 3 ? '#f6f3ef' : '#d8e6f2';
        x.fillRect(c * B, H - (k + 1) * B, B - 1, B - 1);
      }
    }
    x.globalAlpha = 1;
  };
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

/* ---------- clock and thoughts ---------- */
let tick = 0;
function clock() {
  const b = el.querySelector('.saver-clock b'),
    s = el.querySelector('.saver-clock span'),
    th = el.querySelector('.saver-thought');
  let k = Math.floor(Math.random() * THOUGHTS.length),
    n = 0;
  const show = () => {
    th.classList.remove('in');
    void th.offsetWidth;
    th.textContent = THOUGHTS[k % THOUGHTS.length];
    th.classList.add('in');
    k++;
  };
  const upd = () => {
    const d = new Date();
    b.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    s.textContent = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    if (n++ % 20 === 0) show(); // a new thought every 20 seconds
  };
  upd();
  clearInterval(tick);
  tick = setInterval(upd, 1000);
}

export function open() {
  if (!el) build();
  el.classList.add('on');
  document.documentElement.classList.add('saver-open');
  el.requestFullscreen?.().catch(() => {});
  snow();
  clock();
}
function close(fromFs) {
  if (!el) return;
  el.classList.remove('on');
  document.documentElement.classList.remove('saver-open');
  clearInterval(tick);
  cancelAnimationFrame(raf);
  if (!fromFs && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

export function initSaver() {
  $('#seasonFull')?.addEventListener('click', open);
}
