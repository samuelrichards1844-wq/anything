-- New celebration (screen 33). Admins turn on a kind of celebration beyond birthdays (weddings,
-- new babies, graduations, anniversaries or a custom one). Each shows as a tab in Celebrations.
-- "Members add their own": any member starts one for themselves; "Admins add them": only staff
-- start one, for any member. A community gift per person is paid from the community wallet only
-- after the same votes as a withdrawal, straight to the person celebrated.

CREATE TABLE IF NOT EXISTS celebration_types (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id    uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('wedding', 'new_baby', 'graduation', 'anniversary', 'celebration')),
  name            text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 40),
  who_adds        text NOT NULL DEFAULT 'members' CHECK (who_adds IN ('members', 'admins')),
  gifts           text[] NOT NULL DEFAULT ARRAY['cash'] CHECK (gifts <@ ARRAY['cash', 'gift_cards', 'airtime'] AND cardinality(gifts) >= 1),
  community_gift  numeric NOT NULL DEFAULT 0 CHECK (community_gift = 0 OR community_gift >= 100),
  active          boolean NOT NULL DEFAULT true,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
-- One of each built-in kind per community; custom ones ('celebration') can repeat.
CREATE UNIQUE INDEX IF NOT EXISTS celebration_types_kind_key ON celebration_types (community_id, kind) WHERE kind <> 'celebration';
ALTER TABLE celebration_types ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON celebration_types FROM celeray_authenticated, celeray_anon;
GRANT SELECT ON celebration_types TO celeray_authenticated;
DROP POLICY IF EXISTS community_read ON celebration_types;
CREATE POLICY community_read ON celebration_types FOR SELECT TO celeray_authenticated USING (community_id = my_community_id());

ALTER TABLE community_collections ADD COLUMN IF NOT EXISTS celebration_type_id uuid REFERENCES celebration_types(id) ON DELETE SET NULL;
ALTER TABLE community_withdrawals ADD COLUMN IF NOT EXISTS pay_to uuid REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE community_withdrawals ADD COLUMN IF NOT EXISTS collection_id uuid REFERENCES community_collections(id) ON DELETE SET NULL;

-- An approved gift withdrawal pays the person celebrated, not the admin who asked.
CREATE OR REPLACE FUNCTION pg_temp.replace_in_function(p_sig text, p_old text, p_new text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(p_sig::regprocedure);
BEGIN
  IF position(p_new IN d) > 0 THEN RETURN; END IF;
  IF position(p_old IN d) = 0 THEN RAISE EXCEPTION 'replace_in_function: text not found in %', p_sig; END IF;
  EXECUTE replace(d, p_old, p_new);
END $$;
SELECT pg_temp.replace_in_function('community_withdrawal_vote(uuid, boolean)',
  'jsonb_build_object(''account'', ''user:'' || w.requested_by || '':available'', ''amount'', w.amount)));',
  'jsonb_build_object(''account'', ''user:'' || coalesce(w.pay_to, w.requested_by) || '':available'', ''amount'', w.amount)));');
SELECT pg_temp.replace_in_function('community_withdrawal_vote(uuid, boolean)',
  'PERFORM log_txn(w.requested_by, ''community_withdrawal'', w.amount,',
  'PERFORM log_txn(coalesce(w.pay_to, w.requested_by), CASE WHEN w.pay_to IS NULL THEN ''community_withdrawal'' ELSE ''gift_received'' END, w.amount,');
SELECT pg_temp.replace_in_function('community_withdrawal_vote(uuid, boolean)',
  'PERFORM notify(w.requested_by, ''Withdrawal approved · '' || fmt_naira(w.amount), ''It''''s in your wallet for "'' || w.purpose || ''"'',',
  'PERFORM notify(coalesce(w.pay_to, w.requested_by), CASE WHEN w.pay_to IS NULL THEN ''Withdrawal approved · '' ELSE ''A gift from your community · '' END || fmt_naira(w.amount), ''It''''s in your wallet for "'' || w.purpose || ''"'',');

CREATE OR REPLACE FUNCTION celebration_type_save(p_kind text, p_name text, p_who_adds text, p_gifts text[],
  p_community_gift numeric DEFAULT 0, p_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid;
BEGIN
  IF v_comm IS NULL OR community_staff_role(v_me, v_comm) IS NULL THEN RETURN money_error('Only admins and moderators can set up celebrations'); END IF;
  IF p_kind NOT IN ('wedding', 'new_baby', 'graduation', 'anniversary', 'celebration') THEN RETURN money_error('Pick what you''re celebrating'); END IF;
  IF char_length(btrim(coalesce(p_name, ''))) NOT BETWEEN 2 AND 40 THEN RETURN money_error('Give it a name (2–40 letters)'); END IF;
  IF p_who_adds NOT IN ('members', 'admins') THEN RETURN money_error('Pick who gets celebrated'); END IF;
  IF coalesce(cardinality(p_gifts), 0) = 0 OR NOT (p_gifts <@ ARRAY['cash', 'gift_cards', 'airtime']) THEN RETURN money_error('Pick at least one kind of gift'); END IF;
  IF coalesce(p_community_gift, 0) <> 0 AND (p_community_gift < 100 OR p_community_gift > 1000000) THEN
    RETURN money_error('A community gift is ₦100 to ₦1,000,000, or leave it at ₦0');
  END IF;
  IF p_id IS NOT NULL THEN
    UPDATE celebration_types SET name = btrim(p_name), who_adds = p_who_adds, gifts = p_gifts, community_gift = coalesce(p_community_gift, 0), active = true
     WHERE id = p_id AND community_id = v_comm RETURNING id INTO v_id;
    IF v_id IS NULL THEN RETURN money_error('Celebration not found'); END IF;
  ELSE
    IF p_kind <> 'celebration' AND EXISTS (SELECT 1 FROM celebration_types WHERE community_id = v_comm AND kind = p_kind) THEN
      UPDATE celebration_types SET name = btrim(p_name), who_adds = p_who_adds, gifts = p_gifts, community_gift = coalesce(p_community_gift, 0), active = true
       WHERE community_id = v_comm AND kind = p_kind RETURNING id INTO v_id;
    ELSE
      INSERT INTO celebration_types (community_id, kind, name, who_adds, gifts, community_gift, created_by)
        VALUES (v_comm, p_kind, btrim(p_name), p_who_adds, p_gifts, coalesce(p_community_gift, 0), v_me) RETURNING id INTO v_id;
    END IF;
  END IF;
  RETURN jsonb_build_object('success', true, 'type_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION celebration_type_off(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id();
BEGIN
  IF v_comm IS NULL OR community_staff_role(v_me, v_comm) IS NULL THEN RETURN money_error('Only admins and moderators can change celebrations'); END IF;
  UPDATE celebration_types SET active = false WHERE id = p_id AND community_id = v_comm;
  IF NOT FOUND THEN RETURN money_error('Celebration not found'); END IF;
  RETURN jsonb_build_object('success', true);
END $$;

-- Start an occasion under a type: "Ada & Tunde's wedding".
CREATE OR REPLACE FUNCTION celebration_start(p_type uuid, p_title text, p_beneficiary uuid DEFAULT NULL,
  p_closes_on date DEFAULT NULL, p_description text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); t celebration_types%ROWTYPE;
        v_staff boolean; v_for uuid; v_who text; v_id uuid; v_requester uuid; v_need int; v_bal numeric; v_gift text := 'none';
BEGIN
  SELECT * INTO t FROM celebration_types WHERE id = p_type AND active;
  IF NOT FOUND OR t.community_id IS DISTINCT FROM v_comm THEN RETURN money_error('Celebration not found'); END IF;
  v_staff := community_staff_role(v_me, v_comm) IS NOT NULL;
  v_for := coalesce(p_beneficiary, v_me);
  IF t.who_adds = 'admins' AND NOT v_staff THEN RETURN money_error('Admins add these. Ask one to add yours.'); END IF;
  IF NOT v_staff AND v_for <> v_me THEN RETURN money_error('You can add your own. Admins add them for others.'); END IF;
  SELECT coalesce('@' || username, full_name) INTO v_who FROM profiles WHERE id = v_for AND community_id = v_comm;
  IF v_who IS NULL THEN RETURN money_error('Pick a member of this community'); END IF;
  IF p_closes_on IS NOT NULL AND (p_closes_on < CURRENT_DATE OR p_closes_on > CURRENT_DATE + 90) THEN
    RETURN money_error('Pick a closing date in the next 90 days');
  END IF;
  IF EXISTS (SELECT 1 FROM community_collections WHERE celebration_type_id = t.id AND beneficiary_id = v_for AND status = 'open') THEN
    RETURN money_error('There''s already an open one for ' || v_who);
  END IF;
  BEGIN
    INSERT INTO community_collections (community_id, title, description, kind, amount, allow_partial, closes_on, beneficiary_id, created_by, celebration_type_id)
      VALUES (v_comm, btrim(coalesce(nullif(p_title, ''), t.name || ' · ' || v_who)), nullif(btrim(coalesce(p_description, '')), ''),
              t.kind, NULL, true, coalesce(p_closes_on, CURRENT_DATE + 14), v_for, v_me, t.id)
      RETURNING id INTO v_id;
  EXCEPTION WHEN check_violation THEN RETURN money_error('Give it a name (2–80 letters)');
  END;
  PERFORM notify(id, 'Celebrate with your community: ' || btrim(coalesce(nullif(p_title, ''), t.name || ' · ' || v_who)),
                 'Send ' || v_who || ' a gift', 'community', '/community/celebrations/c/' || v_id)
    FROM profiles WHERE community_id = v_comm AND id NOT IN (v_me, v_for);

  -- The community's own gift waits for votes, like any withdrawal.
  IF t.community_gift > 0 THEN
    SELECT wallet_balance INTO v_bal FROM sub_communities WHERE id = v_comm;
    v_requester := CASE WHEN v_staff THEN v_me ELSE (SELECT mod_id FROM sub_communities WHERE id = v_comm) END;
    IF v_requester = v_for THEN v_requester := coalesce((SELECT user_id FROM community_members WHERE community_id = v_comm AND user_id <> v_for
                                                          AND community_staff_role(user_id, v_comm) IS NOT NULL LIMIT 1), v_requester); END IF;
    IF v_bal < t.community_gift THEN v_gift := 'low_balance';
    ELSIF EXISTS (SELECT 1 FROM community_withdrawals WHERE community_id = v_comm AND status = 'open') THEN v_gift := 'waiting';
    ELSE
      v_need := greatest(1, least(setting('withdrawal_votes')::int, withdrawal_voters(v_comm, v_requester)));
      INSERT INTO community_withdrawals (community_id, amount, purpose, payee, requested_by, votes_needed, open_until, pay_to, collection_id)
        VALUES (v_comm, t.community_gift, left('Gift · ' || t.name || ' · ' || v_who, 160), v_who, v_requester, v_need,
                now() + make_interval(days => setting('withdrawal_open_days')::int), v_for, v_id);
      v_gift := 'voting';
    END IF;
  END IF;
  RETURN jsonb_build_object('success', true, 'collection_id', v_id, 'community_gift', v_gift);
END $$;

-- The Celebrations tabs: active types, whether you can add, and the open occasions under each.
CREATE OR REPLACE FUNCTION celebration_types_mine() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_staff boolean;
BEGIN
  IF v_comm IS NULL THEN RETURN jsonb_build_object('success', true, 'staff', false, 'members', 0, 'types', '[]'::jsonb); END IF;
  v_staff := community_staff_role(v_me, v_comm) IS NOT NULL;
  RETURN jsonb_build_object('success', true, 'staff', v_staff,
    'members', (SELECT count(*) FROM community_members WHERE community_id = v_comm),
    'types', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'kind', t.kind, 'name', t.name, 'who_adds', t.who_adds, 'gifts', t.gifts, 'community_gift', t.community_gift,
        'can_add', v_staff OR t.who_adds = 'members',
        'open', coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'closes_on', c.closes_on,
                    'beneficiary_id', c.beneficiary_id, 'username', p.username, 'full_name', p.full_name, 'avatar_url', p.avatar_url,
                    'raised', (SELECT coalesce(sum(amount), 0) FROM collection_payments WHERE collection_id = c.id),
                    'givers', (SELECT count(DISTINCT user_id) FROM collection_payments WHERE collection_id = c.id)) ORDER BY c.created_at DESC)
                  FROM community_collections c JOIN profiles p ON p.id = c.beneficiary_id
                 WHERE c.celebration_type_id = t.id AND c.status = 'open'), '[]'::jsonb)) ORDER BY t.created_at)
      FROM celebration_types t WHERE t.community_id = v_comm AND t.active), '[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION celebration_type_save(text, text, text, text[], numeric, uuid), celebration_type_off(uuid),
  celebration_start(uuid, text, uuid, date, text), celebration_types_mine() FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION celebration_type_save(text, text, text, text[], numeric, uuid), celebration_type_off(uuid),
  celebration_start(uuid, text, uuid, date, text), celebration_types_mine() TO celeray_authenticated;
