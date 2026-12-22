-- Ported from Samuel's supabase/migrations/004_money_community_market.sql for the Celeray backend:
-- Supabase roles map to celeray_authenticated / celeray_anon / celeray_service; realtime uses the change feed.

-- ================================================================
-- CELERAY 2.0 — Migration 004: community money and the loan Market
-- Run once in the Supabase SQL Editor. Safe to re-run.
--
--   * a double-entry ledger behind every balance change made here
--   * Contributions: the community wallet, collections (dues, levies, projects,
--     anything a community makes up) and withdrawals that members vote on
--   * Celebrations beyond birthdays: collections that pay a member directly
--   * Ajo: rotating savings groups
--   * Market: loan ads, requests, agreements, repayments, disputes and ratings
--
-- Every money change runs in a SECURITY DEFINER function acting as auth.uid().
-- The app can read these tables (row level security) but never write them.
-- Internal helpers are revoked from app users so nobody can post to the ledger.
-- ================================================================

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'celeray_service') THEN CREATE ROLE celeray_service NOLOGIN; END IF;
END $$;
GRANT celeray_service TO CURRENT_USER;

-- ── Settings (fees are placeholders until decided) ───────────────
CREATE TABLE IF NOT EXISTS platform_settings (
  key        text PRIMARY KEY,
  value      numeric NOT NULL,
  note       text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform_settings (key, value, note) VALUES
  ('loan_rate_cap_pct_30d', 10,  'Highest flat interest a lender may charge per 30 days (%)'),
  ('loan_platform_fee_pct', 10,  'Platform share of interest (%), half from the borrower, half from the lender'),
  ('loan_pool_share_pct',   20,  'Share of platform fees kept in the default protection pool (%)'),
  ('loan_grace_days',       3,   'Days after a due date before late fees start'),
  ('loan_approval_minutes', 10,  'Time a lender has to approve a request'),
  ('loan_sign_minutes',     30,  'Time a borrower has to sign after approval'),
  ('ajo_payout_fee_pct',    1,   'Fee on each ajo payout (%)'),
  ('withdrawal_votes',      4,   'Members at Reliable tier or above who must support a community withdrawal'),
  ('withdrawal_open_days',  3,   'Days a withdrawal request stays open for votes')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION setting(p_key text) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT value FROM platform_settings WHERE key = p_key $$;

-- ── New columns on existing tables ───────────────────────────────
ALTER TABLE profiles        ADD COLUMN IF NOT EXISTS balance_locked  numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE profiles        ADD COLUMN IF NOT EXISTS ajo_savings     numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE profiles        ADD COLUMN IF NOT EXISTS loan_restricted boolean NOT NULL DEFAULT false;
ALTER TABLE profiles        ADD COLUMN IF NOT EXISTS market_role     text;
ALTER TABLE sub_communities ADD COLUMN IF NOT EXISTS wallet_balance  numeric(14,2) NOT NULL DEFAULT 0;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_market_role_check') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_market_role_check
      CHECK (market_role IS NULL OR market_role IN ('borrower', 'lender', 'business_lender'));
  END IF;
END $$;

-- New activity types (ajo, dues, loans) must be allowed in transactions.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'public.transactions'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) ILIKE '%type%' LOOP
    EXECUTE format('ALTER TABLE transactions DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

-- ── Small helpers ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION require_user() RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Log in to continue' USING ERRCODE = '42501'; END IF;
  RETURN auth.uid();
END $$;

CREATE OR REPLACE FUNCTION money_error(p_message text) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$ SELECT jsonb_build_object('success', false, 'error', p_message) $$;

CREATE OR REPLACE FUNCTION fmt_naira(p numeric) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT '₦' || to_char(p, 'FM999G999G999G990') $$;

CREATE OR REPLACE FUNCTION my_community_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT community_id FROM profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION is_community_mod(p_community_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (SELECT 1 FROM sub_communities WHERE id = p_community_id AND mod_id = auth.uid()) $$;

CREATE OR REPLACE FUNCTION is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT coalesce((SELECT is_admin FROM profiles WHERE id = auth.uid()), false) $$;

CREATE OR REPLACE FUNCTION role_rank(p_role text) RETURNS int
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE lower(coalesce(p_role, '')) WHEN 'contributor' THEN 1 WHEN 'reliable' THEN 2
    WHEN 'champion' THEN 3 WHEN 'odogwu' THEN 4 WHEN 'legend' THEN 5 ELSE 0 END
$$;

-- Same ladder as lib/money/tiers.ts.
CREATE OR REPLACE FUNCTION tier_loan_limit(p_role text, p_market_role text) RETURNS numeric
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_market_role = 'business_lender' THEN 5000000
    ELSE CASE role_rank(p_role) WHEN 1 THEN 150000 WHEN 2 THEN 300000 WHEN 3 THEN 450000
      WHEN 4 THEN 1000000 WHEN 5 THEN 1000000 ELSE 50000 END END
$$;

-- Verification: 1 = identity (NIN) checked, 2 = also a bank account saved.
CREATE OR REPLACE FUNCTION verification_level(p_user uuid) RETURNS int
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_verified boolean; v_bank boolean := false;
BEGIN
  SELECT coalesce(is_verified, false) INTO v_verified FROM profiles WHERE id = p_user;
  IF NOT coalesce(v_verified, false) THEN RETURN 0; END IF;
  BEGIN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM saved_bank_accounts WHERE user_id = $1)' INTO v_bank USING p_user;
  EXCEPTION WHEN undefined_table OR undefined_column THEN v_bank := false; END;
  RETURN CASE WHEN v_bank THEN 2 ELSE 1 END;
END $$;

-- Activity and notifications never block a money change: the ledger is the record.
CREATE OR REPLACE FUNCTION log_txn(p_user uuid, p_type text, p_amount numeric, p_description text, p_reference text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO transactions (user_id, type, amount, description, reference, status)
    VALUES (p_user, p_type, abs(p_amount), p_description,
            coalesce(p_reference, upper(p_type) || '-' || to_char(now(), 'YYMMDDHH24MISS') || '-' || substr(md5(random()::text), 1, 6)),
            'completed');
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'log_txn skipped: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION notify(p_user uuid, p_title text, p_message text, p_type text, p_url text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO notifications (user_id, title, message, type, action_url) VALUES (p_user, p_title, p_message, p_type, p_url);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify skipped: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION health_change(p_user uuid, p_delta int, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE profiles SET account_health = greatest(0, least(100, coalesce(account_health, 50) + p_delta)) WHERE id = p_user;
  BEGIN
    INSERT INTO account_health_log (user_id, change_amount, reason) VALUES (p_user, p_delta, p_reason);
  EXCEPTION WHEN OTHERS THEN NULL; END;
END $$;

-- ── Ledger ───────────────────────────────────────────────────────
-- Accounts: 'user:<id>:available' (wallet_balance), 'user:<id>:locked' (balance_locked),
-- 'user:<id>:ajo', 'ajo:<group>', 'community:<id>', 'platform:fees', 'platform:pool'.
CREATE TABLE IF NOT EXISTS ledger_journals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind            text NOT NULL,
  idempotency_key text UNIQUE,
  description     text,
  created_by      uuid,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ledger_entries (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journal_id uuid NOT NULL REFERENCES ledger_journals(id),
  account    text NOT NULL,
  user_id    uuid,
  amount     numeric(14,2) NOT NULL CHECK (amount <> 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_entries_account_idx ON ledger_entries (account, created_at);
CREATE INDEX IF NOT EXISTS ledger_entries_user_idx ON ledger_entries (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION ledger_no_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'The ledger is append-only'; END $$;
DROP TRIGGER IF EXISTS ledger_entries_append_only ON ledger_entries;
CREATE TRIGGER ledger_entries_append_only BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_no_change();
DROP TRIGGER IF EXISTS ledger_journals_append_only ON ledger_journals;
CREATE TRIGGER ledger_journals_append_only BEFORE UPDATE OR DELETE ON ledger_journals
  FOR EACH ROW EXECUTE FUNCTION ledger_no_change();

CREATE OR REPLACE FUNCTION ledger_check_balanced() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v numeric;
BEGIN
  SELECT coalesce(sum(amount), 0) INTO v FROM ledger_entries WHERE journal_id = NEW.journal_id;
  IF v <> 0 THEN RAISE EXCEPTION 'Ledger journal % does not balance (%)', NEW.journal_id, v; END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS ledger_entries_balanced ON ledger_entries;
CREATE CONSTRAINT TRIGGER ledger_entries_balanced AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger_check_balanced();

-- Applies a change to a member's cached balance; raises 'insufficient_funds' below zero.
CREATE OR REPLACE FUNCTION apply_pot(p_user uuid, p_pot text, p_amount numeric) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v numeric;
BEGIN
  IF p_pot = 'available' THEN
    UPDATE profiles SET wallet_balance = coalesce(wallet_balance, 0) + p_amount WHERE id = p_user RETURNING wallet_balance INTO v;
  ELSIF p_pot = 'locked' THEN
    UPDATE profiles SET balance_locked = coalesce(balance_locked, 0) + p_amount WHERE id = p_user RETURNING balance_locked INTO v;
  ELSIF p_pot = 'ajo' THEN
    UPDATE profiles SET ajo_savings = coalesce(ajo_savings, 0) + p_amount WHERE id = p_user RETURNING ajo_savings INTO v;
  ELSE
    RAISE EXCEPTION 'Unknown pot %', p_pot;
  END IF;
  IF v IS NULL THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v < 0 THEN RAISE EXCEPTION 'insufficient_funds'; END IF;
END $$;

-- Posts a balanced journal. p_lines: [{account, amount}]. Returns NULL if p_key was used before.
CREATE OR REPLACE FUNCTION post_journal(p_kind text, p_key text, p_description text, p_lines jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; l jsonb; v_acct text; v_amt numeric; v_parts text[]; v_bal numeric;
BEGIN
  INSERT INTO ledger_journals (kind, idempotency_key, description, created_by)
    VALUES (p_kind, p_key, p_description, auth.uid())
    ON CONFLICT (idempotency_key) DO NOTHING RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN NULL; END IF;
  FOR l IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    v_acct := l->>'account';
    v_amt := round((l->>'amount')::numeric, 2);
    CONTINUE WHEN v_amt = 0;
    v_parts := string_to_array(v_acct, ':');
    INSERT INTO ledger_entries (journal_id, account, user_id, amount)
      VALUES (v_id, v_acct, CASE WHEN v_parts[1] = 'user' THEN v_parts[2]::uuid END, v_amt);
    IF v_parts[1] = 'user' THEN PERFORM apply_pot(v_parts[2]::uuid, v_parts[3], v_amt); END IF;
    IF v_parts[1] = 'community' THEN
      UPDATE sub_communities SET wallet_balance = wallet_balance + v_amt WHERE id = v_parts[2]::uuid RETURNING wallet_balance INTO v_bal;
      IF v_bal < 0 THEN RAISE EXCEPTION 'insufficient_funds'; END IF;
    END IF;
  END LOOP;
  RETURN v_id;
END $$;

-- ================================================================
-- CONTRIBUTIONS AND CELEBRATIONS: collections
-- A collection without a beneficiary pays the community wallet (dues, levies,
-- projects, custom). One with a beneficiary pays that member directly
-- (weddings, new babies, graduations, support in hard times).
-- ================================================================
CREATE TABLE IF NOT EXISTS community_collections (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id   uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  title          text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  description    text,
  kind           text NOT NULL DEFAULT 'levy'
                   CHECK (kind IN ('dues', 'levy', 'project', 'custom',
                                   'wedding', 'new_baby', 'graduation', 'anniversary', 'support', 'celebration')),
  amount         numeric(12,2) CHECK (amount IS NULL OR amount >= 100),   -- NULL: any amount
  allow_partial  boolean NOT NULL DEFAULT false,
  target         numeric(14,2) CHECK (target IS NULL OR target >= 100),
  closes_on      date,
  beneficiary_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_collections_idx ON community_collections (community_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS collection_payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES community_collections(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount        numeric(12,2) NOT NULL CHECK (amount > 0),
  note          text,
  receipt_no    text NOT NULL UNIQUE DEFAULT ('RCPT-' || upper(substr(md5(gen_random_uuid()::text), 1, 10))),
  paid_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS collection_payments_idx ON collection_payments (collection_id, user_id);

CREATE TABLE IF NOT EXISTS community_withdrawals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  amount        numeric(14,2) NOT NULL CHECK (amount > 0),
  purpose       text NOT NULL CHECK (char_length(purpose) BETWEEN 3 AND 160),
  payee         text,
  requested_by  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  votes_needed  integer NOT NULL DEFAULT 4,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'rejected', 'expired', 'cancelled')),
  open_until    timestamptz NOT NULL DEFAULT (now() + interval '3 days'),
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS community_withdrawal_votes (
  withdrawal_id uuid NOT NULL REFERENCES community_withdrawals(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  support       boolean NOT NULL,
  as_moderator  boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (withdrawal_id, user_id)
);

CREATE OR REPLACE FUNCTION collection_create(
  p_title text, p_kind text, p_amount numeric DEFAULT NULL, p_allow_partial boolean DEFAULT false,
  p_target numeric DEFAULT NULL, p_closes_on date DEFAULT NULL, p_beneficiary uuid DEFAULT NULL,
  p_description text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid; v_who text;
BEGIN
  IF v_comm IS NULL OR NOT (is_community_mod(v_comm) OR is_platform_admin()) THEN
    RETURN money_error('Only community admins can start a collection');
  END IF;
  IF p_closes_on IS NOT NULL AND p_closes_on < CURRENT_DATE THEN RETURN money_error('The closing date has passed'); END IF;
  IF p_beneficiary IS NOT NULL THEN
    IF p_kind IN ('dues', 'levy', 'project', 'custom') THEN RETURN money_error('Community collections pay the community wallet'); END IF;
    SELECT coalesce(username, full_name) INTO v_who FROM profiles WHERE id = p_beneficiary AND community_id = v_comm;
    IF v_who IS NULL THEN RETURN money_error('Pick a member of this community'); END IF;
  ELSIF p_kind NOT IN ('dues', 'levy', 'project', 'custom') THEN
    RETURN money_error('Pick who is being celebrated');
  END IF;
  INSERT INTO community_collections (community_id, title, description, kind, amount, allow_partial, target, closes_on, beneficiary_id, created_by)
    VALUES (v_comm, trim(p_title), nullif(trim(coalesce(p_description, '')), ''), p_kind, p_amount,
            coalesce(p_allow_partial, false) OR p_amount IS NULL, p_target, p_closes_on, p_beneficiary, v_me)
    RETURNING id INTO v_id;
  PERFORM notify(id, CASE WHEN p_beneficiary IS NULL THEN 'New collection: ' ELSE 'Celebrate with your community: ' END || trim(p_title),
                 CASE WHEN p_amount IS NULL THEN 'Give any amount' ELSE fmt_naira(p_amount) || ' each' END
                   || CASE WHEN p_closes_on IS NOT NULL THEN ' · closes ' || to_char(p_closes_on, 'DD Mon') ELSE '' END,
                 'community',
                 CASE WHEN p_beneficiary IS NULL THEN '/community/contributions/' || v_id ELSE '/community/celebrations/c/' || v_id END)
    FROM profiles WHERE community_id = v_comm AND id <> v_me;
  RETURN jsonb_build_object('success', true, 'collection_id', v_id);
EXCEPTION WHEN check_violation THEN RETURN money_error('Check the name (2–80 letters) and amounts (₦100 or more)');
END $$;

CREATE OR REPLACE FUNCTION collection_pay(p_collection_id uuid, p_amount numeric DEFAULT NULL, p_note text DEFAULT NULL, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); c community_collections%ROWTYPE; v_paid numeric; v_due numeric; v_amt numeric;
        v_receipt text; v_to text; v_payer text;
BEGIN
  SELECT * INTO c FROM community_collections WHERE id = p_collection_id;
  IF NOT FOUND OR c.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Collection not found'); END IF;
  IF c.status <> 'open' OR (c.closes_on IS NOT NULL AND c.closes_on < CURRENT_DATE) THEN RETURN money_error('This collection has closed'); END IF;
  IF c.beneficiary_id = v_me THEN RETURN money_error('This one is for you. Your community is celebrating you!'); END IF;
  SELECT coalesce(sum(amount), 0) INTO v_paid FROM collection_payments WHERE collection_id = c.id AND user_id = v_me;
  IF c.amount IS NULL THEN
    v_amt := p_amount;
    IF v_amt IS NULL OR v_amt < 100 THEN RETURN money_error('The smallest amount is ₦100'); END IF;
    IF v_amt > 1000000 THEN RETURN money_error('The largest single payment is ₦1,000,000'); END IF;
  ELSE
    v_due := c.amount - v_paid;
    IF v_due <= 0 THEN RETURN money_error('You have already paid this one'); END IF;
    v_amt := coalesce(p_amount, v_due);
    IF NOT c.allow_partial AND v_amt <> v_due THEN RETURN money_error('This collection takes full payment only'); END IF;
    IF v_amt <= 0 OR v_amt > v_due THEN RETURN money_error('Enter up to ' || fmt_naira(v_due)); END IF;
  END IF;
  v_to := CASE WHEN c.beneficiary_id IS NULL THEN 'community:' || c.community_id ELSE 'user:' || c.beneficiary_id || ':available' END;
  BEGIN
    IF post_journal(CASE WHEN c.beneficiary_id IS NULL THEN 'collection_payment' ELSE 'celebration_gift' END,
                    p_key, c.title, jsonb_build_array(
                      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -v_amt),
                      jsonb_build_object('account', v_to, 'amount', v_amt))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in your wallet. Add money first.'); END;
  INSERT INTO collection_payments (collection_id, user_id, amount, note) VALUES (c.id, v_me, v_amt, left(p_note, 280))
    RETURNING receipt_no INTO v_receipt;
  SELECT coalesce('@' || username, full_name) INTO v_payer FROM profiles WHERE id = v_me;
  IF c.beneficiary_id IS NULL THEN
    PERFORM log_txn(v_me, 'community_due', v_amt, c.title, v_receipt);
  ELSE
    PERFORM log_txn(v_me, 'gift_sent', v_amt, c.title || ' · gift to ' || (SELECT coalesce('@' || username, full_name) FROM profiles WHERE id = c.beneficiary_id), v_receipt);
    PERFORM log_txn(c.beneficiary_id, 'gift_received', v_amt, c.title || ' · gift from ' || v_payer, v_receipt || '-IN');
    PERFORM notify(c.beneficiary_id, v_payer || ' sent you ' || fmt_naira(v_amt), c.title || coalesce(' · "' || left(p_note, 80) || '"', ''),
                   'gift', '/community/celebrations/c/' || c.id);
  END IF;
  RETURN jsonb_build_object('success', true, 'receipt_no', v_receipt,
                            'remaining', CASE WHEN c.amount IS NULL THEN NULL ELSE c.amount - v_paid - v_amt END);
END $$;

CREATE OR REPLACE FUNCTION collection_close(p_collection_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c community_collections%ROWTYPE;
BEGIN
  PERFORM require_user();
  SELECT * INTO c FROM community_collections WHERE id = p_collection_id FOR UPDATE;
  IF NOT FOUND OR NOT (is_community_mod(c.community_id) OR is_platform_admin()) THEN RETURN money_error('Only community admins can close a collection'); END IF;
  UPDATE community_collections SET status = 'closed' WHERE id = c.id;
  RETURN jsonb_build_object('success', true);
END $$;

-- Members at Reliable tier or above who can vote on a withdrawal (not the person asking).
CREATE OR REPLACE FUNCTION withdrawal_voters(p_community uuid, p_except uuid) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM profiles WHERE community_id = p_community AND id IS DISTINCT FROM p_except AND role_rank(role) >= 2
$$;

CREATE OR REPLACE FUNCTION community_withdrawal_request(p_amount numeric, p_purpose text, p_payee text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid; v_need int; v_bal numeric;
BEGIN
  IF v_comm IS NULL OR NOT is_community_mod(v_comm) THEN RETURN money_error('Only the community admin can request a withdrawal'); END IF;
  SELECT wallet_balance INTO v_bal FROM sub_communities WHERE id = v_comm;
  IF p_amount IS NULL OR p_amount < 100 THEN RETURN money_error('The smallest withdrawal is ₦100'); END IF;
  IF p_amount > v_bal THEN RETURN money_error('The community wallet holds ' || fmt_naira(v_bal)); END IF;
  IF EXISTS (SELECT 1 FROM community_withdrawals WHERE community_id = v_comm AND status = 'open') THEN
    RETURN money_error('Another withdrawal is waiting for votes');
  END IF;
  -- Small communities may not have four Reliable members yet: ask for as many as exist, at least one.
  v_need := greatest(1, least(setting('withdrawal_votes')::int, withdrawal_voters(v_comm, v_me)));
  INSERT INTO community_withdrawals (community_id, amount, purpose, payee, requested_by, votes_needed, open_until)
    VALUES (v_comm, p_amount, trim(p_purpose), nullif(trim(coalesce(p_payee, '')), ''), v_me, v_need,
            now() + make_interval(days => setting('withdrawal_open_days')::int))
    RETURNING id INTO v_id;
  PERFORM notify(id, 'Withdrawal request · ' || fmt_naira(p_amount), trim(p_purpose) || ' · your vote counts if you''re Reliable tier or above',
                 'community', '/community/contributions/withdrawals/' || v_id)
    FROM profiles WHERE community_id = v_comm AND id <> v_me;
  RETURN jsonb_build_object('success', true, 'withdrawal_id', v_id, 'votes_needed', v_need);
EXCEPTION WHEN check_violation THEN RETURN money_error('Say what the money is for (3–160 letters)');
END $$;

-- Approval: enough eligible members support it, plus a moderator. When the community
-- admin asked, a Celeray admin signs as moderator. Approved money goes to the
-- requester's wallet with an open record, so they can pay the supplier.
CREATE OR REPLACE FUNCTION community_withdrawal_vote(p_withdrawal_id uuid, p_support boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); w community_withdrawals%ROWTYPE; v_as_mod boolean; v_members int; v_mods int; v_name text;
BEGIN
  SELECT * INTO w FROM community_withdrawals WHERE id = p_withdrawal_id FOR UPDATE;
  IF NOT FOUND OR (w.community_id IS DISTINCT FROM my_community_id() AND NOT is_platform_admin()) THEN RETURN money_error('Request not found'); END IF;
  IF w.status <> 'open' THEN RETURN money_error('Voting has closed'); END IF;
  IF w.open_until < now() THEN
    UPDATE community_withdrawals SET status = 'expired', decided_at = now() WHERE id = w.id;
    RETURN money_error('Voting has closed');
  END IF;
  IF w.requested_by = v_me THEN RETURN money_error('You asked for this withdrawal, so you can''t vote on it'); END IF;
  v_as_mod := is_community_mod(w.community_id)
              OR (is_platform_admin() AND EXISTS (SELECT 1 FROM sub_communities WHERE id = w.community_id AND mod_id = w.requested_by));
  IF NOT v_as_mod AND role_rank((SELECT role FROM profiles WHERE id = v_me)) < 2 THEN
    RETURN money_error('Voting needs Reliable tier or above');
  END IF;
  INSERT INTO community_withdrawal_votes (withdrawal_id, user_id, support, as_moderator) VALUES (w.id, v_me, p_support, v_as_mod)
    ON CONFLICT (withdrawal_id, user_id) DO UPDATE SET support = EXCLUDED.support, created_at = now();
  IF NOT p_support THEN
    SELECT coalesce('@' || username, full_name) INTO v_name FROM profiles WHERE id = v_me;
    PERFORM notify(id, 'Objection to a withdrawal', v_name || ' objected to "' || w.purpose || '"', 'community',
                   '/community/contributions/withdrawals/' || w.id)
      FROM profiles WHERE community_id = w.community_id AND id <> v_me;
  END IF;
  SELECT count(*) FILTER (WHERE support AND NOT as_moderator), count(*) FILTER (WHERE support AND as_moderator)
    INTO v_members, v_mods FROM community_withdrawal_votes WHERE withdrawal_id = w.id;
  IF v_members >= w.votes_needed AND v_mods >= 1 THEN
    BEGIN
      PERFORM post_journal('community_withdrawal', 'cw:' || w.id, w.purpose, jsonb_build_array(
        jsonb_build_object('account', 'community:' || w.community_id, 'amount', -w.amount),
        jsonb_build_object('account', 'user:' || w.requested_by || ':available', 'amount', w.amount)));
    EXCEPTION WHEN raise_exception THEN
      RETURN money_error('The community wallet no longer holds ' || fmt_naira(w.amount));
    END;
    UPDATE community_withdrawals SET status = 'approved', decided_at = now() WHERE id = w.id;
    PERFORM log_txn(w.requested_by, 'community_withdrawal', w.amount, 'Community withdrawal · ' || w.purpose, 'CW-' || substr(w.id::text, 1, 8));
    PERFORM notify(w.requested_by, 'Withdrawal approved · ' || fmt_naira(w.amount), 'It''s in your wallet for "' || w.purpose || '"',
                   'payment', '/community/contributions/withdrawals/' || w.id);
  END IF;
  RETURN jsonb_build_object('success', true, 'members', v_members, 'moderators', v_mods, 'needed', w.votes_needed);
END $$;

CREATE OR REPLACE FUNCTION community_withdrawal_cancel(p_withdrawal_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user();
BEGIN
  UPDATE community_withdrawals SET status = 'cancelled', decided_at = now()
   WHERE id = p_withdrawal_id AND requested_by = v_me AND status = 'open';
  IF NOT FOUND THEN RETURN money_error('Nothing to cancel'); END IF;
  RETURN jsonb_build_object('success', true);
END $$;

-- ================================================================
-- AJO: rotating savings
-- ================================================================
CREATE TABLE IF NOT EXISTS ajo_groups (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  amount        numeric(12,2) NOT NULL CHECK (amount >= 500),
  frequency     text NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  slots         integer NOT NULL CHECK (slots BETWEEN 2 AND 50),
  join_mode     text NOT NULL DEFAULT 'any_member' CHECK (join_mode IN ('any_member', 'invite')),
  first_due     date NOT NULL,
  late_fee_days integer NOT NULL DEFAULT 3,
  late_fee_pct  numeric(5,2) NOT NULL DEFAULT 2 CHECK (late_fee_pct BETWEEN 0 AND 10),
  status        text NOT NULL DEFAULT 'forming' CHECK (status IN ('forming', 'running', 'completed', 'cancelled')),
  current_cycle integer NOT NULL DEFAULT 0,
  created_by    uuid NOT NULL REFERENCES profiles(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ajo_members (
  group_id     uuid NOT NULL REFERENCES ajo_groups(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slot         integer,
  auto_debit   boolean NOT NULL DEFAULT true,
  paid_count   integer NOT NULL DEFAULT 0,
  late_count   integer NOT NULL DEFAULT 0,
  joined_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id),
  UNIQUE (group_id, slot)
);
CREATE TABLE IF NOT EXISTS ajo_cycles (
  group_id     uuid NOT NULL REFERENCES ajo_groups(id) ON DELETE CASCADE,
  cycle        integer NOT NULL,
  due_date     date NOT NULL,
  recipient_id uuid NOT NULL REFERENCES profiles(id),
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid_out')),
  payout       numeric(14,2),
  paid_out_at  timestamptz,
  PRIMARY KEY (group_id, cycle)
);
CREATE TABLE IF NOT EXISTS ajo_contributions (
  group_id   uuid NOT NULL,
  cycle      integer NOT NULL,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount     numeric(12,2) NOT NULL,
  late_fee   numeric(12,2) NOT NULL DEFAULT 0,
  paid_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, cycle, user_id),
  FOREIGN KEY (group_id, cycle) REFERENCES ajo_cycles(group_id, cycle) ON DELETE CASCADE
);

CREATE OR REPLACE FUNCTION ajo_step(p_frequency text) RETURNS interval LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_frequency WHEN 'daily' THEN interval '1 day' WHEN 'weekly' THEN interval '7 days' ELSE interval '1 month' END
$$;

CREATE OR REPLACE FUNCTION ajo_create(p_name text, p_amount numeric, p_frequency text, p_slots int, p_first_due date,
  p_join_mode text DEFAULT 'any_member', p_late_fee_pct numeric DEFAULT 2, p_join boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid;
BEGIN
  IF v_comm IS NULL OR NOT (is_community_mod(v_comm) OR is_platform_admin()) THEN RETURN money_error('Only community admins can start an ajo group'); END IF;
  IF p_first_due IS NULL OR p_first_due < CURRENT_DATE THEN RETURN money_error('The first due date must be today or later'); END IF;
  IF coalesce(p_join, true) AND verification_level(v_me) < 1 THEN RETURN money_error('Verify your identity to join an ajo group'); END IF;
  INSERT INTO ajo_groups (community_id, name, amount, frequency, slots, first_due, join_mode, late_fee_pct, created_by)
    VALUES (v_comm, trim(p_name), p_amount, p_frequency, p_slots, p_first_due, coalesce(p_join_mode, 'any_member'),
            coalesce(p_late_fee_pct, 2), v_me)
    RETURNING id INTO v_id;
  IF coalesce(p_join, true) THEN INSERT INTO ajo_members (group_id, user_id) VALUES (v_id, v_me); END IF;
  PERFORM notify(id, 'New ajo group: ' || trim(p_name), fmt_naira(p_amount) || ' ' || p_frequency || ' · ' || p_slots || ' slots', 'community', '/community/ajo/' || v_id)
    FROM profiles WHERE community_id = v_comm AND id <> v_me;
  RETURN jsonb_build_object('success', true, 'group_id', v_id);
EXCEPTION WHEN check_violation THEN RETURN money_error('Check the name, amount (₦500 or more), members (2–50) and late fee (0–10%)');
END $$;

CREATE OR REPLACE FUNCTION ajo_join(p_group_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); g ajo_groups%ROWTYPE; v_n int;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Group not found'); END IF;
  IF g.status <> 'forming' THEN RETURN money_error('This group has already started'); END IF;
  IF g.join_mode = 'invite' AND g.created_by <> v_me THEN RETURN money_error('This group is by invite. Ask the admin to add you.'); END IF;
  IF verification_level(v_me) < 1 THEN RETURN money_error('Verify your identity to join an ajo group'); END IF;
  IF (SELECT loan_restricted FROM profiles WHERE id = v_me) THEN RETURN money_error('Repay your overdue loan to join ajo groups'); END IF;
  SELECT count(*) INTO v_n FROM ajo_members WHERE group_id = g.id;
  IF v_n >= g.slots THEN RETURN money_error('This group is full'); END IF;
  INSERT INTO ajo_members (group_id, user_id) VALUES (g.id, v_me) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('success', true, 'members', v_n + 1, 'slots', g.slots);
END $$;

-- The admin adds a member to an invite-only group.
CREATE OR REPLACE FUNCTION ajo_add_member(p_group_id uuid, p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); g ajo_groups%ROWTYPE; v_n int;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.created_by <> v_me THEN RETURN money_error('Only the group creator can add members'); END IF;
  IF g.status <> 'forming' THEN RETURN money_error('This group has already started'); END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_user AND community_id = g.community_id) THEN RETURN money_error('Pick a member of this community'); END IF;
  SELECT count(*) INTO v_n FROM ajo_members WHERE group_id = g.id;
  IF v_n >= g.slots THEN RETURN money_error('This group is full'); END IF;
  INSERT INTO ajo_members (group_id, user_id) VALUES (g.id, p_user) ON CONFLICT DO NOTHING;
  PERFORM notify(p_user, 'You were added to ' || g.name, fmt_naira(g.amount) || ' ' || g.frequency, 'community', '/community/ajo/' || g.id);
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION ajo_leave(p_group_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM ajo_groups WHERE id = p_group_id AND status = 'forming') THEN
    RETURN money_error('You can''t leave once the group has started. Members leave after they''ve settled.');
  END IF;
  DELETE FROM ajo_members WHERE group_id = p_group_id AND user_id = v_me;
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION ajo_set_auto_debit(p_group_id uuid, p_on boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user();
BEGIN
  UPDATE ajo_members SET auto_debit = p_on WHERE group_id = p_group_id AND user_id = v_me;
  IF NOT FOUND THEN RETURN money_error('You are not in this group'); END IF;
  RETURN jsonb_build_object('success', true);
END $$;

-- The creator fixes the payout order (every member once) and the group starts.
CREATE OR REPLACE FUNCTION ajo_start(p_group_id uuid, p_order uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); g ajo_groups%ROWTYPE; v_n int; i int; v_first date;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.created_by <> v_me THEN RETURN money_error('Only the group creator can start it'); END IF;
  IF g.status <> 'forming' THEN RETURN money_error('This group has already started'); END IF;
  SELECT count(*) INTO v_n FROM ajo_members WHERE group_id = g.id;
  IF v_n < 2 THEN RETURN money_error('An ajo needs at least 2 members'); END IF;
  IF coalesce(array_length(p_order, 1), 0) <> v_n
     OR EXISTS (SELECT 1 FROM unnest(p_order) u WHERE u NOT IN (SELECT user_id FROM ajo_members WHERE group_id = g.id))
     OR (SELECT count(DISTINCT u) FROM unnest(p_order) u) <> v_n THEN
    RETURN money_error('The payout order must list every member once');
  END IF;
  v_first := greatest(g.first_due, CURRENT_DATE);
  FOR i IN 1..v_n LOOP
    UPDATE ajo_members SET slot = i WHERE group_id = g.id AND user_id = p_order[i];
    INSERT INTO ajo_cycles (group_id, cycle, due_date, recipient_id)
      VALUES (g.id, i, (v_first + ajo_step(g.frequency) * (i - 1))::date, p_order[i]);
  END LOOP;
  UPDATE ajo_groups SET status = 'running', slots = v_n, current_cycle = 1, first_due = v_first WHERE id = g.id;
  PERFORM notify(m.user_id, g.name || ' has started', 'You receive in round ' || m.slot || '. First contribution due ' || to_char(v_first, 'DD Mon'),
                 'community', '/community/ajo/' || g.id)
    FROM ajo_members m WHERE m.group_id = g.id;
  RETURN jsonb_build_object('success', true);
END $$;

-- Pays one member's contribution for the current round. When everyone has paid,
-- the pot goes to the round's recipient (less the payout fee) and the next round opens.
CREATE OR REPLACE FUNCTION ajo_pay_for(p_group_id uuid, p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g ajo_groups%ROWTYPE; c ajo_cycles%ROWTYPE; v_paid int; v_pot numeric; v_fee numeric; v_late numeric := 0;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.status <> 'running' THEN RETURN money_error('This group is not running'); END IF;
  IF NOT EXISTS (SELECT 1 FROM ajo_members WHERE group_id = g.id AND user_id = p_user) THEN RETURN money_error('You are not in this group'); END IF;
  SELECT * INTO c FROM ajo_cycles WHERE group_id = g.id AND cycle = g.current_cycle;
  IF EXISTS (SELECT 1 FROM ajo_contributions WHERE group_id = g.id AND cycle = c.cycle AND user_id = p_user) THEN
    RETURN money_error('You have already paid this round');
  END IF;
  IF CURRENT_DATE > c.due_date + g.late_fee_days THEN v_late := round(g.amount * g.late_fee_pct / 100, 2); END IF;
  BEGIN
    IF post_journal('ajo_contribution', 'ajo:' || g.id || ':' || c.cycle || ':' || p_user, g.name || ' · round ' || c.cycle, jsonb_build_array(
      jsonb_build_object('account', 'user:' || p_user || ':available', 'amount', -(g.amount + v_late)),
      jsonb_build_object('account', 'ajo:' || g.id, 'amount', g.amount + v_late))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in your wallet. Add money first.'); END;
  INSERT INTO ajo_contributions (group_id, cycle, user_id, amount, late_fee) VALUES (g.id, c.cycle, p_user, g.amount, v_late);
  UPDATE ajo_members SET paid_count = paid_count + 1, late_count = late_count + CASE WHEN v_late > 0 THEN 1 ELSE 0 END
   WHERE group_id = g.id AND user_id = p_user;
  PERFORM log_txn(p_user, 'ajo_contribution', g.amount + v_late, g.name || ' · round ' || c.cycle);

  SELECT count(*), coalesce(sum(amount + late_fee), 0) INTO v_paid, v_pot FROM ajo_contributions WHERE group_id = g.id AND cycle = c.cycle;
  IF v_paid >= g.slots THEN
    v_fee := round(g.amount * g.slots * setting('ajo_payout_fee_pct') / 100, 2);
    PERFORM post_journal('ajo_payout', 'ajo-payout:' || g.id || ':' || c.cycle, g.name || ' payout', jsonb_build_array(
      jsonb_build_object('account', 'ajo:' || g.id, 'amount', -v_pot),
      jsonb_build_object('account', 'user:' || c.recipient_id || ':available', 'amount', v_pot - v_fee),
      jsonb_build_object('account', 'platform:fees', 'amount', v_fee)));
    UPDATE ajo_cycles SET status = 'paid_out', paid_out_at = now(), payout = v_pot - v_fee WHERE group_id = g.id AND cycle = c.cycle;
    PERFORM log_txn(c.recipient_id, 'ajo_payout', v_pot - v_fee, g.name || ' payout · round ' || c.cycle);
    PERFORM notify(c.recipient_id, 'Your ajo payout is in', fmt_naira(v_pot - v_fee) || ' from ' || g.name, 'payment', '/community/ajo/' || g.id);
    IF c.cycle >= g.slots THEN
      UPDATE ajo_groups SET status = 'completed' WHERE id = g.id;
    ELSE
      UPDATE ajo_groups SET current_cycle = current_cycle + 1 WHERE id = g.id;
    END IF;
  END IF;
  RETURN jsonb_build_object('success', true, 'paid', v_paid, 'of', g.slots, 'late_fee', v_late);
END $$;

CREATE OR REPLACE FUNCTION ajo_pay(p_group_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN ajo_pay_for(p_group_id, require_user()); END $$;

-- ================================================================
-- MARKET: person-to-person loans
-- ================================================================
CREATE TABLE IF NOT EXISTS loan_offers (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lender_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  min_amount        numeric(12,2) NOT NULL CHECK (min_amount >= 1000),
  max_amount        numeric(12,2) NOT NULL,
  terms             jsonb NOT NULL,          -- [{"days":30,"rate":5}, ...] flat % per length
  repayment_every   integer NOT NULL DEFAULT 15 CHECK (repayment_every IN (0, 15, 30)),  -- 0: one payment
  late_fee_pct_day  numeric(4,2) NOT NULL DEFAULT 0.5 CHECK (late_fee_pct_day BETWEEN 0 AND 1),
  late_fee_cap_pct  numeric(4,1) NOT NULL DEFAULT 10 CHECK (late_fee_cap_pct BETWEEN 0 AND 10),
  total_amount      numeric(14,2) NOT NULL,
  available_amount  numeric(14,2) NOT NULL CHECK (available_amount >= 0),
  min_role          text NOT NULL DEFAULT 'newcomer',
  min_health        integer NOT NULL DEFAULT 0 CHECK (min_health BETWEEN 0 AND 100),
  no_overdue        boolean NOT NULL DEFAULT true,
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (max_amount >= min_amount AND total_amount >= max_amount)
);
CREATE INDEX IF NOT EXISTS loan_offers_status_idx ON loan_offers (status, created_at DESC);

CREATE SEQUENCE IF NOT EXISTS loan_number_seq START 5100;
CREATE TABLE IF NOT EXISTS loans (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number           integer NOT NULL UNIQUE DEFAULT nextval('loan_number_seq'),
  offer_id         uuid NOT NULL REFERENCES loan_offers(id),
  lender_id        uuid NOT NULL REFERENCES profiles(id),
  borrower_id      uuid NOT NULL REFERENCES profiles(id),
  principal        numeric(12,2) NOT NULL,
  days             integer NOT NULL,
  rate             numeric(6,2) NOT NULL,
  repayment_every  integer NOT NULL,
  interest         numeric(12,2) NOT NULL,
  borrower_fee     numeric(12,2) NOT NULL,
  lender_fee       numeric(12,2) NOT NULL,
  total_due        numeric(12,2) NOT NULL,
  repaid           numeric(12,2) NOT NULL DEFAULT 0,
  late_fees        numeric(12,2) NOT NULL DEFAULT 0,
  late_fee_pct_day numeric(4,2) NOT NULL,
  late_fee_cap_pct numeric(4,1) NOT NULL,
  purpose          text,
  status           text NOT NULL DEFAULT 'requested'
                     CHECK (status IN ('requested', 'approved', 'active', 'repaid', 'overdue', 'defaulted', 'declined', 'expired', 'cancelled')),
  paid_early       boolean NOT NULL DEFAULT false,
  respond_by       timestamptz,
  approved_at      timestamptz,
  sign_by          timestamptz,
  signed_at        timestamptz,
  disbursed_at     timestamptz,
  closed_at        timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS loans_borrower_idx ON loans (borrower_id, status);
CREATE INDEX IF NOT EXISTS loans_lender_idx ON loans (lender_id, status);

CREATE TABLE IF NOT EXISTS loan_instalments (
  loan_id  uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  n        integer NOT NULL,
  due_date date NOT NULL,
  amount   numeric(12,2) NOT NULL,
  paid     numeric(12,2) NOT NULL DEFAULT 0,
  paid_at  timestamptz,
  PRIMARY KEY (loan_id, n)
);
CREATE TABLE IF NOT EXISTS loan_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  loan_id    uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  message    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS loan_disputes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id     uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  opened_by   uuid NOT NULL REFERENCES profiles(id),
  reason      text NOT NULL,
  details     text,
  evidence_url text,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'rejected')),
  outcome     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS loan_ratings (
  loan_id    uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  rater_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ratee_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  stars      smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  tags       text[] NOT NULL DEFAULT '{}',
  comment    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (loan_id, rater_id)
);

CREATE OR REPLACE FUNCTION loan_event(p_loan uuid, p_kind text, p_message text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS
$$ INSERT INTO loan_events (loan_id, kind, message) VALUES (p_loan, p_kind, p_message) $$;

-- Instalment dates: every N days up to the loan length, the last on the final day.
CREATE OR REPLACE FUNCTION loan_schedule(p_total numeric, p_days int, p_every int, p_start date)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE v_n int; v_each numeric; v_sched jsonb := '[]'; i int;
BEGIN
  v_n := CASE WHEN p_every <= 0 OR p_every >= p_days THEN 1 ELSE ceil(p_days::numeric / p_every)::int END;
  v_each := round(p_total / v_n, 2);
  FOR i IN 1..v_n LOOP
    v_sched := v_sched || jsonb_build_object('n', i,
      'due_date', p_start + CASE WHEN i = v_n THEN p_days ELSE p_every * i END,
      'amount', CASE WHEN i = v_n THEN p_total - v_each * (v_n - 1) ELSE v_each END);
  END LOOP;
  RETURN v_sched;
END $$;

-- What a loan costs, with no side effects. Used by the offer screen and on request.
CREATE OR REPLACE FUNCTION loan_quote(p_offer_id uuid, p_amount numeric, p_days int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE o loan_offers%ROWTYPE; v_rate numeric; v_interest numeric; v_fee numeric; v_total numeric; v_sched jsonb;
BEGIN
  SELECT * INTO o FROM loan_offers WHERE id = p_offer_id;
  IF NOT FOUND THEN RETURN money_error('Offer not found'); END IF;
  SELECT (t->>'rate')::numeric INTO v_rate FROM jsonb_array_elements(o.terms) t WHERE (t->>'days')::int = p_days;
  IF v_rate IS NULL THEN RETURN money_error('This lender doesn''t offer ' || p_days || ' days'); END IF;
  IF p_amount IS NULL OR p_amount < o.min_amount OR p_amount > o.max_amount THEN
    RETURN money_error('This lender lends ' || fmt_naira(o.min_amount) || '–' || fmt_naira(o.max_amount));
  END IF;
  v_interest := round(p_amount * v_rate / 100, 2);
  v_fee := round(v_interest * setting('loan_platform_fee_pct') / 100 / 2, 2);
  v_total := p_amount + v_interest + v_fee;
  v_sched := loan_schedule(v_total, p_days, o.repayment_every, CURRENT_DATE);
  RETURN jsonb_build_object('success', true, 'amount', p_amount, 'days', p_days, 'rate', v_rate, 'interest', v_interest,
    'borrower_fee', v_fee, 'total', v_total, 'instalments', jsonb_array_length(v_sched), 'every_days', o.repayment_every,
    'schedule', v_sched, 'late_fee_pct_day', o.late_fee_pct_day, 'late_fee_cap_pct', o.late_fee_cap_pct,
    'grace_days', setting('loan_grace_days'));
END $$;

CREATE OR REPLACE FUNCTION market_set_role(p_role text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_now text;
BEGIN
  SELECT market_role INTO v_now FROM profiles WHERE id = v_me;
  IF v_now IS NOT NULL THEN RETURN money_error('Your account is set up as a ' || replace(v_now, '_', ' ') || '. Changing it goes through support.'); END IF;
  IF p_role = 'business_lender' THEN RETURN money_error('Business lending needs CAC, TIN and director checks. Open a support ticket to start.'); END IF;
  IF p_role NOT IN ('borrower', 'lender') THEN RETURN money_error('Pick borrower or lender'); END IF;
  UPDATE profiles SET market_role = p_role WHERE id = v_me;
  RETURN jsonb_build_object('success', true, 'role', p_role);
END $$;

-- Requests and approvals that ran out of time hand their money back to the ad.
CREATE OR REPLACE FUNCTION loan_expire_stale() RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l loans%ROWTYPE; v int := 0;
BEGIN
  FOR l IN SELECT * FROM loans WHERE (status = 'requested' AND respond_by < now()) OR (status = 'approved' AND sign_by < now()) FOR UPDATE SKIP LOCKED LOOP
    UPDATE loans SET status = 'expired', closed_at = now() WHERE id = l.id;
    UPDATE loan_offers SET available_amount = available_amount + l.principal WHERE id = l.offer_id AND status <> 'ended';
    IF NOT FOUND THEN
      PERFORM post_journal('loan_ad_unlock', 'expire-unlock:' || l.id, 'Loan request expired', jsonb_build_array(
        jsonb_build_object('account', 'user:' || l.lender_id || ':locked', 'amount', -l.principal),
        jsonb_build_object('account', 'user:' || l.lender_id || ':available', 'amount', l.principal)));
    END IF;
    PERFORM loan_event(l.id, 'expired', CASE WHEN l.status = 'requested' THEN 'The lender didn''t respond in time' ELSE 'Not signed in time' END);
    PERFORM notify(l.borrower_id, 'Loan request #' || l.number || ' expired',
                   CASE WHEN l.status = 'requested' THEN 'The lender didn''t respond in time. Try another offer.' ELSE 'It wasn''t signed in time. You can request again.' END,
                   'payment', '/market');
    v := v + 1;
  END LOOP;
  RETURN v;
END $$;

-- Lender posts an ad; the money moves from Available to Locked at once.
CREATE OR REPLACE FUNCTION loan_offer_create(p_min numeric, p_max numeric, p_terms jsonb, p_total numeric,
  p_repayment_every int DEFAULT 15, p_late_fee_pct_day numeric DEFAULT 0.5, p_late_fee_cap_pct numeric DEFAULT 10,
  p_min_role text DEFAULT 'newcomer', p_min_health int DEFAULT 0, p_no_overdue boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_role text; v_id uuid; t jsonb; v_cap numeric := setting('loan_rate_cap_pct_30d');
BEGIN
  SELECT market_role INTO v_role FROM profiles WHERE id = v_me;
  IF v_role IS NULL OR v_role NOT IN ('lender', 'business_lender') THEN RETURN money_error('Set up your Market account as a lender first'); END IF;
  IF verification_level(v_me) < 2 THEN RETURN money_error('Verify your identity and add a bank account before you lend'); END IF;
  IF jsonb_typeof(p_terms) <> 'array' OR jsonb_array_length(p_terms) = 0 THEN RETURN money_error('Offer at least one loan length'); END IF;
  FOR t IN SELECT * FROM jsonb_array_elements(p_terms) LOOP
    IF (t->>'days')::int NOT IN (7, 14, 30, 60, 90) THEN RETURN money_error('Loan lengths are 7, 14, 30, 60 or 90 days'); END IF;
    IF (t->>'rate')::numeric <= 0 OR (t->>'rate')::numeric > v_cap * greatest(1, (t->>'days')::numeric / 30) THEN
      RETURN money_error('Rates must be above 0% and at most ' || v_cap || '% per 30 days');
    END IF;
  END LOOP;
  INSERT INTO loan_offers (lender_id, min_amount, max_amount, terms, repayment_every, late_fee_pct_day, late_fee_cap_pct,
      total_amount, available_amount, min_role, min_health, no_overdue)
    VALUES (v_me, p_min, p_max, p_terms, coalesce(p_repayment_every, 15), coalesce(p_late_fee_pct_day, 0.5), coalesce(p_late_fee_cap_pct, 10),
      p_total, p_total, coalesce(p_min_role, 'newcomer'), coalesce(p_min_health, 0), coalesce(p_no_overdue, true))
    RETURNING id INTO v_id;
  BEGIN
    PERFORM post_journal('loan_ad_lock', 'ad-lock:' || v_id, 'Money locked in a loan ad', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -p_total),
      jsonb_build_object('account', 'user:' || v_me || ':locked', 'amount', p_total)));
  EXCEPTION WHEN raise_exception THEN
    RAISE EXCEPTION 'insufficient_funds' USING ERRCODE = 'P0001', HINT = 'lock';
  END;
  PERFORM log_txn(v_me, 'loan_ad_lock', p_total, 'Locked in a loan ad');
  RETURN jsonb_build_object('success', true, 'offer_id', v_id);
EXCEPTION
  WHEN check_violation THEN RETURN money_error('Check the amounts: smallest ₦1,000 or more, largest at least the smallest, money to lock at least the largest');
  WHEN raise_exception THEN RETURN money_error('Not enough money in your wallet to lock');
END $$;

-- Pause, resume or end an ad. Ending hands the unused locked money back to Available.
CREATE OR REPLACE FUNCTION loan_offer_set_status(p_offer_id uuid, p_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); o loan_offers%ROWTYPE;
BEGIN
  SELECT * INTO o FROM loan_offers WHERE id = p_offer_id AND lender_id = v_me FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Ad not found'); END IF;
  IF o.status = 'ended' THEN RETURN money_error('This ad has ended'); END IF;
  IF p_status NOT IN ('active', 'paused', 'ended') THEN RETURN money_error('Unknown status'); END IF;
  IF p_status = 'ended' AND EXISTS (SELECT 1 FROM loans WHERE offer_id = o.id AND status IN ('requested', 'approved')) THEN
    RETURN money_error('Answer the waiting requests on this ad first');
  END IF;
  IF p_status = 'ended' AND o.available_amount > 0 THEN
    PERFORM post_journal('loan_ad_unlock', 'ad-unlock:' || o.id, 'Loan ad ended', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':locked', 'amount', -o.available_amount),
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', o.available_amount)));
    PERFORM log_txn(v_me, 'loan_ad_unlock', o.available_amount, 'Unlocked from an ended loan ad');
    UPDATE loan_offers SET available_amount = 0 WHERE id = o.id;
  END IF;
  UPDATE loan_offers SET status = p_status WHERE id = o.id;
  RETURN jsonb_build_object('success', true);
END $$;

-- Borrower asks a lender for a loan from one of their ads.
CREATE OR REPLACE FUNCTION loan_request(p_offer_id uuid, p_amount numeric, p_days int, p_purpose text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; o loan_offers%ROWTYPE; q jsonb; v_open numeric; v_limit numeric;
        v_id uuid; v_num int;
BEGIN
  PERFORM loan_expire_stale();
  SELECT * INTO p FROM profiles WHERE id = v_me;
  SELECT * INTO o FROM loan_offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND OR o.status <> 'active' THEN RETURN money_error('This offer is no longer available'); END IF;
  IF o.lender_id = v_me THEN RETURN money_error('You can''t borrow from your own ad'); END IF;
  IF p.market_role IS NULL THEN RETURN money_error('choose_role'); END IF;
  IF p.market_role <> 'borrower' THEN RETURN money_error('Your account is set up for lending'); END IF;
  IF verification_level(v_me) < 1 THEN RETURN money_error('Verify your identity (NIN) to borrow'); END IF;
  IF p.loan_restricted OR EXISTS (SELECT 1 FROM loans WHERE borrower_id = v_me AND status IN ('overdue', 'defaulted')) THEN
    RETURN money_error('Repay your overdue loan before borrowing again');
  END IF;
  IF coalesce(p.account_health, 50) < o.min_health THEN RETURN money_error('This lender asks for account health ' || o.min_health || ' or more'); END IF;
  IF role_rank(p.role) < role_rank(o.min_role) THEN RETURN money_error('This lender asks for ' || initcap(o.min_role) || ' tier or above'); END IF;
  IF EXISTS (SELECT 1 FROM loans WHERE borrower_id = v_me AND offer_id = o.id AND status IN ('requested', 'approved')) THEN
    RETURN money_error('You already have a request waiting on this offer');
  END IF;
  SELECT coalesce(sum(CASE WHEN status IN ('requested', 'approved') THEN principal ELSE total_due + late_fees - repaid END), 0)
    INTO v_open FROM loans WHERE borrower_id = v_me AND status IN ('requested', 'approved', 'active');
  v_limit := tier_loan_limit(p.role, p.market_role);
  IF v_open + p_amount > v_limit THEN
    RETURN money_error('Your limit is ' || fmt_naira(v_limit) || ' at your tier' ||
                       CASE WHEN v_open > 0 THEN ', and ' || fmt_naira(v_open) || ' is already open' ELSE '' END);
  END IF;
  IF p_amount > o.available_amount THEN RETURN money_error('This lender has ' || fmt_naira(o.available_amount) || ' left on this ad'); END IF;
  q := loan_quote(o.id, p_amount, p_days);
  IF NOT (q->>'success')::boolean THEN RETURN q; END IF;

  UPDATE loan_offers SET available_amount = available_amount - p_amount WHERE id = o.id;   -- held while pending
  INSERT INTO loans (offer_id, lender_id, borrower_id, principal, days, rate, repayment_every, interest, borrower_fee, lender_fee,
                     total_due, late_fee_pct_day, late_fee_cap_pct, purpose, status, respond_by)
    VALUES (o.id, o.lender_id, v_me, p_amount, p_days, (q->>'rate')::numeric, o.repayment_every, (q->>'interest')::numeric,
            (q->>'borrower_fee')::numeric, (q->>'borrower_fee')::numeric, (q->>'total')::numeric,
            o.late_fee_pct_day, o.late_fee_cap_pct, left(nullif(trim(coalesce(p_purpose, '')), ''), 40), 'requested',
            now() + make_interval(mins => setting('loan_approval_minutes')::int))
    RETURNING id, number INTO v_id, v_num;
  PERFORM loan_event(v_id, 'requested', 'Request sent');
  PERFORM notify(o.lender_id, 'Loan request · respond in ' || setting('loan_approval_minutes') || ' min',
                 fmt_naira(p_amount) || ' for ' || p_days || ' days from @' || coalesce(p.username, 'member'), 'payment', '/market/loans/' || v_id);
  RETURN jsonb_build_object('success', true, 'loan_id', v_id, 'number', v_num, 'status', 'requested');
END $$;

CREATE OR REPLACE FUNCTION loan_respond(p_loan_id uuid, p_accept boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE;
BEGIN
  PERFORM loan_expire_stale();
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND lender_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status <> 'requested' THEN RETURN money_error('This request is no longer open'); END IF;
  IF p_accept THEN
    UPDATE loans SET status = 'approved', approved_at = now(),
                     sign_by = now() + make_interval(mins => setting('loan_sign_minutes')::int) WHERE id = l.id;
    PERFORM loan_event(l.id, 'approved', 'Lender approved · waiting for the borrower to sign');
    PERFORM notify(l.borrower_id, 'Your loan was approved', 'Sign within ' || setting('loan_sign_minutes') || ' minutes to get ' || fmt_naira(l.principal),
                   'payment', '/market/loans/' || l.id);
  ELSE
    UPDATE loans SET status = 'declined', closed_at = now() WHERE id = l.id;
    UPDATE loan_offers SET available_amount = available_amount + l.principal WHERE id = l.offer_id;
    PERFORM loan_event(l.id, 'declined', 'Lender declined');
    PERFORM notify(l.borrower_id, 'Loan request declined', 'Try another offer in Market', 'payment', '/market');
  END IF;
  RETURN jsonb_build_object('success', true);
END $$;

-- Borrower signs; money moves from the lender's locked pot to the borrower and the schedule starts.
CREATE OR REPLACE FUNCTION loan_sign(p_loan_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE; s jsonb; v_first date;
BEGIN
  PERFORM loan_expire_stale();
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status <> 'approved' THEN RETURN money_error('There''s nothing to sign on this loan'); END IF;
  PERFORM post_journal('loan_disburse', 'disburse:' || l.id, 'Loan #' || l.number, jsonb_build_array(
    jsonb_build_object('account', 'user:' || l.lender_id || ':locked', 'amount', -l.principal),
    jsonb_build_object('account', 'user:' || l.borrower_id || ':available', 'amount', l.principal)));
  FOR s IN SELECT * FROM jsonb_array_elements(loan_schedule(l.total_due, l.days, l.repayment_every, CURRENT_DATE)) LOOP
    INSERT INTO loan_instalments (loan_id, n, due_date, amount) VALUES (l.id, (s->>'n')::int, (s->>'due_date')::date, (s->>'amount')::numeric);
  END LOOP;
  SELECT min(due_date) INTO v_first FROM loan_instalments WHERE loan_id = l.id;
  UPDATE loans SET status = 'active', signed_at = now(), disbursed_at = now() WHERE id = l.id;
  PERFORM log_txn(l.borrower_id, 'loan_received', l.principal, 'Loan #' || l.number, 'LOAN-' || l.number);
  PERFORM log_txn(l.lender_id, 'loan_funded', l.principal, 'Loan #' || l.number || ' paid out from your ad', 'LOAN-' || l.number || '-OUT');
  PERFORM loan_event(l.id, 'signed', 'Borrower signed · money paid out');
  PERFORM notify(l.borrower_id, 'Loan paid out', fmt_naira(l.principal) || ' is in your wallet. First payment due ' || to_char(v_first, 'DD Mon'),
                 'payment', '/market/loans/' || l.id);
  PERFORM notify(l.lender_id, 'Loan #' || l.number || ' is running', fmt_naira(l.principal) || ' paid out to the borrower', 'payment', '/market/loans/' || l.id);
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION loan_cancel(p_loan_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status NOT IN ('requested', 'approved') THEN RETURN money_error('This request can''t be cancelled'); END IF;
  UPDATE loans SET status = 'cancelled', closed_at = now() WHERE id = l.id;
  UPDATE loan_offers SET available_amount = available_amount + l.principal WHERE id = l.offer_id;
  PERFORM loan_event(l.id, 'cancelled', 'Borrower cancelled the request');
  RETURN jsonb_build_object('success', true);
END $$;

-- Late fees added and not yet paid (instalments only hold the original total).
CREATE OR REPLACE FUNCTION loan_late_owed(p_loan_id uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(0, l.total_due + l.late_fees - l.repaid
                     - coalesce((SELECT sum(amount - paid) FROM loan_instalments WHERE loan_id = l.id AND paid < amount), 0))
    FROM loans l WHERE l.id = p_loan_id
$$;

-- What paying off today would cost: interest only for the days used (at least 7).
CREATE OR REPLACE FUNCTION loan_payoff_amount(l loans) RETURNS numeric
LANGUAGE plpgsql STABLE AS $$
DECLARE v_used int; v_share numeric;
BEGIN
  v_used := greatest(7, least(l.days, (CURRENT_DATE - coalesce(l.disbursed_at, now())::date)));
  v_share := v_used::numeric / l.days;
  RETURN greatest(0, round(l.principal + (l.interest + l.borrower_fee) * v_share, 2) + l.late_fees - l.repaid);
END $$;

-- Repays from the borrower's wallet. The lender receives it less their share of the
-- platform fee; part of the fee goes to the default protection pool.
CREATE OR REPLACE FUNCTION loan_repay_for(p_loan_id uuid, p_amount numeric, p_payoff boolean, p_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l loans%ROWTYPE; v_left numeric; v_amt numeric; v_fees numeric; v_pool numeric; i record; v_rest numeric; v_pay numeric; v_late_before numeric;
        v_share numeric; v_saved numeric := 0;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id FOR UPDATE;
  IF NOT FOUND OR l.status NOT IN ('active', 'overdue') THEN RETURN money_error('This loan isn''t open'); END IF;
  v_left := l.total_due + l.late_fees - l.repaid;
  v_late_before := loan_late_owed(l.id);
  IF p_payoff THEN
    v_amt := loan_payoff_amount(l);
    v_saved := v_left - v_amt;
    IF v_saved > 0 THEN
      -- Shrink interest and fees to the days used, so the record matches what was paid.
      v_share := (l.total_due - l.principal - v_saved) / nullif(l.total_due - l.principal, 0);
      UPDATE loans SET interest = round(interest * coalesce(v_share, 1), 2), borrower_fee = round(borrower_fee * coalesce(v_share, 1), 2),
                       lender_fee = round(lender_fee * coalesce(v_share, 1), 2), total_due = total_due - v_saved, paid_early = true
       WHERE id = l.id RETURNING * INTO l;
    END IF;
    IF v_amt <= 0 THEN
      UPDATE loans SET status = 'repaid', closed_at = now() WHERE id = l.id;
      RETURN jsonb_build_object('success', true, 'paid', 0, 'left', 0, 'saved', v_saved);
    END IF;
  ELSE
    v_amt := least(coalesce(p_amount, v_left), v_left);
  END IF;
  IF v_amt <= 0 THEN RETURN money_error('Enter an amount'); END IF;
  v_fees := round((l.borrower_fee + l.lender_fee) * v_amt / nullif(l.total_due + l.late_fees, 0), 2);
  v_pool := round(v_fees * setting('loan_pool_share_pct') / 100, 2);
  BEGIN
    IF post_journal('loan_repayment', p_key, 'Loan #' || l.number || ' repayment', jsonb_build_array(
      jsonb_build_object('account', 'user:' || l.borrower_id || ':available', 'amount', -v_amt),
      jsonb_build_object('account', 'user:' || l.lender_id || ':available', 'amount', v_amt - v_fees),
      jsonb_build_object('account', 'platform:fees', 'amount', v_fees - v_pool),
      jsonb_build_object('account', 'platform:pool', 'amount', v_pool))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in your wallet. Add money first.'); END;

  IF p_payoff THEN
    -- This payment settles everything: it becomes the last instalment, paid today.
    SELECT min(n) INTO v_pay FROM loan_instalments WHERE loan_id = l.id AND paid < amount;
    UPDATE loan_instalments SET amount = paid + v_amt, paid = paid + v_amt, paid_at = now(), due_date = CURRENT_DATE
     WHERE loan_id = l.id AND n = v_pay;
    DELETE FROM loan_instalments WHERE loan_id = l.id AND n > v_pay;
  ELSE
    v_rest := v_amt - least(v_amt, v_late_before);   -- late fees are settled first
    FOR i IN SELECT * FROM loan_instalments WHERE loan_id = l.id AND paid < amount ORDER BY n LOOP
      EXIT WHEN v_rest <= 0;
      v_pay := least(v_rest, i.amount - i.paid);
      UPDATE loan_instalments SET paid = paid + v_pay, paid_at = CASE WHEN paid + v_pay >= amount THEN now() ELSE paid_at END
       WHERE loan_id = l.id AND n = i.n;
      v_rest := v_rest - v_pay;
    END LOOP;
  END IF;
  UPDATE loans SET repaid = repaid + v_amt WHERE id = l.id;
  PERFORM log_txn(l.borrower_id, 'loan_repayment', v_amt, 'Loan #' || l.number || ' repayment');
  PERFORM log_txn(l.lender_id, 'loan_repayment_received', v_amt - v_fees, 'Loan #' || l.number || ' repayment received');
  PERFORM loan_event(l.id, 'repayment', fmt_naira(v_amt) || ' repaid' || CASE WHEN v_saved > 0 THEN ' · paid off early, saved ' || fmt_naira(v_saved) ELSE '' END);

  IF l.repaid + v_amt >= l.total_due + l.late_fees THEN
    UPDATE loans SET status = 'repaid', closed_at = now() WHERE id = l.id;
    UPDATE profiles SET loan_restricted = false WHERE id = l.borrower_id
       AND NOT EXISTS (SELECT 1 FROM loans WHERE borrower_id = l.borrower_id AND status IN ('overdue', 'defaulted') AND id <> l.id);
    IF l.status = 'active' THEN PERFORM health_change(l.borrower_id, 2, 'Loan #' || l.number || ' repaid on time'); END IF;
    PERFORM loan_event(l.id, 'repaid', 'Loan repaid in full');
    PERFORM notify(l.lender_id, 'Loan #' || l.number || ' repaid in full', 'The money is back in your wallet. Rate the borrower.', 'payment', '/market/loans/' || l.id);
    PERFORM notify(l.borrower_id, 'Loan #' || l.number || ' repaid', 'Well done. Rate your lender.', 'payment', '/market/loans/' || l.id);
  ELSIF l.status = 'overdue' AND loan_late_owed(l.id) = 0 AND NOT EXISTS (
          SELECT 1 FROM loan_instalments WHERE loan_id = l.id AND paid < amount
             AND due_date + setting('loan_grace_days')::int < CURRENT_DATE) THEN
    -- Caught up: back on track, and borrowing resumes if nothing else is overdue.
    UPDATE loans SET status = 'active' WHERE id = l.id;
    UPDATE profiles SET loan_restricted = false WHERE id = l.borrower_id
       AND NOT EXISTS (SELECT 1 FROM loans WHERE borrower_id = l.borrower_id AND status IN ('overdue', 'defaulted') AND id <> l.id);
    PERFORM loan_event(l.id, 'on_track', 'Caught up · back on track');
    PERFORM notify(l.lender_id, 'Loan #' || l.number || ' is back on track', fmt_naira(v_amt - v_fees) || ' is in your wallet', 'payment', '/market/loans/' || l.id);
  ELSE
    PERFORM notify(l.lender_id, 'Repayment received · loan #' || l.number, fmt_naira(v_amt - v_fees) || ' is in your wallet', 'payment', '/market/loans/' || l.id);
  END IF;
  RETURN jsonb_build_object('success', true, 'paid', v_amt, 'left', greatest(0, l.total_due + l.late_fees - l.repaid - v_amt), 'saved', v_saved);
END $$;

-- p_mode: 'next' (the next instalment), 'payoff' (everything, early), 'amount' (p_amount).
CREATE OR REPLACE FUNCTION loan_repay(p_loan_id uuid, p_mode text DEFAULT 'next', p_amount numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_next numeric;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM loans WHERE id = p_loan_id AND borrower_id = v_me) THEN RETURN money_error('Loan not found'); END IF;
  IF p_mode = 'payoff' THEN RETURN loan_repay_for(p_loan_id, NULL, true, NULL); END IF;
  IF p_mode = 'next' THEN
    -- The next instalment, any earlier ones still owed, and unpaid late fees.
    SELECT coalesce(sum(i.amount - i.paid) FILTER (WHERE i.n <= (SELECT min(n) FROM loan_instalments x WHERE x.loan_id = p_loan_id AND x.paid < x.amount)
                                                      OR i.due_date <= CURRENT_DATE), 0) + loan_late_owed(p_loan_id)
      INTO v_next FROM loan_instalments i WHERE i.loan_id = p_loan_id AND i.paid < i.amount;
    RETURN loan_repay_for(p_loan_id, v_next, false, NULL);
  END IF;
  RETURN loan_repay_for(p_loan_id, p_amount, false, NULL);
END $$;

CREATE OR REPLACE FUNCTION loan_dispute_open(p_loan_id uuid, p_reason text, p_details text DEFAULT NULL, p_evidence_url text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_id uuid; l loans%ROWTYPE;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND v_me IN (borrower_id, lender_id);
  IF NOT FOUND THEN RETURN money_error('Loan not found'); END IF;
  IF EXISTS (SELECT 1 FROM loan_disputes WHERE loan_id = l.id AND status IN ('open', 'reviewing')) THEN
    RETURN money_error('A dispute on this loan is already open');
  END IF;
  INSERT INTO loan_disputes (loan_id, opened_by, reason, details, evidence_url)
    VALUES (l.id, v_me, p_reason, left(p_details, 2000), p_evidence_url) RETURNING id INTO v_id;
  PERFORM loan_event(l.id, 'dispute', 'Dispute opened: ' || p_reason);
  PERFORM notify(CASE WHEN v_me = l.borrower_id THEN l.lender_id ELSE l.borrower_id END,
                 'A dispute was opened on loan #' || l.number, p_reason || '. Support will be in touch.', 'payment', '/market/loans/' || l.id);
  PERFORM notify(id, 'New loan dispute #' || l.number, p_reason, 'system', '/admin') FROM profiles WHERE is_admin;
  RETURN jsonb_build_object('success', true, 'dispute_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION loan_rate(p_loan_id uuid, p_stars int, p_tags text[] DEFAULT '{}', p_comment text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND v_me IN (borrower_id, lender_id);
  IF NOT FOUND THEN RETURN money_error('Loan not found'); END IF;
  IF l.status NOT IN ('repaid', 'defaulted') THEN RETURN money_error('You can rate once the loan is finished'); END IF;
  INSERT INTO loan_ratings (loan_id, rater_id, ratee_id, stars, tags, comment)
    VALUES (l.id, v_me, CASE WHEN v_me = l.borrower_id THEN l.lender_id ELSE l.borrower_id END, p_stars, coalesce(p_tags, '{}'), left(p_comment, 500))
    ON CONFLICT (loan_id, rater_id) DO UPDATE SET stars = EXCLUDED.stars, tags = EXCLUDED.tags, comment = EXCLUDED.comment;
  RETURN jsonb_build_object('success', true);
EXCEPTION WHEN check_violation THEN RETURN money_error('Pick 1 to 5 stars');
END $$;

-- What a lender sees before approving: the borrower's record, never their name or contacts.
CREATE OR REPLACE FUNCTION loan_borrower_record(p_loan_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE; p profiles%ROWTYPE; v jsonb;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND v_me IN (lender_id, borrower_id);
  IF NOT FOUND THEN RETURN money_error('Loan not found'); END IF;
  SELECT * INTO p FROM profiles WHERE id = l.borrower_id;
  SELECT jsonb_build_object(
    'success', true,
    'username', p.username, 'tier', p.role, 'health', coalesce(p.account_health, 50),
    'member_since', p.created_at, 'verified', coalesce(p.is_verified, false), 'level', verification_level(p.id),
    'loans_repaid', (SELECT count(*) FROM loans WHERE borrower_id = p.id AND status = 'repaid'),
    'loans_repaid_late', (SELECT count(*) FROM loans x WHERE x.borrower_id = p.id AND x.status = 'repaid' AND x.late_fees > 0),
    'loans_open', (SELECT count(*) FROM loans WHERE borrower_id = p.id AND status IN ('active', 'overdue') AND id <> l.id),
    'loans_overdue', (SELECT count(*) FROM loans WHERE borrower_id = p.id AND status IN ('overdue', 'defaulted')),
    'ajo_paid', (SELECT count(*) FROM ajo_contributions WHERE user_id = p.id),
    'ajo_late', (SELECT count(*) FROM ajo_contributions WHERE user_id = p.id AND late_fee > 0),
    'dues_paid', (SELECT count(*) FROM collection_payments WHERE user_id = p.id),
    'rating', (SELECT round(avg(stars), 1) FROM loan_ratings WHERE ratee_id = p.id),
    'ratings', (SELECT count(*) FROM loan_ratings WHERE ratee_id = p.id),
    'disputes', (SELECT count(*) FROM loan_disputes d JOIN loans x ON x.id = d.loan_id
                   WHERE x.borrower_id = p.id AND d.created_at > now() - interval '12 months'),
    'in_community', p.community_id IS NOT NULL,
    'recent', coalesce((SELECT jsonb_agg(r ORDER BY r.created_at DESC) FROM (
        SELECT x.principal, x.days, x.status, x.late_fees > 0 AS late, x.paid_early, x.created_at
          FROM loans x WHERE x.borrower_id = p.id AND x.status IN ('repaid', 'defaulted', 'active', 'overdue') AND x.id <> l.id
         ORDER BY x.created_at DESC LIMIT 5) r), '[]'::jsonb)
  ) INTO v;
  RETURN v;
END $$;

-- ── Daily run (Vercel cron, service role) ────────────────────────
-- Auto-debits ajo rounds and loan instalments that are due, marks loans overdue,
-- adds capped late fees, expires stale requests and withdrawal votes.
-- Runs at most once a day, however often it's called, so late fees are never doubled.
CREATE TABLE IF NOT EXISTS money_runs (
  run_on  date PRIMARY KEY,
  result  jsonb,
  ran_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE money_runs ENABLE ROW LEVEL SECURITY;

DROP FUNCTION IF EXISTS money_daily_run();
CREATE OR REPLACE FUNCTION money_daily_run(p_force boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; l loans%ROWTYPE; v_ajo int := 0; v_loans int := 0; v_overdue int := 0; v_fee numeric; v_cap numeric;
        v_due numeric; v_res jsonb; v_grace int := setting('loan_grace_days')::int; v_out jsonb;
BEGIN
  IF p_force THEN
    DELETE FROM money_runs WHERE run_on = CURRENT_DATE;
  END IF;
  INSERT INTO money_runs (run_on) VALUES (CURRENT_DATE) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('skipped', true, 'reason', 'already ran today'); END IF;
  PERFORM loan_expire_stale();
  UPDATE community_withdrawals SET status = 'expired', decided_at = now() WHERE status = 'open' AND open_until < now();

  -- Ajo: members with auto-debit on whose round is due.
  FOR r IN SELECT g.id AS group_id, m.user_id FROM ajo_groups g
             JOIN ajo_cycles c ON c.group_id = g.id AND c.cycle = g.current_cycle
             JOIN ajo_members m ON m.group_id = g.id
            WHERE g.status = 'running' AND c.due_date <= CURRENT_DATE AND m.auto_debit
              AND NOT EXISTS (SELECT 1 FROM ajo_contributions a WHERE a.group_id = g.id AND a.cycle = c.cycle AND a.user_id = m.user_id) LOOP
    v_res := ajo_pay_for(r.group_id, r.user_id);
    IF (v_res->>'success')::boolean THEN v_ajo := v_ajo + 1;
    ELSE PERFORM notify(r.user_id, 'Your ajo contribution is due', 'Add money to your wallet so it can be taken', 'reminder', '/community/ajo/' || r.group_id);
    END IF;
  END LOOP;

  -- Loans: take what's due from the wallet, if it's there.
  FOR r IN SELECT l2.id, sum(i.amount - i.paid) + loan_late_owed(l2.id) AS due, l2.borrower_id FROM loans l2
             JOIN loan_instalments i ON i.loan_id = l2.id AND i.paid < i.amount AND i.due_date <= CURRENT_DATE
            WHERE l2.status IN ('active', 'overdue') GROUP BY l2.id, l2.borrower_id LOOP
    IF (SELECT wallet_balance FROM profiles WHERE id = r.borrower_id) >= r.due THEN
      v_res := loan_repay_for(r.id, r.due, false, 'auto:' || r.id || ':' || CURRENT_DATE);
      IF (v_res->>'success')::boolean THEN v_loans := v_loans + 1; END IF;
    ELSE
      PERFORM notify(r.borrower_id, 'Loan payment due', fmt_naira(r.due) || ' is due. Add money to your wallet so it can be taken.', 'reminder', '/market/loans/' || r.id);
    END IF;
  END LOOP;

  -- Past the grace period: overdue, late fees up to the loan's cap, borrowing paused.
  FOR l IN SELECT lo.* FROM loans lo WHERE lo.status IN ('active', 'overdue')
             AND EXISTS (SELECT 1 FROM loan_instalments i WHERE i.loan_id = lo.id AND i.paid < i.amount AND i.due_date + v_grace < CURRENT_DATE)
           FOR UPDATE LOOP
    v_cap := round(l.total_due * l.late_fee_cap_pct / 100, 2);
    SELECT sum(amount - paid) INTO v_due FROM loan_instalments WHERE loan_id = l.id AND paid < amount AND due_date + v_grace < CURRENT_DATE;
    v_fee := least(round(v_due * l.late_fee_pct_day / 100, 2), greatest(0, v_cap - l.late_fees));
    UPDATE loans SET status = 'overdue', late_fees = late_fees + v_fee WHERE id = l.id;
    UPDATE profiles SET loan_restricted = true WHERE id = l.borrower_id;
    IF l.status = 'active' THEN
      PERFORM health_change(l.borrower_id, -5, 'Loan #' || l.number || ' overdue');
      PERFORM loan_event(l.id, 'overdue', 'Payment missed · late fees apply');
      PERFORM notify(l.borrower_id, 'Loan #' || l.number || ' is overdue', 'Repay now to stop late fees. Borrowing and new ajo groups are paused until you do.', 'payment', '/market/loans/' || l.id);
      PERFORM notify(l.lender_id, 'Borrower overdue on loan #' || l.number, 'Celeray is collecting. Late fees are added for you.', 'payment', '/market/loans/' || l.id);
    END IF;
    v_overdue := v_overdue + 1;
  END LOOP;
  v_out := jsonb_build_object('ajo_paid', v_ajo, 'loan_payments', v_loans, 'overdue', v_overdue);
  UPDATE money_runs SET result = v_out WHERE run_on = CURRENT_DATE;
  RETURN v_out;
END $$;

-- ── Read models ──────────────────────────────────────────────────
-- Offers with the lender's public record. Views run as their owner, so they can
-- read the locked tables but only expose these columns.
CREATE OR REPLACE VIEW market_offers AS
  SELECT o.id, o.lender_id, o.min_amount, o.max_amount, o.terms, o.repayment_every, o.late_fee_pct_day, o.late_fee_cap_pct,
         o.available_amount, o.total_amount, o.min_role, o.min_health, o.no_overdue, o.status, o.created_at,
         o.lender_id = auth.uid() AS is_mine,
         p.username AS lender_handle, p.avatar_url AS lender_avatar, p.role AS lender_tier, p.account_health AS lender_health,
         p.market_role = 'business_lender' AS lender_is_business,
         (SELECT count(*) FROM loans x WHERE x.lender_id = o.lender_id AND x.status IN ('active', 'overdue', 'repaid', 'defaulted'))::int AS lender_loans,
         (SELECT round(100.0 * count(*) FILTER (WHERE x.status = 'repaid') / nullif(count(*) FILTER (WHERE x.status IN ('repaid', 'defaulted')), 0))
            FROM loans x WHERE x.lender_id = o.lender_id)::int AS lender_completed_pct,
         (SELECT round(avg(stars), 1) FROM loan_ratings r WHERE r.ratee_id = o.lender_id) AS lender_rating,
         (SELECT count(*) FROM loan_ratings r WHERE r.ratee_id = o.lender_id)::int AS lender_ratings,
         (SELECT round(avg(extract(epoch FROM (x.approved_at - x.created_at)) / 60))
            FROM loans x WHERE x.lender_id = o.lender_id AND x.approved_at IS NOT NULL)::int AS lender_reply_mins
    FROM loan_offers o JOIN profiles p ON p.id = o.lender_id
   WHERE o.status = 'active' OR o.lender_id = auth.uid();

CREATE OR REPLACE VIEW my_loans AS
  SELECT l.id, l.number, l.offer_id, l.principal, l.days, l.rate, l.repayment_every, l.interest, l.borrower_fee, l.lender_fee,
         l.total_due, l.repaid, l.late_fees, l.late_fee_pct_day, l.late_fee_cap_pct, l.purpose, l.status, l.paid_early,
         l.respond_by, l.approved_at, l.sign_by, l.signed_at, l.disbursed_at, l.closed_at, l.created_at,
         CASE WHEN l.borrower_id = auth.uid() THEN 'borrower' ELSE 'lender' END AS my_side,
         CASE WHEN l.borrower_id = auth.uid() THEN l.lender_id ELSE l.borrower_id END AS other_id,
         CASE WHEN l.borrower_id = auth.uid() THEN lp.username ELSE bp.username END AS other_handle,
         CASE WHEN l.borrower_id = auth.uid() THEN lp.role ELSE bp.role END AS other_tier,
         CASE WHEN l.borrower_id = auth.uid() THEN lp.account_health ELSE bp.account_health END AS other_health,
         (SELECT min(due_date) FROM loan_instalments i WHERE i.loan_id = l.id AND i.paid < i.amount) AS next_due_date,
         (SELECT amount - paid FROM loan_instalments i WHERE i.loan_id = l.id AND i.paid < i.amount ORDER BY n LIMIT 1) AS next_due_amount,
         (SELECT count(*) FROM loan_instalments i WHERE i.loan_id = l.id)::int AS instalments,
         (SELECT count(*) FROM loan_instalments i WHERE i.loan_id = l.id AND i.paid >= i.amount)::int AS instalments_paid,
         CASE WHEN l.status IN ('active', 'overdue') AND l.borrower_id = auth.uid() THEN loan_payoff_amount(l) END AS payoff_today,
         EXISTS (SELECT 1 FROM loan_ratings r WHERE r.loan_id = l.id AND r.rater_id = auth.uid()) AS rated,
         EXISTS (SELECT 1 FROM loan_disputes d WHERE d.loan_id = l.id AND d.status IN ('open', 'reviewing')) AS disputed
    FROM loans l JOIN profiles bp ON bp.id = l.borrower_id JOIN profiles lp ON lp.id = l.lender_id
   WHERE auth.uid() IN (l.borrower_id, l.lender_id);

-- ── Access ───────────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['platform_settings', 'ledger_journals', 'ledger_entries', 'community_collections', 'collection_payments',
    'community_withdrawals', 'community_withdrawal_votes', 'ajo_groups', 'ajo_members', 'ajo_cycles', 'ajo_contributions',
    'loan_offers', 'loans', 'loan_instalments', 'loan_events', 'loan_disputes', 'loan_ratings', 'money_runs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I FROM celeray_anon, celeray_authenticated', t);
    EXECUTE format('REVOKE ALL ON %I FROM celeray_anon', t);
  END LOOP;
END $$;
-- Loans and offers are read through the views only.
REVOKE ALL ON loan_offers, loans, ledger_journals FROM celeray_authenticated;

DROP POLICY IF EXISTS read_signed_in ON platform_settings;
CREATE POLICY read_signed_in ON platform_settings FOR SELECT TO celeray_authenticated USING (true);
DROP POLICY IF EXISTS own_entries ON ledger_entries;
CREATE POLICY own_entries ON ledger_entries FOR SELECT TO celeray_authenticated USING (user_id = auth.uid() OR is_platform_admin());

-- The community's money is an open record for every member.
DROP POLICY IF EXISTS community_read ON community_collections;
CREATE POLICY community_read ON community_collections FOR SELECT TO celeray_authenticated USING (community_id = my_community_id() OR is_platform_admin());
DROP POLICY IF EXISTS community_read ON collection_payments;
CREATE POLICY community_read ON collection_payments FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM community_collections c WHERE c.id = collection_id AND (c.community_id = my_community_id() OR is_platform_admin())));
DROP POLICY IF EXISTS community_read ON community_withdrawals;
CREATE POLICY community_read ON community_withdrawals FOR SELECT TO celeray_authenticated USING (community_id = my_community_id() OR is_platform_admin());
DROP POLICY IF EXISTS community_read ON community_withdrawal_votes;
CREATE POLICY community_read ON community_withdrawal_votes FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM community_withdrawals w WHERE w.id = withdrawal_id AND (w.community_id = my_community_id() OR is_platform_admin())));
DROP POLICY IF EXISTS community_read ON ajo_groups;
CREATE POLICY community_read ON ajo_groups FOR SELECT TO celeray_authenticated USING (community_id = my_community_id());
DROP POLICY IF EXISTS community_read ON ajo_members;
CREATE POLICY community_read ON ajo_members FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM ajo_groups g WHERE g.id = group_id AND g.community_id = my_community_id()));
DROP POLICY IF EXISTS community_read ON ajo_cycles;
CREATE POLICY community_read ON ajo_cycles FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM ajo_groups g WHERE g.id = group_id AND g.community_id = my_community_id()));
DROP POLICY IF EXISTS community_read ON ajo_contributions;
CREATE POLICY community_read ON ajo_contributions FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM ajo_groups g WHERE g.id = group_id AND g.community_id = my_community_id()));
DROP POLICY IF EXISTS party_read ON loan_instalments;
CREATE POLICY party_read ON loan_instalments FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM loans l WHERE l.id = loan_id AND auth.uid() IN (l.borrower_id, l.lender_id)));
DROP POLICY IF EXISTS party_read ON loan_events;
CREATE POLICY party_read ON loan_events FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM loans l WHERE l.id = loan_id AND auth.uid() IN (l.borrower_id, l.lender_id)));
DROP POLICY IF EXISTS own_read ON loan_disputes;
CREATE POLICY own_read ON loan_disputes FOR SELECT TO celeray_authenticated USING (opened_by = auth.uid() OR is_platform_admin());
DROP POLICY IF EXISTS public_read ON loan_ratings;
CREATE POLICY public_read ON loan_ratings FOR SELECT TO celeray_authenticated USING (true);

GRANT SELECT ON market_offers, my_loans TO celeray_authenticated;
REVOKE ALL ON market_offers, my_loans FROM celeray_anon;

-- Functions: Supabase lets every role run new functions by default. Lock them all,
-- then open only the ones the app calls. The ledger helpers stay closed.
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname IN (
              'setting', 'require_user', 'money_error', 'fmt_naira', 'my_community_id', 'is_community_mod', 'is_platform_admin',
              'role_rank', 'tier_loan_limit', 'verification_level', 'log_txn', 'notify', 'health_change', 'ledger_no_change',
              'ledger_check_balanced', 'apply_pot', 'post_journal', 'collection_create', 'collection_pay', 'collection_close',
              'withdrawal_voters', 'community_withdrawal_request', 'community_withdrawal_vote', 'community_withdrawal_cancel',
              'ajo_step', 'ajo_create', 'ajo_join', 'ajo_add_member', 'ajo_leave', 'ajo_set_auto_debit', 'ajo_start', 'ajo_pay_for',
              'ajo_pay', 'loan_event', 'loan_schedule', 'loan_quote', 'market_set_role', 'loan_expire_stale', 'loan_offer_create',
              'loan_offer_set_status', 'loan_request', 'loan_respond', 'loan_sign', 'loan_cancel', 'loan_payoff_amount',
              'loan_repay_for', 'loan_late_owed', 'loan_repay', 'loan_dispute_open', 'loan_rate', 'loan_borrower_record', 'money_daily_run') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, celeray_anon, celeray_authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO celeray_service', f.sig);
  END LOOP;
END $$;

-- Called by the app as the signed-in member (each checks auth.uid() itself).
GRANT EXECUTE ON FUNCTION
  setting(text), money_error(text), fmt_naira(numeric), role_rank(text), tier_loan_limit(text, text),
  my_community_id(), is_community_mod(uuid), is_platform_admin(), require_user(),
  loan_payoff_amount(loans), loan_schedule(numeric, int, int, date),
  collection_create(text, text, numeric, boolean, numeric, date, uuid, text),
  collection_pay(uuid, numeric, text, text), collection_close(uuid),
  community_withdrawal_request(numeric, text, text), community_withdrawal_vote(uuid, boolean), community_withdrawal_cancel(uuid),
  ajo_create(text, numeric, text, int, date, text, numeric, boolean), ajo_join(uuid), ajo_add_member(uuid, uuid), ajo_leave(uuid),
  ajo_set_auto_debit(uuid, boolean), ajo_start(uuid, uuid[]), ajo_pay(uuid),
  loan_quote(uuid, numeric, int), market_set_role(text),
  loan_offer_create(numeric, numeric, jsonb, numeric, int, numeric, numeric, text, int, boolean),
  loan_offer_set_status(uuid, text), loan_request(uuid, numeric, int, text), loan_respond(uuid, boolean),
  loan_sign(uuid), loan_cancel(uuid), loan_repay(uuid, text, numeric),
  loan_dispute_open(uuid, text, text, text), loan_rate(uuid, int, text[], text), loan_borrower_record(uuid)
TO celeray_authenticated;

-- Live updates for the new screens.
-- Live updates through the backend change feed (replaces the Supabase realtime publication).
DO $feed$
DECLARE t text; cols text;
BEGIN
  FOREACH t IN ARRAY ARRAY['collection_payments', 'community_withdrawal_votes', 'ajo_contributions', 'loan_events'] LOOP
    SELECT string_agg(quote_literal(a.attname), ', ' ORDER BY array_position(i.indkey, a.attnum)) INTO cols
      FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
     WHERE i.indrelid = t::regclass AND i.indisprimary;
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_change_feed', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION log_change(%s)', t || '_change_feed', t, cols);
  END LOOP;
END $feed$;
