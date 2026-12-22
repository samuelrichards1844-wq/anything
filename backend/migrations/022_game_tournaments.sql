-- Games lobby (screen 35): tournaments, how many are playing each game, and this month's leaders.
-- Games are for points, never wallet money. A tournament runs for a set window: every finished game
-- of its type in the community between at least two entrants scores 3 points for a win and 1 for
-- second place. When it ends the leader wins the prize points (tournaments_finish_due, run by cron).

CREATE TABLE IF NOT EXISTS game_tournaments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  game_type_id  text NOT NULL REFERENCES game_types(id),
  title         text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 60),
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  max_players   int NOT NULL DEFAULT 64 CHECK (max_players BETWEEN 2 AND 256),
  prize_points  int NOT NULL DEFAULT 0 CHECK (prize_points BETWEEN 0 AND 10000),
  status        text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'finished', 'cancelled')),
  winner_id     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS game_tournaments_comm_idx ON game_tournaments (community_id, status, starts_at);

CREATE TABLE IF NOT EXISTS game_tournament_players (
  tournament_id uuid NOT NULL REFERENCES game_tournaments(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at     timestamptz NOT NULL DEFAULT now(),
  final_points  int,
  final_rank    int,
  PRIMARY KEY (tournament_id, user_id)
);

ALTER TABLE game_tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_tournament_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON game_tournaments, game_tournament_players FROM celeray_authenticated, celeray_anon;
GRANT SELECT ON game_tournaments, game_tournament_players TO celeray_authenticated;
DROP POLICY IF EXISTS community_read ON game_tournaments;
CREATE POLICY community_read ON game_tournaments FOR SELECT TO celeray_authenticated USING (community_id = my_community_id());
DROP POLICY IF EXISTS community_read ON game_tournament_players;
CREATE POLICY community_read ON game_tournament_players FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM game_tournaments t WHERE t.id = tournament_id AND t.community_id = my_community_id()));

-- Points from finished games: 3 for a win, 1 for second, in games with at least two of p_players.
CREATE OR REPLACE FUNCTION game_points(p_community uuid, p_game text, p_from timestamptz, p_to timestamptz, p_players uuid[] DEFAULT NULL)
RETURNS TABLE (user_id uuid, points int, wins int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH games AS (
    SELECT c.id FROM game_challenges c
     WHERE c.community_id = p_community AND c.status = 'completed'
       AND (p_game IS NULL OR c.game_type_id = p_game)
       AND c.ended_at >= p_from AND c.ended_at < p_to
       AND (p_players IS NULL OR (SELECT count(*) FROM game_challenge_players gp
                                   WHERE gp.challenge_id = c.id AND gp.user_id = ANY(p_players)) >= 2)
  )
  SELECT gp.user_id,
         sum(CASE gp.final_rank WHEN 1 THEN 3 WHEN 2 THEN 1 ELSE 0 END)::int,
         count(*) FILTER (WHERE gp.final_rank = 1)::int
    FROM game_challenge_players gp JOIN games g ON g.id = gp.challenge_id
   WHERE p_players IS NULL OR gp.user_id = ANY(p_players)
   GROUP BY gp.user_id
$$;

CREATE OR REPLACE FUNCTION tournament_standings(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t game_tournaments%ROWTYPE; v_players uuid[];
BEGIN
  SELECT * INTO t FROM game_tournaments WHERE id = p_id;
  IF NOT FOUND OR (auth.uid() IS NOT NULL AND t.community_id IS DISTINCT FROM my_community_id()) THEN
    RETURN money_error('Tournament not found');
  END IF;
  SELECT array_agg(user_id) INTO v_players FROM game_tournament_players WHERE tournament_id = t.id;
  RETURN jsonb_build_object('success', true, 'standings', coalesce((
    SELECT jsonb_agg(jsonb_build_object('user_id', tp.user_id, 'username', p.username, 'full_name', p.full_name,
             'points', coalesce(s.points, 0), 'wins', coalesce(s.wins, 0))
             ORDER BY coalesce(s.points, 0) DESC, coalesce(s.wins, 0) DESC, tp.joined_at)
      FROM game_tournament_players tp JOIN profiles p ON p.id = tp.user_id
      LEFT JOIN game_points(t.community_id, t.game_type_id, t.starts_at, least(t.ends_at, now()), v_players) s ON s.user_id = tp.user_id
     WHERE tp.tournament_id = t.id), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION tournament_create(p_game text, p_title text, p_starts_at timestamptz, p_hours int,
  p_max_players int DEFAULT 64, p_prize_points int DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid; m record; v_game text;
BEGIN
  IF v_comm IS NULL OR community_staff_role(v_me, v_comm) IS NULL THEN RETURN money_error('Only admins and moderators can run tournaments'); END IF;
  SELECT name INTO v_game FROM game_types WHERE id = p_game AND is_active;
  IF v_game IS NULL THEN RETURN money_error('Pick a game'); END IF;
  IF p_starts_at IS NULL OR p_starts_at < now() - interval '5 minutes' THEN RETURN money_error('Pick a start time in the future'); END IF;
  IF coalesce(p_hours, 0) NOT BETWEEN 1 AND 168 THEN RETURN money_error('A tournament runs between 1 hour and 7 days'); END IF;
  IF coalesce(p_prize_points, 0) NOT BETWEEN 0 AND 10000 THEN RETURN money_error('The prize is up to 10,000 points'); END IF;
  IF coalesce(p_max_players, 64) NOT BETWEEN 2 AND 256 THEN RETURN money_error('Between 2 and 256 players'); END IF;
  INSERT INTO game_tournaments (community_id, game_type_id, title, starts_at, ends_at, max_players, prize_points, created_by)
    VALUES (v_comm, p_game, left(btrim(coalesce(nullif(p_title, ''), v_game || ' night')), 60), p_starts_at,
            p_starts_at + make_interval(hours => p_hours), coalesce(p_max_players, 64), coalesce(p_prize_points, 0), v_me)
    RETURNING id INTO v_id;
  FOR m IN SELECT user_id FROM community_members WHERE community_id = v_comm AND user_id <> v_me LOOP
    PERFORM notify(m.user_id, 'Tournament: ' || left(btrim(coalesce(nullif(p_title, ''), v_game || ' night')), 60),
      to_char(p_starts_at AT TIME ZONE 'Africa/Lagos', 'FMDy DD Mon, FMHH12:MIam') ||
      CASE WHEN p_prize_points > 0 THEN ' · winner gets ' || p_prize_points || ' points' ELSE '' END || '. Join in Games.',
      'community', '/community/games');
  END LOOP;
  RETURN jsonb_build_object('success', true, 'tournament_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION tournament_join(p_id uuid, p_join boolean DEFAULT true) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); t game_tournaments%ROWTYPE; v_n int;
BEGIN
  SELECT * INTO t FROM game_tournaments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR t.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Tournament not found'); END IF;
  IF t.status <> 'scheduled' OR t.ends_at <= now() THEN RETURN money_error('This tournament is over'); END IF;
  IF NOT p_join THEN
    IF t.starts_at <= now() THEN RETURN money_error('It has started. You can''t leave now.'); END IF;
    DELETE FROM game_tournament_players WHERE tournament_id = t.id AND user_id = v_me;
  ELSE
    SELECT count(*) INTO v_n FROM game_tournament_players WHERE tournament_id = t.id;
    IF v_n >= t.max_players AND NOT EXISTS (SELECT 1 FROM game_tournament_players WHERE tournament_id = t.id AND user_id = v_me) THEN
      RETURN money_error('This tournament is full');
    END IF;
    INSERT INTO game_tournament_players (tournament_id, user_id) VALUES (t.id, v_me) ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('success', true, 'players', (SELECT count(*) FROM game_tournament_players WHERE tournament_id = t.id));
END $$;

CREATE OR REPLACE FUNCTION tournament_cancel(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); t game_tournaments%ROWTYPE;
BEGIN
  SELECT * INTO t FROM game_tournaments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR t.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Tournament not found'); END IF;
  IF community_staff_role(v_me, t.community_id) IS NULL THEN RETURN money_error('Only admins and moderators can cancel it'); END IF;
  IF t.status <> 'scheduled' THEN RETURN money_error('It has already finished'); END IF;
  UPDATE game_tournaments SET status = 'cancelled', finished_at = now() WHERE id = t.id;
  RETURN jsonb_build_object('success', true);
END $$;

-- Lobby in one call: the next or current tournament, players per game right now, this month's leaders.
CREATE OR REPLACE FUNCTION games_lobby() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); t game_tournaments%ROWTYPE;
        v_month timestamptz := date_trunc('month', now() AT TIME ZONE 'Africa/Lagos') AT TIME ZONE 'Africa/Lagos';
        v_board jsonb; v_mine jsonb;
BEGIN
  IF v_comm IS NULL THEN RETURN money_error('Join a community to play'); END IF;
  SELECT * INTO t FROM game_tournaments
   WHERE community_id = v_comm AND status = 'scheduled' AND ends_at > now()
   ORDER BY starts_at LIMIT 1;

  WITH pts AS (
    SELECT s.user_id, s.points, rank() OVER (ORDER BY s.points DESC) AS rnk
      FROM game_points(v_comm, NULL, v_month, now() + interval '1 second') s
     WHERE s.points > 0
  )
  SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('rank', rnk, 'user_id', p.id, 'username', p.username, 'full_name', p.full_name, 'points', pts.points) ORDER BY rnk, p.username)
                     FROM (SELECT * FROM pts ORDER BY rnk LIMIT 3) pts JOIN profiles p ON p.id = pts.user_id), '[]'::jsonb),
         (SELECT jsonb_build_object('rank', rnk, 'points', points) FROM pts WHERE user_id = v_me)
    INTO v_board, v_mine;

  RETURN jsonb_build_object('success', true,
    'can_run', community_staff_role(v_me, v_comm) IS NOT NULL,
    'tournament', CASE WHEN t.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', t.id, 'title', t.title, 'game_type_id', t.game_type_id, 'starts_at', t.starts_at, 'ends_at', t.ends_at,
      'max_players', t.max_players, 'prize_points', t.prize_points, 'live', t.starts_at <= now(),
      'players', (SELECT count(*) FROM game_tournament_players WHERE tournament_id = t.id),
      'joined', EXISTS (SELECT 1 FROM game_tournament_players WHERE tournament_id = t.id AND user_id = v_me)) END,
    'playing', coalesce((SELECT jsonb_object_agg(game_type_id, n) FROM (
        SELECT c.game_type_id, count(DISTINCT gp.user_id) AS n
          FROM game_challenges c JOIN game_challenge_players gp ON gp.challenge_id = c.id
         WHERE c.community_id = v_comm AND c.status IN ('open', 'locked', 'in_progress')
         GROUP BY c.game_type_id) x), '{}'::jsonb),
    'leaders', v_board,
    'me', v_mine);
END $$;

-- Cron: close tournaments that have ended, rank them and pay the prize in points.
CREATE OR REPLACE FUNCTION tournaments_finish_due() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t game_tournaments%ROWTYPE; s jsonb; e jsonb; i int; v_done int := 0; v_winner uuid;
BEGIN
  FOR t IN SELECT * FROM game_tournaments WHERE status = 'scheduled' AND ends_at <= now() FOR UPDATE SKIP LOCKED LOOP
    s := tournament_standings(t.id) -> 'standings';
    v_winner := NULL; i := 0;
    FOR e IN SELECT * FROM jsonb_array_elements(coalesce(s, '[]'::jsonb)) LOOP
      i := i + 1;
      UPDATE game_tournament_players SET final_points = (e->>'points')::int, final_rank = i
       WHERE tournament_id = t.id AND user_id = (e->>'user_id')::uuid;
      IF i = 1 AND (e->>'points')::int > 0 THEN v_winner := (e->>'user_id')::uuid; END IF;
    END LOOP;
    UPDATE game_tournaments SET status = 'finished', finished_at = now(), winner_id = v_winner WHERE id = t.id;
    IF v_winner IS NOT NULL THEN
      IF t.prize_points > 0 THEN
        UPDATE profiles SET cely_balance = coalesce(cely_balance, 0) + t.prize_points WHERE id = v_winner;
      END IF;
      PERFORM notify(v_winner, 'You won ' || t.title || '!',
        CASE WHEN t.prize_points > 0 THEN t.prize_points || ' points are yours.' ELSE 'Top of the table. Well played.' END,
        'community', '/community/games');
    END IF;
    v_done := v_done + 1;
  END LOOP;
  RETURN jsonb_build_object('success', true, 'finished', v_done);
END $$;

DROP TRIGGER IF EXISTS game_tournament_players_change_feed ON game_tournament_players;
CREATE TRIGGER game_tournament_players_change_feed AFTER INSERT OR UPDATE OR DELETE ON game_tournament_players
  FOR EACH ROW EXECUTE FUNCTION log_change('tournament_id', 'user_id');

REVOKE ALL ON FUNCTION game_points(uuid, text, timestamptz, timestamptz, uuid[]), tournament_standings(uuid),
  tournament_create(text, text, timestamptz, int, int, int), tournament_join(uuid, boolean), tournament_cancel(uuid),
  games_lobby(), tournaments_finish_due() FROM PUBLIC, celeray_anon;
REVOKE ALL ON FUNCTION game_points(uuid, text, timestamptz, timestamptz, uuid[]), tournaments_finish_due() FROM celeray_authenticated;
GRANT EXECUTE ON FUNCTION tournament_standings(uuid), tournament_create(text, text, timestamptz, int, int, int),
  tournament_join(uuid, boolean), tournament_cancel(uuid), games_lobby() TO celeray_authenticated;
GRANT EXECUTE ON FUNCTION tournaments_finish_due() TO celeray_service;
