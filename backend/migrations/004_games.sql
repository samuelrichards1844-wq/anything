-- Celeray 1 games (migrations 003, 004, 005, 006), carried over unchanged.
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
-- Insert board game types for Chess, WHOT, and Ludo
INSERT INTO public.game_types (id, name, description, icon, context, min_players, max_players, is_active, config_schema)
VALUES
  ('chess', 'Chess', 'Classic chess. 5-minute clocks.',                              'Crown',  'both', 2, 2, true, '{}'),
  ('whot',  'WHOT',  'The classic Naija card game. First to empty their hand wins.', 'Layers', 'both', 2, 4, true, '{}'),
  ('ludo',  'Ludo',  'Race all four tokens home. Sixes set you free.',               'Dices',  'both', 2, 4, true, '{}')
ON CONFLICT (id) DO UPDATE SET
  name         = EXCLUDED.name,
  description  = EXCLUDED.description,
  icon         = EXCLUDED.icon,
  context      = EXCLUDED.context,
  min_players  = EXCLUDED.min_players,
  max_players  = EXCLUDED.max_players,
  is_active    = EXCLUDED.is_active;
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
-- ============================================================
-- 005_trivia_seed.sql  — 200 seed trivia questions (40 per category)
-- Run in Supabase Dashboard → SQL Editor AFTER 004_game_system.sql
-- ============================================================

insert into public.trivia_questions (category, question, options, correct_index, difficulty) values

-- ══════════════════════════════════════════════════════════════
-- CATEGORY: Naija Music (40)
-- ══════════════════════════════════════════════════════════════
('Naija Music', 'Which Afrobeats artist is known as the "African Giant"?', '["Burna Boy","Wizkid","Davido","Tiwa Savage"]', 0, 'easy'),
('Naija Music', 'What is the title of Wizkid''s 2020 Grammy-winning album?', '["Made in Lagos","Sounds from the Other Side","Ayo","Superstar"]', 0, 'easy'),
('Naija Music', 'Davido''s smash hit "Fall" broke the record for longest time on which chart?', '["US Billboard Hot 100","UK Singles Chart","French Singles Chart","Canadian Hot 100"]', 0, 'medium'),
('Naija Music', 'Which musician coined the phrase "Odogwu"?', '["Burna Boy","Olamide","Flavour","Phyno"]', 0, 'easy'),
('Naija Music', 'Tiwa Savage''s first studio album is called?', '["Once Upon a Time","R.E.D","Celia","Sugar Cane"]', 0, 'medium'),
('Naija Music', 'Which year did Fela Kuti found the Kalakuta Republic commune?', '["1970","1974","1968","1978"]', 1, 'hard'),
('Naija Music', '"Omo to shan" is a popular slang used by which artist?', '["Olamide","Wizkid","Falz","Ycee"]', 0, 'easy'),
('Naija Music', 'Which Afrobeats track by D''banj topped charts in 2012 across Africa?', '["Oliver Twist","Mr. Endowed","Fall in Love","Mo''hits"]', 0, 'easy'),
('Naija Music', 'Tems featured on which Drake song that topped global charts?', '["Fountains","One Dance","Girls Want Girls","Hold On We''re Going Home"]', 0, 'medium'),
('Naija Music', 'Rema''s breakthrough hit "Dumebi" was released in what year?', '["2019","2018","2020","2021"]', 0, 'medium'),
('Naija Music', 'Which record label did Wizkid sign to first?', '["Banku Music","Empire Mates Entertainment","Star Boy Entertainment","Chocolate City"]', 1, 'hard'),
('Naija Music', 'The Afrobeats sub-genre originating from Lagos street music is called?', '["Afropop","Afrojuju","Afrofuji","Alté"]', 3, 'hard'),
('Naija Music', 'Which Nigerian artist collaborated with Beyoncé on "Brown Skin Girl"?', '["Tiwa Savage","Yemi Alade","WizKid","Teni"]', 2, 'easy'),
('Naija Music', '"2 Much" is a 2022 hit by which Nigerian artist?', '["Davido","Burna Boy","Rema","BNXN"]', 0, 'medium'),
('Naija Music', 'Ayra Starr''s debut EP shares its name with?', '["Her surname","Her first name","Her nickname","Her label"]', 1, 'medium'),
('Naija Music', 'Which producer is known as "The Legendary Beatz" in Nigerian music?', '["Sarz","Don Jazzy","Shizzi","Pheelz"]', 1, 'hard'),
('Naija Music', 'Ckay''s "Love Nwantiti" went viral globally in what year?', '["2021","2019","2020","2022"]', 0, 'easy'),
('Naija Music', 'Which song by Fireboy DML samples a classic highlife melody?', '["Peru","Jealous","Champion","King"]', 0, 'medium'),
('Naija Music', 'The music genre "Afrofusion" was popularized by which artist?', '["Burna Boy","Mr Eazi","Falz","Simi"]', 0, 'medium'),
('Naija Music', 'Yemi Alade is nicknamed the?', '["African Queen","Mama Africa","Queen of Afropop","Lioness"]', 1, 'easy'),
('Naija Music', 'Which Olamide song became an anthem at the 2014 World Cup?', '["Wo","Story for the Gods","Melo Melo","Yemi My Lover"]', 1, 'hard'),
('Naija Music', '"Essence" by Wizkid ft. Tems peaked at what position on US Hot 100?', '["#9","#1","#5","#17"]', 0, 'hard'),
('Naija Music', 'Fela Kuti played which instrument as his primary instrument?', '["Trumpet","Saxophone","Drums","Guitar"]', 1, 'medium'),
('Naija Music', 'Which Nigerian singer won the 2023 BET Award for Best International Act?', '["Burna Boy","Wizkid","Rema","Tems"]', 2, 'medium'),
('Naija Music', 'Simi''s real name is?', '["Simisola Ogunleye","Simisola Kosoko","Simi Adekunle","Simisola Badejo"]', 1, 'hard'),
('Naija Music', 'Which label did Davido found?', '["DMW","HKN","Afro Nation","30 Billion"]', 0, 'easy'),
('Naija Music', 'The song "Johnny" is a hit by which Nigerian female artist?', '["Yemi Alade","Tiwa Savage","Omawumi","Waje"]', 0, 'easy'),
('Naija Music', 'Which Nollywood actor turned musician released "Skelewu"?', '["Davido","Banky W","Kcee","2face"]', 0, 'easy'),
('Naija Music', 'Don Jazzy is the CEO of which record label?', '["Mavin Records","Chocolate City","Native Records","Empire"]', 0, 'easy'),
('Naija Music', '2Baba''s classic hit "African Queen" was released in?', '["2004","2006","2002","2008"]', 0, 'medium'),
('Naija Music', 'Which artist''s stage name means "warrior" in Yoruba?', '["Burna Boy","Adekunle Gold","BNXN","Asake"]', 1, 'hard'),
('Naija Music', 'The highlife musician who pioneered Afrobeats in Nigeria was?', '["Fela Kuti","King Sunny Ade","Orlando Julius","Onyeka Onwenu"]', 2, 'hard'),
('Naija Music', 'Asake signed with which label?', '["YBNL","Spaceship","Empire Records","Native Records"]', 0, 'medium'),
('Naija Music', '"Calm Down" is a 2022 Rema track that was remixed by?', '["Selena Gomez","Cardi B","Dua Lipa","Ariana Grande"]', 0, 'easy'),
('Naija Music', 'Which Nigerian artist has the Twitter handle @iamBankyW?', '["Banky W","Wizkid","Basketmouth","Falz"]', 0, 'easy'),
('Naija Music', 'Pheelz produced which smash hit for Benson Daniel (BNXN)?', '["Finesse","Kilometer","Kata","SOS"]', 0, 'medium'),
('Naija Music', 'Tems won the Grammy in 2023 in which category?', '["Best Afrobeats Performance","Best New Artist","Best Global Music Album","Best R&B Performance"]', 0, 'medium'),
('Naija Music', 'Which female Afrobeats act is known as "the Afropop Superstar"?', '["Tiwa Savage","Yemi Alade","Teni","Simi"]', 1, 'medium'),
('Naija Music', 'Mr Eazi coined the term "Banku music" drawing from?', '["Ghanaian food","Nigerian food","Senegalese food","Cameroonian food"]', 0, 'medium'),
('Naija Music', 'Which Nigerian producer won a Grammy for producing Burna Boy''s "Twice As Tall"?', '["P2J","Diddy","Pharrell Williams","Timbaland"]', 2, 'hard'),

-- ══════════════════════════════════════════════════════════════
-- CATEGORY: Nollywood (40)
-- ══════════════════════════════════════════════════════════════
('Nollywood', 'Nollywood is the popular name for which country''s film industry?', '["Nigeria","Ghana","Kenya","South Africa"]', 0, 'easy'),
('Nollywood', 'Which 1992 film is widely credited with launching Nollywood?', '["Living in Bondage","Glamour Girls","Violated","Domitilla"]', 0, 'medium'),
('Nollywood', 'Who directed the blockbuster film "The Wedding Party"?', '["Kemi Adetiba","Kunle Afolayan","Niyi Akinmolayan","Ola Cardoso"]', 0, 'easy'),
('Nollywood', 'Genevieve Nnaji starred in and directed which Netflix film?', '["Lionheart","King of Boys","Merry Men","October 1"]', 0, 'easy'),
('Nollywood', 'Ramsey Nouah is often called the?', '["Lover Boy","Action Man","King of Nollywood","God Father"]', 0, 'easy'),
('Nollywood', 'The movie "October 1" is set during which historical period in Nigeria?', '["Pre-independence 1960","Civil War 1967","Colonial 1953","Post-war 1970"]', 0, 'medium'),
('Nollywood', 'Which Nollywood actress played "Lady Koinange" in King of Boys?', '["Sola Sobowale","Kate Henshaw","Omotola Jolade","Nse Ikpe-Etim"]', 0, 'medium'),
('Nollywood', 'Kunle Afolayan''s production company is called?', '["Golden Effects","Film One","Inkblot","EbonyLife"]', 0, 'hard'),
('Nollywood', 'Which Nollywood actor is known for his comedic roles and the nickname "Papa Ajasco"?', '["Wale Akorede","Chinedu Ikedieze","John Okafor","Baba Suwe"]', 0, 'easy'),
('Nollywood', 'The Nollywood film "Ije" (2010) became the highest-grossing Nollywood film at the time with how much?', '["₦100 million","₦50 million","₦200 million","₦150 million"]', 0, 'hard'),
('Nollywood', 'Omotola Jalade-Ekeinde was named as one of TIME magazine''s 100 most influential people in which year?', '["2013","2015","2010","2018"]', 0, 'hard'),
('Nollywood', 'Which streaming platform bought Genevieve Nnaji''s "Lionheart"?', '["Netflix","Amazon Prime","Disney+","Apple TV+"]', 0, 'easy'),
('Nollywood', 'The production company EbonyLife Films was founded by?', '["Mo Abudu","Jason Njoku","Femi Odugbemi","Tunde Kelani"]', 0, 'easy'),
('Nollywood', 'Zack Orji is a popular Nollywood actor originally from which Nigerian state?', '["Cross River","Enugu","Lagos","Rivers"]', 0, 'hard'),
('Nollywood', 'Which film became the first Nollywood movie to have a wide UK cinema release?', '["The Wedding Party","Chief Daddy","Potato Potahto","Last Flight to Abuja"]', 3, 'hard'),
('Nollywood', 'Pete Edochie is famous for playing which literary character on screen?', '["Okonkwo in Things Fall Apart","Chike in No Longer at Ease","Obi in Arrow of God","Ezeulu in Arrow of God"]', 0, 'medium'),
('Nollywood', 'The "New Nollywood" era is generally said to have begun around which year?', '["2009","2015","2005","2000"]', 0, 'medium'),
('Nollywood', 'Which Nollywood director made "Figurine" (2009)?', '["Kunle Afolayan","Tunde Kelani","Biyi Bandele","Charles Novia"]', 0, 'medium'),
('Nollywood', 'Nollywood ranks third in the world for film output after Hollywood and?', '["Bollywood","Chinawood","Korean cinema","French cinema"]', 0, 'easy'),
('Nollywood', 'Rita Dominic co-founded which production company?', '["The Audrey Silva Company","EbonyLife","Inkblot","Film One"]', 0, 'hard'),
('Nollywood', '"Merry Men" is a Nollywood franchise produced by?', '["AY Productions","Film One","ROK Studios","Ultima"]', 0, 'medium'),
('Nollywood', 'Which actor plays "Scar" in the popular franchise "Chief Daddy"?', '["RMD","Jide Kosoko","Falz","Bimbo Ademoye"]', 2, 'medium'),
('Nollywood', 'Stephanie Linus directed which 2014 film?', '["Dry","October 1","Phone Swap","The CEO"]', 0, 'medium'),
('Nollywood', 'The Nigerian film "Eyimofe" (2021) was directed by?', '["Arie and Chuko Esiri","Kunle Afolayan","Niyi Akinmolayan","Mildred Okwo"]', 0, 'hard'),
('Nollywood', 'Nigeria''s first submission for Academy Award Best International Feature Film was?', '["Lionheart","October 1","The Figurine","76"]', 0, 'hard'),
('Nollywood', 'Who plays the lead role in the Netflix series "Invisible City" (Nigerian remake)?', '["Adesua Etomi","Bimbo Ademoye","Nancy Isime","Sharon Ooja"]', 3, 'hard'),
('Nollywood', 'Which Nollywood actor is nicknamed "Mr. Ibu"?', '["John Okafor","Nkem Owoh","Osita Iheme","Chukwuemeka Ikedieze"]', 0, 'easy'),
('Nollywood', '"King of Boys: The Return of the King" was released on which platform?', '["Netflix","Amazon Prime","Showmax","YouTube"]', 0, 'easy'),
('Nollywood', 'Uche Jumbo''s debut as a director was which film?', '["Damage","The Meeting","Heart of Men","Family Ties"]', 0, 'hard'),
('Nollywood', 'Which Nollywood actress was nicknamed "African Movie Academy Queen"?', '["Genevieve Nnaji","Omotola Jolade","Ini Edo","Mercy Johnson"]', 0, 'medium'),
('Nollywood', 'The AMVCA stands for?', '["Africa Magic Viewers'' Choice Awards","African Movie Visual & Creative Awards","Africa Media & Video Contents Awards","Africa Music Video Channel Awards"]', 0, 'easy'),
('Nollywood', 'Which director helmed the sci-fi Nollywood film "Nneka the Pretty Serpent" (2020 reboot)?', '["Tosin Coker","Ishaya Bako","Kayode Kasum","Clarence Peters"]', 2, 'hard'),
('Nollywood', 'Kemi Adetiba also directed which crime thriller web series?', '["King of Boys","The Men''s Club","Rattlesnake","Battleground"]', 1, 'medium'),
('Nollywood', 'The movie "76" (2016) is set during?', '["1976 coup attempt","1966 coup","1983 coup","Biafra war"]', 0, 'medium'),
('Nollywood', 'Which Nollywood comedian starred in the "30 Days in Atlanta" franchise?', '["AY Makun","Bovi","Kenny Blaq","Basketmouth"]', 0, 'easy'),
('Nollywood', 'Dakore Egbuson-Akande is the sister of which Nigerian actress?', '["Temi Otedola","Bisola Aiyeola","Sharon Ooja","Jemima Osunde"]', 0, 'hard'),
('Nollywood', 'The Afrobeats documentary "Finding Fela" was directed by?', '["Alex Gibney","Spike Lee","Martin Scorsese","JJ Abrams"]', 0, 'hard'),
('Nollywood', 'Which AMAA (Africa Movie Academy Awards) category is most hotly contested?', '["Best Film","Best Director","Best Actress in a Leading Role","Best Screenplay"]', 0, 'medium'),
('Nollywood', 'The film "The Figurine" is also known by what subtitle?', '["Araromire","Agemo","Esu","Sango"]', 0, 'medium'),
('Nollywood', '"Omo Ghetto (The Saga)" was directed by?', '["Funke Akindele","Kemi Adetiba","Mo Abudu","Blessing Egbe"]', 0, 'easy'),

-- ══════════════════════════════════════════════════════════════
-- CATEGORY: Football (40)
-- ══════════════════════════════════════════════════════════════
('Football', 'Nigeria''s Super Eagles won their third AFCON title in which year?', '["2013","2010","2019","2006"]', 0, 'easy'),
('Football', 'Who is the all-time leading scorer for the Nigerian Super Eagles?', '["Rashidi Yekini","Jay-Jay Okocha","Odion Ighalo","Victor Ikpeba"]', 0, 'easy'),
('Football', 'Jay-Jay Okocha famously played for which French club?', '["Paris Saint-Germain","Lyon","Marseille","Monaco"]', 0, 'easy'),
('Football', 'Nigeria qualified for the FIFA World Cup for the first time in which year?', '["1994","1990","1998","1986"]', 0, 'medium'),
('Football', 'Who scored the golden goal for Nigeria in the 1996 Olympics final?', '["Emmanuel Amuneke","Nwankwo Kanu","Rashidi Yekini","Julius Aghahowa"]', 0, 'medium'),
('Football', 'Victor Osimhen plays club football at which Italian club?', '["Napoli","AC Milan","Inter Milan","Juventus"]', 0, 'easy'),
('Football', 'Which Nigerian player won the 2013 AFCON tournament''s Golden Boot?', '["Emmanuel Emenike","Ahmed Musa","Victor Moses","Sunday Oliseh"]', 0, 'medium'),
('Football', 'Wilfred Ndidi plays for which English Premier League club?', '["Leicester City","Aston Villa","Everton","Wolves"]', 0, 'easy'),
('Football', 'Nigeria''s "Dream Team" won gold at which Olympic Games?', '["Atlanta 1996","Sydney 2000","Barcelona 1992","Athens 2004"]', 0, 'easy'),
('Football', 'Odion Ighalo came out of international retirement to represent Nigeria at which tournament?', '["2019 AFCON","2021 AFCON","2022 World Cup Qualifiers","2017 AFCON"]', 0, 'medium'),
('Football', 'The Super Eagles coach who led Nigeria to the 2013 AFCON title was?', '["Stephen Keshi","Clemens Westerhof","Shuaibu Amodu","Lars Lagerbäck"]', 0, 'medium'),
('Football', 'Nwankwo Kanu won the UEFA Champions League with which club?', '["Ajax","Arsenal","Inter Milan","Barcelona"]', 0, 'medium'),
('Football', 'Which Nigerian club has won the most league titles?', '["Enyimba FC","Shooting Stars","Rangers International","Kano Pillars"]', 0, 'medium'),
('Football', 'The Enyimba FC is based in which Nigerian city?', '["Aba","Enugu","Lagos","Port Harcourt"]', 0, 'easy'),
('Football', 'Chukwuemeka Odumegwu Ojukwu Stadium is located in?', '["Enugu","Anambra","Abia","Rivers"]', 0, 'hard'),
('Football', 'Ahmed Musa scored how many goals at the 2014 FIFA World Cup?', '["2","1","3","0"]', 0, 'medium'),
('Football', 'Sunday Oliseh managed the Super Eagles between which years?', '["2015–2016","2014–2015","2016–2017","2013–2014"]', 0, 'hard'),
('Football', 'Nigeria''s highest AFCON goal scorer of all time is?', '["Rashidi Yekini","Odion Ighalo","Nwankwo Kanu","Victor Ikpeba"]', 0, 'hard'),
('Football', 'Which AFCON did Nigeria win by defeating Zambia 1-0 in the final?', '["2013","1994","2000","2006"]', 0, 'medium'),
('Football', 'Peter Odemwingie played for which Premier League club?', '["West Bromwich Albion","Stoke City","Cardiff City","All three"]', 3, 'hard'),
('Football', 'The Abuja National Stadium holds approximately how many spectators?', '["60,000","45,000","80,000","35,000"]', 0, 'medium'),
('Football', 'At the 1994 World Cup, Nigeria beat which nation to advance from the group stage?', '["Bulgaria","Greece","Argentina","Italy"]', 1, 'hard'),
('Football', 'Who was Nigeria''s captain at the 2018 FIFA World Cup?', '["John Obi Mikel","Alex Iwobi","Victor Moses","Odion Ighalo"]', 0, 'medium'),
('Football', 'Enyimba FC won consecutive CAF Champions League titles in which years?', '["2003 and 2004","2001 and 2002","2005 and 2006","2002 and 2003"]', 0, 'medium'),
('Football', 'The Nigerian Premier Football League was previously known as?', '["National Football League","Super League","National League","Premier League"]', 0, 'medium'),
('Football', 'Kelechi Iheanacho signed his professional career with which club first?', '["Manchester City","Leicester City","Anderlecht","Burnley"]', 0, 'easy'),
('Football', 'Which Nigerian club is nicknamed "The Pride of Rivers"?', '["Rivers United","Port Harcourt FC","Sharks FC","Stanley FC"]', 2, 'hard'),
('Football', 'Leon Balogun is primarily known as a?', '["Defender","Midfielder","Winger","Goalkeeper"]', 0, 'easy'),
('Football', 'Which country hosted the AFCON where Nigeria won in 2013?', '["South Africa","Equatorial Guinea","Angola","Gabon"]', 0, 'medium'),
('Football', 'Alex Iwobi is the nephew of which Nigerian football legend?', '["Jay-Jay Okocha","Nwankwo Kanu","Sunday Oliseh","Rashidi Yekini"]', 0, 'easy'),
('Football', 'Emmanuel Amuneke is from which Nigerian state?', '["Imo","Anambra","Enugu","Abia"]', 0, 'hard'),
('Football', 'Nigeria''s first World Cup match was against which nation in 1994?', '["Bulgaria","Argentina","Greece","Italy"]', 0, 'medium'),
('Football', 'Babatunde Wunmi is the nickname of which Nigerian football legend?', '["Nwankwo Kanu","Jay-Jay Okocha","Rashidi Yekini","Taribo West"]', 1, 'hard'),
('Football', 'Which Super Eagles kit designer produced the iconic 2018 World Cup jersey?', '["Nike","Adidas","Puma","New Balance"]', 0, 'easy'),
('Football', 'Samuel Kalu plays for the Super Eagles primarily as a?', '["Winger","Goalkeeper","Centre-back","Striker"]', 0, 'medium'),
('Football', 'Finidi George famously played for which Spanish club?', '["Real Betis","Atletico Madrid","Sevilla","Valencia"]', 0, 'medium'),
('Football', 'The Super Eagles defeated Argentina at the 1996 Olympics group stage. What was the score?', '["3-2","2-0","1-0","4-1"]', 0, 'hard'),
('Football', 'Which Nigerian goalkeeper earned the nickname "The Flying Eagles" keeper?', '["Carl Ikeme","Vincent Enyeama","Austin Ejide","Dele Aiyenugba"]', 1, 'medium'),
('Football', 'Stanley Okoro, popular in the 1970s, played which position?', '["Forward","Midfield","Goalkeeper","Defender"]', 0, 'hard'),
('Football', 'Frank Onyeka plays for which Bundesliga club?', '["Augsburg","Union Berlin","Mainz","Bochum"]', 0, 'hard'),

-- ══════════════════════════════════════════════════════════════
-- CATEGORY: General Knowledge (40)
-- ══════════════════════════════════════════════════════════════
('General Knowledge', 'What is the capital city of Nigeria?', '["Abuja","Lagos","Kano","Ibadan"]', 0, 'easy'),
('General Knowledge', 'Nigeria gained independence from Britain in which year?', '["1960","1963","1956","1970"]', 0, 'easy'),
('General Knowledge', 'The Naira was introduced as Nigeria''s currency in?', '["1973","1960","1966","1980"]', 0, 'medium'),
('General Knowledge', 'Which river is the longest in Nigeria?', '["River Niger","River Benue","River Cross","River Gongola"]', 0, 'easy'),
('General Knowledge', 'Nigeria has how many states?', '["36","30","34","40"]', 0, 'easy'),
('General Knowledge', 'The Zuma Rock is located in which Nigerian state?', '["Niger","Kogi","Abuja FCT","Kaduna"]', 0, 'medium'),
('General Knowledge', 'Nigeria''s first president was?', '["Nnamdi Azikiwe","Obafemi Awolowo","Tafawa Balewa","Ahmadu Bello"]', 0, 'easy'),
('General Knowledge', 'What is the largest city in Nigeria by population?', '["Lagos","Kano","Ibadan","Abuja"]', 0, 'easy'),
('General Knowledge', 'The Niger Delta region is famous for?', '["Oil production","Gold mining","Agriculture","Fishing"]', 0, 'easy'),
('General Knowledge', 'Which Nigerian writer won the Nobel Prize for Literature in 1986?', '["Wole Soyinka","Chinua Achebe","Ben Okri","Cyprian Ekwensi"]', 0, 'easy'),
('General Knowledge', 'Nigeria''s national dish is often said to be?', '["Jollof Rice","Pounded Yam and Egusi","Suya","Akara"]', 0, 'medium'),
('General Knowledge', 'The Nigerian Civil War lasted from 1967 to?', '["1970","1972","1969","1975"]', 0, 'easy'),
('General Knowledge', 'What does "INEC" stand for in Nigeria?', '["Independent National Electoral Commission","Internal National Election Committee","Integrated National Electoral Commission","Interim National Election Council"]', 0, 'easy'),
('General Knowledge', 'The official language of Nigeria is?', '["English","Yoruba","Hausa","Igbo"]', 0, 'easy'),
('General Knowledge', 'Which is the smallest state by land area in Nigeria?', '["Anambra","Lagos","Imo","Abia"]', 0, 'hard'),
('General Knowledge', 'The Nok civilisation flourished in what is now which Nigerian state?', '["Kaduna","Plateau","Nasarawa","Benue"]', 0, 'hard'),
('General Knowledge', 'MTN Nigeria was listed on the Nigerian Stock Exchange in?', '["2019","2016","2021","2018"]', 0, 'hard'),
('General Knowledge', 'The full name of the NNPC is?', '["Nigerian National Petroleum Company","National Nigerian Petroleum Corporation","Nigerian National Petroleum Corporation","Nationwide Nigerian Petroleum Corp"]', 2, 'medium'),
('General Knowledge', 'Lagos State was carved out of the Western State in?', '["1967","1963","1976","1980"]', 0, 'medium'),
('General Knowledge', 'The Aso Rock in Abuja is primarily used as?', '["Presidential Villa","Military Barracks","National Monument","Tourism Site"]', 0, 'easy'),
('General Knowledge', 'Nigeria''s coat of arms features two white horses and?', '["An eagle on a black shield","A green shield with wavy lines","A torch and palm leaves","A lion holding a shield"]', 0, 'medium'),
('General Knowledge', 'Which ethnic group is the most populous in Nigeria?', '["Hausa-Fulani","Yoruba","Igbo","Ijaw"]', 0, 'easy'),
('General Knowledge', 'Aliko Dangote is primarily a business magnate in which industry?', '["Cement and FMCG","Oil and Gas","Banking","Agriculture"]', 0, 'easy'),
('General Knowledge', 'Nigeria''s first female Vice-Presidential candidate for a major party was?', '["Oby Ezekwesili","Ngozi Okonjo-Iweala","Aisha Buhari","Kemi Adeosun"]', 0, 'hard'),
('General Knowledge', 'What is the literacy rate of Nigeria approximately (as of 2021)?', '["62%","45%","78%","50%"]', 0, 'hard'),
('General Knowledge', 'The Great Kainji Dam is on which Nigerian river?', '["River Niger","River Kaduna","River Benue","River Sokoto"]', 0, 'medium'),
('General Knowledge', 'Nigeria''s "Giant of Africa" nickname references its?', '["Population and economic size","Land area","Military strength","History"]', 0, 'medium'),
('General Knowledge', 'What colour is the upper half of Nigeria''s coat of arms?', '["Black","Green","White","Blue"]', 0, 'hard'),
('General Knowledge', 'The Transcorp Hilton is located in which Nigerian city?', '["Abuja","Lagos","Port Harcourt","Kano"]', 0, 'easy'),
('General Knowledge', 'Nigeria became a republic in?', '["1963","1960","1966","1979"]', 0, 'medium'),
('General Knowledge', 'Which Nigerian state is nicknamed "The Sunshine State"?', '["Ondo","Osun","Ogun","Oyo"]', 0, 'medium'),
('General Knowledge', 'Ngozi Okonjo-Iweala became the director-general of which international body?', '["WTO","IMF","World Bank","UN"]', 0, 'easy'),
('General Knowledge', 'The Lekki-Epe Expressway is in which Nigerian state?', '["Lagos","Ogun","Delta","Ondo"]', 0, 'easy'),
('General Knowledge', 'Which day is Nigeria''s Independence Day?', '["October 1","January 15","May 29","October 3"]', 0, 'easy'),
('General Knowledge', 'The Sambisa Forest, linked to insurgency, is located in?', '["Borno","Adamawa","Yobe","Gombe"]', 0, 'medium'),
('General Knowledge', 'Nigeria''s first census after independence was held in?', '["1963","1960","1973","1952"]', 0, 'hard'),
('General Knowledge', 'The Abuja National Mosque was designed by which architect?', '["Minoru Yamasaki","Ara Damirchi","A.A.B. Badmos","Tarik Elzeind"]', 1, 'hard'),
('General Knowledge', 'Which Nigerian bank is the largest by asset value (2023)?', '["Zenith Bank","Access Bank","GTBank","First Bank"]', 1, 'hard'),
('General Knowledge', 'Nigeria''s motto on its coat of arms reads?', '["Unity and Faith, Peace and Progress","Strength in Unity","One Nigeria One Destiny","Together We Prosper"]', 0, 'easy'),
('General Knowledge', 'The EFCC was established in which year?', '["2002","2000","2004","1999"]', 0, 'medium'),

-- ══════════════════════════════════════════════════════════════
-- CATEGORY: Proverbs & Culture (40)
-- ══════════════════════════════════════════════════════════════
('Proverbs & Culture', 'Complete this Yoruba proverb: "Bi a ba n sunkun iku baba eni, a kii gbagbe ___"', '["Ọrọ ẹnì kejì","Iṣẹ ọjọ náà","Ounjẹ alẹ","Owó ẹgbẹ"]', 0, 'hard'),
('Proverbs & Culture', 'What is the Igbo word for "welcome"?', '["Nnọọ","Ndewo","Daalu","Ka ọ dị"]', 0, 'easy'),
('Proverbs & Culture', 'The Yoruba festival "Osun-Osogbo" is held in honour of?', '["The river goddess Osun","The god of thunder Sango","The god of iron Ogun","The god of smallpox Sopona"]', 0, 'easy'),
('Proverbs & Culture', 'Which Nigerian ethnic group is known for the "Durbar" festival?', '["Hausa-Fulani","Yoruba","Ijaw","Ibibio"]', 0, 'easy'),
('Proverbs & Culture', 'The proverb "Onye wetara oji wetara ndụ" is from which Nigerian language?', '["Igbo","Yoruba","Hausa","Efik"]', 0, 'medium'),
('Proverbs & Culture', 'The Egungun masquerade is associated with which Yoruba belief?', '["Ancestors and the dead","War gods","Harvest festivals","River spirits"]', 0, 'medium'),
('Proverbs & Culture', '"Ẹni tó bá dáhùn pé kò mọ èdè kì í gbàgbé ara rẹ̀" means?', '["One who pretends ignorance remembers themselves","A fool forgets his language","A traveller loses his culture","Language is identity"]', 0, 'hard'),
('Proverbs & Culture', 'Which traditional Igbo instrument resembles a talking drum?', '["Udu","Ekwe","Ogene","Oja"]', 1, 'hard'),
('Proverbs & Culture', 'The Benin Bronzes were looted by British forces in which year?', '["1897","1901","1885","1914"]', 0, 'medium'),
('Proverbs & Culture', 'The New Yam Festival in Igbo culture is called?', '["Iwa Ji","Ofala","Iri Ji","Igba Nkwu"]', 2, 'medium'),
('Proverbs & Culture', 'In Hausa culture, "Kamu" is a ceremony associated with?', '["Engagement","Birth","Death","Harvest"]', 0, 'medium'),
('Proverbs & Culture', 'The Ijele masquerade is the largest masquerade of which group?', '["Igbo","Yoruba","Hausa","Tiv"]', 0, 'medium'),
('Proverbs & Culture', 'Which Hausa proverb means "a tree standing alone cannot make a forest"?', '["Itacen da yake tare da sauran su ne daji","Gidan daya ba gida ba ne","Wanda bai tambaya ba ya ɓace","Ba ka taɓa ganin hannun kai ba"]', 0, 'hard'),
('Proverbs & Culture', 'The Gelede masquerade tradition belongs to which group and was listed by UNESCO?', '["Yoruba","Igbo","Fulani","Nupe"]', 0, 'medium'),
('Proverbs & Culture', '"Àgbàdo" is the Yoruba word for which food?', '["Corn/Maize","Yam","Plantain","Cassava"]', 0, 'easy'),
('Proverbs & Culture', 'Bride price in Yoruba culture is referred to as?', '["Eru iyawo","Idana","Owo ori","Ẹsẹ"]', 1, 'medium'),
('Proverbs & Culture', 'The Argungu Fishing Festival is held in which Nigerian state?', '["Kebbi","Sokoto","Niger","Kwara"]', 0, 'medium'),
('Proverbs & Culture', '"Ọjà" in Yoruba refers to?', '["A market","A river","A festival","A crown"]', 0, 'easy'),
('Proverbs & Culture', 'The Efik proverb "Adiaha nsek, nsek enye" roughly translates to?', '["Patience is the mother of success","A woman of virtue","Silence is golden","Blood is thicker than water"]', 0, 'hard'),
('Proverbs & Culture', 'Which traditional Yoruba game involves throwing cowry shells?', '["Ayo Olopon","Sango","Ori Risa","Ludo"]', 0, 'medium'),
('Proverbs & Culture', '"Akara" is made from which main ingredient?', '["Black-eyed peas","Maize","Rice","Sorghum"]', 0, 'easy'),
('Proverbs & Culture', 'The Sango festival celebrates which Yoruba deity?', '["God of thunder and lightning","God of iron","God of the sea","God of smallpox"]', 0, 'easy'),
('Proverbs & Culture', 'Which ceremony do Igbo women perform when they return to their natal home for a visit?', '["Ime Ego","Isi Agu","Igba Nkwu","Ọmụgọ"]', 3, 'hard'),
('Proverbs & Culture', '"Suya" is best described as?', '["Spiced grilled meat","Fried bean cake","Fried yam","Meat stew"]', 0, 'easy'),
('Proverbs & Culture', 'In Igbo cosmology, "Chi" refers to?', '["Personal guardian spirit","God of thunder","Water deity","Ancestral spirit"]', 0, 'medium'),
('Proverbs & Culture', 'The Lebo masquerade is a female masquerade of which group?', '["Ibibio/Annang","Yoruba","Hausa","Tiv"]', 0, 'hard'),
('Proverbs & Culture', '"Egusi" is a soup made from the seeds of which plant?', '["Melon","Pumpkin","Watermelon","Bitter Leaf"]', 0, 'easy'),
('Proverbs & Culture', 'Kano is famous for which ancient industry that has existed for centuries?', '["Leather tanning","Gold trading","Textile dyeing","Blacksmithing"]', 2, 'medium'),
('Proverbs & Culture', 'The Yoruba concept "Ori" refers to?', '["Personal destiny/head spirit","Elder","The sky god","A type of crown"]', 0, 'medium'),
('Proverbs & Culture', 'Which festival do the Kalabari people of Rivers State celebrate?', '["Owu Water Festival","Okorodun Festival","Ikoro Festival","Ebiripo Festival"]', 0, 'hard'),
('Proverbs & Culture', '"Àṣà" in Yoruba means?', '["Culture/tradition","Food","Dance","Song"]', 0, 'medium'),
('Proverbs & Culture', 'The Ikenga is a personal shrine object of which group?', '["Igbo","Yoruba","Efik","Hausa"]', 0, 'medium'),
('Proverbs & Culture', 'Fattening rooms (Nkuho) for brides are a tradition of which ethnic group?', '["Efik/Ibibio","Igbo","Yoruba","Tiv"]', 0, 'hard'),
('Proverbs & Culture', '"Ofe Onugbu" is a popular Igbo soup made with which vegetable?', '["Bitter leaf","Ugwu","Okra","Waterleaf"]', 0, 'easy'),
('Proverbs & Culture', 'Which Nigerian city is famous for its centuries-old indigo dye pits?', '["Kano","Zaria","Kaduna","Sokoto"]', 0, 'medium'),
('Proverbs & Culture', '"Gele" is a traditional Yoruba?', '["Head tie","Wrapper","Blouse","Necklace"]', 0, 'easy'),
('Proverbs & Culture', 'The Hausa concept of "Hankali" means?', '["Wisdom/patience","Bravery","Wealth","Generosity"]', 0, 'medium'),
('Proverbs & Culture', 'Which Nigerian state is the home of the Tiv ethnic group?', '["Benue","Taraba","Nasarawa","Plateau"]', 0, 'medium'),
('Proverbs & Culture', '"Okpa" is a popular food from which Nigerian geo-political zone?', '["South-East","South-West","North-East","North-West"]', 0, 'medium'),
('Proverbs & Culture', 'The Owambe party culture is most closely associated with which group?', '["Yoruba","Igbo","Hausa","Efik"]', 0, 'easy');
