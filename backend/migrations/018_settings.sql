-- Settings screen (45): quiet hours, who can message me, and the columns members may change for them.
-- Who sees my birthday lives on users (PUT /me/privacy); devices and data download are backend routes.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS quiet_hours_start smallint CHECK (quiet_hours_start BETWEEN 0 AND 23);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS quiet_hours_end   smallint CHECK (quiet_hours_end BETWEEN 0 AND 23);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS message_privacy   text NOT NULL DEFAULT 'everyone'
  CHECK (message_privacy IN ('everyone', 'community', 'nobody'));
GRANT UPDATE (quiet_hours_start, quiet_hours_end, message_privacy) ON profiles TO celeray_authenticated;

-- May the caller start or continue a personal chat with p_to? Existing conversations always continue
-- for the person who was messaged first, so a reply is never blocked.
CREATE OR REPLACE FUNCTION can_message(p_to uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := auth.uid(); v_rule text;
BEGIN
  IF v_me IS NULL THEN RETURN false; END IF;
  IF v_me = p_to OR is_platform_admin() THEN RETURN true; END IF;
  SELECT message_privacy INTO v_rule FROM profiles WHERE id = p_to AND deleted_at IS NULL;
  IF v_rule IS NULL THEN RETURN false; END IF;
  IF v_rule = 'everyone' THEN RETURN true; END IF;
  -- They wrote to me first: I can always answer.
  IF EXISTS (SELECT 1 FROM direct_messages WHERE sender_id = p_to AND receiver_id = v_me) THEN RETURN true; END IF;
  IF v_rule = 'community' THEN
    RETURN EXISTS (SELECT 1 FROM profiles a JOIN profiles b ON a.community_id = b.community_id
                    WHERE a.id = v_me AND b.id = p_to AND a.community_id IS NOT NULL);
  END IF;
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION can_message(uuid) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION can_message(uuid) TO celeray_authenticated;

ALTER POLICY sender_post ON direct_messages
  WITH CHECK (sender_id = auth.uid() AND can_message(receiver_id)
              AND type IN ('text', 'voice', 'image', 'document', 'poll', 'event'));
