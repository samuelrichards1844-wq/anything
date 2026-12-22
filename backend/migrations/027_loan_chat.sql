-- Loan chat: the only place a lender and borrower talk about a loan. It belongs to the loan, not
-- to the two people, so lending never links them in direct messages. Text only. Open while the
-- loan is being agreed or is running (requested, approved, active, overdue, defaulted); once it
-- is repaid, declined, expired or cancelled the chat is closed and stays read-only on the loan.
-- Support can read it for disputes (platform admins).

CREATE TABLE IF NOT EXISTS loan_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id     uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  sender_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body        text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS loan_messages_loan_idx ON loan_messages (loan_id, created_at);
ALTER TABLE loan_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON loan_messages FROM celeray_authenticated, celeray_anon;
GRANT SELECT ON loan_messages TO celeray_authenticated;
-- Members can't read the loans table directly, so the party check runs as the definer.
CREATE OR REPLACE FUNCTION is_loan_party(p_loan uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM loans WHERE id = p_loan AND auth.uid() IN (lender_id, borrower_id))
$$;
REVOKE ALL ON FUNCTION is_loan_party(uuid) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION is_loan_party(uuid) TO celeray_authenticated;

DROP POLICY IF EXISTS party_read ON loan_messages;
CREATE POLICY party_read ON loan_messages FOR SELECT TO celeray_authenticated
  USING (is_platform_admin() OR is_loan_party(loan_id));

CREATE OR REPLACE FUNCTION loan_chat_open(p_status text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_status IN ('requested', 'approved', 'active', 'overdue', 'defaulted')
$$;

CREATE OR REPLACE FUNCTION loan_message_send(p_loan uuid, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE; v_to uuid; v_id uuid; v_name text;
BEGIN
  SELECT * INTO l FROM loans WHERE id = p_loan;
  IF NOT FOUND OR v_me NOT IN (l.lender_id, l.borrower_id) THEN RETURN money_error('Loan not found'); END IF;
  IF NOT loan_chat_open(l.status) THEN RETURN money_error('This chat closed with the loan. You can still read it.'); END IF;
  IF char_length(btrim(coalesce(p_body, ''))) = 0 THEN RETURN money_error('Write a message'); END IF;
  IF char_length(btrim(p_body)) > 1000 THEN RETURN money_error('Keep it under 1,000 characters'); END IF;
  INSERT INTO loan_messages (loan_id, sender_id, body) VALUES (l.id, v_me, btrim(p_body)) RETURNING id INTO v_id;
  v_to := CASE WHEN v_me = l.lender_id THEN l.borrower_id ELSE l.lender_id END;
  SELECT coalesce('@' || username, full_name) INTO v_name FROM profiles WHERE id = v_me;
  PERFORM notify(v_to, v_name || ' · loan #' || l.number, left(btrim(p_body), 120), 'chat', '/market/loans/' || l.id || '/chat');
  RETURN jsonb_build_object('success', true, 'message_id', v_id);
END $$;

DROP TRIGGER IF EXISTS loan_messages_change_feed ON loan_messages;
CREATE TRIGGER loan_messages_change_feed AFTER INSERT OR UPDATE OR DELETE ON loan_messages
  FOR EACH ROW EXECUTE FUNCTION log_change('id');

REVOKE ALL ON FUNCTION loan_message_send(uuid, text) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION loan_message_send(uuid, text), loan_chat_open(text) TO celeray_authenticated;
