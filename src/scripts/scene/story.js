/**
 * Scroll timeline for the 3D story. Converts scroll position into named
 * progress values and drives the overlay copy. Tune pacing here.
 *
 *   #hero  (340vh)   the MESO mark assembles from blocks (A), then bursts (burst)
 *   #build (1050vh, overlaps the hero's last 80vh)  0-0.60  pavilion assembles through the 4 process stages
 *                    0.58-0.66  the pavilion lights up
 *                    0.68-1     closing copy; outcome words pop out of the model 0.69-0.80
 *                    0.86-0.97  (after a pause) the pavilion turns into the MESO mark
 *                    0.80-0.96  the pavilion's pieces rebuild as the MESO mark
 * The other disciplines are built later, in #work, next to their projects
 * (features/gallery.js).
 */
import { $, $$, cl, sm, eio, siteData } from '../core/util.js';
import { blip } from '../features/audio.js';
import { state } from '../core/state.js';

const STAGE_NOTES = [523.25, 587.33, 659.25, 783.99];
const KW_NOTES = [392, 493.88, 587.33, 783.99];

const PROCESS = [0, 0.6]; // pavilion assembly window
const CLOSE_AT = 0.68;
const MORPH = [0.86, 0.97]; // pavilion -> MESO mark, after a pause on the finished pavilion and its words

let stage = -1;

export function readTimeline(y, vh) {
  const hero = $('#hero'),
    build = $('#build');
  const heroEnd = hero.offsetHeight - vh;
  const hs = cl(y / heroEnd);
  const trStart = heroEnd - 0.35 * vh;
  const tr = cl((y - trStart) / (build.offsetTop - trStart));
  const bp = cl((y - build.offsetTop) / (build.offsetHeight - vh));

  const a = cl((bp - PROCESS[0]) / (PROCESS[1] - PROCESS[0]));
  const models = { exhibitions: { p: a, out: 0 } };

  return {
    hs,
    tr,
    bp,
    a,
    models,
    A: cl((hs - 0.05) / 0.45),
    burst: sm(cl((hs - 0.82) / 0.18) * 0.55 + tr * 0.45),
    e: eio(tr),
    Lt: sm(cl((bp - 0.58) / 0.08)),
    close: sm(cl((bp - CLOSE_AT) / 0.04)),
    // finale: the pavilion flies apart into the MESO mark
    morph: cl((bp - MORPH[0]) / (MORPH[1] - MORPH[0])),
    past: y > build.offsetTop + build.offsetHeight,
    // 0 -> 1 over the last screen of the story, as the next section arrives
    leave: sm(cl((y - (build.offsetTop + build.offsetHeight - vh)) / vh)),
  };
}

export function swap(el, title, text, extra = '') {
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

/** Write a style only when it changes (these run every frame). */
const put = (sel, prop, v) => {
  const el = (put[sel] ||= $(sel));
  const k = '_' + prop;
  if (el[k] === v) return;
  el[k] = v;
  el.style[prop] = v;
};

/**
 * The "How we work" card keeps one size: measure every step's text in the
 * card's real width and give the step area the tallest height, so the card
 * never grows or shrinks as the steps change.
 */
function sizeCard() {
  const body = $('#cbody');
  if (!body) return;
  const stages = siteData.stages || [];
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${body.clientWidth}px`;
  body.appendChild(probe);
  let h = 0;
  for (const st of stages) {
    probe.innerHTML = '<div class="swap" style="animation:none"><b class="pk"></b><h3></h3><p></p></div>';
    const d = probe.firstChild;
    d.children[0].textContent = st.kicker || '';
    d.children[1].textContent = st.title;
    d.children[2].textContent = st.text;
    h = Math.max(h, d.offsetHeight);
  }
  probe.remove();
  if (h) body.style.minHeight = h + 'px';
}
let sized = false;

export function updateOverlays(T) {
  if (!sized) {
    sized = true;
    sizeCard();
    addEventListener('resize', () => requestAnimationFrame(sizeCard));
    document.fonts?.ready.then(sizeCard);
  }
  const { hs, tr, bp, a, close } = T;
  const stages = siteData.stages;
  if (T.past && put.done) return; // story is behind us and already cleared
  put.done = T.past;
  put('#hcopy', 'opacity', (1 - cl(hs * 6)).toFixed(3));
  const to = sm(cl((hs - 0.55) / 0.1)) * (1 - sm(cl((hs - 0.84) / 0.08)));
  put('#tag', 'opacity', to.toFixed(3));
  put('#tag', 'transform', `translateY(${((1 - to) * 20).toFixed(1)}px)`);

  // process stages while the pavilion assembles
  const capO = (cl(tr * 2.5 - 1.5) * (1 - sm(cl((bp - 0.6) / 0.04)))).toFixed(3);
  put('#pcol', 'opacity', capO);
  put('#steps', 'opacity', capO);
  put('#pfill', 'transform', `scaleY(${a.toFixed(4)})`);
  put('#pct', 'top', `${(a * 100).toFixed(2)}%`);
  const pc = Math.round(a * 100);
  if (pc !== put.pc) {
    put.pc = pc;
    $('#pct').dataset.n = pc + '%';
  }
  const st = Math.min(stages.length - 1, Math.floor(a * stages.length * 1.00001));
  if (st !== stage && bp > 0) {
    stage = st;
    $('#cst').textContent = `Step ${st + 1} of ${stages.length}`;
    const d = document.createElement('div');
    d.className = 'swap';
    d.innerHTML = `<b class="pk"></b><h3></h3><p></p>`;
    d.children[0].textContent = stages[st].kicker || '';
    d.children[1].textContent = stages[st].title;
    d.children[2].textContent = stages[st].text;
    $('#cbody').replaceChildren(d);
    $$('#steps li').forEach((s, i) => {
      s.classList.toggle('on', i === st);
      s.classList.toggle('done', i < st);
    });
    blip(STAGE_NOTES[st % 4], 1.2, 0.05, 'triangle');
  }

  put('#close', 'opacity', close.toFixed(3));
  // outcome words pop out of the model, one after another, pinned to it;
  // they bow out as the pavilion turns into the MESO mark
  const A = state.kw;
  const W = document.documentElement.clientWidth;
  const gone = T.morph > 0.04;
  $$('#kw li').forEach((li, i) => {
    const on = !!A && !gone && bp > CLOSE_AT + 0.015 + i * 0.024;
    if (on !== li.classList.contains('on')) {
      li.classList.toggle('on', on);
      if (on) blip(KW_NOTES[i % 4], 1.8, 0.05, 'triangle');
    }
    if (A && A[i]) {
      const p = A[i];
      // keep the label on screen: it sits left of its pin near the right edge
      const flip = p.x > W * (W <= 700 ? 0.5 : 0.62) ? 1 : 0;
      const x = Math.round(Math.max(12, Math.min(W - 12, p.x)));
      const y = Math.round(Math.max(90, p.y));
      const below = y < 170 ? 1 : 0; // near the top: hang the label under its pin
      const key = x + ',' + y + ',' + flip + below;
      if (li._k !== key) {
        li._k = key;
        li.style.transform = `translate(${x}px, ${y}px)`;
        li.classList.toggle('flip', !!flip);
        li.classList.toggle('below', !!below);
      }
    }
  });
}
