/**
 * Easter egg: "MESO Stack", a full-screen falling-blocks game.
 *
 * Tap (or click) anywhere four times in quick succession and the site fades
 * out, the game fades in. Classic rules: seven four-block pieces, clear full
 * rows, the pace rises every ten rows. Blocks are drawn as MESO grid modules
 * in the studio's warm palette. A small generated piano plays underneath
 * (Web Audio, no files) and every move has its own piano note.
 *
 * Controls
 *   keys:  left/right move, up or X turn, Z turn back, down soft drop,
 *          space hard drop, P pause, Esc close
 *   touch: drag sideways to move, tap the board to turn, flick down to drop,
 *          or use the buttons under the board
 */
import { state } from '../core/state.js';
import { duck } from './audio.js';

const COLS = 10,
  ROWS = 20,
  TAPS = 4, // taps needed to open
  TAP_GAP = 380; // ms allowed between taps

/* ---------- pieces ---------- */
const SHAPES = {
  I: [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
  ],
  O: [
    [1, 0],
    [2, 0],
    [1, 1],
    [2, 1],
  ],
  T: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  J: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  L: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
};
const BOX = { I: 4, O: 4, T: 3, S: 3, Z: 3, J: 3, L: 3 };
// the studio palette: oranges, clay, sand and paper
const COLOR = {
  I: '#f1582d',
  O: '#ff8d63',
  T: '#c8573a',
  S: '#b98a5e',
  Z: '#e64a1f',
  J: '#f3b79c',
  L: '#f6f1ec',
};

function rotate(cells, n, dir) {
  // rotate inside an n x n box: clockwise (x, y) -> (n-1-y, x)
  return cells.map(([x, y]) => (dir > 0 ? [n - 1 - y, x] : [y, n - 1 - x]));
}

/* ---------- piano (generated) ---------- */
let AC = null,
  out = null,
  musicOn = true,
  nextNote = 0,
  step = 0,
  timer = 0;

function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  out = AC.createGain();
  out.gain.value = 0.9;
  const comp = AC.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 3;
  // a small room so the piano breathes
  const conv = AC.createConvolver();
  const len = AC.sampleRate * 2.2,
    ir = AC.createBuffer(2, len, AC.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  }
  conv.buffer = ir;
  const wet = AC.createGain();
  wet.gain.value = 0.16;
  // keep the room warm: no hiss on top, no boom underneath
  const wlp = AC.createBiquadFilter();
  wlp.type = 'lowpass';
  wlp.frequency.value = 2600;
  const whp = AC.createBiquadFilter();
  whp.type = 'highpass';
  whp.frequency.value = 160;
  out.connect(comp).connect(AC.destination);
  out.connect(conv).connect(wlp).connect(whp).connect(wet).connect(comp);
}

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** One piano note: a few decaying partials and a hammer that dulls quickly. */
function piano(midi, when, vel = 0.5, len = 1.6) {
  if (!AC) return;
  const t = Math.max(when, AC.currentTime),
    f = hz(midi);
  const g = AC.createGain();
  const lp = AC.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
  lp.frequency.setTargetAtTime(Math.min(5000, f * 3), t + 0.02, 0.25);
  g.connect(lp).connect(out);
  // lower notes ring longer
  const ring = Math.max(0.35, Math.min(1.4, 300 / f)) * len;
  g.gain.setValueAtTime(0, t);
  const atk = midi < 50 ? 0.018 : 0.006; // soft-felt bass, crisp treble
  g.gain.linearRampToValueAtTime(vel * 0.16, t + atk);
  g.gain.setTargetAtTime(vel * 0.06, t + atk, 0.12);
  g.gain.setTargetAtTime(0, t + 0.15, ring * 0.45);
  const end = t + ring * 2.6 + 0.3;
  [
    [1, 1],
    [2, 0.42],
    [3, 0.2],
    [4, 0.1],
    [5.01, 0.05],
  ].forEach(([k, a], i) => {
    const o = AC.createOscillator();
    o.type = i === 0 && midi >= 50 ? 'triangle' : 'sine';
    o.frequency.value = f * k;
    o.detune.value = (Math.random() - 0.5) * 6;
    const pg = AC.createGain();
    pg.gain.setValueAtTime(a, t);
    pg.gain.setTargetAtTime(0, t, 0.5 / k); // high partials fade first
    o.connect(pg).connect(g);
    o.start(t);
    o.stop(end);
  });
}

// An original, unhurried progression in D major (fits the site's own pad):
// Dmaj7, Bm7, Gmaj7, A(sus4 -> 3). Left hand on the beat, right hand broken chords.
const PROG = [
  { bass: [38, 45], arp: [62, 66, 69, 73, 69, 66, 69, 73], top: [78, null, 76, null] },
  { bass: [35, 42], arp: [59, 62, 66, 69, 66, 62, 66, 69], top: [74, null, 73, 71] },
  { bass: [31, 38], arp: [55, 59, 62, 66, 62, 59, 62, 66], top: [71, null, null, 74] },
  { bass: [33, 40], arp: [57, 62, 64, 69, 61, 64, 69, 73], top: [73, null, 76, null] },
];

function schedule() {
  if (!AC || !musicOn || !game || game.paused || game.over) {
    nextNote = 0;
    return;
  }
  const bpm = Math.min(126, 86 + (game.level - 1) * 4);
  const eighth = 60 / bpm / 2;
  if (!nextNote || nextNote < AC.currentTime) nextNote = AC.currentTime + 0.05;
  while (nextNote < AC.currentTime + 0.25) {
    const bar = PROG[Math.floor(step / 8) % PROG.length],
      i = step % 8;
    const sw = i % 2 ? eighth * 0.08 : 0; // a touch of swing
    if (i === 0) piano(bar.bass[0], nextNote, 0.55, 2.2);
    if (i === 4) piano(bar.bass[1], nextNote, 0.38, 1.6);
    piano(bar.arp[i], nextNote + sw, i === 0 ? 0.34 : 0.24, 0.9);
    if (i % 2 === 0) {
      const m = bar.top[i / 2];
      // every other pass, the melody rests so the loop never feels busy
      if (m && Math.floor(step / 32) % 2 === 0) piano(m, nextNote + 0.01, 0.42, 1.4);
    }
    nextNote += eighth;
    step++;
  }
}

// sound effects, all piano, all in key
const sfx = {
  move: () => piano(81, 0, 0.12, 0.25),
  turn: () => piano(86, 0, 0.16, 0.3),
  lock: () => piano(50, 0, 0.3, 0.5),
  drop: () => (piano(45, 0, 0.45, 0.6), piano(57, 0.03, 0.2, 0.4)),
  clear: (n) => {
    if (!AC) return;
    const t = AC.currentTime,
      run = [74, 78, 81, 85, 86, 90, 93, 98];
    for (let i = 0; i < 2 + n * 2; i++) piano(run[i], t + i * 0.06, 0.4, 0.8);
  },
  over: () => {
    if (!AC) return;
    const t = AC.currentTime;
    [74, 69, 66, 62, 57, 50].forEach((m, i) => piano(m, t + i * 0.16, 0.4, 1.4));
  },
  start: () => {
    if (!AC) return;
    const t = AC.currentTime;
    [62, 66, 69, 74].forEach((m, i) => piano(m, t + i * 0.08, 0.35, 1));
  },
};
const play = (k, ...a) => AC && sfx[k](...a);

/* ---------- game state ---------- */
let game = null;
let ui = null;
let raf = 0,
  lastT = 0;

function bag() {
  const b = Object.keys(SHAPES);
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function newGame() {
  game = {
    board: Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
    queue: [...bag(), ...bag()],
    piece: null,
    score: 0,
    lines: 0,
    level: 1,
    acc: 0,
    lockT: 0,
    over: false,
    paused: false,
    flash: [], // rows being cleared, with time left
    best: +(localStorage.getItem('meso-stack-best') || 0),
  };
  spawn();
  updateHud();
}

function spawn() {
  if (game.queue.length < 7) game.queue.push(...bag());
  const k = game.queue.shift();
  game.piece = { k, cells: SHAPES[k].map((c) => [...c]), x: 3, y: k === 'I' ? -1 : 0 };
  if (collides(game.piece.cells, game.piece.x, game.piece.y)) gameOver();
  drawNext();
}

function gameOver() {
  if (game.over) return;
  game.over = true;
  game.best = Math.max(game.best, game.score);
  try {
    localStorage.setItem('meso-stack-best', game.best);
  } catch {}
  play('over');
  showOver(true);
  updateHud();
}

function collides(cells, px, py) {
  return cells.some(([x, y]) => {
    const cx = px + x,
      cy = py + y;
    return cx < 0 || cx >= COLS || cy >= ROWS || (cy >= 0 && game.board[cy][cx]);
  });
}

function move(dx) {
  const p = game.piece;
  if (!collides(p.cells, p.x + dx, p.y)) {
    p.x += dx;
    game.lockT = 0;
    play('move');
    return true;
  }
  return false;
}

function turn(dir = 1) {
  const p = game.piece;
  if (p.k === 'O') return;
  const r = rotate(p.cells, BOX[p.k], dir);
  // simple wall kicks: try in place, then nudge sideways, then up
  for (const [kx, ky] of [
    [0, 0],
    [-1, 0],
    [1, 0],
    [-2, 0],
    [2, 0],
    [0, -1],
  ]) {
    if (!collides(r, p.x + kx, p.y + ky)) {
      p.cells = r;
      p.x += kx;
      p.y += ky;
      game.lockT = 0;
      play('turn');
      return;
    }
  }
}

function soft() {
  const p = game.piece;
  if (!collides(p.cells, p.x, p.y + 1)) {
    p.y++;
    game.score += 1;
    game.acc = 0;
    updateHud();
    return true;
  }
  return false;
}

function hard() {
  const p = game.piece;
  let n = 0;
  while (!collides(p.cells, p.x, p.y + 1)) {
    p.y++;
    n++;
  }
  game.score += n * 2;
  play('drop');
  lock();
}

function lock() {
  const p = game.piece;
  let above = false;
  p.cells.forEach(([x, y]) => {
    const cy = p.y + y;
    if (cy < 0) above = true;
    else game.board[cy][p.x + x] = COLOR[p.k];
  });
  if (above) {
    game.piece = null;
    return gameOver();
  }
  const full = [];
  game.board.forEach((row, y) => row.every(Boolean) && full.push(y));
  if (full.length) {
    game.flash = full.map((y) => ({ y, t: 260 }));
    game.lines += full.length;
    game.score += [0, 100, 300, 500, 800][full.length] * game.level;
    game.level = 1 + Math.floor(game.lines / 10);
    play('clear', full.length);
    if (ui) ui.root.classList.toggle('tet-boom', full.length >= 4);
  } else play('lock');
  game.piece = null;
  game.lockT = 0;
  updateHud();
  if (!full.length) spawn();
}

function step_(dt) {
  if (!game || game.over || game.paused) return;
  if (game.flash.length) {
    game.flash.forEach((f) => (f.t -= dt));
    if (game.flash[0].t <= 0) {
      const ys = game.flash.map((f) => f.y);
      game.board = game.board.filter((_, y) => !ys.includes(y));
      while (game.board.length < ROWS) game.board.unshift(Array(COLS).fill(null));
      game.flash = [];
      spawn();
    }
    return;
  }
  if (!game.piece) return;
  const speed = Math.max(70, 820 - (game.level - 1) * 75);
  game.acc += dt;
  const p = game.piece;
  const grounded = collides(p.cells, p.x, p.y + 1);
  if (grounded) {
    game.lockT += dt;
    if (game.lockT > 450) lock();
  } else if (game.acc >= speed) {
    game.acc = 0;
    p.y++;
  }
}

/* ---------- drawing ---------- */
let cell = 24;

function block(ctx, x, y, s, color, alpha = 1) {
  const g = Math.max(1, Math.round(s * 0.08));
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x + g, y + g, s - g * 2, s - g * 2);
  // the MESO module: a lit top edge and a quiet inner square
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + g, y + g, s - g * 2, Math.max(1, g));
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  const k = Math.round(s * 0.32);
  ctx.fillRect(x + k, y + k, s - k * 2, s - k * 2);
  ctx.globalAlpha = 1;
}

function draw() {
  const { cv, ctx } = ui;
  const W = cv.width,
    H = cv.height,
    dpr = cv._dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const css = getComputedStyle(ui.root);
  const line = css.getPropertyValue('--line').trim() || 'rgba(255,255,255,.12)';
  // the site's grid, faint
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.55;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * cell + 0.5, 0);
    ctx.lineTo(x * cell + 0.5, ROWS * cell);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * cell + 0.5);
    ctx.lineTo(COLS * cell, y * cell + 0.5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (!game) return;
  const flashing = new Set(game.flash.map((f) => f.y));
  game.board.forEach((row, y) =>
    row.forEach((c, x) => {
      if (!c) return;
      if (flashing.has(y)) {
        const f = game.flash[0].t / 260;
        block(ctx, x * cell, y * cell, cell, f % 0.2 > 0.1 ? '#ffffff' : c, 0.4 + f * 0.6);
      } else block(ctx, x * cell, y * cell, cell, c);
    }),
  );
  const p = game.piece;
  if (p) {
    // ghost: where it will land
    let gy = p.y;
    while (!collides(p.cells, p.x, gy + 1)) gy++;
    ctx.strokeStyle = COLOR[p.k];
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.5;
    p.cells.forEach(([x, y]) => {
      if (gy + y >= 0) ctx.strokeRect((p.x + x) * cell + 3, (gy + y) * cell + 3, cell - 6, cell - 6);
    });
    ctx.globalAlpha = 1;
    p.cells.forEach(([x, y]) => {
      if (p.y + y >= 0) block(ctx, (p.x + x) * cell, (p.y + y) * cell, cell, COLOR[p.k]);
    });
  }
}

function drawNext() {
  if (!ui || !game) return;
  const { nx, nctx } = ui;
  const k = game.queue[0],
    s = Math.floor(nx.width / nx._dpr / 4.5);
  nctx.setTransform(1, 0, 0, 1, 0, 0);
  nctx.clearRect(0, 0, nx.width, nx.height);
  nctx.setTransform(nx._dpr, 0, 0, nx._dpr, 0, 0);
  const cells = SHAPES[k];
  const minX = Math.min(...cells.map((c) => c[0])),
    maxX = Math.max(...cells.map((c) => c[0])),
    minY = Math.min(...cells.map((c) => c[1])),
    maxY = Math.max(...cells.map((c) => c[1]));
  const w = (maxX - minX + 1) * s,
    h = (maxY - minY + 1) * s;
  const ox = (nx.width / nx._dpr - w) / 2,
    oy = (nx.height / nx._dpr - h) / 2;
  cells.forEach(([x, y]) => block(nctx, ox + (x - minX) * s, oy + (y - minY) * s, s, COLOR[k]));
}

function updateHud() {
  if (!ui || !game) return;
  ui.score.textContent = game.score.toLocaleString('en-IN');
  ui.lines.textContent = game.lines;
  ui.level.textContent = game.level;
  ui.best.textContent = Math.max(game.best, game.score).toLocaleString('en-IN');
}

function size() {
  if (!ui) return;
  const main = ui.main.getBoundingClientRect();
  const narrow = innerWidth <= 560; // stats sit above the board
  const sideH = narrow ? ui.root.querySelector('.tet-side').offsetHeight + 8 : 0;
  const availW = Math.min(main.width - (narrow ? 0 : 150) - 12, 460);
  const availH = main.height - sideH - 12;
  cell = Math.max(12, Math.floor(Math.min(availW / COLS, availH / ROWS)));
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const { cv, nx } = ui;
  cv._dpr = dpr;
  cv.width = COLS * cell * dpr;
  cv.height = ROWS * cell * dpr;
  cv.style.width = COLS * cell + 'px';
  cv.style.height = ROWS * cell + 'px';
  nx._dpr = dpr;
  const ns = innerWidth < 560 ? 52 : 96;
  nx.width = ns * dpr;
  nx.height = ns * 0.75 * dpr;
  nx.style.width = ns + 'px';
  nx.style.height = ns * 0.75 + 'px';
  drawNext();
}

function loop(t) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(64, t - (lastT || t));
  lastT = t;
  step_(dt);
  draw();
}

/* ---------- overlay ---------- */
function build() {
  const root = document.createElement('div');
  root.className = 'tet';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'MESO Stack, a hidden game');
  root.innerHTML = `
    <div class="tet-in">
      <header class="tet-top">
        <div class="tet-title"><span class="tet-dot"></span><b>MESO</b> Stack<small>You found the hidden game.</small></div>
        <div class="tet-tools">
          <button type="button" class="tet-ic" data-t="music" aria-pressed="true" aria-label="Piano on or off" title="Piano">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/></svg>
          </button>
          <button type="button" class="tet-ic" data-t="pause" aria-label="Pause" title="Pause (P)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
          </button>
          <button type="button" class="tet-ic tet-x" data-t="close" aria-label="Close the game and go back to the site" title="Back to the site (Esc)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
          </button>
        </div>
      </header>
      <div class="tet-main">
        <div class="tet-board"><canvas class="tet-cv" aria-label="Game board"></canvas>
          <div class="tet-msg" hidden><b></b><p></p><button type="button" class="tet-go" data-t="again">Play again</button></div>
        </div>
        <aside class="tet-side">
          <div class="tet-card"><span>Next</span><canvas class="tet-nx"></canvas></div>
          <div class="tet-card"><span>Score</span><b data-h="score">0</b></div>
          <div class="tet-card"><span>Rows</span><b data-h="lines">0</b></div>
          <div class="tet-card"><span>Level</span><b data-h="level">1</b></div>
          <div class="tet-card tet-best"><span>Best</span><b data-h="best">0</b></div>
          <p class="tet-help">Arrows move · Up turns · Space drops · P pauses · Esc leaves</p>
        </aside>
      </div>
      <div class="tet-pad" aria-label="Controls">
        <button type="button" data-k="left" aria-label="Move left"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" data-k="turn" aria-label="Turn"><svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.05-4.95M19 4v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" data-k="down" aria-label="Move down"><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" data-k="drop" aria-label="Drop"><svg viewBox="0 0 24 24"><path d="M6 6l6 6 6-6M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" data-k="right" aria-label="Move right"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
    </div>`;
  document.body.appendChild(root);
  const q = (s) => root.querySelector(s);
  ui = {
    root,
    main: q('.tet-main'),
    cv: q('.tet-cv'),
    nx: q('.tet-nx'),
    msg: q('.tet-msg'),
    score: q('[data-h=score]'),
    lines: q('[data-h=lines]'),
    level: q('[data-h=level]'),
    best: q('[data-h=best]'),
  };
  ui.ctx = ui.cv.getContext('2d');
  // fit the board whenever its space changes (open, rotate, address bar)
  let lastBox = '';
  new ResizeObserver(() => {
    const r = ui.main.getBoundingClientRect(),
      k = Math.round(r.width) + 'x' + Math.round(r.height);
    if (k !== lastBox && r.height > 0) {
      lastBox = k;
      size();
    }
  }).observe(ui.main);
  ui.nctx = ui.nx.getContext('2d');

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    const t = b.dataset.t;
    if (t === 'close') close();
    else if (t === 'pause') setPause(!game.paused);
    else if (t === 'again') {
      showOver(false);
      newGame();
      play('start');
    } else if (t === 'music') {
      musicOn = !musicOn;
      b.setAttribute('aria-pressed', musicOn);
      b.classList.toggle('off', !musicOn);
      if (out) out.gain.setTargetAtTime(musicOn ? 0.9 : 0, AC.currentTime, 0.08);
    }
  });

  // on-screen buttons: press and hold repeats, like a real pad
  let rep = 0;
  const act = (k) => {
    if (!game || game.over || game.paused || !game.piece) return;
    if (k === 'left') move(-1);
    else if (k === 'right') move(1);
    else if (k === 'turn') turn(1);
    else if (k === 'down') soft();
    else if (k === 'drop') hard();
  };
  root.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      resume();
      act(k);
      clearInterval(rep);
      if (k === 'left' || k === 'right' || k === 'down') {
        const t0 = setTimeout(() => (rep = setInterval(() => act(k), 55)), 200);
        rep = t0;
      }
    });
    const stop = () => {
      clearTimeout(rep);
      clearInterval(rep);
    };
    b.addEventListener('pointerup', stop);
    b.addEventListener('pointerleave', stop);
    b.addEventListener('pointercancel', stop);
  });

  // gestures on the board
  let sx = 0,
    sy = 0,
    st = 0,
    lx = 0,
    ly = 0,
    moved = false,
    dropped = false;
  ui.cv.addEventListener('pointerdown', (e) => {
    resume();
    sx = lx = e.clientX;
    sy = ly = e.clientY;
    st = performance.now();
    moved = dropped = false;
    ui.cv.setPointerCapture(e.pointerId);
  });
  ui.cv.addEventListener('pointermove', (e) => {
    if (!st || !game || game.over || game.paused || !game.piece) return;
    while (e.clientX - lx > cell) {
      move(1);
      lx += cell;
      moved = true;
    }
    while (lx - e.clientX > cell) {
      move(-1);
      lx -= cell;
      moved = true;
    }
    while (e.clientY - ly > cell) {
      soft();
      ly += cell;
      moved = true;
    }
  });
  ui.cv.addEventListener('pointerup', (e) => {
    if (!st) return;
    const dt = performance.now() - st,
      dy = e.clientY - sy,
      dx = e.clientX - sx;
    st = 0;
    if (!game || game.over || game.paused || !game.piece) return;
    if (!dropped && dy > cell * 2 && dt < 260 && Math.abs(dy) > Math.abs(dx) * 1.5) {
      dropped = true;
      hard(); // a quick flick down
    } else if (!moved && dt < 300 && Math.hypot(dx, dy) < 12) turn(1);
  });
}

function onKey(e) {
  if (!ui || !ui.root.classList.contains('in')) return;
  const k = e.key;
  if (k === 'Escape') return close();
  if (k === 'p' || k === 'P') return setPause(!game.paused);
  if (!game || game.over || game.paused || !game.piece) return;
  const map = {
    ArrowLeft: () => move(-1),
    a: () => move(-1),
    ArrowRight: () => move(1),
    d: () => move(1),
    ArrowUp: () => turn(1),
    x: () => turn(1),
    w: () => turn(1),
    z: () => turn(-1),
    ArrowDown: () => soft(),
    s: () => soft(),
    ' ': () => hard(),
    Enter: () => hard(),
  };
  const f = map[k] || map[k.toLowerCase?.()];
  if (f) {
    e.preventDefault();
    resume();
    f();
  }
}

function setPause(p) {
  if (!game || game.over) return;
  game.paused = p;
  const b = ui.root.querySelector('[data-t=pause]');
  b.classList.toggle('on', p);
  b.setAttribute('aria-label', p ? 'Resume' : 'Pause');
  if (p) {
    ui.msg.hidden = false;
    ui.msg.querySelector('b').textContent = 'Paused';
    ui.msg.querySelector('p').textContent = 'Take your time. The blocks will wait.';
    const go = ui.msg.querySelector('.tet-go');
    go.textContent = 'Resume';
    go.dataset.t = 'pause';
  } else {
    ui.msg.hidden = true;
  }
}

function showOver(on) {
  if (!ui) return;
  ui.msg.hidden = !on;
  if (!on) return;
  ui.msg.querySelector('b').textContent = 'Stacked to the ceiling';
  ui.msg.querySelector('p').textContent =
    `${game.score.toLocaleString('en-IN')} points, ${game.lines} rows. We build higher for a living.`;
  const go = ui.msg.querySelector('.tet-go');
  go.textContent = 'Play again';
  go.dataset.t = 'again';
}

function resume() {
  if (AC && AC.state !== 'running') AC.resume();
}

let lastFocus = null;
export function openStack() {
  if (ui && ui.root.classList.contains('in')) return;
  lastFocus = document.activeElement;
  if (!ui) build();
  audioInit();
  resume();
  duck(true);
  state.lenis?.stop();
  document.documentElement.classList.add('tet-open');
  ui.root.classList.add('show');
  requestAnimationFrame(() => {
    size();
    ui.root.classList.add('in');
  });
  newGame();
  showOver(false);
  lastT = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
  clearInterval(timer);
  step = 0;
  nextNote = 0;
  timer = setInterval(schedule, 40);
  setTimeout(() => play('start'), 500);
  setTimeout(() => ui.root.querySelector('.tet-x').focus({ preventScroll: true }), 700);
}

export function close() {
  if (!ui) return;
  ui.root.classList.remove('in');
  clearInterval(timer);
  if (out) out.gain.setTargetAtTime(0, AC.currentTime, 0.15);
  setTimeout(() => {
    ui.root.classList.remove('show');
    cancelAnimationFrame(raf);
    game = null;
    if (AC) AC.suspend();
    if (out) out.gain.value = musicOn ? 0.9 : 0;
  }, 650);
  document.documentElement.classList.remove('tet-open');
  state.lenis?.start();
  duck(false);
  lastFocus?.focus?.({ preventScroll: true });
}

/** Watch for four quick taps anywhere on the page. */
export function initStack() {
  let taps = [];
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!state.entered) return;
      if (ui && ui.root.classList.contains('show')) return;
      // places where quick tapping already means something
      if (
        e.target.closest?.(
          'input, textarea, select, [contenteditable], .play-stage, .pad, .pet-wrap, .mascot, .brief, .sheet, .page.open, .page.show, .chat, .ev-chips, .ev-row, .ins-row, .ins-nav, .crew, .places, .pl-card',
        )
      )
        return (taps = []);
      const now = performance.now();
      const last = taps[taps.length - 1];
      if (last && (now - last.t > TAP_GAP || Math.hypot(e.clientX - last.x, e.clientY - last.y) > 140)) taps = [];
      taps.push({ t: now, x: e.clientX, y: e.clientY });
      if (taps.length >= TAPS) {
        taps = [];
        openStack();
      }
    },
    { capture: true, passive: true },
  );
  addEventListener('keydown', onKey);
  addEventListener('resize', () => ui?.root.classList.contains('show') && size());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game && !game.over && ui?.root.classList.contains('in')) setPause(true);
  });
}
