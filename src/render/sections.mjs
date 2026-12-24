/**
 * Section renderers. Each function takes the parsed content/site.json (`c`)
 * and returns static HTML. Runs at build time only (Node), so every word on
 * the site is in the delivered HTML: indexable by search engines and readable
 * without JavaScript.
 *
 * To add a section: write a function here, add it to `main()` below in the
 * order it should appear, and add its styles in src/styles/sections/.
 */
import { esc, rich, plain, attr, map, logo, icon } from './util.mjs';
import { card as eventCard, visible as visibleEvents } from '../scripts/features/events-card.js';
import { GLYPH, GLYPH_ASPECT } from '../scripts/scene/models/parts.js';

/**
 * The MESO mark as a backdrop graphic: its 48 modules as faint blocks, a
 * couple of them in brand orange. Turned and mirrored per person (seed), so
 * every portrait sits on a different view of the same mark.
 */
const markBg = (seed) => {
  const cells = [];
  GLYPH.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && cells.push([r, c])));
  const hot = new Set([(seed * 7) % cells.length, (seed * 13 + 5) % cells.length]);
  const rot = (seed % 4) * 90,
    flip = seed % 2 ? -1 : 1;
  const rects = cells
    .map(
      ([r, c], i) =>
        `<rect${hot.has(i) ? ' class="o"' : ''} x="${c + 0.07}" y="${(r * 1.1 + 0.07).toFixed(2)}" width=".86" height=".96" style="--k:${((r + c) * 0.035).toFixed(3)}s"/>`,
    )
    .join('');
  return `<svg class="mem-bg" viewBox="-0.5 -0.5 11 11" aria-hidden="true"><g transform="rotate(${rot} 5 5) translate(5 5) scale(${flip} 1) translate(-5 -4.95)">${rects}</g></svg>`;
};

const btn = (href, label, variant = '', extra = '') =>
  `<a class="btn ${variant}" href="${esc(href)}" ${extra}>${label}</a>`;
const arrow = `<span class="btn-ar" aria-hidden="true">${icon('arrow')}</span>`;
/** Section label in the drawing-set style: index number + name. */
/** Friendly asides that pop up beside a section label, like a quick word from the team. */
let POPS = {};
const LBL_IC = {
  1: 'spark',
  2: 'people',
  3: 'frame',
  4: 'globe',
  5: 'puzzle',
  6: 'trophy',
  7: 'book',
  8: 'heart',
  9: 'pad',
  10: 'hand',
  11: 'bell',
  12: 'pin',
};
const lbl = (n, text, cls = '') =>
  `<p class="lbl ${cls}"><span class="lbl-n">${String(n).padStart(2, '0')}</span>${LBL_IC[n] ? `<button type="button" class="lbl-ic" aria-label="Play">${pix(LBL_IC[n], 'pix')}</button>` : ''}${esc(text)}${POPS[n] ? `<span class="pop">${esc(POPS[n])}</span>` : ''}</p>`;

/* ---------- chrome ---------- */
export const gate = (c) => `
<div id="gate" class="gate">
  <div class="gate-box glass">
    <canvas class="gate-mark" data-mark-loop aria-hidden="true"></canvas>
    <p class="gate-name">Studio <b>MESO.</b></p>
    <div class="gate-bar"><i id="gbar"></i></div>
    <div class="gate-btns">
      <button class="btn btn-primary" id="enterS" type="button">Enter with sound</button>
      <button class="btn" id="enterQ" type="button">Enter quietly</button>
    </div>
    <p class="gate-note">Best with headphones, in Chrome or Safari.</p>
  </div>
</div>`;

export const nav = (c, { home = true, cur = '' } = {}) => {
  const link = (p) =>
    `<a href="${p.href}"${p.href === cur ? ' class="cur" aria-current="page"' : ''}>${esc(p.label)}</a>`;
  return `
<nav class="nav glass${home ? ' hide' : ''}" id="nav" aria-label="Main">
  <a class="nav-logo" href="${home ? '#hero' : './'}" aria-label="Studio MESO, ${home ? 'back to top' : 'home'}"><canvas class="nav-mark" data-mark-loop aria-hidden="true"></canvas><span class="nav-word" aria-hidden="true"><small>Studio</small><b>MESO<i>.</i></b></span></a>
  <div class="nav-links" id="links">${map(PAGES, link)}</div>
  <button class="btn btn-icon" id="mode" type="button" aria-label="Switch to day mode"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path id="modeP" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>
  ${home ? `<button class="btn btn-icon btn-snd" id="snd" type="button" aria-pressed="false"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="snd-l">Sound off</span></button>` : ''}
  ${btn(home ? '#enquire' : 'contact/', "Let's talk", 'btn-primary btn-sm')}
  <button class="btn btn-icon burger" id="burger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="menu"><span aria-hidden="true"><i></i><i></i><i></i></span></button>
</nav>
<div class="menu" id="menu" role="dialog" aria-modal="true" aria-label="Menu" hidden>
  <div class="menu-in">
    <ol class="menu-links">${map([{ href: home ? '#hero' : './', label: 'Home' }, ...PAGES], (n, i) => `<li style="--i:${i}"><a href="${esc(n.href)}"${n.href === cur ? ' aria-current="page"' : ''}><span class="mono">${String(i + 1).padStart(2, '0')}</span>${esc(n.label)}</a></li>`)}</ol>
    ${home ? `<div class="menu-sec"><p class="mono">On this page</p><div>${map(c.nav.filter((n) => n.href !== '#projects'), (n) => `<a href="${esc(n.href)}">${esc(n.label)}</a>`)}</div></div>` : ''}
    <div class="menu-foot">
      <p>Got a project, a show coming up, or just an idea?</p>
      ${connectTags(c)}
    </div>
  </div>
</div>
<button class="to-top" id="toTop" type="button" aria-label="Back to the top" hidden>${icon('arrow')}<span>Top</span></button>`;
};

/** Little "mail / message / connect" tags, reused wherever a nudge to get in touch fits. */
export const connectTags = (c, cls = '') => {
  const k = c.contact;
  const li = (c.social || []).find((x) => x.id === 'linkedin');
  const ext = 'target="_blank" rel="noopener"';
  return `<div class="ctags ${cls}">
    <a class="ctag" href="mailto:${esc(k.email)}" data-ev="email">${icon('mail')}<span>Mail us</span></a>
    <a class="ctag" href="https://wa.me/${esc(k.whatsapp)}" ${ext}>${icon('whatsapp')}<span>Message</span></a>
    <a class="ctag" href="tel:${esc(k.phone)}">${icon('phone')}<span>Call</span></a>
    ${li ? `<a class="ctag" href="${esc(li.url)}" ${ext}>${icon('linkedin')}<span>Connect</span></a>` : ''}
  </div>`;
};

/* ---------- scroll story ---------- */
export const hero = (c) => `
<section id="hero" class="hero">
  <div class="stick">
    <h1 class="sr">${esc(c.hero.h1)}</h1>
    <div class="hero-copy" id="hcopy">
      <p>${esc(c.hero.intro)}</p>
      <div class="cue"><i></i>${esc(c.hero.cue)}</div>
    </div>
    <p class="hero-tag" id="tag">${rich(c.hero.tagline)}</p>
    ${heroStill()}
  </div>
</section>`;

/** The mark as still blocks: shown while the 3D loads on phones, and instead of
 *  the 3D on slow phones (html.gl-wait / html.no3d, see main.js). */
const heroStill = () => {
  const h = +(10 * GLYPH_ASPECT).toFixed(2);
  const rects = GLYPH.flatMap((row, y) =>
    [...row].map((ch, x) => (ch === '#' ? `<rect x="${x * 10 + 0.6}" y="${+(y * h + 0.6).toFixed(2)}" width="8.8" height="${+(h - 1.2).toFixed(2)}" rx="1" style="--d:${(x + y) * 0.05}s"/>` : '')),
  ).join('');
  return `<div class="hero-still" aria-hidden="true"><svg viewBox="0 0 100 ${+(9 * h).toFixed(2)}">${rects}</svg></div>`;
};

/** Pixel icons (8 x 8, MESO blocks): # = brand orange, + = ink. */
const PIX = {
  eye: ['........', '..####..', '.#....#.', '#..++..#', '#..++..#', '.#....#.', '..####..', '........'],
  steps: ['......##', '......##', '....####', '....#...', '..####..', '..#.....', '####....', '#.......'],
  spark: ['...#....', '...#....', '.#.#.#..', '..###...', '#######.', '..###...', '.#.#.#..', '...#....'],
  heart: ['........', '.##..##.', '########', '########', '.######.', '..####..', '...##...', '........'],
  bubble: ['########', '#......#', '#.++++.#', '#......#', '#.+++..#', '#......#', '####.###', '...##...'],
  puzzle: ['..##....', '..##....', '######..', '#....###', '#....###', '######..', '..##....', '..##....'],
  trophy: ['#.####.#', '#.####.#', '.######.', '..####..', '...##...', '...##...', '..####..', '.######.'],
  gem: ['..####..', '.#.##.#.', '########', '#.#..#.#', '.#....#.', '..#..#..', '...##...', '........'],
  hammer: ['.######.', '.######.', '.##.....', '...#....', '...#....', '...#....', '...#....', '...#....'],
  globe: ['..####..', '.#.##.#.', '#..##..#', '########', '#..##..#', '#..##..#', '.#.##.#.', '..####..'],
  people: ['.##..##.', '.##..##.', '........', '####.###', '####.###', '.##..##.', '.##..##.', '........'],
  frame: ['########', '#......#', '#.+..+.#', '#..++..#', '#.++++.#', '#++++++#', '#......#', '########'],
  book: ['.###.###', '#...#...', '#.+.#.+.', '#...#...', '#.+.#.+.', '#...#...', '.###.###', '....#...'],
  pad: ['.######.', '#......#', '#.#..+.#', '##.#+.+#', '#.#..+.#', '#......#', '.######.', '........'],
  hand: ['...#.#..', '..##.##.', '.#######', '########', '########', '.#######', '..######', '...####.'],
  bell: ['...##...', '..####..', '.######.', '.######.', '.######.', '########', '........', '...##...'],
  pin: ['..####..', '.#....#.', '#..++..#', '#..++..#', '.#....#.', '..#..#..', '...##...', '...##...'],
  key: ['.####...', '#....#..', '#.++.#..', '#....#..', '.####...', '...#....', '...###..', '...##...'],
  up: ['....#...', '...###..', '..#####.', '....#...', '.+..#...', '.+..#.+.', '.+.+#.+.', '.+.+#.+.'],
};
export const pix = (name, cls = 'pix') => {
  const g = PIX[name];
  if (!g) return '';
  let r = '';
  g.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== '.')
        r += `<rect x="${x}" y="${y}" width="1" height="1" class="${ch === '+' ? 'k' : 'o'}" style="--n:${x + y}"/>`;
    }),
  );
  return `<svg class="${cls}" viewBox="0 0 8 8" aria-hidden="true">${r}</svg>`;
};

export const build = (c) => {
  const p = c.process,
    n = p.stages.length,
    s0 = p.stages[0];
  return `
<section id="build" class="build" aria-label="How we work">
  <div class="stick">
    <div class="pcol glass" id="pcol">
      <p class="lbl">${esc(p.label)}</p>
      <h2>${rich(p.title)}</h2>
      <p class="pintro">${esc(p.text)}</p>
      <div class="pstage" id="cap"><small id="cst">Step 1 of ${n}</small><div id="cbody"><div class="swap"><b class="pk">${esc(s0.kicker)}</b><h3>${esc(s0.title)}</h3><p>${esc(s0.text)}</p></div></div></div>
    </div>
    <div class="pbar" id="steps" aria-hidden="true">
      <p class="pbar-h">${esc(p.stepsLabel)}</p>
      <div class="pbar-rail"><span class="pbar-fill" id="pfill"></span><span class="pbar-dot" id="pct" data-n="0%"><i></i><i></i><i></i><i></i></span>
        <ol>${map(p.stages, (st, i) => `<li style="--y:${((i + 0.5) / n).toFixed(4)}"><i></i><b>${esc(st.title)}</b></li>`)}</ol>
      </div>
    </div>
    <div class="close" id="close">
      <div class="close-l glass"><p class="lbl">${esc(p.closing.label)}</p><p class="promise">${rich(p.closing.promise)}</p><h3>${rich(p.closing.title)}</h3><p>${esc(p.closing.text)}</p></div>
      <ul class="kw" id="kw">${map(p.outcomes, (o, i) => `<li><button type="button" class="kw-b" data-kw="${i}" aria-label="${esc(o.title)}: see how">${pix(o.icon, 'pix kw-ic')}<div><b>${esc(o.title)}</b><span>${esc(o.text)}</span><i class="kw-how">See how ${arrow}</i></div></button></li>`)}</ul>
      <div class="kw-demo glass" id="kwDemo" hidden><button type="button" class="brief-x kw-x" aria-label="Close">${icon('close')}</button><canvas id="kwCv" width="360" height="200"></canvas><b id="kwT"></b><p id="kwP"></p></div>
    </div>
  </div>
  <ol class="sr">${map(p.stages, (s) => `<li><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`)}</ol>
</section>`;
};

/* ---------- content bands ---------- */
export const studio = (c) => `
<section id="studio" class="band">
  <div class="wrap panel glass" data-rv>
    ${lbl(1, c.studio.label)}
    <div class="stats">${map(c.stats, (x) => `<div><b>${esc(x.value)}</b><span>${esc(x.label)}</span></div>`)}</div>
    <p class="mani" id="mani">${esc(c.studio.manifesto)}</p>
    ${c.studio.stepsTitle ? `<h3 class="steps-h" data-rv>${rich(c.studio.stepsTitle)}</h3>` : ''}
    <div class="pillars" style="--n:${c.studio.pillars.length}">${map(c.studio.pillars, (p, i) => `<div class="pill" data-rv style="--d:${((i % 3) * 0.18).toFixed(2)}s;--i:${i % 3}"><span class="pill-n">Step 0${i + 1}</span>${pix(p.icon, 'pix pill-ic')}<div class="pill-t"><h3>${rich(p.title)}</h3><p>${esc(p.text)}</p>${p.tags ? `<ul class="pill-tags">${map(p.tags, (t) => `<li>${esc(t)}</li>`)}</ul>` : ''}</div><i class="pill-stair" aria-hidden="true"></i></div>`)}</div>
  </div>
</section>`;

/* the people on site: pixel crew with hard hats, each with their tool */
const SITE_CREW = [
  ['Site supervisors', 'Keep every install on time and on drawing.', '#ffd76a', 'clip'],
  ['Carpenters', 'Build the bones of every stand and store.', '#f1582d', 'hammer'],
  ['Painters and finishers', 'The last coat that makes it feel premium.', '#2fb8ff', 'brush'],
  ['Electricians', 'Every light, screen and socket, safe and tidy.', '#ffc21a', 'bolt'],
  ['Metal fabricators', 'Frames, trusses and the strong bits you never see.', '#9aa3ad', 'weld'],
  ['Print and graphics partners', 'Big, crisp, colour-true graphics.', '#ff3d8b', 'roll'],
  ['Lighting and AV vendors', 'Screens, sound and light that set the mood.', '#9b5cff', 'bulb'],
  ['Logistics and transport', 'Getting it all there, across India and abroad.', '#46d37a', 'box'],
];
const worker = (shirt, tool) => {
  const R = (x, y, c, w = 1, h = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const skin = '#c98b63';
  let g = R(3, 0, '#ffb000', 4, 1) + R(2, 1, '#ffb000', 6, 1) + R(1, 2, '#e09a00', 8, 1); // hard hat
  g += R(3, 3, skin, 4, 3) + R(4, 4, '#2a1b16') + R(6, 4, '#2a1b16') + R(4, 5, '#7a3e22', 2, 0.5);
  g += R(2, 6, shirt, 6, 4) + R(3, 6, '#f6f3ef', 0.5, 4) + R(6.5, 6, '#f6f3ef', 0.5, 4); // hi-vis stripes
  g +=
    R(3, 10, '#3a3a48', 1.6, 2) +
    R(5.4, 10, '#3a3a48', 1.6, 2) +
    R(2.6, 12, '#2a1b16', 2, 0.8) +
    R(5.2, 12, '#2a1b16', 2, 0.8);
  g += R(1, 7, shirt, 1, 2);
  const T = {
    hammer: R(0, 0, '#7a4a2a', 1, 4) + R(-1, -1, '#9aa3ad', 3, 1.4),
    brush: R(0, 0, '#7a4a2a', 1, 3) + R(-0.5, -1.5, '#2fb8ff', 2, 1.6),
    bolt: R(0, -1, '#ffc21a', 1.4, 1.6) + R(0.6, 0.4, '#ffc21a', 1.4, 1.6),
    weld: R(0, 0, '#9aa3ad', 1, 3) + R(0, -1, '#ffd76a', 1, 1),
    roll: R(-1, -1, '#ff3d8b', 3, 1.4) + R(0, 0.4, '#7a4a2a', 1, 2.6),
    bulb: R(-0.5, -1.5, '#ffd76a', 2, 2) + R(0, 0.5, '#9aa3ad', 1, 1),
    box: R(-1.5, -1, '#c98b4a', 3, 2.6) + R(-1.5, -0.2, '#9a6a3a', 3, 0.4),
    clip: R(-1, -1, '#f6f3ef', 2.4, 3) + R(-0.6, -0.2, '#9aa3ad', 1.6, 0.3) + R(-0.6, 0.6, '#9aa3ad', 1.6, 0.3),
  };
  g += `<g class="sc-tool" transform="translate(8.5 6)">${R(-0.5, 1, shirt, 1, 2)}<g class="sc-t">${T[tool]}</g></g>`;
  return `<svg class="sc-fig" viewBox="-1.5 -2 13 15.5" aria-hidden="true"><g class="sc-body">${g}</g></svg>`;
};
const siteCrew = () => `
    <div class="site-crew">
      <div class="site-h" data-rv><p class="lbl">On site, every time<span class="pop">The hands that make the drawings real.</span></p><h3>And the crew you’ll meet <em>on site.</em></h3><p>Our own site team and the trusted vendors we’ve worked with for years. Same faces, project after project.</p></div>
      <ul class="sc-list">${SITE_CREW.map(([n, t, c, tool], i) => `<li class="sc" style="--i:${i}" tabindex="0">${worker(c, tool)}<b>${esc(n)}</b><span>${esc(t)}</span></li>`).join('')}</ul>
    </div>`;

const member = (m, i) => `
<figure class="mem" data-rv tabindex="0" data-think="${esc((m.thoughts || []).join('|'))}" aria-label="${esc(m.name)}: tap to hear what they are thinking" style="--d:${((i % 4) * 0.12).toFixed(2)}s;--bob:-${(i * 1.3).toFixed(1)}s;--px:${[0.12, -0.08, 0.16, -0.05][i % 4]};--bx:${['8%', '70%', '14%', '62%'][i % 4]};--by:${['10%', '22%', '30%', '6%'][(i + 1) % 4]}">
  <div class="mem-cut">${markBg(i + 1)}<img src="${esc(m.photo)}" alt="${esc(m.name)}, ${esc(m.role)}" loading="lazy" width="400" height="460"></div>
  <figcaption>
    <span class="mem-focus">${esc(m.role)}</span>
    <b class="mem-name">${esc(m.name)}</b>
    <span class="mem-role">${esc(m.focus)}</span>
  </figcaption>
</figure>`;

export const team = (c) => {
  const t = c.team,
    L = t.lead;
  return `
<section id="team" class="band team" aria-label="The team">
  <div class="wrap">
    <div class="team-head" data-rv>${lbl(2, t.label)}<h2>${rich(t.title)}</h2></div>
    <div class="lead">
      <figure class="lead-fig" data-rv><div class="mem-cut lead-cut">${markBg(0)}<img src="${esc(L.photo)}" alt="${esc(L.name)}, ${esc(L.role)}" loading="lazy" width="600" height="700"></div></figure>
      <div class="lead-t" data-rv style="--d:.15s">
        <span class="mem-focus">${esc(L.role)}</span>
        <b class="lead-name">${esc(L.name)}</b><span class="mem-role">${esc(L.focus)}</span>
        <p>${esc(L.summary)}</p>
        ${btn('#kajal', `Read her profile ${arrow}`)}
      </div>
    </div>
    <div class="crew" id="crew">${map(t.members, member)}</div>
    ${siteCrew()}
    <div class="ct-strip" data-rv><p>Want this lot on your project?</p>${connectTags(c)}</div>
  </div>
</section>`;
};

/** Featured projects in the order of the disciplines (services.items), so each 3D model builds once. */
export const featuredByDiscipline = (c) => {
  const order = c.services.items.map((x) => x.model);
  const rank = (p) => (order.indexOf(p.model) + 1 || 99) * 1000;
  return c.projects
    .map((p, i) => [p, i])
    .filter(([p]) => p.featured)
    .sort((x, y) => rank(x[0]) + x[1] - (rank(y[0]) + y[1]))
    .map(([p]) => p);
};

export const work = (c) => {
  const w = c.work;
  const featured = featuredByDiscipline(c);
  const ds = c.services.items;
  const d0 = ds.find((d) => d.model === featured[0].model) || ds[0];
  return `
<section id="work" class="work" aria-label="Featured projects" style="--n:${featured.length}">
  <div class="stick">
    <p class="dword" id="dword" aria-hidden="true">${esc(d0.short)}</p>
    <div class="work-head">
      <div>${lbl(3, w.label)}<h2>${rich(w.title)}</h2></div>
      <div class="wdisc glass" id="wdisc">
        <small class="mono" id="dnum">01 / ${String(ds.length).padStart(2, '0')}</small>
        <h3 id="dtitle">${esc(d0.title)}</h3>
        <ol class="dindex" id="dindex">${map(ds, (d, i) => `<li data-m="${esc(d.model)}"${i === 0 ? ' class="on"' : ''}><span class="mono">${String(i + 1).padStart(2, '0')}</span>${esc(d.short)}</li>`)}</ol>
      </div>
    </div>
    <div class="ring-stage"><div class="ring" id="ring">${map(
      featured,
      (p, i) => `
      <a class="slide" href="#projects" data-k="${esc(p.id)}" data-m="${esc(p.model)}" data-i="${i}" style="--r:${p.ratio}">
        <span class="slide-ph"><img src="${esc(p.image)}" alt="${esc(p.name)}, ${esc(p.type)}" loading="lazy"><span class="tiles" aria-hidden="true"></span></span>
      </a>`,
    )}
      <a class="slide slide-you" href="#enquire" data-k="" data-m="you" data-i="${featured.length}" style="--r:1.4">
        <span class="slide-ph"><canvas data-mark-loop aria-hidden="true"></canvas><b>Your project <em>could be here.</em></b><small>${esc(w.youText || 'The next space we feature could be yours. Tell us about it.')}</small></span>
      </a>
    </div></div>
    <div class="work-foot">
      <div class="now" aria-live="polite"><span class="mono" id="wIdx">01 / ${String(featured.length).padStart(2, '0')}</span><b id="wName">${esc(featured[0].name)}</b><span id="wType">${esc(featured[0].type)}</span><em class="ind" id="wInd">${esc(featured[0].industry || '')}</em></div>
      <div class="wbar"><i id="wbar"></i></div>
  <p class="wquote" id="wQuote" data-closing="${esc(w.closing || '')}" aria-live="polite">${esc(featured[0].line || '')}</p>
      ${btn('#projects', `Open the library ${arrow}`, 'btn-sm')}
    </div>
    <ol class="sr">${map(featured, (p) => `<li>${esc(p.name)}: ${esc(p.type)}</li>`)}</ol>
  </div>
</section>`;
};

/** Great-circle distance in km between two {lat, lon} points. */
const distKm = (a, b) => {
  const r = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

export const map3d = (c) => {
  const L = c.locations;
  const countries = new Set(L.places.map((p) => p.country)).size;
  return `
<section id="map" class="band map" aria-label="${esc(plain(L.title))}">
  <div class="wrap map-grid">
    <div class="map-t" data-rv>
      ${lbl(4, L.label)}
      <h2>${rich(L.title)}</h2>
      <p>${esc(L.text)}</p>
      ${L.purpose ? `<p class="purpose">${rich(L.purpose)}</p>` : ''}
      <ul class="places" id="places">${map(L.places, (p, i) => {
        const home = L.places.find((x) => x.id === 'delhi') || L.places[0];
        const km = Math.round(distKm(home, p));
        const imgs = (p.projects || [])
          .map((id) => c.projects.find((x) => x.id === id))
          .filter(Boolean)
          .slice(0, 3);
        return `<li><button type="button" data-i="${i}"><span class="mono">${String(i + 1).padStart(2, '0')}</span><b>${esc(p.city)}</b><i>${esc(p.country)}</i></button><div class="pl-more"><div><p class="pl-km">${p === home ? '<b>Home base.</b> Where every idea starts.' : `<b>${km.toLocaleString('en-IN')} km</b> from our studio, and we still showed up.`}</p><p>${esc(p.note)}</p>${imgs.length ? `<span class="pl-th">${map(imgs, (x) => `<img src="${esc(x.image)}" alt="${esc(x.name)}" loading="lazy">`)}</span>` : ''}</div></div></li>`;
      })}</ul>
      <div class="pl-card" id="plCard" aria-live="polite"></div>
      <p class="mono map-meta">${L.places.length} cities · ${countries} ${countries === 1 ? 'country' : 'countries'}</p>
    </div>
    <div class="globe-wrap" data-rv><canvas id="globe" aria-label="Interactive globe of project locations" role="img"></canvas><div class="globe-tip glass" id="gtip" hidden></div><p class="globe-hint mono">Drag to turn · tap a block</p></div>
  </div>
</section>`;
};

/* A big pixel trophy that builds itself block by block (awards.js) */
const TROPHY = [
  '...hhhhhhhhhhh...',
  '..hoooooooooood..',
  'oohooooooooooodoo',
  'o.hoooooyoooood.o',
  'o.hooooyyyooood.o',
  '.ohoooooyooooodo.',
  '..hoooooooooood..',
  '...hoooooooood...',
  '....hoooooood....',
  '......hoood......',
  '.......hod.......',
  '.......hod.......',
  '.....hoooood.....',
  '....hkkkkkkkd....',
  '....hkykkkykd....',
  '...hoooooooood...',
];
const bigTrophy = () => {
  let r = '',
    clip = '';
  TROPHY.forEach((row, y) => {
    const off = 0;
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const X = x + off;
      const c = ch;
      r += `<rect x="${X}" y="${y}" width="1.02" height="1.02" class="${c}" style="--n:${(15 - y) * 3 + ((x * 7) % 5)}"/>`;
      clip += `<rect x="${X}" y="${y}" width="1.02" height="1.02"/>`;
    });
  });
  return `<button type="button" class="trophy" id="trophy" aria-label="Celebrate our awards"><svg viewBox="-1 -1 19 18"><defs><clipPath id="tClip">${clip}</clipPath></defs><g class="t-cells">${r}</g><g clip-path="url(#tClip)"><rect class="t-shine" x="-6" y="-2" width="3" height="22" transform="skewX(-20)"/></g></svg><span class="t-glow" aria-hidden="true"></span></button>`;
};

export const recognition = (c) => {
  const r = c.recognition;
  return `
<section id="recognition" class="band">
  <div class="wrap panel glass" data-rv>
    <div class="sec-head"><div>${lbl(6, r.label)}<h2>${rich(r.title)}</h2></div><p>${esc(r.text)}</p></div>
    <div class="landmarks">${map(r.landmarks, (l) => `<article data-rv><span class="mono">${esc(l.year)}</span><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p></article>`)}</div>
    <div class="aw-hero">${bigTrophy()}<div class="aw-tally" data-rv>${(() => {
      const g = r.items.filter((a) => a.award.toLowerCase().startsWith('gold')).length;
      return `<div><b>${g}×</b><span>Gold</span></div><div><b>${r.items.length - g}×</b><span>Bronze</span></div><div><b>${r.landmarks.length}</b><span>National pitches won</span></div><p class="woo" aria-hidden="true">Woohoo!<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></p>`;
    })()}</div><p class="aw-tap">Go on, tap the trophy.</p></div>
    <ol class="awards">${map(r.items, (a, i) => {
      const t = a.award.toLowerCase().startsWith('gold') ? 'g' : 'b';
      return `<li class="aw aw-${t}" data-rv style="--d:${(i % 4) * 0.08}s">${pix('trophy', 'pix aw-ic')}<span class="mono">${esc(a.year)}</span><b>${esc(a.award)}</b><span class="aw-ev">${esc(a.event)}</span><i>${esc(a.client)}</i></li>`;
    })}</ol>
    <p class="more-than" data-rv>${rich(r.more || 'And honestly? <em>We do more than we show here.</em> Ask us about the rest.')}</p>
  </div>
</section>`;
};

/**
 * "Six disciplines. One studio." The six discipline names flash through one
 * slot, then settle into "One studio." while six MESO blocks slide together
 * into one. Screen readers get the plain title.
 */
const oneStudio = (s) => {
  const [lead, last] = plain(s.title).split(/(?<=\.)\s+/);
  return `<h2 class="one" data-rv><span class="sr">${esc(plain(s.title))}</span><span aria-hidden="true">${esc(lead)} <span class="one-slot">${map(s.items, (it, i) => `<i style="--i:${i}">${esc(it.short)}</i>`)}<em style="--i:${s.items.length}">${esc(last || '')}</em></span></span><span class="one-blocks" aria-hidden="true">${map(s.items, (it, i) => `<b style="--i:${i};--c:${i % 3};--r:${Math.floor(i / 3)}"><i>${esc(it.short)}</i></b>`)}</span></h2>`;
};

export const services = (c) => {
  const s = c.services;
  return `
<section id="services" class="band">
  <div class="wrap panel glass" data-rv>
    <div class="sec-head"><div>${lbl(5, s.label)}${oneStudio(s)}</div><p data-rv>${esc(s.text)}</p></div>
    <div class="rows" id="rows">${map(
      s.items,
      (it, i) => `
      <div class="row${i === 0 ? ' open' : ''}" data-rv role="button" tabindex="0" aria-expanded="${i === 0}" style="--d:${(i % 3) * 0.12}s">
        <h3><span class="row-th" aria-hidden="true"><img src="${esc(it.image)}" alt="" decoding="async"></span>${esc(it.title)}</h3><p>${esc(it.text)}</p><span class="row-ar" aria-hidden="true">${icon('arrow')}</span>
        <div class="more"><div><img src="${esc(it.image)}" alt="${esc(it.title)} by Studio MESO" decoding="async"><div class="more-t"><p class="lbl">What you get</p><p class="more-promise">${esc(it.promise)}</p><ul class="more-pts">${map(it.points, (pt) => `<li>${rich(pt)}</li>`)}</ul><p class="more-common">${esc(s.common)}</p><div class="btn-row">${btn('#projects', `See related projects ${arrow}`, 'btn-sm', `data-cat="${esc(it.category)}"`)}${it.seo ? btn(`services/${esc(it.seo.slug)}/`, `About ${esc(it.short.toLowerCase())} design`, 'btn-sm') : ''}</div></div></div></div>
      </div>`,
    )}
    </div>
    ${serviceWays(c)}
  </div>
</section>`;
};

/** Ways to work with us (turnkey, design & build, consultancy) and the communication services. */
const serviceWays = (c) => {
  const w = c.services.ways;
  if (!w) return '';
  const all = w.groups.flatMap((g) => g.items.map((x) => x.title));
  const tick = map([...all, ...all], (t) => `<span>${esc(t)}</span>`);
  return `
    <div class="ways">
      <div class="ways-tick" aria-hidden="true"><div>${tick}</div></div>
      <h3 class="ways-h" data-rv>${rich(w.title)}</h3>
      ${map(
        w.groups,
        (g, gi) => `
      <p class="lbl ways-l">${esc(g.label)}</p>
      <ul class="ways-g ways-g${gi}">${map(
        g.items,
        (it, i) =>
          `<li class="way" data-rv style="--d:${(i * 0.12).toFixed(2)}s">${pix(it.icon, 'pix way-ic')}<b>${esc(it.title)}</b><p>${esc(it.text)}</p></li>`,
      )}</ul>`,
      )}
      <div class="ways-cta" data-rv><p>Not sure which one you need? <b>Tell us about it.</b></p>${connectTags(c)}</div>
    </div>`;
};

export const clients = (c) => {
  const k = c.clients;
  const face = (l) =>
    l.image ? `<img src="${esc(l.image)}" alt="${esc(l.name)}" loading="lazy">` : `<span>${esc(l.name)}</span>`;
  const tile = (l) =>
    `<div class="tile"><div class="tile-in"><div class="tile-f">${face(l)}</div><div class="tile-b" aria-hidden="true"></div></div></div>`;
  return `
<section id="clients" class="band">
  <div class="wrap" data-rv>
    <div class="sec-head"><div>${lbl(8, k.label)}<h2>${rich(k.title)}</h2></div><p>${esc(k.text)}</p></div>
    <div class="wall" id="wall">${map(
      k.groups,
      (g, i) =>
        `<div class="wg"><h3 class="wg-h"><span class="mono">${String(i + 1).padStart(2, '0')}</span>${esc(g.name)}<small>${g.items.length} clients</small></h3><div class="wg-grid">${map(g.items, tile)}</div></div>`,
    )}</div>
    <p class="love" data-rv>${rich(k.love || 'Years later, they still call us. <em>They still love us.</em>')}</p>
    <div class="ct-strip center" data-rv><p>Your logo could be next.</p>${connectTags(c)}</div>
  </div>
</section>`;
};

/** Knowledge series: a quiet editorial shelf for readers who want the "why".
 *  One lead story, the rest as a row; each links to its own static page. */
export const insights = (c) => {
  const k = c.insights;
  if (!k?.items?.length) return '';
  const [lead, ...rest] = k.items;
  const meta = (it) =>
    `<span class="ins-meta"><span class="mono">${esc(it.kicker)}</span><span>${it.readMin} min read</span></span>`;
  // the gist, for people who won't read: a big number, then problem -> design -> impact
  const gist = (it) =>
    it.gist
      ? `<span class="gist"><span class="gist-v"><b>${esc(it.gist.v)}</b><small>${esc(it.gist.l)}</small></span><span class="gist-ch">${map(it.gist.chain, (x, i) => `<span style="--i:${i}"><i>${['Today', 'With design', 'The result'][i]}</i>${esc(x)}</span>`)}</span></span>`
      : '';
  return `
<section id="insights" class="band insights">
  <div class="wrap">
    <div class="sec-head"><div>${lbl(7, k.label)}<h2>${rich(k.title)}</h2></div><p>${esc(k.text)}</p></div>
    <a class="ins-lead glass" href="insights/${esc(lead.slug)}/" data-rv>
      <span class="ins-img"><img src="${esc(lead.image)}" alt="${esc(lead.imageAlt || lead.title)}" loading="lazy"></span>
      <span class="ins-body">${meta(lead)}<h3>${esc(lead.title)}</h3>${gist(lead)}<p>${esc(lead.summary)}</p><span class="ins-go">Read the study ${arrow}</span></span>
    </a>
    <div class="ins-shelf">
    <div class="ins-row" id="insRow" data-rv>${map(
      rest,
      (it) => `
      <a class="ins-card" href="insights/${esc(it.slug)}/">
        <span class="ins-img"><img src="${esc(it.image)}" alt="${esc(it.imageAlt || `Illustration for ${it.title}`)}" loading="lazy"></span>
        ${meta(it)}<h3>${esc(it.title)}</h3>${gist(it)}
      </a>`,
    )}
    </div>
    <div class="ins-nav"><button class="btn btn-icon" type="button" data-ins="-1" aria-label="Previous studies">${icon('arrow')}</button><button class="btn btn-icon" type="button" data-ins="1" aria-label="Next studies">${icon('arrow')}</button></div>
    </div>
    <p class="ins-all"><a href="insights/">All studies ${arrow}</a></p>
  </div>
</section>`;
};

/** On the radar: the fairs, expos and weeks our clients live by (content/events.json).
 *  Pre-rendered for search engines; src/scripts/features/events.js keeps the
 *  "live now / opens in" badges current and redraws from a fresher data file. */
export const radar = (c) => {
  const k = c.events,
    R = c.radar;
  if (!k || !R?.items?.length) return '';
  const list = visibleEvents(R.items);
  const used = new Set(list.flatMap((x) => x.ev.sectors || []));
  const chips = Object.entries(R.sectors || {}).filter(([key]) => used.has(key));
  return `
<section id="events" class="band radar" data-updated="${esc(R.updated)}">
  <div class="wrap">
    <div class="sec-head"><div>${lbl(12, k.label)}<h2>${rich(k.title)}</h2></div><p>${esc(k.text)}</p></div>
    <div data-rv><div class="ev-chips" role="group" aria-label="Show events for"><button type="button" class="ev-chip on" data-sec="" aria-pressed="true">All<small>${list.length}</small></button>${map(chips, ([key, name]) => `<button type="button" class="ev-chip" data-sec="${esc(key)}" aria-pressed="false">${esc(name)}<small>${list.filter((x) => x.ev.sectors?.includes(key)).length}</small></button>`)}</div></div>
    <div class="ins-shelf ev-shelf" data-rv>
      <div class="ev-row" id="evRow">${list.map((x) => eventCard(x.ev, R.sectors)).join('')}</div>
      <div class="ins-nav"><button class="btn btn-icon" type="button" data-shelf="evRow" data-dir="-1" aria-label="Earlier events">${icon('arrow')}</button><button class="btn btn-icon" type="button" data-shelf="evRow" data-dir="1" aria-label="Later events">${icon('arrow')}</button></div>
    </div>
    <p class="ev-foot-note">${esc(k.foot || '')}</p>
  </div>
</section>`;
};

const socials = (c, cls = 'soc') =>
  `<div class="${cls}">${map(c.social, (s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener me" aria-label="Studio MESO on ${esc(s.label)}">${icon(s.id)}<span>${esc(s.label)}</span></a>`)}</div>`;

/** Closing game: build the MESO mark from falling blocks (src/scripts/features/play.js). */
export const play = (c) => {
  const k = c.play;
  if (!k) return '';
  const pad = (a, label, ic) =>
    `<button class="pad" type="button" data-play="${a}" aria-label="${label}">${ic}</button>`;
  return `
<section id="play" class="band play" aria-label="${esc(plain(k.title))}">
  <div class="wrap panel glass play-grid">
    <div class="play-t">
      ${lbl(9, k.label)}
      <h2>${rich(k.title)}</h2>
      <p>${esc(k.text)}</p>
      <dl class="play-hud"><div><dt>Time</dt><dd id="playTime">0.0s</dd></div><div><dt>Misses</dt><dd id="playMiss">0</dd></div><div><dt>Best</dt><dd id="playBest">–</dd></div></dl>
      <div class="btn-row"><button class="btn btn-primary" id="playBtn" type="button">${esc(k.start)}</button></div>
      <p class="play-help">${esc(k.help)}</p>
      <div class="play-end" id="playEnd" hidden><p id="playEndT"></p>${btn('#enquire', `${esc(k.cta)} ${arrow}`, 'btn-primary btn-sm')}</div>
    </div>
    <div class="play-stage" id="playStage" tabindex="-1">
      <canvas id="playCv" aria-label="Game board: the Studio MESO mark, built block by block"></canvas>
      <div class="pads" aria-label="Game controls">
        ${pad('left', 'Move left', '&#9664;')}${pad('turn', 'Turn', '&#10227;')}${pad('down', 'Drop faster', '&#9660;')}${pad('right', 'Move right', '&#9654;')}
      </div>
    </div>
  </div>
</section>`;
};

/* Meso Jr., the studio's block buddy: built from MESO pixels, waves goodbye. */
/* Meso Jr.: a shaded pixel cube with an antenna light, eyes that follow the
   cursor and a hat that changes with the season (set by season.js). */
const MASCOT = [
  '......a.......',
  '......s.......',
  '..hhhhhhhhhh..',
  '..hooooooood..',
  '..hooooooood..',
  '..hooooooood..',
  '..hcoooooocd..',
  '..hooooooood..',
  '.Lhooooooood..',
  '.Lhooooooood..',
  '..dddddddddd..',
  '...kk....kk...',
];
const HATS = {
  xmas: ['.....rr.......', '....rrrr...ww.', '...rrrrrrrww..', '..wwwwwwwwww..'],
  party: ['......y.......', '.....pyp......', '....yppyy.....', '...ppyyppy....'],
};
const R = (x, y, c, w = 1.03, h = 1.03) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${c}"/>`;
// every face the pet can pull: eyes and mouths are swapped by data-eyes / data-mouth
const EYES = {
  open:
    [4, 8].map((x) => R(x, 4, 'w', 2.03, 2.03)).join('') +
    `<g class="m-pupils">${[4, 8].map((x) => R(x + 0.5, 4.5, 'p', 1, 1)).join('')}</g>`,
  wide:
    [4, 8].map((x) => R(x - 0.3, 3.7, 'w', 2.6, 2.6)).join('') +
    [4, 8].map((x) => R(x + 0.6, 4.6, 'p', 0.8, 0.8)).join(''),
  shut: [4, 8].map((x) => R(x, 5, 'k', 2, 0.6)).join(''),
  happy: [4, 8].map((x) => R(x, 4.2, 'k', 2, 0.6) + R(x, 4.8, 'k', 0.6, 0.8) + R(x + 1.4, 4.8, 'k', 0.6, 0.8)).join(''),
  x: [4, 8]
    .map(
      (x) =>
        R(x, 4, 'k', 0.7, 0.7) +
        R(x + 1.3, 4, 'k', 0.7, 0.7) +
        R(x + 0.65, 4.65, 'k', 0.7, 0.7) +
        R(x, 5.3, 'k', 0.7, 0.7) +
        R(x + 1.3, 5.3, 'k', 0.7, 0.7),
    )
    .join(''),
  love: [4, 8]
    .map(
      (x) =>
        R(x - 0.1, 4, 'r', 0.95, 0.95) +
        R(x + 1.15, 4, 'r', 0.95, 0.95) +
        R(x, 4.8, 'r', 2, 0.7) +
        R(x + 0.5, 5.4, 'r', 1, 0.6),
    )
    .join(''),
  mad:
    [4, 8].map((x) => R(x, 4.4, 'w', 2, 1.6) + R(x + 0.6, 4.9, 'p', 0.9, 0.9)).join('') +
    R(3.8, 3.6, 'k', 1.2, 0.6) +
    R(4.9, 4, 'k', 1.2, 0.6) +
    R(7.9, 4, 'k', 1.2, 0.6) +
    R(9, 3.6, 'k', 1.2, 0.6),
  wink: R(4, 4, 'w', 2.03, 2.03) + R(4.5, 4.5, 'p', 1, 1) + R(8, 5, 'k', 2, 0.6),
  sleepy: [4, 8].map((x) => R(x, 4.9, 'w', 2, 1.1) + R(x, 4.6, 'd', 2, 0.5) + R(x + 0.5, 5.1, 'p', 1, 0.8)).join(''),
  stars: [4, 8].map((x) => R(x + 0.65, 3.9, 'y', 0.7, 2.2) + R(x - 0.1, 4.65, 'y', 2.2, 0.7)).join(''),
};
const MOUTH = {
  smile: R(5, 7, 'k', 1, 0.6) + R(6, 7.4, 'k', 2, 0.6) + R(8, 7, 'k', 1, 0.6),
  grin: R(5, 7, 'k', 4, 1.2) + R(5.4, 7, 'w', 3.2, 0.5),
  open: R(6, 7, 'k', 2, 1.6) + R(6.3, 7.9, 'c', 1.4, 0.6),
  o: R(6.4, 7.2, 'k', 1.2, 1.2),
  flat: R(5.6, 7.4, 'k', 2.8, 0.5),
  frown: R(5, 7.6, 'k', 1, 0.6) + R(6, 7.2, 'k', 2, 0.6) + R(8, 7.6, 'k', 1, 0.6),
  tongue: R(5.6, 7, 'k', 2.8, 0.6) + R(7, 7.6, 'c', 1.1, 1),
  wavy: R(5, 7.4, 'k', 1, 0.5) + R(6, 7, 'k', 1, 0.5) + R(7, 7.4, 'k', 1, 0.5) + R(8, 7, 'k', 1, 0.5),
};
const mascot = (id = '') => {
  let body = '',
    ant = '',
    legs = '',
    larm = '';
  MASCOT.forEach((row, y) =>
    [...row].slice(0, 14).forEach((ch, x) => {
      if (ch === '.') return;
      if (ch === 'a') ant += R(x, y, 'a');
      else if (ch === 's') ant += R(x, y, 'k');
      else if (ch === 'k' && y === 11) legs += R(x, y, 'k');
      else if (ch === 'L') larm += R(x, y, 'o');
      else body += R(x, y, ch);
    }),
  );
  const arm = [
    [12, 8],
    [12, 7],
    [13, 6],
  ]
    .map(([x, y]) => R(x, y, 'o'))
    .join('');
  const hats = Object.entries(HATS)
    .map(
      ([k, rows]) =>
        `<g class="m-hat m-hat-${k}">${rows.map((row, y) => [...row].map((ch, x) => (ch === '.' ? '' : R(x, y - 1.6, ch))).join('')).join('')}</g>`,
    )
    .join('');
  const eyes = Object.entries(EYES)
    .map(([k, v]) => `<g class="m-e m-e-${k}">${v}</g>`)
    .join('');
  const mouths = Object.entries(MOUTH)
    .map(([k, v]) => `<g class="m-m m-m-${k}">${v}</g>`)
    .join('');
  return `<svg class="mascot"${id ? ` id="${id}"` : ''} viewBox="0 -3 14 15" data-eyes="open" data-mouth="smile" role="img" aria-label="Meso Jr., the studio mascot. Click, stroke or drag him."><ellipse class="m-shadow" cx="7" cy="12.1" rx="4.5" ry="0.5"/><g class="m-legs">${legs}</g><g class="m-body"><g class="m-ant">${ant}</g>${body}<g class="m-eyes">${eyes}</g>${mouths}${larm}<g class="m-arm">${arm}</g>${hats}<g class="m-fx"></g></g></svg>`;
};

// the MESO mark, as hover pixels on the follow cards
const FOL_MARK = [
  '##.######.',
  '#.#.#...#.',
  '#.#..##...',
  '#...#...#.',
  '#########.',
  '#.......#.',
  '#####.#.#.',
  '....#...#.',
  '########.#',
]
  .flatMap((row, y) => [...row].map((ch, x) => (ch === '#' ? `<i style="--n:${x + y}"></i>` : '<b></b>')))
  .join('');
const FOLLOW_WHAT = {
  instagram: 'Builds, reels and the behind-the-scenes',
  linkedin: 'Studio news, wins and the people behind them',
  facebook: 'Our story so far, one event at a time',
  x: 'Quick thoughts on design and space',
};

/** The last word on the page: the studio may reach out first, with a campaign made for you. */
const outreach = (c) => {
  const o = c.team.outro;
  if (!o) return '';
  const ig = (c.social || []).find((x) => x.id === 'instagram');
  const li = (c.social || []).find((x) => x.id === 'linkedin');
  const ext = 'target="_blank" rel="noopener"';
  const rows = (o.inbox || []).map(
    ([from, subj, prev], i) =>
      `<li class="ox-row" style="--i:${i}"><span class="ox-av"><img src="img/brand/glyph.png" alt="" width="28" height="28" loading="lazy"></span><span class="ox-m"><b>${esc(from)}</b><span class="ox-s">${i === 0 && o.prioritize ? `<em class="ox-pri">${esc(o.prioritize)}</em>` : ''}${esc(subj)}</span><span class="ox-p">${esc(prev)}</span></span><span class="ox-dot" aria-hidden="true"></span></li>`,
  );
  return `
    <div class="outreach" id="outreach" data-rv>
      <div class="ox-t">
        <p class="ox-k">${esc(o.kicker)}</p>
        <h3>${rich(o.title)}</h3>
        <p class="ox-body">${esc(o.text)}</p>
        ${o.bd ? `<p class="ox-bd"><span class="ox-bd-ic" aria-hidden="true"><i></i></span><span>${esc(o.bd)}</span></p>` : ''}
        ${o.events ? `<p class="ox-events">${pix('frame', 'pix ox-ev-ic')}<span>${esc(o.events)}</span></p>` : ''}
        <div class="btn-row">${btn(`mailto:${c.contact.email}`, `${icon('mail')} ${esc(o.cta)}`, 'btn-primary', 'data-ev="email"')}${ig ? btn(ig.url, `${icon('instagram')} DM us`, '', ext) : ''}${li ? btn(li.url, `${icon('linkedin')} LinkedIn`, '', ext) : ''}</div>
      </div>
      <div class="ox-art" aria-hidden="true">
        <div class="ox-pilot">
          <div class="ox-rider">${mascot()
            .replace('class="mascot"', 'class="mascot pilot"')
            .replace('data-eyes="open"', 'data-eyes="happy"')
            .replace('data-mouth="smile"', 'data-mouth="grin"')
            .replace(
              / role="img" aria-label="[^"]*"/,
              ' aria-hidden="true"',
            )}<i class="ox-goggles"></i><i class="ox-scarf"></i></div>
          <svg class="ox-plane" viewBox="0 0 120 50"><path d="M2 30 118 6 70 44 52 34z" fill="currentColor"/><path d="M52 34 118 6 40 30z" fill="#fff" opacity=".35"/><path d="M40 30l6 16 6-12" fill="currentColor" opacity=".7"/></svg>
          <span class="ox-trail"></span>
        </div>
        <div class="ox-win">
          <div class="ox-bar"><i></i><i></i><i></i><span>Inbox</span><b class="ox-badge">${rows.length} new</b></div>
          <ul class="ox-list">${rows.join('')}</ul>
        </div>
        <div class="ox-env"><div class="ox-flap"></div><div class="ox-card"><b>For you</b><span>A MESO campaign</span></div></div>
      </div>
    </div>`;
};

/** Let's grow together, as the MESO mark: its blocks grow up from the ground
 *  row by row, the mark stands tall for a beat, then settles and grows again (loop). */
const finMark = () => {
  const h = +(10 * GLYPH_ASPECT).toFixed(2);
  const rows = GLYPH.length;
  const rects = GLYPH.flatMap((row, y) =>
    [...row].map((ch, x) =>
      ch === '#'
        ? `<rect x="${x * 10 + 0.7}" y="${+(y * h + 0.7).toFixed(2)}" width="8.6" height="${+(h - 1.4).toFixed(2)}" rx="1.2" style="--d:${((rows - 1 - y) * 0.13 + x * 0.025).toFixed(3)}s"/>`
        : '',
    ),
  ).join('');
  return `<div class="fin-mark" aria-hidden="true"><svg viewBox="-2 -2 104 ${+(rows * h + 6).toFixed(2)}">${rects}<rect class="fin-ground" x="-2" y="${+(rows * h + 2.5).toFixed(2)}" width="104" height="1.5" rx=".75"/></svg></div>`;
};

/** The final big line: let's grow together. */
const finale = (c) => {
  const f = c.team.finale;
  if (!f) return '';
  return `
    <div class="finale" data-rv>
      <p class="fin-k">${esc(f.kicker)}</p>
      <h2 class="fin-h">${rich(f.title)}</h2>
      <p class="fin-w" aria-label="${esc(f.words.join(' '))}">${map(f.words, (w, i) => `<span style="--i:${i};--n:${f.words.length}">${esc(w)}</span>`)}</p>
      ${finMark()}
      ${connectTags(c, 'center')}
    </div>`;
};

export const contact = (c) => {
  const k = c.contact,
    a = k.address;
  const mapUrl =
    k.mapUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(k.mapQuery || `Studio MESO, ${a.street}, ${a.locality} ${a.postalCode}`)}`;
  return `
<section id="contact" class="band contact">
  <div class="wrap panel glass" data-rv>
    <div class="rise" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="--x:${(i * 61) % 100}%;--t:${7 + (i % 5) * 1.6}s;--dl:-${(i * 1.3).toFixed(1)}s;--s:${6 + (i % 4) * 3}px"></i>`).join('')}</div>
    <div class="bye">
      <div class="pet-wrap">${mascot('petA')}<p class="pet-say" aria-live="polite"></p></div>
      <div class="bye-bubble"><b id="byeHi">Hello!</b><p>Thanks for walking all the way through our studio.</p></div>
    </div>
    <div class="dream" data-rv>
      <canvas class="dream-px" id="dreamPx" width="240" height="240" aria-hidden="true"></canvas>
      <div class="dream-t">
        <p class="dream-k">Whatever you’re dreaming up,</p>
        <p class="dream-w"><span class="dream-flip" id="dreamWord">a home.</span></p>
        <p class="dream-s">We’d love to hear about it. <b>Over a cup of chai at the studio, or on a quick video call.</b> Your pick.</p>
        <div class="dream-b">
          <button type="button" class="btn btn-primary mag" data-brief>Fill our project brief ${arrow}</button>
          <a class="btn mag" href="https://wa.me/${esc(c.contact.whatsapp)}?text=${encodeURIComponent('Hi Studio MESO! Could we set up a quick video call about a project?')}" target="_blank" rel="noopener">Book a video call</a>
        </div>
      </div>
    </div>
    ${lbl(10, c.cta.label, 'lbl-c')}
    <h2 data-rv>${rich(c.cta.title)}</h2>
    <p class="sub" data-rv>${esc(c.cta.text)}</p>
    <div class="ctas">
      ${btn('#enquire', `Let's talk ${arrow}`, 'btn-primary mag')}
      ${btn(`https://wa.me/${esc(k.whatsapp)}`, 'WhatsApp us', 'mag', 'target="_blank" rel="noopener"')}
    </div>
    <div class="rc-grid">
      <a class="rc rc-clock" href="tel:${esc(k.phone)}">
        <span class="rc-k">Ring us anytime</span>
        <b class="rc-time" id="reachClock">--:--</b>
        <span class="rc-open" id="reachOpen"><i></i><span>We’re in the studio</span></span>
        <p>It’s that time in Delhi right now. Studio hours are ${esc(k.hours)}, Monday to Saturday. After hours? Ring anyway. If we can pick up, we will.</p>
        <span class="rc-go">${esc(k.phoneDisplay)} ${arrow}</span>
      </a>
      <a class="rc" href="mailto:${esc(k.email)}">
        ${pix('bubble', 'pix rc-ic')}
        <span class="rc-k">Write to us</span>
        <b>Drop us a line. <em>We read every single one.</em></b>
        <p>Briefs, sketches on napkins, half-formed ideas. All welcome.</p>
        <span class="rc-go">${esc(k.email)} ${arrow}</span>
      </a>
      <a class="rc" href="${esc(mapUrl)}" target="_blank" rel="noopener">
        ${pix('heart', 'pix rc-ic')}
        <span class="rc-k">Come say hi</span>
        <b>The chai’s on us. <em>Always.</em></b>
        <p>${esc(addr(a))}</p>
        <span class="rc-go">Get directions ${arrow}</span>
      </a>
    </div>
  </div>
</section>
<section id="follow" class="band follow" aria-label="Follow Studio MESO">
  <div class="wrap">
    ${lbl(11, 'Stay in the loop', 'lbl-c')}
    <h2 class="fol-h" data-rv>We make cool things every week. <em>Honestly? We deserve a follow.</em></h2>
    <p class="fol-sub" data-rv>Builds going up overnight, site visits, first sketches and the occasional chai-fuelled late night. Come along for the ride.</p>
    <div class="fol-grid">${map(
      c.social,
      (s, i) =>
        `<a class="fol fol-${esc(s.id)}" href="${esc(s.url)}" target="_blank" rel="noopener me" style="--i:${i}" data-rv><span class="fol-px" aria-hidden="true">${FOL_MARK}</span><span class="fol-ic">${icon(s.id)}</span><b>${esc(s.label)}</b><span class="fol-what">${esc(FOLLOW_WHAT[s.id] || '')}</span><span class="fol-go">Follow us ${arrow}</span></a>`,
    )}</div>
  </div>
</section>
<section id="season" class="band season" aria-label="Season's greetings">
  <div class="wrap">
    <div class="season-card glass" id="seasonCard">
      <canvas class="season-fx" id="seasonFx" aria-hidden="true"></canvas>
      <div class="season-t">
        <p class="season-k mono" id="seasonK">From all of us</p>
        <h2 id="seasonH">Warm wishes <em>from Delhi.</em></h2>
        <p id="seasonP">Whatever you’re celebrating, we hope it’s a good one.</p>
        <div class="season-count" id="seasonCount" aria-live="off"></div>
        <p class="season-where" id="seasonWhere"></p>
        <p class="season-tod mono" id="seasonTod"></p>
      </div>
      <div class="season-scene"><canvas id="seasonScene" width="300" height="340" aria-label="A little festive scene. Drag the snowman, tap the tree, scoop the snow."></canvas><p class="season-hint mono" id="seasonHint">Tap the scene</p><button type="button" class="btn btn-sm season-full" id="seasonFull"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Screensaver</button></div>
      <ul class="season-next" id="seasonNext"></ul>
      <p class="season-any">No matter the occasion, <em>we’re there building it.</em></p>
    </div>
    <div class="pet-end glass">
      <div class="pet-wrap">${mascot('petB')}<p class="pet-say" aria-live="polite"></p></div>
      <div class="pet-note">
        <p class="lbl">Leave a note<span class="pop">Meso Jr. delivers it personally.</span></p>
        <h3>Liked the site? Hated the sound? <em>Tell us anything.</em></h3>
        <form id="noteForm" class="note-f">
          <textarea id="noteMsg" rows="3" maxlength="1200" placeholder="Your thoughts, a question, or just hi" required></textarea>
          <input id="noteName" placeholder="Your name (optional)" autocomplete="name">
          <div class="note-b"><button class="btn btn-primary btn-sm" type="submit" data-via="mail">Email it ${arrow}</button><button class="btn btn-sm" type="submit" data-via="wa">WhatsApp it</button></div>
          <p class="note-ok" id="noteOk" hidden>Sent off! Meso Jr. is doing a happy dance.</p>
        </form>
      </div>
    </div>
    ${outreach(c)}
    ${finale(c)}
    ${findUs(c)}
    ${siteFooter(c)}
    ${bigMeso()}
  </div>
</section>`;
};

/** The footer's last word: MESO. in blocks, fading out, with a slow wave of light running through it. */
const MESO_PX = {
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
};
const bigMeso = () => {
  let x = 0,
    r = '';
  for (const ch of 'MESO.') {
    const g = MESO_PX[ch];
    g.forEach((row, y) =>
      [...row].forEach((v, dx) => {
        if (v === '#')
          r += `<rect x="${x + dx}" y="${y}" width=".86" height=".86" rx=".12"${ch === '.' ? ' class="dot"' : ''} style="--c:${x + dx};--r:${y}"/>`;
      }),
    );
    x += g[0].length + 1;
  }
  return `<div class="big" aria-hidden="true"><svg viewBox="-.2 -.2 ${x - 0.6} 7.4">${r}</svg></div>`;
};

/** One-line postal address. */
const addr = (a) => [a.building, a.street, `${a.locality}, ${a.region} ${a.postalCode}`].filter(Boolean).join(', ');

/** Where the studio is: a Google Map (loaded only when scrolled near) plus links. */
const findUs = (c) => {
  const a = c.contact.address;
  const full = addr(a);
  const q = encodeURIComponent(c.contact.mapQuery || full);
  // the studio's own Google listing when we have it, else a search for the address
  const open = esc(c.contact.mapUrl || `https://www.google.com/maps/search/?api=1&query=${q}`);
  const ftid = c.contact.mapPlaceFtid ? `&amp;ftid=${encodeURIComponent(c.contact.mapPlaceFtid)}` : '';
  return `<div class="findus glass" id="findus">
      <div class="findus-t">
        <p class="lbl">Find the studio</p>
        <h3>Drop by for <em>chai and drawings.</em></h3>
        <address>${esc(full)}</address>
        <div class="findus-b">
          <a class="btn btn-primary btn-sm" href="${open}" target="_blank" rel="noopener">Open in Google Maps ${arrow}</a>
          <a class="btn btn-sm" href="https://www.google.com/maps/dir/?api=1&amp;destination=${q}" target="_blank" rel="noopener">Get directions</a>
        </div>
      </div>
      <div class="findus-map" data-src="https://maps.google.com/maps?q=${q}${ftid}&amp;z=17&amp;output=embed" aria-label="Map showing Studio MESO at ${esc(a.building || a.street)}, ${esc(a.locality)}">
        <a class="findus-ph" href="${open}" target="_blank" rel="noopener"><span class="findus-pin" aria-hidden="true"></span><span>${esc(a.building || a.street)}<br>${esc(a.locality)} ${esc(a.postalCode)}<br><small>Tap to open the map</small></span></a>
      </div>
    </div>`;
};

export const main = (c) => (
  (POPS = c.pops || {}),
  [hero, build, studio, team, work, map3d, services, recognition, insights, radar, clients, play, contact]
    .map((f) => f(c))
    .join('\n')
);

/* ---------- overlay pages (hash routes) ---------- */
const pageTop = (label, title, pop = '') =>
  `<div class="ptop"><div><p class="lbl">${esc(label)}${pop ? `<span class="pop">${esc(pop)}</span>` : ''}</p><h2>${rich(title)}</h2></div>${btn('#site', `Close ${icon('close')}`, 'btn-sm')}</div>`;

/** The discovery brief: the studio's own requirement sheet as a friendly
 * step-by-step pop-up (src/scripts/features/brief.js). */
export const briefDialog = (c) => {
  const B = c.brief;
  if (!B) return '';
  const field = (f, si, fi) => {
    const [label, type, opts] = f;
    const id = `b${si}_${fi}`;
    if (type === 'c' || type === 'm' || type === 'yn') {
      const o = type === 'yn' ? ['Yes', 'No', 'Not sure'] : opts;
      return `<fieldset class="bf bf-chips" data-k="${esc(label)}" data-t="${type}"><legend>${esc(label)}</legend><div>${map(o, (x) => `<label><input type="${type === 'm' ? 'checkbox' : 'radio'}" name="${id}" value="${esc(x)}"><span>${esc(x)}</span></label>`)}</div>${type === 'yn' ? `<input class="bf-more" name="${id}_n" placeholder="How many, or any detail" aria-label="${esc(label)}, detail">` : ''}</fieldset>`;
    }
    const tag =
      type === 'a'
        ? `<textarea name="${id}" rows="3"></textarea>`
        : `<input name="${id}"${type === 'n' ? ' inputmode="numeric"' : ''}>`;
    return `<label class="bf" data-k="${esc(label)}"><span>${esc(label)}</span>${tag}</label>`;
  };
  return `
<dialog class="brief glass" id="brief" aria-label="Project brief">
  <form method="dialog" class="brief-in" id="briefForm" novalidate>
    <header class="brief-head">
      <div><p class="lbl">Discovery sheet<span class="pop">Ten minutes now saves ten meetings later.</span></p><h2>${rich(B.title)}</h2><p class="brief-intro">${esc(B.intro)}</p></div>
      <button type="button" class="brief-x" data-brief-close aria-label="Close">${icon('close')}</button>
    </header>
    <ol class="brief-steps" id="briefSteps">${map(B.sections, (x, i) => `<li><button type="button" data-go="${i}"><i>${String(i + 1).padStart(2, '0')}</i><span>${esc(x.h)}</span></button></li>`)}<li><button type="button" data-go="${B.sections.length}"><i>✓</i><span>Send</span></button></li></ol>
    <div class="brief-body" data-lenis-prevent>
      ${map(B.sections, (x, si) => `<section class="brief-sec" data-s="${si}"><h3>${esc(x.h)}</h3><p class="brief-say">${esc(x.say)}</p><div class="brief-grid">${map(x.f, (f, fi) => field(f, si, fi))}</div></section>`)}
      <section class="brief-sec brief-done" data-s="${B.sections.length}">
        <h3>All set. <em>Here’s your brief.</em></h3>
        <p class="brief-say">Pick how you’d like to send it. Every option includes everything you filled in.</p>
        <pre class="brief-out" id="briefOut"></pre>
        <div class="brief-send">
          <button type="button" class="btn btn-primary" data-send="file">Download as Word file ${arrow}</button>
          <button type="button" class="btn" data-send="mail">Email it to us</button>
          <button type="button" class="btn" data-send="wa">WhatsApp it</button>
          <button type="button" class="btn" data-send="copy">Copy text</button>
        </div>
        <p class="brief-note" id="briefNote">Tip: download the file first, then attach it to the email that opens.</p>
      </section>
    </div>
    <footer class="brief-foot">
      <div class="brief-bar"><i id="briefBar"></i></div>
      <button type="button" class="btn btn-sm" data-step="-1">Back</button>
      <button type="button" class="btn btn-sm btn-primary" data-step="1">Next ${arrow}</button>
      <button type="button" class="btn btn-sm brief-close-b" data-brief-close>${icon('close')} Close</button>
    </footer>
  </form>
</dialog>`;
};

/** Pop-up reader for insight studies (src/scripts/features/reader.js). */
export const readerDialog = () => `
<dialog class="reader glass" id="reader" aria-label="Insight">
  <div class="reader-top"><p class="lbl">Insights<span class="pop">Grab a chai, this one’s good.</span></p><div class="reader-tools"><a class="btn btn-sm" id="readerPage" href="insights/" target="_blank" rel="noopener">Open as a page</a><button type="button" class="brief-x" data-reader-close aria-label="Close">${icon('close')}</button></div></div>
  <div class="reader-body" id="readerBody" data-lenis-prevent></div>
  <div class="reader-foot"><button type="button" class="btn btn-sm" data-reader-close>${icon('close')} Close</button><button type="button" class="btn btn-sm btn-primary" data-brief data-reader-close>Talk to us about this ${arrow}</button></div>
</dialog>`;

/** a second close at the bottom, near the thumb and the button that opened it */
export const pageDock = () =>
  `<a class="page-dock glass" href="#site" aria-label="Close and return to the site">${icon('close')}<span>Close</span></a>`;

export const pages = (c) => {
  const L = c.team.lead,
    k = c.contact;
  const cats = ['All', ...c.categories];
  return `
<section class="page" data-lenis-prevent id="projects" aria-label="All projects">
  <div class="wrap">
    ${pageTop('Projects', 'Our <em>work.</em>', 'Every one of these started with a hello.')}
    <div class="tabs glass" role="tablist" id="tabs">${map(cats, (x, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-c="${esc(x)}">${esc(x)}</button>`)}<span class="tab-ink" id="tabInk" aria-hidden="true"></span></div>
    <div class="think" id="think">${map(cats, (x, i) => {
      const [h, t] = (c.thinking || {})[x] || ['', ''];
      return h
        ? `<div class="think-i${i === 0 ? ' on' : ''}" data-c="${esc(x)}"><p class="lbl">How we think</p><h3>${esc(h)}</h3><p>${esc(t)}</p></div>`
        : '';
    })}</div>
    <div class="detail" id="detail"><div class="d-media"><img id="dImg" alt=""><div class="d-thumbs" id="dThumbs"></div></div><div><p class="lbl" id="dType"></p><p class="ind" id="dInd"></p><h3 id="dName"></h3><p class="d-where mono" id="dWhere"></p><p id="dText" data-default="${esc(c.work.detailText)}">${esc(c.work.detailText)}</p>${btn('#enquire', 'Enquire about a similar project', 'btn-primary')}</div></div>
    <div class="pgrid" id="pgrid">${map(c.projects, (p) => `<button type="button" class="pc" data-k="${esc(p.id)}" data-c="${esc(p.category)}"><img src="${esc(p.image)}" alt="${esc(p.name)}, ${esc(p.type)}" loading="lazy"><span><b>${esc(p.name)}</b><i>${esc(p.type)}</i>${p.industry ? `<em class="ind">${esc(p.industry)}</em>` : ''}</span></button>`)}</div>
    <div class="reach glass"><div><h3>Seen something you like?</h3><p>Tell us about your space. A real person from the studio replies, usually within the hour.</p></div><div class="btn-row">${btn('#enquire', `Start a project ${arrow}`, 'btn-primary')}${btn(`https://wa.me/${esc(c.contact.whatsapp)}`, 'WhatsApp us', '', 'target="_blank" rel="noopener"')}</div></div>
  </div>
</section>
<section class="page" data-lenis-prevent id="kajal" aria-label="${esc(L.name)}">
  <div class="wrap">
    ${pageTop('Founder', `${L.name.split(' ')[0]} <em>${L.name.split(' ').slice(1).join(' ')}.</em>`, 'Still sketches the first idea herself.')}
    <div class="kgrid">
      <figure class="mem-cut lead-cut">${markBg(3)}<img src="${esc(L.photo)}" alt="${esc(L.name)}" loading="lazy"></figure>
      <div>
        <span class="mem-focus">${esc(L.role)}</span><p class="mem-role">${esc(L.focus)}</p>
        ${map(L.bio, (b) => `<p class="body">${esc(b)}</p>`)}
        <ul class="facts">${map(L.facts, (f) => `<li><b>${esc(f.label)}</b><span>${esc(f.value)}</span></li>`)}</ul>
        <div class="btn-row">${btn('#enquire', `Start a project ${arrow}`, 'btn-primary')}${btn('#projects', 'See the work')}</div>
      </div>
    </div>
  </div>
</section>
<section class="page" data-lenis-prevent id="enquire" aria-label="Start a project">
  <div class="wrap">
    ${pageTop('Start a project', 'Tell us about your <em>space.</em>', 'Best decision you’ll make today.')}
    <p class="body">Every great collaboration starts with a conversation. Or write to ${esc(k.email)}, or call ${esc(k.phoneDisplay)}, ${esc(k.hours)}.</p>
    <button type="button" class="brief-cta glass" data-brief><span><b>Planning something big?</b> Fill our detailed project brief, the same sheet our designers start with.</span><i>Open the brief ${arrow}</i></button>
    ${enquiryForm(c, 'home')}
  </div>
</section>`;
};

/* ---------- floating MESO contact button + sheet ---------- */
export const quick = (c) => {
  const q = c.quickContact,
    k = c.contact;
  return `
<button class="fab" id="fab" type="button" aria-haspopup="dialog" aria-controls="sheet" aria-label="${esc(q.fabLabel)}">
  <span class="fab-ring" aria-hidden="true"></span>
  <canvas class="fab-mark" data-mark-loop aria-hidden="true"></canvas>
  <span class="fab-x" aria-hidden="true">${icon('close')}</span>
  <span class="fab-hint" aria-hidden="true">${esc(q.hint)}</span>
</button>
<div class="fab-time" id="fabTime" aria-hidden="true"><i></i><span></span><b></b></div>
<div class="sheet-scrim" id="scrim" hidden></div>
<div class="sheet glass" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetT" hidden>
  <div class="sheet-grab" aria-hidden="true"></div>
  <div class="sheet-head"><div><p class="sheet-hi" id="sheetHi">Hello!</p><h3 id="sheetT">${esc(q.title)}</h3><div class="sheet-live"><span class="faces" aria-hidden="true">${map([c.team.lead, ...c.team.members.slice(0, 3)], (m) => `<img src="${esc(m.photo)}" alt="" width="28" height="28" loading="lazy">`)}</span><span class="live-t"><b id="sheetClock">--:--</b><span id="sheetTime">${esc(q.text)}</span></span></div></div><button class="btn btn-icon" type="button" data-close aria-label="Close">${icon('close')}</button></div>
  <div class="qa">
    <a class="qa-i" href="tel:${esc(k.phone)}">${icon('phone')}<b>Call</b></a>
    <a class="qa-i" href="https://wa.me/${esc(k.whatsapp)}" target="_blank" rel="noopener">${icon('whatsapp')}<b>WhatsApp</b></a>
    <a class="qa-i" href="mailto:${esc(k.email)}">${icon('mail')}<b>Email</b></a>
    <label class="qa-i" for="upFiles">${icon('camera')}<b>Photos</b></label>
  </div>
  <div class="chat" id="chat">
    <div class="chat-log" id="chatLog" role="log" aria-live="polite"></div>
    <div class="chat-chips" id="chatChips"></div>
    <form class="chat-in" id="chatForm"><input id="chatText" placeholder="Type a message" autocomplete="off" aria-label="Message"><button class="btn btn-primary btn-icon" type="submit" aria-label="Send">${icon('arrow')}</button></form>
  </div>
  <div class="up" id="up">
    <input id="upFiles" class="sr" type="file" accept="image/*" multiple>
    <div class="up-prev" id="upPrev"></div>
    <div class="up-form" id="upForm" hidden>
      <input id="upName" placeholder="Your name" autocomplete="name">
      <input id="upPhone" type="tel" placeholder="Phone number" autocomplete="tel">
      <button class="btn btn-primary" id="upSend" type="button">Send to Studio MESO ${arrow}</button>
      <p class="up-msg" id="upMsg" role="status"></p>
    </div>
  </div>
  ${socials(c, 'soc soc-row')}
</div>`;
};

/* ---------- head: SEO, social cards, structured data ---------- */
export const head = (c) => {
  const s = c.site,
    k = c.contact,
    a = k.address;
  const abs = (p) => new URL(p, s.url).href;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['ProfessionalService', 'LocalBusiness'],
        '@id': abs('#studio'),
        name: s.name,
        url: s.url,
        logo: abs('img/brand/icon-512.png'),
        image: abs(s.ogImage),
        description: s.description,
        email: k.email,
        telephone: k.phone,
        foundingDate: String(s.foundingYear),
        founder: { '@type': 'Person', name: c.team.lead.name, jobTitle: c.team.lead.role },
        address: {
          '@type': 'PostalAddress',
          streetAddress: [a.building, a.street].filter(Boolean).join(', '),
          addressLocality: a.locality,
          addressRegion: a.region,
          postalCode: a.postalCode,
          addressCountry: a.country,
        },
        openingHours: k.hoursSchema,
        areaServed: 'IN',
        sameAs: c.social.map((x) => x.url),
        knowsAbout: c.services.items.map((x) => x.title),
      },
      { '@type': 'WebSite', '@id': abs('#website'), url: s.url, name: s.name, publisher: { '@id': abs('#studio') } },
    ],
  };
  return `
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(s.title)}</title>
<meta name="description" content="${esc(s.description)}">
<meta name="keywords" content="${esc(s.keywords.join(', '))}">
<link rel="canonical" href="${esc(s.url)}">
<meta name="theme-color" content="#16131a">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(s.name)}">
<meta property="og:locale" content="${esc(s.locale)}">
<meta property="og:title" content="${esc(s.title)}">
<meta property="og:description" content="${esc(s.description)}">
<meta property="og:url" content="${esc(s.url)}">
<meta property="og:image" content="${esc(abs(s.ogImage))}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@${esc((c.social.find((x) => x.id === 'x')?.url || '').split('/').pop())}">
<link rel="icon" type="image/png" sizes="32x32" href="img/brand/favicon-32.png">
<link rel="apple-touch-icon" href="img/brand/apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
};

/** The subset of content the browser scripts need at runtime. */
export const runtimeData = (c) => ({
  stages: c.process.stages,
  outcomes: c.process.outcomes,
  projects: c.projects.map(
    ({ id, name, type, category, industry, model, image, images, text, city, country, event, year, line }) => ({
      line,
      industry,
      id,
      name,
      type,
      category,
      model,
      image,
      images,
      text,
      city,
      country,
      event,
      year,
    }),
  ),
  contact: c.contact,
  analytics: c.analytics || {},
  disciplines: c.services.items.map(({ title, short, text, category, model }) => ({
    title,
    short,
    text,
    category,
    model,
  })),
  places: c.locations.places,
  play: c.play,
  chat: { hello: c.quickContact.chatHello, chips: c.quickContact.chatChips, photoTitle: c.quickContact.photoTitle },
});

/** Pages of the site, in menu order. Paths are relative to the site root
 *  (sub-pages set <base href> to the root, so these work from any depth). */
export const PAGES = [
  { href: 'projects/', label: 'Projects' },
  { href: 'about/', label: 'About' },
  { href: 'team/', label: 'Team' },
  { href: 'services/', label: 'Services' },
  { href: 'blog/', label: 'Blog' },
  { href: 'faq/', label: 'FAQ' },
  { href: 'contact/', label: 'Contact' },
];

/** The footer every page shares. */
export const siteFooter = (c) => {
  const k = c.contact,
    a = k.address;
  return `<footer class="foot">
      <div class="foot-logo"><a href="./" aria-label="Studio MESO home">${logo()}</a></div>
      <nav class="foot-pages" aria-label="Site"><h4>Explore</h4><ul>${map(PAGES, (p) => `<li><a href="${p.href}">${esc(p.label)}</a></li>`)}</ul></nav>
      <div><h4>Come say hi</h4><address>${esc(addr(a))}</address><h4>We’re in</h4><p>${esc(k.hours)}, Mon to Sat.</p></div>
      <div><h4>Write anytime</h4><p><a href="mailto:${esc(k.email)}" data-ev="email">${esc(k.email)}</a></p><h4>Ring us</h4><p><a href="tel:${esc(k.phone)}" data-ev="call">${esc(k.phoneDisplay)}</a></p><h4>WhatsApp</h4><p><a href="https://wa.me/${esc(k.whatsapp)}" target="_blank" rel="noopener" data-ev="whatsapp">Message the studio</a></p></div>
      <div><h4>Follow</h4>${socials(c)}</div>
      <div class="legal"><span>© ${c.site.copyrightYear} ${esc(c.site.legalName)}. All rights reserved.</span><span class="legal-links"><a href="privacy/">Privacy</a><button type="button" class="linkish" data-consent-open>Cookie choices</button></span><span>Made with care (and a lot of chai) in Noida.</span></div>
    </footer>`;
};

export { btn, arrow, markBg, socials, addr, bigMeso, findUs, member, lbl };

/** The enquiry form (home page pop-up and contact page share it; src/scripts/features/enquiry.js).
 *  Until contact.enquiryEndpoint is set, nothing is sent from the page: the visitor
 *  gets a ready-made message to send by WhatsApp or email instead. */
export const enquiryForm = (c, source) => {
  const k = c.contact,
    live = !!k.enquiryEndpoint;
  const err = (id) => `<span class="enq-err" id="${id}Err" aria-live="polite"></span>`;
  return `<form class="enq" data-enq data-source="${esc(source)}" novalidate>
  <p class="enq-sum" role="alert" hidden></p>
  <div class="enq-grid">
    <label>Your name *<input name="name" required autocomplete="name" maxlength="120" aria-describedby="${source}NameErr">${err(source + 'Name')}</label>
    <label>Company or brand<input name="company" autocomplete="organization" maxlength="120"></label>
    <label>Email *<input name="email" type="email" required autocomplete="email" maxlength="160" aria-describedby="${source}EmailErr">${err(source + 'Email')}</label>
    <label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="40" placeholder="+91" aria-describedby="${source}PhoneErr">${err(source + 'Phone')}</label>
    <label class="full">What are you planning?<select name="type">${map(c.enquiry.types, (t) => `<option>${esc(t)}</option>`)}</select></label>
    <label class="full">A few lines about the project *<textarea name="message" required minlength="10" maxlength="2000" placeholder="Timeline, location, size, budget range" aria-describedby="${source}MessageErr"></textarea>${err(source + 'Message')}</label>
    <div class="full enq-files">
      <label class="enq-pick">${icon('camera')}<span><b>Add photos of your space</b> <small>Optional. Up to 8 images, 10 MB each.</small></span><input name="photos" type="file" accept="image/*" multiple class="sr" aria-describedby="${source}PhotosErr"></label>
      <div class="enq-prev" aria-live="polite"></div>${err(source + 'Photos')}
    </div>
    ${live && k.whatsappFollowups ? `<label class="full enq-ok"><input name="whatsapp_ok" type="checkbox" value="yes"><span>${esc(c.enquiry.whatsappConsent)}</span></label>` : ''}
    <input name="website" class="enq-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="full enq-actions">
      <button class="btn btn-primary" type="submit">${live ? 'Send enquiry' : 'Continue'} ${arrow}</button>
      <a class="btn" href="https://wa.me/${esc(k.whatsapp)}?text=${encodeURIComponent('Hello Studio MESO, I would like to discuss a project.')}" target="_blank" rel="noopener" data-ev="whatsapp">${icon('whatsapp')} WhatsApp us instead</a>
    </div>
    <p class="full enq-note">${live ? 'We reply within working hours, usually the same day.' : 'Next, you choose how to send it: WhatsApp or email.'} Fields marked * are required.</p>
  </div>
  <div class="enq-ready" hidden tabindex="-1">
    <h3>Almost there. <em>Your enquiry has not been sent yet.</em></h3>
    <p>Choose how to send it. Everything you wrote is filled in for you.</p>
    <div class="enq-actions">
      <a class="btn btn-primary" data-send="wa" target="_blank" rel="noopener">${icon('whatsapp')} Send on WhatsApp</a>
      <a class="btn" data-send="mail">${icon('mail')} Send by email</a>
      <button class="btn" type="button" data-send="copy">Copy text</button>
    </div>
    <p class="enq-photos" hidden>Your photos can’t travel inside a link: attach them in WhatsApp or email after it opens.</p>
    <pre class="enq-text"></pre>
    <p class="enq-alt">Or call <a href="tel:${esc(k.phone)}" data-ev="call">${esc(k.phoneDisplay)}</a> · ${esc(k.email)}</p>
    <button class="btn btn-sm" type="button" data-edit>Edit my enquiry</button>
  </div>
</form>`;
};
