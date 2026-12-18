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
| `features/sections.js`       | Reveal on scroll, nav highlight, services accordion, team parallax, client wall flip |
| `features/gallery.js`        | Featured work as a 3D arc of photos turned by scroll; block-tile reveal             |
| `features/globe.js`          | Project globe: land as instanced cubes, orange block columns per city, drag/tap     |
| `features/pixel-field.js`    | Background drafting grid, cursor-lit blocks, maze walker (canvas `#px`)             |
| `features/chat.js`           | Chat in the contact sheet: live (backend) or guided brief to WhatsApp               |
| `features/quick-contact.js`  | MESO block button and contact sheet (call, WhatsApp, email, photo upload)           |
| `scene/stage.js`             | three.js renderer, lights, camera, theme lighting                                   |
| `scene/logo.js`              | MESO mark built from blocks, liquid-glass orb, glow                                 |
| `scene/kit.js`               | Shared materials, geometry helpers and the assemble/dissolve piece system           |
| `scene/models/*.js`          | One file per discipline: pavilion, museum, retail, office, home, brand (+ parts.js) |
| `scene/world.js`             | Registry of models by `services.items[].model`; shared ground, grid and lights      |
| `scene/camera.js`            | Camera path (front-on for the logo, orbit through the discipline tour)              |
| `scene/story.js`             | Scroll timeline values, the discipline tour overlay, captions and keywords          |

## Design language

Every visual element comes from the MESO mark: a maze of square blocks on a grid.

- **Block** (`--cell`, 8px): the orange square before labels, award bullets, the walking pixel on the contact button, the globe's land and city columns, the client wall tiles, and the tile reveal on project photos.
- **Grid**: the dot grid in the background (`pixel-field.js`) and the floor grid under the 3D models.
- **Maze line**: right-angle paths only (the background walker, crop marks on panels).
- **Type**: Archivo in its expanded width for headings (`--wide`), and IBM Plex Mono for numbers and labels, like a drawing title block.

Don't add round bubbles, random shapes or effects that aren't one of these.

## Adding a discipline model

1. Copy `scene/models/retail.js` to `scene/models/<name>.js`. Each `add(geo, mat, x, y, z, level)` call places one piece in plan metres. `level` sets the order in which the piece flies in.
2. Register it in `MODELS` in `scene/world.js` and in the `MODELS` list in `scripts/validate.mjs`.
3. Set `"model": "<id>"` on the service in `content/site.json`. The tour, index and word follow the order of `services.items`.

Scroll pacing lives in `scene/story.js` (`readTimeline`) and in the section heights in `src/styles/sections/story.css` (`.hero`, `.build`, 1700vh for the logo, process and six disciplines) and `work.css` (`.work`).

## Styles (`src/styles/`)

- `tokens.css` holds every colour, radius, easing and font, for both themes. Change the look here.
- `components/glass.css` is the glass surface. Its edge is a masked gradient rim (`::before`), bright where light enters and faint along the sides, not a 1px border.
- `components/buttons.css`: `.btn` is a clear glass pill, `.btn-primary` is solid orange, and `.btn-sm` and `.btn-icon` are size variants.
- `sections/*.css` holds one file per page section. Class names are prefixed by section (`.card-*`, `.mem-*`, `.qa-*`).
- `motion.css` provides the `[data-rv]` reveal and respects `prefers-reduced-motion`.

## Backend (`backend/`)

A Cloudflare Worker serves the chat, enquiries, photo uploads and WhatsApp alerts. Setup, costs and tests are in [`backend/README.md`](../backend/README.md). The site works without it: with `contact.chatEndpoint` and `contact.enquiryEndpoint` empty, the chat runs as a guided brief that ends in a pre-filled WhatsApp message, and photos go out by share sheet or email.

```
POST {chatEndpoint}/v1/chat                 { conversationId?, message, page } -> { conversationId, reply, cursor }
GET  {chatEndpoint}/v1/chat/:id/updates     ?after=cursor -> { messages: [{ id, role: 'staff', text }], cursor, mode }
POST {enquiryEndpoint}  (= /v1/enquiries)    multipart: name, phone, email?, message?, source, photos[] (images, max 8 x 10 MB)
```

## Service landing pages

`src/render/seo.mjs` writes `dist/services/<slug>/index.html` for every service that has a `seo` block in `content/site.json`. Each page has its own title, description, canonical URL and JSON-LD (Service, FAQPage, BreadcrumbList), plus related projects, awards or landmarks pulled from the same content. These pages are plain HTML with no 3D, so they load fast from search on any phone. They are listed in `sitemap.xml`. Styles: `src/styles/page.css` (+ tokens and buttons) -> `dist/css/page.css`.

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
3. Add real project write-ups (client, location, year, scope), then generate one page per project the same way as the service pages.
4. Add more international places to `locations.places` as they are confirmed.
