/**
 * Featured work: a 3D arc of photos turned by scroll (CSS transforms only).
 *
 * Projects are grouped by discipline (render: featuredByDiscipline); the
 * discipline panel, the large outline word and a line per project follow the
 * front photo. Work is skipped on frames where the scroll has not moved.
 */
import { $, $$, cl, lerp, siteData, lite, coarse } from '../core/util.js';
import { blip } from './audio.js';

let slides = [],
  centers = [],
  groups = [],
  front = -1,
  curGroup = -1,
  lastRaw = NaN;
const NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880];

/**
 * Fit the photos between the heading and the caption row, whatever the
 * screen size or orientation: the free band decides their height and centre.
 */
function fit() {
  const stage = document.querySelector('.ring-stage'),
    head = document.querySelector('.work-head'),
    foot = document.querySelector('.work-foot');
  if (!stage || !head || !foot) return;
  const h2 = head.querySelector('h2'),
    disc = document.getElementById('wdisc');
  const bottomOf = (el) => (el && el.offsetParent ? el.getBoundingClientRect().bottom : 0);
  const sr = stage.getBoundingClientRect();
  const top = Math.max(bottomOf(h2), disc && getComputedStyle(disc).display !== 'none' ? bottomOf(disc) : 0) - sr.top;
  const bottom = foot.getBoundingClientRect().top - sr.top;
  const free = bottom - top - 28;
  if (free < 120) return;
  stage.style.setProperty('--sh', `${Math.round(Math.min(free, 820))}px`);
  stage.style.setProperty('--rt', `${Math.round(top + 14 + free / 2)}px`);
}

function layout() {
  lastRaw = NaN; // force a redraw at the new size
  fit();
  const w = slides.map((s) => s.offsetWidth);
  centers = [0];
  for (let i = 1; i < slides.length; i++) centers[i] = centers[i - 1] + ((w[i - 1] + w[i]) / 2) * 0.74;
}

export function initGallery() {
  const ring = $('#ring');
  if (!ring) return;
  slides = $$('.slide', ring);
  for (const s of slides) {
    const t = s.querySelector('.tiles');
    if (t)
      t.innerHTML = Array.from(
        { length: lite ? 12 : 40 },
        () => `<i style="--t:${(Math.random() * 0.35).toFixed(2)}s"></i>`,
      ).join('');
  }
  // consecutive slides with the same model form one group
  slides.forEach((s, i) => {
    const m = s.dataset.m;
    const g = groups[groups.length - 1];
    if (g && g.model === m) g.b = i;
    else groups.push({ model: m, a: i, b: i });
  });
  layout();
  // phones fire resize when the browser bar slides in or out (scrolling back
  // up); only a width change needs a new layout
  let lw = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === lw && coarse) return;
    lw = innerWidth;
    layout();
  });
  addEventListener('orientationchange', () => setTimeout(layout, 300));
  document.fonts?.ready.then(layout);
  setTimeout(layout, 1200);
}

function setDiscipline(gi) {
  const g = groups[gi];
  if (g.model === 'you') return; // the invitation slide keeps the last discipline
  const ds = siteData.disciplines;
  const di = Math.max(
    0,
    ds.findIndex((d) => d.model === g.model),
  );
  const d = ds[di];
  $('#dnum').textContent = `${String(di + 1).padStart(2, '0')} / ${String(ds.length).padStart(2, '0')}`;
  $('#dtitle').textContent = d.title;
  $$('#dindex li').forEach((li) => li.classList.toggle('on', li.dataset.m === g.model));
  const w = $('#dword');
  w.textContent = d.short;
  fitWord(w);
  w.classList.remove('in');
  void w.offsetWidth;
  w.classList.add('in');
  blip(NOTES[di % NOTES.length], 1.1, 0.04, 'triangle');
}

/** Shrink the big outline word until it fits the screen (long words on phones). */
function fitWord(w) {
  w.style.fontSize = '';
  const room = innerWidth - w.getBoundingClientRect().left - 12;
  const wide = w.scrollWidth;
  if (wide > room && wide > 0) {
    const fs = parseFloat(getComputedStyle(w).fontSize);
    w.style.fontSize = Math.floor(fs * (room / wide) * 0.93) + 'px'; // room for the letter-spacing intro
  }
}

const refit = () => {
  const w = document.getElementById('dword');
  if (w) fitWord(w);
};
let rw = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === rw && coarse) return;
  rw = innerWidth;
  refit();
});
document.fonts?.ready.then(refit);
refit();

export function updateGallery(vh) {
  if (!slides.length) return;
  const wk = $('#work'),
    r = wk.getBoundingClientRect();
  // phones: the floating Top button and clock pill step aside over the carousel,
  // whose caption and "Open the library" button sit at the very bottom
  const inWork = r.top < vh * 0.5 && r.bottom > vh * 0.5;
  if (inWork !== updateGallery.inWork) {
    updateGallery.inWork = inWork;
    document.documentElement.classList.toggle('in-work', inWork);
  }
  if (r.top >= vh || r.bottom <= 0) return;
  const span = wk.offsetHeight - vh;
  const n = slides.length;
  const raw = (-r.top / span) * (n - 0.3); // below 0 while the section scrolls in; past n-1 for the closing line
  if (Math.abs(raw - lastRaw) < 0.0005) return;
  lastRaw = raw;
  const pos = cl(raw, 0, n - 1),
    a = Math.floor(pos),
    x0 = lerp(centers[a], centers[Math.min(a + 1, n - 1)], pos - a);

  slides.forEach((s, i) => {
    const d = i - pos,
      ad = Math.abs(d);
    // load (and decode) photos a few places ahead, so none arrives blank
    if (ad < 5 && !s._ld) {
      s._ld = true;
      const im = s.querySelector('img');
      if (im) {
        im.loading = 'eager';
        im.decode?.().catch(() => {});
      }
    }
    if (ad > 3.2) {
      if (!s._off) {
        s._off = true;
        s.style.visibility = 'hidden';
        s.classList.remove('on');
      }
      return;
    }
    if (s._off !== false) {
      s._off = false;
      s.style.visibility = '';
      // only the few photos on screen get their own GPU layers (photo and
      // dimming veil), so a scroll moves and dims them without repainting:
      // repainting the photos every frame was the stutter. Off-screen ones
      // cost no memory.
      s.classList.add('on');
    }
    const rot = cl(-d * 34, -58, 58);
    // phones: the same arc drawn flat (2D scale), far lighter for the GPU than
    // a 3D ring of large photos; desktop keeps the full 3D turn
    s.style.transform = lite
      ? `translateX(${((centers[i] - x0) * 0.82).toFixed(1)}px) scale(${(1 - Math.min(ad, 3) * 0.16).toFixed(3)})`
      : `translateX(${(centers[i] - x0).toFixed(1)}px) translateZ(${(-Math.min(ad, 3) * 240).toFixed(1)}px) rotateY(${rot.toFixed(2)}deg)`;
    s.style.zIndex = String(10 - Math.round(ad));
    // side photos dim through an overlay's opacity (cheap), not a CSS filter
    const dim = (Math.round(Math.min(ad, 3) * 0.13 * 50) / 50).toFixed(2);
    if (s._dim !== dim) {
      s._dim = dim;
      s.style.setProperty('--dim', dim);
    }
    s.style.pointerEvents = ad < 0.5 ? 'auto' : 'none';
    s.tabIndex = ad < 0.5 ? 0 : -1;
    if (ad < 2.6) s.classList.add('seen');
  });
  $('#wbar').style.transform = `scaleX(${cl(-r.top / span)})`;

  const f = Math.round(pos);
  if (f !== front) {
    front = f;
    const pr = siteData.projects.find((x) => x.id === slides[f].dataset.k);
    $('#wIdx').textContent = `${String(f + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
    if (pr) {
      $('#wName').textContent = pr.name;
      $('#wType').textContent = pr.type;
      $('#wInd').textContent = pr.industry || '';
    } else {
      $('#wName').textContent = 'Your project';
      $('#wType').textContent = 'Coming soon';
      $('#wInd').textContent = '';
    }
  }
  // one line per project; after the last photo, the closing line
  const q = $('#wQuote');
  const line =
    raw > n - 0.75 && q.dataset.closing
      ? q.dataset.closing
      : siteData.projects.find((x) => x.id === slides[f].dataset.k)?.line || '';
  if (q.dataset.now !== line) {
    q.dataset.now = line;
    q.classList.remove('in');
    void q.offsetWidth;
    q.textContent = line;
    q.classList.add('in');
  }

  // the discipline follows the front photo
  let gi = 0;
  groups.forEach((g, i) => {
    if (pos >= g.a - 0.5) gi = i;
  });
  if (gi !== curGroup) {
    const first = curGroup < 0;
    curGroup = gi;
    if (!first || gi > 0) setDiscipline(gi);
  }
}
