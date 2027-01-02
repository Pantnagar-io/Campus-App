-- A yes counts for the photos that were looked at. Each stored file has a number of its own; the numbers of the three papers are kept when they are sent.
-- Another photo under the same name has another number: then the papers count as missing, and the driver cannot go on duty before a new yes.
alter table private.ride_drivers add column paper_ids uuid[] not null default '{}';
create function private.ride_paper_ids() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.paper_ids := coalesce((select array_agg(o.id) from storage.objects o where o.bucket_id = 'driver_papers' and o.name in (new.licence, new.registration, new.insurance)), '{}'); return new;
end $$;
-- Papers that lie there now are taken as they are.
update private.ride_drivers d set paper_ids = coalesce((select array_agg(o.id) from storage.objects o where o.bucket_id = 'driver_papers' and o.name in (d.licence, d.registration, d.insurance)), '{}');
create trigger ride_paper_ids before insert or update of licence, registration, insurance on private.ride_drivers for each row execute function private.ride_paper_ids();
create or replace function private.ride_has_papers(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.ride_drivers d where d.person = who and 3 = (select count(distinct o.name) from storage.objects o where o.bucket_id = 'driver_papers' and o.name in (d.licence, d.registration, d.insurance) and o.id = any (d.paper_ids))) $$;
revoke all on function private.ride_paper_ids() from public, anon, authenticated;
