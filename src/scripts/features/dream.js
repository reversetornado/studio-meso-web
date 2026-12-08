/**
 * "Whatever you're dreaming up": pixel blocks rebuild themselves into a home,
 * an exhibition stand, a store, a museum and the MESO mark, while the word
 * beside them flips to match. Runs only while on screen.
 */
import { $, reducedMotion } from '../core/util.js';

const SHAPES = [
  [
    'a home.',
    [
      '.....##.....',
      '....####....',
      '...######...',
      '..########..',
      '.##########.',
      '..#++##++#..',
      '..#++##++#..',
      '..########..',
      '..###++###..',
      '..###++###..',
      '..###++###..',
      '.##########.',
    ],
  ],
  [
    'an exhibition stand.',
    [
      '############',
      '#++++++++++#',
      '############',
      '.#........#.',
      '.#..####..#.',
      '.#..#++#..#.',
      '.#..####..#.',
      '.#........#.',
      '.#.######.#.',
      '.#.#++++#.#.',
      '.#.######.#.',
      '############',
    ],
  ],
  [
    'a store.',
    [
      '............',
      '.##########.',
      '.#++++++++#.',
      '############',
      '#+#+#+#+#+#+',
      '.##########.',
      '.#++#..#++#.',
      '.#++#..#++#.',
      '.#++#..#++#.',
      '.####..####.',
      '############',
      '............',
    ],
  ],
  [
    'a museum.',
    [
      '.....##.....',
      '...######...',
      '.##########.',
      '############',
      '............',
      '.#.#.##.#.#.',
      '.#.#.##.#.#.',
      '.#.#.##.#.#.',
      '.#.#.##.#.#.',
      '............',
      '############',
      '############',
    ],
  ],
  [
    'an office.',
    [
      '..########..',
      '..#++#++#+..',
      '..########..',
      '..#++#++#+..',
      '..########..',
      '..#++#++#+..',
      '..########..',
      '..#++#++#+..',
      '..########..',
      '..###++###..',
      '..###++###..',
      '############',
    ],
  ],
  [
    'a brand.',
    [
      '............',
      '.##.######..',
      '.#.#.#...#..',
      '.#.#..##....',
      '.#...#...#..',
      '.#########..',
      '.#.......#..',
      '.#####.#.#..',
      '.....#...#..',
      '.########.#.',
      '............',
      '............',
    ],
  ],
];

const cells = (rows) => {
  const o = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch !== '.' && o.push({ x, y, k: ch === '+' })));
  return o;
};

export function initDream() {
  const cv = $('#dreamPx'),
    word = $('#dreamWord');
  if (!cv || !word) return;
  const ctx = cv.getContext('2d');
  const S = cv.width / 12;
  const shapes = SHAPES.map(([w, r]) => [w, cells(r)]);
  const MAX = Math.max(...shapes.map((s) => s[1].length));
  // one pool of blocks that travels between shapes
  const P = Array.from({ length: MAX }, (_, i) => ({
    x: 6,
    y: 6,
    fx: 6,
    fy: 6,
    tx: 6,
    ty: 6,
    a: 0,
    fa: 0,
    ta: 0,
    k: false,
    d: (i % 17) / 17,
  }));
  let cur = -1,
    t0 = 0,
    run = false;
  const css = getComputedStyle(document.documentElement);
  const set = (i) => {
    cur = i;
    const c = shapes[i][1];
    // spread the shape's cells over the pool in a stable order
    P.forEach((p, j) => {
      p.fx = p.x;
      p.fy = p.y;
      p.fa = p.a;
      const q = c[j];
      if (q) {
        p.tx = q.x;
        p.ty = q.y;
        p.ta = 1;
        p.k = q.k;
      } else {
        p.ta = 0;
      }
    });
    word.classList.remove('in');
    void word.offsetWidth;
    word.textContent = shapes[i][0];
    word.classList.add('in');
    t0 = performance.now();
  };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const frame = (now) => {
    if (!run) return;
    requestAnimationFrame(frame);
    const el = now - t0;
    if (el > 2600) set((cur + 1) % shapes.length);
    const or = css.getPropertyValue('--or').trim() || '#f1582d';
    const ink = document.documentElement.dataset.theme === 'light' ? '#2a1b16' : '#fff3ec';
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of P) {
      const t = ease(Math.min(1, Math.max(0, (el - p.d * 300) / 900)));
      p.x = p.fx + (p.tx - p.fx) * t;
      p.y = p.fy + (p.ty - p.fy) * t - Math.sin(t * Math.PI) * 1.2;
      p.a = p.fa + (p.ta - p.fa) * t;
      if (p.a < 0.02) continue;
      ctx.globalAlpha = p.a;
      ctx.fillStyle = p.k ? ink : or;
      const g = S * 0.9 * (0.6 + 0.4 * p.a);
      ctx.fillRect(p.x * S + (S - g) / 2, p.y * S + (S - g) / 2, g, g);
    }
    ctx.globalAlpha = 1;
  };
  if (reducedMotion) {
    set(0);
    run = true;
    frame(performance.now());
    run = false;
    return;
  }
  new IntersectionObserver(([e]) => {
    const was = run;
    run = e.isIntersecting;
    if (run && !was) {
      if (cur < 0) set(0);
      requestAnimationFrame(frame);
    }
  }).observe(cv);
}

/** "Transform" transforms itself: letters roll over in 3D, scramble into
 * pixel blocks and settle back, every few seconds while on screen. */
export function initTransform() {
  const em = document.querySelector('#contact h2 em');
  if (!em || reducedMotion) return;
  const word = em.textContent;
  em.setAttribute('aria-label', word);
  em.classList.add('tf');
  em.innerHTML = [...word].map((ch, i) => `<span style="--i:${i}" aria-hidden="true">${ch}</span>`).join('');
  const spans = [...em.children];
  const G = '▀▄█▌▐■□▪MESO';
  let on = false,
    timer = 0;
  const run = () => {
    // lock each letter's width so the scramble never makes the line jump
    if (!em._w) {
      em._w = 1;
      spans.forEach((s) => (s.style.width = `${s.getBoundingClientRect().width}px`));
    }
    em.classList.remove('go');
    void em.offsetWidth;
    em.classList.add('go');
    const t0 = performance.now();
    const step = () => {
      const t = performance.now() - t0;
      let busy = false;
      spans.forEach((s, i) => {
        const a = t - i * 70;
        if (a > 0 && a < 520) {
          s.textContent = G[(Math.random() * G.length) | 0];
          busy = true;
        } else s.textContent = word[i];
        if (a < 0) busy = true;
      });
      if (busy) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  new IntersectionObserver(([e]) => {
    on = e.isIntersecting;
    clearInterval(timer);
    if (on) {
      setTimeout(run, 400);
      timer = setInterval(run, 5200);
    }
  }).observe(em);
}
