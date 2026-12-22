-- Loan terms in chat (screen 24): while a request waits, the lender can suggest a different repayment
-- plan (same total). The borrower accepts, which also approves the request and moves on to signing,
-- or declines. One open proposal per loan; a new one replaces it.

CREATE TABLE IF NOT EXISTS loan_proposals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id          uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  lender_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  borrower_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  old_every        int NOT NULL,
  repayment_every  int NOT NULL CHECK (repayment_every IN (0, 15, 30)),
  note             text CHECK (char_length(note) <= 200),
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'replaced', 'expired')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  responded_at     timestamptz
);
CREATE INDEX IF NOT EXISTS loan_proposals_loan_idx ON loan_proposals (loan_id, created_at DESC);
CREATE INDEX IF NOT EXISTS loan_proposals_pair_idx ON loan_proposals (borrower_id, lender_id) WHERE status = 'pending';
ALTER TABLE loan_proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON loan_proposals FROM celeray_anon, celeray_authenticated;
GRANT SELECT ON loan_proposals TO celeray_authenticated;
DROP POLICY IF EXISTS party_read ON loan_proposals;
CREATE POLICY party_read ON loan_proposals FOR SELECT TO celeray_authenticated
  USING (auth.uid() IN (lender_id, borrower_id) OR is_platform_admin());

CREATE OR REPLACE FUNCTION loan_terms_propose(p_loan_id uuid, p_every int, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); l loans%ROWTYPE; v_id uuid; v_n int; v_handle text;
BEGIN
  PERFORM loan_expire_stale();
  SELECT * INTO l FROM loans WHERE id = p_loan_id AND lender_id = v_me FOR UPDATE;
  IF NOT FOUND OR l.status <> 'requested' THEN RETURN money_error('You can suggest terms only while the request is waiting'); END IF;
  IF coalesce(p_every, -1) NOT IN (0, 15, 30) THEN RETURN money_error('Pick one payment, every 15 days or every 30 days'); END IF;
  IF p_every > 0 AND p_every >= l.days THEN RETURN money_error('That would be a single payment. Pick "One payment" instead.'); END IF;
  IF (CASE WHEN p_every <= 0 OR p_every >= l.days THEN 0 ELSE p_every END)
     = (CASE WHEN l.repayment_every <= 0 OR l.repayment_every >= l.days THEN 0 ELSE l.repayment_every END) THEN
    RETURN money_error('That''s the plan they already have');
  END IF;
  UPDATE loan_proposals SET status = 'replaced', responded_at = now() WHERE loan_id = l.id AND status = 'pending';
  INSERT INTO loan_proposals (loan_id, lender_id, borrower_id, old_every, repayment_every, note)
    VALUES (l.id, l.lender_id, l.borrower_id, l.repayment_every, p_every, nullif(left(trim(coalesce(p_note, '')), 200), ''))
    RETURNING id INTO v_id;
  v_n := CASE WHEN p_every <= 0 THEN 1 ELSE ceil(l.days::numeric / p_every)::int END;
  SELECT username INTO v_handle FROM profiles WHERE id = v_me;
  PERFORM loan_event(l.id, 'terms_proposed', 'Lender suggested ' ||
    CASE WHEN v_n = 1 THEN 'one payment' ELSE v_n || ' payments, every ' || p_every || ' days' END);
  PERFORM notify(l.borrower_id, 'New terms from @' || coalesce(v_handle, 'your lender'),
    'Same total, ' || CASE WHEN v_n = 1 THEN 'one payment' ELSE v_n || ' payments every ' || p_every || ' days' END || '. Accept to sign.',
    'payment', '/market/loans/' || l.id);
  RETURN jsonb_build_object('success', true, 'proposal_id', v_id);
END $$;

CREATE OR REPLACE FUNCTION loan_terms_respond(p_proposal_id uuid, p_accept boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); pr loan_proposals%ROWTYPE; l loans%ROWTYPE;
BEGIN
  PERFORM loan_expire_stale();
  SELECT * INTO pr FROM loan_proposals WHERE id = p_proposal_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR pr.status <> 'pending' THEN RETURN money_error('These terms are no longer open'); END IF;
  SELECT * INTO l FROM loans WHERE id = pr.loan_id FOR UPDATE;
  IF l.status <> 'requested' THEN
    UPDATE loan_proposals SET status = 'expired', responded_at = now() WHERE id = pr.id;
    RETURN money_error('This request is no longer open');
  END IF;
  IF NOT p_accept THEN
    UPDATE loan_proposals SET status = 'declined', responded_at = now() WHERE id = pr.id;
    PERFORM loan_event(l.id, 'terms_declined', 'Borrower kept the original terms');
    PERFORM notify(l.lender_id, 'New terms declined', 'The borrower kept the original plan. The request is still waiting for you.',
                   'payment', '/market/loans/' || l.id);
    RETURN jsonb_build_object('success', true, 'status', 'requested');
  END IF;
  UPDATE loan_proposals SET status = 'accepted', responded_at = now() WHERE id = pr.id;
  -- The lender offered these terms, so accepting them is the approval: the borrower signs next.
  UPDATE loans SET repayment_every = pr.repayment_every, status = 'approved', approved_at = now(),
                   sign_by = now() + make_interval(mins => setting('loan_sign_minutes')::int)
   WHERE id = l.id;
  PERFORM loan_event(l.id, 'terms_accepted', 'Borrower accepted the new terms');
  PERFORM loan_event(l.id, 'approved', 'Approved on the new terms · waiting for the borrower to sign');
  PERFORM notify(l.lender_id, 'New terms accepted', 'The borrower accepted your terms and is signing now.', 'payment', '/market/loans/' || l.id);
  RETURN jsonb_build_object('success', true, 'status', 'approved');
END $$;

-- A request that expires or is answered closes its open proposal.
CREATE OR REPLACE FUNCTION loan_proposals_close() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status <> 'requested' THEN
    UPDATE loan_proposals SET status = 'expired', responded_at = now() WHERE loan_id = NEW.id AND status = 'pending';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS loans_close_proposals ON loans;
CREATE TRIGGER loans_close_proposals AFTER UPDATE OF status ON loans
  FOR EACH ROW WHEN (OLD.status = 'requested' AND NEW.status <> 'requested') EXECUTE FUNCTION loan_proposals_close();

-- Live updates in the chat and on the loan page.
DROP TRIGGER IF EXISTS loan_proposals_change_feed ON loan_proposals;
CREATE TRIGGER loan_proposals_change_feed AFTER INSERT OR UPDATE OR DELETE ON loan_proposals
  FOR EACH ROW EXECUTE FUNCTION log_change('id');

REVOKE ALL ON FUNCTION loan_terms_propose(uuid, int, text), loan_terms_respond(uuid, boolean), loan_proposals_close()
  FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION loan_terms_propose(uuid, int, text), loan_terms_respond(uuid, boolean) TO celeray_authenticated;
