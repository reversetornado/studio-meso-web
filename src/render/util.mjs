/**
 * Small, dependency-free HTML helpers used by every section renderer.
 *
 * Rule of thumb:
 *   esc(x)   -> plain text from content/site.json (always escaped)
 *   rich(x)  -> fields documented as "rich" in docs/CONTENT-GUIDE.md
 *               (titles may contain <em>, <br> and &nbsp; only)
 */
export const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const RICH_ALLOWED = /<(\/?)(em|br)\s*\/?>|&nbsp;/g;
export const rich = (s = '') => {
  // escape everything, then re-allow the tiny whitelist
  const tokens = [];
  const kept = String(s).replace(RICH_ALLOWED, (m) => `\u0000${tokens.push(m) - 1}\u0000`);
  return esc(kept).replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[+i]);
};

/** strip markup for meta tags / alt text */
export const plain = (s = '') =>
  String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const attr = (obj) =>
  Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`))
    .join(' ');

export const map = (arr, fn) => (arr || []).map(fn).join('');

/** Brand logos (light text for dusk mode, dark text for day mode) */
export const logo = (cls = '') =>
  `<img class="lw ${cls}" src="img/brand/logo-light-text.png" alt="Studio MESO" width="615" height="184">` +
  `<img class="ld ${cls}" src="img/brand/logo-dark-text.png" alt="" aria-hidden="true" width="615" height="184">`;

/** Inline SVG icons (stroke icons, 24px grid) */
export const icon = (name) => {
  const p =
    {
      phone: '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
      mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
      whatsapp:
        '<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3 3z"/><path d="M9 9.5c.3 2 2.5 4.6 5 5l1.2-1.3-1.8-1-1 .8a5 5 0 0 1-2-2l.8-1-1-1.8z"/>',
      camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
      arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
      instagram:
        '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>',
      linkedin:
        '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
      facebook:
        '<path d="M14 21v-8h3l.5-3H14V8.5c0-1 .4-1.5 1.5-1.5H17.5V4.2A20 20 0 0 0 15 4c-2.5 0-4 1.5-4 4v2H8v3h3v8"/>',
      x: '<path d="M4 4h4.5L20 20h-4.5zM20 4l-6.6 7.2M4 20l6.6-7.2"/>',
    }[name] || '';
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
};
