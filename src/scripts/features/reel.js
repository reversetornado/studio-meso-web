/** Horizontal project reel driven by vertical scroll through #work. */
import { $, cl } from '../core/util.js';

export function updateReel(vh) {
  const wk = $('#work'),
    r = wk.getBoundingClientRect();
  if (r.top >= vh || r.bottom <= 0) return;
  const p = cl(-r.top / (wk.offsetHeight - vh)),
    reel = $('#reel');
  const last = reel.lastElementChild;
  const span = Math.max(
    0,
    last.offsetLeft + last.offsetWidth + parseFloat(getComputedStyle(reel).paddingLeft) - innerWidth,
  );
  reel.style.transform = `translate3d(${-span * p}px,0,0)`;
  $('#wbar').style.transform = `scaleX(${p})`;
  for (const c of reel.querySelectorAll('.card')) {
    const b = c.getBoundingClientRect();
    if (b.right < 0 || b.left > innerWidth) continue;
    const o = (b.left + b.width / 2 - innerWidth / 2) / innerWidth;
    c.querySelector('img').style.transform = `scale(1.14) translateX(${-o * 7}%)`;
  }
}
