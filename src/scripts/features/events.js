/**
 * On the radar (events carousel). The cards arrive pre-rendered; this keeps
 * them honest about today's date and lets the BD team refresh the list
 * without a rebuild:
 *  - badges ("Live now", "Opens in 12 days") and the "brief us by" line are
 *    recomputed in the visitor's own time zone; finished events disappear
 *  - when the section comes near, data/events.json is fetched once; if its
 *    "updated" differs from the build's, the cards are redrawn from it
 *  - sector chips filter the row; "Planning a stand?" opens the enquiry form
 *    with the event already written in
 * Cheap on phones: no images, no animation loop, one small fetch.
 */
import { $, $$ } from '../core/util.js';
import { blip } from './audio.js';
import { shelf } from './sections.js';
import { card, visible, status, briefLine, today } from './events-card.js';

let sectors = {};
let items = null; // the fetched list, once we have it

export function initEvents() {
  const sec = $('#events'),
    row = $('#evRow');
  if (!sec || !row) return;
  shelf(row, $$('[data-shelf="evRow"]'));
  refresh(row);

  // chips: show one world at a time
  const chips = $$('.ev-chip', sec);
  chips.forEach((b) =>
    b.addEventListener('click', () => {
      chips.forEach((c) => {
        c.classList.toggle('on', c === b);
        c.setAttribute('aria-pressed', c === b);
      });
      filter(row, b.dataset.sec);
      row.scrollTo({ left: 0, behavior: 'smooth' });
      blip(660, 0.25, 0.05);
    }),
  );

  // "Planning a stand?" -> the enquiry form, already about this event
  row.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ev-brief]');
    if (!a) return;
    const ev = a.closest('.ev');
    const msg = $('#enquire [name=message]'),
      type = $('#enquire [name=type]');
    if (msg && !msg.value.trim())
      msg.value = `We are going to ${a.dataset.evBrief} (${ev.querySelector('.ev-when')?.textContent || ''}) and would like to talk about a stand.`;
    if (type) {
      const opt = [...type.options].find((o) => /exhibition|event/i.test(o.text));
      if (opt) type.value = opt.value;
    }
  });

  // fetch the latest list once, when the section is close
  const src = sec.dataset.src || 'data/events.json';
  const io = new IntersectionObserver(
    (es) => {
      if (!es.some((x) => x.isIntersecting)) return;
      io.disconnect();
      fetch(src, { cache: 'no-cache' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d?.items || d.updated === sec.dataset.updated) return;
          sec.dataset.updated = d.updated;
          sectors = d.sectors || {};
          items = d.items;
          redraw(sec, row);
        })
        .catch(() => {}); // the pre-rendered cards are fine on their own
    },
    { rootMargin: '800px 0px' },
  );
  io.observe(sec);
}

/** Recompute badges and brief lines for today; drop events that have ended. */
function refresh(row) {
  const t = today();
  $$('.ev', row).forEach((el) => {
    const ev = { start: el.dataset.start, end: el.dataset.end, leadWeeks: +el.dataset.lead };
    const st = status(ev, t);
    if (st.k === 'past') return el.remove();
    el.className = el.className.replace(/\bev-(live|soon|later|tba)\b/, `ev-${st.k}`);
    const lab = el.querySelector('.ev-st span');
    if (lab) lab.textContent = st.label;
    const br = el.querySelector('.ev-brief');
    if (br) br.textContent = briefLine(ev, t);
  });
  // a live event moves to the front
  $$('.ev-live', row)
    .reverse()
    .forEach((el) => row.prepend(el));
  counts(row);
}

/** Redraw every card from the fetched list, keeping the chosen chip. */
function redraw(sec, row) {
  const on = $('.ev-chip.on', sec)?.dataset.sec || '';
  row.innerHTML = visible(items)
    .map((x) => card(x.ev, sectors))
    .join('');
  // chips for sectors that have no event left would show nothing: hide them
  $$('.ev-chip', sec).forEach((b) => {
    if (b.dataset.sec) b.hidden = !row.querySelector(`.ev[data-sec~="${b.dataset.sec}"]`);
  });
  filter(row, on);
  counts(row);
}

function filter(row, key) {
  $$('.ev', row).forEach((el) => (el.hidden = !!key && !el.dataset.sec.split(' ').includes(key)));
}

function counts(row) {
  const sec = row.closest('section');
  $$('.ev-chip', sec).forEach((b) => {
    const n = b.dataset.sec ? $$(`.ev[data-sec~="${b.dataset.sec}"]`, row).length : $$('.ev', row).length;
    const s = b.querySelector('small');
    if (s) s.textContent = n;
  });
}
