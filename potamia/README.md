# POTAMIA

Studio MESO's portal: one place that shows, every day, where BD and design stand against the
goal of doubling invoiced revenue (Rs 3 cr to Rs 6 cr), what each person should do today, and
what runs automatically.

**Status: v0.1.** Backend, importers, recommendations, automations and the portal UI work end to
end on demo data. Sample numbers (invoices, deals, project stages, tasks, call logs) are marked
`source='sample'` and get replaced by importing real files.

## What's inside

| Part | File | What it does |
|---|---|---|
| Data model | `potamia/models.py` | People, verticals, companies, contacts, events, deals, activities, projects, deliverables, tasks, invoices, documents, notifications, audit |
| Importers | `potamia/importers.py` | BD contact lists (one sheet per vertical), event lists, invoice registers, PDFs. Re-runnable, never duplicates |
| Portal data | `potamia/portal.py` | Goal maths, SOP funnel, vertical split, weekly activity, deals, design board, events, people load, health scores |
| Suggestions | `potamia/recommend.py` | The daily "what to do for 2x" list, each with why and action |
| API | `potamia/api.py` | REST for every entity, file upload, website-lead webhook, push subscribe. Docs at `/docs` |
| Sign-in | `potamia/auth.py` | Google Workspace (company domain only) and API keys for scripts |
| Automations | `potamia/automations.py` | Daily brief 9:30, Mon/Thu call lists, follow-up chaser, approval chaser, Monday event radar |
| Notifications | `potamia/notify.py` | In-app, web push (installed app), email, WhatsApp Business templates to staff |
| Event radar | `potamia/radar.py` + `radar_sources.yaml` | Finds upcoming fairs on public organiser pages, suggests them for review |
| Portal UI | `web/` | Installable app (PWA): Overview, My day, BD, Design, Events, People & tasks, Automations, CRM 101 |

## The desks (`web/desk.html`)

Where the team adds and updates work: Today, Tasks, Sales, Projects, Design, Purchases, Site, Finance, Team.
It replaces the older "Studio MESO OS" site and saves everything through the API above.

- Purchase orders go draft, approved, ordered, received. Only the founder or GM can approve.
- Leave requests are seen by the person who asked, the founder and the GM. Only those two approve.
- Invoices are for finance, the GM and the founder. Project value is also shown to BD.
- Photos, PDFs and links can go on projects, site logs, snags, purchases, invoices, design items and tasks. Photos are shrunk and lose hidden data such as location. Files on an invoice are only for finance, the GM and the founder.
- Alerts go out at once for new tasks, approvals, decisions, snags and problems on site.
- `python demo/build.py out.html` makes a one-file demo with invented names. The live page never shows sample data.

## Run it on a laptop

```bash
pip install -e ".[dev]"
potamia init
potamia demo --contacts "Collated contact list verticals.xlsx"   # optional demo data
potamia serve                                                       # http://localhost:8000
```

Without a Google client id the API needs an API key (`POTAMIA_API_KEYS=...`, header `X-API-Key`).
`web/index.html` also opens on its own with the bundled demo data (`potamia export` regenerates it).

## Feed it from the terminal

```bash
potamia import "BD tracker 2026.xlsx"          # contact lists: sheet per vertical, "<Vertical>_<Researcher>"
potamia import invoices.xlsx                     # columns: number, client, date, amount (before GST), gst, paid
potamia import tenders/ certificates/            # whole folders of PDFs; originals kept, text indexed
potamia brief                                    # where we stand today, in the terminal
potamia run daily_brief                          # run any automation now
potamia user add abhijeet@studiomeso.co.in "Abhijeet Kumar" --roles gm,approver
potamia demo --clear-sample                      # drop demo numbers once real data is in
```

Against a remote server: `curl -H "X-API-Key: $KEY" -F file=@tracker.xlsx https://<server>/api/v1/imports`.

## Put it on a server

Follow [LAUNCH.md](LAUNCH.md). `./portal setup` installs everything with HTTPS and daily backups; `./portal` lists the other commands.
On phones: open the site, then "Add to Home Screen".

## Rules built in

- Nothing client-facing is sent without approval (Kajal approves campaigns, scripts, profile shares, as in the SOP).
- Dates are never guessed: unconfirmed fair dates stay "to confirm".
- Money is only shown to founder, GM and finance roles.
- Every change through the API is written to an audit log.
- The radar reads public event listings only, respects robots.txt, and stores no personal contact details.
