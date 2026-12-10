/**
 * Awards: the big pixel trophy builds itself when it scrolls in, shines,
 * and throws pixel confetti when tapped. Award plaques tilt in 3D towards the
 * cursor with a light that follows it.
 */
import { $, $$, reducedMotion, lite } from '../core/util.js';
import { blip } from './audio.js';

const COLORS = ['#f1582d', '#ff8a5f', '#ffd76a', '#ffffff', '#ffb347'];

function confetti(host, n = 40) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.className = 'cf';
    const a = Math.random() * Math.PI * 2,
      v = 80 + Math.random() * 180;
    s.style.cssText = `--x:${(Math.cos(a) * v).toFixed(0)}px;--y:${(Math.sin(a) * v - 120).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--s:${4 + Math.random() * 7}px;background:${COLORS[i % COLORS.length]};animation-delay:${(Math.random() * 0.1).toFixed(2)}s`;
    host.append(s);
    setTimeout(() => s.parentNode && s.parentNode.removeChild(s), 1600);
  }
}

export function initAwards() {
  const t = $('#trophy');
  if (t) {
    new IntersectionObserver(
      ([e], o) => {
        if (e.isIntersecting) {
          t.classList.add('go');
          o.disconnect();
          setTimeout(() => confetti(t, lite ? 16 : 30), 1500);
          // a little celebration on a loop
          setInterval(() => {
            if (document.hidden) return;
            t.classList.remove('cheer');
            void t.offsetWidth;
            t.classList.add('cheer');
            if (!lite) confetti(t, 12);
          }, 7000);
        }
      },
      { threshold: 0.4 },
    ).observe(t);
    let n = 0;
    t.addEventListener('click', () => {
      t.classList.remove('cheer');
      void t.offsetWidth;
      t.classList.add('cheer');
      confetti(t, lite ? 24 : 48);
      const w = $('.woo');
      if (w) {
        w.classList.remove('in');
        void w.offsetWidth;
        w.classList.add('in');
      }
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.6, 0.04), i * 90));
      const tap = $('.aw-tap');
      const lines = [
        'Woohoo! Gold after gold.',
        'Again! Again!',
        'Okay, now we’re blushing.',
        'One more for luck.',
        'Your project could be the next one.',
      ];
      if (tap) tap.textContent = lines[n++ % lines.length];
    });
  }
  if (reducedMotion) return;
  $$('.aw').forEach((a) => {
    a.addEventListener('pointermove', (e) => {
      const r = a.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height;
      a.style.setProperty('--rx', `${((0.5 - y) * 14).toFixed(1)}deg`);
      a.style.setProperty('--ry', `${((x - 0.5) * 16).toFixed(1)}deg`);
      a.style.setProperty('--lx', `${(x * 100).toFixed(0)}%`);
      a.style.setProperty('--ly', `${(y * 100).toFixed(0)}%`);
    });
    a.addEventListener('pointerleave', () => {
      a.style.setProperty('--rx', '0deg');
      a.style.setProperty('--ry', '0deg');
    });
    a.addEventListener('pointerenter', () => blip(880 + Math.random() * 300, 0.3, 0.02));
  });
}
