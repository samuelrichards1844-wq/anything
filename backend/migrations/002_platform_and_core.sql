-- Celeray 2.0: data platform and the core tables carried over from Celeray 1.
--
-- * Access model (replaces Supabase): the backend runs browser queries as the role
--   celeray_authenticated (or celeray_anon) with the user id in request.user_id, so the
--   row-level security policies below decide what each user can read and write.
--   Server code (Next API routes, cron) uses the service key and runs as the owner.
-- * auth.uid() / auth.role() keep the same meaning they had on Supabase, so the
--   Celeray 1 functions and policies run unchanged.
-- * profiles is the Celeray 1 profile row, keyed by users.id and kept in step with the
--   sign-up data by a trigger. sub_communities becomes the single community table;
--   the communities / community_memberships tables from 001 move into it.

-- ── Roles ───────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'celeray_anon') THEN
    CREATE ROLE celeray_anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'celeray_authenticated') THEN
    CREATE ROLE celeray_authenticated NOLOGIN;
  END IF;
END $$;
-- The connecting role must be able to SET ROLE to both (needed on Neon, harmless locally).
GRANT celeray_anon TO CURRENT_USER;
GRANT celeray_authenticated TO CURRENT_USER;

-- ── auth helpers (same names as Supabase) ──────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.user_id', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN current_user = 'celeray_authenticated' THEN 'authenticated'
    WHEN current_user = 'celeray_anon' THEN 'anon'
    ELSE 'service_role'
  END
$$;
GRANT USAGE ON SCHEMA auth TO celeray_anon, celeray_authenticated;
GRANT USAGE ON SCHEMA public TO celeray_anon, celeray_authenticated;

-- Functions are private unless granted below or in later migrations.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
-- Tables: the app role may try anything; row-level security decides.
ALTER DEFAULT PRIVILEGES GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO celeray_authenticated;
ALTER DEFAULT PRIVILEGES GRANT USAGE, SELECT ON SEQUENCES TO celeray_authenticated;

-- Auth tables are never reachable from the browser.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- ── Communities (Celeray 1 sub_communities + 2.0 fields) ─────────────────────────
CREATE TABLE sub_communities (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                      text NOT NULL,
  description               text,
  community_code            text NOT NULL UNIQUE,
  type                      text NOT NULL DEFAULT 'street'
                              CHECK (type IN ('street', 'church', 'school', 'workplace', 'family', 'association')),
  join_mode                 text NOT NULL DEFAULT 'approval' CHECK (join_mode IN ('open', 'invite', 'approval')),
  is_public                 boolean NOT NULL DEFAULT true,
  is_suggested              boolean NOT NULL DEFAULT false,
  is_active                 boolean NOT NULL DEFAULT true,
  tier                      text NOT NULL DEFAULT 'standard',
  max_members               integer NOT NULL DEFAULT 150,
  member_count              integer NOT NULL DEFAULT 0 CHECK (member_count >= 0),
  reserve_balance           numeric(14,2) NOT NULL DEFAULT 0,
  min_contribution_amount   numeric(12,2) NOT NULL DEFAULT 1000,
  minimum_label             text,
  min_months_until_birthday integer NOT NULL DEFAULT 0,
  banner_color              text,
  rules                     text,
  mod_id                    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by                uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

-- ── Profiles ───────────────────────────────────────────────────────────────────
CREATE TABLE profiles (
  id                          uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name                   text,
  username                    text,
  date_of_birth               date,
  phone                       text,
  avatar_url                  text,
  bio                         text,
  location                    text,
  birthday_visibility         text NOT NULL DEFAULT 'communities',
  kyc_level                   smallint NOT NULL DEFAULT 0,
  market_role                 text,
  role                        text NOT NULL DEFAULT 'newcomer',
  tier                        text NOT NULL DEFAULT 'standard',
  is_verified                 boolean NOT NULL DEFAULT false,
  is_admin                    boolean NOT NULL DEFAULT false,
  kyc_status                  text NOT NULL DEFAULT 'unverified',
  kyc_provider                text,
  kyc_reference               text,
  kyc_attempted_at            timestamptz,
  kyc_verified_at             timestamptz,
  nin_hash                    text,
  verified_name               text,
  verified_dob                date,
  engagement_score            integer NOT NULL DEFAULT 0,
  account_health              integer NOT NULL DEFAULT 60,
  wallet_balance              numeric(14,2) NOT NULL DEFAULT 0,
  cely_balance                numeric(14,2) NOT NULL DEFAULT 0,
  balance_locked              numeric(14,2) NOT NULL DEFAULT 0,
  community_id                uuid REFERENCES sub_communities(id) ON DELETE SET NULL,
  wallet_address              text,
  followers_count             integer NOT NULL DEFAULT 0,
  following_count             integer NOT NULL DEFAULT 0,
  birthday_eligible           boolean NOT NULL DEFAULT false,
  total_contributed           numeric(14,2) NOT NULL DEFAULT 0,
  total_received              numeric(14,2) NOT NULL DEFAULT 0,
  total_contributed_this_year numeric(14,2) NOT NULL DEFAULT 0,
  consecutive_payments        integer NOT NULL DEFAULT 0,
  referral_count              integer NOT NULL DEFAULT 0,
  referred_by                 uuid REFERENCES users(id) ON DELETE SET NULL,
  contribution_amount         numeric(12,2),
  default_birthday_message    text,
  has_saved_card              boolean NOT NULL DEFAULT false,
  shipping_address            text,
  shipping_phone              text,
  notification_preferences    jsonb NOT NULL DEFAULT '{"messages":true,"gifts":true,"birthdays":true,"system":true}',
  notif_messages              boolean NOT NULL DEFAULT true,
  notif_gifts                 boolean NOT NULL DEFAULT true,
  notif_birthdays             boolean NOT NULL DEFAULT true,
  notif_system                boolean NOT NULL DEFAULT true,
  last_activity_at            timestamptz,
  deleted_at                  timestamptz,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX profiles_username_key ON profiles (lower(username)) WHERE username IS NOT NULL;
CREATE INDEX profiles_community_idx ON profiles (community_id);

-- Keep profiles in step with the sign-up record.
CREATE OR REPLACE FUNCTION sync_profile_from_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, full_name, username, date_of_birth, phone, birthday_visibility, kyc_level, market_role, created_at)
  VALUES (NEW.id, NEW.full_name, NEW.username, NEW.date_of_birth, NEW.phone, NEW.birthday_visibility, NEW.kyc_level, NEW.market_role, NEW.created_at)
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    username = EXCLUDED.username,
    date_of_birth = EXCLUDED.date_of_birth,
    phone = EXCLUDED.phone,
    birthday_visibility = EXCLUDED.birthday_visibility,
    kyc_level = EXCLUDED.kyc_level,
    market_role = EXCLUDED.market_role,
    updated_at = now();
  RETURN NEW;
END $$;
CREATE TRIGGER users_sync_profile AFTER INSERT OR UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION sync_profile_from_user();
INSERT INTO profiles (id, full_name, username, date_of_birth, phone, birthday_visibility, kyc_level, market_role, created_at)
  SELECT id, full_name, username, date_of_birth, phone, birthday_visibility, kyc_level, market_role, created_at FROM users
  ON CONFLICT (id) DO NOTHING;

CREATE TABLE community_members (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id         uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  user_id              uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role                 text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'moderator', 'treasurer', 'member')),
  is_mod               boolean NOT NULL DEFAULT false,
  contributions_made   integer NOT NULL DEFAULT 0,
  contributions_missed integer NOT NULL DEFAULT 0,
  joined_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_id, user_id)
);
-- One community at a time (2.0 screens and Celeray 1 both assume this).
CREATE UNIQUE INDEX community_members_one_per_user ON community_members (user_id);

CREATE TABLE community_join_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  message      text,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  reviewed_by  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_id, user_id)
);

-- Move 001's communities into the new tables (same ids).
INSERT INTO sub_communities (id, name, community_code, type, join_mode, is_public, is_suggested, member_count, created_at)
  SELECT id, name, invite_code, type, join_mode, join_mode = 'open', is_suggested, member_count, created_at FROM communities;
INSERT INTO community_members (community_id, user_id, role, is_mod, joined_at)
  SELECT community_id, user_id, role, role IN ('owner', 'admin', 'moderator'), created_at
  FROM community_memberships WHERE status = 'active';
UPDATE profiles p SET community_id = m.community_id
  FROM community_memberships m WHERE m.user_id = p.id AND m.status = 'active';
INSERT INTO community_join_requests (community_id, user_id, status, created_at)
  SELECT community_id, user_id, 'pending', created_at FROM community_memberships WHERE status = 'pending';
DROP TABLE community_memberships;
DROP TABLE communities;
-- Celeray 1 read `communities` for names in one place.
CREATE VIEW communities WITH (security_invoker = true) AS SELECT id, name FROM sub_communities;

CREATE TABLE community_channels (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  name         text NOT NULL,
  description  text,
  type         text NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'birthday', 'announcement', 'games')),
  position     integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_id, name)
);

-- Every community starts with the four Celeray 1 channels.
CREATE OR REPLACE FUNCTION create_default_channels() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO community_channels (community_id, name, description, type, position) VALUES
    (NEW.id, 'general-chat',  'Everyday talk',               'text',         1),
    (NEW.id, 'announcements', 'Admins and moderators post',  'announcement', 2),
    (NEW.id, 'celebrations',  'Birthdays and wishes',        'birthday',     3),
    (NEW.id, 'games',         'Challenges and game results', 'games',        4)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER sub_communities_default_channels AFTER INSERT ON sub_communities
  FOR EACH ROW EXECUTE FUNCTION create_default_channels();
INSERT INTO community_channels (community_id, name, description, type, position)
  SELECT c.id, x.name, x.description, x.type, x.position FROM sub_communities c
  CROSS JOIN (VALUES ('general-chat', 'Everyday talk', 'text', 1),
                     ('announcements', 'Admins and moderators post', 'announcement', 2),
                     ('celebrations', 'Birthdays and wishes', 'birthday', 3),
                     ('games', 'Challenges and game results', 'games', 4)) AS x(name, description, type, position)
  ON CONFLICT DO NOTHING;

CREATE TABLE community_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES sub_communities(id) ON DELETE CASCADE,
  channel_id   uuid REFERENCES community_channels(id) ON DELETE CASCADE,
  channel      text,
  user_id      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  author_name  text,
  author_role  text,
  author_tier  text,
  content      text,
  type         text NOT NULL DEFAULT 'text',
  audio_url    text,
  media_url    text,
  metadata     jsonb,
  reply_to_id  uuid REFERENCES community_messages(id) ON DELETE SET NULL,
  cely_earned  numeric(12,2) NOT NULL DEFAULT 0,
  edited_at    timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_messages_channel_idx ON community_messages (community_id, channel, created_at DESC);
CREATE INDEX community_messages_channel_id_idx ON community_messages (channel_id, created_at DESC);

CREATE TABLE community_channel_reads (
  user_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  channel_id   uuid NOT NULL REFERENCES community_channels(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, channel_id)
);

CREATE TABLE message_reactions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emoji      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id)
);

CREATE TABLE poll_votes (
  message_id   uuid NOT NULL,
  user_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  option_index integer NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE direct_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content     text,
  type        text NOT NULL DEFAULT 'text'
                CHECK (type IN ('text', 'gift', 'system', 'voice', 'image', 'document', 'poll', 'event')),
  audio_url   text,
  media_url   text,
  metadata    jsonb,
  gift_amount numeric(12,2),
  gift_cely   numeric(12,2),
  gift_label  text,
  reply_to_id uuid REFERENCES direct_messages(id) ON DELETE SET NULL,
  is_read     boolean NOT NULL DEFAULT false,
  edited_at   timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX direct_messages_pair_idx ON direct_messages (sender_id, receiver_id, created_at DESC);
CREATE INDEX direct_messages_receiver_idx ON direct_messages (receiver_id, is_read);

CREATE TABLE follows (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
-- Counts are kept by the database (Celeray 1 updated them from the browser).
CREATE OR REPLACE FUNCTION follows_maintain_counts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE profiles SET followers_count = followers_count + 1 WHERE id = NEW.following_id;
    UPDATE profiles SET following_count = following_count + 1 WHERE id = NEW.follower_id;
  ELSE
    UPDATE profiles SET followers_count = greatest(0, followers_count - 1) WHERE id = OLD.following_id;
    UPDATE profiles SET following_count = greatest(0, following_count - 1) WHERE id = OLD.follower_id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER follows_counts AFTER INSERT OR DELETE ON follows
  FOR EACH ROW EXECUTE FUNCTION follows_maintain_counts();

CREATE TABLE notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title      text NOT NULL,
  message    text,
  type       text NOT NULL DEFAULT 'system',
  category   text,
  action_url text,
  metadata   jsonb,
  is_read    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE app_announcements (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  description   text,
  icon_name     text,
  accent_color  text,
  action_label  text,
  action_url    text,
  display_order integer NOT NULL DEFAULT 0,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE push_subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth_key   text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── Money (Celeray 1) ───────────────────────────────────────────────────────────
CREATE TABLE transactions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid REFERENCES profiles(id) ON DELETE SET NULL,
  sender_id          uuid REFERENCES profiles(id) ON DELETE SET NULL,
  recipient_id       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  type               text NOT NULL,
  direction          text,
  amount             numeric(14,2) NOT NULL DEFAULT 0,
  cely_amount        numeric(14,2) NOT NULL DEFAULT 0,
  description        text,
  note               text,
  reference          text,
  paystack_reference text,
  status             text NOT NULL DEFAULT 'completed',
  metadata           jsonb,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX transactions_user_idx ON transactions (user_id, created_at DESC);
CREATE UNIQUE INDEX transactions_paystack_ref_key ON transactions (paystack_reference, type) WHERE paystack_reference IS NOT NULL;

CREATE TABLE saved_bank_accounts (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  bank_name      text NOT NULL,
  bank_code      text NOT NULL,
  account_number text NOT NULL,
  account_name   text NOT NULL,
  recipient_code text,
  is_default     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE saved_cards (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  authorization_code text NOT NULL,
  last4              text,
  exp_month          text,
  exp_year           text,
  card_type          text,
  bank               text,
  is_default         boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- ── Birthdays (Celeray 1) ──────────────────────────────────────────────────────
CREATE TABLE scheduled_contributions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contributor_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  community_id      uuid REFERENCES sub_communities(id) ON DELETE SET NULL,
  amount            numeric(12,2) NOT NULL DEFAULT 0,
  due_date          date NOT NULL,
  status            text NOT NULL DEFAULT 'pending',
  paid_at           timestamptz,
  reminder_48h_sent boolean NOT NULL DEFAULT false,
  reminder_24h_sent boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (contributor_id, recipient_id, due_date)
);
CREATE INDEX scheduled_contributions_due_idx ON scheduled_contributions (due_date, status);

CREATE TABLE birthday_wishes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  message      text NOT NULL,
  is_public    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE saved_birthdays (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  saved_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, saved_user_id)
);

CREATE TABLE birthday_alert_log (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  birthday_user uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  notified_user uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  alert_type    text NOT NULL,
  year          integer NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (birthday_user, notified_user, alert_type, year)
);

CREATE TABLE birthday_notifications_log (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  birthday_user uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  notified_user uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  year          integer NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (birthday_user, notified_user, year)
);

CREATE TABLE birthday_assignments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contributor_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  community_id   uuid REFERENCES sub_communities(id) ON DELETE SET NULL,
  year           integer NOT NULL,
  amount         numeric(12,2) NOT NULL DEFAULT 0,
  is_mandatory   boolean NOT NULL DEFAULT true,
  status         text NOT NULL DEFAULT 'pending',
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE birthday_payouts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  birthday_date    date NOT NULL,
  base_pool_amount numeric(14,2) NOT NULL DEFAULT 0,
  total_payout     numeric(14,2) NOT NULL DEFAULT 0,
  status           text NOT NULL DEFAULT 'pending',
  released_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recipient_id, birthday_date)
);

CREATE TABLE birthday_payout_breakdown (
  recipient_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  year              integer NOT NULL,
  base_pool         numeric(14,2) NOT NULL DEFAULT 0,
  target_pool       numeric(14,2) NOT NULL DEFAULT 0,
  role_bonus        numeric(14,2) NOT NULL DEFAULT 0,
  health_bonus      numeric(14,2) NOT NULL DEFAULT 0,
  gen_bonus         numeric(14,2) NOT NULL DEFAULT 0,
  total_received    numeric(14,2) NOT NULL DEFAULT 0,
  contributor_count integer NOT NULL DEFAULT 0,
  mandatory_count   integer NOT NULL DEFAULT 0,
  optional_count    integer NOT NULL DEFAULT 0,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (recipient_id, year)
);

-- ── Gifts and wishlists ────────────────────────────────────────────────────────
CREATE TABLE affiliate_products (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  image_url     text,
  price         numeric(12,2),
  price_display text,
  affiliate_url text,
  source        text,
  display_order integer NOT NULL DEFAULT 0,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wishlist_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES affiliate_products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE TABLE fulfillment_orders (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  recipient_id   uuid REFERENCES profiles(id) ON DELETE SET NULL,
  product_id     uuid REFERENCES affiliate_products(id) ON DELETE SET NULL,
  transaction_id uuid REFERENCES transactions(id) ON DELETE SET NULL,
  product_title  text,
  amount_charged numeric(12,2) NOT NULL DEFAULT 0,
  gift_message   text,
  shipping_address text,
  shipping_phone text,
  status         text NOT NULL DEFAULT 'pending',
  tracking_info  text,
  admin_notes    text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- ── Engagement, moderation, support, admin ─────────────────────────────────────
CREATE TABLE engagement_score_log (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  change_amount integer NOT NULL,
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX engagement_score_log_user_idx ON engagement_score_log (user_id, created_at DESC);

CREATE TABLE daily_activity_snapshots (
  user_id                uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  activity_date          date NOT NULL,
  was_active             boolean NOT NULL DEFAULT false,
  engagement_events      integer NOT NULL DEFAULT 0,
  health_30day_processed boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, activity_date)
);

CREATE TABLE mod_flags (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id   uuid REFERENCES sub_communities(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  flagged_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reason         text,
  health_at_flag integer,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE flags (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  target_id   uuid,
  reason      text,
  notes       text,
  status      text NOT NULL DEFAULT 'open',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE support_tickets (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id      text NOT NULL UNIQUE,
  user_id      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  community_id uuid REFERENCES sub_communities(id) ON DELETE SET NULL,
  subject      text NOT NULL,
  description  text,
  status       text NOT NULL DEFAULT 'open',
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  action      text NOT NULL,
  target_id   uuid,
  target_type text,
  details     text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_cache (
  cache_key  text PRIMARY KEY,
  response   text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_rate_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  feature    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_rate_log_user_idx ON ai_rate_log (user_id, feature, created_at DESC);

-- ── Uploaded files (avatars, chat media, voice notes) ──────────────────────────
-- Kept in Postgres for now so the backend needs no extra storage service.
CREATE TABLE storage_objects (
  bucket       text NOT NULL,
  path         text NOT NULL,
  owner_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  content_type text NOT NULL,
  size         integer NOT NULL,
  data         bytea NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bucket, path)
);
ALTER TABLE storage_objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON storage_objects, users, sessions, otp_challenges FROM celeray_anon, celeray_authenticated;

-- Grants for tables created above (default privileges cover later migrations).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO celeray_authenticated;
REVOKE ALL ON storage_objects, users, sessions, otp_challenges FROM celeray_anon, celeray_authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO celeray_authenticated;
GRANT SELECT ON sub_communities, community_channels, app_announcements, affiliate_products TO celeray_anon;
