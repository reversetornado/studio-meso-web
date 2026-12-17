/**
 * Behaviour for the static sections: reveal-on-scroll, active nav tab,
 * manifesto word highlight, services accordion, team parallax, magnetic CTAs,
 * client wall flip.
 */
import { $, $$, cl } from '../core/util.js';
import { blip } from './audio.js';

/** Side-scrolling shelves (studies, events): arrow buttons and drag-to-scroll
 *  (the page wheel keeps scrolling the page). */
export function shelf(row, buttons) {
  if (!row) return;
  // tell the smooth scroller whether this wheel is a sideways swipe (the row
  // hears the event before the page does)
  row.addEventListener('wheel', (e) => (row._sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY)), { passive: true });
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      const card = [...row.children].find((el) => !el.hidden);
      const step = card ? card.getBoundingClientRect().width + 24 : 320;
      row.scrollBy({ left: step * +(b.dataset.ins || b.dataset.dir), behavior: 'smooth' });
    }),
  );
  let x0 = 0,
    s0 = 0,
    moved = false,
    down = false;
  row.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.target.closest('a[target]')) return;
    down = true;
    moved = false;
    x0 = e.clientX;
    s0 = row.scrollLeft;
  });
  addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - x0;
    if (Math.abs(dx) > 4) {
      moved = true;
      row.classList.add('drag');
    }
    row.scrollLeft = s0 - dx;
  });
  addEventListener('pointerup', () => {
    down = false;
    row.classList.remove('drag');
  });
  // a drag should not open the card under the cursor
  row.addEventListener('click', (e) => moved && (e.preventDefault(), e.stopPropagation()), true);
  row.addEventListener('dragstart', (e) => e.preventDefault());
}
const initShelf = () => shelf(document.getElementById('insRow'), [...document.querySelectorAll('[data-ins]')]);

/** Client wall: tiles magnify around the cursor like the Apple Watch app
 *  grid, and the one under the cursor pops with a jelly squish. */
function initDock() {
  const wall = document.getElementById('wall');
  if (!wall || !matchMedia('(hover: hover)').matches) return;
  const tiles = [...wall.querySelectorAll('.tile')];
  let raf = 0,
    mx = 0,
    my = 0,
    inside = false,
    hot = null;
  const apply = () => {
    raf = 0;
    const R = 200;
    for (const t of tiles) {
      if (!inside) {
        t.style.removeProperty('--z');
        continue;
      }
      const b = t.getBoundingClientRect();
      const d = Math.hypot(b.left + b.width / 2 - mx, b.top + b.height / 2 - my);
      const k = Math.max(0, 1 - d / R);
      t.style.setProperty('--z', (0.92 + k * k * 0.78).toFixed(3));
    }
  };
  wall.addEventListener('pointermove', (e) => {
    mx = e.clientX;
    my = e.clientY;
    inside = true;
    raf ||= requestAnimationFrame(apply);
    const t = e.target.closest?.('.tile');
    if (t && t !== hot) {
      hot = t;
      t.classList.remove('pop');
      void t.offsetWidth; // restart the squish
      t.classList.add('pop');
    }
  });
  wall.addEventListener('animationend', (e) => e.target.classList?.remove('pop'));
  wall.addEventListener('pointerleave', () => {
    inside = false;
    hot = null;
    raf ||= requestAnimationFrame(apply);
  });
}

/** Team: tap or click someone and a thought bubble rises from their photo. */
function initThink() {
  const crew = $('#crew');
  if (!crew) return;
  const last = new Map();
  const pop = (mem) => {
    const list = (mem.dataset.think || '').split('|').filter(Boolean);
    if (!list.length) return;
    let k = Math.floor(Math.random() * list.length);
    if (list.length > 1 && k === last.get(mem)) k = (k + 1) % list.length;
    last.set(mem, k);
    crew.querySelectorAll('.think').forEach((t) => t.remove());
    const b = document.createElement('div');
    b.className = 'think';
    b.setAttribute('role', 'status');
    b.innerHTML = '<i></i><i></i><p></p>';
    b.querySelector('p').textContent = list[k];
    mem.querySelector('.mem-cut').appendChild(b);
    clearTimeout(pop.t);
    pop.t = setTimeout(() => b.classList.add('out'), 3400);
    setTimeout(() => b.remove(), 3900);
  };
  crew.addEventListener('click', (e) => {
    const m = e.target.closest('.mem');
    if (m) pop(m);
  });
  crew.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.mem')) {
      e.preventDefault();
      pop(e.target);
    }
  });
}

/** Pause every CSS animation inside sections that are well off screen. */
function initSleep() {
  const io = new IntersectionObserver(
    (es) => es.forEach((e) => e.target.classList.toggle('zz', !e.isIntersecting)),
    { rootMargin: '300px 0px' },
  );
  document.querySelectorAll('main > section, body > section, .band, footer').forEach((s) => io.observe(s));
}

export function initSections() {
  initSleep();
  initShelf();
  initThink();
  initDock();
  // Apple-style reveal: lists and grids hand their reveal down to their items,
  // so cards and rows arrive one after another; loose headings and copy in the
  // content bands fade in too, without needing markup.
  $$('[data-rv]').forEach((el) => {
    const kids = [...el.children].filter((k) => !k.matches('script, template, .sr'));
    if (kids.length >= 3 && getComputedStyle(el).display.match(/grid|flex/) && !el.matches('h1,h2,h3,p')) {
      el.removeAttribute('data-rv');
      kids.forEach((k, i) => {
        k.setAttribute('data-rv', '');
        k.style.setProperty('--d', `${Math.min(i, 6) * 0.08}s`);
      });
    }
  });
  $$('main .band').forEach((band) =>
    $$('h2, h3, p, figure', band).forEach((el) => {
      if (el.closest('[data-rv], .stick, dialog, [hidden]')) return;
      el.setAttribute('data-rv', '');
      const sib = [...el.parentElement.children].indexOf(el);
      el.style.setProperty('--d', `${Math.min(sib, 5) * 0.07}s`);
    }),
  );
  const ro = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          ro.unobserve(e.target);
        }
      }),
    { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
  );
  $$('[data-rv]').forEach((el) => ro.observe(el));
  $$('.pop').forEach((el) => ro.observe(el)); // friendly asides pop in on their own

  // nav highlight follows the section in view
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((en) => {
        if (en.isIntersecting)
          $$('#links a').forEach((a) => a.classList.toggle('cur', a.getAttribute('href') === '#' + en.target.id));
      }),
    { rootMargin: '-45% 0px -45% 0px' },
  );
  ['build', 'studio', 'team', 'work', 'map', 'services', 'recognition', 'insights', 'clients'].forEach(
    (i) => $('#' + i) && io.observe($('#' + i)),
  );

  // services accordion (one open at a time)
  $$('.row').forEach((r, i) => {
    const toggle = () => {
      const open = !r.classList.contains('open');
      $$('.row.open').forEach((x) => {
        x.classList.remove('open');
        x.setAttribute('aria-expanded', 'false');
      });
      if (open) {
        r.classList.add('open');
        r.setAttribute('aria-expanded', 'true');
      }
      blip(520 + i * 60, 0.7, 0.035);
    };
    r.addEventListener('click', (e) => {
      if (!e.target.closest('a')) toggle();
    });
    r.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });

  // magnetic primary CTAs
  $$('.mag').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.2}px,${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    });
    b.addEventListener('pointerleave', () => (b.style.transform = ''));
  });

  // manifesto: split into words once
  const mani = $('#mani');
  mani.innerHTML = mani.textContent
    .split(' ')
    .map((w) => `<span class="w">${w}</span>`)
    .join(' ');
}

const groups = () =>
  (groups.c ||= $$('#wall .wg-grid').map((el) => ({ el, t: [...el.querySelectorAll('.tile-in')], cols: 0 })));
const words = () => (words.c ||= $$('#mani .w'));
const cuts = () =>
  (cuts.c ||= [
    ...$$('.crew .mem').map((m) => [m.querySelector('.mem-cut'), parseFloat(m.style.getPropertyValue('--px')) || 0]),
    // the founder's portrait floats too, a little faster than the page
    ...$$('.lead .lead-cut').map((m) => [m, 0.12]),
  ]);

/** Per-frame updates for scroll-linked effects. */
/**
 * Per-frame scroll effects. Each block runs only while its section is on
 * screen, reads layout before writing styles (no forced re-layouts), and
 * writes only values that changed.
 */
let lastWordsLit = -1;
// column counts change with the layout: measure again after a resize
addEventListener('resize', () => (groups.c || []).forEach((g) => (g.cols = 0)));
export function updateSections(vh) {
  // manifesto: words light up as you read down
  const ms = $('#studio').getBoundingClientRect();
  if (ms.top < vh && ms.bottom > 0) {
    const w = words();
    const lit = Math.ceil(cl((vh * 0.85 - ms.top) / (ms.height * 0.75)) * w.length);
    if (lit !== lastWordsLit) {
      w.forEach((el, i) => (el.style.opacity = i < lit ? 1 : 0.14));
      lastWordsLit = lit;
    }
  }

  // team: gentle parallax per portrait
  const tm = $('#team').getBoundingClientRect();
  if (tm.top < vh && tm.bottom > 0) {
    const list = cuts();
    const rs = list.map(([el]) => el.getBoundingClientRect());
    list.forEach(([el, k], i) => {
      const r = rs[i];
      if (r.bottom < -200 || r.top > vh + 200) return;
      el.style.setProperty('--py', Math.round((r.top + r.height / 2 - vh / 2) * k * -1) + 'px');
    });
  }

  // six disciplines: the row nearest the middle of the screen swells and
  // brightens, like a magnifier passing down the list
  const rowsEl = (updateSections.rows ||= $('#rows'));
  if (rowsEl) {
    const rb = rowsEl.getBoundingClientRect();
    if (rb.top < vh && rb.bottom > 0) {
      const rows = (updateSections.rowList ||= [...rowsEl.children]);
      const rects = rows.map((r) => r.getBoundingClientRect());
      rows.forEach((r, i) => {
        const c = rects[i].top + rects[i].height / 2;
        const k = Math.max(0, 1 - Math.abs(c - vh * 0.5) / (vh * 0.32));
        const v = (Math.round(k * 20) / 20).toFixed(2);
        if (r._mag !== v) {
          r._mag = v;
          r.style.setProperty('--mag', v);
        }
      });
    }
  }

  // client wall: in each industry group, tiles flip from MESO blocks to
  // clients in a diagonal wave
  for (const g of groups()) {
    const r = g.el.getBoundingClientRect();
    if (r.top >= vh || r.bottom <= 0) continue;
    const p = cl((vh - r.top) / (vh * 0.45 + r.height * 0.5));
    g.cols ||= getComputedStyle(g.el).gridTemplateColumns.split(' ').length;
    const cols = g.cols || 1;
    const span = cols + Math.ceil(g.t.length / cols) - 2 || 1;
    g.t.forEach((el, i) => {
      const d = ((i % cols) + Math.floor(i / cols)) / span;
      const f = cl(p * 1.6 - d * 0.6).toFixed(2);
      if (el._f !== f) {
        el._f = f;
        el.style.setProperty('--f', f);
      }
    });
  }
}
