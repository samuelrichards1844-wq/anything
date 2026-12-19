-- Celeray 2.0 money modules (product plan sections 3, 5.3–5.5, 9):
--   * a double-entry, append-only ledger behind every balance change, with idempotency keys
--   * wallet pots: available (profiles.wallet_balance), locked in ads (balance_locked), ajo savings
--   * ajo groups, community dues / collections, the P2P loan market
-- Every money change runs in one of the functions below (SECURITY DEFINER, acting as
-- auth.uid()); the app can read these tables but never write them directly.

-- ── Settings (open questions 2–4 in the plan: placeholders until decided) ────────
CREATE TABLE platform_settings (
  key        text PRIMARY KEY,
  value      numeric NOT NULL,
  note       text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform_settings (key, value, note) VALUES
  ('loan_rate_cap_pct_30d', 10, 'Max flat interest per 30 days (%)'),
  ('loan_platform_fee_pct', 10, 'Platform share of interest (%), split half borrower / half lender'),
  ('loan_pool_share_pct', 20, 'Share of platform fees paid into the default protection pool (%)'),
  ('loan_late_fee_pct_day', 0.5, 'Late fee per day (%) of the overdue instalment'),
  ('loan_late_fee_cap_pct', 10, 'Max total late fee (%)'),
  ('loan_approval_minutes', 10, 'Time a lender has to approve a request'),
  ('loan_sign_minutes', 30, 'Time a borrower has to sign after approval'),
  ('ajo_payout_fee_pct', 1, 'Fee on each ajo payout (%)'),
  ('kyc1_loan_limit', 50000, 'Max open borrowing at verification level 1 (NGN)'),
  ('kyc2_loan_limit', 500000, 'Max open borrowing at verification level 2 (NGN)');

CREATE OR REPLACE FUNCTION setting(p_key text) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT value FROM platform_settings WHERE key = p_key $$;

-- ── Ledger ──────────────────────────────────────────────────────────────────────
-- Accounts: 'user:<id>:available', 'user:<id>:locked', 'user:<id>:ajo',
-- 'ajo:<group>', 'community:<id>', 'loan:<id>', 'platform:fees', 'platform:pool', 'external:bank'.
CREATE TABLE ledger_journals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind            text NOT NULL,
  idempotency_key text UNIQUE,
  description     text,
  created_by      uuid,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ledger_entries (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journal_id uuid NOT NULL REFERENCES ledger_journals(id),
  account    text NOT NULL,
  user_id    uuid,
  amount     numeric(14,2) NOT NULL CHECK (amount <> 0), -- + into the account, − out of it
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_account_idx ON ledger_entries (account, created_at);
CREATE INDEX ledger_entries_user_idx ON ledger_entries (user_id, created_at DESC);

-- Append-only.
CREATE OR REPLACE FUNCTION ledger_no_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'The ledger is append-only'; END $$;
CREATE TRIGGER ledger_entries_append_only BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_no_change();
CREATE TRIGGER ledger_journals_append_only BEFORE UPDATE OR DELETE ON ledger_journals
  FOR EACH ROW EXECUTE FUNCTION ledger_no_change();

-- Every journal must balance to zero by commit time.
CREATE OR REPLACE FUNCTION ledger_check_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v numeric;
BEGIN
  SELECT coalesce(sum(amount), 0) INTO v FROM ledger_entries WHERE journal_id = NEW.journal_id;
  IF v <> 0 THEN RAISE EXCEPTION 'Ledger journal % does not balance (%)', NEW.journal_id, v; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ledger_entries_balanced AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger_check_balanced();

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS ajo_savings numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS loan_restricted boolean NOT NULL DEFAULT false;
ALTER TABLE sub_communities ADD COLUMN IF NOT EXISTS wallet_balance numeric(14,2) NOT NULL DEFAULT 0;

-- Apply a user's pot change to the cached balance columns (raises if a pot goes negative).
CREATE OR REPLACE FUNCTION apply_pot(p_user uuid, p_pot text, p_amount numeric) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v numeric;
BEGIN
  IF p_pot = 'available' THEN
    UPDATE profiles SET wallet_balance = wallet_balance + p_amount WHERE id = p_user RETURNING wallet_balance INTO v;
  ELSIF p_pot = 'locked' THEN
    UPDATE profiles SET balance_locked = balance_locked + p_amount WHERE id = p_user RETURNING balance_locked INTO v;
  ELSIF p_pot = 'ajo' THEN
    UPDATE profiles SET ajo_savings = ajo_savings + p_amount WHERE id = p_user RETURNING ajo_savings INTO v;
  ELSE
    RAISE EXCEPTION 'Unknown pot %', p_pot;
  END IF;
  IF v IS NULL THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v < 0 THEN RAISE EXCEPTION 'insufficient_funds'; END IF;
END $$;

-- Post a balanced journal. p_lines: [{account, amount}]; user pots update their cached balance.
-- Returns NULL (and does nothing) if p_key was already used.
CREATE OR REPLACE FUNCTION post_journal(p_kind text, p_key text, p_description text, p_lines jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_id uuid; l jsonb; v_acct text; v_amt numeric; v_parts text[];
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
      UPDATE sub_communities SET wallet_balance = wallet_balance + v_amt WHERE id = v_parts[2]::uuid;
    END IF;
  END LOOP;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION require_user() RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Log in to continue' USING ERRCODE = '42501'; END IF;
  RETURN auth.uid();
END $$;

CREATE OR REPLACE FUNCTION money_error(p_message text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object('success', false, 'error', p_message)
$$;

-- ── Wallet: send to a username (level 1) ────────────────────────────────────────
CREATE OR REPLACE FUNCTION wallet_send(p_to_username text, p_amount numeric, p_note text DEFAULT NULL, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); v_to uuid; v_level int;
BEGIN
  SELECT kyc_level INTO v_level FROM profiles WHERE id = v_me;
  IF v_level < 1 THEN RETURN money_error('Verify your identity (level 1) to send money'); END IF;
  SELECT id INTO v_to FROM profiles WHERE lower(username) = lower(ltrim(p_to_username, '@')) AND deleted_at IS NULL;
  IF v_to IS NULL THEN RETURN money_error('No member with that username'); END IF;
  IF v_to = v_me THEN RETURN money_error('You cannot send money to yourself'); END IF;
  IF p_amount IS NULL OR p_amount < 100 THEN RETURN money_error('The smallest amount is ₦100'); END IF;
  BEGIN
    IF post_journal('wallet_send', p_key, coalesce(p_note, 'Send'), jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -p_amount),
      jsonb_build_object('account', 'user:' || v_to || ':available', 'amount', p_amount))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in Available'); END;
  INSERT INTO transactions (user_id, sender_id, recipient_id, type, direction, amount, description, note)
    VALUES (v_me, v_me, v_to, 'transfer_out', 'debit', -p_amount, 'Sent to @' || ltrim(p_to_username, '@'), p_note),
           (v_to, v_me, v_to, 'transfer_in', 'credit', p_amount, 'Received from @' || (SELECT username FROM profiles WHERE id = v_me), p_note);
  INSERT INTO notifications (user_id, title, message, type, category, action_url)
    VALUES (v_to, '₦' || to_char(p_amount, 'FM999G999G990') || ' received', 'From @' || (SELECT username FROM profiles WHERE id = v_me), 'payment', 'money', '/dashboard/wallet');
  RETURN jsonb_build_object('success', true);
END $$;

-- ── Ajo (rotating savings) ──────────────────────────────────────────────────────
CREATE TABLE ajo_groups (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  amount        numeric(12,2) NOT NULL CHECK (amount >= 500),
  frequency     text NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  slots         integer NOT NULL CHECK (slots BETWEEN 2 AND 50),
  join_mode     text NOT NULL DEFAULT 'any_member' CHECK (join_mode IN ('any_member', 'invite')),
  first_due     date NOT NULL,
  late_fee_days integer NOT NULL DEFAULT 3,
  status        text NOT NULL DEFAULT 'forming' CHECK (status IN ('forming', 'running', 'completed', 'cancelled')),
  current_cycle integer NOT NULL DEFAULT 0,
  created_by    uuid NOT NULL REFERENCES profiles(id),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ajo_members (
  group_id   uuid NOT NULL REFERENCES ajo_groups(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slot       integer,
  paid_count integer NOT NULL DEFAULT 0,
  missed_count integer NOT NULL DEFAULT 0,
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id),
  UNIQUE (group_id, slot)
);
CREATE TABLE ajo_cycles (
  group_id     uuid NOT NULL REFERENCES ajo_groups(id) ON DELETE CASCADE,
  cycle        integer NOT NULL,
  due_date     date NOT NULL,
  recipient_id uuid NOT NULL REFERENCES profiles(id),
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid_out')),
  paid_out_at  timestamptz,
  PRIMARY KEY (group_id, cycle)
);
CREATE TABLE ajo_contributions (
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

CREATE OR REPLACE FUNCTION ajo_create(p_name text, p_amount numeric, p_frequency text, p_slots int, p_first_due date, p_join_mode text DEFAULT 'any_member')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); v_comm uuid; v_id uuid;
BEGIN
  SELECT community_id INTO v_comm FROM community_members WHERE user_id = v_me;
  IF v_comm IS NULL THEN RETURN money_error('Join a community to start an ajo group'); END IF;
  IF (SELECT kyc_level FROM profiles WHERE id = v_me) < 1 THEN RETURN money_error('Verify your identity (level 1) to use ajo'); END IF;
  IF p_first_due < CURRENT_DATE THEN RETURN money_error('The first due date must be today or later'); END IF;
  INSERT INTO ajo_groups (community_id, name, amount, frequency, slots, first_due, join_mode, created_by)
    VALUES (v_comm, trim(p_name), p_amount, p_frequency, p_slots, p_first_due, p_join_mode, v_me) RETURNING id INTO v_id;
  INSERT INTO ajo_members (group_id, user_id) VALUES (v_id, v_me);
  RETURN jsonb_build_object('success', true, 'group_id', v_id);
EXCEPTION WHEN check_violation THEN RETURN money_error('Check the amount (₦500+), members (2–50) and name');
END $$;

CREATE OR REPLACE FUNCTION ajo_join(p_group_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); g ajo_groups%ROWTYPE; v_n int;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Group not found'); END IF;
  IF g.status <> 'forming' THEN RETURN money_error('This group has already started'); END IF;
  IF g.join_mode = 'invite' THEN RETURN money_error('This group is invite only'); END IF;
  IF (SELECT kyc_level FROM profiles WHERE id = v_me) < 1 THEN RETURN money_error('Verify your identity (level 1) to use ajo'); END IF;
  IF (SELECT loan_restricted FROM profiles WHERE id = v_me) THEN RETURN money_error('Repay your overdue loan to join ajo groups'); END IF;
  SELECT count(*) INTO v_n FROM ajo_members WHERE group_id = g.id;
  IF v_n >= g.slots THEN RETURN money_error('This group is full'); END IF;
  INSERT INTO ajo_members (group_id, user_id) VALUES (g.id, v_me) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('success', true, 'members', v_n + 1, 'slots', g.slots);
END $$;

-- Creator fixes the payout order (p_order = user ids in order) and the group starts.
CREATE OR REPLACE FUNCTION ajo_start(p_group_id uuid, p_order uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); g ajo_groups%ROWTYPE; v_n int; i int;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.created_by <> v_me THEN RETURN money_error('Only the group creator can start it'); END IF;
  IF g.status <> 'forming' THEN RETURN money_error('Already started'); END IF;
  SELECT count(*) INTO v_n FROM ajo_members WHERE group_id = g.id;
  IF v_n < 2 THEN RETURN money_error('An ajo needs at least 2 members'); END IF;
  IF coalesce(array_length(p_order, 1), 0) <> v_n
     OR EXISTS (SELECT 1 FROM unnest(p_order) u WHERE u NOT IN (SELECT user_id FROM ajo_members WHERE group_id = g.id))
     OR (SELECT count(DISTINCT u) FROM unnest(p_order) u) <> v_n THEN
    RETURN money_error('The payout order must list every member once');
  END IF;
  FOR i IN 1..v_n LOOP
    UPDATE ajo_members SET slot = i WHERE group_id = g.id AND user_id = p_order[i];
    INSERT INTO ajo_cycles (group_id, cycle, due_date, recipient_id)
      VALUES (g.id, i, (g.first_due + ajo_step(g.frequency) * (i - 1))::date, p_order[i]);
  END LOOP;
  UPDATE ajo_groups SET status = 'running', slots = v_n, current_cycle = 1 WHERE id = g.id;
  RETURN jsonb_build_object('success', true);
END $$;

-- Pay this cycle's contribution from Available. When everyone has paid, the pot goes to
-- the cycle's recipient (less the payout fee) and the next cycle opens.
CREATE OR REPLACE FUNCTION ajo_pay(p_group_id uuid, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); g ajo_groups%ROWTYPE; c ajo_cycles%ROWTYPE; v_paid int; v_pot numeric; v_fee numeric; v_late numeric := 0;
BEGIN
  SELECT * INTO g FROM ajo_groups WHERE id = p_group_id FOR UPDATE;
  IF NOT FOUND OR g.status <> 'running' THEN RETURN money_error('This group is not running'); END IF;
  IF NOT EXISTS (SELECT 1 FROM ajo_members WHERE group_id = g.id AND user_id = v_me) THEN RETURN money_error('You are not in this group'); END IF;
  SELECT * INTO c FROM ajo_cycles WHERE group_id = g.id AND cycle = g.current_cycle;
  IF EXISTS (SELECT 1 FROM ajo_contributions WHERE group_id = g.id AND cycle = c.cycle AND user_id = v_me) THEN
    RETURN money_error('You have already paid this round');
  END IF;
  IF CURRENT_DATE > c.due_date + g.late_fee_days THEN v_late := round(g.amount * 0.05, 2); END IF;
  BEGIN
    IF post_journal('ajo_contribution', coalesce(p_key, 'ajo:' || g.id || ':' || c.cycle || ':' || v_me), 'Ajo contribution', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -(g.amount + v_late)),
      jsonb_build_object('account', 'ajo:' || g.id, 'amount', g.amount),
      jsonb_build_object('account', 'platform:fees', 'amount', v_late))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in Available'); END;
  INSERT INTO ajo_contributions (group_id, cycle, user_id, amount, late_fee) VALUES (g.id, c.cycle, v_me, g.amount, v_late);
  UPDATE ajo_members SET paid_count = paid_count + 1 WHERE group_id = g.id AND user_id = v_me;
  INSERT INTO transactions (user_id, type, direction, amount, description, status)
    VALUES (v_me, 'ajo_contribution', 'debit', -(g.amount + v_late), g.name || ' · round ' || c.cycle, 'completed');

  SELECT count(*) INTO v_paid FROM ajo_contributions WHERE group_id = g.id AND cycle = c.cycle;
  IF v_paid >= g.slots THEN
    v_pot := g.amount * g.slots;
    v_fee := round(v_pot * setting('ajo_payout_fee_pct') / 100, 2);
    PERFORM post_journal('ajo_payout', 'ajo-payout:' || g.id || ':' || c.cycle, 'Ajo payout', jsonb_build_array(
      jsonb_build_object('account', 'ajo:' || g.id, 'amount', -v_pot),
      jsonb_build_object('account', 'user:' || c.recipient_id || ':available', 'amount', v_pot - v_fee),
      jsonb_build_object('account', 'platform:fees', 'amount', v_fee)));
    UPDATE ajo_cycles SET status = 'paid_out', paid_out_at = now() WHERE group_id = g.id AND cycle = c.cycle;
    INSERT INTO transactions (user_id, type, direction, amount, description, status)
      VALUES (c.recipient_id, 'ajo_payout', 'credit', v_pot - v_fee, g.name || ' payout · round ' || c.cycle, 'completed');
    INSERT INTO notifications (user_id, title, message, type, category, action_url)
      VALUES (c.recipient_id, 'Your ajo payout is in', '₦' || to_char(v_pot - v_fee, 'FM999G999G990') || ' from ' || g.name, 'payment', 'money', '/dashboard/community/ajo/' || g.id);
    IF c.cycle >= g.slots THEN
      UPDATE ajo_groups SET status = 'completed' WHERE id = g.id;
    ELSE
      UPDATE ajo_groups SET current_cycle = current_cycle + 1 WHERE id = g.id;
    END IF;
  END IF;
  RETURN jsonb_build_object('success', true, 'paid', v_paid, 'of', g.slots);
END $$;

-- ── Dues and collections (community wallet) ─────────────────────────────────────
CREATE TABLE community_collections (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  title         text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  kind          text NOT NULL DEFAULT 'levy' CHECK (kind IN ('levy', 'dues', 'one_off')),
  amount        numeric(12,2) NOT NULL CHECK (amount >= 100),
  allow_partial boolean NOT NULL DEFAULT false,
  target        numeric(14,2),
  closes_on     date,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE collection_payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES community_collections(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount        numeric(12,2) NOT NULL CHECK (amount > 0),
  receipt_no    text NOT NULL UNIQUE DEFAULT ('RCPT-' || upper(substr(md5(gen_random_uuid()::text), 1, 10))),
  paid_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collection_payments_idx ON collection_payments (collection_id, user_id);

-- Withdrawals from the community wallet need 4 members at Reliable tier or above plus a moderator.
CREATE TABLE community_withdrawals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  amount        numeric(14,2) NOT NULL CHECK (amount > 0),
  purpose       text NOT NULL,
  payee         text,
  requested_by  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'rejected', 'expired')),
  open_until    date NOT NULL DEFAULT (CURRENT_DATE + 3),
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE community_withdrawal_votes (
  withdrawal_id uuid NOT NULL REFERENCES community_withdrawals(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  support       boolean NOT NULL,
  as_moderator  boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (withdrawal_id, user_id)
);

CREATE OR REPLACE FUNCTION collection_create(p_title text, p_amount numeric, p_kind text DEFAULT 'levy', p_allow_partial boolean DEFAULT false, p_target numeric DEFAULT NULL, p_closes_on date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid;
BEGIN
  IF v_comm IS NULL OR NOT is_community_mod(v_comm) THEN RETURN money_error('Only community admins can open a collection'); END IF;
  INSERT INTO community_collections (community_id, title, kind, amount, allow_partial, target, closes_on, created_by)
    VALUES (v_comm, trim(p_title), p_kind, p_amount, p_allow_partial, p_target, p_closes_on, v_me) RETURNING id INTO v_id;
  INSERT INTO notifications (user_id, title, message, type, category, action_url)
    SELECT user_id, 'New collection: ' || trim(p_title), '₦' || to_char(p_amount, 'FM999G999G990') || ' each', 'community', 'community', '/dashboard/community/contributions'
      FROM community_members WHERE community_id = v_comm AND user_id <> v_me;
  RETURN jsonb_build_object('success', true, 'collection_id', v_id);
EXCEPTION WHEN check_violation THEN RETURN money_error('Check the title and amount (₦100+)');
END $$;

CREATE OR REPLACE FUNCTION collection_pay(p_collection_id uuid, p_amount numeric DEFAULT NULL, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); c community_collections%ROWTYPE; v_paid numeric; v_due numeric; v_amt numeric; v_receipt text;
BEGIN
  SELECT * INTO c FROM community_collections WHERE id = p_collection_id;
  IF NOT FOUND OR c.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Collection not found'); END IF;
  IF c.status <> 'open' OR (c.closes_on IS NOT NULL AND c.closes_on < CURRENT_DATE) THEN RETURN money_error('This collection is closed'); END IF;
  SELECT coalesce(sum(amount), 0) INTO v_paid FROM collection_payments WHERE collection_id = c.id AND user_id = v_me;
  v_due := c.amount - v_paid;
  IF v_due <= 0 THEN RETURN money_error('You have already paid'); END IF;
  v_amt := coalesce(p_amount, v_due);
  IF NOT c.allow_partial AND v_amt <> v_due THEN RETURN money_error('This collection takes full payment only'); END IF;
  IF v_amt <= 0 OR v_amt > v_due THEN RETURN money_error('Enter up to ₦' || to_char(v_due, 'FM999G999G990')); END IF;
  BEGIN
    IF post_journal('collection_payment', p_key, c.title, jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -v_amt),
      jsonb_build_object('account', 'community:' || c.community_id, 'amount', v_amt))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in Available'); END;
  INSERT INTO collection_payments (collection_id, user_id, amount) VALUES (c.id, v_me, v_amt) RETURNING receipt_no INTO v_receipt;
  INSERT INTO transactions (user_id, type, direction, amount, description, reference, status)
    VALUES (v_me, 'community_due', 'debit', -v_amt, c.title, v_receipt, 'completed');
  RETURN jsonb_build_object('success', true, 'receipt_no', v_receipt, 'remaining', v_due - v_amt);
END $$;

CREATE OR REPLACE FUNCTION community_withdrawal_request(p_amount numeric, p_purpose text, p_payee text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); v_comm uuid := my_community_id(); v_id uuid;
BEGIN
  IF v_comm IS NULL OR NOT is_community_mod(v_comm) THEN RETURN money_error('Only community admins can request a withdrawal'); END IF;
  IF p_amount > (SELECT wallet_balance FROM sub_communities WHERE id = v_comm) THEN RETURN money_error('More than the community wallet holds'); END IF;
  INSERT INTO community_withdrawals (community_id, amount, purpose, payee, requested_by)
    VALUES (v_comm, p_amount, trim(p_purpose), p_payee, v_me) RETURNING id INTO v_id;
  RETURN jsonb_build_object('success', true, 'withdrawal_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION community_withdrawal_vote(p_withdrawal_id uuid, p_support boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); w community_withdrawals%ROWTYPE; v_role text; v_mod boolean; v_members int; v_mods int;
BEGIN
  SELECT * INTO w FROM community_withdrawals WHERE id = p_withdrawal_id FOR UPDATE;
  IF NOT FOUND OR w.community_id IS DISTINCT FROM my_community_id() THEN RETURN money_error('Request not found'); END IF;
  IF w.status <> 'open' THEN RETURN money_error('Voting has closed'); END IF;
  IF w.requested_by = v_me THEN RETURN money_error('You requested this withdrawal'); END IF;
  SELECT role INTO v_role FROM profiles WHERE id = v_me;
  v_mod := is_community_mod(w.community_id);
  IF NOT v_mod AND v_role NOT IN ('reliable', 'champion', 'odogwu', 'legend') THEN
    RETURN money_error('Voting needs Reliable tier or above');
  END IF;
  INSERT INTO community_withdrawal_votes (withdrawal_id, user_id, support, as_moderator) VALUES (w.id, v_me, p_support, v_mod)
    ON CONFLICT (withdrawal_id, user_id) DO UPDATE SET support = EXCLUDED.support;
  IF NOT p_support THEN
    INSERT INTO notifications (user_id, title, message, type, category)
      SELECT user_id, 'Objection to a withdrawal', w.purpose || ': a member objected', 'community', 'community'
        FROM community_members WHERE community_id = w.community_id;
  END IF;
  SELECT count(*) FILTER (WHERE support AND NOT as_moderator), count(*) FILTER (WHERE support AND as_moderator)
    INTO v_members, v_mods FROM community_withdrawal_votes WHERE withdrawal_id = w.id;
  IF v_members >= 4 AND v_mods >= 1 THEN
    PERFORM post_journal('community_withdrawal', 'cw:' || w.id, w.purpose, jsonb_build_array(
      jsonb_build_object('account', 'community:' || w.community_id, 'amount', -w.amount),
      jsonb_build_object('account', 'external:bank', 'amount', w.amount)));
    UPDATE community_withdrawals SET status = 'approved', decided_at = now() WHERE id = w.id;
  END IF;
  RETURN jsonb_build_object('success', true, 'members', v_members, 'moderators', v_mods);
END $$;

-- ── Loan market ─────────────────────────────────────────────────────────────────
CREATE TABLE loan_offers (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lender_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  min_amount       numeric(12,2) NOT NULL CHECK (min_amount >= 1000),
  max_amount       numeric(12,2) NOT NULL,
  -- [{days, rate}] flat rate (%) per length, e.g. [{"days":30,"rate":5},{"days":60,"rate":9}]
  terms            jsonb NOT NULL,
  repayment_every  integer NOT NULL DEFAULT 15 CHECK (repayment_every IN (7, 15, 30)),
  total_amount     numeric(14,2) NOT NULL,
  available_amount numeric(14,2) NOT NULL CHECK (available_amount >= 0),
  min_kyc_level    smallint NOT NULL DEFAULT 1,
  min_health       integer NOT NULL DEFAULT 0,
  min_role         text NOT NULL DEFAULT 'newcomer',
  max_active_loans integer NOT NULL DEFAULT 1,
  mode             text NOT NULL DEFAULT 'approval' CHECK (mode IN ('instant', 'approval')),
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (max_amount >= min_amount AND total_amount >= max_amount)
);
CREATE SEQUENCE loan_number_seq START 5100;
CREATE TABLE loans (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number          integer NOT NULL UNIQUE DEFAULT nextval('loan_number_seq'),
  offer_id        uuid NOT NULL REFERENCES loan_offers(id),
  lender_id       uuid NOT NULL REFERENCES profiles(id),
  borrower_id     uuid NOT NULL REFERENCES profiles(id),
  principal       numeric(12,2) NOT NULL,
  days            integer NOT NULL,
  rate            numeric(6,2) NOT NULL,
  interest        numeric(12,2) NOT NULL,
  borrower_fee    numeric(12,2) NOT NULL,
  lender_fee      numeric(12,2) NOT NULL,
  total_due       numeric(12,2) NOT NULL,
  repaid          numeric(12,2) NOT NULL DEFAULT 0,
  late_fees       numeric(12,2) NOT NULL DEFAULT 0,
  purpose         text,
  status          text NOT NULL DEFAULT 'requested'
                    CHECK (status IN ('requested', 'approved', 'active', 'repaid', 'overdue', 'defaulted', 'declined', 'expired', 'cancelled')),
  respond_by      timestamptz,
  sign_by         timestamptz,
  disbursed_at    timestamptz,
  closed_at       timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loans_borrower_idx ON loans (borrower_id, status);
CREATE INDEX loans_lender_idx ON loans (lender_id, status);
CREATE TABLE loan_instalments (
  loan_id  uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  n        integer NOT NULL,
  due_date date NOT NULL,
  amount   numeric(12,2) NOT NULL,
  paid     numeric(12,2) NOT NULL DEFAULT 0,
  paid_at  timestamptz,
  PRIMARY KEY (loan_id, n)
);
CREATE TABLE loan_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  loan_id    uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  message    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE loan_disputes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id     uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  opened_by   uuid NOT NULL REFERENCES profiles(id),
  reason      text NOT NULL,
  details     text,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'rejected')),
  outcome     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION role_rank(p_role text) RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_role WHEN 'newcomer' THEN 0 WHEN 'contributor' THEN 1 WHEN 'reliable' THEN 2 WHEN 'champion' THEN 3
                     WHEN 'odogwu' THEN 4 WHEN 'legend' THEN 5 ELSE 0 END
$$;

-- Repayment schedule for a loan request (no side effects): used by the offer page and on request.
CREATE OR REPLACE FUNCTION loan_quote(p_offer_id uuid, p_amount numeric, p_days int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE o loan_offers%ROWTYPE; v_rate numeric; v_interest numeric; v_fee numeric; v_total numeric; v_n int; v_each numeric; v_sched jsonb := '[]'; i int;
BEGIN
  SELECT * INTO o FROM loan_offers WHERE id = p_offer_id;
  IF NOT FOUND THEN RETURN money_error('Offer not found'); END IF;
  SELECT (t->>'rate')::numeric INTO v_rate FROM jsonb_array_elements(o.terms) t WHERE (t->>'days')::int = p_days;
  IF v_rate IS NULL THEN RETURN money_error('This lender does not offer that length'); END IF;
  IF p_amount < o.min_amount OR p_amount > o.max_amount THEN
    RETURN money_error('Amount must be ₦' || to_char(o.min_amount, 'FM999G999G990') || '–₦' || to_char(o.max_amount, 'FM999G999G990'));
  END IF;
  v_interest := round(p_amount * v_rate / 100, 2);
  v_fee := round(v_interest * setting('loan_platform_fee_pct') / 100 / 2, 2);
  v_total := p_amount + v_interest + v_fee;
  v_n := greatest(1, p_days / o.repayment_every);
  v_each := round(v_total / v_n, 2);
  FOR i IN 1..v_n LOOP
    v_sched := v_sched || jsonb_build_object('n', i, 'due_date', CURRENT_DATE + o.repayment_every * i,
      'amount', CASE WHEN i = v_n THEN v_total - v_each * (v_n - 1) ELSE v_each END);
  END LOOP;
  RETURN jsonb_build_object('success', true, 'amount', p_amount, 'days', p_days, 'rate', v_rate, 'interest', v_interest,
    'borrower_fee', v_fee, 'total', v_total, 'instalments', v_n, 'every_days', o.repayment_every, 'schedule', v_sched,
    'late_fee_pct_day', setting('loan_late_fee_pct_day'), 'late_fee_cap_pct', setting('loan_late_fee_cap_pct'));
END $$;

-- Lender posts an ad; the money is locked out of Available at once (like P2P escrow).
CREATE OR REPLACE FUNCTION loan_offer_create(p_min numeric, p_max numeric, p_terms jsonb, p_total numeric,
  p_repayment_every int DEFAULT 15, p_mode text DEFAULT 'approval', p_min_kyc int DEFAULT 1, p_min_health int DEFAULT 0,
  p_min_role text DEFAULT 'newcomer', p_max_active int DEFAULT 1, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; v_id uuid; t jsonb; v_cap numeric := setting('loan_rate_cap_pct_30d');
BEGIN
  SELECT * INTO p FROM profiles WHERE id = v_me;
  IF p.market_role NOT IN ('lender', 'business_lender') THEN RETURN money_error('Your account is set up as a borrower. Lending goes through support.'); END IF;
  IF p.kyc_level < 3 THEN RETURN money_error('Complete level 3 verification to post loan ads'); END IF;
  IF jsonb_typeof(p_terms) <> 'array' OR jsonb_array_length(p_terms) = 0 THEN RETURN money_error('Add at least one loan length and rate'); END IF;
  FOR t IN SELECT * FROM jsonb_array_elements(p_terms) LOOP
    IF (t->>'days')::int NOT IN (7, 14, 30, 60, 90) THEN RETURN money_error('Loan lengths: 7, 14, 30, 60 or 90 days'); END IF;
    IF (t->>'rate')::numeric <= 0 OR (t->>'rate')::numeric > v_cap * greatest(1, (t->>'days')::numeric / 30) THEN
      RETURN money_error('Rates must be above 0 and at most ' || v_cap || '% per 30 days');
    END IF;
  END LOOP;
  INSERT INTO loan_offers (lender_id, min_amount, max_amount, terms, repayment_every, total_amount, available_amount,
      min_kyc_level, min_health, min_role, max_active_loans, mode)
    VALUES (v_me, p_min, p_max, p_terms, p_repayment_every, p_total, p_total, greatest(1, p_min_kyc), p_min_health,
      p_min_role, p_max_active, p_mode) RETURNING id INTO v_id;
  BEGIN
    PERFORM post_journal('loan_ad_lock', coalesce(p_key, 'ad-lock:' || v_id), 'Money locked in loan ad', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -p_total),
      jsonb_build_object('account', 'user:' || v_me || ':locked', 'amount', p_total)));
  EXCEPTION WHEN raise_exception THEN
    DELETE FROM loan_offers WHERE id = v_id;
    RETURN money_error('Not enough money in Available to lock');
  END;
  RETURN jsonb_build_object('success', true, 'offer_id', v_id);
EXCEPTION WHEN check_violation THEN RETURN money_error('Check the amounts: smallest ₦1,000+, largest ≥ smallest, money to lock ≥ largest');
END $$;

-- Pause / resume / end an ad. Ending returns the unused locked money to Available.
CREATE OR REPLACE FUNCTION loan_offer_set_status(p_offer_id uuid, p_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); o loan_offers%ROWTYPE;
BEGIN
  SELECT * INTO o FROM loan_offers WHERE id = p_offer_id AND lender_id = v_me FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Ad not found'); END IF;
  IF o.status = 'ended' THEN RETURN money_error('This ad has ended'); END IF;
  IF p_status NOT IN ('active', 'paused', 'ended') THEN RETURN money_error('Unknown status'); END IF;
  IF p_status = 'ended' AND o.available_amount > 0 THEN
    PERFORM post_journal('loan_ad_unlock', 'ad-unlock:' || o.id, 'Loan ad ended', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':locked', 'amount', -o.available_amount),
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', o.available_amount)));
    UPDATE loan_offers SET available_amount = 0 WHERE id = o.id;
  END IF;
  UPDATE loan_offers SET status = p_status WHERE id = o.id;
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION loan_event(p_loan uuid, p_kind text, p_message text) RETURNS void
LANGUAGE sql SECURITY DEFINER AS $$ INSERT INTO loan_events (loan_id, kind, message) VALUES (p_loan, p_kind, p_message) $$;

-- Money leaves the lender's locked pot for the borrower; the schedule starts.
CREATE OR REPLACE FUNCTION loan_disburse(p_loan_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE l loans%ROWTYPE; q jsonb; s jsonb;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id FOR UPDATE;
  PERFORM post_journal('loan_disburse', 'disburse:' || l.id, 'Loan #' || l.number, jsonb_build_array(
    jsonb_build_object('account', 'user:' || l.lender_id || ':locked', 'amount', -l.principal),
    jsonb_build_object('account', 'user:' || l.borrower_id || ':available', 'amount', l.principal)));
  q := loan_quote(l.offer_id, l.principal, l.days);
  FOR s IN SELECT * FROM jsonb_array_elements(q->'schedule') LOOP
    INSERT INTO loan_instalments (loan_id, n, due_date, amount) VALUES (l.id, (s->>'n')::int, (s->>'due_date')::date, (s->>'amount')::numeric);
  END LOOP;
  UPDATE loans SET status = 'active', disbursed_at = now() WHERE id = l.id;
  INSERT INTO transactions (user_id, type, direction, amount, description, reference, status)
    VALUES (l.borrower_id, 'loan_received', 'credit', l.principal, 'Loan #' || l.number, 'LOAN-' || l.number, 'completed'),
           (l.lender_id, 'loan_funded', 'debit', -l.principal, 'Loan #' || l.number || ' funded from your ad', 'LOAN-' || l.number, 'completed');
  INSERT INTO notifications (user_id, title, message, type, category, action_url) VALUES
    (l.borrower_id, 'Loan paid out', '₦' || to_char(l.principal, 'FM999G999G990') || ' is in your wallet. First payment due ' || to_char((q->'schedule'->0->>'due_date')::date, 'DD Mon'), 'payment', 'money', '/market/loans/' || l.id),
    (l.lender_id, 'Your ad was matched', 'Loan #' || l.number || ' · ₦' || to_char(l.principal, 'FM999G999G990'), 'payment', 'money', '/market/loans/' || l.id);
  PERFORM loan_event(l.id, 'disbursed', 'Paid out to the borrower''s wallet');
END $$;

-- Borrower requests from an offer. Instant ads pay out at once; approval ads wait for the lender.
CREATE OR REPLACE FUNCTION loan_request(p_offer_id uuid, p_amount numeric, p_days int, p_purpose text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; o loan_offers%ROWTYPE; q jsonb; v_active int; v_open numeric; v_limit numeric; v_id uuid; v_num int;
BEGIN
  SELECT * INTO p FROM profiles WHERE id = v_me;
  SELECT * INTO o FROM loan_offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND OR o.status <> 'active' THEN RETURN money_error('This offer is no longer available'); END IF;
  IF o.lender_id = v_me THEN RETURN money_error('You cannot borrow from your own ad'); END IF;
  IF p.market_role IS DISTINCT FROM 'borrower' AND p.market_role IS NOT NULL THEN RETURN money_error('Your account is set up for lending'); END IF;
  IF p.loan_restricted THEN RETURN money_error('Repay your overdue loan before borrowing again'); END IF;
  IF p.kyc_level < greatest(1, o.min_kyc_level) THEN RETURN money_error('This offer needs verification level ' || greatest(1, o.min_kyc_level)); END IF;
  IF p.account_health < o.min_health THEN RETURN money_error('This offer needs account health ' || o.min_health || '+'); END IF;
  IF role_rank(p.role) < role_rank(o.min_role) THEN RETURN money_error('This offer needs ' || initcap(o.min_role) || ' tier or above'); END IF;
  SELECT count(*), coalesce(sum(total_due - repaid), 0) INTO v_active, v_open FROM loans
    WHERE borrower_id = v_me AND status IN ('requested', 'approved', 'active', 'overdue');
  IF v_active >= o.max_active_loans THEN RETURN money_error('This lender allows ' || o.max_active_loans || ' open loan(s) at a time'); END IF;
  IF EXISTS (SELECT 1 FROM loans WHERE borrower_id = v_me AND status = 'overdue') THEN RETURN money_error('Repay your overdue loan first'); END IF;
  v_limit := CASE WHEN p.kyc_level >= 2 THEN setting('kyc2_loan_limit') ELSE setting('kyc1_loan_limit') END;
  IF v_open + p_amount > v_limit THEN
    RETURN money_error('Your borrowing limit is ₦' || to_char(v_limit, 'FM999G999G990') || CASE WHEN p.kyc_level < 2 THEN '. Verify to level 2 for more.' ELSE '' END);
  END IF;
  IF p_amount > o.available_amount THEN RETURN money_error('The lender has ₦' || to_char(o.available_amount, 'FM999G999G990') || ' left on this ad'); END IF;
  q := loan_quote(o.id, p_amount, p_days);
  IF NOT (q->>'success')::boolean THEN RETURN q; END IF;

  UPDATE loan_offers SET available_amount = available_amount - p_amount WHERE id = o.id; -- reserved while pending
  INSERT INTO loans (offer_id, lender_id, borrower_id, principal, days, rate, interest, borrower_fee, lender_fee, total_due, purpose, status, respond_by)
    VALUES (o.id, o.lender_id, v_me, p_amount, p_days, (q->>'rate')::numeric, (q->>'interest')::numeric,
      (q->>'borrower_fee')::numeric, (q->>'borrower_fee')::numeric, (q->>'total')::numeric, left(p_purpose, 40),
      'requested', now() + make_interval(mins => setting('loan_approval_minutes')::int))
    RETURNING id, number INTO v_id, v_num;
  PERFORM loan_event(v_id, 'requested', 'Request sent');
  IF o.mode = 'instant' THEN
    PERFORM loan_disburse(v_id);
    RETURN jsonb_build_object('success', true, 'loan_id', v_id, 'status', 'active');
  END IF;
  INSERT INTO notifications (user_id, title, message, type, category, action_url)
    VALUES (o.lender_id, 'Loan request · respond in ' || setting('loan_approval_minutes') || ' min',
            '₦' || to_char(p_amount, 'FM999G999G990') || ' for ' || p_days || ' days from @' || p.username, 'payment', 'money', '/market/lend');
  RETURN jsonb_build_object('success', true, 'loan_id', v_id, 'status', 'requested', 'number', v_num);
END $$;

CREATE OR REPLACE FUNCTION loan_release_reservation(l loans) RETURNS void
LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE loan_offers SET available_amount = available_amount + l.principal WHERE id = l.offer_id
$$;

-- Lender accepts or declines a request; accepted requests wait for the borrower to sign.
CREATE OR REPLACE FUNCTION loan_respond(p_loan_id uuid, p_accept boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND lender_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status <> 'requested' THEN RETURN money_error('This request is no longer open'); END IF;
  IF l.respond_by < now() THEN
    UPDATE loans SET status = 'expired', closed_at = now() WHERE id = l.id;
    PERFORM loan_release_reservation(l);
    RETURN money_error('The time to respond ran out');
  END IF;
  IF p_accept THEN
    UPDATE loans SET status = 'approved', sign_by = now() + make_interval(mins => setting('loan_sign_minutes')::int) WHERE id = l.id;
    PERFORM loan_event(l.id, 'approved', 'Lender approved · waiting for the borrower to sign');
    INSERT INTO notifications (user_id, title, message, type, category, action_url)
      VALUES (l.borrower_id, 'Your loan was approved', 'Sign within ' || setting('loan_sign_minutes') || ' minutes to receive the money', 'payment', 'money', '/market/loans/' || l.id);
  ELSE
    UPDATE loans SET status = 'declined', closed_at = now() WHERE id = l.id;
    PERFORM loan_release_reservation(l);
    PERFORM loan_event(l.id, 'declined', 'Lender declined');
    INSERT INTO notifications (user_id, title, message, type, category, action_url)
      VALUES (l.borrower_id, 'Loan request declined', 'Try another offer in Market', 'payment', 'money', '/market');
  END IF;
  RETURN jsonb_build_object('success', true);
END $$;

-- Borrower signs the agreement (with the transaction PIN checked by the backend in future).
CREATE OR REPLACE FUNCTION loan_sign(p_loan_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status <> 'approved' THEN RETURN money_error('Nothing to sign'); END IF;
  IF l.sign_by < now() THEN
    UPDATE loans SET status = 'expired', closed_at = now() WHERE id = l.id;
    PERFORM loan_release_reservation(l);
    RETURN money_error('The time to sign ran out. Request again.');
  END IF;
  PERFORM loan_event(l.id, 'signed', 'Borrower signed the agreement');
  PERFORM loan_disburse(l.id);
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION loan_cancel(p_loan_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status NOT IN ('requested', 'approved') THEN RETURN money_error('This request cannot be cancelled'); END IF;
  UPDATE loans SET status = 'cancelled', closed_at = now() WHERE id = l.id;
  PERFORM loan_release_reservation(l);
  PERFORM loan_event(l.id, 'cancelled', 'Borrower cancelled the request');
  RETURN jsonb_build_object('success', true);
END $$;

-- Repay from Available (any amount up to what's left). The lender gets it minus their fee;
-- the platform fee is split with the default protection pool.
CREATE OR REPLACE FUNCTION loan_repay(p_loan_id uuid, p_amount numeric DEFAULT NULL, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE; v_left numeric; v_amt numeric; v_fees numeric; v_fee_share numeric; v_pool numeric; i record; v_rest numeric; v_pay numeric;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status NOT IN ('active', 'overdue') THEN RETURN money_error('This loan is not open'); END IF;
  v_left := l.total_due + l.late_fees - l.repaid;
  v_amt := least(coalesce(p_amount, v_left), v_left);
  IF v_amt <= 0 THEN RETURN money_error('Enter an amount'); END IF;
  -- Platform keeps (borrower fee + lender fee + late fees) in proportion to what is repaid.
  v_fees := round((l.borrower_fee + l.lender_fee) * v_amt / (l.total_due + l.late_fees), 2);
  v_pool := round(v_fees * setting('loan_pool_share_pct') / 100, 2);
  v_fee_share := v_fees - v_pool;
  BEGIN
    IF post_journal('loan_repayment', p_key, 'Loan #' || l.number || ' repayment', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -v_amt),
      jsonb_build_object('account', 'user:' || l.lender_id || ':available', 'amount', v_amt - v_fees),
      jsonb_build_object('account', 'platform:fees', 'amount', v_fee_share),
      jsonb_build_object('account', 'platform:pool', 'amount', v_pool))) IS NULL THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true);
    END IF;
  EXCEPTION WHEN raise_exception THEN RETURN money_error('Not enough money in Available'); END;
  v_rest := v_amt;
  FOR i IN SELECT * FROM loan_instalments WHERE loan_id = l.id AND paid < amount ORDER BY n LOOP
    EXIT WHEN v_rest <= 0;
    v_pay := least(v_rest, i.amount - i.paid);
    UPDATE loan_instalments SET paid = paid + v_pay, paid_at = CASE WHEN paid + v_pay >= amount THEN now() ELSE paid_at END
      WHERE loan_id = l.id AND n = i.n;
    v_rest := v_rest - v_pay;
  END LOOP;
  UPDATE loans SET repaid = repaid + v_amt WHERE id = l.id;
  INSERT INTO transactions (user_id, type, direction, amount, description, reference, status) VALUES
    (v_me, 'loan_repayment', 'debit', -v_amt, 'Loan #' || l.number || ' repayment', 'LOAN-' || l.number, 'completed'),
    (l.lender_id, 'loan_repayment_received', 'credit', v_amt - v_fees, 'Loan #' || l.number || ' repayment received', 'LOAN-' || l.number, 'completed');
  PERFORM loan_event(l.id, 'repayment', '₦' || to_char(v_amt, 'FM999G999G990') || ' repaid');
  IF l.repaid + v_amt >= l.total_due + l.late_fees THEN
    UPDATE loans SET status = 'repaid', closed_at = now() WHERE id = l.id;
    UPDATE profiles SET loan_restricted = false WHERE id = v_me
      AND NOT EXISTS (SELECT 1 FROM loans WHERE borrower_id = v_me AND status IN ('overdue', 'defaulted') AND id <> l.id);
    IF l.status = 'active' THEN PERFORM calculate_health_change(v_me, 'contribution_on_due_date'); END IF;
    PERFORM loan_event(l.id, 'repaid', 'Loan repaid in full');
    INSERT INTO notifications (user_id, title, message, type, category, action_url) VALUES
      (l.lender_id, 'Loan #' || l.number || ' repaid in full', 'The money is back in your wallet', 'payment', 'money', '/market/loans/' || l.id);
  END IF;
  RETURN jsonb_build_object('success', true, 'paid', v_amt, 'left', v_left - v_amt);
END $$;

-- Daily (cron): expire stale requests, mark overdue loans, add capped late fees, restrict defaulters.
CREATE OR REPLACE FUNCTION loan_daily_run()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE l loans%ROWTYPE; v_expired int := 0; v_overdue int := 0; v_fee numeric; v_cap numeric;
BEGIN
  FOR l IN SELECT * FROM loans WHERE (status = 'requested' AND respond_by < now()) OR (status = 'approved' AND sign_by < now()) FOR UPDATE LOOP
    UPDATE loans SET status = 'expired', closed_at = now() WHERE id = l.id;
    PERFORM loan_release_reservation(l);
    v_expired := v_expired + 1;
  END LOOP;
  FOR l IN SELECT lo.* FROM loans lo WHERE lo.status IN ('active', 'overdue')
             AND EXISTS (SELECT 1 FROM loan_instalments i WHERE i.loan_id = lo.id AND i.paid < i.amount AND i.due_date < CURRENT_DATE)
           FOR UPDATE LOOP
    v_cap := round(l.total_due * setting('loan_late_fee_cap_pct') / 100, 2);
    v_fee := least(round((SELECT sum(amount - paid) FROM loan_instalments WHERE loan_id = l.id AND paid < amount AND due_date < CURRENT_DATE)
                         * setting('loan_late_fee_pct_day') / 100, 2), greatest(0, v_cap - l.late_fees));
    UPDATE loans SET status = 'overdue', late_fees = late_fees + v_fee WHERE id = l.id;
    UPDATE profiles SET loan_restricted = true WHERE id = l.borrower_id;
    IF l.status = 'active' THEN
      PERFORM loan_event(l.id, 'overdue', 'Payment missed · late fees apply');
      INSERT INTO notifications (user_id, title, message, type, category, action_url) VALUES
        (l.borrower_id, 'Loan #' || l.number || ' is overdue', 'Repay now to stop late fees. Borrowing, withdrawals and ajo are paused until you do.', 'payment', 'money', '/market/loans/' || l.id),
        (l.lender_id, 'Borrower overdue on loan #' || l.number, 'Celeray is collecting. You do not need to contact the borrower.', 'payment', 'money', '/market/loans/' || l.id);
    END IF;
    v_overdue := v_overdue + 1;
  END LOOP;
  RETURN jsonb_build_object('expired', v_expired, 'overdue', v_overdue);
END $$;

CREATE OR REPLACE FUNCTION loan_dispute_open(p_loan_id uuid, p_reason text, p_details text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_me uuid := require_user(); v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM loans WHERE id = p_loan_id AND v_me IN (borrower_id, lender_id)) THEN RETURN money_error('Loan not found'); END IF;
  INSERT INTO loan_disputes (loan_id, opened_by, reason, details) VALUES (p_loan_id, v_me, p_reason, p_details) RETURNING id INTO v_id;
  PERFORM loan_event(p_loan_id, 'dispute', 'Dispute opened: ' || p_reason);
  RETURN jsonb_build_object('success', true, 'dispute_id', v_id);
END $$;

-- ── Anonymous market views (handles and stats only; never names, phones or accounts) ──
CREATE OR REPLACE VIEW market_offers AS
  SELECT o.id, o.min_amount, o.max_amount, o.terms, o.repayment_every, o.available_amount, o.min_kyc_level,
         o.min_health, o.min_role, o.max_active_loans, o.mode, o.status, o.created_at,
         o.lender_id = auth.uid() AS is_mine,
         p.username AS lender_handle, p.role AS lender_role, p.account_health AS lender_health,
         (SELECT count(*) FROM loans l WHERE l.lender_id = o.lender_id AND l.status IN ('active', 'overdue', 'repaid', 'defaulted'))::int AS lender_loans_funded,
         (SELECT round(100.0 * count(*) FILTER (WHERE l.status IN ('active', 'repaid', 'overdue', 'defaulted')) / nullif(count(*) FILTER (WHERE l.status <> 'cancelled'), 0))
            FROM loans l WHERE l.lender_id = o.lender_id)::int AS lender_completion_pct
    FROM loan_offers o JOIN profiles p ON p.id = o.lender_id
   WHERE o.status = 'active' OR o.lender_id = auth.uid();

CREATE OR REPLACE VIEW my_loans AS
  SELECT l.id, l.number, l.offer_id, l.principal, l.days, l.rate, l.interest, l.borrower_fee, l.total_due, l.repaid,
         l.late_fees, l.purpose, l.status, l.respond_by, l.sign_by, l.disbursed_at, l.closed_at, l.created_at,
         CASE WHEN l.borrower_id = auth.uid() THEN 'borrower' ELSE 'lender' END AS my_side,
         CASE WHEN l.borrower_id = auth.uid() THEN lp.username ELSE bp.username END AS other_handle,
         CASE WHEN l.borrower_id = auth.uid() THEN lp.role ELSE bp.role END AS other_role,
         CASE WHEN l.borrower_id = auth.uid() THEN lp.account_health ELSE bp.account_health END AS other_health,
         CASE WHEN l.lender_id = auth.uid() THEN bp.kyc_level END AS borrower_kyc_level,
         CASE WHEN l.lender_id = auth.uid() THEN
           (SELECT count(*) FROM loans x WHERE x.borrower_id = l.borrower_id AND x.status = 'repaid')::int END AS borrower_loans_repaid,
         CASE WHEN l.lender_id = auth.uid() THEN
           (SELECT count(*) FROM ajo_contributions a WHERE a.user_id = l.borrower_id)::int END AS borrower_ajo_payments,
         (SELECT min(due_date) FROM loan_instalments i WHERE i.loan_id = l.id AND i.paid < i.amount) AS next_due_date,
         (SELECT amount - paid FROM loan_instalments i WHERE i.loan_id = l.id AND i.paid < i.amount ORDER BY n LIMIT 1) AS next_due_amount
    FROM loans l JOIN profiles bp ON bp.id = l.borrower_id JOIN profiles lp ON lp.id = l.lender_id
   WHERE auth.uid() IN (l.borrower_id, l.lender_id);

-- Demand board for lenders: anonymous requests by amount band × length (last 30 days).
CREATE OR REPLACE VIEW market_demand AS
  SELECT CASE WHEN principal < 20000 THEN 'Under ₦20k' WHEN principal < 100000 THEN '₦20k–₦100k' ELSE '₦100k+' END AS amount_band,
         days, count(*)::int AS requests
    FROM loans WHERE created_at > now() - interval '30 days'
   GROUP BY 1, 2;

-- ── Access ──────────────────────────────────────────────────────────────────────
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ajo_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE ajo_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE ajo_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ajo_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_withdrawal_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_instalments ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_disputes ENABLE ROW LEVEL SECURITY;

-- Read only for the app role; writes go through the functions.
REVOKE INSERT, UPDATE, DELETE ON platform_settings, ledger_journals, ledger_entries, ajo_groups, ajo_members, ajo_cycles,
  ajo_contributions, community_collections, collection_payments, community_withdrawals, community_withdrawal_votes,
  loan_offers, loans, loan_instalments, loan_events, loan_disputes FROM celeray_authenticated;
REVOKE ALL ON loan_offers, loans FROM celeray_authenticated; -- only through the anonymous views

CREATE POLICY read_signed_in ON platform_settings FOR SELECT TO celeray_authenticated USING (true);
CREATE POLICY own_entries ON ledger_entries FOR SELECT TO celeray_authenticated USING (user_id = auth.uid());
CREATE POLICY staff_read ON ledger_entries FOR SELECT TO celeray_authenticated USING (is_app_admin());
CREATE POLICY community_read ON ajo_groups FOR SELECT TO celeray_authenticated USING (community_id = my_community_id());
CREATE POLICY community_read ON ajo_members FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM ajo_groups g WHERE g.id = group_id AND g.community_id = my_community_id()));
CREATE POLICY community_read ON ajo_cycles FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM ajo_groups g WHERE g.id = group_id AND g.community_id = my_community_id()));
CREATE POLICY community_read ON ajo_contributions FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM ajo_groups g WHERE g.id = group_id AND g.community_id = my_community_id()));
-- Treasury view: the community's money is an open record for every member.
CREATE POLICY community_read ON community_collections FOR SELECT TO celeray_authenticated USING (community_id = my_community_id());
CREATE POLICY community_read ON collection_payments FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM community_collections c WHERE c.id = collection_id AND c.community_id = my_community_id()));
CREATE POLICY community_read ON community_withdrawals FOR SELECT TO celeray_authenticated USING (community_id = my_community_id());
CREATE POLICY community_read ON community_withdrawal_votes FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM community_withdrawals w WHERE w.id = withdrawal_id AND w.community_id = my_community_id()));
CREATE POLICY party_read ON loan_instalments FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM loans l WHERE l.id = loan_id AND auth.uid() IN (l.borrower_id, l.lender_id)));
CREATE POLICY party_read ON loan_events FOR SELECT TO celeray_authenticated
  USING (EXISTS (SELECT 1 FROM loans l WHERE l.id = loan_id AND auth.uid() IN (l.borrower_id, l.lender_id)));
CREATE POLICY own_read ON loan_disputes FOR SELECT TO celeray_authenticated USING (opened_by = auth.uid());
CREATE POLICY staff_all ON loan_disputes FOR ALL TO celeray_authenticated USING (is_app_admin()) WITH CHECK (is_app_admin());

GRANT SELECT ON market_offers, my_loans, market_demand TO celeray_authenticated;
GRANT EXECUTE ON FUNCTION wallet_send(text, numeric, text, text), ajo_create(text, numeric, text, int, date, text),
  ajo_join(uuid), ajo_start(uuid, uuid[]), ajo_pay(uuid, text), collection_create(text, numeric, text, boolean, numeric, date),
  collection_pay(uuid, numeric, text), community_withdrawal_request(numeric, text, text), community_withdrawal_vote(uuid, boolean),
  loan_quote(uuid, numeric, int), loan_offer_create(numeric, numeric, jsonb, numeric, int, text, int, int, text, int, text),
  loan_offer_set_status(uuid, text), loan_request(uuid, numeric, int, text), loan_respond(uuid, boolean), loan_sign(uuid),
  loan_cancel(uuid), loan_repay(uuid, numeric, text), loan_dispute_open(uuid, text, text), setting(text)
  TO celeray_authenticated;

-- Live updates for the new screens.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ajo_contributions', 'collection_payments', 'loan_events'] LOOP
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT ON %I FOR EACH ROW EXECUTE FUNCTION log_change(%L)', t || '_change_feed', t,
      CASE t WHEN 'loan_events' THEN 'id' WHEN 'collection_payments' THEN 'id' ELSE 'group_id' END);
  END LOOP;
END $$;
