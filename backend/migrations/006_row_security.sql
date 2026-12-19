-- Row-level security for every table the browser can reach through /db.
-- Server code (service key) bypasses these as the table owner.

CREATE OR REPLACE FUNCTION is_app_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT coalesce((SELECT is_admin FROM profiles WHERE id = auth.uid()), false)
$$;
CREATE OR REPLACE FUNCTION my_community_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT community_id FROM community_members WHERE user_id = auth.uid()
$$;
CREATE OR REPLACE FUNCTION is_community_mod(p_community_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM community_members
     WHERE user_id = auth.uid() AND community_id = p_community_id
       AND (is_mod OR role IN ('owner', 'admin', 'moderator'))
  ) OR EXISTS (SELECT 1 FROM sub_communities WHERE id = p_community_id AND mod_id = auth.uid())
$$;
GRANT EXECUTE ON FUNCTION is_app_admin(), my_community_id(), is_community_mod(uuid) TO celeray_authenticated, celeray_anon;

-- Celeray 1 policies that let any signed-in user write; server code does these writes now.
DROP POLICY IF EXISTS ahl_insert ON account_health_log;
DROP POLICY IF EXISTS rh_insert ON role_history;
DROP POLICY IF EXISTS al_insert ON activity_log;
DROP POLICY IF EXISTS bc_own_insert ON birthday_contributions;
DROP POLICY IF EXISTS bc_service_update ON birthday_contributions;
DROP POLICY IF EXISTS bp_all ON birthday_progress;

-- Enable RLS everywhere in public (tables from 003/004 already have it on).
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    -- Staff can do anything in the admin pages.
    EXECUTE format('DROP POLICY IF EXISTS staff_all ON %I', t);
    IF t NOT IN ('users', 'sessions', 'otp_challenges', 'storage_objects', 'schema_migrations') THEN
      EXECUTE format('CREATE POLICY staff_all ON %I FOR ALL TO celeray_authenticated USING (is_app_admin()) WITH CHECK (is_app_admin())', t);
    END IF;
  END LOOP;
END $$;

-- Shorthand: readable by every signed-in user.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles', 'sub_communities', 'community_members', 'community_channels',
    'message_reactions', 'poll_votes', 'follows', 'birthday_wishes', 'birthday_payouts',
    'birthday_payout_breakdown', 'wishlist_items', 'affiliate_products', 'app_announcements', 'game_types']
  LOOP
    EXECUTE format('CREATE POLICY read_signed_in ON %I FOR SELECT TO celeray_authenticated USING (true)', t);
  END LOOP;
  -- Owned rows: full access to your own (user_id = you).
  FOREACH t IN ARRAY ARRAY['notifications', 'saved_bank_accounts', 'saved_cards', 'push_subscriptions',
    'saved_birthdays', 'wishlist_items', 'community_channel_reads', 'poll_votes', 'message_reactions',
    'daily_activity_snapshots', 'engagement_score_log', 'ai_rate_log', 'support_tickets']
  LOOP
    EXECUTE format('CREATE POLICY own_rows ON %I FOR ALL TO celeray_authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())', t);
  END LOOP;
END $$;

-- Public pages (welcome, sign-up suggestions) can list communities and announcements.
CREATE POLICY read_public ON sub_communities FOR SELECT TO celeray_anon USING (is_active AND is_public);
CREATE POLICY read_public ON app_announcements FOR SELECT TO celeray_anon USING (is_active);

-- Profiles: edit your own row, and only the columns a user may change.
CREATE POLICY own_update ON profiles FOR UPDATE TO celeray_authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
REVOKE UPDATE ON profiles FROM celeray_authenticated;
GRANT UPDATE (avatar_url, bio, location, default_birthday_message, contribution_amount, shipping_address,
  shipping_phone, notification_preferences, notif_messages, notif_gifts, notif_birthdays, notif_system,
  wallet_address, birthday_visibility, last_activity_at, updated_at) ON profiles TO celeray_authenticated;
REVOKE INSERT, DELETE ON profiles FROM celeray_authenticated;

-- Communities: mods edit their own community; joining goes through server functions.
CREATE POLICY mod_update ON sub_communities FOR UPDATE TO celeray_authenticated
  USING (is_community_mod(id)) WITH CHECK (is_community_mod(id));
CREATE POLICY own_requests ON community_join_requests FOR SELECT TO celeray_authenticated
  USING (user_id = auth.uid() OR is_community_mod(community_id));

-- Chat: members read and post in their community; authors edit and delete their own messages.
CREATE POLICY member_read ON community_messages FOR SELECT TO celeray_authenticated
  USING (community_id = my_community_id());
CREATE POLICY member_post ON community_messages FOR INSERT TO celeray_authenticated
  WITH CHECK (community_id = my_community_id() AND user_id = auth.uid());
CREATE POLICY author_edit ON community_messages FOR UPDATE TO celeray_authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY author_or_mod_delete ON community_messages FOR DELETE TO celeray_authenticated
  USING (user_id = auth.uid() OR is_community_mod(community_id));

-- Direct messages: only the two people in the conversation.
CREATE POLICY party_read ON direct_messages FOR SELECT TO celeray_authenticated
  USING (auth.uid() IN (sender_id, receiver_id));
CREATE POLICY sender_post ON direct_messages FOR INSERT TO celeray_authenticated
  WITH CHECK (sender_id = auth.uid() AND type IN ('text', 'voice', 'image', 'document', 'poll', 'event'));
CREATE POLICY party_update ON direct_messages FOR UPDATE TO celeray_authenticated
  USING (auth.uid() IN (sender_id, receiver_id)) WITH CHECK (auth.uid() IN (sender_id, receiver_id));
CREATE POLICY sender_delete ON direct_messages FOR DELETE TO celeray_authenticated
  USING (sender_id = auth.uid());

-- Follows: follow and unfollow as yourself (counts update by trigger).
CREATE POLICY own_follow ON follows FOR INSERT TO celeray_authenticated WITH CHECK (follower_id = auth.uid());
CREATE POLICY own_unfollow ON follows FOR DELETE TO celeray_authenticated USING (follower_id = auth.uid());

-- Notifications: the search page notifies the person you follow.
CREATE POLICY follow_notice ON notifications FOR INSERT TO celeray_authenticated WITH CHECK (type = 'follow');

-- Money history: read your own; the browser may not write it.
CREATE POLICY own_read ON transactions FOR SELECT TO celeray_authenticated
  USING (auth.uid() IN (user_id, sender_id, recipient_id));
CREATE POLICY party_read ON scheduled_contributions FOR SELECT TO celeray_authenticated
  USING (auth.uid() IN (contributor_id, recipient_id) OR community_id = my_community_id());
CREATE POLICY own_read ON fulfillment_orders FOR SELECT TO celeray_authenticated
  USING (auth.uid() IN (sender_id, recipient_id));

-- Birthdays.
CREATE POLICY own_wish ON birthday_wishes FOR INSERT TO celeray_authenticated WITH CHECK (sender_id = auth.uid());
CREATE POLICY own_wish_delete ON birthday_wishes FOR DELETE TO celeray_authenticated USING (sender_id = auth.uid());
CREATE POLICY party_read ON birthday_assignments FOR SELECT TO celeray_authenticated
  USING (auth.uid() IN (contributor_id, recipient_id));

-- Moderation and reports.
CREATE POLICY own_report ON flags FOR INSERT TO celeray_authenticated WITH CHECK (reporter_id = auth.uid());
CREATE POLICY mod_read ON mod_flags FOR SELECT TO celeray_authenticated USING (is_community_mod(community_id));
CREATE POLICY mod_flag ON mod_flags FOR INSERT TO celeray_authenticated
  WITH CHECK (flagged_by = auth.uid() AND is_community_mod(community_id));
