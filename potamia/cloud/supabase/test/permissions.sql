-- run on an empty Postgres: psql -v ON_ERROR_STOP=1 -f test/permissions.sql (it loads the migration itself)
create role anon; create role authenticated; create role service_role;
create schema auth; grant usage on schema auth to authenticated;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
\ir ../migrations/0001_studio_os.sql
\ir ../migrations/0002_push.sql
insert into auth.users select ('00000000-0000-0000-0000-00000000000' || n)::uuid, 'p' || n || '@example.com', now() from generate_series(0, 4) n;
insert into os.staff (id, email, name, role) values (0, 'p0@example.com', 'Admin', 'a'), (1, 'P1@example.com', 'Manager', 'm'), (2, 'p2@example.com', 'Designer', 'e'), (3, 'p3@example.com', 'BD', 'e');
create function pg_temp.am(n int) returns void language sql as $$ select set_config('t.uid', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED: %', m; end if; raise notice 'ok  %', m; end $$;
create function pg_temp.j(c text, i text) returns jsonb language sql as $$ select public.os_get(c, i) -> 'data' -> 'j' $$;
grant usage on schema os to authenticated;
set role authenticated;
do $$ begin
  perform pg_temp.am(4); perform pg_temp.ok(public.os_hello() is null, 'a stranger with a Google account gets nothing');
  begin perform public.os_list('w_pr'); perform pg_temp.ok(false, 'stranger reads'); exception when insufficient_privilege then raise notice 'ok  a stranger cannot read'; end;
  for n in 0..3 loop perform pg_temp.am(n); perform pg_temp.ok((public.os_hello() ->> 'id')::int = n, 'sign in ' || n); end loop;
  perform pg_temp.am(0);
  perform public.os_put('w_pr', '0', '{"dn":100,"j":"{\"i\":0,\"n\":\"Stand\",\"w\":2,\"b\":5,\"bl\":[{\"a\":2.5,\"s\":1,\"no\":\"X/1\"}],\"bq\":[[\"Wall\",\"1\",\"sq ft\",\"90\"]],\"rc\":[1],\"tm\":{\"3\":1},\"cm\":[]}"}');
  perform public.os_put('w_tn', '0', '{"dn":100,"j":{"i":0,"n":"Secret tender","s":0,"cm":[{"w":0,"to":3,"t":"look"}]}}');
  perform public.os_put('w_tn', '1', '{"dn":100,"j":{"i":1,"n":"Other tender","s":0,"cm":[]}}');
  perform public.os_put('w_hr', '2', '{"dn":100,"j":{"i":2,"em":"p2@example.com","bk":"123","pan":"P"}}');
  perform public.os_put('w_no', '0', '{"dn":100,"j":{"to":[3],"cc":[],"fr":0,"t":"about the tender","k":"X0"}}');
  perform public.os_put('w_co', '0', '{"dn":100,"j":{"i":0,"n":"Studio","bk":"account","cu":[{"n":"Client"}]}}');
  perform pg_temp.ok(pg_temp.j('w_pr', '0') -> 'bl' -> 0 ->> 'no' = 'X/1', 'admin sees the bill');
  perform pg_temp.am(1);
  perform pg_temp.ok(pg_temp.j('w_pr', '0') ->> 'b' = '5', 'manager sees money');
  perform pg_temp.ok(pg_temp.j('w_tn', '0') ->> 'n' = '', 'manager not named in a tender does not see it');
  perform pg_temp.am(2);
  perform pg_temp.ok(pg_temp.j('w_pr', '0') ->> 'n' = 'Stand' and pg_temp.j('w_pr', '0') -> 'bl' = '[]' and pg_temp.j('w_pr', '0') ->> 'b' = '0' and pg_temp.j('w_pr', '0') -> 'bq' = '[]', 'designer sees the project, no money');
  perform pg_temp.ok(position('90' in public.os_list('w_pr')::text) = 0 and position('X/1' in public.os_list('w_pr')::text) = 0, 'no money in the list');
  perform pg_temp.ok(jsonb_array_length(public.os_list('w_tn')) = 2 and position('Secret' in public.os_list('w_tn')::text) = 0, 'tenders come blank, order kept');
  perform pg_temp.ok(pg_temp.j('w_no', '0') ->> 't' = '', 'notice of someone else is blank');
  perform pg_temp.ok(not (pg_temp.j('w_co', '0')::text like '%account%' or pg_temp.j('w_co', '0')::text like '%Client%'), 'bank and clients are hidden');
  perform public.os_put('w_pr', '0', '{"dn":100,"j":{"i":0,"n":"Stand 2","w":2,"b":0,"bl":[{"a":99}],"bq":[],"tm":{"3":1},"cm":[{"w":2,"to":2,"t":"done"}]}}');
  perform public.os_put('w_tn', '0', '{"dn":100,"j":{"i":0,"n":"hacked"}}');
  perform public.os_put('w_hr', '2', '{"dn":100,"j":{"i":2,"em":"p2@example.com","bk":"124","rl":"a"}}');
  perform pg_temp.ok(public.os_hello() ->> 'role' = 'e', 'nobody makes themselves an admin');
  perform public.os_put('w_no', '1', '{"dn":100,"j":{"to":[3],"cc":[],"fr":0,"t":"hi","k":"w0"}}');
  begin perform public.os_del('w_pr', '0'); perform pg_temp.ok(false, 'designer deletes'); exception when insufficient_privilege then raise notice 'ok  designer cannot delete a project'; end;
  begin perform 1 from os.docs; perform pg_temp.ok(false, 'direct table read'); exception when insufficient_privilege then raise notice 'ok  tables are closed'; end;
  begin perform public.os_google(auth.uid()); perform pg_temp.ok(false, 'token read'); exception when insufficient_privilege then raise notice 'ok  Google keys are closed'; end;
  perform pg_temp.am(3);
  perform pg_temp.ok(pg_temp.j('w_tn', '0') ->> 'n' = 'Secret tender', 'the person named sees that tender');
  perform pg_temp.ok(pg_temp.j('w_tn', '1') ->> 'n' = '', 'but not the other one');
  perform pg_temp.ok(pg_temp.j('w_no', '1') ->> 'fr' = '2', 'a notice carries the real sender');
  perform pg_temp.ok(not (pg_temp.j('w_hr', '2') ->> 'bk' = '124'), 'bank of others is hidden');
  perform pg_temp.am(0);
  perform pg_temp.ok(pg_temp.j('w_pr', '0') ->> 'n' = 'Stand 2' and pg_temp.j('w_pr', '0') -> 'bl' -> 0 ->> 'a' = '2.5' and pg_temp.j('w_pr', '0') ->> 'b' = '5', 'designer changed the name, money stayed');
  perform pg_temp.ok(pg_temp.j('w_tn', '0') ->> 'n' = 'Secret tender', 'a hidden tender cannot be changed');
  perform pg_temp.ok((select count(*) from public.os_tick) >= 7, 'changes are announced');
end $$;
reset role;
select pg_temp.ok(jsonb_array_length(os.project_file(0) -> 'comments') = 1 and os.project_file(0) -> 'bills' -> 0 ->> 'rupees' = '250000', 'project file has comments and bills');
update os.docs set body = jsonb_set(body, '{n}', '"From the back"') where col = 'w_pr' and id = '0';
select pg_temp.ok((select count(*) from os.history where col = 'w_pr' and op = 'UPDATE') = 2, 'every change is kept');
select os.backup_now(); select pg_temp.ok((select jsonb_array_length(docs) from os.backup) > 5, 'backup');
-- alerts
do $$ declare q jsonb; u text := '00000000-0000-0000-0000-00000000000'; t bigint := (extract(epoch from now()) * 1000)::bigint; begin
  for n in 0..3 loop perform public.os_push_save((u || n)::uuid, jsonb_build_object('endpoint', 'https://fcm.googleapis.com/' || n)); end loop;
  insert into os.docs (col, id, body, dn, who) values ('w_no', '8', jsonb_build_object('to', '[3]'::jsonb, 'cc', '[1]'::jsonb, 'fr', 2, 't', 'Paid, ₹2.5 L for Stand', 'k', 'p0', 'ti', t), 100, 2),
    ('w_no', '9', jsonb_build_object('to', '[3]'::jsonb, 'fr', 2, 't', 'old', 'ti', t - 900000), 100, 2);
  perform pg_temp.ok(public.os_push_for((u || 3)::uuid, '8') = '[]', 'only the writer can ring');
  q := public.os_push_for((u || 2)::uuid, '8');
  perform pg_temp.ok(jsonb_array_length(q) = 2 and position('/0' in q::text) = 0 and position('/2' in q::text) = 0, 'only the people named are rung');
  perform pg_temp.ok((select x ->> 't' from jsonb_array_elements(q) x where x -> 'sub' ->> 'endpoint' like '%/3') = 'Paid for Stand' and q::text like '%2.5 L%', 'an employee gets no amount, a manager does');
  perform pg_temp.ok(public.os_push_for((u || 2)::uuid, '8') = '[]', 'rings once');
  perform pg_temp.ok(public.os_push_for((u || 2)::uuid, '9') = '[]', 'an old notice does not ring');
  perform public.os_push_save((u || 1)::uuid, '{"endpoint":"https://fcm.googleapis.com/3"}');
  perform pg_temp.ok((select uid from os.push where endpoint like '%/3') = (u || 1)::uuid, 'a shared computer rings for the last person');
  perform public.os_push_drop('https://fcm.googleapis.com/3'); perform pg_temp.ok((select count(*) from os.push) = 3, 'a dead address goes');
end $$;
set role authenticated;
do $$ begin
  begin perform public.os_push_for(auth.uid(), '8'); perform pg_temp.ok(false, 'person calls push'); exception when insufficient_privilege then raise notice 'ok  alert functions are closed'; end;
end $$;
reset role;
