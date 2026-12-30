-- Alerts on phones and computers, also when the page is closed.
-- One row for each browser that said yes. Only the server reads these.
create table os.push (endpoint text primary key check (length(endpoint) <= 1000), uid uuid not null references auth.users (id) on delete cascade, sub jsonb not null, at timestamptz not null default now());
create table os.push_sent (id text, ti text, at timestamptz not null default now(), primary key (id, ti));
alter table os.push enable row level security;
alter table os.push_sent enable row level security;

-- s: a browser says yes. A shared computer rings for the person who signed in last
create function public.os_push_save(u uuid, s jsonb) returns void language sql security definer set search_path = '' as $$
  insert into os.push (endpoint, uid, sub) values (s ->> 'endpoint', u, s) on conflict (endpoint) do update set uid = u, sub = s, at = now();
$$;
create function public.os_push_drop(e text) returns void language sql security definer set search_path = '' as $$ delete from os.push where endpoint = e $$;

-- who must hear about notice i. Only its writer can start this, once, within 10 minutes, and only the people named in it are given
create function public.os_push_for(u uuid, i text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare b jsonb; f int;
begin
  select id into f from os.staff where uid = u;
  select body into b from os.docs where col = 'w_no' and id = i;
  if f is null or b is null or (b ->> 'fr') is distinct from f::text or not (b ->> 'ti') ~ '^\d{12,14}(\.\d+)?$'
    or (b ->> 'ti')::numeric < extract(epoch from now()) * 1000 - 600000 then return '[]'; end if;
  insert into os.push_sent (id, ti) values (i, b ->> 'ti') on conflict do nothing;
  if not found then return '[]'; end if;
  delete from os.push_sent where at < now() - interval '1 day';
  return coalesce((select jsonb_agg(jsonb_build_object('sub', p.sub, 'k', b ->> 'k', 't',
      -- an employee never gets an amount
      left(case when s.role = 'e' then regexp_replace(b ->> 't', ',?\s*₹[0-9.,]+( ?(L|cr))?', '', 'g') else b ->> 't' end, 280)))
    from os.push p join os.staff s on s.uid = p.uid where s.id <> f and (os.has(b -> 'to', s.id) or os.has(b -> 'cc', s.id))), '[]');
end $$;

revoke all on function public.os_push_save(uuid, jsonb), public.os_push_drop(text), public.os_push_for(uuid, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.os_push_save(uuid, jsonb), public.os_push_drop(text), public.os_push_for(uuid, text) from anon, authenticated;
  end if;
end $$;
grant execute on function public.os_push_save(uuid, jsonb), public.os_push_drop(text), public.os_push_for(uuid, text) to service_role;
