-- ===== EMBERAIL — real clans (kmeny) =====
-- Clans, members with roles, join requests, clan chat with a word filter, reports, a weekly clan boss and a weekly shared goal.
-- Players can only READ through RLS; every change goes through the security-definer functions below, which check auth.uid() and roles.

create table if not exists public.stoker_clans (
  id uuid primary key default gen_random_uuid(),
  name text not null, tag text not null, bio text not null default '', emblem smallint not null default 0,
  join_mode text not null default 'open' check (join_mode in ('open', 'request', 'closed')),
  min_power bigint not null default 0, lang text not null default 'cs',
  created_at timestamptz not null default now(), created_by uuid,
  power bigint not null default 0, members int not null default 0,
  boss_week text, boss_level int not null default 1, boss_hp bigint not null default 0, boss_max bigint not null default 0, boss_kills int not null default 0,
  week_kills_total int not null default 0,
  goal_week text, goal_kind text, goal_target bigint not null default 0, goal_progress bigint not null default 0
);
create unique index if not exists stoker_clans_name on public.stoker_clans (lower(name));
create unique index if not exists stoker_clans_tag on public.stoker_clans (upper(tag));
create index if not exists stoker_clans_power on public.stoker_clans (power desc);

create table if not exists public.stoker_clan_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  clan_id uuid not null references public.stoker_clans(id) on delete cascade,
  name text not null, role text not null default 'member' check (role in ('leader', 'officer', 'member')),
  power bigint not null default 0, region int not null default 1, level int not null default 1,
  joined_at timestamptz not null default now(), last_seen timestamptz not null default now(),
  week text, week_damage bigint not null default 0, week_attacks int not null default 0, week_goal bigint not null default 0, boss_claimed int not null default 0, goal_claimed int not null default 0,
  att_day text, att_today int not null default 0, total_damage bigint not null default 0, last_msg timestamptz
);
create index if not exists stoker_clan_members_clan on public.stoker_clan_members (clan_id);

create table if not exists public.stoker_clan_requests (
  clan_id uuid not null references public.stoker_clans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, power bigint not null default 0, region int not null default 1, created_at timestamptz not null default now(),
  primary key (clan_id, user_id)
);

create table if not exists public.stoker_clan_messages (
  id bigserial primary key,
  clan_id uuid not null references public.stoker_clans(id) on delete cascade,
  user_id uuid, name text not null, role text, kind text not null default 'text' check (kind in ('text', 'quick', 'system')),
  body text not null, created_at timestamptz not null default now(), hidden boolean not null default false, reports int not null default 0
);
create index if not exists stoker_clan_messages_clan on public.stoker_clan_messages (clan_id, id desc);

create table if not exists public.stoker_clan_reports (
  message_id bigint not null references public.stoker_clan_messages(id) on delete cascade,
  user_id uuid not null, created_at timestamptz not null default now(), primary key (message_id, user_id)
);

alter table public.stoker_clans enable row level security;
alter table public.stoker_clan_members enable row level security;
alter table public.stoker_clan_requests enable row level security;
alter table public.stoker_clan_messages enable row level security;
alter table public.stoker_clan_reports enable row level security;

create or replace function public.stoker_my_clan() returns uuid language sql stable security definer set search_path = public as $$
  select clan_id from public.stoker_clan_members where user_id = auth.uid();
$$;
create or replace function public.stoker_my_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.stoker_clan_members where user_id = auth.uid();
$$;

drop policy if exists "clans readable" on public.stoker_clans;
create policy "clans readable" on public.stoker_clans for select to anon, authenticated using (true);
drop policy if exists "members readable" on public.stoker_clan_members;
create policy "members readable" on public.stoker_clan_members for select to authenticated using (true);
drop policy if exists "requests for officers or self" on public.stoker_clan_requests;
create policy "requests for officers or self" on public.stoker_clan_requests for select to authenticated
  using (user_id = (select auth.uid()) or (clan_id = (select public.stoker_my_clan()) and (select public.stoker_my_role()) in ('leader', 'officer')));
drop policy if exists "messages for members" on public.stoker_clan_messages;
create policy "messages for members" on public.stoker_clan_messages for select to authenticated
  using (clan_id = (select public.stoker_my_clan()) and not hidden);

/* ---------- word filter: links, e-mails, phone numbers and rude words are masked ---------- */
create or replace function public.stoker_clean(t text) returns text language plpgsql immutable set search_path = public as $$
declare
  s text := left(regexp_replace(coalesce(t, ''), '[[:cntrl:]]', ' ', 'g'), 200);
  n text; pos int := 1; hit text;
  bad constant text := '\m(kurv\w*|kurev\w*|pic(a|o|e|u|i|us|ovin)\w*|kokot\w*|curak\w*|cur[aá]k\w*|zmrd\w*|mrd\w*|jeb\w*|vyjeb\w*|pojeb\w*|srac\w*|sracka|hovn\w*|prdel\w*|debil\w*|kreten\w*|idiot\w*|buzn\w*|buzerant\w*|cigos\w*|cikan\w*|negr\w*|zid\M|zidak\w*|hajzl\w*|hajzel|kund\w*|cecky|fuck\w*|fck\w*|shit\w*|bitch\w*|cunt\w*|dick\w*|pussy\w*|nigg\w*|fag\w*|whore\w*|slut\w*|bastard\w*|asshole\w*|retard\w*|porn\w*|sex\w*|nazi\w*|hitler\w*|kys)';
begin
  s := regexp_replace(s, '(https?://|www\.)\S+', '🔗', 'gi');
  s := regexp_replace(s, '\m[\w.-]+@[\w-]+\.\w+', '✉️', 'gi');
  s := regexp_replace(s, '\m[\w-]+\.(com|cz|sk|net|org|io|gg|eu|ru|de|info|me|tv|xyz|app|link)\M', '🔗', 'gi');
  s := regexp_replace(s, '(\+?\d[\d ]{7,}\d)', '***', 'g');
  -- same-length copy without accents and with leetspeak turned to letters, so positions match the original
  n := translate(lower(s), 'áäčďéěíĺľňóôŕřšťúůýž0134578@$', 'aacdeeillnoorrstuuyzoieastbas');
  loop
    pos := regexp_instr(n, bad, pos, 1, 0, 'i');
    exit when pos = 0 or pos is null;
    hit := substring(n from pos for length(regexp_substr(n, bad, pos, 1, 'i')));
    s := overlay(s placing repeat('*', length(hit)) from pos for length(hit));
    n := overlay(n placing repeat('*', length(hit)) from pos for length(hit));
    pos := pos + length(hit);
  end loop;
  return btrim(s);
end $$;

/* ---------- weekly boss and goal ---------- */
create or replace function public.stoker_week() returns text language sql stable as $$
  select to_char(now() at time zone 'Europe/Prague', 'IYYY-IW');
$$;
create or replace function public.stoker_boss_hp(p_power bigint, p_level int) returns bigint language sql immutable as $$
  select greatest(20000, (greatest(p_power, 1) * 2.0 * power(1.5, p_level - 1))::bigint);
$$;
create or replace function public.stoker_clan_roll(cid uuid) returns void language plpgsql security definer set search_path = public as $$
declare w text := public.stoker_week(); c public.stoker_clans; kinds text[] := array['upgrade', 'raid', 'golden', 'chest']; k text;
begin
  select * into c from public.stoker_clans where id = cid for update;
  if c.id is null then return; end if;
  if c.boss_week is distinct from w then
    update public.stoker_clans set boss_week = w, boss_level = 1, boss_max = public.stoker_boss_hp(c.power, 1), boss_hp = public.stoker_boss_hp(c.power, 1), boss_kills = 0 where id = cid;
  end if;
  if c.goal_week is distinct from w then
    k := kinds[1 + (abs(hashtext(w || cid::text)) % array_length(kinds, 1))];
    update public.stoker_clans set goal_week = w, goal_kind = k, goal_progress = 0,
      goal_target = greatest(1, c.members) * (case k when 'upgrade' then 120 when 'raid' then 25 when 'golden' then 12 else 20 end) where id = cid;
  end if;
  update public.stoker_clan_members set week = w, week_damage = 0, week_attacks = 0, week_goal = 0, boss_claimed = 0, goal_claimed = 0
    where clan_id = cid and week is distinct from w;
end $$;
create or replace function public.stoker_clan_recount(cid uuid) returns void language sql security definer set search_path = public as $$
  update public.stoker_clans c set members = s.n, power = s.p
  from (select count(*)::int n, coalesce(sum(power), 0)::bigint p from public.stoker_clan_members where clan_id = cid) s where c.id = cid;
$$;
create or replace function public.stoker_clan_sys(cid uuid, txt text) returns void language sql security definer set search_path = public as $$
  insert into public.stoker_clan_messages (clan_id, name, kind, body) values (cid, '⚙️', 'system', txt);
$$;

/* ---------- everything the clan screen needs, in one call ---------- */
create or replace function public.stoker_clan_me() returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); r jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'signin'); end if;
  if cid is null then
    return jsonb_build_object('clan', null, 'requests', coalesce((select jsonb_agg(jsonb_build_object('clan_id', q.clan_id, 'name', c.name, 'tag', c.tag)) from public.stoker_clan_requests q join public.stoker_clans c on c.id = q.clan_id where q.user_id = auth.uid()), '[]'::jsonb));
  end if;
  perform public.stoker_clan_roll(cid);
  update public.stoker_clan_members set last_seen = now() where user_id = auth.uid();
  select jsonb_build_object(
    'clan', to_jsonb(c) - 'created_by',
    'rank', (select count(*) + 1 from public.stoker_clans x where x.power > c.power),
    'me', (select to_jsonb(m) - 'user_id' from public.stoker_clan_members m where m.user_id = auth.uid()),
    'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'role', m.role, 'power', m.power, 'region', m.region, 'level', m.level, 'last_seen', m.last_seen, 'joined_at', m.joined_at, 'week_damage', m.week_damage, 'week_attacks', m.week_attacks, 'week_goal', m.week_goal) order by case m.role when 'leader' then 0 when 'officer' then 1 else 2 end, m.power desc) from public.stoker_clan_members m where m.clan_id = c.id),
    'requests', case when public.stoker_my_role() in ('leader', 'officer') then coalesce((select jsonb_agg(jsonb_build_object('id', q.user_id, 'name', q.name, 'power', q.power, 'region', q.region, 'at', q.created_at) order by q.created_at) from public.stoker_clan_requests q where q.clan_id = c.id), '[]'::jsonb) else '[]'::jsonb end,
    'week', public.stoker_week(), 'now', now(), 'uid', auth.uid()
  ) into r from public.stoker_clans c where c.id = cid;
  return r;
end $$;

/* ---------- found, join, leave ---------- */
create or replace function public.stoker_clan_create(p_name text, p_tag text, p_bio text, p_emblem int, p_mode text, p_min bigint, p_lang text, p_pname text, p_power bigint, p_region int, p_level int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid; nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); tg text := upper(regexp_replace(coalesce(p_tag, ''), '[^[:alnum:]]', '', 'g'));
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if public.stoker_my_clan() is not null then return jsonb_build_object('error', 'in_clan'); end if;
  if length(nm) < 3 or length(nm) > 22 then return jsonb_build_object('error', 'name'); end if;
  if public.stoker_clean(nm) <> nm then return jsonb_build_object('error', 'name_rude'); end if;
  if length(tg) < 2 or length(tg) > 4 or public.stoker_clean(tg) <> tg then return jsonb_build_object('error', 'tag'); end if;
  if exists (select 1 from public.stoker_clans where lower(name) = lower(nm)) then return jsonb_build_object('error', 'name_taken'); end if;
  if exists (select 1 from public.stoker_clans where upper(tag) = tg) then return jsonb_build_object('error', 'tag_taken'); end if;
  insert into public.stoker_clans (name, tag, bio, emblem, join_mode, min_power, lang, created_by)
    values (nm, tg, public.stoker_clean(p_bio), greatest(0, least(11, coalesce(p_emblem, 0))), case when p_mode in ('open', 'request', 'closed') then p_mode else 'open' end, greatest(0, coalesce(p_min, 0)), case when p_lang = 'en' then 'en' else 'cs' end, uid)
    returning id into cid;
  insert into public.stoker_clan_members (user_id, clan_id, name, role, power, region, level, week)
    values (uid, cid, left(public.stoker_clean(p_pname), 20), 'leader', greatest(0, p_power), greatest(1, p_region), greatest(1, p_level), public.stoker_week());
  delete from public.stoker_clan_requests where user_id = uid;
  perform public.stoker_clan_recount(cid);
  perform public.stoker_clan_roll(cid);
  perform public.stoker_clan_sys(cid, 'founded|' || left(public.stoker_clean(p_pname), 20));
  return jsonb_build_object('ok', true, 'id', cid);
end $$;

create or replace function public.stoker_clan_join(p_clan uuid, p_pname text, p_power bigint, p_region int, p_level int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.stoker_clans; nm text := left(public.stoker_clean(p_pname), 20);
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if public.stoker_my_clan() is not null then return jsonb_build_object('error', 'in_clan'); end if;
  select * into c from public.stoker_clans where id = p_clan;
  if c.id is null then return jsonb_build_object('error', 'gone'); end if;
  if c.members >= 30 then return jsonb_build_object('error', 'full'); end if;
  if c.join_mode = 'closed' then return jsonb_build_object('error', 'closed'); end if;
  if coalesce(p_power, 0) < c.min_power then return jsonb_build_object('error', 'power'); end if;
  if c.join_mode = 'request' then
    insert into public.stoker_clan_requests (clan_id, user_id, name, power, region) values (c.id, uid, nm, greatest(0, p_power), greatest(1, p_region))
      on conflict (clan_id, user_id) do update set name = excluded.name, power = excluded.power, region = excluded.region, created_at = now();
    return jsonb_build_object('ok', true, 'requested', true);
  end if;
  insert into public.stoker_clan_members (user_id, clan_id, name, power, region, level, week) values (uid, c.id, nm, greatest(0, p_power), greatest(1, p_region), greatest(1, p_level), public.stoker_week());
  delete from public.stoker_clan_requests where user_id = uid;
  perform public.stoker_clan_recount(c.id);
  perform public.stoker_clan_sys(c.id, 'joined|' || nm);
  return jsonb_build_object('ok', true, 'joined', true);
end $$;

create or replace function public.stoker_clan_request_cancel(p_clan uuid) returns jsonb language sql security definer set search_path = public as $$
  delete from public.stoker_clan_requests where clan_id = p_clan and user_id = auth.uid(); select jsonb_build_object('ok', true);
$$;

create or replace function public.stoker_clan_leave() returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); m public.stoker_clan_members; heir uuid;
begin
  select * into m from public.stoker_clan_members where user_id = uid;
  if m.user_id is null then return jsonb_build_object('error', 'no_clan'); end if;
  delete from public.stoker_clan_members where user_id = uid;
  if not exists (select 1 from public.stoker_clan_members where clan_id = m.clan_id) then
    delete from public.stoker_clans where id = m.clan_id; return jsonb_build_object('ok', true, 'disbanded', true);
  end if;
  if m.role = 'leader' then
    select user_id into heir from public.stoker_clan_members where clan_id = m.clan_id order by case role when 'officer' then 0 else 1 end, joined_at limit 1;
    update public.stoker_clan_members set role = 'leader' where user_id = heir;
    perform public.stoker_clan_sys(m.clan_id, 'leader|' || (select name from public.stoker_clan_members where user_id = heir));
  end if;
  perform public.stoker_clan_recount(m.clan_id);
  perform public.stoker_clan_sys(m.clan_id, 'left|' || m.name);
  return jsonb_build_object('ok', true);
end $$;

/* ---------- running the clan ---------- */
create or replace function public.stoker_clan_set(p_name text, p_tag text, p_bio text, p_emblem int, p_mode text, p_min bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); role text := public.stoker_my_role(); nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); tg text := upper(regexp_replace(coalesce(p_tag, ''), '[^[:alnum:]]', '', 'g'));
begin
  if cid is null or role not in ('leader', 'officer') then return jsonb_build_object('error', 'rights'); end if;
  if role = 'leader' and nm <> '' then
    if length(nm) < 3 or length(nm) > 22 or public.stoker_clean(nm) <> nm then return jsonb_build_object('error', 'name'); end if;
    if exists (select 1 from public.stoker_clans where lower(name) = lower(nm) and id <> cid) then return jsonb_build_object('error', 'name_taken'); end if;
    if length(tg) < 2 or length(tg) > 4 or public.stoker_clean(tg) <> tg then return jsonb_build_object('error', 'tag'); end if;
    if exists (select 1 from public.stoker_clans where upper(tag) = tg and id <> cid) then return jsonb_build_object('error', 'tag_taken'); end if;
    update public.stoker_clans set name = nm, tag = tg where id = cid;
  end if;
  update public.stoker_clans set bio = public.stoker_clean(p_bio), emblem = greatest(0, least(11, coalesce(p_emblem, 0))),
    join_mode = case when p_mode in ('open', 'request', 'closed') then p_mode else join_mode end, min_power = greatest(0, coalesce(p_min, 0)) where id = cid;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.stoker_clan_answer(p_user uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); q public.stoker_clan_requests; n int;
begin
  if cid is null or public.stoker_my_role() not in ('leader', 'officer') then return jsonb_build_object('error', 'rights'); end if;
  select * into q from public.stoker_clan_requests where clan_id = cid and user_id = p_user;
  if q.user_id is null then return jsonb_build_object('error', 'gone'); end if;
  delete from public.stoker_clan_requests where clan_id = cid and user_id = p_user;
  if not p_accept then return jsonb_build_object('ok', true); end if;
  if exists (select 1 from public.stoker_clan_members where user_id = p_user) then return jsonb_build_object('error', 'in_clan'); end if;
  select members into n from public.stoker_clans where id = cid;
  if n >= 30 then return jsonb_build_object('error', 'full'); end if;
  insert into public.stoker_clan_members (user_id, clan_id, name, power, region, week) values (p_user, cid, q.name, q.power, q.region, public.stoker_week());
  delete from public.stoker_clan_requests where user_id = p_user;
  perform public.stoker_clan_recount(cid);
  perform public.stoker_clan_sys(cid, 'joined|' || q.name);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.stoker_clan_member(p_user uuid, p_do text) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); my text := public.stoker_my_role(); t public.stoker_clan_members;
begin
  select * into t from public.stoker_clan_members where user_id = p_user and clan_id = cid;
  if cid is null or t.user_id is null or p_user = auth.uid() then return jsonb_build_object('error', 'rights'); end if;
  if p_do = 'kick' then
    if not (my = 'leader' or (my = 'officer' and t.role = 'member')) then return jsonb_build_object('error', 'rights'); end if;
    delete from public.stoker_clan_members where user_id = p_user;
    perform public.stoker_clan_recount(cid); perform public.stoker_clan_sys(cid, 'kicked|' || t.name);
  elsif p_do in ('promote', 'demote') then
    if my <> 'leader' then return jsonb_build_object('error', 'rights'); end if;
    update public.stoker_clan_members set role = case p_do when 'promote' then 'officer' else 'member' end where user_id = p_user;
    perform public.stoker_clan_sys(cid, p_do || '|' || t.name);
  elsif p_do = 'leader' then
    if my <> 'leader' then return jsonb_build_object('error', 'rights'); end if;
    update public.stoker_clan_members set role = 'officer' where user_id = auth.uid();
    update public.stoker_clan_members set role = 'leader' where user_id = p_user;
    perform public.stoker_clan_sys(cid, 'leader|' || t.name);
  else return jsonb_build_object('error', 'do'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.stoker_clan_disband() returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan();
begin
  if cid is null or public.stoker_my_role() <> 'leader' then return jsonb_build_object('error', 'rights'); end if;
  delete from public.stoker_clans where id = cid;
  return jsonb_build_object('ok', true);
end $$;

/* ---------- progress from the game: power, region, and the weekly goal ---------- */
create or replace function public.stoker_clan_sync(p_pname text, p_power bigint, p_region int, p_level int, p_goal jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); c public.stoker_clans; add bigint;
begin
  if cid is null then return jsonb_build_object('error', 'no_clan'); end if;
  perform public.stoker_clan_roll(cid);
  select * into c from public.stoker_clans where id = cid;
  add := least(400, greatest(0, coalesce((p_goal ->> c.goal_kind)::bigint, 0)));
  update public.stoker_clan_members set name = coalesce(nullif(left(public.stoker_clean(p_pname), 20), ''), name), power = greatest(0, p_power), region = greatest(1, p_region), level = greatest(1, p_level), last_seen = now(), week_goal = week_goal + add where user_id = auth.uid();
  if add > 0 then update public.stoker_clans set goal_progress = goal_progress + add where id = cid; end if;
  perform public.stoker_clan_recount(cid);
  return jsonb_build_object('ok', true, 'added', add, 'kind', c.goal_kind);
end $$;

/* ---------- the weekly clan boss: 3 attacks a day, damage from the member's power ---------- */
create or replace function public.stoker_clan_attack() returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); m public.stoker_clan_members; c public.stoker_clans; d text := to_char(now() at time zone 'Europe/Prague', 'YYYY-MM-DD');
  dmg bigint; crit boolean := random() < 0.12; killed boolean := false; left_hp bigint;
begin
  if cid is null then return jsonb_build_object('error', 'no_clan'); end if;
  perform public.stoker_clan_roll(cid);
  select * into m from public.stoker_clan_members where user_id = auth.uid() for update;
  if m.att_day is distinct from d then m.att_today := 0; end if;
  if m.att_today >= 3 then return jsonb_build_object('error', 'no_attacks'); end if;
  select * into c from public.stoker_clans where id = cid for update;
  dmg := greatest(100, (m.power * (0.85 + random() * 0.3) * (case when crit then 2 else 1 end))::bigint);
  left_hp := c.boss_hp - dmg;
  if left_hp <= 0 then
    killed := true;
    update public.stoker_clans set boss_kills = boss_kills + 1, week_kills_total = week_kills_total + 1, boss_level = boss_level + 1,
      boss_max = public.stoker_boss_hp(power, boss_level + 1), boss_hp = public.stoker_boss_hp(power, boss_level + 1) where id = cid;
    perform public.stoker_clan_sys(cid, 'boss|' || c.boss_level || '|' || m.name);
  else
    update public.stoker_clans set boss_hp = left_hp where id = cid;
  end if;
  update public.stoker_clan_members set att_day = d, att_today = m.att_today + 1, week_damage = week_damage + dmg, week_attacks = week_attacks + 1, total_damage = total_damage + dmg, last_seen = now() where user_id = auth.uid();
  return jsonb_build_object('ok', true, 'damage', dmg, 'crit', crit, 'killed', killed, 'level', c.boss_level, 'attacks_left', 2 - m.att_today);
end $$;

/* rewards: for every boss level the clan beat this week (if you attacked at least once), and for each third of the weekly goal */
create or replace function public.stoker_clan_claim() returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); m public.stoker_clan_members; c public.stoker_clans; kills int; tiers int; nb int := 0; ng int := 0; from_lv int;
begin
  if cid is null then return jsonb_build_object('error', 'no_clan'); end if;
  perform public.stoker_clan_roll(cid);
  select * into m from public.stoker_clan_members where user_id = auth.uid() for update;
  select * into c from public.stoker_clans where id = cid;
  kills := case when m.week_attacks > 0 then c.boss_kills else m.boss_claimed end;
  from_lv := m.boss_claimed + 1;
  if kills > m.boss_claimed then nb := kills - m.boss_claimed; end if;
  tiers := least(3, floor(3.0 * c.goal_progress / greatest(1, c.goal_target)))::int;
  if m.week_goal <= 0 then tiers := m.goal_claimed; end if;
  if tiers > m.goal_claimed then ng := tiers - m.goal_claimed; end if;
  update public.stoker_clan_members set boss_claimed = greatest(boss_claimed, kills), goal_claimed = greatest(goal_claimed, tiers) where user_id = auth.uid();
  return jsonb_build_object('ok', true, 'boss_from', from_lv, 'boss_levels', nb, 'goal_from', m.goal_claimed + 1, 'goal_tiers', ng);
end $$;

/* ---------- clan chat ---------- */
create or replace function public.stoker_clan_say(p_kind text, p_body text) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); m public.stoker_clan_members; b text; recent int;
begin
  if cid is null then return jsonb_build_object('error', 'no_clan'); end if;
  select * into m from public.stoker_clan_members where user_id = auth.uid();
  select count(*) into recent from public.stoker_clan_messages where user_id = auth.uid() and created_at > now() - interval '20 seconds';
  if recent >= 4 then return jsonb_build_object('error', 'slow'); end if;
  if p_kind = 'quick' then b := left(regexp_replace(coalesce(p_body, ''), '[^a-z0-9_]', '', 'g'), 20);
  else b := public.stoker_clean(p_body); end if;
  if b = '' then return jsonb_build_object('error', 'empty'); end if;
  insert into public.stoker_clan_messages (clan_id, user_id, name, role, kind, body) values (cid, auth.uid(), m.name, m.role, case when p_kind = 'quick' then 'quick' else 'text' end, b);
  update public.stoker_clan_members set last_msg = now(), last_seen = now() where user_id = auth.uid();
  return jsonb_build_object('ok', true, 'body', b, 'filtered', b <> btrim(left(coalesce(p_body, ''), 200)));
end $$;

create or replace function public.stoker_clan_report(p_msg bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := public.stoker_my_clan(); role text := public.stoker_my_role(); n int;
begin
  if cid is null or not exists (select 1 from public.stoker_clan_messages where id = p_msg and clan_id = cid) then return jsonb_build_object('error', 'gone'); end if;
  if role in ('leader', 'officer') then update public.stoker_clan_messages set hidden = true where id = p_msg; return jsonb_build_object('ok', true, 'hidden', true); end if;
  insert into public.stoker_clan_reports (message_id, user_id) values (p_msg, auth.uid()) on conflict do nothing;
  select count(*) into n from public.stoker_clan_reports where message_id = p_msg;
  update public.stoker_clan_messages set reports = n, hidden = (n >= 2) where id = p_msg;
  return jsonb_build_object('ok', true, 'hidden', n >= 2);
end $$;

/* ---------- permissions: only signed-in players may call these ---------- */
do $$ declare f text; begin
  foreach f in array array['stoker_clan_me()', 'stoker_clan_create(text,text,text,int,text,bigint,text,text,bigint,int,int)', 'stoker_clan_join(uuid,text,bigint,int,int)', 'stoker_clan_request_cancel(uuid)',
    'stoker_clan_leave()', 'stoker_clan_set(text,text,text,int,text,bigint)', 'stoker_clan_answer(uuid,boolean)', 'stoker_clan_member(uuid,text)', 'stoker_clan_disband()',
    'stoker_clan_sync(text,bigint,int,int,jsonb)', 'stoker_clan_attack()', 'stoker_clan_claim()', 'stoker_clan_say(text,text)', 'stoker_clan_report(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['stoker_clan_roll(uuid)', 'stoker_clan_recount(uuid)', 'stoker_clan_sys(uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- hardening and housekeeping (applied after the first version)
alter function public.stoker_week() set search_path = public;
alter function public.stoker_boss_hp(bigint, int) set search_path = public;
revoke all on function public.stoker_my_clan() from public, anon;
revoke all on function public.stoker_my_role() from public, anon;
grant execute on function public.stoker_my_clan() to authenticated;
grant execute on function public.stoker_my_role() to authenticated;
-- clan chat is kept for 90 days
select cron.schedule('emberail-clan-chat-cleanup', '17 3 * * *', $$delete from public.stoker_clan_messages where created_at < now() - interval '90 days'$$);
-- deleting an account first leaves the clan properly (leadership is handed over)
CREATE OR REPLACE FUNCTION public.stoker_delete_me()
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'auth'
AS $function$
declare uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if exists (select 1 from public.stoker_clan_members where user_id = uid) then perform public.stoker_clan_leave(); end if;
  delete from public.stoker_saves where user_id = uid;
  delete from auth.users where id = uid;
  return true;
end $function$;

-- ===== refunds, error reports, admin revenue: see migration refunds_errors_revenue (applied 2026-12-13) =====
-- stoker_purchases.payment_intent / refunded_at / refund_reason; stoker_claim() returns `refunded`
-- stoker_errors + stoker_log() (anon), stoker_admin_errors(key), stoker_revenue(key); cleanup after 60 days
