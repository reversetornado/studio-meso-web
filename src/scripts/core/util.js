/** DOM, math and environment helpers shared by every module. */
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sm = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const isMobile = matchMedia('(max-width:700px)').matches;
/** Touch-first devices (phones, tablets). */
export const coarse = matchMedia('(pointer: coarse)').matches;

/**
 * Viewport heights that do not change while a phone's address bar slides in
 * and out. On touch devices, innerHeight changes mid-scroll, which made every
 * scroll-linked animation (and the 3D canvas) jump up and down.
 *   stableVH(): the small viewport (bar shown), matches the 100svh pinned stages
 *   screenH():  the large viewport (bar hidden), used to size full-screen canvases
 * Both only update when the width changes (rotation, window resize).
 */
let probeS,
  probeL,
  lastW = -1,
  sv = 0,
  lv = 0;
function measure() {
  if (innerWidth === lastW && sv) return;
  lastW = innerWidth;
  if (!coarse || !document.body) {
    sv = lv = innerHeight;
    if (!coarse) lastW = -1; // desktop: always live
    return;
  }
  if (!probeS) {
    const mk = (h) => {
      const d = document.createElement('div');
      d.style.cssText = `position:fixed;left:0;top:0;width:0;height:${h};visibility:hidden;pointer-events:none`;
      document.body.appendChild(d);
      return d;
    };
    probeS = mk('100vh;height:100svh');
    probeL = mk('100vh;height:100lvh');
  }
  sv = probeS.offsetHeight || innerHeight;
  lv = Math.max(probeL.offsetHeight || 0, sv, innerHeight);
}
export const stableVH = () => (measure(), sv);
export const screenH = () => (measure(), lv);

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * Device tier. "lite" for phones, small-memory or few-core devices: lower
 * pixel ratio, no real-time shadows, fewer background effects.
 * Add ?lite to the URL to force it while testing.
 */
/**
 * "slow": the lighter version for slow phones and data-saver mode. No 3D at
 * all (a still version of the mark instead), no globe, fewer effects, fewer
 * photos warmed up front. Triggered by Data Saver, a 2G connection (3G on phones), or a
 * very small device (2 GB memory or 2 cores). Add ?slow to the URL to test.
 */
const conn = navigator.connection || {};
export const slow =
  /[?&]slow\b/.test(location.search) ||
  conn.saveData === true ||
  /(^|-)2g$/.test(conn.effectiveType || '') ||
  (coarse && conn.effectiveType === '3g') ||
  (navigator.deviceMemory || 8) <= 2 ||
  (navigator.hardwareConcurrency || 8) <= 2;

export const lite =
  slow ||
  /[?&]lite\b/.test(location.search) ||
  matchMedia('(max-width:700px)').matches ||
  (navigator.deviceMemory || 8) <= 4 ||
  (navigator.hardwareConcurrency || 8) <= 4;

/** Runtime content injected by the build (see src/render/sections.mjs runtimeData). */
export const siteData = JSON.parse(document.getElementById('site-data')?.textContent || '{}');

export const escapeHtml = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
