-- Studio MESO backend: Cloudflare D1 (SQLite). Apply with:
--   npx wrangler d1 execute meso --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS conversations (
  id           TEXT PRIMARY KEY,          -- random UUID, also the visitor's access key
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  mode         TEXT NOT NULL DEFAULT 'ai', -- 'ai' or 'human' (a person replied from WhatsApp)
  page         TEXT,
  ip_hash      TEXT,
  turns        INTEGER NOT NULL DEFAULT 0,
  pending_note TEXT                        -- studio replies the assistant has not seen yet
);

-- Exact Claude message history, append-only (assistant content stored as returned).
CREATE TABLE IF NOT EXISTS api_messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  role            TEXT NOT NULL,
  content         TEXT NOT NULL,            -- JSON
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS api_messages_conv ON api_messages(conversation_id, id);

-- What the visitor sees, in order. The id is the polling cursor.
CREATE TABLE IF NOT EXISTS events (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  role            TEXT NOT NULL,            -- visitor | assistant | staff
  text            TEXT NOT NULL,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_conv ON events(conversation_id, id);

CREATE TABLE IF NOT EXISTS leads (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT UNIQUE,              -- one lead per chat (updated as it learns more)
  source          TEXT NOT NULL,            -- chat | enquiry | photos
  name TEXT, phone TEXT, email TEXT, project_type TEXT, city TEXT,
  timeline TEXT, budget TEXT, summary TEXT, intent TEXT,
  photos          TEXT,                     -- JSON array of R2 keys
  page            TEXT,
  status          TEXT NOT NULL DEFAULT 'new',
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_created ON leads(created_at);

-- WhatsApp message id -> conversation, so a swipe-reply lands in the right chat.
CREATE TABLE IF NOT EXISTS wa_links (
  wamid           TEXT PRIMARY KEY,
  conversation_id TEXT,
  lead_id         TEXT,
  created_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

-- Applications, call-backs, service tickets, voicemails and incoming emails (src/intake.js).
CREATE TABLE IF NOT EXISTS intake (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,              -- application | callback | service | voicemail | email
  ref        TEXT,                       -- service ticket number (MESO-XXXXX)
  name TEXT, email TEXT, phone TEXT,
  summary    TEXT,
  data       TEXT,                       -- JSON: role, portfolio, best_time, urgency, ai note...
  files      TEXT,                       -- JSON array of R2 keys
  status     TEXT NOT NULL DEFAULT 'new',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS intake_kind ON intake(kind, created_at);
CREATE INDEX IF NOT EXISTS intake_ref ON intake(ref);

-- Supabase pushes that failed; retried by the daily job.
CREATE TABLE IF NOT EXISTS outbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  table_name TEXT NOT NULL,
  row        TEXT NOT NULL,
  tries      INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- WhatsApp follow-ups (src/followup.js). A row exists only if the person ticked the WhatsApp box.
CREATE TABLE IF NOT EXISTS followups (
  lead_id      TEXT PRIMARY KEY,
  phone        TEXT NOT NULL,              -- digits with country code
  name         TEXT,
  project_type TEXT,
  consent_text TEXT NOT NULL,              -- the wording they agreed to; created_at is when
  step         INTEGER NOT NULL DEFAULT 0, -- next step to send
  next_at      INTEGER NOT NULL,
  tries        INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL,              -- active | done | replied | stopped | failed | off
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS followups_due ON followups(status, next_at);
CREATE INDEX IF NOT EXISTS followups_phone ON followups(phone);

CREATE TABLE IF NOT EXISTS followup_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    TEXT NOT NULL,
  step       INTEGER NOT NULL,
  template   TEXT NOT NULL,
  wamid      TEXT,
  status     TEXT NOT NULL,                -- sent | delivered | read | failed | unknown
  error      TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS followup_log_wamid ON followup_log(wamid);
CREATE INDEX IF NOT EXISTS followup_log_lead ON followup_log(lead_id);

-- Numbers that said STOP. Never messaged automatically again.
CREATE TABLE IF NOT EXISTS wa_optouts (
  phone      TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- Customer messages (inbound = 1) and the studio alerts about them (0), so a swipe-reply finds the customer.
CREATE TABLE IF NOT EXISTS wa_customers (
  wamid      TEXT PRIMARY KEY,
  phone      TEXT NOT NULL,
  inbound    INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS wa_customers_phone ON wa_customers(phone, inbound, created_at);
