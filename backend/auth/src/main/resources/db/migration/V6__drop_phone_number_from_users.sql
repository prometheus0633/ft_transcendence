-- Accounts no longer collect a phone number: guests and hosts message each
-- other in the app, so the column is dead weight and a privacy liability.
ALTER TABLE users DROP COLUMN IF EXISTS phone_number;
