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
| `ratio`    | Image width ÷ height, for example 1600x900 gives 1.78. Sets the card width in the reel. |
| `featured` | `true` shows it in the homepage reel. Every project appears in the library. |

The order in the file is the order on the site.

## Team

Each member has `name`, `role` (full title), `focus` (one or two words shown in the light orange line, such as "Architecture") and `photo`. Photos are transparent cut-outs, about 500x560 px. Originals with the orange brand blocks are kept in `assets-src/team-with-blocks/`. The lead (`team.lead`) also has `summary`, `bio` paragraphs and `facts` rows for the profile page.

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
