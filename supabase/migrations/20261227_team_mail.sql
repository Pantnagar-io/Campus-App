-- One conversation between each person and the whole team that runs the app. Any admin reads and answers it; the person sees "the team".
create table public.team_mail (id bigint generated always as identity primary key, person uuid not null references public.profiles(id) on delete cascade, sender uuid references public.profiles(id) on delete set null, from_team boolean not null, body text not null check (char_length(btrim(body)) between 1 and 1000), nonce uuid unique, read_at timestamptz, created_at timestamptz not null default now());
create index team_mail_person on public.team_mail (person, id desc); create index team_mail_sender on public.team_mail (sender); create index team_mail_new on public.team_mail (from_team, person) where read_at is null;
alter table public.team_mail enable row level security; revoke all on public.team_mail from public, anon, authenticated;   -- functions only
-- Mine from the team, and for an admin also the people who wait for an answer.
create function private.team_unread(me uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.team_mail where person = me and from_team and read_at is null) + case when private.is_admin() then (select count(distinct person) from public.team_mail where not from_team and read_at is null) else 0 end $$;
-- `who` empty: I write to the team. Otherwise an admin writes to that person as the team.
create function public.team_say(who uuid, words text, once uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); team boolean := who is not null; p uuid := coalesce(who, me); w text := left(btrim(coalesce(words, '')), 1000); n bigint;
begin
  if me is null or w = '' then raise exception 'not allowed' using errcode = '42501'; end if;
  if team and not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p and ready and not blocked) then raise exception 'cannot write to this person' using errcode = 'P0001'; end if;
  if once is not null then select id into n from public.team_mail where nonce = once and sender = me; if n is not null then return n; end if; end if;
  if (select count(*) from public.team_mail where sender = me and created_at > now() - interval '1 hour') >= (case when team then 100 else 30 end) then raise exception 'too many messages' using errcode = 'P0001'; end if;
  insert into public.team_mail (person, sender, from_team, body, nonce) values (p, me, team, w, once) returning id into n;
  if team then
    update public.team_mail set read_at = now() where person = p and not from_team and read_at is null; perform private.note('wrote as the team to', (select name from public.profiles where id = p));
    if exists (select 1 from public.push_subs where person = p) then perform private.push_out('teammail', n::text, 0); end if; perform private.poke('u.' || p);
  -- One notification for the team until somebody reads, not one for each line.
  elsif not exists (select 1 from public.team_mail where person = p and not from_team and read_at is null and id <> n) and exists (select 1 from public.push_subs s join public.profiles a on a.id = s.person where a.admin) then perform private.push_out('teamask', n::text, 0); end if;
  return n;
end $$;
create function public.team_thread(who uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); team boolean := who is not null; p uuid := coalesce(who, me); r jsonb;
begin
  if me is null or (team and not private.is_admin()) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.team_mail set read_at = now() where person = p and from_team = (not team) and read_at is null;
  select jsonb_build_object('name', x.name, 'line', private.line(x), 'icon', x.icon, 'list', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.from_team = team, 'by', case when team and m.from_team then (select split_part(s.name, ' ', 1) from public.profiles s where s.id = m.sender) end, 'body', m.body, 'at', m.created_at, 'seen', m.read_at is not null) order by m.id), '[]') from (select * from public.team_mail where person = p order by id desc limit 200) m)) into r from public.profiles x where x.id = p;
  return r;
end $$;
create function public.team_inbox() returns table (person uuid, name text, line text, icon text, body text, from_team boolean, by_name text, at timestamptz, unread bigint) language sql stable security definer set search_path = '' as $$
  with last as (select distinct on (t.person) t.* from public.team_mail t order by t.person, t.id desc), new as (select u.person, count(*) n from public.team_mail u where not u.from_team and u.read_at is null group by u.person)
  select p.id, p.name, private.line(p), p.icon, left(m.body, 140), m.from_team, coalesce(split_part(s.name, ' ', 1), ''), m.created_at, coalesce(w.n, 0)
  from last m join public.profiles p on p.id = m.person left join new w on w.person = m.person left join public.profiles s on m.from_team and s.id = m.sender where private.is_admin() order by (w.n is not null) desc, m.created_at desc limit 300 $$;
-- For the row on top of Messages.
create function public.team_row() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('n', (select count(*) from public.team_mail where person = (select auth.uid()) and from_team and read_at is null), 'last', (select left(body, 140) from public.team_mail where person = (select auth.uid()) order by id desc limit 1), 'waiting', case when private.is_admin() then (select count(distinct person) from public.team_mail where not from_team and read_at is null) end) where (select auth.uid()) is not null $$;
do $$ declare d text := pg_get_functiondef('public.chat_unread()'::regprocedure); begin if position('jsonb_build_object(''n'', (select' in d) = 0 then raise exception 'chat_unread is not as expected'; end if; execute replace(d, 'jsonb_build_object(''n'', (select', 'jsonb_build_object(''n'', private.team_unread(me) + (select'); end $$;
alter function public.push_job(text, text, integer) set schema private; alter function private.push_job(text, text, integer) rename to push_job_before_mail;
create function public.push_job(what text, row_id text, page integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if what = 'teammail' then return (select jsonb_build_object('title', 'The Pantnagar Campus team', 'body', left(m.body, 120), 'url', '#teamchat', 'tag', 'teammail', 'to', (select coalesce(jsonb_agg(jsonb_build_object('e', s.endpoint, 'k', s.p256dh, 'a', s.auth)), '[]') from public.push_subs s where s.person = m.person)) from public.team_mail m where m.id::text = row_id);
  elsif what = 'teamask' then return (select jsonb_build_object('title', p.name || ' wrote to the team', 'body', left(m.body, 120), 'url', '#teamchat/' || p.id, 'tag', 'teamask.' || p.id, 'to', (select coalesce(jsonb_agg(jsonb_build_object('e', s.endpoint, 'k', s.p256dh, 'a', s.auth)), '[]') from public.push_subs s join public.profiles a on a.id = s.person where a.admin and a.id <> m.sender)) from public.team_mail m join public.profiles p on p.id = m.person where m.id::text = row_id); end if;
  return private.push_job_before_mail(what, row_id, page);
end $$;
revoke all on function public.push_job(text, text, integer), private.push_job_before_mail(text, text, integer) from public, anon, authenticated; grant execute on function public.push_job(text, text, integer) to service_role;
revoke all on function private.team_unread(uuid), public.team_say(uuid, text, uuid), public.team_thread(uuid), public.team_inbox(), public.team_row() from public, anon, authenticated;
grant execute on function public.team_say(uuid, text, uuid), public.team_thread(uuid), public.team_inbox(), public.team_row() to authenticated;
