-- Registration gating: admin uploads an allow-list (roster). Only PRNs on the
-- roster, matching the entered email, may self-register. Open registration is
-- removed at the API layer.

-- Extend users with participant profile fields collected at registration.
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name  TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name   TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS prn         TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS department  TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS year_of_study TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS section     TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile      TEXT NOT NULL DEFAULT '';

-- PRN is the primary alternate login identifier; unique when present.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_prn ON users(prn) WHERE prn IS NOT NULL;

-- The uploaded roster (whitelist). A row here authorises exactly one PRN/email
-- to register. registered_user_id is filled once they complete registration.
CREATE TABLE IF NOT EXISTS roster (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prn           TEXT NOT NULL UNIQUE,
    email         TEXT NOT NULL,
    first_name    TEXT NOT NULL DEFAULT '',
    last_name     TEXT NOT NULL DEFAULT '',
    department    TEXT NOT NULL DEFAULT '',
    year_of_study TEXT NOT NULL DEFAULT '',
    section       TEXT NOT NULL DEFAULT '',
    mobile        TEXT NOT NULL DEFAULT '',
    registered_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_roster_email ON roster(lower(email));
