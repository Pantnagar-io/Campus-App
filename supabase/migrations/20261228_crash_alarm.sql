-- The crash alarm: which errors broke a screen on somebody's phone, how often and since when. One row for each different error, never one for a person.
-- Written by the app without a login (campus/app/crash.js), so nobody can be recognised. Read only as a list, by the team, through crash_list().
create table private.crashes (
  id bigint generated always as identity primary key,
  what text not null, file text not null, line integer not null,
  screens text[] not null, browsers text[] not null, version text not null,
  times integer not null default 1,
  day date not null, today integer not null default 1,   -- how often on that day, for the limit
  first_at timestamptz not null default now(), last_at timestamptz not null default now(),
  unique (what, file, line)
);
create index crashes_last on private.crashes (last_at);
alter table private.crashes enable row level security;   -- no policies: only the functions below
revoke all on private.crashes from public, anon, authenticated;

-- One error. The phone has cleaned the text already; what still looks like an address, a number or a login is not kept, and neither is anything in another form.
-- Limits for all phones together: 50 new errors in 24 hours, 3000 reports a day. What is over them is left out without a word. 30 days after it last happened, an error is deleted.
create function public.crash_note(words text, file_name text, line_no integer, screen text, app_version text, browser text) returns void language plpgsql security definer set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if words is null or file_name is null or line_no is null or screen is null or app_version is null or browser is null
    or char_length(words) not between 1 and 200 or words ~ '[^ -~]' or words ~* '@|://|[0-9]{4}|[0-9a-f]{8}-[0-9a-f]{4}|[a-z0-9_-]{41}'
    or file_name !~ '^[A-Za-z0-9_.-]{1,60}$' or file_name ~ '[0-9]{4}' or line_no not between 0 and 999999 or screen !~ '^[a-z]{1,20}(/[a-z]{1,20})?$'
    or app_version !~ '^([0-9a-f]{12}|dev)$' or browser !~ '^[A-Za-z ]{1,20}( [0-9]{1,3})?, [A-Za-z]{1,10}$' then return; end if;
  delete from private.crashes where last_at < now() - interval '30 days';
  if (select coalesce(sum(c.today), 0) from private.crashes c where c.day = t) >= 3000 then return; end if;
  if not exists (select 1 from private.crashes c where c.what = words and c.file = file_name and c.line = line_no)
    and (select count(*) from private.crashes c where c.first_at > now() - interval '1 day') >= 50 then return; end if;
  insert into private.crashes as c (what, file, line, screens, browsers, version, day) values (words, file_name, line_no, array[screen], array[browser], app_version, t)
  on conflict (what, file, line) do update set times = c.times + 1, today = case when c.day = t then c.today + 1 else 1 end, day = t, last_at = now(), version = excluded.version,
    screens = case when screen = any (c.screens) or cardinality(c.screens) >= 6 then c.screens else c.screens || excluded.screens end,
    browsers = case when browser = any (c.browsers) or cardinality(c.browsers) >= 6 then c.browsers else c.browsers || excluded.browsers end;
end $$;
revoke all on function public.crash_note(text, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.crash_note(text, text, integer, text, text, text) to anon;   -- the app never sends it with a login

-- For everybody on the team, like the rest of the dashboard: the 50 newest and the 50 most frequent.
create function public.crash_list() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from private.crashes where last_at < now() - interval '30 days';
  return (select coalesce(jsonb_agg(jsonb_build_object('what', x.what, 'file', x.file, 'line', x.line, 'screens', x.screens, 'browsers', x.browsers, 'version', x.version, 'times', x.times, 'first_at', x.first_at, 'last_at', x.last_at) order by x.last_at desc), '[]')
    from (select c.*, row_number() over (order by c.last_at desc) newest, row_number() over (order by c.times desc, c.last_at desc) often from private.crashes c) x where x.newest <= 50 or x.often <= 50);
end $$;
revoke all on function public.crash_list() from public, anon, authenticated;
grant execute on function public.crash_list() to authenticated;
