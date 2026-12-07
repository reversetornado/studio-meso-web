/**
 * Behaviour for the static sections: reveal-on-scroll, active nav tab,
 * manifesto word highlight, services accordion, team parallax, magnetic CTAs,
 * floating background beads.
 */
import { $, $$, cl, isMobile } from '../core/util.js';
import { blip } from './audio.js';

export function initSections() {
  // float-in reveal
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
  ['build', 'studio', 'team', 'work', 'services', 'clients'].forEach((i) => $('#' + i) && io.observe($('#' + i)));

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

  // glass beads rising through the page
  const f = $('#floaters');
  let h = '';
  for (let i = 0; i < (isMobile ? 5 : 9); i++) {
    const sz = Math.round(14 + Math.random() * (i % 4 === 0 ? 80 : 40)),
      sq = i % 3 === 1,
      s = sq ? Math.round(sz * 0.45) : sz;
    h += `<div class="fl${sq ? ' sq' : ''}" style="left:${(Math.random() * 96).toFixed(1)}vw;width:${s}px;height:${s}px;--sw:${Math.round(Math.random() * 120 - 60)}px;animation-duration:${(26 + Math.random() * 30).toFixed(1)}s;animation-delay:-${(Math.random() * 50).toFixed(1)}s"></div>`;
  }
  f.innerHTML = h;

  // manifesto: split into words once
  const mani = $('#mani');
  mani.innerHTML = mani.textContent
    .split(' ')
    .map((w) => `<span class="w">${w}</span>`)
    .join(' ');
}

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
  document.documentElement.style.setProperty('--skew', `${cl(velocity * -0.08, -8, 8)}deg`);
}
