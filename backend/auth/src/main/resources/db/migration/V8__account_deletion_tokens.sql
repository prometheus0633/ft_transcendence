-- GDPR: an account is only erased after its owner clicks a single-use link
-- sent to their email address. Tokens are stored hashed, like reset tokens.
CREATE TABLE account_deletion_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX ux_account_deletion_hash ON account_deletion_tokens(token_hash);
CREATE INDEX ix_account_deletion_user ON account_deletion_tokens(user_id);
