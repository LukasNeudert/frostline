-- Welcome / launch codes (e.g. EMBER100): limited uses, once per player, counted on the server.
-- New code: insert into public.stoker_promos(code, max_uses, reward) values ('KOD', 100, '{"gems":500,"items":{"ticket":3,"speed60":3,"rareCrate":1},"turbo_h":2}');
-- How many are left: select code, uses, max_uses from public.stoker_promos;
create table if not exists public.stoker_promos (code text primary key, max_uses int not null default 100, uses int not null default 0, reward jsonb not null, active boolean not null default true, expires_at timestamptz, created_at timestamptz not null default now());
create table if not exists public.stoker_promo_uses (code text not null references public.stoker_promos(code) on delete cascade, player_id text not null, at timestamptz not null default now(), primary key (code, player_id));
alter table public.stoker_promos enable row level security;
alter table public.stoker_promo_uses enable row level security;
-- stoker_promo_redeem(p_code, p_id) → {ok, reward, left} or {err: bad|used|full} (security definer; see the migration emberail_launch_promo_codes)
