# Architecture

## Principles

1. **Content is separate from code.** Copy, people, projects and contacts live only in `content/site.json`. No string a client would ask to change is hard-coded in HTML, CSS or JS.
2. **Static first.** HTML is rendered at build time, so search engines, link previews and screen readers get the full page. JavaScript adds motion and behaviour on top. If WebGL fails, the 3D story is skipped and the page still works.
3. **No framework, no runtime dependencies.** The site uses plain ES modules and CSS. three.js (r169) and Lenis (1.1.13) are vendored and pinned in `public/vendor/`. Any front-end developer can read it, and nothing breaks when a package goes stale.
4. **One responsibility per file.** Each module and stylesheet does one job and says what it does at the top.
5. **Fail the build, not the page.** `scripts/validate.mjs` checks content: missing images, bad URLs, unknown categories, an over-long SEO title and similar mistakes. It stops the build with a readable message.

## Build pipeline (`scripts/build.mjs`)

```
content/site.json ──validate──► src/render/sections.mjs ──► src/templates/layout.html ──► dist/index.html
src/styles/* (order: src/styles/index.txt) ─────────────────concat──────────────────────► dist/css/site.css
src/scripts/ ───────────────────────────────────────────────copy───────────────────────► dist/js/
public/ ────────────────────────────────────────────────────copy───────────────────────► dist/
                                                             generate ──► sitemap.xml, robots.txt, site.webmanifest
```

- `layout.html` contains `{{slots}}`. An unknown slot fails the build.
- `runtimeData()` in `sections.mjs` injects the small subset of content the browser needs (process stages, project list, contact) as JSON in `<script id="site-data">`. Scripts read it via `siteData` in `core/util.js`.
- Asset URLs get a `?v=<build id>` suffix for cache busting.

## Front-end modules (`src/scripts/`)

| File                         | Responsibility                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `main.js`                    | Entry point: initialises features, the entry gate, and the single animation loop  |
| `core/util.js`               | DOM and math helpers, `isMobile`, `reducedMotion`, `siteData`                     |
| `core/state.js`              | Shared state (`entered`, `light`, `sound`, `pageOpen`, `lenis`) with `on()` events |
| `features/audio.js`          | Generated Web Audio: ambient pad, scroll wind, UI blips                           |
| `features/theme.js`          | Dusk and day theme, saved in `localStorage['meso-mode']`                          |
| `features/router.js`         | Hash pages `#projects`, `#kajal`, `#enquire`; project tabs and detail; enquiry form |
| `features/sections.js`       | Reveal on scroll, nav highlight, services accordion, team parallax, background beads |
| `features/reel.js`           | Horizontal project reel driven by vertical scroll                                  |
| `features/quick-contact.js`  | Floating MESO button and contact sheet (call, WhatsApp, email, photo upload)       |
| `scene/stage.js`             | three.js renderer, lights, camera, theme lighting                                  |
| `scene/logo.js`              | MESO mark built from blocks, liquid-glass orb, glow                                |
| `scene/pavilion.js`          | 9 x 9 m exhibition pavilion modelled from the studio's drawings                    |
| `scene/camera.js`            | Camera path (front-on for the logo, orbit for the pavilion)                        |
| `scene/story.js`             | Scroll timeline values and the overlay captions and keywords                       |

Scroll pacing lives in `scene/story.js` (`readTimeline`) and in the section heights in `src/styles/sections/story.css` (`.hero`, `.build`) and `work.css` (`.work`).

## Styles (`src/styles/`)

- `tokens.css` holds every colour, radius, easing and font, for both themes. Change the look here.
- `components/glass.css` is the glass surface. Its edge is a masked gradient rim (`::before`), bright where light enters and faint along the sides, not a 1px border.
- `components/buttons.css`: `.btn` is a clear glass pill, `.btn-primary` is solid orange, and `.btn-sm` and `.btn-icon` are size variants.
- `sections/*.css` holds one file per page section. Class names are prefixed by section (`.card-*`, `.mem-*`, `.qa-*`).
- `motion.css` provides the `[data-rv]` reveal and respects `prefers-reduced-motion`.

## Upload endpoint

The "Send photos of your space" sheet works today without a server. On phones it opens the share sheet with the photos attached. On desktop it opens a pre-filled email. To collect uploads directly, deploy any endpoint and set `contact.uploadEndpoint`:

```
POST {uploadEndpoint}
Content-Type: multipart/form-data
  name      string
  phone     string
  source    "website-quick-contact"
  photos[]  image files (1..n)
-> 2xx on success. Any other status shows an "email us instead" fallback.
```

Suggested implementation: a serverless function (Cloudflare Worker, Vercel or Netlify function, or AWS Lambda) that stores files in object storage (R2 or S3) and emails or WhatsApps the studio a link. Allow CORS from the site origin and cap the file size (for example 10 MB each, 10 files).

## Mobile apps (iOS and Android)

`content/site.json` is the content API. The apps should read the same file, either bundled at build time or fetched from `https://<domain>/content/site.json` if you choose to publish it. The apps then show the same projects, team and contacts with no second CMS. When content outgrows a JSON file, move it to a headless CMS (Sanity, Strapi or Contentful) using the same shape, and point both the build script and the apps at that API.

## SEO checklist (done in the build)

- Unique `<title>` and meta description (validated for length), canonical URL, Open Graph and Twitter cards, 1200x630 share image.
- JSON-LD `ProfessionalService` + `LocalBusiness`: address, phone, email, hours, founder, `sameAs` socials, services.
- `sitemap.xml`, `robots.txt`, web manifest and icons.
- One `<h1>`, sections in order with `<h2>`/`<h3>`, alt text on every image.

Next SEO steps, in priority order:

1. Point `site.url` at the production domain.
2. Link the Google Business Profile and add its URL to `social`.
3. Generate one static page per project (`/projects/<id>/`) from `projects` so each can rank on its own.
4. Add real project write-ups (client, location, year, scope).
