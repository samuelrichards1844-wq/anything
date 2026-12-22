-- Transaction PIN (screens 26, 40, 41): a 4-digit PIN guards money leaving a wallet: sending,
-- withdrawing and signing a loan. The app checks the PIN (pin_verify), which opens a 3-minute window
-- that the next money action uses up. Five wrong tries lock the PIN for 15 minutes.
-- Members without a PIN are asked to create one first by the app; the database lets them through
-- (someone holding their session could set one anyway).

CREATE TABLE IF NOT EXISTS user_pins (
  user_id      uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  pin_hash     text NOT NULL,
  attempts     int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  ok_until     timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE user_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON user_pins FROM celeray_authenticated, celeray_anon;

CREATE OR REPLACE FUNCTION pin_status() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'has_pin', EXISTS (SELECT 1 FROM user_pins WHERE user_id = require_user()),
    'locked_until', (SELECT locked_until FROM user_pins WHERE user_id = require_user() AND locked_until > now()))
$$;

CREATE OR REPLACE FUNCTION pin_set(p_pin text, p_old text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); r user_pins%ROWTYPE;
BEGIN
  IF coalesce(p_pin, '') !~ '^[0-9]{4}$' THEN RETURN money_error('Your PIN is 4 digits'); END IF;
  IF p_pin IN ('0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '1234', '4321', '0123', '9876') THEN
    RETURN money_error('Pick a PIN that is harder to guess');
  END IF;
  SELECT * INTO r FROM user_pins WHERE user_id = v_me FOR UPDATE;
  IF FOUND THEN
    IF r.locked_until > now() THEN RETURN money_error('Too many wrong tries. Try again in 15 minutes.'); END IF;
    IF p_old IS NULL OR crypt(p_old, r.pin_hash) <> r.pin_hash THEN
      UPDATE user_pins SET attempts = attempts + 1,
             locked_until = CASE WHEN attempts + 1 >= 5 THEN now() + interval '15 minutes' END
       WHERE user_id = v_me;
      RETURN money_error('Your current PIN is not right');
    END IF;
  END IF;
  INSERT INTO user_pins (user_id, pin_hash) VALUES (v_me, crypt(p_pin, gen_salt('bf')))
    ON CONFLICT (user_id) DO UPDATE SET pin_hash = EXCLUDED.pin_hash, attempts = 0, locked_until = NULL,
                                        ok_until = NULL, updated_at = now();
  PERFORM notify(v_me, 'Transaction PIN ' || CASE WHEN r.user_id IS NULL THEN 'set' ELSE 'changed' END,
                 'Your transaction PIN was ' || CASE WHEN r.user_id IS NULL THEN 'set' ELSE 'changed' END
                 || '. If this wasn''t you, contact support now.', 'system', '/settings');
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION pin_verify(p_pin text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); r user_pins%ROWTYPE;
BEGIN
  SELECT * INTO r FROM user_pins WHERE user_id = v_me FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Set a transaction PIN first'); END IF;
  IF r.locked_until > now() THEN RETURN money_error('Too many wrong tries. Try again in 15 minutes.'); END IF;
  IF crypt(coalesce(p_pin, ''), r.pin_hash) <> r.pin_hash THEN
    UPDATE user_pins SET attempts = attempts + 1,
           locked_until = CASE WHEN attempts + 1 >= 5 THEN now() + interval '15 minutes' END
     WHERE user_id = v_me;
    RETURN money_error(CASE WHEN r.attempts + 1 >= 5 THEN 'Too many wrong tries. Try again in 15 minutes.'
                            ELSE 'Wrong PIN. ' || (5 - r.attempts - 1) || CASE WHEN r.attempts + 1 = 4 THEN ' try' ELSE ' tries' END || ' left.' END);
  END IF;
  UPDATE user_pins SET attempts = 0, locked_until = NULL, ok_until = now() + interval '3 minutes' WHERE user_id = v_me;
  RETURN jsonb_build_object('success', true);
END $$;

-- True when the member has no PIN, or passed a PIN check in the last 3 minutes (used up here).
CREATE OR REPLACE FUNCTION pin_consume_for(p_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ok boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM user_pins WHERE user_id = p_user) THEN RETURN true; END IF;
  UPDATE user_pins SET ok_until = NULL WHERE user_id = p_user AND ok_until > now() RETURNING true INTO v_ok;
  RETURN coalesce(v_ok, false);
END $$;

-- Insert the PIN check into the money functions (their bodies stay as migrations 010/014 wrote them).
CREATE OR REPLACE FUNCTION pg_temp.patch_function(p_sig text, p_anchor text, p_insert text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE d text := pg_get_functiondef(p_sig::regprocedure);
BEGIN
  IF position(p_insert IN d) > 0 THEN RETURN; END IF;  -- already patched
  IF position(p_anchor IN d) = 0 THEN RAISE EXCEPTION 'patch_function: anchor not found in %', p_sig; END IF;
  EXECUTE replace(d, p_anchor, p_anchor || E'\n  ' || p_insert);
END $$;

SELECT pg_temp.patch_function('loan_sign(uuid)',
  'IF NOT FOUND OR l.status <> ''approved'' THEN RETURN money_error(''There''''s nothing to sign on this loan''); END IF;',
  'IF NOT pin_consume_for(v_me) THEN RETURN money_error(''Enter your transaction PIN''); END IF;');
SELECT pg_temp.patch_function('wallet_transfer(uuid, uuid, numeric, text, text)',
  'IF v_to IS NULL THEN RETURN money_error(''We couldn''''t find that member''); END IF;',
  'IF NOT pin_consume_for(p_from) THEN RETURN money_error(''Enter your transaction PIN''); END IF;');
SELECT pg_temp.patch_function('wallet_withdraw_start(uuid, numeric, text, text)',
  'IF v_amt IS NULL OR v_amt < 100 THEN RETURN money_error(''The smallest withdrawal is ₦100''); END IF;',
  'IF NOT pin_consume_for(p_user) THEN RETURN money_error(''Enter your transaction PIN''); END IF;');

REVOKE ALL ON FUNCTION pin_status(), pin_set(text, text), pin_verify(text), pin_consume_for(uuid) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION pin_status(), pin_set(text, text), pin_verify(text) TO celeray_authenticated;
REVOKE ALL ON FUNCTION pin_consume_for(uuid) FROM celeray_authenticated;
GRANT EXECUTE ON FUNCTION pin_consume_for(uuid) TO celeray_service;
