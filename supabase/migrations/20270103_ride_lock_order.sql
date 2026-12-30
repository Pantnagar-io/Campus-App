-- One order for everybody: first the lock for all rides, then the rows. Two places took a row first, so two calls could wait for each other
-- until Postgres ended one of them. Nothing else changes.
-- A driver's position: the lock came only after the driver's row was changed.
create or replace function public.ride_here(lat double precision default null, lng double precision default null, heading double precision default null, speed double precision default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.ride_me(false); ok boolean := private.ride_inside(ride_here.lat, ride_here.lng);
begin
  if ride_here.lat is not null and ride_here.lng is not null then
    perform private.ride_lock();
    update private.ride_drivers d set lat = case when ok then ride_here.lat end, lng = case when ok then ride_here.lng end, at = clock_timestamp(),
      heading = case when ok and ride_here.heading between -360 and 720 then (ride_here.heading::numeric % 360 + 360) % 360 end, speed = case when ok and ride_here.speed between 0 and 60 then ride_here.speed end where d.person = me and d.duty;
  end if;
  perform private.ride_move();
  return private.ride_driver_state(me);
end $$;
-- An account that is deleted without the app (by hand, in the dashboard): the lock comes before its first row is touched here.
-- In the app delete_me() has it already, and taking it twice is nothing.
create function private.ride_before_leaving() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform private.ride_lock(); return null; end $$;
create trigger ride_before_leaving before delete on public.profiles for each statement execute function private.ride_before_leaving();
revoke all on function private.ride_before_leaving() from public, anon, authenticated;
