-- Studio OS on Supabase.
-- One row for each thing in the OS. The page never touches the tables: it only calls the four functions at the end,
-- and they decide what each person may see and change. What is hidden is blanked, never sent.
create schema if not exists os;
revoke all on schema os from public;

create table os.staff (
  id   int primary key,                 -- the person's number in the OS, starting at 0
  uid  uuid unique references auth.users (id) on delete set null,
  email text unique not null,
  name text not null,
  role text not null default 'e' check (role in ('a', 'm', 'e'))  -- admin, manager (sees money), employee
);

create table os.docs (
  col  text not null check (col ~ '^w_[a-z]{2,8}$'),
  id   text not null check (length(id) <= 40),
  body jsonb not null,
  dn   int,                             -- the day the numbers inside are counted from
  at   timestamptz not null default now(),
  who  int references os.staff (id),
  primary key (col, id)
);
create index docs_project on os.docs ((body ->> 'k')) where col in ('w_act', 'w_mg');

-- the page listens to this one. It says that something changed, never what is in it
create table public.os_tick (col text, id text, at timestamptz not null default now(), primary key (col, id));
create table os.history (n bigint generated always as identity primary key, col text, id text, op text, body jsonb, who int, at timestamptz not null default now());
create table os.backup (day date primary key, docs jsonb not null, at timestamptz not null default now());
create table os.google (uid uuid primary key references auth.users (id) on delete cascade, token text not null, at timestamptz not null default now());
create table os.ai_use (id int references os.staff (id), day date, n int not null default 0, primary key (id, day));

alter table os.staff enable row level security;
alter table os.docs enable row level security;
alter table os.history enable row level security;
alter table os.backup enable row level security;
alter table os.google enable row level security;
alter table os.ai_use enable row level security;
alter table public.os_tick enable row level security;

create function os.me() returns int language sql stable security definer set search_path = '' as $$ select id from os.staff where uid = auth.uid() $$;
create function os.role() returns text language sql stable security definer set search_path = '' as $$ select role from os.staff where uid = auth.uid() $$;
create policy tick_staff on public.os_tick for select to authenticated using ((select os.me()) is not null);

create function os.has(a jsonb, w int) returns boolean language sql immutable set search_path = '' as $$ select coalesce(jsonb_typeof(a) = 'array' and a @> to_jsonb(w), false) $$;

-- a tender is only for the admins and the people named in it
create function os.sees_tender(b jsonb, w int, r text) returns boolean language sql stable security definer set search_path = '' as $$
  select r = 'a' or (b ->> 'w') = w::text or os.has(b -> 'in', w)
    or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(b -> 'cm') = 'array' then b -> 'cm' else '[]' end) c
               where (c ->> 'w') = w::text or (c ->> 'to') = w::text or os.has(c -> 'mn', w))
    or exists (select 1 from os.docs t where t.col = 'w_td' and (t.body ->> 'tn') = (b ->> 'i') and (t.body ->> 'w') = w::text and coalesce(t.body ->> 'x', '0') = '0')
$$;

-- the keys of a row that this person may not see. '*' is the whole row
create function os.hidden(c text, b jsonb, w int, r text) returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  if c = 'w_tn' then return case when os.sees_tender(b, w, r) then '{}' else '{*}' end::text[]; end if;
  if c = 'w_td' and b ? 'tn' and b ->> 'tn' is not null and (b ->> 'w') <> w::text and r <> 'a' then return '{t,nt}'; end if;
  if c = 'w_act' and left(b ->> 'k', 1) = 'X' and r <> 'a' and (b ->> 'w') <> w::text then return '{x,k}'; end if;
  if c = 'w_no' and not (os.has(b -> 'to', w) or os.has(b -> 'cc', w) or (b ->> 'fr') = w::text) then return '{t,k}'; end if;
  if c = 'w_mg' and r = 'e' and not (os.has(b -> 'pp', w) or (b ->> 'w') = w::text) then return '{n,nt,u,em,k}'; end if;
  if r in ('a', 'm') then return '{}'; end if;
  if c = 'w_pr' then return case when (b -> 'tm' ->> '3') = w::text then '{bl,b,rc,rvp}' else '{bl,b,rc,rvp,bq,cg,gs}' end::text[]; end if;
  if c in ('w_ex', 'w_vn', 'w_qt') then return case when (b ->> 'w') = w::text then '{}' else '{*}' end::text[]; end if;
  if c = 'w_hr' then return case when (b ->> 'i') = w::text then '{}' else '{bk,bank,ac,ifsc,pan,ad,ec,bg,jd,sal,cv,pf,sg}' end::text[]; end if;
  if c = 'w_lv' then return case when (b ->> 'w') = w::text then '{}' else '{t}' end::text[]; end if;
  if c = 'w_co' then return '{bk,cu,gs}'; end if;
  if c = 'w_act' and b ? 'bo' and b ->> 'bo' not in ('0', '', 'false') and (b ->> 'w') <> w::text then return '{x,k}'; end if;
  return '{}';
end $$;

-- the same shape with nothing in it, so the page keeps its order and shows nothing
create function os.blank(b jsonb, ks text[]) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, case when not ('*' = any (ks) and e.key <> 'i' or e.key = any (ks)) then e.value
    when '*' = any (ks) and e.key = 's' then '3'::jsonb
    when jsonb_typeof(e.value) = 'array' then '[]'::jsonb when jsonb_typeof(e.value) = 'object' then '{}'::jsonb
    when jsonb_typeof(e.value) = 'number' then '0'::jsonb when jsonb_typeof(e.value) = 'string' then '""'::jsonb else 'null'::jsonb end), '{}')
  from jsonb_each(b) e
$$;

create function os.out(d os.docs, w int, r text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare ks text[];
begin
  if d.col in ('w_meta', 'w_on') then return jsonb_build_object('id', d.id, 'data', d.body); end if;
  if d.col in ('w_vault', 'w_backup') then
    return case when r = 'a' or d.col = 'w_vault' and r = 'm' then jsonb_build_object('id', d.id, 'data', d.body) end;
  end if;
  ks := os.hidden(d.col, d.body, w, r);
  return jsonb_build_object('id', d.id, 'data', jsonb_build_object('j', case when ks = '{}' then d.body else os.blank(d.body, ks) end, 'dn', d.dn));
end $$;

-- the first sign in ties a Google account to a person. Only an email in the staff list gets in
create function public.os_hello() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s os.staff; m text;
begin
  select lower(email) into m from auth.users where id = auth.uid() and email_confirmed_at is not null;
  update os.staff set uid = auth.uid() where lower(email) = m and uid is null;
  select * into s from os.staff where uid = auth.uid();
  if s.id is null then return null; end if;
  return jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'google', exists (select 1 from os.google g where g.uid = auth.uid()));
end $$;

create function public.os_list(c text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w int := os.me(); r text := os.role();
begin
  if w is null then raise exception 'not staff' using errcode = '42501'; end if;
  if c = 'w_backup' then                                    -- only the days. A day is sent when it is opened
    return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'data', '{}'::jsonb) order by id) from os.docs where col = c and r = 'a'), '[]');
  end if;
  return coalesce((select jsonb_agg(o order by o ->> 'id') from (select os.out(d, w, r) o from os.docs d where d.col = c) z where o is not null), '[]');
end $$;

create function public.os_get(c text, i text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w int := os.me(); r text := os.role();
begin
  if w is null then raise exception 'not staff' using errcode = '42501'; end if;
  return (select os.out(d, w, r) from os.docs d where d.col = c and d.id = i);
end $$;

create function public.os_put(c text, i text, v jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare w int := os.me(); r text := os.role(); o os.docs; n jsonb; ks text[]; k text;
begin
  if w is null then raise exception 'not staff' using errcode = '42501'; end if;
  if pg_column_size(v) > 4000000 then raise exception 'too big' using errcode = '22001'; end if;
  if c = 'w_on' and i <> w::text then raise exception 'not yours' using errcode = '42501'; end if;
  if c = 'w_backup' and r <> 'a' then return; end if;      -- the server keeps its own copy each night
  if c = 'w_vault' and r = 'e' then raise exception 'not allowed' using errcode = '42501'; end if;
  if c in ('w_on', 'w_meta', 'w_backup', 'w_vault') then
    insert into os.docs (col, id, body, who) values (c, i, v, w) on conflict (col, id) do update set body = excluded.body, at = now(), who = w;
  else
    n := v -> 'j'; if jsonb_typeof(n) = 'string' then n := (n #>> '{}')::jsonb; end if;
    select * into o from os.docs where col = c and id = i for update;
    if o.id is not null then
      ks := os.hidden(c, o.body, w, r);
      if '*' = any (ks) then return; end if;                -- cannot see it, cannot change it
      foreach k in array ks loop                            -- what was hidden stays as it was
        n := n - k; if o.body ? k then n := n || jsonb_build_object(k, o.body -> k); end if;
      end loop;
    elsif r = 'e' then                                      -- a new row by an employee carries no money
      if c = 'w_pr' then n := (n - '{b,rc,rvp}'::text[]) || '{"b":0,"bl":[],"bq":[]}'; end if;
    end if;
    if c = 'w_hr' then
      if r <> 'a' then n := n - 'rl'; if o.body ? 'rl' then n := n || jsonb_build_object('rl', o.body -> 'rl'); end if;
        if r = 'e' and i <> w::text then return; end if;
      elsif n ->> 'rl' in ('a', 'm', 'e') then update os.staff set role = n ->> 'rl' where id = i::int and id <> w; end if;
    end if;
    if c = 'w_no' and o.id is null and n ? 'fr' then n := n || jsonb_build_object('fr', w); end if;   -- nobody writes in another name
    insert into os.docs (col, id, body, dn, who) values (c, i, n, (v ->> 'dn')::int, w)
      on conflict (col, id) do update set body = excluded.body, dn = excluded.dn, at = now(), who = w;
  end if;
end $$;

create function public.os_del(c text, i text) returns void language plpgsql security definer set search_path = '' as $$
declare w int := os.me(); r text := os.role(); o os.docs;
begin
  if w is null then raise exception 'not staff' using errcode = '42501'; end if;
  select * into o from os.docs where col = c and id = i;
  if o.id is null then return; end if;
  if c in ('w_backup', 'w_vault', 'w_meta') and r <> 'a' then return; end if;
  if c not in ('w_backup', 'w_vault', 'w_meta', 'w_on') and (os.hidden(c, o.body, w, r) <> '{}' or r = 'e' and o.who is distinct from w) then
    raise exception 'not allowed' using errcode = '42501'; end if;
  delete from os.docs where col = c and id = i;
end $$;

create function os.changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare d os.docs := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and new.body = old.body and new.dn is not distinct from old.dn then return new; end if;
  insert into public.os_tick (col, id) values (d.col, d.id) on conflict (col, id) do update set at = clock_timestamp();
  if d.col not in ('w_on', 'w_meta', 'w_backup') then insert into os.history (col, id, op, body, who) values (d.col, d.id, tg_op, case when tg_op <> 'INSERT' then old.body end, d.who); end if;
  return d;
end $$;
create trigger docs_changed after insert or update or delete on os.docs for each row execute function os.changed();

-- counts what each person asks Claude in a day. Called by the server only
create function public.os_ai(u uuid, most int) returns boolean language plpgsql security definer set search_path = '' as $$
declare w int; k int;
begin
  select id into w from os.staff where uid = u; if w is null then return false; end if;
  insert into os.ai_use values (w, current_date, 1) on conflict (id, day) do update set n = os.ai_use.n + 1 returning n into k;
  return k <= most;
end $$;
create function public.os_google(u uuid, t text default null) returns text language plpgsql security definer set search_path = '' as $$
begin
  if t is not null then insert into os.google (uid, token) values (u, t) on conflict (uid) do update set token = t, at = now(); end if;
  return (select token from os.google where uid = u);
end $$;

-- ---------- one file for each project, to read in the Supabase table view. Change a row in os.docs and the OS follows ----------
create view os.project_comments with (security_invoker = true) as
  select p.id::int project, p.body ->> 'n' name, c.n::int no, w.name wrote, t.name for_whom, c.v ->> 't' comment, c.v ->> 'on' written_on, c.v ->> 'by' is not null done, c.v ->> 'at' done_on
  from os.docs p, jsonb_array_elements(case when jsonb_typeof(p.body -> 'cm') = 'array' then p.body -> 'cm' else '[]' end) with ordinality c (v, n)
  left join os.staff w on w.id::text = c.v ->> 'w' left join os.staff t on t.id::text = c.v ->> 'to' where p.col = 'w_pr';
create view os.project_activity with (security_invoker = true) as
  select substring(a.body ->> 'k' from '\d+')::int project, date '1970-01-01' + a.dn + (a.body ->> 'd')::int as day, a.body ->> 't' as time, s.name who, a.body ->> 'ty' what, a.body ->> 'x' note
  from os.docs a left join os.staff s on s.id::text = a.body ->> 'w' where a.col = 'w_act' and a.body ->> 'k' ~ '^[pz]\d';
create view os.project_bills with (security_invoker = true) as
  select p.id::int project, p.body ->> 'n' name, b.n::int bill, b.v ->> 'no' number, round((b.v ->> 'a')::numeric * 100000) rupees, (array['not sent', 'sent', 'paid'])[(b.v ->> 's')::int + 1] state, b.v -> 'it' lines
  from os.docs p, jsonb_array_elements(case when jsonb_typeof(p.body -> 'bl') = 'array' then p.body -> 'bl' else '[]' end) with ordinality b (v, n) where p.col = 'w_pr';
create view os.clients with (security_invoker = true) as
  select c ->> 'n' client, c ->> 'a' person, c ->> 'e' email, c ->> 'p' phone, c ->> 'g' gstin, c ->> 'd' address
  from os.docs o, jsonb_array_elements(case when jsonb_typeof(o.body -> 'cu') = 'array' then o.body -> 'cu' else '[]' end) c where o.col = 'w_co';
create view os.vendors with (security_invoker = true) as
  select id::int, body ->> 'n' vendor, body ->> 'p' person, body ->> 'em' email, body ->> 'ph' phone, body ->> 'gs' gstin, body -> 'rs' rates from os.docs where col = 'w_vn';
create function os.project_file(i int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('project', (select body - '{cm,bl,rc}'::text[] from os.docs where col = 'w_pr' and id = i::text),
    'comments', (select jsonb_agg(to_jsonb(c)) from os.project_comments c where c.project = i),
    'activity', (select jsonb_agg(to_jsonb(a) order by a.day desc, a.time desc) from os.project_activity a where a.project = i),
    'bills', (select jsonb_agg(to_jsonb(b)) from os.project_bills b where b.project = i),
    'meetings', (select jsonb_agg(body) from os.docs where col = 'w_mg' and body ->> 'k' = 'p' || i),
    'papers', (select body -> 'rc' from os.docs where col = 'w_pr' and id = i::text)) $$;

create function os.backup_now() returns void language sql security definer set search_path = '' as $$
  insert into os.backup (day, docs) select current_date, jsonb_agg(to_jsonb(d)) from os.docs d where col not in ('w_on', 'w_backup')
    on conflict (day) do update set docs = excluded.docs, at = now();
  delete from os.backup where day < current_date - 30;
$$;

revoke all on all functions in schema public, os from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.os_tick from anon, authenticated;
    revoke all on all functions in schema public from anon;
    revoke execute on function public.os_ai(uuid, int), public.os_google(uuid, text) from anon, authenticated;
  end if;
end $$;
grant usage on schema os to authenticated;
grant execute on function os.me(), public.os_hello(), public.os_list(text), public.os_get(text, text), public.os_put(text, text, jsonb), public.os_del(text, text) to authenticated;
grant select on public.os_tick to authenticated;
grant execute on function public.os_ai(uuid, int), public.os_google(uuid, text) to service_role;

-- parts that exist only on Supabase itself
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.os_tick; end if;
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit) values ('files', 'files', false, 26214400) on conflict do nothing;
    create policy files_staff_add on storage.objects for insert to authenticated with check (bucket_id = 'files' and name like 'up/%' and (select os.me()) is not null);
    create policy files_staff_see on storage.objects for select to authenticated using (bucket_id = 'files' and (select os.me()) is not null);
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('studio-backup', '30 18 * * *', 'select os.backup_now()');   -- midnight in India
  end if;
end $$;
