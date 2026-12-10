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
