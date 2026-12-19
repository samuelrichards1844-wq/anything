-- Route the Celeray 1 money functions through the ledger so every balance change has entries.
--   card / transfer top-ups  : external:bank  -> user available
--   birthday pots and gifts  : user available -> platform:held -> recipient (payout) or fulfilment

CREATE OR REPLACE FUNCTION credit_wallet_from(p_user_id uuid, p_amount numeric, p_source text, p_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_balance numeric;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RETURN money_error('Amount must be positive'); END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_user_id) THEN RETURN money_error('User not found'); END IF;
  IF post_journal('wallet_credit', p_key, 'Wallet credit', jsonb_build_array(
       jsonb_build_object('account', p_source, 'amount', -p_amount),
       jsonb_build_object('account', 'user:' || p_user_id || ':available', 'amount', p_amount))) IS NULL THEN
    RETURN jsonb_build_object('success', true, 'duplicate', true);
  END IF;
  SELECT wallet_balance INTO v_balance FROM profiles WHERE id = p_user_id;
  RETURN jsonb_build_object('success', true, 'new_balance', v_balance);
END $$;

CREATE OR REPLACE FUNCTION credit_wallet(p_user_id uuid, p_amount numeric)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT credit_wallet_from(p_user_id, p_amount, 'external:bank') $$;

CREATE OR REPLACE FUNCTION debit_wallet(p_user_id uuid, p_amount numeric)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_balance numeric;
BEGIN
  PERFORM 1 FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  PERFORM post_journal('wallet_debit', NULL, 'Held for a birthday or gift', jsonb_build_array(
    jsonb_build_object('account', 'user:' || p_user_id || ':available', 'amount', -p_amount),
    jsonb_build_object('account', 'platform:held', 'amount', p_amount)));
  SELECT wallet_balance INTO v_balance FROM profiles WHERE id = p_user_id;
  RETURN v_balance;
END $$;

-- Birthday payouts come out of the held pot, once per birthday.
CREATE OR REPLACE FUNCTION credit_birthday_payout(p_user_id uuid, p_amount numeric, p_ref text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT credit_wallet_from(p_user_id, p_amount, 'platform:held', p_ref) $$;

DO $$
DECLARE src text;
BEGIN
  SELECT pg_get_functiondef('process_birthday_payout(uuid)'::regprocedure) INTO src;
  src := replace(src, 'PERFORM credit_wallet(p_recipient_id, v_total);', 'PERFORM credit_birthday_payout(p_recipient_id, v_total, v_ref);');
  EXECUTE src;
END $$;

-- Celeray 1 identity check (Prembly NIN) counts as verification level 1.
CREATE OR REPLACE FUNCTION kyc_status_to_level() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.kyc_status = 'verified' AND OLD.kyc_status IS DISTINCT FROM 'verified' THEN
    UPDATE users SET kyc_level = greatest(kyc_level, 1), updated_at = now() WHERE id = NEW.id AND kyc_level < 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_kyc_level AFTER UPDATE OF kyc_status ON profiles
  FOR EACH ROW EXECUTE FUNCTION kyc_status_to_level();

-- Opening balances from before the ledger existed (none in a fresh database).
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, wallet_balance FROM profiles WHERE wallet_balance <> 0
           AND NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.user_id = profiles.id) LOOP
    INSERT INTO ledger_journals (id, kind, idempotency_key, description) VALUES (gen_random_uuid(), 'opening_balance', 'opening:' || r.id, 'Opening balance');
    INSERT INTO ledger_entries (journal_id, account, user_id, amount)
      SELECT j.id, x.account, x.user_id, x.amount FROM ledger_journals j,
        (VALUES ('user:' || r.id || ':available', r.id, r.wallet_balance), ('external:opening', NULL::uuid, -r.wallet_balance)) AS x(account, user_id, amount)
       WHERE j.idempotency_key = 'opening:' || r.id;
  END LOOP;
END $$;
