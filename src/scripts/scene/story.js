/**
 * Scroll timeline for the 3D story. Converts scroll position into named
 * progress values and drives the overlay copy (captions, stage list,
 * percentage, closing keywords). Tune pacing here.
 *
 *   hero   (#hero, 340vh)   logo assembles (A), then bursts away (burst)
 *   build  (#build, 1050vh) pavilion assembles (a), lights on (Lt), closing beat (close)
 */
import { $, $$, cl, sm, eio, siteData } from '../core/util.js';
import { blip } from '../features/audio.js';

const STAGE_NOTES = [523.25, 587.33, 659.25, 783.99];
const KW_NOTES = [392, 493.88, 587.33, 783.99];
let stage = -1;

export function readTimeline(y, vh) {
  const hero = $('#hero'),
    build = $('#build');
  const heroEnd = hero.offsetHeight - vh;
  const hs = cl(y / heroEnd);
  const trStart = heroEnd - 0.35 * vh;
  const tr = cl((y - trStart) / (build.offsetTop - trStart)); // hero -> build transition
  const bp = cl((y - build.offsetTop) / (build.offsetHeight - vh)); // build progress
  return {
    hs,
    tr,
    bp,
    A: cl((hs - 0.05) / 0.45), // logo assemble
    burst: sm(cl((hs - 0.82) / 0.18) * 0.55 + tr * 0.45),
    e: eio(tr),
    a: cl((bp - 0.03) / 0.52), // pavilion assemble
    Lt: sm(cl((bp - 0.52) / 0.1)), // lights on
    close: sm(cl((bp - 0.6) / 0.07)), // closing beat
    past: y > build.offsetTop + build.offsetHeight, // story finished: hide canvas
  };
}

export function updateOverlays(T) {
  const { hs, tr, bp, a, close } = T;
  const stages = siteData.stages;
  $('#hcopy').style.opacity = 1 - cl(hs * 6);
  const tg = $('#tag'),
    to = sm(cl((hs - 0.55) / 0.1)) * (1 - sm(cl((hs - 0.84) / 0.08)));
  tg.style.opacity = to;
  tg.style.transform = `translateY(${(1 - to) * 20}px)`;
  const capO = cl(bp * 12) * (1 - sm(cl((bp - 0.55) / 0.05)));
  $('#cap').style.opacity = capO;
  $('#steps').style.opacity = capO;
  $('#pct').style.opacity = capO;
  $('#btop').style.opacity = cl(tr * 3) * (1 - cl(bp * 14));
  $('#pct').innerHTML = Math.round(a * 100) + '<sup>%</sup>';
  const st = Math.min(stages.length - 1, Math.floor(a * stages.length * 1.00001));
  if (st !== stage && bp > 0) {
    stage = st;
    $('#cst').textContent = `Stage ${st + 1} of ${stages.length}`;
    const d = document.createElement('div');
    d.className = 'swap';
    const h = document.createElement('h3');
    h.textContent = stages[st].title;
    const p = document.createElement('p');
    p.textContent = stages[st].text;
    d.append(h, p);
    $('#cbody').replaceChildren(d);
    $$('#steps li').forEach((s, i) => s.classList.toggle('on', i === st));
    blip(STAGE_NOTES[st % 4], 1.2, 0.05, 'triangle');
  }
  $('#close').style.opacity = close;
  $$('#kw li').forEach((li, i) => {
    const on = bp > 0.66 + i * 0.075;
    if (on !== li.classList.contains('on')) {
      li.classList.toggle('on', on);
      if (on) blip(KW_NOTES[i % 4], 1.8, 0.05, 'triangle');
    }
  });
}
