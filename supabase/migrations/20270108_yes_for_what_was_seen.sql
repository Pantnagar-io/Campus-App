-- A yes to a driver counts for the papers that the team had open. If the driver has sent others in the meantime, the yes is refused and the team looks again.
-- The numbers of the stored photos are written down when a driver sends papers, and at no other time: stopping a driver and letting them in again changes nothing.
create or replace function private.ride_paper_ids() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (old.licence, old.registration, old.insurance, old.papers_at) is not distinct from (new.licence, new.registration, new.insurance, new.papers_at) then return new; end if;
  new.paper_ids := coalesce((select array_agg(o.id) from storage.objects o where o.bucket_id = 'driver_papers' and o.name in (new.licence, new.registration, new.insurance)), '{}'); return new;
end $$;
-- `looked`: when the papers were sent that the team looked at (papers.at in ride_drivers). An older copy of the app does not say it.
alter function public.ride_decide(uuid, text, text) set schema private;
create function public.ride_decide(who uuid, what text, words text, looked timestamptz default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.ride_owner(); perform private.ride_lock();
  if what = 'ok' and looked is not null and exists (select 1 from private.ride_drivers d where d.person = who and d.papers_at is distinct from looked) then perform private.ride_no('papers_new'); end if;
  perform private.ride_decide(who, what, words);
end $$;
revoke all on function private.ride_decide(uuid, text, text), public.ride_decide(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.ride_decide(uuid, text, text, timestamptz) to authenticated;
