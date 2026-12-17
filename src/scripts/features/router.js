/**
 * Hash routing for the overlay pages: #projects, #kajal, #enquire.
 * #site (or any section id) closes them. Also owns the projects library
 * (category tabs + detail view) and the enquiry form.
 */
import { $, $$, siteData } from '../core/util.js';
import { state, set } from '../core/state.js';
import { blip } from './audio.js';

const PAGES = ['projects', 'enquire', 'kajal'];

/** Slide the highlight under the chosen tab. */
function moveInk() {
  const on = document.querySelector('#tabs button[aria-selected="true"]'),
    ink = $('#tabInk');
  if (!on || !ink) return;
  ink.style.width = on.offsetWidth + 'px';
  ink.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
}
addEventListener('resize', moveInk);

let catT = 0;
function setCategory(cat) {
  $$('#tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.c === cat));
  moveInk();
  $$('.think-i').forEach((x) => x.classList.toggle('on', x.dataset.c === cat));
  $('#detail').classList.remove('show');
  // fade the grid out, swap the cards, then let them rise back in one by one
  const g = $('#pgrid');
  g.classList.add('swap-out');
  clearTimeout(catT);
  catT = setTimeout(() => {
    let k = 0;
    $$('.pc').forEach((x) => {
      const hide = cat !== 'All' && x.dataset.c !== cat;
      x.classList.toggle('hide', hide);
      if (!hide) x.style.setProperty('--k', Math.min(k++, 12));
    });
    g.classList.remove('swap-out');
  }, 260);
}

function openDetail(id) {
  const p = siteData.projects.find((x) => x.id === id);
  if (!p) return;
  $('#dImg').src = p.image;
  $('#dImg').alt = `${p.name}, ${p.type}`;
  $('#dName').textContent = p.name;
  $('#dType').textContent = p.type;
  $('#dInd').textContent = p.industry ? `Industry: ${p.industry}` : '';
  $('#dWhere').textContent = [p.event, [p.city, p.country].filter(Boolean).join(', '), p.year]
    .filter(Boolean)
    .join(' · ');
  const dt = $('#dText');
  dt.textContent = p.text || dt.dataset.default;
  // extra photos as thumbnails that swap into the main frame
  const all = [p.image, ...(p.images || []).filter((s) => s !== p.image)];
  const th = $('#dThumbs');
  th.replaceChildren(
    ...(all.length > 1 ? all : []).map((src, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = i === 0 ? 'on' : '';
      b.setAttribute('aria-label', `Photo ${i + 1} of ${all.length}`);
      const im = document.createElement('img');
      im.src = src;
      im.alt = '';
      im.loading = 'lazy';
      b.append(im);
      b.addEventListener('click', () => {
        $('#dImg').src = src;
        th.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      });
      return b;
    }),
  );
  $('#detail').classList.add('show');
  $('#projects').scrollTo({ top: 0, behavior: 'smooth' });
  blip(620, 0.6, 0.04);
}

function route() {
  const h = location.hash.slice(1);
  PAGES.forEach((id) => $('#' + id).classList.toggle('show', h === id));
  if (h === 'projects') requestAnimationFrame(moveInk);
  const open = PAGES.includes(h);
  set('pageOpen', open);
  if (state.lenis) open ? state.lenis.stop() : state.entered && state.lenis.start();
  document.body.style.overflow = open ? 'hidden' : '';
  document.body.classList.toggle('page-open', open);
  $$('#links a').forEach((a) => {
    if (a.getAttribute('href') === '#projects') a.classList.toggle('cur', h === 'projects');
  });
}

/** Land on a section directly. Scrolling there smoothly replayed every
 *  scroll-driven scene on the way (jittery, noisy, slow on phones): instead
 *  fade a veil in, jump, and fade it out. */
let veil = null;
export function jumpTo(t) {
  if (!veil) {
    veil = document.createElement('div');
    veil.className = 'jump-veil';
    document.body.appendChild(veil);
  }
  const go = () => {
    const nav = document.getElementById('nav');
    const off = (nav ? nav.getBoundingClientRect().bottom : 0) + 12;
    const y = Math.max(0, t.getBoundingClientRect().top + scrollY - off);
    if (state.lenis) state.lenis.scrollTo(y, { immediate: true, force: true });
    else scrollTo(0, y);
    requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.remove('on')));
  };
  veil.classList.add('on');
  setTimeout(go, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
}

export function initRouter() {
  addEventListener('hashchange', route);

  // in-page anchors scroll smoothly (and close an open page first)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    if (a.dataset.cat) setCategory(a.dataset.cat);
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (!t || t.classList.contains('page')) return;
    e.preventDefault();
    if (PAGES.includes(location.hash.slice(1))) location.hash = '#site';
    jumpTo(t);
  });

  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) {
      setCategory(b.dataset.c);
      blip(700, 0.4, 0.04);
    }
  });
  $('#pgrid').addEventListener('click', (e) => {
    const b = e.target.closest('.pc');
    if (b) openDetail(b.dataset.k);
  });
  $('#ring')?.addEventListener('click', (e) => {
    const c = e.target.closest('.slide');
    if (!c) return;
    e.preventDefault();
    setCategory('All');
    location.hash = '#projects';
    setTimeout(() => openDetail(c.dataset.k), 80);
  });

  const { contact } = siteData;
  $('#form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (id) => $(id).value.trim();
    const txt = `Hello Studio MESO,\n\nName: ${v('#fName')}\nCompany: ${v('#fCo') || '-'}\nEmail: ${v('#fMail')}\nPhone: ${v('#fPh') || '-'}\nProject: ${v('#fType')}\n\n${v('#fMsg') || ''}`;
    $('#dText').textContent = txt;
    $('#mailB').href =
      `mailto:${contact.email}?subject=${encodeURIComponent('Project enquiry: ' + v('#fType'))}&body=${encodeURIComponent(txt)}`;
    $('#form').style.display = 'none';
    $('#done').classList.add('show');
    blip(660, 1, 0.05);
  });
  $('#copyB').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#dText').textContent);
      $('#copyB').textContent = 'Copied';
    } catch {
      $('#copyB').textContent = 'Select the text above to copy';
    }
  });
  return route;
}
