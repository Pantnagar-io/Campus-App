-- Whom I may check and who was accepted in the last 14 days, so that a wrong yes can be taken back (id_decide with a no does that).
-- It shows no number: that is not needed any more.
create function public.id_accepted() returns table (person uuid, name text, line text, sex text, hostel_name text, decided_at timestamptz) language sql stable security definer set search_path = '' as $$
  select p.id, p.name, private.line(p), i.sex, coalesce(s.name, ''), i.decided_at from public.student_ids i join public.profiles p on p.id = i.person left join public.spaces s on s.id = i.space
  where i.state = 'ok' and i.decided_at > now() - interval '14 days' and i.person <> (select auth.uid()) and private.may_check(i.space, i.sex) order by i.decided_at desc limit 50 $$;
revoke all on function public.id_accepted() from public, anon; grant execute on function public.id_accepted() to authenticated;
