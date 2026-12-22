-- Ported from Samuel's supabase/migrations/009_open_market.sql for the Celeray backend:
-- Supabase roles map to celeray_authenticated / celeray_anon / celeray_service; realtime uses the change feed.

-- ================================================================
-- 009: anyone can borrow and lend
-- Run after 008. Safe to run more than once.
--
-- Market no longer asks members to pick borrower or lender. Every member can
-- borrow (with a verified NIN) and lend (with a verified NIN and a bank
-- account). market_role now only marks verified business lenders.
-- Community loan requests notify members who have lent before.
-- ================================================================

CREATE OR REPLACE FUNCTION loan_ask_visible_to(a loan_asks, p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.borrower_id = p_user
      OR EXISTS (SELECT 1 FROM loan_bids b WHERE b.ask_id = a.id AND b.lender_id = p_user)
      OR (a.status = 'open' AND a.expires_at > now()
          AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = p_user
                        AND (a.visibility = 'everyone' OR (a.community_id IS NOT NULL AND p.community_id = a.community_id))))
$$;

CREATE OR REPLACE FUNCTION loan_offer_create(p_min numeric, p_max numeric, p_terms jsonb, p_total numeric,
  p_repayment_every int DEFAULT 15, p_late_fee_pct_day numeric DEFAULT 0.5, p_late_fee_cap_pct numeric DEFAULT 10,
  p_min_role text DEFAULT 'newcomer', p_min_health int DEFAULT 0, p_no_overdue boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_role text; v_id uuid; t jsonb; v_cap numeric := setting('loan_rate_cap_pct_30d');
BEGIN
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

CREATE OR REPLACE FUNCTION loan_ask_create(p_amount numeric, p_days int, p_repayment_every int, p_max_rate numeric,
  p_category text, p_purpose text DEFAULT NULL, p_visibility text DEFAULT 'everyone')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; v_limit numeric; v_open numeric; v_id uuid; v_num int; v_lender uuid;
BEGIN
  PERFORM loan_asks_expire();
  SELECT * INTO p FROM profiles WHERE id = v_me;
  IF verification_level(v_me) < 1 THEN RETURN money_error('Verify your identity (NIN) to borrow'); END IF;
  IF coalesce(p.loan_restricted, false) OR EXISTS (SELECT 1 FROM loans WHERE borrower_id = v_me AND status IN ('overdue', 'defaulted')) THEN
    RETURN money_error('Repay your overdue loan before borrowing again');
  END IF;
  IF EXISTS (SELECT 1 FROM loan_asks WHERE borrower_id = v_me AND status = 'open') THEN
    RETURN money_error('You already have an open request. Cancel it to post a new one.');
  END IF;
  IF p_days NOT IN (7, 14, 30, 60, 90) THEN RETURN money_error('Loan lengths are 7, 14, 30, 60 or 90 days'); END IF;
  IF coalesce(p_repayment_every, 0) NOT IN (0, 15, 30) THEN RETURN money_error('Pick one payment, every 15 days or monthly'); END IF;
  IF p_amount IS NULL OR p_amount < 1000 THEN RETURN money_error('The smallest loan is ₦1,000'); END IF;
  IF p_max_rate IS NOT NULL AND (p_max_rate <= 0 OR p_max_rate > loan_rate_cap(p_days)) THEN
    RETURN money_error('For ' || p_days || ' days the rate can be at most ' || loan_rate_cap(p_days) || '%');
  END IF;
  IF nullif(trim(coalesce(p_category, '')), '') IS NULL THEN RETURN money_error('Say what the loan is for'); END IF;
  IF coalesce(p_visibility, 'everyone') NOT IN ('everyone', 'community') THEN RETURN money_error('Pick who can see it'); END IF;
  IF p_visibility = 'community' AND p.community_id IS NULL THEN RETURN money_error('Join a community to show it to your community only'); END IF;
  v_open := borrower_open_amount(v_me);
  v_limit := tier_loan_limit(p.role, p.market_role);
  IF v_open + p_amount > v_limit THEN
    RETURN money_error('Your limit is ' || fmt_naira(v_limit) || ' at your tier' ||
                       CASE WHEN v_open > 0 THEN ', and ' || fmt_naira(v_open) || ' is already open' ELSE '' END);
  END IF;

  INSERT INTO loan_asks (borrower_id, community_id, amount, days, repayment_every, max_rate, purpose_category, purpose, visibility)
    VALUES (v_me, p.community_id, p_amount, p_days, coalesce(p_repayment_every, 0), p_max_rate, left(trim(p_category), 40),
            nullif(left(trim(coalesce(p_purpose, '')), 140), ''), coalesce(p_visibility, 'everyone'))
    RETURNING id, number INTO v_id, v_num;
  -- Lenders in the borrower's community hear about it straight away; others find it in Market.
  FOR v_lender IN SELECT id FROM profiles WHERE community_id = p.community_id AND id <> v_me
                    AND (EXISTS (SELECT 1 FROM loan_offers o WHERE o.lender_id = profiles.id)
                         OR EXISTS (SELECT 1 FROM loan_bids b WHERE b.lender_id = profiles.id)) LIMIT 200 LOOP
    PERFORM notify(v_lender, 'New loan request in your community',
                   '@' || coalesce(p.username, 'member') || ' needs ' || fmt_naira(p_amount) || ' for ' || p_days || ' days',
                   'payment', '/market/requests/' || v_id);
  END LOOP;
  RETURN jsonb_build_object('success', true, 'ask_id', v_id, 'number', v_num);
EXCEPTION WHEN unique_violation THEN
  RETURN money_error('You already have an open request. Cancel it to post a new one.');
END $$;

CREATE OR REPLACE FUNCTION loan_bid_create(p_ask_id uuid, p_amount numeric, p_rate numeric, p_note text DEFAULT NULL,
  p_late_fee_pct_day numeric DEFAULT 0.5, p_late_fee_cap_pct numeric DEFAULT 10)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_role text; a loan_asks%ROWTYPE; v_id uuid; v_handle text; v_cap numeric;
BEGIN
  PERFORM loan_asks_expire();
  SELECT username INTO v_handle FROM profiles WHERE id = v_me;
  IF verification_level(v_me) < 2 THEN RETURN money_error('Verify your identity and add a bank account before you lend'); END IF;
  SELECT * INTO a FROM loan_asks WHERE id = p_ask_id FOR UPDATE;
  IF NOT FOUND OR a.status <> 'open' OR a.expires_at <= now() THEN RETURN money_error('This request is no longer open'); END IF;
  IF a.borrower_id = v_me THEN RETURN money_error('You can''t lend to yourself'); END IF;
  IF NOT loan_ask_visible_to(a, v_me) THEN RETURN money_error('This request is only open to lenders in the borrower''s community'); END IF;
  IF EXISTS (SELECT 1 FROM loan_bids WHERE ask_id = a.id AND lender_id = v_me AND status = 'pending') THEN
    RETURN money_error('You already have an offer on this request. Withdraw it to make a new one.');
  END IF;
  IF p_amount IS NULL OR p_amount < 1000 OR p_amount > a.amount THEN
    RETURN money_error('Offer between ₦1,000 and ' || fmt_naira(a.amount));
  END IF;
  v_cap := loan_rate_cap(a.days);
  IF p_rate IS NULL OR p_rate <= 0 THEN RETURN money_error('The rate must be above 0%'); END IF;
  IF p_rate > v_cap THEN RETURN money_error('For ' || a.days || ' days the rate can be at most ' || v_cap || '%'); END IF;
  IF a.max_rate IS NOT NULL AND p_rate > a.max_rate THEN
    RETURN money_error('This borrower takes offers up to ' || a.max_rate || '%');
  END IF;

  INSERT INTO loan_bids (ask_id, lender_id, amount, rate, late_fee_pct_day, late_fee_cap_pct, note)
    VALUES (a.id, v_me, p_amount, p_rate, coalesce(p_late_fee_pct_day, 0.5), coalesce(p_late_fee_cap_pct, 10),
            nullif(left(trim(coalesce(p_note, '')), 140), ''))
    RETURNING id INTO v_id;
  BEGIN
    PERFORM post_journal('loan_bid_lock', 'bid-lock:' || v_id, 'Money locked for a loan offer', jsonb_build_array(
      jsonb_build_object('account', 'user:' || v_me || ':available', 'amount', -p_amount),
      jsonb_build_object('account', 'user:' || v_me || ':locked', 'amount', p_amount)));
  EXCEPTION WHEN raise_exception THEN
    RAISE EXCEPTION 'insufficient_funds' USING ERRCODE = 'P0001', HINT = 'lock';
  END;
  PERFORM log_txn(v_me, 'loan_ad_lock', p_amount, 'Locked for a loan offer on request #' || a.number);
  PERFORM notify(a.borrower_id, 'New offer on your loan request',
                 '@' || coalesce(v_handle, 'lender') || ' offers ' || fmt_naira(p_amount) || ' at ' || p_rate || '% for ' || a.days || ' days',
                 'payment', '/market/requests/' || a.id);
  RETURN jsonb_build_object('success', true, 'bid_id', v_id);
EXCEPTION
  WHEN check_violation THEN RETURN money_error('Check the amount, rate and late fees');
  WHEN raise_exception THEN RETURN money_error('Not enough money in your wallet for this offer');
END $$;
