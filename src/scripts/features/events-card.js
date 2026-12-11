/**
 * "On the radar" event cards. Pure functions, no DOM: the build imports this
 * file to pre-render the cards (so every word is in the HTML), and the browser
 * imports it to redraw them when a fresher data/events.json is published.
 * Data: content/events.json (see its _readme).
 */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 864e5;

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "2027-03-15" -> UTC midnight ms (dates are calendar days, not instants) */
export const day = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
};
/** today as a calendar day in the visitor's own time zone */
export const today = (now = new Date()) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

const parts = (t) => {
  const d = new Date(t);
  return { d: d.getUTCDate(), m: MON[d.getUTCMonth()], y: d.getUTCFullYear() };
};

/** 15 – 19 Mar 2027 · 29 Jan – 2 Feb 2027 · 4 Dec 2026 – 17 Jan 2027 */
export const range = (start, end) => {
  const a = day(start),
    b = day(end || start);
  if (isNaN(a)) return 'Dates to be announced';
  const s = parts(a),
    e = parts(b);
  if (a === b) return `${s.d} ${s.m} ${s.y}`;
  if (s.y !== e.y) return `${s.d} ${s.m} ${s.y} – ${e.d} ${e.m} ${e.y}`;
  if (s.m !== e.m) return `${s.d} ${s.m} – ${e.d} ${e.m} ${e.y}`;
  return `${s.d}–${e.d} ${e.m} ${e.y}`;
};

/** Where an event stands today: live, soon, later, tba or past. */
export const status = (ev, t = today()) => {
  const a = day(ev.start),
    b = day(ev.end || ev.start);
  if (isNaN(a)) return { k: 'tba', label: 'Dates soon', rank: 3 };
  if (b < t) return { k: 'past', label: 'Ended', rank: 9 };
  if (a <= t) {
    const left = Math.round((b - t) / DAY);
    return { k: 'live', label: left === 0 ? 'Live now · last day' : `Live now · ${left + 1} days left`, rank: 0 };
  }
  const n = Math.round((a - t) / DAY);
  if (n <= 45) return { k: 'soon', label: n === 1 ? 'Opens tomorrow' : `Opens in ${n} days`, rank: 1 };
  const months = Math.round(n / 30.4);
  return { k: 'later', label: n < 70 ? `In ${Math.round(n / 7)} weeks` : `In ${months} months`, rank: 2 };
};

/** The line that helps both sides: when a stand brief should reach the studio. */
export const briefLine = (ev, t = today()) => {
  const a = day(ev.start);
  if (isNaN(a)) return 'Tell us you are going: we will brief you as soon as dates land.';
  if (a <= t) return 'On right now. Next edition? Let us plan it early.';
  const by = a - (ev.leadWeeks || 8) * 7 * DAY;
  if (by > t) {
    const p = parts(by);
    return `Planning a stand? Brief us by ${p.d} ${p.m}.`;
  }
  return 'Short on time? We have built stands in weeks.';
};

/** Visible, ordered list: past events dropped, live first, then by date, unannounced last. */
export const visible = (items, t = today()) =>
  (items || [])
    .map((ev) => ({ ev, st: status(ev, t) }))
    .filter((x) => x.st.k !== 'past')
    .sort((x, y) => x.st.rank - y.st.rank || (day(x.ev.start) || 0) - (day(y.ev.start) || 0));

const arrow =
  '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
const out =
  '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';

export const card = (ev, sectors = {}, t = today()) => {
  const st = status(ev, t);
  const sec = (ev.sectors || []).filter((s) => sectors[s]);
  const where = [ev.city, ev.country !== ev.city ? ev.country : ''].filter(Boolean).join(', ');
  return `<article class="ev ev-${st.k}" data-ev="${esc(ev.id)}" data-sec="${esc(sec.join(' '))}" data-start="${esc(ev.start || '')}" data-end="${esc(ev.end || ev.start || '')}" data-lead="${+ev.leadWeeks || 8}">
  ${ev.image ? `<figure class="ev-img"><img src="${esc(ev.image)}" alt="${esc(ev.imageNote ? `Studio MESO work: ${ev.imageNote}` : '')}" loading="lazy" decoding="async" width="640" height="400">${ev.imageNote ? `<figcaption>Our work · ${esc(ev.imageNote)}</figcaption>` : ''}</figure>` : ''}
  <div class="ev-top"><span class="ev-st"><i aria-hidden="true"></i><span>${esc(st.label)}</span></span>${ev.verified ? '' : '<span class="ev-tbc" title="Dates come from trade calendars; confirm with the organiser">Dates to confirm</span>'}</div>
  <p class="ev-when">${esc(range(ev.start, ev.end))}</p>
  <p class="ev-sec">${esc(
    sec
      .slice(0, 2)
      .map((s) => sectors[s])
      .join(' · '),
  )}</p>
  <h3>${esc(ev.name)}</h3>
  <p class="ev-where">${esc(where)}${ev.venue ? `<small>${esc(ev.venue)}</small>` : ''}</p>
  <p class="ev-note">${esc(ev.note)}</p>
  ${ev.meso ? `<p class="ev-meso"><b>Been there:</b> ${esc(ev.meso)}</p>` : ev.for ? `<p class="ev-meso"><b>For:</b> ${esc(ev.for)}</p>` : ''}
  <div class="ev-foot">
    <a class="ev-go" href="#enquire" data-ev-brief="${esc(ev.name)}"><span class="ev-brief">${esc(briefLine(ev, t))}</span>${arrow}</a>
    ${ev.url ? `<a class="ev-out" href="${esc(ev.url)}" target="_blank" rel="noopener" aria-label="${esc(ev.name)}: organiser page">${out}</a>` : ''}
  </div>
</article>`;
};
