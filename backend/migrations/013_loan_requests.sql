-- Ported from Samuel's supabase/migrations/007_loan_requests.sql for the Celeray backend:
-- Supabase roles map to celeray_authenticated / celeray_anon / celeray_service; realtime uses the change feed.

-- ================================================================
-- 007: loan requests, and faster room lists
--
-- Loan requests turn the Market around. Until now lenders posted ads and
-- borrowers applied. Now a borrower can also post what they need (amount,
-- length, how they repay, the highest rate they'll pay) and lenders make
-- offers on it. The borrower compares offers by what they repay in total and
-- accepts one. That becomes an ordinary loan, already approved because the
-- lender made the offer, and it follows the usual path from there: sign,
-- payout, repayments, late fees, health, disputes and ratings.
--
--   * A lender's offer locks the money in their wallet (Available to Locked),
--     so an accepted offer can always be paid out. Money from declined,
--     withdrawn or expired offers goes back to Available.
--   * One open request per borrower, open for 7 days, within their tier limit.
--   * Offers can't go above the borrower's highest rate or the platform cap.
--   * The borrower chooses who sees it: every lender (default) or lenders in
--     their community.
--
-- Also: community_room_summaries(), the last message and unread count of
-- every room in one call, for the Community screen.
-- Run after 004 (and 005, 006).
-- ================================================================

-- ── Room list in one call ────────────────────────────────────────
-- Runs as the caller, so room and message access rules still apply.
CREATE OR REPLACE FUNCTION public.community_room_summaries(p_community uuid)
RETURNS TABLE (room_id uuid, last_author text, last_content text, last_type text, last_at timestamptz, unread int)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT ch.id, m.author_name::text, m.content::text, m.type::text, m.created_at,
         (SELECT count(*)::int FROM community_messages x
           WHERE x.channel_id = ch.id AND x.user_id IS DISTINCT FROM auth.uid()
             AND x.created_at > coalesce((SELECT r.last_read_at FROM community_channel_reads r
                                           WHERE r.channel_id = ch.id AND r.user_id = auth.uid()), 'epoch'::timestamptz))
    FROM community_channels ch
    LEFT JOIN LATERAL (SELECT y.author_name, y.content, y.type, y.created_at FROM community_messages y
                        WHERE y.channel_id = ch.id ORDER BY y.created_at DESC LIMIT 1) m ON true
   WHERE ch.community_id = p_community
$$;
REVOKE ALL ON FUNCTION public.community_room_summaries(uuid) FROM PUBLIC, celeray_anon;
GRANT EXECUTE ON FUNCTION public.community_room_summaries(uuid) TO celeray_authenticated;

-- ── Tables ───────────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS loan_ask_number_seq START 1100;

CREATE TABLE IF NOT EXISTS loan_asks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number           integer NOT NULL UNIQUE DEFAULT nextval('loan_ask_number_seq'),
  borrower_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  community_id     uuid REFERENCES sub_communities(id) ON DELETE SET NULL,   -- the borrower's, when posted
  amount           numeric(12,2) NOT NULL CHECK (amount >= 1000),
  days             integer NOT NULL CHECK (days IN (7, 14, 30, 60, 90)),
  repayment_every  integer NOT NULL DEFAULT 0 CHECK (repayment_every IN (0, 15, 30)),
  max_rate         numeric(6,2) CHECK (max_rate IS NULL OR max_rate > 0),     -- NULL: open to offers
  purpose_category text NOT NULL,
  purpose          text CHECK (purpose IS NULL OR char_length(purpose) <= 140),
  visibility       text NOT NULL DEFAULT 'everyone' CHECK (visibility IN ('everyone', 'community')),
  status           text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'funded', 'cancelled', 'expired')),
  expires_at       timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  loan_id          uuid REFERENCES loans(id) ON DELETE SET NULL,
  closed_at        timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS loan_asks_open_idx ON loan_asks (status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS loan_asks_one_open ON loan_asks (borrower_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS loan_bids (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ask_id           uuid NOT NULL REFERENCES loan_asks(id) ON DELETE CASCADE,
  lender_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount           numeric(12,2) NOT NULL CHECK (amount >= 1000),
  rate             numeric(6,2) NOT NULL CHECK (rate > 0),
  late_fee_pct_day numeric(4,2) NOT NULL DEFAULT 0.5 CHECK (late_fee_pct_day BETWEEN 0 AND 1),
  late_fee_cap_pct numeric(4,1) NOT NULL DEFAULT 10 CHECK (late_fee_cap_pct BETWEEN 0 AND 10),
  note             text CHECK (note IS NULL OR char_length(note) <= 140),
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn', 'expired')),
  decided_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS loan_bids_ask_idx ON loan_bids (ask_id, status);
CREATE INDEX IF NOT EXISTS loan_bids_lender_idx ON loan_bids (lender_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS loan_bids_one_pending ON loan_bids (ask_id, lender_id) WHERE status = 'pending';

-- A loan now comes from an ad or from a request.
ALTER TABLE loans ALTER COLUMN offer_id DROP NOT NULL;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS request_id uuid REFERENCES loan_asks(id) ON DELETE SET NULL;
ALTER TABLE loans DROP CONSTRAINT IF EXISTS loans_source_check;
ALTER TABLE loans ADD CONSTRAINT loans_source_check CHECK (offer_id IS NOT NULL OR request_id IS NOT NULL);

-- Read through the views only, like loans and ads.
ALTER TABLE loan_asks ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_bids ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON loan_asks, loan_bids FROM celeray_anon, celeray_authenticated;

-- ── Helpers ──────────────────────────────────────────────────────
-- What a borrower already owes or has waiting, for the tier limit.
CREATE OR REPLACE FUNCTION borrower_open_amount(p_user uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(sum(CASE WHEN status IN ('requested', 'approved') THEN principal ELSE total_due + late_fees - repaid END), 0)
    FROM loans WHERE borrower_id = p_user AND status IN ('requested', 'approved', 'active', 'overdue')
$$;

-- Highest flat rate allowed for a loan length (the cap is per 30 days).
CREATE OR REPLACE FUNCTION loan_rate_cap(p_days int) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT setting('loan_rate_cap_pct_30d') * greatest(1, p_days::numeric / 30)
$$;

-- Can this lender see this request?
CREATE OR REPLACE FUNCTION loan_ask_visible_to(a loan_asks, p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.borrower_id = p_user
      OR EXISTS (SELECT 1 FROM loan_bids b WHERE b.ask_id = a.id AND b.lender_id = p_user)
      OR (a.status = 'open' AND a.expires_at > now()
          AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = p_user AND p.market_role IN ('lender', 'business_lender')
                        AND (a.visibility = 'everyone' OR (a.community_id IS NOT NULL AND p.community_id = a.community_id))))
$$;

-- Hands a pending offer's locked money back to the lender.
CREATE OR REPLACE FUNCTION loan_bid_unlock(b loan_bids, p_status text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE loan_bids SET status = p_status, decided_at = now() WHERE id = b.id AND status = 'pending';
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM post_journal('loan_bid_unlock', 'bid-unlock:' || b.id, 'Loan offer closed', jsonb_build_array(
    jsonb_build_object('account', 'user:' || b.lender_id || ':locked', 'amount', -b.amount),
    jsonb_build_object('account', 'user:' || b.lender_id || ':available', 'amount', b.amount)));
  PERFORM log_txn(b.lender_id, 'loan_ad_unlock', b.amount, 'Unlocked from a loan offer that closed');
END $$;

-- Requests past their 7 days close, and their offers hand the money back.
CREATE OR REPLACE FUNCTION loan_asks_expire() RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a loan_asks%ROWTYPE; b loan_bids%ROWTYPE; v int := 0;
BEGIN
  FOR a IN SELECT * FROM loan_asks WHERE status = 'open' AND expires_at <= now() FOR UPDATE SKIP LOCKED LOOP
    UPDATE loan_asks SET status = 'expired', closed_at = now() WHERE id = a.id;
    FOR b IN SELECT * FROM loan_bids WHERE ask_id = a.id AND status = 'pending' LOOP
      PERFORM loan_bid_unlock(b, 'expired');
      PERFORM notify(b.lender_id, 'Loan request #' || a.number || ' closed', 'It expired without a pick. Your ' || fmt_naira(b.amount) || ' is back in your wallet.', 'payment', '/market?side=lend');
    END LOOP;
    PERFORM notify(a.borrower_id, 'Your loan request expired', 'Request #' || a.number || ' closed after 7 days. You can post a new one.', 'payment', '/market');
    v := v + 1;
  END LOOP;
  RETURN v;
END $$;

-- ── Borrower: post and cancel a request ──────────────────────────
CREATE OR REPLACE FUNCTION loan_ask_create(p_amount numeric, p_days int, p_repayment_every int, p_max_rate numeric,
  p_category text, p_purpose text DEFAULT NULL, p_visibility text DEFAULT 'everyone')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; v_limit numeric; v_open numeric; v_id uuid; v_num int; v_lender uuid;
BEGIN
  PERFORM loan_asks_expire();
  SELECT * INTO p FROM profiles WHERE id = v_me;
  IF p.market_role IS NULL THEN RETURN money_error('choose_role'); END IF;
  IF p.market_role <> 'borrower' THEN RETURN money_error('Your account is set up for lending'); END IF;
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
                    AND market_role IN ('lender', 'business_lender') LIMIT 200 LOOP
    PERFORM notify(v_lender, 'New loan request in your community',
                   '@' || coalesce(p.username, 'member') || ' needs ' || fmt_naira(p_amount) || ' for ' || p_days || ' days',
                   'payment', '/market/requests/' || v_id);
  END LOOP;
  RETURN jsonb_build_object('success', true, 'ask_id', v_id, 'number', v_num);
EXCEPTION WHEN unique_violation THEN
  RETURN money_error('You already have an open request. Cancel it to post a new one.');
END $$;

CREATE OR REPLACE FUNCTION loan_ask_cancel(p_ask_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); a loan_asks%ROWTYPE; b loan_bids%ROWTYPE;
BEGIN
  SELECT * INTO a FROM loan_asks WHERE id = p_ask_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND OR a.status <> 'open' THEN RETURN money_error('This request is no longer open'); END IF;
  UPDATE loan_asks SET status = 'cancelled', closed_at = now() WHERE id = a.id;
  FOR b IN SELECT * FROM loan_bids WHERE ask_id = a.id AND status = 'pending' LOOP
    PERFORM loan_bid_unlock(b, 'declined');
    PERFORM notify(b.lender_id, 'Loan request #' || a.number || ' was withdrawn', 'Your ' || fmt_naira(b.amount) || ' is back in your wallet.', 'payment', '/market?side=lend');
  END LOOP;
  RETURN jsonb_build_object('success', true);
END $$;

-- ── Lender: make and withdraw an offer ───────────────────────────
CREATE OR REPLACE FUNCTION loan_bid_create(p_ask_id uuid, p_amount numeric, p_rate numeric, p_note text DEFAULT NULL,
  p_late_fee_pct_day numeric DEFAULT 0.5, p_late_fee_cap_pct numeric DEFAULT 10)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); v_role text; a loan_asks%ROWTYPE; v_id uuid; v_handle text; v_cap numeric;
BEGIN
  PERFORM loan_asks_expire();
  SELECT market_role, username INTO v_role, v_handle FROM profiles WHERE id = v_me;
  IF v_role IS NULL OR v_role NOT IN ('lender', 'business_lender') THEN RETURN money_error('Set up your Market account as a lender first'); END IF;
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

CREATE OR REPLACE FUNCTION loan_bid_withdraw(p_bid_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); b loan_bids%ROWTYPE;
BEGIN
  SELECT * INTO b FROM loan_bids WHERE id = p_bid_id AND lender_id = v_me FOR UPDATE;
  IF NOT FOUND OR b.status <> 'pending' THEN RETURN money_error('This offer is no longer open'); END IF;
  PERFORM loan_bid_unlock(b, 'withdrawn');
  RETURN jsonb_build_object('success', true);
END $$;

-- ── Borrower: accept an offer ────────────────────────────────────
-- Becomes a loan waiting for the borrower's signature; loan_sign pays it out
-- from the money the offer locked.
CREATE OR REPLACE FUNCTION loan_bid_accept(p_bid_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); p profiles%ROWTYPE; b loan_bids%ROWTYPE; a loan_asks%ROWTYPE; o loan_bids%ROWTYPE;
        v_interest numeric; v_fee numeric; v_total numeric; v_limit numeric; v_open numeric; v_id uuid; v_num int;
BEGIN
  PERFORM loan_asks_expire();
  PERFORM loan_expire_stale();
  SELECT * INTO b FROM loan_bids WHERE id = p_bid_id FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Offer not found'); END IF;
  SELECT * INTO a FROM loan_asks WHERE id = b.ask_id AND borrower_id = v_me FOR UPDATE;
  IF NOT FOUND THEN RETURN money_error('Offer not found'); END IF;
  IF a.status <> 'open' THEN RETURN money_error('This request is no longer open'); END IF;
  IF b.status <> 'pending' THEN RETURN money_error('This offer is no longer open'); END IF;
  SELECT * INTO p FROM profiles WHERE id = v_me;
  IF coalesce(p.loan_restricted, false) OR EXISTS (SELECT 1 FROM loans WHERE borrower_id = v_me AND status IN ('overdue', 'defaulted')) THEN
    RETURN money_error('Repay your overdue loan before borrowing again');
  END IF;
  v_open := borrower_open_amount(v_me);
  v_limit := tier_loan_limit(p.role, p.market_role);
  IF v_open + b.amount > v_limit THEN
    RETURN money_error('Your limit is ' || fmt_naira(v_limit) || ' at your tier, and ' || fmt_naira(v_open) || ' is already open');
  END IF;

  v_interest := round(b.amount * b.rate / 100, 2);
  v_fee := round(v_interest * setting('loan_platform_fee_pct') / 100 / 2, 2);
  v_total := b.amount + v_interest + v_fee;
  INSERT INTO loans (offer_id, request_id, lender_id, borrower_id, principal, days, rate, repayment_every, interest, borrower_fee, lender_fee,
                     total_due, late_fee_pct_day, late_fee_cap_pct, purpose, status, approved_at, sign_by)
    VALUES (NULL, a.id, b.lender_id, v_me, b.amount, a.days, b.rate, a.repayment_every, v_interest, v_fee, v_fee,
            v_total, b.late_fee_pct_day, b.late_fee_cap_pct, left(a.purpose_category, 40), 'approved', now(),
            now() + make_interval(mins => setting('loan_sign_minutes')::int))
    RETURNING id, number INTO v_id, v_num;
  UPDATE loan_bids SET status = 'accepted', decided_at = now() WHERE id = b.id;
  UPDATE loan_asks SET status = 'funded', loan_id = v_id, closed_at = now() WHERE id = a.id;
  FOR o IN SELECT * FROM loan_bids WHERE ask_id = a.id AND status = 'pending' LOOP
    PERFORM loan_bid_unlock(o, 'declined');
    PERFORM notify(o.lender_id, 'The borrower picked another offer', 'Request #' || a.number || ' is funded. Your ' || fmt_naira(o.amount) || ' is back in your wallet.', 'payment', '/market?side=lend');
  END LOOP;
  PERFORM loan_event(v_id, 'requested', 'Loan request #' || a.number || ' posted');
  PERFORM loan_event(v_id, 'approved', 'Borrower accepted the lender''s offer · waiting for the borrower to sign');
  PERFORM notify(b.lender_id, 'Your offer was accepted',
                 fmt_naira(b.amount) || ' for ' || a.days || ' days · loan #' || v_num || ' pays out when the borrower signs', 'payment', '/market/loans/' || v_id);
  RETURN jsonb_build_object('success', true, 'loan_id', v_id, 'number', v_num);
END $$;

-- If the borrower cancels before signing, the lender's locked money goes back.
-- (Unsigned loans that expire are already unlocked by loan_expire_stale.)
CREATE OR REPLACE FUNCTION trg_loan_from_request_closed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.offer_id IS NULL AND NEW.status = 'cancelled' AND OLD.status IN ('requested', 'approved') THEN
    PERFORM post_journal('loan_ad_unlock', 'cancel-unlock:' || NEW.id, 'Loan cancelled before signing', jsonb_build_array(
      jsonb_build_object('account', 'user:' || NEW.lender_id || ':locked', 'amount', -NEW.principal),
      jsonb_build_object('account', 'user:' || NEW.lender_id || ':available', 'amount', NEW.principal)));
    PERFORM notify(NEW.lender_id, 'Loan #' || NEW.number || ' was cancelled', 'The borrower cancelled before signing. ' || fmt_naira(NEW.principal) || ' is back in your wallet.', 'payment', '/market?side=lend');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_loan_from_request_closed ON loans;
CREATE TRIGGER trg_loan_from_request_closed AFTER UPDATE OF status ON loans
  FOR EACH ROW WHEN (NEW.request_id IS NOT NULL) EXECUTE FUNCTION trg_loan_from_request_closed();

-- ── What a lender sees about the borrower before offering ────────
CREATE OR REPLACE FUNCTION loan_ask_borrower(p_ask_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_me uuid := require_user(); a loan_asks%ROWTYPE; p profiles%ROWTYPE; v jsonb;
BEGIN
  SELECT * INTO a FROM loan_asks WHERE id = p_ask_id;
  IF NOT FOUND OR NOT loan_ask_visible_to(a, v_me) THEN RETURN money_error('Request not found'); END IF;
  SELECT * INTO p FROM profiles WHERE id = a.borrower_id;
  SELECT jsonb_build_object(
    'success', true,
    'username', p.username, 'tier', p.role, 'health', coalesce(p.account_health, 50),
    'member_since', p.created_at, 'verified', coalesce(p.is_verified, false), 'level', verification_level(p.id),
    'loans_repaid', (SELECT count(*) FROM loans WHERE borrower_id = p.id AND status = 'repaid'),
    'loans_repaid_late', (SELECT count(*) FROM loans x WHERE x.borrower_id = p.id AND x.status = 'repaid' AND x.late_fees > 0),
    'loans_open', (SELECT count(*) FROM loans WHERE borrower_id = p.id AND status IN ('active', 'overdue')),
    'loans_overdue', (SELECT count(*) FROM loans WHERE borrower_id = p.id AND status IN ('overdue', 'defaulted')),
    'ajo_paid', (SELECT count(*) FROM ajo_contributions WHERE user_id = p.id),
    'ajo_late', (SELECT count(*) FROM ajo_contributions WHERE user_id = p.id AND late_fee > 0),
    'dues_paid', (SELECT count(*) FROM collection_payments WHERE user_id = p.id),
    'rating', (SELECT round(avg(stars), 1) FROM loan_ratings WHERE ratee_id = p.id),
    'ratings', (SELECT count(*) FROM loan_ratings WHERE ratee_id = p.id),
    'disputes', (SELECT count(*) FROM loan_disputes d JOIN loans x ON x.id = d.loan_id
                   WHERE x.borrower_id = p.id AND d.created_at > now() - interval '12 months'),
    'in_community', p.community_id IS NOT NULL,
    'community', (SELECT name FROM sub_communities WHERE id = p.community_id)
  ) INTO v;
  RETURN v;
END $$;

-- ── Read models ──────────────────────────────────────────────────
CREATE OR REPLACE VIEW market_asks AS
  SELECT a.id, a.number, a.amount, a.days, a.repayment_every, a.max_rate, a.purpose_category, a.purpose, a.visibility,
         CASE WHEN a.status = 'open' AND a.expires_at <= now() THEN 'expired' ELSE a.status END AS status,
         a.expires_at, a.loan_id, a.created_at,
         a.borrower_id = auth.uid() AS is_mine,
         p.username AS borrower_handle, p.avatar_url AS borrower_avatar, p.role AS borrower_tier,
         p.account_health AS borrower_health, c.name AS borrower_community,
         (a.community_id IS NOT NULL AND a.community_id = (SELECT community_id FROM profiles WHERE id = auth.uid())) AS same_community,
         (SELECT count(*) FROM loans x WHERE x.borrower_id = a.borrower_id AND x.status = 'repaid')::int AS borrower_repaid,
         (SELECT round(100.0 * count(*) FILTER (WHERE x.late_fees = 0) / nullif(count(*), 0))
            FROM loans x WHERE x.borrower_id = a.borrower_id AND x.status = 'repaid')::int AS borrower_on_time_pct,
         (SELECT count(*) FROM loan_bids b WHERE b.ask_id = a.id AND b.status = 'pending')::int AS offers,
         (SELECT min(b.rate) FROM loan_bids b WHERE b.ask_id = a.id AND b.status = 'pending') AS best_rate,
         mb.id AS my_bid_id, mb.status AS my_bid_status, mb.amount AS my_bid_amount, mb.rate AS my_bid_rate
    FROM loan_asks a
    JOIN profiles p ON p.id = a.borrower_id
    LEFT JOIN sub_communities c ON c.id = a.community_id
    LEFT JOIN LATERAL (SELECT b.id, b.status, b.amount, b.rate FROM loan_bids b
                        WHERE b.ask_id = a.id AND b.lender_id = auth.uid() ORDER BY b.created_at DESC LIMIT 1) mb ON true
   WHERE loan_ask_visible_to(a, auth.uid());

CREATE OR REPLACE VIEW loan_ask_offers AS
  SELECT b.id, b.ask_id, b.amount, b.rate, b.late_fee_pct_day, b.late_fee_cap_pct, b.note, b.status, b.decided_at, b.created_at,
         b.lender_id = auth.uid() AS is_mine,
         a.days, a.repayment_every, a.number AS ask_number,
         p.username AS lender_handle, p.avatar_url AS lender_avatar, p.role AS lender_tier,
         p.market_role = 'business_lender' AS lender_is_business,
         (SELECT count(*) FROM loans x WHERE x.lender_id = b.lender_id AND x.status IN ('active', 'overdue', 'repaid', 'defaulted'))::int AS lender_loans,
         (SELECT round(100.0 * count(*) FILTER (WHERE x.status = 'repaid') / nullif(count(*) FILTER (WHERE x.status IN ('repaid', 'defaulted')), 0))
            FROM loans x WHERE x.lender_id = b.lender_id)::int AS lender_completed_pct,
         (SELECT round(avg(stars), 1) FROM loan_ratings r WHERE r.ratee_id = b.lender_id) AS lender_rating,
         (SELECT count(*) FROM loan_ratings r WHERE r.ratee_id = b.lender_id)::int AS lender_ratings
    FROM loan_bids b JOIN loan_asks a ON a.id = b.ask_id JOIN profiles p ON p.id = b.lender_id
   WHERE b.lender_id = auth.uid() OR a.borrower_id = auth.uid();

-- my_loans gains request_id so a loan can link back to its request.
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
         EXISTS (SELECT 1 FROM loan_disputes d WHERE d.loan_id = l.id AND d.status IN ('open', 'reviewing')) AS disputed,
         l.request_id
    FROM loans l JOIN profiles bp ON bp.id = l.borrower_id JOIN profiles lp ON lp.id = l.lender_id
   WHERE auth.uid() IN (l.borrower_id, l.lender_id);

GRANT SELECT ON market_asks, loan_ask_offers, my_loans TO celeray_authenticated;
REVOKE ALL ON market_asks, loan_ask_offers, my_loans FROM celeray_anon;

-- ── Function access ──────────────────────────────────────────────
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname IN (
              'borrower_open_amount', 'loan_rate_cap', 'loan_ask_visible_to', 'loan_bid_unlock', 'loan_asks_expire',
              'loan_ask_create', 'loan_ask_cancel', 'loan_bid_create', 'loan_bid_withdraw', 'loan_bid_accept',
              'trg_loan_from_request_closed', 'loan_ask_borrower') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, celeray_anon, celeray_authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO celeray_service', f.sig);
  END LOOP;
END $$;
-- Functions inside a view run with the caller's rights, so the views need
-- loan_ask_visible_to (it only answers yes or no).
GRANT EXECUTE ON FUNCTION
  loan_ask_visible_to(loan_asks, uuid),
  loan_ask_create(numeric, int, int, numeric, text, text, text), loan_ask_cancel(uuid),
  loan_bid_create(uuid, numeric, numeric, text, numeric, numeric), loan_bid_withdraw(uuid), loan_bid_accept(uuid),
  loan_ask_borrower(uuid), loan_rate_cap(int)
TO celeray_authenticated;
