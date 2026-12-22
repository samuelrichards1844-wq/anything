-- Account deletion (Settings → Delete account). The account row stays so money records keep their
-- owner, but it is anonymised, signed out everywhere and frees its phone number for a new sign-up.
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- The gateway stamps updated_at on every update, so members need that column alongside
-- the ones migration 014 lets them change.
GRANT UPDATE (updated_at) ON profiles TO celeray_authenticated;
