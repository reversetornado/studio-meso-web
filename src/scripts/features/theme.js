/** Dusk (default) / day theme. Saved in localStorage as "meso-mode". */
import { $ } from '../core/util.js';
import { state, set, on } from '../core/state.js';
import { blip } from './audio.js';

const KEY = 'meso-mode';
const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z';
const SUN =
  'M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z';

function apply(light) {
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#efe7df' : '#16131a');
  $('#modeP').setAttribute('d', light ? MOON : SUN);
  $('#mode').setAttribute('aria-label', light ? 'Switch to dusk mode' : 'Switch to day mode');
}

export function initTheme() {
  let light = document.documentElement.dataset.theme === 'light';
  try {
    const m = localStorage.getItem(KEY);
    if (m) light = m === 'light';
  } catch {}
  on('light', apply);
  set('light', light);
  apply(light);
  $('#mode').addEventListener('click', () => {
    const v = !state.light;
    try {
      localStorage.setItem(KEY, v ? 'light' : 'dark');
    } catch {}
    set('light', v);
    blip(v ? 880 : 440, 0.9, 0.05);
  });
}
