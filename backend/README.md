# Studio MESO backend

A single Cloudflare Worker that powers the website chat, the enquiry and photo
uploads, and the WhatsApp alerts. No servers to patch. The free tier covers
the expected traffic, and you only pay for Claude usage.

```
visitor ──chat──▶ Worker ──▶ Claude (answers, saves the lead)
                    │  └──▶ D1 database (conversations, leads)  R2 (photos)
                    └──────▶ WhatsApp alert on the studio phone
studio phone ──swipe-reply──▶ Worker webhook ──▶ shows in the visitor's chat
```

## What it does

- **AI assistant.** It answers in the studio's voice, using only facts from
  `content/site.json`: services, projects, awards, places and contact. It
  collects a short brief and calls `save_lead`. It never quotes prices.
- **WhatsApp alert for every new lead.** The alert is a template message, so it
  arrives even when you have not chatted with the business number recently.
- **Reply from your phone.** Swipe-reply to an alert and your message appears
  in the visitor's chat, marked "Studio MESO team". The assistant then steps
  back and forwards the visitor's next messages to you. Reply `/ai` to hand
  the chat back to the assistant.
- **Enquiries and photos.** `POST /v1/enquiries` stores the form and up to 8
  photos (10 MB each, images only) and alerts you.
- **Leads export.** `GET /v1/admin/leads.csv` with `Authorization: Bearer <ADMIN_TOKEN>`
  downloads every lead. It opens directly in Excel or Google Sheets.
- **Protection.**
  - only your website's origin can call it
  - a per-connection rate limit
  - a honeypot field on the form
  - a signed WhatsApp webhook (HMAC)
  - photo type and size checks
  - an admin token compared in constant time

## Why the Messages API (not Managed Agents)

The assistant needs two of our own tools and fast replies, and the data stays
in our database. A plain Messages API loop does this in about 120 lines and
costs only the tokens used. Managed Agents adds a hosted sandbox and session
runtime, which this chat doesn't need.

The model is set by `CLAUDE_MODEL` in `wrangler.toml` (default
`claude-opus-5-5`, low effort, adaptive thinking). Server-side `fallbacks:
"default"` is enabled: if the model declines a message, the API retries it on
a fallback model instead of failing the chat. The system prompt is cached, so
repeat turns are cheap.

## One-time setup (about 1 hour)

You need three accounts:

1. **Anthropic Console**, for Claude: https://console.anthropic.com. Create an
   API key under Settings, API keys, and add billing.
2. **Cloudflare** (free plan): https://dash.cloudflare.com.
3. **Meta WhatsApp Business Platform**, for alerts: https://developers.facebook.com.
   - Create an app of type Business and add the WhatsApp product.
   - Add a phone number for the business. It must be a number that is not
     already registered in the WhatsApp app (a new SIM, or a landline that
     can receive one verification call). Your personal phone,
     `OWNER_WHATSAPP`, receives the alerts.
   - Create a permanent System User token with `whatsapp_business_messaging`.
   - In WhatsApp Manager, create a message template named `meso_lead_alert`
     (category Utility, language English). Body:
     `New enquiry ({{1}}): {{2}}, {{3}}. {{4}} Phone: {{5}}. Reply to this message to answer them in the website chat.`

Then, from this folder:

```bash
npm install
npx wrangler login
npx wrangler d1 create meso              # copy the database_id into wrangler.toml
npx wrangler r2 bucket create meso-enquiry-photos
npm run db:init

npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put ADMIN_TOKEN       # any long random string, for the CSV export
npx wrangler secret put WA_TOKEN          # Meta system user token
npx wrangler secret put WA_PHONE_ID       # "Phone number ID" in the WhatsApp app settings
npx wrangler secret put WA_APP_SECRET     # App settings > Basic > App secret
npx wrangler secret put WA_VERIFY_TOKEN   # any random string, used once below
npx wrangler secret put OWNER_WHATSAPP    # your phone in international format, e.g. 9198XXXXXXXX
# optional: an email copy of every alert (resend.com, free tier is enough)
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put ALERT_EMAIL       # one or more addresses, comma-separated
npx wrangler secret put ALERT_FROM        # e.g. "Studio MESO <alerts@studiomeso.co.in>" once the domain is verified

npm run deploy
```

Finally:

1. In the Meta app, go to WhatsApp, then Configuration, then Webhook. Set the
   callback URL to `https://<worker-url>/v1/whatsapp` and the verify token to
   your `WA_VERIFY_TOKEN`. Subscribe to `messages`.
2. Optional: in Cloudflare, add a custom domain for the Worker, such as
   `api.studiomeso.co.in`.
3. In `content/site.json`:
   - set `contact.chatEndpoint` to the Worker URL
   - set `contact.enquiryEndpoint` to `<worker-url>/v1/enquiries`
   - rebuild the site

Until step 3, the website chat runs as a guided form that hands the brief to
WhatsApp, so no lead is lost while the setup is in progress.

## Test without any accounts

```bash
npm install
npx wrangler d1 execute meso --local --file=schema.sql
npm test
```

`test/smoke.mjs` starts fake Claude and WhatsApp servers and runs the Worker
locally. It covers the following:

- a two-turn chat with a tool call
- the WhatsApp alert
- an owner reply taking over the chat
- the forward that skips the AI
- webhook signature checks
- a photo upload
- a refused non-image file
- the admin CSV

## Files

| File | What it is |
| --- | --- |
| `src/index.js` | Routes, storage, rate limits, webhook, admin |
| `src/agent.js` | One assistant turn: Claude call, tool loop, the two tool definitions |
| `src/prompt.js` | System prompt built from `content/site.json`; edit `RULES` to change tone |
| `src/whatsapp.js` | Sending alerts, forwarding, and webhook signature checks |
| `schema.sql` | Database tables |
| `test/smoke.mjs` | End-to-end test with fake services |

## Day to day

- **Change what the assistant knows:** edit `content/site.json` and redeploy (`npm run deploy`).
- **Change how it talks:** edit `RULES` in `src/prompt.js`.
- **See leads:** open `/v1/admin/leads.csv` with the admin token (for example `curl -H "Authorization: Bearer …" … > leads.csv`).
- **Read a chat:** `/v1/admin/conversations/<conversation_id>` (the id is in the CSV).
- **Logs:** Cloudflare dashboard, Workers, studio-meso-api, Logs.
