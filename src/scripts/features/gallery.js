/**
 * Featured work as a 3D arc of large photographs. Vertical scroll through
 * #work moves along the arc: the front photo is full size and faces you,
 * neighbours step back and turn away like panels on a stand, so several
 * projects are visible at once. The first time a photo comes near the front
 * it resolves from a grid of MESO blocks (.tiles), echoing the mark.
 */
import { $, $$, cl, lerp, siteData } from '../core/util.js';

let slides = [],
  centers = [],
  front = -1;

function layout() {
  const w = slides.map((s) => s.offsetWidth);
  centers = [0];
  for (let i = 1; i < slides.length; i++) centers[i] = centers[i - 1] + ((w[i - 1] + w[i]) / 2) * 0.74;
}

export function initGallery() {
  const ring = $('#ring');
  if (!ring) return;
  slides = $$('.slide', ring);
  for (const s of slides) {
    s.querySelector('.tiles').innerHTML = Array.from(
      { length: 40 },
      () => `<i style="--t:${(Math.random() * 0.7).toFixed(2)}s"></i>`,
    ).join('');
  }
  layout();
  addEventListener('resize', layout);
}

export function updateGallery(vh) {
  if (!slides.length) return;
  const wk = $('#work'),
    r = wk.getBoundingClientRect();
  if (r.top >= vh || r.bottom <= 0) return;
  const p = cl(-r.top / (wk.offsetHeight - vh));
  const n = slides.length,
    pos = p * (n - 1),
    a = Math.floor(pos),
    x0 = lerp(centers[a], centers[Math.min(a + 1, n - 1)], pos - a);

  slides.forEach((s, i) => {
    const d = i - pos,
      ad = Math.abs(d);
    if (ad > 3.2) {
      s.style.visibility = 'hidden';
      return;
    }
    s.style.visibility = '';
    const rot = cl(-d * 34, -58, 58);
    s.style.transform = `translateX(${(centers[i] - x0).toFixed(1)}px) translateZ(${(-Math.min(ad, 3) * 240).toFixed(1)}px) rotateY(${rot.toFixed(2)}deg)`;
    s.style.zIndex = String(10 - Math.round(ad));
    s.style.filter = ad < 0.5 ? '' : `brightness(${(1 - Math.min(ad, 3) * 0.13).toFixed(2)})`;
    s.style.pointerEvents = ad < 0.5 ? 'auto' : 'none';
    s.tabIndex = ad < 0.5 ? 0 : -1;
    if (ad < 1.3) s.classList.add('seen');
  });
  $('#wbar').style.transform = `scaleX(${p})`;

  const f = Math.round(pos);
  if (f === front) return;
  front = f;
  const pr = siteData.projects.find((x) => x.id === slides[f].dataset.k);
  $('#wIdx').textContent = `${String(f + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
  if (pr) {
    $('#wName').textContent = pr.name;
    $('#wType').textContent = pr.type;
  }
}
