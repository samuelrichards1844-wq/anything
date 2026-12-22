-- Celeray 1 reward system (supabase/migrations/001_reward_system.sql), carried over unchanged.
-- ================================================================
-- CELERAY REWARD SYSTEM — Migration 001
-- Run this in the Supabase SQL Editor (or via CLI)
-- ================================================================

-- ── a) account_health_log ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS account_health_log (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  change_amount integer    NOT NULL,
  reason        text        NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ahl_user ON account_health_log(user_id, created_at DESC);
ALTER TABLE account_health_log ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='account_health_log' AND policyname='ahl_own_select') THEN
    CREATE POLICY ahl_own_select  ON account_health_log FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='account_health_log' AND policyname='ahl_insert') THEN
    CREATE POLICY ahl_insert      ON account_health_log FOR INSERT WITH CHECK (true);
  END IF;
END $$;

-- ── b) role_history ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS role_history (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  old_role   text        NOT NULL,
  new_role   text        NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rh_user ON role_history(user_id, changed_at DESC);
ALTER TABLE role_history ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='role_history' AND policyname='rh_own_select') THEN
    CREATE POLICY rh_own_select ON role_history FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='role_history' AND policyname='rh_insert') THEN
    CREATE POLICY rh_insert     ON role_history FOR INSERT WITH CHECK (true);
  END IF;
END $$;

-- ── c) activity_log ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity_log (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  activity_type  text        NOT NULL,
  community_id   uuid,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_al_user ON activity_log(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_al_type ON activity_log(activity_type);
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='activity_log' AND policyname='al_own_select') THEN
    CREATE POLICY al_own_select ON activity_log FOR SELECT USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='activity_log' AND policyname='al_insert') THEN
    CREATE POLICY al_insert     ON activity_log FOR INSERT WITH CHECK (true);
  END IF;
END $$;

-- ── d) birthday_contributions ────────────────────────────────────
CREATE TABLE IF NOT EXISTS birthday_contributions (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  contributor_id    uuid        NOT NULL REFERENCES profiles(id),
  recipient_id      uuid        NOT NULL REFERENCES profiles(id),
  community_id      uuid,
  amount            numeric(12,2) NOT NULL,
  surcharge         numeric(12,2) NOT NULL DEFAULT 0,
  total_charged     numeric(12,2) NOT NULL,
  message           text,
  contribution_date date        NOT NULL DEFAULT CURRENT_DATE,
  due_date          date        NOT NULL,
  days_early        integer     NOT NULL DEFAULT 0,
  status            text        NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','paid','missed','grace')),
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bc_recipient ON birthday_contributions(recipient_id, contribution_date DESC);
CREATE INDEX IF NOT EXISTS idx_bc_contributor ON birthday_contributions(contributor_id, due_date);
CREATE INDEX IF NOT EXISTS idx_bc_due ON birthday_contributions(due_date, status);
ALTER TABLE birthday_contributions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='birthday_contributions' AND policyname='bc_auth_select') THEN
    CREATE POLICY bc_auth_select ON birthday_contributions FOR SELECT USING (auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='birthday_contributions' AND policyname='bc_own_insert') THEN
    CREATE POLICY bc_own_insert  ON birthday_contributions FOR INSERT WITH CHECK (auth.uid() = contributor_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='birthday_contributions' AND policyname='bc_service_update') THEN
    CREATE POLICY bc_service_update ON birthday_contributions FOR UPDATE WITH CHECK (true);
  END IF;
END $$;

-- ── e) birthday_progress ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS birthday_progress (
  id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid          NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  birthday_year    integer       NOT NULL,
  target_amount    numeric(12,2) NOT NULL DEFAULT 0,
  collected_amount numeric(12,2) NOT NULL DEFAULT 0,
  voluntary_gifts  numeric(12,2) NOT NULL DEFAULT 0,
  window_opens_at  timestamptz,
  birthday_date    date,
  is_active        boolean       NOT NULL DEFAULT false,
  created_at       timestamptz   NOT NULL DEFAULT now(),
  updated_at       timestamptz   NOT NULL DEFAULT now(),
  UNIQUE (user_id, birthday_year)
);
CREATE INDEX IF NOT EXISTS idx_bp_active ON birthday_progress(is_active, birthday_date) WHERE is_active = true;
ALTER TABLE birthday_progress ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='birthday_progress' AND policyname='bp_auth_select') THEN
    CREATE POLICY bp_auth_select ON birthday_progress FOR SELECT USING (auth.role() = 'authenticated');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='birthday_progress' AND policyname='bp_all') THEN
    CREATE POLICY bp_all         ON birthday_progress FOR ALL   WITH CHECK (true);
  END IF;
END $$;

-- ── f) Add missing profile columns ───────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS account_health             integer       DEFAULT 60;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS total_contributed_this_year numeric(12,2) DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_activity_at           timestamptz;

-- ── g) Function: calculate_health_change ─────────────────────────
CREATE OR REPLACE FUNCTION calculate_health_change(
  p_user_id uuid,
  p_reason  text
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_delta   integer;
  v_current integer;
  v_new     integer;
BEGIN
  v_delta := CASE p_reason
    WHEN 'contribution_3plus_days_early' THEN  5
    WHEN 'contribution_1_2_days_early'   THEN  3
    WHEN 'contribution_on_due_date'      THEN  2
    WHEN 'contribution_after_due_date'   THEN  0
    WHEN 'above_community_average'       THEN  5
    WHEN 'voluntary_gift_sent'           THEN  5
    WHEN '30_day_clean_record'           THEN  2
    WHEN 'missed_contribution'           THEN -15
    WHEN 'wallet_unfunded_on_due_date'   THEN  -2
    WHEN '30_day_inactivity'             THEN -10
    WHEN 'left_and_rejoined_community'   THEN -10
    ELSE 0
  END;

  SELECT COALESCE(account_health, 60) INTO v_current FROM profiles WHERE id = p_user_id;
  v_new := GREATEST(0, LEAST(100, v_current + v_delta));

  UPDATE profiles SET account_health = v_new, last_activity_at = now() WHERE id = p_user_id;

  IF v_delta <> 0 THEN
    INSERT INTO account_health_log(user_id, change_amount, reason)
    VALUES (p_user_id, v_delta, p_reason);
  END IF;

  RETURN v_new;
END;
$$;

-- ── h) Function: check_role_upgrade ──────────────────────────────
CREATE OR REPLACE FUNCTION check_role_upgrade(p_user_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_profile      record;
  v_current_role text;
  v_new_role     text;
  v_days         numeric;
  v_count        integer;
BEGIN
  SELECT id, role, created_at, account_health, community_id
  INTO v_profile FROM profiles WHERE id = p_user_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  v_current_role := COALESCE(v_profile.role, 'newcomer');
  v_new_role     := v_current_role;

  IF v_current_role IN ('odogwu','legend') THEN RETURN v_current_role; END IF;

  -- ── NEWCOMER → CONTRIBUTOR ──────────────────────────────────
  IF v_current_role = 'newcomer' THEN
    -- 90-day tenure
    IF EXTRACT(EPOCH FROM (now() - v_profile.created_at))/86400 < 90 THEN RETURN v_current_role; END IF;
    -- AH reached 70 at least once
    IF COALESCE(v_profile.account_health, 60) < 70 THEN RETURN v_current_role; END IF;
    -- 3 months with contributions
    SELECT COUNT(DISTINCT TO_CHAR(contribution_date,'YYYY-MM'))
    INTO v_count
    FROM birthday_contributions
    WHERE contributor_id = p_user_id AND status = 'paid'
      AND contribution_date >= now() - INTERVAL '90 days';
    IF v_count < 3 THEN RETURN v_current_role; END IF;
    -- 60 chat messages in any 3-month window
    SELECT COUNT(*) INTO v_count FROM activity_log
    WHERE user_id = p_user_id
      AND activity_type IN ('chat_message','direct_message')
      AND created_at >= now() - INTERVAL '90 days';
    IF v_count < 60 THEN RETURN v_current_role; END IF;
    v_new_role := 'contributor';

  -- ── CONTRIBUTOR → RELIABLE ──────────────────────────────────
  ELSIF v_current_role = 'contributor' THEN
    -- Held contributor 3+ months
    SELECT COALESCE(EXTRACT(EPOCH FROM (now() - MAX(changed_at)))/86400, 0)
    INTO v_days FROM role_history WHERE user_id = p_user_id AND new_role = 'contributor';
    IF v_days < 90 THEN RETURN v_current_role; END IF;
    -- AH > 75
    IF COALESCE(v_profile.account_health, 60) <= 75 THEN RETURN v_current_role; END IF;
    -- Zero missed last 3 months
    SELECT COUNT(*) INTO v_count FROM birthday_contributions
    WHERE contributor_id = p_user_id AND status = 'missed'
      AND due_date >= CURRENT_DATE - INTERVAL '90 days';
    IF v_count > 0 THEN RETURN v_current_role; END IF;
    v_new_role := 'reliable';

  -- ── RELIABLE → CHAMPION ─────────────────────────────────────
  ELSIF v_current_role = 'reliable' THEN
    SELECT COALESCE(EXTRACT(EPOCH FROM (now() - MAX(changed_at)))/86400, 0)
    INTO v_days FROM role_history WHERE user_id = p_user_id AND new_role = 'reliable';
    IF v_days < 180 THEN RETURN v_current_role; END IF;
    IF COALESCE(v_profile.account_health, 60) <= 82 THEN RETURN v_current_role; END IF;
    SELECT COUNT(*) INTO v_count FROM birthday_contributions
    WHERE contributor_id = p_user_id AND status = 'missed'
      AND due_date >= CURRENT_DATE - INTERVAL '180 days';
    IF v_count > 0 THEN RETURN v_current_role; END IF;
    v_new_role := 'champion';

  -- ── CHAMPION → ODOGWU ───────────────────────────────────────
  ELSIF v_current_role = 'champion' THEN
    SELECT COALESCE(EXTRACT(EPOCH FROM (now() - MAX(changed_at)))/86400, 0)
    INTO v_days FROM role_history WHERE user_id = p_user_id AND new_role = 'champion';
    IF v_days < 365 THEN RETURN v_current_role; END IF;
    IF COALESCE(v_profile.account_health, 60) <= 90 THEN RETURN v_current_role; END IF;
    SELECT COUNT(*) INTO v_count FROM birthday_contributions
    WHERE contributor_id = p_user_id AND status = 'missed'
      AND due_date >= CURRENT_DATE - INTERVAL '365 days';
    IF v_count > 0 THEN RETURN v_current_role; END IF;
    v_new_role := 'odogwu';
  END IF;

  -- Apply upgrade
  IF v_new_role <> v_current_role THEN
    UPDATE profiles SET role = v_new_role WHERE id = p_user_id;
    INSERT INTO role_history(user_id, old_role, new_role) VALUES (p_user_id, v_current_role, v_new_role);
    INSERT INTO notifications(user_id, title, message, type)
    VALUES (
      p_user_id,
      '🏆 Role upgraded to ' || INITCAP(v_new_role) || '!',
      'Congratulations! You have advanced from ' || INITCAP(v_current_role) || ' to ' || INITCAP(v_new_role) ||
      '. Keep contributing to maintain your standing.',
      'success'
    );
  END IF;

  RETURN v_new_role;
END;
$$;

-- ── i) Function: get_birthday_progress ───────────────────────────
CREATE OR REPLACE FUNCTION get_birthday_progress(
  p_user_id uuid,
  p_year    integer DEFAULT NULL
) RETURNS TABLE (
  target_amount    numeric,
  collected_amount numeric,
  voluntary_gifts  numeric,
  percentage       numeric,
  is_active        boolean,
  window_opens_at  timestamptz,
  birthday_date    date
)
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    bp.target_amount,
    bp.collected_amount,
    bp.voluntary_gifts,
    CASE WHEN bp.target_amount > 0
      THEN ROUND(((bp.collected_amount + bp.voluntary_gifts) / bp.target_amount) * 100, 1)
      ELSE 0
    END                 AS percentage,
    bp.is_active,
    bp.window_opens_at,
    bp.birthday_date
  FROM birthday_progress bp
  WHERE bp.user_id = p_user_id
    AND bp.birthday_year = COALESCE(p_year, EXTRACT(YEAR FROM now())::integer);
END;
$$;

-- ── j) Function: process_birthday_payout_v2 ──────────────────────
CREATE OR REPLACE FUNCTION process_birthday_payout_v2(
  p_user_id      uuid,
  p_birthday_date date DEFAULT CURRENT_DATE
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_year          integer := EXTRACT(YEAR FROM p_birthday_date)::integer;
  v_contributions numeric;
  v_gifts         numeric;
  v_total         numeric;
  v_txn_id        text;
  v_name          text;
BEGIN
  SELECT COALESCE(SUM(amount), 0) INTO v_contributions
  FROM birthday_contributions
  WHERE recipient_id = p_user_id
    AND EXTRACT(YEAR FROM contribution_date)::integer = v_year
    AND status = 'paid';

  SELECT COALESCE(voluntary_gifts, 0) INTO v_gifts
  FROM birthday_progress WHERE user_id = p_user_id AND birthday_year = v_year;

  v_total := v_contributions + COALESCE(v_gifts, 0);

  IF v_total <= 0 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'no_contributions', 'total', 0);
  END IF;

  v_txn_id := 'TXN-' || TO_CHAR(p_birthday_date, 'YYYYMMDD') || '-' ||
              UPPER(SUBSTRING(MD5(p_user_id::text || p_birthday_date::text) FROM 1 FOR 8));

  SELECT full_name INTO v_name FROM profiles WHERE id = p_user_id;

  UPDATE profiles SET wallet_balance = COALESCE(wallet_balance, 0) + v_total WHERE id = p_user_id;

  INSERT INTO transactions(user_id, type, amount, cely_amount, description, status)
  VALUES (p_user_id, 'credit', v_total, 0,
    v_txn_id || ' — Birthday payout ₦' || TO_CHAR(v_contributions,'FM999G999D99') ||
    ' contributions + ₦' || TO_CHAR(COALESCE(v_gifts,0),'FM999G999D99') || ' gifts',
    'completed');

  UPDATE birthday_progress
  SET is_active = false, updated_at = now()
  WHERE user_id = p_user_id AND birthday_year = v_year;

  INSERT INTO notifications(user_id, title, message, type)
  VALUES (p_user_id,
    '🎉 Birthday payout received!',
    'Happy Birthday, ' || v_name || '! ₦' || TO_CHAR(v_total,'FM999G999D99') ||
    ' has been credited to your wallet. Ref: ' || v_txn_id,
    'success');

  RETURN jsonb_build_object(
    'success', true, 'total', v_total,
    'contributions', v_contributions, 'gifts', v_gifts,
    'txn_id', v_txn_id
  );
END;
$$;

-- ── k) Function: run_daily_birthday_engine ───────────────────────
CREATE OR REPLACE FUNCTION run_daily_birthday_engine()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
  v_today        date := CURRENT_DATE;
  v_alerts       int  := 0;
  v_payouts      int  := 0;
  v_health_upd   int  := 0;
  v_inactivity   int  := 0;
  v_upgrades     int  := 0;
  v_rec          record;
  v_bday         date;
  v_window_days  int;
  v_opens_at     date;
  v_target       numeric;
  v_payout_res   jsonb;
  v_old_role     text;
  v_new_role     text;
BEGIN
  -- 1. Birthday windows and payouts
  FOR v_rec IN
    SELECT id, full_name, date_of_birth, account_health, community_id
    FROM profiles
    WHERE date_of_birth IS NOT NULL AND is_verified = true AND community_id IS NOT NULL
  LOOP
    BEGIN
      v_bday := MAKE_DATE(
        EXTRACT(YEAR FROM v_today)::int,
        EXTRACT(MONTH FROM v_rec.date_of_birth)::int,
        EXTRACT(DAY   FROM v_rec.date_of_birth)::int
      );
    EXCEPTION WHEN OTHERS THEN CONTINUE; END;

    v_window_days := CASE WHEN COALESCE(v_rec.account_health, 60) >= 95 THEN 5 ELSE 3 END;
    v_opens_at    := v_bday - v_window_days;

    -- Open window
    IF v_today = v_opens_at THEN
      SELECT COALESCE(SUM(bc.amount), 0) INTO v_target
      FROM birthday_contributions bc
      WHERE bc.contributor_id = v_rec.id
        AND EXTRACT(YEAR FROM bc.contribution_date)::int = EXTRACT(YEAR FROM v_today)::int
        AND bc.status = 'paid';

      INSERT INTO birthday_progress(user_id, birthday_year, target_amount, collected_amount, voluntary_gifts, window_opens_at, birthday_date, is_active)
      VALUES (v_rec.id, EXTRACT(YEAR FROM v_today)::int, v_target, 0, 0, v_opens_at::timestamptz, v_bday, true)
      ON CONFLICT (user_id, birthday_year) DO UPDATE
        SET target_amount = EXCLUDED.target_amount,
            window_opens_at = EXCLUDED.window_opens_at,
            birthday_date = EXCLUDED.birthday_date,
            is_active = true,
            updated_at = now();

      INSERT INTO notifications(user_id, title, message, type, action_url)
      SELECT cm.user_id,
        '🎂 ' || v_rec.full_name || '''s birthday in ' || v_window_days || ' days!',
        'Contribute to ' || v_rec.full_name || '''s birthday payout. Window is now open.',
        'birthday', '/contribute/' || v_rec.id
      FROM community_members cm
      WHERE cm.community_id = v_rec.community_id AND cm.user_id <> v_rec.id;

      v_alerts := v_alerts + 1;
    END IF;

    -- Process payout on birthday
    IF v_today = v_bday THEN
      v_payout_res := process_birthday_payout_v2(v_rec.id, v_today);
      IF (v_payout_res->>'success')::boolean THEN v_payouts := v_payouts + 1; END IF;
    END IF;
  END LOOP;

  -- 2. 30-day inactivity penalty
  FOR v_rec IN
    SELECT id FROM profiles
    WHERE created_at < now() - INTERVAL '30 days'
      AND (last_activity_at IS NULL OR last_activity_at < now() - INTERVAL '30 days')
  LOOP
    PERFORM calculate_health_change(v_rec.id, '30_day_inactivity');
    v_inactivity := v_inactivity + 1;
  END LOOP;

  -- 3. 30-day clean record bonus
  FOR v_rec IN
    SELECT DISTINCT bc.contributor_id AS id
    FROM birthday_contributions bc
    WHERE bc.contribution_date >= v_today - INTERVAL '30 days'
      AND bc.status = 'paid'
      AND NOT EXISTS (
        SELECT 1 FROM birthday_contributions bad
        WHERE bad.contributor_id = bc.contributor_id
          AND bad.status = 'missed'
          AND bad.due_date >= v_today - INTERVAL '30 days'
      )
  LOOP
    PERFORM calculate_health_change(v_rec.id, '30_day_clean_record');
    v_health_upd := v_health_upd + 1;
  END LOOP;

  -- 4. Role upgrade checks
  FOR v_rec IN
    SELECT id, role FROM profiles
    WHERE is_verified = true AND role NOT IN ('odogwu','legend')
  LOOP
    v_old_role := v_rec.role;
    v_new_role := check_role_upgrade(v_rec.id);
    IF COALESCE(v_new_role,'') <> COALESCE(v_old_role,'') THEN v_upgrades := v_upgrades + 1; END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'date',                v_today::text,
    'alerts_sent',         v_alerts,
    'payouts_done',        v_payouts,
    'health_updates',      v_health_upd,
    'inactivity_penalties',v_inactivity,
    'role_upgrades',       v_upgrades
  );
END;
$$;

-- Columns the Celeray 1 pages read that the original migration did not add.
ALTER TABLE birthday_progress ADD COLUMN IF NOT EXISTS contributor_count integer NOT NULL DEFAULT 0;
ALTER TABLE birthday_progress ADD COLUMN IF NOT EXISTS payout_processed boolean NOT NULL DEFAULT false;
