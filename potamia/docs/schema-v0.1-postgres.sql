-- POTAMIA — initial schema for the MVP (Phase 1 to first slice of Phase 3)
-- Status: PROPOSAL v0.1, 7 Dec 2026. Not applied to any environment.
-- Target: PostgreSQL 15+ (Supabase compatible). Run on an empty database:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f schema.sql
--
-- Conventions
--   * uuid primary keys, org_id on every business table (tenant scope)
--   * money = numeric(14,2) + ISO currency; times = timestamptz (UTC)
--   * archived_at for soft delete; history tables are append-only
--   * the signed-in user is read from current_setting('app.user_id') so the same
--     policies work on plain Postgres (tests) and on Supabase (set from auth.uid())

create extension if not exists pgcrypto;
create extension if not exists citext;

-------------------------------------------------------------------------------
-- Organisation and access
-------------------------------------------------------------------------------
create table organizations (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  base_currency   char(3) not null default 'INR',
  fy_start_month  smallint not null default 4 check (fy_start_month between 1 and 12), -- to confirm
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table users (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references organizations(id),
  email            citext not null,
  auth_provider_id text unique,            -- id from Supabase Auth / SSO; no passwords stored here
  is_active        boolean not null default true,
  mfa_required     boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (org_id, email)
);

create table employees (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizations(id),
  user_id       uuid unique references users(id),
  display_name  text not null,
  title         text,                       -- display only, never grants access
  reports_to    uuid references employees(id),
  joined_on     date,
  source        text not null default 'manual',  -- provenance of the record
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz
);

create table roles (
  key          text primary key,            -- founder, gm, ops_head, bd, designer, finance, advisor, admin
  label        text not null,
  description  text
);

create table role_assignments (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations(id),
  employee_id  uuid not null references employees(id),
  role_key     text not null references roles(key),
  scope_type   text not null default 'org' check (scope_type in ('org','company','project')),
  scope_id     uuid,                        -- null when scope_type = 'org'
  valid_from   date not null default current_date,
  valid_to     date,
  granted_by   uuid references employees(id),
  created_at   timestamptz not null default now(),
  check ((scope_type = 'org') = (scope_id is null)),
  check (granted_by is distinct from employee_id)   -- nobody grants their own role
);

create table approval_authorities (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations(id),
  role_key        text not null references roles(key),
  action          text not null,            -- e.g. proposal.send, design.release, po.issue, discount.give
  max_amount_inr  numeric(14,2),            -- null = no amount limit; values come only from MESO's authority matrix
  created_at      timestamptz not null default now(),
  unique (org_id, role_key, action)
);

-------------------------------------------------------------------------------
-- Files (bytes live in private object storage, never in the database)
-------------------------------------------------------------------------------
create table files (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references organizations(id),
  storage_key      text not null unique,
  filename         text not null,
  mime_type        text not null,
  size_bytes       bigint not null check (size_bytes > 0),
  sha256           char(64) not null,
  confidentiality  text not null default 'internal'
                   check (confidentiality in ('public','internal','confidential','nda')),
  uploaded_by      uuid not null references employees(id),
  uploaded_at      timestamptz not null default now()
);

-------------------------------------------------------------------------------
-- Market intelligence
-------------------------------------------------------------------------------
create table companies (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references organizations(id),
  legal_name       text not null,
  normalized_name  text generated always as (lower(regexp_replace(legal_name, '[^a-zA-Z0-9]+', '', 'g'))) stored,
  domain           citext,
  country          char(2),
  city             text,
  sector           text,
  source           text not null default 'manual',   -- manual, import, website, research
  source_url       text,
  verified_on      date,
  created_by       uuid references employees(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);
create unique index companies_dedupe on companies (org_id, normalized_name, coalesce(country, '')) where archived_at is null;

create table contacts (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references organizations(id),
  company_id       uuid references companies(id),
  full_name        text not null,
  designation      text,
  email            citext,
  phone            text,
  outreach_basis   text check (outreach_basis in ('existing_relationship','inbound','referral','business_card','public_business_listing','consented')),
  do_not_contact   boolean not null default false,
  source           text not null default 'manual',
  created_by       uuid references employees(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);
create index on contacts (company_id);

create table event_series (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizations(id),
  name        text not null,
  organizer   text,
  sector      text,
  website     text,
  unique (org_id, name)
);

create table event_editions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations(id),
  series_id    uuid not null references event_series(id),
  edition      text not null,              -- e.g. '2027'
  venue        text,
  city         text,
  country      char(2),
  starts_on    date,
  ends_on      date,
  date_status  text not null default 'tentative' check (date_status in ('tentative','confirmed')),
  source_url   text,
  verified_on  date,
  floor_plan_file_id uuid references files(id),
  unique (series_id, edition),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create table event_exhibitors (
  event_edition_id uuid not null references event_editions(id),
  company_id       uuid not null references companies(id),
  hall_stand       text,
  source_url       text,
  verified_on      date,
  primary key (event_edition_id, company_id)
);

-------------------------------------------------------------------------------
-- CRM
-------------------------------------------------------------------------------
create table opportunity_stages (
  key          text primary key,
  label        text not null,
  sort_order   smallint not null,
  is_open      boolean not null,
  default_probability numeric(5,4) not null check (default_probability between 0 and 1)
);
-- Probabilities are placeholders until calibrated on MESO's own history.
insert into opportunity_stages values
  ('identified','Identified',1,true,0.02),('contacted','Contacted',2,true,0.05),
  ('engaged','Engaged',3,true,0.10),('qualified','Qualified',4,true,0.20),
  ('meeting','Meeting / discovery',5,true,0.30),('proposal','Proposal',6,true,0.40),
  ('negotiation','Negotiation',7,true,0.60),('won','Won',8,false,1.00),
  ('lost','Lost',9,false,0.00),('on_hold','On hold',10,false,0.00);

create table opportunities (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organizations(id),
  company_id         uuid not null references companies(id),
  event_edition_id   uuid references event_editions(id),       -- optional
  title              text not null,
  stage              text not null default 'identified' references opportunity_stages(key),
  owner_id           uuid not null references employees(id),
  amount             numeric(14,2) check (amount >= 0),
  currency           char(3) not null default 'INR',
  probability        numeric(5,4) check (probability between 0 and 1),  -- null = use stage default
  expected_close_on  date,
  next_action        text,
  next_action_on     date,
  lost_reason        text,
  source             text not null default 'manual',          -- manual, import, website, referral, event
  external_id        text,                                     -- e.g. website enquiry id
  created_by         uuid references employees(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  archived_at        timestamptz,
  check (stage <> 'lost' or lost_reason is not null),
  check (stage in ('won','lost','on_hold') or (next_action is not null and next_action_on is not null)),
  unique (org_id, source, external_id)
);
create index on opportunities (org_id, stage);
create index on opportunities (owner_id);

create table opportunity_contacts (
  opportunity_id uuid not null references opportunities(id),
  contact_id     uuid not null references contacts(id),
  role           text,                       -- decision maker, influencer, procurement
  primary key (opportunity_id, contact_id)
);

create table opportunity_stage_history (
  id              bigint generated always as identity primary key,
  opportunity_id  uuid not null references opportunities(id),
  from_stage      text references opportunity_stages(key),
  to_stage        text not null references opportunity_stages(key),
  reason          text,
  changed_by      uuid,
  changed_at      timestamptz not null default now()
);

create table activities (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations(id),
  type            text not null check (type in ('call','meeting','email','whatsapp','site_visit','note')),
  company_id      uuid references companies(id),
  opportunity_id  uuid references opportunities(id),
  project_id      uuid,                      -- fk added after projects
  occurred_at     timestamptz not null,
  outcome         text,
  notes           text,
  logged_by       uuid not null references employees(id),
  created_at      timestamptz not null default now(),
  check (company_id is not null or opportunity_id is not null or project_id is not null)
);

-------------------------------------------------------------------------------
-- Projects and work
-------------------------------------------------------------------------------
create table projects (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations(id),
  opportunity_id  uuid references opportunities(id),         -- null for direct engagements
  company_id      uuid not null references companies(id),
  code            text not null,
  name            text not null,
  scope_type      text not null check (scope_type in ('design_only','turnkey','other')),
  status          text not null default 'active' check (status in ('active','on_hold','completed','cancelled')),
  health          text not null default 'green' check (health in ('green','amber','red')),
  starts_on       date,
  due_on          date,
  created_by      uuid references employees(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz,
  unique (org_id, code)
);
alter table activities add foreign key (project_id) references projects(id);

create table project_members (
  project_id    uuid not null references projects(id),
  employee_id   uuid not null references employees(id),
  project_role  text not null default 'member',
  added_at      timestamptz not null default now(),
  primary key (project_id, employee_id)
);

create table milestones (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id),
  name        text not null,
  planned_on  date,
  actual_on   date,
  status      text not null default 'planned' check (status in ('planned','in_progress','done','missed','cancelled'))
);

create table task_statuses (
  key         text primary key,
  label       text not null,
  sort_order  smallint not null,
  is_closed   boolean not null
);
insert into task_statuses values
  ('proposed','Proposed',1,false),('assigned','Assigned',2,false),('in_progress','In progress',3,false),
  ('blocked','Blocked',4,false),('in_review','In review',5,false),('completed','Completed',6,true),
  ('cancelled','Cancelled',7,true);

create table tasks (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organizations(id),
  title              text not null,
  description        text,
  project_id         uuid references projects(id),
  opportunity_id     uuid references opportunities(id),
  parent_task_id     uuid references tasks(id),
  accountable_id     uuid not null references employees(id),
  status             text not null default 'proposed' references task_statuses(key),
  priority           text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  due_on             timestamptz,
  due_source         text check (due_source in ('stated','estimated')),   -- never invent a stated date
  source_evidence_id uuid references files(id),                           -- e.g. WhatsApp screenshot
  created_by         uuid references employees(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (due_on is null or due_source is not null)
);
create index on tasks (accountable_id, status);
create index on tasks (project_id);

create table task_assignments (
  task_id      uuid not null references tasks(id),
  employee_id  uuid not null references employees(id),
  primary key (task_id, employee_id)
);

create table task_status_history (
  id          bigint generated always as identity primary key,
  task_id     uuid not null references tasks(id),
  from_status text references task_statuses(key),
  to_status   text not null references task_statuses(key),
  reason      text,
  changed_by  uuid,
  changed_at  timestamptz not null default now(),
  check (to_status <> 'blocked' or reason is not null)
);

-------------------------------------------------------------------------------
-- Design deliverables and approvals
-------------------------------------------------------------------------------
create table deliverables (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organizations(id),
  opportunity_id  uuid references opportunities(id),
  project_id      uuid references projects(id),
  kind            text not null check (kind in ('moodboard','presentation','render','drawing','discovery_sheet','other')),
  title           text not null,
  created_by      uuid references employees(id),
  created_at      timestamptz not null default now(),
  check (opportunity_id is not null or project_id is not null)
);

create table deliverable_versions (
  id                     uuid primary key default gen_random_uuid(),
  deliverable_id         uuid not null references deliverables(id),
  version_no             int not null,
  file_id                uuid not null references files(id),
  presented_on           date,
  presented_to_contact_id uuid references contacts(id),
  presenter_id           uuid references employees(id),
  notes                  text,
  uploaded_by            uuid not null references employees(id),
  uploaded_at            timestamptz not null default now(),
  unique (deliverable_id, version_no)
);

create table feedback (
  id                      uuid primary key default gen_random_uuid(),
  deliverable_version_id  uuid not null references deliverable_versions(id),
  from_contact_id         uuid references contacts(id),
  from_employee_id        uuid references employees(id),
  body                    text not null,
  received_at             timestamptz not null default now(),
  check (from_contact_id is not null or from_employee_id is not null)
);

create table approvals (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organizations(id),
  subject_type       text not null check (subject_type in ('deliverable_version','opportunity_conversion','proposal','production_release')),
  subject_id         uuid not null,
  decision           text not null check (decision in ('approved','rejected','exception')),
  approver_id        uuid references employees(id),       -- internal approver
  client_contact_id  uuid references contacts(id),        -- when recording a client decision
  evidence_file_id   uuid references files(id),
  reason             text,
  decided_at         timestamptz not null default now(),
  recorded_by        uuid not null references employees(id),
  check (decision <> 'exception' or (reason is not null and approver_id is not null)),
  check (approver_id is not null or client_contact_id is not null)
);
create index on approvals (subject_type, subject_id);

-------------------------------------------------------------------------------
-- Imports and audit
-------------------------------------------------------------------------------
create table import_batches (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations(id),
  file_id      uuid not null references files(id),
  entity       text not null check (entity in ('companies','contacts','event_exhibitors','opportunities')),
  mapping      jsonb not null default '{}',
  status       text not null default 'staged' check (status in ('staged','committed','reverted')),
  created_by   uuid not null references employees(id),
  created_at   timestamptz not null default now(),
  committed_at timestamptz,
  reverted_at  timestamptz
);

create table import_rows (
  id                 bigint generated always as identity primary key,
  batch_id           uuid not null references import_batches(id),
  row_no             int not null,
  raw                jsonb not null,
  status             text not null default 'pending' check (status in ('pending','valid','error','duplicate','created','merged','skipped')),
  error              text,
  duplicate_of_id    uuid,
  created_entity_id  uuid,
  unique (batch_id, row_no)
);

create table audit_events (
  id         bigint generated always as identity primary key,
  org_id     uuid,
  actor_id   uuid,
  action     text not null,         -- insert, update, delete, approve, convert, import, export, download
  entity     text not null,
  entity_id  text,
  before     jsonb,
  after      jsonb,
  at         timestamptz not null default now(),
  prev_hash  text,
  hash       text not null
);

-------------------------------------------------------------------------------
-- Session helpers
-------------------------------------------------------------------------------
create or replace function app_user_id() returns uuid language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create or replace function app_employee_id() returns uuid language sql stable as $$
  select e.id from employees e where e.user_id = app_user_id()
$$;

create or replace function has_role(p_role text) returns boolean language sql stable as $$
  select exists (
    select 1 from role_assignments ra
    where ra.employee_id = app_employee_id() and ra.role_key = p_role and ra.scope_type = 'org'
      and current_date >= ra.valid_from and (ra.valid_to is null or current_date <= ra.valid_to))
$$;

create or replace function is_project_member(p_project uuid) returns boolean language sql stable as $$
  select exists (select 1 from project_members pm where pm.project_id = p_project and pm.employee_id = app_employee_id())
$$;

-------------------------------------------------------------------------------
-- Integrity triggers
-------------------------------------------------------------------------------
-- 1. Stage history, written for every opportunity insert / stage change
create or replace function trg_opportunity_stage() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into opportunity_stage_history (opportunity_id, from_stage, to_stage, reason, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.stage end, new.stage,
            nullif(current_setting('app.change_reason', true), ''), app_employee_id());
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger opportunity_stage_history_ins after insert on opportunities
  for each row execute function trg_opportunity_stage();
create trigger opportunity_stage_history_upd before update on opportunities
  for each row execute function trg_opportunity_stage();

-- 2. Task status history; blocked needs a reason (set app.change_reason)
create or replace function trg_task_status() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into task_status_history (task_id, from_status, to_status, reason, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            nullif(current_setting('app.change_reason', true), ''), app_employee_id());
  end if;
  return new;
end $$;
create trigger task_status_history_trg after insert or update on tasks
  for each row execute function trg_task_status();

-- 3. Deliverable versions: number assigned automatically, rows immutable
create or replace function trg_version_no() returns trigger language plpgsql as $$
begin
  perform 1 from deliverables where id = new.deliverable_id for update;
  select coalesce(max(version_no), 0) + 1 into new.version_no
    from deliverable_versions where deliverable_id = new.deliverable_id;
  return new;
end $$;
create trigger deliverable_version_no before insert on deliverable_versions
  for each row execute function trg_version_no();

create or replace function trg_immutable() returns trigger language plpgsql as $$
begin
  raise exception '% rows are immutable', tg_table_name using errcode = 'check_violation';
end $$;
create trigger deliverable_versions_immutable before update or delete on deliverable_versions
  for each row execute function trg_immutable();
create trigger approvals_immutable before update or delete on approvals
  for each row execute function trg_immutable();
create trigger audit_immutable before update or delete on audit_events
  for each row execute function trg_immutable();
create trigger stage_history_immutable before update or delete on opportunity_stage_history
  for each row execute function trg_immutable();
create trigger task_history_immutable before update or delete on task_status_history
  for each row execute function trg_immutable();

-- 4. Project conversion guard: an opportunity-linked project needs a won opportunity
create or replace function trg_project_from_won() returns trigger language plpgsql as $$
begin
  if new.opportunity_id is not null and not exists (
       select 1 from opportunities o where o.id = new.opportunity_id and o.stage = 'won') then
    raise exception 'opportunity % is not won', new.opportunity_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger project_requires_won before insert on projects
  for each row execute function trg_project_from_won();

-- 5. Hash-chained audit trail for core tables
create or replace function trg_audit() returns trigger language plpgsql as $$
declare
  v_prev text;
  v_before jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_after  jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_org uuid := coalesce((v_after->>'org_id')::uuid, (v_before->>'org_id')::uuid);
begin
  perform pg_advisory_xact_lock(hashtext('audit_events'));
  select hash into v_prev from audit_events order by id desc limit 1;
  insert into audit_events (org_id, actor_id, action, entity, entity_id, before, after, prev_hash, hash)
  values (v_org, app_employee_id(), lower(tg_op), tg_table_name,
          coalesce(v_after->>'id', v_before->>'id'), v_before, v_after, v_prev,
          encode(digest(coalesce(v_prev,'') || tg_table_name || coalesce(v_before::text,'') || coalesce(v_after::text,'') || now()::text, 'sha256'), 'hex'));
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['companies','contacts','opportunities','projects','project_members','tasks',
                           'deliverables','deliverable_versions','approvals','role_assignments',
                           'approval_authorities','import_batches','files']
  loop
    execute format('create trigger %I after insert or update or delete on %I for each row execute function trg_audit()',
                   t || '_audit', t);
  end loop;
end $$;

-------------------------------------------------------------------------------
-- Row-level security (MVP subset; full matrix in the design doc)
-------------------------------------------------------------------------------
alter table projects enable row level security;
alter table tasks enable row level security;
alter table deliverables enable row level security;
alter table opportunities enable row level security;

create policy projects_read on projects for select using (
  has_role('founder') or has_role('gm') or has_role('ops_head') or has_role('finance') or has_role('advisor')
  or is_project_member(id));
create policy projects_write on projects for all using (has_role('founder') or has_role('gm') or has_role('ops_head'))
  with check (has_role('founder') or has_role('gm') or has_role('ops_head'));

create policy opportunities_read on opportunities for select using (
  has_role('founder') or has_role('gm') or has_role('ops_head') or has_role('finance') or has_role('advisor') or has_role('bd')
  or owner_id = app_employee_id());
create policy opportunities_write on opportunities for all using (
  has_role('founder') or has_role('gm') or owner_id = app_employee_id())
  with check (has_role('founder') or has_role('gm') or owner_id = app_employee_id());

create policy tasks_read on tasks for select using (
  has_role('founder') or has_role('gm')
  or accountable_id = app_employee_id()
  or exists (select 1 from task_assignments ta where ta.task_id = id and ta.employee_id = app_employee_id())
  or (project_id is not null and has_role('ops_head')));
create policy tasks_write on tasks for all using (
  has_role('founder') or has_role('gm') or accountable_id = app_employee_id()
  or (project_id is not null and has_role('ops_head')))
  with check (has_role('founder') or has_role('gm') or accountable_id = app_employee_id()
  or (project_id is not null and has_role('ops_head')));

create policy deliverables_read on deliverables for select using (
  has_role('founder') or has_role('gm') or has_role('ops_head') or has_role('advisor')
  or (project_id is not null and is_project_member(project_id))
  or (opportunity_id is not null and exists (select 1 from opportunities o where o.id = opportunity_id and o.owner_id = app_employee_id())));
create policy deliverables_write on deliverables for insert with check (
  has_role('founder') or has_role('gm')
  or (project_id is not null and is_project_member(project_id))
  or has_role('designer'));

insert into roles (key, label) values
  ('founder','Founder'),('gm','General Manager'),('ops_head','Management / Ops head'),
  ('bd','Business development'),('designer','Designer / 3D'),('finance','Finance'),
  ('advisor','Advisor (read-only)'),('admin','System admin');

-- Reporting view: Overview tiles (each tile links to the same filter in the app)
create view v_pipeline_by_stage as
select o.org_id, o.stage, s.sort_order, count(*) as opportunities,
       sum(o.amount) filter (where o.currency = 'INR') as amount_inr,
       sum(o.amount * coalesce(o.probability, s.default_probability)) filter (where o.currency = 'INR') as weighted_inr
from opportunities o join opportunity_stages s on s.key = o.stage
where o.archived_at is null
group by o.org_id, o.stage, s.sort_order;
