-- Ported from Samuel's supabase/migrations/008_money_safety_and_streaks.sql for the Celeray backend:
-- Supabase roles map to celeray_authenticated / celeray_anon / celeray_service; realtime uses the change feed.

-- ================================================================
-- 008: money safety, daily streaks
-- Run after 007. Safe to run more than once.
--
-- 1. Members can change only their own profile details, never balances,
--    scores, roles, verification or admin rights.
-- 2. Old money functions can only be run by the server.
-- 3. Deposits, withdrawals and transfers go through the ledger in one step,
--    each Paystack payment is credited once, and daily limits apply.
-- 4. Bank accounts are confirmed with the bank before money is sent to them.
-- 5. NINs are looked up by a keyed hash, so each NIN verifies one account.
-- 6. Daily check-in streaks.
-- ================================================================

-- Nigeria is UTC+1 all year (no daylight saving).
CREATE OR REPLACE FUNCTION lagos_today() RETURNS date
LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'UTC' + interval '1 hour')::date $$;

CREATE OR REPLACE FUNCTION lagos_day_start(p_day date) RETURNS timestamptz
LANGUAGE sql IMMUTABLE AS $$ SELECT (p_day::timestamp - interval '1 hour') AT TIME ZONE 'UTC' $$;

-- ── 1. What members may change themselves ──────────────────────────
DO $$
DECLARE
  c text;
  allowed text[] := ARRAY[
    'full_name', 'username', 'phone', 'bio', 'location', 'shipping_address', 'shipping_phone', 'date_of_birth',
    'notif_messages', 'notif_birthdays', 'notif_gifts', 'notif_system', 'notification_preferences',
    'contribution_amount', 'automate_contributions', 'automate_wishes', 'default_birthday_message'];
BEGIN
  REVOKE INSERT, UPDATE, DELETE ON profiles FROM celeray_anon, celeray_authenticated;
  FOREACH c IN ARRAY allowed LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = c) THEN
      EXECUTE format('GRANT UPDATE (%I) ON profiles TO celeray_authenticated', c);
    END IF;
  END LOOP;
END $$;

-- A birthday drives payouts, so a member sets it once. Staff and the server can still correct it.
CREATE OR REPLACE FUNCTION profiles_member_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user IN ('celeray_authenticated', 'celeray_anon')
     AND OLD.date_of_birth IS NOT NULL AND NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth THEN
    RAISE EXCEPTION 'Your birthday can only be set once. Contact support to change it.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS profiles_member_guard ON profiles;
CREATE TRIGGER profiles_member_guard BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION profiles_member_guard();

-- Records only the server writes: money history, scores, logs, saved payment details.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions', 'daily_activity_snapshots', 'engagement_score_log', 'account_health_log',
                           'ai_rate_log', 'saved_bank_accounts', 'saved_cards'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE INSERT, UPDATE ON %I FROM celeray_anon, celeray_authenticated', t);
      EXECUTE format('REVOKE DELETE ON %I FROM celeray_anon', t);
    END IF;
  END LOOP;
  -- Members may remove their own saved cards and bank accounts, but never history or logs.
  FOREACH t IN ARRAY ARRAY['transactions', 'daily_activity_snapshots', 'engagement_score_log', 'account_health_log', 'ai_rate_log'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE DELETE ON %I FROM celeray_authenticated', t);
    END IF;
  END LOOP;
  -- Scheduled birthday contributions: a member may change the amount, not the status.
  IF to_regclass('public.scheduled_contributions') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON scheduled_contributions FROM celeray_anon, celeray_authenticated;
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'scheduled_contributions' AND column_name = 'amount') THEN
      GRANT UPDATE (amount) ON scheduled_contributions TO celeray_authenticated;
    END IF;
  END IF;
END $$;

-- ── 2. Old money and score functions: server only ──────────────────
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname IN (
              'credit_wallet', 'execute_wallet_credit', 'process_birthday_payout', 'process_single_birthday_payout',
              'process_overdue_birthday_payouts', 'process_birthday_unlocks', 'process_overdue_contributions',
              'run_daily_birthday_engine', 'increment_contributions_missed', 'increment_total_contributed',
              'award_contribution_cely', 'calculate_health_change', 'check_role_upgrade', 'submit_birthday_contribution',
              'purchase_wishlist_item', 'admin_add_to_community', 'lagos_today', 'lagos_day_start', 'profiles_member_guard') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, celeray_anon, celeray_authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO celeray_service', f.sig);
  END LOOP;
END $$;

-- ── 3. Wallet money in and out ─────────────────────────────────────
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS paystack_reference text;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS direction text;

-- Each Paystack payment is recorded once. If old double credits exist, the index can't be
-- built: the warning says so, and the query in the release notes lists them.
DO $$
BEGIN
  BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS transactions_paystack_ref_once
      ON transactions (paystack_reference) WHERE paystack_reference IS NOT NULL;
  EXCEPTION WHEN unique_violation THEN
    RAISE WARNING 'Some Paystack references are recorded more than once (possible old double credits). Check them before relying on this index.';
  END;
END $$;

INSERT INTO platform_settings (key, value, note) VALUES
  ('withdraw_daily_limit', 500000, 'Most a member can withdraw in one day (₦)'),
  ('transfer_daily_limit', 200000, 'Most a member can send to other members in one day (₦)'),
  ('new_bank_hold_hours',  24,     'Hours before a newly added bank account can receive withdrawals, when the member already had one'),
  ('chat_batches_per_day', 5,      'Most chat-meter rewards (+4 engagement each) a member can earn in one day')
ON CONFLICT (key) DO NOTHING;

-- History row for the Activity screen. Never blocks the money change itself.
CREATE OR REPLACE FUNCTION txn_record(p_user uuid, p_type text, p_amount numeric, p_description text,
  p_reference text, p_paystack_ref text, p_status text, p_direction text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO transactions (user_id, type, amount, description, reference, paystack_reference, status, direction)
    VALUES (p_user, p_type, abs(p_amount), p_description, p_reference, p_paystack_ref, p_status, p_direction);
EXCEPTION WHEN unique_violation THEN
  RAISE;  -- a second record of the same Paystack payment must stop the whole change
WHEN OTHERS THEN
  RAISE WARNING 'txn_record skipped: %', SQLERRM;
END $$;

-- Credits a Paystack payment once, however many times the webhook, the app or a sync reports it.
CREATE OR REPLACE FUNCTION wallet_deposit(p_user uuid, p_amount numeric, p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_amt numeric := round(p_amount, 2); v_j uuid;
BEGIN
  IF v_amt IS NULL OR v_amt <= 0 THEN RETURN money_error('The amount must be more than zero'); END IF;
  IF coalesce(p_reference, '') = '' THEN RETURN money_error('A payment reference is required'); END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_user) THEN RETURN money_error('Member not found'); END IF;
  -- Payments credited before the ledger existed.
  IF EXISTS (SELECT 1 FROM transactions WHERE paystack_reference = p_reference) THEN
    RETURN jsonb_build_object('success', true, 'credited', false);
  END IF;
  v_j := post_journal('deposit', 'dep:' || p_reference, 'Wallet funded · ' || p_reference, jsonb_build_array(
    jsonb_build_object('account', 'user:' || p_user || ':available', 'amount', v_amt),
    jsonb_build_object('account', 'bank:paystack', 'amount', -v_amt)));
  IF v_j IS NULL THEN RETURN jsonb_build_object('success', true, 'credited', false); END IF;
  PERFORM txn_record(p_user, 'top_up', v_amt, 'Wallet funded via Paystack. Ref: ' || p_reference,
                     p_reference, p_reference, 'completed', 'credit');
  RETURN jsonb_build_object('success', true, 'credited', true, 'amount', v_amt);
END $$;

-- Takes the money out of the wallet before the bank transfer starts.
CREATE OR REPLACE FUNCTION wallet_withdraw_start(p_user uuid, p_amount numeric, p_reference text, p_description text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_amt numeric := round(p_amount, 2); v_used numeric; v_limit numeric := coalesce(setting('withdraw_daily_limit'), 500000);
BEGIN
  IF v_amt IS NULL OR v_amt < 100 THEN RETURN money_error('The smallest withdrawal is ₦100'); END IF;
  SELECT coalesce(sum(amount), 0) INTO v_used FROM transactions
   WHERE user_id = p_user AND type = 'withdrawal' AND coalesce(status, '') NOT IN ('failed', 'reversed')
     AND created_at >= lagos_day_start(lagos_today());
  IF v_used + v_amt > v_limit THEN
    RETURN money_error('You can withdraw up to ' || fmt_naira(v_limit) || ' a day. You have '
                       || fmt_naira(greatest(v_limit - v_used, 0)) || ' left today.');
  END IF;
  BEGIN
    PERFORM post_journal('withdrawal', 'wd:' || p_reference, p_description, jsonb_build_array(
      jsonb_build_object('account', 'user:' || p_user || ':available', 'amount', -v_amt),
      jsonb_build_object('account', 'bank:paystack', 'amount', v_amt)));
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'insufficient_funds' THEN RETURN money_error('That''s more than your available balance'); END IF;
    RAISE;
  END;
  PERFORM txn_record(p_user, 'withdrawal', v_amt, p_description, p_reference, p_reference, 'pending', 'debit');
  RETURN jsonb_build_object('success', true, 'amount', v_amt);
END $$;

-- Records how a withdrawal ended. A failed or reversed one goes back to the wallet, once.
CREATE OR REPLACE FUNCTION wallet_withdraw_settle(p_reference text, p_outcome text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t transactions%ROWTYPE; v_j uuid;
BEGIN
  IF p_outcome NOT IN ('completed', 'failed', 'reversed') THEN RETURN money_error('Unknown outcome'); END IF;
  SELECT * INTO t FROM transactions WHERE paystack_reference = p_reference AND type = 'withdrawal' FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Withdrawal not found'); END IF;
  IF p_outcome = 'completed' THEN
    IF coalesce(t.status, '') <> 'pending' THEN RETURN jsonb_build_object('success', true, 'changed', false); END IF;
    UPDATE transactions SET status = 'completed' WHERE id = t.id;
    RETURN jsonb_build_object('success', true, 'changed', true, 'user_id', t.user_id, 'amount', t.amount);
  END IF;
  IF t.status IN ('failed', 'reversed') THEN RETURN jsonb_build_object('success', true, 'changed', false); END IF;
  v_j := post_journal('withdrawal_refund', 'wd-refund:' || p_reference, 'Withdrawal returned · ' || p_reference, jsonb_build_array(
    jsonb_build_object('account', 'user:' || t.user_id || ':available', 'amount', t.amount),
    jsonb_build_object('account', 'bank:paystack', 'amount', -t.amount)));
  UPDATE transactions SET status = p_outcome WHERE id = t.id;
  RETURN jsonb_build_object('success', true, 'changed', v_j IS NOT NULL, 'user_id', t.user_id, 'amount', t.amount);
END $$;

-- Member-to-member transfer in one step.
CREATE OR REPLACE FUNCTION wallet_transfer(p_from uuid, p_to uuid, p_amount numeric, p_note text, p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_amt numeric := round(p_amount, 2); v_used numeric; v_limit numeric := coalesce(setting('transfer_daily_limit'), 200000);
        v_from text; v_to text; v_note text := nullif(btrim(coalesce(p_note, '')), '');
BEGIN
  IF p_from = p_to THEN RETURN money_error('You can''t send money to yourself'); END IF;
  IF v_amt IS NULL OR v_amt < 50 THEN RETURN money_error('The smallest transfer is ₦50'); END IF;
  SELECT full_name INTO v_from FROM profiles WHERE id = p_from;
  SELECT full_name INTO v_to FROM profiles WHERE id = p_to AND deleted_at IS NULL;
  IF v_to IS NULL THEN RETURN money_error('We couldn''t find that member'); END IF;
  SELECT coalesce(sum(amount), 0) INTO v_used FROM transactions
   WHERE user_id = p_from AND type = 'transfer_out' AND created_at >= lagos_day_start(lagos_today());
  IF v_used + v_amt > v_limit THEN
    RETURN money_error('You can send up to ' || fmt_naira(v_limit) || ' a day. You have '
                       || fmt_naira(greatest(v_limit - v_used, 0)) || ' left today.');
  END IF;
  BEGIN
    PERFORM post_journal('transfer', 'tx:' || p_reference, 'Transfer · ' || p_reference, jsonb_build_array(
      jsonb_build_object('account', 'user:' || p_from || ':available', 'amount', -v_amt),
      jsonb_build_object('account', 'user:' || p_to || ':available', 'amount', v_amt)));
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'insufficient_funds' THEN RETURN money_error('That''s more than your available balance'); END IF;
    RAISE;
  END;
  PERFORM txn_record(p_from, 'transfer_out', v_amt, 'Transfer to ' || coalesce(v_to, 'a member')
                     || coalesce('. "' || v_note || '"', '') || '. Ref: ' || p_reference, p_reference, NULL, 'completed', 'debit');
  PERFORM txn_record(p_to, 'transfer_in', v_amt, 'Transfer from ' || coalesce(v_from, 'a member')
                     || coalesce('. "' || v_note || '"', '') || '. Ref: ' || p_reference, p_reference, NULL, 'completed', 'credit');
  RETURN jsonb_build_object('success', true, 'amount', v_amt, 'from_name', v_from, 'to_name', v_to);
END $$;

-- ── 4. Bank accounts confirmed with the bank ───────────────────────
ALTER TABLE saved_bank_accounts ADD COLUMN IF NOT EXISTS bank_code      text;
ALTER TABLE saved_bank_accounts ADD COLUMN IF NOT EXISTS verified_at    timestamptz;
ALTER TABLE saved_bank_accounts ADD COLUMN IF NOT EXISTS recipient_code text;
ALTER TABLE saved_bank_accounts ADD COLUMN IF NOT EXISTS created_at     timestamptz NOT NULL DEFAULT now();

-- ── 5. NIN lookup ──────────────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS nin_lookup text;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_nin_lookup_once ON profiles (nin_lookup) WHERE nin_lookup IS NOT NULL;

-- ── 6. Daily streaks ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS daily_checkins (
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day        date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
ALTER TABLE daily_checkins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_read ON daily_checkins;
CREATE POLICY own_read ON daily_checkins FOR SELECT TO celeray_authenticated USING (user_id = auth.uid());
REVOKE ALL ON daily_checkins FROM celeray_anon, celeray_authenticated;
GRANT SELECT ON daily_checkins TO celeray_authenticated;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS streak_current  int NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS streak_best     int NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS streak_last_day date;

-- The first open of the app each Lagos day counts. Returns the streak and this week's days.
CREATE OR REPLACE FUNCTION streak_check_in() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := auth.uid(); v_today date := lagos_today(); v_new boolean; p record; v_cur int; v_best int;
        v_monday date; v_week jsonb;
BEGIN
  IF v_me IS NULL THEN RETURN money_error('Sign in first'); END IF;
  INSERT INTO daily_checkins (user_id, day) VALUES (v_me, v_today) ON CONFLICT DO NOTHING;
  v_new := FOUND;
  SELECT streak_current, streak_best, streak_last_day INTO p FROM profiles WHERE id = v_me FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Member not found'); END IF;
  IF v_new THEN
    v_cur := CASE WHEN p.streak_last_day = v_today - 1 THEN coalesce(p.streak_current, 0) + 1 ELSE 1 END;
    v_best := greatest(coalesce(p.streak_best, 0), v_cur);
    UPDATE profiles SET streak_current = v_cur, streak_best = v_best, streak_last_day = v_today WHERE id = v_me;
  ELSE
    v_cur := CASE WHEN p.streak_last_day >= v_today - 1 THEN coalesce(p.streak_current, 0) ELSE 0 END;
    v_best := coalesce(p.streak_best, 0);
  END IF;
  v_monday := v_today - (extract(isodow FROM v_today)::int - 1);
  SELECT jsonb_agg(EXISTS (SELECT 1 FROM daily_checkins c WHERE c.user_id = v_me AND c.day = d.day) ORDER BY d.day)
    INTO v_week FROM (SELECT (v_monday + i) AS day FROM generate_series(0, 6) i) d;
  RETURN jsonb_build_object('success', true, 'new_today', v_new, 'current', v_cur, 'best', v_best,
                            'week', v_week, 'today_index', extract(isodow FROM v_today)::int - 1);
END $$;

-- ── Function access ────────────────────────────────────────────────
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname IN (
              'txn_record', 'wallet_deposit', 'wallet_withdraw_start', 'wallet_withdraw_settle', 'wallet_transfer', 'streak_check_in') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, celeray_anon, celeray_authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO celeray_service', f.sig);
    IF f.proname = 'streak_check_in' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO celeray_authenticated', f.sig);
    END IF;
  END LOOP;
END $$;
