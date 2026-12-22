-- Personal account number (screens 4 and 39): a Paystack dedicated virtual account per member.
-- Transfers into it arrive as charge.success webhooks (channel dedicated_nuban) and are credited to
-- Available with wallet_deposit, once per reference. Only the owner can read their row.

CREATE TABLE IF NOT EXISTS dedicated_accounts (
  user_id         uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  customer_code   text NOT NULL UNIQUE,
  account_number  text,
  account_name    text,
  bank_name       text,
  bank_slug       text,
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'failed')),
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE dedicated_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dedicated_accounts FROM celeray_authenticated, celeray_anon;
GRANT SELECT (user_id, account_number, account_name, bank_name, status, created_at) ON dedicated_accounts TO celeray_authenticated;
DROP POLICY IF EXISTS own_read ON dedicated_accounts;
CREATE POLICY own_read ON dedicated_accounts FOR SELECT TO celeray_authenticated USING (user_id = auth.uid());

-- Written by the server only (service key): saving what Paystack assigned, and finding whose account
-- a transfer landed in.
CREATE OR REPLACE FUNCTION dedicated_account_save(p_user uuid, p_customer_code text, p_status text,
  p_account_number text DEFAULT NULL, p_account_name text DEFAULT NULL, p_bank_name text DEFAULT NULL,
  p_bank_slug text DEFAULT NULL, p_error text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_status NOT IN ('pending', 'active', 'failed') THEN RETURN money_error('bad status'); END IF;
  INSERT INTO dedicated_accounts AS d (user_id, customer_code, status, account_number, account_name, bank_name, bank_slug, error)
    VALUES (p_user, p_customer_code, p_status, p_account_number, p_account_name, p_bank_name, p_bank_slug, p_error)
  ON CONFLICT (user_id) DO UPDATE SET
    customer_code  = EXCLUDED.customer_code,
    -- an active account is never knocked back to pending/failed by a late or repeated event
    status         = CASE WHEN d.status = 'active' AND EXCLUDED.status <> 'active' THEN d.status ELSE EXCLUDED.status END,
    account_number = coalesce(EXCLUDED.account_number, d.account_number),
    account_name   = coalesce(EXCLUDED.account_name, d.account_name),
    bank_name      = coalesce(EXCLUDED.bank_name, d.bank_name),
    bank_slug      = coalesce(EXCLUDED.bank_slug, d.bank_slug),
    error          = CASE WHEN EXCLUDED.status = 'active' THEN NULL ELSE EXCLUDED.error END,
    updated_at     = now();
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION dedicated_account_owner(p_customer_code text, p_account_number text DEFAULT NULL)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT user_id FROM dedicated_accounts
   WHERE customer_code = p_customer_code OR (p_account_number IS NOT NULL AND account_number = p_account_number)
   ORDER BY (customer_code = p_customer_code) DESC LIMIT 1
$$;

CREATE OR REPLACE FUNCTION dedicated_account_get(p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT to_jsonb(d) FROM dedicated_accounts d WHERE user_id = p_user
$$;

REVOKE ALL ON FUNCTION dedicated_account_save(uuid, text, text, text, text, text, text, text),
  dedicated_account_owner(text, text), dedicated_account_get(uuid) FROM PUBLIC, celeray_anon, celeray_authenticated;
GRANT EXECUTE ON FUNCTION dedicated_account_save(uuid, text, text, text, text, text, text, text),
  dedicated_account_owner(text, text), dedicated_account_get(uuid) TO celeray_service;
