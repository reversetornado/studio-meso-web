/**
 * Static landing pages, one per service, for search:
 *   dist/services/<seo.slug>/index.html
 *
 * Plain HTML that loads fast on any phone (no 3D, no build step in the
 * browser) with its own title, description, canonical URL and structured
 * data (Service, FAQPage, BreadcrumbList). Copy comes from
 * content/site.json -> services.items[].seo; related projects, awards and
 * landmarks are pulled from the same file so nothing is written twice.
 */
import { esc, rich, map, plain } from './util.mjs';
import { frame } from './pages.mjs';

const wa = (c, text) => `https://wa.me/${c.contact.whatsapp}?text=${encodeURIComponent(text)}`;

export function servicePages(c) {
  return c.services.items
    .filter((it) => it.seo)
    .map((it) => ({ path: `services/${it.seo.slug}/index.html`, html: servicePage(c, it) }));
}

export const serviceUrl = (c, it) => new URL(`services/${it.seo.slug}/`, c.site.url).href;

function servicePage(c, it) {
  const s = c.site,
    k = c.contact,
    seo = it.seo,
    up = '';
  const url = serviceUrl(c, it);
  const abs = (p) => new URL(p, s.url).href;
  const projects = c.projects.filter((p) => p.category === it.category).slice(0, 6);
  const awards = it.model === 'exhibitions' ? c.recognition?.items || [] : [];
  const landmarks = it.model === 'museums' ? c.recognition?.landmarks || [] : [];
  const others = c.services.items.filter((x) => x !== it && x.seo);
  const waText = `Hello Studio MESO, I found you through your ${it.title.toLowerCase()} page and would like to discuss a project.`;

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        '@id': url + '#service',
        name: it.title,
        serviceType: it.title,
        description: seo.description,
        url,
        image: abs(it.image),
        areaServed: [
          { '@type': 'City', name: 'Delhi' },
          { '@type': 'Country', name: 'India' },
        ],
        provider: { '@id': abs('#studio') },
      },
      {
        '@type': 'FAQPage',
        mainEntity: seo.faq.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: s.name, item: s.url },
          { '@type': 'ListItem', position: 2, name: it.title, item: url },
        ],
      },
      {
        '@type': ['ProfessionalService', 'LocalBusiness'],
        '@id': abs('#studio'),
        name: s.name,
        url: s.url,
        telephone: k.phone,
        email: k.email,
        address: {
          '@type': 'PostalAddress',
          streetAddress: [k.address.building, k.address.street].filter(Boolean).join(', '),
          addressLocality: k.address.locality,
          addressRegion: k.address.region,
          postalCode: k.address.postalCode,
          addressCountry: k.address.country,
        },
      },
    ],
  };

  return shell(c, {
    up,
    title: seo.metaTitle,
    description: seo.description,
    url,
    image: abs(it.image),
    ld,
    source: 'services.items[].seo',
    body: `  <nav class="x-crumbs" aria-label="Breadcrumb"><a href="./">Studio MESO</a><span aria-hidden="true">/</span><span>${esc(it.title)}</span></nav>
  <section class="x-hero">
    <div>
      <p class="lbl">${esc(it.title)}</p>
      <h1>${rich(seo.h1)}</h1>
      <p class="x-lead">${esc(it.text)}</p>
      <div class="x-cta">
        <a class="btn btn-primary" href="${esc(wa(c, waText))}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp the studio</a>
        <a class="btn" href="tel:${esc(k.phone)}" data-ev="call">Call ${esc(k.phoneDisplay)}</a>
      </div>
      <p class="x-note">${esc(k.hours)}, Monday to Saturday. A designer replies, not a call centre.</p>
    </div>
    <figure><img src="${up}${esc(it.image)}" alt="${esc(it.title)} by Studio MESO" width="900" height="600"></figure>
  </section>

  <section class="x-copy">${map(seo.body, (p) => `<p>${esc(p)}</p>`)}</section>

  ${
    landmarks.length
      ? `<section class="x-blocks"><h2>Landmark work</h2><div class="x-cards">${map(landmarks, (l) => `<article><span class="mono">${esc(l.year)}</span><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p></article>`)}</div></section>`
      : ''
  }
  ${
    awards.length
      ? `<section class="x-blocks"><h2>Awards on India’s show floors</h2><ol class="x-awards">${map(awards, (a) => `<li><span class="mono">${esc(a.year)}</span><b>${esc(a.award)}</b><span>${esc(a.event)}</span><i>${esc(a.client)}</i></li>`)}</ol></section>`
      : ''
  }
  ${
    projects.length
      ? `<section class="x-blocks"><h2>Selected ${esc(it.short.toLowerCase())} work</h2><div class="x-grid">${map(projects, (p) => `<figure><img src="${up}${esc(p.image)}" alt="${esc(p.name)}, ${esc(p.type)}" loading="lazy"><figcaption><b>${esc(p.name)}</b><span>${esc(p.type)}</span></figcaption></figure>`)}</div><p><a class="btn btn-sm" href="projects/">See all projects</a></p></section>`
      : ''
  }

  <section class="x-blocks"><h2>How we work</h2><ol class="x-steps">${map(c.process.stages, (st, i) => `<li><span class="mono">0${i + 1}</span><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p></li>`)}</ol></section>

  <section class="x-blocks x-faq"><h2>Questions clients ask</h2>${map(seo.faq, (f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)}</section>

  <section class="x-final">
    <h2>Tell us what you are planning.</h2>
    <p>Share a few lines and, if you like, photos of the space. We reply within working hours.</p>
    <div class="x-cta">
      <a class="btn btn-primary" href="${esc(wa(c, waText))}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp the studio</a>
      <a class="btn" href="contact/" data-ev="form">Send an enquiry</a>
      <a class="btn" href="mailto:${esc(k.email)}" data-ev="email">${esc(k.email)}</a>
    </div>
  </section>

  <nav class="x-others" aria-label="Other services"><h2>Also from the studio</h2>${map(others, (o) => `<a href="${up}services/${esc(o.seo.slug)}/">${esc(o.title)}</a>`)}</nav>
`,
  });
}

/** Shared page frame: the site's own (pages.mjs), so these pages look like the rest. */
function shell(c, { title, description, url, image, ld, source, body, ogType = 'website' }) {
  const path = url.replace(c.site.url, '') + 'index.html';
  return frame(c, { path, title, description, image: image.replace(c.site.url, ''), ld, source, ogType, body: `<div class="wrap sp-old">${body}</div>`, cur: path.startsWith('services') ? 'services/' : '' });
}

/* ---------- Knowledge series: dist/insights/ and dist/insights/<slug>/ ---------- */

export const insightUrl = (c, it) => new URL(it ? `insights/${it.slug}/` : 'insights/', c.site.url).href;

const month = (ym) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const studyCard = (it, up) =>
  `<a class="x-study" href="${up}insights/${esc(it.slug)}/"><img src="${up}${esc(it.image)}" alt="${esc(it.imageAlt || `Illustration for ${it.title}`)}" loading="lazy"><span class="mono">${esc(it.kicker)} · ${it.readMin} min</span><h3>${esc(it.title)}</h3><p>${esc(it.summary)}</p></a>`;

export function insightPages(c) {
  const I = c.insights;
  if (!I?.items?.length) return [];
  return [
    { path: 'insights/index.html', html: insightIndex(c) },
    ...I.items.map((it) => ({ path: `insights/${it.slug}/index.html`, html: insightPage(c, it) })),
  ];
}

function insightIndex(c) {
  const I = c.insights,
    up = '',
    url = insightUrl(c);
  const abs = (p) => new URL(p, c.site.url).href;
  const title = `${I.label}: research on how spaces work | ${c.site.name}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    url,
    hasPart: I.items.map((it) => ({ '@type': 'Article', headline: it.title, url: insightUrl(c, it) })),
  };
  return shell(c, {
    up,
    title,
    description: plainText(I.text),
    url,
    image: abs(I.items[0].image),
    ld,
    source: 'insights',
    body: `
  <nav class="x-crumbs" aria-label="Breadcrumb"><a href="./">Studio MESO</a><span aria-hidden="true">/</span><span>${esc(I.label)}</span></nav>
  <section class="x-article-head"><p class="lbl">${esc(I.label)}</p><h1>${rich(I.title)}</h1><p class="x-lead">${esc(I.text)}</p></section>
  <section class="x-studies">${map(I.items, (it) => studyCard(it, up))}</section>`,
  });
}

function insightPage(c, it) {
  const I = c.insights,
    k = c.contact,
    up = '',
    url = insightUrl(c, it);
  const abs = (p) => new URL(p, c.site.url).href;
  const more = I.items.filter((x) => x !== it).slice(0, 3);
  const waText = `Hello Studio MESO, I read "${it.title}" and would like to talk about a space we are planning.`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: it.title,
        description: it.description,
        image: abs(it.image),
        datePublished: `${it.date}-01`,
        author: { '@type': 'Organization', name: c.site.name, url: c.site.url },
        publisher: {
          '@type': 'Organization',
          name: c.site.name,
          logo: { '@type': 'ImageObject', url: abs('img/brand/icon-512.png') },
        },
        mainEntityOfPage: url,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: c.site.name, item: c.site.url },
          { '@type': 'ListItem', position: 2, name: I.label, item: insightUrl(c) },
          { '@type': 'ListItem', position: 3, name: it.title, item: url },
        ],
      },
    ],
  };
  const section = (sec) => `
    <section>
      <h2>${esc(sec.h)}</h2>
      ${sec.p ? `<p>${esc(sec.p)}</p>` : ''}
      ${sec.list ? `<ul>${map(sec.list, (li) => `<li>${esc(li)}</li>`)}</ul>` : ''}
      ${sec.stats ? `<dl class="x-stats">${map(sec.stats, (st) => `<div><dt>${esc(st.v)}</dt><dd>${esc(st.l)}</dd></div>`)}</dl>` : ''}
    </section>`;
  return shell(c, {
    up,
    title: [`${it.title}: ${it.kicker.toLowerCase()} design | ${c.site.name}`, `${it.title} | ${c.site.name}`].find((t) => t.length <= 65) || it.title,
    description: it.description,
    url,
    image: abs(it.image),
    ld,
    source: 'insights.items[]',
    ogType: 'article',
    body: `
  <nav class="x-crumbs" aria-label="Breadcrumb"><a href="./">Studio MESO</a><span aria-hidden="true">/</span><a href="${up}insights/">${esc(I.label)}</a><span aria-hidden="true">/</span><span>${esc(it.kicker)}</span></nav>
  <article class="x-article">
    <header class="x-article-head">
      <p class="lbl">${esc(it.kicker)}</p>
      <h1>${esc(it.title)}</h1>
      <p class="mono">${esc(month(it.date))} · ${it.readMin} min read · ${esc(c.site.name)}</p>
      <p class="x-lead">${esc(it.summary)}</p>
    </header>
    <figure class="x-article-img"><img src="${up}${esc(it.image)}" alt="${esc(it.title)}" width="1200" height="750"></figure>
    <div class="x-article-body">${map(it.sections, section)}</div>
  </article>
  <section class="x-final">
    <h2>Planning a space like this?</h2>
    <p>We bring this research to every brief. Tell us about yours and a designer will reply within working hours.</p>
    <div class="x-cta">
      <a class="btn btn-primary" href="${esc(wa(c, waText))}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp the studio</a>
      <a class="btn" href="mailto:${esc(k.email)}?subject=${encodeURIComponent(it.title)}" data-ev="email">Email us</a>
    </div>
  </section>
  <section class="x-blocks"><h2>More from the ${esc(I.label.toLowerCase())}</h2><div class="x-studies">${map(more, (x) => studyCard(x, up))}</div></section>`,
  });
}

const plainText = (s) => String(s).replace(/<[^>]+>/g, '');
