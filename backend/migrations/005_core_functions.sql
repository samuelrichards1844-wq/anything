-- Celeray 1 database functions whose source was never in the repo, rebuilt from how the
-- app calls them (argument names and the fields it reads back). Money-moving functions
-- lock the profile row and are callable only from server code (service key).

-- ── Wallet ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION credit_wallet(p_user_id uuid, p_amount numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_balance numeric;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Amount must be positive');
  END IF;
  UPDATE profiles SET wallet_balance = wallet_balance + p_amount, updated_at = now()
    WHERE id = p_user_id RETURNING wallet_balance INTO v_balance;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'User not found'); END IF;
  RETURN jsonb_build_object('success', true, 'new_balance', v_balance);
END $$;

-- Refunds from the admin fulfilment page (runs in the browser, so check the caller is staff).
CREATE OR REPLACE FUNCTION execute_wallet_credit(p_user_id uuid, p_amount numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  RETURN credit_wallet(p_user_id, p_amount);
END $$;

-- Debit with a balance check; raises if funds are short so callers roll back.
CREATE OR REPLACE FUNCTION debit_wallet(p_user_id uuid, p_amount numeric)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_balance numeric;
BEGIN
  SELECT wallet_balance INTO v_balance FROM profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  IF v_balance < p_amount THEN RAISE EXCEPTION 'insufficient_funds'; END IF;
  UPDATE profiles SET wallet_balance = wallet_balance - p_amount, updated_at = now() WHERE id = p_user_id
    RETURNING wallet_balance INTO v_balance;
  RETURN v_balance;
END $$;

-- ── Communities ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION generate_community_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_code text;
BEGIN
  LOOP
    v_code := upper(substr(translate(encode(gen_random_bytes(6), 'base64'), '+/=0O1I', ''), 1, 6));
    EXIT WHEN length(v_code) = 6 AND NOT EXISTS (SELECT 1 FROM sub_communities WHERE community_code = v_code);
  END LOOP;
  RETURN v_code;
END $$;

-- Next occurrence of a birthday on or after p_from (29 Feb falls on 28 Feb in other years).
CREATE OR REPLACE FUNCTION next_birthday(p_dob date, p_from date DEFAULT CURRENT_DATE)
RETURNS date LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE v_year int := extract(year FROM p_from); v_d date;
BEGIN
  IF p_dob IS NULL THEN RETURN NULL; END IF;
  FOR i IN 0..1 LOOP
    BEGIN
      v_d := make_date(v_year + i, extract(month FROM p_dob)::int, extract(day FROM p_dob)::int);
    EXCEPTION WHEN others THEN
      v_d := make_date(v_year + i, 2, 28);
    END;
    IF v_d >= p_from THEN RETURN v_d; END IF;
  END LOOP;
  RETURN v_d;
END $$;

-- Each member pays into every other member's next birthday at the community minimum.
CREATE OR REPLACE FUNCTION schedule_member_contributions(p_user_id uuid, p_community_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_amount numeric; v_count int := 0; n int;
BEGIN
  SELECT min_contribution_amount INTO v_amount FROM sub_communities WHERE id = p_community_id;
  -- new member -> existing members
  INSERT INTO scheduled_contributions (contributor_id, recipient_id, community_id, amount, due_date)
    SELECT p_user_id, p.id, p_community_id, coalesce(me.contribution_amount, v_amount), next_birthday(p.date_of_birth)
    FROM community_members m JOIN profiles p ON p.id = m.user_id
    JOIN profiles me ON me.id = p_user_id
    WHERE m.community_id = p_community_id AND m.user_id <> p_user_id AND p.date_of_birth IS NOT NULL
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT; v_count := v_count + n;
  -- existing members -> new member
  INSERT INTO scheduled_contributions (contributor_id, recipient_id, community_id, amount, due_date)
    SELECT m.user_id, me.id, p_community_id, coalesce(p.contribution_amount, v_amount), next_birthday(me.date_of_birth)
    FROM community_members m JOIN profiles p ON p.id = m.user_id
    JOIN profiles me ON me.id = p_user_id
    WHERE m.community_id = p_community_id AND m.user_id <> p_user_id AND me.date_of_birth IS NOT NULL
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT; v_count := v_count + n;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION add_member_to_community(p_user_id uuid, p_community_id uuid, p_role text DEFAULT 'member')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_comm sub_communities%ROWTYPE; v_current uuid;
BEGIN
  SELECT * INTO v_comm FROM sub_communities WHERE id = p_community_id FOR UPDATE;
  IF NOT FOUND OR NOT v_comm.is_active THEN
    RETURN jsonb_build_object('success', false, 'error', 'Community not found');
  END IF;
  SELECT community_id INTO v_current FROM community_members WHERE user_id = p_user_id;
  IF v_current = p_community_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are already in this community');
  ELSIF v_current IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Leave your current community before joining another');
  END IF;
  IF v_comm.member_count >= v_comm.max_members THEN
    RETURN jsonb_build_object('success', false, 'error', 'This community is full');
  END IF;
  INSERT INTO community_members (community_id, user_id, role, is_mod)
    VALUES (p_community_id, p_user_id, p_role, p_role IN ('owner', 'admin', 'moderator'));
  UPDATE sub_communities SET member_count = member_count + 1, updated_at = now() WHERE id = p_community_id;
  UPDATE profiles SET community_id = p_community_id, birthday_eligible = true,
         contribution_amount = coalesce(contribution_amount, v_comm.min_contribution_amount), updated_at = now()
    WHERE id = p_user_id;
  UPDATE community_join_requests SET status = 'approved', updated_at = now()
    WHERE user_id = p_user_id AND community_id = p_community_id AND status = 'pending';
  PERFORM schedule_member_contributions(p_user_id, p_community_id);
  RETURN jsonb_build_object('success', true, 'community_id', p_community_id, 'community_name', v_comm.name);
END $$;

CREATE OR REPLACE FUNCTION join_community_by_code(p_user_id uuid, p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM sub_communities WHERE upper(community_code) = upper(trim(p_code)) AND is_active;
  IF v_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Invalid community code'); END IF;
  RETURN add_member_to_community(p_user_id, v_id);
END $$;

CREATE OR REPLACE FUNCTION admin_add_to_community(p_user_id uuid, p_community_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT add_member_to_community(p_user_id, p_community_id) $$;

CREATE OR REPLACE FUNCTION leave_community(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_comm uuid; v_name text;
BEGIN
  SELECT community_id INTO v_comm FROM community_members WHERE user_id = p_user_id;
  IF v_comm IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'You are not in a community'); END IF;
  SELECT name INTO v_name FROM sub_communities WHERE id = v_comm;
  DELETE FROM community_members WHERE user_id = p_user_id;
  UPDATE sub_communities SET member_count = greatest(0, member_count - 1), updated_at = now() WHERE id = v_comm;
  UPDATE profiles SET community_id = NULL, updated_at = now() WHERE id = p_user_id;
  UPDATE scheduled_contributions SET status = 'cancelled', updated_at = now()
    WHERE community_id = v_comm AND status = 'pending' AND (contributor_id = p_user_id OR recipient_id = p_user_id);
  RETURN jsonb_build_object('success', true, 'community_id', v_comm, 'community_name', v_name);
END $$;

-- ── Birthdays ───────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_birthday_contribution_progress(p_recipient_id uuid, p_birthday_date date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE v_date date; v_expected numeric; v_received numeric; v_size int;
BEGIN
  v_date := coalesce(p_birthday_date,
    next_birthday((SELECT date_of_birth FROM profiles WHERE id = p_recipient_id), CURRENT_DATE));
  SELECT coalesce(sum(amount), 0), coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0), count(*)
    INTO v_expected, v_received, v_size
    FROM scheduled_contributions
    WHERE recipient_id = p_recipient_id AND due_date = v_date AND status <> 'cancelled';
  RETURN jsonb_build_object(
    'expected', v_expected, 'received', v_received, 'community_size', v_size,
    'remaining', greatest(0, v_expected - v_received),
    'progress_pct', CASE WHEN v_expected > 0 THEN round(v_received / v_expected * 100) ELSE 0 END,
    'birthday_date', v_date);
END $$;

CREATE OR REPLACE FUNCTION get_target_pool_size(p_recipient_id uuid, p_year integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE v_p profiles%ROWTYPE; v_base numeric; v_role numeric; v_health numeric; v_gen numeric;
BEGIN
  SELECT * INTO v_p FROM profiles WHERE id = p_recipient_id;
  SELECT coalesce(sum(amount), 0) INTO v_base FROM scheduled_contributions
    WHERE recipient_id = p_recipient_id AND extract(year FROM due_date) = coalesce(p_year, extract(year FROM CURRENT_DATE))
      AND status <> 'cancelled';
  v_role := v_base * CASE v_p.role WHEN 'odogwu' THEN 0.10 WHEN 'champion' THEN 0.07 WHEN 'reliable' THEN 0.05
                                   WHEN 'contributor' THEN 0.02 ELSE 0 END;
  v_health := CASE WHEN v_p.account_health >= 90 THEN v_base * 0.05 WHEN v_p.account_health >= 75 THEN v_base * 0.02 ELSE 0 END;
  v_gen := CASE WHEN v_p.consecutive_payments >= 12 THEN v_base * 0.03 ELSE 0 END;
  RETURN jsonb_build_object('base_pool', v_base, 'role_bonus', round(v_role, 2), 'health_bonus', round(v_health, 2),
    'gen_bonus', round(v_gen, 2), 'target_pool', round(v_base + v_role + v_health + v_gen, 2));
END $$;

-- Contribute to a member's birthday from the wallet (scheduled or voluntary).
CREATE OR REPLACE FUNCTION submit_birthday_contribution(p_contributor_id uuid, p_recipient_id uuid, p_amount numeric, p_message text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_balance numeric; v_sc scheduled_contributions%ROWTYPE; v_bday date; v_year int; v_name text; v_txn uuid;
BEGIN
  IF p_contributor_id = p_recipient_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot contribute to your own birthday');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Enter an amount');
  END IF;
  BEGIN
    v_balance := debit_wallet(p_contributor_id, p_amount);
  EXCEPTION WHEN raise_exception THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient wallet balance. Add money and try again.');
  END;
  SELECT date_of_birth, full_name INTO v_bday, v_name FROM profiles WHERE id = p_recipient_id;
  v_bday := next_birthday(v_bday, CURRENT_DATE);
  v_year := extract(year FROM coalesce(v_bday, CURRENT_DATE));

  SELECT * INTO v_sc FROM scheduled_contributions
    WHERE contributor_id = p_contributor_id AND recipient_id = p_recipient_id AND status = 'pending'
    ORDER BY due_date LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    UPDATE scheduled_contributions SET status = 'paid', paid_at = now(), updated_at = now() WHERE id = v_sc.id;
  END IF;

  INSERT INTO birthday_contributions (contributor_id, recipient_id, community_id, amount, total_charged, message, due_date, days_early, status)
    VALUES (p_contributor_id, p_recipient_id, v_sc.community_id, p_amount, p_amount, p_message,
            coalesce(v_bday, CURRENT_DATE), greatest(0, coalesce(v_bday, CURRENT_DATE) - CURRENT_DATE), 'paid');

  INSERT INTO birthday_progress (user_id, birthday_year, birthday_date, collected_amount, voluntary_gifts, contributor_count)
    VALUES (p_recipient_id, v_year, v_bday,
            CASE WHEN v_sc.id IS NOT NULL THEN p_amount ELSE 0 END,
            CASE WHEN v_sc.id IS NULL THEN p_amount ELSE 0 END, 1)
  ON CONFLICT (user_id, birthday_year) DO UPDATE SET
    collected_amount = birthday_progress.collected_amount + EXCLUDED.collected_amount,
    voluntary_gifts = birthday_progress.voluntary_gifts + EXCLUDED.voluntary_gifts,
    contributor_count = birthday_progress.contributor_count + 1,
    updated_at = now();

  INSERT INTO transactions (user_id, sender_id, recipient_id, type, direction, amount, description, note, status)
    VALUES (p_contributor_id, p_contributor_id, p_recipient_id, 'contribution', 'debit', -p_amount,
            'Birthday contribution to ' || coalesce(v_name, 'a member'), p_message, 'completed')
    RETURNING id INTO v_txn;

  UPDATE profiles SET total_contributed = total_contributed + p_amount,
         total_contributed_this_year = total_contributed_this_year + p_amount,
         consecutive_payments = consecutive_payments + CASE WHEN v_sc.id IS NOT NULL THEN 1 ELSE 0 END,
         last_activity_at = now()
    WHERE id = p_contributor_id;
  IF v_sc.id IS NOT NULL THEN
    UPDATE community_members SET contributions_made = contributions_made + 1
      WHERE user_id = p_contributor_id AND community_id = v_sc.community_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'new_balance', v_balance, 'transaction_id', v_txn,
    'scheduled', v_sc.id IS NOT NULL, 'birthday_date', v_bday);
END $$;

-- Pay out a member's birthday pot to their wallet. Idempotent per birthday.
CREATE OR REPLACE FUNCTION process_birthday_payout(p_recipient_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_bday date; v_year int; v_collected numeric; v_gifts numeric; v_count int; v_total numeric; v_name text; v_ref text;
BEGIN
  SELECT next_birthday(date_of_birth, CURRENT_DATE - 30), full_name INTO v_bday, v_name FROM profiles WHERE id = p_recipient_id;
  IF v_bday IS NULL OR v_bday > CURRENT_DATE THEN
    RETURN jsonb_build_object('success', false, 'error', 'Birthday has not arrived yet');
  END IF;
  v_year := extract(year FROM v_bday);
  IF EXISTS (SELECT 1 FROM birthday_payouts WHERE recipient_id = p_recipient_id AND birthday_date = v_bday AND status = 'paid') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Already paid out');
  END IF;
  SELECT coalesce(collected_amount, 0), coalesce(voluntary_gifts, 0), coalesce(contributor_count, 0)
    INTO v_collected, v_gifts, v_count FROM birthday_progress WHERE user_id = p_recipient_id AND birthday_year = v_year FOR UPDATE;
  v_total := coalesce(v_collected, 0) + coalesce(v_gifts, 0);
  IF v_total <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nothing collected', 'total', 0, 'contributor_count', 0);
  END IF;
  v_ref := 'BDAY-' || to_char(v_bday, 'YYYYMMDD') || '-' || upper(substr(md5(p_recipient_id::text), 1, 8));
  INSERT INTO birthday_payouts (recipient_id, birthday_date, base_pool_amount, total_payout, status, released_at)
    VALUES (p_recipient_id, v_bday, v_collected, v_total, 'paid', now())
  ON CONFLICT (recipient_id, birthday_date) DO UPDATE SET total_payout = EXCLUDED.total_payout, status = 'paid', released_at = now();
  PERFORM credit_wallet(p_recipient_id, v_total);
  UPDATE profiles SET total_received = total_received + v_total WHERE id = p_recipient_id;
  INSERT INTO transactions (user_id, recipient_id, type, direction, amount, description, reference, status)
    VALUES (p_recipient_id, p_recipient_id, 'birthday_payout', 'credit', v_total,
            'Birthday payout from ' || v_count || ' contributors', v_ref, 'completed');
  UPDATE birthday_progress SET payout_processed = true, is_active = false, updated_at = now()
    WHERE user_id = p_recipient_id AND birthday_year = v_year;
  INSERT INTO notifications (user_id, title, message, type, action_url)
    VALUES (p_recipient_id, 'Happy birthday! Your payout is in',
            '₦' || to_char(v_total, 'FM999G999G990') || ' from your community is now in your wallet.', 'birthday', '/dashboard/wallet');
  RETURN jsonb_build_object('success', true, 'total', v_total, 'amount_paid', v_total, 'contributor_count', v_count, 'reference', v_ref);
END $$;

CREATE OR REPLACE FUNCTION process_single_birthday_payout(p_recipient_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT process_birthday_payout(p_recipient_id) $$;

CREATE OR REPLACE FUNCTION process_overdue_birthday_payouts()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE r record; v_res jsonb; v_done int := 0; v_total numeric := 0;
BEGIN
  FOR r IN SELECT user_id FROM birthday_progress
           WHERE NOT payout_processed AND birthday_date <= CURRENT_DATE AND birthday_date >= CURRENT_DATE - 30
             AND collected_amount + voluntary_gifts > 0
  LOOP
    v_res := process_birthday_payout(r.user_id);
    IF (v_res->>'success')::boolean THEN v_done := v_done + 1; v_total := v_total + (v_res->>'total')::numeric; END IF;
  END LOOP;
  RETURN jsonb_build_object('processed', v_done, 'total_paid', v_total);
END $$;

CREATE OR REPLACE FUNCTION process_birthday_unlocks()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$ SELECT process_overdue_birthday_payouts() $$;

CREATE OR REPLACE FUNCTION process_overdue_contributions()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE r record; v_n int := 0;
BEGIN
  FOR r IN UPDATE scheduled_contributions SET status = 'missed', updated_at = now()
           WHERE status = 'pending' AND due_date < CURRENT_DATE
           RETURNING contributor_id, community_id
  LOOP
    PERFORM calculate_health_change(r.contributor_id, 'missed_contribution');
    PERFORM increment_contributions_missed(r.contributor_id, r.community_id);
    UPDATE profiles SET consecutive_payments = 0 WHERE id = r.contributor_id;
    v_n := v_n + 1;
  END LOOP;
  RETURN jsonb_build_object('missed', v_n);
END $$;

CREATE OR REPLACE FUNCTION increment_total_contributed(p_user_id uuid, p_amount numeric)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE profiles SET total_contributed = total_contributed + p_amount,
         total_contributed_this_year = total_contributed_this_year + p_amount WHERE id = p_user_id
$$;

CREATE OR REPLACE FUNCTION increment_contributions_missed(p_user_id uuid, p_community_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE community_members SET contributions_missed = contributions_missed + 1
   WHERE user_id = p_user_id AND (p_community_id IS NULL OR community_id = p_community_id)
$$;

CREATE OR REPLACE FUNCTION award_contribution_cely(p_user_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  UPDATE profiles SET cely_balance = cely_balance + 10 WHERE id = p_user_id
$$;

-- Follower counts are kept by a trigger on follows; kept for callers that still use it.
CREATE OR REPLACE FUNCTION decrement_following(user_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT $$;

-- ── Gifts ───────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION purchase_wishlist_item(p_sender_id uuid, p_recipient_id uuid, p_product_id uuid, p_gift_message text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_prod affiliate_products%ROWTYPE; v_txn uuid; v_addr text; v_phone text;
BEGIN
  SELECT * INTO v_prod FROM affiliate_products WHERE id = p_product_id AND is_active;
  IF NOT FOUND OR v_prod.price IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Product not available'); END IF;
  BEGIN
    PERFORM debit_wallet(p_sender_id, v_prod.price);
  EXCEPTION WHEN raise_exception THEN
    RETURN jsonb_build_object('success', false, 'error', 'Insufficient wallet balance');
  END;
  SELECT shipping_address, shipping_phone INTO v_addr, v_phone FROM profiles WHERE id = p_recipient_id;
  INSERT INTO transactions (user_id, sender_id, recipient_id, type, direction, amount, description, note, status)
    VALUES (p_sender_id, p_sender_id, p_recipient_id, 'gift_sent', 'debit', -v_prod.price, 'Gift: ' || v_prod.title, p_gift_message, 'completed')
    RETURNING id INTO v_txn;
  INSERT INTO fulfillment_orders (sender_id, recipient_id, product_id, transaction_id, product_title, amount_charged, gift_message, shipping_address, shipping_phone)
    VALUES (p_sender_id, p_recipient_id, p_product_id, v_txn, v_prod.title, v_prod.price, p_gift_message, v_addr, v_phone);
  RETURN jsonb_build_object('success', true, 'product_title', v_prod.title, 'transaction_id', v_txn, 'amount', v_prod.price);
END $$;

-- ── Preferences ─────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_notification_preferences(p_user_id uuid, p_updates jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_prefs jsonb;
BEGIN
  UPDATE profiles SET notification_preferences = coalesce(notification_preferences, '{}') || coalesce(p_updates, '{}'),
         notif_messages = coalesce((p_updates->>'messages')::boolean, notif_messages),
         notif_gifts = coalesce((p_updates->>'gifts')::boolean, notif_gifts),
         notif_birthdays = coalesce((p_updates->>'birthdays')::boolean, notif_birthdays),
         notif_system = coalesce((p_updates->>'system')::boolean, notif_system),
         updated_at = now()
   WHERE id = p_user_id RETURNING notification_preferences INTO v_prefs;
  RETURN v_prefs;
END $$;

-- Browser-callable functions (everything else is server-only).
GRANT EXECUTE ON FUNCTION get_birthday_contribution_progress(uuid, date), get_target_pool_size(uuid, integer),
  next_birthday(date, date), decrement_following(uuid), execute_wallet_credit(uuid, numeric) TO celeray_authenticated;
