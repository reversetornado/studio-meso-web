/**
 * Entry point for the site's own pages (projects, about, team, services,
 * blog, posts, FAQ, contact). The same chrome as the home page (theme, menu,
 * animated marks, drafting-grid background, contact button) without the 3D
 * story, so these pages are light on any phone.
 */
import { $, $$, siteData, lite, slow } from './core/util.js';
import { initTheme } from './features/theme.js';
import { initMenu } from './features/menu.js';
import { initMarkLoop } from './features/mark-loop.js';
import { initPixelField } from './features/pixel-field.js';
import { initQuickContact } from './features/quick-contact.js';
import { initChat } from './features/chat.js';
import { initSections } from './features/sections.js';
import { initTeamGlow } from './features/team-glow.js';
import { initFindUs } from './features/menu.js';
import { initEnquiry } from './features/enquiry.js';
import { initConsent } from './features/consent.js';

const safe = (f) => {
  try {
    f();
  } catch (e) {
    console.warn(e);
  }
};

/** Projects: discipline filter (also from the address, e.g. projects/#museums) and a detail pop-up. */
function initProjects() {
  const grid = $('#pgrid');
  if (!grid) return;
  const dlg = $('#pdlg');
  const cats = new Set($$('.sp-tabs button').map((b) => b.dataset.f));
  const filter = (f) => {
    $$('.sp-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
    $$('.sp-pc', grid).forEach((li) => (li.hidden = !!f && li.dataset.c !== f));
    $$('.sp-think > div').forEach((d) => (d.hidden = d.dataset.c !== f));
  };
  const show = (id) => {
    const p = siteData.projects.find((x) => x.id === id);
    if (!p) return;
    const img = $('#pdImg');
    img.src = p.image;
    img.alt = `${p.name}, ${p.type}`;
    $('#pdName').textContent = p.name;
    $('#pdType').textContent = p.type;
    $('#pdWhere').textContent = [p.event, [p.city, p.country].filter(Boolean).join(', '), p.year].filter(Boolean).join(' · ');
    $('#pdText').textContent = p.text || '';
    $('#pdInd').textContent = p.industry ? `Industry: ${p.industry}` : '';
    const all = [p.image, ...(p.images || []).filter((s) => s !== p.image)];
    $('#pdTh').replaceChildren(
      ...(all.length > 1 ? all : []).map((src, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = i ? '' : 'on';
        b.setAttribute('aria-label', `Photo ${i + 1} of ${all.length}`);
        const im = new Image();
        im.src = src;
        im.alt = '';
        im.loading = 'lazy';
        b.append(im);
        b.onclick = () => {
          img.src = src;
          $$('#pdTh button').forEach((x) => x.classList.toggle('on', x === b));
        };
        return b;
      }),
    );
    if (!dlg.open) dlg.showModal();
    window.mesoTrack?.('project_view', { project: p.name, category: p.category });
  };
  $$('.sp-tabs button').forEach((b) =>
    b.addEventListener('click', () => {
      filter(b.dataset.f);
      history.replaceState(null, '', b.dataset.f ? '#' + b.dataset.f : location.pathname);
    }),
  );
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (b) show(b.dataset.p);
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
  const fromHash = () => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (cats.has(h)) filter(h);
    else if (h && siteData.projects.some((x) => x.id === h)) show(h);
  };
  addEventListener('hashchange', fromHash);
  fromHash();
}

/** The detailed brief lives on the home page; open it there. */
function initBriefLink() {
  $$('[data-brief-page]').forEach((b) => b.addEventListener('click', () => (location.href = './#brief')));
}

document.documentElement.classList.toggle('lite', lite); // CSS drops costly effects
document.documentElement.classList.toggle('slow', slow);
safe(initMarkLoop);
safe(initTheme);
safe(initMenu);
safe(initFindUs);
safe(initSections);
safe(initTeamGlow);
safe(initQuickContact);
safe(initChat);
safe(initProjects);
safe(initEnquiry);
safe(initConsent);
safe(initBriefLink);
// the background grid last: it is decoration
if (!slow) window.requestIdleCallback ? requestIdleCallback(() => safe(initPixelField)) : setTimeout(() => safe(initPixelField), 300);
document.documentElement.classList.add('ready');
