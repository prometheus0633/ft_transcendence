-- Persistent per-user notifications for every create/update/delete action on
-- the platform (bookings, listings, reviews, accounts, conversations, messages).
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    type VARCHAR(60) NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    -- Unread notifications sharing a group key collapse into one (e.g. new
    -- messages in the same conversation).
    group_key VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_group ON notifications (user_id, group_key) WHERE read_at IS NULL;
