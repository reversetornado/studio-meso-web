/**
 * Insight articles open in a large pop-up reader instead of a new page.
 * The article is fetched from its own static page (which stays for search
 * engines and sharing), so there is one source of truth.
 */
import { $, $$ } from '../core/util.js';
import { state } from '../core/state.js';
import { blip } from './audio.js';

let dlg,
  body,
  cache = new Map();

async function load(href) {
  if (cache.has(href)) return cache.get(href);
  const url = new URL(href, location.href);
  const html = await (await fetch(url)).text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const art = doc.querySelector('article.article') || doc.querySelector('main');
  if (!art) throw new Error('no article');
  // make every link and image path absolute to the article's own page
  $$('[src]', art).forEach((el) => el.setAttribute('src', new URL(el.getAttribute('src'), url).href));
  $$('[href]', art).forEach((el) => el.setAttribute('href', new URL(el.getAttribute('href'), url).href));
  $$('a[href*="#enquire"], a[href$="/#enquire"]', art).forEach((a) => a.setAttribute('data-reader-close', ''));
  const out = { node: art, url: url.href };
  cache.set(href, out);
  return out;
}

async function openReader(href) {
  body.innerHTML = '<p class="reader-wait">Opening the study…</p>';
  dlg.showModal();
  state.lenis?.stop();
  blip(660, 0.5, 0.03);
  try {
    const { node, url } = await load(href);
    body.innerHTML = '';
    body.append(node.cloneNode(true));
    $('#readerPage').href = url;
    body.scrollTop = 0;
  } catch {
    location.href = href; // fall back to the page itself
  }
}

export function initReader() {
  dlg = $('#reader');
  if (!dlg) return;
  body = $('#readerBody');
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="insights/"], #reader article a[href*="/insights/"]');
    if (
      !a ||
      a.id === 'readerPage' ||
      /insights\/?$/.test(a.getAttribute('href')) ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey
    )
      return;
    e.preventDefault();
    openReader(a.getAttribute('href'));
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-reader-close]')) {
      if (e.target.closest('a[data-reader-close]')) {
        e.preventDefault();
        dlg.close();
        location.hash = '#enquire';
        return;
      }
      dlg.close();
    }
  });
  dlg.addEventListener('close', () => {
    if (!document.body.classList.contains('page-open')) state.lenis?.start();
  });
}
