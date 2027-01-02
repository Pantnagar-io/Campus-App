-- The app now asks every student for the student ID. Not every student lives in a hostel, so the hostel may be left out.
-- Such a request waits for a person like the others, and opens no group.
do $$ declare r record; d text := pg_get_functiondef('public.id_claim(text, integer, text, boolean, uuid, boolean, jsonb)'::regprocedure); begin
  for r in select * from (values
    ('or not private.fits_hostel(hostel, id_claim.sex) then', 'or coalesce(id_claim.sex, '''') not in (''f'', ''m'') or (hostel is not null and not private.fits_hostel(hostel, id_claim.sex)) then'),
    ('if st = ''ok'' then perform private.into_hostel(me, hostel); return st; end if;', 'if st = ''ok'' and hostel is not null then perform private.into_hostel(me, hostel); return st; end if;'),
    ('insert into public.space_asks (space, person) values (hostel, me) on conflict do nothing;', 'insert into public.space_asks (space, person) select hostel, me where hostel is not null on conflict do nothing;')
  ) v(a, b) loop
    if position(r.a in d) = 0 then raise exception 'id_claim is not as expected'; end if; d := replace(d, r.a, r.b);
  end loop;
  execute d;
end $$;
