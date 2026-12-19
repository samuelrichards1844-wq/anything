-- Live updates (replaces Supabase Realtime). Triggers record which rows changed; the
-- browser polls /db/changes and the backend re-reads those rows as the caller, so
-- row-level security and private-column masking still apply. Rows only, never values.
CREATE TABLE change_log (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text NOT NULL,
  op         text NOT NULL CHECK (op IN ('INSERT', 'UPDATE', 'DELETE')),
  pk         jsonb NOT NULL,
  -- For deletes only: the columns live pages filter on (ids, never content).
  old_keys   jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX change_log_created_idx ON change_log (created_at);
ALTER TABLE change_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON change_log FROM celeray_anon, celeray_authenticated;

CREATE OR REPLACE FUNCTION log_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  r jsonb := to_jsonb(coalesce(NEW, OLD));
  pk_cols text[] := TG_ARGV;
  pk jsonb := '{}';
  c text;
BEGIN
  FOREACH c IN ARRAY pk_cols LOOP pk := pk || jsonb_build_object(c, r->c); END LOOP;
  INSERT INTO change_log (table_name, op, pk, old_keys)
  VALUES (TG_TABLE_NAME, TG_OP, pk,
          CASE WHEN TG_OP = 'DELETE' THEN jsonb_strip_nulls(jsonb_build_object(
            'id', r->'id', 'user_id', r->'user_id', 'message_id', r->'message_id', 'channel_id', r->'channel_id',
            'community_id', r->'community_id', 'challenge_id', r->'challenge_id',
            'sender_id', r->'sender_id', 'receiver_id', r->'receiver_id')) END);
  RETURN NULL;
END $$;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT * FROM (VALUES
    ('community_messages', ARRAY['id']), ('direct_messages', ARRAY['id']), ('message_reactions', ARRAY['id']),
    ('poll_votes', ARRAY['message_id', 'user_id']), ('notifications', ARRAY['id']), ('profiles', ARRAY['id']),
    ('transactions', ARRAY['id']), ('birthday_progress', ARRAY['id']), ('game_challenges', ARRAY['id']),
    ('game_events', ARRAY['id']), ('game_challenge_players', ARRAY['challenge_id', 'user_id'])
  ) AS x(name, pk) LOOP
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION log_change(%s)',
      t.name || '_change_feed', t.name, (SELECT string_agg(quote_literal(c), ', ') FROM unnest(t.pk) c));
  END LOOP;
END $$;
