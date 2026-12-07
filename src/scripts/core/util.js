/** DOM, math and environment helpers shared by every module. */
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sm = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const isMobile = matchMedia('(max-width:700px)').matches;
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runtime content injected by the build (see src/render/sections.mjs runtimeData). */
export const siteData = JSON.parse(document.getElementById('site-data')?.textContent || '{}');

export const escapeHtml = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
