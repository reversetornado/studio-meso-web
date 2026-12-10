/**
 * Behaviour for the static sections: reveal-on-scroll, active nav tab,
 * manifesto word highlight, services accordion, team parallax, magnetic CTAs,
 * client wall flip.
 */
import { $, $$, cl } from '../core/util.js';
import { blip } from './audio.js';

/** Studies shelf: arrow buttons and drag-to-scroll (the page wheel keeps scrolling the page). */
function initShelf() {
  const row = document.getElementById('insRow');
  if (!row) return;
  document.querySelectorAll('[data-ins]').forEach((b) =>
    b.addEventListener('click', () => {
      const card = row.firstElementChild;
      const step = card ? card.getBoundingClientRect().width + 24 : 320;
      row.scrollBy({ left: step * +b.dataset.ins, behavior: 'smooth' });
    }),
  );
  let x0 = 0,
    s0 = 0,
    moved = false,
    down = false;
  row.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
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
  // a drag should not open the study under the cursor
  row.addEventListener('click', (e) => moved && e.preventDefault(), true);
  row.addEventListener('dragstart', (e) => e.preventDefault());
}

/** Client wall: tiles magnify around the cursor like the Apple Watch app grid. */
function initDock() {
  const wall = document.getElementById('wall');
  if (!wall || !matchMedia('(hover: hover)').matches) return;
  const tiles = [...wall.children];
  let raf = 0,
    mx = 0,
    my = 0,
    inside = false;
  const apply = () => {
    raf = 0;
    const R = 190;
    for (const t of tiles) {
      if (!inside) {
        t.style.removeProperty('--z');
        continue;
      }
      const b = t.getBoundingClientRect();
      const d = Math.hypot(b.left + b.width / 2 - mx, b.top + b.height / 2 - my);
      const k = Math.max(0, 1 - d / R);
      t.style.setProperty('--z', (0.9 + k * k * 0.45).toFixed(3));
    }
  };
  wall.addEventListener('pointermove', (e) => {
    mx = e.clientX;
    my = e.clientY;
    inside = true;
    raf ||= requestAnimationFrame(apply);
  });
  wall.addEventListener('pointerleave', () => {
    inside = false;
    raf ||= requestAnimationFrame(apply);
  });
}

export function initSections() {
  initShelf();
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

const tiles = () => (tiles.c ||= $$('#wall .tile-in'));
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
let lastWordsLit = -1,
  wallCols = 0;
addEventListener('resize', () => (wallCols = 0));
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

  // client wall: tiles flip from MESO blocks to clients in a diagonal wave
  const wl = $('#wall');
  if (wl) {
    const r = wl.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) {
      const p = cl((vh - r.top) / (vh * 0.5 + r.height * 0.35));
      const t = tiles();
      wallCols ||= getComputedStyle(wl).gridTemplateColumns.split(' ').length;
      const cols = wallCols;
      const span = cols + Math.ceil(t.length / cols) - 2 || 1;
      t.forEach((el, i) => {
        const d = ((i % cols) + Math.floor(i / cols)) / span;
        const f = cl(p * 1.6 - d * 0.6).toFixed(2);
        if (el._f !== f) {
          el._f = f;
          el.style.setProperty('--f', f);
        }
      });
    }
  }
}
