/**
 * "Build the mark": a small falling-block game that closes the page.
 *
 * The MESO mark (10 x 9 modules, GLYPH) is cut into pieces of up to four
 * blocks. Pieces fall one by one from above the board; the player slides and
 * turns each one until it sits over its outline. A piece locks the moment it
 * covers its own outline exactly. If it falls past the floor it shatters and
 * comes back (counted as a miss). Pieces pass through blocks already placed,
 * so every piece can always reach its home.
 *
 * Until someone presses Play, the board builds itself (attract mode) and
 * loops. Controls: arrows or A/D to move, Up/W/Space to turn, Down/S to drop
 * faster, Enter to drop. Touch: the buttons under the board, or swipe.
 */
import { $, siteData } from '../core/util.js';
import { state } from '../core/state.js';
import { GLYPH, GLYPH_ASPECT } from '../scene/models/parts.js';
import { blip } from './audio.js';

const COLS = GLYPH[0].length,
  ROWS = GLYPH.length,
  SKY = 4; // rows of open space above the board where pieces appear

/* ---------- pieces: cut the mark into groups of up to four blocks ---------- */
const norm = (cells) => {
  const r0 = Math.min(...cells.map((c) => c[0])),
    c0 = Math.min(...cells.map((c) => c[1]));
  return cells.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};
const rot = (cells) => norm(cells.map(([r, c]) => [c, -r]));
const key = (cells) => cells.map((c) => c.join(',')).join(' ');

function cutMark() {
  const filled = [];
  GLYPH.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && filled.push([r, c])));
  const owner = new Map();
  const id = (r, c) => `${r},${c}`;
  const isFilled = (r, c) => GLYPH[r]?.[c] === '#';
  // bottom-up, left to right, so the mark rises from the ground like a build
  filled.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const groups = [];
  for (const [r, c] of filled) {
    if (owner.has(id(r, c))) continue;
    const g = [[r, c]];
    owner.set(id(r, c), g);
    for (let i = 0; i < g.length && g.length < 4; i++) {
      const [gr, gc] = g[i];
      for (const [dr, dc] of [
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 0],
      ]) {
        const nr = gr + dr,
          nc = gc + dc;
        if (g.length < 4 && isFilled(nr, nc) && !owner.has(id(nr, nc))) {
          g.push([nr, nc]);
          owner.set(id(nr, nc), g);
        }
      }
    }
    groups.push(g);
  }
  return groups.map((g) => {
    const shape = norm(g);
    const top = Math.min(...g.map((x) => x[0])),
      left = Math.min(...g.map((x) => x[1]));
    // every rotation that produces the same footprint counts as correct
    const goal = key(shape);
    return { cells: g, shape, top, left, goal };
  });
}

/* ---------- game ---------- */
export function initPlay() {
  const cv = $('#playCv');
  if (!cv) return;
  const g = cv.getContext('2d');
  const ui = {
    stage: $('#playStage'),
    btn: $('#playBtn'),
    time: $('#playTime'),
    miss: $('#playMiss'),
    best: $('#playBest'),
    end: $('#playEnd'),
    endT: $('#playEndT'),
  };
  const P = siteData.play || {};
  const PIECES = cutMark();

  let mode = 'demo', // demo | play | done
    placed = new Set(),
    queue = [],
    cur = null,
    fallT = 0,
    lastT = 0,
    t0 = 0,
    elapsed = 0,
    misses = 0,
    soft = false,
    shards = [],
    flash = new Map(),
    visible = false,
    doneT = 0,
    ai = 0,
    cell = 24,
    dpr = 1;

  const best = () => +localStorage.getItem('meso-play-best') || 0;
  const fmt = (ms) => `${(ms / 1000).toFixed(1)}s`;
  const showBest = () => (ui.best.textContent = best() ? fmt(best()) : '–');
  showBest();

  function size() {
    const w = ui.stage.clientWidth;
    // the board is COLS x (ROWS + SKY) modules, each GLYPH_ASPECT tall
    cell = Math.floor(Math.min(w / (COLS + 1), (innerHeight * 0.7) / ((ROWS + SKY) * GLYPH_ASPECT)));
    dpr = Math.min(devicePixelRatio || 1, 2);
    const W = cell * COLS,
      H = Math.round(cell * GLYPH_ASPECT * (ROWS + SKY));
    cv.width = W * dpr;
    cv.height = H * dpr;
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
  }

  function reset(m) {
    mode = m;
    placed = new Set();
    queue = PIECES.map((p, i) => i);
    misses = 0;
    elapsed = 0;
    t0 = performance.now();
    shards = [];
    flash.clear();
    ui.end.hidden = true;
    ui.stage.classList.toggle('live', m === 'play');
    document.body.classList.toggle('playing', m === 'play');
    ui.btn.textContent = m === 'play' ? P.restart || 'Restart' : P.start || 'Play';
    spawn();
    hud();
  }

  function spawn() {
    if (!queue.length) return finish();
    const p = PIECES[queue[0]];
    let shape = p.shape;
    const turns = mode === 'demo' ? Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < turns; i++) shape = rot(shape);
    const w = Math.max(...shape.map((c) => c[1])) + 1;
    const col = Math.max(0, Math.min(COLS - w, p.left + Math.round((Math.random() - 0.5) * 6)));
    cur = { p, shape, row: -SKY, col };
    ai = 0;
  }

  const cellsOf = (c = cur, row = c.row, col = c.col, shape = c.shape) => shape.map(([r, cc]) => [row + r, col + cc]);
  const fits = (shape, col) => col >= 0 && col + Math.max(...shape.map((c) => c[1])) < COLS;
  const atHome = (row = cur.row, col = cur.col, shape = cur.shape) =>
    key(shape) === cur.p.goal && row === cur.p.top && col === cur.p.left;
  const aligned = () => key(cur.shape) === cur.p.goal && cur.col === cur.p.left;

  function lock() {
    for (const [r, c] of cellsOf()) {
      placed.add(`${r},${c}`);
      flash.set(`${r},${c}`, 1);
    }
    queue.shift();
    blip(520 + (PIECES.length - queue.length) * 18, 0.25, 0.05, 'triangle');
    spawn();
  }

  function shatter() {
    for (const [r, c] of cellsOf())
      for (let i = 0; i < 2; i++)
        shards.push({ x: c + 0.5, y: r + 0.5, vx: (Math.random() - 0.5) * 0.25, vy: -Math.random() * 0.3, l: 1 });
    if (mode === 'play') misses++;
    blip(180, 0.2, 0.05, 'square');
    spawn(); // the same piece comes back from the top
    hud();
  }

  function step() {
    if (atHome()) return lock();
    cur.row++;
    if (atHome()) return lock();
    if (cur.row + Math.max(...cur.shape.map((c) => c[0])) >= ROWS) shatter();
  }

  function drop() {
    // fall straight down: lock at home if aligned, otherwise miss
    if (aligned() && cur.row <= cur.p.top) {
      cur.row = cur.p.top;
      return lock();
    }
    cur.row = ROWS;
    shatter();
  }

  function move(dc) {
    if (fits(cur.shape, cur.col + dc)) {
      cur.col += dc;
      blip(740, 0.06, 0.02);
    }
  }

  function turn() {
    const s = rot(cur.shape);
    let col = cur.col;
    while (!fits(s, col) && col > 0) col--;
    if (fits(s, col)) {
      cur.shape = s;
      cur.col = col;
      blip(880, 0.06, 0.02);
    }
  }

  function finish() {
    cur = null;
    if (mode === 'play') {
      mode = 'done';
      const ms = elapsed;
      const b = best();
      if (!b || ms < b) localStorage.setItem('meso-play-best', String(Math.round(ms)));
      showBest();
      ui.endT.textContent = (P.done || 'Built in {t}, {m}.')
        .replace('{t}', fmt(ms))
        .replace('{m}', misses === 0 ? 'no misses' : `${misses} miss${misses > 1 ? 'es' : ''}`);
      ui.end.hidden = false;
      ui.btn.textContent = P.again || 'Play again';
      ui.stage.classList.remove('live');
      document.body.classList.remove('playing');
      window.gtag?.('event', 'play_complete', { time_ms: Math.round(ms), misses });
    } else mode = 'demo-done';
    doneT = performance.now();
    blip(660, 0.6, 0.06);
    setTimeout(() => blip(990, 0.8, 0.05), 140);
  }

  function hud() {
    ui.time.textContent = fmt(elapsed);
    ui.miss.textContent = String(misses);
  }

  /* demo pilot: turn, slide, then drop */
  function pilot(dt) {
    ai += dt;
    if (ai < 170) return;
    ai = 0;
    if (key(cur.shape) !== cur.p.goal) return turn();
    if (cur.col !== cur.p.left) return move(Math.sign(cur.p.left - cur.col));
    if (cur.row < cur.p.top - 1) soft = true;
  }

  /* ---------- draw ---------- */
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function draw(now) {
    const W = cv.width / dpr,
      H = cv.height / dpr,
      ch = cell * GLYPH_ASPECT,
      oy = SKY * ch;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const light = state.light,
      or = css('--or') || '#f1582d',
      ink = light ? '40,30,25' : '255,240,230';
    const gap = Math.max(1, cell * 0.08);

    // drawing-sheet guides
    g.strokeStyle = `rgba(${ink},${light ? 0.07 : 0.06})`;
    g.lineWidth = 1;
    g.beginPath();
    for (let c = 0; c <= COLS; c++) {
      g.moveTo(c * cell + 0.5, 0);
      g.lineTo(c * cell + 0.5, H);
    }
    for (let r = 0; r <= ROWS; r++) {
      g.moveTo(0, oy + r * ch + 0.5);
      g.lineTo(W, oy + r * ch + 0.5);
    }
    g.stroke();

    // outline of the mark, brighter where the falling piece belongs
    const target = cur && aligned() ? new Set(cur.p.cells.map((x) => x.join(','))) : null;
    GLYPH.forEach((row, r) =>
      [...row].forEach((chr, c) => {
        if (chr !== '#' || placed.has(`${r},${c}`)) return;
        const hot = target?.has(`${r},${c}`);
        g.strokeStyle = hot ? or : `rgba(${ink},${light ? 0.22 : 0.18})`;
        g.lineWidth = hot ? 1.5 : 1;
        g.setLineDash(hot ? [] : [3, 3]);
        g.strokeRect(c * cell + gap + 0.5, oy + r * ch + gap + 0.5, cell - gap * 2 - 1, ch - gap * 2 - 1);
      }),
    );
    g.setLineDash([]);

    // placed blocks (a flash of white when they land)
    const done = mode === 'done' || mode === 'demo-done';
    const wave = done ? (now - doneT) / 900 : -1;
    for (const k of placed) {
      const [r, c] = k.split(',').map(Number);
      const f = flash.get(k) || 0;
      let lift = 0;
      if (done) {
        const d = wave - (c + (ROWS - r)) * 0.06;
        lift = d > 0 && d < 1 ? Math.sin(d * Math.PI) * 0.18 : 0;
      }
      g.fillStyle = or;
      g.fillRect(c * cell + gap, oy + (r - lift) * ch + gap, cell - gap * 2, ch - gap * 2);
      if (f > 0) {
        g.fillStyle = `rgba(255,255,255,${(f * 0.8).toFixed(2)})`;
        g.fillRect(c * cell + gap, oy + r * ch + gap, cell - gap * 2, ch - gap * 2);
        f - 0.06 <= 0 ? flash.delete(k) : flash.set(k, f - 0.06);
      }
    }

    // falling piece
    if (cur) {
      const al = aligned();
      for (const [r, c] of cellsOf()) {
        const y = oy + r * ch;
        if (y + ch < 0) continue;
        g.fillStyle = al ? or : light ? '#2b2a29' : '#efe7df';
        g.globalAlpha = placed.has(`${r},${c}`) ? 0.45 : 1;
        g.fillRect(c * cell + gap, y + gap, cell - gap * 2, ch - gap * 2);
      }
      g.globalAlpha = 1;
    }

    // shards of a missed piece
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.02;
      s.l -= 0.03;
      if (s.l <= 0) {
        shards.splice(i, 1);
        continue;
      }
      g.fillStyle = `rgba(${ink},${s.l.toFixed(2)})`;
      g.fillRect(s.x * cell - cell * 0.15, oy + s.y * ch - cell * 0.15, cell * 0.3, cell * 0.3);
    }
  }

  /* ---------- loop ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) {
      lastT = now;
      return;
    }
    const dt = Math.min(now - lastT, 100);
    lastT = now;
    if (mode === 'play') {
      elapsed = now - t0;
      hud();
    }
    if (cur) {
      if (mode === 'demo') pilot(dt);
      fallT += dt;
      const every = soft ? 45 : mode === 'demo' ? 260 : 620;
      if (fallT > every) {
        fallT = 0;
        step();
        if (mode === 'demo') soft = false;
      }
    } else if (mode === 'demo-done' && now - doneT > 3200) reset('demo');
    draw(now);
  }

  /* ---------- input ---------- */
  const live = () => mode === 'play' && cur;
  addEventListener('keydown', (e) => {
    if (!live() || !visible) return;
    const k = e.key;
    if (['ArrowLeft', 'a', 'A'].includes(k)) move(-1);
    else if (['ArrowRight', 'd', 'D'].includes(k)) move(1);
    else if (['ArrowUp', 'w', 'W', ' '].includes(k)) turn();
    else if (['ArrowDown', 's', 'S'].includes(k)) soft = true;
    else if (k === 'Enter') drop();
    else return;
    e.preventDefault();
  });
  addEventListener('keyup', (e) => {
    if (['ArrowDown', 's', 'S'].includes(e.key)) soft = false;
  });
  document.querySelectorAll('[data-play]').forEach((b) => {
    const act = b.dataset.play;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!live()) return;
      if (act === 'left') move(-1);
      if (act === 'right') move(1);
      if (act === 'turn') turn();
      if (act === 'down') soft = true;
    });
    b.addEventListener('pointerup', () => act === 'down' && (soft = false));
    b.addEventListener('pointerleave', () => act === 'down' && (soft = false));
  });
  // swipe on the board: sideways to move, tap to turn, down to drop
  let sx = 0,
    sy = 0,
    moved = 0;
  cv.addEventListener('pointerdown', (e) => {
    if (!live()) return;
    sx = e.clientX;
    sy = e.clientY;
    moved = 0;
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!live() || !cv.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > cell) {
      move(Math.sign(dx));
      sx = e.clientX;
      moved++;
    }
  });
  cv.addEventListener('pointerup', (e) => {
    if (!live()) return;
    if (e.clientY - sy > cell * 2.5) drop();
    else if (!moved && Math.abs(e.clientX - sx) < 8) turn();
  });

  ui.btn.addEventListener('click', () => {
    reset('play');
    blip(660, 0.3, 0.05);
    ui.stage.focus({ preventScroll: true });
    // bring the board and its buttons fully into view (phones especially)
    const r = ui.stage.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight) {
      const y = scrollY + r.top - Math.max(70, (innerHeight - r.height) / 2);
      state.lenis ? state.lenis.scrollTo(y) : scrollTo({ top: y, behavior: 'smooth' });
    }
  });

  new IntersectionObserver((es) => (visible = es[0].isIntersecting), { threshold: 0.2 }).observe(ui.stage);
  addEventListener('resize', size);
  size();
  reset('demo');
  requestAnimationFrame(frame);
}
