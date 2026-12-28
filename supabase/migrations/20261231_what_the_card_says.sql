-- Whoever accepts or rejects a student ID sees what the student's phone read on the card: whether the name was there, the course and the year.
-- It is the phone's word, a help for the person who decides and never a reason to open a group by itself. It is deleted with the decision.
alter table public.student_ids add column card_says jsonb not null default '{}' check (jsonb_typeof(card_says) = 'object' and octet_length(card_says::text) < 400);
create function private.clean_card(j jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j) = 'object' and j <> '{}' then jsonb_strip_nulls(jsonb_build_object('name', coalesce(j -> 'name' = 'true', false), 'course', nullif(left(btrim(coalesce(j ->> 'course', '')), 80), ''),
    'year', case when jsonb_typeof(j -> 'year') = 'number' then case when (j ->> 'year')::numeric between 2015 and 2035 then ((j ->> 'year')::numeric)::int end end)) else '{}'::jsonb end $$;
create function private.card_done() returns trigger language plpgsql security definer set search_path = '' as $$ begin if new.state <> 'waiting' or new.num = '' then new.card_says := '{}'; end if; return new; end $$;
create trigger card_done before insert or update on public.student_ids for each row execute function private.card_done();
revoke all on function private.clean_card(jsonb), private.card_done() from public, anon, authenticated;
-- id_claim takes one more answer, and id_list gives it to the person who decides. Everything else in the two stays as it is.
do $$ declare r record; c text; l text; begin
  c := pg_get_functiondef('public.id_claim(text, integer, text, boolean, uuid, boolean)'::regprocedure); l := pg_get_functiondef('public.id_list()'::regprocedure);
  for r in select * from (values
    ('c', 'seen boolean)', 'seen boolean, card_says jsonb default ''{}'')'),
    ('c', 'card, state, card_read) values', 'card, state, card_read, card_says) values'),
    ('c', 'st, coalesce(seen, false))', 'st, coalesce(seen, false), private.clean_card(id_claim.card_says))'),
    ('c', 'or (same and i.card_read)', 'or (same and i.card_read), card_says = case when excluded.card_says = ''{}'' and same then i.card_says else excluded.card_says end'),
    ('l', 'card_read boolean,', 'card_read boolean, card_says jsonb,'),
    ('l', 'i.card_read,', 'i.card_read, i.card_says,')
  ) v(f, a, b) loop
    if position(r.a in case r.f when 'c' then c else l end) = 0 then raise exception '% is not as expected', case r.f when 'c' then 'id_claim' else 'id_list' end; end if;
    if r.f = 'c' then c := replace(c, r.a, r.b); else l := replace(l, r.a, r.b); end if;
  end loop;
  drop function public.id_claim(text, integer, text, boolean, uuid, boolean); drop function public.id_list(); execute c; execute l;
end $$;
revoke all on function public.id_claim(text, integer, text, boolean, uuid, boolean, jsonb), public.id_list() from public, anon;
grant execute on function public.id_claim(text, integer, text, boolean, uuid, boolean, jsonb), public.id_list() to authenticated;
