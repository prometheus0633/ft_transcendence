-- Adds the MODERATOR role (listing moderation without user administration).
-- The original CHECK constraint was created inline, so drop it by lookup.
DO $$
DECLARE c text;
BEGIN
    FOR c IN
        SELECT con.conname FROM pg_constraint con
        JOIN pg_class rel ON rel.oid = con.conrelid
        JOIN pg_namespace ns ON ns.oid = rel.relnamespace
        WHERE rel.relname = 'users' AND ns.nspname = current_schema()
          AND con.contype = 'c' AND pg_get_constraintdef(con.oid) ILIKE '%role%'
    LOOP
        EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', c);
    END LOOP;
END $$;

ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('CLIENT', 'OWNER', 'MODERATOR', 'ADMIN'));

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
