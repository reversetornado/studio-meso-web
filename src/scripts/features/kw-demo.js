/**
 * "What design gives back": each outcome is clickable and opens a small
 * looping pixel demo of how design earns it.
 *  0 visibility: visitors stream down an aisle, heads turn to the lit stand
 *  1 footfall:   people walk in through an open front, a counter ticks up
 *  2 recall:     a moment flashes, then lives on in a thought bubble
 *  3 loyalty:    a visitor leaves and keeps coming back, hearts stack up
 *  4 revenue:    attention turns into bars that grow
 */
import { $, siteData, reducedMotion } from '../core/util.js';
import { blip } from './audio.js';

const OR = '#f1582d',
  Y = '#ffd76a';

export function initKwDemo() {
  const box = $('#kwDemo');
  if (!box) return;
  const cv = $('#kwCv'),
    x = cv.getContext('2d');
  const W = cv.width,
    H = cv.height;
  let k = -1,
    t = 0,
    run = false,
    last = 0;
  const ink = () => (document.documentElement.dataset.theme === 'light' ? '#2a1b16' : '#fff3ec');
  const sq = (px, py, s, c, a = 1) => {
    x.globalAlpha = a;
    x.fillStyle = c;
    x.fillRect(Math.round(px), Math.round(py), s, s);
  };
  const people = Array.from({ length: 14 }, (_, i) => ({ o: i / 14, lane: i % 3 }));

  const DEMOS = [
    // visibility
    () => {
      const sx = W * 0.62;
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 8; j++) sq(sx + i * 9, 40 + j * 9, 8, OR, 0.5 + 0.5 * Math.abs(Math.sin(t * 2 + i + j)));
      sq(sx + 18, 20, 18, Y, 0.8);
      x.globalAlpha = 0.12 + 0.08 * Math.sin(t * 3);
      x.fillStyle = Y;
      x.beginPath();
      x.moveTo(sx + 27, 30);
      x.lineTo(sx - 60, H);
      x.lineTo(sx + 110, H);
      x.fill();
      people.forEach((p) => {
        const px = ((p.o + t * 0.06) % 1) * W * 0.55;
        const py = 120 + p.lane * 22;
        sq(px, py, 8, ink(), 0.8);
        // heads turn: a little orange eye-line towards the stand
        if (px > W * 0.2) sq(px + 8, py + 2, 3, OR);
      });
    },
    // footfall
    () => {
      const dx = W * 0.5;
      for (let j = 0; j < 9; j++) {
        sq(dx - 70, 30 + j * 16, 10, OR, 0.8);
        sq(dx + 60, 30 + j * 16, 10, OR, 0.8);
      }
      for (let i = 0; i < 14; i++) sq(dx - 70 + i * 10, 30, 10, OR);
      let n = 0;
      people.forEach((p) => {
        const q = (p.o + t * 0.12) % 1;
        const px = q < 0.5 ? (q / 0.5) * (dx - 4) : dx - 4 + Math.sin(q * 20 + p.lane) * 30;
        const py = q < 0.5 ? H - 20 - p.lane * 14 : 60 + ((q - 0.5) / 0.5) * 100;
        if (q > 0.5) n++;
        sq(px, py, 8, ink(), q > 0.92 ? (1 - q) / 0.08 : 0.85);
      });
      x.globalAlpha = 1;
      x.fillStyle = OR;
      x.font = '700 22px ui-monospace, monospace';
      x.fillText(`+${n * 3 + (Math.floor(t * 4) % 3)}`, 14, 34);
      x.font = '12px ui-monospace, monospace';
      x.fillText('walk-ins', 14, 50);
    },
    // recall
    () => {
      const c = (t * 0.5) % 2;
      const cx = W * 0.3,
        cy = 110;
      // the moment: a burst of the mark
      const a = c < 1 ? Math.sin(c * Math.PI) : 0.25;
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++)
          if ((i + j) % 2 === 0 || i === 2 || j === 2) sq(cx - 30 + i * 12, cy - 30 + j * 12, 11, OR, a);
      // the memory, later
      const b = c >= 1 ? Math.sin((c - 1) * Math.PI) : 0;
      sq(W * 0.68, 140, 10, ink(), 0.9);
      sq(W * 0.68, 152, 10, ink(), 0.9);
      [
        [0.73, 120, 5],
        [0.76, 100, 7],
      ].forEach(([fx, fy, s]) => sq(W * fx, fy, s, ink(), b));
      x.globalAlpha = b;
      x.strokeStyle = ink();
      x.lineWidth = 2;
      x.strokeRect(W * 0.72, 30, 80, 56);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          if ((i + j) % 2 === 0 || i === 1) sq(W * 0.72 + 22 + i * 12, 40 + j * 12, 11, OR, b);
    },
    // loyalty
    () => {
      const shop = W * 0.72;
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 7; j++) if (j === 0 || i === 0 || i === 6) sq(shop + i * 10, 50 + j * 14, 9, OR, 0.8);
      const q = (t * 0.35) % 1;
      const px = q < 0.5 ? 20 + (q / 0.5) * (shop + 20) : shop + 20 - ((q - 0.5) / 0.5) * (shop + 0);
      sq(px, 130, 10, ink());
      const visits = Math.floor(t * 0.35) % 6;
      for (let v = 0; v <= visits; v++) {
        sq(20 + v * 22, 26, 6, '#ff4d6d');
        sq(28 + v * 22, 26, 6, '#ff4d6d');
        sq(20 + v * 22, 32, 14, '#ff4d6d');
        sq(24 + v * 22, 38, 6, '#ff4d6d');
      }
      x.globalAlpha = 1;
      x.fillStyle = ink();
      x.font = '12px ui-monospace, monospace';
      x.fillText(`visit ${visits + 1}`, 20, 62);
    },
    // revenue
    () => {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const h = Math.min(1, (t * 0.5 - i * 0.12) % 3) * (30 + i * i * 2.6);
        const hh = Math.max(0, h);
        for (let j = 0; j < hh; j += 10)
          sq(30 + i * 44, H - 20 - j - 10, 30, i === n - 1 ? OR : ink(), i === n - 1 ? 1 : 0.35 + i * 0.08);
      }
      x.globalAlpha = 1;
      x.fillStyle = Y;
      const gx = 30 + 6 * 44 + 10,
        gy = 30;
      sq(gx, gy, 10, Y);
      sq(gx - 10, gy + 10, 10, Y);
      sq(gx + 10, gy + 10, 10, Y);
    },
  ];

  const frame = (now) => {
    if (!run) return;
    requestAnimationFrame(frame);
    t += Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    x.clearRect(0, 0, W, H);
    DEMOS[k]?.();
    x.globalAlpha = 1;
  };
  const open = (i) => {
    const o = (siteData.outcomes || [])[i];
    if (!o) return;
    k = i;
    t = 0;
    $('#kwT').textContent = o.title;
    $('#kwP').textContent = o.demo || o.text;
    box.hidden = false;
    $('#close')?.classList.add('demo');
    box.classList.remove('in');
    void box.offsetWidth;
    box.classList.add('in');
    document.querySelectorAll('#kw li').forEach((li, j) => li.classList.toggle('pick', j === i));
    blip(660 + i * 60, 0.6, 0.04);
    if (!run) {
      run = !reducedMotion;
      last = performance.now();
      if (run) requestAnimationFrame(frame);
      else DEMOS[k]();
    }
  };
  const close = () => {
    box.hidden = true;
    $('#close')?.classList.remove('demo');
    run = false;
    document.querySelectorAll('#kw li').forEach((li) => li.classList.remove('pick'));
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.kw-b');
    if (b) return open(+b.dataset.kw);
    if (e.target.closest('.kw-x')) return close();
  });
  // leaving the finale closes it
  addEventListener('scroll', () => !box.hidden && +getComputedStyle($('#close')).opacity < 0.5 && close(), {
    passive: true,
  });
}
