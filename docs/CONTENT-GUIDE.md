# Content guide

Everything visitors read comes from `content/site.json`. After editing, run `npm run build`, or keep `npm run dev` running and refresh. If something is wrong, for example a missing image or a typo in a category, the build stops and tells you exactly which entry to fix.

## Text rules

- Plain text everywhere. Fields named `title` or `tagline` may also use `<em>word</em>` (shows in MESO orange), `<br>` and `&nbsp;`. Nothing else is allowed, and any other markup is shown as text.
- Keep `site.title` under about 65 characters and `site.description` under 170. The build checks both.

## Projects

```json
{ "id": "imperial", "name": "Imperial", "type": "Exhibition pavilion", "category": "Exhibitions",
  "image": "img/projects/imperial.webp", "ratio": 1.92, "featured": true }
```

| Field      | Meaning                                                                    |
| ---------- | -------------------------------------------------------------------------- |
| `id`       | Unique, lowercase, dashes only. Used in links.                             |
| `name`     | Client or project name.                                                    |
| `type`     | Short descriptor shown next to the name.                                   |
| `category` | Must be one of `categories`. Drives the library tabs.                      |
| `image`    | Path under `public/`. Use WebP, about 1600 px on the long side, under 300 KB. |
| `ratio`    | Image width ÷ height, for example 1600x900 gives 1.78. Sets the photo width in the 3D work arc. |
| `featured` | `true` shows it in the homepage work arc. Every project appears in the library. |
| `model`    | Featured projects only: which discipline's 3D model builds beside it (`exhibitions`, `museums`, `retail`, `offices`, `residential`, `branding`). |
| `images`   | Optional extra photos, shown as thumbnails in the project detail. |
| `text`, `event`, `city`, `country`, `year` | Optional story and facts for the project detail. |

The order in the file is the order in the library. In the homepage arc, featured projects are grouped by discipline in the order of `services.items`; while a group's photos pass, its 3D model builds from the first photo and clears after the last.

## Knowledge series

`insights.items` are short research articles. Each gets a card on the homepage and its own page at `/insights/<slug>/` (also listed in the sitemap).

| Field | Meaning |
| ----- | ------- |
| `slug` | URL, lowercase and dashes |
| `title`, `kicker` | Headline and topic label |
| `date`, `readMin` | `YYYY-MM` and minutes to read |
| `image` | Cover under `public/img/insights/` |
| `summary` | Two or three sentences for the card and the article lead |
| `description` | Search snippet, max 170 characters |
| `sections` | Each has `h` plus any of `p` (paragraph), `list` (bullets) and `stats` (`v` value, `l` label) |

## Events on the radar

`content/events.json` feeds the "On the radar" carousel (between Insights and Clients). It has its own file so the BD team, or the backend, can refresh it without touching `site.json`. The section's heading and copy are `events` in `site.json`.

- Finished events hide themselves, and the "Live now", "Opens in 12 days" and "brief us by" lines are worked out in the visitor's browser, so the section stays current without a rebuild.
- Pictures, in this order: `photo` + `photoCredit` (a licensed photo of the event or its city, e.g. from Unsplash, or an organiser press image you have written permission for; any https URL or a file under `public/img/`), else `image` + `imageNote` (our own work, shown only when `meso` says we built there), else the site draws a cover from the city, opening day and sector colour. Never use organiser, Google or social media photos without permission.
- To update without a rebuild, change the file, bump `updated`, and upload it as `dist/data/events.json`: the page fetches it and redraws the cards when `updated` differs from the one it was built with.
- Set `verified: true` only when the dates were read on the organiser's site or in trusted trade press; otherwise the card shows "Dates to confirm". Leave `start` empty when dates are not announced (the card says "Dates soon").

| Field | Meaning |
| ----- | ------- |
| `id` | Unique, lowercase and dashes |
| `name`, `city`, `country`, `venue` | What and where |
| `start`, `end` | `YYYY-MM-DD` |
| `sectors` | Keys from `sectors` (they become the filter chips) |
| `note` | One line to the client, in our voice: we know what this week means for you |
| `meso` | Optional: who we have built for there (shown as "Been there") |
| `for` | Optional: who should care (shown when there is no `meso`) |
| `url`, `source` | Organiser page, and where the dates were checked |
| `leadWeeks` | Optional, default 8: how early a stand brief should reach us |
| `bd` | Optional, internal: matching BD vertical in POTAMIA, never shown |

## Team

Each member has `name`, `role` (job title, shown above the name, such as "General Manager"), `focus` (their discipline, shown in the small orange chip under the name, such as "Architecture & Design") and `photo`. Photos are transparent cut-outs, about 500x560 px. Originals with the orange brand blocks are kept in `assets-src/team-with-blocks/`. The lead (`team.lead`) also has `summary`, `bio` paragraphs and `facts` rows for the profile page.

## Contact and socials

- `contact.phone` uses international format with no spaces (`+919891503409`). `phoneDisplay` is how it reads on screen.
- `contact.whatsapp` is digits only with the country code.
- `social` is a list of `{ id, label, url }`. The `id` picks the icon: `instagram`, `linkedin`, `facebook` or `x`. These links also feed Google's structured data.

## Images

| Folder                    | What goes there                          |
| ------------------------- | ---------------------------------------- |
| `public/img/projects/`    | Project photos                           |
| `public/img/team/`        | Transparent team cut-outs                |
| `public/img/clients/`     | Square client logo tiles                 |
| `public/img/brand/`       | Logos, icon, share image (`og-cover.jpg`, 1200x630) |

## Services and the 3D models

Each entry in `services.items` is one discipline in the featured-work arc, one row in the Services list and, if it has `seo`, one landing page.

| Field   | Meaning |
| ------- | ------- |
| `model` | Which 3D model the discipline shows: `exhibitions`, `museums`, `retail`, `offices`, `residential` or `branding` |
| `short` | One word for the discipline index and the large outline word (max 14 characters) |
| `seo`   | Landing page: `slug` (URL), `metaTitle` (max 75), `description` (max 170), `h1` (rich), `body` (paragraphs), `faq` (`q`/`a`) |

Only state facts that are true; the chat assistant also reads these.

## Places on the globe

`locations.places` puts a column of orange blocks on the globe and a row in the list.

```json
{ "id": "gwalior", "city": "Gwalior", "country": "India", "lat": 26.22, "lon": 78.18,
  "note": "Lullabuy kids store.", "projects": ["lullabuy"] }
```

Look up `lat`/`lon` on any map (right-click a point in Google Maps). `projects` lists project ids. More projects make a taller column. For international work, add the city and country. The count of countries under the list updates by itself.

## Recognition

`recognition.items` is the award register (`year`, `event`, `award`, `client`). An award starting with "Gold" is shown in orange, any other in bronze. `recognition.landmarks` holds the two highlighted projects.

## Chat

`quickContact.chatHello` is the first message. `quickContact.chatChips` are the starting options. The live assistant's knowledge comes from this whole file. Its behaviour rules are in `backend/src/prompt.js`.
