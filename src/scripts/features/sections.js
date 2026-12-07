/**
 * Behaviour for the static sections: reveal-on-scroll, active nav tab,
 * manifesto word highlight, services accordion, team parallax, magnetic CTAs,
 * client wall flip.
 */
import { $, $$, cl } from '../core/util.js';
import { blip } from './audio.js';

export function initSections() {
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
  (cuts.c ||= $$('.crew .mem').map((m) => [
    m.querySelector('.mem-cut'),
    parseFloat(m.style.getPropertyValue('--px')) || 0,
  ]));

/** Per-frame updates for scroll-linked effects. */
export function updateSections(vh, velocity) {
  const ms = $('#studio').getBoundingClientRect();
  const mp = cl((vh * 0.85 - ms.top) / (ms.height * 0.75));
  const w = words();
  w.forEach((el, i) => (el.style.opacity = i / w.length < mp ? 1 : 0.14));

  const tm = $('#team').getBoundingClientRect();
  if (tm.top < vh && tm.bottom > 0) {
    for (const [el, k] of cuts()) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--py', ((r.top + r.height / 2 - vh / 2) * k * -1).toFixed(1) + 'px');
    }
  }
  // client wall: tiles flip from MESO blocks to clients in a diagonal wave
  const wl = $('#wall');
  if (wl) {
    const r = wl.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) {
      const p = cl((vh - r.top) / (vh * 0.5 + r.height * 0.35));
      const t = tiles();
      const cols = getComputedStyle(wl).gridTemplateColumns.split(' ').length;
      const span = cols + Math.ceil(t.length / cols) - 2 || 1;
      t.forEach((el, i) => {
        const d = ((i % cols) + Math.floor(i / cols)) / span;
        el.style.setProperty('--f', cl(p * 1.6 - d * 0.6).toFixed(3));
      });
    }
  }
  document.documentElement.style.setProperty('--skew', `${cl(velocity * -0.08, -8, 8)}deg`);
}
