-- Celeray 2.0: accounts, phone OTP, sessions and community membership (verification level 0).
-- Collected at Level 0 per the product plan: phone + OTP, name, date of birth, username.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone                text NOT NULL UNIQUE CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  full_name            text CHECK (char_length(full_name) BETWEEN 2 AND 80),
  date_of_birth        date,
  username             text CHECK (username ~ '^[a-z0-9._]{3,20}$'),
  birthday_visibility  text NOT NULL DEFAULT 'communities'
                         CHECK (birthday_visibility IN ('everyone', 'communities', 'only_me')),
  kyc_level            smallint NOT NULL DEFAULT 0 CHECK (kyc_level BETWEEN 0 AND 3),
  market_role          text CHECK (market_role IN ('borrower', 'lender', 'business_lender')),
  onboarding_step      text NOT NULL DEFAULT 'profile'
                         CHECK (onboarding_step IN ('profile', 'community', 'market_role', 'done')),
  terms_accepted_at    timestamptz,
  phone_verified_at    timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username_key ON users (username) WHERE username IS NOT NULL;

CREATE TABLE otp_challenges (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone        text NOT NULL,
  purpose      text NOT NULL CHECK (purpose IN ('signup', 'login')),
  code_hash    text NOT NULL,
  attempts     smallint NOT NULL DEFAULT 0,
  ip           text,
  expires_at   timestamptz NOT NULL,
  consumed_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_challenges_phone_idx ON otp_challenges (phone, created_at DESC);
CREATE INDEX otp_challenges_ip_idx ON otp_challenges (ip, created_at DESC);

CREATE TABLE sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   text NOT NULL UNIQUE,
  user_agent   text,
  ip           text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE communities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  type          text NOT NULL CHECK (type IN ('street', 'church', 'school', 'workplace', 'family', 'association')),
  join_mode     text NOT NULL CHECK (join_mode IN ('open', 'invite', 'approval')),
  invite_code   text NOT NULL UNIQUE,
  member_count  integer NOT NULL DEFAULT 0 CHECK (member_count >= 0),
  is_suggested  boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- One community at a time (screens: "You belong to one community at a time").
CREATE TABLE community_memberships (
  user_id       uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  community_id  uuid NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  status        text NOT NULL CHECK (status IN ('active', 'pending')),
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'moderator', 'treasurer', 'member')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_memberships_community_idx ON community_memberships (community_id);

-- Demo communities shown under "Suggested for you" until real communities exist.
INSERT INTO communities (name, type, join_mode, invite_code, member_count, is_suggested) VALUES
  ('Allen Avenue Residents', 'street',      'open',     'ALLEN-248', 248,  true),
  ('Unilag Alumni ''19',     'school',      'approval', 'UNILAG-19', 1204, true),
  ('Ikeja Traders Union',    'association', 'approval', 'IKEJA-530', 530,  true);
