-- The whole team that looks after people may let tuk-tuk drivers in, open their papers, stop them, name testers and answer reports: everybody with
-- the power "people". Before, only the owner could. The main switch, booking open or closed for everybody, stays with the owner.
create or replace function private.ride_owner() returns void language plpgsql stable security definer set search_path = '' as $$
begin if not private.can('people') then perform private.ride_no('not_allowed'); end if; end $$;
create or replace function public.ride_set_open(yes boolean) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then perform private.ride_no('not_allowed'); end if;
  perform private.ride_lock();
  if yes is null then perform private.ride_no('failed'); end if;
  update private.ride_switch set on_ = yes where on_ <> yes;
  if found then perform private.note(case when yes then 'opened the tuk-tuk booking' else 'closed the tuk-tuk booking' end, ''); end if;
  perform private.ride_move();
  return yes;
end $$;
drop policy "open driver papers" on storage.objects;
drop policy "delete driver papers" on storage.objects;
create policy "open driver papers" on storage.objects for select to authenticated using (bucket_id = 'driver_papers' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.can('people'))));
create policy "delete driver papers" on storage.objects for delete to authenticated using (bucket_id = 'driver_papers' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.can('people'))));
