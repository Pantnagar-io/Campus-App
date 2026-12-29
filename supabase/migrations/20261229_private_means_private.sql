-- "Private" holds everywhere: name, studies and email name show only to those a person writes with, sells to or wrote in front of.
-- Every hostel group opens only after a person has checked the student ID: not by what the phone read, and not by an email address.
-- A checked ID counts for one women's hostel or for any men's hostel. A block also stops messages about an offer.
create function private.knows(p public.profiles) returns boolean language sql stable security definer set search_path = '' as $$
  select p.id = me.id or p.seen_as = 'public'
    or exists (select 1 from public.posts q join public.space_members m on m.space = q.space and m.person = me.id where q.author = p.id and not q.hidden)
    or exists (select 1 from public.direct d where d.a = least(p.id, me.id) and d.b = greatest(p.id, me.id))
    or exists (select 1 from public.messages g where (g.buyer = p.id and g.seller = me.id) or (g.seller = p.id and g.buyer = me.id))
    or exists (select 1 from public.offers o where o.owner = p.id and o.open and not o.hidden)
    or exists (select 1 from public.talk t where t.person = p.id and t.ok and not t.hidden)
  from (select (select auth.uid()) id) me
$$;
revoke all on function private.knows(public.profiles) from public, anon, authenticated;

do $$ declare r record; d text; begin
  for r in select * from (values
    -- Who has a message: a private person who never wrote in this group is left out.
    ('public.chat_info(text, bigint)', 'where m.space = c.x and m.person <> me)', 'where m.space = c.x and m.person <> me and (p.seen_as <> ''private'' or exists (select 1 from public.posts w where w.space = c.x and w.author = p.id and not w.hidden)))'),
    -- About an offer: the seller only once somebody wrote, the other only while the offer can be seen or once they wrote.
    ('private.talk_of(text)', 'if s is null or me not in (s, b) then return; end if;', 'if s is null or me not in (s, b) or s = b then return; end if;
    if not exists (select 1 from public.messages m where m.offer = o and m.buyer = b) and (me = s or exists (select 1 from public.offers f where f.id = o and f.hidden)) then return; end if;'),
    ('public.mail_names(uuid[])', 'and p.ready and not p.blocked', 'and p.ready and not p.blocked and private.knows(p)'),
    ('public.id_save(text, integer, text, boolean, uuid, text)', 'when same and coalesce(card, '''') = '''' then was.state', 'when same and coalesce(card, '''') = '''' and (was.state <> ''ok'' or was.space = hostel or was.decided_at is not null and exists (select 1 from public.spaces h where h.id = hostel and h.sex = ''m'')) then was.state'),
    ('public.id_save(text, integer, text, boolean, uuid, text)', 'created_at = now();', 'created_at = now(), decided_at = case when same then i.decided_at end;'),
    -- decided_at says that a person looked. Without it, "ok" was the phone's word: it stays for the hostel it opened, and opens no other.
    ('public.id_claim(text, integer, text, boolean, uuid, boolean)', '(id_claim.sex = ''m'' or was.space = hostel) then ''ok'' when id_claim.sex = ''m'' and (mail or (coalesce(seen, false) and not twin)) then ''ok'' else', '(was.space = hostel or was.decided_at is not null and exists (select 1 from public.spaces h where h.id = hostel and h.sex = ''m'')) then ''ok'' else'),
    ('public.id_claim(text, integer, text, boolean, uuid, boolean)', 'created_at = now();', 'created_at = now(), decided_at = case when same then i.decided_at end;'),
    ('private.check_message()', 'select name into new.buyer_name', 'if exists (select 1 from private.direct_blocks k where (k.by = new.buyer and k.who = new.seller) or (k.by = new.seller and k.who = new.buyer)) then raise exception ''cannot write to this person'' using errcode = ''P0001''; end if;
  select name into new.buyer_name')
  ) v(f, a, b) loop
    d := pg_get_functiondef(r.f::regprocedure); if position(r.a in d) = 0 then raise exception '% is not as expected', r.f; end if; execute replace(d, r.a, r.b);
  end loop;
end $$;

-- When a message arrived and was seen comes only through chat_open and chat_info, which ask whether the person shows it.
revoke select on public.messages from authenticated;
grant select (id, offer, buyer, seller, sender, buyer_name, body, read, created_at, reply, photo, edited_at, gone_at) on public.messages to authenticated;
