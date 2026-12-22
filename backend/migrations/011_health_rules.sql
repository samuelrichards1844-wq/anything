-- Ported from Samuel's supabase/migrations/005_health_rules.sql for the Celeray backend:
-- Supabase roles map to celeray_authenticated / celeray_anon / celeray_service; realtime uses the change feed.

-- ════════════════════════════════════════════════════════════════
-- 005 · Account health counts ajo and dues
--
-- Run after 004. Safe to run more than once.
--
--   Ajo round paid by its due date      +2
--   Ajo round paid after its due date   -3
--   Ajo round still unpaid 7 days late -10
--   Dues or levy paid in full in time   +2
--   Dues or levy paid in full late      -3
--   Dues or levy unpaid when it closes -10
--
-- Each event counts once (health_events keys), so retries and re-runs
-- never apply a change twice. Loans already change health in 004:
-- +2 repaid on time, -5 overdue.
-- ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS health_events (
  key        text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  delta      integer NOT NULL,
  reason     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_health_events_user ON health_events (user_id, created_at DESC);
ALTER TABLE health_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS health_events_own ON health_events;
CREATE POLICY health_events_own ON health_events FOR SELECT USING (auth.uid() = user_id);

-- Applies a health change once per key. Returns true when it applied.
CREATE OR REPLACE FUNCTION health_once(p_key text, p_user uuid, p_delta int, p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO health_events (key, user_id, delta, reason) VALUES (p_key, p_user, p_delta, p_reason)
  ON CONFLICT (key) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM health_change(p_user, p_delta, p_reason);
  IF p_delta < 0 THEN
    PERFORM notify(p_user, 'Account health ' || p_delta, p_reason, 'health', '/profile/health');
  END IF;
  RETURN true;
END $$;

-- ── Ajo: on time or late, as each round is paid ──────────────────
CREATE OR REPLACE FUNCTION health_on_ajo_paid() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c ajo_cycles; g ajo_groups;
BEGIN
  SELECT * INTO c FROM ajo_cycles WHERE group_id = NEW.group_id AND cycle = NEW.cycle;
  SELECT * INTO g FROM ajo_groups WHERE id = NEW.group_id;
  IF c.group_id IS NULL OR g.id IS NULL THEN RETURN NEW; END IF;
  IF (NEW.paid_at AT TIME ZONE 'Africa/Lagos')::date <= c.due_date THEN
    PERFORM health_once('ajo:' || NEW.group_id || ':' || NEW.cycle || ':' || NEW.user_id, NEW.user_id, 2,
      g.name || ' ajo, round ' || NEW.cycle || ' paid on time');
  ELSE
    PERFORM health_once('ajo:' || NEW.group_id || ':' || NEW.cycle || ':' || NEW.user_id, NEW.user_id, -3,
      g.name || ' ajo, round ' || NEW.cycle || ' paid late');
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'ajo health skipped: %', SQLERRM;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_health_ajo ON ajo_contributions;
CREATE TRIGGER trg_health_ajo AFTER INSERT ON ajo_contributions
  FOR EACH ROW EXECUTE FUNCTION health_on_ajo_paid();

-- ── Dues and levies: counted once the member has paid in full ────
CREATE OR REPLACE FUNCTION health_on_dues_paid() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c community_collections; v_paid numeric;
BEGIN
  SELECT * INTO c FROM community_collections WHERE id = NEW.collection_id;
  IF c.id IS NULL OR c.kind NOT IN ('dues', 'levy') OR c.amount IS NULL THEN RETURN NEW; END IF;
  SELECT coalesce(sum(amount), 0) INTO v_paid FROM collection_payments
   WHERE collection_id = NEW.collection_id AND user_id = NEW.user_id;
  IF v_paid < c.amount THEN RETURN NEW; END IF;
  IF c.closes_on IS NULL OR (NEW.paid_at AT TIME ZONE 'Africa/Lagos')::date <= c.closes_on THEN
    PERFORM health_once('dues:' || c.id || ':' || NEW.user_id, NEW.user_id, 2, c.title || ' paid on time');
  ELSE
    PERFORM health_once('dues:' || c.id || ':' || NEW.user_id, NEW.user_id, -3, c.title || ' paid late');
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'dues health skipped: %', SQLERRM;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_health_dues ON collection_payments;
CREATE TRIGGER trg_health_dues AFTER INSERT ON collection_payments
  FOR EACH ROW EXECUTE FUNCTION health_on_dues_paid();

-- ── Daily: missed rounds and unpaid dues ─────────────────────────
-- Keys are shared with the triggers, so a round paid after being marked
-- missed does not also count as "paid late".
CREATE OR REPLACE FUNCTION health_daily_run()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_today date := (now() AT TIME ZONE 'Africa/Lagos')::date; v_ajo int := 0; v_dues int := 0;
BEGIN
  FOR r IN
    SELECT g.id AS group_id, g.name, c.cycle, m.user_id
      FROM ajo_cycles c
      JOIN ajo_groups g ON g.id = c.group_id AND g.status IN ('running', 'completed')
      JOIN ajo_members m ON m.group_id = c.group_id
     WHERE c.due_date <= v_today - 7
       AND NOT EXISTS (SELECT 1 FROM ajo_contributions x
                        WHERE x.group_id = c.group_id AND x.cycle = c.cycle AND x.user_id = m.user_id)
  LOOP
    IF health_once('ajo:' || r.group_id || ':' || r.cycle || ':' || r.user_id, r.user_id, -10,
                   r.name || ' ajo, round ' || r.cycle || ' missed') THEN v_ajo := v_ajo + 1; END IF;
  END LOOP;

  FOR r IN
    SELECT c.id, c.title, p.id AS user_id
      FROM community_collections c
      JOIN profiles p ON p.community_id = c.community_id AND p.created_at < c.created_at
     WHERE c.kind IN ('dues', 'levy') AND c.amount IS NOT NULL
       AND c.closes_on IS NOT NULL AND c.closes_on < v_today
       AND coalesce((SELECT sum(amount) FROM collection_payments x
                      WHERE x.collection_id = c.id AND x.user_id = p.id), 0) < c.amount
  LOOP
    IF health_once('dues:' || r.id || ':' || r.user_id, r.user_id, -10, r.title || ' not paid by its closing date') THEN
      v_dues := v_dues + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'ajo_missed', v_ajo, 'dues_missed', v_dues);
END $$;

-- ── What a lender may see: the borrower's recent health changes ──
-- Only for a loan the caller is lending on, and only while it is open.
CREATE OR REPLACE FUNCTION borrower_health_log(p_loan_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l loans; v jsonb;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id;
  IF l.id IS NULL OR l.lender_id IS DISTINCT FROM auth.uid()
     OR l.status NOT IN ('requested', 'approved', 'active', 'overdue') THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_allowed');
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('delta', change_amount, 'reason', reason, 'at', created_at)
                            ORDER BY created_at DESC), '[]'::jsonb)
    INTO v
    FROM (SELECT change_amount, reason, created_at FROM account_health_log
           WHERE user_id = l.borrower_id ORDER BY created_at DESC LIMIT 10) s;
  RETURN jsonb_build_object('success', true, 'items', v);
END $$;

-- ── Access ───────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION health_once(text, uuid, int, text) FROM PUBLIC, celeray_anon, celeray_authenticated;
REVOKE ALL ON FUNCTION health_on_ajo_paid() FROM PUBLIC, celeray_anon, celeray_authenticated;
REVOKE ALL ON FUNCTION health_on_dues_paid() FROM PUBLIC, celeray_anon, celeray_authenticated;
REVOKE ALL ON FUNCTION health_daily_run() FROM PUBLIC, celeray_anon, celeray_authenticated;
REVOKE ALL ON FUNCTION borrower_health_log(uuid) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION health_once(text, uuid, int, text), health_daily_run() TO celeray_service;
GRANT EXECUTE ON FUNCTION borrower_health_log(uuid) TO celeray_authenticated, celeray_service;
REVOKE INSERT, UPDATE, DELETE ON health_events FROM celeray_anon, celeray_authenticated;

-- ── Close two older holes from 001 ───────────────────────────────
-- Members could call calculate_health_change() on themselves and raise
-- their own score, and could write any row into account_health_log.
-- The app only calls it with the service role, which keeps access.
DO $$ BEGIN
  IF to_regprocedure('calculate_health_change(uuid, text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION calculate_health_change(uuid, text) FROM PUBLIC, celeray_anon, celeray_authenticated;
    GRANT EXECUTE ON FUNCTION calculate_health_change(uuid, text) TO celeray_service;
  END IF;
END $$;
DROP POLICY IF EXISTS ahl_insert ON account_health_log;
