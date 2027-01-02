-- The student ID decides which batch a student belongs to. The year of study follows from the year of admission and moves on every July by itself.
-- The groups of a class, a department and a college open for a student when the ID is accepted, or at once when the card was read without anything odd:
-- the name was there, the course and the year agree, and nobody else gave the number. Everything odd waits for a person.
-- Who was in such a group before stays in it until somebody rejects the ID.

-- 2025 and no lateral entry, in January 2027: 2nd year. A session begins in July. The same rule as A.joinedIn in campus/app/ids.js.
create function private.study_year(joined integer, lateral_entry boolean) returns text language sql stable set search_path = '' as $$
  select case when n <= 1 then '1st year' when n = 2 then '2nd year' when n = 3 then '3rd year' when n in (4, 5) then n || 'th year' else 'Later' end
  from (select extract(year from d)::integer - case when extract(month from d) < 7 then 1 else 0 end - joined + 1 + case when lateral_entry then 1 else 0 end as n from (select now() at time zone 'Asia/Kolkata' as d) t) x $$;
create function private.letters(t text) returns text language sql immutable set search_path = '' as $$ select lower(regexp_replace(coalesce(t, ''), '[^[:alnum:]]+', '', 'g')) $$;
create function private.id_sure(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.student_ids i join public.profiles p on p.id = i.person where i.person = who and (i.state = 'ok' or i.state = 'waiting'
    and i.card_says -> 'name' = 'true' and i.card_says ->> 'year' = i.joined::text and p.degree <> '' and p.department <> ''
    and private.letters(i.card_says ->> 'course') = private.letters(p.degree || p.department)
    and not exists (select 1 from public.student_ids o where o.num = i.num and o.person <> i.person))) $$;

-- Into the groups only with a sure ID, or when the person is in the group already.
do $$ declare d text := pg_get_functiondef('private.place()'::regprocedure); a text := 'select id into s from public.spaces where key = g ->> ''k'';'; begin
  if position(a in d) = 0 then raise exception 'place is not as expected'; end if;
  execute replace(d, a, a || ' if new.role = ''student'' and g ->> ''t'' in (''class'', ''department'', ''college'') and not private.id_sure(new.id) and not exists (select 1 from public.space_members m where m.space = s and m.person = new.id) then continue; end if;');
end $$;

-- A change of the ID moves the person. After a no, and when the ID is deleted, the groups of the batch close.
create function private.id_moves() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid := case when tg_op = 'DELETE' then old.person else new.person end;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'DELETE' or new.state = 'no' then delete from public.space_members m using public.spaces x where x.id = m.space and x.kind in ('class', 'department', 'college') and m.person = who and exists (select 1 from public.profiles p where p.id = who and p.role = 'student'); end if;
  update public.profiles set year = year where id = who and role = 'student';
  return null;
end $$;
create trigger id_moves after insert or delete or update of state, num, joined, lateral_entry, card_says on public.student_ids for each row execute function private.id_moves();

-- The year of a student with an ID is not typed but counted. Another degree, branch or college needs another yes.
create function private.keep_year() returns trigger language plpgsql security definer set search_path = '' as $$
declare i public.student_ids;
begin
  if new.role <> 'student' or new.year = 'Driver' then return new; end if;
  select * into i from public.student_ids x where x.person = new.id; if i.person is null or i.state = 'no' then return new; end if;
  new.year := private.study_year(i.joined, i.lateral_entry);
  if i.state = 'ok' and (old.degree, old.department, old.college) is distinct from (new.degree, new.department, new.college) then update public.student_ids x set state = 'waiting', created_at = now() where x.person = new.id; end if;
  return new;
end $$;
create trigger keep_year before update on public.profiles for each row execute function private.keep_year();
create trigger place_year after update on public.profiles for each row when (old.year is distinct from new.year) execute function private.place();

-- One number, one student: the second can be rejected, never accepted.
do $$ declare d text := pg_get_functiondef('public.id_decide(uuid, boolean, text)'::regprocedure); a text := 'update public.student_ids x set state = case when yes'; begin
  if position(a in d) = 0 then raise exception 'id_decide is not as expected'; end if;
  execute replace(d, a, 'if yes and exists (select 1 from public.student_ids o where o.num = i.num and o.person <> who and o.state = ''ok'') then raise exception ''number taken'' using errcode = ''P0001''; end if; ' || a);
end $$;
-- A woman who lives in no hostel has no one who looks after her group. Her request holds no photo, so the team may answer it.
do $$ declare d text := pg_get_functiondef('private.may_check(uuid, text)'::regprocedure); a text := 'private.can(''ids_'' || s)'; begin
  if position(a in d) = 0 then raise exception 'may_check is not as expected'; end if; execute replace(d, a, a || ' or (h is null and s = ''f'' and private.can(''people''))');
end $$;
revoke all on function private.study_year(integer, boolean), private.letters(text), private.id_sure(uuid), private.id_moves(), private.keep_year() from public, anon, authenticated;
