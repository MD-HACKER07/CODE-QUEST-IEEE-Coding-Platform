-- CODE QUEST schema. All score/time/coin/unlock state is server-authoritative.
-- Runs automatically on first Postgres start (docker-entrypoint-initdb.d).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- Users & roles
-- ---------------------------------------------------------------------------
CREATE TYPE user_role   AS ENUM ('participant', 'problem_setter', 'contest_admin', 'tech_admin', 'moderator');
CREATE TYPE user_status AS ENUM ('active', 'disabled', 'flagged');

CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      TEXT NOT NULL UNIQUE,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name  TEXT NOT NULL,
    role          user_role   NOT NULL DEFAULT 'participant',
    status        user_status NOT NULL DEFAULT 'active',
    -- One account per participant: bind to a single active session/device fingerprint.
    active_session_id TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Contest
-- ---------------------------------------------------------------------------
CREATE TYPE contest_state AS ENUM ('DRAFT', 'READY', 'LIVE', 'PAUSED', 'ENDED', 'FINALIZED');

CREATE TABLE contests (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title         TEXT NOT NULL,
    start_time    TIMESTAMPTZ,
    end_time      TIMESTAMPTZ,
    state         contest_state NOT NULL DEFAULT 'DRAFT',
    rules         TEXT NOT NULL DEFAULT '',
    -- JSON config: languages, starting coins, submission penalty, tie-break, etc.
    config        JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Accumulated pause duration so the authoritative clock can subtract it.
    paused_ms     BIGINT NOT NULL DEFAULT 0,
    paused_at     TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Per-participant enrollment + gamification wallet snapshot.
CREATE TABLE contest_participants (
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    coins        INTEGER NOT NULL DEFAULT 100,
    -- Server-side extra time granted by Time Boost power-ups (ms).
    time_bonus_ms BIGINT NOT NULL DEFAULT 0,
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (contest_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Problems / Missions
-- ---------------------------------------------------------------------------
CREATE TYPE problem_difficulty AS ENUM ('easy', 'easy_medium', 'medium', 'medium_hard', 'hard');
CREATE TYPE problem_status     AS ENUM ('active', 'disabled');

CREATE TABLE problems (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    title        TEXT NOT NULL,
    statement    TEXT NOT NULL,
    difficulty   problem_difficulty NOT NULL DEFAULT 'easy',
    max_score    INTEGER NOT NULL DEFAULT 50,
    time_limit_ms   INTEGER NOT NULL DEFAULT 2000,
    memory_limit_mb INTEGER NOT NULL DEFAULT 256,
    -- Mission metadata for the quest layer.
    mission_order   INTEGER NOT NULL DEFAULT 0,
    is_final_boss   BOOLEAN NOT NULL DEFAULT FALSE,
    -- Unlock rule: {"type":"time|progress|score|manual","...":...}
    unlock_rule     JSONB NOT NULL DEFAULT '{"type":"available"}'::jsonb,
    status       problem_status NOT NULL DEFAULT 'active',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hidden tests never leave the backend. Sample tests may be flagged hidden=false.
CREATE TABLE test_cases (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    input        TEXT NOT NULL,
    expected_output TEXT NOT NULL,
    hidden       BOOLEAN NOT NULL DEFAULT TRUE,
    weight       INTEGER NOT NULL DEFAULT 1,
    ordinal      INTEGER NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Hints
-- ---------------------------------------------------------------------------
CREATE TABLE hints (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    level        INTEGER NOT NULL,
    text         TEXT NOT NULL,
    coin_cost    INTEGER NOT NULL DEFAULT 10,
    score_penalty INTEGER NOT NULL DEFAULT 0,
    UNIQUE (problem_id, level)
);

CREATE TABLE hint_purchases (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    hint_id      UUID NOT NULL REFERENCES hints(id) ON DELETE CASCADE,
    coin_cost    INTEGER NOT NULL,
    score_penalty INTEGER NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, hint_id)
);

-- ---------------------------------------------------------------------------
-- Submissions & verdicts
-- ---------------------------------------------------------------------------
CREATE TYPE verdict AS ENUM (
    'PENDING', 'RUNNING', 'ACCEPTED', 'WRONG_ANSWER', 'TLE', 'MLE',
    'RUNTIME_ERROR', 'COMPILATION_ERROR', 'SYSTEM_ERROR'
);

CREATE TABLE submissions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    language     TEXT NOT NULL,
    code         TEXT NOT NULL,
    verdict      verdict NOT NULL DEFAULT 'PENDING',
    passed_tests INTEGER NOT NULL DEFAULT 0,
    total_tests  INTEGER NOT NULL DEFAULT 0,
    runtime_ms   INTEGER,
    memory_kb    INTEGER,
    compile_log  TEXT,
    -- Server timestamp = authoritative for tie-break.
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    judged_at    TIMESTAMPTZ
);
CREATE INDEX idx_submissions_user      ON submissions(user_id);
CREATE INDEX idx_submissions_problem   ON submissions(problem_id);
CREATE INDEX idx_submissions_contest   ON submissions(contest_id);

-- ---------------------------------------------------------------------------
-- Scores (server-computed, reproducible from records)
-- ---------------------------------------------------------------------------
CREATE TABLE scores (
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    raw_score    INTEGER NOT NULL DEFAULT 0,
    penalties    INTEGER NOT NULL DEFAULT 0,
    final_score  INTEGER NOT NULL DEFAULT 0,
    solved_at    TIMESTAMPTZ,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, problem_id)
);
CREATE INDEX idx_scores_contest ON scores(contest_id);

-- ---------------------------------------------------------------------------
-- Wallet transactions (audit trail for every coin movement)
-- ---------------------------------------------------------------------------
CREATE TYPE wallet_txn_type AS ENUM ('grant', 'hint_purchase', 'powerup_purchase', 'admin_adjust', 'refund');

CREATE TABLE wallet_transactions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    amount       INTEGER NOT NULL,   -- signed
    type         wallet_txn_type NOT NULL,
    reference    TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_wallet_user ON wallet_transactions(user_id);

-- ---------------------------------------------------------------------------
-- Power-ups
-- ---------------------------------------------------------------------------
CREATE TABLE powerups (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name         TEXT NOT NULL,
    effect       TEXT NOT NULL,   -- 'extra_hint' | 'time_boost' | 'retry_shield' | 'double_down'
    config       JSONB NOT NULL DEFAULT '{}'::jsonb,
    coin_cost    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE user_powerups (
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    powerup_id   UUID NOT NULL REFERENCES powerups(id) ON DELETE CASCADE,
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    quantity     INTEGER NOT NULL DEFAULT 0,
    used_count   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, powerup_id)
);

-- Applied power-up effects, e.g. a Retry Shield armed for a specific problem.
CREATE TABLE powerup_uses (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    powerup_id   UUID NOT NULL REFERENCES powerups(id) ON DELETE CASCADE,
    problem_id   UUID REFERENCES problems(id) ON DELETE CASCADE,
    consumed     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Unlocks (mission progression state per participant)
-- ---------------------------------------------------------------------------
CREATE TYPE unlock_state AS ENUM ('LOCKED', 'AVAILABLE', 'IN_PROGRESS', 'SOLVED', 'EXPIRED', 'DISABLED');

CREATE TABLE unlocks (
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    problem_id   UUID NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    state        unlock_state NOT NULL DEFAULT 'LOCKED',
    unlocked_at  TIMESTAMPTZ,
    PRIMARY KEY (user_id, problem_id)
);

-- ---------------------------------------------------------------------------
-- Announcements
-- ---------------------------------------------------------------------------
CREATE TYPE announcement_severity AS ENUM ('info', 'warning', 'critical');

CREATE TABLE announcements (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    message      TEXT NOT NULL,
    severity     announcement_severity NOT NULL DEFAULT 'info',
    publish_time TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Audit log (immutable record of score-affecting admin actions)
-- ---------------------------------------------------------------------------
CREATE TABLE audit_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor        UUID REFERENCES users(id),
    action       TEXT NOT NULL,
    target       TEXT,
    metadata     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Integrity / proctor events (anti-cheat signals for organizer review)
-- ---------------------------------------------------------------------------
CREATE TYPE integrity_event_type AS ENUM (
    'tab_blur', 'window_hidden', 'fullscreen_exit', 'copy', 'paste',
    'large_paste', 'devtools_suspected', 'rapid_submission',
    'multi_session', 'similarity_flag'
);

CREATE TABLE integrity_events (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contest_id   UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
    problem_id   UUID REFERENCES problems(id) ON DELETE SET NULL,
    type         integrity_event_type NOT NULL,
    -- Client-reported detail (untrusted) + server-derived detail.
    detail       JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_integrity_user    ON integrity_events(user_id);
CREATE INDEX idx_integrity_contest ON integrity_events(contest_id);
