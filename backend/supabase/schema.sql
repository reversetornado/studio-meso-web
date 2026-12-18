-- Studio MESO: Supabase tables the backend Worker pushes into (src/supabase.js).
-- Run once in Supabase: SQL editor > New query > paste > Run.
-- Row Level Security is ON with no policies: only the Worker's service_role key
-- can read or write. Team members use the Supabase dashboard (Table editor).

create table if not exists public.leads (
  id              text primary key,
  conversation_id text,
  source          text not null,             -- chat | enquiry | photos
  name text, phone text, email text, company text,
  project_type text, city text, timeline text, budget text,
  summary text, intent text,                  -- hot | warm | cold | spam (Claude)
  photos          jsonb default '[]'::jsonb,  -- storage paths
  page            text,
  status          text not null default 'new',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.applications (
  id text primary key,
  name text not null, email text not null, phone text,
  role text, portfolio text, message text,
  cv text,                                    -- storage path
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.callbacks (
  id text primary key,
  name text, phone text not null, email text,
  best_time text, topic text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.service_tickets (
  id text primary key,
  ticket text unique not null,                -- MESO-XXXXX
  name text, email text, phone text,
  project text, urgency text, message text,
  photos jsonb default '[]'::jsonb,
  status text not null default 'new',         -- new | in_progress | resolved
  created_at timestamptz not null default now()
);

create table if not exists public.voicemails (
  id text primary key,                        -- Twilio CallSid
  phone text, recording_url text, duration_s int, transcript text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.inbound_emails (
  id text primary key,
  from_email text, from_name text, to_email text, subject text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

alter table public.leads           enable row level security;
alter table public.applications    enable row level security;
alter table public.callbacks       enable row level security;
alter table public.service_tickets enable row level security;
alter table public.voicemails      enable row level security;
alter table public.inbound_emails  enable row level security;

-- Uploads (enquiry photos, CVs, service photos): a private bucket.
insert into storage.buckets (id, name, public)
values ('meso-uploads', 'meso-uploads', false)
on conflict (id) do nothing;
