-- THE LAST STOKER — real leaderboards (Supabase / Postgres).
-- Run once in a new Supabase project, then put the project URL and the publishable (anon) key into board.js (BOARD_URL, BOARD_KEY).
-- Players are anonymous: a random id kept in their save, a nickname they choose, and a few numbers. No e-mails, no accounts.

create table if not exists public.stoker_scores (
  id uuid primary key,
  name text not null check (char_length(name) between 2 and 16),
  region int not null default 1 check (region between 1 and 1000),
  level int not null default 1 check (level between 1 and 100000),
  stage int not null default 1 check (stage between 1 and 1000000),
  badges int not null default 0 check (badges between 0 and 100000),
  updated_at timestamptz not null default now()
);
create index if not exists stoker_scores_region on public.stoker_scores (region desc, level desc);
create index if not exists stoker_scores_level on public.stoker_scores (level desc);
create index if not exists stoker_scores_badges on public.stoker_scores (badges desc);

alter table public.stoker_scores enable row level security;
-- everyone may read the boards
drop policy if exists "read boards" on public.stoker_scores;
create policy "read boards" on public.stoker_scores for select using (true);
-- nobody writes directly: scores go through the function below, which checks the numbers

create or replace function public.stoker_submit(p_id uuid, p_name text, p_region int, p_level int, p_stage int, p_badges int)
returns void language plpgsql security definer set search_path = public as $$
declare old public.stoker_scores;
begin
  p_name := left(regexp_replace(coalesce(p_name, ''), '[^[:alnum:] _.\-áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]', '', 'g'), 16);
  if char_length(p_name) < 2 then p_name := 'Stoker'; end if;
  select * into old from public.stoker_scores where id = p_id;
  if found then
    if old.updated_at > now() - interval '20 seconds' then return; end if;            -- at most one update every 20 s
    if p_level > old.level + 50 or p_region > old.region + 3 then return; end if;     -- no impossible jumps
    update public.stoker_scores set name = p_name, region = greatest(old.region, p_region), level = greatest(old.level, p_level),
      stage = greatest(old.stage, p_stage), badges = greatest(old.badges, p_badges), updated_at = now() where id = p_id;
  else
    if p_level > 60 or p_region > 4 then return; end if;                               -- a brand new player cannot start at the top
    insert into public.stoker_scores (id, name, region, level, stage, badges) values (p_id, p_name, p_region, p_level, p_stage, p_badges);
  end if;
end $$;
revoke all on function public.stoker_submit from public;
grant execute on function public.stoker_submit to anon, authenticated;

-- ===================== invites =====================
-- every player has a short code; a new player can name the code of the friend who brought them (once, at the start)
alter table public.stoker_scores add column if not exists code text unique;
alter table public.stoker_scores add column if not exists invited_by text;
create index if not exists stoker_scores_invited on public.stoker_scores (invited_by);

create or replace function public.stoker_join(p_id uuid, p_code text, p_ref text)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean := false;
begin
  -- remembers this player's own code, and (only the first time) who invited them; true when the friend's code exists
  update public.stoker_scores set code = coalesce(code, upper(p_code)) where id = p_id;
  if p_ref is not null and upper(p_ref) <> upper(p_code) and exists (select 1 from public.stoker_scores where code = upper(p_ref)) then
    update public.stoker_scores set invited_by = upper(p_ref) where id = p_id and invited_by is null;
    ok := found;
  end if;
  return ok;
end $$;
revoke all on function public.stoker_join from public;
grant execute on function public.stoker_join to anon, authenticated;

-- the people a player brought in (names and progress only)
create or replace function public.stoker_invites(p_code text)
returns table (name text, region int, level int) language sql security definer set search_path = public as $$
  select name, region, level from public.stoker_scores where invited_by = upper(p_code) order by region desc, level desc limit 200;
$$;
revoke all on function public.stoker_invites from public;
grant execute on function public.stoker_invites to anon, authenticated;

-- ===================== push notifications =====================
-- Applied separately (migrations stoker_push, stoker_push_cron): tables stoker_secrets (VAPID keys + cron secret, no public access),
-- stoker_push_subs, stoker_push_due; functions stoker_push_save(p_id, p_sub) and stoker_push_plan(p_id, p_items);
-- the edge function "stoker-push" sends due reminders and pg_cron calls it every minute. The keys live only in the database.

-- ===================== anonymous statistics =====================
-- Applied as migration stoker_analytics: tables stoker_events (random id, event, number, time) and stoker_players (progress per random id),
-- stoker_track(p_id, p_events, p_state) for the game, stoker_stats(p_key) for the admin screen (totals only, key in stoker_secrets.admin_key),
-- daily cron removes events older than 120 days.

-- ===== Shop for real money (Stripe) =====
-- Table stoker_purchases (one row per paid Stripe Checkout session, written only by the stoker-stripe webhook)
-- and stoker_claim() (hands the signed-in player their undelivered purchases exactly once).
-- Edge functions: server/functions/stoker-pay (opens Checkout), server/functions/stoker-stripe (webhook).
-- Supabase secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. Stripe webhook destinations:
-- live "emberail-payments-live", sandbox "emberail-payments", events checkout.session.completed + async_payment_succeeded.
-- With a test key only user ids in stoker_secrets 'shop_testers' may buy. pay.js OPEN = true shows the shop to everyone.
-- stoker_claim() lists all of a player's purchases (newest 500); each save remembers delivered ids in meta.shop.got,
-- so every save gets each purchase once. stoker_ack(ids) only records the first delivery time (claimed_at).
-- stoker_stats(key) since 2026-12-13: "players" = devices with play_sec >= 60; also returns visits (all rows) and accounts (auth.users).
-- The game skips robots (navigator.webdriver, bot user agents) before sending any statistics.
-- unique nicknames (2026-12-13): stoker_name_key(name) ignores case, accents, spaces, dots, dashes; unique index on stoker_scores;
-- stoker_name_claim(id, name) -> ok | taken | rude | short; stoker_submit keeps the old name if the new one is taken or rude.
-- stoker_admin_players(key): devices that played 1+ min with nickname, account, clan.
