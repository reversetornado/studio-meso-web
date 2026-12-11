# Studio MESO website

The studiomeso.co.in website is a static, pre-rendered site with an immersive three.js scroll story.

- **All words, people, projects and contact details live in one file:** [`content/site.json`](content/site.json).
- A small Node build script turns that file into plain HTML in `dist/`. Every word is in the HTML, so Google can read it, and the page still works without JavaScript.
- The build has **no npm dependencies**. three.js and Lenis are vendored in `public/vendor/`.

## Quick start

```bash
node -v            # 18 or newer
npm run dev        # build, serve http://localhost:8080, rebuild on every save
npm run build      # production build -> dist/
npm run check      # validate content/site.json only
```

To deploy, upload the contents of `dist/` to any static host, such as Netlify, Vercel, Cloudflare Pages, S3 with CloudFront, or shared hosting. There is no server to run.

## Common edits (no code)

| I want to…                         | Edit                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------- |
| Change any text                    | `content/site.json`                                                                          |
| Add a project                      | Put the image in `public/img/projects/`, then add an entry to `projects` in `content/site.json` |
| Add or remove a team member        | Put the cut-out PNG/WebP in `public/img/team/`, then edit `team.members`                     |
| Change phone, email or socials     | `contact` and `social` in `content/site.json` (also updates Google structured data)          |
| Turn on photo uploads to a server  | Set `contact.uploadEndpoint` (see `docs/ARCHITECTURE.md`)                                    |
| Turn on the AI chat + WhatsApp     | Deploy `backend/` (see `backend/README.md`), then set `contact.chatEndpoint`                 |
| Add a place to the globe           | `locations.places` (see `docs/CONTENT-GUIDE.md`)                                             |
| Add a knowledge-series article     | Put the cover in `public/img/insights/`, then add an entry to `insights.items` (builds `/insights/<slug>/`) |
| Add or update an event on the radar | `content/events.json` (see `docs/CONTENT-GUIDE.md`; can be refreshed on the host without a rebuild) |
| Give a project more photos / story | `images`, `text`, `event`, `city`, `year` on the project (shown in its detail view)          |
| Choose which 3D model a project shows | `model` on a featured project (one of the six service models); consecutive projects with the same model build it together |
| Edit a service landing page        | `services.items[].seo` in `content/site.json`                                                |
| Change colours or fonts            | `src/styles/tokens.css`                                                                      |

The full guide is in [`docs/CONTENT-GUIDE.md`](docs/CONTENT-GUIDE.md). The structure and conventions are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Folder map

```
content/site.json        single source of truth for content (also reusable by the mobile apps)
src/templates/           HTML shell with {{slots}}
src/render/              build-time section renderers (content -> HTML)
src/styles/              CSS: tokens, base, components/, sections/ (order in index.txt)
src/scripts/             browser ES modules: core/, features/, scene/ (three.js)
public/                  copied as-is: img/, vendor/
scripts/build.mjs        build + dev server; scripts/validate.mjs content checks
assets-src/              original source images that are not shipped
backend/                 Cloudflare Worker: AI chat, leads, photos, WhatsApp alerts
scripts/gen-globe.mjs    regenerates public/data/land.json (globe land points)
docs/                    architecture and content guides
dist/                    build output (git-ignored)
```
