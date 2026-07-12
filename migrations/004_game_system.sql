-- ============================================================
-- 004_game_system.sql
-- Run in Supabase Dashboard → SQL Editor
-- ============================================================

-- ── Game Types ──────────────────────────────────────────────
create table if not exists public.game_types (
  id              text primary key,
  name            text not null,
  description     text,
  icon            text,
  context         text not null default 'both'
                  check (context in ('community','dm','both')),
  min_players     int not null default 2,
  max_players     int not null default 2,
  supports_stakes boolean default false,
  is_active       boolean default true,
  config_schema   jsonb default '{}'
);

insert into public.game_types
  (id, name, description, icon, context, min_players, max_players, is_active, config_schema)
values (
  'trivia_duel',
  'Trivia Duel',
  'Race to answer 7 questions. Fastest correct answers win.',
  'Brain',
  'community', 2, 4, true,
  '{"fields":[{"key":"category","label":"Category","type":"select","options":["Naija Music","Nollywood","Football","General Knowledge","Proverbs & Culture"],"required":true}]}'
)
on conflict (id) do nothing;

-- ── Game Challenges ──────────────────────────────────────────
create table if not exists public.game_challenges (
  id              uuid primary key default gen_random_uuid(),
  game_type_id    text references public.game_types(id) not null,
  community_id    uuid references public.sub_communities(id),
  creator_id      uuid references public.profiles(id) not null,
  title           text not null,
  custom_rules    text,
  config          jsonb default '{}',
  mode            text not null default 'leisure'
                  check (mode in ('leisure','staked')),
  stake_amount    numeric(12,2) default 0,
  players_needed  int not null,
  status          text not null default 'open'
                  check (status in ('open','locked','in_progress','completed','cancelled','expired')),
  game_state      jsonb default '{}',
  state_version   int not null default 0,
  expires_at      timestamptz not null,
  started_at      timestamptz,
  ended_at        timestamptz,
  created_at      timestamptz default now()
);

create index if not exists idx_challenges_community_status
  on public.game_challenges (community_id, status, created_at desc);

-- ── Game Challenge Players ────────────────────────────────────
create table if not exists public.game_challenge_players (
  challenge_id  uuid references public.game_challenges(id) on delete cascade,
  user_id       uuid references public.profiles(id),
  status        text not null default 'joined'
                check (status in ('joined','left','ready')),
  joined_at     timestamptz default now(),
  final_score   numeric,
  final_rank    int,
  primary key (challenge_id, user_id)
);

-- ── Game Events ───────────────────────────────────────────────
create table if not exists public.game_events (
  id            bigint generated always as identity primary key,
  challenge_id  uuid references public.game_challenges(id) on delete cascade,
  user_id       uuid,
  event_type    text not null,
  payload       jsonb not null default '{}',
  created_at    timestamptz default now()
);

create index if not exists idx_game_events_challenge
  on public.game_events (challenge_id, id);

-- ── Trivia Questions ─────────────────────────────────────────
create table if not exists public.trivia_questions (
  id             uuid primary key default gen_random_uuid(),
  category       text not null,
  question       text not null,
  options        jsonb not null,
  correct_index  int not null check (correct_index between 0 and 3),
  difficulty     text default 'medium'
                 check (difficulty in ('easy','medium','hard')),
  is_active      boolean default true
);

create index if not exists idx_trivia_category
  on public.trivia_questions (category, is_active);

-- ── RLS ──────────────────────────────────────────────────────
alter table public.game_types             enable row level security;
alter table public.game_challenges        enable row level security;
alter table public.game_challenge_players enable row level security;
alter table public.game_events            enable row level security;
alter table public.trivia_questions       enable row level security;

drop policy if exists "Anyone reads game types"             on public.game_types;
drop policy if exists "Community members read challenges"   on public.game_challenges;
drop policy if exists "Players read participants"           on public.game_challenge_players;
drop policy if exists "Authenticated read events"           on public.game_events;

create policy "Anyone reads game types"
  on public.game_types for select using (true);

create policy "Community members read challenges"
  on public.game_challenges for select
  using (auth.role() = 'authenticated');

create policy "Players read participants"
  on public.game_challenge_players for select
  using (auth.role() = 'authenticated');

create policy "Authenticated read events"
  on public.game_events for select
  using (auth.role() = 'authenticated');

-- trivia_questions intentionally has NO client select policy.
-- All question fetches go through service-role API routes only.

-- ── Realtime ─────────────────────────────────────────────────
-- Add game_challenges, game_challenge_players, game_events
-- to the supabase_realtime publication if not automatic:
--   alter publication supabase_realtime add table public.game_challenges;
--   alter publication supabase_realtime add table public.game_challenge_players;
--   alter publication supabase_realtime add table public.game_events;

-- ── Helper functions ─────────────────────────────────────────
create or replace function public.expire_stale_challenges()
returns void as $$
  update public.game_challenges
  set status = 'expired'
  where status = 'open' and expires_at < now();
$$ language sql security definer;

-- Optimistic-concurrency update used by the game kernel.
-- Returns true when the row was updated (version matched),
-- false when another action raced and updated first.
create or replace function public.cas_game_state(
  p_challenge_id   uuid,
  p_expected_ver   int,
  p_new_state      jsonb,
  p_new_status     text,
  p_started_at     timestamptz default null,
  p_ended_at       timestamptz default null
) returns boolean as $$
declare
  updated int;
begin
  update public.game_challenges
  set
    game_state    = p_new_state,
    status        = p_new_status,
    state_version = state_version + 1,
    started_at    = coalesce(p_started_at, started_at),
    ended_at      = coalesce(p_ended_at,   ended_at)
  where id            = p_challenge_id
    and state_version = p_expected_ver;

  get diagnostics updated = row_count;
  return updated > 0;
end;
$$ language plpgsql security definer;

-- ── Add 'games' channel type support ────────────────────────
-- community_channels.type currently is: text | birthday | announcement
-- Extend the check constraint to include 'games':
alter table public.community_channels
  drop constraint if exists community_channels_type_check;

alter table public.community_channels
  add constraint community_channels_type_check
  check (type in ('text','birthday','announcement','games'));
