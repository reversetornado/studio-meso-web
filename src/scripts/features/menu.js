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
    addEventListener('keydown', (e) => e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true' && set(false));
  }
  if (top) {
    let shown = false;
    const check = () => {
      const s = scrollY > innerHeight * 1.2;
      if (s !== shown) {
        shown = s;
        top.hidden = false;
        top.classList.toggle('show', s);
      }
    };
    addEventListener('scroll', check, { passive: true });
    check();
    top.addEventListener('click', () => {
      if (location.hash && location.hash !== '#site' && location.hash !== '#hero') location.hash = '#site';
      if (state.lenis) state.lenis.scrollTo(0, { duration: 1.6 });
      else scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
}
