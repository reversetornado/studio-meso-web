/**
 * Featured work: a 3D arc of photos turned by scroll, with the matching
 * discipline built in 3D beside it.
 *
 * Projects are grouped by discipline (render: featuredByDiscipline). While a
 * group's photos pass, its model assembles block by block; when the last
 * photo of the group leaves, the model clears and the next one starts. The
 * camera turns the same way for every model (scene/camera.js updateWorkCamera).
 *
 * updateGallery() returns the state main.js needs to render the 3D:
 *   { active, models: { [id]: { p, out, fade } }, u, group }
 */
import { $, $$, cl, lerp, sm, siteData } from '../core/util.js';
import { blip } from './audio.js';

let slides = [],
  centers = [],
  groups = [],
  front = -1,
  curGroup = -1;
const NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880];
const idle = { active: false };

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
  // consecutive slides with the same model form one group
  slides.forEach((s, i) => {
    const m = s.dataset.m;
    const g = groups.at(-1);
    if (g && g.model === m) g.b = i;
    else groups.push({ model: m, a: i, b: i });
  });
  layout();
  addEventListener('resize', layout);
}

function setDiscipline(gi) {
  const g = groups[gi];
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
  w.classList.remove('in');
  void w.offsetWidth;
  w.classList.add('in');
  blip(NOTES[di % NOTES.length], 1.1, 0.04, 'triangle');
}

export function updateGallery(vh) {
  if (!slides.length) return idle;
  const wk = $('#work'),
    r = wk.getBoundingClientRect();
  if (r.top >= vh || r.bottom <= 0) return idle;
  const span = wk.offsetHeight - vh;
  const n = slides.length,
    wide = innerWidth > 900 || (innerWidth > innerHeight && innerHeight < 600); // split view, as in main.js
  const raw = (-r.top / span) * (n - 0.3); // below 0 while the section scrolls in; past n-1 for the closing line
  const pos = cl(raw, 0, n - 1),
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
    // on wide screens the 3D model owns the left half: passed photos fade out
    s.style.opacity = wide && d < 0 ? cl(1 + d * 1.4).toFixed(2) : '';
    s.style.filter = ad < 0.5 ? '' : `brightness(${(1 - Math.min(ad, 3) * 0.13).toFixed(2)})`;
    s.style.pointerEvents = ad < 0.5 ? 'auto' : 'none';
    s.tabIndex = ad < 0.5 ? 0 : -1;
    if (ad < 1.3) s.classList.add('seen');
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

  // 3D: build the current group's model across its photos, then clear it
  const models = {};
  let gi = 0,
    u = 0;
  groups.forEach((g, i) => {
    const start = g.a - (i === 0 ? 1.2 : 0.7),
      end = g.b,
      len = end - start;
    const p = cl((raw - start) / len);
    const out = i === groups.length - 1 ? 0 : cl((raw - g.b) / 0.3);
    if (p > 0 && out < 1) models[g.model] = { p: Math.max(p, 0.001), out, fade: sm(cl(p * 4)) };
    if (raw >= start - 0.05) {
      gi = i;
      u = cl((raw - start) / (g.b + 0.3 - start));
    }
  });
  if (gi !== curGroup) {
    const first = curGroup < 0;
    curGroup = gi;
    if (!first || gi > 0) setDiscipline(gi);
  }
  // the 3D canvas is fixed; move it with the section while it enters and leaves
  const shift = r.top > 0 ? r.top : r.bottom < vh ? r.bottom - vh : 0;
  return { active: true, models, u, group: gi, enter: cl(1 - r.top / vh), shift };
}
