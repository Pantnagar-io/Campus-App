-- Nobody drives without three papers: the driving licence, the registration of the tuk-tuk and its insurance, as photos. New drivers send them when
-- they ask to drive. Who was let in before has to send them too, and gets another yes from the owner; until then they cannot go on duty.
-- The photos are private: only the driver and the owner can open them. They stay while the person drives, so that a later question can be answered.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('driver_papers', 'driver_papers', false, 3000000, array['image/jpeg']);

alter table private.ride_drivers add column licence text not null default '', add column registration text not null default '', add column insurance text not null default '',
  add column papers_at timestamptz;

-- All three are named and really lie there: a paper that was deleted counts as not given.
create function private.ride_has_papers(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.ride_drivers d where d.person = who and 3 = (select count(distinct o.name) from storage.objects o where o.bucket_id = 'driver_papers' and o.name in (d.licence, d.registration, d.insurance))) $$;
-- Who may send photos: a driver's account that is not blocked, and not more than a few tries.
create function private.ride_may_send() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.year = 'Driver' and p.ready and not p.blocked)
    and not exists (select 1 from private.ride_drivers d where d.person = (select auth.uid()) and d.state = 'stopped')
    and (select count(*) from storage.objects o where o.bucket_id = 'driver_papers' and (storage.foldername(o.name))[1] = (select auth.uid())::text) < 12 $$;
create policy "send own driver papers" on storage.objects for insert to authenticated with check (bucket_id = 'driver_papers' and (storage.foldername(name))[1] = (select auth.uid())::text and private.ride_may_send());
create policy "open driver papers" on storage.objects for select to authenticated using (bucket_id = 'driver_papers' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner())));
create policy "delete driver papers" on storage.objects for delete to authenticated using (bucket_id = 'driver_papers' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_owner())));

-- Who was let in without papers goes off duty now. A ride that is running goes on to its end.
update private.ride_offers o set state = 'no' where o.state = 'open' and not private.ride_has_papers(o.driver);
update private.ride_drivers d set duty = false, phone = '', lat = null, lng = null, heading = null, speed = null where d.duty and not exists (select 1 from private.rides r where r.driver = d.person and r.ended_at is null);

-- What a driver is told: 'papers' when only they are missing.
create or replace function public.ride_driver_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.ride_me(false);
begin
  return coalesce((select jsonb_build_object('state', case when p.blocked then 'stopped' when d.state = 'no' then 'none' when d.state in ('ok', 'waiting') and not private.ride_has_papers(me) then 'papers' else d.state end,
      'name', d.name, 'tag', d.tag, 'note', d.note, 'rating', private.ride_stars(me, true)) from private.ride_drivers d join public.profiles p on p.id = d.person where d.person = me),
    jsonb_build_object('state', 'none', 'name', '', 'tag', '', 'note', '', 'rating', null));
end $$;

drop function public.ride_apply(text, text);
create function public.ride_apply(called text, number text, licence text, registration text, insurance text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(true); d private.ride_drivers; n text := private.ride_text(called, 40); g text := upper(btrim(coalesce(number, ''))); l text[] := array[ride_apply.licence, ride_apply.registration, ride_apply.insurance];
begin
  if not exists (select 1 from public.profiles p where p.id = me and p.year = 'Driver') then perform private.ride_no('not_driver'); end if;
  if char_length(n) < 2 or g !~ '^[A-Z0-9 -]{2,14}$' then perform private.ride_no('profile'); end if;
  -- Three different photos of this person, and all of them have arrived.
  if 3 <> (select count(distinct o.name) from storage.objects o where o.bucket_id = 'driver_papers' and o.name = any (l) and o.name ~ ('^' || me || '/[0-9a-z]+\.jpg$')) then perform private.ride_no('papers'); end if;
  perform private.ride_lock(); select * into d from private.ride_drivers x where x.person = me;
  if d.state = 'stopped' then perform private.ride_no('blocked'); end if;
  if d.person is not null and d.name = n and d.tag = g and d.state <> 'no' and l = array[d.licence, d.registration, d.insurance] then return public.ride_driver_me(); end if;
  if d.duty or exists (select 1 from private.rides r where r.driver = me and r.ended_at is null) then perform private.ride_no('on_duty'); end if;
  -- Another name, number or paper needs another yes.
  insert into private.ride_drivers as x (person, name, tag, licence, registration, insurance, papers_at) values (me, n, g, l[1], l[2], l[3], now())
    on conflict (person) do update set name = excluded.name, tag = excluded.tag, licence = excluded.licence, registration = excluded.registration, insurance = excluded.insurance, papers_at = excluded.papers_at, state = 'waiting', note = '', asked_at = now();
  if d.person is null or d.licence = '' or d.asked_at < now() - interval '1 hour' then perform private.tell_admins(); end if;
  return public.ride_driver_me();
end $$;

create or replace function private.ride_may_drive(me uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles p where p.id = me and p.blocked) or exists (select 1 from private.ride_drivers d where d.person = me and d.state = 'stopped') then perform private.ride_no('blocked'); end if;
  if exists (select 1 from private.ride_drivers d where d.person = me and d.state in ('ok', 'waiting')) and not private.ride_has_papers(me) then perform private.ride_no('papers'); end if;
  if not exists (select 1 from private.ride_drivers d where d.person = me and d.state = 'ok') then perform private.ride_no('not_driver'); end if;
  if not private.ride_admits(me) then perform private.ride_no('closed'); end if;
end $$;

-- For the owner: the papers of each driver, or none. No yes without them.
create or replace function public.ride_drivers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.ride_owner();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', d.person, 'name', d.name, 'tag', d.tag, 'state', case when p.blocked then 'stopped' when d.state in ('ok', 'waiting') and not h.yes then 'papers' else d.state end, 'on', d.duty, 'note', d.note, 'asked_at', d.asked_at,
    'papers', case when h.yes then jsonb_build_object('licence', d.licence, 'registration', d.registration, 'insurance', d.insurance, 'at', d.papers_at) end,
    'rides', (select count(*) from private.rides r where r.driver = d.person and r.state = 'done'), 'rating', private.ride_stars(d.person, true)) order by d.state = 'waiting' desc, d.asked_at desc), '[]')
    from private.ride_drivers d join public.profiles p on p.id = d.person, lateral (select private.ride_has_papers(d.person) yes) h);
end $$;
create or replace function public.ride_decide(who uuid, what text, words text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_owner(); perform private.ride_lock();
  if what is null or what not in ('ok', 'stopped', 'no') then perform private.ride_no('failed'); end if;
  if not exists (select 1 from private.ride_drivers d where d.person = who) then perform private.ride_no('gone'); end if;
  if what = 'ok' and not private.ride_has_papers(who) then
    -- Somebody who was stopped before papers were asked for: they may send them now, and that is all.
    if exists (select 1 from private.ride_drivers d where d.person = who and d.state = 'stopped') then update private.ride_drivers d set state = 'waiting', note = left(btrim(coalesce(words, '')), 300) where d.person = who; perform private.ride_tell(who, 'ridepapers', who::text); return; end if;
    perform private.ride_no('papers');
  end if;
  update private.ride_drivers d set state = what, note = left(btrim(coalesce(words, '')), 300),
    licence = case when what = 'no' then '' else d.licence end, registration = case when what = 'no' then '' else d.registration end, insurance = case when what = 'no' then '' else d.insurance end where d.person = who;
  if what <> 'ok' then perform private.ride_stop(who); end if;
  perform private.ride_move();
  perform private.note(case what when 'ok' then 'let the tuk-tuk driver drive' when 'no' then 'said no to the tuk-tuk driver' else 'stopped the tuk-tuk driver' end, (select d.name || ', ' || d.tag from private.ride_drivers d where d.person = who));
end $$;
-- Tells every driver whose papers are missing. Gives how many there are, and how many of them have a phone that takes alerts.
create function public.ride_remind() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0; told integer := 0;
begin
  perform private.ride_owner();
  for r in select d.person from private.ride_drivers d join public.profiles p on p.id = d.person where d.state in ('ok', 'waiting') and not p.blocked and not private.ride_has_papers(d.person) loop
    n := n + 1; if exists (select 1 from public.push_subs s where s.person = r.person) then told := told + 1; perform private.ride_tell(r.person, 'ridepapers', r.person::text); end if;
  end loop;
  if n > 0 then perform private.note('asked tuk-tuk drivers for their papers', ''); end if;
  return jsonb_build_object('missing', n, 'told', told);
end $$;

-- The alert. Not sent any more once the papers are there.
alter function public.push_job(text, text, integer) set schema private; alter function private.push_job(text, text, integer) rename to push_job_before_papers;
create function public.push_job(what text, row_id text, page integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if what = 'ridepapers' then return (select jsonb_build_object('title', 'कागज़ भेजें / Send your papers', 'body', 'लाइसेंस, गाड़ी के कागज़ और बीमा की फ़ोटो डालें। इनके बिना ड्यूटी चालू नहीं होगी। Without them you cannot go on duty.', 'url', '#drive', 'tag', 'papers', 'to', private.ride_phones(d.person))
    from private.ride_drivers d where d.person::text = row_id and d.state in ('ok', 'waiting') and not private.ride_has_papers(d.person)); end if;
  return private.push_job_before_papers(what, row_id, page);
end $$;
revoke all on function public.push_job(text, text, integer), private.push_job_before_papers(text, text, integer) from public, anon, authenticated; grant execute on function public.push_job(text, text, integer) to service_role;

revoke all on function public.ride_apply(text, text, text, text, text), public.ride_remind(), private.ride_has_papers(uuid), private.ride_may_send() from public, anon, authenticated;
grant execute on function public.ride_apply(text, text, text, text, text), public.ride_remind(), private.ride_may_send(), private.is_owner() to authenticated;   -- the last two are used in row rules
