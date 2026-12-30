-- The owner's phone hears of a broken screen: one alert when an error comes that was not known before (20261228_crash_alarm.sql), none when it comes again.
-- At most 3 alerts in 24 hours, with 30 minutes between two. The others are only in the list, under Dashboard, Broken screens.
alter table private.crashes add column told_at timestamptz;   -- when the owner got an alert about it

create function private.owner_phones() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('e', s.endpoint, 'k', s.p256dh, 'a', s.auth)), '[]') from public.push_subs s join public.team t on t.person = s.person join public.profiles p on p.id = t.person where t.owner and p.admin and not p.blocked $$;

-- Writing the error down matters more than the alert: whatever goes wrong here, the error stays in the list.
create function private.push_crash() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.owner_phones() = '[]' or not pg_try_advisory_xact_lock(hashtextextended('push_crash', 0)) then return null; end if;   -- another error is being told right now
  if exists (select 1 from private.crashes where told_at > now() - interval '30 minutes') or (select count(*) from private.crashes where told_at > now() - interval '24 hours') >= 3 then return null; end if;
  update private.crashes set told_at = now() where id = new.id;
  perform private.push_out('crash', new.id::text, 0);
  return null;
exception when others then raise warning 'crash alert: %', sqlerrm; return null;
end $$;
create trigger push_crash after insert on private.crashes for each row execute function private.push_crash();

-- The words of the error are not in the alert, only where it was. They are in the list.
alter function public.push_job(text, text, integer) set schema private; alter function private.push_job(text, text, integer) rename to push_job_before_crash;
create function public.push_job(what text, row_id text, page integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if what = 'crash' then return (select jsonb_build_object('title', 'A screen broke in the app', 'body', 'Screen: ' || c.screens[1] || '. ' || c.browsers[1] || '. Open Broken screens.', 'url', '#crashes', 'tag', 'crash', 'to', private.owner_phones()) from private.crashes c where c.id::text = row_id); end if;
  return private.push_job_before_crash(what, row_id, page);
end $$;
revoke all on function public.push_job(text, text, integer), private.push_job_before_crash(text, text, integer), private.owner_phones(), private.push_crash() from public, anon, authenticated; grant execute on function public.push_job(text, text, integer) to service_role;
