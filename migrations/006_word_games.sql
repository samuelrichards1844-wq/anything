-- ============================================================
-- 006_word_games.sql
-- Run in Supabase Dashboard → SQL Editor
-- ============================================================

-- ── Dictionary table ─────────────────────────────────────────
create table if not exists public.dictionary_words (
  word   text primary key,
  length int  not null
);

create index if not exists idx_dictionary_length
  on public.dictionary_words (length);

alter table public.dictionary_words enable row level security;
-- Intentionally no client select policy — server-side validation only.

-- ── Random word helper (called by start route for anagrams) ──
create or replace function public.random_word_of_length(p_length int)
returns text as $$
  select word
  from   public.dictionary_words
  where  length = p_length
  offset floor(random() * (
    select count(*) from public.dictionary_words where length = p_length
  ))
  limit  1;
$$ language sql security definer;

-- ── Word game types ───────────────────────────────────────────
insert into public.game_types
  (id, name, description, icon, context, min_players, max_players, is_active, config_schema)
values
  ('anagrams',     'Anagrams',     'Make as many words as you can from 7 letters. 60 seconds.',    'Shuffle',    'community', 2, 4, true, '{}'),
  ('word_grid',    'Word Grid',    'Trace words on the letter grid. 80 seconds.',                   'Grid3x3',    'community', 2, 4, true, '{}'),
  ('word_builder', 'Word Builder', 'Snap letter tiles together into words. 90 seconds.',            'Layers',     'community', 2, 4, true, '{}')
on conflict (id) do nothing;
