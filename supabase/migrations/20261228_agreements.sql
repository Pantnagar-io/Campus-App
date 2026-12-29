-- Who said yes to which version of the terms and the privacy policy, and who said that they are 18 or older. Each with the server's time.
-- Accounts are only from 18 (rule of 28 December 2026). The app asks for the month and year of birth, works it out on the phone and
-- never sends them, so they cannot be kept here. It is the person's word, not proof.
-- One row for a person and a version. Nobody reads the table through the app; it goes when the account goes.
create table private.agreements (
  person uuid not null references public.profiles (id) on delete cascade,
  version text not null check (version ~ '^20\d\d-\d\d-\d\d$'),
  at timestamptz not null default now(),
  adult_at timestamptz,   -- when they said "18 or older"; empty: not asked yet
  primary key (person, version)
);
alter table private.agreements enable row level security;
revoke all on private.agreements from public, anon, authenticated;

-- The first yes to a version stays as it was given. "18 or older" can be added to it later, and is never taken back here.
create function public.agree(version text, adult boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into private.agreements as a (person, version, adult_at) values (auth.uid(), agree.version, case when agree.adult then now() end)
  on conflict on constraint agreements_pkey do update set adult_at = coalesce(a.adult_at, excluded.adult_at);
end $$;
revoke all on function public.agree(text, boolean) from public, anon;
grant execute on function public.agree(text, boolean) to authenticated;

-- The newest version this person said yes to, or null.
create function public.my_agreement() returns text language sql stable security definer set search_path = '' as $$
  select max(a.version) from private.agreements a where a.person = (select auth.uid());
$$;
revoke all on function public.my_agreement() from public, anon;
grant execute on function public.my_agreement() to authenticated;

-- Whether this person ever said that they are 18 or older. For the screen that asks everybody once (A.AGE_ONCE in entry.js, switched off).
create function public.said_adult() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.agreements a where a.person = (select auth.uid()) and a.adult_at is not null);
$$;
revoke all on function public.said_adult() from public, anon;
grant execute on function public.said_adult() to authenticated;
