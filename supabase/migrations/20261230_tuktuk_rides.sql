-- Tuk-tuk rides: a student asks, the nearest free driver is asked, both see each other until the ride ends. Cash; the app knows no fare.
-- Everything is decided here. The app calls the functions at the end (campus/tuktuk/rides.js); no table can be read directly.
-- Everything that changes a ride first takes one lock for all rides (private.ride_lock), so two drivers can never get one ride. The unique
-- indexes say the same a second time. Nothing waits for a scheduler: whoever asks for the state moves what is late (private.ride_move).

-- People who drive. Nobody drives before the owner has said yes. Only the newest position is here, only on duty.
create table private.ride_drivers (
  person uuid primary key references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  tag text not null check (tag ~ '^[A-Za-z0-9 -]{2,14}$'),       -- the number on the tuk-tuk
  state text not null default 'waiting' check (state in ('waiting', 'ok', 'stopped', 'no')),
  note text not null default '' check (char_length(note) <= 300),  -- from the owner, shown to the driver
  asked_at timestamptz not null default now(),
  duty boolean not null default false,
  phone text not null default '' check (char_length(phone) <= 40), -- a random word: which phone is on duty
  lat double precision, lng double precision, heading real, speed real,
  at timestamptz not null default now(),                           -- when the phone last sent a position
  check (duty or lat is null)
);

create table private.rides (
  id uuid primary key default gen_random_uuid(),
  student uuid not null references public.profiles (id) on delete cascade,
  driver uuid references private.ride_drivers (person) on delete set null,
  state text not null default 'searching' check (state in ('searching', 'accepted', 'arrived', 'riding', 'done', 'cancelled', 'nobody')),
  from_name text not null, from_lat double precision, from_lng double precision,   -- the points are deleted 24 hours after the end
  to_name text not null, to_lat double precision, to_lng double precision,
  people smallint not null check (people between 1 and 4),
  km numeric(5, 1) not null,
  code text not null default '', tries smallint not null default 0, locked_until timestamptz,
  asked_at timestamptz not null, accepted_at timestamptz, arrived_at timestamptz, started_at timestamptz, ended_at timestamptz,
  cancelled_by text not null default '' check (cancelled_by in ('', 'student', 'driver', 'team', 'time')),
  why text not null default '' check (char_length(why) <= 60),
  driver_stars smallint check (driver_stars between 1 and 5), driver_words text not null default '',   -- about the driver, from the student
  rider_stars smallint check (rider_stars between 1 and 5), rider_words text not null default '',      -- about the student, from the driver
  check (state not in ('accepted', 'arrived', 'riding') or driver is not null),
  check ((state in ('done', 'cancelled', 'nobody')) = (ended_at is not null))
);
create unique index rides_one_student on private.rides (student) where ended_at is null;
create unique index rides_one_driver on private.rides (driver) where ended_at is null;
create index rides_student on private.rides (student, asked_at desc);
create index rides_driver on private.rides (driver, ended_at desc);
create index rides_points on private.rides (ended_at) where from_lat is not null;
create index rides_ended on private.rides (ended_at);

create table private.ride_offers (
  id uuid primary key default gen_random_uuid(),
  ride uuid not null references private.rides (id) on delete cascade,
  driver uuid not null references private.ride_drivers (person) on delete cascade,
  state text not null default 'open' check (state in ('open', 'yes', 'no', 'late', 'gone')),
  until timestamptz not null
);
create unique index ride_offers_one_ride on private.ride_offers (ride) where state = 'open';
create unique index ride_offers_one_driver on private.ride_offers (driver) where state = 'open';
create index ride_offers_ride on private.ride_offers (ride, driver);
create index ride_offers_driver on private.ride_offers (driver);

create table private.ride_reports (
  id bigint generated always as identity primary key,
  ride uuid not null references private.rides (id) on delete cascade,
  by uuid not null references public.profiles (id) on delete cascade,
  why text not null check (char_length(why) between 1 and 60),
  note text not null default '' check (char_length(note) <= 300),
  at timestamptz not null default now(),
  closed_at timestamptz, answer text not null default '' check (char_length(answer) <= 300),
  unique (ride, by)
);
create index ride_reports_by on private.ride_reports (by);

-- The switch for the whole booking. Off until the owner turns it on; while it is off, only the owner and the testers can use it.
create table private.ride_switch (one boolean primary key default true check (one), on_ boolean not null default false);
insert into private.ride_switch default values;
create table private.ride_testers (person uuid primary key references public.profiles (id) on delete cascade, at timestamptz not null default now());
alter table private.ride_switch enable row level security;
alter table private.ride_testers enable row level security;
revoke all on private.ride_switch, private.ride_testers from public, anon, authenticated;

alter table private.ride_drivers enable row level security;   -- no policies: only the functions below
alter table private.rides enable row level security;
alter table private.ride_offers enable row level security;
alter table private.ride_reports enable row level security;
revoke all on private.ride_drivers, private.rides, private.ride_offers, private.ride_reports from public, anon, authenticated;

-- Small helpers ------------------------------------------------------------------------------------------------
create function private.ride_lock() returns void language sql volatile set search_path = '' as $$ select pg_catalog.pg_advisory_xact_lock(20261230) $$;
create function private.ride_no(code text) returns void language plpgsql set search_path = '' as $$
begin raise exception 'ride:%', code using errcode = case when code in ('login', 'not_allowed') then '42501' else 'P0001' end; end $$;
create function private.ride_first(name text) returns text language sql immutable set search_path = '' as $$ select split_part(btrim(coalesce(name, '')), ' ', 1) $$;
-- Text that the other person will read: no control characters, no brackets, no phone number, no email address.
create function private.ride_text(t text, most integer) returns text language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''), '[[:cntrl:]<>]', ' ', 'g'), '[^ ]+@[^ ]+', '', 'g'), '[0-9]([ .-]?[0-9]){8,}', '', 'g')), most) $$;
-- Metres in a straight line. The same numbers as campus/tuktuk/radarGeo.js. Roads here are about 1.3 times as long.
create function private.ride_metres(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns double precision language sql immutable set search_path = '' as $$
  select sqrt(power((lat1 - lat2) * 110540, 2) + power((lng1 - lng2) * 97343, 2)) $$;
create function private.ride_minutes(metres double precision) returns integer language sql immutable set search_path = '' as $$ select greatest(1, round(metres * 1.3 / 4.2 / 60))::integer $$;
create function private.ride_inside(lat double precision, lng double precision) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(lat between 28.98 and 29.055 and lng between 79.42 and 79.525, false) $$;
-- { lat, lng, name } from the phone, or an error.
create function private.ride_place(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p -> 'lat') is distinct from 'number' or jsonb_typeof(p -> 'lng') is distinct from 'number' then perform private.ride_no('place'); end if;
  if abs((p ->> 'lat')::numeric) > 90 or abs((p ->> 'lng')::numeric) > 180 or not private.ride_inside((p ->> 'lat')::double precision, (p ->> 'lng')::double precision) then perform private.ride_no('place'); end if;
  return jsonb_build_object('lat', p -> 'lat', 'lng', p -> 'lng', 'name', coalesce(nullif(private.ride_text(p ->> 'name', 60), ''), 'Campus road'));
end $$;
-- The average of the stars, but only from three on: before that a person could tell who gave which.
create function private.ride_stars(who uuid, drives boolean) returns numeric language sql stable security definer set search_path = '' as $$
  select case when count(*) >= 3 then round(avg(s), 1) end from (select driver_stars s from private.rides where drives and driver = who union all select rider_stars from private.rides where not drives and student = who) x where s is not null $$;

-- May this person book or drive now: the switch is on, or they are the owner or a tester.
create function private.ride_admits(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.ride_switch s where s.on_) or exists (select 1 from private.ride_testers x where x.person = who)
    or exists (select 1 from public.team t join public.profiles p on p.id = t.person where t.person = who and t.owner and p.admin and not p.blocked) $$;

-- What one of the two people may see of a ride. The code only for the student, the position only while the ride is open and fresh.
create function private.ride_json(r private.rides, me uuid) returns jsonb language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'state', r.state, 'from', jsonb_build_object('name', r.from_name, 'lat', r.from_lat, 'lng', r.from_lng), 'to', jsonb_build_object('name', r.to_name, 'lat', r.to_lat, 'lng', r.to_lng),
    'people', r.people, 'km', r.km, 'code', case when r.student = me and r.state in ('accepted', 'arrived') then r.code end,
    'driver', (select jsonb_build_object('name', private.ride_first(d.name), 'tag', d.tag, 'rating', private.ride_stars(d.person, true),
        'lat', case when f.ok then d.lat end, 'lng', case when f.ok then d.lng end, 'heading', case when f.ok then d.heading end, 'at', case when f.ok then d.at end)
      from private.ride_drivers d, lateral (select r.ended_at is null and d.lat is not null and d.at > clock_timestamp() - interval '2 minutes' ok) f where d.person = r.driver),
    'rider', case when r.driver = me then (select jsonb_build_object('name', private.ride_first(p.name), 'rating', private.ride_stars(p.id, false)) from public.profiles p where p.id = r.student) end,
    'my_stars', case when r.student = me then r.driver_stars else r.rider_stars end,
    'asked_at', r.asked_at, 'accepted_at', r.accepted_at, 'arrived_at', r.arrived_at, 'started_at', r.started_at, 'ended_at', r.ended_at, 'cancelled_by', nullif(r.cancelled_by, ''), 'why', r.why)
  where me in (r.student, r.driver) $$;
-- The open ride, otherwise the one that ended in the last ten minutes, so that a page opened again still shows the stars or the reason.
create function private.ride_student_state(me uuid) returns jsonb language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'ride', (select private.ride_json(r, me) from private.rides r where r.student = me and (r.ended_at is null or r.ended_at > clock_timestamp() - interval '10 minutes') order by r.ended_at desc nulls first limit 1)) $$;
create function private.ride_driver_state(me uuid) returns jsonb language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'duty', coalesce((select d.duty from private.ride_drivers d where d.person = me), false), 'phone', (select nullif(d.phone, '') from private.ride_drivers d where d.person = me and d.duty),
    'offer', (select jsonb_build_object('id', o.id, 'left', greatest(0, ceil(extract(epoch from o.until - clock_timestamp())))::integer, 'from', jsonb_build_object('name', r.from_name, 'lat', r.from_lat, 'lng', r.from_lng), 'to', jsonb_build_object('name', r.to_name, 'lat', r.to_lat, 'lng', r.to_lng),
        'people', r.people, 'km', r.km, 'rider', (select jsonb_build_object('name', private.ride_first(p.name), 'rating', private.ride_stars(p.id, false)) from public.profiles p where p.id = r.student))
      from private.ride_offers o join private.rides r on r.id = o.ride where o.driver = me and o.state = 'open' and o.until > clock_timestamp()),
    'ride', (select private.ride_json(r, me) from private.rides r where r.driver = me and (r.ended_at is null or r.ended_at > clock_timestamp() - interval '10 minutes') order by r.ended_at desc nulls first limit 1)) $$;

-- A phone alert, only if the person has a phone that wants them. `what` is read by push_job below.
create function private.ride_tell(who uuid, what text, about text) returns void language plpgsql security definer set search_path = '' as $$
begin if exists (select 1 from public.push_subs s where s.person = who) then perform private.push_out(what, about, 0); end if; end $$;

-- Moving on ----------------------------------------------------------------------------------------------------
-- Who may not drive now goes off duty, after the ride that is running. Old things go: a position after 2 minutes of silence, duty after 15, points 24 hours after the end, a ride after 90 days (not while a report is open).
create function private.ride_old() returns boolean language sql volatile security definer set search_path = '' as $$
  select exists (select 1 from private.ride_drivers d where d.lat is not null and d.at <= clock_timestamp() - interval '2 minutes')
    or exists (select 1 from private.ride_drivers d where d.duty and (d.at <= clock_timestamp() - interval '15 minutes' or not private.ride_admits(d.person)) and not exists (select 1 from private.rides r where r.driver = d.person and r.ended_at is null))
    or exists (select 1 from private.rides r where r.from_lat is not null and r.ended_at <= clock_timestamp() - interval '24 hours')
    or exists (select 1 from private.rides r where r.ended_at <= clock_timestamp() - interval '90 days' and not exists (select 1 from private.ride_reports x where x.ride = r.id and x.closed_at is null)) $$;
create function private.ride_clean() returns void language plpgsql security definer set search_path = '' as $$
declare t timestamptz := clock_timestamp();
begin
  update private.ride_drivers set lat = null, lng = null, heading = null, speed = null where lat is not null and at <= t - interval '2 minutes';
  update private.ride_drivers d set duty = false, phone = '', lat = null, lng = null, heading = null, speed = null where d.duty and (d.at <= t - interval '15 minutes' or not private.ride_admits(d.person)) and not exists (select 1 from private.rides r where r.driver = d.person and r.ended_at is null);
  update private.rides set from_lat = null, from_lng = null, to_lat = null, to_lng = null where from_lat is not null and ended_at <= t - interval '24 hours';
  delete from private.rides r where r.ended_at <= t - interval '90 days' and not exists (select 1 from private.ride_reports x where x.ride = r.id and x.closed_at is null);
end $$;

-- Ends what is late and asks the next driver. Called by everything below; does nothing, and takes no lock, when nothing is due.
create function private.ride_move() returns void language plpgsql security definer set search_path = '' as $$
declare t timestamptz := clock_timestamp(); r private.rides; d uuid; o uuid; ends timestamptz;
begin
  if not (exists (select 1 from private.rides x where x.ended_at is null and (x.state = 'searching' or coalesce(x.started_at, x.accepted_at) <= t - interval '1 hour')) or private.ride_old()) then return; end if;
  perform private.ride_lock(); t := clock_timestamp();
  perform private.ride_clean();
  -- Two seconds more than the driver sees, for a slow connection.
  update private.ride_offers set state = 'late' where state = 'open' and until + interval '2 seconds' <= t;
  update private.rides set state = 'nobody', ended_at = t where state = 'searching' and asked_at + interval '3 minutes' <= t;
  update private.rides set state = 'cancelled', cancelled_by = 'team', ended_at = t where state = 'searching' and (not private.ride_admits(student) or exists (select 1 from public.profiles p where p.id = student and p.blocked));   -- booking was switched off, or the student was blocked
  update private.rides set state = 'cancelled', cancelled_by = 'time', ended_at = t where state in ('accepted', 'arrived') and coalesce(arrived_at, accepted_at) <= t - interval '1 hour';
  update private.rides set state = 'done', ended_at = t where state = 'riding' and started_at <= t - interval '3 hours';
  update private.ride_offers f set state = 'gone' where f.state = 'open' and (not private.ride_admits(f.driver) or not exists (select 1 from private.rides x where x.id = f.ride and x.state = 'searching'));
  for r in select x.* from private.rides x where x.state = 'searching' and x.asked_at + interval '175 seconds' > t and not exists (select 1 from private.ride_offers f where f.ride = x.id and f.state = 'open') order by x.asked_at loop
    -- Free, approved, heard of in the last 2 minutes, and did not say no. Who let it pass comes last; a phone that is awake comes before one that is quiet; then the nearest.
    select v.person into d from private.ride_drivers v join public.profiles p on p.id = v.person
      cross join lateral (select count(*) filter (where f.state = 'no') no, count(*) filter (where f.state = 'late') late from private.ride_offers f where f.ride = r.id and f.driver = v.person) was
      where v.state = 'ok' and v.duty and v.lat is not null and v.at > t - interval '2 minutes' and p.ready and not p.blocked and private.ride_admits(v.person) and v.person <> r.student and was.no = 0 and was.late < 3
        and not exists (select 1 from private.rides x where x.driver = v.person and x.ended_at is null) and not exists (select 1 from private.ride_offers f where f.driver = v.person and f.state = 'open')
        and not exists (select 1 from private.direct_blocks b where (b.by = v.person and b.who = r.student) or (b.by = r.student and b.who = v.person))
      order by was.late, v.at <= t - interval '45 seconds', private.ride_metres(v.lat, v.lng, r.from_lat, r.from_lng), v.person limit 1;
    if d is null then continue; end if;
    ends := least(t + interval '20 seconds', r.asked_at + interval '3 minutes');
    insert into private.ride_offers (ride, driver, until) values (r.id, d, ends) returning id into o;
    perform private.ride_tell(d, 'rideoffer', o::text);
  end loop;
end $$;

-- A driver is out: stopped by the owner, blocked by the team, or their account goes. A ride that has begun is not cut off, unless the account goes.
create function private.ride_drop(who uuid, by_whom text, gone boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  update private.ride_offers set state = 'gone' where driver = who and state = 'open';
  for r in update private.rides set state = 'cancelled', cancelled_by = by_whom, ended_at = clock_timestamp() where driver = who and state in ('accepted', 'arrived') returning id, student loop perform private.ride_tell(r.student, 'ride', r.id || '.off-student'); end loop;
  if gone then update private.rides set state = 'done', ended_at = clock_timestamp() where driver = who and state = 'riding'; end if;
end $$;
create function private.ride_stop(who uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_drop(who, 'team', false);
  update private.ride_drivers set duty = false, phone = '', lat = null, lng = null, heading = null, speed = null
    where person = who and not exists (select 1 from private.rides r where r.driver = who and r.ended_at is null);
end $$;
create function private.ride_driver_gone() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform private.ride_drop(old.person, 'driver', true); return old; end $$;
create trigger ride_driver_gone before delete on private.ride_drivers for each row execute function private.ride_driver_gone();
create function private.ride_blocked() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform private.ride_lock(); perform private.ride_stop(new.id); return null; end $$;
create trigger ride_blocked after update of blocked on public.profiles for each row when (new.blocked and not old.blocked) execute function private.ride_blocked();

-- Deleting an account takes the lock first, in the same order as everything else, so that the two never wait for each other.
create or replace function public.delete_me() returns void language sql security definer set search_path = '' as $$
  select private.ride_lock();
  delete from auth.users where id = (select auth.uid());
$$;

-- Clearing must also happen when nobody opens the tuk-tuk page: every opening of the app does it (last_seen), and the database's own clock
-- every minute where there is one (pg_cron, if this project has it). A failure here must never stop the app from opening.
create function private.ride_tidy() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.ride_old() and pg_catalog.pg_try_advisory_xact_lock(20261230) then perform private.ride_clean(); end if;
  return null;
exception when others then raise warning 'ride_tidy: %', sqlerrm; return null;
end $$;
create trigger ride_tidy after update of last_seen on public.profiles for each statement execute function private.ride_tidy();
do $$ begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';   -- as in Supabase's guide
    begin execute 'grant usage on schema cron to postgres'; execute 'grant all privileges on all tables in schema cron to postgres'; exception when others then null; end;   -- there already
    execute $c$ select cron.schedule('tuktuk-rides', '* * * * *', 'select private.ride_move()') $c$;
    execute $c$ select cron.schedule('tuktuk-rides-log', '17 3 * * *', $x$delete from cron.job_run_details where end_time < now() - interval '1 day' and jobid in (select jobid from cron.job where jobname like 'tuktuk-rides%')$x$) $c$;
  end if;
exception when others then raise warning 'No minute clock (%). Rides work without it; old positions then go when somebody opens the app.', sqlerrm;
end $$;

-- What the app calls -------------------------------------------------------------------------------------------
-- Who is asking, and may they: logged in; account filled in and not blocked; said that they are 18 or older.
create function private.ride_me(full_check boolean) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); p public.profiles;
begin
  select * into p from public.profiles x where x.id = me;
  if p.id is null then perform private.ride_no('login'); end if;
  if full_check then
    if p.blocked then perform private.ride_no('blocked'); end if;
    if not p.ready or btrim(p.name) = '' then perform private.ride_no('profile'); end if;
    if not exists (select 1 from private.agreements a where a.person = me and a.adult_at is not null) then perform private.ride_no('adult'); end if;
  end if;
  return me;
end $$;
-- "I am 18 or older", from somebody whose account is older than that question. It is added to the newest yes to the terms.
create function public.ride_adult() returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin
  update private.agreements a set adult_at = coalesce(a.adult_at, now()) where a.person = me and a.version = (select max(b.version) from private.agreements b where b.person = me);
  if not found then perform private.ride_no('terms'); end if;
  return true;
end $$;

create function private.ride_free(me uuid) returns setof private.ride_drivers language sql stable security definer set search_path = '' as $$
  select d.* from private.ride_drivers d join public.profiles p on p.id = d.person where d.state = 'ok' and d.duty and d.lat is not null and d.at > now() - interval '2 minutes' and p.ready and not p.blocked and d.person <> me and private.ride_admits(me) and private.ride_admits(d.person)
    and not exists (select 1 from private.rides r where r.driver = d.person and r.ended_at is null) $$;
create function public.ride_quote(a jsonb, b jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); f jsonb := private.ride_place(a); t jsonb := private.ride_place(b); m double precision;
begin
  m := private.ride_metres((f ->> 'lat')::double precision, (f ->> 'lng')::double precision, (t ->> 'lat')::double precision, (t ->> 'lng')::double precision);
  if m < 50 then perform private.ride_no('place'); end if;
  return (select jsonb_build_object('km', round((m * 1.3 / 1000)::numeric, 1), 'minutes', private.ride_minutes(m), 'drivers', count(*), 'wait', private.ride_minutes(min(private.ride_metres(d.lat, d.lng, (f ->> 'lat')::double precision, (f ->> 'lng')::double precision)))) from private.ride_free(me) d);
end $$;
-- For the map before asking. The exact position is only for the two people of a ride: here it is rounded to about 100 metres, without a name or a number.
create function public.ride_nearby() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin return (select coalesce(jsonb_agg(jsonb_build_object('lat', x.a, 'lng', x.b, 'heading', null)), '[]') from (select round(d.lat::numeric, 3) a, round(d.lng::numeric, 3) b from private.ride_free(me) d order by 1, 2 limit 10) x); end $$;

create function public.ride_ask(a jsonb, b jsonb, heads integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); f jsonb; t jsonb; m double precision; now_ timestamptz;
begin
  if not private.ride_admits(me) and not exists (select 1 from private.rides r where r.student = me and r.ended_at is null) then perform private.ride_no('closed'); end if;
  perform private.ride_me(true); f := private.ride_place(a); t := private.ride_place(b);
  m := private.ride_metres((f ->> 'lat')::double precision, (f ->> 'lng')::double precision, (t ->> 'lat')::double precision, (t ->> 'lng')::double precision);
  if m < 50 or heads is null or heads not between 1 and 4 then perform private.ride_no('place'); end if;
  perform private.ride_lock(); perform private.ride_move(); now_ := clock_timestamp();
  -- A double tap or a second phone gets the ride that is already open.
  if exists (select 1 from private.rides r where r.student = me and r.ended_at is null) then return private.ride_student_state(me); end if;
  if exists (select 1 from private.ride_drivers d where d.person = me and d.duty) or exists (select 1 from private.rides r where r.driver = me and r.ended_at is null) then perform private.ride_no('on_duty'); end if;
  if (select count(*) >= 12 or count(*) filter (where r.cancelled_by = 'student' and r.accepted_at is not null) >= 4 from private.rides r where r.student = me and r.asked_at > now_ - interval '1 hour') then perform private.ride_no('slow'); end if;
  insert into private.rides (student, from_name, from_lat, from_lng, to_name, to_lat, to_lng, people, km, code, asked_at)
    values (me, f ->> 'name', (f ->> 'lat')::double precision, (f ->> 'lng')::double precision, t ->> 'name', (t ->> 'lat')::double precision, (t ->> 'lng')::double precision, heads, round((m * 1.3 / 1000)::numeric, 1),
      lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28)::integer % 10000)::text, 4, '0'), now_);
  perform private.ride_move();
  return private.ride_student_state(me);
end $$;
create function public.ride_mine() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin perform private.ride_move(); return private.ride_student_state(me); end $$;
create function public.ride_history() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin return jsonb_build_object('now', clock_timestamp(), 'list', (select coalesce(jsonb_agg(private.ride_json(r, me) order by r.asked_at desc), '[]') from (select * from private.rides x where x.student = me and x.ended_at is not null order by x.asked_at desc limit 50) r)); end $$;

-- One of the two people, with the ride locked. The answer is the state for the side that this person is on.
create function private.ride_side(n uuid, me uuid) returns private.rides language plpgsql security definer set search_path = '' as $$
declare r private.rides;
begin
  perform private.ride_lock(); perform private.ride_move();
  select * into r from private.rides x where x.id = n and me in (x.student, x.driver) for update;
  if r.id is null then perform private.ride_no('gone'); end if;
  return r;
end $$;
create function private.ride_answer_for(r private.rides, me uuid) returns jsonb language sql volatile security definer set search_path = '' as $$ select case when r.student = me then private.ride_student_state(me) else private.ride_driver_state(me) end $$;
create function public.ride_cancel(ride uuid, reason text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); r private.rides := private.ride_side(ride_cancel.ride, me); side text := case when r.student = me then 'student' else 'driver' end;
begin
  if r.state = 'riding' then perform private.ride_no('riding'); end if;
  if r.ended_at is not null then if r.state = 'cancelled' then return private.ride_answer_for(r, me); end if; perform private.ride_no('gone'); end if;
  update private.rides x set state = 'cancelled', cancelled_by = side, why = private.ride_text(reason, 60), ended_at = clock_timestamp() where x.id = r.id;
  update private.ride_offers o set state = 'gone' where o.ride = r.id and o.state = 'open';
  if side = 'driver' then perform private.ride_tell(r.student, 'ride', r.id || '.off-student'); elsif r.driver is not null then perform private.ride_tell(r.driver, 'ride', r.id || '.off-driver'); end if;
  perform private.ride_move();
  return private.ride_answer_for(r, me);
end $$;
create function public.ride_rate(ride uuid, stars integer, words text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); r private.rides := private.ride_side(ride_rate.ride, me);
begin
  if r.state <> 'done' or r.ended_at < clock_timestamp() - interval '7 days' then perform private.ride_no('gone'); end if;
  if stars is null or stars not between 1 and 5 then perform private.ride_no('failed'); end if;
  if r.student = me then update private.rides x set driver_stars = stars, driver_words = private.ride_text(words, 300) where x.id = r.id; else update private.rides x set rider_stars = stars, rider_words = private.ride_text(words, 300) where x.id = r.id; end if;
end $$;
create function public.ride_report(ride uuid, reason text, words text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); r private.rides := private.ride_side(ride_report.ride, me); fresh boolean;
begin
  if r.driver is null then perform private.ride_no('gone'); end if;
  fresh := not exists (select 1 from private.ride_reports x where x.ride = r.id and x.by = me and x.closed_at is null);
  insert into private.ride_reports as x (ride, by, why, note) values (r.id, me, coalesce(nullif(left(btrim(reason), 60), ''), 'other'), left(btrim(coalesce(words, '')), 300))
    on conflict on constraint ride_reports_ride_by_key do update set why = excluded.why, note = excluded.note, at = now(), closed_at = null;
  if fresh then perform private.tell_admins(); end if;
end $$;

-- For drivers.
create function public.ride_driver_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin
  return coalesce((select jsonb_build_object('state', case when p.blocked then 'stopped' when d.state = 'no' then 'none' else d.state end, 'name', d.name, 'tag', d.tag, 'note', d.note, 'rating', private.ride_stars(me, true)) from private.ride_drivers d join public.profiles p on p.id = d.person where d.person = me),
    jsonb_build_object('state', 'none', 'name', '', 'tag', '', 'note', '', 'rating', null));
end $$;
create function public.ride_apply(called text, number text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(true); d private.ride_drivers; n text := private.ride_text(called, 40); g text := upper(btrim(coalesce(number, '')));
begin
  if not exists (select 1 from public.profiles p where p.id = me and p.year = 'Driver') then perform private.ride_no('not_driver'); end if;
  if char_length(n) < 2 or g !~ '^[A-Z0-9 -]{2,14}$' then perform private.ride_no('profile'); end if;
  perform private.ride_lock(); select * into d from private.ride_drivers x where x.person = me;
  if d.state = 'stopped' then perform private.ride_no('blocked'); end if;
  if d.person is not null and d.name = n and d.tag = g and d.state <> 'no' then return public.ride_driver_me(); end if;
  if d.duty or exists (select 1 from private.rides r where r.driver = me and r.ended_at is null) then perform private.ride_no('on_duty'); end if;
  -- Another name or number needs another yes.
  insert into private.ride_drivers as x (person, name, tag) values (me, n, g) on conflict (person) do update set name = excluded.name, tag = excluded.tag, state = 'waiting', note = '', asked_at = now();
  if d.person is null or d.asked_at < now() - interval '1 hour' then perform private.tell_admins(); end if;
  return public.ride_driver_me();
end $$;
create function private.ride_may_drive(me uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles p where p.id = me and p.blocked) or exists (select 1 from private.ride_drivers d where d.person = me and d.state = 'stopped') then perform private.ride_no('blocked'); end if;
  if not exists (select 1 from private.ride_drivers d where d.person = me and d.state = 'ok') then perform private.ride_no('not_driver'); end if;
  if not private.ride_admits(me) then perform private.ride_no('closed'); end if;
end $$;
create function public.ride_duty(yes boolean, device text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(yes);
begin
  perform private.ride_lock();
  if yes then
    perform private.ride_may_drive(me);
    if exists (select 1 from private.rides r where r.student = me and r.ended_at is null) then perform private.ride_no('busy'); end if;
    update private.ride_drivers set at = case when duty then at else clock_timestamp() end, duty = true, phone = left(coalesce(device, ''), 40) where person = me;
  else
    if exists (select 1 from private.rides r where r.driver = me and r.ended_at is null) then perform private.ride_no('on_duty'); end if;
    update private.ride_offers set state = 'no' where driver = me and state = 'open';
    update private.ride_drivers set duty = false, phone = '', lat = null, lng = null, heading = null, speed = null where person = me;
  end if;
  perform private.ride_move();
  return private.ride_driver_state(me);
end $$;
-- Takes the position and gives back the state: one call does both. Without a position it only gives the state. Outside the campus no position is kept.
create function public.ride_here(lat double precision default null, lng double precision default null, heading double precision default null, speed double precision default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); ok boolean := private.ride_inside(ride_here.lat, ride_here.lng);
begin
  if ride_here.lat is not null and ride_here.lng is not null then
    update private.ride_drivers d set lat = case when ok then ride_here.lat end, lng = case when ok then ride_here.lng end, at = clock_timestamp(),
      heading = case when ok and ride_here.heading between -360 and 720 then (ride_here.heading::numeric % 360 + 360) % 360 end, speed = case when ok and ride_here.speed between 0 and 60 then ride_here.speed end where d.person = me and d.duty;
  end if;
  perform private.ride_move();
  return private.ride_driver_state(me);
end $$;
create function public.ride_answer(offer uuid, yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); o private.ride_offers; t timestamptz;
begin
  perform private.ride_lock(); t := clock_timestamp();
  select * into o from private.ride_offers x where x.id = offer and x.driver = me for update;
  if o.id is null then perform private.ride_no('gone'); end if;
  if yes and o.state = 'yes' and exists (select 1 from private.rides r where r.id = o.ride and r.driver = me and r.ended_at is null) then return private.ride_driver_state(me); end if;   -- a double tap
  if o.state <> 'open' or o.until + interval '2 seconds' <= t then
    perform private.ride_move(); if yes then perform private.ride_no('gone'); end if; return private.ride_driver_state(me);
  end if;
  if yes then
    perform private.ride_may_drive(me);
    if exists (select 1 from private.rides r where r.driver = me and r.ended_at is null) then perform private.ride_no('busy'); end if;
    update private.rides r set state = 'accepted', driver = me, accepted_at = t where r.id = o.ride and r.state = 'searching';
    if not found then perform private.ride_no('gone'); end if;
    update private.ride_offers x set state = 'yes' where x.id = o.id;
    perform private.ride_tell((select r.student from private.rides r where r.id = o.ride), 'ride', o.ride || '.accepted');
  else update private.ride_offers x set state = 'no' where x.id = o.id; end if;
  perform private.ride_move();
  return private.ride_driver_state(me);
end $$;
create function private.ride_as_driver(n uuid, me uuid) returns private.rides language plpgsql security definer set search_path = '' as $$
declare r private.rides := private.ride_side(n, me);
begin if r.driver is distinct from me then perform private.ride_no('not_allowed'); end if; return r; end $$;
create function public.ride_arrived(ride uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); r private.rides := private.ride_as_driver(ride_arrived.ride, me);
begin
  if r.state = 'accepted' then update private.rides x set state = 'arrived', arrived_at = clock_timestamp() where x.id = r.id; perform private.ride_tell(r.student, 'ride', r.id || '.arrived');
  elsif r.state not in ('arrived', 'riding') then perform private.ride_no('gone'); end if;
  return private.ride_driver_state(me);
end $$;
-- A wrong code is an answer, not an error: an error would undo the counting.
create function public.ride_start(ride uuid, code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); r private.rides := private.ride_as_driver(ride_start.ride, me); t timestamptz := clock_timestamp();
begin
  if r.state = 'riding' then return private.ride_driver_state(me); end if;
  if r.state <> 'arrived' then perform private.ride_no('gone'); end if;
  if r.locked_until > t then return jsonb_build_object('error', 'locked', 'wait', ceil(extract(epoch from r.locked_until - t))::integer); end if;
  if ride_start.code is distinct from r.code then
    if r.tries >= 4 then update private.rides x set tries = 0, locked_until = t + interval '1 minute' where x.id = r.id; return jsonb_build_object('error', 'locked', 'wait', 60); end if;
    update private.rides x set tries = r.tries + 1 where x.id = r.id; return jsonb_build_object('error', 'wrong_code', 'left', 4 - r.tries);
  end if;
  update private.rides x set state = 'riding', started_at = t, code = '', tries = 0, locked_until = null where x.id = r.id;
  return private.ride_driver_state(me);
end $$;
-- The driver ends the ride. The student may too, from five minutes after the start: a forgotten tap must not keep them from the next ride.
create function public.ride_end(ride uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); r private.rides := private.ride_side(ride_end.ride, me);
begin
  if r.state = 'done' then return private.ride_answer_for(r, me); end if;
  if r.state <> 'riding' then perform private.ride_no('gone'); end if;
  if r.student = me and r.started_at > clock_timestamp() - interval '5 minutes' then perform private.ride_no('riding'); end if;
  update private.rides x set state = 'done', ended_at = clock_timestamp() where x.id = r.id;
  -- Somebody who was stopped during the ride is off duty from now on.
  if exists (select 1 from private.ride_drivers d join public.profiles p on p.id = d.person where d.person = r.driver and (d.state <> 'ok' or p.blocked)) then perform private.ride_stop(r.driver); end if;
  perform private.ride_move();
  return private.ride_answer_for(r, me);
end $$;
-- The driver's rides that ended today (India time), newest first, also the cancelled ones.
create function public.ride_today() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin return jsonb_build_object('now', clock_timestamp(), 'rides', (select coalesce(jsonb_agg(private.ride_json(r, me) order by r.ended_at desc), '[]') from private.rides r where r.driver = me and (r.ended_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date)); end $$;

-- For the owner.
create function private.ride_owner() returns void language plpgsql stable security definer set search_path = '' as $$ begin if not private.is_owner() then perform private.ride_no('not_allowed'); end if; end $$;
-- The switch as it stands, and whether the person who asks may book or drive now.
create function public.ride_open() returns boolean language plpgsql stable security definer set search_path = '' as $$
begin perform private.ride_me(false); return (select s.on_ from private.ride_switch s); end $$;
create function public.ride_allowed() returns boolean language plpgsql stable security definer set search_path = '' as $$
begin return private.ride_admits(private.ride_me(false)); end $$;
-- Off: rides that a driver has accepted go on to their end; who still searches is told at once, and who drives goes off duty.
create function public.ride_set_open(yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_owner(); perform private.ride_lock();
  if yes is null then perform private.ride_no('failed'); end if;
  update private.ride_switch set on_ = yes where on_ <> yes;
  if found then perform private.note(case when yes then 'opened the tuk-tuk booking' else 'closed the tuk-tuk booking' end, ''); end if;
  perform private.ride_move();
  return yes;
end $$;
create function public.ride_testers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.ride_owner(); return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'at', x.at) order by x.at), '[]') from private.ride_testers x join public.profiles p on p.id = x.person); end $$;
create function public.ride_set_tester(who uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_owner(); perform private.ride_lock();
  if yes is null then perform private.ride_no('failed'); end if;
  if not exists (select 1 from public.profiles p where p.id = who) then perform private.ride_no('gone'); end if;
  if yes then insert into private.ride_testers (person) values (who) on conflict do nothing; else delete from private.ride_testers where person = who; end if;
  if found then perform private.note(case when yes then 'made a tester of the tuk-tuk booking' else 'took back as a tester of the tuk-tuk booking' end, (select p.name from public.profiles p where p.id = who)); end if;
  perform private.ride_move();
end $$;
create function public.ride_drivers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.ride_owner();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', d.person, 'name', d.name, 'tag', d.tag, 'state', case when p.blocked then 'stopped' else d.state end, 'on', d.duty, 'note', d.note, 'asked_at', d.asked_at,
    'rides', (select count(*) from private.rides r where r.driver = d.person and r.state = 'done'), 'rating', private.ride_stars(d.person, true)) order by d.state = 'waiting' desc, d.asked_at desc), '[]') from private.ride_drivers d join public.profiles p on p.id = d.person);
end $$;
create function public.ride_decide(who uuid, what text, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_owner(); perform private.ride_lock();
  if what is null or what not in ('ok', 'stopped', 'no') then perform private.ride_no('failed'); end if;
  update private.ride_drivers d set state = what, note = left(btrim(coalesce(words, '')), 300) where d.person = who;
  if not found then perform private.ride_no('gone'); end if;
  if what <> 'ok' then perform private.ride_stop(who); end if;
  perform private.ride_move();
  perform private.note(case what when 'ok' then 'let the tuk-tuk driver drive' when 'no' then 'said no to the tuk-tuk driver' else 'stopped the tuk-tuk driver' end, (select d.name || ', ' || d.tag from private.ride_drivers d where d.person = who));
end $$;
create function public.ride_reports() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.ride_owner();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'by', case when x.by = r.student then 'student' else 'driver' end, 'why', x.why, 'note', x.note, 'at', x.at, 'from', r.from_name, 'to', r.to_name,
    'driver', (select jsonb_build_object('id', d.person, 'name', d.name, 'tag', d.tag) from private.ride_drivers d where d.person = r.driver), 'rider', (select jsonb_build_object('id', p.id, 'name', p.name) from public.profiles p where p.id = r.student)) order by x.at), '[]')
    from private.ride_reports x join private.rides r on r.id = x.ride where x.closed_at is null);
end $$;
create function public.ride_report_close(report bigint, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_owner();
  update private.ride_reports x set closed_at = now(), answer = left(btrim(coalesce(words, '')), 300) where x.id = report and x.closed_at is null;
  if found then perform private.note('answered a report about a tuk-tuk ride', ''); end if;
end $$;

-- Phone alerts -------------------------------------------------------------------------------------------------
-- An alert that is no longer true when the push function asks is not sent. `ttl`: seconds after which the phone maker throws it away.
alter function public.push_job(text, text, integer) set schema private; alter function private.push_job(text, text, integer) rename to push_job_before_rides;
create function public.push_job(what text, row_id text, page integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n text := split_part(row_id, '.', 1); e text := split_part(row_id, '.', 2);
begin
  if what = 'rideoffer' then return (select jsonb_build_object('title', 'New ride: ' || r.from_name, 'body', 'To ' || r.to_name || ', ' || r.people || case when r.people = 1 then ' person' else ' people' end || '. Open the app now to answer. नई सवारी, अभी खोलें।', 'url', '#drive', 'tag', 'ride',
      'ttl', greatest(1, ceil(extract(epoch from o.until - clock_timestamp())))::integer, 'urgent', true, 'to', private.ride_phones(o.driver)) from private.ride_offers o join private.rides r on r.id = o.ride where o.id::text = n and o.state = 'open' and o.until > clock_timestamp());
  elsif what = 'ride' then return (select case
      when e = 'accepted' and r.state = 'accepted' then jsonb_build_object('title', 'Your tuk-tuk is coming', 'body', private.ride_first(d.name) || ', ' || d.tag || '. Pickup: ' || r.from_name, 'url', '#ride', 'to', private.ride_phones(r.student))
      when e = 'arrived' and r.state = 'arrived' then jsonb_build_object('title', 'Your tuk-tuk is here', 'body', private.ride_first(d.name) || ', ' || d.tag || '. Tell the driver your start code.', 'url', '#ride', 'to', private.ride_phones(r.student))
      when e = 'off-student' and r.state = 'cancelled' then jsonb_build_object('title', 'Your ride was cancelled', 'body', 'The driver cannot come. You can ask again.', 'url', '#ride', 'to', private.ride_phones(r.student))
      when e = 'off-driver' and r.state = 'cancelled' then jsonb_build_object('title', 'The ride was cancelled', 'body', 'The student cancelled. सवारी रद्द हो गई।', 'url', '#drive', 'to', private.ride_phones(r.driver))
      end || jsonb_build_object('tag', 'ride', 'ttl', 600, 'urgent', true) from private.rides r left join private.ride_drivers d on d.person = r.driver where r.id::text = n); end if;
  return private.push_job_before_rides(what, row_id, page);
end $$;
create function private.ride_phones(who uuid) returns jsonb language sql stable security definer set search_path = '' as $$ select coalesce(jsonb_agg(jsonb_build_object('e', s.endpoint, 'k', s.p256dh, 'a', s.auth)), '[]') from public.push_subs s where s.person = who $$;
revoke all on function public.push_job(text, text, integer), private.push_job_before_rides(text, text, integer) from public, anon, authenticated; grant execute on function public.push_job(text, text, integer) to service_role;

-- Every function of this file: closed for logged-out people, the helpers for everybody.
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text sig, n.nspname s from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname like 'ride\_%' loop
    execute 'revoke all on function ' || f.sig || ' from public, anon, authenticated'; if f.s = 'public' then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
  end loop;
end $$;
