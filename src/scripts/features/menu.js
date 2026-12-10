/**
 * The burger menu (every section, plus quick ways to get in touch) and the
 * back-to-top button.
 */
import { $ } from '../core/util.js';
import { state } from '../core/state.js';

export function initMenu() {
  const menu = $('#menu'),
    burger = $('#burger'),
    top = $('#toTop');
  if (menu && burger) {
    const set = (open) => {
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.classList.toggle('menu-open', open);
      if (open) {
        menu.hidden = false;
        requestAnimationFrame(() => menu.classList.add('show'));
        state.lenis?.stop();
      } else {
        menu.classList.remove('show');
        setTimeout(() => !menu.classList.contains('show') && (menu.hidden = true), 450);
        if (state.entered && !state.pageOpen) state.lenis?.start();
      }
    };
    burger.addEventListener('click', () => set(burger.getAttribute('aria-expanded') !== 'true'));
    // a link closes the menu; the router then scrolls to the section
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a') || e.target === menu) set(false);
    });
    addEventListener(
      'keydown',
      (e) => e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true' && set(false),
    );
  }
  if (top) {
    // shown once the page is scrolled past 1.2 screens. An observer on a
    // marker does this without reading scrollY on every scroll event (each
    // read forced a page layout and made scrolling stutter)
    let shown = false;
    const show = (s) => {
      if (s !== shown) {
        shown = s;
        top.hidden = false;
        top.classList.toggle('show', s);
      }
    };
    const mark = document.createElement('div');
    mark.setAttribute('aria-hidden', 'true');
    mark.style.cssText = 'position:absolute;left:0;top:120vh;width:1px;height:1px;pointer-events:none';
    document.body.appendChild(mark);
    new IntersectionObserver(([e]) => show(!e.isIntersecting && e.boundingClientRect.top < 0)).observe(mark);
    // A smooth scroll back over 40 screens of scroll-driven scenes is slow and
    // can stall on phones. Fade out, jump to the top, fade back in.
    const veil = document.createElement('div');
    veil.className = 'jump-veil';
    document.body.appendChild(veil);
    top.addEventListener('click', () => {
      if (location.hash && location.hash !== '#site' && location.hash !== '#hero')
        history.replaceState(null, '', location.pathname + location.search);
      veil.classList.add('on');
      setTimeout(() => {
        state.lenis?.stop();
        scrollTo(0, 0);
        state.lenis?.start();
        state.lenis?.scrollTo(0, { immediate: true });
        requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.remove('on')));
      }, 280);
    });
  }
}

/** The studio map: the Google Maps frame is only created when it nears the screen. */
export function initFindUs() {
  const box = document.querySelector('.findus-map');
  if (!box || !('IntersectionObserver' in window)) return;
  // Sandboxed previews block third-party frames, which would leave a blank
  // box: there, the pin card (which opens Google Maps) stays instead.
  const host = location.hostname;
  if (
    !/(^|\.)studiomeso\.co\.in$/.test(host) &&
    host !== 'localhost' &&
    host !== '127.0.0.1' &&
    location.protocol !== 'file:'
  )
    return;
  const io = new IntersectionObserver(
    (es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const f = document.createElement('iframe');
      f.src = box.dataset.src;
      f.title = 'Studio MESO on Google Maps';
      f.loading = 'lazy';
      f.referrerPolicy = 'no-referrer-when-downgrade';
      f.setAttribute('allowfullscreen', '');
      f.addEventListener('load', () => box.classList.add('live'));
      box.appendChild(f);
    },
    { rootMargin: '400px 0px' },
  );
  io.observe(box);
}
