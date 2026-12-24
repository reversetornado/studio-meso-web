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

## Everything else it handles (src/intake.js)

Each item is saved in D1 first, then pushed to Supabase, then the studio gets a
WhatsApp + email alert, then the sender gets an honest automatic reply. Each
piece switches on when its keys are set; until then it is skipped quietly.

| What | Endpoint / hook | Switch it on with |
| --- | --- | --- |
| Enquiries and chat leads to **Supabase** (+ photos to Storage) | automatic | `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`; run `supabase/schema.sql` once |
| **Claude** note on every enquiry (hot / warm / cold / spam + one-line summary in the alert, one personal line in the reply) | automatic | `ANTHROPIC_API_KEY` (same as chat); `AI_TRIAGE`, `CLAUDE_FAST_MODEL` in wrangler.toml |
| **Automatic email reply** to visitors | automatic | `RESEND_API_KEY`, `REPLY_FROM`; `AUTO_REPLY` in wrangler.toml |
| **Job applications** (CV as PDF/Word, portfolio link) | `POST /v1/applications` | nothing extra |
| **Call-back requests** (optionally ring the studio phone and connect the visitor) | `POST /v1/callbacks` | `VOICE_AUTODIAL = "on"` + Twilio keys |
| **Phone line**: live calls in studio hours, voicemail after hours, transcript to WhatsApp | Twilio webhook `POST /v1/voice/incoming` | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_NUMBER`, `STUDIO_PHONE`, `PUBLIC_URL` |
| **Service care** tickets for existing clients (`MESO-XXXXX`, photos, urgency) | `POST /v1/service`, `GET /v1/service/<ticket>?email=` | nothing extra |
| **Incoming email** to hey@: forwarded to your inbox, logged, auto-replied once a day per sender, never to robots | Cloudflare Email Routing → this Worker | `INBOX_FORWARD` (a verified destination address) |
| **Health**: every integration checked | `GET /v1/admin/health` (admin token) | nothing extra |
| **Daily job** 9:00 IST: retries failed Supabase pushes, cleans up, WhatsApps a digest, alerts if anything is broken | cron in wrangler.toml | `DAILY_DIGEST` in wrangler.toml |
| **Admin list** of applications, call-backs, tickets, voicemails, emails | `GET /v1/admin/intake.json?kind=service` | admin token |

```bash
# extra secrets, add only what you use
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_KEY
npx wrangler secret put REPLY_FROM            # "Studio MESO <hey@studiomeso.co.in>"
npx wrangler secret put INBOX_FORWARD         # the inbox that should receive hey@ mail
npx wrangler secret put TWILIO_ACCOUNT_SID
npx wrangler secret put TWILIO_AUTH_TOKEN
npx wrangler secret put TWILIO_NUMBER         # +91 virtual number
npx wrangler secret put STUDIO_PHONE          # where live calls ring
npm run db:init                               # adds the new tables (safe to re-run)
npm run deploy
```

Form fields (multipart unless noted):
- `/v1/applications`: name*, email*, phone, role, portfolio (https link), message, cv (one PDF/Word, 10 MB), website (honeypot)
- `/v1/callbacks` (JSON or form): name, phone*, email, best_time, topic
- `/v1/service`: name*, email or phone*, project, urgency (`urgent`/`normal`), message*, photos[] (8 images, 10 MB each)

The phone and voice parts use Twilio. Exotel (common in India) offers the
same flow with its own API; swapping it means changing `src/voice.js` only.

## WhatsApp follow-ups (src/followup.js)

For people who send the enquiry form **and tick the WhatsApp box**. Off by default.

| When | Template | Category |
| --- | --- | --- |
| At once | `meso_enquiry_received` | Utility |
| Day 1 | `meso_followup_work` | Marketing |
| Day 3 | `meso_followup_question` | Marketing |
| Day 7 | `meso_followup_projects` | Marketing |
| Day 14 | `meso_followup_last` | Marketing |

- Days 1 to 14 go out Monday to Saturday, 10:00 to 18:00 India time.
- Any reply ends the sequence and alerts the studio phone.
- `STOP` blocks the number for good. WhatsApp's own "stop" button does the same.
- **Called the lead already?** Swipe-reply `/stop` to their alert.
- **Answer a customer:** swipe-reply to their "WhatsApp reply" alert. This works for
  24 hours after they last wrote; after that the studio is told to call instead.
- One sequence per number in 30 days. Chat, call-back and photo leads never get one.
- See everything: `GET /v1/admin/followups.json` with the admin token.

### Switch it on

1. Finish the WhatsApp setup above, and add a payment method in WhatsApp Manager.
2. Create the five templates in WhatsApp Manager (language **English**, code `en`)
   and wait for approval. Meta decides the final category and may change it.

   `meso_enquiry_received`
   > Hello {{1}}, this is Studio MESO. We have received your enquiry about {{2}}. Someone from our team will contact you during studio hours, 9 am to 6 pm, Monday to Saturday. You can reply here with any questions. Reply STOP if you do not want messages.

   `meso_followup_work`
   > Hello {{1}}, this is Studio MESO. Here is how we work on projects like {{2}}: {{3}} . If you would like to talk it through, reply with a good time and we will call you. Reply STOP to end these messages.

   `meso_followup_question`
   > Hello {{1}}, one quick question from Studio MESO about {{2}}: is there a date you need it ready by? Reply here and we will tell you what is realistic. Reply STOP to end these messages.

   `meso_followup_projects`
   > Hello {{1}}, here are some projects Studio MESO has completed: {{2}} . If one is close to what you have in mind, reply with its name. Reply STOP to end these messages.

   `meso_followup_last`
   > Hello {{1}}, this is our last automatic message about {{2}}. If the plan is still on, reply any time and a person from Studio MESO will pick it up. Reply STOP to end these messages.

   Sample values for the review: `Asha`, `your store or restaurant`, and a real link to the site.
3. In the Meta app's webhook settings, subscribe to `messages` and `user_preferences`.
4. `npm run db:init`, set `FOLLOWUPS = "on"` in `wrangler.toml`, then `npm run deploy`.
5. In `content/site.json` set `contact.whatsappFollowups` to `true` and rebuild the site.
6. Send yourself a test enquiry, reply to it, then send another number a test and reply STOP.

Turning `FOLLOWUPS` off stops all sending at once.

## Test without any accounts

```bash
npm install
npx wrangler d1 execute meso --local --file=schema.sql
npm test
```

`test/followup.test.mjs` checks the follow-up timing and stop rules with a fake clock.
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
- Supabase pushes (rows and photos), the Claude note and the auto-reply
- a job application, a refused CV type, a call-back with auto-dial
- a service ticket and its status lookup
- the phone line (signed webhooks, voicemail)
- the health report and the daily job

## Files

| File | What it is |
| --- | --- |
| `src/index.js` | Routes, storage, rate limits, webhook, admin |
| `src/agent.js` | One assistant turn: Claude call, tool loop, the two tool definitions |
| `src/prompt.js` | System prompt built from `content/site.json`; edit `RULES` to change tone |
| `src/whatsapp.js` | Sending alerts, forwarding, and webhook signature checks |
| `src/intake.js` | Applications, call-backs, service care, phone line, incoming email, health, daily job |
| `src/followup.js` | WhatsApp follow-ups, STOP, customer replies |
| `src/supabase.js` | Pushes rows and files to Supabase |
| `src/ai.js` | Claude triage note for alerts and auto-replies |
| `src/mail.js` | Automatic email replies |
| `src/voice.js` | Twilio phone line and call-back dialing |
| `src/util.js` | Shared helpers |
| `supabase/schema.sql` | Supabase tables (RLS on) and the private uploads bucket |
| `schema.sql` | Database tables |
| `test/smoke.mjs` | End-to-end test with fake services |

## Day to day

- **Change what the assistant knows:** edit `content/site.json` and redeploy (`npm run deploy`).
- **Change how it talks:** edit `RULES` in `src/prompt.js`.
- **See leads:** open `/v1/admin/leads.csv` with the admin token (for example `curl -H "Authorization: Bearer …" … > leads.csv`).
- **Read a chat:** `/v1/admin/conversations/<conversation_id>` (the id is in the CSV).
- **Logs:** Cloudflare dashboard, Workers, studio-meso-api, Logs.
