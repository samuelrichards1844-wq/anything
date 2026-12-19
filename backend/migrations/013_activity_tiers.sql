-- Access is by activity tier, not ID verification (screens p.12 and p.43):
--   Newcomer → Contributor → Reliable → Champion → Odogwu
-- "You move up by keeping a good account health score and staying active: repaying on time,
-- keeping up with ajo and dues, and taking part in your community."
-- The tier sets the borrowing range; the money features no longer check kyc_level.

-- ── Borrowing range per tier (screens p.12) ─────────────────────────────────────
INSERT INTO platform_settings (key, value, note) VALUES
  ('loan_min_amount', 5000, 'Smallest loan (NGN)'),
  ('tier_limit_newcomer', 50000, 'Max open borrowing, Newcomer'),
  ('tier_limit_contributor', 150000, 'Max open borrowing, Contributor'),
  ('tier_limit_reliable', 300000, 'Max open borrowing, Reliable'),
  ('tier_limit_champion', 450000, 'Max open borrowing, Champion'),
  ('tier_limit_odogwu', 1000000, 'Max open borrowing, Odogwu'),
  ('tier_limit_business', 5000000, 'Max open borrowing, business accounts')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, note = EXCLUDED.note;
DELETE FROM platform_settings WHERE key IN ('kyc1_loan_limit', 'kyc2_loan_limit');

CREATE OR REPLACE FUNCTION tier_loan_limit(p_user_id uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT CASE WHEN p.market_role = 'business_lender' THEN setting('tier_limit_business')
              ELSE coalesce(setting('tier_limit_' || CASE WHEN p.role = 'legend' THEN 'odogwu' ELSE p.role END), setting('tier_limit_newcomer')) END
    FROM profiles p WHERE p.id = p_user_id
$$;

-- ── Account health: 2.0 activity counts too ─────────────────────────────────────
CREATE OR REPLACE FUNCTION calculate_health_change(p_user_id uuid, p_reason text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_delta integer; v_current integer; v_new integer;
BEGIN
  v_delta := CASE p_reason
    -- Celeray 1
    WHEN 'contribution_3plus_days_early' THEN  5
    WHEN 'contribution_1_2_days_early'   THEN  3
    WHEN 'contribution_on_due_date'      THEN  2
    WHEN 'contribution_after_due_date'   THEN  0
    WHEN 'above_community_average'       THEN  5
    WHEN 'voluntary_gift_sent'           THEN  5
    WHEN '30_day_clean_record'           THEN  2
    WHEN 'missed_contribution'           THEN -15
    WHEN 'wallet_unfunded_on_due_date'   THEN -2
    WHEN '30_day_inactivity'             THEN -10
    WHEN 'left_and_rejoined_community'   THEN -10
    -- 2.0
    WHEN 'loan_repaid_on_time'           THEN  2
    WHEN 'loan_repaid_late'              THEN  0
    WHEN 'loan_overdue'                  THEN -15
    WHEN 'loan_defaulted'                THEN -30
    WHEN 'ajo_paid_on_time'              THEN  2
    WHEN 'ajo_paid_late'                 THEN -2
    WHEN 'dues_paid'                     THEN  1
    ELSE 0
  END;
  SELECT coalesce(account_health, 60) INTO v_current FROM profiles WHERE id = p_user_id;
  v_new := greatest(0, least(100, v_current + v_delta));
  UPDATE profiles SET account_health = v_new, last_activity_at = now() WHERE id = p_user_id;
  IF v_delta <> 0 THEN
    INSERT INTO account_health_log (user_id, change_amount, reason) VALUES (p_user_id, v_delta, p_reason);
  END IF;
  RETURN v_new;
END $$;

-- ── Activity measures used by the tier rules ────────────────────────────────────
-- Months (in the last p_days) with at least one on-time payment of any kind.
CREATE OR REPLACE FUNCTION activity_on_time_months(p_user_id uuid, p_days int) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT count(DISTINCT m)::int FROM (
    SELECT to_char(contribution_date, 'YYYY-MM') m FROM birthday_contributions
     WHERE contributor_id = p_user_id AND status = 'paid' AND contribution_date >= CURRENT_DATE - p_days
    UNION ALL
    SELECT to_char(paid_at, 'YYYY-MM') FROM ajo_contributions
     WHERE user_id = p_user_id AND late_fee = 0 AND paid_at >= now() - make_interval(days => p_days)
    UNION ALL
    SELECT to_char(paid_at, 'YYYY-MM') FROM collection_payments
     WHERE user_id = p_user_id AND paid_at >= now() - make_interval(days => p_days)
    UNION ALL
    SELECT to_char(i.paid_at, 'YYYY-MM') FROM loan_instalments i JOIN loans l ON l.id = i.loan_id
     WHERE l.borrower_id = p_user_id AND i.paid >= i.amount AND i.paid_at::date <= i.due_date
       AND i.paid_at >= now() - make_interval(days => p_days)
  ) x
$$;

-- Missed or late obligations in the last p_days.
CREATE OR REPLACE FUNCTION activity_missed(p_user_id uuid, p_days int) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT (
    (SELECT count(*) FROM birthday_contributions WHERE contributor_id = p_user_id AND status = 'missed' AND due_date >= CURRENT_DATE - p_days)
  + (SELECT count(*) FROM scheduled_contributions WHERE contributor_id = p_user_id AND status = 'missed' AND due_date >= CURRENT_DATE - p_days)
  + (SELECT count(*) FROM ajo_contributions WHERE user_id = p_user_id AND late_fee > 0 AND paid_at >= now() - make_interval(days => p_days))
  + (SELECT count(*) FROM loan_events e JOIN loans l ON l.id = e.loan_id
      WHERE l.borrower_id = p_user_id AND e.kind = 'overdue' AND e.created_at >= now() - make_interval(days => p_days))
  )::int
$$;

-- Taking part: messages in community rooms and personal chats in the last p_days.
CREATE OR REPLACE FUNCTION activity_messages(p_user_id uuid, p_days int) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT ((SELECT count(*) FROM community_messages WHERE user_id = p_user_id AND created_at >= now() - make_interval(days => p_days))
        + (SELECT count(*) FROM direct_messages WHERE sender_id = p_user_id AND created_at >= now() - make_interval(days => p_days)))::int
$$;

CREATE OR REPLACE FUNCTION days_in_tier(p_user_id uuid, p_tier text) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT coalesce(
    extract(epoch FROM now() - (SELECT max(changed_at) FROM role_history WHERE user_id = p_user_id AND new_role = p_tier)),
    extract(epoch FROM now() - (SELECT created_at FROM profiles WHERE id = p_user_id))) / 86400
$$;

-- ── Tier rules (Celeray 1 thresholds, with 2.0 activity counted) ────────────────
-- [tier, next, days in tier, health above, on-time months, months window, messages, no misses in window]
CREATE OR REPLACE FUNCTION tier_rules() RETURNS TABLE (tier text, next_tier text, min_days int, min_health int, on_time_months int, window_days int, min_messages int)
LANGUAGE sql IMMUTABLE AS $$
  VALUES ('newcomer', 'contributor', 90, 70, 3, 90, 60),
         ('contributor', 'reliable', 90, 75, 3, 90, 0),
         ('reliable', 'champion', 180, 82, 5, 180, 0),
         ('champion', 'odogwu', 365, 90, 10, 365, 0)
$$;

-- Where a member stands and what's left to reach the next tier (profile screen).
CREATE OR REPLACE FUNCTION get_tier_progress(p_user_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE v_id uuid := coalesce(p_user_id, auth.uid()); p profiles%ROWTYPE; r record; v_days numeric; v_months int; v_missed int; v_msgs int;
BEGIN
  SELECT * INTO p FROM profiles WHERE id = v_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO r FROM tier_rules() t WHERE t.tier = p.role;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('tier', p.role, 'next_tier', NULL, 'health', p.account_health, 'limit', tier_loan_limit(v_id), 'checks', '[]'::jsonb);
  END IF;
  v_days := days_in_tier(v_id, p.role);
  v_months := activity_on_time_months(v_id, r.window_days);
  v_missed := activity_missed(v_id, r.window_days);
  v_msgs := activity_messages(v_id, r.window_days);
  RETURN jsonb_build_object(
    'tier', p.role, 'next_tier', r.next_tier, 'health', p.account_health,
    'limit', tier_loan_limit(v_id), 'next_limit', setting('tier_limit_' || r.next_tier),
    'checks', jsonb_build_array(
      jsonb_build_object('label', r.min_days || ' days as ' || initcap(p.role), 'met', v_days >= r.min_days, 'have', floor(v_days)),
      jsonb_build_object('label', 'Account health above ' || r.min_health, 'met', p.account_health > r.min_health OR (r.tier = 'newcomer' AND p.account_health >= r.min_health), 'have', p.account_health),
      jsonb_build_object('label', r.on_time_months || ' months with on-time payments (birthdays, ajo, dues or loans)', 'met', v_months >= r.on_time_months, 'have', v_months),
      jsonb_build_object('label', 'Nothing missed or late in the last ' || r.window_days || ' days', 'met', v_missed = 0, 'have', v_missed)
    ) || CASE WHEN r.min_messages > 0 THEN jsonb_build_array(
      jsonb_build_object('label', r.min_messages || ' messages in your community and chats', 'met', v_msgs >= r.min_messages, 'have', v_msgs)) ELSE '[]'::jsonb END);
END $$;

-- Move up one tier when every check passes; move down one when account health falls below 50.
CREATE OR REPLACE FUNCTION check_role_upgrade(p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE p profiles%ROWTYPE; v_prog jsonb; v_new text; v_order text[] := ARRAY['newcomer', 'contributor', 'reliable', 'champion', 'odogwu']; v_i int;
BEGIN
  SELECT * INTO p FROM profiles WHERE id = p_user_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p.role = 'legend' THEN RETURN p.role; END IF;
  v_i := array_position(v_order, p.role);
  IF v_i IS NULL THEN RETURN p.role; END IF;
  IF p.account_health < 50 AND v_i > 1 THEN
    v_new := v_order[v_i - 1];
  ELSE
    v_prog := get_tier_progress(p_user_id);
    IF v_prog->>'next_tier' IS NULL OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_prog->'checks') c WHERE NOT (c->>'met')::boolean) THEN
      RETURN p.role;
    END IF;
    v_new := v_prog->>'next_tier';
  END IF;
  UPDATE profiles SET role = v_new WHERE id = p_user_id;
  INSERT INTO role_history (user_id, old_role, new_role) VALUES (p_user_id, p.role, v_new);
  INSERT INTO notifications (user_id, title, message, type, category, action_url)
  VALUES (p_user_id,
    CASE WHEN array_position(v_order, v_new) > v_i THEN 'You moved up to ' || initcap(v_new) ELSE 'Your tier changed to ' || initcap(v_new) END,
    CASE WHEN array_position(v_order, v_new) > v_i
      THEN 'You can now borrow up to ₦' || to_char(tier_loan_limit(p_user_id), 'FM999G999G990') || '. Keep paying on time to keep it.'
      ELSE 'Your account health fell below 50. Pay on time to move back up.' END,
    'success', 'system', '/dashboard/profile');
  RETURN v_new;
END $$;

-- Daily tier review for every member (Celeray 1 only reviewed ID-verified members).
CREATE OR REPLACE FUNCTION tier_daily_run() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE r record; v_changed int := 0;
BEGIN
  FOR r IN SELECT id, role FROM profiles WHERE deleted_at IS NULL AND role <> 'legend' LOOP
    IF check_role_upgrade(r.id) IS DISTINCT FROM r.role THEN v_changed := v_changed + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('tier_changes', v_changed);
END $$;

-- ── Remove ID-verification gates from the money functions ───────────────────────
CREATE OR REPLACE FUNCTION patch_function(p_sig text, p_old text, p_new text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE src text := pg_get_functiondef(p_sig::regprocedure);
BEGIN
  IF position(p_old IN src) = 0 THEN RAISE EXCEPTION 'patch_function: text not found in %: %', p_sig, p_old; END IF;
  EXECUTE replace(src, p_old, p_new);
END $$;

SELECT patch_function('wallet_send(text, numeric, text, text)',
  'IF v_level < 1 THEN RETURN money_error(''Verify your identity (level 1) to send money''); END IF;', '');
SELECT patch_function('ajo_create(text, numeric, text, int, date, text)',
  'IF (SELECT kyc_level FROM profiles WHERE id = v_me) < 1 THEN RETURN money_error(''Verify your identity (level 1) to use ajo''); END IF;', '');
SELECT patch_function('ajo_join(uuid)',
  'IF (SELECT kyc_level FROM profiles WHERE id = v_me) < 1 THEN RETURN money_error(''Verify your identity (level 1) to use ajo''); END IF;', '');
SELECT patch_function('loan_offer_create(numeric, numeric, jsonb, numeric, int, text, int, int, text, int, text)',
  'IF p.kyc_level < 3 THEN RETURN money_error(''Complete level 3 verification to post loan ads''); END IF;', '');
SELECT patch_function('loan_offer_create(numeric, numeric, jsonb, numeric, int, text, int, int, text, int, text)',
  'Check the amounts: smallest ₦1,000+', 'Check the amounts: smallest ₦5,000+');
SELECT patch_function('loan_request(uuid, numeric, int, text)',
  'IF p.kyc_level < greatest(1, o.min_kyc_level) THEN RETURN money_error(''This offer needs verification level '' || greatest(1, o.min_kyc_level)); END IF;',
  'IF p_amount < setting(''loan_min_amount'') THEN RETURN money_error(''The smallest loan is ₦'' || to_char(setting(''loan_min_amount''), ''FM999G999G990'')); END IF;');
SELECT patch_function('loan_request(uuid, numeric, int, text)',
  'v_limit := CASE WHEN p.kyc_level >= 2 THEN setting(''kyc2_loan_limit'') ELSE setting(''kyc1_loan_limit'') END;',
  'v_limit := tier_loan_limit(v_me);');
SELECT patch_function('loan_request(uuid, numeric, int, text)',
  'CASE WHEN p.kyc_level < 2 THEN ''. Verify to level 2 for more.'' ELSE '''' END',
  ''' as '' || initcap(p.role) || ''. It grows as your tier goes up.''');
UPDATE loan_offers SET min_kyc_level = 0;
ALTER TABLE loan_offers ALTER COLUMN min_kyc_level SET DEFAULT 0;
ALTER TABLE loan_offers DROP CONSTRAINT IF EXISTS loan_offers_min_amount_check;
ALTER TABLE loan_offers ADD CONSTRAINT loan_offers_min_amount_check CHECK (min_amount >= 5000) NOT VALID;

-- ── Account health follows 2.0 activity ─────────────────────────────────────────
-- Loans: +2 for repaying in full with nothing overdue, −15 the first time a loan goes overdue.
SELECT patch_function('loan_repay(uuid, numeric, text)',
  'IF l.status = ''active'' THEN PERFORM calculate_health_change(v_me, ''contribution_on_due_date''); END IF;',
  'PERFORM calculate_health_change(v_me, CASE WHEN l.status = ''active'' THEN ''loan_repaid_on_time'' ELSE ''loan_repaid_late'' END);');
SELECT patch_function('loan_daily_run()',
  'PERFORM loan_event(l.id, ''overdue'', ''Payment missed · late fees apply'');',
  'PERFORM loan_event(l.id, ''overdue'', ''Payment missed · late fees apply''); PERFORM calculate_health_change(l.borrower_id, ''loan_overdue'');');
-- Ajo: +2 on time, −2 late.
SELECT patch_function('ajo_pay(uuid, text)',
  'UPDATE ajo_members SET paid_count = paid_count + 1 WHERE group_id = g.id AND user_id = v_me;',
  'UPDATE ajo_members SET paid_count = paid_count + 1 WHERE group_id = g.id AND user_id = v_me;
  PERFORM calculate_health_change(v_me, CASE WHEN v_late > 0 THEN ''ajo_paid_late'' ELSE ''ajo_paid_on_time'' END);');
-- Dues: +1 when paid in full.
SELECT patch_function('collection_pay(uuid, numeric, text)',
  'RETURN jsonb_build_object(''success'', true, ''receipt_no'', v_receipt, ''remaining'', v_due - v_amt);',
  'IF v_due - v_amt <= 0 THEN PERFORM calculate_health_change(v_me, ''dues_paid''); END IF;
  RETURN jsonb_build_object(''success'', true, ''receipt_no'', v_receipt, ''remaining'', v_due - v_amt);');

-- The Celeray 1 daily engine reviewed tiers only for ID-verified members; tier_daily_run covers everyone.
SELECT patch_function('run_daily_birthday_engine()',
  'WHERE is_verified = true AND role NOT IN (''odogwu'',''legend'')',
  'WHERE false -- tiers are reviewed by tier_daily_run()');

DROP FUNCTION patch_function(text, text, text);

GRANT EXECUTE ON FUNCTION get_tier_progress(uuid), tier_loan_limit(uuid) TO celeray_authenticated;
