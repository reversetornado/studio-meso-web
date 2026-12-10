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
import { esc, rich, map } from './util.mjs';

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
    up = '../../';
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
    body: `  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Studio MESO</a><span aria-hidden="true">/</span><span>${esc(it.title)}</span></nav>
  <section class="hero">
    <div>
      <p class="lbl">${esc(it.title)}</p>
      <h1>${rich(seo.h1)}</h1>
      <p class="lead">${esc(it.text)}</p>
      <div class="cta">
        <a class="btn btn-primary" href="${esc(wa(c, waText))}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp the studio</a>
        <a class="btn" href="tel:${esc(k.phone)}" data-ev="call">Call ${esc(k.phoneDisplay)}</a>
      </div>
      <p class="note">${esc(k.hours)}, Monday to Saturday. A designer replies, not a call centre.</p>
    </div>
    <figure><img src="${up}${esc(it.image)}" alt="${esc(it.title)} by Studio MESO" width="900" height="600"></figure>
  </section>

  <section class="copy">${map(seo.body, (p) => `<p>${esc(p)}</p>`)}</section>

  ${
    landmarks.length
      ? `<section class="blocks"><h2>Landmark work</h2><div class="cards">${map(landmarks, (l) => `<article><span class="mono">${esc(l.year)}</span><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p></article>`)}</div></section>`
      : ''
  }
  ${
    awards.length
      ? `<section class="blocks"><h2>Awards on India’s show floors</h2><ol class="awards">${map(awards, (a) => `<li><span class="mono">${esc(a.year)}</span><b>${esc(a.award)}</b><span>${esc(a.event)}</span><i>${esc(a.client)}</i></li>`)}</ol></section>`
      : ''
  }
  ${
    projects.length
      ? `<section class="blocks"><h2>Selected ${esc(it.short.toLowerCase())} work</h2><div class="grid">${map(projects, (p) => `<figure><img src="${up}${esc(p.image)}" alt="${esc(p.name)}, ${esc(p.type)}" loading="lazy"><figcaption><b>${esc(p.name)}</b><span>${esc(p.type)}</span></figcaption></figure>`)}</div><p><a class="btn btn-sm" href="${up}#projects">See all projects</a></p></section>`
      : ''
  }

  <section class="blocks"><h2>How we work</h2><ol class="steps">${map(c.process.stages, (st, i) => `<li><span class="mono">0${i + 1}</span><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p></li>`)}</ol></section>

  <section class="blocks faq"><h2>Questions clients ask</h2>${map(seo.faq, (f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)}</section>

  <section class="final">
    <h2>Tell us what you are planning.</h2>
    <p>Share a few lines and, if you like, photos of the space. We reply within working hours.</p>
    <div class="cta">
      <a class="btn btn-primary" href="${esc(wa(c, waText))}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp the studio</a>
      <a class="btn" href="${up}#enquire" data-ev="form">Send an enquiry</a>
      <a class="btn" href="mailto:${esc(k.email)}" data-ev="email">${esc(k.email)}</a>
    </div>
  </section>

  <nav class="others" aria-label="Other services"><h2>Also from the studio</h2>${map(others, (o) => `<a href="${up}services/${esc(o.seo.slug)}/">${esc(o.title)}</a>`)}</nav>
`,
  });
}

/** Shared page frame: head, structured data, header, footer, lead tracking. */
function shell(c, { up, title, description, url, image, ld, source, body, ogType = 'website' }) {
  const s = c.site,
    k = c.contact;
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#efe7df">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(s.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="${up}img/brand/favicon-32.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Jost:wght@200..600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}css/page.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<!-- Generated by scripts/build.mjs from content/site.json (${source}). Do not edit dist/ by hand. -->
<header class="top">
  <a class="brand" href="${up}"><img src="${up}img/brand/logo-dark-text.png" alt="Studio MESO" width="154" height="46"></a>
  <nav aria-label="Primary"><a href="${up}#work">Work</a><a href="${up}insights/">Insights</a><a href="${up}#services">Services</a><a class="btn btn-primary btn-sm" href="${up}#enquire">Start a project</a></nav>
</header>
<main>
${body}
</main>
<footer class="foot">
  <p><b>${esc(s.name)}</b>, ${esc(Object.values(k.address).join(', '))}</p>
  <p><a href="tel:${esc(k.phone)}">${esc(k.phoneDisplay)}</a> · <a href="mailto:${esc(k.email)}">${esc(k.email)}</a></p>
</footer>
<script>document.addEventListener('click',function(e){var a=e.target.closest('[data-ev]');if(a&&window.gtag)gtag('event','generate_lead',{method:a.dataset.ev,page:location.pathname})});</script>
</body>
</html>
`;
}

/* ---------- Knowledge series: dist/insights/ and dist/insights/<slug>/ ---------- */

export const insightUrl = (c, it) => new URL(it ? `insights/${it.slug}/` : 'insights/', c.site.url).href;

const month = (ym) =>
  new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const studyCard = (it, up) =>
  `<a class="study" href="${up}insights/${esc(it.slug)}/"><img src="${up}${esc(it.image)}" alt="" loading="lazy"><span class="mono">${esc(it.kicker)} · ${it.readMin} min</span><h3>${esc(it.title)}</h3><p>${esc(it.summary)}</p></a>`;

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
    up = '../',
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
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Studio MESO</a><span aria-hidden="true">/</span><span>${esc(I.label)}</span></nav>
  <section class="article-head"><p class="lbl">${esc(I.label)}</p><h1>${rich(I.title)}</h1><p class="lead">${esc(I.text)}</p></section>
  <section class="studies">${map(I.items, (it) => studyCard(it, up))}</section>`,
  });
}

function insightPage(c, it) {
  const I = c.insights,
    k = c.contact,
    up = '../../',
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
      ${sec.stats ? `<dl class="stats">${map(sec.stats, (st) => `<div><dt>${esc(st.v)}</dt><dd>${esc(st.l)}</dd></div>`)}</dl>` : ''}
    </section>`;
  return shell(c, {
    up,
    title: `${it.title}: ${it.kicker.toLowerCase()} design | ${c.site.name}`,
    description: it.description,
    url,
    image: abs(it.image),
    ld,
    source: 'insights.items[]',
    ogType: 'article',
    body: `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${up}">Studio MESO</a><span aria-hidden="true">/</span><a href="${up}insights/">${esc(I.label)}</a><span aria-hidden="true">/</span><span>${esc(it.kicker)}</span></nav>
  <article class="article">
    <header class="article-head">
      <p class="lbl">${esc(it.kicker)}</p>
      <h1>${esc(it.title)}</h1>
      <p class="mono">${esc(month(it.date))} · ${it.readMin} min read · ${esc(c.site.name)}</p>
      <p class="lead">${esc(it.summary)}</p>
    </header>
    <figure class="article-img"><img src="${up}${esc(it.image)}" alt="${esc(it.title)}" width="1200" height="750"></figure>
    <div class="article-body">${map(it.sections, section)}</div>
  </article>
  <section class="final">
    <h2>Planning a space like this?</h2>
    <p>We bring this research to every brief. Tell us about yours and a designer will reply within working hours.</p>
    <div class="cta">
      <a class="btn btn-primary" href="${esc(wa(c, waText))}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp the studio</a>
      <a class="btn" href="mailto:${esc(k.email)}?subject=${encodeURIComponent(it.title)}" data-ev="email">Email us</a>
    </div>
  </section>
  <section class="blocks"><h2>More from the ${esc(I.label.toLowerCase())}</h2><div class="studies">${map(more, (x) => studyCard(x, up))}</div></section>`,
  });
}

const plainText = (s) => String(s).replace(/<[^>]+>/g, '');
