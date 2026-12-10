/**
 * Every section number has its own little pixel logo. Tap it and its blocks
 * burst apart and snap back together, with a note and a word; it keeps a
 * gentle loop going on its own.
 */
import { $$ } from '../core/util.js';
import { blip } from './audio.js';

const WORDS = ['Boop!', 'Hey!', 'Again?', 'Wheee!', 'Ta-da!', 'Pixels!', 'Hehe', 'Snap!'];

export function initLblIcons() {
  let w = 0;
  $$('.lbl-ic').forEach((b, k) => {
    const rects = [...b.querySelectorAll('rect')];
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      rects.forEach((r) => {
        const a = Math.random() * Math.PI * 2,
          d = 4 + Math.random() * 10;
        r.style.transition = 'transform 0.25s ease-out, opacity 0.25s';
        r.style.transform = `translate(${(Math.cos(a) * d).toFixed(1)}px, ${(Math.sin(a) * d).toFixed(1)}px) rotate(${(Math.random() * 180 - 90).toFixed(0)}deg)`;
        r.style.opacity = '0.6';
      });
      setTimeout(
        () =>
          rects.forEach((r, i) => {
            r.style.transition = `transform 0.6s cubic-bezier(0.3, 1.6, 0.5, 1) ${i * 8}ms, opacity 0.4s`;
            r.style.transform = '';
            r.style.opacity = '';
          }),
        280,
      );
      const s = document.createElement('i');
      s.className = 'lbl-say';
      s.textContent = WORDS[w++ % WORDS.length];
      b.append(s);
      setTimeout(() => s.parentNode && s.parentNode.removeChild(s), 1100);
      [523, 784].forEach((f, i) => setTimeout(() => blip(f + k * 20, 0.4, 0.03), i * 90));
    });
  });
}
