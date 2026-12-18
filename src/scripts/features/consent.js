/**
 * Analytics and the cookie choice.
 *
 * Settings: content/site.json > analytics.googleAnalyticsId / clarityId.
 * - Both empty (today): nothing is loaded, no banner is shown, and
 *   window.mesoTrack() does nothing.
 * - An ID set: visitors get a cookie choice. Google Analytics and/or
 *   Microsoft Clarity are loaded only after they press Accept; the choice is
 *   kept on the device (localStorage "meso-consent") and can be changed from
 *   the "Cookie choices" link in every footer.
 *
 * Events (sent only after Accept):
 *   enquiry_sent    enquiry.js / quick-contact.js, after the backend says OK
 *   whatsapp_click  any wa.me / WhatsApp link
 *   call_click      any tel: link
 *   email_click     any mailto: link
 *   project_view    a project opened (home carousel, projects page)
 */
import { siteData, escapeHtml } from '../core/util.js';

const KEY = 'meso-consent';
const A = siteData.analytics || {};
const GA = /^G-[A-Z0-9]{4,}$/i.test((A.googleAnalyticsId || '').trim()) ? A.googleAnalyticsId.trim() : '';
const CL = /^[a-z0-9]{5,20}$/i.test((A.clarityId || '').trim()) ? A.clarityId.trim() : '';
const HAS_IDS = !!(GA || CL);

let loaded = false;

const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const write = (v) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {}
};

function send(name, params = {}) {
  if (!loaded) return;
  try {
    if (GA && window.gtag) window.gtag('event', name, params);
    if (CL && window.clarity) window.clarity('event', name);
  } catch {}
}

/** Public hook for other modules. Safe to call any time: does nothing without consent. */
window.mesoTrack = (name, params) => send(name, params);

function addScript(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function load() {
  if (loaded || !HAS_IDS) return;
  loaded = true;
  if (GA) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    window.gtag('js', new Date());
    window.gtag('config', GA);
    addScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA));
  }
  if (CL) {
    window.clarity =
      window.clarity ||
      function () {
        (window.clarity.q = window.clarity.q || []).push(arguments);
      };
    addScript('https://www.clarity.ms/tag/' + encodeURIComponent(CL));
    window.clarity('consent');
  }
}

/** Remove analytics cookies set on this site (best effort) after a "No". */
function clearCookies() {
  const host = location.hostname.replace(/^www\./, '');
  for (const c of document.cookie.split(';')) {
    const n = c.split('=')[0].trim();
    if (!/^(_ga|_gid|_gat|_clck|_clsk|CLID|MUID)/.test(n)) continue;
    for (const d of ['', host, '.' + host])
      document.cookie = `${n}=; Max-Age=0; path=/${d ? '; domain=' + d : ''}`;
  }
}

let box = null;
function banner(force) {
  if (box) {
    box.hidden = false;
    box.querySelector('button')?.focus();
    return;
  }
  box = document.createElement('div');
  box.className = 'cc';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Cookie choice');
  const tools = [GA && 'Google Analytics', CL && 'Microsoft Clarity'].filter(Boolean).join(' and ');
  box.innerHTML = HAS_IDS
    ? `<p><b>Cookies, your call.</b> We’d like to use ${escapeHtml(tools)} to see which pages help visitors. Nothing loads unless you say yes. <a href="privacy/#cookies">Privacy</a></p>
       <div class="cc-act"><button type="button" class="btn btn-primary" data-cc="yes">Accept</button><button type="button" class="btn" data-cc="no">No thanks</button></div>`
    : `<p><b>No tracking here.</b> This site uses no analytics or advertising cookies. It only keeps a few small settings on this device, such as your theme. <a href="privacy/#cookies">Privacy</a></p>
       <div class="cc-act"><button type="button" class="btn btn-primary" data-cc="ok">OK</button></div>`;
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cc]');
    if (!b) return;
    const v = b.dataset.cc;
    box.hidden = true;
    if (v === 'ok') return;
    const was = read();
    write(v === 'yes' ? 'granted' : 'denied');
    if (v === 'yes') load();
    else {
      clearCookies();
      // scripts already running cannot be unloaded: start clean
      if (was === 'granted' && loaded) location.reload();
    }
  });
  document.body.appendChild(box);
  if (force) box.querySelector('button')?.focus();
}

/** Click tracking for WhatsApp, call and email links, anywhere on the page. */
function autoTrack() {
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a) return;
      const h = a.getAttribute('href') || '';
      const where = a.closest('[id]')?.id || a.closest('section,footer,header,nav,dialog')?.tagName.toLowerCase() || '';
      const p = { link_location: where, page_path: location.pathname };
      if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//i.test(h)) send('whatsapp_click', p);
      else if (/^tel:/i.test(h)) send('call_click', p);
      else if (/^mailto:/i.test(h)) send('email_click', p);
    },
    { capture: true, passive: true },
  );
}

/** Wait until the home entry screen is gone, so the banner never sits on it. */
function whenUnlocked(fn) {
  const b = document.body;
  if (!b.classList.contains('locked')) return fn();
  const mo = new MutationObserver(() => {
    if (!b.classList.contains('locked')) {
      mo.disconnect();
      fn();
    }
  });
  mo.observe(b, { attributes: true, attributeFilter: ['class'] });
}

export function initConsent() {
  autoTrack();
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-consent-open]')) {
      e.preventDefault();
      banner(true);
    }
  });
  if (!HAS_IDS) return;
  const choice = read();
  if (choice === 'granted') load();
  else if (choice !== 'denied') whenUnlocked(() => setTimeout(() => banner(false), 900));
}
