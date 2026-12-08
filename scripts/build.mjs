#!/usr/bin/env node
/**
 * Build: content/site.json + src/ + public/  ->  dist/
 *
 *   npm run build            one-off build
 *   npm run dev              build, then serve dist/ on http://localhost:8080 and rebuild on change
 *
 * No third-party dependencies: Node 18+ only. Steps:
 *   1. validate content (scripts/validate.mjs)
 *   2. render HTML from src/templates/layout.html + src/render/*.mjs
 *   3. concatenate CSS in the order listed in src/styles/index.txt
 *   4. copy src/scripts -> dist/js, public/ -> dist/
 *   5. write service landing pages (src/render/seo.mjs) to dist/services/
 *   6. write sitemap.xml, robots.txt, site.webmanifest
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from './validate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const r = (...p) => join(ROOT, ...p);

async function build() {
  const t0 = Date.now();
  const content = JSON.parse(readFileSync(r('content/site.json'), 'utf8'));
  const problems = validate(content, ROOT);
  if (problems.length) {
    console.error('\nContent errors in content/site.json:\n  - ' + problems.join('\n  - ') + '\n');
    throw new Error('content validation failed');
  }
  // fresh import each build so `npm run dev` picks up renderer edits
  const S = await import(`../src/render/sections.mjs?t=${Date.now()}`);
  const SEO = await import(`../src/render/seo.mjs?t=${Date.now()}`);
  const version = Date.now().toString(36);

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(join(DIST, 'css'), { recursive: true });

  const slots = {
    head: S.head(content),
    gate: S.gate(content),
    nav: S.nav(content),
    main: S.main(content),
    pages: S.pages(content) + S.pageDock() + S.briefDialog(content) + S.readerDialog(),
    quick: S.quick(content),
    data: JSON.stringify(S.runtimeData(content)).replace(/</g, '\\u003c'),
    version,
  };
  const html = readFileSync(r('src/templates/layout.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in slots)) throw new Error(`layout.html uses unknown slot {{${k}}}`);
    return slots[k];
  });
  writeFileSync(join(DIST, 'index.html'), html);

  const order = readFileSync(r('src/styles/index.txt'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  const css = order.map((f) => `/* ==== ${f} ==== */\n` + readFileSync(r('src/styles', f), 'utf8')).join('\n');
  writeFileSync(join(DIST, 'css/site.css'), css);

  cpSync(r('src/scripts'), join(DIST, 'js'), { recursive: true });
  cpSync(r('public'), DIST, { recursive: true });

  // service landing pages + their stylesheet (tokens and buttons are shared with the main site)
  const pageCss = ['tokens.css', 'components/buttons.css', 'page.css']
    .map((f) => `/* ==== ${f} ==== */\n` + readFileSync(r('src/styles', f), 'utf8'))
    .join('\n');
  writeFileSync(join(DIST, 'css/page.css'), pageCss);
  const landing = SEO.servicePages(content);
  const studies = SEO.insightPages(content);
  for (const pg of [...landing, ...studies]) {
    mkdirSync(dirname(join(DIST, pg.path)), { recursive: true });
    writeFileSync(join(DIST, pg.path), pg.html);
  }

  const s = content.site;
  const today = new Date().toISOString().slice(0, 10);
  writeFileSync(
    join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${s.url}</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>\n` +
      content.services.items
        .filter((it) => it.seo)
        .map(
          (it) =>
            `  <url><loc>${SEO.serviceUrl(content, it)}</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>\n`,
        )
        .join('') +
      studies
        .map(
          (pg) =>
            `  <url><loc>${new URL(pg.path.replace(/index\.html$/, ''), s.url).href}</loc><lastmod>${today}</lastmod><priority>0.6</priority></url>\n`,
        )
        .join('') +
      `</urlset>\n`,
  );
  writeFileSync(
    join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', s.url).href}\n`,
  );
  writeFileSync(
    join(DIST, 'site.webmanifest'),
    JSON.stringify(
      {
        name: s.name,
        short_name: 'MESO',
        start_url: './',
        display: 'standalone',
        background_color: '#16131a',
        theme_color: '#f1582d',
        icons: [{ src: 'img/brand/icon-512.png', sizes: '512x512', type: 'image/png' }],
      },
      null,
      2,
    ),
  );

  console.log(
    `Built dist/ in ${Date.now() - t0} ms (${(html.length / 1024).toFixed(0)} KB HTML, ${(css.length / 1024).toFixed(0)} KB CSS, ${landing.length} service pages, ${studies.length} insight pages)`,
  );
}

const TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
};

await build();

if (process.argv.includes('--watch')) {
  const port = Number(process.env.PORT || 8080);
  createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = join(DIST, p);
    if (!f.startsWith(DIST) || !existsSync(f)) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, {
      'content-type': TYPES[extname(f)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(readFileSync(f));
  }).listen(port, () => console.log(`Serving dist/ at http://localhost:${port}  (watching for changes)`));
  let timer;
  for (const d of ['content', 'src', 'public']) {
    watch(r(d), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => build().catch((e) => console.error(e.message)), 120);
    });
  }
}
