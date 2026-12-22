-- Verified badge (screen 53). A community admin applies; a Celeray admin approves or declines.
-- The badge is sub_communities.verified_at; anyone can see it next to the community's name.

ALTER TABLE sub_communities ADD COLUMN IF NOT EXISTS verified_at timestamptz;
GRANT SELECT (verified_at) ON sub_communities TO celeray_authenticated, celeray_anon;

CREATE TABLE IF NOT EXISTS community_verification_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  requested_by  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  note          text NOT NULL CHECK (char_length(btrim(note)) BETWEEN 10 AND 600),
  contact       text CHECK (contact IS NULL OR char_length(contact) <= 120),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  reason        text,
  reviewed_by   uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  reviewed_at   timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS community_verification_one_pending ON community_verification_requests (community_id) WHERE status = 'pending';
ALTER TABLE community_verification_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON community_verification_requests FROM celeray_authenticated, celeray_anon;

CREATE OR REPLACE FUNCTION community_verification_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); r community_verification_requests%ROWTYPE;
BEGIN
  IF v_comm IS NULL THEN RETURN money_error('Join a community first'); END IF;
  SELECT * INTO r FROM community_verification_requests WHERE community_id = v_comm ORDER BY created_at DESC LIMIT 1;
  RETURN jsonb_build_object('success', true,
    'verified', (SELECT verified_at IS NOT NULL FROM sub_communities WHERE id = v_comm),
    'verified_at', (SELECT verified_at FROM sub_communities WHERE id = v_comm),
    'can_apply', community_staff_role(v_me, v_comm) = 'admin',
    'request', CASE WHEN r.id IS NULL THEN NULL ELSE jsonb_build_object('status', r.status, 'reason', r.reason, 'created_at', r.created_at) END);
END $$;

CREATE OR REPLACE FUNCTION community_verification_apply(p_note text, p_contact text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_name text;
BEGIN
  IF v_comm IS NULL OR community_staff_role(v_me, v_comm) IS DISTINCT FROM 'admin' THEN RETURN money_error('Only the community admin can apply'); END IF;
  IF (SELECT verified_at FROM sub_communities WHERE id = v_comm) IS NOT NULL THEN RETURN money_error('Your community is already verified'); END IF;
  IF EXISTS (SELECT 1 FROM community_verification_requests WHERE community_id = v_comm AND status = 'pending') THEN
    RETURN money_error('Your application is with our support team');
  END IF;
  IF char_length(btrim(coalesce(p_note, ''))) < 10 THEN RETURN money_error('Tell us a little about your community (10 letters or more)'); END IF;
  INSERT INTO community_verification_requests (community_id, requested_by, note, contact)
    VALUES (v_comm, v_me, left(btrim(p_note), 600), nullif(left(btrim(coalesce(p_contact, '')), 120), ''));
  SELECT name INTO v_name FROM sub_communities WHERE id = v_comm;
  PERFORM notify(id, 'Verification request · ' || v_name, left(btrim(p_note), 120), 'system', '/admin/communities')
    FROM profiles WHERE is_admin;
  RETURN jsonb_build_object('success', true);
END $$;

-- Celeray admins.
CREATE OR REPLACE FUNCTION admin_community_verifications() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM require_user();
  IF NOT is_platform_admin() THEN RETURN money_error('Admins only'); END IF;
  RETURN jsonb_build_object('success', true, 'requests', coalesce((
    SELECT jsonb_agg(jsonb_build_object('id', r.id, 'community_id', c.id, 'community', c.name, 'type', c.type, 'members', c.member_count,
             'note', r.note, 'contact', r.contact, 'created_at', r.created_at,
             'by', (SELECT coalesce('@' || username, full_name) FROM profiles WHERE id = r.requested_by)) ORDER BY r.created_at)
      FROM community_verification_requests r JOIN sub_communities c ON c.id = r.community_id WHERE r.status = 'pending'), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION admin_community_verify(p_request uuid, p_approve boolean, p_reason text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); r community_verification_requests%ROWTYPE;
BEGIN
  IF NOT is_platform_admin() THEN RETURN money_error('Admins only'); END IF;
  SELECT * INTO r FROM community_verification_requests WHERE id = p_request FOR UPDATE;
  IF NOT FOUND OR r.status <> 'pending' THEN RETURN money_error('Request not found'); END IF;
  IF NOT p_approve AND char_length(btrim(coalesce(p_reason, ''))) < 3 THEN RETURN money_error('Say why, so they can fix it'); END IF;
  UPDATE community_verification_requests SET status = CASE WHEN p_approve THEN 'approved' ELSE 'declined' END,
    reason = nullif(btrim(coalesce(p_reason, '')), ''), reviewed_by = v_me, reviewed_at = now() WHERE id = r.id;
  IF p_approve THEN UPDATE sub_communities SET verified_at = now() WHERE id = r.community_id; END IF;
  IF r.requested_by IS NOT NULL THEN
    PERFORM notify(r.requested_by, CASE WHEN p_approve THEN 'Your community is verified' ELSE 'Verification not approved yet' END,
      CASE WHEN p_approve THEN 'The verified badge now shows next to your community''s name.' ELSE btrim(p_reason) END,
      'system', '/community/settings');
  END IF;
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION admin_community_unverify(p_community uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM require_user();
  IF NOT is_platform_admin() THEN RETURN money_error('Admins only'); END IF;
  UPDATE sub_communities SET verified_at = NULL WHERE id = p_community;
  RETURN jsonb_build_object('success', true);
END $$;

REVOKE ALL ON FUNCTION community_verification_status(), community_verification_apply(text, text), admin_community_verifications(),
  admin_community_verify(uuid, boolean, text), admin_community_unverify(uuid) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION community_verification_status(), community_verification_apply(text, text), admin_community_verifications(),
  admin_community_verify(uuid, boolean, text), admin_community_unverify(uuid) TO celeray_authenticated;
