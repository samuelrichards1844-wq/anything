-- Invite and earn (screen 48). Every member has a personal code (CHIDI-7Q2K). A new member enters
-- it, or arrives through the invite link, within 14 days of signing up; when they reach Level 1
-- (is_verified) the inviter earns invite_reward_points(), once per invitee. Points only.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS invite_code text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_invite_code_key ON profiles (invite_code);

CREATE TABLE IF NOT EXISTS invite_rewards (
  invitee_id  uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  inviter_id  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  points      int NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS invite_rewards_inviter_idx ON invite_rewards (inviter_id);
ALTER TABLE invite_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON invite_rewards FROM celeray_authenticated, celeray_anon;

CREATE OR REPLACE FUNCTION invite_reward_points() RETURNS int LANGUAGE sql IMMUTABLE AS $$ SELECT 300 $$;

-- The caller's code, made the first time it's asked for.
CREATE OR REPLACE FUNCTION invite_code_mine() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_code text; v_stem text; v_alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; i int;
BEGIN
  SELECT invite_code INTO v_code FROM profiles WHERE id = v_me;
  IF v_code IS NOT NULL THEN RETURN v_code; END IF;
  SELECT left(upper(regexp_replace(coalesce(nullif(split_part(full_name, ' ', 1), ''), username, 'CELE'), '[^A-Za-z]', '', 'g')), 8)
    INTO v_stem FROM profiles WHERE id = v_me;
  IF coalesce(v_stem, '') = '' THEN v_stem := 'CELE'; END IF;
  LOOP
    v_code := v_stem || '-';
    FOR i IN 1..4 LOOP v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1); END LOOP;
    BEGIN
      UPDATE profiles SET invite_code = v_code WHERE id = v_me;
      RETURN v_code;
    EXCEPTION WHEN unique_violation THEN -- try another
    END;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION invite_claim(p_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; v_inviter profiles%ROWTYPE;
BEGIN
  SELECT * INTO p FROM profiles WHERE id = v_me FOR UPDATE;
  IF p.referred_by IS NOT NULL THEN RETURN money_error('You''ve already used an invite code'); END IF;
  IF p.created_at < now() - interval '14 days' THEN RETURN money_error('Invite codes are for new members, within 14 days of joining'); END IF;
  SELECT * INTO v_inviter FROM profiles WHERE invite_code = upper(btrim(p_code));
  IF NOT FOUND THEN RETURN money_error('That invite code isn''t right'); END IF;
  IF v_inviter.id = v_me THEN RETURN money_error('That''s your own code'); END IF;
  UPDATE profiles SET referred_by = v_inviter.id WHERE id = v_me;
  PERFORM notify(v_inviter.id, coalesce(p.full_name, 'Someone') || ' joined with your invite',
    'You''ll earn ' || invite_reward_points() || ' points when they reach Level 1.', 'system', '/profile/invite');
  RETURN jsonb_build_object('success', true, 'inviter', coalesce(v_inviter.username, v_inviter.full_name));
END $$;

-- Pays the inviter when the invitee is verified.
CREATE OR REPLACE FUNCTION invite_reward_on_verify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_pts int := invite_reward_points(); v_new int;
BEGIN
  IF NEW.is_verified AND NOT coalesce(OLD.is_verified, false) AND NEW.referred_by IS NOT NULL
     AND EXISTS (SELECT 1 FROM profiles WHERE id = NEW.referred_by) THEN
    INSERT INTO invite_rewards (invitee_id, inviter_id, points) VALUES (NEW.id, NEW.referred_by, v_pts)
      ON CONFLICT (invitee_id) DO NOTHING;
    GET DIAGNOSTICS v_new = ROW_COUNT;
    IF v_new = 1 THEN
      UPDATE profiles SET cely_balance = coalesce(cely_balance, 0) + v_pts WHERE id = NEW.referred_by;
      PERFORM notify(NEW.referred_by, '+' || v_pts || ' points',
        coalesce(NEW.full_name, 'Your friend') || ' reached Level 1. Thanks for bringing them in.', 'system', '/profile/invite');
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_invite_reward ON profiles;
CREATE TRIGGER profiles_invite_reward AFTER UPDATE OF is_verified ON profiles
  FOR EACH ROW EXECUTE FUNCTION invite_reward_on_verify();

CREATE OR REPLACE FUNCTION invite_summary() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user();
BEGIN
  RETURN jsonb_build_object('success', true,
    'code', invite_code_mine(),
    'reward', invite_reward_points(),
    'can_claim', (SELECT referred_by IS NULL AND created_at >= now() - interval '14 days' FROM profiles WHERE id = v_me),
    'invited', (SELECT count(*) FROM profiles WHERE referred_by = v_me),
    'verified', (SELECT count(*) FROM invite_rewards WHERE inviter_id = v_me),
    'points', (SELECT coalesce(sum(points), 0) FROM invite_rewards WHERE inviter_id = v_me),
    'invites', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'full_name', p.full_name, 'avatar_url', p.avatar_url,
               'done', r.invitee_id IS NOT NULL, 'points', r.points) ORDER BY p.created_at DESC)
        FROM profiles p LEFT JOIN invite_rewards r ON r.invitee_id = p.id
       WHERE p.referred_by = v_me), '[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION invite_code_mine(), invite_claim(text), invite_summary(), invite_reward_on_verify() FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION invite_code_mine(), invite_claim(text), invite_summary() TO celeray_authenticated;
