-- The balance check runs at commit as whoever made the change; it must see every entry
-- of the journal, not only the caller's own (row-level security).
ALTER FUNCTION ledger_check_balanced() SECURITY DEFINER;

-- loans is not readable by the app role directly (only through my_loans), so policies that
-- look at it go through a definer helper.
CREATE OR REPLACE FUNCTION is_loan_party(p_loan_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (SELECT 1 FROM loans WHERE id = p_loan_id AND auth.uid() IN (borrower_id, lender_id))
$$;
GRANT EXECUTE ON FUNCTION is_loan_party(uuid) TO celeray_authenticated;
DROP POLICY party_read ON loan_instalments;
DROP POLICY party_read ON loan_events;
CREATE POLICY party_read ON loan_instalments FOR SELECT TO celeray_authenticated USING (is_loan_party(loan_id));
CREATE POLICY party_read ON loan_events FOR SELECT TO celeray_authenticated USING (is_loan_party(loan_id));
