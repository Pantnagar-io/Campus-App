-- A university address opens a men's hostel group only when Google has shown that it is the person's own. People who register with a
-- password get no confirmation email, so Supabase marks any address they type as confirmed. Everything else here is as in 20261226_id_by_phone.sql.
create or replace function public.id_claim(num text, joined integer, sex text, lateral_entry boolean, hostel uuid, seen boolean) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); was public.student_ids; same boolean; mail boolean; twin boolean; st text;
begin
  if not private.may_post() or not exists (select 1 from public.profiles where id = me and role = 'student') then raise exception 'students only' using errcode = 'P0001'; end if;
  if coalesce(id_claim.num, '') = '' or not private.fits_hostel(hostel, id_claim.sex) then raise exception 'not valid' using errcode = '22023'; end if;
  select * into was from public.student_ids i where i.person = me;
  same := was.person is not null and was.num = id_claim.num and was.joined = id_claim.joined and was.sex = id_claim.sex;
  mail := exists (select 1 from auth.users u where u.id = me and u.email_confirmed_at is not null and (u.raw_app_meta_data ->> 'provider' = 'google' or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google') and lower(u.email) = id_claim.num || '@gbpuat.ac.in');
  twin := exists (select 1 from public.student_ids i where i.num = id_claim.num and i.person <> me);
  st := case when same and was.state = 'ok' and (id_claim.sex = 'm' or was.space = hostel) then 'ok' when id_claim.sex = 'm' and (mail or (coalesce(seen, false) and not twin)) then 'ok' else 'waiting' end;
  insert into public.student_ids as i (person, num, joined, sex, lateral_entry, space, card, state, card_read) values (me, id_claim.num, id_claim.joined, id_claim.sex, coalesce(id_claim.lateral_entry, false), hostel, '', st, coalesce(seen, false))
    on conflict (person) do update set num = excluded.num, joined = excluded.joined, sex = excluded.sex, lateral_entry = excluded.lateral_entry, space = excluded.space, card = '', state = excluded.state, why = '', card_read = excluded.card_read or (same and i.card_read), created_at = now();
  if st = 'ok' then perform private.into_hostel(me, hostel); return st; end if;
  if not (private.in_space(hostel) and same) then
    delete from public.space_asks a using public.spaces x where x.id = a.space and x.kind = 'hostel' and a.person = me;
    delete from public.space_members m using public.spaces x where x.id = m.space and x.kind = 'hostel' and m.person = me;
    insert into public.space_asks (space, person) values (hostel, me) on conflict do nothing;
  end if;
  if not exists (select 1 from public.student_ids i where i.state = 'waiting' and i.person <> me) then perform private.tell_admins(); end if;
  return st;
end $$;
