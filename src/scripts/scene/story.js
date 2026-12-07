/**
 * Scroll timeline for the 3D story. Converts scroll position into named
 * progress values and drives the overlay copy. Tune pacing here.
 *
 *   #hero  (340vh)   the MESO mark assembles from blocks (A), then bursts (burst)
 *   #build (1700vh)  0.02-0.27  pavilion assembles through the 4 process stages
 *                    0.27-0.88  discipline tour: each model dissolves into the next
 *                    0.88-1     closing keywords
 */
import { $, $$, cl, sm, eio, siteData } from '../core/util.js';
import { blip } from '../features/audio.js';

const STAGE_NOTES = [523.25, 587.33, 659.25, 783.99];
const KW_NOTES = [392, 493.88, 587.33, 783.99];

/** Discipline tour: model i assembles in [start, start+IN] and dissolves in [start+SLOT, start+SLOT+OUT]. */
const TOUR_START = 0.36,
  SLOT = 0.104,
  IN = 0.06,
  OUT = 0.05;
const PROCESS = [0.02, 0.27]; // pavilion assembly window
const CLOSE_AT = 0.88;

let stage = -1,
  disc = -1;

export function readTimeline(y, vh) {
  const hero = $('#hero'),
    build = $('#build');
  const heroEnd = hero.offsetHeight - vh;
  const hs = cl(y / heroEnd);
  const trStart = heroEnd - 0.35 * vh;
  const tr = cl((y - trStart) / (build.offsetTop - trStart));
  const bp = cl((y - build.offsetTop) / (build.offsetHeight - vh));

  const order = siteData.disciplines.map((d) => d.model);
  const a = cl((bp - PROCESS[0]) / (PROCESS[1] - PROCESS[0]));
  const models = {};
  order.forEach((id, i) => {
    if (i === 0) {
      models[id] = { p: a, out: cl((bp - TOUR_START) / OUT) };
    } else {
      const s = TOUR_START + (i - 1) * SLOT;
      const last = i === order.length - 1;
      models[id] = { p: cl((bp - s) / IN), out: last ? 0 : cl((bp - s - SLOT) / OUT) };
    }
  });
  // which discipline is on stage (0 = exhibitions, shown once the pavilion is lit)
  let di = -1;
  if (bp >= PROCESS[1] && bp < CLOSE_AT)
    di = bp < TOUR_START ? 0 : Math.min(order.length - 1, 1 + Math.floor((bp - TOUR_START) / SLOT));

  return {
    hs,
    tr,
    bp,
    a,
    models,
    di,
    A: cl((hs - 0.05) / 0.45),
    burst: sm(cl((hs - 0.82) / 0.18) * 0.55 + tr * 0.45),
    e: eio(tr),
    Lt: sm(cl((bp - 0.25) / 0.06)),
    tour: sm(cl((bp - PROCESS[1]) / 0.03)) * (1 - sm(cl((bp - CLOSE_AT + 0.02) / 0.03))),
    close: sm(cl((bp - CLOSE_AT) / 0.04)),
    past: y > build.offsetTop + build.offsetHeight,
  };
}

function swap(el, title, text, extra = '') {
  const d = document.createElement('div');
  d.className = 'swap';
  const h = document.createElement('h3');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  d.append(h, p);
  if (extra) d.insertAdjacentHTML('beforeend', extra);
  el.replaceChildren(d);
}

export function updateOverlays(T) {
  const { hs, tr, bp, a, close, tour, di } = T;
  const stages = siteData.stages,
    ds = siteData.disciplines;
  $('#hcopy').style.opacity = 1 - cl(hs * 6);
  const tg = $('#tag'),
    to = sm(cl((hs - 0.55) / 0.1)) * (1 - sm(cl((hs - 0.84) / 0.08)));
  tg.style.opacity = to;
  tg.style.transform = `translateY(${(1 - to) * 20}px)`;

  // process stages while the pavilion assembles
  const capO = cl(bp * 12) * (1 - sm(cl((bp - 0.25) / 0.03)));
  $('#cap').style.opacity = capO;
  $('#steps').style.opacity = capO;
  $('#pct').style.opacity = capO;
  $('#btop').style.opacity = cl(tr * 3) * (1 - cl(bp * 14));
  $('#pct').innerHTML = Math.round(a * 100) + '<sup>%</sup>';
  const st = Math.min(stages.length - 1, Math.floor(a * stages.length * 1.00001));
  if (st !== stage && bp > 0) {
    stage = st;
    $('#cst').textContent = `Stage ${st + 1} of ${stages.length}`;
    swap($('#cbody'), stages[st].title, stages[st].text);
    $$('#steps li').forEach((s, i) => s.classList.toggle('on', i === st));
    blip(STAGE_NOTES[st % 4], 1.2, 0.05, 'triangle');
  }

  // discipline tour
  const tourEl = $('#tour');
  tourEl.style.opacity = tour;
  tourEl.style.pointerEvents = tour > 0.5 ? 'auto' : 'none';
  if (di !== disc && di >= 0) {
    disc = di;
    const d = ds[di];
    $('#dnum').textContent = `${String(di + 1).padStart(2, '0')} / ${String(ds.length).padStart(2, '0')}`;
    swap(
      $('#dbody'),
      d.title,
      d.text,
      `<a class="btn btn-sm" href="#projects" data-cat="${d.category}">See ${d.short.toLowerCase()} work <span class="btn-ar" aria-hidden="true">→</span></a>`,
    );
    $$('#dindex li').forEach((li, i) => li.classList.toggle('on', i === di));
    const w = $('#dword');
    w.textContent = d.short;
    w.classList.remove('in');
    void w.offsetWidth;
    w.classList.add('in');
    blip(STAGE_NOTES[di % 4] * (di > 3 ? 1.5 : 1), 1.3, 0.05, 'triangle');
  }

  $('#close').style.opacity = close;
  $$('#kw li').forEach((li, i) => {
    const on = bp > CLOSE_AT + 0.02 + i * 0.02;
    if (on !== li.classList.contains('on')) {
      li.classList.toggle('on', on);
      if (on) blip(KW_NOTES[i % 4], 1.8, 0.05, 'triangle');
    }
  });
}
