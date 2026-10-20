-- V4__google_auth.sql

ALTER TABLE users ADD COLUMN google_subject VARCHAR(255);
CREATE UNIQUE INDEX ux_users_google_subject ON users (google_subject)
    WHERE google_subject IS NOT NULL;

CREATE TABLE auth_exchange_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ
);
CREATE INDEX ix_auth_exchange_codes_expiry ON auth_exchange_codes (expires_at);

