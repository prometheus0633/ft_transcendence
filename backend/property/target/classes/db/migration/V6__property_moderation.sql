-- Listings now need an administrator's approval before guests can see them.
-- Hosts submit (PENDING_REVIEW); an admin approves (PUBLISHED) or declines
-- (REJECTED, with a note the host can read). Listings that were already
-- PUBLISHED stay live.
ALTER TABLE properties DROP CONSTRAINT properties_status_check;
ALTER TABLE properties ADD CONSTRAINT properties_status_check
    CHECK (status IN ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'SUSPENDED'));

ALTER TABLE properties ADD COLUMN moderation_note VARCHAR(500);
ALTER TABLE properties ADD COLUMN moderated_at TIMESTAMPTZ;
ALTER TABLE properties ADD COLUMN moderated_by UUID;
ALTER TABLE properties ADD COLUMN submitted_at TIMESTAMPTZ;

CREATE INDEX properties_status_submitted_idx ON properties (status, submitted_at);
